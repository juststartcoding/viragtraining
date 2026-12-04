import { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaChalkboardTeacher, FaCalendarAlt, FaIdCard, FaAward, FaClock, FaPrint, FaChevronDown } from 'react-icons/fa';
import { api, useApi, errMsg } from '../../lib/api';
import { fmtDate, rupees } from '../../lib/format';
import { printReceipt, openReceiptWindow } from '../../lib/receipt';
import Icon from '../../components/Icon';
import { WhatsAppGroupButton } from '../../components/lms';

const STATUS = {
  pending: ['Application received', 'bg-amber-50 text-amber-700'],
  confirmed: ['Enrolled', 'bg-emerald-50 text-emerald-700'],
  completed: ['Completed', 'bg-brand-50 text-brand-700'],
};
const MARK = { P: 'bg-emerald-500', A: 'bg-red-500', L: 'bg-amber-400' };

function Details({ c }) {
  const [open, setOpen] = useState('');
  const receipt = async (p) => {
    const w = openReceiptWindow();
    try {
      printReceipt((await api.get(`/student/receipts/${p._id}`)).data, w);
    } catch (e) {
      w?.close();
      toast.error(errMsg(e));
    }
  };
  const att = c.attendance;
  const f = c.fees;
  return (
    <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
      {c.batch && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
          <span className="flex items-center gap-1.5"><FaClock className="text-slate-400" /> {c.batch.days?.join(', ')}{c.batch.startTime && ` · ${c.batch.startTime}–${c.batch.endTime}`}</span>
          {c.batch.trainer && <span>Trainer: {c.batch.trainer}</span>}
          {c.batch.room && <span>Room: {c.batch.room}</span>}
        </div>
      )}

      {/* attendance */}
      <button type="button" onClick={() => setOpen(open === 'att' ? '' : 'att')} className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-left">
        <span className="text-sm font-semibold text-slate-700">Attendance</span>
        <span className="flex items-center gap-3 text-sm">
          {att.pct === null ? <span className="text-slate-400">Not started</span> : <b className={att.pct < 75 ? 'text-red-600' : 'text-emerald-600'}>{att.pct}%</b>}
          <FaChevronDown className={`text-slate-400 transition ${open === 'att' ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open === 'att' && (
        <div className="px-1">
          <p className="mb-2 text-xs text-slate-500">{att.P} present · {att.A} absent{att.L ? ` · ${att.L} leave` : ''}{att.pct !== null && att.pct < 75 && ' – please maintain at least 75% attendance'}</p>
          <div className="flex flex-wrap gap-1.5">
            {att.recent.map((r) => (
              <span key={r.date} title={`${fmtDate(r.date)} – ${{ P: 'Present', A: 'Absent', L: 'Leave' }[r.status]}${r.topic ? ` · ${r.topic}` : ''}`}
                className={`flex h-8 w-8 flex-col items-center justify-center rounded-lg text-[10px] font-bold leading-none text-white ${MARK[r.status]}`}>
                {Number(r.date.slice(8))}<span className="mt-0.5 opacity-80">{r.status}</span>
              </span>
            ))}
            {!att.recent.length && <span className="text-xs text-slate-400">No classes marked yet.</span>}
          </div>
        </div>
      )}

      {/* fees */}
      {f.net > 0 && (
        <>
          <button type="button" onClick={() => setOpen(open === 'fee' ? '' : 'fee')} className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-4 py-3 text-left">
            <span className="text-sm font-semibold text-slate-700">Fees</span>
            <span className="flex items-center gap-3 text-sm">
              {f.balance ? <b className={f.overdue ? 'text-red-600' : 'text-amber-600'}>{rupees(f.balance)} due</b> : <b className="text-emerald-600">Fully paid</b>}
              <FaChevronDown className={`text-slate-400 transition ${open === 'fee' ? 'rotate-180' : ''}`} />
            </span>
          </button>
          {open === 'fee' && (
            <div className="space-y-3 px-1 text-sm">
              <div className="grid grid-cols-3 gap-2 text-center text-xs">
                <div className="rounded-lg bg-slate-50 p-2">Fees<b className="block text-sm text-slate-900">{rupees(f.net)}</b></div>
                <div className="rounded-lg bg-emerald-50 p-2 text-emerald-700">Paid<b className="block text-sm">{rupees(f.paid)}</b></div>
                <div className="rounded-lg bg-amber-50 p-2 text-amber-700">Balance<b className="block text-sm">{rupees(f.balance)}</b></div>
              </div>
              {f.overdue > 0 && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{rupees(f.overdue)} is overdue. Please pay at the office.</p>}
              {f.installments?.length > 0 && (
                <div>
                  <div className="mb-1 text-xs font-semibold text-slate-500">Instalments</div>
                  <ul className="space-y-1 text-xs">
                    {(() => {
                      let cum = 0;
                      return f.installments.map((i, k) => {
                        cum += i.amount;
                        const done = f.paid >= cum;
                        return <li key={k} className="flex justify-between"><span>{fmtDate(i.dueDate)}{i.note && ` · ${i.note}`}</span><span className={done ? 'text-emerald-600' : 'text-slate-700'}>{rupees(i.amount)} {done ? '✓' : ''}</span></li>;
                      });
                    })()}
                  </ul>
                </div>
              )}
              {f.payments.length > 0 && (
                <div>
                  <div className="mb-1 text-xs font-semibold text-slate-500">Payments</div>
                  <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 text-xs">
                    {f.payments.map((p) => (
                      <li key={p._id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <span>{fmtDate(p.date)} · {p.mode}</span>
                        <span className="flex items-center gap-2"><b>{rupees(p.amount)}</b><button onClick={() => receipt(p)} className="text-brand-600" title={`Receipt ${p.receiptNo}`}><FaPrint /></button></span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

/** Classroom course admissions in the student dashboard ("My Courses" tab) */
export default function MyAdmissions() {
  const { data } = useApi('/student/admissions', []);
  const { data: coaching } = useApi('/student/coaching', []);
  if (!data.length) return null;
  const byId = Object.fromEntries(coaching.map((c) => [c._id, c]));
  return (
    <section className="mb-10">
      <h2 className="mb-4 flex items-center gap-2 text-lg"><FaChalkboardTeacher className="text-brand-600" /> Classroom training</h2>
      <div className="grid gap-5 lg:grid-cols-2">
        {data.map((a) => {
          const [label, cls] = STATUS[a.status] || STATUS.pending;
          return (
            <div key={a._id} className="card p-5">
              <div className="flex gap-4">
                <span className="icon-3d h-14 w-14 shrink-0 bg-gradient-to-br from-brand-500 to-brand-800 text-2xl"><Icon name={a.course?.icon} /></span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    {a.course?.slug ? <Link to={`/courses/${a.course.slug}`} className="font-semibold text-slate-900 hover:text-brand-700">{a.course.title}</Link> : <b className="text-slate-900">{a.courseTitle}</b>}
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${cls}`}>{label}</span>
                  </div>
                  <div className="mt-2 space-y-1 text-xs text-slate-500">
                    {a.enrollmentNo && <div className="flex items-center gap-1.5"><FaIdCard /> Enrollment No. <b className="text-slate-700">{a.enrollmentNo}</b></div>}
                    {a.admissionDate && <div className="flex items-center gap-1.5"><FaCalendarAlt /> Admission: {fmtDate(a.admissionDate)}{a.startDate && ` · Training: ${fmtDate(a.startDate)} – ${a.endDate ? fmtDate(a.endDate) : 'ongoing'}`}</div>}
                    {(a.batchName || a.preferredBatch) && <div>Batch: {a.batchName || `${a.preferredBatch} (preferred)`}{a.mode && ` · ${a.mode}`}</div>}
                    {a.status === 'pending' && <div>Applied on {fmtDate(a.createdAt)} – our team will contact you soon.</div>}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <WhatsAppGroupButton href={a.whatsappGroup} className="mt-3" />
                    {a.certificateReleased && <Link to="/dashboard?tab=certificates" className="btn btn-sm mt-3 bg-amber-50 text-amber-700 hover:bg-amber-100"><FaAward /> View certificate</Link>}
                  </div>
                </div>
              </div>
              {byId[a._id] && <Details c={byId[a._id]} />}
            </div>
          );
        })}
      </div>
    </section>
  );
}
