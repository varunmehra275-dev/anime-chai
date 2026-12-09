// Builds a trailer reel: posts/<folder>/reel/reel.mp4 (1080x1920) + reel/cover.jpg from reel.html.
// The page is rendered once as a transparent overlay with a hole where .clip is; ffmpeg plays the clip
// in that hole (scaled to fill, centre-cropped) with its own sound, and lays the overlay on top.
// Usage: node scripts/reel.mjs posts/<folder> [--allow-placeholders]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { launch } from './lib/chrome.mjs';
import { probe, checkIgReel } from './lib/media.mjs';

const dir = process.argv[2];
const allowPh = process.argv.includes('--allow-placeholders');
if (!dir || !existsSync(join(dir, 'reel.html'))) { console.error('Usage: node scripts/reel.mjs posts/<folder>'); process.exit(1); }
const out = join(dir, 'reel'); mkdirSync(out, { recursive: true });
const errors = [], warns = [];

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve(dir, 'reel.html')).href, { waitUntil: 'networkidle0' });
await page.evaluate(async () => { await document.fonts.ready; });
const info = await page.evaluate((allowPh) => {
  const s = document.querySelector('.slide.reel'), c = s.querySelector('.clip');
  const sr = s.getBoundingClientRect(), r = c.getBoundingClientRect();
  const errs = [];
  if (!allowPh && /\[[^\]]+\]/.test(s.innerText)) errs.push('[bracketed] template text left in reel.html');
  const top = s.querySelector('.r-top h1')?.getBoundingClientRect();
  if (top && top.top < 200) errs.push('hook text runs too high (Instagram UI covers the top); shorten it');
  return { x: Math.round(r.left - sr.left), y: Math.round(r.top - sr.top), w: Math.round(r.width), h: Math.round(r.height),
    src: c.dataset.video, start: c.dataset.start || '0', end: c.dataset.end || '', errs };
}, allowPh);
errors.push(...info.errs);
const slide = await page.$('.slide.reel');
await slide.screenshot({ path: join(out, 'cover.jpg'), type: 'jpeg', quality: 92 });
const { x, y, w, h } = info, W = 1080, H = 1920;
await page.addStyleTag({ content: `html,body{background:transparent!important}
  .slide.reel{background:transparent!important}
  .slide.reel::before{content:"";position:absolute;inset:0;z-index:0;background:var(--bg);
    clip-path:polygon(evenodd,0 0,${W}px 0,${W}px ${H}px,0 ${H}px,0 0,${x}px ${y}px,${x + w}px ${y}px,${x + w}px ${y + h}px,${x}px ${y + h}px,${x}px ${y}px)}
  .clip{background:transparent!important}.clip img{visibility:hidden}` });
const overlay = join(out, 'overlay.png');
await slide.screenshot({ path: overlay, type: 'png', omitBackground: true });
await browser.close();

const src = resolve(dir, info.src || '');
if (!info.src || !existsSync(src)) errors.push(`clip not found (${info.src})`);
let seconds = 0, sound = false;
if (!errors.length) {
  const p = probe(src); sound = !!p.audio;
  const fps = p.fps >= 23 && p.fps <= 60 ? p.fpsRaw : '30';
  const ins = ['-ss', info.start, ...(info.end ? ['-to', info.end] : []), '-i', src, '-loop', '1', '-i', overlay];
  if (!sound) ins.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000');
  const filter = `[0:v]fps=${fps},scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},setsar=1[v];` +
    `color=c=0x08080a:s=${W}x${H}:r=${fps}[bg];[bg][v]overlay=${x}:${y}:shortest=1[b];[b][1:v]overlay=0:0:shortest=1,format=yuv420p[o]`;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...ins, '-filter_complex', filter, '-map', '[o]', '-map', sound ? '0:a' : '2:a',
    '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'medium', '-crf', '20', '-maxrate', '10M', '-bufsize', '20M',
    '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest', '-movflags', '+faststart', join(out, 'reel.mp4')], { stdio: 'inherit' });
  errors.push(...checkIgReel(join(out, 'reel.mp4')));
  seconds = probe(join(out, 'reel.mp4')).duration;
  if (seconds > 60) warns.push(`reel is ${seconds.toFixed(0)}s; news reels do best at 8 to 30 s`);
}
const caption = existsSync(join(dir, 'caption.txt')) ? readFileSync(join(dir, 'caption.txt'), 'utf8').trim() : '';
if (!caption) errors.push('caption.txt is empty');
if (!allowPh && /\[[^\]]+\]/.test(caption)) errors.push('caption still has [bracketed] template text');
writeFileSync(join(dir, 'check.json'), JSON.stringify({ folder: dir, type: 'reel', seconds: +seconds.toFixed(1), sound, errors, warnings: warns }, null, 2) + '\n');
console.log(`Reel: ${join(out, 'reel.mp4')} (${seconds.toFixed(1)}s, sound ${sound ? 'from clip' : 'silent'}) + cover.jpg`);
for (const e of errors) console.log('ERROR  ' + e);
for (const wn of warns) console.log('WARN   ' + wn);
if (!errors.length) console.log('Check passed.');
process.exit(errors.length ? 1 : 0);
