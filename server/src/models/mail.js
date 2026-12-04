import mongoose from 'mongoose';

const { Schema, model } = mongoose;

/** SMTP account used to send emails (Admin → Email). Password stored encrypted. */
const mailSettingsSchema = new Schema(
  {
    _id: { type: String, default: 'smtp' },
    enabled: { type: Boolean, default: true },
    host: { type: String, trim: true, default: '' },
    port: { type: Number, default: 587 },
    secure: { type: Boolean, default: false }, // true for port 465 (SSL)
    user: { type: String, trim: true, default: '' },
    passEnc: { type: String, default: '' },
    fromName: { type: String, trim: true, default: '' },
    fromEmail: { type: String, trim: true, default: '' },
    replyTo: { type: String, trim: true, default: '' },
    paymentReminders: { type: Boolean, default: true }, // email buyers who left the payment unfinished
  },
  { timestamps: true }
);

/** Every email the site tries to send – lets the admin see what went out or failed */
const emailLogSchema = new Schema(
  {
    to: { type: String, trim: true },
    subject: { type: String, trim: true },
    kind: { type: String, trim: true, default: '' }, // enrollment | admission | webinar | welcome | test
    status: { type: String, enum: ['sent', 'failed', 'skipped'], default: 'sent', index: true },
    error: { type: String, default: '' },
  },
  { timestamps: true }
);
emailLogSchema.index({ createdAt: -1 });

export const MailSettings = model('MailSettings', mailSettingsSchema);
export const EmailLog = model('EmailLog', emailLogSchema);
