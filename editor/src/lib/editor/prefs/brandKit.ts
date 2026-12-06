import { Palette, TextureConfig } from '../types';
import { TEXTURES } from '../../styles/textures';
import { ProfilePreset } from '../../styles/profilePresets';

// Brand kit = the account's look as one small JSON file (.qabas-brand.json):
// palette, three fonts, texture, and logo / signature references BY FILE NAME ONLY.
// Importing only ever reads plain data: nothing in the file is run, fetched or written to disk as a file.

export const BRAND_FORMAT = 'qabas-brand';
export const BRAND_VERSION = 1;
export const BRAND_MAX_BYTES = 32 * 1024;
export const BRAND_PRESET_ID = 'brand-kit';

export interface BrandKit {
  format: typeof BRAND_FORMAT;
  version: number;
  name: string;
  palette: Palette;
  fonts: { body: string; display: string; brand: string };
  texture: { id: string; tint: string; intensity: number; scale: number; blend: 'multiply' | 'screen' };
  logo?: string;      // file name only, e.g. "logo.png"
  signature?: string; // file name only
}

/** A plain refusal: `key` is an English i18n key, `params` fill its {slots}. */
export interface KitProblem { key: string; params?: Record<string, string | number> }
export type KitResult = { ok: true; kit: BrandKit } | { ok: false; problem: KitProblem };

const HEX = /^#[0-9a-fA-F]{6}$/;
const FILE_NAME = /^[\p{L}\p{N}][\p{L}\p{N} ._()-]{0,95}\.(png|jpe?g|webp|svg)$/u;
const FONT_NAME = /^[^\u0000-\u001f"'`<>{};:/\\]{1,80}$/;
const REQUIRED_COLORS = ['paper', 'ink', 'accent', 'muted'] as const;
const OPTIONAL_COLORS = ['panel', 'highlight'] as const;
const TOP_KEYS = new Set(['format', 'version', 'name', 'palette', 'fonts', 'texture', 'logo', 'signature']);

const fail = (key: string, params?: KitProblem['params']): KitResult => ({ ok: false, problem: { key, params } });
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Parse and strictly validate the text of a brand-kit file. Unknown fields are refused, never ignored. */
export function parseBrandKit(text: string): KitResult {
  if (text.length > BRAND_MAX_BYTES) return fail('This file is too big for a brand kit (limit {kb} KB).', { kb: BRAND_MAX_BYTES / 1024 });
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return fail('This is not a brand kit: the file is not valid JSON.'); }
  return validateBrandKit(raw);
}

export function validateBrandKit(raw: unknown): KitResult {
  if (!isObj(raw) || raw.format !== BRAND_FORMAT) return fail('This is not a Qabas brand kit (the "format" must be "qabas-brand").');
  if (raw.version !== BRAND_VERSION) return fail('This brand kit has version {v}; this studio reads version {want}.', { v: String(raw.version).slice(0, 12), want: BRAND_VERSION });
  for (const k of Object.keys(raw)) if (!TOP_KEYS.has(k)) return fail('The brand kit has an unknown field: {f}.', { f: k.slice(0, 40) });
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (!name || name.length > 60 || /[\u0000-\u001f<>]/.test(name)) return fail('The brand kit needs a name of 1 to 60 characters.');

  if (!isObj(raw.palette)) return fail('The brand kit has no palette.');
  const palette: Record<string, string> = {};
  for (const k of Object.keys(raw.palette)) if (![...REQUIRED_COLORS, ...OPTIONAL_COLORS].includes(k as never)) return fail('The palette has an unknown colour: {f}.', { f: k.slice(0, 40) });
  for (const k of [...REQUIRED_COLORS, ...OPTIONAL_COLORS]) {
    const v = raw.palette[k];
    if (v === undefined && (OPTIONAL_COLORS as readonly string[]).includes(k)) continue;
    if (typeof v !== 'string' || !HEX.test(v)) return fail('The colour "{f}" must look like #A83224.', { f: k });
    palette[k] = v.toUpperCase();
  }

  if (!isObj(raw.fonts)) return fail('The brand kit has no fonts.');
  const fonts: Record<string, string> = {};
  for (const k of Object.keys(raw.fonts)) if (!['body', 'display', 'brand'].includes(k)) return fail('The fonts have an unknown role: {f}.', { f: k.slice(0, 40) });
  for (const k of ['body', 'display', 'brand']) {
    const v = raw.fonts[k];
    if (typeof v !== 'string' || !FONT_NAME.test(v.trim())) return fail('The font for "{f}" must be a plain font name.', { f: k });
    fonts[k] = v.trim();
  }

  const tx = raw.texture;
  if (!isObj(tx)) return fail('The brand kit has no texture.');
  for (const k of Object.keys(tx)) if (!['id', 'tint', 'intensity', 'scale', 'blend'].includes(k)) return fail('The texture has an unknown field: {f}.', { f: k.slice(0, 40) });
  if (typeof tx.id !== 'string' || !TEXTURES.some((t) => t.id === tx.id)) return fail('Unknown texture: {f}.', { f: String(tx.id).slice(0, 40) });
  if (typeof tx.tint !== 'string' || !HEX.test(tx.tint)) return fail('The texture tint must look like #B8AE9C.');
  if (typeof tx.intensity !== 'number' || !(tx.intensity >= 0 && tx.intensity <= 1)) return fail('The texture intensity must be a number from 0 to 1.');
  if (typeof tx.scale !== 'number' || !(tx.scale >= 0.25 && tx.scale <= 4)) return fail('The texture scale must be a number from 0.25 to 4.');
  if (tx.blend !== 'multiply' && tx.blend !== 'screen') return fail('The texture blend must be "multiply" or "screen".');

  const refs: { logo?: string; signature?: string } = {};
  for (const k of ['logo', 'signature'] as const) {
    const v = raw[k];
    if (v === undefined) continue;
    if (typeof v !== 'string' || !FILE_NAME.test(v) || v.includes('..')) return fail('The {f} must be a file name only (like logo.png), not a path.', { f: k });
    refs[k] = v;
  }

  return { ok: true, kit: {
    format: BRAND_FORMAT, version: BRAND_VERSION, name,
    palette: palette as unknown as Palette,
    fonts: fonts as BrandKit['fonts'],
    texture: { id: tx.id, tint: tx.tint.toUpperCase(), intensity: tx.intensity, scale: tx.scale, blend: tx.blend },
    ...refs,
  } };
}

export const kitColourCount = (kit: BrandKit): number => Object.keys(kit.palette).length + 1; // palette + texture tint
export const kitFonts = (kit: BrandKit): string[] => [...new Set([kit.fonts.body, kit.fonts.display, kit.fonts.brand])];
/** Fonts of the kit that are not installed here (case-insensitive match against the scanned families). */
export function missingFonts(kit: BrandKit, installed: string[]): string[] {
  const have = new Set(installed.map((f) => f.toLowerCase()));
  return kitFonts(kit).filter((f) => !have.has(f.toLowerCase()));
}

/** The look the studio applies for a kit: the same shape as a built-in profile preset. */
export function kitToPreset(kit: BrandKit): ProfilePreset {
  const texture: TextureConfig = { tint: kit.texture.tint, intensity: kit.texture.intensity, scale: kit.texture.scale, blend: kit.texture.blend };
  return {
    id: BRAND_PRESET_ID, name: `Brand kit: ${kit.name}`, nameAr: `هوية: ${kit.name}`,
    description: 'The brand kit you imported.', descriptionAr: 'الهوية البصرية التي استوردتها.',
    palette: { ...kit.palette }, fonts: { ...kit.fonts }, textureId: kit.texture.id, texture,
  };
}

/** Build a kit file from the look currently in use (a preset, or the open post when no preset is active). */
export function kitFromLook(name: string, look: { palette: Palette; fonts: BrandKit['fonts']; textureId: string; texture: TextureConfig }, refs: { logo?: string; signature?: string } = {}): BrandKit {
  const blend = look.texture.blend === 'screen' ? 'screen' : 'multiply';
  return {
    format: BRAND_FORMAT, version: BRAND_VERSION, name,
    palette: Object.fromEntries(Object.entries(look.palette).filter(([, v]) => typeof v === 'string' && HEX.test(v))) as unknown as Palette,
    fonts: { ...look.fonts },
    texture: { id: look.textureId, tint: look.texture.tint, intensity: look.texture.intensity, scale: look.texture.scale, blend },
    ...refs,
  };
}
