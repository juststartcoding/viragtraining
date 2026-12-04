import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaQrcode, FaSave } from 'react-icons/fa';
import { api, errMsg } from '../lib/api';
import { useSettings } from '../context/SettingsContext';
import { ImageField } from './Fields';

const UPI_RX = /^[\w.-]{2,256}@[a-zA-Z][\w.-]{1,64}$/;

/** UPI ID / QR used for payments when there is no payment gateway */
export default function UpiSettings() {
  const { reload: reloadPublic } = useSettings();
  const [f, setF] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get('/settings').then(({ data }) => setF({ upiId: data.upiId || '', upiName: data.upiName || data.siteName || '', upiQrImage: data.upiQrImage || '', paymentInstructions: data.paymentInstructions || '' }));
  }, []);
  useEffect(() => {
    if (!f?.upiId || !UPI_RX.test(f.upiId) || f.upiQrImage) return setPreview('');
    const link = `upi://pay?pa=${encodeURIComponent(f.upiId)}&pn=${encodeURIComponent(f.upiName)}&cu=INR`;
    import('qrcode').then((QR) => QR.toDataURL(link, { width: 360, margin: 1 })).then(setPreview);
  }, [f?.upiId, f?.upiName, f?.upiQrImage]);
  if (!f) return null;

  const save = async () => {
    if (f.upiId && !UPI_RX.test(f.upiId.trim())) return toast.error('UPI ID should look like name@bank (e.g. virag@okhdfcbank)');
    setBusy(true);
    try {
      await api.put('/settings', { ...f, upiId: f.upiId.trim(), upiName: f.upiName.trim() });
      toast.success('UPI payment details saved');
      reloadPublic();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card mt-6 space-y-4 p-6">
      <div>
        <h2 className="flex items-center gap-2 text-lg"><FaQrcode className="text-brand-600" /> UPI / QR code payments <span className="text-sm font-normal text-slate-500">(no gateway needed)</span></h2>
        <p className="mt-1 text-sm text-slate-600">
          Used whenever online payments (Razorpay) are off. Students see a QR code with the exact amount, pay from any UPI app and submit the UTR + screenshot.
          You verify it in your bank/UPI app and click <b>Verify &amp; approve</b> in Orders – access is given instantly.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">UPI ID</span>
          <input className="input font-mono" placeholder="yourname@okhdfcbank" value={f.upiId} onChange={(e) => setF({ ...f, upiId: e.target.value })} />
        </label>
        <label className="block"><span className="label">Payee name (shown in the UPI app)</span>
          <input className="input" value={f.upiName} onChange={(e) => setF({ ...f, upiName: e.target.value })} />
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-start">
        <div>
          <span className="label">Your own QR image (optional)</span>
          <ImageField value={f.upiQrImage} onChange={(upiQrImage) => setF({ ...f, upiQrImage })} />
          <p className="mt-1 text-xs text-slate-500">
            Leave empty to auto-generate a QR from the UPI ID <b>with the amount already filled in</b> (recommended). With your own printed/merchant QR, students have to type the amount themselves.
          </p>
        </div>
        {preview && (
          <div className="text-center">
            <img src={preview} alt="QR preview" className="h-36 w-36 rounded-xl border border-slate-200 p-1" />
            <div className="mt-1 text-[11px] text-slate-500">Preview – scan to test</div>
          </div>
        )}
      </div>
      <label className="block"><span className="label">Extra instructions (shown if no UPI ID/QR is set)</span>
        <textarea className="input" rows={3} value={f.paymentInstructions} onChange={(e) => setF({ ...f, paymentInstructions: e.target.value })} />
      </label>
      <button onClick={save} disabled={busy} className="btn btn-primary"><FaSave /> {busy ? 'Saving…' : 'Save UPI details'}</button>
    </section>
  );
}
