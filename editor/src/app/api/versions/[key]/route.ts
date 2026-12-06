import { NextResponse } from 'next/server';
import { StorageError } from '@/lib/server/storage';
import { addVersion, readVersions, removeVersion } from '@/lib/server/versions';
import { versionMeta } from '@/lib/editor/persistence/versions';

export const dynamic = 'force-dynamic';

const fail = (error: unknown) => {
  const status = error instanceof StorageError ? error.status : error instanceof SyntaxError ? 400 : 500;
  if (status === 500) console.error('versions route', error);
  return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : 'Versions failed.' }, { status });
};

/** GET -> the list (name + time, newest first); GET ?id=<version> -> that one version in full. */
export async function GET(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await ctx.params;
    const all = readVersions(key), id = new URL(req.url).searchParams.get('id');
    if (id) {
      const v = all.find((x) => x.id === id);
      if (!v) throw new StorageError('That version no longer exists.', 404);
      return NextResponse.json({ ok: true, version: v });
    }
    return NextResponse.json({ ok: true, versions: all.map(versionMeta).reverse() });
  } catch (e) { return fail(e); }
}

export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await ctx.params;
    const v = addVersion(key, await req.json());
    return NextResponse.json({ ok: true, version: versionMeta(v) });
  } catch (e) { return fail(e); }
}

export async function DELETE(req: Request, ctx: { params: Promise<{ key: string }> }) {
  try {
    const { key } = await ctx.params;
    removeVersion(key, new URL(req.url).searchParams.get('id') || '');
    return NextResponse.json({ ok: true });
  } catch (e) { return fail(e); }
}
