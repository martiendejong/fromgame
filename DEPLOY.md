# Putting FROM online behind a Jengo IAM sign-in

Status: **LIVE at https://from.martiendejong.nl since 2026-12-06 (sign-in with a Jengo IAM account required).** The text below is the runbook that was used. The steps below need approval (IAM production change, new DNS record and
service on the dev server, an OpenAI key on the server). Nobody can open the game anonymously: the Node server refuses to start on a
non-loopback address unless `AUTH_MODE=iam`, and every route except `/health` and `/auth/*` needs a signed session.

## What was built (all in the repository, 15 sign-in tests pass)
- `server/auth.js`: OpenID Connect authorization code flow with PKCE (S256), state + nonce, RS256 id_token verification against the IAM JWKS
  (issuer, audience, expiry, nonce), HttpOnly SameSite session cookie signed with `SESSION_SECRET`, optional `REQUIRED_ROLE` and `ALLOWED_EMAILS`.
- `server/server.js`: auth middleware in front of everything (including `/api/gm`, which spends OpenAI credits), a whitelist of served files
  (only `index.html`, `engine/`, `worlds/`, `lib/`), security headers + CSP, per-user and global rate limits for the language model.
- `tests/auth.mjs` + `tests/mock_idp.mjs`: a mock identity provider and 15 tests (anonymous access, PKCE, forged/tampered cookies, state,
  audience/nonce/signature/expiry, code replay, rate limit, role gate, e-mail list, refusal to start unprotected, path traversal).
- `deploy/deploy.py` + `deploy/web.config`: DNS, IIS reverse proxy, NSSM service, environment, smoke test. **Untested against the server.**

## Approval needed (one package)
1. **IAM production change**: register an OIDC client (`maendeleo.martiendejong.nl/auth`, OpenIddict, iam_db):
   - client id `fromgame`, authorization code flow with PKCE (S256), public or confidential (a secret is optional; give it to the deploy via `FROM_IAM_CLIENT_SECRET`)
   - redirect URI `https://from.martiendejong.nl/auth/callback` (no wildcard), scopes `openid profile email`
   - optionally a role catalogue `fromgame:player` (then every other IAM user is refused by IAM itself) and set `FROM_REQUIRED_ROLE=fromgame:player`;
     without a catalogue every Jengo IAM account may sign in (see memory iam-app-role-login-gate)
2. **Dev server (212.227.6.226)**: Cloudflare A record `from.martiendejong.nl` (DNS only), IIS site + app pool `fromgame` (reverse proxy only),
   Windows service `FromGame` (NSSM, Node, 127.0.0.1:7720), Let's Encrypt certificate (win-acme http-01).
3. **OpenAI key on the server**: the game server reads `OPENAI_API_KEY` from the service environment. The game has its **own OpenAI project and key**
   (vault project 9, credential **523** "OpenAI API Key - FROM game"), so its usage and spend limit are tracked separately. Deploy with `FROM_OPENAI_CRED=523`. Cost guards in the server: 30 requests/minute/user, 1500/day/user, 8000/day in total.

## Run order (after approval)
```
python deploy/deploy.py --plan
python deploy/deploy.py --dns
python deploy/deploy.py --setup
python deploy/deploy.py --server
FROM_IAM_CLIENT_SECRET=... python deploy/deploy.py --env      # secret only if the IAM client is confidential
# TLS (see eindeloosveen/README-HOSTING.md): C:\Tools\win-acme\wacs.exe, http-01 filesystem, WebHosting store, host from.martiendejong.nl
python deploy/deploy.py --check                               # anonymous visitors must be redirected to sign-in, /api/gm must be 401
```
Then sign in once in a browser (an IAM account), check the game loads and a conversation with a character answers (`gm` indicator
"Game master: online"), and register the game on the games portal: `python F:\projects\spellenportaal\register_game.py --id from ...`
(the portal card should say that sign-in with a Jengo account is required).

## Rollback
Stop the service (`nssm stop FromGame`) and disable the site (`Stop-Website from.martiendejong.nl`); remove the DNS record; remove the IAM client.
Nothing else on the server is touched. The service environment lives only in NSSM; `C:\apps\fromgame\session.secret` is created on the server (ACL Administrators/SYSTEM).

## Known limits
- Saves are in the browser (localStorage); there is no server-side save per account yet.
- Sessions last 12 hours; when one expires the game says so and asks to reload.
- Memory pressure on the dev machine stopped my local test server several times; this is unrelated to the deployment.
