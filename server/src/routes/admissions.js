import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';
import { Admission, nextEnrollmentNo } from '../models/admission.js';
import { ClassBatch, FeePayment, nextReceiptNo } from '../models/coaching.js';
import { TrainingCertificate, nextCertificateNo } from '../models/certificate.js';
import { User } from '../models/lms.js';
import { Course, Setting, Enquiry } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { protectStudent } from './lms.js';
import { asyncHandler, escapeRegex, HttpError } from '../utils/helpers.js';
import { seal } from '../utils/secretBox.js';
import { notifyAdmission, resendAdmission, notifyReview } from '../utils/notify.js';

const router = Router();
const s = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const oid = (v) => (mongoose.isValidObjectId(v) ? v : null);
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
};
const money = (v) => Math.max(0, Math.round(Number(v) || 0));
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const OPEN = ['pending', 'confirmed']; // a student can't have two open admissions for one course
const prefix = async () => s((await Setting.findOne().select('certificatePrefix').lean())?.certificatePrefix || 'VTS', 20) || 'VTS';

const applicationFields = (b = {}) => ({
  preferredBatch: s(b.preferredBatch, 60),
  mode: s(b.mode, 40),
  qualification: s(b.qualification, 120),
  college: s(b.college, 160),
  city: s(b.city, 80),
  message: s(b.message, 1000),
});

/** Confirming an admission gives it an enrollment no. and admission date if missing */
async function onStatus(a) {
  if (['confirmed', 'completed'].includes(a.status)) {
    if (!a.enrollmentNo) a.enrollmentNo = await nextEnrollmentNo(await prefix());
    if (!a.admissionDate) a.admissionDate = new Date();
  }
}

/* ============================== Student ============================== */
const applyLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 15, message: { message: 'Too many applications, please try later' } });

router.post(
  '/student/admissions',
  applyLimiter,
  protectStudent,
  asyncHandler(async (req, res) => {
    const course = await Course.findOne({ _id: oid(req.body?.courseId), published: true }).lean();
    if (!course) throw new HttpError(404, 'Course not found');
    if (await Admission.exists({ user: req.user._id, course: course._id, status: { $in: OPEN } }))
      throw new HttpError(409, 'You have already applied for this course');
    const a = await Admission.create({ user: req.user._id, course: course._id, courseTitle: course.title, ...applicationFields(req.body) });
    res.status(201).json({ message: 'Application received! Our team will contact you shortly.', admission: a });
  })
);

const studentView = ({ notes, ...a }) => a;

router.get(
  '/student/admissions',
  protectStudent,
  asyncHandler(async (req, res) => {
    const list = await Admission.find({ user: req.user._id, status: { $ne: 'cancelled' } })
      .populate('course', 'title slug icon image duration whatsappGroup')
      .populate('batch', 'whatsappGroup')
      .populate('certificate', 'status')
      .sort({ createdAt: -1 })
      .lean();
    res.json(
      list.map(({ course, batch, ...a }) => ({
        ...studentView(a),
        batch: batch?._id || null,
        course: course && { ...course, whatsappGroup: undefined },
        // group link only once the admission is confirmed
        whatsappGroup: ['confirmed', 'completed'].includes(a.status) ? batch?.whatsappGroup || course?.whatsappGroup || '' : '',
        certificateReleased: a.certificate?.status === 'released',
      }))
    );
  })
);

router.get(
  '/student/admissions/status',
  protectStudent,
  asyncHandler(async (req, res) => {
    const a = await Admission.findOne({ user: req.user._id, course: oid(req.query.course) }).sort({ createdAt: -1 }).select('status enrollmentNo').lean();
    res.json({ status: a?.status || null, enrollmentNo: a?.enrollmentNo || '' });
  })
);

/* ============================== Admin ============================== */
const admin = Router();
admin.use(protect);

admin.get(
  '/admissions',
  asyncHandler(async (req, res) => {
    const q = {};
    if (['pending', 'confirmed', 'completed', 'cancelled'].includes(req.query.status)) q.status = req.query.status;
    if (oid(req.query.course)) q.course = req.query.course;
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      const users = await User.find({ $or: [{ name: rx }, { email: rx }, { phone: rx }] }).select('_id').lean();
      q.$or = [{ user: { $in: users.map((u) => u._id) } }, { enrollmentNo: rx }, { courseTitle: rx }];
    }
    const list = await Admission.find(q).populate('user', 'name email phone').populate('certificate', 'certificateNo status').sort({ createdAt: -1 }).limit(1000).lean();
    const counts = Object.fromEntries((await Admission.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])).map((c) => [c._id, c.n]));
    res.json({ admissions: list, counts });
  })
);

/**
 * Creates an admission for an existing student (userId) or a new/known email (newStudent).
 * Returns { admission, account } – account holds the generated login for new students.
 */
async function createAdmission(b, source = 'admin') {
  const course = await Course.findById(oid(b.courseId)).lean();
  if (!course) throw new HttpError(404, 'Select a classroom course');
  let user;
  let account = null;
  if (oid(b.userId)) {
    user = await User.findById(b.userId);
    if (!user) throw new HttpError(404, 'Student not found');
  } else {
    const email = s(b.newStudent?.email, 150).toLowerCase();
    if (!EMAIL_RX.test(email)) throw new HttpError(400, 'Valid email is required (used as the student login)');
    user = await User.findOne({ email });
    if (!user) {
      const password = b.newStudent?.password?.length >= 6 ? String(b.newStudent.password) : crypto.randomBytes(6).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8);
      user = await User.create({ name: s(b.newStudent?.name, 100) || email, email, phone: s(b.newStudent?.phone, 20), password, tempPassEnc: seal(password) });
      account = { name: user.name, email, phone: user.phone, password };
    }
  }
  if (await Admission.exists({ user: user._id, course: course._id, status: { $in: OPEN } })) throw new HttpError(409, `${user.name} already has an open admission for ${course.title}`);
  const a = new Admission({ user: user._id, course: course._id, courseTitle: course.title, source, status: b.status === 'pending' ? 'pending' : 'confirmed', ...applicationFields(b) });
  await applyAdminFields(a, b);
  await a.save();
  // money taken at the time of admission becomes a proper receipt
  if (a.feePaid > 0) {
    await FeePayment.create({ admission: a._id, user: user._id, receiptNo: await nextReceiptNo(await prefix()), amount: a.feePaid, mode: 'Cash', date: a.admissionDate || new Date(), note: 'Paid at admission' });
  }
  // login details + WhatsApp group by email (pending admissions get it once confirmed)
  if (a.status === 'confirmed' && b.sendEmail !== false) notifyAdmission(a._id);
  else if (b.sendEmail === false) await Admission.updateOne({ _id: a._id }, { $set: { mailedAt: new Date() } });
  return { admission: a, account };
}

admin.post(
  '/admissions',
  asyncHandler(async (req, res) => {
    res.status(201).json(await createAdmission(req.body || {}));
  })
);

/** Enquiry → admission: creates/links the student account, marks the enquiry as converted */
admin.post(
  '/enquiries/:id/convert',
  asyncHandler(async (req, res) => {
    const enquiry = await Enquiry.findById(oid(req.params.id));
    if (!enquiry) throw new HttpError(404, 'Enquiry not found');
    const b = req.body || {};
    const result = await createAdmission(
      {
        ...b,
        newStudent: { name: b.name || enquiry.name, email: b.email || enquiry.email, phone: b.phone || enquiry.phone, password: b.password },
        message: b.message ?? enquiry.message,
      },
      'enquiry'
    );
    enquiry.status = 'converted';
    enquiry.admission = result.admission._id;
    await enquiry.save();
    res.status(201).json(result);
  })
);

async function applyAdminFields(a, b) {
  for (const k of ['batchName', 'mode', 'preferredBatch']) if (b[k] !== undefined) a[k] = s(b[k], 120);
  if (b.batch !== undefined) {
    if (!b.batch) a.batch = null;
    else {
      const batch = await ClassBatch.findById(oid(b.batch)).lean();
      if (!batch) throw new HttpError(404, 'Batch not found');
      if (String(batch.course) !== String(a.course)) throw new HttpError(400, 'This batch belongs to a different course');
      a.batch = batch._id;
      a.batchName = batch.name;
      if (!a.startDate && batch.startDate) a.startDate = batch.startDate;
      if (!a.endDate && batch.endDate) a.endDate = batch.endDate;
    }
  }
  if (b.discount !== undefined) a.discount = money(b.discount);
  if (Array.isArray(b.installments))
    a.installments = b.installments
      .map((i) => ({ dueDate: toDate(i.dueDate), amount: money(i.amount), note: s(i.note, 100) }))
      .filter((i) => i.dueDate && i.amount > 0)
      .slice(0, 36);
  if (b.notes !== undefined) a.notes = s(b.notes, 2000);
  for (const k of ['admissionDate', 'startDate', 'endDate']) if (b[k] !== undefined) a[k] = toDate(b[k]);
  if (b.feeTotal !== undefined) a.feeTotal = money(b.feeTotal);
  // "fees paid" is the sum of receipts once any payment is recorded; before that it can be typed in
  if (b.feePaid !== undefined && !(a._id && (await FeePayment.exists({ admission: a._id })))) a.feePaid = money(b.feePaid);
  if (b.enrollmentNo !== undefined) {
    const no = s(b.enrollmentNo, 60);
    if (no && no !== a.enrollmentNo && (await Admission.exists({ enrollmentNo: no, _id: { $ne: a._id } }))) throw new HttpError(409, `Enrollment no. ${no} is already used`);
    a.enrollmentNo = no;
  }
  if (['pending', 'confirmed', 'completed', 'cancelled'].includes(b.status)) a.status = b.status;
  await onStatus(a);
}

admin.put(
  '/admissions/:id',
  asyncHandler(async (req, res) => {
    const a = await Admission.findById(oid(req.params.id));
    if (!a) throw new HttpError(404, 'Admission not found');
    const wasConfirmed = a.status === 'confirmed';
    const wasStatus = a.status;
    await applyAdminFields(a, req.body || {});
    await a.save();
    if (!wasConfirmed && a.status === 'confirmed' && req.body?.sendEmail !== false) notifyAdmission(a._id);
    if (wasStatus !== 'completed' && a.status === 'completed') notifyReview(a.user, a.courseTitle);
    res.json(a);
  })
);

/* Send the admission email (login + WhatsApp group) again */
admin.post(
  '/admissions/:id/resend-email',
  asyncHandler(async (req, res) => {
    const r = await resendAdmission(oid(req.params.id));
    if (!r?.ok) throw new HttpError(400, r?.skipped ? 'Email is not set up yet (Admin → Email settings)' : `Email failed: ${r?.error || 'unknown error'}`);
    res.json({ message: 'Email sent' });
  })
);

admin.delete(
  '/admissions/:id',
  asyncHandler(async (req, res) => {
    await Admission.findByIdAndDelete(oid(req.params.id));
    res.json({ message: 'Deleted' });
  })
);

/** Creates a DRAFT training certificate pre-filled from the admission */
admin.post(
  '/admissions/:id/certificate',
  asyncHandler(async (req, res) => {
    const a = await Admission.findById(oid(req.params.id)).populate('user', 'name').populate('course', 'title duration');
    if (!a) throw new HttpError(404, 'Admission not found');
    if (a.certificate && (await TrainingCertificate.exists({ _id: a.certificate }))) throw new HttpError(409, 'A certificate already exists for this admission');
    await onStatus(a); // make sure enrollment no. / admission date exist
    const cert = await TrainingCertificate.create({
      certificateNo: await nextCertificateNo(await prefix()),
      user: a.user._id,
      studentName: a.user.name,
      enrollmentNo: a.enrollmentNo,
      courseName: a.course?.title || a.courseTitle,
      duration: a.course?.duration || '',
      mode: a.mode,
      admissionDate: a.admissionDate,
      startDate: a.startDate,
      endDate: a.endDate,
      issueDate: new Date(),
      status: 'draft',
    });
    a.certificate = cert._id;
    if (a.status === 'confirmed') a.status = 'completed';
    await a.save();
    res.status(201).json({ certificate: cert });
  })
);

router.use('/admin', admin);

export default router;
