'use client';

import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/hooks/use-toast';
import { useEditorStore } from '@/lib/editor/store';
import { useFonts } from '@/lib/editor/text/fonts';
import { useT } from '@/lib/i18n';
import { presetById } from '@/lib/styles/profilePresets';
import { BRAND_MAX_BYTES, BRAND_PRESET_ID, BrandKit, kitColourCount, kitFonts, kitFromLook, kitToPreset, missingFonts, parseBrandKit, validateBrandKit } from '@/lib/editor/prefs/brandKit';
import { saveBrandKit } from '@/lib/editor/prefs/brandKitApply';

// Profile look panel: export the account's brand kit as one .qabas-brand.json, or import one (checked, summarised, then confirmed).
export const BrandKitSection: React.FC = () => {
  const t = useT();
  const post = useEditorStore((s) => s.currentPost());
  const activePresetId = useEditorStore((s) => s.activePresetId);
  const setActivePreset = useEditorStore((s) => s.setActivePreset);
  const families = useFonts((s) => s.families);
  const fileRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState('My brand');
  const [logo, setLogo] = useState('');
  const [signature, setSignature] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<BrandKit | null>(null);

  const problemText = (p: { key: string; params?: Record<string, string | number> }) => t(p.key, p.params);

  const exportKit = () => {
    setError(null);
    const preset = presetById(activePresetId);
    let look;
    if (preset) look = { palette: preset.palette, fonts: preset.fonts, textureId: preset.textureId, texture: preset.texture };
    else if (post) {
      const fontOf = (types: string[]) => {
        const el = post.elements.find((e) => types.includes(e.type) && 'fontFamily' in e) as { fontFamily?: string } | undefined;
        return (el?.fontFamily ?? '').split(',')[0].trim().replace(/^["']|["']$/g, '');
      };
      const body = fontOf(['verse', 'paragraph']) || fontOf(['headline']);
      look = { palette: post.palette, fonts: { body, display: fontOf(['headline']) || body, brand: fontOf(['logo']) || body }, textureId: post.textureId, texture: post.textureConfig };
    } else { setError(t('Open a post first: the kit is taken from its look.')); return; }
    const refs = { ...(logo.trim() ? { logo: logo.trim() } : {}), ...(signature.trim() ? { signature: signature.trim() } : {}) };
    const kit = kitFromLook(name.trim() || 'My brand', look, refs);
    const checked = validateBrandKit(kit); // never write a file this studio would itself refuse
    if (!checked.ok) { setError(problemText(checked.problem)); return; }
    const blob = new Blob([JSON.stringify(checked.kit, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(name.trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'brand').slice(0, 40)}.qabas-brand.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const pickFile = async (file: File | undefined) => {
    setError(null); setPending(null);
    if (!file) return;
    if (file.size > BRAND_MAX_BYTES) { setError(t('This file is too big for a brand kit (limit {kb} KB).', { kb: BRAND_MAX_BYTES / 1024 })); return; }
    let text: string;
    try { text = await file.text(); } catch (e) { console.warn('Could not read the brand kit file', e); setError(t('Could not read this file.')); return; }
    const r = parseBrandKit(text);
    if (!r.ok) { setError(problemText(r.problem)); return; }
    setPending(r.kit);
  };

  const confirm = async () => {
    if (!pending) return;
    const kit = pending;
    const ok = await saveBrandKit(kit, activePresetId);
    if (!ok) { setError(t('The studio could not save the brand kit.')); return; }
    setActivePreset(kitToPreset(kit).id);
    setPending(null);
    toast({ title: t('Brand kit applied: {name}', { name: kit.name }) });
  };

  const missing = pending && families.length ? missingFonts(pending, families.map((f) => f.family)) : [];
  const summary = pending
    ? [t('{n} colours', { n: kitColourCount(pending) }), t('{n} fonts', { n: kitFonts(pending).length }),
       missing.length ? t('missing fonts ({n}): {list}', { n: missing.length, list: missing.join(', ') }) : t('no missing fonts')].join(', ')
    : '';

  return (
    <div data-testid="brandkit" className="rounded-lg border border-[var(--studio-border)] bg-white p-2.5 space-y-2">
      <div className="text-xs font-semibold">{t('Brand kit')}</div>
      <p className="text-[10px] text-[var(--studio-muted)] leading-snug">{t('One file with your colours, fonts, texture, and logo and signature file names. Export it, or import one from another account.')}</p>
      <Input data-testid="brandkit-name" className="h-7 text-xs" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={t('Kit name')} />
      <div className="flex gap-1.5">
        <Input data-testid="brandkit-logo" className="h-7 text-xs" dir="ltr" value={logo} onChange={(e) => setLogo(e.target.value)} placeholder={t('Logo file name (logo.png)')} />
        <Input data-testid="brandkit-signature" className="h-7 text-xs" dir="ltr" value={signature} onChange={(e) => setSignature(e.target.value)} placeholder={t('Signature file name')} />
      </div>
      <div className="flex gap-1.5">
        <Button data-testid="brandkit-export" size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={exportKit}><Download className="h-3 w-3 me-1" /> {t('Export')}</Button>
        <Button data-testid="brandkit-import" size="sm" variant="outline" className="h-7 text-xs flex-1" onClick={() => fileRef.current?.click()}><Upload className="h-3 w-3 me-1" /> {t('Import')}</Button>
        <input ref={fileRef} data-testid="brandkit-file" type="file" accept=".json,application/json" className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void pickFile(f); }} />
      </div>
      {error && <p data-testid="brandkit-error" role="alert" className="text-[11px] text-red-700 leading-snug">{error}</p>}
      {pending && (
        <div data-testid="brandkit-pending" className="rounded border border-black/20 p-2 space-y-1.5">
          <div className="text-xs font-semibold">{pending.name}</div>
          <p data-testid="brandkit-summary" className="text-[11px] leading-snug">{summary}</p>
          {pending.logo || pending.signature
            ? <p className="text-[10px] text-[var(--studio-muted)]">{t('Files to place yourself: {list}', { list: [pending.logo, pending.signature].filter(Boolean).join(', ') })}</p> : null}
          <div className="flex items-center gap-1">{Object.values(pending.palette).map((c, i) => <span key={i} className="h-4 w-4 rounded-full border border-black/10" style={{ background: c }} />)}</div>
          {missing.length > 0 && <p className="text-[10px] text-[var(--studio-muted)]">{t('Missing fonts stay unused until you install them; the other fonts are applied.')}</p>}
          <div className="flex gap-1.5">
            <Button data-testid="brandkit-confirm" size="sm" className="h-7 text-xs flex-1" onClick={() => void confirm()}>{t('Apply this kit')}</Button>
            <Button data-testid="brandkit-cancel" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setPending(null)}>{t('Cancel')}</Button>
          </div>
        </div>
      )}
      {activePresetId === BRAND_PRESET_ID && !pending && <p className="text-[10px] text-[var(--studio-muted)]">{t('The brand kit is the active look.')}</p>}
    </div>
  );
};
