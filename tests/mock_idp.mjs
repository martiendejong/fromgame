// A tiny OpenID Connect provider for tests: discovery, JWKS, authorize (auto-approves), token (checks PKCE), userinfo.
import http from 'node:http';
import crypto from 'node:crypto';
const b64u = b => Buffer.from(b).toString('base64url');
export function startMock(port) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256', use: 'sig' };
  const codes = new Map(), issuer = `http://127.0.0.1:${port}`, state = { claims: {}, aud: null, nonceOverride: null, expOffset: 600, userinfo: {}, secret: 's3cret', tokenCalls: 0, badSig: false };
  const jwt = (claims) => { const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT' })), p = b64u(JSON.stringify(claims)); let sig = crypto.sign('RSA-SHA256', Buffer.from(h + '.' + p), privateKey); if (state.badSig) sig = crypto.randomBytes(sig.length); return h + '.' + p + '.' + b64u(sig); };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, issuer), json = (o, s = 200) => res.writeHead(s, { 'content-type': 'application/json' }).end(JSON.stringify(o));
    if (u.pathname === '/.well-known/openid-configuration') return json({ issuer, authorization_endpoint: issuer + '/connect/authorize', token_endpoint: issuer + '/connect/token', userinfo_endpoint: issuer + '/connect/userinfo', jwks_uri: issuer + '/jwks' });
    if (u.pathname === '/jwks') return json({ keys: [jwk] });
    if (u.pathname === '/connect/authorize') {
      const q = u.searchParams; if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !q.get('code_challenge') || !q.get('state') || !q.get('nonce')) return json({ error: 'bad request' }, 400);
      const code = b64u(crypto.randomBytes(12)); codes.set(code, { nonce: q.get('nonce'), challenge: q.get('code_challenge'), redirect: q.get('redirect_uri'), client: q.get('client_id') });
      const back = new URL(q.get('redirect_uri')); back.searchParams.set('code', code); back.searchParams.set('state', q.get('state')); return res.writeHead(302, { location: back.toString() }).end();
    }
    if (u.pathname === '/connect/token' && req.method === 'POST') {
      let body = ''; for await (const c of req) body += c; const f = new URLSearchParams(body), c = codes.get(f.get('code')); state.tokenCalls++; codes.delete(f.get('code'));
      if (!c || c.client !== f.get('client_id') || c.redirect !== f.get('redirect_uri') || b64u(crypto.createHash('sha256').update(f.get('code_verifier') || '').digest()) !== c.challenge) return json({ error: 'invalid_grant' }, 400);
      if (f.get('client_secret') !== state.secret) return json({ error: 'invalid_client' }, 401);
      const now = Math.floor(Date.now() / 1000), claims = { iss: issuer, aud: state.aud || f.get('client_id'), sub: 'user-1', email: 'martien@example.test', name: 'Test Player', iat: now, exp: now + state.expOffset, nonce: state.nonceOverride || c.nonce, ...state.claims };
      return json({ id_token: jwt(claims), access_token: 'at-1', token_type: 'Bearer', expires_in: 600 });
    }
    if (u.pathname === '/connect/userinfo') return json(state.userinfo);
    json({ error: 'not found' }, 404);
  });
  return new Promise(r => server.listen(port, '127.0.0.1', () => r({ server, state, issuer, close: () => server.close() })));
}
