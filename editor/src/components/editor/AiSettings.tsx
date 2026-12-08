'use client';

import React, { useState } from 'react';
import { useAiSettings, PROVIDERS, ANTHROPIC_MODELS, configuredProvider, isLocalAgent, openRouterFreeModels, ProviderId } from '@/lib/ai/settings';
import { useT } from '@/lib/i18n';
import { KeyRound, ExternalLink, Loader2, Terminal } from 'lucide-react';
import { HOSTED } from '@/lib/hosted/mode';
import { isLocalHostname } from '@/lib/localHost';
import { PhonePairing } from './PhonePairing';

// Which AI the chat uses. The key stays in this browser and goes only to the provider chosen here.
export const AiSettings: React.FC<{ onDone: () => void; ready: boolean; localSetup?: React.ReactNode }> = ({ onDone, ready, localSetup }) => {
  const t = useT();
  const settings = useAiSettings();
  const { set } = settings;
  const { info, key, model, baseUrl } = configuredProvider(settings);
  const local = isLocalAgent(info.id);
  const agents = PROVIDERS.filter((p) => isLocalAgent(p.id));
  const apiProviders = PROVIDERS.filter((p) => !isLocalAgent(p.id));
  const [free, setFree] = useState<{ id: string; name: string }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const select = (provider: ProviderId) => { set({ provider }); setFree(null); setErr(null); };
  const [lastApi, setLastApi] = useState<ProviderId>(local ? 'openrouter' : info.id);
  const [lastAgent, setLastAgent] = useState<ProviderId>(local ? info.id : 'agy');
  const loadFree = async () => {
    setLoading(true); setErr(null);
    try { const list = await openRouterFreeModels(); if (useAiSettings.getState().provider !== 'openrouter') return; setFree(list); if (!useAiSettings.getState().models.openrouter && list[0]) set({ model: list[0].id }); }
    catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  };
  // pairing is offered on the computer only (a paired phone opens the studio under the private link's name)
  const onComputer = !HOSTED && typeof window !== 'undefined' && isLocalHostname(window.location.hostname);
  const field = 'w-full h-8 rounded-md border border-[var(--studio-border)] px-2 text-[12px] outline-none focus:border-neutral-500 bg-white';

  return (
    <div data-testid="ai-settings" className="flex-1 min-h-0 overflow-y-auto studio-scroll px-4 py-4 space-y-3 text-xs bg-neutral-50">
      {agents.length > 0 && <div className="grid grid-cols-2 gap-2">
        <button data-testid="ai-mode-local" aria-pressed={local} onClick={() => select(lastAgent)} className="flex items-center gap-2 min-h-10 rounded-md border px-2.5 text-start aria-pressed:border-neutral-700 aria-pressed:bg-white"><Terminal className="h-4 w-4 shrink-0" />{t('Local agent')}</button>
        <button data-testid="ai-mode-api" aria-pressed={!local} onClick={() => select(lastApi)} className="flex items-center gap-2 min-h-10 rounded-md border px-2.5 text-start aria-pressed:border-neutral-700 aria-pressed:bg-white"><KeyRound className="h-4 w-4 shrink-0" />{t('API connection')}</button>
      </div>}
      <label className="block space-y-1">
        <span className="font-medium">{t(local ? 'Local agent' : 'AI provider')}</span>
        <select data-testid="ai-provider" disabled={loading} value={info.id} onChange={(e) => { const id = e.target.value as ProviderId; (local ? setLastAgent : setLastApi)(id); select(id); }} className={field}>
          {(local ? agents : apiProviders).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="block text-[var(--studio-muted)]">{t(info.note)}</span>
      </label>

      {local ? localSetup : <>
        {(info.needsKey || info.id === 'custom') && (
          <label className="block space-y-1">
            <span className="font-medium flex items-center gap-1"><KeyRound className="h-3 w-3" />{t('Your API key')}{!info.needsKey && ` (${t('optional')})`}</span>
            <input data-testid="ai-key" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => set({ key: e.target.value })} placeholder={info.id === 'anthropic' ? 'sk-ant-…' : 'sk-…'} className={field} />
            {info.keyUrl && <a href={info.keyUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 underline">{t('Get a key')}<ExternalLink className="h-3 w-3" /></a>}
          </label>
        )}
        {(info.id === 'custom' || info.id === 'ollama') && (
          <label className="block space-y-1">
            <span className="font-medium">{t('Server address')}</span>
            <input data-testid="ai-base-url" value={baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://…/v1" className={field} dir="ltr" />
          </label>
        )}
        <label className="block space-y-1">
          <span className="font-medium">{t('Model')}</span>
          {info.id === 'anthropic' ? (
            <select data-testid="ai-model" value={model} onChange={(e) => set({ model: e.target.value })} className={field}>
              {ANTHROPIC_MODELS.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          ) : free?.length ? (
            <select data-testid="ai-model" value={model} onChange={(e) => set({ model: e.target.value })} className={field}>
              {!free.some((m) => m.id === model) && model && <option value={model}>{model}</option>}
              {free.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          ) : (
            <input data-testid="ai-model" value={model} onChange={(e) => set({ model: e.target.value })} placeholder={info.id === 'openrouter' ? 'provider/model:free' : t('model name')} className={field} dir="ltr" />
          )}
          {info.id === 'openrouter' && (
            <button data-testid="ai-free-models" onClick={loadFree} disabled={loading} className="inline-flex items-center gap-1 underline disabled:opacity-50">
              {loading && <Loader2 className="h-3 w-3 animate-spin" />}{t('Show free models that can use the studio tools')}
            </button>
          )}
          {err && <span className="block text-rose-700">{err}</span>}
        </label>
        <p className="text-[var(--studio-muted)] leading-snug">{t('Your key is saved only in this browser and is sent only to the provider above.')}</p>
      </>}
      {local && onComputer && <PhonePairing agent={info.id === 'agy' ? 'agy' : 'claude-code'} />}
      <button data-testid="ai-settings-done" disabled={!ready} onClick={onDone} className="min-h-9 px-3 rounded-md bg-[var(--qabas-ink)] text-white disabled:opacity-40">{t('Back to chat')}</button>
    </div>
  );
};
