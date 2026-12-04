import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaPlus, FaEdit, FaTrash, FaTimes, FaUsers, FaClipboardCheck, FaArrowLeft, FaRupeeSign, FaUserMinus, FaCalendarAlt, FaClock, FaChalkboardTeacher, FaWhatsapp } from 'react-icons/fa';
import { api, useApi, errMsg } from '../../lib/api';
import { fmtDate, rupees } from '../../lib/format';
import { Loader } from '../../components/ui';
import FeeDrawer, { waLink } from './FeeDrawer';
import ReviewRequestButton from '../ReviewRequestButton';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const STATUS = { upcoming: 'bg-sky-50 text-sky-700', running: 'bg-emerald-50 text-emerald-700', completed: 'bg-slate-100 text-slate-500' };
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '');
export const timing = (b) => [b.days?.length === 7 ? 'Daily' : b.days?.join(', '), b.startTime && `${b.startTime}${b.endTime ? `–${b.endTime}` : ''}`].filter(Boolean).join(' · ');

function BatchForm({ batch, courses, onClose, onSaved }) {
  const [f, setF] = useState({
    name: batch?.name || '', course: batch?.course?._id || batch?.course || courses[0]?._id || '', trainer: batch?.trainer || '', room: batch?.room || '', whatsappGroup: batch?.whatsappGroup || '',
    days: batch?.days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], startTime: batch?.startTime || '18:00', endTime: batch?.endTime || '20:00',
    startDate: day(batch?.startDate), endDate: day(batch?.endDate), capacity: batch?.capacity || 0, status: batch?.status || 'running', notes: batch?.notes || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const toggleDay = (d) => setF({ ...f, days: f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d] });
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (batch?._id) await api.put(`/admin/class-batches/${batch._id}`, f);
      else await api.post('/admin/class-batches', f);
      toast.success('Batch saved');
      onSaved();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <h2 className="text-lg">{batch?._id ? 'Edit batch' : 'New batch'}</h2>
          <button type="button" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close"><FaTimes /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          <label className="block"><span className="label">Batch name *</span><input className="input" required placeholder="e.g. Java Evening – Dec 2026" value={f.name} onChange={set('name')} /></label>
          <label className="block"><span className="label">Course *</span>
            <select className="input" required value={f.course} onChange={set('course')}>{courses.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}</select>
          </label>
          <div>
            <span className="label">Class days</span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((d) => (
                <button key={d} type="button" onClick={() => toggleDay(d)} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${f.days.includes(d) ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-600'}`}>{d}</button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block"><span className="label">Start time</span><input type="time" className="input" value={f.startTime} onChange={set('startTime')} /></label>
            <label className="block"><span className="label">End time</span><input type="time" className="input" value={f.endTime} onChange={set('endTime')} /></label>
            <label className="block"><span className="label">Batch start date</span><input type="date" className="input" value={f.startDate} onChange={set('startDate')} /></label>
            <label className="block"><span className="label">Batch end date</span><input type="date" className="input" value={f.endDate} onChange={set('endDate')} /></label>
            <label className="block"><span className="label">Trainer</span><input className="input" value={f.trainer} onChange={set('trainer')} /></label>
            <label className="block"><span className="label">Room / lab</span><input className="input" value={f.room} onChange={set('room')} /></label>
            <label className="block"><span className="label">Seats (0 = no limit)</span><input type="number" min={0} className="input" value={f.capacity} onChange={set('capacity')} /></label>
            <label className="block"><span className="label">Status</span>
              <select className="input" value={f.status} onChange={set('status')}><option value="upcoming">Upcoming</option><option value="running">Running</option><option value="completed">Completed</option></select>
            </label>
          </div>
          <label className="block"><span className="label">WhatsApp group link (students see it in their dashboard + admission email)</span><input type="url" className="input" placeholder="https://chat.whatsapp.com/…" value={f.whatsappGroup} onChange={set('whatsappGroup')} /></label>
          <label className="block"><span className="label">Notes</span><textarea className="input" rows={3} value={f.notes} onChange={set('notes')} /></label>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4">
          <button type="button" onClick={onClose} className="btn btn-outline">Cancel</button>
          <button disabled={busy} className="btn btn-primary">{busy ? 'Saving…' : 'Save batch'}</button>
        </div>
      </form>
    </div>
  );
}

export function BatchesAdmin() {
  const [status, setStatus] = useState('running');
  const { data, loading, reload } = useApi(`/admin/class-batches${status ? `?status=${status}` : ''}`, []);
  const { data: courses } = useApi('/courses/admin/all', []);
  const [editing, setEditing] = useState(null);

  const remove = async (b) => {
    if (!confirm(`Delete batch "${b.name}"? Students stay admitted but are removed from the batch.`)) return;
    try {
      await api.delete(`/admin/class-batches/${b._id}`);
      reload();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl">Batches</h1><p className="text-sm text-slate-500">Classroom batches – timings, trainer, students, attendance and fees</p></div>
        <button onClick={() => setEditing({})} disabled={!courses.length} className="btn btn-primary"><FaPlus /> New batch</button>
      </div>
      <div className="mb-5 flex flex-wrap gap-2">
        {[['running', 'Running'], ['upcoming', 'Upcoming'], ['completed', 'Completed'], ['', 'All']].map(([k, l]) => (
          <button key={l} onClick={() => setStatus(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${status === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>{l}</button>
        ))}
      </div>
      {loading ? <Loader /> : data.length ? (
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {data.map((b) => (
            <div key={b._id} className="card flex flex-col p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <Link to={`/admin/class-batches/${b._id}`} className="text-base font-bold text-slate-900 hover:text-brand-700">{b.name}</Link>
                  <div className="text-xs text-slate-500">{b.course?.title}</div>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${STATUS[b.status]}`}>{b.status}</span>
              </div>
              <div className="mt-3 space-y-1 text-xs text-slate-600">
                <div className="flex items-center gap-2"><FaClock className="text-slate-400" /> {timing(b) || 'Timing not set'}</div>
                {(b.trainer || b.room) && <div className="flex items-center gap-2"><FaChalkboardTeacher className="text-slate-400" /> {[b.trainer, b.room && `Room ${b.room}`].filter(Boolean).join(' · ')}</div>}
                {b.startDate && <div className="flex items-center gap-2"><FaCalendarAlt className="text-slate-400" /> {fmtDate(b.startDate)} – {b.endDate ? fmtDate(b.endDate) : 'ongoing'}</div>}
                <div className="flex items-center gap-2"><FaUsers className="text-slate-400" /> {b.students}{b.capacity ? ` / ${b.capacity}` : ''} students</div>
                {b.whatsappGroup && <a href={b.whatsappGroup} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-green-700 hover:underline"><FaWhatsapp /> WhatsApp group</a>}
              </div>
              {b.classToday && (
                <div className={`mt-3 rounded-lg px-3 py-2 text-xs font-semibold ${b.attendanceToday ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  Class today · {b.attendanceToday ? 'attendance marked ✓' : 'attendance pending'}
                </div>
              )}
              <div className="mt-auto flex flex-wrap gap-2 pt-4">
                <Link to={`/admin/attendance?batch=${b._id}`} className="btn btn-primary btn-sm"><FaClipboardCheck /> Attendance</Link>
                <Link to={`/admin/class-batches/${b._id}`} className="btn btn-outline btn-sm"><FaUsers /> Students</Link>
                <button onClick={() => setEditing(b)} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Edit"><FaEdit /></button>
                <button onClick={() => remove(b)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete"><FaTrash /></button>
              </div>
            </div>
          ))}
        </div>
      ) : <div className="card py-16 text-center text-slate-400">No {status} batches. Click “New batch” to create one.</div>}
      {editing && <BatchForm batch={editing._id ? editing : null} courses={courses} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </div>
  );
}

export function BatchDetail() {
  const { id } = useParams();
  const { data, loading, reload } = useApi(`/admin/class-batches/${id}`);
  const { data: courses } = useApi('/courses/admin/all', []);
  const [adding, setAdding] = useState([]);
  const [editing, setEditing] = useState(false);
  const [fee, setFee] = useState(null);
  if (loading || !data) return <Loader />;
  const { batch: b, students, unassigned, classesHeld } = data;

  const assign = async () => {
    if (!adding.length) return;
    await api.post(`/admin/class-batches/${id}/students`, { admissionIds: adding });
    toast.success(`${adding.length} student(s) added`);
    setAdding([]);
    reload();
  };
  const unassign = async (a) => {
    if (!confirm(`Remove ${a.user?.name} from this batch? (Admission stays.)`)) return;
    await api.delete(`/admin/class-batches/${id}/students/${a._id}`);
    reload();
  };
  const totalDue = students.reduce((n, a) => n + a.fees.balance, 0);
  const full = b.capacity && students.length >= b.capacity;

  return (
    <div>
      <Link to="/admin/class-batches" className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-brand-600"><FaArrowLeft /> All batches</Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl">{b.name}</h1>
          <p className="text-sm text-slate-500">{b.course?.title} · {timing(b)}{b.trainer && ` · ${b.trainer}`}{b.room && ` · Room ${b.room}`}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ReviewRequestButton kind="classBatch" id={id} />
          <button onClick={() => setEditing(true)} className="btn btn-outline btn-sm"><FaEdit /> Edit</button>
          <Link to={`/admin/attendance?batch=${id}`} className="btn btn-primary btn-sm"><FaClipboardCheck /> Take attendance</Link>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[['Students', `${students.length}${b.capacity ? ` / ${b.capacity}` : ''}`], ['Classes held', classesHeld], ['Fees pending', rupees(totalDue)], ['Period', b.startDate ? `${fmtDate(b.startDate)} – ${b.endDate ? fmtDate(b.endDate) : '…'}` : '–']].map(([l, v]) => (
          <div key={l} className="card p-4"><div className="text-xs text-slate-500">{l}</div><div className="mt-1 text-lg font-extrabold text-slate-900">{v}</div></div>
        ))}
      </div>

      <div className="card overflow-x-auto">
        <table className="mtable w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Enrollment</th><th className="px-4 py-3">Attendance</th><th className="px-4 py-3">Fees</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {students.map((a) => (
              <tr key={a._id}>
                <td className="px-4 py-3"><div className="font-semibold text-slate-900">{a.user?.name}</div><div className="text-xs text-slate-500">{a.user?.phone}</div></td>
                <td className="px-4 py-3 font-mono text-xs">{a.enrollmentNo}</td>
                <td className="px-4 py-3 text-xs">
                  {a.attendance.pct === null ? <span className="text-slate-400">–</span> : (
                    <><b className={a.attendance.pct < 75 ? 'text-red-600' : 'text-emerald-600'}>{a.attendance.pct}%</b> <span className="text-slate-500">({a.attendance.P}P · {a.attendance.A}A{a.attendance.L ? ` · ${a.attendance.L}L` : ''})</span></>
                  )}
                </td>
                <td className="px-4 py-3 text-xs">
                  {a.fees.net ? <><b className={a.fees.overdue ? 'text-red-600' : a.fees.balance ? 'text-amber-600' : 'text-emerald-600'}>{a.fees.balance ? `${rupees(a.fees.balance)} due` : 'Paid'}</b>{a.fees.overdue > 0 && <span className="ml-1 text-red-500">({rupees(a.fees.overdue)} overdue)</span>}</> : <span className="text-slate-400">No fee plan</span>}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => setFee(a._id)} className="btn btn-outline btn-sm"><FaRupeeSign /> Fees</button>
                    {a.user?.phone && <a href={waLink(a.user.phone)} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-green-600 hover:bg-green-50" aria-label="WhatsApp"><FaWhatsapp /></a>}
                    <button onClick={() => unassign(a)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100" title="Remove from batch"><FaUserMinus /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!students.length && <tr><td colSpan={5} className="py-10 text-center text-slate-400">No students in this batch yet.</td></tr>}
          </tbody>
        </table>
      </div>

      <div className="card mt-6 p-5">
        <h3 className="mb-1 text-base">Add students</h3>
        <p className="mb-3 text-xs text-slate-500">Confirmed admissions for {b.course?.title} that are not in any batch yet.{full ? ' This batch is full.' : ''}</p>
        {unassigned.length ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {unassigned.map((a) => (
                <label key={a._id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm hover:bg-slate-50">
                  <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={adding.includes(a._id)} onChange={() => setAdding((x) => (x.includes(a._id) ? x.filter((y) => y !== a._id) : [...x, a._id]))} />
                  <span><b>{a.user?.name}</b><span className="block text-xs text-slate-500">{a.enrollmentNo} · {a.preferredBatch && `prefers ${a.preferredBatch}`}</span></span>
                </label>
              ))}
            </div>
            <button onClick={assign} disabled={!adding.length} className="btn btn-primary btn-sm mt-3"><FaPlus /> Add {adding.length || ''} to batch</button>
          </>
        ) : <p className="text-sm text-slate-400">No unassigned students. Confirm admissions under <Link to="/admin/admissions" className="text-brand-600">Admissions</Link> first.</p>}
      </div>

      {editing && <BatchForm batch={b} courses={courses} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
      {fee && <FeeDrawer admissionId={fee} onClose={() => setFee(null)} onChanged={reload} />}
    </div>
  );
}
