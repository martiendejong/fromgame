#!/usr/bin/env python3
"""Deploy FROM to the dev server behind a Jengo IAM sign-in. NOT YET RUN: waits for Martien's approval (see DEPLOY.md).
Modelled on the Eindeloos Veen deploy (same server, IIS reverse proxy + NSSM Node service).

  python deploy/deploy.py --plan      # print what would be done; changes nothing
  python deploy/deploy.py --dns       # Cloudflare A record from.martiendejong.nl -> dev server (DNS only)
  python deploy/deploy.py --setup     # IIS site (reverse proxy only), app dir, NSSM service FromGame (idempotent)
  python deploy/deploy.py --server    # upload the game + server code to C:/apps/fromgame and restart the service
  python deploy/deploy.py --env       # (re)write the service environment from the vault + a server-side secret, restart
  python deploy/deploy.py --check     # smoke test from outside: anonymous visitors must be sent to sign-in
Secrets (SSH password 6/50, Cloudflare token 9/204, OpenAI key 9/523 (own OpenAI project) unless FROM_OPENAI_CRED is set, IAM client secret from
FROM_IAM_CLIENT_SECRET) are read at run time with stdout suppressed and are never printed or written into the repository.
"""
import contextlib
import importlib.util
import io
import os
import sys
import textwrap

HOST, USER = "212.227.6.226", "administrator"
SITE = os.environ.get("FROM_SITE", "from.martiendejong.nl")
PORT = int(os.environ.get("FROM_PORT", "7720"))
SERVICE, APP_DIR, WEB_DIR = "FromGame", "C:/apps/fromgame", "C:/inetpub/fromgame"
IAM_ISSUER = os.environ.get("FROM_IAM_ISSUER", "https://maendeleo.martiendejong.nl/auth")
IAM_CLIENT_ID = os.environ.get("FROM_IAM_CLIENT_ID", "fromgame")
REQUIRED_ROLE = os.environ.get("FROM_REQUIRED_ROLE", "")          # e.g. fromgame:player once a role catalogue exists
ALLOWED_EMAILS = os.environ.get("FROM_ALLOWED_EMAILS", "")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
TOOLS = os.environ.get("JENGO_TOOLS", r"F:\projects\jengo\jengo-system-private\tools")
CODE_DIRS = ["server", "engine", "worlds", "lib", 'assets']
CODE_FILES = ["index.html"]


def vault(project, cred, reason):
    spec = importlib.util.spec_from_file_location("vault_api", os.path.join(TOOLS, "vault-api.py"))
    mod = importlib.util.module_from_spec(spec)
    with contextlib.redirect_stdout(io.StringIO()):
        spec.loader.exec_module(mod)
        c = mod._fetch_credential(project, cred, reason)
    v = (c or {}).get("password")
    if not v:
        sys.exit("could not read vault %s/%s" % (project, cred))
    return v


def connect():
    import paramiko
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(HOST, username=USER, password=vault(6, 50, "deploy FROM game to dev server"), timeout=30)
    return ssh


def ps(ssh, cmd, timeout=120):
    _, out, err = ssh.exec_command('powershell -NoProfile -Command "%s"' % cmd.replace('"', '\\"'), timeout=timeout)
    return out.read().decode("utf-8", "replace").replace("\x00", ""), err.read().decode("utf-8", "replace")


def plan():
    print(textwrap.dedent("""\
      PLAN (nothing is changed by --plan)
      1. DNS  : Cloudflare zone martiendejong.nl, A record %s -> %s (DNS only), token vault 9/204
      2. IIS  : site %s, app pool fromgame, folder %s containing only web.config (reverse proxy to 127.0.0.1:%d)
      3. TLS  : win-acme http-01 for %s into the WebHosting store (see DEPLOY.md); IIS redirects http to https
      4. App  : %s on the server (server/, engine/, worlds/, lib/, index.html), NSSM service %s, Node listens on 127.0.0.1:%d only
      5. Env  : AUTH_MODE=iam, IAM_ISSUER=%s, IAM_CLIENT_ID=%s, PUBLIC_URL=https://%s, SESSION_SECRET generated on the server (never leaves it),
                OPENAI_API_KEY from the vault (a dedicated key with a spend cap is recommended, see DEPLOY.md), GM_RATE_PER_MIN / GM_DAILY_* cost caps
      6. IAM  : needs an OIDC client '%s' with redirect URI https://%s/auth/callback (an IAM production change that needs approval)
      Anyone without an IAM session is turned away: / -> 302 /auth/login, /api/gm -> 401.
      """) % (SITE, HOST, SITE, WEB_DIR, PORT, SITE, APP_DIR, SERVICE, PORT, IAM_ISSUER, IAM_CLIENT_ID, SITE, IAM_CLIENT_ID, SITE))


def dns():
    import requests
    tok = vault(9, 204, "create DNS record for the FROM game")
    H = {"Authorization": "Bearer " + tok, "Content-Type": "application/json"}
    z = requests.get("https://api.cloudflare.com/client/v4/zones", params={"name": "martiendejong.nl"}, headers=H, timeout=30).json()["result"][0]["id"]
    ex = requests.get("https://api.cloudflare.com/client/v4/zones/%s/dns_records" % z, params={"name": SITE}, headers=H, timeout=30).json()["result"]
    body = {"type": "A", "name": SITE, "content": HOST, "ttl": 300, "proxied": False}
    if ex:
        r = requests.put("https://api.cloudflare.com/client/v4/zones/%s/dns_records/%s" % (z, ex[0]["id"]), headers=H, json=body, timeout=30)
    else:
        r = requests.post("https://api.cloudflare.com/client/v4/zones/%s/dns_records" % z, headers=H, json=body, timeout=30)
    print("dns:", r.status_code, "updated" if ex else "created")


def setup(ssh):
    out, _ = ps(ssh, "(Get-NetTCPConnection -LocalPort %d -State Listen -ErrorAction SilentlyContinue | Measure-Object).Count" % PORT)
    if out.strip() not in ("0", ""):
        sys.exit("port %d is already in use on the server; set FROM_PORT and update deploy/web.config" % PORT)
    ps(ssh, "New-Item -ItemType Directory -Force -Path C:\\apps\\fromgame\\logs, C:\\inetpub\\fromgame | Out-Null")
    sftp = ssh.open_sftp()
    sftp.put(os.path.join(HERE, "web.config"), WEB_DIR + "/web.config")
    sftp.close()
    script = ("Import-Module WebAdministration; icacls C:\\inetpub\\fromgame /grant 'IIS_IUSRS:(OI)(CI)RX' | Out-Null; "
              "if(-not (Test-Path IIS:\\AppPools\\fromgame)){ New-WebAppPool -Name fromgame | Out-Null; Set-ItemProperty IIS:\\AppPools\\fromgame -Name managedRuntimeVersion -Value '' }; "
              "if(-not (Get-Website -Name '%s' -ErrorAction SilentlyContinue)){ New-Website -Name '%s' -PhysicalPath C:\\inetpub\\fromgame -HostHeader '%s' -Port 80 -ApplicationPool fromgame | Out-Null; 'site created' } else { 'site exists' }" % (SITE, SITE, SITE))
    print(ps(ssh, script)[0].strip())
    node = ps(ssh, "(nssm get EindeloosVeen Application)")[0].strip()
    if not node.lower().endswith("node.exe"):
        node = ps(ssh, "(Get-Command node).Source")[0].strip()
    have, _ = ps(ssh, "nssm status %s" % SERVICE)
    if "SERVICE_" not in have:
        cmd = ("nssm install {s} '{n}' 'C:\\apps\\fromgame\\server\\server.js'; nssm set {s} AppDirectory C:\\apps\\fromgame; nssm set {s} Start SERVICE_AUTO_START; "
               "nssm set {s} AppStdout C:\\apps\\fromgame\\logs\\out.log; nssm set {s} AppStderr C:\\apps\\fromgame\\logs\\err.log; nssm set {s} AppRotateFiles 1").format(s=SERVICE, n=node)
        print(ps(ssh, cmd)[0].strip())
    print("setup done; next: --server, --env, then TLS (see DEPLOY.md)")


def upload(ssh):
    sftp = ssh.open_sftp()

    def mkdirs(remote):
        cur = remote.split("/")[0]
        for p in remote.split("/")[1:]:
            cur += "/" + p
            try:
                sftp.stat(cur)
            except IOError:
                sftp.mkdir(cur)
    n = 0
    for d in CODE_DIRS:
        for root, dirs, files in os.walk(os.path.join(ROOT, d)):
            dirs[:] = [x for x in dirs if x not in ("node_modules", "__pycache__", ".git")]
            rel = os.path.relpath(root, ROOT).replace(os.sep, "/")
            mkdirs("%s/%s" % (APP_DIR, rel))
            for fn in files:
                local, remote = os.path.join(root, fn), "%s/%s/%s" % (APP_DIR, rel, fn)
                if rel.startswith("assets"):   # big binaries: skip when the remote file has the same size
                    try:
                        if sftp.stat(remote).st_size == os.path.getsize(local):
                            continue
                    except IOError:
                        pass
                sftp.put(local, remote)
                n += 1
    for f in CODE_FILES:
        sftp.put(os.path.join(ROOT, f), "%s/%s" % (APP_DIR, f))
        n += 1
    sftp.close()
    print("uploaded %d files (never tests/, docs/, .git, .local)" % n)


def env(ssh):
    openai = vault(int(os.environ.get("FROM_OPENAI_PROJECT", "9")), int(os.environ.get("FROM_OPENAI_CRED", "523")), "FROM game language model key on the server")
    csec = os.environ.get("FROM_IAM_CLIENT_SECRET", "")
    vars_ = {"PORT": str(PORT), "HOST": "127.0.0.1", "AUTH_MODE": "iam", "IAM_ISSUER": IAM_ISSUER, "IAM_CLIENT_ID": IAM_CLIENT_ID, "PUBLIC_URL": "https://" + SITE,
             "OPENAI_API_KEY": openai, "GM_MODEL_TALK": "gpt-6-luna", "GM_MODEL": "gpt-6.2-sol", "GM_RATE_PER_MIN": "30", "GM_DAILY_PER_USER": "1500", "GM_DAILY_MAX": "8000"}
    if csec:
        vars_["IAM_CLIENT_SECRET"] = csec
    if REQUIRED_ROLE:
        vars_["REQUIRED_ROLE"] = REQUIRED_ROLE
    if ALLOWED_EMAILS:
        vars_["ALLOWED_EMAILS"] = ALLOWED_EMAILS
    arr = ",".join("'%s=%s'" % (k, v.replace("'", "''")) for k, v in vars_.items())
    lines = ["$ErrorActionPreference='Stop'", "$f='C:\\apps\\fromgame\\session.secret'",
             "if(-not (Test-Path $f)){ $b=New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b) | Set-Content -NoNewline $f; icacls $f /inheritance:r /grant 'Administrators:F' /grant 'SYSTEM:F' | Out-Null }",
             "$ss=(Get-Content $f -Raw).Trim()", "$a=@(" + arr + ",('SESSION_SECRET='+$ss))",
             "& nssm set %s AppEnvironmentExtra $a | Out-Null" % SERVICE,   # always `nssm set` with the full list, never a registry write
             "& nssm restart %s | Out-Null" % SERVICE]
    sftp = ssh.open_sftp()
    path = APP_DIR + "/_env.ps1"
    with sftp.open(path, "w") as f:
        f.write("\n".join(lines))
    try:
        print(ps(ssh, "& C:\\apps\\fromgame\\_env.ps1; Start-Sleep 4; (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%d/health).Content" % PORT, 90)[0].strip())
    finally:
        ps(ssh, "Remove-Item C:\\apps\\fromgame\\_env.ps1 -Force")
        sftp.close()


def check():
    import requests
    base = "https://" + SITE
    s = requests.Session()
    bad = 0
    tests = [("GET /", lambda: s.get(base + "/", allow_redirects=False, timeout=20), lambda r: r.status_code == 302 and "/auth/login" in r.headers.get("location", "")),
             ("POST /api/gm", lambda: s.post(base + "/api/gm", json={"mode": "talk"}, timeout=20), lambda r: r.status_code == 401),
             ("GET /engine/game.js", lambda: s.get(base + "/engine/game.js", allow_redirects=False, timeout=20), lambda r: r.status_code == 302),
             ("GET /server/gm.js", lambda: s.get(base + "/server/gm.js", allow_redirects=False, timeout=20), lambda r: r.status_code in (302, 404)),
             ("GET /auth/login", lambda: s.get(base + "/auth/login", allow_redirects=False, timeout=20), lambda r: r.status_code == 302 and IAM_ISSUER.split("/auth")[0] in r.headers.get("location", ""))]
    for name, call, ok in tests:
        r = call()
        good = ok(r)
        bad += 0 if good else 1
        print("%-22s -> %s %s" % (name, r.status_code, "OK" if good else "FAIL"))
    sys.exit(1 if bad else 0)


def live(ssh):
    """Add LIVE_TOKEN (game-master bridge secret, generated on the server) to the existing service environment WITHOUT touching the other variables; fetch it to tools/.gmlive_token (gitignored)."""
    lines = ["$ErrorActionPreference='Stop'", "$f='C:\\apps\\fromgame\\live.token'",
             "if(-not (Test-Path $f)){ $b=New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); ([BitConverter]::ToString($b) -replace '-','').ToLower() | Set-Content -NoNewline $f; icacls $f /inheritance:r /grant 'Administrators:F' /grant 'SYSTEM:F' | Out-Null }",
             "$t=(Get-Content $f -Raw).Trim()", "$cur=@(& nssm get %s AppEnvironmentExtra) | ForEach-Object { ($_ -replace '[^\\x20-\\x7e]','').Trim() } | Where-Object { $_ -match '^[A-Za-z_][A-Za-z0-9_]*=' -and $_ -notlike 'LIVE_TOKEN=*' }" % SERVICE,
             "$a=@($cur) + ('LIVE_TOKEN='+$t)", "& nssm set %s AppEnvironmentExtra $a | Out-Null" % SERVICE, "& nssm restart %s | Out-Null" % SERVICE]
    sftp = ssh.open_sftp()
    path = APP_DIR + "/_live.ps1"
    with sftp.open(path, "w") as f:
        f.write("\n".join(lines))
    try:
        print(ps(ssh, "& C:\\apps\\fromgame\\_live.ps1; Start-Sleep 4; (Invoke-WebRequest -UseBasicParsing http://127.0.0.1:%d/health).Content" % PORT, 90)[0].strip())
        with sftp.open(APP_DIR + "/live.token") as f:
            tok = f.read().decode().strip()
        open(os.path.join(ROOT, "tools", ".gmlive_token"), "w").write(tok)
        print("token saved to tools/.gmlive_token (%d chars)" % len(tok))
    finally:
        ps(ssh, "Remove-Item C:\\apps\\fromgame\\_live.ps1 -Force")


if __name__ == "__main__":
    a = sys.argv[1:]
    if "--plan" in a or not a:
        plan()
        sys.exit(0)
    if "--check" in a:
        check()
    if "--dns" in a:
        dns()
    ssh = connect() if any(x in a for x in ("--setup", "--server", "--env", "--live")) else None
    try:
        if "--setup" in a:
            setup(ssh)
        if "--server" in a:
            upload(ssh)
            print(ps(ssh, "nssm restart %s" % SERVICE)[0].strip())
        if "--env" in a:
            env(ssh)
        if "--live" in a:
            live(ssh)
    finally:
        if ssh:
            ssh.close()
