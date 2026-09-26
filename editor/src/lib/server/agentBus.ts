// Bridge between outside AI agents (MCP / HTTP) and the studio open in the browser.
// A command goes to the newest open studio tab over Server-Sent Events; the tab runs it on the live
// editor (same actions as clicking) and posts the result back.

type Cmd = { id: string; action: string; args: unknown };
type Result = { ok: boolean; [k: string]: unknown };
interface Bus { clients: ((c: Cmd) => void)[]; waiting: Map<string, (r: Result) => void> }

const g = globalThis as unknown as { __qabasAgentBus?: Bus };
export const bus: Bus = (g.__qabasAgentBus ??= { clients: [], waiting: new Map() });

export function sendToStudio(action: string, args: unknown, timeoutMs = 30000): Promise<Result> {
  const client = bus.clients[bus.clients.length - 1];
  if (!client) return Promise.resolve({ ok: false, error: 'The studio is not open in a browser. Run `npm run studio` and keep the tab open.' });
  const id = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const t = setTimeout(() => { bus.waiting.delete(id); resolve({ ok: false, error: `The studio did not answer within ${timeoutMs / 1000}s.` }); }, timeoutMs);
    bus.waiting.set(id, (r) => { clearTimeout(t); bus.waiting.delete(id); resolve(r); });
    client({ id, action, args });
  });
}
