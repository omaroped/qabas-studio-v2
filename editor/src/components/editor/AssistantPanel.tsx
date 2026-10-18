'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAssistant, sendToAssistant, stopAssistant, toolLabel, usesDirectAi } from '@/lib/editor/assistant';
import { useAiSettings, activeProvider } from '@/lib/ai/settings';
import { AiSettings } from './AiSettings';
import { Sparkles, X, Send, Square, RotateCcw, ShieldCheck, AlertTriangle, Settings2 } from 'lucide-react';
import { useT } from '@/lib/i18n';

// The AI chat panel (logic in lib/editor/assistant.ts).

export const AssistantPanel: React.FC = () => {
  const t = useT();
  const { open, setOpen, messages, busy, reset } = useAssistant();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<{ installed: boolean; version: string | null; allowed: boolean; settingsFile: string; rule: string } | null>(null);
  const [allowErr, setAllowErr] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  useAiSettings((s) => s.provider); // re-render when the provider changes
  const direct = usesDirectAi();
  const ai = activeProvider();
  const needsSetup = direct && ((ai.info.needsKey && !ai.key) || !ai.model || !ai.baseUrl);
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => { if (open && !direct) fetch('/api/assistant').then((r) => r.json()).then(setStatus).catch((e) => console.warn('Assistant status check failed', e)); }, [open, direct]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages, open]);
  if (!open) return null;

  const allow = async () => {
    const r = await fetch('/api/assistant/allow', { method: 'POST' }).then((x) => x.json()).catch((e) => ({ allowed: false, error: String(e) }));
    setAllowErr(r.error ?? null);
    setStatus((s) => (s ? { ...s, allowed: !!r.allowed } : s));
  };
  const submit = () => { const v = text; setText(''); sendToAssistant(v); };
  const last = messages[messages.length - 1];

  return (
    <div data-testid="assistant-panel" className="fixed bottom-4 end-4 z-50 w-[380px] max-w-[calc(100vw-32px)] h-[520px] max-h-[calc(100vh-90px)] flex flex-col rounded-xl border border-[var(--studio-border)] bg-white shadow-2xl">
      <div className="flex items-center gap-2 px-3 h-11 border-b border-[var(--studio-border)]">
        <Sparkles className="h-4 w-4" />
        <div className="flex-1 min-w-0">
          <div className="text-[12px] font-semibold">{t('AI assistant')}</div>
          <div data-testid="assistant-engine" className="text-[10px] text-[var(--studio-muted)] truncate">{direct ? `${ai.info.name}${ai.model ? ` · ${ai.model}` : ''}` : <>{t('Antigravity CLI on this computer')}{status?.version ? ` · ${status.version}` : ''}</>}</div>
        </div>
        <button data-testid="assistant-settings" title={t('AI settings')} onClick={() => setShowSettings((v) => !v)} className="p-1.5 rounded hover:bg-black/5"><Settings2 className="h-3.5 w-3.5" /></button>
        <button data-testid="assistant-new" title={t('New chat')} onClick={reset} disabled={busy} className="p-1.5 rounded hover:bg-black/5 disabled:opacity-40"><RotateCcw className="h-3.5 w-3.5" /></button>
        <button data-testid="assistant-close" title={t('Close')} onClick={() => setOpen(false)} className="p-1.5 rounded hover:bg-black/5"><X className="h-3.5 w-3.5" /></button>
      </div>

      {(showSettings || needsSetup) && <AiSettings onDone={() => setShowSettings(false)} />}

      {!direct && status && (!status.installed || !status.allowed) && (
        <div className="px-3 py-2 border-b border-[var(--studio-border)] bg-amber-50 text-[11px] leading-snug space-y-1.5">
          {!status.installed && (
            <div className="flex gap-1.5 text-amber-900"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>{t('The Antigravity CLI (agy) was not found. Install it, run “agy” once in a terminal to sign in, then open this panel again.')}</span></div>
          )}
          {!status.allowed && (
            <div className="flex items-center gap-2">
              <span className="flex-1 text-amber-900">{t('Let agy use the studio tools without asking each time (only these tools).')}</span>
              <button data-testid="assistant-allow" onClick={allow} className="shrink-0 h-7 px-2 rounded-md bg-black text-white flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />{t('Allow')}</button>
            </div>
          )}
          {allowErr && <div className="text-rose-700">{allowErr}</div>}
        </div>
      )}

      <div ref={list} data-testid="assistant-messages" className="flex-1 overflow-y-auto studio-scroll px-3 py-3 space-y-2.5">
        {messages.length === 0 && (
          <div className="text-[11px] text-[var(--studio-muted)] leading-relaxed">
            {t('Tell the AI what to change, in Arabic or English. For example:')}
            <ul className="mt-1.5 space-y-1">
              {[t('Make the background dark green and the text cream'), 'كبّر البيت قليلاً وضع خطاً مفضلاً', t('Hide tashkeel and export at 2×')].map((ex) => (
                <li key={ex}><button onClick={() => setText(ex)} dir="auto" className="text-start text-black/70 hover:text-black underline decoration-dotted">{ex}</button></li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div data-role={m.role} className={`max-w-[88%] rounded-lg px-2.5 py-1.5 text-[12px] leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'bg-black text-white' : 'bg-black/[0.05] text-black'}`}>
              {m.role === 'assistant' && m.tools.length > 0 && (
                <div className="text-[10px] text-[var(--studio-muted)] mb-0.5">{t(toolLabel(m.tools[m.tools.length - 1]))} {m.tools.length > 1 ? `(${m.tools.length})` : ''}</div>
              )}
              {m.text && <div dir="auto" data-testid={m.role === 'assistant' ? 'assistant-reply' : undefined}>{m.text}</div>}
              {m.role === 'assistant' && !m.text && !m.error && busy && i === messages.length - 1 && <div className="text-[var(--studio-muted)]">{t('Thinking…')}</div>}
              {m.error && <div className="text-rose-700 text-[11px]" dir="auto">{m.error}</div>}
              {m.meta && <div className="text-[9px] text-[var(--studio-muted)] mt-0.5">{m.meta}</div>}
            </div>
          </div>
        ))}
      </div>

      <div className="p-2 border-t border-[var(--studio-border)] flex items-end gap-2">
        <textarea
          data-testid="assistant-input" dir="auto" rows={2} value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder={t('Message the AI… (Enter to send)')}
          className="flex-1 resize-none rounded-md border border-[var(--studio-border)] px-2 py-1.5 text-[12px] outline-none focus:border-neutral-500"
        />
        {busy && last?.role === 'assistant'
          ? <button data-testid="assistant-stop" onClick={stopAssistant} title={t('Stop')} className="h-9 w-9 rounded-md bg-rose-600 text-white flex items-center justify-center"><Square className="h-3.5 w-3.5" /></button>
          : <button data-testid="assistant-send" onClick={submit} disabled={!text.trim()} title={t('Send')} className="h-9 w-9 rounded-md bg-black text-white flex items-center justify-center disabled:opacity-30"><Send className="h-3.5 w-3.5 rtl:-scale-x-100" /></button>}
      </div>
    </div>
  );
};
