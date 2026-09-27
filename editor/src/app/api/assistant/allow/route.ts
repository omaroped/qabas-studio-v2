import { allowTools, toolsAllowed } from '@/lib/server/agy';

export const dynamic = 'force-dynamic';

// "Allow studio tools" button: lets agy use the qabas-studio MCP tools (only those) without asking.
export async function POST() {
  try { allowTools(); return Response.json({ allowed: toolsAllowed() }); }
  catch (e) { return Response.json({ allowed: false, error: `Could not update the Antigravity settings file: ${(e as Error).message}` }, { status: 500 }); }
}
