import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { exportsDir } from '@/lib/server/storage';
import { ensureDir } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

// POST { folder, fileName, dataUrl } -> writes one carousel slide as data/exports/<folder>/<NN>.png
export async function POST(req: Request) {
  try {
    const { folder, fileName, dataUrl } = await req.json();
    if (typeof folder !== 'string' || !/^[\p{L}\p{N}_@.-]{1,160}$/u.test(folder) || folder.startsWith('.')) return NextResponse.json({ ok: false, error: 'Invalid folder name.' }, { status: 400 });
    if (typeof fileName !== 'string' || !/^\d{2,3}\.png$/.test(fileName)) return NextResponse.json({ ok: false, error: 'The slide file must be named like 01.png.' }, { status: 400 });
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return NextResponse.json({ ok: false, error: 'Provide a PNG image.' }, { status: 400 });
    const buffer = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    if (buffer.length < 24 || !buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return NextResponse.json({ ok: false, error: 'Invalid PNG image.' }, { status: 400 });
    const dir = ensureDir(path.join(exportsDir(), folder));
    const file = path.join(dir, fileName);
    fs.writeFileSync(file, buffer, { flag: 'wx' }); // never overwrites an earlier export
    return NextResponse.json({ ok: true, folder, fileName, file });
  } catch (error) {
    console.error('Saving a carousel slide failed', error);
    const exists = (error as NodeJS.ErrnoException).code === 'EEXIST';
    return NextResponse.json({ ok: false, error: exists ? 'That slide was already exported into this folder.' : error instanceof Error ? error.message : 'Could not save the PNG.' }, { status: error instanceof SyntaxError ? 400 : exists ? 409 : 500 });
  }
}
