import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaWhatsapp, FaRupeeSign, FaDownload, FaPrint } from 'react-icons/fa';
import { api, useApi, errMsg } from '../../lib/api';
import { fmtDate, rupees } from '../../lib/format';
import { printReceipt, openReceiptWindow } from '../../lib/receipt';
import { useSettings } from '../../context/SettingsContext';
import { Loader } from '../../components/ui';
import FeeDrawer, { waLink, Stat } from './FeeDrawer';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
const csv = (name, head, rows) => {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + [head, ...rows].map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = `${name}-${today()}.csv`;
  a.click();
};

function Dues({ onOpen }) {
  const { settings } = useSettings();
  const [batch, setBatch] = useState('');
  const { data: batches } = useApi('/admin/class-batches', []);
  const { data, loading, reload } = useApi(`/admin/fees/dues${batch ? `?batch=${batch}` : ''}`, { rows: [], totalBalance: 0, totalOverdue: 0 });
  const [overdueOnly, setOverdueOnly] = useState(false);
  const rows = data.rows.filter((r) => !overdueOnly || r.fees.overdue > 0);
  const msg = (r) => `Hello ${r.user?.name}, a gentle reminder from ${settings.siteName}: your ${r.courseTitle} fee balance is ${rupees(r.fees.balance)}${r.fees.overdue ? ` (${rupees(r.fees.overdue)} overdue)` : ''}${r.fees.next ? `. Next instalment ${rupees(r.fees.next.amount)} due on ${fmtDate(r.fees.next.dueDate)}` : ''}. Please ignore if already paid. Thank you!`;
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Stat label="Total pending" value={rupees(data.totalBalance)} tone="text-amber-600" />
        <Stat label="Overdue" value={rupees(data.totalOverdue)} tone="text-red-600" />
        <Stat label="Students with balance" value={data.rows.length} />
      </div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input w-72" value={batch} onChange={(e) => setBatch(e.target.value)}>
          <option value="">All batches</option>
          {batches.map((b) => <option key={b._id} value={b._id}>{b.name}</option>)}
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-brand-600" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue only</label>
        <button onClick={() => csv('fee-dues', ['Student', 'Phone', 'Course', 'Batch', 'Enrollment', 'Net fees', 'Paid', 'Balance', 'Overdue', 'Next due date', 'Next due amount'], rows.map((r) => [r.user?.name, r.user?.phone, r.courseTitle, r.batchName, r.enrollmentNo, r.fees.net, r.fees.paid, r.fees.balance, r.fees.overdue, r.fees.next ? fmtDate(r.fees.next.dueDate) : '', r.fees.next?.amount || '']))} disabled={!rows.length} className="btn btn-outline btn-sm ml-auto"><FaDownload /> CSV</button>
      </div>
      <div className="card overflow-x-auto">
        {loading ? <Loader className="py-12" /> : (
          <table className="mtable w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">Course / batch</th><th className="px-4 py-3">Paid / net</th><th className="px-4 py-3">Balance</th><th className="px-4 py-3">Next due</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r._id}>
                  <td className="px-4 py-3"><div className="font-semibold text-slate-900">{r.user?.name}</div><div className="text-xs text-slate-500">{r.user?.phone}</div></td>
                  <td className="px-4 py-3 text-xs"><div className="text-slate-800">{r.courseTitle}</div><div className="text-slate-500">{r.batchName || 'No batch'}</div></td>
                  <td className="px-4 py-3 text-xs">{rupees(r.fees.paid)} / {rupees(r.fees.net)}</td>
                  <td className="px-4 py-3"><b className="text-amber-600">{rupees(r.fees.balance)}</b>{r.fees.overdue > 0 && <div className="text-xs font-semibold text-red-600">{rupees(r.fees.overdue)} overdue</div>}</td>
                  <td className="px-4 py-3 text-xs">{r.fees.next ? <>{rupees(r.fees.next.amount)}<div className="text-slate-500">{fmtDate(r.fees.next.dueDate)}</div></> : <span className="text-slate-400">No instalment plan</span>}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => onOpen(r._id, reload)} className="btn btn-primary btn-sm"><FaRupeeSign /> Collect</button>
                      {r.user?.phone && <a href={waLink(r.user.phone, msg(r))} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-green-600 hover:bg-green-50" title="WhatsApp reminder"><FaWhatsapp /></a>}
                    </div>
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="py-12 text-center text-slate-400">No pending fees 🎉</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function Collections() {
  const [from, setFrom] = useState(`${today().slice(0, 7)}-01`);
  const [to, setTo] = useState(today());
  const [mode, setMode] = useState('');
  const { data, loading } = useApi(`/admin/payments?from=${from}&to=${to}${mode ? `&mode=${encodeURIComponent(mode)}` : ''}`, { payments: [], total: 0, byMode: {} });
  const print = async (p) => {
    const w = openReceiptWindow();
    try {
      printReceipt((await api.get(`/admin/payments/${p._id}/receipt`)).data, w);
    } catch (e) {
      w?.close();
      toast.error(errMsg(e));
    }
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input type="date" className="input w-44 py-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
        <span className="text-slate-400">to</span>
        <input type="date" className="input w-44 py-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
        <select className="input w-44 py-1.5" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="">All modes</option>
          {['Cash', 'UPI', 'Bank transfer', 'Card', 'Cheque', 'Online', 'Opening balance'].map((m) => <option key={m}>{m}</option>)}
        </select>
        <button onClick={() => csv('fee-collection', ['Date', 'Receipt', 'Student', 'Course', 'Enrollment', 'Mode', 'Reference', 'Amount'], data.payments.map((p) => [fmtDate(p.date), p.receiptNo, p.user?.name, p.admission?.courseTitle, p.admission?.enrollmentNo, p.mode, p.reference, p.amount]))} disabled={!data.payments.length} className="btn btn-outline btn-sm ml-auto"><FaDownload /> CSV</button>
      </div>
      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Collected (excl. opening balance)" value={rupees(data.total)} tone="text-emerald-600" />
        {Object.entries(data.byMode).map(([m, v]) => <Stat key={m} label={m} value={rupees(v)} />)}
      </div>
      <div className="card overflow-x-auto">
        {loading ? <Loader className="py-12" /> : (
          <table className="mtable w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Receipt</th><th className="px-4 py-3">Student</th><th className="px-4 py-3">Course</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3 text-right">Amount</th><th /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.payments.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-2.5 text-xs text-slate-500">{fmtDate(p.date)}</td>
                  <td className="px-4 py-2.5 font-mono text-xs">{p.receiptNo}</td>
                  <td className="px-4 py-2.5 font-semibold text-slate-900">{p.user?.name}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">{p.admission?.courseTitle}</td>
                  <td className="px-4 py-2.5 text-xs">{p.mode}{p.reference && <span className="text-slate-400"> · {p.reference}</span>}</td>
                  <td className="px-4 py-2.5 text-right font-bold">{rupees(p.amount)}</td>
                  <td className="px-2"><button onClick={() => print(p)} className="rounded-lg p-2 text-brand-600 hover:bg-brand-50" title="Print receipt"><FaPrint /></button></td>
                </tr>
              ))}
              {!data.payments.length && <tr><td colSpan={7} className="py-12 text-center text-slate-400">No payments in this period.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

export default function FeesAdmin() {
  const [tab, setTab] = useState('dues');
  const [open, setOpen] = useState(null);
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div><h1 className="text-2xl">Fees</h1><p className="text-sm text-slate-500">Pending dues, reminders, collections and receipts</p></div>
        <div className="flex overflow-hidden rounded-xl border border-slate-200">
          {[['dues', 'Pending dues'], ['collections', 'Collections']].map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`px-4 py-2 text-sm font-semibold ${tab === k ? 'bg-brand-600 text-white' : 'bg-white text-slate-600'}`}>{l}</button>
          ))}
        </div>
      </div>
      {tab === 'dues' ? <Dues onOpen={(id, reload) => setOpen({ id, reload })} /> : <Collections />}
      {open && <FeeDrawer admissionId={open.id} onClose={() => setOpen(null)} onChanged={open.reload} />}
    </div>
  );
}
