import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaUserGraduate, FaCheckCircle, FaHourglassHalf, FaAward } from 'react-icons/fa';
import { api, errMsg } from '../lib/api';
import { useStudent } from '../context/StudentContext';
import { Modal } from './lms';

const BATCHES = ['Morning', 'Afternoon', 'Evening', 'Weekend', 'Any time'];
const MODES = ['Classroom', 'Online', 'Either'];

/** "Apply for admission" box for classroom courses (course detail page) */
export default function AdmissionBox({ course }) {
  const { student, checking } = useStudent();
  const nav = useNavigate();
  const loc = useLocation();
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState({ loading: true, status: null, enrollmentNo: '' });
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ preferredBatch: 'Evening', mode: 'Classroom', qualification: '', college: '', city: '', message: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    if (checking) return;
    if (!student) return setStatus({ loading: false, status: null });
    api
      .get(`/student/admissions/status?course=${course._id}`)
      .then((r) => {
        setStatus({ loading: false, ...r.data });
        // came back from login/register with ?apply=1 → open the form straight away
        if (params.get('apply') === '1' && (!r.data.status || r.data.status === 'cancelled')) setOpen(true);
      })
      .catch(() => setStatus({ loading: false, status: null }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, checking, course._id]);

  const start = () => {
    if (!student) return nav(`/register?next=${encodeURIComponent(`${loc.pathname}?apply=1`)}`);
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    if (params.get('apply')) setParams({}, { replace: true });
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post('/student/admissions', { courseId: course._id, ...f });
      toast.success(data.message);
      setStatus({ loading: false, status: 'pending' });
      close();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  const state = status.status;
  return (
    <div className="hero-grid relative overflow-hidden rounded-2xl bg-brand-950 p-6 text-white shadow-xl">
      <div className="orb -right-10 -top-10 h-40 w-40 bg-accent-500/30" />
      <div className="relative">
        <span className="icon-3d mb-4 h-12 w-12 bg-gradient-to-br from-accent-400 to-rose-600 text-xl"><FaUserGraduate /></span>
        {state === 'pending' ? (
          <>
            <h3 className="text-lg text-white">Application received</h3>
            <p className="mt-1 flex items-center gap-2 text-sm text-brand-100"><FaHourglassHalf /> Our team will contact you to confirm your admission.</p>
            <Link to="/dashboard" className="btn btn-ghost-light btn-sm mt-4">View in dashboard</Link>
          </>
        ) : state === 'confirmed' || state === 'completed' ? (
          <>
            <h3 className="text-lg text-white">{state === 'completed' ? 'Course completed' : 'You are enrolled'}</h3>
            <p className="mt-1 flex items-center gap-2 text-sm text-brand-100">
              {state === 'completed' ? <FaAward /> : <FaCheckCircle className="text-emerald-400" />} Enrollment No. {status.enrollmentNo}
            </p>
            <Link to="/dashboard" className="btn btn-ghost-light btn-sm mt-4">Go to dashboard</Link>
          </>
        ) : (
          <>
            <h3 className="text-lg text-white">Admissions open</h3>
            <p className="mt-1 text-sm text-brand-100/85">Apply online in 1 minute. Our counsellor will call you with batch timings and fee details.</p>
            <button onClick={start} disabled={status.loading} className="btn btn-accent mt-5 w-full py-3.5">Apply for Admission</button>
          </>
        )}
      </div>

      {open && (
        <Modal onClose={close}>
          <form onSubmit={submit} className="space-y-3 text-slate-700">
            <h3 className="pr-8 text-xl">Apply for admission</h3>
            <p className="text-sm text-slate-500">{course.title}</p>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-sm">Preferred batch
                <select className="input mt-1" value={f.preferredBatch} onChange={set('preferredBatch')}>{BATCHES.map((b) => <option key={b}>{b}</option>)}</select>
              </label>
              <label className="block text-sm">Mode
                <select className="input mt-1" value={f.mode} onChange={set('mode')}>{MODES.map((m) => <option key={m}>{m}</option>)}</select>
              </label>
            </div>
            <input className="input" placeholder="Qualification (e.g. BCA 2nd year, B.Tech)" maxLength={120} value={f.qualification} onChange={set('qualification')} />
            <input className="input" placeholder="College / Company" maxLength={160} value={f.college} onChange={set('college')} />
            <input className="input" placeholder="City" maxLength={80} value={f.city} onChange={set('city')} />
            <textarea className="input" rows={3} placeholder="Anything you would like us to know (optional)" maxLength={1000} value={f.message} onChange={set('message')} />
            <button disabled={busy} className="btn btn-accent w-full py-3.5">{busy ? 'Submitting...' : 'Submit application'}</button>
            <p className="text-center text-xs text-slate-400">Applying as {student?.name} ({student?.email})</p>
          </form>
        </Modal>
      )}
    </div>
  );
}
