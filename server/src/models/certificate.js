import mongoose from 'mongoose';
import crypto from 'crypto';

const { Schema, model } = mongoose;
const str = { type: String, trim: true, default: '' };

/**
 * Certificate design. Elements are positioned in % of the page so a design
 * renders identically at any size (screen preview, image or PDF download).
 *   text : { type, text (with {{placeholders}}), x, y, w, font, size, color, weight, italic, align, uppercase, spacing, lineHeight }
 *   image: { type, src, x, y, w, align }
 *   qr   : { type, x, y, w, align, color }
 *   line : { type, x, y, w, align, color, thickness }
 * size = font size in px on a 1000px-wide page.
 */
const certificateTemplateSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    orientation: { type: String, enum: ['landscape', 'portrait'], default: 'landscape' },
    background: str, // uploaded image (e.g. designed in Canva) – optional
    frame: { type: String, enum: ['classic', 'modern', 'elegant', 'none'], default: 'classic' },
    frameColor: { ...str, default: '#1e318a' },
    accentColor: { ...str, default: '#c9a227' },
    dateFormat: { type: String, enum: ['DD MMM YYYY', 'DD/MM/YYYY', 'DD-MM-YYYY', 'MMMM D, YYYY', 'D MMMM YYYY'], default: 'DD MMM YYYY' },
    elements: { type: [Schema.Types.Mixed], default: [] },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true, minimize: false }
);

const trainingCertificateSchema = new Schema(
  {
    certificateNo: { type: String, required: true, unique: true, trim: true },
    code: { type: String, unique: true, index: true, default: () => crypto.randomBytes(6).toString('hex') }, // public verify link id
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    template: { type: Schema.Types.ObjectId, ref: 'CertificateTemplate', default: null },
    studentName: { type: String, required: true, trim: true, maxlength: 120 },
    fatherName: { ...str, maxlength: 120 },
    enrollmentNo: { ...str, maxlength: 60 },
    courseName: { type: String, required: true, trim: true, maxlength: 200 },
    duration: { ...str, maxlength: 60 },
    mode: { ...str, maxlength: 60 },
    admissionDate: { type: Date, default: null },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    issueDate: { type: Date, default: () => new Date() },
    grade: { ...str, maxlength: 40 },
    remarks: { ...str, maxlength: 500 },
    photo: str,
    extraFields: { type: [{ key: { type: String, trim: true }, value: { type: String, trim: true } }], default: [] },
    status: { type: String, enum: ['draft', 'released', 'revoked'], default: 'draft', index: true },
    releasedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const counterSchema = new Schema({ _id: String, seq: { type: Number, default: 0 } });

export const CertificateTemplate = model('CertificateTemplate', certificateTemplateSchema);
export const TrainingCertificate = model('TrainingCertificate', trainingCertificateSchema);
export const Counter = model('Counter', counterSchema);

/** Next certificate number, e.g. VTS/2026/0001 (sequence restarts every year) */
export async function nextCertificateNo(prefix = 'VTS') {
  const year = new Date().getFullYear();
  for (;;) {
    const c = await Counter.findOneAndUpdate({ _id: `cert-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
    const no = `${prefix}/${year}/${String(c.seq).padStart(4, '0')}`;
    if (!(await TrainingCertificate.exists({ certificateNo: no }))) return no; // skip numbers taken manually
  }
}

/* ------------------------------ default design ------------------------------ */
const T = (o) => ({ type: 'text', font: 'Plus Jakarta Sans', color: '#1f2937', weight: '400', italic: false, align: 'center', uppercase: false, spacing: 0, lineHeight: 1.35, w: 80, x: 50, ...o });

export const defaultTemplate = () => ({
  name: 'Classic Completion Certificate',
  orientation: 'landscape',
  frame: 'classic',
  frameColor: '#1e318a',
  accentColor: '#c9a227',
  dateFormat: 'DD MMM YYYY',
  isDefault: true,
  elements: [
    T({ id: 'org', text: '{{organization}}', y: 10.5, font: 'Cinzel', size: 26, weight: '700', color: '#1e318a', spacing: 3 }),
    T({ id: 'title', text: 'Certificate of Completion', y: 19, w: 92, font: 'Cinzel', size: 36, weight: '700', color: '#c9a227', uppercase: true, spacing: 3 }),
    T({ id: 'intro', text: 'This is to certify that', y: 31, size: 17, color: '#4b5563', italic: true }),
    T({ id: 'name', text: '{{studentName}}', y: 36.5, font: 'Great Vibes', size: 62, color: '#1e318a' }),
    T({ id: 'father', text: '[[S/o / D/o {{fatherName}}  ·  ]][[Enrollment No. {{enrollmentNo}}]]', y: 50, size: 14, color: '#6b7280' }),
    T({
      id: 'body',
      text: 'has successfully completed the training program in {{courseName}}[[ ({{duration}})]][[, conducted from {{startDate}} to {{endDate}}]][[, and has been awarded grade {{grade}}]].',
      y: 56, w: 72, size: 18, color: '#374151',
    }),
    T({ id: 'admission', text: '[[Date of Admission: {{admissionDate}}]]', y: 69.5, size: 13, color: '#6b7280' }),
    { id: 'line1', type: 'line', x: 22, y: 83.8, w: 20, align: 'center', color: '#9ca3af', thickness: 1.2 },
    { id: 'line2', type: 'line', x: 78, y: 83.8, w: 20, align: 'center', color: '#9ca3af', thickness: 1.2 },
    T({ id: 'issue', text: '{{issueDate}}', x: 22, y: 80, w: 26, size: 15, weight: '700' }),
    T({ id: 'issueLabel', text: 'Date of Issue', x: 22, y: 84.8, w: 26, size: 12, color: '#6b7280', uppercase: true, spacing: 1 }),
    T({ id: 'sign', text: 'Director', x: 78, y: 84.8, w: 26, size: 12, color: '#6b7280', uppercase: true, spacing: 1 }),
    T({ id: 'signName', text: '{{organization}}', x: 78, y: 80, w: 30, size: 14, weight: '700' }),
    T({ id: 'certno', text: 'Certificate No. {{certificateNo}}  ·  Verify at {{verifyUrl}}', y: 91.2, w: 86, size: 10.5, color: '#9ca3af' }),
    { id: 'qr', type: 'qr', x: 50, y: 74.5, w: 8.5, align: 'center', color: '#1e318a' },
  ],
});
