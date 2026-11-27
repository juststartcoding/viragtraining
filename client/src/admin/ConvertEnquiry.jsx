import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaUserGraduate, FaCopy, FaWhatsapp } from 'react-icons/fa';
import { api, useApi, errMsg } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { Modal } from '../components/lms';

const today = () => new Date().toISOString().slice(0, 10);
const norm = (t = '') => t.toLowerCase().replace(/[^a-z0-9+]/g, '');
const waLink = (phone = '', text = '') => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`;
};

/** Enquiry → classroom course admission (creates the student login if needed) */
export default function ConvertEnquiry({ enquiry, onClose, onDone }) {
  const { settings } = useSettings();
  const { data: courses, loading } = useApi('/courses/admin/all', []);
  // pre-select the course the visitor was interested in (if it matches a classroom course)
  const guess = (list) => list.find((c) => norm(c.title) === norm(enquiry.interest))?._id || list.find((c) => enquiry.interest && norm(c.title).includes(norm(enquiry.interest)))?._id || '';
  const [f, setF] = useState({
    courseId: '', name: enquiry.name || '', email: enquiry.email || '', phone: enquiry.phone || '', password: '',
    status: 'confirmed', batchName: '', admissionDate: today(), feeTotal: '', feePaid: '',
  });
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const courseId = f.courseId || guess(courses);

  const submit = async (e) => {
    e.preventDefault();
    if (!courseId) return toast.error('Select the course');
    setBusy(true);
    try {
      const { data } = await api.post(`/admin/enquiries/${enquiry._id}/convert`, { ...f, courseId, admissionDate: f.status === 'confirmed' ? f.admissionDate : '' });
      toast.success(f.status === 'confirmed' ? 'Admission confirmed' : 'Admission created (pending)');
      if (data.account) setAccount(data.account);
      else onDone();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    const msg = `Hello ${account.name}, welcome to ${settings.siteName}! Your admission is done.\nStudent login: ${location.origin}/login\nEmail: ${account.email}\nPassword: ${account.password}`;
    return (
      <Modal onClose={onDone}>
        <h3 className="text-xl">Admission created</h3>
        <p className="mt-1 text-sm text-slate-500">A student account was created. Share the login – the password is shown only once.</p>
        <pre className="mt-4 whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm">{msg}</pre>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => navigator.clipboard.writeText(msg).then(() => toast.success('Copied'))} className="btn btn-outline btn-sm"><FaCopy /> Copy</button>
          {account.phone && <a href={waLink(account.phone, msg)} target="_blank" rel="noreferrer" className="btn btn-sm bg-[#25D366] text-white"><FaWhatsapp /> WhatsApp</a>}
          <button onClick={onDone} className="btn btn-primary btn-sm">Done</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <h3 className="flex items-center gap-2 pr-8 text-xl"><FaUserGraduate className="text-brand-600" /> Convert to admission</h3>
        {enquiry.interest && <p className="text-xs text-slate-500">Enquired for: <b>{enquiry.interest}</b></p>}
        <label className="block text-sm">Classroom course *
          <select className="input mt-1" required value={courseId} onChange={set('courseId')} disabled={loading}>
            <option value="">{loading ? 'Loading courses…' : courses.length ? 'Select course' : 'No classroom courses – add them in Courses'}</option>
            {courses.map((c) => <option key={c._id} value={c._id}>{c.title}{c.published ? '' : ' (hidden)'}</option>)}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <input className="input" required placeholder="Student name" value={f.name} onChange={set('name')} />
          <input className="input" placeholder="Phone" value={f.phone} onChange={set('phone')} />
          <input className="input col-span-2" type="email" required placeholder="Email (student login ID) *" value={f.email} onChange={set('email')} />
        </div>
        {!enquiry.email && <p className="text-xs text-amber-700">This enquiry has no email. Add the student’s email – it becomes their login ID.</p>}
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">Status
            <select className="input mt-1" value={f.status} onChange={set('status')}>
              <option value="confirmed">Confirmed (admission done)</option>
              <option value="pending">Pending (to be confirmed)</option>
            </select>
          </label>
          {f.status === 'confirmed' && (
            <label className="block text-sm">Admission date
              <input type="date" className="input mt-1" value={f.admissionDate} onChange={set('admissionDate')} />
            </label>
          )}
          <input className="input" placeholder="Batch (e.g. Evening 6–8 PM)" value={f.batchName} onChange={set('batchName')} />
          <input className="input" placeholder="Password (empty = auto)" value={f.password} onChange={set('password')} />
          <input type="number" min={0} className="input" placeholder="Total fees ₹" value={f.feeTotal} onChange={set('feeTotal')} />
          <input type="number" min={0} className="input" placeholder="Fees paid ₹" value={f.feePaid} onChange={set('feePaid')} />
        </div>
        <button disabled={busy || !courses.length} className="btn btn-primary w-full">{busy ? 'Creating…' : 'Create admission'}</button>
        <p className="text-center text-xs text-slate-400">If a student with this email already exists, the admission is added to their account.</p>
      </form>
    </Modal>
  );
}
