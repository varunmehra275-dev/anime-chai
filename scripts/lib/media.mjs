// Shared helpers for video slides and Cloudinary uploads (used by render.mjs, publish.mjs, test-video.mjs).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { basename } from 'node:path';

// Instagram's limits for a video inside a carousel (Graph API, feed video specs).
export const IG_VIDEO = { minSec: 3, maxSec: 60, maxMB: 100, maxWidth: 1920, minFps: 23, maxFps: 60, minAspect: 4 / 5, maxAspect: 16 / 9 };

export function probe(file) {
  const out = execFileSync('ffprobe', ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,pix_fmt,width,height,r_frame_rate,sample_rate,channels:format=duration',
    '-of', 'json', file], { encoding: 'utf8' });
  const j = JSON.parse(out);
  const v = j.streams.find((s) => s.codec_type === 'video');
  const a = j.streams.find((s) => s.codec_type === 'audio');
  const [n, d] = (v?.r_frame_rate || '0/1').split('/').map(Number);
  return { duration: parseFloat(j.format?.duration || '0'), video: v, audio: a, fps: d ? n / d : 0, fpsRaw: v?.r_frame_rate };
}

// Returns a list of problems that would make Instagram refuse the file as a carousel video.
export function checkIgVideo(file) {
  const errs = [];
  let p;
  try { p = probe(file); } catch (e) { return [`can't read ${basename(file)} with ffprobe: ${e.message}`]; }
  const v = p.video, a = p.audio, mb = statSync(file).size / 1048576;
  if (!v) return [`${basename(file)} has no video stream`];
  if (p.duration < IG_VIDEO.minSec || p.duration > IG_VIDEO.maxSec) errs.push(`${basename(file)} is ${p.duration.toFixed(1)}s; carousel videos must be ${IG_VIDEO.minSec} to ${IG_VIDEO.maxSec}s`);
  if (mb > IG_VIDEO.maxMB) errs.push(`${basename(file)} is ${mb.toFixed(1)} MB; max ${IG_VIDEO.maxMB} MB`);
  if (v.codec_name !== 'h264') errs.push(`${basename(file)} video codec is ${v.codec_name}; must be h264`);
  if (v.pix_fmt !== 'yuv420p') errs.push(`${basename(file)} pixel format is ${v.pix_fmt}; must be yuv420p`);
  if (v.width > IG_VIDEO.maxWidth) errs.push(`${basename(file)} is ${v.width}px wide; max ${IG_VIDEO.maxWidth}`);
  const ar = v.width / v.height;
  if (ar < IG_VIDEO.minAspect - 0.01 || ar > IG_VIDEO.maxAspect + 0.01) errs.push(`${basename(file)} aspect ${v.width}x${v.height} is outside 4:5 to 16:9`);
  if (p.fps < IG_VIDEO.minFps || p.fps > IG_VIDEO.maxFps) errs.push(`${basename(file)} is ${p.fps.toFixed(2)} fps; must be ${IG_VIDEO.minFps} to ${IG_VIDEO.maxFps}`);
  if (a && (a.codec_name !== 'aac' || Number(a.sample_rate) > 48000)) errs.push(`${basename(file)} audio must be AAC at 48 kHz or less`);
  return errs;
}

// Instagram Reels limits (Graph API, media_type REELS).
export const IG_REEL = { minSec: 3, maxSec: 900, maxMB: 300, maxWidth: 1920, minFps: 23, maxFps: 60 };

export function checkIgReel(file) {
  const errs = [];
  let p;
  try { p = probe(file); } catch (e) { return [`can't read ${basename(file)} with ffprobe: ${e.message}`]; }
  const v = p.video, a = p.audio, mb = statSync(file).size / 1048576;
  if (!v) return [`${basename(file)} has no video stream`];
  if (p.duration < IG_REEL.minSec || p.duration > IG_REEL.maxSec) errs.push(`reel is ${p.duration.toFixed(1)}s; Reels must be ${IG_REEL.minSec}s to 15 min`);
  if (mb > IG_REEL.maxMB) errs.push(`reel is ${mb.toFixed(1)} MB; max ${IG_REEL.maxMB} MB`);
  if (!['h264', 'hevc'].includes(v.codec_name)) errs.push(`reel video codec is ${v.codec_name}; must be h264`);
  if (v.pix_fmt !== 'yuv420p') errs.push(`reel pixel format is ${v.pix_fmt}; must be yuv420p`);
  if (v.width > IG_REEL.maxWidth) errs.push(`reel is ${v.width}px wide; max ${IG_REEL.maxWidth}`);
  if (Math.abs(v.width / v.height - 9 / 16) > 0.02) errs.push(`reel is ${v.width}x${v.height}; use 9:16 (1080x1920) so it fills the screen`);
  if (p.fps < IG_REEL.minFps || p.fps > IG_REEL.maxFps) errs.push(`reel is ${p.fps.toFixed(2)} fps; must be ${IG_REEL.minFps} to ${IG_REEL.maxFps}`);
  if (a && (a.codec_name !== 'aac' || Number(a.sample_rate) > 48000)) errs.push('reel audio must be AAC at 48 kHz or less');
  return errs;
}

// Signed upload to Cloudinary. kind: 'image' | 'video'. Returns the public https URL.
export async function uploadCloudinary(file, { cloud, folder, publicId, kind = 'image' }) {
  const timestamp = Math.floor(Date.now() / 1000);
  const toSign = `folder=${folder}&overwrite=true&public_id=${publicId}&timestamp=${timestamp}`;
  const signature = createHash('sha1').update(toSign + cloud.secret).digest('hex');
  const form = new FormData();
  form.append('file', new Blob([readFileSync(file)], { type: kind === 'video' ? 'video/mp4' : 'image/jpeg' }), basename(file));
  form.append('api_key', cloud.key);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('overwrite', 'true');
  form.append('signature', signature);
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud.name}/${kind}/upload`, { method: 'POST', body: form });
  const json = await res.json();
  if (!json.secure_url) throw new Error(`Cloudinary upload failed for ${basename(file)}: ${json.error?.message || res.status}`);
  return json.secure_url;
}
