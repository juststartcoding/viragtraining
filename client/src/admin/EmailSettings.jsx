import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaEnvelope, FaSave, FaPaperPlane, FaTrash, FaEye, FaEyeSlash, FaCheckCircle, FaTimesCircle } from 'react-icons/fa';
import { api, useApi, errMsg } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Loader } from '../components/ui';

const PRESETS = [
  { label: 'Gmail / Google Workspace', host: 'smtp.gmail.com', port: 465, secure: true, hint: 'Use an App Password (Google Account → Security → 2-Step Verification → App passwords), not your normal Gmail password.' },
  { label: 'CyberPanel / own domain email', host: 'mail.viragtrainingsolutions.com', port: 465, secure: true, hint: 'Create the mailbox in CyberPanel → Email → Create Email (e.g. info@yourdomain). Use that address and its password.' },
  { label: 'Zoho Mail', host: 'smtp.zoho.in', port: 465, secure: true, hint: 'Use your Zoho email + password (or an app-specific password if 2FA is on).' },
];
const STATUS = { sent: 'bg-emerald-50 text-emerald-700', failed: 'bg-red-50 text-red-600', skipped: 'bg-slate-100 text-slate-500' };

function Log() {
  const { data, loading, reload } = useApi('/admin/email-log', []);
  return (
    <div className="card mt-6 overflow-x-auto">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h2 className="text-lg">Recent emails</h2>
        <button onClick={reload} className="btn btn-outline btn-sm">Refresh</button>
      </div>
      {loading ? <Loader className="py-10" /> : (
        <table className="mtable w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">When</th><th className="px-4 py-3">To</th><th className="px-4 py-3">Subject</th><th className="px-4 py-3">Status</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {data.map((l) => (
              <tr key={l._id}>
                <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDateTime(l.createdAt)}</td>
                <td className="px-4 py-2.5 text-xs">{l.to}</td>
                <td className="px-4 py-2.5 text-xs text-slate-700">{l.subject}</td>
                <td className="px-4 py-2.5 text-xs"><span className={`rounded-full px-2 py-0.5 font-semibold ${STATUS[l.status]}`}>{l.status}</span>{l.error && <div className="mt-1 max-w-xs text-red-600 [overflow-wrap:anywhere]">{l.error}</div>}</td>
              </tr>
            ))}
            {!data.length && <tr><td colSpan={4} className="py-10 text-center text-slate-400">No emails yet.</td></tr>}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default function EmailSettings() {
  const [cfg, setCfg] = useState(null);
  const [f, setF] = useState(null);
  const [showPass, setShowPass] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [busy, setBusy] = useState('');
  const [result, setResult] = useState(null);
  const [logKey, setLogKey] = useState(0);

  const load = (d) => {
    setCfg(d);
    setF({ host: d.host || '', port: d.port || 465, secure: d.secure ?? true, user: d.user || '', pass: '', fromName: d.fromName || '', fromEmail: d.fromEmail || '', replyTo: d.replyTo || '', enabled: d.enabled !== false, paymentReminders: d.paymentReminders !== false });
  };
  useEffect(() => {
    api.get('/admin/email-settings').then(({ data }) => load(data)).catch((e) => toast.error(errMsg(e)));
  }, []);
  if (!f) return <Loader className="py-20" />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const preset = PRESETS.find((p) => p.host === f.host);

  const save = async () => {
    setBusy('save');
    try {
      load((await api.put('/admin/email-settings', { ...f, port: Number(f.port) })).data);
      toast.success('Email settings saved');
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const test = async () => {
    setBusy('test');
    setResult(null);
    try {
      setResult((await api.post('/admin/email-settings/test', { to: testTo })).data);
    } catch (e) {
      setResult({ ok: false, message: errMsg(e) });
    } finally {
      setBusy('');
      setLogKey((k) => k + 1);
    }
  };
  const remove = async () => {
    if (!confirm('Remove the saved email settings? Emails will stop until you set them again.')) return;
    load((await api.delete('/admin/email-settings')).data);
    toast.success('Removed');
  };

  return (
    <div className="max-w-4xl">
      <div className="mb-6">
        <h1 className="flex items-center gap-2 text-2xl"><FaEnvelope className="text-brand-600" /> Email</h1>
        <p className="text-sm text-slate-500">When a student is enrolled (online course, live batch, webinar, or a confirmed classroom admission) they get an email with their login (username + password) and the WhatsApp group link. People who leave the payment unfinished get a reminder.</p>
      </div>

      <div className={`mb-6 flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold ${cfg.configured ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-800'}`}>
        {cfg.configured ? <FaCheckCircle /> : <FaTimesCircle />}
        {cfg.configured ? `Email sending is ON${cfg.source === 'env' ? ' (from server .env)' : ''} – ${cfg.fromEmail || cfg.user}` : 'Email is not set up yet – students will not receive enrollment emails.'}
      </div>

      <div className="card space-y-5 p-6">
        <div>
          <span className="label">Quick setup</span>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button key={p.label} type="button" onClick={() => setF({ ...f, host: p.host, port: p.port, secure: p.secure })} className={`btn btn-sm ${f.host === p.host ? 'btn-primary' : 'btn-outline'}`}>{p.label}</button>
            ))}
          </div>
          {preset && <p className="mt-2 text-xs text-slate-500">{preset.hint}</p>}
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <label className="block sm:col-span-2"><span className="label">SMTP host *</span><input className="input" value={f.host} onChange={set('host')} placeholder="smtp.gmail.com" /></label>
          <label className="block"><span className="label">Port (465 = SSL, 587 = STARTTLS)</span>
            <input type="number" min={1} max={65535} list="smtp-ports" className="input" value={f.port} onChange={(e) => setF({ ...f, port: e.target.value, secure: Number(e.target.value) === 465 })} />
            <datalist id="smtp-ports"><option value="465" /><option value="587" /><option value="25" /></datalist>
          </label>
          <label className="block sm:col-span-2"><span className="label">Username (email login)</span><input className="input" autoComplete="off" value={f.user} onChange={set('user')} placeholder="info@yourdomain.com" /></label>
          <label className="block"><span className="label">Password</span>
            <div className="relative">
              <input type={showPass ? 'text' : 'password'} autoComplete="new-password" className="input pr-11" value={f.pass} onChange={set('pass')} placeholder={cfg.hasPassword ? 'Saved – leave empty to keep' : ''} />
              <button type="button" onClick={() => setShowPass(!showPass)} className="absolute right-3 top-3 text-slate-400" aria-label="Show password">{showPass ? <FaEyeSlash /> : <FaEye />}</button>
            </div>
          </label>
          <label className="block"><span className="label">From name</span><input className="input" value={f.fromName} onChange={set('fromName')} placeholder="Virag Training Solutions" /></label>
          <label className="block"><span className="label">From email</span><input className="input" value={f.fromEmail} onChange={set('fromEmail')} placeholder="same as username" /></label>
          <label className="block"><span className="label">Reply-to (optional)</span><input className="input" value={f.replyTo} onChange={set('replyTo')} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.enabled} onChange={set('enabled')} /> Send emails to students</label>
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1 accent-brand-600" checked={f.paymentReminders} onChange={set('paymentReminders')} />
          <span>Payment reminders – if someone reaches the payment page but does not pay, email them a “Complete payment” link (after 30 minutes, and once more after 24 hours). Not sent if they paid or already submitted the UTR.</span>
        </label>
        <p className="text-xs text-slate-500">The password is stored encrypted and is never shown again.</p>
        <div className="flex flex-wrap gap-2">
          <button onClick={save} disabled={busy === 'save'} className="btn btn-primary"><FaSave /> {busy === 'save' ? 'Saving…' : 'Save'}</button>
          {cfg.source === 'admin' && <button onClick={remove} className="btn btn-outline text-red-600"><FaTrash /> Remove</button>}
        </div>
      </div>

      <div className="card mt-6 p-6">
        <h2 className="text-lg">Send a test email</h2>
        <p className="mb-3 text-sm text-slate-500">Save first, then send a test to your own inbox.</p>
        <div className="flex flex-wrap gap-2">
          <input type="email" className="input max-w-sm flex-1" value={testTo} onChange={(e) => setTestTo(e.target.value)} placeholder="you@example.com" />
          <button onClick={test} disabled={!testTo || busy === 'test' || !cfg.configured} className="btn btn-accent"><FaPaperPlane /> {busy === 'test' ? 'Sending…' : 'Send test'}</button>
        </div>
        {result && <p className={`mt-3 rounded-lg px-3 py-2 text-sm [overflow-wrap:anywhere] ${result.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{result.message}</p>}
      </div>

      <Log key={logKey} />
    </div>
  );
}
