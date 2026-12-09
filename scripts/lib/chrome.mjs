// Finds a local Chrome/Edge and launches it headless with puppeteer-core.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';

// CHROME_PATH from .env (cloud-setup.sh writes it), or the headless Chrome it installs under ~/.cache/ac-chrome.
const envChrome = (() => { try { return (readFileSync('.env', 'utf8').match(/^CHROME_PATH=(.+)$/m) || [])[1]; } catch { return null; } })();
const cachedChrome = (() => { const walk = (d, depth = 0) => { if (depth > 5 || !existsSync(d)) return null; for (const f of readdirSync(d)) { const p = join(d, f); if (f === 'chrome-headless-shell' && statSync(p).isFile()) return p; if (statSync(p).isDirectory()) { const r = walk(p, depth + 1); if (r) return r; } } return null; }; return walk(join(homedir(), '.cache', 'ac-chrome')); })();
import puppeteer from 'puppeteer-core';

const CANDIDATES = [
  process.env.CHROME_PATH,
  envChrome,
  cachedChrome,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

export function chromePath() {
  const p = CANDIDATES.find((c) => existsSync(c));
  if (!p) throw new Error('No Chrome or Edge found. Set CHROME_PATH in .env.');
  return p;
}

export async function launch() {
  return puppeteer.launch({
    executablePath: chromePath(),
    headless: true,
    args: [...(process.platform === 'linux' ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), '--allow-file-access-from-files', '--font-render-hinting=none', '--hide-scrollbars'],
  });
}

// Today's date in IST as YYYY-MM-DD, and a timestamp as "YYYY-MM-DD HH:MM".
export function istNow() {
  const d = new Date(Date.now() + 5.5 * 3600e3).toISOString();
  return { date: d.slice(0, 10), stamp: d.slice(0, 16).replace('T', ' ') };
}
