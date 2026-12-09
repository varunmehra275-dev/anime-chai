// Creates posts/<YYYY-MM-DD>-<slug>/ from a template.
// Usage: node scripts/new-post.mjs "slug words"          (news card / card carousel, from templates/card)
//        node scripts/new-post.mjs --reel "slug words"   (trailer reel, from templates/reel)
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { istNow } from './lib/chrome.mjs';

const REEL = process.argv.includes('--reel');
const words = process.argv.slice(2).filter((a) => a !== '--reel').join(' ').trim();
if (!words) { console.error('Usage: node scripts/new-post.mjs [--reel] "slug words"'); process.exit(1); }
const slug = words.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
const folder = `${istNow().date}-${slug}`;
const dir = join('posts', folder);
if (existsSync(dir)) { console.error(`Already exists: ${dir}`); process.exit(1); }
cpSync(join('templates', REEL ? 'reel' : 'card'), dir, { recursive: true });
const meta = JSON.parse(readFileSync(join(dir, 'post.json'), 'utf8'));
meta.folder = folder;
writeFileSync(join(dir, 'post.json'), JSON.stringify(meta, null, 2) + '\n');
console.log(dir);
