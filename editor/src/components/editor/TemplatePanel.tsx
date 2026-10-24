'use client';

import React, { useMemo, useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Loader2 } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { parseRows, slotsOf } from '@/lib/editor/templateFields';
import { fillFromRows, type FillReport } from '@/lib/editor/templateFill';
import { PanelHeader } from './LeftDock';

// Template fields: the open post is the template. Its named slots are listed here; paste a list (one line per post,
// a CSV table with the slot names on top, or JSON) and one new post is made per row, each one checked.
export const TemplatePanel: React.FC = () => {
  const t = useT();
  const post = useEditorStore((s) => s.posts.find((p) => p.id === s.currentPostId));
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [report, setReport] = useState<FillReport | null>(null);
  const slots = useMemo(() => (post ? slotsOf(post) : []), [post]);

  const run = async () => {
    if (!post || busy) return;
    setError(''); setReport(null);
    const parsed = parseRows(text, slots.map((s) => s.name));
    if (parsed.error) { setError(parsed.error); return; }
    try {
      setBusy('…');
      setReport(await fillFromRows(post, parsed.rows, (d, n) => setBusy(`${d} / ${n}`)));
    } catch (e) {
      console.error('Template fill failed', e);
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="h-full flex flex-col" data-testid="template-panel">
      <PanelHeader title={t('Template fields')} subtitle={t('Fill many posts from a list')} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-3 text-xs">
          {slots.length === 0 ? (
            <p className="text-[var(--studio-muted)]" data-testid="template-no-slots">{t('This post has no slots yet. Select a text, then type a name in "Template slot" (Inspector), e.g. verse, poet, source.')}</p>
          ) : (
            <div data-testid="template-slots">
              <div className="text-[10px] text-[var(--studio-muted)] mb-1">{t('Slots of this post')}</div>
              <div className="flex flex-wrap gap-1">
                {slots.map((s) => <span key={s.name} className="px-1.5 py-0.5 rounded bg-black/5 border border-[var(--studio-border)]" data-testid="template-slot">{s.name}{s.ids.length > 1 ? ` ×${s.ids.length}` : ''}</span>)}
              </div>
            </div>
          )}
          <div>
            <div className="text-[10px] text-[var(--studio-muted)] mb-1">{t('The list: one post per line. Use | between slots, or a table with the slot names on the first line, or JSON.')}</div>
            <Textarea data-testid="template-input" value={text} onChange={(e) => setText(e.target.value)} dir="auto" rows={9} className="text-xs" aria-label={t('The list')} />
          </div>
          <Button size="sm" className="w-full h-8 text-xs" data-testid="template-run" disabled={!slots.length || !text.trim() || !!busy} onClick={run}>
            {busy ? <><Loader2 className="h-3.5 w-3.5 animate-spin me-1" />{busy}</> : t('Make the posts')}
          </Button>
          <p className="text-[10px] text-[var(--studio-muted)]">{t('New posts are only added to the Posts list. Nothing is exported.')}</p>
          {error && <div className="text-red-600" role="alert" data-testid="template-error">{error}</div>}
          {report && (
            <div className="space-y-2" data-testid="template-report">
              <div className="font-medium" data-testid="template-report-count">{t('{n} posts made', { n: report.created.length })}</div>
              {report.problems.length === 0
                ? <div className="text-green-700">{t('Every row passed the check.')}</div>
                : <ul className="space-y-1 text-red-700" data-testid="template-problems">{report.problems.map((p, i) => <li key={i}>{p}</li>)}</ul>}
              {report.unfilledSlots.length > 0 && <div className="text-amber-700" data-testid="template-unfilled">{t('Slots that matched nothing in the list:')} {report.unfilledSlots.join('، ')}</div>}
              {report.unknownKeys.length > 0 && <div className="text-amber-700" data-testid="template-unknown">{t('Columns in the list with no slot:')} {report.unknownKeys.join('، ')}</div>}
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
};
