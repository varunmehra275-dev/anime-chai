// Renders brand/logo/logo.html to PNGs: 1080 (Instagram profile picture), 320 and a transparent-corner version.
// Usage: node scripts/logo.mjs
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { launch } from './lib/chrome.mjs';

const browser = await launch();
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 1 });
await page.goto(pathToFileURL(resolve('brand/logo/logo.html')).href, { waitUntil: 'networkidle0' });
await page.evaluate(() => document.fonts.ready);
const el = await page.$('#logo');
await el.screenshot({ path: 'brand/logo/anime-chai-logo-1080.png', omitBackground: true });
await page.setViewport({ width: 1080, height: 1080, deviceScaleFactor: 320 / 1080 });
await el.screenshot({ path: 'brand/logo/anime-chai-logo-320.png', omitBackground: true });
await browser.close();
console.log('Saved brand/logo/anime-chai-logo-1080.png and anime-chai-logo-320.png');
