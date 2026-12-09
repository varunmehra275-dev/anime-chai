// Publishes one rendered card (single image), card carousel, or trailer Reel (post.json "publishAs": "reel") to Instagram through the Graph API.
// A Reel uploads reel/reel.mp4 with reel/cover.jpg (built by scripts/reel.mjs) as one REELS container.
// DRY RUN by default: checks everything and posts nothing. Add --publish to post.
//
//   node --env-file=.env scripts/publish.mjs posts/<folder>            # dry run
//   node --env-file=.env scripts/publish.mjs posts/<folder> --publish  # real post
//
// Flow: slides -> Cloudinary (public URLs) -> IG child containers -> CAROUSEL container
//       (a slide with export/NN.mp4 next to NN.jpg goes up as a VIDEO item; render.mjs builds it)
//       -> media_publish -> permalink. Writes posts/<folder>/publish.json and runs/ledger.json.
// Guards: approved status, clean render check, 2-10 slides, caption limits, caps from config.json,
//         quiet hours, IG publishing quota, ledger (never posts the same folder twice),
//         and a check of recent posts before every retry so a failed-but-live attempt is not reposted.
import { checkIgVideo, checkIgReel, uploadCloudinary } from './lib/media.mjs';
import { serverNow } from './lib/clock.mjs';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';

const dir = process.argv[2];
const PUBLISH = process.argv.includes('--publish');
if (!dir) { console.error('Usage: node --env-file=.env scripts/publish.mjs posts/<folder> [--publish]'); process.exit(1); }

const env = process.env;
const V = env.GRAPH_API_VERSION || 'v21.0';
const G = `https://graph.facebook.com/${V}`;
const config = JSON.parse(readFileSync('config.json', 'utf8'));
const LEDGER = join('runs', 'ledger.json');
mkdirSync('runs', { recursive: true });
const ledger = existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : {};
const saveLedger = () => writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
const folder = basename(dir);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const istParts = (d = new Date()) => { const s = new Date(d.getTime() + 5.5 * 3600e3).toISOString(); return { date: s.slice(0, 10), hm: s.slice(11, 16), stamp: s.slice(0, 16).replace('T', ' ') }; };

async function graph(path, params = {}, method = 'GET') {
  const body = new URLSearchParams({ ...params, access_token: env.META_ACCESS_TOKEN });
  const url = method === 'GET' ? `${G}/${path}?${body}` : `${G}/${path}`;
  const res = await fetch(url, method === 'GET' ? {} : { method, body });
  const json = await res.json();
  if (json.error) { const e = new Error(`${json.error.message} (code ${json.error.code}${json.error.error_subcode ? '/' + json.error.error_subcode : ''})`); e.graph = json.error; throw e; }
  return json;
}

// ---------- Checks (all run in dry run and before a real post) ----------
const errors = [], warns = [];
const meta = existsSync(join(dir, 'post.json')) ? JSON.parse(readFileSync(join(dir, 'post.json'), 'utf8')) : null;
if (!meta) errors.push('post.json missing');
else {
  // Manual mode: only the user approves. Auto mode (the user's standing approval): the routine approves its
  // own build after a clean render check, and records it in approvedAt.
  const who = config.approvalMode === 'auto' ? 'the routine sets it after a clean render check (auto mode)' : 'set only after the user approves in the tracker';
  if (meta.status !== 'Approved') errors.push(`post.json status is "${meta.status}"; it must be "Approved" (${who})`);
  else if (!meta.approvedAt) errors.push('post.json is Approved but has no approvedAt; record who approved it and when');
  if (meta.beforePosting) errors.push(`open item in post.json beforePosting: ${meta.beforePosting}`);
}
const check = existsSync(join(dir, 'check.json')) ? JSON.parse(readFileSync(join(dir, 'check.json'), 'utf8')) : null;
if (!check) errors.push('no check.json; run scripts/render.mjs first');
else if (check.errors.length) errors.push(`render check has ${check.errors.length} error(s); fix and re-render`);
const exp = join(dir, 'export');
const slides = existsSync(exp) ? readdirSync(exp).filter((f) => /\.jpe?g$/i.test(f)).sort() : [];
const REEL = meta?.publishAs === 'reel';
// One card in export/ posts as a single image; 2 to 10 post as a carousel.
const CARD = !REEL && slides.length === 1; // one rendered card = a single image post
const reelDir = join(dir, 'reel');
if (!REEL && !CARD && (slides.length < 2 || slides.length > 10)) errors.push(`${slides.length} slides in export/; Instagram carousels take 2 to 10`);
if (REEL) {
  if (!existsSync(join(reelDir, 'reel.mp4')) || !existsSync(join(reelDir, 'cover.jpg'))) errors.push('publishAs is "reel" but reel/reel.mp4 or reel/cover.jpg is missing; run scripts/reel.mjs');
  else for (const e of checkIgReel(join(reelDir, 'reel.mp4'))) errors.push(`reel: ${e}`);
}
// Each slide is its NN.jpg, or its NN.mp4 when render.mjs built one (a video slide).
// A Reel has two uploads instead: the video and its cover.
const items = REEL ? [{ file: 'reel.mp4', kind: 'video', path: join(reelDir, 'reel.mp4') }, { file: 'cover.jpg', kind: 'image', path: join(reelDir, 'cover.jpg') }] : slides.map((f) => {
  const mp4 = f.replace(/\.jpe?g$/i, '.mp4');
  return existsSync(join(exp, mp4)) ? { file: mp4, kind: 'video' } : { file: f, kind: 'image' };
});
if (!REEL) for (const it of items.filter((x) => x.kind === 'video')) for (const e of checkIgVideo(join(exp, it.file))) errors.push(`video slide: ${e}`);
const caption = existsSync(join(dir, 'caption.txt')) ? readFileSync(join(dir, 'caption.txt'), 'utf8').trim() : '';
if (!caption) errors.push('caption.txt is empty');
if (caption.length > 2200) errors.push(`caption is ${caption.length} chars; max 2200`);
if ((caption.match(/#\w+/g) || []).length > 30) errors.push('more than 30 hashtags');

// Ledger
const led = ledger[folder];
if (led?.status === 'published') errors.push(`already published (${led.permalink}); the ledger never posts a folder twice`);

// Caps and quiet hours (IST)
// Real time from a server, not the PC clock (which has run hours wrong): quiet hours, gaps and caps use it.
const clock = await serverNow();
const now = clock.now, ist = istParts(now);
if (Math.abs(clock.skewMin) > 5) warns.push(`this PC's clock is off by ${clock.skewMin} min; using ${clock.source} time instead. Turn on "Set time automatically" in Windows Settings.`);
const published = Object.values(ledger).filter((l) => l.status === 'published' && l.publishedAt);
const today = published.filter((l) => istParts(new Date(l.publishedAt)).date === ist.date).length;
if (today >= config.caps.maxPostsPerDay) errors.push(`daily cap reached (${today}/${config.caps.maxPostsPerDay} today)`);
const last = published.map((l) => new Date(l.publishedAt)).sort((a, b) => b - a)[0];
if (last) {
  const hrs = (now - last) / 3600e3;
  if (hrs < config.caps.minHoursBetweenPosts) errors.push(`last post was ${Math.round(hrs * 60)} min ago; minimum gap is ${Math.round(config.caps.minHoursBetweenPosts * 60)} min`);
}
const { start, end } = config.caps.quietHoursIst;
const inQuiet = start > end ? (ist.hm >= start || ist.hm < end) : (ist.hm >= start && ist.hm < end);
if (inQuiet) errors.push(`quiet hours (${start} to ${end} IST); it is ${ist.hm} IST`);

// Keys
for (const k of ['META_ACCESS_TOKEN', 'IG_USER_ID']) if (!env[k]) errors.push(`${k} missing from .env`);
const cloud = { name: env.CLOUDINARY_CLOUD_NAME, key: env.CLOUDINARY_API_KEY, secret: env.CLOUDINARY_API_SECRET };
if (!cloud.name || !cloud.key || !cloud.secret) errors.push('Cloudinary keys missing from .env (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET); slides need public URLs');
if (env.META_TOKEN_EXPIRES && new Date(env.META_TOKEN_EXPIRES) - now < 7 * 86400e3) warns.push('Meta token expires within 7 days; run scripts/refresh-token.mjs');

// Live API checks (read-only)
let followersAtPost = null;
if (env.META_ACCESS_TOKEN && env.IG_USER_ID) {
  try {
    const acct = await graph(env.IG_USER_ID, { fields: 'username,followers_count,media_count' });
    followersAtPost = acct.followers_count;
    console.log(`Account: @${acct.username} · ${acct.followers_count} followers · ${acct.media_count} posts`);
  } catch (e) { errors.push(`Instagram account check failed: ${e.message}`); }
  try {
    const q = await graph(`${env.IG_USER_ID}/content_publishing_limit`, { fields: 'quota_usage,config' });
    const d = q.data?.[0];
    if (d) { console.log(`Publishing quota: ${d.quota_usage}/${d.config?.quota_total} in the last 24h`); if (d.quota_usage >= d.config?.quota_total) errors.push('Instagram publishing quota used up'); }
  } catch (e) { warns.push(`quota check failed: ${e.message}`); }
}

console.log(`\n${PUBLISH ? 'PUBLISH' : 'DRY RUN'}: ${folder}`);
console.log(REEL ? 'Type: REEL (reel/reel.mp4 with reel/cover.jpg)' : CARD ? 'Type: NEWS CARD (1 image)' : `Slides: ${items.length} (${items.map((x) => x.file).join(', ')})`);
console.log(`Caption: ${caption.length} chars, ${(caption.match(/#\w+/g) || []).length} hashtags`);
console.log(`Time: ${ist.stamp} IST · posts today: ${today}/${config.caps.maxPostsPerDay}`);
for (const w of warns) console.log('WARN   ' + w);
for (const e of errors) console.log('ERROR  ' + e);
if (errors.length) { console.log(`\nNot ready: ${errors.length} problem(s). Nothing was posted.`); process.exit(1); }
if (!PUBLISH) { console.log('\nDry run passed. Nothing was posted. Re-run with --publish to post.'); process.exit(0); }

// ---------- Publish ----------
const upload = (it) => uploadCloudinary(it.path || join(exp, it.file), { cloud, folder: `anime-chai/${folder}`, publicId: (REEL ? 'reel-' : '') + it.file.replace(/\.\w+$/, ''), kind: it.kind });

async function findLive() {
  // Match on the caption's first 120 characters among the latest posts.
  const recent = await graph(`${env.IG_USER_ID}/media`, { fields: 'id,caption,permalink,timestamp', limit: '10' });
  const head = caption.slice(0, 120);
  return (recent.data || []).find((m) => (m.caption || '').slice(0, 120) === head) || null;
}

async function waitFinished(id, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const s = await graph(id, { fields: 'status_code' });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error(`container ${id} status ${s.status_code}`);
    await sleep(3000);
  }
  throw new Error(`container ${id} not ready after ${tries * 3}s`);
}

ledger[folder] = { ...(led || {}), status: 'publishing', startedAt: now.toISOString(), attempts: (led?.attempts || 0) };
saveLedger();

let urls = led?.imageUrls;
const cacheOk = urls && urls.length === items.length && urls.every((u, i) => /\.mp4$/i.test(u) === (items[i].kind === 'video'));
if (!cacheOk) {
  urls = [];
  for (const it of items) { urls.push(await upload(it)); console.log(`uploaded ${it.file}`); }
  ledger[folder].imageUrls = urls; saveLedger();
}

const DELAYS = [0, 120e3, 240e3]; // three tries over about six minutes
let result = null, lastErr = null;
for (let attempt = 0; attempt < DELAYS.length && !result; attempt++) {
  if (DELAYS[attempt]) { console.log(`retrying in ${DELAYS[attempt] / 1000}s...`); await sleep(DELAYS[attempt]); }
  ledger[folder].attempts++; saveLedger();
  try {
    const live = await findLive();
    if (live) { console.log('found the post already live; not posting again'); result = live; break; }
    if (REEL) {
      // One REELS container: video, cover and caption. share_to_feed puts it on the grid as well as the Reels tab.
      const c = await graph(`${env.IG_USER_ID}/media`, { media_type: 'REELS', video_url: urls[0], cover_url: urls[1], caption, share_to_feed: 'true' }, 'POST');
      await waitFinished(c.id, 100);
      const pub = await graph(`${env.IG_USER_ID}/media_publish`, { creation_id: c.id }, 'POST');
      result = await graph(pub.id, { fields: 'id,permalink,timestamp' });
      break;
    }
    if (CARD) {
      if (items[0].kind !== 'image') throw new Error('a news card must be an image');
      const c = await graph(`${env.IG_USER_ID}/media`, { image_url: urls[0], caption }, 'POST');
      await waitFinished(c.id, 20);
      const pub = await graph(`${env.IG_USER_ID}/media_publish`, { creation_id: c.id }, 'POST');
      result = await graph(pub.id, { fields: 'id,permalink,timestamp' });
      break;
    }
    const children = [];
    for (let i = 0; i < urls.length; i++) {
      const params = items[i].kind === 'video'
        ? { media_type: 'VIDEO', video_url: urls[i], is_carousel_item: 'true' }
        : { image_url: urls[i], is_carousel_item: 'true' };
      const c = await graph(`${env.IG_USER_ID}/media`, params, 'POST');
      children.push(c.id);
    }
    // Instagram needs time to process a video: allow up to 5 minutes for those.
    for (let i = 0; i < children.length; i++) await waitFinished(children[i], items[i].kind === 'video' ? 100 : 20);
    const parent = await graph(`${env.IG_USER_ID}/media`, { media_type: 'CAROUSEL', children: children.join(','), caption }, 'POST');
    await waitFinished(parent.id);
    const pub = await graph(`${env.IG_USER_ID}/media_publish`, { creation_id: parent.id }, 'POST');
    result = await graph(pub.id, { fields: 'id,permalink,timestamp' });
  } catch (e) {
    lastErr = e; console.log(`attempt ${attempt + 1} failed: ${e.message}`);
  }
}

if (!result) {
  ledger[folder].status = 'failed'; ledger[folder].lastError = lastErr?.message; saveLedger();
  console.log('\nPublish FAILED after 3 attempts. Nothing is live (checked). See runs/ledger.json.');
  process.exit(2);
}

const out = { folder, igMediaId: result.id, igUrl: result.permalink, publishedAt: result.timestamp || new Date().toISOString(), postedAtIst: istParts(new Date(result.timestamp || Date.now())).stamp, followersAtPost, type: REEL ? 'reel' : CARD ? 'card' : 'carousel', slides: REEL ? slides.length : items.length, videoSlides: REEL ? [] : items.filter((x) => x.kind === 'video').map((x) => x.file) };
ledger[folder] = { ...ledger[folder], status: 'published', mediaId: result.id, permalink: result.permalink, publishedAt: out.publishedAt };
saveLedger();
writeFileSync(join(dir, 'publish.json'), JSON.stringify(out, null, 2) + '\n');
meta.status = 'Posted'; writeFileSync(join(dir, 'post.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('\nPUBLISHED ' + result.permalink);
console.log('TRACKER (Posts tab) ' + JSON.stringify({ B: 'Posted', N: out.igMediaId, O: out.igUrl, P: out.postedAtIst, Q: out.followersAtPost }));
