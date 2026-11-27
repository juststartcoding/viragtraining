import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaFilePdf, FaImage, FaShareAlt, FaAward } from 'react-icons/fa';
import { useApi } from '../../lib/api';
import { downloadCertificate, verifyLink } from '../../lib/certificate';
import { fmtDate } from '../../lib/format';
import { useSettings } from '../../context/SettingsContext';
import CertificatePreview from '../../components/CertificatePreview';
import { Loader } from '../../components/ui';

function CertificateCard({ c, organization }) {
  const [busy, setBusy] = useState('');
  const get = async (format) => {
    setBusy(format);
    try {
      await downloadCertificate(c, c.template, organization, format);
    } catch {
      toast.error('Download failed, please try again');
    } finally {
      setBusy('');
    }
  };
  const share = async () => {
    const url = verifyLink(c.code);
    if (navigator.share) navigator.share({ title: `${c.courseName} – Certificate`, url }).catch(() => {});
    else navigator.clipboard.writeText(url).then(() => toast.success('Verification link copied'));
  };
  return (
    <div className="card overflow-hidden">
      <div className="bg-slate-100 p-4">
        <CertificatePreview template={c.template} cert={c} organization={organization} />
      </div>
      <div className="p-5">
        <h3 className="text-base">{c.courseName}</h3>
        <p className="mt-1 text-xs text-slate-500">Certificate No. {c.certificateNo} · Issued {fmtDate(c.issueDate)}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => get('pdf')} disabled={!!busy} className="btn btn-primary btn-sm"><FaFilePdf /> {busy === 'pdf' ? 'Preparing...' : 'Download PDF'}</button>
          <button onClick={() => get('png')} disabled={!!busy} className="btn btn-outline btn-sm"><FaImage /> {busy === 'png' ? 'Preparing...' : 'Image'}</button>
          <button onClick={share} className="btn btn-outline btn-sm"><FaShareAlt /> Share</button>
        </div>
      </div>
    </div>
  );
}

export default function MyCertificates() {
  const { settings } = useSettings();
  const { data, loading } = useApi('/student/certificates', []);
  if (loading) return <Loader />;
  if (!data.length)
    return (
      <div className="card flex flex-col items-center p-12 text-center">
        <span className="icon-3d mb-4 h-14 w-14 bg-gradient-to-br from-amber-400 to-orange-600 text-2xl"><FaAward /></span>
        <p className="text-slate-500">Your training certificates will appear here once they are released by the institute.</p>
      </div>
    );
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {data.map((c) => <CertificateCard key={c._id} c={c} organization={settings.siteName} />)}
    </div>
  );
}
