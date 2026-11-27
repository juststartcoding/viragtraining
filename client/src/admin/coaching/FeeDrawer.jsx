import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { FaTimes, FaPlus, FaTrash, FaPrint, FaWhatsapp, FaSave, FaMagic } from 'react-icons/fa';
import { api, errMsg } from '../../lib/api';
import { fmtDate, rupees } from '../../lib/format';
import { printReceipt, openReceiptWindow } from '../../lib/receipt';
import { useSettings } from '../../context/SettingsContext';
import { Loader } from '../../components/ui';

const MODES = ['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque', 'Online'];
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const dayStr = (d) => (d ? new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date(d)) : '');
const addMonths = (d, m) => {
  const x = new Date(`${d}T12:00:00`);
  x.setMonth(x.getMonth() + m);
  return x.toISOString().slice(0, 10);
};
export const waLink = (phone = '', text = '') => {
  const d = phone.replace(/\D/g, '');
  return `https://wa.me/${d.length === 10 ? `91${d}` : d}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};

export function Stat({ label, value, tone = 'text-slate-900' }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3">
      <div className="text-xs text-slate-500">{label}</div>
      <div className={`text-lg font-extrabold ${tone}`}>{value}</div>
    </div>
  );
}

/** Fee plan (total, discount, instalments) + payments & receipts for one admission */
export default function FeeDrawer({ admissionId, onClose, onChanged }) {
  const { settings } = useSettings();
  const [d, setD] = useState(null);
  const [plan, setPlan] = useState(null);
  const [pay, setPay] = useState({ amount: '', mode: 'Cash', date: today(), reference: '', note: '' });
  const [split, setSplit] = useState(3);
  const [busy, setBusy] = useState('');

  const load = async () => {
    const { data } = await api.get(`/admin/admissions/${admissionId}/fees`);
    setD(data);
    setPlan({ feeTotal: data.admission.feeTotal || 0, discount: data.admission.discount || 0, installments: (data.admission.installments || []).map((i) => ({ ...i, dueDate: dayStr(i.dueDate) })) });
  };
  useEffect(() => {
    load().catch((e) => toast.error(errMsg(e)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admissionId]);

  if (!d || !plan) {
    return (
      <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/50"><div className="w-full max-w-3xl bg-white"><Loader /></div></div>
    );
  }
  const { admission: a, payments, status: st } = d;
  const net = Math.max(0, (Number(plan.feeTotal) || 0) - (Number(plan.discount) || 0));
  const planSum = plan.installments.reduce((n, i) => n + (Number(i.amount) || 0), 0);

  const savePlan = async () => {
    setBusy('plan');
    try {
      const { data } = await api.put(`/admin/admissions/${admissionId}/fee-plan`, plan);
      setD(data);
      toast.success('Fee plan saved');
      onChanged?.();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy('');
    }
  };
  const autoSplit = () => {
    const n = Math.max(1, Math.min(24, Number(split) || 1));
    const base = Math.floor(net / n);
    const start = dayStr(a.admissionDate) || today();
    setPlan({ ...plan, installments: Array.from({ length: n }, (_, i) => ({ dueDate: addMonths(start, i), amount: i === n - 1 ? net - base * (n - 1) : base, note: `Instalment ${i + 1}` })) });
  };
  const addPayment = async (e) => {
    e.preventDefault();
    setBusy('pay');
    try {
      const { data } = await api.post(`/admin/admissions/${admissionId}/payments`, pay);
      setD(data);
      toast.success(`Payment saved – receipt ${data.payment.receiptNo}. Use the print icon to print it.`);
      setPay({ ...pay, amount: '', reference: '', note: '' });
      onChanged?.();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy('');
    }
  };
  const receipt = async (p) => {
    const w = openReceiptWindow();
    try {
      printReceipt((await api.get(`/admin/payments/${p._id}/receipt`)).data, w);
    } catch (e) {
      w?.close();
      toast.error(errMsg(e));
    }
  };
  const remove = async (p) => {
    if (!confirm(`Delete receipt ${p.receiptNo} (${rupees(p.amount)})? Use this only for a wrong entry.`)) return;
    await api.delete(`/admin/payments/${p._id}`);
    toast.success('Payment deleted');
    await load();
    onChanged?.();
  };
  const reminder = `Hello ${a.user?.name}, this is a reminder from ${settings.siteName} for your ${a.courseTitle} fees.${st.overdue ? ` Overdue: ${rupees(st.overdue)}.` : ''} Balance: ${rupees(st.balance)}${st.next ? `, next instalment ${rupees(st.next.amount)} due on ${fmtDate(st.next.dueDate)}` : ''}. Please ignore if already paid. Thank you!`;

  return (
    <div className="fixed inset-0 z-[55] flex justify-end bg-slate-900/50 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex h-full w-full max-w-3xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-lg">Fees – {a.user?.name}</h2>
            <p className="text-xs text-slate-500">{a.courseTitle}{a.enrollmentNo && ` · ${a.enrollmentNo}`}{a.batch?.name && ` · ${a.batch.name}`}</p>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100" aria-label="Close"><FaTimes /></button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto p-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Net fees" value={rupees(st.net)} />
            <Stat label="Paid" value={rupees(st.paid)} tone="text-emerald-600" />
            <Stat label="Balance" value={rupees(st.balance)} tone={st.balance ? 'text-amber-600' : 'text-emerald-600'} />
            <Stat label="Overdue" value={rupees(st.overdue)} tone={st.overdue ? 'text-red-600' : 'text-slate-400'} />
          </div>
          {st.next && <p className="-mt-3 text-sm text-slate-600">Next instalment: <b>{rupees(st.next.amount)}</b> due {fmtDate(st.next.dueDate)}</p>}
          {st.balance > 0 && a.user?.phone && (
            <a href={waLink(a.user.phone, reminder)} target="_blank" rel="noreferrer" className="btn btn-sm -mt-2 bg-[#25D366] text-white"><FaWhatsapp /> Send fee reminder</a>
          )}

          {/* Collect payment */}
          <form onSubmit={addPayment} className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
            <h3 className="mb-3 text-base">Collect payment</h3>
            <div className="grid gap-3 sm:grid-cols-4">
              <input type="number" min={1} required className="input" placeholder="Amount ₹" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} />
              <select className="input" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>{MODES.map((m) => <option key={m}>{m}</option>)}</select>
              <input type="date" className="input" max={today()} value={pay.date} onChange={(e) => setPay({ ...pay, date: e.target.value })} />
              <input className="input" placeholder="UPI ref / cheque no." value={pay.reference} onChange={(e) => setPay({ ...pay, reference: e.target.value })} />
              <input className="input sm:col-span-3" placeholder="Note (optional)" value={pay.note} onChange={(e) => setPay({ ...pay, note: e.target.value })} />
              <button disabled={busy === 'pay'} className="btn btn-primary"><FaPlus /> {busy === 'pay' ? 'Saving…' : 'Save & receipt'}</button>
            </div>
            {st.balance > 0 && <button type="button" onClick={() => setPay({ ...pay, amount: String(st.next?.amount || st.balance) })} className="mt-2 text-xs font-semibold text-emerald-700">Fill {st.next ? 'next instalment' : 'balance'} ({rupees(st.next?.amount || st.balance)})</button>}
          </form>

          {/* Payments */}
          <div>
            <h3 className="mb-2 text-base">Payments & receipts</h3>
            {payments.length ? (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm">
                {payments.map((p) => (
                  <li key={p._id} className="flex flex-wrap items-center gap-3 px-4 py-2.5">
                    <span className="w-28 text-xs text-slate-500">{fmtDate(p.date)}</span>
                    <b className="w-24 text-slate-900">{rupees(p.amount)}</b>
                    <span className="text-xs text-slate-500">{p.mode}{p.reference && ` · ${p.reference}`}</span>
                    <span className="ml-auto font-mono text-xs text-slate-500">{p.receiptNo}</span>
                    <button onClick={() => receipt(p)} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Print receipt"><FaPrint /></button>
                    <button onClick={() => remove(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete"><FaTrash /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="text-sm text-slate-400">No payments recorded yet{a.feePaid ? ` (₹${a.feePaid} was entered earlier – it becomes an opening-balance receipt when you record the first payment)` : ''}.</p>}
          </div>

          {/* Fee plan */}
          <div className="rounded-2xl border border-slate-200 p-4">
            <h3 className="mb-3 text-base">Fee plan</h3>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs text-slate-500">Total fees ₹<input type="number" min={0} className="input mt-1" value={plan.feeTotal} onChange={(e) => setPlan({ ...plan, feeTotal: e.target.value })} /></label>
              <label className="text-xs text-slate-500">Discount ₹<input type="number" min={0} className="input mt-1" value={plan.discount} onChange={(e) => setPlan({ ...plan, discount: e.target.value })} /></label>
              <div className="text-xs text-slate-500">Net payable<div className="mt-1 rounded-xl bg-slate-50 px-4 py-2.5 text-base font-bold text-slate-900">{rupees(net)}</div></div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-sm font-semibold text-slate-700">Instalments</span>
              <input type="number" min={1} max={24} className="input w-20 py-1.5" value={split} onChange={(e) => setSplit(e.target.value)} />
              <button type="button" onClick={autoSplit} className="btn btn-outline btn-sm"><FaMagic /> Split monthly</button>
              <button type="button" onClick={() => setPlan({ ...plan, installments: [...plan.installments, { dueDate: today(), amount: '', note: '' }] })} className="btn btn-outline btn-sm"><FaPlus /> Add</button>
            </div>
            <div className="mt-3 space-y-2">
              {plan.installments.map((i, k) => (
                <div key={k} className="flex gap-2">
                  <input type="date" className="input" value={i.dueDate} onChange={(e) => setPlan({ ...plan, installments: plan.installments.map((x, j) => (j === k ? { ...x, dueDate: e.target.value } : x)) })} />
                  <input type="number" min={0} className="input" placeholder="Amount" value={i.amount} onChange={(e) => setPlan({ ...plan, installments: plan.installments.map((x, j) => (j === k ? { ...x, amount: e.target.value } : x)) })} />
                  <input className="input" placeholder="Note" value={i.note} onChange={(e) => setPlan({ ...plan, installments: plan.installments.map((x, j) => (j === k ? { ...x, note: e.target.value } : x)) })} />
                  <button type="button" onClick={() => setPlan({ ...plan, installments: plan.installments.filter((_, j) => j !== k) })} className="btn btn-danger btn-sm" aria-label="Remove"><FaTrash /></button>
                </div>
              ))}
              {plan.installments.length > 0 && planSum !== net && <p className="text-xs text-amber-700">Instalments add up to {rupees(planSum)}, net fees are {rupees(net)}.</p>}
            </div>
            <button onClick={savePlan} disabled={busy === 'plan'} className="btn btn-primary btn-sm mt-4"><FaSave /> {busy === 'plan' ? 'Saving…' : 'Save fee plan'}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
