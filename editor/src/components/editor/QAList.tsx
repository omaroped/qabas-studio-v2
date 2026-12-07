'use client';

import { tr, plural, useT } from '@/lib/i18n';
import React from 'react';
import { AlertTriangle, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useQA } from '@/lib/editor/quality/qa';
import { useEditorStore } from '@/lib/editor/store';
import { onSaveState, saveStatusOf } from '@/lib/editor/persistence/sync';

// Plain-language list of everything QA found. Clicking a problem selects the element on the canvas.
export const QAList: React.FC<{ onlyElementId?: string }> = ({ onlyElementId }) => {
  const issues = useQA((s) => s.issues);
  const checking = useQA((s) => s.checking || !s.checkedAt);
  const postId = useEditorStore((s) => s.currentPostId);
  const saved = React.useSyncExternalStore(onSaveState, () => saveStatusOf(postId), () => 'saved' as const);
  const selectElement = useEditorStore((s) => s.selectElement);
  const list = onlyElementId ? issues.filter((i) => i.elementId === onlyElementId) : issues;
  if (!list.length) {
    if (onlyElementId) return null;
    // "ready to export" only once the check has run on this state AND the post is stored
    if (checking) return <div data-testid="qa-checking" className="text-[11px] text-muted-foreground rounded px-2.5 py-2 border">{tr('Checking…')}</div>;
    if (saved !== 'saved') return (
      <div data-testid="qa-unsaved" className={`flex items-center gap-2 text-[11px] rounded px-2.5 py-2 border ${saved === 'stuck' ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-muted-foreground'}`}>
        {saved === 'stuck' ? <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> : <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
        {saved === 'stuck' ? tr('No problems, but this post is not saved yet. Press Retry save before you export.') : tr('No problems. Saving…')}
      </div>
    );
    return (
      <div data-testid="qa-ok" className="flex items-center gap-2 text-[11px] text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-2.5 py-2">
        <CheckCircle2 className="h-3.5 w-3.5" /> {tr('No problems. Ready to export.')}
      </div>
    );
  }
  return (
    <div data-testid="qa-list" className="space-y-1.5">
      {list.map((i, k) => (
        <button
          key={k}
          onClick={() => i.elementId && selectElement(i.elementId)}
          className={`w-full text-start flex items-start gap-2 text-[11px] leading-snug rounded px-2.5 py-2 border ${i.severity === 'error' ? 'text-red-700 bg-red-50 border-red-200' : 'text-amber-800 bg-amber-50 border-amber-200'}`}
        >
          {i.severity === 'error' ? <AlertCircle className="h-3.5 w-3.5 mt-px shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 mt-px shrink-0" />}
          <span>{i.message}</span>
        </button>
      ))}
    </div>
  );
};

export const QABadge: React.FC<{ onClick: () => void }> = ({ onClick }) => {
  const issues = useQA((s) => s.issues);
  const checking = useQA((s) => s.checking);
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.length - errors;
  const t = useT();
  const tip = checking ? t('Checking…') : errors || warnings ? t('Design checks found something — click to see the list') : t('All design checks passed: text fits, nothing overlaps or crosses the edges, every letter has a font, colours are readable. Click to see the checks.');
  return (
    <button data-testid="qa-badge" data-checking={checking} title={tip} onClick={onClick} className={`${checking ? 'opacity-60 ' : ''}h-7 px-2.5 rounded-md text-[11px] whitespace-nowrap shrink-0 flex items-center gap-1.5 border ${errors ? 'text-red-700 bg-red-50 border-red-200' : warnings ? 'text-amber-800 bg-amber-50 border-amber-200' : 'text-emerald-700 bg-emerald-50 border-emerald-200'}`}>
      {errors ? <AlertCircle className="h-3.5 w-3.5" /> : warnings ? <AlertTriangle className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
      {errors ? plural('{n} problem(s)', errors) : warnings ? plural('{n} note(s)', warnings) : <span className="studio-qa-passed-label">{t('Checks passed')}</span>}
    </button>
  );
};
