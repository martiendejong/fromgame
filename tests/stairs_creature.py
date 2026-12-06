# creatures climb stairs to reach people upstairs; ceilings/upper floors are hidden while you are inside on a lower floor
import subprocess, time, os
from playwright.sync_api import sync_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
srv = subprocess.Popen(['node', 'server/server.js'], cwd=ROOT, env=dict(os.environ, GM_MOCK='1', PORT='8832')); time.sleep(1.2)
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader']); pg = b.new_page(viewport={'width': 900, 'height': 560}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://127.0.0.1:8832/index.html?auto=1&at=town&t=1130'); pg.wait_for_timeout(2500)
        print(pg.evaluate("""() => { const g = window.__game, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1/30); };
          g.npcs.forEach(n => { n.override = { pos: [n.x + 400, n.z + 400], until: 1e9 }; n.x += 400; n.z += 400; n.wp = []; }); g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; g.favor = 0;
          const col = W.places.colony, st = col.stairs, fp = col.fp, tw = (lx, lz) => [col.at[0] + lx * fp.c + lz * fp.s, col.at[1] - lx * fp.s + lz * fp.c];
          const hd = col.size[1] / 2; col.door.target = 1; col.door.open = 1;
          const run = (level, label) => { g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; g.dead = false; g.state = 'play'; g.player.hp = 100;
            const [px, pz] = tw(st.sx0 + 4, 0); g.player.x = px; g.player.z = pz; g.player.y = col.group.position.y + col.levelY(level) + 0.11; g.player.grounded = true; g.player.lx = px; g.player.lz = pz; g.player.vy = 0;
            const [cx, cz] = tw(st.sx0 + 4, hd - 3); g.spawnCreature(1, cx, cz); const c = g.creatures[0]; c.rnd = 1; let maxLvl = 0, t = 0, hurt = false;
            for (let i = 0; i < 2600 && !g.dead; i++) { c.tgt = [g.player.x, g.player.z, 'player']; c.state = 'hunt'; g.update(1/30); maxLvl = Math.max(maxLvl, c.lvl || 0); if (label === 'floor1' && i % 60 === 0) { const dx = c.x - col.at[0], dz = c.z - col.at[1]; (out.trace = out.trace || []).push([i, +(dx * fp.c - dz * fp.s).toFixed(1), +(dx * fp.s + dz * fp.c).toFixed(1), +(c.y - col.group.position.y).toFixed(2), c.lvl, c.state, +c.speed.toFixed(1)]); } if (label === 'attic' && i >= 360 && i < 1500 && i % 30 === 0) { const f2 = col.fp, dx = c.x - col.at[0], dz = c.z - col.at[1]; (out.trace = out.trace || []).push([i, +(dx * f2.c - dz * f2.s).toFixed(1), +(dx * f2.s + dz * f2.c).toFixed(1), +(c.y - col.group.position.y).toFixed(2), c.lvl, +(c.a).toFixed(2)]); } if (g.player.hp < 100) { hurt = true; t = i; break; } }
            out[label + 'Dbg'] = { st: c.state, want: c.wantStairs, goalUp: g.stairGoal(col, c, true).map(v => +v.toFixed(1)), pos: [+c.x.toFixed(1), +c.z.toFixed(1)], tm: g.timeMult, gs: g.state, dead: g.dead, talk: !!g.talking, calm: c.calm, stun: c.stun, claw: c.claw, down: c.down, sl: c.sleeping, ug: c.ug };
            out[label] = { playerLevel: g.player.level, creatureMaxLevel: maxLvl, creatureLevelAtEnd: c.lvl, hurtOrDead: hurt || g.dead, frames: t }; };
          run(2, 'attic'); run(1, 'floor1');
          window.__t = { col, tw, W, g };
          return JSON.stringify(out); }"""))
        def vis(setup):
            return pg.evaluate("(arg) => { const {col, tw, W, g} = window.__t; g.dead = false; g.state = 'play'; g.player.hp = 100; g.creatures.forEach(c => g.scene.remove(c.h.group)); g.creatures = []; " + setup + " return null; }")
        def read():
            pg.wait_for_timeout(300); return pg.evaluate("() => { const {col, g} = window.__t; g.updateLight(0.5); return JSON.stringify({ groups: col.levelGroups.map(l => l ? l.visible : null), roof: col.roof.visible }); }")
        P = "g.player.x = X; g.player.z = Z; g.player.y = Y; g.player.grounded = true; g.player.lx = g.player.x; g.player.lz = g.player.z; g.player.vy = 0;"
        vis("const [ix, iz] = tw(0, 0); " + P.replace('X','ix').replace('Z','iz').replace('Y','col.group.position.y + col.levelY(1) + 0.11'))
        print('on floor 1 :', read())
        vis("const [ix, iz] = tw(0, 0); " + P.replace('X','ix').replace('Z','iz').replace('Y','col.group.position.y + 0.1'))
        print('on ground  :', read())
        vis("const [ix, iz] = tw(0, 0); " + P.replace('X','ix').replace('Z','iz').replace('Y','col.group.position.y + col.levelY(2) + 0.11'))
        print('in attic   :', read())
        vis("g.player.x = col.at[0] + 40; g.player.z = col.at[1] + 40; g.player.y = W.heightAt(g.player.x, g.player.z); g.player.lx = g.player.x; g.player.lz = g.player.z;")
        print('outside    :', read())
        print(errs); b.close()
finally: srv.terminate()
