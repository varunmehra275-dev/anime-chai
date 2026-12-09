// The real time, read from the Date header of well-known servers, because this PC's clock can be wrong
// (on 5 Dec 2026 it ran 15 hours behind with Windows time sync off). Falls back to the PC clock only if
// no server answers. `skewMin` is how far the PC clock is off (positive = PC is behind).
const SERVERS = ['https://graph.facebook.com', 'https://www.google.com', 'https://www.cloudflare.com'];

export async function serverNow() {
  for (const url of SERVERS) {
    try {
      const t0 = Date.now();
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) });
      const d = res.headers.get('date');
      if (!d) continue;
      const server = new Date(new Date(d).getTime() + (Date.now() - t0) / 2);
      if (isNaN(server)) continue;
      return { now: server, source: new URL(url).host, skewMin: Math.round((server - Date.now()) / 60000) };
    } catch { /* try the next one */ }
  }
  return { now: new Date(), source: 'PC clock (no server answered)', skewMin: 0 };
}
