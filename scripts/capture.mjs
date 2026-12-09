// Screenshots a live source page at phone width with one phrase highlighted, so a "receipt"
// slide is readable on a phone. Saves the PNG and a JSON with the phrase's pixel box.
// Usage: node scripts/capture.mjs <url> "<exact phrase>" <out.png> [heightPx=700]
import { writeFileSync } from 'node:fs';
import { launch } from './lib/chrome.mjs';

const [url, phrase, out, h = '700'] = process.argv.slice(2);
if (!url || !phrase || !out) { console.error('Usage: node scripts/capture.mjs <url> "<phrase>" <out.png> [height]'); process.exit(1); }

const browser = await launch();
const page = await browser.newPage();
await page.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36');
await page.setViewport({ width: 430, height: 932, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await page.goto(url, { waitUntil: 'networkidle2', timeout: 60000 });
await new Promise((r) => setTimeout(r, 1500));

const box = await page.evaluate((phrase) => {
  const norm = (s) => s.replace(/\s+/g, ' ');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const t = norm(node.textContent);
    const idx = t.toLowerCase().indexOf(phrase.toLowerCase());
    if (idx === -1) continue;
    // Map normalized index back to raw text (close enough when whitespace is single)
    const raw = node.textContent;
    const start = raw.toLowerCase().indexOf(phrase.toLowerCase().split(' ')[0]);
    const range = document.createRange();
    range.setStart(node, Math.max(0, start === -1 ? idx : start));
    range.setEnd(node, Math.min(raw.length, (start === -1 ? idx : start) + phrase.length));
    const mark = document.createElement('mark');
    mark.style.cssText = 'background:#ff9933;color:#1a1206;padding:0 2px;border-radius:3px;';
    try { range.surroundContents(mark); } catch { return null; }
    mark.scrollIntoView({ block: 'center' });
    const b = mark.getBoundingClientRect();
    return { x: b.x, y: b.y + window.scrollY, width: b.width, height: b.height, scrollY: window.scrollY };
  }
  return null;
}, phrase);

if (!box) { console.error('Phrase not found on the page (it may span several elements). Try a shorter exact phrase.'); await browser.close(); process.exit(2); }
const height = parseInt(h, 10);
const clipY = Math.max(0, box.y - height / 2 + box.height / 2);
await page.screenshot({ path: out, clip: { x: 0, y: clipY, width: 430, height }, captureBeyondViewport: true });
writeFileSync(out.replace(/\.\w+$/, '.json'), JSON.stringify({ url, phrase, capturedAt: new Date().toISOString(), box }, null, 2));
await browser.close();
console.log(`Saved ${out} (${430 * 3}x${height * 3}px)`);
