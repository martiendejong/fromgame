# The road loop must be invisible: the land before the seam is an exact copy of the land after it, and the jump itself has no fade.
import subprocess, time, os, json
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8873')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 640, 'height': 400}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8873/index.html?auto=1&at=town&t=700&scenario=empty_road&seed=3'); pg.wait_for_timeout(3000)
        print(pg.evaluate("""() => { window.__freezeFx = true; const g = window.__game, W = g.world, LP = W.loop, out = {}; g.flags.arrivedTown = true; g.arr = { stage: 'done' };
          // 1. numbers: heights, road distances and colliders are identical on both sides of the seam
          let maxH = 0, maxR = 0; for (let i = 0; i < 400; i++) { const x = -300 + Math.random() * 600, z = LP.zb - 420 + Math.random() * 820; maxH = Math.max(maxH, Math.abs(W.heightAt(x, z) - W.heightAt(x, z - LP.P))); maxR = Math.max(maxR, Math.abs(Math.min(W.roadDist(x, z), 30) - Math.min(W.roadDist(x, z - LP.P), 30))); }
          out.maxHeightDiff = +maxH.toFixed(6); out.maxRoadDiff = +maxR.toFixed(4);
          // 2. forest: the chunk at the copy position holds the same trees (shifted)
          const CH = 160; W.updateForest(-60, LP.zb - 50, 420, 9999); let sameTrees = 0, diffTrees = 0;
          for (const [k, ch] of W._dbg.chunks) { if (ch.cz * CH < LP.zc) continue; const m = W._dbg.chunks.get(ch.cx * 1000 + (ch.cz - LP.P / CH)); if (!m) continue; const a = ch.cols.map(o => [Math.round(o.x * 10), Math.round((o.z - LP.P) * 10)].join()).sort().join('|'), c = m.cols.map(o => [Math.round(o.x * 10), Math.round(o.z * 10)].join()).sort().join('|'); if (a === c) sameTrees++; else diffTrees++; }
          out.chunksSame = sameTrees; out.chunksDifferent = diffTrees;
          // 3. pictures: render the same view just before the seam and just after the jump
          const grab = (name) => { g.renderer.render(g.scene, g.camera); window.__shots = window.__shots || {}; window.__shots[name] = g.renderer.domElement.toDataURL('image/png'); const c = g.renderer.domElement, t = document.createElement('canvas'); t.width = 64; t.height = 40; const x = t.getContext('2d'); x.drawImage(c, 0, 0, 64, 40); return Array.from(x.getImageData(0, 0, 64, 40).data); };
          g.inCar = true; g.state = 'play'; const pos = (z) => { g.car.x = -58; g.car.z = z; g.car.a = Math.PI; g.car.v = 0; g.player.x = g.car.x; g.player.z = g.car.z; g.camYaw = g.car.a; W.updateForest(g.car.x, g.car.z, 420, 9999); g.updateCamera(0); g.updateLight(1); if (g.fx && g.fx.sky) g.fx.sky.mesh.position.copy(g.camera.position); };
          pos(LP.zb - 3); const A = grab('a'); const zBefore = g.car.z; g.car.z = LP.zb + 1; g.loopCheck(); out.jumped = +(zBefore - g.car.z).toFixed(1); out.fadeOpacity = g.ui.fade.style.opacity;
          const zA = g.car.z; pos(zA - 4); const B = grab('b'); let d = 0; for (let i = 0; i < A.length; i++) d += Math.abs(A[i] - B[i]); out.pictureDiff = +(d / A.length).toFixed(2); out.carZafter = Math.round(zA);
          return JSON.stringify(out); }"""))
        import base64
        os.makedirs(os.path.join(ROOT, 'shots'), exist_ok=True)
        for k in ('a', 'b'):
            d = pg.evaluate("(k) => window.__shots[k]", k); open(os.path.join(ROOT, 'shots', 'loop_%s.png' % k), 'wb').write(base64.b64decode(d.split(',')[1]))
        print(errs); b.close()
finally: srv.terminate()
