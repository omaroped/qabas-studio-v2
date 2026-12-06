import { BrandKit, kitToPreset, validateBrandKit } from './brandKit';
import { setBrandKitPreset } from '../../styles/profilePresets';

// Loading and saving the account's brand kit. No store import here: store.ts calls registerSavedBrandKit at start-up.

/** At start-up: put the saved kit (data/profile.json) in the look list. A kit that fails the strict check is ignored and logged. */
export function registerSavedBrandKit(saved: unknown): void {
  if (saved === undefined || saved === null) return;
  const r = validateBrandKit(saved);
  if (!r.ok) { console.warn('The saved brand kit is not valid and was ignored:', r.problem.key); return; }
  setBrandKitPreset(kitToPreset(r.kit));
}

/** Save the kit to the profile on disk and make it available as a look. Resolves true when the studio saved it. */
export async function saveBrandKit(kit: BrandKit, activePresetId: string | null): Promise<boolean> {
  const res = await fetch('/api/profile', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ activePresetId, brandKit: kit }) });
  if (!res.ok) { console.warn('Saving the brand kit failed', res.status); return false; }
  setBrandKitPreset(kitToPreset(kit));
  return true;
}
