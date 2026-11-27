import { useEffect, useMemo, useRef, useState } from 'react';
import { certValues, drawCertificate, pageSize, prepareAssets } from '../lib/certificate';

/**
 * Live canvas preview of a certificate. Re-draws on any template/data change.
 * `onLayout(boxes, cssWidth, cssHeight)` reports element boxes in CSS px (used by the designer).
 */
export default function CertificatePreview({ template, cert, organization, placeholders = false, onLayout, className = '', canvasProps = {} }) {
  const wrap = useRef(null);
  const canvas = useRef(null);
  const [width, setWidth] = useState(0);
  const [assets, setAssets] = useState(null);
  const values = useMemo(() => certValues(cert, template, organization), [cert, template, organization]);

  // Only reload fonts/images/QR when something they depend on changes (not on every drag)
  const els = template.elements || [];
  const assetKey = JSON.stringify({
    bg: template.background,
    img: els.filter((e) => e.type === 'image').map((e) => [e.id, e.src]),
    fonts: [...new Set(els.filter((e) => e.type === 'text').map((e) => `${e.font}|${e.weight}|${e.italic}`))],
    qr: els.filter((e) => e.type === 'qr').map((e) => e.color),
    code: cert.code,
    photo: cert.photo,
  });

  useEffect(() => {
    let alive = true;
    prepareAssets(template, values, cert.code).then((a) => alive && setAssets(a));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assetKey]);

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!assets || !width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const [W, H] = pageSize(template.orientation, Math.round(width * dpr));
    const c = canvas.current;
    c.width = W;
    c.height = H;
    const boxes = drawCertificate(c.getContext('2d'), W, H, template, values, assets, { placeholders });
    onLayout?.(boxes.map((b) => ({ ...b, x: b.x / dpr, y: b.y / dpr, w: b.w / dpr, h: b.h / dpr })), W / dpr, H / dpr);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [assets, width, template, values, placeholders]);

  return (
    <div ref={wrap} className={`relative ${className}`}>
      {!assets && <div className="absolute inset-0 animate-pulse rounded-lg bg-slate-100" />}
      <canvas
        ref={canvas}
        className="block w-full shadow-xl"
        style={{ aspectRatio: template.orientation === 'portrait' ? '1 / 1.4142' : '1.4142 / 1' }}
        {...canvasProps}
      />
    </div>
  );
}
