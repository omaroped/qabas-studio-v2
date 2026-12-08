'use client';

import React, { useEffect, useMemo } from 'react';
import { useLang, useT } from '@/lib/i18n';
import { styleById } from '@/lib/styles/presets';
import { makePost } from '@/lib/editor/elements';
import { HOSTED } from '@/lib/hosted/mode';
import { StaticCanvas } from './StaticCanvas';
import './welcome.css';

// The three posts on the welcome page are real layouts drawn live, so the page always shows what the studio makes.
const SHOWCASE = ['cinematic-midnight', 'luxury-parchment', 'maroon-blush'];
const STEPS = ['Pick a layout', 'Write your words', 'Save the picture'];

/** The first page: who Qabas is, what it makes, and one button into the studio. The studio loads behind it. */
export const Welcome: React.FC<{ onEnter: (gallery: boolean) => void }> = ({ onEnter }) => {
  const t = useT();
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const ar = lang === 'ar';
  const posts = useMemo(() => SHOWCASE.map((id) => { const s = styleById(id); return makePost(s.id, s.palette, s.buildElements('feed'), 'feed', s.defaultTextureId); }), []);

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) onEnter(false); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onEnter]);

  return (
    <main className="qw" dir={ar ? 'rtl' : 'ltr'} lang={lang} data-testid="welcome">
      <span className="qw-corner qw-corner-a" aria-hidden="true" />
      <span className="qw-corner qw-corner-b" aria-hidden="true" />
      <button className="qw-lang" data-testid="welcome-lang" onClick={() => setLang(ar ? 'en' : 'ar')}>{ar ? 'English' : 'العربية'}</button>

      <section className="qw-say">
        <h1 className="qw-word" role="img" aria-label={ar ? 'قَبَس ستوديو' : 'Qabas Studio'} />
        <p className="qw-line">{t('A design studio for Arabic posts and carousels')}</p>
        <p className="qw-sub">{t('Start from a ready layout or describe your idea to the assistant. Then change the words, the font and the colours, and save the picture.')}</p>
        <ol className="qw-steps">
          {STEPS.map((s, i) => <li key={s}><b>{ar ? '١٢٣'[i] : i + 1}</b>{t(s)}</li>)}
        </ol>
        <div className="qw-go">
          <button className="qw-enter" data-testid="welcome-enter" autoFocus onClick={() => onEnter(false)}>{t('Enter the studio')}</button>
          <button className="qw-browse" data-testid="welcome-browse" onClick={() => onEnter(true)}>{t('Browse the layouts')}</button>
        </div>
        {HOSTED && <p className="qw-note">{t('No account needed. Your work is saved in this browser.')}</p>}
      </section>

      <section className="qw-show" aria-hidden="true">
        {posts.map((p, i) => <div key={p.id} className={`qw-card qw-card-${i}`}><StaticCanvas post={p} width={340} /></div>)}
      </section>
    </main>
  );
};
