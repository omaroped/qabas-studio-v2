import { NextResponse, type NextRequest } from 'next/server';
import { localRequestAllowed } from '@/lib/localHost';

/** A local editor can launch tools and write files. Other websites must not drive its API. */
export function proxy(request: NextRequest) {
  if (!localRequestAllowed(request.headers.get('host'), request.headers.get('origin'), request.headers.get('sec-fetch-site'))) {
    return NextResponse.json({ ok: false, error: 'Open the studio directly to use its local API.' }, { status: 403 });
  }
  return NextResponse.next(); // local CLI/MCP clients do not send browser Origin headers
}

export const config = { matcher: '/api/:path*' };
