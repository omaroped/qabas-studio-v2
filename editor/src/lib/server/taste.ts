import fs from 'fs';
import path from 'path';
import { loadConfig, ensureDir } from './config';

// Omar's taste memory, read by every AI that drives the studio.
//   data/taste.json      { bannedFonts: [], rules: [] }        (explicit likes/dislikes)
//   data/feedback.jsonl  one line per 👍/👎 with the post's settings (learn what works)
export interface Taste { bannedFonts: string[]; rules: string[]; favoriteFonts: string[]; unfavoriteFonts: string[] }
const dir = () => ensureDir(loadConfig().dataDir);
const tasteFile = () => path.join(dir(), 'taste.json');
const feedbackFile = () => path.join(dir(), 'feedback.jsonl');

export function readTaste(): Taste {
  try { const t = JSON.parse(fs.readFileSync(tasteFile(), 'utf8')); return { bannedFonts: t.bannedFonts ?? [], rules: t.rules ?? [], favoriteFonts: t.favoriteFonts ?? [], unfavoriteFonts: t.unfavoriteFonts ?? [] }; }
  catch { return { bannedFonts: [], rules: [], favoriteFonts: [], unfavoriteFonts: [] }; }
}
export function writeTaste(t: Taste) {
  const uniq = (a: string[]) => [...new Set((a ?? []).filter(Boolean))];
  const clean = { bannedFonts: uniq(t.bannedFonts), rules: (t.rules ?? []).filter((r) => r && r.trim()), favoriteFonts: uniq(t.favoriteFonts), unfavoriteFonts: uniq(t.unfavoriteFonts) };
  fs.writeFileSync(tasteFile(), JSON.stringify(clean, null, 2));
  return clean;
}

export interface Feedback { at: number; postId: string; rating: 'like' | 'dislike'; note?: string; style: string; preset: string | null; format: string; fonts: Record<string, string>; texture: string; palette: Record<string, string> }
export function addFeedback(f: Feedback) { fs.appendFileSync(feedbackFile(), JSON.stringify(f) + '\n'); }
export function readFeedback(): Feedback[] {
  // entries written by `npm run test:click` start their note with [click-test] and are ignored
  try { return fs.readFileSync(feedbackFile(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((f: Feedback) => !f.note?.startsWith('[click-test]')); } catch { return []; }
}

/** What the likes/dislikes say so far: counts per style, preset and font, plus the latest notes. */
export function feedbackSummary() {
  const all = readFeedback();
  const tally = (key: (f: Feedback) => string[]) => {
    const m: Record<string, { like: number; dislike: number }> = {};
    for (const f of all) for (const k of key(f)) { if (!k) continue; m[k] ??= { like: 0, dislike: 0 }; m[k][f.rating]++; }
    return Object.entries(m).sort((a, b) => (b[1].like - b[1].dislike) - (a[1].like - a[1].dislike)).map(([name, v]) => ({ name, ...v }));
  };
  return {
    total: all.length, likes: all.filter((f) => f.rating === 'like').length, dislikes: all.filter((f) => f.rating === 'dislike').length,
    styles: tally((f) => [f.style]), presets: tally((f) => [f.preset ?? 'style colours']), fonts: tally((f) => [...new Set(Object.values(f.fonts))]),
    latestNotes: all.filter((f) => f.note).slice(-12).map((f) => ({ rating: f.rating, note: f.note, style: f.style })),
  };
}
