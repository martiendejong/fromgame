// Live game-master bridge: the game posts its state, a game master (a human or an agent) reads it and queues commands that the game executes.
//   Player side (needs the normal sign-in session):  POST /api/live/state  (snapshot)   GET /api/live/poll  (queued commands, cleared on read)
//   GM side (needs the shared secret LIVE_TOKEN in header x-live-token; disabled when LIVE_TOKEN is unset):
//       GET /api/live/peek[?sub=]  -> latest snapshot + age      POST /api/live/send[?sub=]  body {commands:[...]}  -> queued
// The game validates every command against a whitelist; nothing here is ever executed on the server.
import crypto from 'node:crypto';

const players = new Map();   // sub -> { state, at, queue: [] }
const MAX_QUEUE = 60, MAX_BODY = 48 * 1024, STALE_MS = 10 * 60 * 1000;

function tokenOk(req) {
  const want = process.env.LIVE_TOKEN || ''; if (want.length < 16) return false;
  const got = String(req.headers['x-live-token'] || ''), a = crypto.createHash('sha256').update(got).digest(), b = crypto.createHash('sha256').update(want).digest();
  return crypto.timingSafeEqual(a, b);
}
async function readJson(req, res) {
  let body = ''; for await (const ch of req) { body += ch; if (body.length > MAX_BODY) { res.writeHead(413).end(); return null; } }
  try { return JSON.parse(body || '{}'); } catch { res.writeHead(400).end(); return null; }
}
const json = (res, code, o) => res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(o));
function pick(sub) {
  if (sub && players.has(sub)) return [sub, players.get(sub)];
  let best = null; for (const e of players) if (!best || e[1].at > best[1].at) best = e; return best || [null, null];
}

// handles the /api/live/* routes; returns true when it answered. `sess` is the signed-in session (or null).
export async function handleLive(req, res, u, sess) {
  if (!u.pathname.startsWith('/api/live/')) return false;
  const route = u.pathname.slice('/api/live/'.length);
  if (route === 'peek' || route === 'send') {
    if (!tokenOk(req)) { json(res, 403, { error: 'forbidden' }); return true; }
    const [sub, p] = pick(u.searchParams.get('sub'));
    if (route === 'peek') { if (!p) { json(res, 200, { online: false }); return true; } json(res, 200, { online: Date.now() - p.at < 15000, ageMs: Date.now() - p.at, sub, state: p.state, queued: p.queue.length }); return true; }
    if (req.method !== 'POST') { json(res, 405, { error: 'POST' }); return true; }
    if (!p) { json(res, 404, { error: 'no player online' }); return true; }
    const b = await readJson(req, res); if (!b) return true; const cmds = (Array.isArray(b.commands) ? b.commands : [b.command || b]).filter(c => c && typeof c.type === 'string');
    for (const c of cmds) { if (p.queue.length >= MAX_QUEUE) break; p.queue.push({ ...c, id: crypto.randomBytes(4).toString('hex') }); }
    json(res, 200, { queued: p.queue.length, sub }); return true;
  }
  if (!sess) { json(res, 401, { error: 'sign in required' }); return true; }
  const sub = sess.sub; let p = players.get(sub); if (!p) { p = { state: null, at: 0, queue: [] }; players.set(sub, p); }
  if (route === 'state' && req.method === 'POST') { const b = await readJson(req, res); if (!b) return true; p.state = b; p.at = Date.now(); json(res, 200, { ok: true }); return true; }
  if (route === 'poll') { const out = p.queue.splice(0, p.queue.length); json(res, 200, { commands: out }); return true; }
  json(res, 404, { error: 'not found' }); return true;
}
setInterval(() => { const now = Date.now(); for (const [k, p] of players) if (now - p.at > STALE_MS) players.delete(k); }, 60000).unref();
