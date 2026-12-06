import type { AnyElement, Post } from './types';

export type ColorTokens = Record<string, string>;
export const validTokenName = (name: string) => /^[\p{L}][\p{L}\p{M}\p{N}_-]{0,47}$/u.test(name) && !Object.hasOwn(Object.prototype, name);
export const validTokenColor = (value: unknown): value is string => typeof value === 'string' && /^#[a-f\d]{6}$/i.test(value);
export const MAX_COLOR_TOKENS = 64;

// The definitions live in one ordinary post. Renumbering slides leaves the owner alone.
// Index each immutable library snapshot once, including for the thumbnail gallery.
const owners = new WeakMap<Post[], Map<string, Post>>();
export function tokenOwner(post: Post, posts: Post[]): Post {
  if (!post.carousel) return post;
  let index = owners.get(posts);
  if (!index) {
    index = new Map();
    for (const slide of posts) {
      if (!slide.carousel) continue;
      const previous = index.get(slide.carousel.id);
      if (!previous || (!previous.colorTokens && (slide.colorTokens || slide.carousel.index < previous.carousel!.index))) {
        index.set(slide.carousel.id, slide);
      }
    }
    owners.set(posts, index);
  }
  return index.get(post.carousel.id) ?? post;
}

/** Missing definitions (e.g. importing a single slide) keep the colour saved with the binding. */
export function resolveToken<T extends AnyElement>(element: T, tokens?: ColorTokens): T {
  const name = element.colorToken;
  if (!name || !tokens || !Object.hasOwn(tokens, name) || !('color' in element) || element.color === tokens[name]) return element;
  return { ...element, color: tokens[name] };
}
