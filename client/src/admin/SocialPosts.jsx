import { useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FaDownload, FaCopy, FaFacebookF, FaWhatsapp, FaShareAlt, FaInstagram, FaSyncAlt } from 'react-icons/fa';
import { useApi } from '../lib/api';
import { useSettings } from '../context/SettingsContext';

/* ---------------- what can be promoted ---------------- */
const KINDS = {
  batch: { label: 'Live batch', api: '/batches/admin/all', path: 'batches', badge: 'LIVE BATCH' },
  webinar: { label: 'Webinar', api: '/webinars/admin/all', path: 'webinars', badge: 'LIVE WEBINAR' },
  onlineCourse: { label: 'Online course', api: '/online-courses/admin/all', path: 'learn', badge: 'ONLINE COURSE' },
  course: { label: 'Classroom course', api: '/courses/admin/all', path: 'courses', badge: 'CLASSROOM TRAINING' },
};
const SIZES = { post: [1080, 1080, 'Post (square)'], portrait: [1080, 1350, 'Portrait (4:5)'], story: [1080, 1920, 'Story / Reel'] };
const THEMES = {
  navy: ['#0b1437', '#1e318a', '#f97316'],
  royal: ['#1e1b4b', '#4338ca', '#facc15'],
  teal: ['#042f2e', '#0f766e', '#fbbf24'],
  sunset: ['#3b0764', '#be185d', '#fde047'],
};

const dateStr = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');
const timeStr = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '');
const rupee = (n) => `₹${Number(n).toLocaleString('en-IN')}`;

/** Facts shown on the poster and in the caption */
function factsOf(kind, it, free) {
  const f = [];
  if (kind === 'batch') {
    if (it.startDate) f.push(['📅', `Starts ${dateStr(it.startDate)}`]);
    if (it.schedule) f.push(['⏰', it.schedule]);
    if (it.duration) f.push(['⌛', it.duration]);
    if (it.platform) f.push(['💻', `Live on ${it.platform}`]);
  } else if (kind === 'webinar') {
    f.push(['📅', `${dateStr(it.startsAt)} · ${timeStr(it.startsAt)}`]);
    f.push(['⏱️', `${it.durationMins || 60} minutes`]);
    if (it.platform) f.push(['💻', `Live on ${it.platform}`]);
    if (it.host?.name) f.push(['🎤', `With ${it.host.name}`]);
  } else if (kind === 'onlineCourse') {
    const lessons = (it.sections || []).reduce((n, s) => n + (s.lessons?.length || 0), 0);
    if (lessons) f.push(['🎬', `${lessons} video lessons`]);
    f.push(['♾️', 'Learn anytime, at your pace']);
    if (it.certificate) f.push(['🏅', 'Certificate on completion']);
  } else {
    if (it.duration) f.push(['⌛', it.duration]);
    if (it.mode) f.push(['🏫', it.mode]);
    f.push(['💼', 'Live projects + placement support']);
  }
  const price = free ? 'FREE' : Number(it.price) > 0 ? rupee(it.price) : kind === 'course' ? '' : 'FREE';
  return { facts: f.slice(0, 4), price };
}

const tagify = (s) => `#${s.replace(/[^a-zA-Z0-9]/g, '')}`;
function hashtags(it, city) {
  const words = `${it.title} ${(it.technologies || []).join(' ')}`;
  const known = ['Java', 'Python', 'MERN', 'React', 'Node', 'JavaScript', 'PHP', 'Laravel', 'Android', 'Flutter', 'DataScience', 'AI', 'MachineLearning', 'DigitalMarketing', 'SEO', 'C++', 'DSA', 'FullStack', 'WebDevelopment', 'SQL', 'Excel', 'Testing', 'DevOps', 'Cloud'];
  // "DigitalMarketing" also matches "Digital Marketing"
  const hit = known.filter((k) => new RegExp(`(^|[^a-z])${k.replace(/\+/g, '\\+').replace(/([a-z])([A-Z])/g, '$1 ?$2')}`, 'i').test(words));
  const base = ['ITTraining', 'Coding', 'LearnToCode', 'CareerGrowth', 'Placement', 'Students'];
  return [...new Set([...hit.map((h) => tagify(h === 'C++' ? 'CPP' : h)), ...(city ? [tagify(city), tagify(`${city}Jobs`)] : []), ...base.map(tagify)])].slice(0, 14).join(' ');
}

function captions(kind, it, url, site, free, city) {
  const { facts, price } = factsOf(kind, it, free);
  const lines = facts.map(([e, t]) => `${e} ${t}`).join('\n');
  const tags = hashtags(it, city);
  const cta = kind === 'webinar' ? 'Reserve your seat' : kind === 'course' ? 'Book a free demo' : free || price === 'FREE' ? 'Join FREE' : 'Enroll now';
  const wa = site.whatsapp ? `\n📲 WhatsApp: +${String(site.whatsapp).replace(/\D/g, '')}` : '';
  return [
    `🚀 ${it.title}${price === 'FREE' ? ' – 100% FREE!' : ''}\n\n${it.subtitle || it.shortDescription || ''}\n\n${lines}\n\n👉 ${cta}: ${url}${wa}\n\nLimited seats – share with a friend who needs this! 🙌\n\n${tags}`,
    `Want to start your career in tech? 💡\n\nJoin "${it.title}" by ${site.siteName}.\n\n${lines}\n${price ? `💰 ${price === 'FREE' ? 'Fee: FREE' : `Fee: ${price}`}\n` : ''}\n✅ Live mentor support\n✅ Real projects\n✅ Certificate\n\nRegister now 👉 ${url}${wa}\n\n${tags}`,
    `${price === 'FREE' ? '🎁 FREE ' : ''}${KINDS[kind].label.toUpperCase()} ALERT 🔔\n\n${it.title}\n${lines}\n\nComment "INTERESTED" or join directly: ${url}\n\n${tags}`,
  ].map((c) => c.replace(/\n{3,}/g, '\n\n').trim());
}

/* ---------------- poster drawing ---------------- */
function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const out = [];
  let line = '';
  for (const w of words) {
    const t = line ? `${line} ${w}` : w;
    if (ctx.measureText(t).width > maxW && line) {
      out.push(line);
      line = w;
    } else line = t;
  }
  if (line) out.push(line);
  return out;
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function draw(canvas, { kind, it, size, theme, site, free, headline }) {
  const [W, H] = SIZES[size];
  const [bg1, bg2, accent] = THEMES[theme];
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const F = '"Plus Jakarta Sans", system-ui, sans-serif';
  const P = 80;

  // background
  const g = ctx.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, bg1);
  g.addColorStop(1, bg2);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.12, 0, W * 0.85, H * 0.12, W * 0.6);
  glow.addColorStop(0, `${accent}55`);
  glow.addColorStop(1, 'transparent');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // brand
  let y = P + (size === 'story' ? 120 : 0);
  ctx.fillStyle = '#fff';
  roundRect(ctx, P, y, 76, 76, 20);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 44px ${F}`;
  ctx.textBaseline = 'middle';
  ctx.fillText((site.siteName || 'V')[0], P + 24, y + 40);
  ctx.font = `800 34px ${F}`;
  ctx.fillText(site.siteName || '', P + 100, y + 28);
  ctx.font = `600 22px ${F}`;
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.fillText(site.tagline || '', P + 100, y + 60);

  // badge
  y += 150 + (size === 'story' ? 80 : 0);
  const { facts, price } = factsOf(kind, it, free);
  const badge = `${price === 'FREE' ? 'FREE ' : ''}${KINDS[kind].badge}`;
  ctx.font = `800 28px ${F}`;
  const bw = ctx.measureText(badge).width + 56;
  roundRect(ctx, P, y, bw, 58, 29);
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.fillStyle = bg1;
  ctx.fillText(badge, P + 28, y + 30);

  // headline (optional) + title
  y += 100;
  if (headline) {
    ctx.font = `700 34px ${F}`;
    ctx.fillStyle = accent;
    ctx.fillText(headline, P, y);
    y += 60;
  }
  let fs = 84;
  ctx.font = `800 ${fs}px ${F}`;
  let lines = wrap(ctx, it.title, W - P * 2);
  while (lines.length > (size === 'post' ? 3 : 4) && fs > 50) {
    fs -= 6;
    ctx.font = `800 ${fs}px ${F}`;
    lines = wrap(ctx, it.title, W - P * 2);
  }
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'top';
  for (const l of lines) {
    ctx.fillText(l, P, y);
    y += fs * 1.15;
  }

  // facts
  y += 30;
  ctx.font = `600 34px ${F}`;
  for (const [e, t] of facts) {
    roundRect(ctx, P, y, 64, 64, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = `34px ${F}`;
    ctx.fillText(e, P + 13, y + 12);
    ctx.font = `600 34px ${F}`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(wrap(ctx, t, W - P * 2 - 100)[0], P + 90, y + 14);
    y += 84;
  }

  // CTA + footer
  const foot = H - P - (size === 'story' ? 160 : 0);
  const cta = kind === 'webinar' ? 'Reserve your seat →' : kind === 'course' ? 'Book a free demo →' : price === 'FREE' ? 'Join FREE now →' : `Enroll now · ${price} →`;
  ctx.font = `800 38px ${F}`;
  const cw = ctx.measureText(cta).width + 80;
  roundRect(ctx, P, foot - 190, cw, 88, 44);
  ctx.fillStyle = '#fff';
  ctx.fill();
  ctx.fillStyle = bg1;
  ctx.textBaseline = 'middle';
  ctx.fillText(cta, P + 40, foot - 145);

  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(P, foot - 60, W - P * 2, 2);
  ctx.font = `700 30px ${F}`;
  ctx.fillStyle = '#fff';
  const host = (site.url || '').replace(/^https?:\/\//, '');
  ctx.fillText(`🌐 ${host}`, P, foot - 10);
  if (site.phone) {
    const ph = `📞 ${site.phone}`;
    ctx.fillText(ph, W - P - ctx.measureText(ph).width, foot - 10);
  }
}

/* ---------------- page ---------------- */
export default function SocialPosts() {
  const { settings } = useSettings();
  const [kind, setKind] = useState('batch');
  const { data: items, loading } = useApi(KINDS[kind].api, []);
  const list = items.filter((i) => i.published !== false);
  const [id, setId] = useState('');
  const [size, setSize] = useState('post');
  const [theme, setTheme] = useState('navy');
  const [headline, setHeadline] = useState('');
  const [variant, setVariant] = useState(0);
  const [caption, setCaption] = useState('');
  const canvas = useRef(null);

  const it = list.find((i) => i._id === id) || list[0];
  const site = useMemo(() => ({ ...settings, url: location.origin }), [settings]);
  const free = kind === 'batch' && settings.freeLiveBatches !== false;
  const url = it ? `${location.origin}/${KINDS[kind].path}/${it.slug || it._id}` : '';
  const city = /bhopal/i.test(settings.address || '') ? 'Bhopal' : '';

  useEffect(() => {
    if (!it) return setCaption('');
    setCaption(captions(kind, it, url, site, free, city)[variant]);
  }, [it?._id, kind, variant, url, free]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!it || !canvas.current) return;
    const go = () => draw(canvas.current, { kind, it, size, theme, site, free, headline });
    document.fonts?.load('800 40px "Plus Jakarta Sans"').then(go, go);
  }, [it, kind, size, theme, site, free, headline]);

  const blob = () => new Promise((r) => canvas.current.toBlob(r, 'image/png'));
  const fileName = `${(it?.slug || 'post').slice(0, 40)}-${size}.png`;
  const download = async () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(await blob());
    a.download = fileName;
    a.click();
  };
  const copy = () => navigator.clipboard.writeText(caption).then(() => toast.success('Caption copied – paste it in Instagram / Facebook'));
  const share = async () => {
    const file = new File([await blob()], fileName, { type: 'image/png' });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.clipboard.writeText(caption).catch(() => {});
      await navigator.share({ files: [file], text: caption }).catch(() => {});
      toast.success('Caption copied – paste it if the app does not fill it');
    } else {
      download();
      copy();
      toast('Image downloaded + caption copied. Open Instagram/Facebook and create a post.', { icon: 'ℹ️' });
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl">Social Post Maker</h1>
        <p className="text-sm text-slate-500">Ready-made Instagram / Facebook posts for your batches, webinars and courses – poster + caption with hashtags in one click.</p>
      </div>

      <div className="grid gap-6 xl:grid-cols-[380px_1fr]">
        <div className="card space-y-4 p-5">
          <div>
            <span className="label">What to promote</span>
            <div className="grid grid-cols-2 gap-2">
              {Object.entries(KINDS).map(([k, v]) => (
                <button key={k} onClick={() => { setKind(k); setId(''); }} className={`btn btn-sm ${kind === k ? 'btn-primary' : 'btn-outline'}`}>{v.label}</button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="label">{KINDS[kind].label}</span>
            <select className="input" value={it?._id || ''} onChange={(e) => setId(e.target.value)} disabled={loading || !list.length}>
              {!list.length && <option>{loading ? 'Loading…' : 'Nothing published yet'}</option>}
              {list.map((i) => <option key={i._id} value={i._id}>{i.title}</option>)}
            </select>
          </label>
          <div>
            <span className="label">Size</span>
            <div className="flex flex-wrap gap-2">
              {Object.entries(SIZES).map(([k, [, , l]]) => <button key={k} onClick={() => setSize(k)} className={`btn btn-sm ${size === k ? 'btn-primary' : 'btn-outline'}`}>{l}</button>)}
            </div>
          </div>
          <div>
            <span className="label">Colours</span>
            <div className="flex gap-2">
              {Object.entries(THEMES).map(([k, [a, b, c]]) => (
                <button key={k} onClick={() => setTheme(k)} aria-label={k} className={`h-10 w-10 rounded-xl ring-offset-2 ${theme === k ? 'ring-2 ring-brand-600' : ''}`} style={{ background: `linear-gradient(135deg, ${a}, ${b} 70%, ${c})` }} />
              ))}
            </div>
          </div>
          <label className="block">
            <span className="label">Headline above the title (optional)</span>
            <input className="input" maxLength={40} value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Admissions open · Last 10 seats" />
          </label>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="label !mb-0">Caption</span>
              <button onClick={() => setVariant((v) => (v + 1) % 3)} className="flex items-center gap-1 text-xs font-semibold text-brand-700"><FaSyncAlt /> Another style</button>
            </div>
            <textarea className="input font-[inherit] text-sm" rows={12} value={caption} onChange={(e) => setCaption(e.target.value)} />
          </div>
        </div>

        <div className="space-y-4">
          <div className="card flex justify-center bg-slate-100 p-4">
            {it ? <canvas ref={canvas} className="h-auto max-h-[70vh] w-auto max-w-full rounded-xl shadow-xl" /> : <p className="py-24 text-slate-400">Publish a {KINDS[kind].label.toLowerCase()} first.</p>}
          </div>
          {it && (
            <div className="flex flex-wrap gap-2">
              <button onClick={share} className="btn btn-accent"><FaShareAlt /> Share (phone: Instagram / FB)</button>
              <button onClick={download} className="btn btn-primary"><FaDownload /> Download image</button>
              <button onClick={copy} className="btn btn-outline"><FaCopy /> Copy caption</button>
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noreferrer" className="btn btn-sm self-center bg-[#1877f2] text-white"><FaFacebookF /> Share link on Facebook</a>
              <a href={`https://wa.me/?text=${encodeURIComponent(caption)}`} target="_blank" rel="noreferrer" className="btn btn-sm self-center bg-[#25D366] text-white"><FaWhatsapp /> WhatsApp</a>
            </div>
          )}
          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            <b className="flex items-center gap-2"><FaInstagram /> Tips to grow followers</b>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Post 3–4 times a week at 7–9 PM. Use <b>Story</b> size for daily reminders, <b>Post</b> for new batches.</li>
              <li>Put the website link in your Instagram bio; in the caption ask people to comment “INTERESTED” and reply to every comment.</li>
              <li>Share every post in your students’ WhatsApp groups – ask them to share it with friends.</li>
              <li>Add your Instagram/Facebook links in Site Settings → Social links: they appear in every student email and on the website.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
