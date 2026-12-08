'use client';

import React, { useState } from 'react';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Eye, EyeOff, MessageSquarePlus } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { useT, useLang } from '@/lib/i18n';
import { useComments, visibleComments, commentTime } from '@/lib/editor/comments';

const TABS = [{ id: 'open', label: 'Open' }, { id: 'resolved', label: 'Resolved' }] as const;

function Pill({ on, ...rest }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-pressed={on} {...rest}
      className={`text-[10px] px-2 py-1 rounded border ${on ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'bg-transparent border-[var(--studio-border)] hover:border-neutral-400'}`} />
  );
}

/** Left dock: every comment on the open post, open or resolved; a click opens its thread on the canvas. */
export const CommentsPanel: React.FC = () => {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const post = useEditorStore((s) => s.posts.find((p) => p.id === s.currentPostId));
  const { tool, hidden, openId, setTool, setHidden, open } = useComments();
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const all = visibleComments(post);
  const count = { open: all.filter(({ c }) => !c.resolved).length, resolved: all.filter(({ c }) => c.resolved).length };
  const list = all.filter(({ c }) => (tab === 'resolved') === !!c.resolved);

  return (
    <div className="flex flex-col min-h-0 flex-1" data-testid="comments-panel">
      <div className="px-3 py-2.5 border-b border-[var(--studio-border)]">
        <div className="text-sm font-semibold">{t('Comments')}</div>
        <div className="text-[10px] text-[var(--studio-muted)]">{t('Notes on this post. They are never exported.')}</div>
      </div>
      <div className="p-3 space-y-2 border-b border-[var(--studio-border)]">
        <button type="button" data-testid="comments-panel-tool" aria-pressed={tool} onClick={() => setTool(!tool)} disabled={!post}
          className={`w-full h-7 text-xs rounded border inline-flex items-center justify-center gap-1.5 ${tool ? 'bg-[var(--qabas-ink)] text-white border-[var(--qabas-ink)]' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>
          <MessageSquarePlus className="h-3 w-3" /> {tool ? t('Click the post to add a note (Esc to stop)') : t('Add a comment (C)')}
        </button>
        <button type="button" data-testid="comments-hide" aria-pressed={hidden} onClick={() => setHidden(!hidden)}
          className="w-full h-7 text-xs rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center justify-center gap-1.5">
          {hidden ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />} {hidden ? t('Show pins') : t('Hide pins')}
        </button>
        <div role="group" aria-label={t('Comments')} className="flex gap-1">
          {TABS.map(({ id, label }) => <Pill key={id} on={tab === id} data-testid={`comments-tab-${id}`} onClick={() => setTab(id)}>{t(label)} ({count[id]})</Pill>)}
        </div>
      </div>
      <ScrollArea className="flex-1 min-h-0">
        {list.length === 0 && (
          <p className="p-3 text-[11px] text-[var(--studio-muted)]" data-testid="comments-empty">
            {tab === 'open' ? t('No open comments. Press C, then click the post to add one.') : t('No resolved comments.')}
          </p>
        )}
        <ul className="p-2 space-y-1.5" data-testid="comments-list">
          {list.map(({ c, n }) => (
            <li key={c.id}>
              <button type="button" data-testid="comment-row" data-comment-id={c.id} aria-pressed={openId === c.id} onClick={() => open(openId === c.id ? null : c.id)}
                className={`w-full text-start rounded-md border bg-white px-2.5 py-2 flex items-start gap-2 ${openId === c.id ? 'border-black' : 'border-[var(--studio-border)] hover:border-neutral-400'}`}>
                <span className={`shrink-0 min-w-[18px] h-[18px] px-1 rounded-full rounded-bl-none text-[10px] font-semibold inline-flex items-center justify-center ${c.resolved ? 'bg-neutral-300 text-neutral-600' : 'bg-[var(--qabas-ink)] text-white'}`}>{n}</span>
                <span className="min-w-0 flex-1">
                  <span dir="auto" className="block text-xs line-clamp-2 break-words">{c.text}</span>
                  <span className="block text-[10px] text-[var(--studio-muted)]">
                    {commentTime(c.at, lang)}{c.replies.length ? ` · ${t('{n} replies', { n: c.replies.length })}` : ''}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </ScrollArea>
    </div>
  );
};
