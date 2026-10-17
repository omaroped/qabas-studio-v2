import { NextResponse, type NextRequest } from 'next/server';

/** A local editor can launch tools and write files. Other websites must not drive its API. */
export function proxy(request: NextRequest) {
  const origin = request.headers.get('origin');
  const site = request.headers.get('sec-fetch-site');
  if (site === 'cross-site' || (origin && origin !== `${request.nextUrl.protocol}//${request.headers.get('host')}`)) {
    return NextResponse.json({ ok: false, error: 'Open the studio directly to use its local API.' }, { status: 403 });
  }
  return NextResponse.next(); // local CLI/MCP clients do not send browser Origin headers
}

export const config = { matcher: '/api/:path*' };
