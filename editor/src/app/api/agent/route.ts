import { NextResponse } from 'next/server';
import { sendToStudio, bus } from '@/lib/server/agentBus';
import { AGENT_ACTIONS } from '@/lib/editor/agent/agentActions';

export const dynamic = 'force-dynamic';

// GET  /api/agent                         -> what an agent can do (+ whether a studio tab is connected)
// POST /api/agent { action, args }         -> runs one action on the live studio
// POST /api/agent { commands: [{action, args}, ...] } -> runs them in order, instantly
export async function GET() {
  return NextResponse.json({ connected: bus.pages.length > 0, tabConnected: bus.pages.some((p) => !p.bot), botPages: bus.pages.filter((p) => p.bot).map((p) => p.page), actions: AGENT_ACTIONS });
}

export async function POST(req: Request) {
  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 }); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return NextResponse.json({ ok: false, error: 'Send a command object.' }, { status: 400 });
  const target = body.target === 'bot' ? 'bot' : 'tab', page = typeof body.page === 'string' ? body.page : undefined; // the Telegram bot names its own hidden page
  if (Array.isArray(body.commands)) {
    if (body.commands.length > 100 || body.commands.some((c: any) => !c || typeof c.action !== 'string' || c.action === 'batch' || !Object.hasOwn(AGENT_ACTIONS, c.action) || (c.args != null && (typeof c.args !== 'object' || Array.isArray(c.args))))) return NextResponse.json({ ok: false, error: 'Use at most 100 known actions with object arguments; nested batches are not supported.' }, { status: 400 });
    return NextResponse.json(await sendToStudio('batch', { commands: body.commands, preview: body.preview === true }, body.commands.some((c: any) => c.action === 'generate_image') ? 300000 : 60000, target, page));
  }
  if (typeof body.action !== 'string') return NextResponse.json({ ok: false, error: 'Send { action, args } or { commands: [...] }. GET /api/agent lists the actions.' }, { status: 400 });
  if (!Object.hasOwn(AGENT_ACTIONS, body.action) || (body.args != null && (typeof body.args !== 'object' || Array.isArray(body.args)))) return NextResponse.json({ ok: false, error: 'Unknown action or invalid arguments.' }, { status: 400 });
  return NextResponse.json(await sendToStudio(body.action, body.args ?? {}, body.action === 'export' ? 60000 : body.action === 'export_carousel' || body.action === 'generate_image' ? 240000 : body.action === 'make_series' ? 120000 : body.action === 'make_post' ? 60000 : 30000, target, page));
}
