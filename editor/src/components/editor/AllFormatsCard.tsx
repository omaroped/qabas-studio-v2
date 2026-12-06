'use client';

import React from 'react';
import { LayoutGrid } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useEditorStore } from '@/lib/editor/store';
import { useAllFormats, makeAllFormats } from '@/lib/editor/export/allFormats';
import { FORMAT_DIMENSIONS } from '@/lib/editor/types';
import { useT } from '@/lib/i18n';

/** Render panel card: "Make all formats". Makes and checks the copies; exporting stays with the Export button. */
export const AllFormatsCard: React.FC = () => {
  const t = useT();
  const post = useEditorStore((s) => s.currentPost());
  const selectPost = useEditorStore((s) => s.selectPost);
  const { running, results, sourceId } = useAllFormats();
  if (!post) return null;
  const shown = sourceId === post.id || results.some((r) => r.postIds.includes(post.id)) ? results : [];
  return (
    <div data-testid="all-formats" className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-2">
      <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">{t('All formats')}</div>
      <Button data-testid="make-all-formats" onClick={() => { makeAllFormats().catch((e) => console.error('Make all formats failed', e)); }} disabled={running} className="w-full h-8 text-xs" size="sm" variant="outline">
        <LayoutGrid className="h-3.5 w-3.5 me-1.5" /> {running ? t('Making copies…') : t('Make all formats')}
      </Button>
      {shown.length > 0 && (
        <ul data-testid="all-formats-results" className="space-y-1.5">
          {shown.map((r) => (
            <li key={r.format} data-testid={`all-formats-${r.format}`} data-ready={r.errors.length === 0} className="text-[11px] leading-relaxed">
              <button type="button" className="font-semibold underline-offset-2 hover:underline" onClick={() => selectPost(r.postIds[0])}>{t(FORMAT_DIMENSIONS[r.format].label)}</button>
              {' · '}
              {r.errors.length === 0
                ? <span className="text-emerald-700">{t('ready')}{r.warnings.length > 0 ? ` (${t('{n} warnings', { n: r.warnings.length })})` : ''}</span>
                : <span className="text-red-700">{t('{n} problems', { n: r.errors.length })}</span>}
              {[...r.errors, ...r.warnings].slice(0, 4).map((m, i) => <div key={i} dir="auto" className={i < r.errors.length ? 'text-red-700' : 'text-[var(--studio-muted)]'}>{m}</div>)}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[10px] text-[var(--studio-muted)] leading-relaxed">{t('Makes a separate checked copy in each other format. Nothing is exported: open a copy and use Export.')}</p>
    </div>
  );
};
