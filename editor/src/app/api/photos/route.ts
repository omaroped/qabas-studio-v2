import fs from 'fs';
import path from 'path';
import { NextResponse } from 'next/server';
import { scanPhotos } from '@/lib/server/photos';
import { loadConfig, ensureDir } from '@/lib/server/config';
import { HOSTED } from '@/lib/hosted/mode';

export const dynamic = 'force-dynamic';

// GET /api/photos            -> list of photo items in templates / cutouts
// GET /api/photos?rescan=1   -> force a rescan of photo folders
export async function GET(req: Request) {
  const rescan = new URL(req.url).searchParams.get('rescan') === '1';
  if (rescan) scanPhotos(true);
  return NextResponse.json({ photos: scanPhotos(), folders: loadConfig().photosDirs });
}

const MAX_BYTES = 20 * 1024 * 1024;
/** The file type from its first bytes (never from the name or the sender's word). */
function sniff(b: Buffer): string | null {
  if (b.length > 8 && b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return '.png';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return '.jpg';
  if (b.length > 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return '.webp';
  return null;
}

// POST /api/photos  (multipart: file, name?) -> { ok, photo } — a photo Omar sent (the Telegram bot) joins the
// library in data/uploads/, so the AI and the photo picker can use it like any other.
export async function POST(req: Request) {
  if (HOSTED) return NextResponse.json({ ok: false, error: 'Adding photos to the library works on your own computer only.' }, { status: 404 });
  let form: FormData;
  try { form = await req.formData(); } catch (e) { console.error('photo upload: not a form', e); return NextResponse.json({ ok: false, error: 'Send the photo as a form with a "file" field.' }, { status: 400 }); }
  const file = form.get('file');
  if (!(file instanceof Blob)) return NextResponse.json({ ok: false, error: 'No "file" in the form.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: 'The photo is larger than 20 MB.' }, { status: 413 });
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = sniff(buf);
  if (!ext) return NextResponse.json({ ok: false, error: 'This is not a PNG, JPEG or WebP photo.' }, { status: 415 });
  const slug = String(form.get('name') ?? 'photo').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'photo';
  const dest = path.join(ensureDir(path.join(loadConfig().dataDir, 'uploads')), `${slug}-${Date.now()}${ext}`);
  fs.writeFileSync(dest, buf);
  const photo = scanPhotos(true).find((x) => x.file === dest);
  if (!photo) return NextResponse.json({ ok: false, error: `The photo was saved (${path.basename(dest)}) but the photo library does not list it.` }, { status: 500 });
  return NextResponse.json({ ok: true, photo });
}
