import fs from 'fs';
import path from 'path';
import { loadConfig, ensureDir } from './config';
import { summarizeFeedback, type Feedback } from '../editor/feedbackSummary';
export type { Feedback };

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

export function addFeedback(f: Feedback) { fs.appendFileSync(feedbackFile(), JSON.stringify(f) + '\n'); }
export function readFeedback(): Feedback[] {
  // entries written by `npm run test:click` start their note with [click-test] and are ignored
  try { return fs.readFileSync(feedbackFile(), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((f: Feedback) => !f.note?.startsWith('[click-test]')); } catch { return []; }
}

/** What the likes/dislikes say so far: counts per style, preset and font, plus the latest notes. */
export function feedbackSummary() { return summarizeFeedback(readFeedback()); }
