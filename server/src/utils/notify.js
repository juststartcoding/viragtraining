/**
 * "Something happened → email the student" helpers.
 * Each one claims a mailedAt flag atomically, so the same enrollment / admission /
 * registration is emailed only once even if it is confirmed from several places
 * (Razorpay verify + webhook, admin approve, …). All are fire-and-forget.
 */
import mongoose from 'mongoose';
import { Enrollment, WebinarRegistration, Webinar, User } from '../models/lms.js';
import { Admission } from '../models/admission.js';
import { enrollmentEmail, webinarEmail, reviewRequestEmail, queueMail } from './mailer.js';
import { Setting } from '../models/index.js';
import { open } from './secretBox.js';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** Generated password still valid for this student (until they log in / change it) */
async function tempPassword(userId) {
  const u = await User.findById(userId).select('+tempPassEnc').lean();
  return u?.tempPassEnc ? open(u.tempPassEnc) : '';
}

/** Marks a document as mailed; true only for the first caller */
const claim = async (Model, id) => (await Model.updateOne({ _id: id, mailedAt: null }, { $set: { mailedAt: new Date() } })).modifiedCount === 1;
const release = (Model, id) => Model.updateOne({ _id: id }, { $set: { mailedAt: null } }).catch(() => {});

async function sendEnrollment(enrollmentId) {
  const e = await Enrollment.findById(enrollmentId)
    .populate('user', 'name email')
    .populate('course', 'title whatsappGroup')
    .populate('batch', 'title whatsappGroup startDate schedule platform')
    .lean();
  if (!e || e.status !== 'active' || !e.user?.email) return;
  const item = e.kind === 'course' ? e.course : e.batch;
  if (!item || !(await claim(Enrollment, e._id))) return;
  const r = await enrollmentEmail({
    name: e.user.name,
    email: e.user.email,
    password: await tempPassword(e.user._id),
    title: item.title,
    kindLabel: e.kind === 'course' ? 'Online course' : 'Live batch',
    details: e.kind === 'batch' ? [['Starts on', fmt(item.startDate)], ['Schedule', item.schedule], ['Platform', item.platform]] : [],
    whatsappGroup: item.whatsappGroup,
  });
  if (!r.ok && !r.skipped) await release(Enrollment, e._id); // let a later confirmation retry
  return r;
}

async function sendAdmission(admissionId) {
  const a = await Admission.findById(admissionId)
    .populate('user', 'name email')
    .populate('course', 'title whatsappGroup')
    .lean();
  if (!a || !['confirmed', 'completed'].includes(a.status) || !a.user?.email) return;
  const batch = a.batch ? await mongoose.model('ClassBatch').findById(a.batch).select('name whatsappGroup days startTime endTime trainer room startDate').lean() : null;
  if (!(await claim(Admission, a._id))) return;
  const timing = batch && [batch.days?.join(', '), batch.startTime && `${batch.startTime}${batch.endTime ? `–${batch.endTime}` : ''}`].filter(Boolean).join(' · ');
  const r = await enrollmentEmail({
    name: a.user.name,
    email: a.user.email,
    password: await tempPassword(a.user._id),
    title: a.courseTitle || a.course?.title || 'Training',
    kindLabel: 'Classroom training',
    details: [
      ['Enrollment no.', a.enrollmentNo],
      ['Batch', batch?.name || a.batchName],
      ['Timing', timing],
      ['Trainer', batch?.trainer],
      ['Room', batch?.room],
      ['Starts on', fmt(a.startDate || batch?.startDate)],
    ],
    whatsappGroup: batch?.whatsappGroup || a.course?.whatsappGroup,
  });
  if (!r.ok && !r.skipped) await release(Admission, a._id);
  return r;
}

async function sendWebinar(regId) {
  const reg = await WebinarRegistration.findById(regId).lean();
  if (!reg || reg.status === 'cancelled') return;
  const w = await Webinar.findById(reg.webinar).lean();
  if (!w || (w.price > 0 && !reg.paid)) return;
  if (new Date(w.startsAt).getTime() + (w.durationMins || 60) * 60000 < Date.now()) return;
  if (!(await claim(WebinarRegistration, reg._id))) return;
  const r = await webinarEmail({ name: reg.name, email: reg.email, webinar: w, joinLink: w.joinLink });
  if (!r.ok && !r.skipped) await release(WebinarRegistration, reg._id);
  return r;
}

/** Admin "resend email": clears the flag and sends now, returning the result */
export async function resendEnrollment(id) {
  await release(Enrollment, id);
  return (await sendEnrollment(id)) || { ok: false, error: 'Enrollment is not active' };
}
export async function resendAdmission(id) {
  await release(Admission, id);
  return (await sendAdmission(id)) || { ok: false, error: 'Admission is not confirmed yet' };
}

export const notifyEnrollment = (id) => id && queueMail(sendEnrollment(id));
export const notifyAdmission = (id) => id && queueMail(sendAdmission(id));
export const notifyWebinar = (id) => id && queueMail(sendWebinar(id));

/** Google review request – each student is asked once (claimed atomically on the user) */
async function sendReview(userId, title, { force = false, manual = false } = {}) {
  const s = await Setting.findOne().select('googleReviewUrl reviewRequests').lean();
  if (!s?.googleReviewUrl || (!manual && !force && s.reviewRequests === false)) return { ok: false, skipped: true }; // the switch only stops automatic requests
  const u = await User.findOneAndUpdate({ _id: userId, active: { $ne: false }, ...(force ? {} : { reviewAskedAt: null }) }, { $set: { reviewAskedAt: new Date() } }, { new: true }).lean();
  if (!u) return { ok: false, skipped: true, already: true };
  const r = await reviewRequestEmail({ name: u.name, email: u.email, title });
  if (!r.ok && !force) await User.updateOne({ _id: u._id }, { $set: { reviewAskedAt: null } }); // retry next time
  return r;
}
export const notifyReview = (userId, title) => userId && queueMail(sendReview(userId, title));
export const askReview = sendReview;
