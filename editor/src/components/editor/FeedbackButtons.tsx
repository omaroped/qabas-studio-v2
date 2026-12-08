'use client';

import { tr } from '@/lib/i18n';
import React, { useState } from 'react';
import { ThumbsUp, ThumbsDown } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { sendFeedback } from '@/lib/editor/prefs/taste';
import { toast } from '@/hooks/use-toast';

// 👍 / 👎 on the current post + an optional note. Saved in data/feedback.jsonl with the post's
// style, look and fonts, so AI agents can see what you like and what you don't. `inline`: inside a menu row, the note
// box opens on its own line under the buttons instead of floating.
export const FeedbackButtons: React.FC<{ inline?: boolean }> = ({ inline }) => {
  const post = useEditorStore((s) => s.currentPost());
  const [open, setOpen] = useState<null | 'like' | 'dislike'>(null);
  const [note, setNote] = useState('');
  if (!post) return null;
  const save = async () => {
    await sendFeedback(post, open!, note);
    toast({ title: open === 'like' ? tr('Noted: you like this one') : tr('Noted: you don’t like this one'), description: note || undefined });
    setOpen(null); setNote('');
  };
  const buttons = (
    <>
      <button data-testid="feedback-like" title={tr('I like this post')} onClick={() => setOpen(open === 'like' ? null : 'like')} className={`h-8 w-8 rounded-md flex items-center justify-center hover:bg-black/5 ${open === 'like' ? 'text-emerald-600' : 'text-[var(--studio-muted)]'}`}><ThumbsUp className="h-4 w-4" /></button>
      <button data-testid="feedback-dislike" title={tr("I don't like this post")} onClick={() => setOpen(open === 'dislike' ? null : 'dislike')} className={`h-8 w-8 rounded-md flex items-center justify-center hover:bg-black/5 ${open === 'dislike' ? 'text-rose-600' : 'text-[var(--studio-muted)]'}`}><ThumbsDown className="h-4 w-4" /></button>
    </>
  );
  const panel = open && (
        <div data-testid="feedback-panel" className={inline ? 'basis-full space-y-2 pt-1' : 'absolute end-0 top-10 z-50 w-72 rounded-lg border border-[var(--studio-border)] bg-white p-3 shadow-lg space-y-2'}>
          <div className="text-xs font-semibold">{open === 'like' ? tr('What do you like about it?') : tr('What don’t you like?')} <span className="font-normal text-[var(--studio-muted)]">{tr('(optional)')}</span></div>
          <textarea data-testid="feedback-note" autoFocus value={note} onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save(); } if (e.key === 'Escape') setOpen(null); }}
            placeholder={open === 'like' ? tr('e.g. the big bayt with lots of space') : tr('e.g. the footer font is too thin')} className="w-full h-16 text-xs rounded border border-[var(--studio-border)] p-2 outline-none focus:border-neutral-400" />
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-[var(--studio-muted)]">{tr('AI agents read this before they work.')}</span>
            <button data-testid="feedback-save" onClick={save} className="text-xs rounded bg-[var(--qabas-ink)] text-white px-2.5 py-1">{tr('Save')}</button>
          </div>
        </div>
  );
  if (inline) return <><div className="flex items-center">{buttons}</div>{panel}</>;
  return <div className="relative flex items-center">{buttons}{panel}</div>;
};
