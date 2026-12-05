// FROM game server: static files + the game-master endpoint /api/gm.
// Zero npm dependencies (Node >= 20). The LLM key comes ONLY from the environment (ANTHROPIC_API_KEY); never from the repo.
//   node server/server.js            -> http://127.0.0.1:8820/
//   GM_MOCK=1 node server/server.js  -> deterministic fake GM for tests (no network)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { handleGm } from './gm.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = +(process.env.PORT || 8820), HOST = process.env.HOST || '127.0.0.1';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.txt': 'text/plain', '.png': 'image/png', '.md': 'text/markdown' };

export function createServer() {
  return http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, 'http://x');
      if (u.pathname === '/api/gm' && req.method === 'POST') {
        let body = ''; for await (const ch of req) { body += ch; if (body.length > 64 * 1024) { res.writeHead(413).end(); return; } }
        const out = await handleGm(JSON.parse(body || '{}'));
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(out)); return;
      }
      if (u.pathname === '/health') { res.writeHead(200).end('ok'); return; }
      let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html'; const f = path.normalize(path.join(ROOT, p));
      if (!f.startsWith(ROOT) || /[\\/](server|tests|docs|\.git)[\\/]/.test(f.slice(ROOT.length))) { res.writeHead(404).end(); return; }
      fs.readFile(f, (e, d) => { if (e) { res.writeHead(404).end('not found'); return; } res.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(d); });
    } catch (e) { res.writeHead(500).end(JSON.stringify({ error: String(e.message || e) })); }
  });
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) createServer().listen(PORT, HOST, () => console.log(`FROM on http://${HOST}:${PORT}/  (GM: ${process.env.GM_MOCK ? 'mock' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'offline'})`));
