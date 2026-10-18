import { HOSTED } from './mode';
import hosted from '../../../hosted.config.json';

// Built-in looks point at the local photo server (/api/photos/file/<id>). On the web edition only
// the photos listed in hosted.config.json exist (copied to /hosted/photos/); everything else, e.g.
// the scholar portraits, becomes an empty image slot that the user fills with their own upload.
const PHOTO = /^\/api\/photos\/file\/([\w.-]+)$/;
const ext = (f: string) => f.slice(f.lastIndexOf('.'));
const HOSTED_PHOTOS = new Map(hosted.photos.map((p) => [p.id, `/hosted/photos/${p.id}${ext(p.file)}`]));

export function assetUrl(src: string | undefined): string {
  if (!HOSTED || !src) return src ?? '';
  const m = src.match(PHOTO);
  return m ? HOSTED_PHOTOS.get(m[1]) ?? '' : src;
}

/** Fonts the built-in looks use that the web edition draws with an open-licence font instead. */
export const FONT_ALIASES: Record<string, string> = HOSTED ? hosted.fontAliases : {};
