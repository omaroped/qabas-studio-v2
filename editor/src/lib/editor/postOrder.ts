import { Post } from './types';

/** Newest first: the order of the Posts panel and of PageUp / PageDown between posts. */
export const postsNewestFirst = (posts: Post[]) => [...posts].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
