// Fetches the video of one official X post for a trailer reel, and refuses anything that isn't official.
// Usage: node scripts/get-clip.mjs <x.com post URL or ID> [posts/<folder>]
//   Without a folder: prints who posted it, when, the text and the video length (a look before building).
//   With a folder: also saves the best MP4 to posts/<folder>/assets/clip.mp4.
// Only handles in config.json trailerClips.officialHandles pass, unless --user-sent is given (a link the user
// sent in chat; it must still be an official account, and you note that in facts.md).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const userSent = args.includes('--user-sent');
const [ref, dir] = args.filter((a) => !a.startsWith('--'));
const id = (ref || '').match(/(\d{15,22})/)?.[1];
if (!id) { console.error('Usage: node scripts/get-clip.mjs <x.com post URL or ID> [posts/<folder>] [--user-sent]'); process.exit(1); }
const qr = JSON.parse(readFileSync('config.json', 'utf8')).trailerClips || {};
const allow = (qr.officialHandles || []).map((h) => h.toLowerCase());

// X's public embed endpoint (the one tweet embeds use). The token is derived from the ID.
const token = ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, '');
const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=en&token=${token}`, { headers: { 'user-agent': 'Mozilla/5.0' } });
if (!r.ok) { console.error(`X returned HTTP ${r.status} for ${id}`); process.exit(1); }
const j = await r.json();
const handle = j.user?.screen_name || '?';
const vids = (j.mediaDetails || []).filter((m) => m.video_info);
const ageH = (Date.now() - new Date(j.created_at).getTime()) / 3600e3;
const ist = new Date(new Date(j.created_at).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
console.log(`Post: https://x.com/${handle}/status/${id}`);
console.log(`By: @${handle} (${j.user?.name || ''})${allow.includes(handle.toLowerCase()) ? ' - on the official list' : ' - NOT on the official list'}`);
console.log(`Posted: ${ist} IST (${ageH.toFixed(1)} h ago)`);
console.log(`Text: ${(j.text || '').replace(/\s+/g, ' ')}`);

const problems = [];
if (!allow.includes(handle.toLowerCase()) && !userSent) problems.push(`@${handle} is not in config.json trailerClips.officialHandles. Use only official accounts (studio, publisher, streamer, the show's own account). If it is the show's own official account, add it to the list first. Never a fan page's or news page's video.`);
if (!vids.length) problems.push('this post has no video');
const v = vids[0];
const sec = v ? v.video_info.duration_millis / 1000 : 0;
if (v) console.log(`Video: ${sec.toFixed(1)} s`);
if (sec > (qr.maxClipSec || 90)) console.log(`Note: longer than ${qr.maxClipSec || 90} s; set data-start/data-end in reel.html to the best 8-30 s.`);
if (ageH > (qr.clipMaxAgeHours || 12)) console.log(`Note: older than ${qr.clipMaxAgeHours || 12} h; a trailer reel should be fresh.`);
if (problems.length) { for (const p of problems) console.log('STOP  ' + p); process.exit(1); }
if (!dir) process.exit(0);

const best = v.video_info.variants.filter((x) => x.content_type === 'video/mp4').sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
const res = await fetch(best.url, { headers: { 'user-agent': 'Mozilla/5.0' } });
if (!res.ok) { console.error(`Video download failed: HTTP ${res.status}`); process.exit(1); }
mkdirSync(join(dir, 'assets'), { recursive: true });
const out = join(dir, 'assets', 'clip.mp4');
writeFileSync(out, Buffer.from(await res.arrayBuffer()));
console.log(`Saved ${out}${existsSync(out) ? '' : ' (missing?)'}. Record the post URL, handle and time in facts.md.`);
