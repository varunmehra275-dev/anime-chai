// What just broke in anime: headlines from ANN, Crunchyroll News, MyAnimeList, Anime Corner, Otaku USA
// in the last N hours, newest first, grouped when several outlets carry the same story. Free, no keys.
// Usage: node scripts/fresh-news.mjs [--hours 12] [--json]
const FEEDS = [
  ['ANN', 'https://www.animenewsnetwork.com/all/rss.xml?ann-edition=in'],
  ['Crunchyroll', 'https://cr-news-api-service.prd.crunchyrollsvc.com/v1/en-US/rss'],
  ['MAL', 'https://myanimelist.net/rss/news.xml'],
  ['AnimeCorner', 'https://animecorner.me/feed/'],
  ['OtakuUSA', 'https://otakuusamagazine.com/feed/'],
];
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > -1 ? process.argv[i + 1] : d; };
const HOURS = parseFloat(arg('--hours', '12'));
const JSON_OUT = process.argv.includes('--json');
const dec = (s) => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#039;|&#39;|&rsquo;|&#8217;/g, "'").replace(/&quot;|&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"').replace(/&#8211;|&ndash;/g, '-').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}[^>]*>([^]*?)</${t}>`)); return m ? dec(m[1]) : ''; };
const ist = (d) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 16).replace('T', ' ');
const STOP = new Set('the a an of to in on for and is are with as at by from its it new anime season film movie tv series manga announced reveals revealed gets trailer visual video promo key cast more first premiere premieres 2026 2027 part'.split(' '));
const keys = (t) => new Set(t.toLowerCase().replace(/'s/g, '').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));

const items = [];
await Promise.all(FEEDS.map(async ([name, url]) => {
  try {
    const xml = await (await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (news reader)' }, signal: AbortSignal.timeout(20000) })).text();
    for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/g)) {
      const x = m[0], d = new Date(tag(x, 'pubDate') || tag(x, 'dc:date'));
      if (isNaN(d)) continue;
      items.push({ outlet: name, title: tag(x, 'title'), link: tag(x, 'link') || (x.match(/<guid[^>]*>([^<]+)/) || [])[1], at: d, cats: [...x.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/g)].map((c) => dec(c[1])).slice(0, 4) });
    }
  } catch (e) { console.error(`(${name} feed failed: ${e.message})`); }
}));
const cutoff = Date.now() - HOURS * 3600e3;
const fresh = items.filter((i) => i.at >= cutoff && !/\/review\/|puzzles|crossword/i.test(i.link + i.title)).sort((a, b) => b.at - a.at);
// Group headlines that share 2+ key words (same story, several outlets) = bigger story.
const groups = [];
for (const it of fresh) {
  const k = keys(it.title);
  const g = groups.find((g) => { const o = [...k].filter((w) => g.k.has(w)).length; return o >= 2 && o >= 0.6 * Math.min(k.size, g.k.size); });
  if (g) g.items.push(it); else groups.push({ k, items: [it] });
}
const out = groups.map((g) => ({ title: g.items[g.items.length - 1].title, firstIst: ist(g.items[g.items.length - 1].at), outlets: [...new Set(g.items.map((i) => i.outlet))], links: [...g.items].reverse().map((i) => i.link) }));
if (JSON_OUT) { console.log(JSON.stringify(out, null, 2)); process.exit(0); }
console.log(`Anime headlines, last ${HOURS} h: ${fresh.length} items, ${out.length} stories (newest first)\n`);
for (const s of out) console.log(`${s.firstIst} IST  [${s.outlets.length} outlet${s.outlets.length > 1 ? 's' : ''}: ${s.outlets.join(', ')}]  ${s.title}\n    ${s.links[0]}`);
