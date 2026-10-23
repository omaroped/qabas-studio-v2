import { HOSTED } from '@/lib/hosted/mode';
import { account, instagramConfigured, publish } from '@/lib/server/instagram';
import { localRequestAllowed } from '@/lib/localHost';

export const dynamic = 'force-dynamic';

// GET  /api/instagram -> { configured, username? , error? }  (is Omar's own token in .env.local, and which account)
// POST /api/instagram { files: [export names], caption, altText?, confirm: true } -> { ok, permalink, mediaId, slides }
// Publishing is public and cannot be undone here, so only a person's click calls POST: the studio's Publish dialog
// and the Telegram bot's "Yes, publish" button. The AI chat and the MCP tools have no publish action.

/** Only the studio page itself (or a local script, which sends no Origin) may call this: a website open in the same
 *  browser must not be able to publish through localhost. JSON is required, which a foreign page cannot send without
 *  a CORS preflight this route never answers. The Host must be a local name too (DNS rebinding). */
function sameOrigin(req: Request): boolean {
  return localRequestAllowed(req.headers.get('host'), req.headers.get('origin'), req.headers.get('sec-fetch-site'));
}

export async function GET() {
  if (HOSTED) return Response.json({ configured: false, error: 'Publishing to Instagram needs the studio on your own computer.' });
  if (!instagramConfigured()) return Response.json({ configured: false });
  try { return Response.json({ configured: true, username: (await account()).username }); }
  catch (e) { console.error('instagram: account check failed', e); return Response.json({ configured: true, error: (e as Error).message }); }
}

export async function POST(req: Request) {
  if (HOSTED) return Response.json({ ok: false, error: 'Publishing to Instagram needs the studio on your own computer.' }, { status: 404 });
  if (!sameOrigin(req) || !(req.headers.get('content-type') ?? '').includes('application/json')) return Response.json({ ok: false, error: 'Not allowed.' }, { status: 403 });
  let body: { files?: unknown; caption?: unknown; altText?: unknown; confirm?: unknown };
  try { body = await req.json(); } catch { return Response.json({ ok: false, error: 'Invalid JSON.' }, { status: 400 }); }
  if (body.confirm !== true) return Response.json({ ok: false, error: 'Publishing needs confirm: true (a person said yes).' }, { status: 400 });
  const files = Array.isArray(body.files) ? body.files.filter((f): f is string => typeof f === 'string') : [];
  if (!files.length) return Response.json({ ok: false, error: 'Give files: the exported picture(s) to publish.' }, { status: 400 });
  const caption = typeof body.caption === 'string' ? body.caption.trim() : '';
  const altText = typeof body.altText === 'string' ? body.altText.trim().slice(0, 1000) : '';
  try { return Response.json({ ok: true, ...(await publish(files, caption, altText)) }); }
  catch (e) { console.error('instagram: publish failed', e); return Response.json({ ok: false, error: (e as Error).message }, { status: 502 }); }
}
