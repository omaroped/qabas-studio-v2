import { create } from 'zustand';

// First-visit helpers: the welcome page, the big layout gallery and the occasional tips.
// Automated browsers (the test suite, outside agents) skip the welcome page and the tips so they reach the studio
// directly; a test that wants them sets localStorage `qabas-first-run-test` = '1'.

const WELCOME_OFF = 'qabas-welcome-off';
const WELCOME_SEEN = 'qabas-welcome-seen';
const TIPS_KEY = 'qabas-tips-v1';
const FORCE = 'qabas-first-run-test';

function read(store: 'local' | 'session', key: string): string | null {
  try { return (store === 'local' ? localStorage : sessionStorage).getItem(key); }
  catch (e) { console.warn('Browser storage unavailable', e); return null; }
}
function write(store: 'local' | 'session', key: string, value: string): void {
  try { (store === 'local' ? localStorage : sessionStorage).setItem(key, value); }
  catch (e) { console.warn('Browser storage unavailable', e); }
}

export const isBot = (): boolean => typeof navigator !== 'undefined' && !!navigator.webdriver && read('local', FORCE) !== '1';

/** The welcome page opens once per browser session (a reload goes straight back to work). */
export function welcomeDue(): boolean {
  if (typeof window === 'undefined' || isBot()) return false;
  return read('local', WELCOME_OFF) !== '1' && !read('session', WELCOME_SEEN);
}
export const markWelcomed = (): void => write('session', WELCOME_SEEN, '1');

export interface TipState { seen: string[]; off: boolean }
export function loadTips(): TipState {
  const raw = read('local', TIPS_KEY);
  if (!raw) return { seen: [], off: false };
  try {
    const v = JSON.parse(raw) as Partial<TipState>;
    return { seen: Array.isArray(v.seen) ? v.seen.filter((x) => typeof x === 'string') : [], off: v.off === true };
  } catch (e) { console.warn('Saved tips state was unreadable; starting fresh', e); return { seen: [], off: false }; }
}
export const saveTips = (s: TipState): void => write('local', TIPS_KEY, JSON.stringify(s));

/** The full-screen layout gallery (large previews of every layout). */
export const useGallery = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({ open: false, setOpen: (open) => set({ open }) }));
