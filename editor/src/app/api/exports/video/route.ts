import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { link, mkdtemp, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { NextResponse } from 'next/server';
import { HOSTED } from '@/lib/hosted/mode';
import { exportsDir } from '@/lib/server/storage';
import { VIDEO_MAX_BYTES, VIDEO_MAX_SECONDS, VIDEO_MIN_SECONDS } from '@/lib/editor/export/videoSettings';

export const runtime = 'nodejs';
const exec = promisify(execFile);
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const MAX_FORM_BYTES = VIDEO_MAX_BYTES + 16 * 1024; // allow multipart headers in addition to the files

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

function audioFormat(bytes: Buffer) {
  if (bytes.toString('ascii', 0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 0xe0) === 0xe0)) return 'mp3';
  if (bytes.toString('ascii', 4, 8) === 'ftyp') return 'mov';
  if (bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WAVE') return 'wav';
  if (bytes.toString('ascii', 0, 4) === 'OggS') return 'ogg';
  if (bytes.toString('ascii', 0, 4) === 'fLaC') return 'flac';
  return null;
}

let encoding = false;

export async function POST(req: Request) {
  if (HOSTED) return fail('MP4 export is available in the local studio.', 404);
  if (Number(req.headers.get('content-length')) > MAX_FORM_BYTES) return fail('The frame and audio together exceed the 9 MB limit.', 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail('Could not read the video export request.', 400);
  }
  const frame = form.get('frame');
  const audio = form.get('audio');
  const seconds = Number(form.get('seconds'));
  if (!Number.isInteger(seconds) || seconds < VIDEO_MIN_SECONDS || seconds > VIDEO_MAX_SECONDS) return fail('Choose a video duration between 3 and 90 seconds.', 400);
  if (!(frame instanceof Blob) || (audio !== null && !(audio instanceof Blob))) return fail('Send a PNG frame and an optional audio file.', 400);
  if (frame.size + (audio?.size ?? 0) > VIDEO_MAX_BYTES) return fail('The frame and audio together exceed the 9 MB limit.', 413);
  const png = Buffer.from(await frame.arrayBuffer());
  if (png.length < 24 || !png.subarray(0, 8).equals(pngSignature) || png.toString('ascii', 12, 16) !== 'IHDR' ||
    png.readUInt32BE(16) !== 1080 || png.readUInt32BE(20) !== 1920) {
    return fail('The video frame must be a 1080 × 1920 PNG.', 400);
  }
  const sound = audio ? Buffer.from(await audio.arrayBuffer()) : null;
  const format = sound ? audioFormat(sound) : null;
  if (sound && !format) return fail('Choose an MP3, M4A, WAV, Ogg or FLAC audio file.', 415);
  if (encoding) return fail('An export is already running. Wait for it to finish.', 409);

  encoding = true;
  let scratch: string | undefined;
  try {
    const destination = exportsDir();
    scratch = await mkdtemp(path.join(destination, '.video-'));
    const imagePath = path.join(scratch, 'frame.png');
    const audioPath = path.join(scratch, 'sound');
    const resultPath = path.join(scratch, 'video.mp4');
    await writeFile(imagePath, png);
    const audioArgs = format && sound
      ? ['-protocol_whitelist', 'file', '-f', format, '-i', audioPath, '-map', '0:v:0', '-map', '1:a:0',
        '-af', 'apad', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2']
      : ['-map', '0:v:0', '-an'];
    if (sound) await writeFile(audioPath, sound);

    await exec(process.env.FFMPEG_PATH || 'ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-xerror', '-filter_threads', '2',
      '-protocol_whitelist', 'file', '-f', 'image2', '-pattern_type', 'none', '-framerate', '30',
      '-loop', '1', '-i', imagePath, ...audioArgs,
      '-map_metadata', '-1', '-map_chapters', '-1', '-t', String(seconds), '-c:v', 'libx264', '-threads', '4',
      '-preset', 'fast', '-tune', 'stillimage', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resultPath,
    ], { timeout: 120_000, killSignal: 'SIGKILL', maxBuffer: 256 * 1024, signal: req.signal });

    const hint = String(form.get('name') ?? '').replace(/[^\p{L}\p{N}_@-]+/gu, '-').slice(0, 64).replace(/-+$/g, '') || 'video';
    const fileName = `${hint}_${randomUUID().slice(0, 8)}.mp4`;
    await link(resultPath, path.join(destination, fileName)); // publish the complete file without replacing an earlier export
    return NextResponse.json({ ok: true, fileName, url: `/api/exports/${encodeURIComponent(fileName)}` });
  } catch (error) {
    console.error('Video export failed', error);
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return fail('Install FFmpeg or set FFMPEG_PATH to export MP4.', 503);
    return fail('Could not encode the video. Check the audio file and try again.', 422);
  } finally {
    try {
      if (scratch) await rm(scratch, { recursive: true, force: true });
    } catch (error) {
      console.error('Video export temporary files could not be removed', error);
    } finally {
      encoding = false;
    }
  }
}
