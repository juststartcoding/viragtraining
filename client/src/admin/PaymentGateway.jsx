import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaShieldAlt, FaPlug, FaSave, FaCopy, FaTrash, FaExternalLinkAlt, FaCheckCircle, FaTimesCircle, FaEye, FaEyeSlash } from 'react-icons/fa';
import { api, errMsg } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Loader } from '../components/ui';
import UpiSettings from './UpiSettings';

const MODE = {
  live: ['LIVE – real payments', 'bg-emerald-50 text-emerald-700 border-emerald-200'],
  test: ['TEST – no real money', 'bg-amber-50 text-amber-800 border-amber-200'],
  unknown: ['ON – key format not recognised', 'bg-amber-50 text-amber-800 border-amber-200'],
  off: ['OFF – manual payments only', 'bg-slate-100 text-slate-600 border-slate-200'],
};

function Secret({ label, value, onChange, savedHint, placeholder }) {
  const [show, setShow] = useState(false);
  return (
    <label className="block">
      <span className="label">{label}</span>
      <div className="relative">
        <input type={show ? 'text' : 'password'} autoComplete="new-password" className="input pr-11 font-mono" value={value} onChange={(e) => onChange(e.target.value)}
          placeholder={savedHint ? `${savedHint} saved – leave empty to keep` : placeholder} />
        <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-3 text-slate-400" aria-label={show ? 'Hide' : 'Show'}>{show ? <FaEyeSlash /> : <FaEye />}</button>
      </div>
    </label>
  );
}

export default function PaymentGateway() {
  const [d, setD] = useState(null);
  const [f, setF] = useState({ keyId: '', keySecret: '', webhookSecret: '', enabled: true });
  const [busy, setBusy] = useState('');
  const [test, setTest] = useState(null);

  const apply = (data) => {
    setD(data);
    setF({ keyId: data.keyId, keySecret: '', webhookSecret: '', enabled: data.enabledSwitch });
  };
  useEffect(() => {
    api.get('/admin/payment-settings').then((r) => apply(r.data)).catch((e) => toast.error(errMsg(e)));
  }, []);
  if (!d) return <Loader />;

  const save = async () => {
    setBusy('save');
    try {
      const { data } = await api.put('/admin/payment-settings', f);
      apply(data);
      toast.success('Payment settings saved');
      if (f.keySecret || f.keyId !== d.keyId) runTest(true);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const runTest = async (afterSave = false) => {
    setBusy('test');
    try {
      const body = afterSave ? {} : { keyId: f.keyId, keySecret: f.keySecret };
      const { data } = await api.post('/admin/payment-settings/test', body);
      setTest(data);
      (data.ok ? toast.success : toast.error)(data.message);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const remove = async () => {
    if (!confirm('Remove the Razorpay keys saved here? Online payments will stop (unless keys are also set in server/.env).')) return;
    const { data } = await api.delete('/admin/payment-settings');
    apply(data);
    setTest(null);
    toast.success('Keys removed');
  };
  const copy = (t) => navigator.clipboard.writeText(t).then(() => toast.success('Copied'));
  const [modeLabel, modeCls] = MODE[d.mode] || MODE.off;
  const looksLive = f.keyId.startsWith('rzp_live_');

  return (
    <div className="max-w-4xl">
      <h1 className="text-2xl">Payments</h1>
      <p className="text-sm text-slate-500">How students pay for live batches, online courses and paid webinars: UPI QR (no gateway needed) or Razorpay (automatic).</p>

      <div className={`mt-5 flex flex-wrap items-center gap-3 rounded-2xl border p-4 ${modeCls}`}>
        <FaShieldAlt className="text-xl" />
        <div className="flex-1">
          <div className="font-bold">Online payments: {modeLabel}</div>
          <div className="text-xs opacity-80">
            {d.source === 'admin' && 'Using the keys saved on this page.'}
            {d.source === 'env' && `Using keys from server/.env (${d.envKeyId}). Save keys here to manage them from the admin panel instead.`}
            {d.source === 'none' && 'No keys yet – students see your manual payment instructions and orders wait for approval in Orders.'}
            {d.switchedOff && ' Switched off below – keys are kept.'}
            {d.webhook ? ' · Webhook secret set ✓' : d.enabled ? ' · Webhook not set (recommended)' : ''}
          </div>
        </div>
      </div>
      <UpiSettings />

      <h2 className="mt-10 text-lg text-slate-500">Online payment gateway (optional)</h2>

      {d.unreadable && (
        <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">The saved Key Secret can no longer be read (the server secret changed). Please enter the Key Secret again and save.</p>
      )}

      <section className="card mt-6 space-y-4 p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg">Razorpay API keys</h2>
          <a href="https://dashboard.razorpay.com/app/website-app-settings/api-keys" target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-sm font-semibold text-brand-600">Get keys <FaExternalLinkAlt className="text-xs" /></a>
        </div>
        <label className="block">
          <span className="label">Key ID</span>
          <input className="input font-mono" placeholder="rzp_test_XXXXXXXXXXXX" value={f.keyId} onChange={(e) => setF({ ...f, keyId: e.target.value.trim() })} />
        </label>
        <Secret label="Key Secret" value={f.keySecret} onChange={(v) => setF({ ...f, keySecret: v })} savedHint={d.keySecret} placeholder="Paste the Key Secret" />
        {looksLive && <p className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">This is a <b>LIVE</b> key – customers will be charged real money. Test once with a small amount first.</p>}
        <label className="flex cursor-pointer items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
          <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} />
          <span><b>Accept online payments</b> <span className="text-slate-500">– untick to pause Razorpay without deleting the keys (students then see manual payment instructions)</span></span>
        </label>
        {(test || d.lastTest) && (
          <div className={`flex items-center gap-2 rounded-xl p-3 text-sm ${(test || d.lastTest).ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
            {(test || d.lastTest).ok ? <FaCheckCircle /> : <FaTimesCircle />} {(test || d.lastTest).message}
            {!test && d.lastTest?.at && <span className="ml-auto text-xs opacity-70">checked {fmtDateTime(d.lastTest.at)}</span>}
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button onClick={save} disabled={busy === 'save'} className="btn btn-primary"><FaSave /> {busy === 'save' ? 'Saving…' : 'Save'}</button>
          <button onClick={() => runTest(false)} disabled={busy === 'test' || !(f.keyId || d.keyId)} className="btn btn-outline"><FaPlug /> {busy === 'test' ? 'Checking…' : 'Test connection'}</button>
          {d.saved && <button onClick={remove} className="btn btn-danger ml-auto"><FaTrash /> Remove keys</button>}
        </div>
      </section>

      <section className="card mt-6 space-y-4 p-6">
        <h2 className="text-lg">Webhook <span className="text-sm font-normal text-slate-500">(recommended)</span></h2>
        <p className="text-sm text-slate-600">Confirms payments even if the student closes the browser right after paying.</p>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
          <li>Razorpay Dashboard → <b>Settings → Webhooks → Add New Webhook</b> (create it in the same Test/Live mode as your keys).</li>
          <li>
            Webhook URL:
            <span className="ml-2 inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2 py-1 font-mono text-xs">{d.webhookUrl}<button onClick={() => copy(d.webhookUrl)} className="text-brand-600" aria-label="Copy"><FaCopy /></button></span>
          </li>
          <li>Active events: <b>payment.captured</b> and <b>order.paid</b>.</li>
          <li>Type any secret there, then paste the same secret below and save.</li>
        </ol>
        <Secret label="Webhook Secret" value={f.webhookSecret} onChange={(v) => setF({ ...f, webhookSecret: v })} savedHint={d.webhookSecret} placeholder="Same secret you typed in Razorpay" />
        <button onClick={save} disabled={busy === 'save'} className="btn btn-primary"><FaSave /> Save</button>
      </section>

      <p className="mt-6 text-xs text-slate-400">
        Secrets are stored encrypted and are never shown again after saving – only their last 4 characters. Only admins can open this page.
        {d.updatedAt && ` Last updated ${fmtDateTime(d.updatedAt)}.`}
      </p>
    </div>
  );
}
