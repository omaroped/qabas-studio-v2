'use client';

import React, { useState } from 'react';
import { useAiSettings, PROVIDERS, ANTHROPIC_MODELS, activeProvider, openRouterFreeModels, ProviderId } from '@/lib/ai/settings';
import { useT } from '@/lib/i18n';
import { KeyRound, ExternalLink, Loader2 } from 'lucide-react';

// Which AI the chat uses. The key stays in this browser and goes only to the provider chosen here.
export const AiSettings: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const t = useT();
  const { provider, set } = useAiSettings();
  const { info, key, model, baseUrl } = activeProvider();
  const [free, setFree] = useState<{ id: string; name: string }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const loadFree = async () => {
    setLoading(true); setErr(null);
    try { const list = await openRouterFreeModels(); setFree(list); if (!model && list[0]) set({ model: list[0].id }); }
    catch (e) { setErr((e as Error).message); }
    finally { setLoading(false); }
  };
  const field = 'w-full h-8 rounded-md border border-[var(--studio-border)] px-2 text-[12px] outline-none focus:border-neutral-500 bg-white';

  return (
    <div data-testid="ai-settings" className="px-3 py-3 border-b border-[var(--studio-border)] space-y-2.5 text-[11px] bg-neutral-50">
      <label className="block space-y-1">
        <span className="font-medium">{t('AI provider')}</span>
        <select data-testid="ai-provider" value={provider} onChange={(e) => { set({ provider: e.target.value as ProviderId }); setFree(null); setErr(null); }} className={field}>
          {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        <span className="block text-[var(--studio-muted)]">{t(info.note)}</span>
      </label>

      {info.id !== 'agy' && <>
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
      <button data-testid="ai-settings-done" onClick={onDone} className="h-7 px-3 rounded-md bg-black text-white">{t('Done')}</button>
    </div>
  );
};
