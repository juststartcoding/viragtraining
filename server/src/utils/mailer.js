/**
 * Email sending (SMTP via nodemailer) + the site's email templates.
 * SMTP settings come from Admin → Email (encrypted), falling back to SMTP_* in .env.
 * Sending never throws to callers: failures are logged in EmailLog so an email
 * problem can never block an enrollment or a payment.
 */
import nodemailer from 'nodemailer';
import { MailSettings, EmailLog } from '../models/mail.js';
import { Setting } from '../models/index.js';
import { open } from './secretBox.js';

let saved = null;
let transport = null;

export async function loadMailSettings() {
  const d = await MailSettings.findById('smtp').lean();
  saved = d && d.host ? { ...d, pass: open(d.passEnc), source: 'admin' } : null;
  transport = null;
}

export function mailConfig() {
  if (saved) return saved;
  const e = process.env;
  return {
    enabled: true,
    host: e.SMTP_HOST || '',
    port: Number(e.SMTP_PORT) || 587,
    secure: e.SMTP_SECURE === 'true' || Number(e.SMTP_PORT) === 465,
    user: e.SMTP_USER || '',
    pass: e.SMTP_PASS || '',
    fromName: e.SMTP_FROM_NAME || '',
    fromEmail: e.SMTP_FROM || e.SMTP_USER || '',
    replyTo: '',
    paymentReminders: e.PAYMENT_REMINDERS !== 'false',
    source: e.SMTP_HOST ? 'env' : 'none',
  };
}

export const mailEnabled = () => {
  const c = mailConfig();
  return !!(c.enabled && c.host && (c.fromEmail || c.user));
};

const makeTransport = (c) =>
  nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: !!c.secure,
    auth: c.user ? { user: c.user, pass: c.pass } : undefined,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });

async function siteInfo() {
  const s = (await Setting.findOne().lean()) || {};
  const url = (process.env.SITE_URL || (process.env.CLIENT_URL || '').split(',')[0] || 'https://viragtrainingsolutions.com').trim().replace(/\/$/, '');
  const socials = Object.entries(s.socials || {}).filter(([, v]) => /^https?:\/\//.test(v || ''));
  return { name: s.siteName || 'Virag Training Solutions', phone: s.phone || '', email: s.email || '', whatsapp: (s.whatsapp || '').replace(/\D/g, ''), address: s.address || '', url, socials, reviewUrl: /^https?:\/\//.test(s.googleReviewUrl || '') ? s.googleReviewUrl : '' };
}

/** Sends one email; resolves to { ok, skipped?, error? } and records it in EmailLog */
export async function sendMail({ to, subject, html, text, kind = '' }) {
  const c = mailConfig();
  if (!to) return { ok: false, skipped: true };
  if (!mailEnabled()) {
    await EmailLog.create({ to, subject, kind, status: 'skipped', error: 'Email (SMTP) is not configured' }).catch(() => {});
    return { ok: false, skipped: true };
  }
  try {
    transport ||= makeTransport(c);
    const site = await siteInfo();
    await transport.sendMail({
      from: { name: c.fromName || site.name, address: c.fromEmail || c.user },
      replyTo: c.replyTo || undefined,
      to,
      subject,
      html,
      text,
    });
    await EmailLog.create({ to, subject, kind, status: 'sent' }).catch(() => {});
    return { ok: true };
  } catch (err) {
    transport = null; // rebuild next time (settings may have changed)
    await EmailLog.create({ to, subject, kind, status: 'failed', error: String(err.message || err).slice(0, 500) }).catch(() => {});
    console.error('Email failed:', subject, '→', to, '-', err.message);
    return { ok: false, error: err.message };
  }
}

/** Fire-and-forget wrapper for use inside request handlers */
export const queueMail = (p) => {
  Promise.resolve(p).catch((e) => console.error('Email error:', e.message));
};

/** Checks the SMTP login without sending anything */
export async function verifySmtp(c = mailConfig()) {
  try {
    await makeTransport(c).verify();
    return { ok: true, message: `Connected to ${c.host}:${c.port}` };
  } catch (e) {
    return { ok: false, message: e.message };
  }
}

/* ============================== templates ============================== */
const esc = (s = '') => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
const btn = (href, label, color = '#2550eb') =>
  `<a href="${esc(href)}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;margin:6px 6px 0 0">${esc(label)}</a>`;

const SOCIAL_NAME = { facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', linkedin: 'LinkedIn', twitter: 'X (Twitter)' };
const SOCIAL_COLOR = { facebook: '#1877f2', instagram: '#d6249f', youtube: '#ff0000', linkedin: '#0a66c2', twitter: '#111111' };
/** "Follow us" links in every email (from Admin → Site Settings → Social links) */
const followRow = (site) =>
  site.socials?.length
    ? `<tr><td style="padding:16px 28px;border-top:1px solid #eef2f7;font-size:13px;color:#334155"><b>Follow us for free classes, tips &amp; job updates:</b><br>${site.socials
        .map(([k, v]) => `<a href="${esc(v)}" style="display:inline-block;margin:8px 8px 0 0;padding:7px 14px;border-radius:999px;background:${SOCIAL_COLOR[k] || '#334155'};color:#fff;text-decoration:none;font-weight:700;font-size:12px">${esc(SOCIAL_NAME[k] || k)}</a>`)
        .join('')}</td></tr>`
    : '';

function layout(site, title, body) {
  return `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Segoe UI,Arial,sans-serif;color:#1f2937">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden">
    <tr><td style="background:#121d4d;padding:22px 28px;color:#ffffff;font-size:20px;font-weight:800">${esc(site.name)}</td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 14px;font-size:22px;color:#0f172a">${esc(title)}</h1>
      ${body}
    </td></tr>
    ${followRow(site)}
    <tr><td style="padding:18px 28px;background:#f8fafc;color:#64748b;font-size:12px;line-height:1.6">
      ${esc(site.name)}${site.address ? ` · ${esc(site.address)}` : ''}<br>
      ${site.phone ? `Phone: ${esc(site.phone)} · ` : ''}${site.email ? `Email: ${esc(site.email)} · ` : ''}<a href="${esc(site.url)}" style="color:#2550eb">${esc(site.url.replace(/^https?:\/\//, ''))}</a>
    </td></tr>
  </table></td></tr></table></body></html>`;
}

const loginBox = (site, email, password) => `
  <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#eff5ff;border-radius:12px;margin:18px 0"><tr><td style="padding:16px 18px;font-size:14px;line-height:1.8">
    <b style="color:#1e318a">Your student login</b><br>
    Website: <a href="${esc(site.url)}/login" style="color:#2550eb">${esc(site.url.replace(/^https?:\/\//, ''))}/login</a><br>
    Username (email): <b>${esc(email)}</b><br>
    Password: ${password ? `<b style="font-family:Consolas,monospace;font-size:15px">${esc(password)}</b><br><span style="color:#64748b;font-size:12px">Please change it after logging in (Dashboard → Profile).</span>` : '<span>the password you created while signing up</span>'}
  </td></tr></table>`;

const groupBox = (link) =>
  link
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#ecfdf5;border-radius:12px;margin:18px 0"><tr><td style="padding:16px 18px;font-size:14px">
        <b style="color:#047857">Join the WhatsApp group</b><br><span style="color:#065f46">Class updates, schedules and announcements are shared here.</span><br>
        ${btn(link, 'Join WhatsApp group', '#16a34a')}
      </td></tr></table>`
    : '';

const lines = (rows) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:14px;line-height:1.9;margin:8px 0">${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<tr><td style="color:#64748b;padding-right:14px">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`)
    .join('')}</table>`;

/** Enrolled in an online course / live batch / classroom admission */
export async function enrollmentEmail({ name, email, password, title, kindLabel, details = [], whatsappGroup, dashboardPath = '/dashboard' }) {
  const site = await siteInfo();
  const html = layout(
    site,
    `Welcome! You are enrolled 🎉`,
    `<p style="font-size:15px;line-height:1.6;margin:0">Hi ${esc(name || 'there')},<br>Thank you for joining <b>${esc(title)}</b>${kindLabel ? ` (${esc(kindLabel)})` : ''}! Your enrollment is confirmed.</p>
     ${lines(details)}
     ${groupBox(whatsappGroup)}
     ${loginBox(site, email, password)}
     ${btn(`${site.url}${dashboardPath}`, 'Open my dashboard')}
     <p style="font-size:13px;color:#64748b;margin-top:22px">Questions? Just reply to this email${site.whatsapp ? ` or WhatsApp us at +${esc(site.whatsapp)}` : ''}.</p>`
  );
  const text = `Hi ${name},\nThank you for joining ${title}! Your enrollment is confirmed.\n${details.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join('\n')}\n${whatsappGroup ? `\nJoin the WhatsApp group: ${whatsappGroup}\n` : ''}\nLogin: ${site.url}/login\nUsername: ${email}\nPassword: ${password || 'the password you created while signing up'}\n`;
  return sendMail({ to: email, subject: `Thank you for joining – ${title}`, html, text, kind: 'enrollment' });
}

/** Webinar registration confirmed (free, or paid after verification) */
export async function webinarEmail({ name, email, webinar, joinLink }) {
  const site = await siteInfo();
  const when = new Date(webinar.startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  const html = layout(
    site,
    'You are registered ✅',
    `<p style="font-size:15px;line-height:1.6;margin:0">Hi ${esc(name || 'there')},<br>Your seat for <b>${esc(webinar.title)}</b> is confirmed.</p>
     ${lines([['When', `${when} (IST)`], ['Duration', `${webinar.durationMins || 60} minutes`], ['Platform', webinar.platform]])}
     ${joinLink ? btn(joinLink, 'Join link') : '<p style="font-size:14px">The joining link will be shared before the webinar.</p>'}
     ${groupBox(webinar.whatsappGroup)}`
  );
  return sendMail({ to: email, subject: `Registered – ${webinar.title}`, html, text: `${webinar.title}\n${when}\n${joinLink || ''}`, kind: 'webinar' });
}

/** Buyer opened the payment step but did not finish */
export async function paymentPendingEmail({ name, email, title, kindLabel, amount, payUrl, upiId, upiName, second }) {
  const site = await siteInfo();
  const rs = `₹${Number(amount).toLocaleString('en-IN')}`;
  const upi = upiId
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#fff7ed;border-radius:12px;margin:18px 0"><tr><td style="padding:16px 18px;font-size:14px;line-height:1.8">
        <b style="color:#9a3412">Pay by UPI</b><br>
        Send <b>${esc(rs)}</b> to UPI ID <b style="font-family:Consolas,monospace">${esc(upiId)}</b>${upiName ? ` (${esc(upiName)})` : ''}<br>
        <span style="color:#7c2d12;font-size:13px">After paying, open the link below and enter the UTR / transaction ID so we can confirm your seat.</span>
      </td></tr></table>`
    : '';
  const html = layout(
    site,
    second ? 'Your seat is still waiting ⏳' : 'Your payment is pending',
    `<p style="font-size:15px;line-height:1.6;margin:0">Hi ${esc(name || 'there')},<br>You started enrolling in <b>${esc(title)}</b>${kindLabel ? ` (${esc(kindLabel)})` : ''} but the payment is not complete yet.</p>
     ${lines([['Amount', rs]])}
     ${upi}
     ${btn(payUrl, 'Complete payment')}
     <p style="font-size:13px;color:#64748b;margin-top:22px">Already paid? Please ignore this email${site.whatsapp ? ` or WhatsApp us the payment screenshot at +${esc(site.whatsapp)}` : ''}. Facing a problem? Just reply to this email.</p>`
  );
  const text = `Hi ${name},
Your payment of ${rs} for ${title} is pending.
${upiId ? `Pay by UPI to ${upiId}, then enter the UTR on the page.
` : ''}Complete payment: ${payUrl}
`;
  return sendMail({ to: email, subject: `${second ? 'Reminder: ' : ''}Complete your enrollment – ${title}`, html, text, kind: 'payment-reminder' });
}

export const siteUrl = async () => (await siteInfo()).url;

/** "Rate us on Google" – sent once per student after they finish a course */
export async function reviewRequestEmail({ name, email, title }) {
  const site = await siteInfo();
  if (!site.reviewUrl) return { ok: false, skipped: true };
  const html = layout(
    site,
    `Congratulations, ${name || 'there'}! 🎓`,
    `<p style="font-size:15px;line-height:1.6;margin:0">Thank you for learning <b>${esc(title)}</b> with us. We hope the training helped you grow.</p>
     <p style="font-size:15px;line-height:1.6">Could you spare <b>1 minute</b> to share your experience on Google? Your review helps other students find good training – and it means a lot to our trainers. 🙏</p>
     <p style="font-size:26px;letter-spacing:4px;margin:10px 0 4px">⭐⭐⭐⭐⭐</p>
     ${btn(site.reviewUrl, 'Write a Google review', '#f59e0b')}
     <p style="font-size:13px;color:#64748b;margin-top:22px">Not happy with something? Just reply to this email – we read every message and will make it right.</p>`
  );
  const text = `Hi ${name},\nThank you for learning ${title} with us! Please share your experience on Google (1 minute): ${site.reviewUrl}\n`;
  return sendMail({ to: email, subject: `How was your ${title} training? ⭐`, html, text, kind: 'review' });
}
