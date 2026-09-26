import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { loadConfig, ensureDir } from '@/lib/server/config';

export const dynamic = 'force-dynamic';

// data/profile.json: the profile-wide look ({ activePresetId }).
const file = () => path.join(ensureDir(loadConfig().dataDir), 'profile.json');

export async function GET() {
  try { return NextResponse.json(JSON.parse(fs.readFileSync(file(), 'utf8'))); }
  catch { return NextResponse.json({ activePresetId: null }); }
}

export async function PUT(req: Request) {
  const body = await req.json();
  const profile = { activePresetId: typeof body.activePresetId === 'string' ? body.activePresetId : null };
  fs.writeFileSync(file(), JSON.stringify(profile, null, 2));
  return NextResponse.json(profile);
}
