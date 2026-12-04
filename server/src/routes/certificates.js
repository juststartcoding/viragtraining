import { Router } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { CertificateTemplate, TrainingCertificate, nextCertificateNo, defaultTemplate } from '../models/certificate.js';
import { User } from '../models/lms.js';
import { Course, Setting } from '../models/index.js';
import { protect } from '../middleware/auth.js';
import { protectStudent } from './lms.js';
import { asyncHandler, escapeRegex, HttpError } from '../utils/helpers.js';
import { seal } from '../utils/secretBox.js';
import { notifyReview } from '../utils/notify.js';

const router = Router();
const s = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const oid = (v) => (mongoose.isValidObjectId(v) ? v : null);
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const toDate = (v) => {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d) ? null : d;
};
const tempPassword = () => crypto.randomBytes(6).toString('base64').replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'Virag@123';

async function ensureDefaultTemplate() {
  if (!(await CertificateTemplate.exists({}))) await CertificateTemplate.create(defaultTemplate());
  return (await CertificateTemplate.findOne({ isDefault: true }).lean()) || CertificateTemplate.findOne().lean();
}
const prefix = async () => s((await Setting.findOne().select('certificatePrefix').lean())?.certificatePrefix || 'VTS', 20) || 'VTS';

/** Only the fields that belong on a certificate (whitelisted) */
function certFields(b = {}) {
  const out = {};
  for (const k of ['studentName', 'fatherName', 'enrollmentNo', 'courseName', 'duration', 'mode', 'grade', 'photo']) if (b[k] !== undefined) out[k] = s(b[k], 200);
  if (b.remarks !== undefined) out.remarks = s(b.remarks, 500);
  for (const k of ['admissionDate', 'startDate', 'endDate', 'issueDate']) if (b[k] !== undefined) out[k] = toDate(b[k]);
  if (Array.isArray(b.extraFields)) out.extraFields = b.extraFields.map((f) => ({ key: s(f.key, 40).replace(/[^\w]/g, ''), value: s(f.value, 300) })).filter((f) => f.key);
  if (b.template !== undefined) out.template = oid(b.template);
  if (['draft', 'released', 'revoked'].includes(b.status)) out.status = b.status;
  return out;
}

/** Find a student by email, or create the account (returns generated password for new accounts) */
async function findOrCreateStudent({ name, email, phone, password }) {
  const em = s(email, 150).toLowerCase();
  if (!EMAIL_RX.test(em)) throw new HttpError(400, `Valid email is required for ${name || 'student'} (used as login ID)`);
  let user = await User.findOne({ email: em });
  if (user) return { user, created: false };
  const pw = password && String(password).length >= 6 ? String(password) : tempPassword();
  user = await User.create({ name: s(name, 100) || em, email: em, phone: s(phone, 20), password: pw, tempPassEnc: seal(pw) });
  return { user, created: true, password: pw };
}

const withRelease = (doc, status) => {
  if (status === 'released' && !doc.releasedAt) doc.releasedAt = new Date();
};
/** certificate in hand → good moment to ask for a Google review */
const askReviewIfReleased = (c) => c.status === 'released' && c.user && notifyReview(c.user, c.courseName);

/* ============================== Admin ============================== */
const admin = Router();
admin.use(protect);

/* ---- templates ---- */
admin.get(
  '/certificate-templates',
  asyncHandler(async (_req, res) => {
    await ensureDefaultTemplate();
    res.json(await CertificateTemplate.find().sort({ isDefault: -1, createdAt: 1 }).lean());
  })
);

const templateFields = (b = {}) => {
  const out = {};
  if (b.name !== undefined) out.name = s(b.name, 100) || 'Untitled template';
  for (const k of ['orientation', 'frame', 'dateFormat', 'background', 'frameColor', 'accentColor']) if (b[k] !== undefined) out[k] = s(b[k], 300);
  if (Array.isArray(b.elements)) out.elements = b.elements.slice(0, 60);
  return out;
};

admin.post(
  '/certificate-templates',
  asyncHandler(async (req, res) => {
    const from = oid(req.body?.duplicateOf) && (await CertificateTemplate.findById(req.body.duplicateOf).lean());
    const base = from ? { ...from, _id: undefined, createdAt: undefined, updatedAt: undefined, name: `${from.name} (copy)` } : defaultTemplate();
    const t = await CertificateTemplate.create({ ...base, ...templateFields(req.body), isDefault: false });
    res.status(201).json(t);
  })
);

admin.put(
  '/certificate-templates/:id',
  asyncHandler(async (req, res) => {
    const t = await CertificateTemplate.findById(oid(req.params.id));
    if (!t) throw new HttpError(404, 'Template not found');
    t.set(templateFields(req.body));
    t.markModified('elements');
    await t.save();
    res.json(t);
  })
);

admin.post(
  '/certificate-templates/:id/default',
  asyncHandler(async (req, res) => {
    const t = await CertificateTemplate.findById(oid(req.params.id));
    if (!t) throw new HttpError(404, 'Template not found');
    await CertificateTemplate.updateMany({}, { isDefault: false });
    t.isDefault = true;
    await t.save();
    res.json(t);
  })
);

admin.delete(
  '/certificate-templates/:id',
  asyncHandler(async (req, res) => {
    const t = await CertificateTemplate.findById(oid(req.params.id));
    if (!t) throw new HttpError(404, 'Template not found');
    if ((await CertificateTemplate.countDocuments()) <= 1) throw new HttpError(400, 'At least one template is required');
    await t.deleteOne();
    if (t.isDefault) await CertificateTemplate.findOneAndUpdate({}, { isDefault: true });
    // certificates that used it fall back to the default template
    await TrainingCertificate.updateMany({ template: t._id }, { template: null });
    res.json({ message: 'Deleted' });
  })
);

/* ---- certificates ---- */
admin.get(
  '/certificates/meta',
  asyncHandler(async (_req, res) => {
    const [courses, used] = await Promise.all([Course.find().select('title duration').sort({ order: 1 }).lean(), TrainingCertificate.distinct('courseName')]);
    const names = [...new Set([...courses.map((c) => c.title), ...used])].filter(Boolean);
    res.json({ nextNumber: await nextCertificateNoPreview(), courses: names, durations: Object.fromEntries(courses.map((c) => [c.title, c.duration])) });
  })
);
// Preview only – does not consume a number
async function nextCertificateNoPreview() {
  const year = new Date().getFullYear();
  const c = await mongoose.model('Counter').findById(`cert-${year}`).lean();
  return `${await prefix()}/${year}/${String((c?.seq || 0) + 1).padStart(4, '0')}`;
}

admin.get(
  '/certificates',
  asyncHandler(async (req, res) => {
    const q = {};
    if (['draft', 'released', 'revoked'].includes(req.query.status)) q.status = req.query.status;
    if (typeof req.query.course === 'string' && req.query.course) q.courseName = req.query.course;
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const rx = new RegExp(escapeRegex(req.query.search.trim()), 'i');
      q.$or = [{ studentName: rx }, { certificateNo: rx }, { enrollmentNo: rx }, { courseName: rx }];
    }
    res.json(await TrainingCertificate.find(q).populate('user', 'name email phone').sort({ createdAt: -1 }).limit(1000).lean());
  })
);

admin.post(
  '/certificates',
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    let user;
    let account = null;
    if (oid(b.userId)) {
      user = await User.findById(b.userId);
      if (!user) throw new HttpError(404, 'Student not found');
    } else {
      const r = await findOrCreateStudent({ name: b.newStudent?.name || b.studentName, email: b.newStudent?.email, phone: b.newStudent?.phone, password: b.newStudent?.password });
      user = r.user;
      if (r.created) account = { email: user.email, password: r.password };
    }
    const data = certFields(b);
    if (!data.studentName) data.studentName = user.name;
    if (!data.courseName) throw new HttpError(400, 'Course name is required');
    const certificateNo = s(b.certificateNo, 60) || (await nextCertificateNo(await prefix()));
    if (await TrainingCertificate.exists({ certificateNo })) throw new HttpError(409, `Certificate number ${certificateNo} already exists`);
    const cert = new TrainingCertificate({ ...data, user: user._id, certificateNo });
    withRelease(cert, cert.status);
    await cert.save();
    askReviewIfReleased(cert);
    res.status(201).json({ certificate: cert, account });
  })
);

admin.post(
  '/certificates/bulk-issue',
  asyncHandler(async (req, res) => {
    const b = req.body || {};
    const common = certFields(b);
    if (!common.courseName) throw new HttpError(400, 'Course name is required');
    const rows = Array.isArray(b.students) ? b.students.slice(0, 300) : [];
    if (!rows.length) throw new HttpError(400, 'Add at least one student');
    const pre = await prefix();
    const created = [];
    const accounts = [];
    const errors = [];
    for (const [i, r] of rows.entries()) {
      try {
        const { user, created: isNew, password } = await findOrCreateStudent(r);
        if (isNew) accounts.push({ name: user.name, email: user.email, phone: user.phone, password });
        const cert = new TrainingCertificate({
          ...common,
          ...certFields({ fatherName: r.fatherName, enrollmentNo: r.enrollmentNo, grade: r.grade || b.grade }),
          studentName: s(r.name, 120) || user.name,
          user: user._id,
          certificateNo: await nextCertificateNo(pre),
        });
        withRelease(cert, cert.status);
        await cert.save();
        askReviewIfReleased(cert);
        created.push({ name: cert.studentName, certificateNo: cert.certificateNo });
      } catch (e) {
        errors.push(`Row ${i + 1} (${r.name || r.email || '?'}): ${e.message}`);
      }
    }
    res.status(201).json({ created, accounts, errors });
  })
);

admin.put(
  '/certificates/:id',
  asyncHandler(async (req, res) => {
    const cert = await TrainingCertificate.findById(oid(req.params.id));
    if (!cert) throw new HttpError(404, 'Certificate not found');
    const data = certFields(req.body);
    const no = s(req.body?.certificateNo, 60);
    if (no && no !== cert.certificateNo) {
      if (await TrainingCertificate.exists({ certificateNo: no })) throw new HttpError(409, `Certificate number ${no} already exists`);
      data.certificateNo = no;
    }
    cert.set(data);
    withRelease(cert, cert.status);
    await cert.save();
    askReviewIfReleased(cert);
    res.json(cert);
  })
);

admin.post(
  '/certificates/bulk-status',
  asyncHandler(async (req, res) => {
    const status = req.body?.status;
    if (!['draft', 'released', 'revoked'].includes(status)) throw new HttpError(400, 'Invalid status');
    const ids = (req.body?.ids || []).filter(oid);
    const set = { status, ...(status === 'released' ? { releasedAt: new Date() } : {}) };
    const r = await TrainingCertificate.updateMany({ _id: { $in: ids } }, { $set: set });
    if (status === 'released') (await TrainingCertificate.find({ _id: { $in: ids } }).select('user courseName status').lean()).forEach(askReviewIfReleased);
    res.json({ updated: r.modifiedCount });
  })
);

admin.delete(
  '/certificates/:id',
  asyncHandler(async (req, res) => {
    await TrainingCertificate.findByIdAndDelete(oid(req.params.id));
    res.json({ message: 'Deleted' });
  })
);

router.use('/admin', admin);

/* ============================== Student ============================== */
const withTemplate = async (certs) => {
  const def = await ensureDefaultTemplate();
  const ids = [...new Set(certs.map((c) => String(c.template || '')).filter(Boolean))];
  const map = Object.fromEntries((await CertificateTemplate.find({ _id: { $in: ids } }).lean()).map((t) => [String(t._id), t]));
  return certs.map((c) => ({ ...c, template: map[String(c.template)] || def }));
};

router.get(
  '/student/certificates',
  protectStudent,
  asyncHandler(async (req, res) => {
    const certs = await TrainingCertificate.find({ user: req.user._id, status: 'released' }).sort({ issueDate: -1 }).lean();
    res.json(await withTemplate(certs));
  })
);

/* ============================== Public verification ============================== */
const publicView = ({ user, remarks, ...c }) => c; // never expose the student's account/contact

router.get(
  '/verify-certificate/:code',
  asyncHandler(async (req, res) => {
    const c = await TrainingCertificate.findOne({ code: s(req.params.code, 40), status: { $in: ['released', 'revoked'] } }).lean();
    if (!c) throw new HttpError(404, 'Certificate not found');
    res.json(publicView((await withTemplate([c]))[0]));
  })
);

router.get(
  '/verify-certificate',
  asyncHandler(async (req, res) => {
    const no = s(req.query.no, 60);
    if (!no) throw new HttpError(400, 'Enter a certificate number');
    const c = await TrainingCertificate.findOne({ certificateNo: new RegExp(`^${escapeRegex(no)}$`, 'i'), status: { $in: ['released', 'revoked'] } }).select('code').lean();
    if (!c) throw new HttpError(404, 'No certificate found with this number');
    res.json({ code: c.code });
  })
);

export default router;
