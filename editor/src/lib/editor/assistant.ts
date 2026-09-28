'use client';

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Chat with the AI right inside the studio. Messages go to the Antigravity CLI (agy) on this computer,
// which changes the open post through the studio's MCP tools (see /api/assistant).

export interface Msg { role: 'user' | 'assistant'; text: string; tools: string[]; error?: string; meta?: string }
interface AssistantState {
  open: boolean; setOpen: (b: boolean) => void;
  conversationId: string | null;
  messages: Msg[];
  busy: boolean;
  reset: () => void;
}
export const useAssistant = create<AssistantState>()(persist((set) => ({
  open: false, setOpen: (open) => set({ open }),
  conversationId: null, messages: [], busy: false,
  reset: () => set({ conversationId: null, messages: [] }),
}), { name: 'qabas-assistant', partialize: (s) => ({ conversationId: s.conversationId, messages: s.messages.slice(-30) }) }));

export const TOOL_LABEL: Record<string, string> = {
  studio_state: 'Reading the post…', studio_catalog: 'Looking at the options…', studio_do: 'Changing the post…',
  studio_batch: 'Changing the post…', studio_export: 'Exporting…',
};
export const toolLabel = (name: string) => { const k = Object.keys(TOOL_LABEL).find((x) => name.endsWith(x)); return k ? TOOL_LABEL[k] : name; };

let abort: AbortController | null = null;
export const stopAssistant = () => abort?.abort();

export async function sendToAssistant(text: string) {
  const S = useAssistant;
  if (S.getState().busy || !text.trim()) return;
  S.setState((s) => ({ busy: true, messages: [...s.messages, { role: 'user', text: text.trim(), tools: [] }, { role: 'assistant', text: '', tools: [] }] }));
  const patch = (fn: (m: Msg) => Msg) => S.setState((s) => ({ messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? fn(m) : m)) }));
  abort = new AbortController();
  try {
    const res = await fetch('/api/assistant', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
      body: JSON.stringify({ message: text, conversationId: S.getState().conversationId, stub: !!(window as unknown as { __qabasAgyStub?: boolean }).__qabasAgyStub, page: (window as unknown as { __agentPage?: string }).__agentPage }), // the chat acts in THIS tab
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
        if (ev.type === 'init' && ev.conversationId) S.setState({ conversationId: ev.conversationId });
        else if (ev.type === 'tool') patch((m) => ({ ...m, tools: [...m.tools, ev.name] }));
        else if (ev.type === 'delta') patch((m) => ({ ...m, text: m.text + ev.text }));
        else if (ev.type === 'result') {
          if (ev.conversationId) S.setState({ conversationId: ev.conversationId });
          patch((m) => ({ ...m, text: ev.response || m.text, error: ev.error, meta: ev.seconds ? `${Math.round(ev.seconds)} s${ev.tokens ? ` · ${ev.tokens} tokens` : ''}` : undefined }));
        }
      }
    }
  } catch (e) {
    if ((e as Error).name === 'AbortError') patch((m) => ({ ...m, error: 'Stopped.' }));
    else patch((m) => ({ ...m, error: (e as Error).message }));
  } finally { abort = null; S.setState({ busy: false }); }
}

