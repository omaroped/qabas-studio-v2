'use client';

import React from 'react';
import { Component as ComponentIcon, Unlink } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { useEditorStore, selectedIds } from '@/lib/editor/store';
import { useComponents, makeComponent, detachInstances, usageCount, canBeComponent } from '@/lib/editor/components';
import type { AnyElement } from '@/lib/editor/types';

// Inspector rows for components (lib/editor/components.ts): make the selection a component, see where it is used, detach it.

const BTN = 'w-full h-7 text-xs rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center justify-center gap-1.5 disabled:opacity-50 disabled:pointer-events-none';

export const ComponentControls: React.FC<{ element: AnyElement }> = ({ element }) => {
  const t = useT();
  const posts = useEditorStore((s) => s.posts);
  const ids = useEditorStore((s) => selectedIds(s).join(','));
  const { list, loaded, error } = useComponents();
  const link = element.component;

  if (link) {
    const comp = list.find((c) => c.id === link.id);
    const group = ids.split(',').filter(Boolean);
    const detach = () => detachInstances(group.includes(element.id) ? group : [element.id]);
    return (
      <div className="space-y-2" data-testid="component-controls">
        {comp ? (
          <>
            <div className="text-xs font-medium truncate" dir="auto" data-testid="component-name">{comp.name}</div>
            <p className="text-[11px] text-[var(--studio-muted)]" data-testid="component-usage">{t('Used in {n} posts', { n: usageCount(comp.id, posts) })}</p>
            <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">{t('Changing its text or look here changes it in every post. Its place and size stay this post\'s own.')}</p>
          </>
        ) : (
          <p className="text-[11px] text-[var(--studio-muted)]" data-testid="component-missing">{t('This component is no longer in the studio. Detach it to keep it as a plain element.')}</p>
        )}
        <button type="button" data-testid="component-detach" onClick={detach} className={BTN}>
          <Unlink className="h-3 w-3" /> {t('Detach')}
        </button>
      </div>
    );
  }

  const allowed = canBeComponent(element);
  return (
    <div className="space-y-2" data-testid="component-controls">
      <p className="text-[11px] text-[var(--studio-muted)] leading-relaxed">
        {allowed ? t('Save the selection once (logo, footer, signature…) and place it in any post. Edit one copy and every post follows.') : t('Page counters and dots are numbered per slide, so they cannot be a component.')}
      </p>
      {error && <p className="text-[11px] text-red-600" data-testid="component-error">{error}</p>}
      {allowed && (
        <button type="button" data-testid="component-make" disabled={!loaded} onClick={() => makeComponent()} className={BTN}>
          <ComponentIcon className="h-3 w-3" /> {t('Make component')}
        </button>
      )}
    </div>
  );
};
