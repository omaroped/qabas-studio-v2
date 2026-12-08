'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useLang, useT } from '@/lib/i18n';
import { STYLE_PRESETS, STYLE_AR } from '@/lib/styles/presets';
import { useGallery } from '@/lib/editor/ui/firstRun';
import { LazyStaticCanvas } from './StaticCanvas';
import { STYLE_CHIPS, styleHas, stylePreview } from './LeftDock';
import './welcome.css';

/** Every layout at a size you can read, on the ink brand background. Click one to use it on the open post. */
export const StyleGallery: React.FC = () => {
  const t = useT();
  const ar = useLang((s) => s.lang) === 'ar';
  const open = useGallery((s) => s.open);
  const setOpen = useGallery((s) => s.setOpen);
  const applyStyle = useEditorStore((s) => s.applyStyle);
  const currentStyleId = useEditorStore((s) => s.currentPost()?.styleId);
  const [chip, setChip] = useState('all');
  const previews = useMemo(() => new Map(STYLE_PRESETS.map((s) => [s.id, stylePreview(s.id, null, false)])), []);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false); } };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [open, setOpen]);

  if (!open) return null;
  const shown = STYLE_PRESETS.filter((s) => styleHas(s, chip));
  return (
    <div className="qg" role="dialog" aria-modal="true" aria-label={t('Layout gallery')} data-testid="style-gallery">
      <div className="qg-head">
        <span className="qg-title">{t('Layout gallery')}</span>
        <span className="qg-count">{t('{n} layouts. Click one to use it; your words stay.', { n: shown.length })}</span>
        <button className="qg-close" data-testid="gallery-close" onClick={() => setOpen(false)}><X className="h-4 w-4" aria-hidden="true" />{t('Close')}</button>
        <div className="qg-chips">
          {STYLE_CHIPS.map((c) => <button key={c.id} data-testid={`gallery-chip-${c.id}`} aria-pressed={chip === c.id} onClick={() => setChip(c.id)}>{t(c.label)}</button>)}
        </div>
      </div>
      <div className="qg-grid studio-scroll">
        {shown.map((s) => (
          <button key={s.id} className="qg-card" data-testid={`gallery-card-${s.id}`} aria-pressed={currentStyleId === s.id} onClick={() => { applyStyle(s.id); setOpen(false); }}>
            <span className="qg-thumb"><LazyStaticCanvas post={previews.get(s.id)!} width={s.defaultFormat === 'avatar' ? 200 : 232} /></span>
            <span className="qg-name">{ar ? STYLE_AR[s.id]?.name ?? s.name : s.name}</span>
            <span className="qg-desc">{ar ? STYLE_AR[s.id]?.description ?? s.description : s.description}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
