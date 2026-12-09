// Checks that Instagram will accept a post's video slides, WITHOUT posting anything.
// For each export/NN.mp4: checks the file against Instagram's limits, uploads it to Cloudinary (same
// place publish.mjs uses), creates an unpublished carousel-item container and waits until Instagram
// says FINISHED (or ERROR). It never creates a carousel and never calls media_publish; unused
// containers expire on their own within 24 hours.
//   node --env-file=.env scripts/test-video.mjs posts/<folder>
import { existsSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import { checkIgVideo, uploadCloudinary } from './lib/media.mjs';

const dir = process.argv[2];
if (!dir) { console.error('Usage: node --env-file=.env scripts/test-video.mjs posts/<folder>'); process.exit(1); }
const env = process.env;
const G = `https://graph.facebook.com/${env.GRAPH_API_VERSION || 'v21.0'}`;
const exp = join(dir, 'export');
const vids = existsSync(exp) ? readdirSync(exp).filter((f) => f.endsWith('.mp4')).sort() : [];
if (!vids.length) { console.log('No video slides in export/. Nothing to test.'); process.exit(0); }
const cloud = { name: env.CLOUDINARY_CLOUD_NAME, key: env.CLOUDINARY_API_KEY, secret: env.CLOUDINARY_API_SECRET };

async function graph(path, params = {}, method = 'GET') {
  const body = new URLSearchParams({ ...params, access_token: env.META_ACCESS_TOKEN });
  const res = await fetch(method === 'GET' ? `${G}/${path}?${body}` : `${G}/${path}`, method === 'GET' ? {} : { method, body });
  const json = await res.json();
  if (json.error) throw new Error(`${json.error.message} (code ${json.error.code})`);
  return json;
}

let bad = 0;
for (const f of vids) {
  const file = join(exp, f);
  const errs = checkIgVideo(file);
  if (errs.length) { errs.forEach((e) => console.log('ERROR  ' + e)); bad++; continue; }
  const url = await uploadCloudinary(file, { cloud, folder: `startup-gyaan/${basename(dir)}`, publicId: f.replace(/\.\w+$/, ''), kind: 'video' });
  console.log(`${f}: uploaded`);
  const c = await graph(`${env.IG_USER_ID}/media`, { media_type: 'VIDEO', video_url: url, is_carousel_item: 'true' }, 'POST');
  let status = '', t0 = Date.now();
  while (Date.now() - t0 < 300e3) {
    const s = await graph(c.id, { fields: 'status_code,status' });
    status = s.status_code;
    if (status === 'FINISHED') break;
    if (status === 'ERROR' || status === 'EXPIRED') { console.log(`ERROR  ${f}: Instagram says ${status}: ${s.status || ''}`); break; }
    await new Promise((r) => setTimeout(r, 5000));
  }
  const secs = Math.round((Date.now() - t0) / 1000);
  if (status === 'FINISHED') console.log(`${f}: Instagram accepted it (processed in ${secs}s). Nothing was posted.`);
  else { if (status !== 'ERROR' && status !== 'EXPIRED') console.log(`ERROR  ${f}: still ${status || 'unknown'} after ${secs}s`); bad++; }
}
process.exit(bad ? 1 : 0);
