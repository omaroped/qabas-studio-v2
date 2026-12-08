import { NextResponse, type NextRequest } from 'next/server';
import { isLocalHostHeader, localRequestAllowed } from '@/lib/localHost';
import { isPairHost, pairState, PAIR_COOKIE, redeemPairCode, validPairSession } from '@/lib/server/pairGate';

const PRIVATE = 'This studio is private. Scan the pairing code on the computer to open it.\nهذا الاستوديو خاص. امسح رمز الربط على الحاسوب لفتحه.';
const USED = 'This pairing code was already used or has expired. Show a new code on the computer.\nاستُخدم رمز الربط هذا أو انتهت صلاحيته. اعرض رمزًا جديدًا على الحاسوب.';
// every answer through the private link says it comes from the studio (the link check in pairing.ts looks for it)
const STUDIO = { 'X-Qabas-Studio': '1', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
const refuse = (text: string) => new NextResponse(text, { status: 403, headers: { ...STUDIO, 'Content-Type': 'text/plain; charset=utf-8' } });

/** A local editor can launch tools and write files. Other websites must not drive its API, and nobody but Omar's
 *  paired phone may use it through the private phone link (see src/lib/server/pairing.ts). */
export function proxy(request: NextRequest) {
  const host = request.headers.get('host'), path = request.nextUrl.pathname;
  if (isLocalHostHeader(host)) {
    if (path.startsWith('/api/') && !localRequestAllowed(host, request.headers.get('origin'), request.headers.get('sec-fetch-site'))) {
      return NextResponse.json({ ok: false, error: 'Open the studio directly to use its local API.' }, { status: 403 });
    }
    return NextResponse.next(); // local CLI/MCP clients do not send browser Origin headers
  }
  if (!isPairHost(host)) return path.startsWith('/api/') ? NextResponse.json({ ok: false, error: 'Open the studio directly to use its local API.' }, { status: 403, headers: STUDIO }) : refuse(PRIVATE);

  const origin = pairState().origin!;
  if (path === '/pair') {
    const session = redeemPairCode(request.nextUrl.searchParams.get('c'));
    if (!session) return refuse(USED);
    const res = NextResponse.redirect(new URL(`/?paired=${pairState().agent}`, origin), { headers: STUDIO });
    res.cookies.set(PAIR_COOKIE, session, { httpOnly: true, sameSite: 'lax', secure: origin.startsWith('https:'), path: '/' });
    return res;
  }
  if (!validPairSession(request.cookies.get(PAIR_COOKIE)?.value)) return refuse(PRIVATE);
  if (path.startsWith('/api/')) {
    const from = request.headers.get('origin');
    if (request.headers.get('sec-fetch-site') === 'cross-site' || (from && from !== origin)) return NextResponse.json({ ok: false, error: 'Only the studio page may use its API.' }, { status: 403, headers: STUDIO });
  }
  return NextResponse.next();
}

export const config = { matcher: '/:path*' };
