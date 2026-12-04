/**
 * Coaching management: classroom batches, daily attendance, fees (instalments,
 * payments, receipts, dues) and the coaching dashboard.
 */
import { Router } from 'express';
import mongoose from 'mongoose';
import { ClassBatch, Attendance, FeePayment, WEEKDAYS, nextReceiptNo, istDay, weekdayOf, istStart, feeStatus } from '../models/coaching.js';
import { Admission } from '../models/admission.js';
import { Course, Setting, Enquiry } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { protectStudent } from './lms.js';
import { asyncHandler, HttpError } from '../utils/helpers.js';

const router = Router();
const s = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const oid = (v) => (mongoose.isValidObjectId(v) ? v : null);
const DAY_RX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RX = /^([01]\d|2[0-3]):[0-5]\d$/;
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
};
const money = (v) => Math.max(0, Math.round(Number(v) || 0));
const ACTIVE = ['confirmed', 'completed'];
const prefix = async () => s((await Setting.findOne().select('certificatePrefix').lean())?.certificatePrefix || 'VTS', 20) || 'VTS';

/** Is there a class for this batch on this IST day? */
const hasClassOn = (b, day) =>
  b.status !== 'completed' && (b.days || []).includes(weekdayOf(day)) && (!b.startDate || istDay(b.startDate) <= day) && (!b.endDate || istDay(b.endDate) >= day);

async function paidMap(admissionIds) {
  const rows = await FeePayment.aggregate([{ $match: { admission: { $in: admissionIds } } }, { $group: { _id: '$admission', total: { $sum: '$amount' } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.total]));
}
async function syncPaid(admissionId) {
  const [r] = await FeePayment.aggregate([{ $match: { admission: new mongoose.Types.ObjectId(String(admissionId)) } }, { $group: { _id: null, total: { $sum: '$amount' } } }]);
  await Admission.updateOne({ _id: admissionId }, { feePaid: r?.total || 0 });
}
/** Attendance counts per admission for a batch */
async function attendanceSummary(batchId) {
  const rows = await Attendance.aggregate([
    { $match: { batch: new mongoose.Types.ObjectId(String(batchId)) } },
    { $unwind: '$records' },
    { $group: { _id: { a: '$records.admission', s: '$records.status' }, n: { $sum: 1 } } },
  ]);
  const out = {};
  for (const r of rows) {
    const k = String(r._id.a);
    out[k] ||= { P: 0, A: 0, L: 0 };
    out[k][r._id.s] = r.n;
  }
  for (const v of Object.values(out)) v.pct = v.P + v.A ? Math.round((v.P / (v.P + v.A)) * 100) : null;
  return out;
}

/* ============================== Admin ============================== */
const admin = Router();
admin.use(protect);

/* ---------------- batches ---------------- */
const batchFields = (b = {}) => {
  const out = {};
  if (b.name !== undefined) out.name = s(b.name, 120);
  for (const k of ['trainer', 'room']) if (b[k] !== undefined) out[k] = s(b[k], 100);
  if (b.notes !== undefined) out.notes = s(b.notes, 1000);
  if (b.whatsappGroup !== undefined) out.whatsappGroup = s(b.whatsappGroup, 300);
  for (const k of ['startTime', 'endTime']) if (b[k] !== undefined) out[k] = TIME_RX.test(b[k]) ? b[k] : '';
  for (const k of ['startDate', 'endDate']) if (b[k] !== undefined) out[k] = toDate(b[k]);
  if (Array.isArray(b.days)) out.days = WEEKDAYS.filter((d) => b.days.includes(d));
  if (b.capacity !== undefined) out.capacity = money(b.capacity);
  if (['upcoming', 'running', 'completed'].includes(b.status)) out.status = b.status;
  if (oid(b.course)) out.course = b.course;
  return out;
};

admin.get(
  '/class-batches',
  asyncHandler(async (req, res) => {
    const q = {};
    if (oid(req.query.course)) q.course = req.query.course;
    if (['upcoming', 'running', 'completed'].includes(req.query.status)) q.status = req.query.status;
    const batches = await ClassBatch.find(q).populate('course', 'title').sort({ status: 1, startDate: -1 }).lean();
    const counts = Object.fromEntries(
      (await Admission.aggregate([{ $match: { batch: { $in: batches.map((b) => b._id) }, status: { $in: ACTIVE } } }, { $group: { _id: '$batch', n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n])
    );
    const today = istDay();
    const taken = new Set((await Attendance.find({ date: today, batch: { $in: batches.map((b) => b._id) } }).select('batch').lean()).map((a) => String(a.batch)));
    res.json(batches.map((b) => ({ ...b, students: counts[String(b._id)] || 0, classToday: hasClassOn(b, today), attendanceToday: taken.has(String(b._id)) })));
  })
);

admin.post(
  '/class-batches',
  asyncHandler(async (req, res) => {
    const data = batchFields(req.body);
    if (!data.name) throw new HttpError(400, 'Batch name is required');
    if (!data.course || !(await Course.exists({ _id: data.course }))) throw new HttpError(400, 'Select the course');
    res.status(201).json(await ClassBatch.create(data));
  })
);

admin.put(
  '/class-batches/:id',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.params.id));
    if (!b) throw new HttpError(404, 'Batch not found');
    const data = batchFields(req.body);
    if (data.course && String(data.course) !== String(b.course) && (await Admission.exists({ batch: b._id })))
      throw new HttpError(400, 'Students are assigned to this batch – the course cannot be changed');
    b.set(data);
    await b.save();
    await Admission.updateMany({ batch: b._id }, { batchName: b.name });
    res.json(b);
  })
);

admin.delete(
  '/class-batches/:id',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.params.id));
    if (!b) throw new HttpError(404, 'Batch not found');
    if (await Attendance.exists({ batch: b._id })) throw new HttpError(400, 'Attendance exists for this batch. Mark it “completed” instead of deleting.');
    await Admission.updateMany({ batch: b._id }, { batch: null, batchName: '' });
    await b.deleteOne();
    res.json({ message: 'Deleted' });
  })
);

admin.get(
  '/class-batches/:id',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.params.id)).populate('course', 'title').lean();
    if (!b) throw new HttpError(404, 'Batch not found');
    const [students, unassigned, att, days] = await Promise.all([
      Admission.find({ batch: b._id, status: { $in: ACTIVE } }).populate('user', 'name email phone').sort({ createdAt: 1 }).lean(),
      Admission.find({ course: b.course._id, status: { $in: ACTIVE }, batch: null }).populate('user', 'name email phone').lean(),
      attendanceSummary(b._id),
      Attendance.countDocuments({ batch: b._id }),
    ]);
    const paid = await paidMap(students.map((a) => a._id));
    res.json({
      batch: { ...b, classToday: hasClassOn(b, istDay()) },
      classesHeld: days,
      students: students.map((a) => ({ ...a, attendance: att[String(a._id)] || { P: 0, A: 0, L: 0, pct: null }, fees: feeStatus(a, paid[String(a._id)] ?? a.feePaid ?? 0) })),
      unassigned,
    });
  })
);

admin.post(
  '/class-batches/:id/students',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.params.id)).lean();
    if (!b) throw new HttpError(404, 'Batch not found');
    const ids = (req.body?.admissionIds || []).filter(oid);
    const r = await Admission.updateMany({ _id: { $in: ids }, course: b.course }, { batch: b._id, batchName: b.name });
    // fill training dates from the batch where missing
    if (b.startDate) await Admission.updateMany({ _id: { $in: ids }, startDate: null }, { startDate: b.startDate });
    if (b.endDate) await Admission.updateMany({ _id: { $in: ids }, endDate: null }, { endDate: b.endDate });
    res.json({ assigned: r.modifiedCount });
  })
);

admin.delete(
  '/class-batches/:id/students/:admissionId',
  asyncHandler(async (req, res) => {
    await Admission.updateOne({ _id: oid(req.params.admissionId), batch: oid(req.params.id) }, { batch: null, batchName: '' });
    res.json({ message: 'Removed from batch' });
  })
);

/* ---------------- attendance ---------------- */
admin.get(
  '/attendance',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.query.batch)).populate('course', 'title').lean();
    if (!b) throw new HttpError(404, 'Batch not found');
    const date = DAY_RX.test(req.query.date) ? req.query.date : istDay();
    const [students, sheet] = await Promise.all([
      Admission.find({ batch: b._id, status: { $in: ACTIVE } }).populate('user', 'name phone').sort({ createdAt: 1 }).lean(),
      Attendance.findOne({ batch: b._id, date }).lean(),
    ]);
    const marks = Object.fromEntries((sheet?.records || []).map((r) => [String(r.admission), r.status]));
    res.json({
      batch: b,
      date,
      saved: !!sheet,
      topic: sheet?.topic || '',
      isClassDay: hasClassOn(b, date),
      students: students.map((a) => ({ admission: a._id, name: a.user?.name, phone: a.user?.phone, enrollmentNo: a.enrollmentNo, status: marks[String(a._id)] || null })),
    });
  })
);

admin.put(
  '/attendance',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.body?.batch)).lean();
    if (!b) throw new HttpError(404, 'Batch not found');
    const date = req.body?.date;
    if (!DAY_RX.test(date)) throw new HttpError(400, 'Invalid date');
    if (date > istDay()) throw new HttpError(400, 'Attendance cannot be marked for a future date');
    const allowed = new Set((await Admission.find({ batch: b._id }).select('_id').lean()).map((a) => String(a._id)));
    const records = (req.body?.records || [])
      .filter((r) => allowed.has(String(r.admission)) && ['P', 'A', 'L'].includes(r.status))
      .map((r) => ({ admission: r.admission, status: r.status }));
    const doc = await Attendance.findOneAndUpdate({ batch: b._id, date }, { records, topic: s(req.body?.topic, 300) }, { upsert: true, new: true, runValidators: true });
    res.json(doc);
  })
);

/** Monthly register: one row per student, one column per class day */
admin.get(
  '/attendance/register',
  asyncHandler(async (req, res) => {
    const b = await ClassBatch.findById(oid(req.query.batch)).populate('course', 'title').lean();
    if (!b) throw new HttpError(404, 'Batch not found');
    const month = /^\d{4}-\d{2}$/.test(req.query.month) ? req.query.month : istDay().slice(0, 7);
    const sheets = await Attendance.find({ batch: b._id, date: { $gte: `${month}-01`, $lte: `${month}-31` } }).sort({ date: 1 }).lean();
    const students = await Admission.find({ batch: b._id }).populate('user', 'name').sort({ createdAt: 1 }).lean();
    const rows = students.map((a) => {
      const marks = {};
      const c = { P: 0, A: 0, L: 0 };
      for (const sh of sheets) {
        const r = sh.records.find((x) => String(x.admission) === String(a._id));
        if (r) {
          marks[sh.date] = r.status;
          c[r.status] += 1;
        }
      }
      return { admission: a._id, name: a.user?.name, enrollmentNo: a.enrollmentNo, status: a.status, marks, ...c, pct: c.P + c.A ? Math.round((c.P / (c.P + c.A)) * 100) : null };
    });
    res.json({ batch: b, month, days: sheets.map((x) => ({ date: x.date, topic: x.topic })), rows });
  })
);

/* ---------------- fees ---------------- */
async function feeDetail(id) {
  const a = await Admission.findById(oid(id)).populate('user', 'name email phone').populate('course', 'title').populate('batch', 'name').lean();
  if (!a) throw new HttpError(404, 'Admission not found');
  const payments = await FeePayment.find({ admission: a._id }).sort({ date: -1, createdAt: -1 }).lean();
  const paid = payments.reduce((n, p) => n + p.amount, 0);
  return { admission: a, payments, status: feeStatus(a, payments.length ? paid : a.feePaid || 0) };
}

admin.get('/admissions/:id/fees', asyncHandler(async (req, res) => res.json(await feeDetail(req.params.id))));

admin.put(
  '/admissions/:id/fee-plan',
  asyncHandler(async (req, res) => {
    const a = await Admission.findById(oid(req.params.id));
    if (!a) throw new HttpError(404, 'Admission not found');
    const b = req.body || {};
    if (b.feeTotal !== undefined) a.feeTotal = money(b.feeTotal);
    if (b.discount !== undefined) a.discount = Math.min(money(b.discount), a.feeTotal);
    if (Array.isArray(b.installments))
      a.installments = b.installments
        .map((i) => ({ dueDate: toDate(i.dueDate), amount: money(i.amount), note: s(i.note, 100) }))
        .filter((i) => i.dueDate && i.amount > 0)
        .slice(0, 36);
    await a.save();
    res.json(await feeDetail(a._id));
  })
);

admin.post(
  '/admissions/:id/payments',
  asyncHandler(async (req, res) => {
    const a = await Admission.findById(oid(req.params.id));
    if (!a) throw new HttpError(404, 'Admission not found');
    const amount = money(req.body?.amount);
    if (!amount) throw new HttpError(400, 'Enter the amount received');
    const day = DAY_RX.test(req.body?.date) ? req.body.date : istDay();
    const pre = await prefix();
    // Fees typed in before receipts existed become an "opening balance" receipt, so totals stay right
    if (a.feePaid > 0 && !(await FeePayment.exists({ admission: a._id }))) {
      await FeePayment.create({ admission: a._id, user: a.user, receiptNo: await nextReceiptNo(pre), amount: a.feePaid, mode: 'Opening balance', date: a.admissionDate || a.createdAt, note: 'Fees recorded before receipts' });
    }
    const modes = FeePayment.schema.path('mode').enumValues;
    const p = await FeePayment.create({
      admission: a._id,
      user: a.user,
      receiptNo: await nextReceiptNo(pre),
      amount,
      mode: modes.includes(req.body?.mode) ? req.body.mode : 'Cash',
      date: new Date(`${day}T12:00:00+05:30`),
      reference: s(req.body?.reference, 100),
      note: s(req.body?.note, 300),
    });
    await syncPaid(a._id);
    res.status(201).json({ payment: p, ...(await feeDetail(a._id)) });
  })
);

admin.delete(
  '/payments/:id',
  asyncHandler(async (req, res) => {
    const p = await FeePayment.findByIdAndDelete(oid(req.params.id));
    if (!p) throw new HttpError(404, 'Payment not found');
    await syncPaid(p.admission);
    res.json({ message: 'Payment deleted' });
  })
);

/** Collection report */
admin.get(
  '/payments',
  asyncHandler(async (req, res) => {
    const from = DAY_RX.test(req.query.from) ? req.query.from : `${istDay().slice(0, 7)}-01`;
    const to = DAY_RX.test(req.query.to) ? req.query.to : istDay();
    const q = { date: { $gte: istStart(from), $lte: new Date(`${to}T23:59:59.999+05:30`) } };
    if (typeof req.query.mode === 'string' && req.query.mode) q.mode = req.query.mode;
    const list = await FeePayment.find(q).populate('user', 'name phone').populate('admission', 'courseTitle enrollmentNo batchName').sort({ date: -1, createdAt: -1 }).limit(2000).lean();
    const byMode = {};
    for (const p of list) byMode[p.mode] = (byMode[p.mode] || 0) + p.amount;
    // opening balances are money taken before receipts existed – not new collection
    res.json({ from, to, payments: list, total: list.filter((p) => p.mode !== 'Opening balance').reduce((n, p) => n + p.amount, 0), byMode });
  })
);

/** Students with fees outstanding */
admin.get(
  '/fees/dues',
  asyncHandler(async (req, res) => {
    const q = { status: { $in: ACTIVE }, feeTotal: { $gt: 0 } };
    if (oid(req.query.batch)) q.batch = req.query.batch;
    if (oid(req.query.course)) q.course = req.query.course;
    const list = await Admission.find(q).populate('user', 'name phone email').lean();
    const paid = await paidMap(list.map((a) => a._id));
    const today = istDay();
    const rows = list
      .map((a) => ({ ...a, fees: feeStatus(a, paid[String(a._id)] ?? a.feePaid ?? 0, today) }))
      .filter((a) => a.fees.balance > 0)
      .sort((x, y) => y.fees.overdue - x.fees.overdue || y.fees.balance - x.fees.balance);
    res.json({ rows, totalBalance: rows.reduce((n, r) => n + r.fees.balance, 0), totalOverdue: rows.reduce((n, r) => n + r.fees.overdue, 0) });
  })
);

/* ---------------- receipt ---------------- */
async function receiptData(p) {
  const a = await Admission.findById(p.admission).populate('course', 'title').lean();
  const set = (await Setting.findOne().lean()) || {};
  // total paid up to and including this receipt (in date, then entry order)
  const ordered = (await FeePayment.find({ admission: p.admission }).lean()).sort((x, y) => x.date - y.date || x.createdAt - y.createdAt);
  const upto = ordered.findIndex((x) => String(x._id) === String(p._id));
  const paidTillThis = ordered.slice(0, upto + 1).reduce((n, x) => n + x.amount, 0);
  const net = Math.max(0, (a?.feeTotal || 0) - (a?.discount || 0));
  return {
    receiptNo: p.receiptNo,
    date: p.date,
    amount: p.amount,
    mode: p.mode,
    reference: p.reference,
    note: p.note,
    student: { name: p.user?.name, phone: p.user?.phone, email: p.user?.email },
    course: a?.course?.title || a?.courseTitle,
    enrollmentNo: a?.enrollmentNo,
    batch: a?.batchName,
    totals: { net, paid: paidTillThis, balance: Math.max(0, net - paidTillThis) },
    institute: { name: set.siteName, address: set.address, phone: set.phone, email: set.email, logo: set.logo },
  };
}

admin.get(
  '/payments/:id/receipt',
  asyncHandler(async (req, res) => {
    const p = await FeePayment.findById(oid(req.params.id)).populate('user', 'name phone email').lean();
    if (!p) throw new HttpError(404, 'Receipt not found');
    res.json(await receiptData(p));
  })
);

/* ---------------- dashboard ---------------- */
admin.get(
  '/coaching-stats',
  asyncHandler(async (_req, res) => {
    const today = istDay();
    const monthStart = istStart(`${today.slice(0, 7)}-01`);
    const batches = await ClassBatch.find({ status: { $ne: 'completed' } }).populate('course', 'title').lean();
    const todays = batches.filter((b) => hasClassOn(b, today)).sort((x, y) => (x.startTime || '').localeCompare(y.startTime || ''));
    const taken = new Set((await Attendance.find({ date: today, batch: { $in: todays.map((b) => b._id) } }).select('batch').lean()).map((a) => String(a.batch)));
    const sizes = Object.fromEntries(
      (await Admission.aggregate([{ $match: { batch: { $in: todays.map((b) => b._id) }, status: { $in: ACTIVE } } }, { $group: { _id: '$batch', n: { $sum: 1 } } }])).map((r) => [String(r._id), r.n])
    );
    const sum = async (from) => (await FeePayment.aggregate([{ $match: { date: { $gte: from }, mode: { $ne: 'Opening balance' } } }, { $group: { _id: null, t: { $sum: '$amount' } } }]))[0]?.t || 0;
    const active = await Admission.find({ status: { $in: ACTIVE }, feeTotal: { $gt: 0 } }).lean();
    const paid = await paidMap(active.map((a) => a._id));
    let dues = 0;
    let overdue = 0;
    let overdueStudents = 0;
    for (const a of active) {
      const f = feeStatus(a, paid[String(a._id)] ?? a.feePaid ?? 0, today);
      dues += f.balance;
      overdue += f.overdue;
      if (f.overdue > 0) overdueStudents += 1;
    }
    const endToday = new Date(`${today}T23:59:59+05:30`);
    res.json({
      today,
      todayClasses: todays.map((b) => ({ _id: b._id, name: b.name, course: b.course?.title, startTime: b.startTime, endTime: b.endTime, trainer: b.trainer, room: b.room, students: sizes[String(b._id)] || 0, attendanceTaken: taken.has(String(b._id)) })),
      collectedToday: await sum(istStart(today)),
      collectedMonth: await sum(monthStart),
      dues,
      overdue,
      overdueStudents,
      activeStudents: await Admission.countDocuments({ status: 'confirmed' }),
      runningBatches: batches.filter((b) => b.status === 'running').length,
      followUpsDue: await Enquiry.countDocuments({ followUpAt: { $ne: null, $lte: endToday }, status: { $in: ['new', 'contacted'] } }),
      newEnquiries: await Enquiry.countDocuments({ status: 'new' }),
    });
  })
);

router.use('/admin', admin);

/* ============================== Student ============================== */
router.get(
  '/student/coaching',
  protectStudent,
  asyncHandler(async (req, res) => {
    const list = await Admission.find({ user: req.user._id, status: { $in: ACTIVE } }).populate('batch').populate('course', 'title whatsappGroup').lean();
    const out = [];
    for (const a of list) {
      const sheets = a.batch ? await Attendance.find({ batch: a.batch._id, 'records.admission': a._id }).sort({ date: -1 }).lean() : [];
      const recs = sheets.map((sh) => ({ date: sh.date, topic: sh.topic, status: sh.records.find((r) => String(r.admission) === String(a._id))?.status }));
      const c = { P: 0, A: 0, L: 0 };
      recs.forEach((r) => (c[r.status] += 1));
      const payments = await FeePayment.find({ admission: a._id }).sort({ date: -1 }).select('receiptNo date amount mode').lean();
      out.push({
        _id: a._id,
        course: a.course?.title || a.courseTitle,
        enrollmentNo: a.enrollmentNo,
        whatsappGroup: a.batch?.whatsappGroup || a.course?.whatsappGroup || '',
        batch: a.batch && { name: a.batch.name, days: a.batch.days, startTime: a.batch.startTime, endTime: a.batch.endTime, trainer: a.batch.trainer, room: a.batch.room },
        attendance: { ...c, pct: c.P + c.A ? Math.round((c.P / (c.P + c.A)) * 100) : null, recent: recs.slice(0, 40) },
        fees: { ...feeStatus(a, payments.length ? payments.reduce((n, p) => n + p.amount, 0) : a.feePaid || 0), feeTotal: a.feeTotal, discount: a.discount, installments: a.installments, payments },
      });
    }
    res.json(out);
  })
);

router.get(
  '/student/receipts/:id',
  protectStudent,
  asyncHandler(async (req, res) => {
    const p = await FeePayment.findOne({ _id: oid(req.params.id), user: req.user._id }).populate('user', 'name phone email').lean();
    if (!p) throw new HttpError(404, 'Receipt not found');
    res.json(await receiptData(p));
  })
);

export default router;
