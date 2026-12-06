import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from '@/lib/server/config';
import { jsonObject, bad } from '../_body';
import { validateComponentList } from '@/lib/editor/persistence/validate';

export const dynamic = 'force-dynamic';

// data/components.json: the studio's components ({ components: [...] }), shared by every post (lib/editor/components.ts).
const file = () => path.join(ensureDir(loadConfig().dataDir), 'components.json');

export async function GET() {
  try { return NextResponse.json(JSON.parse(fs.readFileSync(file(), 'utf8'))); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return NextResponse.json({ components: [] });
    // answering "none" for a broken file would let the next save erase every component
    console.error('Could not read components.json.', e);
    return NextResponse.json({ ok: false, error: 'components.json could not be read. Your file has not been changed.' }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  try { validateComponentList(body); } catch (e) { return bad((e as Error).message); }
  const list = { components: body.components };
  const tmp = `${file()}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2));
  fs.renameSync(tmp, file()); // atomic: a crash mid-write never leaves a broken components.json
  return NextResponse.json({ ok: true, count: list.components.length });
}
