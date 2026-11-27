import { Link } from 'react-router-dom';
import { FaRupeeSign, FaExclamationTriangle, FaPhoneAlt, FaUsers, FaClipboardCheck, FaCheckCircle } from 'react-icons/fa';
import { useApi } from '../../lib/api';
import { rupees } from '../../lib/format';

/** Coaching snapshot for the admin dashboard */
export default function CoachingOverview() {
  const { data } = useApi('/admin/coaching-stats');
  if (!data) return null;
  const cards = [
    ['Collected today', rupees(data.collectedToday), `This month ${rupees(data.collectedMonth)}`, FaRupeeSign, '/admin/fees', 'from-emerald-500 to-teal-700'],
    ['Fees pending', rupees(data.dues), data.overdue ? `${rupees(data.overdue)} overdue · ${data.overdueStudents} students` : 'Nothing overdue', FaExclamationTriangle, '/admin/fees', 'from-amber-500 to-orange-600'],
    ['Follow-ups due', data.followUpsDue, `${data.newEnquiries} new enquiries`, FaPhoneAlt, '/admin/enquiries?followup=due', 'from-rose-500 to-pink-700'],
    ['Active students', data.activeStudents, `${data.runningBatches} running batches`, FaUsers, '/admin/class-batches', 'from-brand-500 to-brand-800'],
  ];
  return (
    <div className="mb-8">
      <h2 className="mb-4 text-lg">Coaching – today</h2>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(([l, v, sub, I, to, g]) => (
          <Link key={l} to={to} className={`rounded-2xl bg-gradient-to-br ${g} p-5 text-white shadow-lg transition hover:-translate-y-0.5`}>
            <div className="flex items-center justify-between text-sm text-white/85">{l} <I /></div>
            <div className="mt-1 text-2xl font-extrabold">{v}</div>
            <div className="mt-1 text-xs text-white/80">{sub}</div>
          </Link>
        ))}
      </div>
      <div className="card mt-4 p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base">Today’s classes</h3>
          <Link to="/admin/class-batches" className="text-sm font-semibold text-brand-600">All batches</Link>
        </div>
        {data.todayClasses.length ? (
          <ul className="divide-y divide-slate-100">
            {data.todayClasses.map((b) => (
              <li key={b._id} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                <span className="w-24 font-mono text-xs text-slate-500">{b.startTime || '--:--'}{b.endTime && `–${b.endTime}`}</span>
                <div className="min-w-0 flex-1"><b className="text-slate-900">{b.name}</b> <span className="text-xs text-slate-500">· {b.course} · {b.students} students{b.trainer && ` · ${b.trainer}`}{b.room && ` · ${b.room}`}</span></div>
                {b.attendanceTaken ? (
                  <span className="flex items-center gap-1 text-xs font-semibold text-emerald-600"><FaCheckCircle /> Marked</span>
                ) : (
                  <Link to={`/admin/attendance?batch=${b._id}`} className="btn btn-primary btn-sm"><FaClipboardCheck /> Take attendance</Link>
                )}
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-slate-400">No classes scheduled today.</p>}
      </div>
    </div>
  );
}
