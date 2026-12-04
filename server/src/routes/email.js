/** Admin → Email: SMTP account, test email, recent email log */
import { Router } from 'express';
import { MailSettings, EmailLog } from '../models/mail.js';
import { protect } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';
import { seal } from '../utils/secretBox.js';
import { loadMailSettings, mailConfig, mailEnabled, sendMail, verifySmtp } from '../utils/mailer.js';

const router = Router();
const admin = Router();
admin.use(protect);

const s = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Settings without the password */
function view() {
  const c = mailConfig();
  return {
    source: c.source, // admin | env | none
    configured: mailEnabled(),
    enabled: c.enabled,
    host: c.host,
    port: c.port,
    secure: !!c.secure,
    user: c.user,
    hasPassword: !!c.pass,
    fromName: c.fromName,
    fromEmail: c.fromEmail,
    replyTo: c.replyTo,
    paymentReminders: c.paymentReminders !== false,
  };
}

admin.get('/email-settings', (req, res) => res.json(view()));

admin.put(
  '/email-settings',
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const doc = (await MailSettings.findById('smtp')) || new MailSettings({ _id: 'smtp' });
    doc.host = s(b.host, 150);
    if (!doc.host) throw new HttpError(400, 'SMTP host is required (e.g. mail.yourdomain.com or smtp.gmail.com)');
    const port = Number(b.port) || 587;
    if (port < 1 || port > 65535) throw new HttpError(400, 'Invalid port');
    doc.port = port;
    doc.secure = typeof b.secure === 'boolean' ? b.secure : port === 465;
    doc.user = s(b.user, 150);
    // empty password field = keep the saved one
    if (typeof b.pass === 'string' && b.pass) doc.passEnc = seal(b.pass.slice(0, 200));
    if (doc.user && !doc.passEnc) throw new HttpError(400, 'Enter the SMTP password');
    doc.fromName = s(b.fromName, 100);
    doc.fromEmail = s(b.fromEmail, 150).toLowerCase();
    if (doc.fromEmail && !EMAIL_RX.test(doc.fromEmail)) throw new HttpError(400, '"From" email is not valid');
    if (!doc.fromEmail && !EMAIL_RX.test(doc.user)) throw new HttpError(400, 'Enter the "From" email address');
    doc.replyTo = s(b.replyTo, 150).toLowerCase();
    if (doc.replyTo && !EMAIL_RX.test(doc.replyTo)) throw new HttpError(400, 'Reply-to email is not valid');
    if (typeof b.enabled === 'boolean') doc.enabled = b.enabled;
    if (typeof b.paymentReminders === 'boolean') doc.paymentReminders = b.paymentReminders;
    await doc.save();
    await loadMailSettings();
    res.json(view());
  })
);

admin.delete(
  '/email-settings',
  asyncHandler(async (req, res) => {
    await MailSettings.deleteOne({ _id: 'smtp' });
    await loadMailSettings();
    res.json(view());
  })
);

/* Connects + logs in to the SMTP server, then sends a test email */
admin.post(
  '/email-settings/test',
  asyncHandler(async (req, res) => {
    const to = s(req.body?.to, 150).toLowerCase();
    if (!EMAIL_RX.test(to)) throw new HttpError(400, 'Enter the email address to send the test to');
    if (!mailEnabled()) throw new HttpError(400, 'Save the SMTP settings first (or turn sending on)');
    const check = await verifySmtp();
    if (!check.ok) return res.json({ ok: false, message: `Could not log in to the mail server: ${check.message}` });
    const r = await sendMail({
      to,
      subject: 'Test email ✔',
      kind: 'test',
      html: '<p style="font-family:Arial,sans-serif;font-size:15px">Email sending is working. Students will now receive their enrollment emails with login details and the WhatsApp group link.</p>',
      text: 'Email sending is working.',
    });
    res.json(r.ok ? { ok: true, message: `Test email sent to ${to}. Check the inbox (and spam folder).` } : { ok: false, message: r.error || 'Sending failed' });
  })
);

admin.get(
  '/email-log',
  asyncHandler(async (req, res) => {
    res.json(await EmailLog.find().sort({ createdAt: -1 }).limit(100).lean());
  })
);

router.use('/admin', admin);
export default router;
