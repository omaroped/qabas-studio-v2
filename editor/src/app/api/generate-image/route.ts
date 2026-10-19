import { generateImage, ASPECTS, Aspect } from '@/lib/server/agyImage';
import { HOSTED } from '@/lib/hosted/mode';

export const dynamic = 'force-dynamic';

// POST /api/generate-image { prompt, aspect? } -> { ok, url, fileName, seconds }
// Makes one picture with the Antigravity CLI on this computer (about a minute; uses Omar's Antigravity credits).
export async function POST(req: Request) {
  if (HOSTED) return Response.json({ ok: false, error: 'Making pictures needs the Antigravity CLI on your own computer.' }, { status: 404 });
  let body: { prompt?: unknown; aspect?: unknown; stub?: unknown };
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 }); }
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (prompt.length < 3 || prompt.length > 1000) return Response.json({ ok: false, error: 'Give prompt: what the picture shows (3–1000 characters).' }, { status: 400 });
  const aspect: Aspect = typeof body.aspect === 'string' && Object.hasOwn(ASPECTS, body.aspect) ? body.aspect as Aspect : 'portrait';
  try { return Response.json({ ok: true, ...(await generateImage(prompt, aspect, body.stub === true)) }); }
  catch (e) { console.error('generate-image failed', e); return Response.json({ ok: false, error: (e as Error).message }, { status: 502 }); }
}
