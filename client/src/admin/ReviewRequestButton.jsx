import { useState } from 'react';
import toast from 'react-hot-toast';
import { FaStar } from 'react-icons/fa';
import { api, errMsg } from '../lib/api';

/** Emails a Google-review request to a whole batch (or one student). Each student is asked once unless "ask again". */
export default function ReviewRequestButton({ kind, id, title, label = 'Ask for Google reviews', className = '' }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    const one = kind === 'student';
    if (!confirm(one ? 'Email this student a request to review you on Google?' : 'Email every student of this batch a request to review you on Google?\n(Students already asked are skipped.)')) return;
    setBusy(true);
    try {
      let { data } = await api.post('/admin/review-requests', { kind, id, title });
      if (one && !data.sent && data.alreadyAsked && confirm('This student was already asked once. Ask again?')) {
        data = (await api.post('/admin/review-requests', { kind, id, title, again: true })).data;
      }
      const msg = [`${data.sent} email${data.sent === 1 ? '' : 's'} sent`, data.alreadyAsked && `${data.alreadyAsked} already asked`, data.failed && `${data.failed} failed (see Email log)`].filter(Boolean).join(' · ');
      (data.sent ? toast.success : toast)(msg);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button onClick={run} disabled={busy} className={`btn btn-sm bg-amber-50 text-amber-700 hover:bg-amber-100 ${className}`}>
      <FaStar /> {busy ? 'Sending…' : label}
    </button>
  );
}
