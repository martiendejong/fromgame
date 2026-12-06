// Sign-in with a Jengo IAM account (OpenID Connect, authorization code flow with PKCE). Zero dependencies (node:crypto + fetch).
// The whole game, including /api/gm (which spends OpenAI credits), is only reachable with a valid session cookie.
// Environment (all required when AUTH_MODE=iam):
//   AUTH_MODE=iam | off         off is only allowed when the server listens on loopback (local development)
//   IAM_ISSUER                  e.g. https://maendeleo.martiendejong.nl/auth   (discovery at <issuer>/.well-known/openid-configuration)
//   IAM_CLIENT_ID               the client registered in IAM, redirect URI = <PUBLIC_URL>/auth/callback
//   IAM_CLIENT_SECRET           optional (confidential client); PKCE is always used
//   PUBLIC_URL                  e.g. https://from.martiendejong.nl
//   SESSION_SECRET              at least 32 random characters (HMAC key for the session cookie); keep it only on the server
//   REQUIRED_ROLE               optional: only users with this role claim may play (e.g. fromgame:player)
//   ALLOWED_EMAILS              optional comma separated list; if set, only these e-mail addresses may play
//   SESSION_HOURS               session lifetime, default 12
import crypto from 'node:crypto';

const b64u = b => Buffer.from(b).toString('base64url');
const fromB64u = s => Buffer.from(s, 'base64url');
const sha256 = s => crypto.createHash('sha256').update(s).digest();
const safeEq = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const html = (title, body) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{background:#07080a;color:#e8e2d4;font:16px Georgia,serif;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}main{max-width:520px;padding:24px;text-align:center}a{color:#d8c98a}h1{letter-spacing:.3em;font-weight:normal}</style><main><h1>FROM</h1>${body}</main>`;

export function loadAuthConfig(env = process.env) {
  const c = {
    mode: env.AUTH_MODE || 'off', issuer: (env.IAM_ISSUER || '').replace(/\/$/, ''), clientId: env.IAM_CLIENT_ID || '', clientSecret: env.IAM_CLIENT_SECRET || '', publicUrl: (env.PUBLIC_URL || '').replace(/\/$/, ''),
    secret: env.SESSION_SECRET || '', requiredRole: env.REQUIRED_ROLE || '', allowedEmails: (env.ALLOWED_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean), ttl: Math.max(1, +(env.SESSION_HOURS || 12)) * 3600,
  };
  return c;
}
export function validateAuthConfig(c, host) {
  const loop = ['127.0.0.1', '::1', 'localhost'].includes(host);
  if (c.mode !== 'iam') { if (!loop) return 'AUTH_MODE must be "iam" when the server listens on ' + host + ' (refusing to expose the game without sign-in)'; return null; }
  for (const k of ['issuer', 'clientId', 'publicUrl']) if (!c[k]) return 'AUTH_MODE=iam needs ' + ({ issuer: 'IAM_ISSUER', clientId: 'IAM_CLIENT_ID', publicUrl: 'PUBLIC_URL' })[k];
  if (c.secret.length < 32) return 'SESSION_SECRET must be at least 32 characters';
  return null;
}

export function createAuth(cfg) {
  const on = cfg.mode === 'iam', secure = cfg.publicUrl.startsWith('https://');
  let disc = null, discAt = 0, jwks = null, jwksAt = 0;
  const sign = obj => { const p = b64u(JSON.stringify(obj)); return p + '.' + b64u(crypto.createHmac('sha256', cfg.secret).update(p).digest()); };
  const unsign = tok => { if (typeof tok !== 'string') return null; const i = tok.lastIndexOf('.'); if (i < 1) return null; const p = tok.slice(0, i), mac = b64u(crypto.createHmac('sha256', cfg.secret).update(p).digest()); if (!safeEq(mac, tok.slice(i + 1))) return null; try { const o = JSON.parse(fromB64u(p).toString('utf8')); return o && (!o.exp || o.exp > Date.now() / 1000) ? o : null; } catch { return null; } };
  const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').map(s => s.trim()).filter(Boolean).map(s => { const i = s.indexOf('='); return [s.slice(0, i), decodeURIComponent(s.slice(i + 1))]; }));
  const setCookie = (res, name, val, maxAge) => { const a = res.getHeader('Set-Cookie') || []; res.setHeader('Set-Cookie', [].concat(a, `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? '; Secure' : ''}`)); };
  const getJson = async (url, opt) => { const r = await fetch(url, { ...opt, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(url + ' -> ' + r.status); return r.json(); };
  async function discovery() { if (disc && Date.now() - discAt < 600000) return disc; disc = await getJson(cfg.issuer + '/.well-known/openid-configuration'); discAt = Date.now(); return disc; }
  async function keys(force) { if (jwks && !force && Date.now() - jwksAt < 600000) return jwks; const d = await discovery(); jwks = (await getJson(d.jwks_uri)).keys || []; jwksAt = Date.now(); return jwks; }
  async function verifyIdToken(token, nonce) {
    const parts = String(token).split('.'); if (parts.length !== 3) throw new Error('malformed id_token');
    const header = JSON.parse(fromB64u(parts[0]).toString('utf8')), claims = JSON.parse(fromB64u(parts[1]).toString('utf8')); if (header.alg !== 'RS256') throw new Error('unsupported alg');
    let jwk = (await keys(false)).find(k => k.kid === header.kid) || (await keys(true)).find(k => k.kid === header.kid); if (!jwk && header.kid === undefined) jwk = (await keys(false))[0]; if (!jwk) throw new Error('unknown signing key');
    const ok = crypto.verify('RSA-SHA256', Buffer.from(parts[0] + '.' + parts[1]), crypto.createPublicKey({ key: jwk, format: 'jwk' }), fromB64u(parts[2])); if (!ok) throw new Error('bad signature');
    const d = await discovery(), now = Date.now() / 1000, aud = [].concat(claims.aud || []);
    if (claims.iss !== d.issuer && claims.iss !== cfg.issuer) throw new Error('bad issuer'); if (!aud.includes(cfg.clientId)) throw new Error('bad audience'); if (!(claims.exp > now - 60)) throw new Error('expired'); if (claims.iat && claims.iat > now + 300) throw new Error('issued in the future');
    if (!claims.nonce || !safeEq(claims.nonce, nonce)) throw new Error('bad nonce'); if (!claims.sub) throw new Error('no subject'); return claims;
  }
  const rolesOf = c => [].concat(c.role || [], c.roles || []).map(String);
  const safeReturn = r => (typeof r === 'string' && r.startsWith('/') && !r.startsWith('//') && !r.startsWith('/auth') ? r : '/');
  const page = (res, status, title, body) => { res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html(title, body)); };

  async function login(req, res, url) {
    const d = await discovery(), state = b64u(crypto.randomBytes(18)), nonce = b64u(crypto.randomBytes(18)), verifier = b64u(crypto.randomBytes(48)), back = safeReturn(url.searchParams.get('return'));
    setCookie(res, 'fg_oidc', sign({ state, nonce, verifier, back, exp: Math.floor(Date.now() / 1000) + 600 }), 600);
    const q = new URLSearchParams({ response_type: 'code', client_id: cfg.clientId, redirect_uri: cfg.publicUrl + '/auth/callback', scope: 'openid profile email', state, nonce, code_challenge: b64u(sha256(verifier)), code_challenge_method: 'S256' });
    res.writeHead(302, { location: d.authorization_endpoint + (d.authorization_endpoint.includes('?') ? '&' : '?') + q, 'cache-control': 'no-store' }).end();
  }
  async function callback(req, res, url) {
    const tx = unsign(cookies(req).fg_oidc); setCookie(res, 'fg_oidc', '', 0);
    if (url.searchParams.get('error')) return page(res, 403, 'Sign-in refused', '<p>The sign-in was refused.</p><p><a href="/auth/login">Try again</a></p>');
    if (!tx || !safeEq(url.searchParams.get('state') || '', tx.state) || !url.searchParams.get('code')) return page(res, 400, 'Sign-in failed', '<p>That sign-in link has expired or does not match this browser.</p><p><a href="/auth/login">Start again</a></p>');
    try {
      const d = await discovery(), body = new URLSearchParams({ grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: cfg.publicUrl + '/auth/callback', client_id: cfg.clientId, code_verifier: tx.verifier }); if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
      const tok = await getJson(d.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body });
      const claims = await verifyIdToken(tok.id_token, tx.nonce); let roles = rolesOf(claims), email = String(claims.email || '').toLowerCase(), name = claims.name || claims.preferred_username || email || claims.sub;
      if ((cfg.requiredRole && !roles.length) || !email) { try { const u = await getJson(d.userinfo_endpoint, { headers: { authorization: 'Bearer ' + tok.access_token } }); roles = roles.concat(rolesOf(u)); email = email || String(u.email || '').toLowerCase(); name = claims.name || u.name || email || claims.sub; } catch { /* userinfo is optional */ } }
      if (cfg.requiredRole && !roles.includes(cfg.requiredRole)) return page(res, 403, 'No access', '<p>Your account is not allowed to play this game.</p><p><a href="/auth/logout">Sign out</a></p>');
      if (cfg.allowedEmails.length && !cfg.allowedEmails.includes(email)) return page(res, 403, 'No access', '<p>Your account is not on the list for this game.</p><p><a href="/auth/logout">Sign out</a></p>');
      setCookie(res, 'fg_session', sign({ sub: String(claims.sub), email, name: String(name).slice(0, 80), exp: Math.floor(Date.now() / 1000) + cfg.ttl }), cfg.ttl);
      res.writeHead(302, { location: safeReturn(tx.back), 'cache-control': 'no-store' }).end();
    } catch (e) { console.warn('[auth] callback failed:', e.message); page(res, 502, 'Sign-in failed', '<p>Signing in with Jengo IAM did not work. Try again in a moment.</p><p><a href="/auth/login">Try again</a></p>'); }
  }
  return {
    enabled: on,
    session(req) { return on ? unsign(cookies(req).fg_session) : { sub: 'local', email: 'local', name: 'Local player' }; },
    // returns true when the request was an /auth/* route and has been answered
    async route(req, res, url) {
      if (!url.pathname.startsWith('/auth/')) return false;
      try {
        if (!on) { page(res, 404, 'Not found', '<p>Sign-in is off.</p>'); return true; }
        if (url.pathname === '/auth/login') await login(req, res, url); else if (url.pathname === '/auth/callback') await callback(req, res, url);
        else if (url.pathname === '/auth/logout') { setCookie(res, 'fg_session', '', 0); page(res, 200, 'Signed out', '<p>You are signed out.</p><p><a href="/auth/login">Sign in again</a></p>'); }
        else if (url.pathname === '/auth/me') { const s = this.session(req); res.writeHead(s ? 200 : 401, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(s ? { name: s.name, email: s.email } : { error: 'not signed in' })); }
        else page(res, 404, 'Not found', '<p>Not found.</p>');
      } catch (e) { console.warn('[auth]', e.message); page(res, 502, 'Sign-in unavailable', '<p>Jengo IAM could not be reached. Try again in a moment.</p>'); }
      return true;
    },
    _sign: sign, _unsign: unsign,
  };
}
