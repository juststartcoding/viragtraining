/**
 * "Your payment is pending" reminders for buyers who reached the payment step
 * (Razorpay checkout opened / UPI QR shown) but never finished.
 *   1st email ~30 min after the order, 2nd ~24 h after (only if still unpaid).
 * Not sent when: paid, UTR/screenshot already submitted, cancelled, the buyer
 * already has access some other way, the webinar is over, or the order is > 3 days old.
 * DB driven, so restarts / several app instances are safe (each reminder is claimed atomically).
 */
import { Order, Enrollment, WebinarRegistration, OnlineCourse, Batch, Webinar, User } from '../models/lms.js';
import { Setting } from '../models/index.js';
import { mailConfig, mailEnabled, paymentPendingEmail, siteUrl } from './mailer.js';
import { liveBatchesFree } from './payments.js';

const MIN = 60 * 1000;
export const FIRST_AFTER = 30 * MIN;
export const SECOND_AFTER = 24 * 60 * MIN;
const MAX_AGE = 3 * 24 * 60 * MIN;
const KIND = { course: ['Online course', OnlineCourse, 'learn'], batch: ['Live batch', Batch, 'batches'], webinar: ['Webinar', Webinar, 'webinars'] };

async function alreadyHasAccess(o, email) {
  if (o.kind === 'webinar') {
    if (await WebinarRegistration.exists({ webinar: o.refId, email, paid: true })) return true;
  } else if (o.user && (await Enrollment.exists({ user: o.user, [o.kind]: o.refId, status: 'active' }))) return true;
  // paid with another order, or a newer order already has the UTR submitted
  const buyer = o.user ? { user: o.user } : { 'guest.email': o.guest?.email };
  return !!(await Order.exists({ ...buyer, refId: o.refId, _id: { $ne: o._id }, $or: [{ status: 'paid' }, { status: 'pending', utr: { $gt: '' } }] }));
}

async function remind(o, level) {
  // claim this reminder level for the order (and the buyer's other open orders for the same item)
  const claimed = await Order.updateOne({ _id: o._id, remindersSent: { $in: level === 1 ? [0, null] : [0, null, 1] } }, { $set: { remindersSent: level } });
  if (!claimed.modifiedCount) return;
  const buyer = o.user ? { user: o.user } : { 'guest.email': o.guest?.email };
  await Order.updateMany({ ...buyer, refId: o.refId, _id: { $ne: o._id }, status: { $in: ['created', 'pending'] }, remindersSent: { $lt: level } }, { $set: { remindersSent: level } });

  const u = o.user ? await User.findById(o.user).select('name email active').lean() : null;
  if (o.user && (!u || u.active === false)) return;
  const name = u?.name || o.guest?.name;
  const email = u?.email || o.guest?.email;
  if (!email || (await alreadyHasAccess(o, email))) return;

  const [kindLabel, Model, path] = KIND[o.kind] || [];
  const item = Model && (await Model.findById(o.refId).lean());
  if (!item || item.published === false) return;
  if (o.kind === 'webinar' && new Date(item.startsAt).getTime() + (item.durationMins || 60) * MIN < Date.now()) return;
  if (o.kind === 'batch' && (item.status === 'completed' || (await liveBatchesFree()))) return; // free now – nothing to pay

  const s = o.gateway === 'manual' ? (await Setting.findOne().select('upiId upiName siteName').lean()) || {} : {};
  await paymentPendingEmail({
    name,
    email,
    title: item.title || o.title,
    kindLabel,
    amount: o.amount,
    payUrl: `${await siteUrl()}/${path}/${item.slug || item._id}`,
    upiId: s.upiId,
    upiName: s.upiName || s.siteName,
    second: level === 2,
  });
}

export async function runPaymentReminders(now = Date.now()) {
  if (!mailEnabled() || mailConfig().paymentReminders === false) return 0;
  const base = { status: { $in: ['created', 'pending'] }, gateway: { $in: ['razorpay', 'manual'] }, amount: { $gt: 0 }, utr: { $in: ['', null] } };
  const due = await Order.find({
    ...base,
    createdAt: { $gte: new Date(now - MAX_AGE) },
    $or: [
      { remindersSent: { $in: [0, null] }, createdAt: { $lte: new Date(now - FIRST_AFTER) } },
      { remindersSent: 1, createdAt: { $lte: new Date(now - SECOND_AFTER) } },
    ],
  })
    .sort({ createdAt: 1 })
    .limit(50)
    .lean();
  for (const o of due) {
    // older than 24 h → this is the last reminder (an order never gets more than two)
    const level = now - new Date(o.createdAt).getTime() >= SECOND_AFTER ? 2 : 1;
    await remind(o, level).catch((e) => console.error('Payment reminder failed:', e.message));
  }
  return due.length;
}

let timer = null;
export function startPaymentReminders() {
  if (timer || process.env.PAYMENT_REMINDERS === 'off') return;
  const tick = () => runPaymentReminders().catch((e) => console.error('Payment reminders:', e.message));
  timer = setInterval(tick, 5 * MIN);
  timer.unref();
  setTimeout(tick, MIN).unref();
}
