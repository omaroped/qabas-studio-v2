import type { ImageElement, Post } from '../types';

export const PHOTO_MASKS = {
  arch: 'inset(0 round 50% 50% 0 0 / 42% 42% 0 0)',
  mihrab: 'polygon(0 100%,0 45%,2% 36%,7% 29%,15% 23%,26% 18%,37% 13%,45% 7%,50% 0,55% 7%,63% 13%,74% 18%,85% 23%,93% 29%,98% 36%,100% 45%,100% 100%)',
  star: 'polygon(50% 0,61% 27%,85% 15%,73% 39%,100% 50%,73% 61%,85% 85%,61% 73%,50% 100%,39% 73%,15% 85%,27% 61%,0 50%,27% 39%,15% 15%,39% 27%)',
} as const;

export const photoClip = (el: ImageElement) => el.maskShape ? PHOTO_MASKS[el.maskShape] : undefined;

export function paperFill(post: Post) {
  const gradient = post.paperGradient;
  return gradient ? `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})` : post.palette.paper;
}
