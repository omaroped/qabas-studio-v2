import { isLocalHostHeader } from '@/lib/localHost';
import { pairInfo, startPairing, stopPairing } from '@/lib/server/pairing';

export const dynamic = 'force-dynamic';

// Share the studio with Omar's phone (see src/lib/server/pairing.ts). Only the computer itself may start, read or stop
// sharing — a paired phone reaches the other APIs through the private link, but never this one.
// GET    -> { active, joinUrl: null, expires, phones, agent }
// POST   { agent: 'claude-code' | 'agy' } -> opens the link if needed, returns a new one-time join link (joinUrl)
// DELETE -> closes the link and signs every phone out
const onlyHere = (req: Request) => (isLocalHostHeader(req.headers.get('host')) ? null
  : Response.json({ error: 'Pairing is managed on the computer.' }, { status: 403 }));

export async function GET(req: Request) {
  return onlyHere(req) ?? Response.json(pairInfo());
}

export async function POST(req: Request) {
  const refused = onlyHere(req);
  if (refused) return refused;
  let body: { agent?: unknown } = {};
  try { body = await req.json(); } catch (e) { console.warn('pair: no JSON body, using Claude Code', e); }
  const agent = body?.agent === 'agy' ? 'agy' : 'claude-code';
  try { return Response.json(await startPairing(new URL(req.url).port || '8765', agent)); }
  catch (e) { console.error('pair: could not open the phone link', e); return Response.json({ error: (e as Error).message }, { status: 502 }); }
}

export async function DELETE(req: Request) {
  return onlyHere(req) ?? Response.json(stopPairing());
}
