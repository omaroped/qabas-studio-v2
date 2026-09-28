import { NextResponse } from 'next/server';
import { sendToStudio, bus } from '@/lib/server/agentBus';
import { AGENT_ACTIONS } from '@/lib/editor/agentActions';

export const dynamic = 'force-dynamic';

// GET  /api/agent                         -> what an agent can do (+ whether a studio tab is connected)
// POST /api/agent { action, args }         -> runs one action on the live studio
// POST /api/agent { commands: [{action, args}, ...] } -> runs them in order, instantly
export async function GET() {
  return NextResponse.json({ connected: bus.pages.length > 0, tabConnected: bus.pages.some((p) => !p.bot), botPages: bus.pages.filter((p) => p.bot).map((p) => p.page), actions: AGENT_ACTIONS });
}

export async function POST(req: Request) {
  const body = await req.json();
  const target = body.target === 'bot' ? 'bot' : 'tab', page = typeof body.page === 'string' ? body.page : undefined; // the Telegram bot names its own hidden page
  if (Array.isArray(body.commands)) return NextResponse.json(await sendToStudio('batch', { commands: body.commands }, 60000, target, page));
  if (typeof body.action !== 'string') return NextResponse.json({ ok: false, error: 'Send { action, args } or { commands: [...] }. GET /api/agent lists the actions.' }, { status: 400 });
  return NextResponse.json(await sendToStudio(body.action, body.args ?? {}, body.action === 'export' ? 60000 : 30000, target, page));
}
