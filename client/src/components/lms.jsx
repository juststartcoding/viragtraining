import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { FaCheckCircle, FaChevronDown, FaTimes, FaWhatsapp, FaClock, FaCalendarAlt, FaPlayCircle, FaUsers, FaVideo, FaBookOpen, FaFacebookF, FaInstagram, FaYoutube, FaLinkedinIn, FaTwitter, FaStar } from 'react-icons/fa';
import { useStudent } from '../context/StudentContext';
import { useSettings } from '../context/SettingsContext';
import { api, assetUrl, errMsg } from '../lib/api';
import { buy } from '../lib/checkout';
import { inr, discount, videoEmbed, fmtDateTime, fmtDate, fmtMins } from '../lib/format';
import { Tilt } from './Effects';
import { FitImage } from './ui';
import Icon from './Icon';

/* ---------------- Countdown ---------------- */
export function useCountdown(target) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(new Date(target).getTime() - now, 0);
  return { done: diff <= 0, d: Math.floor(diff / 86400000), h: Math.floor(diff / 3600000) % 24, m: Math.floor(diff / 60000) % 60, s: Math.floor(diff / 1000) % 60 };
}

export function Countdown({ to, dark = true, size = 'lg' }) {
  const c = useCountdown(to);
  if (c.done) return null;
  const box = size === 'lg' ? 'h-16 w-16 text-2xl md:h-20 md:w-20 md:text-3xl' : 'h-12 w-12 text-lg';
  return (
    <div className="flex gap-2.5">
      {[['Days', c.d], ['Hours', c.h], ['Mins', c.m], ['Secs', c.s]].map(([l, v]) => (
        <div key={l} className="text-center">
          <div className={`${box} flex items-center justify-center rounded-2xl font-extrabold tabular-nums ${dark ? 'glass text-white' : 'bg-brand-950 text-white shadow-lg'}`}>{String(v).padStart(2, '0')}</div>
          <div className={`mt-1.5 text-[11px] font-semibold uppercase tracking-wider ${dark ? 'text-brand-200' : 'text-slate-500'}`}>{l}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------------- Simple building blocks ---------------- */
export function CheckList({ items = [], cols = 2, dark = false }) {
  if (!items.length) return null;
  return (
    <ul className={`grid gap-3 ${cols === 2 ? 'sm:grid-cols-2' : ''}`}>
      {items.map((x) => (
        <li key={x} className={`flex items-start gap-3 ${dark ? 'text-brand-50' : 'text-slate-700'}`}>
          <FaCheckCircle className="mt-1 shrink-0 text-emerald-500" /> <span>{x}</span>
        </li>
      ))}
    </ul>
  );
}

export function Faqs({ items = [] }) {
  const [open, setOpen] = useState(0);
  if (!items.length) return null;
  return (
    <div className="space-y-3">
      {items.map((f, i) => (
        <div key={i} className="card overflow-hidden">
          <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-semibold text-slate-900">
            {f.q}
            <FaChevronDown className={`shrink-0 text-brand-600 transition ${open === i ? 'rotate-180' : ''}`} />
          </button>
          {open === i && <p className="whitespace-pre-line px-6 pb-5 text-slate-600">{f.a}</p>}
        </div>
      ))}
    </div>
  );
}

export function PriceTag({ price, mrp, light = false }) {
  const off = discount(price, mrp);
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span className={`text-4xl font-extrabold ${light ? 'text-white' : 'text-slate-900'}`}>{inr(price)}</span>
      {off > 0 && (
        <>
          <span className={`text-lg line-through ${light ? 'text-brand-200' : 'text-slate-400'}`}>{inr(mrp)}</span>
          <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white">{off}% OFF</span>
        </>
      )}
    </div>
  );
}

export function Person({ p, label = 'Your Instructor' }) {
  if (!p?.name) return null;
  return (
    <div className="card flex flex-col gap-6 p-6 sm:flex-row sm:items-center md:p-8">
      {p.photo ? (
        <img src={assetUrl(p.photo)} alt={p.name} className="h-28 w-28 shrink-0 rounded-2xl object-cover shadow-lg" />
      ) : (
        <div className="icon-3d h-28 w-28 shrink-0 bg-gradient-to-br from-brand-500 to-brand-800 text-4xl font-extrabold">{p.name[0]}</div>
      )}
      <div>
        <div className="text-xs font-semibold uppercase tracking-wider text-brand-600">{label}</div>
        <h3 className="mt-1 text-2xl">{p.name}</h3>
        {p.title && <div className="font-medium text-slate-500">{p.title}</div>}
        {p.bio && <p className="mt-3 whitespace-pre-line text-slate-600">{p.bio}</p>}
      </div>
    </div>
  );
}

export function VideoPlayer({ url, title }) {
  const v = videoEmbed(url);
  if (!v) return <div className="flex aspect-video items-center justify-center rounded-2xl bg-slate-900 text-sm text-slate-400">Video will be available soon</div>;
  return (
    <div className="aspect-video overflow-hidden rounded-2xl bg-black shadow-2xl">
      {v.type === 'video' ? (
        <video src={v.src} controls controlsList="nodownload" className="h-full w-full" />
      ) : (
        <iframe src={v.src} title={title} className="h-full w-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen />
      )}
    </div>
  );
}

export function Modal({ onClose, children, wide = false }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-950/70 p-3 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`relative my-4 w-full ${wide ? 'max-w-4xl' : 'max-w-md'} rounded-3xl bg-white p-5 shadow-2xl sm:my-8 md:p-8`}>
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-slate-100" aria-label="Close"><FaTimes /></button>
        {children}
      </div>
    </div>
  );
}

/** Shown when Razorpay isn't configured: pay by UPI QR, then submit the UTR (+ screenshot) for verification */
export function ManualPaymentModal({ info, title, onClose, guestEmail = '', onSubmitted }) {
  const { settings } = useSettings();
  const { student } = useStudent();
  const upiId = (settings.upiId || '').trim();
  const payee = (settings.upiName || settings.siteName || '').trim();
  const amount = Number(info.amount) || 0;
  const short = String(info.orderId || '').slice(-6).toUpperCase();
  const note = `${short} ${title}`.replace(/[^\w ₹-]/g, '').slice(0, 40);
  const upiLink = upiId ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payee)}&am=${amount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(note)}` : '';
  const ownQr = settings.upiQrImage ? assetUrl(settings.upiQrImage) : '';
  const [qr, setQr] = useState('');
  const [step, setStep] = useState(info.submitted ? 'done' : 'pay');
  const [utr, setUtr] = useState(info.utr || '');
  const [proof, setProof] = useState('');
  const [busy, setBusy] = useState('');
  const isPhone = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const wa = (settings.whatsapp || '').replace(/\D/g, '');

  useEffect(() => {
    if (ownQr || !upiLink) return;
    import('qrcode').then((QR) => QR.toDataURL(upiLink, { width: 480, margin: 1, errorCorrectionLevel: 'M' })).then(setQr).catch(() => {});
  }, [upiLink, ownQr]);

  const copy = (t) => navigator.clipboard?.writeText(t).then(() => toast.success('UPI ID copied'));
  const upload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    setBusy('upload');
    try {
      setProof((await api.post('/student/upload', fd)).data.url);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
      e.target.value = '';
    }
  };
  const submit = async (e) => {
    e.preventDefault();
    setBusy('submit');
    try {
      const body = { utr: utr.trim(), proofImage: proof };
      if (student) await api.post(`/student/orders/${info.orderId}/payment-proof`, body);
      else await api.post(`/orders/${info.orderId}/payment-proof`, { utr: body.utr, email: guestEmail });
      setStep('done');
      onSubmitted?.({ utr: body.utr });
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
    }
  };
  const waMsg = encodeURIComponent(`Hello, I have paid ${inr(amount)} for "${title}" by UPI.\nOrder: ${short}\nUTR: ${utr}${student ? `\nName: ${student.name}` : ''}`);

  if (step === 'done') {
    return (
      <Modal onClose={onClose}>
        <div className="text-center">
          <div className="icon-3d mx-auto h-16 w-16 bg-gradient-to-br from-emerald-400 to-teal-600 text-3xl"><FaCheckCircle /></div>
          <h3 className="mt-4 text-xl">Payment submitted</h3>
          <p className="mt-2 text-sm text-slate-500">We are verifying your payment{utr && <> (UTR <b className="text-slate-800">{utr}</b>)</>}. Your access will be activated as soon as it is confirmed – usually within a few hours.</p>
          {wa && <a href={`https://wa.me/${wa}?text=${waMsg}`} target="_blank" rel="noreferrer" className="btn mt-5 w-full bg-[#25D366] text-white hover:bg-[#1ebe5b]"><FaWhatsapp className="text-lg" /> Inform us on WhatsApp</a>}
          {student && <Link to="/dashboard?tab=orders" className="btn btn-outline mt-3 w-full">View my orders</Link>}
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <h3 className="pr-8 text-xl">Pay by UPI</h3>
      <p className="mt-1 line-clamp-2 text-sm text-slate-500">{title}</p>
      <div className="mt-4 flex items-end justify-between rounded-2xl bg-slate-50 px-4 py-3">
        <div><div className="text-xs text-slate-500">Amount to pay</div><div className="text-2xl font-extrabold text-slate-900">{inr(amount)}</div></div>
        <div className="text-right text-xs text-slate-500">Order<div className="font-mono font-bold text-slate-800">{short}</div></div>
      </div>

      {upiId || ownQr ? (
        <>
          <div className="mt-4 flex flex-col items-center">
            {(ownQr || qr) ? (
              <img src={ownQr || qr} alt="UPI QR code" className="h-56 w-56 rounded-2xl border border-slate-200 bg-white object-contain p-2 sm:h-60 sm:w-60" />
            ) : <div className="h-56 w-56 animate-pulse rounded-2xl bg-slate-100" />}
            <p className="mt-2 text-center text-xs text-slate-500">
              Scan with any UPI app – Google Pay, PhonePe, Paytm, BHIM
              {ownQr && <><br /><b className="text-amber-700">Enter the amount {inr(amount)} while paying</b></>}
            </p>
          </div>
          {upiId && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm">
              <span className="min-w-0 truncate"><span className="text-slate-500">UPI ID: </span><b className="text-slate-900">{upiId}</b></span>
              <button type="button" onClick={() => copy(upiId)} className="shrink-0 text-xs font-semibold text-brand-600">Copy</button>
            </div>
          )}
          {upiLink && isPhone && <a href={upiLink} className="btn btn-accent mt-3 w-full py-3.5">Pay {inr(amount)} with UPI app</a>}
        </>
      ) : (
        <p className="mt-4 whitespace-pre-line rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{settings.paymentInstructions || 'Please contact us for payment details.'}</p>
      )}

      <form onSubmit={submit} className="mt-5 border-t border-dashed border-slate-200 pt-4">
        <div className="text-sm font-semibold text-slate-800">After paying, enter the transaction details</div>
        <input className="input mt-2 font-mono" required inputMode="text" maxLength={30} placeholder="UTR / UPI transaction ID (12 digits)" value={utr} onChange={(e) => setUtr(e.target.value.replace(/\s/g, ''))} />
        <p className="mt-1 text-[11px] text-slate-400">Find it in your UPI app under the payment details (also called UPI Ref No.).</p>
        {student && (
          <div className="mt-3 flex items-center gap-3">
            <label className="btn btn-outline btn-sm cursor-pointer">
              {busy === 'upload' ? 'Uploading…' : proof ? 'Change screenshot' : 'Add payment screenshot'}
              <input type="file" accept="image/*" className="hidden" onChange={upload} disabled={busy === 'upload'} />
            </label>
            {proof ? <img src={assetUrl(proof)} alt="" className="h-12 w-12 rounded-lg border object-cover" /> : <span className="text-xs text-slate-400">optional, helps us verify faster</span>}
          </div>
        )}
        <button disabled={!!busy} className="btn btn-primary mt-4 w-full py-3.5">{busy === 'submit' ? 'Submitting…' : 'I have paid – submit for verification'}</button>
      </form>
    </Modal>
  );
}

/** Enroll / Buy button for courses and batches: handles login, payment and enrolled state */
export function PurchaseButton({ kind, item, className = '', label }) {
  const { student } = useStudent();
  const nav = useNavigate();
  const loc = useLocation();
  const [state, setState] = useState({ enrolled: false, pending: false, loading: !!student });
  const [busy, setBusy] = useState(false);
  const [manual, setManual] = useState(null);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    if (!student || !item?._id) return setState({ enrolled: false, pending: false, loading: false });
    api
      .get(`/student/enrollment?kind=${kind}&id=${item._id}`)
      .then((r) => setState({ ...r.data, loading: false }))
      .catch(() => setState((s) => ({ ...s, loading: false })));
  }, [student, item?._id, kind]);

  const goTo = kind === 'course' ? `/learn/${item.slug}/watch` : '/dashboard?tab=classes';

  const onClick = async () => {
    if (!student && kind === 'batch' && item.freeJoin) return setJoining(true); // free batch: no account needed
    if (!student) return nav(`/register?next=${encodeURIComponent(loc.pathname)}`);
    if (state.enrolled) return nav(goTo);
    setBusy(true);
    try {
      const r = await buy(kind, item._id);
      if (r.status === 'enrolled' || r.status === 'paid') {
        toast.success('You are enrolled! 🎉');
        setState({ enrolled: true, pending: false });
        nav(goTo);
      } else if (r.status === 'manual') {
        setState({ enrolled: false, pending: true, pendingOrder: { orderId: r.orderId, amount: r.amount, submitted: false } });
        setManual(r);
      }
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const text = state.loading
    ? 'Checking...'
    : state.enrolled
      ? kind === 'course' ? 'Go to Course →' : 'Go to My Classes →'
      : state.pending
        ? state.pendingOrder?.submitted ? 'Payment under verification' : 'Complete payment'
        : busy
          ? 'Please wait...'
          : label || (item.price > 0 ? `Enroll Now – ${inr(item.price)}` : 'Enroll for Free');

  return (
    <>
      <button
        onClick={state.pending && !state.enrolled ? () => setManual(state.pendingOrder || { orderId: '-', amount: item.price }) : onClick}
        disabled={busy || state.loading}
        className={`btn ${state.enrolled ? 'btn-primary' : 'btn-accent'} py-4 text-base ${className}`}
      >
        {text}
      </button>
      {manual && (
        <ManualPaymentModal info={manual} title={item.title} onClose={() => setManual(null)}
          onSubmitted={({ utr }) => setState((x) => ({ ...x, pendingOrder: { ...x.pendingOrder, submitted: true, utr } }))} />
      )}
      {joining && <JoinBatchModal batch={item} onClose={() => setJoining(false)} onJoined={(r) => r.token && setState({ enrolled: true, pending: false, loading: false })} />}
    </>
  );
}

/** Join a free live batch with just name, email and phone – the account is created automatically */
export function JoinBatchModal({ batch, onClose, onJoined }) {
  const { signIn } = useStudent();
  const [f, setF] = useState({ name: '', email: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(`/batches/${batch.slug || batch._id}/join`, f);
      if (data.token) signIn({ token: data.token, user: data.user });
      setDone(data);
      onJoined?.(data);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Modal onClose={onClose}>
        <div className="text-center">
          <div className="icon-3d mx-auto h-16 w-16 bg-gradient-to-br from-emerald-400 to-teal-600 text-3xl"><FaCheckCircle /></div>
          <h3 className="mt-4 text-2xl">{done.already ? 'You are already enrolled!' : 'Thank you for joining! 🎉'}</h3>
          <p className="mt-2 text-sm text-slate-500">{done.batch?.title}{done.batch?.startDate && ` · starts ${fmtDate(done.batch.startDate)}`}{done.batch?.schedule && ` · ${done.batch.schedule}`}</p>
        </div>
        {done.whatsappGroup && (
          <a href={done.whatsappGroup} target="_blank" rel="noreferrer" className="btn mt-5 w-full bg-green-600 text-white hover:bg-green-700"><FaWhatsapp className="text-lg" /> Join the WhatsApp group</a>
        )}
        {done.login ? (
          <div className="mt-5 rounded-2xl bg-brand-50 p-4 text-left text-sm">
            <div className="text-xs font-semibold uppercase tracking-wide text-brand-700">Your student login</div>
            <div className="mt-2">Username: <b className="[overflow-wrap:anywhere]">{done.login.email}</b></div>
            <div>Password: <b className="font-mono text-base">{done.login.password}</b></div>
            <p className="mt-2 text-xs text-slate-500">{done.emailed ? 'We have also emailed these details to you. ' : ''}You are now logged in – please note down this password to log in later.</p>
          </div>
        ) : (
          <p className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm text-amber-800">You already have an account with this email. Log in with your password to see your classes.{!done.already && done.emailed && ' We have emailed you the batch details.'}</p>
        )}
        <Link to={done.login ? '/dashboard?tab=classes' : `/login?next=${encodeURIComponent('/dashboard?tab=classes')}`} onClick={onClose} className="btn btn-primary mt-4 w-full">
          {done.login ? 'Go to My Classes →' : 'Log in'}
        </Link>
        <FollowUs className="mt-5 border-t border-slate-100 pt-4 text-center [&>div:last-child]:justify-center" />
      </Modal>
    );
  }

  return (
    <Modal onClose={onClose}>
      <h3 className="pr-8 text-xl">Join {batch.title}</h3>
      <p className="mt-1 text-sm text-slate-500">Free enrollment – just fill in your details. Your student account is created automatically.</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        <input className="input" required maxLength={100} placeholder="Full name" value={f.name} onChange={set('name')} autoComplete="name" />
        <input className="input" required type="email" maxLength={150} placeholder="Email address" value={f.email} onChange={set('email')} autoComplete="email" />
        <input className="input" required type="tel" maxLength={20} placeholder="Mobile number" value={f.phone} onChange={set('phone')} autoComplete="tel" />
        <button disabled={busy} className="btn btn-accent w-full py-3.5 text-base">{busy ? 'Please wait...' : 'Join Batch – Free'}</button>
        <p className="text-center text-xs text-slate-500">Already have an account? <Link to={`/login?next=${encodeURIComponent(location.pathname)}`} onClick={onClose} className="font-semibold text-brand-700">Log in</Link></p>
      </form>
    </Modal>
  );
}

/* ---------------- Cards ---------------- */
const cover = (img, icon, g = 'from-brand-600 to-brand-900') =>
  img ? (
    <FitImage src={img} className="aspect-video w-full transition duration-500 group-hover:scale-105" />
  ) : (
    <div className={`relative flex aspect-video items-center justify-center overflow-hidden bg-gradient-to-br ${g}`}>
      <div className="grid-lines absolute inset-0 opacity-40" />
      <div className="icon-3d relative h-20 w-20 rotate-[-8deg] border border-white/30 bg-white/15 text-4xl backdrop-blur transition duration-500 group-hover:rotate-0 group-hover:scale-110">
        <Icon name={icon} />
      </div>
    </div>
  );

export function OnlineCourseCard({ c }) {
  const off = discount(c.price, c.mrp);
  return (
    <Tilt as={Link} to={`/learn/${c.slug}`} className="card group flex h-full flex-col overflow-hidden hover:shadow-2xl hover:shadow-brand-900/15">
      <div className="relative overflow-hidden">
        {cover(c.thumbnail, 'software', 'from-indigo-600 to-purple-800')}
        {off > 0 && <span className="absolute left-4 top-4 rounded-full bg-accent-500 px-3 py-1 text-xs font-bold text-white shadow-lg">{off}% OFF</span>}
        <span className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white backdrop-blur"><FaPlayCircle /> Recorded</span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <span className="chip mb-3 self-start">{c.category}</span>
        <h3 className="text-lg leading-snug group-hover:text-brand-700">{c.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-500">{c.subtitle}</p>
        <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><FaBookOpen /> {c.lessonsCount} lessons</span>
          {c.totalMinutes > 0 && <span className="flex items-center gap-1.5"><FaClock /> {fmtMins(c.totalMinutes)}</span>}
        </div>
        <div className="mt-auto flex items-baseline gap-2 border-t border-slate-100 pt-4">
          <span className="text-xl font-extrabold text-slate-900">{inr(c.price)}</span>
          {off > 0 && <span className="text-sm text-slate-400 line-through">{inr(c.mrp)}</span>}
        </div>
      </div>
    </Tilt>
  );
}

export function BatchCard({ b }) {
  return (
    <Tilt as={Link} to={`/batches/${b.slug}`} className="card group flex h-full flex-col overflow-hidden hover:shadow-2xl hover:shadow-brand-900/15">
      <div className="relative overflow-hidden">
        {cover(b.thumbnail, 'users', 'from-emerald-500 to-teal-800')}
        <span className="absolute left-4 top-4 flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-1 text-xs font-bold text-white shadow-lg">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
        </span>
        {b.seatsLeft !== null && b.seatsLeft <= 10 && <span className="absolute right-4 top-4 rounded-full bg-white px-3 py-1 text-xs font-bold text-red-600">Only {b.seatsLeft} seats left</span>}
      </div>
      <div className="flex flex-1 flex-col p-6">
        <h3 className="text-lg leading-snug group-hover:text-brand-700">{b.title}</h3>
        <div className="mt-3 space-y-1.5 text-sm text-slate-600">
          {b.startDate && <div className="flex items-center gap-2"><FaCalendarAlt className="text-brand-500" /> Starts {fmtDate(b.startDate)}</div>}
          {b.schedule && <div className="flex items-center gap-2"><FaClock className="text-brand-500" /> {b.schedule}</div>}
          <div className="flex items-center gap-2"><FaVideo className="text-brand-500" /> {b.mode} · {b.platform}</div>
        </div>
        <div className="mt-auto flex items-baseline gap-2 border-t border-slate-100 pt-4">
          <span className="text-xl font-extrabold text-slate-900">{inr(b.price)}</span>
          {discount(b.price, b.mrp) > 0 && <span className="text-sm text-slate-400 line-through">{inr(b.mrp)}</span>}
        </div>
      </div>
    </Tilt>
  );
}

export function WebinarCard({ w }) {
  const ended = new Date(w.startsAt).getTime() + w.durationMins * 60000 < Date.now();
  return (
    <Tilt as={Link} to={`/webinars/${w.slug}`} className="card group flex h-full flex-col overflow-hidden hover:shadow-2xl hover:shadow-brand-900/15">
      <div className="relative overflow-hidden">
        {cover(w.banner, 'chart', 'from-orange-500 to-rose-700')}
        <span className={`absolute left-4 top-4 rounded-full px-3 py-1 text-xs font-bold shadow-lg ${ended ? 'bg-slate-700 text-white' : 'bg-white text-rose-600'}`}>
          {ended ? 'Ended' : w.price > 0 ? inr(w.price) : 'FREE'}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-6">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent-600"><FaCalendarAlt /> {fmtDateTime(w.startsAt)}</div>
        <h3 className="text-lg leading-snug group-hover:text-brand-700">{w.title}</h3>
        <p className="mt-2 line-clamp-2 text-sm text-slate-500">{w.subtitle}</p>
        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
          <span className="flex items-center gap-1.5 text-slate-500"><FaUsers /> {w.registeredCount} registered</span>
          <span className="font-semibold text-brand-600">{ended ? 'View' : 'Register →'}</span>
        </div>
      </div>
    </Tilt>
  );
}

/** "Join WhatsApp group" button – the link is only sent to enrolled students */
export function WhatsAppGroupButton({ href, className = '', label = 'Join WhatsApp group' }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className={`btn btn-sm bg-green-600 text-white hover:bg-green-700 ${className}`}>
      <FaWhatsapp /> {label}
    </a>
  );
}

const SOCIAL = {
  instagram: [FaInstagram, 'Instagram', 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400'],
  facebook: [FaFacebookF, 'Facebook', 'bg-[#1877f2]'],
  youtube: [FaYoutube, 'YouTube', 'bg-[#ff0000]'],
  linkedin: [FaLinkedinIn, 'LinkedIn', 'bg-[#0a66c2]'],
  twitter: [FaTwitter, 'X', 'bg-slate-900'],
};

/** "Follow us" buttons from Site Settings → Social links */
export function FollowUs({ title = 'Follow us for free classes, tips & job updates', className = '' }) {
  const { settings } = useSettings();
  const links = Object.entries(SOCIAL).filter(([k]) => /^https?:\/\//.test(settings.socials?.[k] || ''));
  if (!links.length) return null;
  return (
    <div className={className}>
      {title && <div className="mb-2 text-sm font-semibold text-slate-700">{title}</div>}
      <div className="flex flex-wrap gap-2">
        {links.map(([k, [I, label, bg]]) => (
          <a key={k} href={settings.socials[k]} target="_blank" rel="noreferrer" className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 ${bg}`}>
            <I /> {label}
          </a>
        ))}
      </div>
    </div>
  );
}

/** "Rate us on Google" + follow buttons – shown to students */
export function RateUsCard({ className = '' }) {
  const { settings } = useSettings();
  const review = /^https?:\/\//.test(settings.googleReviewUrl || '') ? settings.googleReviewUrl : '';
  const hasSocial = Object.keys(SOCIAL).some((k) => settings.socials?.[k]);
  if (!review && !hasSocial) return null;
  return (
    <div className={`card flex flex-col gap-5 p-5 md:flex-row md:items-center md:justify-between ${className}`}>
      {review && (
        <div>
          <div className="text-lg font-bold text-slate-900">Enjoying your training? <span className="text-amber-500">★★★★★</span></div>
          <p className="text-sm text-slate-500">A 1-minute Google review helps other students find us.</p>
          <a href={review} target="_blank" rel="noreferrer" className="btn btn-sm mt-3 bg-amber-500 text-white hover:bg-amber-600"><FaStar /> Rate us on Google</a>
        </div>
      )}
      <FollowUs title={review ? 'Follow us' : undefined} />
    </div>
  );
}
