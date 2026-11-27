import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaCheckCircle, FaTimesCircle, FaSearch } from 'react-icons/fa';
import { api, useApi, errMsg } from '../lib/api';
import { fmtDate } from '../lib/format';
import { useSettings } from '../context/SettingsContext';
import CertificatePreview from '../components/CertificatePreview';
import { Seo, PageHeader, Loader } from '../components/ui';

function Lookup() {
  const nav = useNavigate();
  const [no, setNo] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      const { data } = await api.get(`/verify-certificate?no=${encodeURIComponent(no.trim())}`);
      nav(`/verify/${data.code}`);
    } catch (e2) {
      setErr(errMsg(e2));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="card mx-auto max-w-xl p-6 md:p-8">
      <h2 className="text-xl">Verify a certificate</h2>
      <p className="mt-1 text-sm text-slate-500">Enter the certificate number printed on the certificate, or scan its QR code.</p>
      <div className="mt-5 flex gap-2">
        <input className="input" required placeholder="e.g. VTS/2026/0001" value={no} onChange={(e) => setNo(e.target.value)} />
        <button disabled={busy} className="btn btn-primary"><FaSearch /> Verify</button>
      </div>
      {err && <p className="mt-3 text-sm font-medium text-red-600">{err}</p>}
    </form>
  );
}

function Result({ code }) {
  const { settings } = useSettings();
  const { data: c, loading, error } = useApi(`/verify-certificate/${code}`);
  if (loading) return <Loader />;
  if (error || !c)
    return (
      <div className="space-y-8">
        <div className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-red-50 p-5 text-red-700"><FaTimesCircle className="shrink-0 text-2xl" /> No valid certificate was found for this link.</div>
        <Lookup />
      </div>
    );
  const valid = c.status === 'released';
  const rows = [
    ['Name', c.studentName],
    ['Course', c.courseName],
    ['Duration', c.duration],
    ['Training period', c.startDate ? `${fmtDate(c.startDate)} – ${fmtDate(c.endDate)}` : ''],
    ['Grade', c.grade],
    ['Certificate No.', c.certificateNo],
    ['Issued on', fmtDate(c.issueDate)],
  ].filter(([, v]) => v);
  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-5">
        <div className={`flex items-center gap-3 rounded-2xl p-5 font-semibold ${valid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
          {valid ? <FaCheckCircle className="shrink-0 text-3xl" /> : <FaTimesCircle className="shrink-0 text-3xl" />}
          <div>
            <div className="text-lg">{valid ? 'Valid certificate' : 'This certificate has been revoked'}</div>
            <div className="text-sm font-normal opacity-80">Issued by {settings.siteName}</div>
          </div>
        </div>
        <dl className="card divide-y divide-slate-100">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 px-5 py-3 text-sm"><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold text-slate-900">{v}</dd></div>
          ))}
        </dl>
      </div>
      <div className={valid ? '' : 'opacity-40 grayscale'}>
        <CertificatePreview template={c.template} cert={c} organization={settings.siteName} />
      </div>
    </div>
  );
}

export default function Verify() {
  const { code } = useParams();
  return (
    <>
      <Seo title="Verify Certificate" description="Check whether a training certificate issued by Virag Training Solutions is genuine." />
      <PageHeader title="Certificate Verification" subtitle="Confirm that a training certificate is genuine." crumbs={[{ label: 'Verify' }]} />
      <section className="section">
        <div className="container-x">{code ? <Result code={code} /> : <Lookup />}</div>
      </section>
    </>
  );
}
