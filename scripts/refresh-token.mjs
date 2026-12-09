// Exchanges the token in .env for a long-lived (~60 day) one and writes it back to .env.
// Also fills IG_USER_ID from the linked Facebook Page. Never prints secrets.
// Run: node --env-file=.env scripts/refresh-token.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const { META_ACCESS_TOKEN: token, META_APP_ID: appId, META_APP_SECRET: secret } = process.env;
const V = process.env.GRAPH_API_VERSION || 'v21.0';
const G = `https://graph.facebook.com/${V}`;
const get = async (url) => (await fetch(url)).json();

const ex = await get(`${G}/oauth/access_token?grant_type=fb_exchange_token&client_id=${appId}&client_secret=${secret}&fb_exchange_token=${token}`);
if (ex.error) { console.log('exchange error:', ex.error.message); process.exit(1); }
const longToken = ex.access_token;
console.log('long-lived token obtained, expires in', Math.round((ex.expires_in || 0) / 86400), 'days');

const pages = await get(`${G}/me/accounts?fields=name,instagram_business_account{id,username,followers_count,media_count}&access_token=${longToken}`);
if (pages.error) { console.log('me/accounts error:', pages.error.message); }
let igId = process.env.IG_USER_ID || '';
for (const p of pages.data || []) {
  const ig = p.instagram_business_account;
  console.log('page:', p.name, '-> IG:', ig ? `@${ig.username} id=${ig.id} followers=${ig.followers_count} posts=${ig.media_count}` : 'none linked');
  if (ig && !igId) igId = ig.id;
}

let env = readFileSync('.env', 'utf8');
const set = (k, v) => { env = new RegExp(`^${k}=.*$`, 'm').test(env) ? env.replace(new RegExp(`^${k}=.*$`, 'm'), `${k}=${v}`) : env + `\n${k}=${v}\n`; };
set('META_ACCESS_TOKEN', longToken);
set('META_TOKEN_EXPIRES', new Date(Date.now() + (ex.expires_in || 0) * 1000).toISOString());
if (igId) set('IG_USER_ID', igId);
writeFileSync('.env', env);
console.log('.env updated', igId ? `(IG_USER_ID set)` : '(no IG account found)');
