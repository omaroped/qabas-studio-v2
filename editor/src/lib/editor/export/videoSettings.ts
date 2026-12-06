export const VIDEO_MIN_SECONDS = 3;
export const VIDEO_MAX_SECONDS = 90;
export const VIDEO_MAX_BYTES = 9 * 1024 * 1024;

export function isVideoFormat(format: string) {
  return format === 'reel' || format === 'story';
}
