'use client';

// The card that opens on a comment pin: the note and its replies with their times, a reply box, Resolve / Reopen
// and Delete. The same card, empty, is the box for a new note. It lives in the canvas's editor-only overlay and is
// scaled by --ui, so it keeps its on-screen size at any zoom.
import React, { useEffect, useRef, useState } from 'react';
import { Check, RotateCcw, Trash2, X } from 'lucide-react';
import { useT, useLang } from '@/lib/i18n';
import { commentTime } from '@/lib/editor/comments';
import type { PostComment } from '@/lib/editor/types';

const btn = 'h-6 px-2 text-[11px] rounded border border-[var(--studio-border)] hover:border-neutral-400 inline-flex items-center gap-1 disabled:opacity-40';

/** Where the card sits around its point: it opens away from the nearest canvas edges. */
export function CommentCard({ x, y, children, testId }: { x: number; y: number; children: React.ReactNode; testId: string }) {
  const lang = useLang((s) => s.lang);
  const right = x > 55, below = y < 60;
  return (
    <div className="absolute w-0 h-0" style={{ left: `${x}%`, top: `${y}%` }}>
      <div data-testid={testId} dir={lang === 'ar' ? 'rtl' : 'ltr'}
        className="absolute w-[260px] rounded-md border border-[var(--studio-border)] bg-[var(--studio-panel-bg)] text-neutral-900 shadow-lg p-2.5 space-y-2 pointer-events-auto cursor-auto select-text"
        style={{
          [right ? 'right' : 'left']: 0, [below ? 'top' : 'bottom']: 0,
          transform: `translate(${right ? '-14px' : '14px'}, ${below ? '10px' : '-10px'}) scale(var(--ui, 1))`,
          transformOrigin: `${right ? 'right' : 'left'} ${below ? 'top' : 'bottom'}`,
        }}
        onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

/** A text box: Enter sends, Shift+Enter is a new line, Esc closes. The text stays here until it is sent (no undo step per key). */
function NoteBox({ placeholder, send, onEscape, label, testId, autoFocus }: {
  placeholder: string; send: (text: string) => void; onEscape: () => void; label: string; testId: string; autoFocus?: boolean;
}) {
  const t = useT();
  const [text, setText] = useState('');
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (autoFocus) ref.current?.focus({ preventScroll: true }); }, [autoFocus]);
  const go = () => { if (text.trim()) { send(text); setText(''); } };
  return (
    <div className="space-y-1.5">
      <textarea ref={ref} dir="auto" rows={2} value={text} placeholder={placeholder} aria-label={placeholder} data-testid={testId}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onEscape(); }
          else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); }
        }}
        className="w-full resize-none rounded border border-[var(--studio-border)] bg-transparent px-2 py-1.5 text-xs leading-relaxed outline-none focus:border-neutral-400" />
      <div className="flex justify-end">
        <button type="button" data-testid={`${testId}-send`} disabled={!text.trim()} onClick={go}
          className="h-6 px-2.5 text-[11px] rounded bg-[var(--qabas-ink)] text-white disabled:opacity-40">{t(label)}</button>
      </div>
    </div>
  );
}

/** The box for a new note at a point on the post. */
export function CommentDraft({ x, y, onSend, onClose }: { x: number; y: number; onSend: (text: string) => void; onClose: () => void }) {
  const t = useT();
  return (
    <CommentCard x={x} y={y} testId="comment-draft">
      <NoteBox autoFocus testId="comment-input" placeholder={t('Write a note…')} label="Comment" send={onSend} onEscape={onClose} />
    </CommentCard>
  );
}

function Note({ text, at, testId }: { text: string; at: number; testId: string }) {
  const lang = useLang((s) => s.lang);
  return (
    <div data-testid={testId}>
      <p dir="auto" className="text-xs leading-relaxed whitespace-pre-wrap break-words">{text}</p>
      <p className="text-[10px] text-[var(--studio-muted)]">{commentTime(at, lang)}</p>
    </div>
  );
}

/** The open thread of comment `n`. */
export function CommentThreadCard({ c, n, x, y, onReply, onResolve, onDelete, onClose }: {
  c: PostComment; n: number; x: number; y: number;
  onReply: (text: string) => void; onResolve: (resolved: boolean) => void; onDelete: () => void; onClose: () => void;
}) {
  const t = useT();
  return (
    <CommentCard x={x} y={y} testId="comment-thread">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold">
          {t('Comment {n}', { n })}
          {c.resolved && <span data-testid="comment-resolved-badge" className="ms-1.5 font-normal text-[var(--studio-muted)]">· {t('Resolved')}</span>}
        </span>
        <button type="button" aria-label={t('Close')} title={t('Close')} data-testid="comment-close" onClick={onClose}
          className="h-5 w-5 inline-flex items-center justify-center rounded hover:bg-black/5"><X className="h-3 w-3" /></button>
      </div>
      <Note text={c.text} at={c.at} testId="comment-text" />
      {c.replies.length > 0 && (
        <div className="space-y-1.5 border-s-2 border-[var(--studio-border)] ps-2">
          {c.replies.map((r) => <Note key={r.id} text={r.text} at={r.at} testId="comment-reply" />)}
        </div>
      )}
      {!c.resolved && <NoteBox testId="comment-reply-input" placeholder={t('Reply…')} label="Reply" send={onReply} onEscape={onClose} />}
      <div className="flex items-center gap-1.5 pt-0.5">
        {c.resolved
          ? <button type="button" data-testid="comment-reopen" className={btn} onClick={() => onResolve(false)}><RotateCcw className="h-3 w-3" /> {t('Reopen')}</button>
          : <button type="button" data-testid="comment-resolve" className={btn} onClick={() => onResolve(true)}><Check className="h-3 w-3" /> {t('Resolve')}</button>}
        <button type="button" data-testid="comment-delete" className={`${btn} ms-auto hover:text-red-600`} onClick={onDelete}><Trash2 className="h-3 w-3" /> {t('Delete')}</button>
      </div>
    </CommentCard>
  );
}
