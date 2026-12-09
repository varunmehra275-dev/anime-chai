// Fetches the full-size image(s) of one official X post (key visual, teaser visual), no login needed.
// Usage: node scripts/get-art.mjs <x.com post URL or ID> [posts/<folder>] [--n 1] [--user-sent]
//   Without a folder: prints who posted it, when, the text and the image URLs.
//   With a folder: saves image n (default 1) to posts/<folder>/assets/art.jpg.
// Only handles in config.json trailerClips.officialHandles pass, unless --user-sent (an official account the
// user sent in chat; note it in facts.md).
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const flag = (k) => { const i = args.indexOf(k); return i > -1 ? args[i + 1] : null; };
const userSent = args.includes('--user-sent');
const n = parseInt(flag('--n') || '1', 10);
const [ref, dir] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--n');
const id = (ref || '').match(/(\d{15,22})/)?.[1];
if (!id) { console.error('Usage: node scripts/get-art.mjs <x.com post URL or ID> [posts/<folder>] [--n 1] [--user-sent]'); process.exit(1); }
const allow = ((JSON.parse(readFileSync('config.json', 'utf8')).trailerClips || {}).officialHandles || []).map((h) => h.toLowerCase());

const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${token}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
if (!r.ok) { console.error(`X returned HTTP ${r.status} for ${id}`); process.exit(1); }
const j = await r.json();
const handle = j.user?.screen_name || '?';
const official = allow.includes(handle.toLowerCase());
const photos = (j.mediaDetails || []).filter((m) => m.type === 'photo').map((m) => {
  const u = new URL(m.media_url_https); const ext = u.pathname.split('.').pop();
  return `${u.origin}${u.pathname.replace(/\.\w+$/, '')}?format=${ext === 'png' ? 'png' : 'jpg'}&name=orig`;
});
console.log(`Post: https://x.com/${handle}/status/${id}`);
console.log(`By: @${handle} (${j.user?.name || ''})${official ? ' - on the official list' : ' - NOT on the official list'}`);
console.log(`Posted: ${new Date(new Date(j.created_at).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')} IST`);
console.log(`Text: ${(j.text || '').replace(/\s+/g, ' ').slice(0, 300)}`);
photos.forEach((p, i) => console.log(`Image ${i + 1}: ${p}`));
if (!dir) process.exit(0);
if (!official && !userSent) { console.error(`Refused: @${handle} is not in config.json trailerClips.officialHandles.`); process.exit(1); }
if (!photos[n - 1]) { console.error(`No image ${n} on this post.`); process.exit(1); }
const img = await fetch(photos[n - 1], { headers: { 'user-agent': 'Mozilla/5.0' } });
if (!img.ok) { console.error(`Image download failed: HTTP ${img.status}`); process.exit(1); }
const out = join(dir, 'assets');
if (!existsSync(out)) mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'art.jpg'), Buffer.from(await img.arrayBuffer()));
console.log(`Saved ${join(out, 'art.jpg')} (from @${handle}). Put the source and the credit printed on the visual in facts.md.`);
