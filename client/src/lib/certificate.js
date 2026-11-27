/**
 * Certificate renderer. One canvas renderer is used everywhere – the admin designer,
 * the student's preview and the PNG/PDF download – so what you design is exactly
 * what gets downloaded.
 */
import QRCode from 'qrcode';
import { assetUrl } from './api';

export const CERT_FONTS = ['Plus Jakarta Sans', 'Playfair Display', 'Cinzel', 'Great Vibes', 'Dancing Script', 'Montserrat', 'Merriweather', 'Lora'];
const FONTS_CSS =
  'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=Dancing+Script:wght@400;700&family=Great+Vibes&family=Lora:ital,wght@0,400;0,700;1,400&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Montserrat:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400;0,700;1,400&display=swap';

export const PLACEHOLDERS = [
  ['studentName', 'Student name'],
  ['fatherName', "Father's / guardian's name"],
  ['enrollmentNo', 'Enrollment no.'],
  ['courseName', 'Course'],
  ['duration', 'Duration'],
  ['mode', 'Mode'],
  ['admissionDate', 'Admission date'],
  ['startDate', 'Training start date'],
  ['endDate', 'Training end date'],
  ['issueDate', 'Issue date'],
  ['grade', 'Grade'],
  ['certificateNo', 'Certificate no.'],
  ['organization', 'Institute name'],
  ['verifyUrl', 'Verification link'],
];

export const SAMPLE = {
  studentName: 'Rahul Sharma',
  fatherName: 'Mr. Suresh Sharma',
  enrollmentNo: 'VTS-JAVA-024',
  courseName: 'Java Full Stack Development',
  duration: '6 Months',
  mode: 'Classroom',
  admissionDate: '2026-04-05',
  startDate: '2026-04-10',
  endDate: '2026-10-10',
  issueDate: '2026-10-20',
  grade: 'A+',
  certificateNo: 'VTS/2026/0001',
  code: 'sample',
  extraFields: [],
};

/* ---------------------------- values ---------------------------- */
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function formatDate(d, fmt = 'DD MMM YYYY') {
  if (!d) return '';
  const dt = new Date(d);
  if (isNaN(dt)) return '';
  const D = dt.getDate();
  const M = dt.getMonth();
  const Y = dt.getFullYear();
  const p = (n) => String(n).padStart(2, '0');
  switch (fmt) {
    case 'DD/MM/YYYY': return `${p(D)}/${p(M + 1)}/${Y}`;
    case 'DD-MM-YYYY': return `${p(D)}-${p(M + 1)}-${Y}`;
    case 'MMMM D, YYYY': return `${MONTHS[M]} ${D}, ${Y}`;
    case 'D MMMM YYYY': return `${D} ${MONTHS[M]} ${Y}`;
    default: return `${p(D)} ${MONTHS[M].slice(0, 3)} ${Y}`;
  }
}

export const verifyLink = (code) => `${location.origin}/verify/${code}`;

/** All placeholder values for one certificate */
export function certValues(cert, template, organization = 'Virag Training Solutions') {
  const f = (d) => formatDate(d, template?.dateFormat);
  const v = {
    studentName: cert.studentName || '',
    fatherName: cert.fatherName || '',
    enrollmentNo: cert.enrollmentNo || '',
    courseName: cert.courseName || '',
    duration: cert.duration || '',
    mode: cert.mode || '',
    grade: cert.grade || '',
    certificateNo: cert.certificateNo || '',
    admissionDate: f(cert.admissionDate),
    startDate: f(cert.startDate),
    endDate: f(cert.endDate),
    issueDate: f(cert.issueDate),
    organization,
    verifyUrl: `${location.host}/verify/${cert.code || ''}`,
    photo: cert.photo || '',
  };
  (cert.extraFields || []).forEach((x) => {
    if (x.key) v[x.key] = x.value || '';
  });
  return v;
}

const sub = (text, v) => text.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => v[k] ?? '');
/**
 * Fills {{placeholders}}. Text inside [[ ... ]] is optional: it is dropped when any
 * placeholder inside it is empty, e.g. "[[S/o {{fatherName}}]]". Leftover separators
 * at the start or end of a line are trimmed.
 */
export const fill = (text, v) =>
  String(text || '')
    .replace(/\[\[([\s\S]*?)\]\]/g, (_, part) => {
      const keys = [...part.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)].map((m) => m[1]);
      return keys.every((k) => String(v[k] ?? '').trim()) ? sub(part, v) : '';
    })
    .replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, k) => v[k] ?? '')
    .split('\n')
    .map((l) => l.replace(/^[\s·|,–-]+|[\s·|,–-]+$/g, '').replace(/ {3,}/g, '  '))
    .join('\n');

/* ---------------------------- assets ---------------------------- */
let fontsCss;
function loadFontsCss() {
  fontsCss ||= new Promise((resolve) => {
    const l = document.createElement('link');
    l.rel = 'stylesheet';
    l.href = FONTS_CSS;
    l.onload = resolve;
    l.onerror = resolve; // fall back to system fonts
    document.head.appendChild(l);
  });
  return fontsCss;
}

const imgCache = new Map();
function loadImage(src) {
  if (!src) return Promise.resolve(null);
  const url = assetUrl(src);
  if (!imgCache.has(url)) {
    imgCache.set(
      url,
      new Promise((resolve) => {
        const i = new Image();
        i.crossOrigin = 'anonymous';
        i.onload = () => resolve(i);
        i.onerror = () => resolve(null);
        i.src = url;
      })
    );
  }
  return imgCache.get(url);
}

/** Loads fonts, background, images and the QR code a template needs */
export async function prepareAssets(template, values, code) {
  await loadFontsCss();
  const els = template.elements || [];
  const faces = new Set(els.filter((e) => e.type === 'text').map((e) => `${e.italic ? 'italic ' : ''}${e.weight || 400} 40px "${e.font || 'Plus Jakarta Sans'}"`));
  await Promise.all([...faces].map((f) => document.fonts.load(f).catch(() => {})));
  const images = {};
  await Promise.all(
    els.filter((e) => e.type === 'image').map(async (e) => {
      const src = e.src === '{{photo}}' ? values.photo : e.src;
      images[e.id] = await loadImage(src);
    })
  );
  const qrColor = els.find((e) => e.type === 'qr')?.color || '#111827';
  const qr = els.some((e) => e.type === 'qr')
    ? await QRCode.toCanvas(document.createElement('canvas'), verifyLink(code || 'sample'), { margin: 1, width: 600, errorCorrectionLevel: 'M', color: { dark: qrColor, light: '#ffffff' } })
    : null;
  return { bg: await loadImage(template.background), images, qr };
}

/* ---------------------------- drawing ---------------------------- */
export const pageSize = (orientation, width) => (orientation === 'portrait' ? [width, Math.round(width * 1.4142)] : [width, Math.round(width / 1.4142)]);

function drawFrame(ctx, W, H, t) {
  const fc = t.frameColor || '#1e318a';
  const ac = t.accentColor || '#c9a227';
  const u = W / 1000;
  ctx.fillStyle = t.frame === 'none' ? '#ffffff' : '#fffdf8';
  ctx.fillRect(0, 0, W, H);
  if (t.frame === 'classic') {
    const o = 22 * u;
    ctx.strokeStyle = fc;
    ctx.lineWidth = 10 * u;
    ctx.strokeRect(o, o, W - 2 * o, H - 2 * o);
    ctx.strokeStyle = ac;
    ctx.lineWidth = 2.2 * u;
    const i = o + 14 * u;
    ctx.strokeRect(i, i, W - 2 * i, H - 2 * i);
    ctx.fillStyle = ac;
    for (const [cx, cy] of [[i, i], [W - i, i], [i, H - i], [W - i, H - i]]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9 * u, -9 * u, 18 * u, 18 * u);
      ctx.restore();
    }
  } else if (t.frame === 'modern') {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, fc);
    g.addColorStop(1, ac);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 70 * u, H);
    ctx.beginPath();
    ctx.moveTo(W, H);
    ctx.lineTo(W - 260 * u, H);
    ctx.lineTo(W, H - 180 * u);
    ctx.closePath();
    ctx.globalAlpha = 0.18;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = fc;
    ctx.lineWidth = 2 * u;
    ctx.strokeRect(90 * u, 24 * u, W - 114 * u, H - 48 * u);
  } else if (t.frame === 'elegant') {
    ctx.fillStyle = fc;
    ctx.fillRect(0, 0, W, 16 * u);
    ctx.fillRect(0, H - 16 * u, W, 16 * u);
    ctx.strokeStyle = ac;
    ctx.lineWidth = 1.5 * u;
    for (const d of [34, 42]) ctx.strokeRect(d * u, d * u, W - 2 * d * u, H - 2 * d * u);
  }
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    const words = para.split(/\s+/).filter(Boolean);
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        out.push(line);
        line = w;
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

const anchorLeft = (align, X, w) => (align === 'center' ? X - w / 2 : align === 'right' ? X - w : X);

/** Draws the certificate; returns element bounding boxes (canvas px) for the designer */
export function drawCertificate(ctx, W, H, template, values, assets = {}, { placeholders = false } = {}) {
  const u = W / 1000;
  const boxes = [];
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  if (assets.bg) ctx.drawImage(assets.bg, 0, 0, W, H);
  else drawFrame(ctx, W, H, template);

  for (const e of template.elements || []) {
    const X = ((e.x ?? 50) / 100) * W;
    const Y = ((e.y ?? 50) / 100) * H;
    const ew = ((e.w ?? 20) / 100) * W;
    const align = e.align || 'center';

    if (e.type === 'text') {
      let text = fill(e.text, values);
      if (e.uppercase) text = text.toUpperCase();
      const fpx = (e.size || 16) * u;
      ctx.font = `${e.italic ? 'italic ' : ''}${e.weight || 400} ${fpx}px "${e.font || 'Plus Jakarta Sans'}", sans-serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${(e.spacing || 0) * u}px`;
      ctx.fillStyle = e.color || '#111827';
      ctx.textBaseline = 'top';
      ctx.textAlign = align;
      const lines = wrapLines(ctx, text, ew);
      const lh = fpx * (e.lineHeight || 1.3);
      lines.forEach((ln, i) => ctx.fillText(ln, X, Y + i * lh));
      const tw = Math.max(1, ...lines.map((l) => ctx.measureText(l).width));
      boxes.push({ id: e.id, x: anchorLeft(align, X, tw), y: Y, w: tw, h: Math.max(lh * lines.length, fpx) });
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    } else if (e.type === 'image') {
      const img = assets.images?.[e.id];
      const h = img ? ew * (img.naturalHeight / img.naturalWidth) : ew * 0.5;
      const left = anchorLeft(align, X, ew);
      if (img) ctx.drawImage(img, left, Y, ew, h);
      else if (placeholders) {
        ctx.setLineDash([6 * u, 4 * u]);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5 * u;
        ctx.strokeRect(left, Y, ew, h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#94a3b8';
        ctx.font = `${14 * u}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.src === '{{photo}}' ? 'Student photo' : 'Upload image', left + ew / 2, Y + h / 2);
      }
      boxes.push({ id: e.id, x: left, y: Y, w: ew, h });
    } else if (e.type === 'qr') {
      const left = anchorLeft(align, X, ew);
      if (assets.qr) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(assets.qr, left, Y, ew, ew);
        ctx.imageSmoothingEnabled = true;
      }
      boxes.push({ id: e.id, x: left, y: Y, w: ew, h: ew });
    } else if (e.type === 'line') {
      const left = anchorLeft(align, X, ew);
      const t = (e.thickness || 1) * u;
      ctx.fillStyle = e.color || '#9ca3af';
      ctx.fillRect(left, Y, ew, t);
      boxes.push({ id: e.id, x: left, y: Y - 4 * u, w: ew, h: t + 8 * u });
    }
  }
  ctx.restore();
  return boxes;
}

/* ---------------------------- export ---------------------------- */
export async function renderToCanvas(template, cert, organization, width = 2480) {
  const values = certValues(cert, template, organization);
  const assets = await prepareAssets(template, values, cert.code);
  const [W, H] = pageSize(template.orientation, width);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  drawCertificate(c.getContext('2d'), W, H, template, values, assets);
  return c;
}

/** Wraps a canvas as a one-page A4 PDF (JPEG image), without any PDF library */
export async function canvasToPdf(canvas, orientation) {
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.93));
  const jpg = new Uint8Array(await blob.arrayBuffer());
  const [pw, ph] = orientation === 'portrait' ? [595.28, 841.89] : [841.89, 595.28];
  const enc = new TextEncoder();
  const parts = [];
  const offsets = [];
  let len = 0;
  const push = (d) => {
    const b = typeof d === 'string' ? enc.encode(d) : d;
    parts.push(b);
    len += b.length;
  };
  const obj = (n, write) => {
    offsets[n] = len;
    push(`${n} 0 obj\n`);
    write();
    push('\nendobj\n');
  };
  push('%PDF-1.4\n');
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'));
  obj(3, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`));
  obj(4, () => {
    push(`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
    push(jpg);
    push('\nendstream');
  });
  const content = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
  obj(5, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  const xref = len;
  push(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((n) => `${String(offsets[n]).padStart(10, '0')} 00000 n \n`).join('')}`);
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export function saveBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

const fileBase = (cert) => `Certificate-${(cert.studentName || 'student').replace(/[^\w]+/g, '-')}-${(cert.certificateNo || '').replace(/[^\w]+/g, '-')}`;

export async function downloadCertificate(cert, template, organization, format = 'pdf') {
  const canvas = await renderToCanvas(template, cert, organization);
  if (format === 'png') {
    saveBlob(await new Promise((r) => canvas.toBlob(r, 'image/png')), `${fileBase(cert)}.png`);
  } else {
    saveBlob(await canvasToPdf(canvas, template.orientation), `${fileBase(cert)}.pdf`);
  }
}
