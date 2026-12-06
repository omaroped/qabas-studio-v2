import type { Post } from '../types';
import { validatePost, validPostId } from './validate';

// Versions: named snapshots of one post, or of a whole carousel set. They live in their own file
// (data/versions/<key>.json), not inside the post, so undo never rolls a version away and a version
// never makes a post file bigger. Key = the post's id, or "set-<setId>" for a carousel set.
export const MAX_VERSIONS = 20;
export const MAX_VERSION_BYTES = 3_000_000; // one version, as JSON
export const MAX_NAME = 80;

export interface Version {
  id: string;
  name: string;
  at: number;
  /** a post version holds the post; a set version holds every slide (in order) */
  post?: Post;
  slides?: Post[];
}
export interface VersionMeta { id: string; name: string; at: number; slides?: number }

export const setKey = (setId: string) => `set-${setId}`;
export const validKey = (key: string) => validPostId(key);
export const versionMeta = (v: Version): VersionMeta => ({ id: v.id, name: v.name, at: v.at, ...(v.slides ? { slides: v.slides.length } : {}) });

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Check one version at the disk boundary (throws a readable error). Returns it with a trimmed name. */
export function validateVersion(value: unknown): Version {
  if (!record(value)) throw new Error('A version must be an object.');
  if (typeof value.id !== 'string' || !validPostId(value.id)) throw new Error('Invalid version ID.');
  if (typeof value.name !== 'string' || !value.name.trim()) throw new Error('A version needs a name.');
  if (typeof value.at !== 'number' || !Number.isFinite(value.at)) throw new Error('Invalid version time.');
  const hasPost = value.post !== undefined, hasSlides = value.slides !== undefined;
  if (hasPost === hasSlides) throw new Error('A version holds a post or the slides of a set.');
  if (hasPost) validatePost(value.post);
  else {
    if (!Array.isArray(value.slides) || value.slides.length < 1 || value.slides.length > 50) throw new Error('A set version needs 1 to 50 slides.');
    for (const s of value.slides) validatePost(s);
  }
  if (JSON.stringify(value).length > MAX_VERSION_BYTES) throw new Error('This version is too large to keep (pictures inside make it heavy).');
  return { ...(value as unknown as Version), name: value.name.trim().slice(0, MAX_NAME) };
}

/** Parse a versions file; damaged entries are reported and skipped, never trusted. */
export function parseVersions(raw: unknown): Version[] {
  const list = record(raw) && Array.isArray(raw.versions) ? raw.versions : [];
  const out: Version[] = [];
  for (const v of list) {
    try { out.push(validateVersion(v)); } catch (e) { console.warn('Skipped a damaged saved version', e); }
  }
  return out;
}
