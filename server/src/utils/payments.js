import crypto from 'crypto';
import { Enrollment, Order, WebinarRegistration } from '../models/lms.js';
import { PaymentSettings } from '../models/paymentSettings.js';
import { Setting } from '../models/index.js';
import { HttpError } from './helpers.js';
import { open } from './secretBox.js';
import { notifyEnrollment, notifyWebinar } from './notify.js';

/* ------------------------------------------------------------------
 * Razorpay credentials: Admin → Payment Gateway (stored encrypted in the
 * database) takes priority; if nothing is saved there, server/.env is used.
 * Kept in memory and refreshed whenever the admin saves.
 * ------------------------------------------------------------------ */
let saved = null; // { enabled, keyId, keySecret, webhookSecret, unreadable }

export async function loadPaymentSettings() {
  const d = await PaymentSettings.findById('razorpay').lean();
  if (!d || !d.keyId) {
    saved = null;
    return;
  }
  const keySecret = open(d.keySecretEnc);
  saved = {
    enabled: d.enabled !== false,
    keyId: d.keyId,
    keySecret,
    webhookSecret: open(d.webhookSecretEnc),
    unreadable: !!d.keySecretEnc && !keySecret, // server secret changed → re-enter in admin
  };
}

export const credentials = () =>
  saved
    ? { ...saved, source: 'admin' }
    : { enabled: true, keyId: process.env.RAZORPAY_KEY_ID || '', keySecret: process.env.RAZORPAY_KEY_SECRET || '', webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '', source: process.env.RAZORPAY_KEY_ID ? 'env' : 'none' };

export const razorpayEnabled = () => {
  const c = credentials();
  return !!(c.enabled && c.keyId && c.keySecret);
};

const basicAuth = (keyId, keySecret) => `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;

async function createRazorpayOrder(amountInr, receipt) {
  const c = credentials();
  const r = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: basicAuth(c.keyId, c.keySecret) },
    body: JSON.stringify({ amount: Math.round(amountInr * 100), currency: 'INR', receipt }),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new HttpError(502, data?.error?.description || 'Payment gateway error');
  return data;
}

/** Checks keys against Razorpay without charging anything */
export async function testRazorpayKeys(keyId, keySecret) {
  if (!keyId || !keySecret) return { ok: false, message: 'Key ID and Key Secret are required' };
  try {
    const r = await fetch('https://api.razorpay.com/v1/orders?count=1', { headers: { Authorization: basicAuth(keyId, keySecret) } });
    if (r.ok) return { ok: true, message: `Connected to Razorpay (${keyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST'} mode)` };
    const data = await r.json().catch(() => ({}));
    return { ok: false, message: r.status === 401 ? 'Razorpay rejected these keys – check Key ID and Key Secret' : data?.error?.description || `Razorpay error (${r.status})` };
  } catch (e) {
    return { ok: false, message: `Could not reach Razorpay: ${e.message}` };
  }
}

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// Signatures are checked whenever a secret exists, even if online payments were
// just switched off – a customer who already paid must still get access.
export const verifyCheckoutSignature = (orderId, paymentId, signature) => {
  const secret = credentials().keySecret;
  return !!secret && !!orderId && !!paymentId && safeEqual(crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex'), signature);
};

export const verifyWebhookSignature = (rawBody, signature) => {
  const secret = credentials().webhookSecret;
  return !!secret && !!rawBody && safeEqual(crypto.createHmac('sha256', secret).update(rawBody).digest('hex'), signature);
};

/** Admin → Site Settings → "Free enrollment for live batches" (on unless switched off) */
export const liveBatchesFree = async () => (await Setting.findOne().select('freeLiveBatches').lean())?.freeLiveBatches !== false;

/** Grants access for a paid order. Idempotent: safe to call from verify + webhook + admin approve. */
export async function fulfillOrder(order) {
  if (order.status !== 'paid') {
    order.status = 'paid';
    order.paidAt = new Date();
    await order.save();
  }
  if (order.kind === 'course' || order.kind === 'batch') {
    const e = await Enrollment.findOneAndUpdate(
      { user: order.user, [order.kind]: order.refId },
      {
        $set: { status: 'active', kind: order.kind, order: order._id },
        $setOnInsert: { source: order.gateway === 'free' ? 'free' : order.gateway === 'manual' ? 'admin' : 'purchase' },
      },
      { upsert: true, new: true }
    );
    notifyEnrollment(e?._id);
  } else if (order.kind === 'webinar') {
    const reg = await WebinarRegistration.findOneAndUpdate(
      { webinar: order.refId, email: order.guest.email },
      {
        $set: { paid: true, amount: order.amount, order: order._id, name: order.guest.name, phone: order.guest.phone },
        $setOnInsert: { user: order.user || null },
      },
      { upsert: true, new: true }
    );
    notifyWebinar(reg?._id);
  }
  return order;
}

/**
 * Starts a purchase.
 *  price 0          → fulfilled immediately             → { free: true }
 *  Razorpay enabled → Razorpay order for the client SDK  → { razorpay: {...} }
 *  otherwise        → pending order for admin approval   → { manual: true }
 */
export async function startCheckout({ kind, item, user = null, guest = {} }) {
  const price = Number(item.price) || 0;
  const forClient = (orderId) => ({
    razorpay: {
      key: credentials().keyId,
      order_id: orderId,
      amount: Math.round(price * 100),
      currency: 'INR',
      description: item.title,
      prefill: { name: user?.name || guest.name || '', email: user?.email || guest.email || '', contact: user?.phone || guest.phone || '' },
    },
  });

  // Same person clicking "Pay" again for the same thing → reuse their unfinished
  // Razorpay order instead of piling up abandoned orders (Razorpay allows this).
  if (price > 0 && razorpayEnabled()) {
    const q = { kind, refId: item._id, status: 'created', gateway: 'razorpay', amount: price, razorpayOrderId: { $gt: '' }, createdAt: { $gte: new Date(Date.now() - 12 * 3600 * 1000) } };
    if (user?._id) q.user = user._id;
    else if (guest.email) q['guest.email'] = guest.email;
    if (q.user || q['guest.email']) {
      const open = await Order.findOne(q).sort({ createdAt: -1 });
      if (open) {
        if (!user?._id && guest.name) {
          open.guest = guest; // keep the latest name/phone the guest typed
          await open.save();
        }
        return forClient(open.razorpayOrderId);
      }
    }
  }

  const order = await Order.create({
    user: user?._id || null,
    guest,
    kind,
    refId: item._id,
    title: item.title,
    amount: price,
    gateway: price <= 0 ? 'free' : razorpayEnabled() ? 'razorpay' : 'manual',
  });

  if (price <= 0) {
    await fulfillOrder(order);
    return { free: true, orderId: order._id };
  }
  if (!razorpayEnabled()) {
    order.status = 'pending';
    await order.save();
    return { manual: true, orderId: order._id, amount: price };
  }
  const rz = await createRazorpayOrder(price, String(order._id));
  order.razorpayOrderId = rz.id;
  await order.save();
  return forClient(rz.id);
}

/** What the admin panel shows about the payment setup (never the secrets) */
export function paymentConfig() {
  const c = credentials();
  return {
    enabled: razorpayEnabled(),
    mode: !razorpayEnabled() ? 'off' : c.keyId.startsWith('rzp_live_') ? 'live' : c.keyId.startsWith('rzp_test_') ? 'test' : 'unknown',
    webhook: !!c.webhookSecret,
    source: c.source,
    switchedOff: c.source === 'admin' && !c.enabled,
    unreadable: !!c.unreadable,
  };
}
