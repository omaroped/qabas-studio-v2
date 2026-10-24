// Bridge between outside AI agents (MCP / HTTP) and the studio open in the browser.
// Every open studio page registers with its own id (Server-Sent Events). A command goes to:
//   - the page named in the command (the Telegram bot names its own hidden page), else
//   - the studio tab you last clicked into (it reports focus), else the newest tab, else a bot page.
// The page runs the command on its live editor (same actions as clicking) and posts the result back.
// So a hidden bot page or a background tab that reconnects never takes over the tab you are working in.

type Cmd = { id: string; action: string; args: unknown };
type Result = { ok: boolean; [k: string]: unknown };
export interface Client { send: (c: Cmd) => void; page: string; bot: boolean; since: number }
interface Bus { pages: Client[]; focused: string | null; waiting: Map<string, (r: Result) => void> }

const g = globalThis as unknown as { __qabasAgentBus2?: Bus };
export const bus: Bus = (g.__qabasAgentBus2 ??= { pages: [], focused: null, waiting: new Map() });

// A page that reconnects (reload, network blip) registers again under the same id: the older, dead connection is dropped,
// otherwise commands named for that page could go to the dead one and time out.
export function addPage(c: Client) { bus.pages = bus.pages.filter((p) => p.page !== c.page); bus.pages.push(c); }
export function removePage(send: Client['send']) { bus.pages = bus.pages.filter((p) => p.send !== send); }
export function setFocused(page: string) { if (bus.pages.some((p) => p.page === page && !p.bot)) bus.focused = page; }

function pick(page?: string, target: 'bot' | 'tab' = 'tab'): Client | undefined {
  if (page) return bus.pages.find((p) => p.page === page);
  const tabs = bus.pages.filter((p) => !p.bot), bots = bus.pages.filter((p) => p.bot);
  const newest = (l: Client[]) => [...l].sort((a, b) => b.since - a.since)[0];
  if (target === 'bot') return newest(bots) ?? newest(tabs);
  return tabs.find((p) => p.page === bus.focused) ?? newest(tabs) ?? newest(bots);
}

export function sendToStudio(action: string, args: unknown, timeoutMs = 30000, target: 'bot' | 'tab' = 'tab', page?: string): Promise<Result> {
  const client = pick(page, target);
  if (!client) return Promise.resolve({ ok: false, error: page ? `The studio page ${page} is closed.` : 'The studio is not open in a browser. Run `npm run studio` and keep the tab open.' });
  const id = Math.random().toString(36).slice(2);
  return new Promise((resolve) => {
    const t = setTimeout(() => { bus.waiting.delete(id); resolve({ ok: false, error: `The studio did not answer within ${timeoutMs / 1000}s.` }); }, timeoutMs);
    bus.waiting.set(id, (r) => { clearTimeout(t); bus.waiting.delete(id); resolve(r); });
    try { client.send({ id, action, args }); }
    catch { clearTimeout(t); bus.waiting.delete(id); removePage(client.send); resolve(page ? { ok: false, error: `The studio page ${page} is closed.` } : sendToStudio(action, args, timeoutMs, target)); }
  });
}
