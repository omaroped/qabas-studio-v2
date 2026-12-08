'use client';

// Comment pins over the post (lib/editor/comments.ts). It lives in the canvas's editor-only overlay, so the PNG
// export drops it, and nothing here has data-el-id, so QA never sees it. With the comment tool on, a click on the
// post opens the box for a new note there; a click on a pin opens its thread.
import React, { useEffect } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { useT } from '@/lib/i18n';
import { useComments, visibleComments, commentPoint, makeComment, addComment, replyTo, setResolved, deleteComment } from '@/lib/editor/comments';
import { CommentDraft, CommentThreadCard } from './CommentThread';

export function CommentLayer({ canvasW, canvasH }: { canvasW: number; canvasH: number }) {
  const t = useT();
  const post = useEditorStore((s) => s.currentPost());
  const editComments = useEditorStore((s) => s.editComments);
  const { tool, hidden, openId, draft, startDraft, open } = useComments();
  const postId = post?.id;
  useEffect(() => { useComments.getState().open(null); }, [postId]); // another post: its own pins, nothing left open
  if (!post) return null;
  const shown = visibleComments(post);
  const opened = shown.find(({ c }) => c.id === openId);

  const onCatch = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    startDraft(((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100);
  };
  const send = (text: string) => {
    if (!draft) return;
    const c = makeComment(post, text, draft.x, draft.y, canvasW, canvasH);
    if (c && editComments((p) => addComment(p, c))) open(c.id);
  };

  return (
    <div data-comments data-testid="comment-layer" className="absolute inset-0 pointer-events-none">
      {tool && <div data-testid="comment-catcher" className="absolute inset-0 pointer-events-auto cursor-crosshair" onPointerDown={onCatch} />}
      {!hidden && shown.map(({ c, n }) => {
        const p = commentPoint(post, c), on = c.id === openId;
        return (
          <div key={c.id} className="absolute w-0 h-0" style={{ left: `${p.x}%`, top: `${p.y}%` }}>
            <button type="button" data-testid="comment-pin" data-comment-id={c.id} data-resolved={c.resolved ? 'true' : undefined}
              aria-label={t('Comment {n}', { n })} title={c.text}
              onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); open(on ? null : c.id); }}
              className={`absolute bottom-0 left-0 min-w-[22px] h-[22px] px-1.5 rounded-full rounded-bl-none text-[11px] font-semibold leading-none inline-flex items-center justify-center pointer-events-auto shadow-md border-2 border-white
                ${c.resolved ? 'bg-neutral-300 text-neutral-600' : 'bg-[var(--qabas-ink)] text-white'} ${on ? 'ring-2 ring-amber-400' : ''}`}
              style={{ transform: 'scale(var(--ui, 1))', transformOrigin: 'left bottom' }}>
              {n}
            </button>
          </div>
        );
      })}
      {draft && <CommentDraft x={draft.x} y={draft.y} onSend={send} onClose={() => open(null)} />}
      {!hidden && opened && (() => {
        const p = commentPoint(post, opened.c), id = opened.c.id;
        return (
          <CommentThreadCard c={opened.c} n={opened.n} x={p.x} y={p.y} onClose={() => open(null)}
            onReply={(text) => editComments((q) => replyTo(q, id, text))}
            onResolve={(r) => editComments((q) => setResolved(q, id, r))}
            onDelete={() => { if (editComments((q) => deleteComment(q, id))) open(null); }} />
        );
      })()}
    </div>
  );
}
