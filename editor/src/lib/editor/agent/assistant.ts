'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { activeProvider, isLocalAgent } from '../../ai/settings';
import { chat } from '../../ai/chat';

// Chat with the AI right inside the studio. Two engines:
//  - direct (default): the browser talks to the model the user chose with their own key (lib/ai/chat.ts)
//    and the model drives this tab through the studio tools — works on the web edition too;
//  - agy (local studio only): the Antigravity CLI on this computer, through the MCP tools (see /api/assistant).

interface Msg { role: 'user' | 'assistant'; text: string; tools: string[]; error?: string; meta?: string }
interface AssistantState {
  open: boolean; setOpen: (b: boolean) => void;
  conversationId: string | null;
  claudeConversationId: string | null;
  messages: Msg[];
  draft: string; setDraft: (draft: string) => void;
  busy: boolean;
  reset: () => void;
}
export const useAssistant = create<AssistantState>()(persist((set) => ({
  open: false, setOpen: (open) => set({ open }),
  conversationId: null, claudeConversationId: null, messages: [], draft: '', setDraft: (draft) => set({ draft }), busy: false,
  reset: () => set({ conversationId: null, claudeConversationId: null, messages: [], draft: '' }),
}), { name: 'qabas-assistant', partialize: (s) => ({ conversationId: s.conversationId, claudeConversationId: s.claudeConversationId, messages: s.messages.slice(-30) }) }));

const TOOL_LABEL: Record<string, string> = {
  studio_state: 'Reading the post…', studio_catalog: 'Looking at the options…', studio_do: 'Changing the post…',
  studio_batch: 'Changing the post…', studio_export: 'Exporting…',
  studio_compose_images: 'Designing the slides…',
};
export const toolLabel = (name: string) => { const k = Object.keys(TOOL_LABEL).find((x) => name.endsWith(x)); return k ? TOOL_LABEL[k] : name; };

/** The click test pins the agy engine with its bundled stand-in (window.__qabasAgyStub). */
export const usesAgyStub = () => typeof window !== 'undefined' && !!(window as unknown as { __qabasAgyStub?: boolean }).__qabasAgyStub;

let abort: AbortController | null = null;
export const stopAssistant = () => abort?.abort();

export async function sendToAssistant(text: string) {
  const S = useAssistant;
  if (S.getState().busy || !text.trim()) return;
  S.setState((s) => ({ busy: true, messages: [...s.messages, { role: 'user', text: text.trim(), tools: [] }, { role: 'assistant', text: '', tools: [] }] }));
  const patch = (fn: (m: Msg) => Msg) => S.setState((s) => ({ messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? fn(m) : m)) }));
  abort = new AbortController();
  const provider = activeProvider().info.id;
  const agent = usesAgyStub() ? 'agy' : isLocalAgent(provider) ? provider : null;
  if (!agent) {
    const history = S.getState().messages.slice(0, -2).filter((m) => m.text && !m.error).slice(-12).map((m) => ({ role: m.role, text: m.text }));
    const started = performance.now();
    try {
      const r = await chat(history, text.trim(), { signal: abort.signal, onTool: (name) => patch((m) => ({ ...m, tools: [...m.tools, name] })) });
      patch((m) => ({ ...m, text: r.text || '✓', meta: `${Math.round((performance.now() - started) / 1000)} s${r.tokens ? ` · ${r.tokens} tokens` : ''}` }));
    } catch (e) {
      patch((m) => ({ ...m, error: (e as Error).name === 'AbortError' ? 'Stopped.' : (e as Error).message }));
    } finally { abort = null; S.setState({ busy: false }); }
    return;
  }
  const sessionKey = agent === 'claude-code' ? 'claudeConversationId' : 'conversationId';
  try {
    const res = await fetch('/api/assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
      body: JSON.stringify({ message: text, agent, conversationId: S.getState()[sessionKey], stub: usesAgyStub(), page: (window as unknown as { __agentPage?: string }).__agentPage }),
    });
    if (!res.ok || !res.body) { const j = await res.json().catch(() => ({})); patch((m) => ({ ...m, error: j.error ?? `Error ${res.status}` })); return; }
    const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        const ev = JSON.parse(line);
        if (ev.type === 'init' && ev.conversationId) S.setState({ [sessionKey]: ev.conversationId });
        else if (ev.type === 'tool') patch((m) => ({ ...m, tools: [...m.tools, ev.name] }));
        else if (ev.type === 'delta') patch((m) => ({ ...m, text: m.text + ev.text }));
        else if (ev.type === 'result') {
          if (ev.conversationId) S.setState({ [sessionKey]: ev.conversationId });
          patch((m) => ({ ...m, text: ev.response || m.text, error: ev.error, meta: ev.seconds ? `${Math.round(ev.seconds)} s${ev.tokens ? ` · ${ev.tokens} tokens` : ''}` : undefined }));
        }
      }
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') patch((m) => ({ ...m, error: 'Stopped.' }));
    else patch((m) => ({ ...m, error: (e as Error).message }));
  } finally { abort = null; S.setState({ busy: false }); }
}

