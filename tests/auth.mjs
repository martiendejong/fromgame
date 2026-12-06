// Sign-in tests: the game is unreachable without a valid IAM session, PKCE/state/nonce/audience/signature/role are enforced, the paid LLM endpoint is rate limited.
// Run: node tests/auth.mjs   (starts a mock IdP on :9101 and the game server on :8880, no browser needed)
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { startMock } from './mock_idp.mjs';

const PORT = 8880, BASE = `http://127.0.0.1:${PORT}`, idp = await startMock(9101);
const env = (o = {}) => ({ ...process.env, PORT: String(PORT), HOST: '127.0.0.1', GM_MOCK: '1', AUTH_MODE: 'iam', IAM_ISSUER: idp.issuer, IAM_CLIENT_ID: 'fromgame', IAM_CLIENT_SECRET: 's3cret', PUBLIC_URL: BASE, SESSION_SECRET: 'x'.repeat(48), GM_RATE_PER_MIN: '4', ...o });
let child; const start = async (o) => { child = spawn('node', ['server/server.js'], { env: env(o), cwd: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), stdio: 'ignore' }); for (let i = 0; i < 40; i++) { try { if ((await fetch(BASE + '/health')).ok) return; } catch { /* not up yet */ } await new Promise(r => setTimeout(r, 150)); } throw new Error('server did not start'); };
const stop = async () => { child.kill(); await new Promise(r => setTimeout(r, 300)); };
const jar = {}; const cookieHdr = () => Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
const grab = r => { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'), i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/Max-Age=0/i.test(c) || v === '') delete jar[k]; else jar[k] = v; } };
const get = async (u, o = {}) => { const r = await fetch(u.startsWith('http') ? u : BASE + u, { redirect: 'manual', ...o, headers: { cookie: cookieHdr(), ...(o.headers || {}) } }); grab(r); return r; };
async function signIn() { let r = await get('/auth/login'); assert.equal(r.status, 302); r = await get(r.headers.get('location')); assert.equal(r.status, 302); r = await get(r.headers.get('location')); return r; }
const results = []; const t = async (name, fn) => { try { await fn(); results.push(['ok', name]); } catch (e) { results.push(['FAIL', name + ' :: ' + e.message]); } };
const reset = () => { for (const k in jar) delete jar[k]; idp.state.claims = {}; idp.state.aud = null; idp.state.nonceOverride = null; idp.state.badSig = false; idp.state.expOffset = 600; idp.state.userinfo = {}; };
const gm = () => get('/api/gm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ mode: 'talk', npc: 'boyd', text: 'hi', state: {} }) });

await start();
await t('anonymous: page redirects to sign-in, assets too, API is 401, health is public', async () => {
  reset(); let r = await get('/'); assert.equal(r.status, 302); assert.match(r.headers.get('location'), /^\/auth\/login/);
  r = await get('/engine/game.js'); assert.equal(r.status, 302); r = await gm(); assert.equal(r.status, 401); r = await get('/health'); assert.equal(r.status, 200); r = await get('/auth/me'); assert.equal(r.status, 401);
});
await t('login redirects to the IdP with PKCE S256, state and nonce', async () => {
  reset(); const r = await get('/auth/login'); const loc = new URL(r.headers.get('location')); assert.equal(loc.origin, idp.issuer); assert.equal(loc.searchParams.get('code_challenge_method'), 'S256'); assert.ok(loc.searchParams.get('state').length >= 16 && loc.searchParams.get('nonce').length >= 16);
  assert.equal(loc.searchParams.get('redirect_uri'), BASE + '/auth/callback'); assert.equal(loc.searchParams.get('client_id'), 'fromgame'); assert.match(r.headers.getSetCookie().join(';'), /HttpOnly/i);
});
await t('full sign-in: session cookie unlocks the game and the LLM endpoint', async () => {
  reset(); const r = await signIn(); assert.equal(r.status, 302); assert.equal(r.headers.get('location'), '/'); assert.ok(jar.fg_session);
  let p = await get('/'); assert.equal(p.status, 200); assert.match(await p.text(), /<title>FROM<\/title>/); p = await get('/engine/game.js'); assert.equal(p.status, 200);
  const g = await gm(); assert.equal(g.status, 200); const j = await g.json(); assert.ok(Array.isArray(j.say)); const me = await (await get('/auth/me')).json(); assert.equal(me.email, 'martien@example.test');
});
await t('security headers are set and the cookie is HttpOnly', async () => { const r = await get('/health'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff'); assert.ok(r.headers.get('content-security-policy')); assert.equal(r.headers.get('x-frame-options'), 'DENY'); });
await t('server code, tests, docs, git and traversal are never served, even when signed in', async () => {
  reset(); await signIn(); for (const p of ['/server/gm.js', '/server/auth.js', '/tests/auth.mjs', '/docs/IMPROVEMENTS.md', '/.git/config', '/.local/start_local.py', '/README.md', '/engine/../server/gm.js', '/engine/%2e%2e/server/gm.js', '/lib/..%5Cserver%5Cgm.js']) { const r = await get(p); assert.ok(r.status === 404 || r.status === 302, p + ' -> ' + r.status); }
});
await t('forged, tampered and unsigned cookies are rejected', async () => {
  reset(); await signIn(); const good = jar.fg_session; jar.fg_session = good.slice(0, -3) + 'AAA'; assert.equal((await gm()).status, 401);
  const forged = Buffer.from(JSON.stringify({ sub: 'x', email: 'a@b', exp: 9999999999 })).toString('base64url'); jar.fg_session = forged + '.' + 'A'.repeat(43); assert.equal((await gm()).status, 401); jar.fg_session = forged; assert.equal((await gm()).status, 401);
});
await t('state mismatch is refused', async () => {
  reset(); let r = await get('/auth/login'); const idpUrl = r.headers.get('location'); r = await get(idpUrl); const cb = new URL(r.headers.get('location')); cb.searchParams.set('state', 'wrong'); r = await get(cb.toString()); assert.equal(r.status, 400); assert.ok(!jar.fg_session);
});
await t('callback without the login cookie (other browser) is refused', async () => {
  reset(); let r = await get('/auth/login'); const idpUrl = r.headers.get('location'); r = await get(idpUrl); const cb = r.headers.get('location'); delete jar.fg_oidc; r = await get(cb); assert.equal(r.status, 400); assert.ok(!jar.fg_session);
});
await t('wrong audience, wrong nonce, bad signature, expired token are all refused', async () => {
  for (const [label, mut] of [['aud', s => { s.aud = 'someone-else'; }], ['nonce', s => { s.nonceOverride = 'evil'; }], ['sig', s => { s.badSig = true; }], ['exp', s => { s.expOffset = -3600; }]]) { reset(); mut(idp.state); const r = await signIn(); assert.ok(r.status >= 400, label + ' accepted: ' + r.status); assert.ok(!jar.fg_session, label + ' created a session'); }
});
await t('code replay is refused', async () => {
  reset(); let r = await get('/auth/login'); r = await get(r.headers.get('location')); const cb = r.headers.get('location'); const saved = { ...jar }; r = await get(cb); assert.equal(r.status, 302); for (const k in jar) delete jar[k]; Object.assign(jar, saved); r = await get(cb); assert.ok(r.status >= 400 && !jar.fg_session);
});
await t('LLM endpoint is rate limited per user (429 after the per-minute budget)', async () => { reset(); await signIn(); let last = 0; for (let i = 0; i < 8; i++) last = (await gm()).status; assert.equal(last, 429); });
await t('sign-out removes access', async () => { reset(); await signIn(); assert.equal((await get('/')).status, 200); await get('/auth/logout'); assert.equal((await gm()).status, 401); });
await stop();
await start({ REQUIRED_ROLE: 'fromgame:player' });
await t('role gate: no role -> no access; role in the id token -> access; role via userinfo -> access', async () => {
  reset(); let r = await signIn(); assert.equal(r.status, 403); assert.ok(!jar.fg_session);
  reset(); idp.state.claims = { role: ['fromgame:player'] }; r = await signIn(); assert.equal(r.status, 302); assert.equal((await get('/')).status, 200);
  reset(); idp.state.userinfo = { role: 'fromgame:player' }; r = await signIn(); assert.equal(r.status, 302);
});
await stop();
await start({ ALLOWED_EMAILS: 'someone.else@example.test' });
await t('email allow list: other addresses are refused', async () => { reset(); const r = await signIn(); assert.equal(r.status, 403); assert.ok(!jar.fg_session); });
await stop();
await t('refuses to start on a non-loopback address without sign-in, and with a weak session secret', async () => {
  for (const o of [{ HOST: '0.0.0.0', AUTH_MODE: 'off' }, { SESSION_SECRET: 'short' }, { IAM_ISSUER: '' }]) { const c = spawn('node', ['server/server.js'], { env: env({ PORT: '8881', ...o }), cwd: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), stdio: 'ignore' }); const code = await new Promise(r => { c.on('exit', r); setTimeout(() => { c.kill(); r('still running'); }, 2500); }); assert.equal(code, 2, JSON.stringify(o) + ' -> ' + code); }
});
idp.close();
for (const [s, n] of results) console.log(s.padEnd(5), n);
const bad = results.filter(r => r[0] !== 'ok').length; console.log(bad ? bad + ' FAILED' : 'all ' + results.length + ' passed'); process.exit(bad ? 1 : 0);
