'use client';

import React from 'react';
import { Rows3, Unlink } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { useT } from '@/lib/i18n';
import { useEditorStore } from '@/lib/editor/store';
import { stackMembers, DEFAULT_GAP } from '@/lib/editor/canvas/stack';
import type { AnyElement, StackAnchor } from '@/lib/editor/types';
import { ScrubNumber } from './controls/ScrubNumber';
import type { Gesture } from './controls/useElementGesture';

// Inspector rows for auto-stack (lib/editor/canvas/stack.ts): join the post's column, where the stack stays put, the gap above this element.

const ANCHORS: { a: StackAnchor; label: string }[] = [
  { a: 'top', label: 'Top' }, { a: 'center', label: 'Middle' }, { a: 'bottom', label: 'Bottom' },
];

function Pill({ on, ...rest }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} {...rest}
      className={`text-[10px] px-2 py-1 rounded border ${on ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'bg-transparent border-[var(--studio-border)] hover:border-neutral-400'}`} />
  );
}

export const StackControls: React.FC<{ element: AnyElement; g: Gesture }> = ({ element, g }) => {
  const t = useT();
  const post = useEditorStore((s) => s.currentPost());
  const autoStack = useEditorStore((s) => s.autoStack);
  const unstackElement = useEditorStore((s) => s.unstackElement);
  const setStackAnchor = useEditorStore((s) => s.setStackAnchor);
  const stack = post?.stacks?.find((s) => s.id === element.stack);
  if (!post) return null;

  if (!stack) {
    return (
      <div className="space-y-2" data-testid="stack-controls">
        <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">{t('Texts in a stack push each other down when they grow, so they never overlap.')}</p>
        <button type="button" data-testid="auto-stack-btn" onClick={() => autoStack()}
          className="w-full h-7 text-xs rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center justify-center gap-1.5">
          <Rows3 className="h-3 w-3" /> {t('Auto-stack the centre column')}
        </button>
      </div>
    );
  }

  const members = stackMembers(post, stack.id);
  const first = members[0]?.id === element.id;
  return (
    <div className="space-y-2.5" data-testid="stack-controls">
      <p className="text-[11px] text-[var(--studio-muted)]" data-testid="stack-info">{t('In a stack of {n} elements.', { n: members.length })}</p>
      <div role="group" aria-label={t('Stays at')} className="flex items-center justify-between gap-3">
        <Label className="text-[11px] text-[var(--studio-muted)] shrink-0">{t('Stays at')}</Label>
        <div className="flex gap-1">
          {ANCHORS.map(({ a, label }) => <Pill key={a} on={stack.anchor === a} data-testid={`stack-anchor-${a}`} onClick={() => setStackAnchor(stack.id, a)}>{t(label)}</Pill>)}
        </div>
      </div>
      {!first && (
        <ScrubNumber onGestureStart={g.start} onGestureEnd={g.end} label="Space above" testId="stack-gap"
          value={element.stackGap ?? DEFAULT_GAP} onChange={(v) => g.update({ stackGap: Math.max(0, Math.round(v)) })} step={1} min={0} max={600} suffix="px" />
      )}
      <button type="button" data-testid="unstack-btn" onClick={() => unstackElement(element.id)}
        className="w-full h-7 text-xs rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center justify-center gap-1.5">
        <Unlink className="h-3 w-3" /> {t('Take the stack apart')}
      </button>
    </div>
  );
};
