// Finds the most-upvoted fan theories and character stories for the page's anime on Reddit, via the
// Apify actor automation-lab/reddit-scraper (needs APIFY_TOKEN in .env). Results are cached in
// runs/theories.json and refreshed at most once every 20 h, so cost stays near $0.08/day
// (about $2.50/month, inside Apify's free $5 credit).
// Usage: node --env-file=.env scripts/reddit-theories.mjs [--refresh] [--show "One Piece"] [--json]
// Reddit posts are leads, never copy: write our own summary, credit u/<author> on r/<sub>,
// label it FAN THEORY, put spoiler warnings first, skip anything already in runs/ledger.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const SUBS = {
  'Death Note': 'deathnote', 'Naruto': 'Naruto', 'One Piece': 'OnePiece', 'Demon Slayer': 'KimetsuNoYaiba',
  'Jujutsu Kaisen': 'JuJutsuKaisen', 'Attack on Titan': 'ShingekiNoKyojin', 'Spy x Family': 'SpyxFamily',
  'Sakamoto Days': 'SakamotoDays', 'My Hero Academia': 'BokuNoHeroAcademia',
  'Assassination Classroom': 'AssassinationClassroom', 'One Punch Man': 'OnePunchMan',
};
const CACHE = 'runs/theories.json';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const ONLY = arg('--show', null), JSON_OUT = process.argv.includes('--json');

let cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : null;
const stale = !cache || Date.now() - Date.parse(cache.fetchedAt) > 20 * 3600e3;
if (stale || process.argv.includes('--refresh')) {
  const token = process.env.APIFY_TOKEN;
  if (!token) { console.error('APIFY_TOKEN missing from .env'); process.exit(1); }
  const q = encodeURIComponent('theory OR foreshadowing OR backstory OR "character analysis" OR hidden');
  const urls = Object.values(SUBS).map((s) => `https://www.reddit.com/r/${s}/search/?q=${q}&restrict_sr=1&sort=top&t=month`);
  const r = await fetch(`https://api.apify.com/v2/acts/automation-lab~reddit-scraper/run-sync-get-dataset-items?timeout=280&token=${token}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ urls, sort: 'top', timeFilter: 'month', maxPostsPerSource: 6, includeComments: false, includeNsfw: false }),
  });
  if (!r.ok) { console.error(`Apify HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`); if (!cache) process.exit(1); }
  else {
    const showOf = Object.fromEntries(Object.entries(SUBS).map(([k, v]) => [v.toLowerCase(), k]));
    const items = (await r.json()).filter((p) => p.type === 'post' && p.title && !p.isStickied && !p.isNSFW);
    const seen = new Set();
    const posts = items.filter((p) => !seen.has(p.id) && seen.add(p.id))
      .filter((p) => !/^(one piece: )?chapter \d+$/i.test(p.title.trim()) && !/discussion thread|weekly|megathread/i.test(p.title))
      .map((p) => ({
        show: showOf[(p.subreddit || '').toLowerCase()] || p.subreddit, sub: p.subreddit, id: p.id,
        title: p.title.replace(/​/g, '').trim(), author: p.author, score: p.score, comments: p.numComments,
        spoiler: !!p.isSpoiler, created: (p.createdAt || '').slice(0, 10), url: p.permalink || p.url,
        isSelf: !!p.isSelf, text: (p.selfText || '').replace(/\s+/g, ' ').slice(0, 1500),
      }));
    cache = { fetchedAt: new Date().toISOString(), posts };
    writeFileSync(CACHE, JSON.stringify(cache, null, 2));
  }
}

const ledger = existsSync('runs/ledger.json') ? readFileSync('runs/ledger.json', 'utf8') : '';
const list = cache.posts
  .filter((p) => !ONLY || p.show.toLowerCase() === ONLY.toLowerCase())
  .filter((p) => !ledger.includes(p.id)) // already turned into a post
  .sort((a, b) => (b.score + 3 * b.comments) - (a.score + 3 * a.comments));
if (JSON_OUT) { console.log(JSON.stringify(list.slice(0, 25), null, 2)); process.exit(0); }
console.log(`Fan theories and character stories (top of the month, fetched ${cache.fetchedAt.slice(0, 16)}Z): ${list.length} unused\n`);
for (const p of list.slice(0, 20)) {
  console.log(`[${p.show}] ${p.score}↑ ${p.comments}💬 ${p.spoiler ? 'SPOILER ' : ''}r/${p.sub} · u/${p.author} · ${p.created} · id ${p.id}\n  ${p.title}\n  ${p.url}\n  ${p.text ? p.text.slice(0, 200) + '…' : '(image or link post: open it to read)'}\n`);
}
