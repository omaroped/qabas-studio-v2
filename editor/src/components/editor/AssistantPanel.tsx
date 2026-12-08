'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useAssistant, sendToAssistant, stopAssistant, toolLabel, usesAgyStub } from '@/lib/editor/agent/assistant';
import { useAiSettings, configuredProvider, isLocalAgent, type LocalAgent } from '@/lib/ai/settings';
import { AiSettings } from './AiSettings';
import { Sparkles, X, Send, Square, RotateCcw, ShieldCheck, Plug } from 'lucide-react';
import { useT } from '@/lib/i18n';

type AgentStatus = { agent: LocalAgent; installed?: boolean; version?: string | null; allowed?: boolean; signedIn?: boolean; error?: string };

export const AssistantPanel: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const t = useT();
  const { open, setOpen, messages, busy, reset, draft: text, setDraft: setText } = useAssistant();
  const [checked, setStatus] = useState<AgentStatus | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [allowErr, setAllowErr] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const ai = configuredProvider(useAiSettings());
  const stub = usesAgyStub();
  const agent = stub ? 'agy' : isLocalAgent(ai.info.id) ? ai.info.id : null;
  const status = checked?.agent === agent ? checked : null;
  const ready = agent ? !!(status?.installed && (agent === 'agy' ? status.allowed : status.signedIn))
    : !!(ai.model && ai.baseUrl && (!ai.info.needsKey || ai.key));
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    if (!open || !agent) return;
    const request = new AbortController();
    fetch(`/api/assistant?agent=${agent}`, { signal: request.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error('Connection check failed.');
        return r.json();
      })
      .then((s) => { if (!request.signal.aborted) setStatus({ ...s, agent }); })
      .catch(() => { if (!request.signal.aborted) setStatus({ agent, error: 'Connection check failed.' }); });
    return () => request.abort();
  }, [open, agent, refresh]);
  useEffect(() => { list.current?.scrollTo({ top: list.current.scrollHeight }); }, [messages, open, showSettings]);
  if (!open) return null;

  const allow = async () => {
    const r = await fetch('/api/assistant/allow', { method: 'POST' }).then((x) => x.json()).catch((e) => ({ allowed: false, error: String(e) }));
    setAllowErr(r.error ?? null);
    setStatus((s) => s?.agent === 'agy' ? { ...s, allowed: !!r.allowed } : s);
  };
  const recheck = () => { setStatus(null); setRefresh((n) => n + 1); };
  const closeSetup = () => { setShowSettings(false); input.current?.focus(); };
  const submit = () => {
    if (busy || !text.trim()) return;
    if (!ready && !stub) { setShowSettings(true); return; }
    closeSetup();
    void sendToAssistant(text);
    setText('');
  };
  const last = messages[messages.length - 1];
  const connection = t(showSettings ? 'Back to chat' : ready ? 'Change connection' : 'Connect an agent');
  const engineName = agent ? agent === 'agy' ? 'Antigravity' : 'Claude Code' : ai.info.id === 'custom' ? t('Custom API') : ai.info.name;
  const engineDetail = agent ? status?.version : ai.model;
  const newChat = <button data-testid="assistant-new" aria-label={t('New chat')} title={t('New chat')} onClick={reset} disabled={busy} className="grid h-8 w-8 shrink-0 place-items-center rounded hover:bg-black/5 disabled:opacity-40"><RotateCcw className="h-4 w-4" /></button>;
  const localSetup = agent && (
    <div data-testid="assistant-agent-status" className="space-y-2 rounded-md border border-[var(--studio-border)] bg-white p-2.5">
      {!status && <p role="status">{t('Checking this computer…')}</p>}
      {status?.error && <p role="alert">{t(status.error)}</p>}
      {status?.installed === false && <p>{t('Install the agent on this computer first.')}{' '}
        <a className="underline" target="_blank" rel="noreferrer" href={agent === 'agy' ? 'https://antigravity.google/cli' : 'https://code.claude.com/docs/en/setup'}>{t('Installation guide')}</a></p>}
      {status?.installed && agent === 'claude-code' && !status.signedIn && <p>{t('Sign in from Terminal, then check again.')} <code dir="ltr" className="inline-block select-all">claude auth login</code></p>}
      {status?.installed && agent === 'agy' && <p>{t('For first-time sign-in, run this in Terminal.')} <code dir="ltr" className="inline-block select-all">agy</code></p>}
      {agent === 'agy' && status && status.allowed === false && (status.installed || stub) && (
        <div className="flex items-center justify-between gap-2">
          <span>{t('Let agy use the studio tools without asking each time (only these tools).')}</span>
          <button data-testid="assistant-allow" onClick={allow} className="shrink-0 h-8 px-2 rounded-md bg-[var(--qabas-ink)] text-white flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />{t('Allow')}</button>
        </div>
      )}
      {allowErr && agent === 'agy' && <p role="alert" className="text-rose-700">{allowErr}</p>}
      {ready && <p role="status" className="text-emerald-800">{t(agent === 'agy' ? 'Studio access allowed' : 'Signed in')}</p>}
      {status && <button data-testid="assistant-recheck" onClick={recheck} className="underline">{t('Check again')}</button>}
    </div>
  );

  return (
    <div id="studio-assistant" data-testid="assistant-panel" className="flex flex-1 min-h-0 min-w-0 flex-col overflow-hidden bg-[var(--studio-panel-bg)]">
      <header className="shrink-0 border-b border-[var(--studio-border)] px-4 pb-3 pt-2">
        {!mobile && <div className="flex min-h-9 items-center gap-2">
          <Sparkles aria-hidden="true" className="h-4 w-4 text-[var(--studio-focus)]" />
          <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{t('AI assistant')}</h2>
          {newChat}
          <button data-testid="assistant-close" aria-label={t('Close')} title={t('Close')} onClick={() => setOpen(false)} className="grid h-8 w-8 place-items-center rounded hover:bg-black/5"><X className="h-4 w-4" /></button>
        </div>}
        <div className="flex items-center gap-2">
          <span data-testid="assistant-engine" className="min-w-0 flex-1 truncate text-xs text-[var(--studio-muted)]" title={engineDetail || undefined}>{agent || ready ? engineName : t('Choose how to connect')}</span>
          <button data-testid="assistant-settings" disabled={busy} aria-expanded={showSettings} onClick={() => showSettings ? closeSetup() : setShowSettings(true)} className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-md border border-[var(--studio-border)] bg-white px-2 text-xs font-medium hover:border-[var(--studio-focus)] disabled:opacity-40"><Plug className="h-3.5 w-3.5 shrink-0" />{connection}</button>
          {mobile && newChat}
        </div>
      </header>

      {showSettings ? <AiSettings onDone={closeSetup} ready={ready} localSetup={localSetup} /> :
      <div ref={list} data-testid="assistant-messages" className="flex-1 min-h-0 overflow-y-auto studio-scroll px-3 py-3 space-y-2.5">
        {stub && status && !status.allowed && localSetup}
        {messages.length === 0 && (
          <div className="px-1 pt-3 text-xs leading-relaxed text-[var(--studio-muted)]">
            <div className="studio-assistant-hello" data-testid="assistant-hello">
              <img src="/logo.svg" alt="" />
              <div><strong>{t('Qabas')}</strong><span>{t('Describe an idea; Qabas designs it with Arabic text you can still edit.')}</span></div>
            </div>
            {t('Describe a design or ask for an edit to this post.')}
            <ul className="mt-3 space-y-2">
              {[t('Create a 10-slide Arabic carousel'), t('Make the background dark green and the text cream')].map((ex) => (
                <li key={ex}><button onClick={() => { setText(ex); input.current?.focus(); }} dir="auto" className="min-h-9 rounded-md border border-[var(--studio-border)] bg-white px-2.5 py-1.5 text-start text-black hover:border-[var(--studio-focus)]">{ex}</button></li>
              ))}
            </ul>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div data-role={m.role} className={`max-w-[88%] rounded-lg px-2.5 py-1.5 text-[12px] leading-relaxed whitespace-pre-wrap ${m.role === 'user' ? 'bg-[var(--qabas-ink)] text-white' : 'bg-black/[0.05] text-black'}`}>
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
      </div>}

      <div className="p-3 border-t border-[var(--studio-border)] flex items-end gap-2">
        <textarea
          ref={input} data-testid="assistant-input" dir="auto" rows={2} value={text}
          aria-label={t('Design request')}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
          placeholder={t(mobile ? 'Describe your design…' : 'Message the AI… (Enter to send)')}
          className="min-w-0 flex-1 resize-none rounded-md border border-[var(--studio-border)] bg-white px-2.5 py-2 text-sm outline-none focus:border-neutral-500"
        />
        {busy && last?.role === 'assistant'
          ? <button data-testid="assistant-stop" onClick={stopAssistant} title={t('Stop')} className="h-9 w-9 rounded-md bg-rose-600 text-white flex items-center justify-center"><Square className="h-3.5 w-3.5" /></button>
          : <button data-testid="assistant-send" onClick={submit} disabled={!text.trim()} title={t('Send')} className="h-9 w-9 rounded-md bg-[var(--qabas-ink)] text-white flex items-center justify-center disabled:opacity-30"><Send className="h-3.5 w-3.5 rtl:-scale-x-100" /></button>}
      </div>
    </div>
  );
};
