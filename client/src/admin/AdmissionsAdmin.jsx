import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaSearch, FaEdit, FaTrash, FaCheck, FaAward, FaWhatsapp, FaTimes, FaCopy, FaPhoneAlt, FaRupeeSign, FaEnvelope } from 'react-icons/fa';
import FeeDrawer from './coaching/FeeDrawer';
import { api, useApi, errMsg } from '../lib/api';
import { fmtDate, rupees } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import { Loader } from '../components/ui';

const STATUS = {
  pending: ['Pending', 'bg-amber-50 text-amber-700'],
  confirmed: ['Confirmed', 'bg-emerald-50 text-emerald-700'],
  completed: ['Completed', 'bg-brand-50 text-brand-700'],
  cancelled: ['Cancelled', 'bg-slate-100 text-slate-500'],
};
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const wa = (phone = '', text = '') => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

function Drawer({ title, onClose, children, footer }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close"><FaTimes /></button>
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-6">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">{footer}</div>}
      </div>
    </div>
  );
}
const L = ({ label, children, className = '' }) => (
  <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>
);

function AdminFields({ f, set, courseId, fees = true }) {
  const { data: batches } = useApi(courseId ? `/admin/class-batches?course=${courseId}` : null, []);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <L label="Status">
        <select className="input" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          {Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </L>
      <L label="Enrollment no."><input className="input" placeholder="Auto on confirm" value={f.enrollmentNo} onChange={(e) => set({ enrollmentNo: e.target.value })} /></L>
      <L label="Batch">
        <select className="input" value={f.batch || ''} onChange={(e) => set({ batch: e.target.value })}>
          <option value="">{batches.length ? 'Not assigned yet' : 'No batch for this course – create one in Batches'}</option>
          {batches.map((b) => <option key={b._id} value={b._id}>{b.name} ({b.status}{b.capacity ? `, ${b.students}/${b.capacity}` : ''})</option>)}
        </select>
      </L>
      <L label="Mode"><input className="input" placeholder="Classroom / Online" value={f.mode} onChange={(e) => set({ mode: e.target.value })} /></L>
      <L label="Admission date"><input type="date" className="input" value={f.admissionDate} onChange={(e) => set({ admissionDate: e.target.value })} /></L>
      <L label="Training start date"><input type="date" className="input" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} /></L>
      <L label="Training end date"><input type="date" className="input" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} /></L>
      <div />
      {fees && <L label="Total fees (₹)"><input type="number" min={0} className="input" value={f.feeTotal} onChange={(e) => set({ feeTotal: e.target.value })} /></L>}
      {fees && <L label="Fees paid now (₹)"><input type="number" min={0} className="input" value={f.feePaid} onChange={(e) => set({ feePaid: e.target.value })} /></L>}
      <L label="Internal notes (not shown to the student)" className="sm:col-span-2"><textarea className="input" rows={3} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></L>
    </div>
  );
}

const toForm = (a = {}) => ({
  status: a.status || 'confirmed', enrollmentNo: a.enrollmentNo || '', batch: a.batch || '', mode: a.mode || '', notes: a.notes || '',
  admissionDate: day(a.admissionDate), startDate: day(a.startDate), endDate: day(a.endDate), feeTotal: a.feeTotal || 0, feePaid: a.feePaid || 0,
});

function EditAdmission({ a, onClose, onSaved }) {
  const [f, setF] = useState(toForm(a));
  const [busy, setBusy] = useState(false);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    setBusy(true);
    try {
      const { feeTotal, feePaid, ...rest } = f; // fees are managed in the Fees drawer
      await api.put(`/admin/admissions/${a._id}`, rest);
      toast.success('Admission updated');
      onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const u = a.user || {};
  return (
    <Drawer title={`${u.name} – ${a.courseTitle}`} onClose={onClose} footer={<><button onClick={onClose} className="btn btn-outline">Cancel</button><button disabled={busy} onClick={save} className="btn btn-primary">{busy ? 'Saving...' : 'Save'}</button></>}>
      <div className="rounded-xl bg-slate-50 p-4 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <b className="text-slate-900">{u.name}</b>
          <span className="text-slate-500">{u.email}</span>
          {u.phone && <a href={`tel:${u.phone}`} className="flex items-center gap-1 text-brand-600"><FaPhoneAlt className="text-xs" /> {u.phone}</a>}
          {u.phone && <a href={wa(u.phone)} target="_blank" rel="noreferrer" className="text-green-600" aria-label="WhatsApp"><FaWhatsapp /></a>}
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-xs">
          {[['Applied', fmtDate(a.createdAt)], ['Source', a.source], ['Preferred batch', a.preferredBatch], ['Mode wanted', a.mode], ['Qualification', a.qualification], ['College', a.college], ['City', a.city]].filter(([, v]) => v).map(([k, v]) => (
            <div key={k} className="flex gap-2"><dt className="text-slate-500">{k}:</dt><dd className="font-medium text-slate-800">{v}</dd></div>
          ))}
        </dl>
        {a.message && <p className="mt-3 whitespace-pre-line text-slate-700">“{a.message}”</p>}
      </div>
      <AdminFields f={f} set={set} courseId={a.course} fees={false} />
      <p className="text-xs text-slate-500">Fees, instalments and receipts are managed with the <b>Fees</b> button in the list.</p>
    </Drawer>
  );
}

function AddAdmission({ courses, onClose, onSaved }) {
  const { settings } = useSettings();
  const [mode, setMode] = useState('existing');
  const [q, setQ] = useState('');
  const { data: found } = useApi(mode === 'existing' && q.trim().length >= 2 ? `/admin/students?search=${encodeURIComponent(q.trim())}` : null, []);
  const [student, setStudent] = useState(null);
  const [ns, setNs] = useState({ name: '', email: '', phone: '', password: '' });
  const [courseId, setCourseId] = useState(courses[0]?._id || '');
  const [f, setF] = useState({ ...toForm(), admissionDate: day(new Date()) });
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(null);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const save = async () => {
    if (mode === 'existing' && !student) return toast.error('Select a student or switch to “New student”');
    setBusy(true);
    try {
      const { data } = await api.post('/admin/admissions', { ...f, courseId, ...(mode === 'existing' ? { userId: student._id } : { newStudent: ns }) });
      toast.success('Admission added');
      if (data.account) setAccount(data.account);
      else onSaved();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    const msg = `Hello ${account.name}, welcome to ${settings.siteName}! Your student login:\n${location.origin}/login\nEmail: ${account.email}\nPassword: ${account.password}`;
    return (
      <Drawer title="Student account created" onClose={onSaved} footer={<button onClick={onSaved} className="btn btn-primary">Done</button>}>
        <p className="text-sm text-slate-600">The password is shown only once. If email is set up, the student also gets these details by email once the admission is confirmed.</p>
        <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm">{msg}</pre>
        <div className="flex gap-2">
          <button onClick={() => navigator.clipboard.writeText(msg).then(() => toast.success('Copied'))} className="btn btn-outline"><FaCopy /> Copy</button>
          {account.phone && <a href={wa(account.phone, msg)} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-white"><FaWhatsapp /> WhatsApp</a>}
        </div>
      </Drawer>
    );
  }

  return (
    <Drawer title="Add admission" onClose={onClose} footer={<><button onClick={onClose} className="btn btn-outline">Cancel</button><button disabled={busy} onClick={save} className="btn btn-primary">{busy ? 'Saving...' : 'Add admission'}</button></>}>
      <div className="flex gap-2">
        {[['existing', 'Existing student'], ['new', 'New student']].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setMode(k)} className={`btn btn-sm ${mode === k ? 'btn-primary' : 'btn-outline'}`}>{l}</button>
        ))}
      </div>
      {mode === 'existing' ? (
        student ? (
          <div className="flex items-center justify-between rounded-xl bg-brand-50 p-3 text-sm">
            <span><b>{student.name}</b> <span className="text-slate-500">· {student.email}</span></span>
            <button type="button" onClick={() => setStudent(null)} className="text-xs font-semibold text-brand-700">Change</button>
          </div>
        ) : (
          <div>
            <div className="relative"><FaSearch className="absolute left-4 top-3.5 text-slate-400" /><input className="input pl-10" placeholder="Search by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <ul className="mt-2 max-h-44 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
              {found.slice(0, 20).map((s) => (
                <li key={s._id}><button type="button" onClick={() => setStudent(s)} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50"><b>{s.name}</b> <span className="text-slate-500">· {s.email} · {s.phone}</span></button></li>
              ))}
            </ul>
          </div>
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <input className="input" placeholder="Full name *" value={ns.name} onChange={(e) => setNs({ ...ns, name: e.target.value })} />
          <input className="input" type="email" placeholder="Email (login ID) *" value={ns.email} onChange={(e) => setNs({ ...ns, email: e.target.value })} />
          <input className="input" placeholder="Phone / WhatsApp" value={ns.phone} onChange={(e) => setNs({ ...ns, phone: e.target.value })} />
          <input className="input" placeholder="Password (empty = auto)" value={ns.password} onChange={(e) => setNs({ ...ns, password: e.target.value })} />
        </div>
      )}
      <L label="Course *">
        <select className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          {courses.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
        </select>
      </L>
      <AdminFields f={f} set={set} courseId={courseId} />
    </Drawer>
  );
}

export default function AdmissionsAdmin() {
  const nav = useNavigate();
  const [status, setStatus] = useState('');
  const [course, setCourse] = useState('');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams({ ...(status && { status }), ...(course && { course }), ...(search.trim() && { search: search.trim() }) }).toString();
  const { data, loading, reload } = useApi(`/admin/admissions${qs ? `?${qs}` : ''}`, { admissions: [], counts: {} });
  const { data: courses } = useApi('/courses/admin/all', []);
  const [editing, setEditing] = useState(null);
  const [fee, setFee] = useState(null);
  const [adding, setAdding] = useState(false);

  const quick = async (a, patch, msg) => {
    try {
      await api.put(`/admin/admissions/${a._id}`, patch);
      toast.success(msg);
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const issueCertificate = async (a) => {
    if (!confirm(`Create a draft certificate for ${a.user?.name} (${a.courseTitle}) with the admission details?`)) return;
    try {
      const { data: r } = await api.post(`/admin/admissions/${a._id}/certificate`);
      toast.success(`Draft certificate ${r.certificate.certificateNo} created – review and release it`);
      nav('/admin/certificates');
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const resend = async (a) => {
    try {
      await api.post(`/admin/admissions/${a._id}/resend-email`);
      toast.success(`Email sent to ${a.user?.email || 'the student'}`);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (a) => {
    if (!confirm(`Delete the admission of ${a.user?.name} for ${a.courseTitle}?`)) return;
    await api.delete(`/admin/admissions/${a._id}`);
    reload();
  };

  const c = data.counts || {};
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl">Admissions</h1>
          <p className="text-sm text-slate-500">Classroom course applications and enrolled students</p>
        </div>
        <button onClick={() => setAdding(true)} disabled={!courses.length} className="btn btn-primary"><FaPlus /> Add admission</button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {[['', 'All', Object.values(c).reduce((x, y) => x + y, 0)], ...Object.entries(STATUS).map(([k, [l]]) => [k, l, c[k] || 0])].map(([k, l, n]) => (
          <button key={k || 'all'} onClick={() => setStatus(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${status === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
            {l} <span className="ml-1 opacity-70">{n}</span>
          </button>
        ))}
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1"><FaSearch className="absolute left-4 top-3.5 text-slate-400" /><input className="input pl-10" placeholder="Search student name, email, phone or enrollment no." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className="input w-72" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">All courses</option>
          {courses.map((x) => <option key={x._id} value={x._id}>{x.title}</option>)}
        </select>
      </div>

      <div className="card overflow-x-auto">
        {loading ? <Loader className="py-14" /> : (
          <table className="mtable w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Course</th><th className="px-4 py-3">Enrollment</th><th className="px-4 py-3">Fees</th><th className="px-4 py-3">Status</th><th className="px-4 py-3" /></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.admissions.map((a) => {
                const [label, cls] = STATUS[a.status];
                return (
                  <tr key={a._id} className="hover:bg-slate-50/60">
                    <td className="px-4 py-3"><div className="font-semibold text-slate-900">{a.user?.name || '(deleted)'}</div><div className="text-xs text-slate-500">{a.user?.phone} {a.user?.email && `· ${a.user.email}`}</div></td>
                    <td className="px-4 py-3"><div className="text-slate-800">{a.courseTitle}</div><div className="text-xs text-slate-500">{a.batchName || (a.preferredBatch && `Prefers ${a.preferredBatch}`)}{a.mode && ` · ${a.mode}`}</div></td>
                    <td className="px-4 py-3 text-xs"><div className="font-mono font-semibold text-slate-800">{a.enrollmentNo || '–'}</div><div className="text-slate-500">{a.admissionDate ? `Admitted ${fmtDate(a.admissionDate)}` : `Applied ${fmtDate(a.createdAt)}`}</div></td>
                    <td className="px-4 py-3 text-xs">{a.feeTotal > 0 ? <><b className={a.feePaid >= a.feeTotal ? 'text-emerald-600' : 'text-slate-800'}>{rupees(a.feePaid)}</b> <span className="text-slate-500">/ {rupees(a.feeTotal)}</span></> : <span className="text-slate-400">–</span>}</td>
                    <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>{a.certificate && <div className="mt-1 text-[11px] text-slate-500">Cert {a.certificate.certificateNo} ({a.certificate.status})</div>}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {a.status === 'pending' && <button onClick={() => quick(a, { status: 'confirmed' }, 'Admission confirmed')} className="btn btn-primary btn-sm"><FaCheck /> Confirm</button>}
                        {['confirmed', 'completed'].includes(a.status) && !a.certificate && <button onClick={() => issueCertificate(a)} className="btn btn-outline btn-sm" title="Create certificate"><FaAward /> Certificate</button>}
                        {a.user?.phone && <a href={wa(a.user.phone, `Hello ${a.user.name}, regarding your admission for ${a.courseTitle}`)} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-green-600 hover:bg-green-50" aria-label="WhatsApp"><FaWhatsapp /></a>}
                        {['confirmed', 'completed'].includes(a.status) && <button onClick={() => resend(a)} className="rounded-lg p-2 text-sky-600 hover:bg-sky-50" title="Email login details + WhatsApp group"><FaEnvelope /></button>}
                        {['confirmed', 'completed'].includes(a.status) && <button onClick={() => setFee(a._id)} className="btn btn-outline btn-sm" title="Fees & receipts"><FaRupeeSign /> Fees</button>}
                        <button onClick={() => setEditing(a)} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit"><FaEdit /></button>
                        <button onClick={() => remove(a)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete"><FaTrash /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!data.admissions.length && <tr><td colSpan={6} className="py-14 text-center text-slate-400">No admissions yet. Students can apply from any course page, or click “Add admission”.</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {fee && <FeeDrawer admissionId={fee} onClose={() => setFee(null)} onChanged={reload} />}
      {editing && <EditAdmission a={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
      {adding && <AddAdmission courses={courses} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </div>
  );
}
