import type { ImageElement, Post } from '../types';

export const PHOTO_MASKS = {
  arch: 'inset(0 round 50% 50% 0 0 / 42% 42% 0 0)',
  // a pointed arch: two circle arcs (centres 18% either side of the middle) meeting at the top, springing at 40% height
  mihrab: 'polygon(0% 100%,0% 40%,0.3% 36.1%,1.2% 32.3%,2.6% 28.6%,4.7% 24.9%,7.2% 21.4%,10.3% 18%,13.9% 14.8%,18% 11.9%,22.5% 9.2%,27.4% 6.7%,32.6% 4.6%,38.2% 2.7%,44% 1.2%,50% 0%,56% 1.2%,61.8% 2.7%,67.4% 4.6%,72.6% 6.7%,77.5% 9.2%,82% 11.9%,86.1% 14.8%,89.7% 18%,92.8% 21.4%,95.3% 24.9%,97.4% 28.6%,98.8% 32.3%,99.7% 36.1%,100% 40%,100% 100%)',
  star: 'polygon(50% 0,61% 27%,85% 15%,73% 39%,100% 50%,73% 61%,85% 85%,61% 73%,50% 100%,39% 73%,15% 85%,27% 61%,0 50%,27% 39%,15% 15%,39% 27%)',
} as const;

export const photoClip = (el: ImageElement) => el.maskShape ? PHOTO_MASKS[el.maskShape] : undefined;

export function paperFill(post: Post) {
  const gradient = post.paperGradient;
  return gradient ? `linear-gradient(${gradient.angle}deg, ${gradient.from}, ${gradient.to})` : post.palette.paper;
}
