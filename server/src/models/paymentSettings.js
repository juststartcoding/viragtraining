import mongoose from 'mongoose';

/** Razorpay credentials entered in Admin → Payment Gateway (secrets stored encrypted) */
const paymentSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, default: 'razorpay' },
    enabled: { type: Boolean, default: true },
    keyId: { type: String, trim: true, default: '' },
    keySecretEnc: { type: String, default: '' },
    webhookSecretEnc: { type: String, default: '' },
    lastTest: { ok: Boolean, message: String, at: Date },
  },
  { timestamps: true }
);

export const PaymentSettings = mongoose.model('PaymentSettings', paymentSettingsSchema);
