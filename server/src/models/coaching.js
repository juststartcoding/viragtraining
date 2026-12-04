import mongoose from 'mongoose';
import { Counter } from './certificate.js';

const { Schema, model } = mongoose;
const str = (max = 200) => ({ type: String, trim: true, default: '', maxlength: max });
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/* ---------------- Classroom batch (offline / in-house) ---------------- */
const classBatchSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    trainer: str(100),
    room: str(60),
    whatsappGroup: { type: String, trim: true, default: '', maxlength: 300, match: [/^(https:\/\/\S+)?$/, 'WhatsApp group link must be a full https:// link'] }, // WhatsApp group invite link for this batch's students
    days: { type: [String], enum: WEEKDAYS, default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] },
    startTime: str(5), // "18:00"
    endTime: str(5),
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    capacity: { type: Number, default: 0, min: 0 }, // 0 = no limit
    status: { type: String, enum: ['upcoming', 'running', 'completed'], default: 'running', index: true },
    notes: str(1000),
  },
  { timestamps: true }
);

/* ---------------- Daily attendance (one document per batch per day) ---------------- */
const attendanceSchema = new Schema(
  {
    batch: { type: Schema.Types.ObjectId, ref: 'ClassBatch', required: true, index: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // local (IST) calendar day
    records: {
      type: [{ admission: { type: Schema.Types.ObjectId, ref: 'Admission', required: true }, status: { type: String, enum: ['P', 'A', 'L'], required: true } }],
      default: [],
    },
    topic: str(300), // what was taught
  },
  { timestamps: true }
);
attendanceSchema.index({ batch: 1, date: 1 }, { unique: true });

/* ---------------- Fee payment (receipt) ---------------- */
const feePaymentSchema = new Schema(
  {
    admission: { type: Schema.Types.ObjectId, ref: 'Admission', required: true, index: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    receiptNo: { type: String, required: true, unique: true },
    amount: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: ['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque', 'Online', 'Opening balance'], default: 'Cash' },
    date: { type: Date, required: true, index: true },
    reference: str(100), // UPI ref / cheque no.
    note: str(300),
  },
  { timestamps: true }
);

export const ClassBatch = model('ClassBatch', classBatchSchema);
export const Attendance = model('Attendance', attendanceSchema);
export const FeePayment = model('FeePayment', feePaymentSchema);

export async function nextReceiptNo(prefix = 'VTS') {
  const year = new Date().getFullYear();
  for (;;) {
    const c = await Counter.findOneAndUpdate({ _id: `rcpt-${year}` }, { $inc: { seq: 1 } }, { upsert: true, new: true });
    const no = `${prefix}-R-${year}-${String(c.seq).padStart(4, '0')}`;
    if (!(await FeePayment.exists({ receiptNo: no }))) return no;
  }
}

/* ---------------- date helpers (India time) ---------------- */
/** "YYYY-MM-DD" for a Date in Asia/Kolkata */
export const istDay = (d = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(d);
/** Weekday key (Mon..Sun) for an IST day string */
export const weekdayOf = (day) => WEEKDAYS[(new Date(`${day}T12:00:00+05:30`).getUTCDay() + 6) % 7];
/** Start of an IST day as a Date */
export const istStart = (day) => new Date(`${day}T00:00:00+05:30`);

/**
 * Fee position of one admission.
 * net = total − discount; overdue = instalments due till today − paid.
 */
export function feeStatus(a, paid, today = istDay()) {
  const net = Math.max(0, (a.feeTotal || 0) - (a.discount || 0));
  const balance = Math.max(0, net - paid);
  const inst = [...(a.installments || [])].sort((x, y) => new Date(x.dueDate) - new Date(y.dueDate));
  let cum = 0;
  let dueTillToday = 0;
  let next = null;
  for (const i of inst) {
    cum += i.amount || 0;
    if (istDay(new Date(i.dueDate)) <= today) dueTillToday = cum;
    if (!next && cum > paid) next = { dueDate: i.dueDate, amount: Math.min(i.amount, cum - paid) };
  }
  const overdue = inst.length ? Math.max(0, Math.min(balance, dueTillToday - paid)) : 0;
  return { net, paid, balance, overdue, next };
}
