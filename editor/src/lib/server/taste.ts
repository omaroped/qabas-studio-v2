import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from './config';
import { summarizeFeedback, type Feedback } from '../editor/prefs/feedbackSummary';
export type { Feedback };

// Omar's taste memory, read by every AI that drives the studio.
//   data/taste.json      { bannedFonts: [], rules: [] }        (explicit likes/dislikes)
//   data/feedback.jsonl  one line per 👍/👎 with the post's settings (learn what works)
export interface Taste { bannedFonts: string[]; rules: string[]; favoriteFonts: string[]; unfavoriteFonts: string[] }
const dir = () => ensureDir(loadConfig().dataDir);
const tasteFile = () => path.join(dir(), 'taste.json');
const feedbackFile = () => path.join(dir(), 'feedback.jsonl');

/** No file yet = empty taste. A file that cannot be read throws: answering "empty" would let the next write erase Omar's rules. */
export function readTaste(): Taste {
  let text: string;
  try { text = fs.readFileSync(tasteFile(), 'utf8'); }
  catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return { bannedFonts: [], rules: [], favoriteFonts: [], unfavoriteFonts: [] };
    throw e;
  }
  const t = JSON.parse(text);
  return { bannedFonts: t.bannedFonts ?? [], rules: t.rules ?? [], favoriteFonts: t.favoriteFonts ?? [], unfavoriteFonts: t.unfavoriteFonts ?? [] };
}
export function writeTaste(t: Taste) {
  const uniq = (a: string[]) => [...new Set((a ?? []).filter(Boolean))];
  const clean = { bannedFonts: uniq(t.bannedFonts), rules: (t.rules ?? []).filter((r) => r && r.trim()), favoriteFonts: uniq(t.favoriteFonts), unfavoriteFonts: uniq(t.unfavoriteFonts) };
  const tmp = `${tasteFile()}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2));
  fs.renameSync(tmp, tasteFile()); // atomic: a crash mid-write never leaves a half file
  return clean;
}

export function addFeedback(f: Feedback) { fs.appendFileSync(feedbackFile(), JSON.stringify(f) + '\n'); }
export function readFeedback(): Feedback[] {
  // entries written by `npm run test:click` start their note with [click-test] and are ignored
  let text: string;
  try { text = fs.readFileSync(feedbackFile(), 'utf8'); }
  catch (e) { if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('Could not read feedback.jsonl', e); return []; }
  const out: Feedback[] = [];
  for (const line of text.split('\n').filter(Boolean)) {
    try { out.push(JSON.parse(line)); } catch (e) { console.warn('Skipped a broken line in feedback.jsonl', e); }
  }
  return out.filter((f) => !f.note?.startsWith('[click-test]'));
}

/** What the likes/dislikes say so far: counts per style, preset and font, plus the latest notes. */
export function feedbackSummary() { return summarizeFeedback(readFeedback()); }
