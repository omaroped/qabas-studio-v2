'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { HOSTED } from '../hosted/mode';

// Which AI the studio chat talks to. The key is the user's own, kept only in this browser
// (localStorage) and sent only to the provider they chose — never to Qabas or anyone else.
export type LocalAgent = 'agy' | 'claude-code';
export type ProviderId = 'openrouter' | 'anthropic' | 'ollama' | 'custom' | LocalAgent;
export const isLocalAgent = (id: ProviderId): id is LocalAgent => id === 'agy' || id === 'claude-code';
interface ProviderInfo { id: ProviderId; name: string; baseUrl: string; needsKey: boolean; keyUrl?: string; note: string; defaultModel: string }

export const PROVIDERS: ProviderInfo[] = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', needsKey: true, keyUrl: 'https://openrouter.ai/keys', note: 'One key, many models — includes free ones.', defaultModel: '' },
  { id: 'anthropic', name: 'Claude (Anthropic)', baseUrl: 'https://api.anthropic.com/v1', needsKey: true, keyUrl: 'https://console.anthropic.com/settings/keys', note: 'Best at following design rules. Paid per use.', defaultModel: 'claude-sonnet-5-5' },
  { id: 'ollama', name: 'Ollama (this computer)', baseUrl: 'http://localhost:11434/v1', needsKey: false, note: 'Free and private. Start Ollama with OLLAMA_ORIGINS set to this site.', defaultModel: 'qwen3:8b' },
  { id: 'custom', name: 'Other (OpenAI-compatible)', baseUrl: '', needsKey: false, note: 'Any server that speaks the OpenAI chat API with tools.', defaultModel: '' },
  ...(HOSTED ? [] : [
    { id: 'agy' as const, name: 'Antigravity', baseUrl: '', needsKey: false, note: 'Uses the account signed in to Antigravity on this computer.', defaultModel: '' },
    { id: 'claude-code' as const, name: 'Claude Code', baseUrl: '', needsKey: false, note: 'Uses the account signed in to Claude Code on this computer.', defaultModel: '' },
  ]),
];
export const ANTHROPIC_MODELS = ['claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-opus-5-5'];

interface AiSettings {
  provider: ProviderId;
  keys: Partial<Record<ProviderId, string>>;
  models: Partial<Record<ProviderId, string>>;
  baseUrls: Partial<Record<ProviderId, string>>;
  set: (patch: Partial<Pick<AiSettings, 'provider'>> & { key?: string; model?: string; baseUrl?: string }) => void;
}

export const useAiSettings = create<AiSettings>()(persist((set) => ({
  provider: 'openrouter', keys: {}, models: {}, baseUrls: {},
  set: (patch) => set((s) => {
    const provider = patch.provider ?? s.provider;
    return {
      provider,
      keys: patch.key !== undefined ? { ...s.keys, [provider]: patch.key.trim() } : s.keys,
      models: patch.model !== undefined ? { ...s.models, [provider]: patch.model.trim() } : s.models,
      baseUrls: patch.baseUrl !== undefined ? { ...s.baseUrls, [provider]: patch.baseUrl.trim().replace(/\/+$/, '') } : s.baseUrls,
    };
  }),
}), { name: 'qabas-ai', partialize: ({ provider, keys, models, baseUrls }) => ({ provider, keys, models, baseUrls }) }));

export function activeProvider() {
  return configuredProvider(useAiSettings.getState());
}

export function configuredProvider(s: AiSettings) {
  const info = PROVIDERS.find((p) => p.id === s.provider) ?? PROVIDERS[0];
  return { info, key: s.keys[info.id] ?? '', model: s.models[info.id] || info.defaultModel, baseUrl: s.baseUrls[info.id] || info.baseUrl };
}

/** Free OpenRouter models that can call tools (the studio needs tools), best-known first. */
export async function openRouterFreeModels(): Promise<{ id: string; name: string }[]> {
  const res = await fetch('https://openrouter.ai/api/v1/models?supported_parameters=tools', { signal: AbortSignal.timeout(15000) });
  if (!res.ok) throw new Error(`OpenRouter model list: HTTP ${res.status}`);
  const { data } = (await res.json()) as { data: { id: string; name: string; pricing?: { prompt?: string; completion?: string }; context_length?: number }[] };
  return data.filter((m) => m.pricing?.prompt === '0' && m.pricing?.completion === '0')
    .sort((a, b) => (b.context_length ?? 0) - (a.context_length ?? 0))
    .map((m) => ({ id: m.id, name: m.name }));
}

/** A phone that just joined through the pairing link (/?paired=claude-code) uses the computer's agent: no key needed. */
export function adoptPairedAgent(): void {
  if (HOSTED || typeof window === 'undefined') return;
  const url = new URL(window.location.href), agent = url.searchParams.get('paired');
  if (agent !== 'claude-code' && agent !== 'agy') return;
  useAiSettings.getState().set({ provider: agent });
  url.searchParams.delete('paired');
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
}
