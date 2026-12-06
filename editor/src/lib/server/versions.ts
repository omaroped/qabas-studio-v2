import fs from 'fs';
import path from 'path';
import { randomUUID } from 'crypto';
import { loadConfig, ensureDir } from './config';
import { StorageError } from './storage';
import { MAX_VERSIONS, parseVersions, validKey, validateVersion, type Version } from '../editor/persistence/versions';

// data/versions/<key>.json = { versions: [...] }, oldest first. Nothing is hard-deleted: a version that is
// removed (by hand, or pushed out by the 20-version cap) is written to data/_to_delete/.
const dir = () => ensureDir(path.join(loadConfig().dataDir, 'versions'));
const fileOf = (key: string) => {
  if (!validKey(key)) throw new StorageError('Invalid version key.', 400);
  return path.join(dir(), `${key}.json`);
};

export function readVersions(key: string): Version[] {
  const file = fileOf(key);
  if (!fs.existsSync(file)) return [];
  try { return parseVersions(JSON.parse(fs.readFileSync(file, 'utf8'))); }
  catch (e) { console.error(`Could not read versions ${key}:`, e); return []; }
}

function write(key: string, versions: Version[]) {
  const file = fileOf(key), tmp = `${file}.${randomUUID()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ versions }));
  fs.renameSync(tmp, file); // atomic
}

function archive(key: string, v: Version) {
  const trash = ensureDir(path.join(loadConfig().dataDir, '_to_delete'));
  fs.writeFileSync(path.join(trash, `version_${key}_${v.id}_${Date.now()}.json`), JSON.stringify(v));
}

export function addVersion(key: string, value: unknown): Version {
  let version: Version;
  try { version = validateVersion(value); } catch (e) { throw new StorageError((e as Error).message, 400); }
  const all = readVersions(key).filter((v) => v.id !== version.id);
  all.push(version);
  while (all.length > MAX_VERSIONS) archive(key, all.shift()!);
  write(key, all);
  return version;
}

export function removeVersion(key: string, id: string) {
  const all = readVersions(key), gone = all.find((v) => v.id === id);
  if (!gone) throw new StorageError('That version no longer exists.', 404);
  archive(key, gone);
  write(key, all.filter((v) => v.id !== id));
}
