// Builds preview/contact.jpg (all slides on one sheet) and preview/swipe.mp4 (a swipe-through
// as a viewer sees it) from posts/<folder>/export/*.jpg (and NN.mp4 video slides). Needs ffmpeg on PATH.
// Usage: node scripts/preview.mjs posts/<folder> [secondsPerSlide=2.5]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
const per = parseFloat(process.argv[3] || '2.5');
const exp = join(dir || '', 'export');
if (!dir || !existsSync(exp)) { console.error('Run render first. Usage: node scripts/preview.mjs posts/<folder>'); process.exit(1); }
const files = readdirSync(exp).filter((f) => f.endsWith('.jpg')).sort().map((f) => join(exp, f));
const out = join(dir, 'preview');
mkdirSync(out, { recursive: true });
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' });

// Contact sheet: up to 5 per row
const cols = Math.min(5, files.length), rows = Math.ceil(files.length / cols);
ff([...files.flatMap((f) => ['-i', f]),
  '-filter_complex', files.map((_, i) => `[${i}:v]scale=324:405[s${i}]`).join(';') + ';' +
    files.map((_, i) => `[s${i}]`).join('') + `xstack=inputs=${files.length}:layout=` +
    files.map((_, i) => `${(i % cols) * 324}_${Math.floor(i / cols) * 405}`).join('|') + ':fill=black[out]',
  '-map', '[out]', '-frames:v', '1', '-q:v', '3', join(out, 'contact.jpg')]);

// Swipe-through MP4 with slide-left transitions. A video slide (export/NN.mp4) plays for 5 seconds.
const T = 0.35;
const items = files.map((f) => { const mp4 = f.replace(/\.jpg$/, '.mp4'); return existsSync(mp4) ? { f: mp4, video: true } : { f, video: false }; });
const dur = items.map((it) => (it.video ? Math.max(per * 2, 5) : per));
const inputs = items.flatMap((it, i) => (it.video
  ? ['-t', String(dur[i] + T), '-i', it.f]
  : ['-loop', '1', '-t', String(dur[i] + T), '-framerate', '30', '-i', it.f]));
let chain = items.map((_, i) => `[${i}:v]fps=30,scale=1080:1350,setsar=1,format=yuv420p,settb=AVTB[n${i}];`).join('');
// Transition i starts once slides 0..i-1 have had their time on the joined timeline.
let last = 'n0', at = 0;
for (let i = 1; i < items.length; i++) {
  at += dur[i - 1];
  chain += `[${last}][n${i}]xfade=transition=slideleft:duration=${T}:offset=${at.toFixed(2)}[x${i}];`;
  last = `x${i}`;
}
chain += `[${last}]format=yuv420p[v]`;
ff([...inputs, '-filter_complex', chain, '-map', '[v]', '-an',
  '-c:v', 'libx264', '-crf', '20', '-r', '30', '-movflags', '+faststart', join(out, 'swipe.mp4')]);
console.log(`Wrote ${join(out, 'contact.jpg')} and ${join(out, 'swipe.mp4')}`);
