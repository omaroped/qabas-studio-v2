// Bridge between outside AI agents (MCP / HTTP) and the studio open in the browser.
// A command goes to the newest open studio tab over Server-Sent Events; the tab runs it on the live
// editor (same actions as clicking) and posts the result back.

type Cmd = { id: string; action: string; args: unknown };
type Result = { ok: boolean; [k: string]: unknown };
interface Bus { clients: ((c: Cmd) => void)[]; waiting: Map<string, (r: Result) => void>; acks: Map<string, () => void> }

const g = globalThis as unknown as { __qabasAgentBus?: Bus };
export const bus: Bus = (g.__qabasAgentBus ??= { clients: [], waiting: new Map(), acks: new Map() });
bus.acks ??= new Map(); // bus created by an older version of this file (dev server hot reload)

// A tab confirms each command at once (ack). If the newest tab does not confirm within ACK_MS and another tab
// exists, the command goes to the next tab and the silent one moves to the back of the line (a tab left in the
// background can be frozen by the browser; a busy tab is never dropped). With a single tab we simply wait for it.
const ACK_MS = 3000;

export async function sendToStudio(action: string, args: unknown, timeoutMs = 30000): Promise<Result> {
  const tried = new Set<(c: Cmd) => void>();
  for (;;) {
    const client = [...bus.clients].reverse().find((c) => !tried.has(c));
    if (!client) break;
    tried.add(client);
    const id = Math.random().toString(36).slice(2);
    let confirm!: (b: boolean) => void;
    const acked = new Promise<boolean>((res) => (confirm = res));
    bus.acks.set(id, () => { bus.acks.delete(id); confirm(true); });
    const done = new Promise<Result>((resolve) => {
      const t = setTimeout(() => { bus.waiting.delete(id); resolve({ ok: false, error: `The studio did not answer within ${timeoutMs / 1000}s.` }); }, timeoutMs);
      bus.waiting.set(id, (r) => { clearTimeout(t); bus.waiting.delete(id); resolve(r); });
    }).finally(() => bus.acks.delete(id));
    client({ id, action, args });
    const others = bus.clients.some((c) => !tried.has(c));
    if (!others) return done; // the only tab: wait for it, however busy it is
    if (await Promise.race([acked, new Promise<boolean>((r) => setTimeout(() => r(false), ACK_MS))])) return done;
    bus.acks.delete(id); bus.waiting.delete(id); // a late "got it" from this tab now gets "too late": it will not run the command
    bus.clients = [client, ...bus.clients.filter((c) => c !== client)]; // silent: back of the line
    console.warn(`[agent] a studio tab did not confirm "${action}" within ${ACK_MS / 1000}s — trying the next tab.`);
  }
  return { ok: false, error: 'The studio is not open in a browser. Run `npm run studio` and keep the tab open.' };
}
