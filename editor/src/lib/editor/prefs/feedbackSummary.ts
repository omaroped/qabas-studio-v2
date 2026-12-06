// Pure: used by the local server (data/feedback.jsonl) and by the web edition (browser storage).
export interface Feedback { at: number; postId: string; rating: 'like' | 'dislike'; note?: string; style: string; preset: string | null; format: string; fonts: Record<string, string>; texture: string; palette: Record<string, string> }

/** What the likes/dislikes say so far: counts per style, preset and font, plus the latest notes. */
export function summarizeFeedback(all: Feedback[]) {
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
