import { Link } from 'react-router-dom';
import { FaChalkboardTeacher, FaCalendarAlt, FaIdCard, FaAward } from 'react-icons/fa';
import { useApi } from '../../lib/api';
import { fmtDate, rupees } from '../../lib/format';
import Icon from '../../components/Icon';

const STATUS = {
  pending: ['Application received', 'bg-amber-50 text-amber-700'],
  confirmed: ['Enrolled', 'bg-emerald-50 text-emerald-700'],
  completed: ['Completed', 'bg-brand-50 text-brand-700'],
};

/** Classroom course admissions in the student dashboard ("My Courses" tab) */
export default function MyAdmissions() {
  const { data } = useApi('/student/admissions', []);
  if (!data.length) return null;
  return (
    <section className="mb-10">
      <h2 className="mb-4 flex items-center gap-2 text-lg"><FaChalkboardTeacher className="text-brand-600" /> Classroom training</h2>
      <div className="grid gap-5 md:grid-cols-2">
        {data.map((a) => {
          const [label, cls] = STATUS[a.status] || STATUS.pending;
          return (
            <div key={a._id} className="card flex gap-4 p-5">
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
                {a.feeTotal > 0 && (
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-xs"><span className="text-slate-500">Fees paid</span><b className="text-slate-800">{rupees(a.feePaid)} / {rupees(a.feeTotal)}</b></div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, (a.feePaid / a.feeTotal) * 100)}%` }} /></div>
                  </div>
                )}
                {a.certificateReleased && <Link to="/dashboard?tab=certificates" className="btn btn-sm mt-3 bg-amber-50 text-amber-700 hover:bg-amber-100"><FaAward /> View certificate</Link>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
