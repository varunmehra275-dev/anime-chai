// Renders every .slide in posts/<folder>/slides.html to export/NN.jpg (1080x1350) and runs the checks.
// Exit code 1 if any ERROR. Usage: node scripts/render.mjs posts/<folder> [--allow-placeholders]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch } from './lib/chrome.mjs';

const dir = process.argv[2];
const allowPh = process.argv.includes('--allow-placeholders');
if (!dir || !existsSync(join(dir, 'slides.html'))) { console.error('Usage: node scripts/render.mjs posts/<folder>'); process.exit(1); }
const outDir = join(dir, 'export');
rmSync(outDir, { recursive: true, force: true }); mkdirSync(outDir, { recursive: true });

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve(dir, 'slides.html')).href, { waitUntil: 'networkidle0' });
await page.evaluate(async () => { await document.fonts.ready; });

const report = await page.evaluate((allowPh) => {
  const errors = [], warns = [];
  const slides = [...document.querySelectorAll('.slide')];
  if (slides.length < 1 || slides.length > 10) errors.push(`${slides.length} slides; 1 (single image) to 10 (carousel)`);
  slides.forEach((s, i) => {
    const n = i + 1, r = s.getBoundingClientRect();
    const copy = s.querySelector('.copy'), take = s.querySelector('.chai-take');
    s.querySelectorAll('h1,.dek,.tag,.ct-line,.credit').forEach((el) => {
      const b = el.getBoundingClientRect(); if (!b.width) return;
      if (b.left < r.left - 1 || b.right > r.right + 1 || b.top < r.top - 1 || b.bottom > r.bottom + 1) errors.push(`slide ${n}: text off canvas "${el.textContent.trim().slice(0, 40)}"`);
    });
    if (copy && copy.getBoundingClientRect().top < r.top + 560) warns.push(`slide ${n}: headline block starts high (covers the art); cut words or use h1 class "s"`);
    if (!take) warns.push(`slide ${n}: no chai take sticker (our voice); add one unless the story is sad news`);
    if (take && copy) { const a = take.getBoundingClientRect(), c = copy.getBoundingClientRect(); if (a.bottom > c.top - 10) errors.push(`slide ${n}: chai take overlaps the headline; move it up (class "top") or shorten the headline`); }
    if (take) { const w = take.querySelector('.ct-line')?.textContent.trim().split(/\s+/).length || 0; if (w > 10) warns.push(`slide ${n}: chai take is ${w} words; keep it 8 or less`); }
    const h1 = s.querySelector('h1');
    if (h1) {
      const lines = Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight));
      if (lines > 5) errors.push(`slide ${n}: headline runs ${lines} lines; 4 max`); else if (lines > 4) warns.push(`slide ${n}: headline is ${lines} lines; 4 reads better`);
      if (h1.querySelectorAll('.hl').length > 1) warns.push(`slide ${n}: more than one yellow phrase`);
      if (h1.querySelectorAll('.box').length > 1) warns.push(`slide ${n}: more than one red box`);
    }
    s.querySelectorAll('img').forEach((img) => {
      if (!img.complete || img.naturalWidth === 0) errors.push(`slide ${n}: image failed to load (${img.getAttribute('src')})`);
      else if (img.naturalWidth < img.getBoundingClientRect().width * 0.7) warns.push(`slide ${n}: low-res image ${img.getAttribute('src')} (${img.naturalWidth}px wide)`);
    });
    if (!allowPh && /\[[^\]]+\]|TODO|lorem ipsum/i.test(s.innerText)) errors.push(`slide ${n}: [bracketed] template text left in`);
    if (!s.querySelector('.credit') || !s.querySelector('.credit').textContent.trim()) warns.push(`slide ${n}: no art credit`);
  });
  return { count: slides.length, errors, warns };
}, allowPh);

const caption = existsSync(join(dir, 'caption.txt')) ? readFileSync(join(dir, 'caption.txt'), 'utf8').trim() : '';
if (!caption) report.errors.push('caption.txt is empty');
if (caption.length > 2200) report.errors.push(`caption is ${caption.length} chars; max 2200`);
const tags = (caption.match(/#\w+/g) || []).length;
if (tags > 30) report.errors.push(`${tags} hashtags; max 30`); else if (tags > 8) report.warns.push(`${tags} hashtags; 4 to 6 reads better`);
if (!allowPh && /\[[^\]]+\]/.test(caption)) report.errors.push('caption still has [bracketed] template text');
if (caption && !/^Source/im.test(caption)) report.warns.push('caption has no "Source:" line');
const facts = existsSync(join(dir, 'facts.md')) ? readFileSync(join(dir, 'facts.md'), 'utf8') : '';
if (!allowPh && !/https?:\/\//.test(facts)) report.errors.push('facts.md has no source URLs');

const handles = await page.$$('.slide');
for (let i = 0; i < handles.length; i++) await handles[i].screenshot({ path: join(outDir, `${String(i + 1).padStart(2, '0')}.jpg`), type: 'jpeg', quality: 93 });
await browser.close();

writeFileSync(join(dir, 'check.json'), JSON.stringify({ folder: dir, slides: report.count, errors: report.errors, warnings: report.warns }, null, 2) + '\n');
console.log(`Rendered ${report.count} slide(s) to ${outDir}`);
for (const e of report.errors) console.log('ERROR  ' + e);
for (const w of report.warns) console.log('WARN   ' + w);
if (!report.errors.length) console.log(report.warns.length ? 'Check passed with warnings.' : 'Check passed.');
process.exit(report.errors.length ? 1 : 0);
