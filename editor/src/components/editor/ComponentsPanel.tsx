'use client';

import React from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Plus } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { useComponents, insertComponent, usageCount } from '@/lib/editor/components';
import { PanelHeader } from './LeftDock';

// The studio's components (lib/editor/components.ts): each row places one in the open post.
export const ComponentsPanel: React.FC = () => {
  const t = useT();
  const posts = useEditorStore((s) => s.posts);
  const hasPost = useEditorStore((s) => !!s.currentPostId);
  const { list, loaded, error } = useComponents();

  return (
    <div className="h-full flex flex-col" data-testid="components-panel">
      <PanelHeader title={t('Components')} subtitle={t('Shared by every post')} />
      <ScrollArea className="flex-1 min-h-0 studio-scroll">
        <div className="p-3 space-y-2 text-xs">
          {error && <p className="text-[11px] text-red-600" data-testid="components-error">{error}</p>}
          {loaded && list.length === 0 && (
            <p className="text-[var(--studio-muted)] leading-relaxed" data-testid="components-empty">{t('No components yet. Select an element (or a few with Shift), then press "Make component" in the Inspector.')}</p>
          )}
          {list.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded border border-[var(--studio-border)] px-2 py-1.5" data-testid="component-row" data-component-id={c.id}>
              <div className="flex-1 min-w-0">
                <div className="truncate font-medium" dir="auto">{c.name}{c.variant && ' · ' + c.variant.name}</div>
                <div className="text-[10px] text-[var(--studio-muted)]">
                  {t('{n} parts', { n: c.parts.length })} · {t('Used in {n} posts', { n: usageCount(c.id, posts) })}
                </div>
              </div>
              <button type="button" data-testid="component-insert" disabled={!hasPost} onClick={() => insertComponent(c.id)}
                className="h-7 px-2 text-xs rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center gap-1 shrink-0 disabled:opacity-50">
                <Plus className="h-3 w-3" /> {t('Insert')}
              </button>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
};
