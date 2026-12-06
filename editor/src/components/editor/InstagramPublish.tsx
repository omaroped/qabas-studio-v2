'use client';

import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Camera } from 'lucide-react';
import { useEditorStore } from '@/lib/editor/store';
import { exportCurrentPost, exportCarousel } from '@/lib/editor/export/renderPng';
import { useT } from '@/lib/i18n';

// Publish the open post (or the whole carousel it belongs to) to Omar's Instagram, in two clicks: "Publish…" then
// "Yes, publish now to @account". It exports first, with the same quality check as Export PNG (no "anyway" here),
// then /api/instagram sends the pictures through Meta's official API. See docs/instagram-setup.md.

type Status = { configured: boolean; username?: string; error?: string } | null;
type Phase = 'idle' | 'confirm' | 'working' | 'done' | 'failed';

export const InstagramPublish: React.FC = () => {
  const t = useT();
  const post = useEditorStore((s) => s.currentPost());
  const [status, setStatus] = useState<Status>(null);
  const [caption, setCaption] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [message, setMessage] = useState('');
  const [link, setLink] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch('/api/instagram').then((r) => r.json()).then((s) => { if (live) setStatus(s); })
      .catch((e) => { console.error('Instagram status check failed', e); if (live) setStatus({ configured: false, error: (e as Error).message }); });
    return () => { live = false; };
  }, []);

  if (!post || !status) return null;
  const isSet = !!post.carousel;
  const account = status.username ? `@${status.username}` : t('your account');

  const run = async () => {
    setPhase('working'); setMessage(t('Exporting…')); setLink(null);
    try {
      let files: string[];
      if (post.carousel) {
        const r = await exportCarousel(post.carousel.id);
        if (!r.ok) { setPhase('failed'); setMessage(t('Slide {n} has problems (shown above). Fix them, then publish.', { n: r.slide })); return; }
        files = r.files.map((f) => `${r.folder}/${f}`);
      } else {
        const r = await exportCurrentPost();
        if (!r.ok) { setPhase('failed'); setMessage(t('The quality check found problems (shown above). Fix them, then publish.')); return; }
        files = [r.fileName];
      }
      setMessage(t('Publishing to Instagram… (about a minute)'));
      const res = await fetch('/api/instagram', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ files, caption, confirm: true }) });
      const out = await res.json().catch((e) => { console.error('Instagram reply was not JSON', e); return { ok: false, error: `HTTP ${res.status}` }; });
      if (!out.ok) { setPhase('failed'); setMessage(out.error || t('Publishing failed.')); return; }
      setPhase('done'); setLink(out.permalink ?? null); setMessage(t('Published to {a}.', { a: account }));
    } catch (e) {
      console.error('Instagram publish failed', e);
      setPhase('failed'); setMessage((e as Error).message);
    }
  };

  return (
    <div data-testid="instagram-publish" className="bg-white rounded-md border border-[var(--studio-border)] p-3 space-y-2">
      <div className="text-[10px] uppercase tracking-[0.15em] text-[var(--studio-muted)]">Instagram{status.username ? ` · @${status.username}` : ''}</div>
      {!status.configured ? (
        <p data-testid="instagram-not-connected" className="text-[10px] text-[var(--studio-muted)] leading-relaxed">
          {status.error || t('Not connected yet. Follow docs/instagram-setup.md to add your own token; then restart the studio.')}
        </p>
      ) : (
        <>
          {status.error && <p className="text-[11px] text-red-700">{status.error}</p>}
          <textarea data-testid="instagram-caption" dir="auto" value={caption} onChange={(e) => setCaption(e.target.value)} disabled={phase === 'working'}
            placeholder={t('Caption (optional)')} rows={3} maxLength={2200}
            className="w-full text-xs rounded border border-[var(--studio-border)] p-2 resize-y" />
          {phase !== 'confirm' && (
            <Button data-testid="instagram-publish-btn" variant="outline" onClick={() => setPhase('confirm')} disabled={phase === 'working'} className="w-full h-8 text-xs" size="sm">
              <Camera aria-hidden="true" className="h-3.5 w-3.5 me-1.5" /> {isSet ? t('Publish the carousel…') : t('Publish to Instagram…')}
            </Button>
          )}
          {phase === 'confirm' && (
            <div className="space-y-1.5">
              <p className="text-[11px]">{t('This posts publicly on {a} right now. You can only delete it in the Instagram app.', { a: account })}</p>
              <div className="flex gap-2">
                <Button data-testid="instagram-confirm" onClick={run} className="flex-1 h-8 text-xs" size="sm">{t('Yes, publish now')}</Button>
                <Button data-testid="instagram-cancel" variant="outline" onClick={() => setPhase('idle')} className="h-8 text-xs" size="sm">{t('Cancel')}</Button>
              </div>
            </div>
          )}
          {message && (
            <p data-testid="instagram-message" className={`text-[11px] ${phase === 'failed' ? 'text-red-700' : phase === 'done' ? 'text-emerald-700' : 'text-[var(--studio-muted)]'}`}>
              {message}{link && <> <a data-testid="instagram-link" href={link} target="_blank" rel="noreferrer" className="underline">{t('Open it')}</a></>}
            </p>
          )}
        </>
      )}
    </div>
  );
};
