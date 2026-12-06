import { uid } from '../elements';
import { FORMAT_DIMENSIONS, type PathElement, type PathPoint, type Post } from '../types';

export const MAX_PATH_POINTS = 1024;
const round = (n: number) => Math.round(n * 1000) / 1000;

export function pathData(points: PathPoint[]) {
  return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
}

/** Convert the captured canvas percentages into a movable, resizable element. */
export function pathElement(post: Post, points: PathPoint[]): PathElement | null {
  if (points.length < 2) return null;
  const { w, h } = FORMAT_DIMENSIONS[post.format];
  const left = Math.min(...points.map(([x]) => x));
  const top = Math.min(...points.map(([, y]) => y));
  const width = Math.max(100 / w, Math.max(...points.map(([x]) => x)) - left);
  const height = Math.max(100 / h, Math.max(...points.map(([, y]) => y)) - top);
  return {
    id: uid(), type: 'path', x: left + width / 2, y: top + height / 2, width, height,
    rotation: 0, opacity: 1, zIndex: Math.max(0, ...post.elements.map((e) => e.zIndex)) + 1,
    color: post.palette.ink, thickness: 5,
    points: points.map(([x, y]) => [round((x - left) / width * 100), round((y - top) / height * 100)]),
  };
}
