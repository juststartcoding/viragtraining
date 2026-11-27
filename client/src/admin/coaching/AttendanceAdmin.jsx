import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaCheckDouble, FaSave, FaChevronLeft, FaChevronRight, FaDownload, FaWhatsapp } from 'react-icons/fa';
import { api, useApi, errMsg } from '../../lib/api';
import { Loader } from '../../components/ui';
import { useSettings } from '../../context/SettingsContext';
import { waLink } from './FeeDrawer';
import { timing } from './BatchesAdmin';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const shift = (d, n) => {
  const x = new Date(`${d}T12:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const pretty = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const BTN = { P: ['Present', 'bg-emerald-500 text-white', 'text-emerald-700'], A: ['Absent', 'bg-red-500 text-white', 'text-red-600'], L: ['Leave', 'bg-amber-400 text-white', 'text-amber-700'] };

function MarkSheet({ batchId, date, setDate }) {
  const { settings } = useSettings();
  const { data, loading } = useApi(`/admin/attendance?batch=${batchId}&date=${date}`);
  const [marks, setMarks] = useState({});
  const [topic, setTopic] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!data) return;
    setMarks(Object.fromEntries(data.students.map((s) => [s.admission, s.status])));
    setTopic(data.topic);
  }, [data]);

  if (loading || !data) return <Loader />;
  const counts = { P: 0, A: 0, L: 0 };
  Object.values(marks).forEach((v) => v && (counts[v] += 1));
  const unmarked = data.students.length - counts.P - counts.A - counts.L;

  const save = async () => {
    if (unmarked && !confirm(`${unmarked} student(s) are not marked. Save anyway?`)) return;
    setBusy(true);
    try {
      await api.put('/admin/attendance', { batch: batchId, date, topic, records: Object.entries(marks).filter(([, v]) => v).map(([admission, status]) => ({ admission, status })) });
      toast.success(`Attendance saved – ${counts.P} present, ${counts.A} absent${counts.L ? `, ${counts.L} leave` : ''}`);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setDate(shift(date, -1))} className="btn btn-outline btn-sm" aria-label="Previous day"><FaChevronLeft /></button>
        <input type="date" className="input w-44 py-1.5" max={today()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button onClick={() => setDate(shift(date, 1))} disabled={date >= today()} className="btn btn-outline btn-sm" aria-label="Next day"><FaChevronRight /></button>
        <span className="ml-1 text-sm font-semibold text-slate-700">{pretty(date)}</span>
        {!data.isClassDay && <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">Not a scheduled class day</span>}
        {data.saved && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Saved ✓</span>}
      </div>

      {data.students.length ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <button onClick={() => setMarks(Object.fromEntries(data.students.map((s) => [s.admission, 'P'])))} className="btn btn-outline btn-sm"><FaCheckDouble /> Mark all present</button>
            <span className="text-xs text-slate-500">{counts.P} present · {counts.A} absent · {counts.L} leave{unmarked ? ` · ${unmarked} not marked` : ''}</span>
          </div>
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {data.students.map((s, i) => (
              <li key={s.admission} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                <span className="w-6 text-xs text-slate-400">{i + 1}</span>
                <div className="min-w-0 flex-1"><div className="font-semibold text-slate-900">{s.name}</div><div className="text-xs text-slate-500">{s.enrollmentNo}</div></div>
                {marks[s.admission] === 'A' && s.phone && (
                  <a href={waLink(s.phone, `Hello ${s.name}, you were marked absent today (${pretty(date)}) in ${data.batch.name} at ${settings.siteName}. Please inform us if there is any issue.`)} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-green-600 hover:bg-green-50" title="Send absence message"><FaWhatsapp /></a>
                )}
                <div className="flex overflow-hidden rounded-lg border border-slate-200">
                  {Object.entries(BTN).map(([k, [label, on]]) => (
                    <button key={k} type="button" onClick={() => setMarks({ ...marks, [s.admission]: marks[s.admission] === k ? null : k })} title={label}
                      className={`w-11 py-1.5 text-sm font-bold ${marks[s.admission] === k ? on : 'bg-white text-slate-400 hover:bg-slate-50'}`}>{k}</button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <input className="input mt-4" placeholder="Topic covered today (optional)" maxLength={300} value={topic} onChange={(e) => setTopic(e.target.value)} />
          <button onClick={save} disabled={busy} className="btn btn-primary mt-4"><FaSave /> {busy ? 'Saving…' : 'Save attendance'}</button>
        </>
      ) : (
        <p className="py-8 text-center text-sm text-slate-400">No students in this batch. <Link to={`/admin/class-batches/${batchId}`} className="text-brand-600">Add students</Link></p>
      )}
    </div>
  );
}

function Register({ batchId }) {
  const [month, setMonth] = useState(today().slice(0, 7));
  const { data, loading } = useApi(`/admin/attendance/register?batch=${batchId}&month=${month}`);
  if (loading || !data) return <Loader />;
  const exportCsv = () => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Student', 'Enrollment no.', ...data.days.map((d) => d.date), 'Present', 'Absent', 'Leave', '%'];
    const rows = data.rows.map((r) => [r.name, r.enrollmentNo, ...data.days.map((d) => r.marks[d.date] || ''), r.P, r.A, r.L, r.pct ?? '']);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((x) => x.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
    a.download = `attendance-${data.batch.name.replace(/\W+/g, '-')}-${month}.csv`;
    a.click();
  };
  return (
    <div className="card p-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input type="month" className="input w-44 py-1.5" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        <span className="text-sm text-slate-500">{data.days.length} class day(s)</span>
        <button onClick={exportCsv} disabled={!data.days.length} className="btn btn-outline btn-sm ml-auto"><FaDownload /> Export CSV</button>
      </div>
      {data.days.length ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500">
                <th className="sticky left-0 bg-slate-50 px-3 py-2 text-left">Student</th>
                {data.days.map((d) => <th key={d.date} className="px-1.5 py-2 font-semibold" title={d.topic}>{Number(d.date.slice(8))}</th>)}
                <th className="px-2">P</th><th className="px-2">A</th><th className="px-2">L</th><th className="px-2">%</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.admission} className="border-t border-slate-100">
                  <td className="sticky left-0 bg-white px-3 py-2 text-left font-semibold text-slate-800">{r.name}</td>
                  {data.days.map((d) => <td key={d.date} className={`px-1.5 py-2 font-bold ${BTN[r.marks[d.date]]?.[2] || 'text-slate-300'}`}>{r.marks[d.date] || '·'}</td>)}
                  <td className="px-2 text-emerald-700">{r.P}</td><td className="px-2 text-red-600">{r.A}</td><td className="px-2 text-amber-700">{r.L}</td>
                  <td className={`px-2 font-bold ${r.pct !== null && r.pct < 75 ? 'text-red-600' : 'text-slate-800'}`}>{r.pct ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-slate-400">% = present ÷ (present + absent). Leave is not counted against the student.</p>
        </div>
      ) : <p className="py-8 text-center text-sm text-slate-400">No attendance marked in this month.</p>}
    </div>
  );
}

export default function AttendanceAdmin() {
  const [params, setParams] = useSearchParams();
  const { data: batches, loading } = useApi('/admin/class-batches?status=running', []);
  const batchId = params.get('batch') || batches[0]?._id || '';
  const [date, setDate] = useState(params.get('date') || today());
  const [tab, setTab] = useState('mark');
  const batch = batches.find((b) => b._id === batchId);

  if (loading) return <Loader />;
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl">Attendance</h1><p className="text-sm text-slate-500">Mark daily attendance and view the monthly register</p></div>
      </div>
      {!batches.length ? (
        <div className="card py-16 text-center text-slate-400">No running batches. <Link to="/admin/class-batches" className="text-brand-600">Create a batch</Link> first.</div>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <select className="input w-80" value={batchId} onChange={(e) => setParams({ batch: e.target.value })}>
              {batches.map((b) => <option key={b._id} value={b._id}>{b.name} – {b.course?.title}{b.classToday ? (b.attendanceToday ? '  ✓' : '  • today') : ''}</option>)}
            </select>
            {batch && <span className="text-xs text-slate-500">{timing(batch)}{batch.trainer && ` · ${batch.trainer}`}</span>}
            <div className="ml-auto flex overflow-hidden rounded-xl border border-slate-200">
              {[['mark', 'Mark attendance'], ['register', 'Monthly register']].map(([k, l]) => (
                <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600'}`}>{l}</button>
              ))}
            </div>
          </div>
          {batchId && (tab === 'mark' ? <MarkSheet key={`${batchId}-${date}`} batchId={batchId} date={date} setDate={setDate} /> : <Register key={batchId} batchId={batchId} />)}
        </>
      )}
    </div>
  );
}
