// FROM game server: static files + the game-master endpoint /api/gm, behind a Jengo IAM sign-in (see auth.js).
// Zero npm dependencies (Node >= 20). The LLM key comes ONLY from the environment (OPENAI_API_KEY / ANTHROPIC_API_KEY); never from the repo.
//   node server/server.js                      -> http://127.0.0.1:8820/   (local development, no sign-in, loopback only)
//   AUTH_MODE=iam IAM_ISSUER=... node ...      -> production: every route except /health and /auth/* needs a signed-in session
//   GM_MOCK=1 node server/server.js            -> deterministic fake GM for tests (no network)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleGm, provider } from './gm.js';
import { handleLive } from './live.js';
import { loadAuthConfig, validateAuthConfig, createAuth } from './auth.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8820), HOST = process.env.HOST || '127.0.0.1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.txt': 'text/plain', '.png': 'image/png', '.md': 'text/markdown', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.hdr': 'application/octet-stream', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
// only the game itself is served; never server code, tests, docs, git data or local tooling
const PUBLIC_PREFIXES = ['/engine/', '/worlds/', '/lib/', '/assets/'], PUBLIC_FILES = new Set(['/index.html']);
const HEADERS = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'cache-control': 'no-store',
  'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; media-src 'self' blob:; worker-src 'self' blob:; frame-ancestors 'none'" };

// cost guard for the paid LLM: per user per minute and per day, plus a global daily cap
const RATE = { perMin: +(process.env.GM_RATE_PER_MIN || 30), perDay: +(process.env.GM_DAILY_PER_USER || 1500), global: +(process.env.GM_DAILY_MAX || 8000) };
const hits = new Map(); let dayKey = '', dayTotal = 0;
function allow(sub) {
  const now = Date.now(), today = new Date().toISOString().slice(0, 10); if (today !== dayKey) { dayKey = today; dayTotal = 0; hits.clear(); }
  if (dayTotal >= RATE.global) return false; const h = hits.get(sub) || { min: [], day: 0 }; h.min = h.min.filter(t => now - t < 60000); if (h.min.length >= RATE.perMin || h.day >= RATE.perDay) return false; h.min.push(now); h.day++; dayTotal++; hits.set(sub, h); return true;
}

export function createServer(cfg = loadAuthConfig()) {
  const auth = createAuth(cfg);
  return http.createServer(async (req, res) => {
    for (const k in HEADERS) res.setHeader(k, HEADERS[k]);
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/health') { res.writeHead(200).end('ok'); return; }
      if (await auth.route(req, res, u)) return;
      if (u.pathname === '/api/live/peek' || u.pathname === '/api/live/send') { await handleLive(req, res, u, null); return; }   // the game master side: shared secret, no browser session
      const sess = auth.session(req);
      if (!sess) {
        if (u.pathname.startsWith('/api/')) { res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: 'sign in required' })); return; }
        res.writeHead(302, { location: '/auth/login?return=' + encodeURIComponent(u.pathname + u.search) }).end(); return;
      }
      if (await handleLive(req, res, u, sess)) return;
      if (u.pathname === '/api/gm' && req.method === 'POST') {
        if (!allow(sess.sub)) { res.writeHead(429, { 'content-type': 'application/json', 'retry-after': '30' }).end(JSON.stringify({ error: 'too many requests' })); return; }
        let body = ''; for await (const ch of req) { body += ch; if (body.length > 64 * 1024) { res.writeHead(413).end(); return; } }
        const out = await handleGm(JSON.parse(body || '{}'));
        res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(out)); return;
      }
      let p = decodeURIComponent(u.pathname); if (p === '/') p = '/index.html';
      if (p.includes('..') || p.includes('\0') || p.includes('\\') || !(PUBLIC_FILES.has(p) || PUBLIC_PREFIXES.some(x => p.startsWith(x)))) { res.writeHead(404).end('not found'); return; }
      const f = path.normalize(path.join(ROOT, p)); if (!f.startsWith(ROOT + path.sep)) { res.writeHead(404).end('not found'); return; }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404).end('not found'); return; } const hdr = { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }; if (p.startsWith('/assets/')) hdr['cache-control'] = 'private, max-age=86400'; res.writeHead(200, hdr).end(d); });
    } catch (e) { console.warn('[server]', e.message); res.writeHead(500).end(JSON.stringify({ error: 'server error' })); }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const cfg = loadAuthConfig(), bad = validateAuthConfig(cfg, HOST); if (bad) { console.error('[fatal] ' + bad); process.exit(2); }
  createServer(cfg).listen(PORT, HOST, () => console.log(`FROM on http://${HOST}:${PORT}/  (GM: ${provider()}, sign-in: ${cfg.mode})`));
}
