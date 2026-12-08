async () => {
  const g = window.__game, S = g.sys2, W = g.world, out = {}; const step = n => { for (let i = 0; i < n; i++) g.update(1 / 30); };
  const T = async (name, fn) => { try { out[name] = await fn(); } catch (e) { out[name] = { error: String(e && e.stack || e).slice(0, 500) }; } };
  g.flags.arrivedTown = true; g.arr = { stage: 'done' }; g.inCar = false; g.player.h.group.visible = true; g.npcs.forEach(n => { n.override = { pos: [n.x, n.z], until: 1e9 }; });
  const by = id => g.npcs.find(n => n.id === id);
  const openSpot = () => { for (let r = 40; r < 400; r += 20) for (let a = 0; a < 6.28; a += 0.5) { const x = Math.cos(a) * r, z = 30 + Math.sin(a) * r; if (W.placeAt(x, z) || W.heightAt(x, z) < 0.4) continue; if (W.collide(x, z, 6)[2]) continue; let near = false; for (const id in W.places) { const p = W.places[id]; if (p.at && p.size && Math.hypot(p.at[0] - x, p.at[1] - z) < Math.max(...p.size) / 2 + 12) near = true; } if (!near) return [x, z]; } return [0, 12]; };
  const tp = (x, z) => { g.player.x = x; g.player.z = z; g.player.y = W.heightAt(x, z); g.player.vy = 0; g.player.grounded = true; g.player.lx = x; g.player.lz = z; };
  const RM = Math.random; const rnd = v => { Math.random = () => v; }; const unrnd = () => { Math.random = RM; };
  const mod = await import('/engine/sys2_wheel.js'); const dat = await import('/engine/sys2_data.js'); const sv = await import('/engine/sys2_save.js');
  out.boot = { errors: S.errors.length, things: S.world.things.length, items: g.items.slice() };

  // ---------------- 1 interaction wheel
  await T('wheel', () => {
    const o = {}, n = by('kenny') || g.npcs.find(q => q.alive && !q.hostile); n.x = g.player.x + 1.4; n.z = g.player.z; n.alive = true; n.trust = 2; step(2); g.computeInteract(); o.interact = g.interact && g.interact.kind;
    S.wheel.toggle(); o.open = S.wheel.open; o.type = S.wheel.target.type; o.ids = S.wheel.items.map(i => i.a.id); o.hasSelf = o.ids.includes('self');
    o.visible = !!document.getElementById('s2wheel') && !document.getElementById('s2wheel').hidden;
    const idx = o.ids.indexOf('inspect_npc'); S.wheel.sel = idx; S.wheel.activate(); o.closedAfter = !S.wheel.open;
    S.wheel.toggle(); const si = S.wheel.items.findIndex(i => i.a.id === 'self'); S.wheel.sel = si; S.wheel.activate(); o.selfType = S.wheel.target.type; o.selfIds = S.wheel.items.map(i => i.a.id); S.wheel.close();
    mod.registerAction({ id: 'test_wave', label: 'Wave', types: ['npc'], run: (t, S2) => { S2.say('You wave.'); window.__waved = 1; } }); n.x = g.player.x + 1.4; n.z = g.player.z; step(2); S.wheel.toggle(); o.custom = S.wheel.items.some(i => i.a.id === 'test_wave');
    S.wheel.sel = S.wheel.items.findIndex(i => i.a.id === 'test_wave'); S.wheel.activate(); o.customRan = window.__waved === 1;
    n.items = ['Sandwich']; n.hostile = false; g.player.x = n.x - 1; g.player.z = n.z; rnd(0.01); const had = g.items.length; mod.ACTIONS.find(a => a.id === 'steal').run({ npc: n }, S); step(100); unrnd(); o.stole = g.items.length - had; o.sneakXp = g.skills.sneaking.xp;
    return o; });

  // ---------------- 2 hunger, thirst, food, spoilage, cooking
  await T('needs', () => {
    const o = {}; const b = S.body; b.hunger = 30; b.thirst = 30; g.items.push('Sandwich'); S.body.consume('Sandwich'); o.hungerUp = b.hunger > 45;
    S.body.consume('Water bottle'); o.thirstUp = b.thirst > 60; o.emptyBottle = g.items.includes('Empty bottle');
    const h0 = b.hunger; S.body.tickMinutes(600); o.decay = h0 - b.hunger;
    window.__settings = Object.assign(window.__settings || {}, { difficulty: 'hard' }); const dh = S.d('need'); window.__settings.difficulty = 'relaxed'; const dr = S.d('need'); window.__settings.difficulty = 'normal'; o.diffScale = [dr, 1, dh];
    g.items.push('Sandwich'); step(40); g.clock.abs += 3 * 1440; step(40); o.rotted = g.items.includes('Rotten food') && !g.items.includes('Sandwich');
    const stove = S.world.things.find(t => t.kind === 'stove'); o.hasStove = !!stove; g.items.push('Raw meat', 'Dirty water'); const c = dat.COOK.find(q => q.out === 'Cooked meat'); S.fire.cook(c, null); step(150); o.cooked = g.items.includes('Cooked meat') && !g.items.includes('Raw meat'); o.cookXp = g.skills.cooking.xp;
    S.fire.cook(dat.COOK.find(q => q.out === 'Water bottle'), null); step(150); o.boiled = g.items.includes('Water bottle'); b.hunger = 0; b.thirst = 0; g.player.hp = 100; const hp0 = g.player.hp; S.body.tickMinutes(60); o.starveHurt = g.player.hp < hp0; b.hunger = 80; b.thirst = 80; g.player.hp = 100;
    window.__settings.needs = false; const t0 = b.thirst; S.body.tickMinutes(500); o.offStable = b.thirst === t0; delete window.__settings.needs; return o; });

  // ---------------- 3 stamina, jump, vault, ladders
  await T('move', () => {
    const o = {}, [sx, sz] = openSpot(); tp(sx, sz); step(5); const b = S.body; b.stamina = 100; b.exhausted = false; g.keys.KeyW = true; g.keys.ControlLeft = true; g.camYaw = 0; step(3); o.sprintSpeed = g.player.speed; step(150); o.staminaAfter = b.stamina; o.exhausted = b.exhausted; step(10); o.speedWhenWinded = g.player.speed; g.keys.ControlLeft = false; g.keys.KeyW = false; step(150); o.recovered = b.stamina;
    tp(sx, sz); step(3); b.stamina = 100; b.exhausted = false; g.jump(); o.jumpVy = g.player.vy; step(60); o.landed = g.player.grounded;
    W.addObb(sx, sz - 3.0, 2.5, 0.12, 0); tp(sx, sz); g.player.a = 0; g.keys.KeyW = true; step(40); o.beforeFence = g.player.z; g.jump(); o.vaulting = !!b.vault; step(40); o.afterFence = g.player.z; g.keys.KeyW = false; step(5); o.vaulted = g.player.z < sz - 3.1;
    const L = S.world.things.find(t => t.kind === 'ladder' && t.name === 'Lookout'); o.hasLookout = !!L;
    if (L) { tp(L.bx, L.bz + 0.2); g.player.a = 0; step(3); g.computeInteract(); o.ladderLabel = g.interact && g.interact.label; g.pressF(); o.climbing = !!b.climb; step(100); o.top = g.player.y; o.platY = L.plat.y; o.onDeck = Math.abs(g.player.y - L.plat.y) < 0.5; g.computeInteract(); o.downLabel = g.interact && g.interact.label; g.pressF(); step(100); o.down = Math.abs(g.player.y - W.heightAt(g.player.x, g.player.z)) < 0.6; }
    tp(sx, sz); step(3); b.w.fracture = true; b.w.splint = false; b.w.fracT = 999; g.player.vy = 0; g.jump(); o.fractureNoJump = !g.player.vy; b.w.fracture = false; return o; });

  // ---------------- 4 fire and lanterns
  await T('fire', () => {
    const o = {}, [sx, sz] = openSpot(); tp(sx, sz); step(3); g.clock.min = 1200; g.clock.abs = 1200 + 1440 * 5; g.lastMinute = 1200; step(3); g.items.push('Firewood', 'Firewood', 'Firewood', 'Firewood'); const f = S.fire.placeCampfire(); o.placed = !!f; o.fires = S.fire.fires.length;
    g.f = 0.2; step(5); o.lightOn = S.fire.lights.some(l => l.intensity > 20);
    g.creatures.forEach(q => q.dead = true); step(2); g.creatures = []; g.spawnCreature(1, f.x + 3, f.z); const c = g.creatures[0]; const d0 = Math.hypot(c.x - f.x, c.z - f.z); step(60); o.creatureRepelled = Math.hypot(c.x - f.x, c.z - f.z) - d0; g.creatures.forEach(q => q.dead = true); step(2); g.creatures = [];
    g.items.push('Matches'); const fuel0 = f.fuel; g.clock.abs += 100; step(5); o.fuelBurnt = fuel0 - f.fuel; g.clock.abs += 400; step(5); o.burnedOut = !f.lit; o.addWood = S.fire.addFuel(f); S.fire.relight(f); o.relit = f.lit;
    g.items.push('Lantern', 'Lamp oil'); o.lantern = S.fire.toggleHeld('Lantern'); o.held = !!(S.fire.held && S.fire.held.on); const lf = S.fire.held.fuel; g.clock.abs += 60; step(5); o.lanternBurns = lf - S.fire.held.fuel; o.lanternDur = S.items.durOf('Lantern'); S.fire.toggleHeld('Lantern'); o.putOut = !S.fire.held.on;
    const pid = 'sheriff', integ = W.places[pid].integrity; S.fire.ignite(pid); o.burning = !!S.fire.burning[pid]; g.clock.abs += 8; step(5); o.burnDamage = integ - W.places[pid].integrity; S.fire.clearBurn(pid); o.cleared = !S.fire.burning[pid];
    const p = W.places.diner, near = [p.at[0] + p.size[0] / 2 + 2.5, p.at[1]]; S.fire.add('campfire', near[0], near[1], 200); rnd(0.0001); g.clock.abs += 30; step(5); unrnd(); o.spread = Object.keys(S.fire.burning).length > 0; for (const k of Object.keys(S.fire.burning)) S.fire.clearBurn(k); S.fire.fires.forEach(q => g.scene.remove(q.mesh)); S.fire.fires = []; return o; });

  // ---------------- 5 radio and phone camera
  await T('media', () => {
    const o = {}; let nr = 0; window.addEventListener('from:radio', () => nr++); g.items.push('Radio'); o.on = S.media.toggle(); for (let ch = 0; ch < 3; ch++) { S.media.ch = ch; S.media.nextT = 0; step(3); }
    o.radioLines = nr; S.media.toggle(); o.off = !S.media.on;
    let ev = null; window.addEventListener('from:photo', e => { ev = e.detail; }, { once: true }); const n = by('boyd') || g.npcs[0]; n.x = g.player.x - Math.sin(g.camYaw) * 6; n.z = g.player.z - Math.cos(g.camYaw) * 6; n.alive = true; n.h.group.visible = true;
    S.media.photoCd = 0; const ph = S.media.photo(); o.photo = !!ph; o.subject = ph && ph.subject.type + ':' + ph.subject.name; o.event = !!ev && !!ev.subject; o.albumLen = g.photos.length; g.fx.render && g.fx.render(0.016); o.thumb = !!(ph && ph.thumb); o.journal = S.journalHtml().includes('Photo album');
    return o; });

  // ---------------- 6 durability, repair, rarity, loot
  await T('items', () => {
    const o = {}; if (!g.items.includes('Pistol')) g.items.push('Pistol'); g.ammos.pistol = 20; g.equip('pistol', true); const d0 = S.items.durOf('Pistol'); g.punchCd = 0; g.shootCd = 0; g.gunCd = 0; const am0 = g.ammos.pistol; g.shootGun(); o.worn = d0 - S.items.durOf('Pistol'); o.dbgShot = [g.weapon, am0, g.ammos.pistol, g.inCar, !!g.talking, g.state, g.punchCd];
    S.items.dur.Pistol = 0; const a0 = g.ammos.pistol; g.shootGun(); o.brokenBlocks = g.ammos.pistol === a0; g.items.push('Gun oil'); o.fix = S.items.fix('Pistol', 50); o.fixedTo = S.items.durOf('Pistol'); o.repairXp = g.skills.repair.xp;
    const tally = {}; for (let i = 0; i < 400; i++) { const it = S.items.lootAt('clinic'); tally[it] = (tally[it] || 0) + 1; } o.clinicTop = Object.entries(tally).sort((a, b) => b[1] - a[1]).slice(0, 3).map(x => x[0]); o.clinicHasMed = !!(tally.Bandages && tally.Splint);
    const t2 = {}; for (let i = 0; i < 300; i++) { const it = S.items.lootAt('diner'); t2[it] = 1; } o.dinerFood = !!(t2.Sandwich || t2['Canned food']); o.rarity = [dat.rarityOf('Bandages'), dat.rarityOf('Antibiotics'), dat.rarityOf('Rifle')];
    g.toggleInv(); o.invDecor = g.ui.inv.innerHTML.includes('Pistol') && /\[\d+%\]/.test(g.ui.inv.innerHTML); g.toggleInv();
    g.items.push('Spare parts'); g.car.hp = 40; g.car.x = g.player.x + 2; g.car.z = g.player.z; S.items.use('Spare parts'); o.carFixed = g.car.hp > 60; g.car.hp = 100; return o; });

  // ---------------- 7 colony building
  await T('colony', () => {
    const o = {}, set = g.settlement; set.materials = 40; const w = S.colony.start('well'); o.started = !!w; o.matLeft = set.materials; w.progress = 12; set.paintProject(w); const s1 = w.g.children.length; w.progress = 50; set.paintProject(w); const s2 = w.g.children.length; w.progress = 80; set.paintProject(w); const s3 = w.g.children.length; o.stages = [s1, s2, s3]; o.visibleGrow = s1 < s2 && s2 <= s3;
    tp(w.x + 1, w.z + 1); g.player.a = 0; step(3); g.computeInteract(); o.workLabel = g.interact && g.interact.label; g.items.push('Planks'); const p0 = w.progress; g.pressF(); step(160); o.worked = w.progress - p0; w.progress = 100; set.paintProject(w); set.finishProject(w, null); o.wellThing = S.world.things.some(t => t.kind === 'well'); o.flag = g.flags.built_well;
    const t = S.colony.start('watchtower'); o.tower = !!t; t.progress = 100; set.paintProject(t); set.finishProject(t, null); step(3); o.towerLadder = S.world.things.some(q => q.kind === 'ladder' && q.name === 'Watchtower'); o.towerPlatform = S.world.platforms.some(q => q.name === 'Watchtower');
    const gd = S.colony.start('garden'); const plots0 = set.plots.length; gd.progress = 100; set.paintProject(gd); set.finishProject(gd, null); o.gardenPlot = set.plots.length - plots0; const wl = S.colony.start('walls'); wl.progress = 100; set.paintProject(wl); set.finishProject(wl, null); o.walls = g.flags.walls_reinforced; o.rows = S.colony.rows().length;
    g.save(); g.saved = g.loadSave(); const kinds0 = set.projects.map(q => q.kind).sort().join(','); g.continueGame(); step(3); o.afterLoad = g.settlement.projects.map(q => q.kind).sort().join(','); o.kinds0 = kinds0; o.afterLoadPlatform = S.world.platforms.some(q => q.name === 'Watchtower'); o.wellAfter = S.world.things.some(q => q.kind === 'well'); return o; });

  // ---------------- 8 secret doors, stashes, searchable furniture
  await T('secrets', () => {
    const o = {}; const kinds = S.world.things.filter(t => t.kind === 'secret').map(t => t.sk); o.kinds = [...new Set(kinds)].sort(); o.searchables = S.world.things.filter(t => t.kind === 'search').length;
    const bk = S.world.things.find(t => t.sk === 'bookcase'); o.bookcase = !!bk; tp(bk.x + 0.5, bk.z + 1.0); g.player.level = 0; step(3); g.computeInteract(); o.label = g.interact && g.interact.label; const n0 = g.items.length; g.pressF(); o.bar = !!S.ui.job; step(4 * 30 + 90); o.open = S.world.state[bk.id]; o.hingeTurned = Math.abs(bk.hinge.rotation.y) > 1; S.world.use(bk); o.stash = g.items.length - n0; o.looted = S.world.state[bk.id];
    const cu = S.world.things.find(t => t.kind === 'search'); tp(cu.x + 0.4, cu.z + 0.4); g.player.level = 0; step(3); rnd(0.1); const m0 = g.items.length; S.world.use(cu); step(150); unrnd(); o.searchGot = g.items.length - m0; o.searchedLabel = S.world.labelOf(cu);
    const pl = S.world.things.find(t => t.sk === 'plank'); if (pl) { o.plankHidden = !S.world.visible(pl); tp(pl.x, pl.z); g.player.level = 0; step(100); o.plankNoticed = S.world.visible(pl); }
    const c2 = S.world.things.filter(t => t.kind === 'search')[3]; tp(c2.x + 0.4, c2.z + 0.4); step(2); S.world.use(c2); step(20); g.player.x += 5; step(5); o.cancelled = !S.ui.job; return o; });

  // ---------------- 9 quick use and hotbar
  await T('hotbar', () => {
    const o = {}; g.items.push('Water bottle', 'Bandages', 'Sandwich'); step(40); S.items.refreshHot(); o.hot = S.items.hot.slice(); o.sixMax = S.items.hot.length <= 6 && S.items.hot.length >= 3; const sel0 = S.items.sel; S.items.cycle(1); o.cycled = S.items.sel !== sel0 || S.items.hot.length === 1; S.items.cycle(-1); o.back = S.items.sel === sel0;
    S.items.sel = S.items.hot.indexOf('Water bottle'); S.body.thirst = 30; window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE', bubbles: true })); o.eUsed = S.body.thirst > 50; o.bar = !!document.getElementById('s2hotbar') && document.getElementById('s2hotbar').children.length > 0; return o; });

  // ---------------- 10 wounds and medicine
  await T('wounds', () => {
    const o = {}, b = S.body; b.fromJSON(null); const w = b.w; g.player.hp = 100; rnd(0.01); b.onHurt(30, { id: 'x' }, 'creature'); o.bleed = w.bleed > 0; b.onHurt(14, null, 'fall'); o.fracture = w.fracture; unrnd();
    const hp0 = g.player.hp; b.tickMinutes(10); o.bleedHurts = hp0 - g.player.hp; g.items.push('Bandages'); g.useBandage(); o.bandaged = w.bleed === 0; o.firstaidXp = g.skills.firstaid.xp;
    g.items.push('Splint'); o.splinted = b.take('Splint') && w.splint; o.splintShorter = w.fracT <= 1.5 * 1440;
    w.bleed = 1; w.open = 400; rnd(0.0001); b.tickMinutes(60); unrnd(); o.infected = w.infOn; w.bleed = 0; const i0 = w.infection; b.tickMinutes(1440); o.infGrows = w.infection - i0; g.items.push('Antibiotics'); const i1 = w.infection; b.take('Antibiotics'); o.abxHelps = i1 - w.infection;
    const med = g.npcs.find(n => n.cast.skill === 'medicine') || g.npcs[0]; if (med.cast.skill !== 'medicine') med.cast = Object.assign({}, med.cast, { skill: 'medicine' }); med.alive = true; med.hostile = false; med.afraid = false; med.trust = 1; w.bleed = 2; w.fracture = true; w.infOn = true; w.infection = 60; const line = b.treatBy(med); o.medic = w.bleed === 0 && w.splint && w.infection < 20; o.medicLine = line;
    b.fromJSON(null); window.__settings.difficulty = 'hard'; const hard = S.d('wound'); window.__settings.difficulty = 'relaxed'; const rel = S.d('wound'); window.__settings.difficulty = 'normal'; o.wscale = [rel, hard]; return o; });

  // ---------------- 11 skills
  await T('skills', () => {
    const o = {}; const k = g.skills; o.shape = Object.keys(k).sort().join(','); S.skills.fromJSON(null); S.skills.gain('cooking', 25); o.lv = g.skills.cooking.lv; S.skills.gain('driving', 70); o.driving = g.skills.driving.lv; o.html = S.skills.html().includes('Cooking'); const dr0 = g.play.diff('perception'); S.skills.gain('sneaking', 200); o.perk = g.play.diff('perception') < dr0; o.persist = JSON.stringify(S.skills.toJSON()); return o; });

  // ---------------- 12 save v2
  await T('save', () => {
    const o = {}; g.save(); const raw = JSON.parse(localStorage.getItem('from.save')); o.v = raw.v; o.chk = !!raw.chk; o.sys2 = !!raw.sys2 && !!raw.sys2.body;
    g.save(); o.bak2 = localStorage.getItem('from.save.bak') !== null;
    const old = JSON.parse(JSON.stringify(raw)); delete old.v; delete old.sys2; delete old.chk; delete old.ts; localStorage.setItem('from.save', JSON.stringify(old)); const ld = g.loadSave(); o.oldLoads = !!ld && ld.v === 2 && ld.migratedFrom === 0; g.saved = ld; g.continueGame(); step(3); o.oldRuns = g.state === 'play' && S.body.hunger > 0 && g.skills.cooking.lv === 0;
    g.save(); g.save(); localStorage.setItem('from.save', '{"v":2,"broken'); const l2 = g.loadSave(); o.corruptFallback = !!l2 && l2.v === 2;
    const good = JSON.parse(localStorage.getItem('from.save.bak')); localStorage.setItem('from.save', JSON.stringify(Object.assign({}, good, { day: 99 }))); const l3 = g.loadSave(); o.tamperRejected = !l3 || l3.day !== 99;
    localStorage.removeItem('from.save'); localStorage.removeItem('from.save.bak'); o.noSave = g.loadSave() === null;
    g.save(); const txt = S.save.exportText(); o.exportLen = txt.length; const parsed = JSON.parse(txt); o.exportOk = parsed.v === 2 && !!parsed.chk; const r1 = S.save.importText('not json'); o.badImport = !r1.ok; const r2 = S.save.importText(txt); o.goodImport = r2.ok; step(3); o.importState = g.state;
    const r3 = S.save.importText(JSON.stringify({ hello: 1 })); o.rejectsRandomJson = !r3.ok; o.migrateNull = sv.migrate({}) === null;
    localStorage.removeItem('from.save'); S.save.lastAuto = -999; S.wasInside = true; const pl = W.places.sheriff; g.player.x = pl.doorOut[0]; g.player.z = pl.doorOut[1] + 3; step(3); o.autosaved = localStorage.getItem('from.save') !== null; S.save.lastAuto = -999;
    const h = S.body.hunger; g.clock.abs += 1440; step(3); o.dormancyDecay = h - S.body.hunger;
    const m = S.save.dialog(); o.dialog = !!m && !!m.querySelector('#s2exp') && m.querySelector('#s2exp').value.length > 50; m && m.close(); o.panels = S.menuRows().filter(r => r.id).map(r => r.id).slice(0, 30); return o; });
  out.errors = S.errors.slice(0, 5);
  return out;
}
