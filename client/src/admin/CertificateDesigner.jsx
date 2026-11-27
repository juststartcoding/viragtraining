import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  FaPlus, FaFont, FaImage, FaQrcode, FaMinus, FaUserCircle, FaTrash, FaCopy, FaArrowUp, FaArrowDown, FaSave,
  FaAlignLeft, FaAlignCenter, FaAlignRight, FaStar, FaUndo,
} from 'react-icons/fa';
import { api, errMsg } from '../lib/api';
import { CERT_FONTS, PLACEHOLDERS, SAMPLE } from '../lib/certificate';
import { useSettings } from '../context/SettingsContext';
import CertificatePreview from '../components/CertificatePreview';
import { ImageField } from './Fields';
import { Loader } from '../components/ui';

const uid = () => Math.random().toString(36).slice(2, 9);
const NEW = {
  text: () => ({ id: uid(), type: 'text', text: 'New text', x: 50, y: 50, w: 60, font: 'Plus Jakarta Sans', size: 18, color: '#1f2937', weight: '400', italic: false, align: 'center', uppercase: false, spacing: 0, lineHeight: 1.35 }),
  image: () => ({ id: uid(), type: 'image', src: '', x: 50, y: 6, w: 12, align: 'center' }),
  photo: () => ({ id: uid(), type: 'image', src: '{{photo}}', x: 88, y: 10, w: 10, align: 'center' }),
  qr: () => ({ id: uid(), type: 'qr', x: 88, y: 68, w: 9, align: 'center', color: '#111827' }),
  line: () => ({ id: uid(), type: 'line', x: 50, y: 80, w: 20, align: 'center', color: '#9ca3af', thickness: 1.2 }),
};
const LABEL = { text: 'Text', image: 'Image', qr: 'QR code', line: 'Line' };
const elLabel = (e) => (e.type === 'text' ? e.text.replace(/\s+/g, ' ').slice(0, 34) || 'Text' : e.type === 'image' && e.src === '{{photo}}' ? 'Student photo' : LABEL[e.type]);

function Num({ label, value, onChange, min, max, step = 1 }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      <input type="number" className="input py-1.5" value={value ?? ''} min={min} max={max} step={step} onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))} />
    </label>
  );
}

function AlignButtons({ value, onChange }) {
  return (
    <div className="flex overflow-hidden rounded-lg border border-slate-300">
      {[['left', FaAlignLeft], ['center', FaAlignCenter], ['right', FaAlignRight]].map(([a, I]) => (
        <button key={a} type="button" onClick={() => onChange(a)} className={`flex-1 p-2 ${value === a ? 'bg-brand-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-50'}`} aria-label={a}><I className="mx-auto" /></button>
      ))}
    </div>
  );
}

function Properties({ el, set, onDelete, onDuplicate, onMove }) {
  const textRef = useRef(null);
  const insert = (key) => {
    const ta = textRef.current;
    const token = `{{${key}}}`;
    if (!ta) return set({ text: `${el.text}${token}` });
    const { selectionStart: a, selectionEnd: b } = ta;
    set({ text: el.text.slice(0, a) + token + el.text.slice(b) });
  };
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base">{LABEL[el.type]}</h3>
        <div className="flex gap-1">
          <button type="button" onClick={() => onMove(1)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Bring forward"><FaArrowUp /></button>
          <button type="button" onClick={() => onMove(-1)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Send backward"><FaArrowDown /></button>
          <button type="button" onClick={onDuplicate} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" title="Duplicate"><FaCopy /></button>
          <button type="button" onClick={onDelete} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title="Delete"><FaTrash /></button>
        </div>
      </div>

      {el.type === 'text' && (
        <>
          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">Text (use placeholders for student details)</span>
            <textarea ref={textRef} className="input text-sm" rows={4} value={el.text} onChange={(e) => set({ text: e.target.value })} />
            <p className="mt-1 text-[11px] leading-snug text-slate-400">
              Wrap optional parts in [[ ]] – they hide when a value is empty, e.g. <code className="text-slate-500">[[grade {'{{grade}}'}]]</code>
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {PLACEHOLDERS.map(([k, l]) => (
                <button key={k} type="button" onClick={() => insert(k)} title={`Insert {{${k}}}`} className="rounded-md bg-brand-50 px-2 py-1 text-[11px] font-medium text-brand-700 hover:bg-brand-100">{l}</button>
              ))}
            </div>
          </div>
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Font</span>
            <select className="input py-1.5" value={el.font} onChange={(e) => set({ font: e.target.value })} style={{ fontFamily: el.font }}>
              {CERT_FONTS.map((f) => <option key={f} value={f} style={{ fontFamily: f }}>{f}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Size" value={el.size} min={6} max={150} step={0.5} onChange={(v) => set({ size: v })} />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Colour</span>
              <input type="color" className="h-[38px] w-full cursor-pointer rounded-lg border border-slate-300" value={el.color} onChange={(e) => set({ color: e.target.value })} />
            </label>
          </div>
          <AlignButtons value={el.align} onChange={(align) => set({ align })} />
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={el.weight === '700'} onChange={(e) => set({ weight: e.target.checked ? '700' : '400' })} /> Bold</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={!!el.italic} onChange={(e) => set({ italic: e.target.checked })} /> Italic</label>
            <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={!!el.uppercase} onChange={(e) => set({ uppercase: e.target.checked })} /> CAPITALS</label>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Num label="Box width %" value={el.w} min={5} max={100} onChange={(v) => set({ w: v })} />
            <Num label="Letter spacing" value={el.spacing} min={0} max={30} step={0.5} onChange={(v) => set({ spacing: v })} />
            <Num label="Line height" value={el.lineHeight} min={0.8} max={3} step={0.05} onChange={(v) => set({ lineHeight: v })} />
          </div>
        </>
      )}

      {el.type === 'image' && (
        <>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="accent-brand-600" checked={el.src === '{{photo}}'} onChange={(e) => set({ src: e.target.checked ? '{{photo}}' : '' })} />
            Use each student’s photo here
          </label>
          {el.src !== '{{photo}}' && (
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">Image (logo, signature, seal – PNG with transparent background works best)</span>
              <ImageField value={el.src} onChange={(src) => set({ src })} />
            </div>
          )}
          <div className="grid grid-cols-2 gap-3"><Num label="Width %" value={el.w} min={2} max={100} step={0.5} onChange={(v) => set({ w: v })} /></div>
          <AlignButtons value={el.align} onChange={(align) => set({ align })} />
        </>
      )}

      {el.type === 'qr' && (
        <>
          <p className="text-xs text-slate-500">Scanning opens this certificate’s verification page.</p>
          <div className="grid grid-cols-2 gap-3">
            <Num label="Size %" value={el.w} min={4} max={30} step={0.5} onChange={(v) => set({ w: v })} />
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Colour</span>
              <input type="color" className="h-[38px] w-full cursor-pointer rounded-lg border border-slate-300" value={el.color} onChange={(e) => set({ color: e.target.value })} />
            </label>
          </div>
        </>
      )}

      {el.type === 'line' && (
        <div className="grid grid-cols-3 gap-3">
          <Num label="Length %" value={el.w} min={1} max={100} onChange={(v) => set({ w: v })} />
          <Num label="Thickness" value={el.thickness} min={0.5} max={20} step={0.5} onChange={(v) => set({ thickness: v })} />
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Colour</span>
            <input type="color" className="h-[38px] w-full cursor-pointer rounded-lg border border-slate-300" value={el.color} onChange={(e) => set({ color: e.target.value })} />
          </label>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4">
        <Num label="Position X %" value={Number(el.x).toFixed(1)} step={0.1} onChange={(v) => set({ x: v })} />
        <Num label="Position Y %" value={Number(el.y).toFixed(1)} step={0.1} onChange={(v) => set({ y: v })} />
      </div>
      <p className="text-[11px] text-slate-400">Tip: drag on the certificate to move · arrow keys nudge (Shift = faster) · Delete removes</p>
    </div>
  );
}

export default function CertificateDesigner() {
  const { settings } = useSettings();
  const [templates, setTemplates] = useState(null);
  const [tpl, setTpl] = useState(null); // editable copy
  const [dirty, setDirty] = useState(false);
  const [sel, setSel] = useState(null);
  const [saving, setSaving] = useState(false);
  const layout = useRef({ boxes: [], w: 1, h: 1 });
  const [selBox, setSelBox] = useState(null);
  const drag = useRef(null);

  const load = useCallback(async (selectId) => {
    const { data } = await api.get('/admin/certificate-templates');
    setTemplates(data);
    const pick = data.find((t) => t._id === selectId) || data.find((t) => t.isDefault) || data[0];
    setTpl(pick ? structuredClone(pick) : null);
    setDirty(false);
    setSel(null);
  }, []);
  useEffect(() => {
    load().catch((e) => toast.error(errMsg(e)));
  }, [load]);

  const update = (patch) => {
    setTpl((t) => ({ ...t, ...patch }));
    setDirty(true);
  };
  const setEl = (id, patch) => {
    setTpl((t) => ({ ...t, elements: t.elements.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
    setDirty(true);
  };
  const removeEl = (id) => {
    update({ elements: tpl.elements.filter((e) => e.id !== id) });
    setSel(null);
  };
  const addEl = (kind) => {
    const e = NEW[kind]();
    update({ elements: [...tpl.elements, e] });
    setSel(e.id);
  };
  const moveEl = (id, d) => {
    const els = [...tpl.elements];
    const i = els.findIndex((e) => e.id === id);
    const j = i + d;
    if (j < 0 || j >= els.length) return;
    [els[i], els[j]] = [els[j], els[i]];
    update({ elements: els });
  };

  const onLayout = useCallback(
    (boxes, w, h) => {
      layout.current = { boxes, w, h };
      setSelBox(boxes.find((b) => b.id === sel) || null);
    },
    [sel]
  );
  useEffect(() => {
    setSelBox(layout.current.boxes.find((b) => b.id === sel) || null);
  }, [sel]);

  /* ---- drag to move ---- */
  const onPointerDown = (ev) => {
    const r = ev.currentTarget.getBoundingClientRect();
    const px = ev.clientX - r.left;
    const py = ev.clientY - r.top;
    const pad = 4;
    const hit = [...layout.current.boxes].reverse().find((b) => px >= b.x - pad && px <= b.x + b.w + pad && py >= b.y - pad && py <= b.y + b.h + pad);
    if (!hit) return setSel(null);
    setSel(hit.id);
    const el = tpl.elements.find((e) => e.id === hit.id);
    drag.current = { id: hit.id, sx: ev.clientX, sy: ev.clientY, x: el.x, y: el.y };
    ev.currentTarget.setPointerCapture(ev.pointerId);
  };
  const onPointerMove = (ev) => {
    const d = drag.current;
    if (!d) return;
    const { w, h } = layout.current;
    let x = d.x + ((ev.clientX - d.sx) / w) * 100;
    const y = d.y + ((ev.clientY - d.sy) / h) * 100;
    if (Math.abs(x - 50) < 0.8) x = 50; // snap to centre
    setEl(d.id, { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  /* ---- keyboard ---- */
  useEffect(() => {
    const k = (ev) => {
      if (!sel || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const step = ev.shiftKey ? 1 : 0.2;
      const el = tpl?.elements.find((e) => e.id === sel);
      if (!el) return;
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[ev.key]) {
        ev.preventDefault();
        setEl(sel, { x: Math.round((el.x + moves[ev.key][0]) * 10) / 10, y: Math.round((el.y + moves[ev.key][1]) * 10) / 10 });
      } else if (ev.key === 'Delete') removeEl(sel);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  /* ---- template actions ---- */
  const save = async () => {
    setSaving(true);
    try {
      await api.put(`/admin/certificate-templates/${tpl._id}`, tpl);
      toast.success('Design saved');
      await load(tpl._id);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSaving(false);
    }
  };
  const switchTo = (id) => {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    load(id);
  };
  const create = async (duplicateOf) => {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    const { data } = await api.post('/admin/certificate-templates', duplicateOf ? { duplicateOf } : { name: 'New certificate design' });
    toast.success('Template created');
    load(data._id);
  };
  const makeDefault = async () => {
    await api.post(`/admin/certificate-templates/${tpl._id}/default`);
    toast.success('Set as default design');
    load(tpl._id);
  };
  const remove = async () => {
    if (!confirm(`Delete "${tpl.name}"? Certificates using it will switch to the default design.`)) return;
    try {
      await api.delete(`/admin/certificate-templates/${tpl._id}`);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (!templates || !tpl) return <Loader />;
  const el = tpl.elements.find((e) => e.id === sel);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl">Certificate Designer</h1>
          <p className="text-sm text-slate-500">Preview uses sample data. Real certificates fill in each student’s details.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className="input w-64" value={tpl._id} onChange={(e) => switchTo(e.target.value)}>
            {templates.map((t) => <option key={t._id} value={t._id}>{t.isDefault ? '★ ' : ''}{t.name}</option>)}
          </select>
          <button onClick={() => create()} className="btn btn-outline btn-sm"><FaPlus /> New</button>
          <button onClick={() => create(tpl._id)} className="btn btn-outline btn-sm"><FaCopy /> Duplicate</button>
          {!tpl.isDefault && <button onClick={makeDefault} className="btn btn-outline btn-sm"><FaStar /> Make default</button>}
          {templates.length > 1 && <button onClick={remove} className="btn btn-danger btn-sm"><FaTrash /></button>}
          {dirty && <button onClick={() => load(tpl._id)} className="btn btn-outline btn-sm"><FaUndo /> Discard</button>}
          <button onClick={save} disabled={!dirty || saving} className="btn btn-primary btn-sm"><FaSave /> {saving ? 'Saving...' : dirty ? 'Save design' : 'Saved'}</button>
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[250px_1fr_300px]">
        {/* Left: page settings + layers */}
        <aside className="space-y-4">
          <div className="card space-y-3 p-4">
            <h3 className="text-sm font-bold text-slate-900">Page</h3>
            <input className="input py-1.5" value={tpl.name} onChange={(e) => update({ name: e.target.value })} placeholder="Design name" />
            <select className="input py-1.5" value={tpl.orientation} onChange={(e) => update({ orientation: e.target.value })}>
              <option value="landscape">A4 Landscape</option>
              <option value="portrait">A4 Portrait</option>
            </select>
            <div>
              <span className="mb-1 block text-xs font-medium text-slate-500">Background image (optional – e.g. designed in Canva, A4 size)</span>
              <ImageField value={tpl.background} onChange={(background) => update({ background })} />
            </div>
            {!tpl.background && (
              <>
                <select className="input py-1.5" value={tpl.frame} onChange={(e) => update({ frame: e.target.value })}>
                  <option value="classic">Frame: Classic</option>
                  <option value="modern">Frame: Modern</option>
                  <option value="elegant">Frame: Elegant</option>
                  <option value="none">Frame: None (plain)</option>
                </select>
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-500">
                  <label>Frame<input type="color" className="mt-1 h-9 w-full cursor-pointer rounded-lg border" value={tpl.frameColor} onChange={(e) => update({ frameColor: e.target.value })} /></label>
                  <label>Accent<input type="color" className="mt-1 h-9 w-full cursor-pointer rounded-lg border" value={tpl.accentColor} onChange={(e) => update({ accentColor: e.target.value })} /></label>
                </div>
              </>
            )}
            <label className="block text-xs font-medium text-slate-500">Date format
              <select className="input mt-1 py-1.5" value={tpl.dateFormat} onChange={(e) => update({ dateFormat: e.target.value })}>
                {['DD MMM YYYY', 'DD/MM/YYYY', 'DD-MM-YYYY', 'MMMM D, YYYY', 'D MMMM YYYY'].map((f) => <option key={f}>{f}</option>)}
              </select>
            </label>
          </div>

          <div className="card p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Add</h3>
            <div className="grid grid-cols-2 gap-2">
              {[['text', FaFont, 'Text'], ['image', FaImage, 'Logo / Sign'], ['photo', FaUserCircle, 'Photo'], ['qr', FaQrcode, 'QR code'], ['line', FaMinus, 'Line']].map(([k, I, l]) => (
                <button key={k} type="button" onClick={() => addEl(k)} className="btn btn-outline btn-sm justify-start"><I /> {l}</button>
              ))}
            </div>
          </div>

          <div className="card p-2">
            <h3 className="px-2 pb-2 pt-1 text-sm font-bold text-slate-900">Layers</h3>
            <ul className="max-h-72 overflow-y-auto">
              {[...tpl.elements].reverse().map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => setSel(e.id)} className={`w-full truncate rounded-lg px-3 py-1.5 text-left text-xs ${sel === e.id ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                    {elLabel(e)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Centre: canvas */}
        <div className="min-w-0">
          <div className="sticky top-20 rounded-2xl bg-slate-200/70 p-4 md:p-6">
            <div className="relative cursor-move select-none touch-none" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
              <CertificatePreview template={tpl} cert={SAMPLE} organization={settings.siteName} placeholders onLayout={onLayout} />
              {selBox && (
                <div className="pointer-events-none absolute rounded-sm border-2 border-dashed border-brand-500 bg-brand-500/5" style={{ left: selBox.x - 3, top: selBox.y - 3, width: selBox.w + 6, height: selBox.h + 6 }} />
              )}
              {drag.current && Math.abs((tpl.elements.find((e) => e.id === sel)?.x ?? 0) - 50) < 0.01 && (
                <div className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-pink-500" />
              )}
            </div>
          </div>
        </div>

        {/* Right: properties */}
        <aside className="card h-fit p-4 xl:sticky xl:top-20">
          {el ? (
            <Properties el={el} set={(p) => setEl(el.id, p)} onDelete={() => removeEl(el.id)} onDuplicate={() => { const c = { ...el, id: uid(), y: el.y + 3 }; update({ elements: [...tpl.elements, c] }); setSel(c.id); }} onMove={(d) => moveEl(el.id, d)} />
          ) : (
            <div className="py-10 text-center text-sm text-slate-400">Click any text, image or QR on the certificate to edit it.</div>
          )}
        </aside>
      </div>
    </div>
  );
}
