import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from '@/lib/server/config';
import { jsonObject, bad } from '../_body';
import { validateBrandKit } from '@/lib/editor/prefs/brandKit';

export const dynamic = 'force-dynamic';

// data/profile.json: the profile-wide look ({ activePresetId, brandKit? }).
const file = () => path.join(ensureDir(loadConfig().dataDir), 'profile.json');

export async function GET() {
  try { return NextResponse.json(JSON.parse(fs.readFileSync(file(), 'utf8'))); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read profile.json; using no preset.', e);
    return NextResponse.json({ activePresetId: null });
  }
}

export async function PUT(req: Request) {
  const body = await jsonObject(req);
  if (body instanceof Response) return body;
  let brandKit: unknown;
  try { brandKit = JSON.parse(fs.readFileSync(file(), 'utf8')).brandKit; } // keep the saved brand kit unless this request replaces it
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Could not read profile.json to keep its brand kit.', e); }
  if ('brandKit' in body) {
    if (body.brandKit === null) brandKit = undefined;
    else {
      const r = validateBrandKit(body.brandKit); // the same strict check the import dialog runs
      if (!r.ok) return bad(r.problem.key);
      brandKit = r.kit;
    }
  }
  const profile = { activePresetId: typeof body.activePresetId === 'string' ? body.activePresetId : null, ...(brandKit ? { brandKit } : {}) };
  const tmp = `${file()}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(profile, null, 2));
  fs.renameSync(tmp, file()); // atomic: a crash mid-write never leaves a broken profile.json
  return NextResponse.json(profile);
}
