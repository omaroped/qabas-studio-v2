import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { exportsDir } from '@/lib/server/storage';
import { randomUUID } from 'crypto';

export const dynamic = 'force-dynamic';

// POST { fileName, dataUrl } -> writes the PNG into data/exports/
export async function POST(req: Request) {
  try {
    const { fileName, dataUrl } = await req.json();
    if (typeof fileName !== 'string' || !fileName.endsWith('.png') || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/png;base64,')) return NextResponse.json({ ok: false, error: 'Provide a PNG filename and PNG image.' }, { status: 400 });
    const buffer = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    if (buffer.length < 24 || !buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return NextResponse.json({ ok: false, error: 'Invalid PNG image.' }, { status: 400 });
    let name = path.basename(fileName).replace(/[\\/:*?"<>|]/g, '_');
    let file = path.join(exportsDir(), name);
    try { fs.writeFileSync(file, buffer, { flag: 'wx' }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      name = `${name.slice(0, -4)}_${randomUUID()}.png`;
      file = path.join(exportsDir(), name);
      fs.writeFileSync(file, buffer, { flag: 'wx' });
    }
    return NextResponse.json({ ok: true, file, fileName: name, url: `/api/exports/${encodeURIComponent(name)}` });
  } catch (error) {
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : 'Could not save the PNG.' }, { status: error instanceof SyntaxError ? 400 : 500 });
  }
}

export async function GET() {
  const files = fs.readdirSync(exportsDir()).filter((f) => f.endsWith('.png')).sort().reverse();
  return NextResponse.json({ files: files.map((f) => ({ name: f, url: `/api/exports/${encodeURIComponent(f)}` })) });
}
