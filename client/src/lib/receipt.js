import { assetUrl } from './api';

const esc = (s = '') => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const rs = (n) => `₹${(Number(n) || 0).toLocaleString('en-IN')}`;
const day = (d) => new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });

/** Amount in words (Indian system) for the receipt */
export function inWords(n) {
  n = Math.floor(Number(n) || 0);
  if (!n) return 'Zero';
  const a = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const two = (x) => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? ` ${a[x % 10]}` : ''}`);
  const three = (x) => `${x >= 100 ? `${a[Math.floor(x / 100)]} Hundred${x % 100 ? ' ' : ''}` : ''}${x % 100 ? two(x % 100) : ''}`;
  const parts = [];
  for (const [v, name] of [[10000000, 'Crore'], [100000, 'Lakh'], [1000, 'Thousand']]) {
    if (n >= v) {
      parts.push(`${two(Math.floor(n / v)) || three(Math.floor(n / v))} ${name}`);
      n %= v;
    }
  }
  if (n) parts.push(three(n));
  return parts.join(' ');
}

/** Open the receipt window synchronously in the click handler (avoids pop-up blockers) */
export const openReceiptWindow = () => {
  const w = window.open('', '_blank', 'width=820,height=900');
  if (w) w.document.write('<p style="font-family:sans-serif;padding:24px">Loading receipt…</p>');
  return w;
};

/** Writes a print-ready fee receipt (Print / Save as PDF) into a window */
export function printReceipt(r, w = openReceiptWindow()) {
  if (!w) return alert('Please allow pop-ups to print the receipt');
  w.document.open();
  const inst = r.institute || {};
  const row = (k, v) => (v ? `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>` : '');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${esc(r.receiptNo)}</title>
<style>
  *{box-sizing:border-box} body{font-family:'Segoe UI',Arial,sans-serif;color:#1f2937;margin:0;padding:24px;background:#f1f5f9}
  .r{max-width:760px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden}
  .h{display:flex;gap:16px;align-items:center;padding:22px 28px;background:#121d4d;color:#fff}
  .h img{height:52px;background:#fff;border-radius:8px;padding:4px} .h h1{margin:0;font-size:22px} .h p{margin:2px 0 0;font-size:12px;opacity:.8}
  .t{display:flex;justify-content:space-between;align-items:center;padding:18px 28px;border-bottom:1px dashed #cbd5e1}
  .t b{font-size:18px;letter-spacing:2px;color:#1e318a} .t span{font-size:13px;color:#475569}
  table{width:100%;border-collapse:collapse;font-size:14px} th{text-align:left;color:#64748b;font-weight:500;padding:7px 0;width:38%} td{padding:7px 0;font-weight:600}
  .b{padding:12px 28px} .amt{margin:8px 28px 18px;padding:16px 20px;border-radius:12px;background:#ecfdf5;display:flex;justify-content:space-between;align-items:center}
  .amt b{font-size:26px;color:#047857} .amt small{display:block;color:#065f46;font-size:12px;margin-top:2px}
  .tot{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:0 28px 18px} .tot div{background:#f8fafc;border-radius:10px;padding:10px 12px;font-size:12px;color:#64748b} .tot b{display:block;font-size:16px;color:#0f172a;margin-top:2px}
  .f{display:flex;justify-content:space-between;align-items:flex-end;padding:22px 28px 26px;font-size:12px;color:#64748b} .sig{border-top:1px solid #94a3b8;padding-top:6px;width:200px;text-align:center}
  .p{text-align:center;margin:18px} button{background:#2550eb;color:#fff;border:0;border-radius:10px;padding:10px 22px;font-size:14px;cursor:pointer}
  @media print{body{background:#fff;padding:0}.p{display:none}.r{border:0;border-radius:0}}
</style></head><body>
<div class="p"><button onclick="window.print()">Print / Save as PDF</button></div>
<div class="r">
  <div class="h">${inst.logo ? `<img src="${esc(new URL(assetUrl(inst.logo), location.origin).href)}" alt="">` : ''}<div><h1>${esc(inst.name || 'Virag Training Solutions')}</h1><p>${esc([inst.address, inst.phone, inst.email].filter(Boolean).join(' · '))}</p></div></div>
  <div class="t"><b>FEE RECEIPT</b><span>No. <strong>${esc(r.receiptNo)}</strong> &nbsp;·&nbsp; ${esc(day(r.date))}</span></div>
  <div class="b"><table>
    ${row('Received from', r.student?.name)}${row('Enrollment no.', r.enrollmentNo)}${row('Course', r.course)}${row('Batch', r.batch)}
    ${row('Payment mode', r.mode)}${row('Reference', r.reference)}${row('Note', r.note)}
  </table></div>
  <div class="amt"><div>Amount received<small>Rupees ${esc(inWords(r.amount))} only</small></div><b>${rs(r.amount)}</b></div>
  ${r.totals?.net ? `<div class="tot"><div>Total fees<b>${rs(r.totals.net)}</b></div><div>Paid till date<b>${rs(r.totals.paid)}</b></div><div>Balance<b>${rs(r.totals.balance)}</b></div></div>` : ''}
  <div class="f"><span>This is a computer generated receipt.</span><div class="sig">Authorised Signatory</div></div>
</div></body></html>`);
  w.document.close();
}
