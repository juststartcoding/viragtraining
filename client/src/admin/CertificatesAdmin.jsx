import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  FaPlus, FaUsers, FaSearch, FaEdit, FaTrash, FaDownload, FaCheck, FaBan, FaUndo, FaPaintBrush, FaTimes, FaWhatsapp, FaCopy, FaExternalLinkAlt,
} from 'react-icons/fa';
import { api, useApi, errMsg } from '../lib/api';
import { downloadCertificate, verifyLink } from '../lib/certificate';
import { fmtDate } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import CertificatePreview from '../components/CertificatePreview';
import { ImageField } from './Fields';
import { Loader } from '../components/ui';

const STATUS = {
  draft: 'bg-slate-100 text-slate-600',
  released: 'bg-emerald-50 text-emerald-700',
  revoked: 'bg-red-50 text-red-600',
};
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
const waLink = (phone = '', text = '') => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}?text=${encodeURIComponent(text)}`;
};
const loginMessage = (a, site) =>
  `Hello ${a.name || ''}, your training certificate from ${site} is ready.\nLogin: ${location.origin}/login\nEmail: ${a.email}\nPassword: ${a.password}\nGo to Dashboard → Certificates to download it.`;

function Drawer({ title, onClose, children, wide }) {
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex h-full w-full ${wide ? 'max-w-7xl' : 'max-w-3xl'} flex-col bg-white shadow-2xl`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg">{title}</h2>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close"><FaTimes /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

const F = ({ label, children, className = '' }) => (
  <label className={`block ${className}`}>
    <span className="label">{label}</span>
    {children}
  </label>
);

/** Shared detail fields used by single and bulk issue */
function DetailFields({ f, set, meta, templates, bulk = false }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <F label="Course / training name *" className="sm:col-span-2">
        <input className="input" list="cert-courses" required value={f.courseName} onChange={(e) => set({ courseName: e.target.value, ...(meta?.durations?.[e.target.value] && !f.duration ? { duration: meta.durations[e.target.value] } : {}) })} />
        <datalist id="cert-courses">{meta?.courses?.map((c) => <option key={c} value={c} />)}</datalist>
      </F>
      <F label="Duration"><input className="input" placeholder="6 Months" value={f.duration} onChange={(e) => set({ duration: e.target.value })} /></F>
      <F label="Mode"><input className="input" placeholder="Classroom / Online" value={f.mode} onChange={(e) => set({ mode: e.target.value })} /></F>
      <F label="Admission date"><input type="date" className="input" value={f.admissionDate} onChange={(e) => set({ admissionDate: e.target.value })} /></F>
      <F label="Training start date"><input type="date" className="input" value={f.startDate} onChange={(e) => set({ startDate: e.target.value })} /></F>
      <F label="Training end date"><input type="date" className="input" value={f.endDate} onChange={(e) => set({ endDate: e.target.value })} /></F>
      <F label="Issue date"><input type="date" className="input" value={f.issueDate} onChange={(e) => set({ issueDate: e.target.value })} /></F>
      <F label={bulk ? 'Grade (default – can differ per student)' : 'Grade'}><input className="input" placeholder="A+" value={f.grade} onChange={(e) => set({ grade: e.target.value })} /></F>
      <F label="Certificate design">
        <select className="input" value={f.template || ''} onChange={(e) => set({ template: e.target.value || null })}>
          <option value="">Default design</option>
          {templates.map((t) => <option key={t._id} value={t._id}>{t.name}</option>)}
        </select>
      </F>
    </div>
  );
}

const blank = () => ({
  studentName: '', fatherName: '', enrollmentNo: '', courseName: '', duration: '', mode: '', grade: '', remarks: '', photo: '',
  admissionDate: '', startDate: '', endDate: '', issueDate: day(new Date()), template: null, extraFields: [], certificateNo: '',
});

/* ------------------------------ single issue / edit ------------------------------ */
function CertificateForm({ cert, meta, templates, onClose, onSaved }) {
  const { settings } = useSettings();
  const editing = !!cert?._id;
  const [f, setF] = useState(() =>
    editing
      ? { ...blank(), ...cert, template: cert.template || null, admissionDate: day(cert.admissionDate), startDate: day(cert.startDate), endDate: day(cert.endDate), issueDate: day(cert.issueDate) }
      : blank()
  );
  const [mode, setMode] = useState('existing'); // existing | new
  const [student, setStudent] = useState(editing ? cert.user : null);
  const [q, setQ] = useState('');
  const { data: found } = useApi(!editing && mode === 'existing' && q.trim().length >= 2 ? `/admin/students?search=${encodeURIComponent(q.trim())}` : null, []);
  const [ns, setNs] = useState({ name: '', email: '', phone: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState(null);
  const set = (p) => setF((x) => ({ ...x, ...p }));

  const tpl = useMemo(() => templates.find((t) => t._id === f.template) || templates.find((t) => t.isDefault) || templates[0], [templates, f.template]);
  const previewCert = { ...f, studentName: f.studentName || student?.name || ns.name || 'Student Name', certificateNo: f.certificateNo || meta?.nextNumber, code: cert?.code || 'preview' };

  const submit = async (status) => {
    if (!editing && mode === 'existing' && !student) return toast.error('Select a student, or switch to “New student”');
    setBusy(true);
    try {
      const body = { ...f, status };
      if (editing) {
        await api.put(`/admin/certificates/${cert._id}`, body);
        toast.success('Certificate updated');
        onSaved();
      } else {
        if (mode === 'existing') body.userId = student._id;
        else body.newStudent = ns;
        const { data } = await api.post('/admin/certificates', body);
        toast.success(status === 'released' ? 'Certificate released' : 'Saved as draft');
        if (data.account) setAccount({ ...data.account, name: ns.name, phone: ns.phone });
        else onSaved();
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  if (account) {
    const msg = loginMessage(account, settings.siteName);
    return (
      <Drawer title="Student account created" onClose={onSaved}>
        <div className="space-y-4 p-6">
          <p className="text-sm text-slate-600">Share these login details with the student. The password is shown only once (you can reset it later from Students).</p>
          <pre className="whitespace-pre-wrap rounded-xl bg-slate-50 p-4 text-sm">{msg}</pre>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => navigator.clipboard.writeText(msg).then(() => toast.success('Copied'))} className="btn btn-outline"><FaCopy /> Copy</button>
            {account.phone && <a href={waLink(account.phone, msg)} target="_blank" rel="noreferrer" className="btn bg-[#25D366] text-white"><FaWhatsapp /> Send on WhatsApp</a>}
            <button onClick={onSaved} className="btn btn-primary">Done</button>
          </div>
        </div>
      </Drawer>
    );
  }

  return (
    <Drawer title={editing ? `Edit certificate ${cert.certificateNo}` : 'Issue training certificate'} onClose={onClose} wide>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6 overflow-y-auto p-6">
          {!editing && (
            <section>
              <div className="mb-3 flex gap-2">
                {[['existing', 'Existing student'], ['new', 'New student']].map(([k, l]) => (
                  <button key={k} type="button" onClick={() => setMode(k)} className={`btn btn-sm ${mode === k ? 'btn-primary' : 'btn-outline'}`}>{l}</button>
                ))}
              </div>
              {mode === 'existing' ? (
                student ? (
                  <div className="flex items-center justify-between rounded-xl bg-brand-50 p-3 text-sm">
                    <div><b className="text-slate-900">{student.name}</b> <span className="text-slate-500">· {student.email}</span></div>
                    <button type="button" onClick={() => setStudent(null)} className="text-xs font-semibold text-brand-700">Change</button>
                  </div>
                ) : (
                  <div>
                    <div className="relative"><FaSearch className="absolute left-4 top-3.5 text-slate-400" /><input className="input pl-10" placeholder="Search student by name, email or phone" value={q} onChange={(e) => setQ(e.target.value)} /></div>
                    <ul className="mt-2 max-h-48 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-100">
                      {found.slice(0, 20).map((s) => (
                        <li key={s._id}>
                          <button type="button" onClick={() => { setStudent(s); set({ studentName: f.studentName || s.name }); }} className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50">
                            <b>{s.name}</b> <span className="text-slate-500">· {s.email} · {s.phone}</span>
                          </button>
                        </li>
                      ))}
                      {q.trim().length >= 2 && !found.length && <li className="px-3 py-3 text-sm text-slate-400">No student found – use “New student”.</li>}
                    </ul>
                  </div>
                )
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <input className="input" placeholder="Full name *" value={ns.name} onChange={(e) => { setNs({ ...ns, name: e.target.value }); set({ studentName: e.target.value }); }} />
                  <input className="input" type="email" placeholder="Email (login ID) *" value={ns.email} onChange={(e) => setNs({ ...ns, email: e.target.value })} />
                  <input className="input" placeholder="Phone / WhatsApp" value={ns.phone} onChange={(e) => setNs({ ...ns, phone: e.target.value })} />
                  <input className="input" placeholder="Password (leave empty to auto-generate)" value={ns.password} onChange={(e) => setNs({ ...ns, password: e.target.value })} />
                </div>
              )}
            </section>
          )}

          <section className="grid gap-4 sm:grid-cols-2">
            <F label="Name on certificate *"><input className="input" value={f.studentName} onChange={(e) => set({ studentName: e.target.value })} /></F>
            <F label="Father’s / guardian’s name"><input className="input" value={f.fatherName} onChange={(e) => set({ fatherName: e.target.value })} /></F>
            <F label="Enrollment no."><input className="input" value={f.enrollmentNo} onChange={(e) => set({ enrollmentNo: e.target.value })} /></F>
            <F label="Certificate no."><input className="input" placeholder={`Auto: ${meta?.nextNumber || ''}`} value={f.certificateNo} onChange={(e) => set({ certificateNo: e.target.value })} /></F>
          </section>

          <DetailFields f={f} set={set} meta={meta} templates={templates} />

          <section>
            <span className="label">Student photo (optional – shows if the design has a photo box)</span>
            <ImageField value={f.photo} onChange={(photo) => set({ photo })} />
          </section>

          <section>
            <span className="label">Extra fields (use as {'{{key}}'} in the design)</span>
            <div className="space-y-2">
              {f.extraFields.map((x, i) => (
                <div key={i} className="flex gap-2">
                  <input className="input w-40" placeholder="key e.g. marks" value={x.key} onChange={(e) => set({ extraFields: f.extraFields.map((y, j) => (j === i ? { ...y, key: e.target.value.replace(/[^\w]/g, '') } : y)) })} />
                  <input className="input" placeholder="value" value={x.value} onChange={(e) => set({ extraFields: f.extraFields.map((y, j) => (j === i ? { ...y, value: e.target.value } : y)) })} />
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => set({ extraFields: f.extraFields.filter((_, j) => j !== i) })} aria-label="Remove"><FaTrash /></button>
                </div>
              ))}
              <button type="button" className="btn btn-outline btn-sm" onClick={() => set({ extraFields: [...f.extraFields, { key: '', value: '' }] })}><FaPlus /> Add field</button>
            </div>
          </section>

          <F label="Internal remarks (not shown to student)"><textarea className="input" rows={2} value={f.remarks} onChange={(e) => set({ remarks: e.target.value })} /></F>
        </div>

        <div className="flex flex-col border-l border-slate-200 bg-slate-100">
          <div className="flex-1 overflow-y-auto p-6">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Live preview</div>
            {tpl && <CertificatePreview template={tpl} cert={previewCert} organization={settings.siteName} />}
          </div>
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-white px-6 py-4">
            <button onClick={onClose} className="btn btn-outline">Cancel</button>
            <button disabled={busy} onClick={() => submit(editing ? f.status : 'draft')} className="btn btn-outline">{editing ? 'Save changes' : 'Save as draft'}</button>
            {(!editing || f.status !== 'released') && <button disabled={busy} onClick={() => submit('released')} className="btn btn-primary"><FaCheck /> {editing ? 'Save & release' : 'Issue & release'}</button>}
          </div>
        </div>
      </div>
    </Drawer>
  );
}

/* ------------------------------ bulk issue ------------------------------ */
function parseStudents(text) {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const [name, email, phone, fatherName, enrollmentNo, grade] = l.split(/\t|,/).map((x) => (x || '').trim());
      return { name, email, phone, fatherName, enrollmentNo, grade };
    })
    .filter((r) => r.name || r.email);
}

function BulkIssue({ meta, templates, onClose, onSaved }) {
  const { settings } = useSettings();
  const [f, setF] = useState(blank());
  const [text, setText] = useState('');
  const [status, setStatus] = useState('released');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const rows = parseStudents(text);

  const submit = async () => {
    if (!f.courseName) return toast.error('Course name is required');
    if (!rows.length) return toast.error('Add at least one student');
    setBusy(true);
    try {
      const { data } = await api.post('/admin/certificates/bulk-issue', { ...f, status, students: rows });
      setResult(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const downloadAccounts = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = ['Name,Email,Phone,Password,Login URL', ...result.accounts.map((a) => [a.name, a.email, a.phone, a.password, `${location.origin}/login`].map(esc).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' }));
    a.download = `student-logins-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  if (result) {
    return (
      <Drawer title="Bulk issue complete" onClose={onSaved}>
        <div className="space-y-5 overflow-y-auto p-6">
          <div className="rounded-xl bg-emerald-50 p-4 text-emerald-800"><b>{result.created.length}</b> certificate(s) created{status === 'released' ? ' and released' : ' as draft'}.</div>
          {result.errors.length > 0 && (
            <div className="rounded-xl bg-red-50 p-4 text-sm text-red-700"><b>{result.errors.length} row(s) skipped:</b><ul className="mt-2 list-disc pl-5">{result.errors.map((e) => <li key={e}>{e}</li>)}</ul></div>
          )}
          {result.accounts.length > 0 && (
            <div className="space-y-3">
              <p className="text-sm text-slate-600"><b>{result.accounts.length}</b> new student account(s) were created. Download the login details now – passwords are shown only once.</p>
              <button onClick={downloadAccounts} className="btn btn-primary"><FaDownload /> Download logins (CSV)</button>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm">
                {result.accounts.map((a) => (
                  <li key={a.email} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span><b>{a.name}</b> <span className="text-slate-500">· {a.email} · {a.password}</span></span>
                    {a.phone && <a href={waLink(a.phone, loginMessage(a, settings.siteName))} target="_blank" rel="noreferrer" className="text-green-600" aria-label="WhatsApp"><FaWhatsapp /></a>}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <button onClick={onSaved} className="btn btn-outline">Done</button>
        </div>
      </Drawer>
    );
  }

  return (
    <Drawer title="Bulk issue – whole batch" onClose={onClose}>
      <div className="flex-1 space-y-6 overflow-y-auto p-6">
        <DetailFields f={f} set={set} meta={meta} templates={templates} bulk />
        <div>
          <span className="label">Students – one per line: Name, Email, Phone, Father’s name, Enrollment no., Grade</span>
          <textarea className="input font-mono text-xs" rows={9} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={'Rahul Sharma, rahul@gmail.com, 9876543210, Suresh Sharma, VTS-024, A+\nPriya Verma, priya@gmail.com, 9123456780'} />
          <p className="mt-1 text-xs text-slate-500">
            Only Name and Email are required. You can paste straight from Excel/Google Sheets. Students without an account get one automatically. {rows.length > 0 && <b className="text-slate-800">{rows.length} student(s) detected.</b>}
          </p>
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={status === 'released'} onChange={(e) => setStatus(e.target.checked ? 'released' : 'draft')} />
          Release immediately (students can download right away)
        </label>
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
        <button onClick={onClose} className="btn btn-outline">Cancel</button>
        <button disabled={busy} onClick={submit} className="btn btn-primary"><FaUsers /> {busy ? 'Issuing...' : `Issue ${rows.length || ''} certificate(s)`}</button>
      </div>
    </Drawer>
  );
}

/* ------------------------------ list ------------------------------ */
export default function CertificatesAdmin() {
  const { settings } = useSettings();
  const [status, setStatus] = useState('');
  const [course, setCourse] = useState('');
  const [search, setSearch] = useState('');
  const qs = new URLSearchParams({ ...(status && { status }), ...(course && { course }), ...(search.trim() && { search: search.trim() }) }).toString();
  const { data, loading, reload } = useApi(`/admin/certificates${qs ? `?${qs}` : ''}`, []);
  const { data: meta, reload: reloadMeta } = useApi('/admin/certificates/meta');
  const [templates, setTemplates] = useState([]);
  const [editing, setEditing] = useState(null); // null | {} (new) | cert
  const [bulk, setBulk] = useState(false);
  const [selected, setSelected] = useState([]);

  useEffect(() => {
    api.get('/admin/certificate-templates').then((r) => setTemplates(r.data)).catch(() => {});
  }, []);
  const refresh = () => {
    reload();
    reloadMeta();
    setSelected([]);
  };

  const tplFor = (c) => templates.find((t) => t._id === c.template) || templates.find((t) => t.isDefault) || templates[0];
  const setStatusFor = async (ids, st) => {
    try {
      const { data: r } = await api.post('/admin/certificates/bulk-status', { ids, status: st });
      toast.success(`${r.updated} certificate(s) ${st}`);
      refresh();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const remove = async (c) => {
    if (!confirm(`Delete certificate ${c.certificateNo} of ${c.studentName}? This cannot be undone.`)) return;
    await api.delete(`/admin/certificates/${c._id}`);
    refresh();
  };
  const download = async (c) => {
    const t = tplFor(c);
    if (!t) return;
    toast.promise(downloadCertificate(c, t, settings.siteName, 'pdf'), { loading: 'Preparing PDF...', success: 'Downloaded', error: 'Download failed' });
  };
  const toggle = (id) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const counts = useMemo(() => Object.fromEntries(Object.keys(STATUS).map((k) => [k, data.filter((c) => c.status === k).length])), [data]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl">Training Certificates</h1>
          <p className="text-sm text-slate-500">{data.length} shown · {counts.released} released · {counts.draft} draft{counts.revoked ? ` · ${counts.revoked} revoked` : ''}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/admin/certificate-templates" className="btn btn-outline"><FaPaintBrush /> Design</Link>
          <button onClick={() => setBulk(true)} className="btn btn-outline"><FaUsers /> Bulk issue</button>
          <button onClick={() => setEditing({})} className="btn btn-primary"><FaPlus /> Issue certificate</button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1"><FaSearch className="absolute left-4 top-3.5 text-slate-400" /><input className="input pl-10" placeholder="Search name, certificate no., enrollment no." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <select className="input w-44" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {Object.keys(STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select className="input w-60" value={course} onChange={(e) => setCourse(e.target.value)}>
          <option value="">All courses</option>
          {meta?.courses?.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>

      {selected.length > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-brand-50 p-3 text-sm">
          <b className="mr-2 text-brand-800">{selected.length} selected</b>
          <button onClick={() => setStatusFor(selected, 'released')} className="btn btn-primary btn-sm"><FaCheck /> Release</button>
          <button onClick={() => setStatusFor(selected, 'draft')} className="btn btn-outline btn-sm"><FaUndo /> Move to draft</button>
          <button onClick={() => setStatusFor(selected, 'revoked')} className="btn btn-danger btn-sm"><FaBan /> Revoke</button>
          <button onClick={() => setSelected([])} className="ml-auto text-xs font-semibold text-slate-500">Clear</button>
        </div>
      )}

      <div className="card overflow-x-auto">
        {loading ? <Loader className="py-14" /> : (
          <table className="mtable w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3"><input type="checkbox" className="accent-brand-600" checked={data.length > 0 && selected.length === data.length} onChange={(e) => setSelected(e.target.checked ? data.map((c) => c._id) : [])} /></th>
                <th className="px-4 py-3">Certificate</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Course</th>
                <th className="px-4 py-3">Training</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.map((c) => (
                <tr key={c._id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3"><input type="checkbox" className="accent-brand-600" checked={selected.includes(c._id)} onChange={() => toggle(c._id)} /></td>
                  <td className="px-4 py-3"><div className="font-mono text-xs font-semibold text-slate-900">{c.certificateNo}</div><div className="text-xs text-slate-500">Issued {fmtDate(c.issueDate)}</div></td>
                  <td className="px-4 py-3"><div className="font-semibold text-slate-900">{c.studentName}</div><div className="text-xs text-slate-500">{c.user?.email}</div></td>
                  <td className="px-4 py-3 text-slate-700">{c.courseName}{c.grade && <span className="ml-1 text-xs text-slate-500">({c.grade})</span>}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{c.startDate ? `${fmtDate(c.startDate)} – ${fmtDate(c.endDate)}` : '-'}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${STATUS[c.status]}`}>{c.status}</span></td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {c.status !== 'released' && <button onClick={() => setStatusFor([c._id], 'released')} className="btn btn-primary btn-sm" title="Release">Release</button>}
                      <button onClick={() => download(c)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" title="Download PDF"><FaDownload /></button>
                      {c.status !== 'draft' && <a href={verifyLink(c.code)} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" title="Verification page"><FaExternalLinkAlt /></a>}
                      <button onClick={() => setEditing(c)} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit"><FaEdit /></button>
                      <button onClick={() => remove(c)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete"><FaTrash /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {!data.length && <tr><td colSpan={7} className="py-14 text-center text-slate-400">No certificates yet. Click “Issue certificate” or “Bulk issue”.</td></tr>}
            </tbody>
          </table>
        )}
      </div>

      {editing && templates.length > 0 && (
        <CertificateForm key={editing._id || 'new'} cert={editing._id ? editing : null} meta={meta} templates={templates} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />
      )}
      {bulk && templates.length > 0 && <BulkIssue meta={meta} templates={templates} onClose={() => setBulk(false)} onSaved={() => { setBulk(false); refresh(); }} />}
    </div>
  );
}
