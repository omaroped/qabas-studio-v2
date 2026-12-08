'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore } from '@/lib/editor/store';
import { useAssistant } from '@/lib/editor/agent/assistant';
import { useLang, useT } from '@/lib/i18n';
import { isBot, loadTips, saveTips } from '@/lib/editor/ui/firstRun';
import './welcome.css';

type TipId = 'start' | 'text' | 'styles' | 'stuck' | 'export';
const TEXT: Record<TipId, string> = {
  start: 'Click any text on the canvas to change it. Double-click to type.',
  text: 'Font, size and colour for this text are in the Settings panel beside the canvas.',
  styles: 'Click any layout: the arrangement changes and your words stay.',
  stuck: 'Not sure where to start? Open the assistant and describe your idea in your own words.',
  export: 'Happy with it? The Export button at the top saves it as a picture.',
};
const GAP_MS = 25_000;   // never two tips close together
const SHOW_MS = 14_000;  // a tip leaves by itself
const STUCK_MS = 90_000; // this long without a change counts as "stuck"
const EXPORT_AFTER = 40; // changes before the export tip

/** Small one-line tips for a new user, one at a time, each shown once. "Stop tips" turns them off for good. */
export const Tips: React.FC = () => {
  const t = useT();
  const dir = useLang((s) => s.lang) === 'ar' ? 'rtl' : 'ltr';
  const [tip, setTip] = useState<TipId | null>(null);
  const tips = useRef(loadTips());
  const current = useRef<TipId | null>(null);
  const last = useRef(0);

  const show = useCallback((id: TipId) => {
    const s = tips.current;
    if (s.off || s.seen.includes(id) || current.current || Date.now() - last.current < GAP_MS) return;
    s.seen.push(id); saveTips(s);
    last.current = Date.now(); current.current = id; setTip(id);
  }, []);
  const hide = useCallback(() => { current.current = null; last.current = Date.now(); setTip(null); }, []);

  useEffect(() => {
    if (isBot() || tips.current.off) return;
    let edits = 0, posts = useEditorStore.getState().posts;
    const start = window.setTimeout(() => { if (!useEditorStore.getState().selectedElementId) show('start'); }, 5000);
    let idle = window.setTimeout(() => show('stuck'), STUCK_MS);
    const unsub = useEditorStore.subscribe((s) => {
      if (s.posts !== posts) {
        posts = s.posts; edits += 1;
        window.clearTimeout(idle); idle = window.setTimeout(() => show('stuck'), STUCK_MS);
        if (edits >= EXPORT_AFTER) show('export');
      }
      const el = s.selectedElementId ? s.currentPost()?.elements.find((e) => e.id === s.selectedElementId) : null;
      if (el && 'text' in el) show('text');
      if (s.leftDockOpen && s.leftDock === 'styles') show('styles');
    });
    return () => { window.clearTimeout(start); window.clearTimeout(idle); unsub(); };
  }, [show]);

  useEffect(() => {
    if (!tip) return;
    const timer = window.setTimeout(hide, SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [tip, hide]);

  if (!tip) return null;
  return (
    <div className="qt" dir={dir} role="status" data-testid="tip" data-tip={tip}>
      <span className="qt-dot" aria-hidden="true" />
      <span className="qt-text">{t(TEXT[tip])}</span>
      {tip === 'stuck'
        ? <button className="qt-ok" data-testid="tip-action" onClick={() => { useAssistant.getState().setOpen(true); hide(); }}>{t('Open the assistant')}</button>
        : <button className="qt-ok" data-testid="tip-ok" onClick={hide}>{t('Got it')}</button>}
      <button className="qt-off" data-testid="tip-off" onClick={() => { tips.current.off = true; saveTips(tips.current); hide(); }}>{t('Stop tips')}</button>
    </div>
  );
};
