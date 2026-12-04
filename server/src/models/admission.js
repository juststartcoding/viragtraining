import mongoose from 'mongoose';
import { Counter } from './certificate.js';

const { Schema, model } = mongoose;
const str = (max = 200) => ({ type: String, trim: true, default: '', maxlength: max });

/** Admission of a student into a classroom (offline/online) training course */
const admissionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    courseTitle: str(200), // snapshot, kept even if the course is renamed/deleted
    status: { type: String, enum: ['pending', 'confirmed', 'completed', 'cancelled'], default: 'pending', index: true },
    source: { type: String, enum: ['website', 'admin', 'enquiry'], default: 'website' },

    // filled by the student when applying
    preferredBatch: str(60),
    mode: str(40),
    qualification: str(120),
    college: str(160),
    city: str(80),
    message: str(1000),

    // managed by admin
    enrollmentNo: { type: String, trim: true, default: '' },
    batch: { type: Schema.Types.ObjectId, ref: 'ClassBatch', default: null, index: true },
    batchName: str(120),
    admissionDate: { type: Date, default: null },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    feeTotal: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    feePaid: { type: Number, default: 0, min: 0 }, // = sum of FeePayment amounts (kept in sync)
    installments: { type: [{ dueDate: { type: Date, required: true }, amount: { type: Number, required: true, min: 0 }, note: { type: String, trim: true, default: '' } }], default: [] },
    notes: str(2000), // internal, never shown to the student
    certificate: { type: Schema.Types.ObjectId, ref: 'TrainingCertificate', default: null },
    mailedAt: { type: Date, default: null }, // admission-confirmed email sent
  },
  { timestamps: true }
);
admissionSchema.index({ enrollmentNo: 1 }, { unique: true, partialFilterExpression: { enrollmentNo: { $gt: '' } } });

export const Admission = model('Admission', admissionSchema);

/** Next enrollment number, e.g. VTS-2026-0001 */
export async function nextEnrollmentNo(prefix = 'VTS') {
  const year = new Date().getFullYear();
  for (;;) {
    const c = await Counter.findOneAndUpdate({ _id: `adm-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
    const no = `${prefix}-${year}-${String(c.seq).padStart(4, '0')}`;
    if (!(await Admission.exists({ enrollmentNo: no }))) return no;
  }
}
