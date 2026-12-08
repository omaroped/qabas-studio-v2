import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { loadConfig } from './config';

export interface PhotoItem {
  id: string;        // stable hash of absolute path
  file: string;      // absolute path
  fileName: string;  // base file name
  label: string;     // human-readable label
  category: string;  // 'sheikh_tarefe' | 'dr_nayef' | 'cutouts' | 'general'
  format: string;    // 'png' | 'jpeg' | 'webp'
  size: number;
  url: string;
}

const EXT_FORMAT: Record<string, string> = {
  '.png': 'png',
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.webp': 'webp',
};

function walk(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[] = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (EXT_FORMAT[path.extname(e.name).toLowerCase()]) out.push(p);
  }
  return out;
}

let memo: { at: number; items: PhotoItem[] } | null = null;

export function scanPhotos(force = false): PhotoItem[] {
  if (memo && !force && Date.now() - memo.at < 10_000) return memo.items;
  const cfg = loadConfig();
  const items: PhotoItem[] = [];
  const seenPaths = new Set<string>();

  for (const dir of cfg.photosDirs) {
    for (const file of walk(dir)) {
      if (seenPaths.has(file)) continue;
      seenPaths.add(file);
      try {
        const st = fs.statSync(file);
        const ext = path.extname(file).toLowerCase();
        const fileName = path.basename(file);
        const id = crypto.createHash('sha1').update(file).digest('hex').slice(0, 12);
        
        // Determine category
        let category = 'general';
        const lowerPath = file.toLowerCase();
        if (lowerPath.includes('tarefe')) category = 'sheikh_tarefe';
        else if (lowerPath.includes('nayef')) category = 'dr_nayef';
        else if (lowerPath.includes('cutout')) category = 'cutouts';

        // Clean label
        const label = path.basename(fileName, ext)
          .replace(/[_-]+/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());

        items.push({
          id,
          file,
          fileName,
          label,
          category,
          format: EXT_FORMAT[ext] || 'png',
          size: st.size,
          url: `/api/photos/file/${id}`,
        });
      } catch {
        /* unreadable file */
      }
    }
  }

  memo = { at: Date.now(), items };
  return items;
}

export function photoFileById(id: string): PhotoItem | undefined {
  const all = scanPhotos();
  if (id === 'al-tarefe-default' || id === 'default') {
    return all.find((p) => p.fileName.includes('tarefe_design_1_clean_bust'))
      || all.find((p) => p.fileName.includes('tarefe_engraved_bust_cutout'))
      || all.find((p) => p.category === 'sheikh_tarefe')
      || all[0];
  }
  if (id === 'study-night') {
    return all.find((p) => p.fileName.includes('poetry_bg_scholar_study')) || all[0];
  }
  if (id === 'dr-nayef-default') {
    return all.find((p) => p.fileName.includes('nayef_design_1_clean_bust'))
      || all.find((p) => p.fileName.includes('dr_nayef_speaker_clean'))
      || all.find((p) => p.category === 'dr_nayef')
      || all[0];
  }
  // the studio's own backgrounds (templates/backgrounds/qabas_<name>.jpg) have the same stable id on the laptop and the web
  if (/^qabas-[a-z]+$/.test(id)) {
    const file = `qabas_${id.slice(6)}.`;
    return all.find((p) => p.fileName.startsWith(file));
  }
  return all.find((p) => p.id === id);
}
