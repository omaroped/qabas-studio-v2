import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { exportsDir } from '@/lib/server/storage';

export const dynamic = 'force-dynamic';

// POST { fileName, dataUrl } -> writes the PNG into data/exports/
export async function POST(req: Request) {
  const { fileName, dataUrl } = (await req.json()) as { fileName: string; dataUrl: string };
  const name = path.basename(fileName).replace(/[\\/:*?"<>|]/g, '_');
  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  const file = path.join(exportsDir(), name);
  fs.writeFileSync(file, Buffer.from(b64, 'base64'));
  return NextResponse.json({ ok: true, file, url: `/api/exports/${encodeURIComponent(name)}` });
}

export async function GET() {
  const files = fs.readdirSync(exportsDir()).filter((f) => f.endsWith('.png')).sort().reverse();
  return NextResponse.json({ files: files.map((f) => ({ name: f, url: `/api/exports/${encodeURIComponent(f)}` })) });
}
