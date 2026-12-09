// Verifies the Meta token: scopes, expiry, and which Instagram accounts it can reach.
// Never prints the token or secret. Run: node --env-file=.env scripts/check-token.mjs
const { META_ACCESS_TOKEN: token, META_APP_ID: appId, META_APP_SECRET: secret } = process.env;
const V = process.env.GRAPH_API_VERSION || 'v21.0';
const G = `https://graph.facebook.com/${V}`;
const get = async (url) => (await fetch(url)).json();

const dbg = await get(`${G}/debug_token?input_token=${token}&access_token=${appId}|${secret}`);
if (dbg.error) { console.log('debug_token error:', dbg.error.message); }
else {
  const d = dbg.data;
  console.log('valid:', d.is_valid, '| type:', d.type, '| app:', d.application);
  console.log('expires:', d.expires_at ? new Date(d.expires_at * 1000).toISOString() : 'never');
  console.log('scopes:', (d.scopes || []).join(', '));
}

const pages = await get(`${G}/me/accounts?fields=name,instagram_business_account{id,username,followers_count,media_count}&access_token=${token}`);
if (pages.error) console.log('me/accounts error:', pages.error.message);
else for (const p of pages.data || []) console.log('page:', p.name, '-> IG:', JSON.stringify(p.instagram_business_account || null));

const me = await get(`${G}/me?fields=id,name&access_token=${token}`);
console.log('me:', me.error ? me.error.message : `${me.name} (${me.id})`);
