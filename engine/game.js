// Core game loop: player/car, clock and light, NPC schedules, creatures, interactions, GM hooks. World-specific content comes from the pack.
import { frame as peopleFrame } from './characters.js';
import { RenderFX } from './render.js';
import * as THREE from 'three';
import { createWorld } from './world.js';
import { createWorld2 } from './world2.js';   // World II (seasons, trails, farms, power/fuel, village streets, far scenery...)
import * as M from './models.js';
import { clamp, lerp, smoothstep, polyDist, fmtTime, rng, fbm } from './util.js';
import { Director } from './director.js';
import { Story } from './story.js';
import { inUG } from './tunnels.js';
import { Settlement, skillOf } from './settlement.js';
import { handleRequest, shoutRequest, holderOf } from './requests.js';
import { POOLS } from '../worlds/from/events.js';
import { buildUI, STR } from './ui.js';
import { makeAudio } from './audio.js';
import { installUIPlus } from './ui_plus.js';
import { npcReply, offlineAct, OFFLINE_TEXT } from './offline.js';
import { AI2 } from './ai2.js';   // creatures and AI II (engine/ai2_*.js)
import { Sys2 } from './sys2.js';   // systems II (round 2): needs, wounds, fire, radio/phone, wheel, secrets, colony, save v2 (wraps methods on the instance)
import { Life2 } from './life2.js';   // round 2: village life II (conversations, crowds, kids, funerals, routines, emotes, faces); all code in engine/life2*.js
import { Play } from './play.js';   // gameplay layer: passengers, NPC drivers, car damage, throwables, traps, crafting, barter, chores, achievements, difficulty
import { installGmLive } from './gmlive.js';   // live game-master bridge (a GM reads the state and queues commands, see server/live.js)
import { installStoryR2 } from './story_r2.js';   // story round 2: GM memory, endings, world events, clues (engine/story_r2*.js)

const BEAT_NL = {
  arrive: 'Je rijdt alleen door een bosrijke omgeving. Je navigatie is twintig minuten geleden uitgevallen; de radio geeft alleen ruis. Na een bocht moet je remmen: een enorme omgevallen boom versperrt de weg. Zwarte kraaien cirkelen erboven. Je herkent de situatie meteen.',
  van: 'In je spiegel nadert een witte bestelbus. Hij stopt dertig meter achter je. Een man van middelbare leeftijd stapt uit en loopt naar je raam.',
  turnback: 'Je keert de auto. De weg is leeg en stil.', town: 'Een klein dorp. Een diner, een sheriffspost. Onmiskenbaar het dorp uit de serie.',
};
const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

export class Game {
  constructor(canvas, pack) {
    this.pack = pack; this.canvas = canvas; this.lang = localStorage.getItem('from.lang2') || 'en'; // English is the default and the game language; NL stays as an optional toggle
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(62, 1, 0.15, 1200); this.scene.add(this.camera);
    this.scene.fog = new THREE.FogExp2(0x8a9a9a, 0.007); this.scene.background = new THREE.Color(0x8a9a9a);
    // lights
    this.hemi = new THREE.HemisphereLight(0x9bb0c0, 0x2a3326, 1.0); this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff0d0, 2.2); this.scene.add(this.sun, this.sun.target);
    this.moon = new THREE.DirectionalLight(0x6f86c8, 0.0); this.moon.position.set(-60, 120, 80); this.scene.add(this.moon);
    this.torch = new THREE.SpotLight(0xfff2d8, 0, 55, 0.5, 0.55, 1.2); this.scene.add(this.torch, this.torch.target);
    this.torchOn = true; this.pl = [0, 1, 2, 3].map(() => { const l = new THREE.PointLight(0xffc27a, 0, 16, 1.6); this.scene.add(l); return l; });
    this.headL = new THREE.SpotLight(0xfff0c8, 0, 60, 0.5, 0.5, 1.2); this.scene.add(this.headL, this.headL.target);
    // stars
    { const n = 700, p = new Float32Array(n * 3), r = rng(5); for (let i = 0; i < n; i++) { const a = r() * 6.283, b = Math.acos(r() * 0.95), R = 900; p[i * 3] = Math.sin(b) * Math.cos(a) * R; p[i * 3 + 1] = Math.cos(b) * R; p[i * 3 + 2] = Math.sin(b) * Math.sin(a) * R; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); this.scene.add(this.stars); }
    this.fx = new RenderFX(this);   // render pipeline: tone mapping, IBL, shadows, post, sky (engine/render.js)
    this.world = createWorld(pack); this.scene.add(this.world.group); this.world2 = createWorld2(this);
    this.audio = makeAudio(this); this.ui = buildUI(this); this.dir = new Director(this); this.story = new Story(this);
    this.keys = {}; this.mouse = { dx: 0, dy: 0, lock: false }; this.camYaw = 0; this.camPitch = 0.22; this.camDist = 5.6; this.camAuto = 0;
    this.state = 'title'; this.paused = false; this.talking = null; this.items = []; this.flags = {}; this.tension = 0.1; this.creatures = []; this.npcs = []; this.extra = []; this.inCar = false;
    this.vehicles = []; this.drops = []; this.settlement = new Settlement(this); this.clock = { day: 1, min: 0, abs: 0 }; this.timeMult = 1; this.sleeping = false; this.objective = ''; this.time = 0; this.lastMinute = -1; this.blackoutT = 0; this.prayAt = 0; this.discovered = new Set(); this.knownPois = new Set(); this.heat = 0; this.lastAttackAt = -99; this.graves = []; this.weather = { type: 'clear', thunderT: 20 }; this.rain = 0; this.mapSpan = 2600; this.wards = []; this.carried = null; this.tracers = []; this.punchCd = 0; this.punchT = 0; this.hurtT = 0; this.flashT = 0; this.flashL = new THREE.PointLight(0xffd9a0, 0, 30, 1.6); this.scene.add(this.flashL); this.saved = this.loadSave();
    this.play = new Play(this); this.ai2 = new AI2(this); this.life2 = new Life2(this); this.bindInput(); this.resize(); window.addEventListener('resize', () => this.resize()); this.ui.refreshText(); installUIPlus(this); this.sys2 = new Sys2(this); installStoryR2(this); installGmLive(this); this.setupTitle();
  }
  S() { return STR[this.lang]; } t(k) { return this.S()[k] ?? k; }
  isNight() { const m = this.clock.min, c = this.pack.clock; return m >= c.sunset || m < c.sunrise; }
  resize() { const w = window.innerWidth, h = window.innerHeight; this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.W = w; this.H = h; if (this.fx) this.fx.resize(w, h); }
  // ---------------------------------------------------------------- setup
  setupTitle() {
    const T = this.ui.title; T.querySelector('#bstart').onclick = () => this.newGame(); const bc = T.querySelector('#bcont'); if (this.saved) { bc.hidden = false; bc.onclick = () => this.continueGame(); }
    T.querySelector('#blang').onclick = () => { this.lang = this.lang === 'nl' ? 'en' : 'nl'; localStorage.setItem('from.lang2', this.lang); this.ui.refreshText(); };
    this.ui.death.querySelector('button').onclick = () => this.retry();
    this.ui.act.hidden = true; this.ui.hud.hidden = true; this.ui.refreshText(); this.renderLoop();
  }
  initEntities(startMin, day) {
    for (const o of [...this.npcs, ...this.creatures, ...this.extra]) this.scene.remove(o.h ? o.h.group : o.group); this.npcs = []; this.creatures = []; this.extra = [];
    this.spawnNestLater = true; this.favor = 0; this.ammos = { pistol: 0, rifle: 0 }; this.weapon = 'fists'; if (this.heldGun) { this.player.h.parts.armR.remove(this.heldGun); this.heldGun = null; } this.hurtAt = -99; this.carried = null; for (const w of this.wards) this.scene.remove(w.g); this.wards = []; for (const t of this.world.talismans) { t.taken = false; t.hp = 72 + Math.floor((this.story.r ? this.story.r() : 0.5) * 28); t.mesh.visible = true; t.stone.visible = true; } for (const id in this.world.places) { const pl = this.world.places[id]; if (pl.barrier) pl.barrier.off = false; if (pl.door) { pl.door.target = 0; pl.door.open = 0; } }
    const c = this.pack.clock; this.clock.day = day; this.clock.min = startMin; this.clock.abs = (day - 1) * 1440 + startMin; this.lastMinute = Math.floor(startMin);
    const P = this.world.places, r = rng(42);
    for (const cs of this.pack.cast.concat(this.story.locals || [])) {
      if (cs.optional || (cs.spawn && cs.spawn !== 'local') || this.story.people.some(p => p.entry.id === cs.id)) continue; const npc = this.makeNpc(cs, 0, 0), tg = this.npcTarget(npc), p = P[tg.place];
      if (p && p.size) { const q = p.interior(r); npc.x = q[0]; npc.z = q[1]; } else if (p) { npc.x = p.at[0] + 3; npc.z = p.at[1] + 5; } else { npc.x = (r() - 0.5) * 80; npc.z = 4; }
      npc.destKey = tg.place; this.placeNpc(npc);
    }
    if (!this.player) { this.player = { x: 0, z: 0, y: 0, a: 0, hp: 100, h: M.makeHuman({ skin: 0.45, shirt: [0.35, 0.4, 0.5], pants: [0.2, 0.22, 0.3], hair: [0.12, 0.09, 0.07] }, { id: 'player', outfit: 'jacket' }), t: 0, speed: 0 }; this.scene.add(this.player.h.group); }
    if (!this.car) { this.car = { x: 0, z: 0, a: 0, v: 0, fuel: this.pack.start.car.fuel, g: M.makeCar() }; this.scene.add(this.car.g); }
    this.car.id = 'car_player'; this.car.label = 'Your car'; this.car.owner = 'player'; this.initVehicles(); this.initDrops(); this.settlement.init();
  }
  makeNpc(cs, x, z) {
    if (cs.skill === undefined) cs.skill = ({ donna: 'farming', sara: 'cooking', jim: 'repair', thomas: 'mechanic', boyd: 'guard', kenny: 'guard' })[cs.id] ?? skillOf(cs.role);
    const h = M.makeHuman(cs.look, { id: cs.id, female: cs.female, armed: cs.armed, char: { boyd: 12, kenny: 15, donna: 10, jade: 4, tabitha: 1, victor: 2, sara: 5, jim: 9, thomas: 8 }[cs.id] }); this.scene.add(h.group); const n = { hp: 100, anger: 0, id: cs.id, name: cs.name, cast: cs, x, z, a: 0, h, alive: true, mood: 'neutral', wp: [], destKey: null, t: Math.random() * 9, say: 0, override: null, idle: 0, speed: 0, items: (cs.keys || []).map(id => this.keyName(id)) }; this.npcs.push(n); this.story.initNpc(n); return n;
  }
  placeNpc(n) { const pl = this.world.placeAt(n.x, n.z), ty = pl ? pl.group.position.y + 0.09 : this.world.heightAt(n.x, n.z); n.gy = n.gy === undefined || Math.abs(n.gy - ty) > 1.5 ? ty : n.gy + (ty - n.gy) * 0.4; n.h.group.position.set(n.x, n.gy, n.z); n.h.group.rotation.y = n.a; }
  newGame() {
    this.audio.start(); const c = this.pack.clock; this.items = [...this.pack.start.items, this.keyName('car_player')]; this.flags = {}; this.tension = 0.1; this.dir.log = [];
    this.story.startRun(this.forceSeed, this.forceScenario); this.initEntities(c.start.h * 60 + c.start.m, c.start.day); this.play.fromJSON(null);
    const r = this.pack.road; this.car.x = r.start.at[0]; this.car.z = r.start.at[1]; this.car.a = r.start.heading; this.car.v = 0; this.player.hp = 100; this.inCar = true; this.camYaw = this.car.a;
    this.spawnNest(); this.revealAround(0, 0, 230); for (const pl of this.pack.places) if (!pl.hidden && pl.canon !== 'low' && Math.hypot(pl.at[0], pl.at[1]) < 420) this.revealAround(pl.at[0], pl.at[1], 120); this.navTarget = 'colony'; this.begin(); this.say('narrator', this.lang === 'nl' ? BEAT_NL.arrive : this.pack.beats[0].text); this.setObjective(this.lang === 'nl' ? 'Kijk wat er met de weg is.' : 'See what is wrong with the road.'); this.dir.note('start', 'arrived by car, tree on road; opening: ' + this.story.scenario.id);
    if (this.van) { this.scene.remove(this.van.g); } this.van = null; this.arr = { stage: 'wait', t: 0 }; this.world.updateForest(this.car.x, this.car.z);
  }
  continueGame() {
    const s = this.saved; if (!s) return this.newGame(); this.audio.start(); this.discovered = new Set(s.disc || []); this.story.fromJSON(s.story); this.arr = { stage: 'done' }; this.items = s.items; this.flags = s.flags; this.tension = s.tension || 0.3; this.dir.log = [];
    this.initEntities(this.pack.clock.sunrise + 90, s.day); for (const id of s.dead || []) { const n = this.npcs.find(n => n.id === id); if (n) { n.alive = false; n.h.group.visible = false; } }
    for (const sn of s.npcs || []) { let n = this.npcs.find(x => x.id === sn.id); if (!n && sn.id[0] === 'g' && sn.alive) { const e = this.story.castEntry(sn.id), d = this.world.places.diner; if (e) { n = this.makeNpc(e, d.doorOut[0] + 2, d.doorOut[1]); n.override = { place: 'diner', until: 1e9 }; this.placeNpc(n); } } if (n) { n.trust = sn.trust; n.fear = sn.fear; if (!sn.alive) { n.alive = false; n.h.group.visible = false; } } }
    this.play.fromJSON(s.play); const sp = this.world.places.sheriff; this.player.x = sp.doorOut[0]; this.player.z = sp.doorOut[1]; this.inCar = false; this.car.x = 14; this.car.z = 6; this.car.a = 1.57; this.player.hp = 100; this.flags.arrivedTown = true; this.spawnNest(); this.begin(); this.say('system', `${this.t('day')} ${s.day}`);
    this.world.updateForest(this.player.x, this.player.z);
  }
  begin() { this.state = 'play'; this.ui.act.hidden = false; this.ui.log.hidden = false; this.ui.prompt.hidden = false; this.ui.title.hidden = true; this.ui.death.hidden = true; this.ui.hud.hidden = false; this.canvas.focus(); this.dead = false; this.killer = null; this.player.h.group.rotation.x = 0; this.player.h.parts.armL.rotation.z = 0; this.player.h.parts.armR.rotation.z = 0; this.camera.fov = 62; this.camera.updateProjectionMatrix(); this.ui.fade.style.transition = ''; this.ui.fade.style.opacity = 0; }
  retry() { if (this.saved) { this.ui.death.hidden = true; this.continueGame(); } else location.reload(); }
  loadSave() { try { return JSON.parse(localStorage.getItem('from.save') || 'null'); } catch { return null; } }
  save() { try { const s = { story: this.story.toJSON(), npcs: this.npcs.map(n => ({ id: n.id, alive: n.alive, trust: n.trust, fear: n.fear })), disc: [...this.discovered], day: this.clock.day, items: this.items, flags: this.flags, tension: this.tension, dead: this.npcs.filter(n => !n.alive).map(n => n.id), play: this.play.toJSON() }; localStorage.setItem('from.save', JSON.stringify(s)); this.saved = s; } catch { /* storage blocked */ } }
  // ---------------------------------------------------------------- input
  bindInput() {
    const k = this.keys;
    addEventListener('keydown', e => {
      if (this.state !== 'play' || this.paused) return; const tag = (e.target.tagName || '').toLowerCase();
      if (e.code === 'Escape') { e.preventDefault(); this.escape(); return; }
      if (tag === 'input') return;
      k[e.code] = true;
      if (e.code === 'KeyF') this.pressF(); else if (e.code === 'KeyZ') this.trySleep(true); else if (e.code === 'KeyL') this.torchOn = !this.torchOn; else if (e.code === 'KeyX') this.placeTalisman(); else if (e.code === 'Space') this.jump(); else if (e.code === 'KeyV') this.attack(); else if (e.code === 'KeyG') this.shootGun(); else if (e.code === 'KeyK') this.kick(); else if (e.code === 'Digit1') this.equip('fists'); else if (e.code === 'Digit2') this.equip('pistol'); else if (e.code === 'Digit3') this.equip('rifle'); else if (e.code === 'KeyB') this.useBandage(); else if (e.code === 'KeyM') this.toggleMap(); else if (e.code === 'KeyI') this.toggleInv(); else if (e.code === 'KeyN') this.cycleNav(); else if (e.code === 'Equal' && !this.ui.map.hidden) { this.mapSpan = Math.max(900, this.mapSpan * 0.6); this.drawMap(); } else if (e.code === 'Minus' && !this.ui.map.hidden) { this.mapSpan = Math.min(14000, this.mapSpan * 1.6); this.drawMap(); } else if (e.code === 'KeyH') this.shout(this.nearestCreature(this.player.x, this.player.z, 40) ? 'Help!' : 'Hey! Over here!'); else if (e.code === 'KeyY') { e.preventDefault(); document.exitPointerLock?.(); this.shoutMode = true; const i = this.ui.act.querySelector('input'); i.placeholder = 'Shout something... (Enter)'; i.focus(); }
      else if (e.code === 'Enter') { e.preventDefault(); document.exitPointerLock?.(); this.ui.act.querySelector('input').focus(); }
      else if (e.code === 'Tab') { e.preventDefault(); this.toggleJournal(); }
      this.play.key(e);
      if (['Space', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', e => { k[e.code] = false; });
    this.canvas.addEventListener('mousedown', () => { if (this.state === 'play' && !this.talking) { if (this.mouse.lock) this.attack(); else this.canvas.requestPointerLock?.(); } });
    this.canvas.addEventListener('contextmenu', e => { e.preventDefault(); if (this.state === 'play') this.shootGun(); });
    document.addEventListener('pointerlockchange', () => { this.mouse.lock = document.pointerLockElement === this.canvas; });
    addEventListener('mousemove', e => { if (this.mouse.lock) { { const st = window.__settings || {}, sn = st.sens ?? 1; this.camYaw -= e.movementX * 0.0024 * sn; this.camPitch = clamp(this.camPitch + e.movementY * 0.0021 * sn * (st.invertY ? -1 : 1), -0.25, 1.1); } this.camAuto = 2; } });
    addEventListener('wheel', e => { this.camDist = clamp(this.camDist + Math.sign(e.deltaY) * 0.6, 3, 12); });
    this.ui.act.onsubmit = e => { e.preventDefault(); const i = this.ui.act.querySelector('input'), v = i.value.trim(); i.value = ''; i.blur(); if (this.shoutMode) { this.shoutMode = false; this.ui.refreshText(); this.shout(v); } else if (v) this.act(v); };
    this.ui.dlg.querySelector('#dlgform').onsubmit = e => { e.preventDefault(); const i = e.target.querySelector('input'), v = i.value.trim(); i.value = ''; if (v) this.talk(v); };
  }
  // ---------------------------------------------------------------- messaging
  say(kind, text, who) {
    if (!text) return; if (this.capture) { this.capture.push({ kind, text: String(text), who }); this.dir.note(kind, (who ? who + ': ' : '') + text); return; } const names = { narrator: '', system: '', you: this.lang === 'nl' ? 'Jij' : 'You', radio: 'Radio', voice: '???', npc: who || '' };
    const nm = kind === 'npc' ? ((this.npcs.find(n => n.id === who) || this.extra.find(n => n.id === who) || { name: who === 'creature' ? 'Creature' : null }).name || who || '') : names[kind] ?? ''; this.ui.addLog(kind, nm, text); this.dir.note(kind, (nm ? nm + ': ' : '') + text);
  }
  npcSpeak(n, text) { this.audio.npcSpeak(n, text, this.lang); if (this.capture) { this.say('npc', text, n.id); return; } this.say('npc', text, n.id); this.ui.bubble(n.bk || n.id, text, 6000); n.say = 6; if (this.talking === n) this.ui.dlg.querySelector('#dlgtxt').textContent = text; }
  setObjective(t) { this.objective = t; this.ui.hud.querySelector('#obj').textContent = t ? this.t('objective') + ': ' + t : ''; }
  // ---------------------------------------------------------------- interactions
  pressF() {
    if (this.talking) return; const it = this.interact; if (!it) return;
    switch (it.kind) {
      case 'exitcar': this.exitCar(); break; case 'entercar': this.enterCar(); break; case 'entervehicle': this.enterVehicle(it.target); break; case 'locked': this.say('system', `${it.target.label} is locked.`); break; case 'pickup': this.pickUpDrop(it.target); break; case 'plot': this.tendPlot(it.target); break; case 'repairplace': this.repairPlace(it.target); break;
      case 'talk': case 'talkc': this.openDialog(it.target); break;
      case 'sleep': this.trySleep(true); break;
      case 'door': this.toggleDoor(it.target); break; case 'barricade': this.barricade(it.target); break; case 'bury': this.bury(it.target); break;
      case 'take': this.takeTalisman(it.target); break;
      case 'takeward': this.takeWard(it.target); break;
      case 'socket': this.placeCarried(it.target); break;
      case 'thing': this.useThing(it.target); break;
      case 'examine': this.examine(it.target); break; case 'loot': this.lootNpc(it.target); break;
      default: this.play.pressF(it);
    }
  }
  enterCar() { this.inCar = true; this.player.h.group.visible = false; this.camYaw = this.car.a; this.flags.drove = true; }
  exitCar() { if (this.pax) { this.play.exitPax(); return; } if (Math.abs(this.car.v) > 4) return; this.play.onExit(); const c = Math.cos(this.car.a), s = Math.sin(this.car.a); const [x, z] = this.world.collide(this.car.x - c * 2.1, this.car.z + s * 2.1, 0.4); this.player.x = x; this.player.z = z; this.player.a = this.car.a; this.inCar = false; this.player.h.group.visible = true; this.car.v = 0; }
  // Everything near you that can be used: the nearest candidate wins. F = use/take/talk, hold R = strengthen a talisman, X = put a carried talisman down, click or V = punch.
  computeInteract() {
    const p = this.player, W = this.world, cx = this.inCar ? this.car.x : p.x, cz = this.inCar ? this.car.z : p.z; let best = null, bd = 1e9; const cand = (d, it) => { if (d < bd) { bd = d; best = it; } };
    if (this.inCar) { for (const c of this.creatures) { const d = Math.hypot(c.x - cx, c.z - cz); if (d < 5 && !(c.down > 0) && Math.abs(this.car.v) < 4) cand(d, { kind: 'talkc', target: c, label: this.t('talkTo') + ' the creature (F)' }); }
      if (Math.abs(this.car.v) < 4) cand(9, { kind: 'exitcar', label: this.t('exitCar') + ' (F)' }); this.play.interact(cand, cx, cz, true); this.interact = best; return; }
    for (const n of this.npcs) if (!n.alive && ((n.cast.armed && !n.looted) || (n.items && n.items.length)) && Math.hypot(n.x - cx, n.z - cz) < 2.3) cand(0.5, { kind: 'loot', target: n, label: n.cast.armed && !n.looted ? `Take ${n.name}'s ${n.cast.armed} (F)` : `Search ${n.name} (F)` });
    const lv = p.level || 0; if (lv > 0) { for (const it of W.interactables) { if (!it.place || (it.level || 0) !== lv) continue; const d = Math.hypot(it.x - cx, it.z - cz); if (d < it.r) cand(d, { kind: 'thing', target: it, label: it.label + ' (F)' }); } const pl2 = W.placeAt(cx, cz); if (pl2 && pl2.protected && this.isNight() && !best) best = { kind: 'sleep', label: this.t('sleep') }; this.interact = best; return; }
    for (const n of this.npcs) if (n.alive && (n.level || 0) === 0) { const d = Math.hypot(n.x - cx, n.z - cz); if (d < 3.2) cand(d, { kind: 'talk', target: n, label: `${this.t('talkTo')} ${n.name}${n.hostile ? (n.afraid ? ' (afraid)' : ' (hostile)') : ''} (F) · click: attack` }); }
    for (const n of this.extra) if (n.talk) { const d = Math.hypot(n.x - cx, n.z - cz); if (d < 3.6) cand(d, { kind: 'talk', target: n, label: `${this.t('talkTo')} ${n.name} (F)` }); }
    const inside = !!W.placeAt(cx, cz); for (const c of this.creatures) { const d = Math.hypot(c.x - cx, c.z - cz); if (d < (inside ? 8 : 5) && !(c.down > 0)) cand(d + 0.4, { kind: 'talkc', target: c, label: this.t('talkTo') + ' the creature' + (inside ? ' through the door' : '') + ' (F) · click: punch' }); }
    const dc = Math.hypot(this.car.x - cx, this.car.z - cz); if (dc < 5) cand(dc + 1, { kind: 'entercar', label: this.t('enterCar') + ' (F)' });
    for (const pt of this.settlement.plots) { const d = Math.hypot(pt.x - cx, pt.z - cz); if (d < 4.2) cand(d + 0.5, { kind: 'plot', target: pt, label: pt.growth >= 100 ? 'Harvest the crops (F)' : `Tend the crops (F) · ${Math.round(pt.growth)}% grown` }); }
    if (this.items.includes('Planks')) for (const id in W.places) { const pl = W.places[id]; if (pl.size && (pl.integrity ?? 100) < 90) { const d = Math.hypot(pl.doorOut[0] - cx, pl.doorOut[1] - cz); if (d < 6) cand(d + 0.4, { kind: 'repairplace', target: pl, label: `Repair ${pl.name.en} with planks (F) · ${Math.round(pl.integrity)}%` }); } }
    for (const v of this.vehicles) { const d = Math.hypot(v.x - cx, v.z - cz); if (d < 4.5 && !v.driver) cand(d + 1, this.hasKey(v) ? { kind: 'entervehicle', target: v, label: `Drive ${v.label} (F)` } : { kind: 'locked', target: v, label: `${v.label} is locked.` + (holderOf(this, v) ? ` ${holderOf(this, v).name} has the keys (ask for them).` : ' Nobody has the keys.') }); }
    for (const d of this.drops) { const dd = Math.hypot(d.x - cx, d.z - cz); if (dd < 2.2) cand(dd - 0.2, { kind: 'pickup', target: d, label: `Pick up ${d.name} (F)` }); }
    for (const id in W.places) { const pl = W.places[id]; if (pl.door) { const d = Math.hypot(pl.door.wx - cx, pl.door.wz - cz); if (d < 2.4) { cand(d + 0.3, { kind: 'door', target: pl, label: pl.barricade ? 'Remove the barricade (F)' : (pl.door.target ? 'Close' : 'Open') + ' the door (F)' }); if (!pl.barricade && this.items.includes('Planks')) cand(d + 0.6, { kind: 'barricade', target: pl, label: 'Barricade the door with planks (F)' }); } } }
    for (const n of this.npcs) if (!n.alive && !n.buried && n.h.group.visible && Math.hypot(n.x - cx, n.z - cz) < 2.4) cand(0.8, { kind: 'bury', target: n, label: `Bury ${n.name} (F)` });
    for (const t of W.talismans) { if (t.taken) { if (this.carried) { const d = Math.hypot(t.wx - cx, t.wz - cz); if (d < 3.6) cand(d + 0.4, { kind: 'socket', target: t, label: 'Put the talisman back (F)' }); } } else if (t.hp > 0) { const d = Math.hypot(t.wx - cx, t.wz - cz); if (d < 2.4) cand(d + 0.5, { kind: 'take', target: t, label: 'Take the talisman (F) · hold R to strengthen it' }); } }
    for (const w of this.wards) { const d = Math.hypot(w.x - cx, w.z - cz); if (d < 2.4) cand(d, { kind: 'takeward', target: w, label: 'Take the talisman (F)' }); }
    for (const it of W.interactables) { if (it.place && (it.level || 0) !== 0) continue; const d = Math.hypot(it.x - cx, it.z - cz); if (d < it.r) cand(it.kind === 'enterTunnel' ? d - 3 : d + 0.2, { kind: 'thing', target: it, label: it.label + ' (F)' }); }
    for (const id in W.places) { const pl = W.places[id]; if (!pl.size && pl.name) { const d = Math.hypot(pl.at[0] - cx, pl.at[1] - cz); if (d < (pl.id === 'cave' ? 9 : 6.5)) cand(d + 1, { kind: 'examine', target: pl, label: `Examine: ${pl.name[this.lang] || pl.name.en} (F)` }); } }
    for (const o of W.nearPois(cx, cz, 6)) cand(Math.hypot(o.x - cx, o.z - cz) + 1, { kind: 'examine', target: o, label: `Examine: ${o.name.en} (F)` });
    this.play.interact(cand, cx, cz, false);
    const pl = W.placeAt(cx, cz); if (pl && pl.protected && this.isNight() && !best) best = { kind: 'sleep', label: this.t('sleep') };
    this.interact = best;
  }
  // ---- vertical movement: walk up and down stairs, step onto floors, jump, fall
  supportAt(x, z, y) {
    const W = this.world, pl = W.placeAt(x, z), ground = pl ? pl.group.position.y + 0.09 : Math.max(W.heightAt(x, z), W.bridgeY ? W.bridgeY(x, z) : -1e9); if (!pl || !pl.stairs) return ground;   // inside a building the ground is its floor, not the terrain
    const fp = pl.fp, dx = x - pl.at[0], dz = z - pl.at[1], lx = dx * fp.c - dz * fp.s, lz = dx * fp.s + dz * fp.c, g0 = pl.group.position.y, lv = pl.levels, { sx0, sz0, sz1 } = pl.stairs, cand = [ground];
    for (let k = 1; k < lv.length; k++) {
      if (!(Math.abs(lx - sx0) < 0.9 && lz > sz0 && lz < sz1)) cand.push(g0 + pl.levelY(k) + 0.11);
      if (Math.abs(lx - sx0) < 0.78 && lz > sz0 + 0.1 && lz < sz1 - 0.1) { const t = Math.max(0, Math.min(1, (sz1 - 0.3 - lz) / (sz1 - sz0 - 0.6))); cand.push(g0 + pl.levelY(k - 1) + lv[k - 1] * (0.1 + 0.9 * t) + 0.11 * t); }
    }
    let best = -1e9; for (const c of cand) if (c <= y + 0.62 && c > best) best = c; return best > -1e8 ? best : Math.min(...cand);
  }
  levelOf(x, z, y) { const pl = this.world.placeAt(x, z); if (!pl || !pl.levels || pl.levels.length < 2) return 0; const rel = y - pl.group.position.y; for (let k = pl.levels.length - 1; k >= 1; k--) if (rel >= pl.levelY(k) - 0.3) return k; return 0; }
  // waypoint for a creature that has to change floors: first the foot (or the top) of the stairs, then straight through the stairwell
  stairGoal(pl, c, up) {
    const fp = pl.fp, { sx0, sz0, sz1 } = pl.stairs, dx = c.x - pl.at[0], dz = c.z - pl.at[1], lx = dx * fp.c - dz * fp.s, lz = dx * fp.s + dz * fp.c, ex = sx0 + 1.7, top = sz0 - 0.3; let tx = sx0, tz;
    const col = Math.abs(lx - sx0) < 0.5;
    if (up) {
      if (col && lz < sz1 + 1.3 && lz > sz0 - 0.2) tz = sz0 - 0.8;                                         // on the flight: keep climbing
      else if (c.lvl >= 1 && lz < sz0 + 0.1) { tx = ex; tz = Math.abs(lx - ex) > 0.5 ? top : sz1 + 0.8; }  // arrived on a floor: walk round the stairwell
      else if (c.lvl >= 1 && lz < sz1 + 0.4 && lx > sx0 + 1.0) { tx = ex; tz = sz1 + 0.8; }
      else tz = sz1 + 0.7;
    } else {
      if (col && lz > sz0 - 0.9) tz = sz1 + 1.0;                                                           // at the top: walk down
      else if (lz < sz0 + 0.1) tz = top;
      else if (lz > sz1 - 0.2 && Math.abs(lx - ex) > 0.5) { tx = ex; tz = sz1 + 0.8; }
      else { tx = ex; tz = top; }
    }
    return [pl.at[0] + tx * fp.c + tz * fp.s, pl.at[1] - tx * fp.s + tz * fp.c];
  }
  // ---------------------------------------------------------------- the dormant village
  // Far from the village nothing of it is simulated or drawn. Coming back, the time that passed is replayed silently (the story engine's events, nights at the
  // talismans, arrivals and deaths), people are put where they would be now, and a short report says what you notice. The game master adds its own take afterwards.
  villageDist() { const P = this.inCar ? this.car : this.player; return Math.hypot(P.x, P.z - 30); }
  dormancy() {
    if (this.state !== 'play' || this.dead || this.looping) return; const d = this.villageDist(), far = !this.underground && d > 720, near = this.underground || d < 560;
    if (!this.away && far) this.goAway(); else if (this.away && near) this.comeBack();
  }
  goAway() {
    this.away = { since: this.clock.abs, day: this.clock.day, min: this.clock.min, ids: this.npcs.map(n => n.id) };
    for (const n of this.npcs) n.h.group.visible = false;
    this.creatures = this.creatures.filter(c => { if (c.ug || Math.hypot(c.x, c.z - 30) > 520) return true; this.scene.remove(c.h.group); return false; });
    for (const e of this.extra) { this.scene.remove(e.h.group); e.dead = true; } this.extra = [];
    this.dir.note('away', 'left the village; it is out of sight now');
  }
  comeBack() {
    const A = this.away; this.away = null; const mins = Math.max(0, this.clock.abs - A.since);
    for (const n of this.npcs) n.h.group.visible = !!n.alive;
    if (mins < 20) { this.snapNpcs(); return; }
    const rep = this.resolveAbsence(A, mins); this.snapNpcs(); this.reportAbsence(mins, rep);
    if (this.isNight()) { const near = this.creatures.filter(c => !c.ug && Math.hypot(c.x, c.z - 30) < 400).length; if (near < 5) this.spawnCreature(Math.max(8, this.pack.rules.creature.count) - near); this.flags['sun' + this.clock.day] = true; }
    this.dirAbsence(mins, rep);
  }
  // put everybody where the schedule says they are right now
  snapNpcs() {
    this.play.releaseNpcRides(); const W = this.world, r = Math.random; for (const v of this.vehicles) { if (v.driver) { v.driver.drive = null; v.driver.h.group.visible = !!v.driver.alive; v.driver = null; if (v.home) { v.x = v.home.x; v.z = v.home.z; v.a = v.home.a; v.v = 0; v.g.position.set(v.x, W.heightAt(v.x, v.z), v.z); v.g.rotation.y = v.a; } } }
    for (const n of this.npcs) { if (!n.alive || n.ride) continue; n.wp = []; n.destKey = null; n.say = 0; if (n.hostile && !n.permHostile && n.hostileUntil && this.clock.abs > n.hostileUntil) { n.hostile = false; n.anger = 0; n.mood = 'neutral'; }
      const tg = this.npcTarget(n), p = W.places[tg.place]; if (tg.pos) { n.x = tg.pos[0]; n.z = tg.pos[1]; } else if (p && p.size) { const q = p.interior(r); n.x = q[0]; n.z = q[1]; } else if (p) { n.x = p.at[0] + (r() - 0.5) * 6; n.z = p.at[1] + 4 + (r() - 0.5) * 4; } else { n.x = (r() - 0.5) * 120; n.z = (r() - 0.5) * 8; }
      n.level = 0; n.destKey = tg.pos ? 'pos:' + tg.pos : tg.place; this.placeNpc(n); }
  }
  resolveAbsence(A, mins) {
    const S = this.story, c = this.pack.clock, real = { min: this.clock.min, abs: this.clock.abs, day: this.clock.day }, lines = [], rep = { mins, nights: 0, dead: [], arrived: [], wearing: [], dark: [], lines }, hp0 = Object.values(this.world.places).filter(q => q.talisman && !q.talisman.taken && q.talisman.hp > 0).map(q => q.id);
    const before = new Set(this.npcs.map(n => n.id)); this.capture = lines;
    try {
      let abs = A.since, min = A.min, day = A.day; const steps = Math.min(Math.floor(mins), 1440 * 4);
      for (let i = 0; i < steps; i++) {
        abs += 1; min += 1; if (min >= 1440) { min -= 1440; day++; } this.clock.abs = abs; this.clock.min = min; this.clock.day = day; const m = Math.floor(min);
        try { S.onMinute(m); } catch (e) { console.warn('absence step failed', e); }
        if (m === c.sunset) { rep.nights++; this.absenceNight(rep); }
        if (m === c.sunrise) this.absenceDawn(rep);
      }
    } finally { this.clock.abs = real.abs; this.clock.min = real.min; this.clock.day = real.day; this.capture = null; }
    for (const id of hp0) { const q = this.world.places[id]; if (q.talisman.hp <= 0 && q.protected) rep.dark.push(q.name.en); }
    for (const n of this.npcs) if (!before.has(n.id) && n.alive) rep.arrived.push(n.name);
    this.settlement.simulate(mins);
    for (const n of this.npcs) if (n.alive && n.trust) n.trust -= Math.sign(n.trust) * Math.min(Math.abs(n.trust), 0.15 * mins / 1440);   // people drift back to neutral while you are gone
    this.tension = Math.max(0.15, this.tension - 0.1); this.dir.note('away', `back after ${Math.round(mins)} min: ${rep.dead.length} dead, ${rep.arrived.length} arrived, ${rep.nights} nights`);
    return rep;
  }
  shelterOf(n) { if (n.ride) return null; return (n.override && n.override.place && n.override.until > this.clock.abs && n.override.place) || n.cast.home; }
  // one night without you: creatures wear down the talismans and, where one is weak, somebody does not see the morning
  absenceNight(rep) {
    const W = this.world, rnd = Math.random; let killedTonight = 0;
    for (const id in W.places) { const pl = W.places[id], t = pl.talisman; if (!pl.protected || !t || t.taken || !pl.size) continue; const occ = this.npcs.filter(n => n.alive && this.shelterOf(n) === id); if (!occ.length && rnd() < 0.7) continue;
      t.hp = Math.max(1, t.hp - (4 + rnd() * 9) * (occ.length ? 1 : 0.5)); if (t.hp < 35 && !rep.wearing.includes(pl.name.en)) rep.wearing.push(pl.name.en);
      if (killedTonight >= 1 || !occ.length) continue; const risk = t.hp > 45 ? 0.004 : t.hp > 20 ? 0.05 : 0.2, big = rnd() < 0.1 ? 3 : 1;
      for (const n of occ) { const w = risk * big * (n.cast.veteran ? 0.6 : 1) * (n.cast.canon === 'high' ? 0.5 : 1); if (rnd() < w && killedTonight < 1) { killedTonight++; n.alive = false; n.diedAt = this.clock.abs; n.h.group.visible = false; rep.dead.push(n.name); this.story.note('death', n.name + ' died in the night at ' + pl.name.en + ' while the player was away'); this.flags['died_' + n.id] = true; } }
    }
  }
  absenceDawn(rep) {
    const W = this.world; for (const id in W.places) { const t = W.places[id].talisman; if (!t || t.taken || t.hp <= 0 || !W.places[id].protected) continue; if (t.hp < 80 && this.npcs.some(n => n.alive && this.shelterOf(n) === id)) t.hp = Math.min(100, t.hp + 15 + Math.random() * 25); }   // the people renew the stones
  }
  reportAbsence(mins, rep) {
    const days = mins / 1440, span = days >= 1.5 ? `${Math.round(days)} days` : mins >= 120 ? `${Math.round(mins / 60)} hours` : `${Math.round(mins)} minutes`, out = [];
    out.push(`You have been away from the village for about ${span}.`);
    if (rep.dead.length) out.push(`Word is that ${rep.dead.join(' and ')} did not survive ${rep.nights > 1 ? 'the nights' : 'the night'}.`); else if (rep.nights) out.push(rep.nights > 1 ? 'Everybody seems to have got through the nights.' : 'Everybody seems to have got through the night.');
    if (rep.arrived.length) out.push(`New faces: ${rep.arrived.join(', ')}.`);
    if (rep.dark.length) out.push(`The talisman at ${rep.dark.slice(0, 2).join(' and ')} has gone dark. Nobody can sleep safely there now.`);
    if (rep.wearing.length) out.push(`The talisman at ${rep.wearing.slice(0, 2).join(' and ')} looks worn.`);
    const nar = rep.lines.filter(l => l.kind === 'narrator' && l.text && l.text.length < 220).slice(-3); for (const l of nar) out.push('(' + l.text.replace(/^\(|\)$/g, '') + ')');
    for (const t of out) this.say(t.startsWith('(') ? 'system' : 'narrator', t);
  }
  async dirAbsence(mins, rep) {
    if (this.dir.online === false && this.t_ - (this.dir.lastFail || 0) < 90) return; if (this.dir.pending) return; this.dir.pending = true;
    const r = await this.dir.ask('absence', `The player returns to the village after ${Math.round(mins)} game minutes away.`, null, { minutes: Math.round(mins), nights: rep.nights, dead: rep.dead, arrived: rep.arrived, wornTalismans: rep.wearing, darkTalismans: rep.dark, happened: rep.lines.slice(-8).map(l => l.text.slice(0, 160)) });
    this.dir.pending = false; if (!r) this.dir.lastFail = this.t_; else this.dir.apply(r);
  }
  // indoor steering: inside a building with rooms, follow an A* path around walls and furniture; from outside go in through the door first
  navGoal(c, gx, gz, dt) {
    const W = this.world, here = W.placeAt(c.x, c.z), there = W.placeAt(gx, gz); let goal = [gx, gz];
    if (!here && there && there.plan && this.wallBetween(c.x, c.z, gx, gz)) { const dOut = Math.hypot(c.x - there.doorOut[0], c.z - there.doorOut[1]); return dOut > 1.6 ? [there.doorOut[0], there.doorOut[1]] : [there.doorIn[0], there.doorIn[1]]; }
    if (!here || !here.plan) return goal;
    if (there !== here) goal = [here.doorIn[0], here.doorIn[1]]; if (there !== here && Math.hypot(c.x - here.doorIn[0], c.z - here.doorIn[1]) < 1.2) return [here.doorOut[0], here.doorOut[1]];
    const lv = c.lvl || 0; if (!this.wallBetween(c.x, c.z, goal[0], goal[1])) { c.nav = null; return goal; }
    let nv = c.nav; if (!nv || nv.pid !== here.id || nv.lv !== lv || Math.hypot(nv.gx - goal[0], nv.gz - goal[1]) > 0.8 || (nv.t -= dt) <= 0) { const path = W.navPath(here, lv, c.x, c.z, goal[0], goal[1]); nv = c.nav = { pid: here.id, lv, gx: goal[0], gz: goal[1], path: path || [], t: 1.0 }; }
    const pth = nv.path; while (pth.length > 1 && Math.hypot(pth[0][0] - c.x, pth[0][1] - c.z) < 0.5) pth.shift();
    return pth.length ? pth[0] : goal;
  }
  jump() { const p = this.player; if (this.state !== 'play' || this.inCar || this.talking || this.sleeping || this.dead || !p.grounded) return; p.vy = 5.4; p.grounded = false; this.audio.noiseBurst(0.06, 500, 0.05); }
  verticalStep(dt) {
    const p = this.player, W = this.world; if (p.vy === undefined) { p.vy = 0; p.grounded = true; p.lx = p.x; p.lz = p.z; }
    let sup = this.supportAt(p.x, p.z, p.y); if (Math.hypot(p.x - p.lx, p.z - p.lz) > 6) { p.y = sup; p.vy = 0; p.grounded = true; } p.lx = p.x; p.lz = p.z;
    if (p.grounded) { if (p.y - sup < 0.9 && sup - p.y < 0.7) p.y += (sup - p.y) * Math.min(1, dt * 24); else { p.grounded = false; p.vy = 0; } }
    if (!p.grounded) { p.vy -= 15 * dt; const ny = p.y + p.vy * dt; sup = this.supportAt(p.x, p.z, Math.max(p.y, ny)); if (ny <= sup && p.vy <= 0) { const hit = -p.vy; p.y = sup; p.vy = 0; p.grounded = true; if (hit > 4) this.makeNoise(p.x, p.z, 10); if (hit > 9.5) { this.hurtPlayer(Math.round((hit - 9.5) * 9), null, 'fall'); this.say('narrator', 'You land hard.'); } } else p.y = ny; }
    const pl = W.placeAt(p.x, p.z); p.level = 0; if (pl && pl.levels && pl.levels.length > 1) { const rel = p.y - pl.group.position.y; for (let k = pl.levels.length - 1; k >= 1; k--) if (rel >= pl.levelY(k) - 0.3) { p.level = k; break; } }
  }
  nearTalisman() { const p = this.player; for (const t of this.world.talismans) if (t.hp > 0 && !t.taken && Math.hypot(t.wx - p.x, t.wz - p.z) < 2.6) return t; return null; }
  // ---- doors, talismans, things
  toggleDoor(pl) { if (pl.barricade) { this.removeBarricade(pl, false); return; } pl.door.target = pl.door.target ? 0 : 1; this.audio.creak(); this.makeNoise(pl.door.wx, pl.door.wz, 14); this.dir.note('act', (pl.door.target ? 'opened' : 'closed') + ' the door of ' + pl.id); }
  takeTalisman(t) {
    if (this.carried) { this.say('narrator', 'You already carry a talisman.'); return; } const pl = this.world.places[t.place];
    this.carried = { hp: t.hp, from: t.place }; t.hp = 0; t.taken = true; if (pl.barrier) pl.barrier.off = true; t.mesh.visible = false; t.stone.visible = false; this.items.push('Talisman');
    this.say('narrator', 'You pull the talisman from its mount. This building is no longer protected. Carried, it keeps them about two metres away, but it weakens with every creature near.'); this.tension = Math.min(1, this.tension + 0.1); this.dir.note('act', 'took the talisman from ' + t.place);
  }
  placeCarried(t) {
    if (!this.carried) return; const pl = this.world.places[t.place]; t.hp = this.carried.hp; t.taken = false; t.mesh.visible = true; t.stone.visible = true; if (pl.barrier) pl.barrier.off = t.hp <= 0; this.carried = null; this.items.splice(this.items.indexOf('Talisman'), 1); this.say('narrator', 'You press the talisman back into its mount.'); this.dir.note('act', 'put the talisman back at ' + t.place);
  }
  placeTalisman() {
    if (this.state !== 'play' || this.talking || this.inCar) return; if (!this.carried) { this.say('system', 'You carry no talisman.'); return; }
    const p = this.player; for (const t of this.world.talismans) if (t.taken && Math.hypot(t.wx - p.x, t.wz - p.z) < 3.6) { this.placeCarried(t); return; }
    const x = p.x - Math.sin(p.a) * 0.9, z = p.z - Math.cos(p.a) * 0.9, g = new THREE.Group(), st = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.8, 0.14), new THREE.MeshLambertMaterial({ color: 0x55534f })), gl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.4, 0.16), new THREE.MeshBasicMaterial({ color: 0x66d6ff }));
    st.position.y = 0.4; gl.position.y = 0.5; g.add(st, gl); g.position.set(x, this.world.heightAt(x, z), z); this.scene.add(g); this.wards.push({ x, z, hp: this.carried.hp, g, gl }); this.carried = null; this.items.splice(this.items.indexOf('Talisman'), 1);
    this.say('narrator', 'You set the talisman down. They will keep two metres from it, for as long as it holds.'); this.dir.note('act', 'placed a talisman on the ground');
  }
  takeWard(w) { if (this.carried) { this.say('narrator', 'You already carry a talisman.'); return; } this.scene.remove(w.g); this.wards = this.wards.filter(o => o !== w); this.carried = { hp: w.hp }; this.items.push('Talisman'); }
  wardList() { const l = this.wards.filter(w => w.hp > 0); if (this.carried && this.carried.hp > 0 && !this.inCar) { this.carriedWard = this.carriedWard || { carried: true }; this.carriedWard.x = this.player.x; this.carriedWard.z = this.player.z; l.push(this.carriedWard); } return l; }
  useThing(it) {
    if (it.onUse) return it.onUse(this, it);   // World II interactables carry their own handler
    const T = this.world.tunnels;
    switch (it.kind) {
      case 'level': { this.player.level = it.to; if (it.dest) { this.player.x = it.dest[0]; this.player.z = it.dest[1]; } this.say('system', it.to > it.level ? 'You climb the stairs.' : 'You go down the stairs.'); this.audio.thump(0.3, 160); return; }
      case 'enterTunnel': return this.enterTunnels(it.exit);
      case 'stairs': return this.leaveTunnels(it.exit);
      case 'gate': { T.gate.target = T.gate.target ? 0 : 1; this.audio.creak(); return; }
      case 'telescope': return this.telescope();
      case 'look': return this.examine({ name: { en: it.name }, desc: it.desc, id: it.id, x: it.x, z: it.z });
      case 'bench': { if (this.carried) { this.say('narrator', 'You already carry a talisman.'); return; } const k = 'bench_' + this.clock.day; if (this.flags[k]) { this.say('narrator', 'The bench is bare. Whoever carves them is not here today.'); return; } this.flags[k] = true; this.flags.took_bench_talisman = true; this.carried = { hp: 100 }; this.items.push('Talisman'); this.say('narrator', 'You lift a freshly carved talisman from the bench. The stone is still warm, and the shavings are still falling.'); this.tension = Math.min(1, this.tension + 0.1); this.dir.note('act', 'took a carved talisman from the cave bench'); return; }
      case 'remains': { const k = 'used_' + it.id; if (this.flags[k]) { this.say('narrator', 'Nothing more to find.'); return; } this.flags[k] = true; const pool = ['Old compass', 'Rusted knife', 'Bandages', 'Hunting rifle', 'Notebook page', 'Batteries'], item = pool[Math.floor(this.story.r() * pool.length)]; if (item === 'Hunting rifle') { this.items.push('Rifle'); this.ammos.rifle += 6; this.say('narrator', 'A hunting rifle, rusted but working, with six rounds in the pouch.'); } else { this.items.push(item); this.say('narrator', item === 'Notebook page' ? 'A page torn from a hunter’s notebook: "Day 40. The nest empties at dusk. They always go up. They always come back by dawn. I think they are afraid of the light more than we are afraid of them."' : `You find: ${item}.`); } return; }
    }
    if (it.kind === 'radio') return this.act('I use the radio on the desk: I listen, then I try to call out.');
    if (it.kind === 'read') return this.act("I read Boyd's notebook on the desk.");
    if (it.kind === 'altar') return this.act('I kneel at the chapel altar and pray.');
    if (it.kind === 'food') { const S = this.settlement; if (S.meals >= 1) { S.meals -= 1; this.items.push('Hot meal'); this.say('narrator', 'You take a hot meal from the counter.'); } else this.say('narrator', 'The counter is empty. Nothing is ready yet.'); return; }
    const key = 'used_' + it.id; if (this.flags[key] === this.clock.day) { this.say('narrator', 'You already searched here today.'); return; } this.flags[key] = this.clock.day;
    const pool = { search: ['Canned food', 'Batteries', 'Matches', 'Bandages', 'Rope', 'Old photograph', 'Candle', 'Planks', 'Planks', 'Fuel can', 'Kitchen knife'], food: ['Sandwich', 'Canned soup', 'Coffee thermos'] }[it.kind] || ['Dust'];
    const h = Math.abs(Math.sin(it.x * 12.9898 + it.z * 78.233 + this.clock.day * 3.1)), item = pool[Math.floor(h * pool.length) % pool.length]; if (this.play.loot(item)) this.say('narrator', `You find: ${item}.`); this.dir.note('item', item);
  }
  examine(pl) { this.lastExamine = pl; if (pl.id && String(pl.id).startsWith('poi:')) this.knownPois.add(pl.id + ':' + Math.round(pl.x)); return this.act('I examine the ' + pl.name.en + '.'); }
  pushOutOfCar(x, z, r) {
    for (const o of this.vehicles) { if (o.driver) continue; const q = this.pushOutOfOne(o, x, z, r); x = q[0]; z = q[1]; } const q0 = this.pushOutOfOne(this.car, x, z, r); return q0;
  }
  pushOutOfOne(c, x, z, r) {
    const ca = Math.cos(c.a), sa = Math.sin(c.a), dx = x - c.x, dz = z - c.z, lx = dx * ca - dz * sa, lz = dx * sa + dz * ca, hx = 1.0 + r, hz = 2.15 + r;
    if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) return [x, z]; const px = hx - Math.abs(lx), pz = hz - Math.abs(lz); let nx = lx, nz = lz; if (px < pz) nx = (lx < 0 ? -1 : 1) * hx; else nz = (lz < 0 ? -1 : 1) * hz;
    return [c.x + nx * ca + nz * sa, c.z - nx * sa + nz * ca];
  }
  // ---- combat: punch people, Boyd and Kenny shoot
  punch() {
    if (this.state !== 'play' || this.inCar || this.talking || this.sleeping || this.punchCd > 0) return; this.attackedNow(); this.punchCd = 0.5; this.punchT = 0.28; this.audio.punch();
    const P = this.player, fx = -Math.sin(P.a), fz = -Math.cos(P.a), inReach = o => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); return d < 1.9 && d > 1e-3 && (dx * fx + dz * fz) / d > 0.3; };
    for (const c of this.creatures) if (!(c.down > 0) && inReach(c)) { this.hitCreature(c, 9, 1.2, false); return; }
    for (const n of this.npcs) if (n.alive && inReach(n)) { this.hitNpc(n, 12); return; }
    for (const e of this.extra) if (inReach(e)) { this.say('narrator', 'Your fist meets nothing. Where she stood there is only cold air.'); e.life = 0; return; }
  }
  hitCreature(c, dmg = 9, stun = 1.2, gun = false, byPlayer = true) {
    if (byPlayer) c.angered = true; c.hp -= dmg; c.stun = stun; if (!gun) { const dx = c.x - this.player.x, dz = c.z - this.player.z, d = Math.hypot(dx, dz) || 1; c.x += dx / d * 0.8; c.z += dz / d * 0.8; } this.audio.thump(0.5, 90);
    if (c.hp <= 0 && !(c.down > 0)) { c.down = 9; this.say('narrator', 'The creature collapses. It will not stay down.'); } this.tension = Math.min(1, this.tension + 0.03); this.dir.note('combat', gun ? 'a creature was shot' : 'player punched a creature');
  }
  hurtPlayer(dmg, by, why) { { const pl = this.world.placeAt(this.player.x, this.player.z); this.deathHint = pl && pl.door && pl.door.open > 0.3 ? 'door' : ''; } dmg *= this.play.diff('damage'); this.player.hp -= dmg; this.hurtT = 0.45; this.hurtAt = this.time; this.audio.thump(0.6, 80); this.dir.note('combat', `${by && by.id ? by.id : 'something'} hurt the player (${Math.round(this.player.hp)} hp left)`); if (this.player.hp <= 0) this.die(why, by); }
  // GTA rules: anything you hit can hit back. Witnesses react: armed ones shoot, adults fight, timid ones run. Kill someone and the whole town turns.
  hitNpc(n, dmg = 12, how = 'fist') {
    this.attackedNow(); if (Math.hypot(n.x, n.z) < 260) this.heat = Math.min(5, this.heat + (how === 'car' ? 1.5 : 1));
    const L = OFFLINE_TEXT[this.lang] || OFFLINE_TEXT.en; n.hp -= dmg; n.anger = (n.anger || 0) + (how === 'fist' ? 1 : 2); this.audio.thump(0.5, 100); const dx = n.x - this.player.x, dz = n.z - this.player.z, d = Math.hypot(dx, dz) || 1; n.x += dx / d * (how === 'car' ? 1.6 : 0.5); n.z += dz / d * (how === 'car' ? 1.6 : 0.5);
    n.trust = (n.trust || 0) - 2; this.flags.violence = true; this.favor += 0.25; if (how === 'gun') this.flags.gunViolence = true; this.dir.note('combat', `player hit ${n.id} with ${how} (hp ${Math.round(n.hp)})`); this.tension = Math.min(1, this.tension + 0.08);
    if (n.hp <= 0) { this.killNpc(n, true); return; }
    if (n.h.people && n.h.state !== 'die') { n.h.setState('hit'); n.h.impact(dx, dz, how); }
    this.npcSpeak(n, n.anger >= 2 ? L.hit2 : L.hit1); this.turnHostile(n);
    for (const o of this.npcs) if (o !== n && o.alive && !o.hostile && Math.hypot(o.x - n.x, o.z - n.z) < 60) { this.turnHostile(o, true); if (o.say <= 0) this.npcSpeak(o, o.cast.armed ? L.witness : (o.cast.timid ? L.scared : L.stop)); }
    this.dirAsk('violence');
  }
  // Villagers are forgiving: a beating makes them hit back, never shoot. They only use guns on someone who has killed, or who shoots at people.
  lethal(n) { return !!(this.flags.rampage || this.flags.gunViolence || (n.anger || 0) >= 14); }
  // attitude after violence: timid or wounded people are afraid (they keep away), the rest are hostile
  fear(n) { n.afraid = !!(n.cast.timid || n.hp < 30); n.mood = n.afraid ? 'afraid' : 'hostile'; }
  turnHostile(n, witness = false) {
    if (!n.alive || n.hostile && !witness) return; if (!witness && !(n.anger >= 2 || n.hp < 55)) return;
    n.hostile = true; n.mood = 'hostile'; n.hostileUntil = this.clock.abs + (this.lethal(n) ? 240 : witness ? 25 : 60); this.fear(n); if (n.cast.timid || n.hp < 30) { n.fleeUntil = this.clock.abs + 90; n.override = { place: n.cast.home, until: this.clock.abs + 90 }; }
  }
  // skeletal people: choose the animation state (talk, work at a job, idle) and where the head looks; locomotion is chosen from the speed inside pose()
  peopleAnim(n, sp) {
    const h = n.h; if (!h.people || !n.alive) return; const P = this.player, st = h.state;
    if (st === 'hit' || st === 'die') return;
    if (h.tick && h.tick(n, this, sp)) return;   // characters polish: idle activities (sit, lean, chop, smoke ...), seated passengers
    const JOBS = { fix: 'hammer', build: 'hammer', wood: 'hammer', farm: 'plant', fish: 'lean', cook: 'pour', tend: 'kneel', engine: 'kneel' };
    let want = 'idle'; const j = n.job;
    if (this.talking === n) want = 'talk';
    else if (j && sp < 0.2 && !this.isNight() && Math.hypot(j.x - n.x, j.z - n.z) < 3.4) want = JOBS[j.type] || 'hammer';
    if (st !== want) h.setState(want);
    const d = Math.hypot(P.x - n.x, P.z - n.z); h.lookAt(want !== 'idle' && want !== 'talk' || d > 7 || this.inCar ? null : P);
    h.carrying = !!n.carrying;
    if (h.tickEnd) h.tickEnd(n, this);   // characters polish: glances, listening, held items
  }
  killNpc(n, byPlayer) {
    this.play.onKill(n);
    this.flags.death_recent = true; n.diedAt = this.clock.abs; n.alive = false; if (n.h.people) n.h.setState('die'); else { n.h.group.rotation.x = -1.5; n.h.group.position.y += 0.15; } this.tension = 1; this.dir.note('death', n.id + (byPlayer ? ' (killed by the player)' : '')); this.say('narrator', byPlayer ? `${n.name} is dead. You did that.` : `${n.name} is dead.`);
    if (byPlayer) { n.diedAt = this.clock.abs; this.heat = 5; const was = this.favor; this.favor += 1; if (was < 1 && this.isNight()) this.say('narrator', 'Somewhere in the dark, something laughs. It sounds pleased.'); this.flags['killed_' + n.id] = true; this.flags.rampage = true; for (const o of this.npcs) if (o.alive) { o.trust = (o.trust || 0) - 3; (o.saw = o.saw || []).push(Math.hypot(o.x - n.x, o.z - n.z) < 80 ? `saw the player kill ${n.name}` : `heard the player killed ${n.name}`); this.fear(o); if (o.cast.armed) o.permHostile = true; this.turnHostile(o, true); } this.dirAsk('murder'); }
  }
  // weapons: 1 fists, 2 pistol, 3 rifle. Click / V uses the equipped weapon, G or right mouse always fires a gun, K kicks.
  lootNpc(n) {
    if (n.items && n.items.length) { for (const it of n.items) { this.items.push(it); this.say('system', '+ ' + it); } n.items = []; if (!n.cast.armed || n.looted) return; }
    n.looted = true; const kind = n.cast.armed; this.ammos[kind] += kind === 'rifle' ? 8 : 12; const name = kind === 'rifle' ? 'Rifle' : 'Pistol'; if (!this.items.includes(name)) this.items.push(name);
    this.say('narrator', `You take ${n.name}'s ${kind}. ${this.ammos[kind]} rounds. It is equipped (1 fists, 2 pistol, 3 rifle).`); this.equip(kind, true);
  }
  equip(w, quiet) {
    if (w !== 'fists' && !this.items.includes(w === 'rifle' ? 'Rifle' : 'Pistol')) { if (!quiet) this.say('system', `You have no ${w}.`); return; }
    this.weapon = w; const arm = this.player.h.parts.armR; if (this.heldGun) { arm.remove(this.heldGun); this.heldGun = null; }
    if (w !== 'fists') { const L = w === 'rifle' ? 0.8 : 0.28, gm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.1, L), new THREE.MeshLambertMaterial({ color: 0x1b1b1d })); const sc = arm.userData.glbScale; if (sc) { gm.scale.setScalar(1 / sc); gm.position.set(0, -0.32 / sc, (-L / 2 + 0.05) / sc * 0.9); } else gm.position.set(0, -0.6, -L / 2 + 0.05); arm.add(gm); this.heldGun = gm; }
    if (!quiet) this.say('system', w === 'fists' ? 'Fists.' : `${w === 'rifle' ? 'Rifle' : 'Pistol'} equipped (${this.ammos[w]} rounds).`);
  }
  attack() { if (this.weapon && this.weapon !== 'fists') this.shootGun(); else this.punch(); }
  kick() {
    if (this.state !== 'play' || this.inCar || this.talking || this.sleeping || this.punchCd > 0) return; this.attackedNow(); this.punchCd = 0.85; this.kickT = 0.35; this.audio.kick();
    const P = this.player, fx = -Math.sin(P.a), fz = -Math.cos(P.a), inReach = o => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); return d < 2.3 && d > 1e-3 && (dx * fx + dz * fz) / d > 0.3; };
    for (const c of this.creatures) if (!(c.down > 0) && inReach(c)) { this.hitCreature(c, 14, 2.0, false); c.x += fx * 1.2; c.z += fz * 1.2; return; }
    for (const n of this.npcs) if (n.alive && inReach(n)) { this.hitNpc(n, 20); n.x += fx * 1.2; n.z += fz * 1.2; return; }
  }
  shootGun() {
    if (this.state !== 'play' || this.inCar || this.talking || this.punchCd > 0) return; const kind = this.weapon && this.weapon !== 'fists' ? this.weapon : (this.items.includes('Rifle') ? 'rifle' : this.items.includes('Pistol') ? 'pistol' : null);
    if (!kind) { this.say('system', 'You have no gun.'); return; } if (this.weapon !== kind) this.equip(kind, true); if (!(this.ammos[kind] > 0)) { this.say('system', 'Click. Empty.'); this.punchCd = 0.4; return; }
    this.attackedNow(); if (Math.hypot(this.player.x, this.player.z) < 260) this.heat = Math.min(5, this.heat + 0.5); this.ammos[kind]--; this.punchCd = kind === 'rifle' ? 0.9 : 0.45; this.recoil = 0.25; this.audio.gun(); this.makeNoise(this.player.x, this.player.z, 50); const P = this.player, fx = -Math.sin(P.a), fz = -Math.cos(P.a), dmg = kind === 'rifle' ? 55 : 35; let best = null, bd = 45;
    for (const o of [...this.npcs.filter(n => n.alive), ...this.creatures.filter(c => !(c.down > 0))]) { const dx = o.x - P.x, dz = o.z - P.z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); if (along > 0.5 && along < bd && side < 0.8 && this.clearShot(P.x, P.z, o.x, o.z)) { bd = along; best = o; } }
    const ex = P.x + fx * (best ? bd : 40), ez = P.z + fz * (best ? bd : 40); this.tracer(P.x + fx * 0.6, (P.y || 0) + 1.3, P.z + fz * 0.6, ex, 1.3, ez);
    if (best) { if (best.id === 'creature') { this.hitCreature(best, 2, 0.25, true); if (!this.flags.gun_useless) { this.flags.gun_useless = true; this.say('narrator', 'The bullet punches into it. It barely notices, and turns its smile towards the sound.'); } } else this.hitNpc(best, dmg, 'gun'); } else this.flags.gunfire = true;
  }
  clearShot(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az); for (let t = 1.2; t < d - 0.8; t += 1.2) { const x = ax + (bx - ax) * t / d, z = az + (bz - az) * t / d; if (this.world.collide(x, z, 0.08)[2]) return false; } return true; }
  tracer(ax, ay, az, bx, by, bz) {
    const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(ax, ay, az), new THREE.Vector3(bx, by, bz)]), l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff0b0 })); this.scene.add(l); this.tracers.push({ l, t: 0.09 }); this.flashL.position.set(ax, ay, az); this.flashL.intensity = 300; this.flashT = 0.07;
  }
  fire(n, tgt, kind) {
    const y0 = (n.h.group.position.y || 0) + 1.3, mx = n.x - Math.sin(n.a) * 0.5, mz = n.z - Math.cos(n.a) * 0.5; this.audio.gun(n.x, n.z); this.makeNoise(n.x, n.z, 45);
    if (kind === 'player') { const d = Math.hypot(tgt[0] - n.x, tgt[1] - n.z), hit = Math.random() < clamp(0.9 - d * 0.025, 0.2, 0.85); this.tracer(mx, y0, mz, tgt[0], (this.player.y || 0) + 1.2, tgt[1]); this.dir.note('combat', `${n.id} shot at the player${hit ? ' and hit' : ' and missed'}`);
      if (hit) this.hurtPlayer(n.cast.armed === 'rifle' ? 34 : 26, n, 'shot'); }
    else { this.tracer(mx, y0, mz, tgt[0], 1.4, tgt[1]); this.hitCreature(kind, 14, 1.6, true, false); }
  }
  describeSurroundings() { const p = this.player, near = Object.values(this.world.places).filter(o => !o.hidden && Math.hypot(o.at[0] - p.x, o.at[1] - p.z) < 60).map(o => o.name[this.lang]); return near.length ? near.join(', ') + '.' : '...'; }
  // ---------------------------------------------------------------- dialog + GM
  openDialog(npc) {
    this.talking = npc; document.exitPointerLock?.(); const d = this.ui.dlg; d.hidden = false; d.querySelector('#dlgname').innerHTML = ''; d.querySelector('#dlgname').append(npc.name + ' '); { const x = document.createElement('button'); x.textContent = 'Esc'; x.style.float = 'right'; x.onclick = () => this.escape(); d.querySelector('#dlgname').appendChild(x); } d.querySelector('#dlgtxt').textContent = '';
    const q = d.querySelector('#dlgq'); q.innerHTML = ''; const qs = this.lang === 'nl' ? ['Wie ben je?', 'Waar zijn we?', 'Wat moet ik doen?', 'Vertel over de nacht'] : ['Who are you?', 'Where are we?', 'What should I do?', 'Tell me about the night'];
    for (const s of qs) { const b = document.createElement('button'); b.textContent = s; b.onclick = () => this.talk(s); q.appendChild(b); }
    d.querySelector('#dlgin').focus(); if ((npc.id === 'thomas' || npc.inScenario || (npc.cast && npc.cast.stranger)) && !npc.met) this.talk(this.lang === 'nl' ? 'Wie ben je, waar zijn we?' : 'Who are you, where are we?', true);
    npc.facePlayer = true; this.flags['met_' + npc.id] = true; if (npc.hostile && npc.id !== 'creature') this.npcSpeak(npc, npcReply(this, npc, ''));
  }
  // Esc: leave whatever menu/chat is open and go back to the game (one step at a time)
  escape() {
    this.play.closeMenu();
    const a = document.activeElement; if (a && (a.tagName === 'INPUT' || a.tagName === 'BUTTON')) a.blur(); if (this.shoutMode) { this.shoutMode = false; this.ui.refreshText(); }
    if (this.talking) this.closeDialog(); if (!this.ui.jr.hidden) this.ui.jr.hidden = true; if (!this.ui.map.hidden) this.ui.map.hidden = true; if (!this.ui.inv.hidden) this.ui.inv.hidden = true; if (!this.ui.sum.hidden) this.ui.sum.hidden = true;
    for (const k in this.keys) this.keys[k] = false; this.canvas.focus();
  }
  closeDialog() { if (this.talking && this.talking.id === 'creature') this.talking.calm = 6; this.talking = null; this.ui.dlg.hidden = true; this.canvas.focus(); }
  async talk(text, silent) {
    const n = this.talking; if (!n) return; this.story.sentiment(n, text); if (!silent) this.say('you', text); this.dir.note('talk', `to ${n.id}: ${text}`); this.ui.dlg.querySelector('#dlgtxt').textContent = '...';
    { const rq = handleRequest(this, n, text); if (rq) { this.ui.dlg.querySelector('#dlgtxt').textContent = ''; this.npcSpeak(n, rq); return; } }
    const res = await this.dir.ask('talk', text, n.id); if (res && (res.say?.length || res.narration)) { if (!(res.say || []).some(s => s.id === n.id) && res.narration) this.ui.dlg.querySelector('#dlgtxt').textContent = ''; this.dir.apply(res); }
    else this.npcSpeak(n, npcReply(this, n, text));
  }
  async act(text) {
    if (this.play.act(text)) return;
    this.say('you', text); this.dir.note('act', text); const res = await this.dir.ask('action', text);
    if (res) this.dir.apply(res); else { const r = offlineAct(this, text); if (r) this.say('narrator', r); }
  }
  toggleJournal() {
    const j = this.ui.jr; j.hidden = !j.hidden; if (j.hidden) return; document.exitPointerLock?.();
    const L = this.dir.log.filter(l => l.kind !== 'system').slice(-30).map(l => `<div class="jl ${l.kind}"><b>${l.t}</b> ${l.text.replace(/</g, '&lt;')}</div>`).join('');
    j.innerHTML = `<h3>${this.t('journal')}</h3><div>${this.t('objective')}: ${this.objective || '-'}</div><div>${this.t('items')}: ${this.items.join(', ') || '-'}</div><hr>${L}${this.play.journalHtml()}`; this.play.bindJournal(j);
  }
  // ---------------------------------------------------------------- events (called by director)
  knockAt(placeId, who, text) {
    const p = this.world.places[placeId]; if (!p) return; this.sleeping = false; this.timeMult = 1; this.audio.knock(p.door && p.door.wx, p.door && p.door.wz, !!who); this.say('narrator', this.t('knock')); if (who || text) this.say('voice', text || (this.lang === 'nl' ? 'Doe open... ik ben het.' : 'Open up... it is me.'));
    const c = this.nearestCreature(p.doorOut[0], p.doorOut[1], 400); if (c) c.spot = [p.doorOut[0] + (Math.random() - 0.5) * 1.5, p.doorOut[1] + 1.6 * Math.cos(p.a) + 1.0]; this.tension = Math.min(1, this.tension + 0.1);
  }
  crackTalisman(placeId, amt) {
    if (amt >= 12) this.settlement.damage(placeId, amt * 0.3);
    const p = this.world.places[placeId]; if (!p || !p.talisman || p.talisman.hp <= 0) return; this.sleeping = false; this.timeMult = 1; const t = p.talisman; t.hp = Math.max(0, t.hp - amt); this.audio.thump(0.5, 50);
    if (t.hp <= 0) { if (p.barrier) p.barrier.off = true; this.say('narrator', this.t('crackBad')); this.tension = 1; } else this.say('narrator', this.t('crack'));
  }
  blackout(sec) { this.blackoutT = sec; this.sleeping = false; this.timeMult = 1; }
  apparition(kind, placeId, near) {
    if (kind === 'yellow') return this.apparitionYellow(placeId);
    if (kind === 'creature') { this.spawnCreature(1, this.player.x + (Math.random() - 0.5) * 60, this.player.z + 30 + Math.random() * 20); return; }
    const pl = placeId ? this.world.places[placeId] : this.world.placeAt(this.player.x, this.player.z), pick = a => a[Math.floor(Math.random() * a.length)], nl = this.lang === 'nl';
    const base = pl && pl.doorOut ? [pl.doorOut[0] + Math.sin(pl.a) * 6, pl.doorOut[1] + Math.cos(pl.a) * 6] : [this.player.x + 12, this.player.z], id = kind === 'boy' ? 'boy' : 'girl', old = this.extra.find(e => e.id === id); if (old) { this.scene.remove(old.h.group); this.extra = this.extra.filter(e => e !== old); }
    const h = M.makeHuman({ skin: 0.1, shirt: [0.92, 0.92, 0.9], pants: [0.92, 0.92, 0.9], hair: kind === 'boy' ? [0.55, 0.45, 0.3] : [0.25, 0.2, 0.15], small: true }, { char: kind === 'boy' ? 8 : 4, tint: 0xf2f2ee }); this.scene.add(h.group);
    const e = { id, name: kind === 'boy' ? (nl ? 'Jongen in het wit' : 'Boy in white') : (nl ? 'Meisje in het wit' : 'Girl in white'), x: base[0], z: base[1], a: 0, h, talk: true, life: 55, alive: true, mode: 'watch' };
    // what they do depends on the situation: the boy may lead you somewhere, follow you, or just watch; the girl keeps her distance
    if (kind === 'boy') { const r = Math.random(), dests = [['the bottle tree', this.world.places.bottletree.at], ['the cave', this.world.places.cave.at], ['the lighthouse', this.world.places.lighthouse.at], ['the radio tower', this.world.places.radiotower.at], ['the stones', this.world.places.altars.at]].filter(d => d[1]); if (r < 0.4 && dests.length) { const d = pick(dests); e.mode = 'lead'; e.leadTo = [d[1][0], d[1][1]]; e.leadName = d[0]; e.life = 140; } else if (r < 0.7) { e.mode = 'follow'; e.life = 90; } }
    this.extra.push(e); this.placeNpc(e); this.flags[id + '_seen'] = (this.flags[id + '_seen'] || 0) + 1;
    const txt = kind === 'boy' ? (e.mode === 'lead' ? [nl ? 'Een jongen in een wit hemd staat aan de rand van het licht. Hij kijkt naar je, draait zich om en begint te lopen. Hij wil dat je volgt.' : 'A boy in a white shirt stands at the edge of the light. He looks at you, turns, and begins to walk. He wants you to follow.', nl ? 'Een bleke jongen wenkt je. Zijn kleren zijn schoon, ondanks de modder.' : 'A pale boy beckons. His clothes are clean despite the mud.'] : e.mode === 'follow' ? [nl ? 'Een jongen in het wit loopt een eind achter je. Hij blijft stilstaan als je stilstaat.' : 'A boy in white walks a little way behind you. He stops when you stop.'] : [nl ? 'Een jongen in het wit staat tussen de bomen en kijkt. Hij zwaait niet.' : 'A boy in white stands among the trees, watching. He does not wave.', nl ? 'Op het pad staat een jongen met een wit hemd. Hij lacht, alsof hij een geheim kent.' : 'On the path stands a boy in a white shirt. He smiles as if he knows a secret.']) : [nl ? 'Aan de overkant staat een klein meisje in een witte jurk. Haar jurk is schoon, ondanks de modder.' : 'Across the way stands a little girl in a white dress. Her dress is clean despite the mud.', nl ? 'Een meisje in het wit tuurt naar de ramen. Als je knippert is ze een stap dichterbij.' : 'A girl in white stares at the windows. When you blink she is a step closer.', nl ? 'Een klein meisje in het wit neuriet een melodie van acht noten.' : 'A little girl in white hums a tune of eight notes.'];
    this.say('narrator', pick(txt)); this.tension = Math.min(1, this.tension + 0.15);
  }
  apparitionYellow(placeId, mode) {
    const pick = a => a[Math.floor(Math.random() * a.length)], W = this.world, P = this.player, night = this.isNight(), dusk = this.clock.min > this.pack.clock.sunset - 90 && !night;
    mode = mode || (this.flags.yellow_seen > 1 && Math.random() < 0.3 ? 'follow' : night ? pick(['road', 'door', 'door', 'follow']) : dusk ? pick(['door', 'road', 'colony']) : pick(['edge', 'edge', 'road', 'colony']));
    const pl = placeId ? W.places[placeId] : (mode === 'colony' ? W.places.colony : W.placeAt(P.x, P.z)); let base;
    if (mode === 'door' && pl && pl.doorOut) base = [pl.doorOut[0] + Math.sin(pl.a) * 3, pl.doorOut[1] + Math.cos(pl.a) * 3]; else if (mode === 'colony' && pl) base = [pl.doorOut[0] + Math.sin(pl.a) * 5, pl.doorOut[1] + Math.cos(pl.a) * 5]; else if (mode === 'edge') { const a = Math.random() * 6.283; base = [P.x + Math.cos(a) * 55, P.z + Math.sin(a) * 55]; } else base = [P.x + (Math.random() - 0.5) * 6, P.z + 16 + Math.random() * 6];
    const old = this.extra.find(e => e.id === 'yellowman'); if (old) { this.scene.remove(old.h.group); this.extra = this.extra.filter(e => e !== old); }
    const h = M.makeHuman({ skin: 0.35, shirt: [0.95, 0.8, 0.1], pants: [0.9, 0.75, 0.12], hair: [0.8, 0.7, 0.2] }, { scale: 1.1 }); this.scene.add(h.group); const e = { id: 'yellowman', name: 'Man in Yellow', x: base[0], z: base[1], a: 0, h, talk: true, life: mode === 'follow' ? 110 : 80, alive: true, mode };
    this.extra.push(e); this.placeNpc(e); this.flags.yellow_seen = (this.flags.yellow_seen || 0) + 1;
    const T = { road: ['A tall man in a yellow coat stands in the road, perfectly still, hands folded, smiling at nothing. The creatures keep their distance from him.', 'There is a man in yellow in the middle of the road. He tips his hat when you look at him.'], door: ['Someone is standing at your door in a yellow coat. He has not knocked. He is waiting politely.', 'A yellow coat at the edge of the porch light. The man inside it is humming.'], follow: ['The man in yellow walks beside you, twelve metres away, matching your pace. When you stop he stops.', 'You notice the yellow coat behind you. It has been there for a while.'], edge: ['At the edge of the trees, in broad daylight, a man in a yellow coat. He is gone when you look again, then he is closer.', 'A flash of yellow between the trunks. Nobody else seems to see it.'], colony: ['In the yard of Colony House stands a tall man in yellow. Donna is looking at him from the window and not saying anything.', 'The man in yellow is leaning on the fence of Colony House like a neighbour.'] };
    this.say('narrator', pick(T[mode] || T.road)); this.tension = Math.min(1, this.tension + 0.2);
  }
  // movement of the apparitions: they watch, follow at a distance, lead you somewhere, or vanish when you come too close
  stepExtra(e, dt) {
    e.life -= dt; const P = this.player, px = this.inCar ? this.car.x : P.x, pz = this.inCar ? this.car.z : P.z, dx = px - e.x, dz = pz - e.z, d = Math.hypot(dx, dz), vanish = txt => { this.scene.remove(e.h.group); e.dead = true; if (txt && d < 60) this.say('narrator', txt); };
    const move = (tx, tz, sp) => { const ax = tx - e.x, az = tz - e.z, L = Math.hypot(ax, az) || 1; e.x += ax / L * sp * dt; e.z += az / L * sp * dt; e.a = Math.atan2(-ax, -az); e.h.pose(this.time, sp, 0); this.placeNpc(e); return L; };
    if (e.mode === 'lead' && e.leadTo) { if (d < 26) { const L = move(e.leadTo[0], e.leadTo[1], 2.4); if (L < 4) { vanish(`The boy stops at ${e.leadName}, turns to look at you once more, and is not there any more.`); return; } } else { e.h.pose(this.time, 0, 0); e.a = Math.atan2(-dx, -dz); } }
    else if (e.mode === 'follow') { if (d > 11) move(px, pz, 2.6); else { e.h.pose(this.time, 0, 0); e.a = Math.atan2(-dx, -dz); } if (d < 6 && e.id === 'yellowman') { move(e.x - dx, e.z - dz, 2.2); } }
    else { e.a = Math.atan2(-dx, -dz); if (e.mode === 'edge' && d < 12) { vanish('The yellow coat is gone. The grass where he stood has not moved.'); return; } if (e.mode === 'door' && !this.isNight() && e.life < 60) { vanish(); return; } }
    e.h.group.rotation.y = e.a; if (e.life <= 0 || (this.clock.min >= this.pack.clock.sunrise && this.clock.min < this.pack.clock.sunset - 1 && e.life < 38 && e.id !== 'yellowman')) vanish();
  }
  // the player walks in their sleep: you wake somewhere else, the door of the house you slept in is open
  playerSleepwalk(force) {
    const P = this.player, W = this.world, pick = a => a[Math.floor(Math.random() * a.length)], home = W.placeAt(P.x, P.z); if (this.dead || this.inCar || (!force && !this.sleeping)) return;
    const F = this.flags, w = (b, v) => b ? v : 0, opts = [
      { id: 'bottletree', at: W.places.bottletree.at, wt: 2 + w(F.boy_seen, 2), txt: 'You wake among hanging bottles. They clink though there is no wind. Your feet are black with mud and a violin is playing somewhere you cannot see.' },
      { id: 'lighthouse', at: W.places.lighthouse.at, wt: 1.5 + w(F.saw_valley, 2), txt: 'You wake at the foot of the lighthouse with your hand on the door. The lamp turns above you, and the lake is very close.' },
      { id: 'cave', at: W.places.cave.at, wt: 1 + w(F.cave_entered, 3), txt: 'You wake at the mouth of the cave. Cold air breathes out of it, and it smells of sweet earth. Something inside is humming eight notes.' },
      { id: 'cemetery', at: W.places.cemetery.at, wt: 1.2 + w(F.death_recent, 2), txt: 'You wake kneeling between graves, with soil under your nails. One of the crosses is new.' },
      { id: 'radiotower', at: W.places.radiotower.at, wt: 1 + w(F.radio_heard, 2), txt: 'You wake under the radio tower with a handset in your fist. It is whispering your name.' },
      { id: 'woods', at: [P.x + (Math.random() - 0.5) * 260, P.z + 140 + Math.random() * 120], wt: 1.5 + w(F.yellow_seen, 3), txt: 'You wake in the middle of the forest. The road is somewhere behind you. A yellow coat stands between two trees and does not move.' }].filter(o => o.at);
    let t = opts.reduce((a, o) => a + o.wt, 0) * Math.random(), dest = opts[0]; for (const o of opts) { t -= o.wt; if (t <= 0) { dest = o; break; } }
    if (home && home.door) { home.door.target = 1; this.audio.creak(); } const a = Math.random() * 6.283; P.x = dest.at[0] + Math.cos(a) * 6; P.z = dest.at[1] + Math.sin(a) * 6; P.y = W.heightAt(P.x, P.z); P.lx = P.x; P.lz = P.z; P.vy = 0; P.grounded = true;
    this.sleeping = false; this.timeMult = 1; this.sleepUntil = 0; this.flags.sleepwalked_player = (this.flags.sleepwalked_player || 0) + 1; this.tension = Math.min(1, this.tension + 0.3); this.say('narrator', dest.txt + ' (You were sleepwalking.)'); this.dir.note('sleepwalk', 'the player sleepwalked to ' + dest.id);
    if (this.isNight()) { this.spawnCreature(1, P.x + 40, P.z + 20); if (Math.random() < 0.45) this.apparition('boy'); } this.dirAsk('sleepwalk');
  }
  // ---------------------------------------------------------------- sleeping / time
  trySleep(toggle) {
    if (this.sleeping) { if (toggle) { this.sleeping = false; this.timeMult = 1; } return; }
    const p = this.player, pl = this.world.placeAt(p.x, p.z);
    if (!(pl && pl.protected && this.isNight() && !this.inCar)) { this.say('system', this.t('sleepNo')); return; }
    this.sleeping = true; this.timeMult = 30; this.say('narrator', this.t('sleepGo'));
  }
  minuteTick() {
    const c = this.pack.clock, m = Math.floor(this.clock.min), G = this; this.play.minute(m);
    if (this.sleeping && this.isNight() && !this.dead) { const F = this.flags, p = 0.0016 * (1 + (F.cave_entered ? 1 : 0) + (F.yellow_seen ? 1 : 0) + (F.boy_seen ? 1 : 0) + this.tension * 1.5 + (F.sleepwalked_player ? 0.5 : 0)); if (Math.random() < p) this.playerSleepwalk(); }
    if (this.away) { if (m % 90 === 0) this.heat = Math.max(0, this.heat - 1); return; }   // the village is asleep while you are far away; the time is resolved when you come back
    this.story.onMinute(m); this.settlement.tick(m); this.checkDoors(m); if (m === c.sunrise + 5) this.storyPlan();
    if (m === c.sunset - 60 && !this.flags['dusk' + this.clock.day]) { this.flags['dusk' + this.clock.day] = true; this.audio.bell(); this.say('radio', this.lang === 'nl' ? 'Boyd: Een uur daglicht. Iedereen naar binnen en de talismans controleren.' : 'Boyd: One hour of daylight. Everybody inside, check the talismans.'); this.dirAsk('dusk'); }
    if (m === c.sunset && !this.flags['sun' + this.clock.day]) { this.flags['sun' + this.clock.day] = true; this.say('narrator', this.t('nightfall')); { const inv = this.flags.invited_to && this.world.places[this.flags.invited_to]; if (inv) { if (inv.inside(this.player.x, this.player.z)) { for (const o of this.story.occupants(inv)) o.trust = Math.min(6, (o.trust || 0) + 1); this.say('narrator', 'You made it. The people inside are glad you came.'); } else for (const o of this.npcs) if (o.alive && (o.trust || 0) >= 2) o.trust -= 0.5; this.flags.invited_to = null; } const leaving = this.wakeNest(); this.spawnCreature(Math.max(8, this.pack.rules.creature.count - leaving)); } this.tension = Math.max(this.tension, 0.5); this.dirAsk('sunset'); }
    if (m === c.sunrise + 30) this.spawnNest();
    if (m === c.sunrise && !this.flags['dawn' + this.clock.day]) { this.flags['dawn' + this.clock.day] = true; this.sleeping = false; this.timeMult = 1; this.say('narrator', this.t('dawn')); this.play.onDawn(); this.save(); if (this.state === 'play' && !this.dead) this.showSummary(); }
    if (m % 90 === 0) this.heat = Math.max(0, this.heat - 1);
    if (m % 25 === 0 && m !== this.lastGm) { this.lastGm = m; this.dirAsk('tick'); }
  }
  async dirAsk(why) { if (this.dir.online === false && this.t_ - (this.dir.lastFail || 0) < 90) return; if (this.dir.pending) return; this.dir.pending = true; const r = await this.dir.ask('tick', why); this.dir.pending = false; if (!r) this.dir.lastFail = this.t_; else this.dir.apply(r); }
  // ---------------------------------------------------------------- NPCs
  npcTarget(n) {
    const c = this.clock, min = c.min, P = this.pack.clock; if (n.override && n.override.until > c.abs) return n.override;
    if (min >= P.sunset - 40 || min < P.sunrise + 5) return { place: n.cast.home };
    let cur = n.cast.home; for (const [pl, st] of n.cast.day) if (min >= st) cur = pl; return { place: cur };
  }
  routeFor(n, tg) {
    const W = this.world, here = W.placeAt(n.x, n.z), wp = [];
    if (here && (!tg.place || here.id !== tg.place)) wp.push(here.doorIn, here.doorOut);
    if (tg.pos) { const dest = W.placeAt(tg.pos[0], tg.pos[1]); if (dest && dest.size && (!here || here.id !== dest.id)) wp.push(dest.doorOut, dest.doorIn); wp.push(tg.pos); } else if (tg.place === 'patrol') wp.push([(Math.random() - 0.5) * 150, (Math.random() - 0.5) * 8]);
    else { const p = W.places[tg.place]; if (p && p.size) { if (!(here && here.id === p.id)) wp.push(p.doorOut, p.doorIn); wp.push(p.interior(Math.random)); } else if (p) wp.push([p.at[0] + (Math.random() - 0.5) * 6, p.at[1] + 4 + (Math.random() - 0.5) * 4]); }
    return wp;
  }
  stepNpc(n, dt) {
    if (n.inVan) { n.h.group.visible = false; return; }
    if (n.ride) return;   // a passenger: Play moves them with the car
    if (n._l2 && n._l2.hold && n.alive && !n.drive && this.life2.holdStep(n, dt)) return;   // round 2: held in place by a conversation, bed, pew or queue (engine/life2.js)
    if (n.drive && this.npcDriveStep(n, dt)) { n.t += dt; return; }
    this.world.colLevel = n.level || 0; n.t += dt; if (n.say > 0) n.say -= dt; if (n.cd > 0) n.cd -= dt; if (!n.alive) return;
    const W = this.world, P = this.player, pcx = this.inCar ? this.car.x : P.x, pcz = this.inCar ? this.car.z : P.z, dP = Math.hypot(n.x - pcx, n.z - pcz); let sp = 0, aiming = false;
    if (n.hostile && !n.permHostile && n.hostileUntil && this.clock.abs > n.hostileUntil) { n.hostile = false; n.anger = 0; n.mood = 'neutral'; }
    let arresting = false; if (n.cast.armed && n.hostile && this.heat <= 2 && !n.arrestFail && P.hp > 0 && dP < 32 && !this.inCar && !this.talking && !this.dead) { arresting = true; if (this.arrestStep(n, dt, dP)) sp = 2.8; }
    if (n.cast.armed && !this.talking && !arresting && (this.lethal(n) || !n.hostile)) { // Boyd and Kenny shoot: hostile ones at you, the rest at creatures that come close at night
      let tgt = null, kind = null;
      if (n.hostile && P.hp > 0 && dP < 38 && this.clearShot(n.x, n.z, pcx, pcz)) { tgt = [pcx, pcz]; kind = 'player'; }
      if (tgt) {
        aiming = true; n.a += angDiff(n.a, Math.atan2(-(tgt[0] - n.x), -(tgt[1] - n.z))) * Math.min(1, dt * 9); n.aim = (n.aim || 0) + dt;
        if (n.aim >= (kind === 'player' ? 0.75 : 0.5) && !(n.cd > 0)) { n.aim = 0; n.cd = n.cast.armed === 'rifle' ? 1.6 : 1.2; this.fire(n, tgt, kind); }
        if (kind === 'player' && dP > 11 && !W.placeAt(n.x, n.z)) { sp = 2.4; const r = W.collide(n.x - Math.sin(n.a) * sp * dt, n.z - Math.cos(n.a) * sp * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; }
      } else n.aim = 0;
    }
    let fighting = arresting;
    if (n.hostile && (!n.cast.armed || !this.lethal(n)) && !n.cast.timid && n.hp >= 30 && P.hp > 0 && dP < 50 && !(n.fleeUntil > this.clock.abs) && !this.talking) { // adults hit back with their fists (armed ones too, until you kill or shoot)
      fighting = true; n.a += angDiff(n.a, Math.atan2(-(pcx - n.x), -(pcz - n.z))) * Math.min(1, dt * 8);
      if (dP > 1.4) { sp = 3.2; const r = W.collide(n.x - Math.sin(n.a) * sp * dt, n.z - Math.cos(n.a) * sp * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; }
      else if (!(n.cd > 0) && (!this.inCar || Math.abs(this.car.v) < 3)) { n.cd = 1.0; n.swing = 0.3; this.hurtPlayer(this.inCar ? 4 : 8, n, 'beaten'); }
    }
    if (n.hostile && n.afraid && dP < 16 && !W.placeAt(n.x, n.z) && !this.talking) { // afraid people run from you
      fighting = true; n.a += angDiff(n.a, Math.atan2(pcx - n.x, pcz - n.z)) * Math.min(1, dt * 8); sp = 3.6; const r = W.collide(n.x - Math.sin(n.a) * sp * dt, n.z - Math.cos(n.a) * sp * dt, 0.35, false, true); n.x = r[0]; n.z = r[1];
    }
    if (n.swing > 0) n.swing -= dt;
    if (!aiming && !fighting) {
      this.npcFlee(n);
      const tg = this.npcTarget(n), key = tg.pos ? 'pos:' + tg.pos : tg.place; if (!n.drive && this.npcDriveStart(n, tg)) { n.t += dt; return; }
      if (this.npcDuty(n, dt)) { /* busy with a duty: the override set by the duty steers the walk below */ }
      if (n.destKey !== key || (tg.place === 'patrol' && !n.wp.length && (n.idle -= dt) < 0)) { n.destKey = key; n.wp = this.routeFor(n, tg); n.idle = 8 + Math.random() * 12; }
      const hurry = (this.clock.min >= this.pack.clock.sunset - 45 && !W.placeAt(n.x, n.z)) || n.fleeUntil > this.clock.abs;
      if (this.talking === n) n.a += angDiff(n.a, Math.atan2(-(P.x - n.x), -(P.z - n.z))) * Math.min(1, dt * 6);
      else if (n.wp.length) {
        const w = n.wp[0], dx = w[0] - n.x, dz = w[1] - n.z, d = Math.hypot(dx, dz); if (d < 0.7) n.wp.shift();
        else { sp = hurry ? 3.4 : 1.5; n.a += angDiff(n.a, Math.atan2(-dx, -dz)) * Math.min(1, dt * 7); const r = W.collide(n.x - Math.sin(n.a) * sp * dt, n.z - Math.cos(n.a) * sp * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; }
      } else { const nc = this.isNight() && n.cast.veteran ? this.nearestCreature(n.x, n.z, 25) : null; if (nc) { n.a += angDiff(n.a, Math.atan2(-(nc.x - n.x), -(nc.z - n.z))) * Math.min(1, dt * 3); n.watchT = (n.watchT === undefined ? 20 : n.watchT) - dt; if (n.watchT <= 0 && !(n.say > 0) && Math.hypot(n.x - P.x, n.z - P.z) < 14) { n.watchT = 50 + Math.random() * 60; this.npcSpeak(n, ['Quiet. Nobody answer.', 'They cannot come in. Keep still.', 'Stay away from the windows.'][Math.floor(Math.random() * 3)]); } } else if (dP < 6) n.a += angDiff(n.a, Math.atan2(-(P.x - n.x), -(P.z - n.z))) * Math.min(1, dt * 3); }
    }
    { const q = this.pushOutOfCar(n.x, n.z, 0.35); n.x = q[0]; n.z = q[1]; } n.speed = sp; this.peopleAnim(n, sp); n.h.pose(n.t, sp); if (aiming) n.h.parts.armR.rotation.x = -1.5; if (n.swing > 0) n.h.parts.armR.rotation.x = -Math.sin((1 - n.swing / 0.3) * Math.PI) * 1.8; this.placeNpc(n);
  }
  // ---------------------------------------------------------------- creatures
  spawnCreature(count, ax, az) {
    const W = this.world, cave = W.places.cave, r = Math.random, out = [];
    for (let i = 0; i < count; i++) {
      let x, z; if (ax !== undefined) { x = ax; z = az; } else if (i < 6) { x = cave.at[0] + 6 + r() * 5; z = cave.at[1] + 7 + r() * 5; } else { const a = r() * 6.283, d = 170 + r() * 80; x = Math.cos(a) * d; z = Math.sin(a) * d; }
      const h = M.makeHuman({ skin: 0.1, shirt: [0.2 + r() * 0.08, 0.19 + r() * 0.06, 0.17], pants: [0.12, 0.11, 0.1], hair: [0.05, 0.05, 0.05] }, { pale: true }); this.scene.add(h.group);
      const c = { bk: 'c' + (this.cid = (this.cid || 0) + 1), x, z, a: r() * 6.28, h, speed: this.pack.rules.creature.speed * (0.85 + r() * 0.3), t: r() * 10, spot: null, tgt: null, think: 0, mode: 'watch', id: 'creature', name: 'Creature', angleOff: Math.random() * 6.283, rnd: Math.random(), hp: 40, down: 0, stun: 0, calm: 0 }; this.creatures.push(c); out.push(c); h.group.position.set(x, W.heightAt(x, z), z);
    }
    return out;
  }
  npcExposed(n, c) { const pl = this.world.placeAt(n.x, n.z); return !pl || !pl.barrier || pl.barrier.off || !!(c && pl.inside && pl.inside(c.x, c.z)); }
  nearestCreature(x, z, maxD = 1e9) { let b = null, bd = maxD; for (const c of this.creatures) { const d = Math.hypot(c.x - x, c.z - z); if (d < bd) { bd = d; b = c; } } return b; }
  // ---- creature AI: they see (cone of sight, line of sight, light, sneaking), hear (noise), remember, investigate, surround, lure, test talismans,
  // retreat at dawn into the caves and sleep there. States: sleep, hunt, investigate, search, watch, retreat, flee.
  creatureExit(c) { const T = this.world.tunnels; let best = null, bd = 1e9; for (const id in T.entrances) { const e = T.entrances[id], d = Math.hypot(e.surface[0] - c.x, e.surface[1] - c.z); if (d < bd) { bd = d; best = id; } } return best; }
  enterNest(c) { const T = this.world.tunnels; if (this.creatures.filter(o => o.sleeping).length >= 16) { c.dead = true; return; } const bed = T.nestBeds[Math.floor(Math.random() * T.nestBeds.length)]; c.ug = true; c.sleeping = true; c.x = bed[0] + (Math.random() - 0.5) * 2; c.z = bed[1] + (Math.random() - 0.5) * 2; c.a = bed[2]; c.route = null; c.tgt = null; c.spot = null; c.leaveExit = null; c.fleeing = false; c.hp = Math.max(c.hp, 25); c.state = 'sleep'; }
  pickWatchSpot(c, P) {
    const W = this.world, list = Object.values(W.places).filter(p => p.size && p.protected), weak = p => !p.talisman || p.talisman.hp <= 0 || p.talisman.taken; if (!list.length) return null;
    const occupied = list.filter(p => this.story.occupants(p).length > 0), pl = W.placeAt(P.x, P.z); let pick;
    const r = Math.random(); if (r < 0.35 && pl && pl.protected) pick = pl; else if (r < 0.7 && occupied.length) pick = occupied[Math.floor(Math.random() * occupied.length)]; else pick = list[Math.floor(Math.random() * list.length)];
    const wk = list.filter(weak); if (wk.length && Math.random() < 0.5) pick = wk[Math.floor(Math.random() * wk.length)];
    const fp = pick.fp, rnd = (a, b) => a + Math.random() * (b - a), toW = (lx, lz) => [fp.cz && 0, 0]; const w2 = (lx, lz) => [fp.cx + lx * fp.c + lz * fp.s, fp.cz - lx * fp.s + lz * fp.c];
    if (weak(pick)) { const q = w2(rnd(-0.4, 0.4), fp.hz + 0.9); return { spot: q, place: pick }; }
    const roll = Math.random(); // in front of the door, or at a window (side or back wall)
    if (roll < 0.45) return { spot: w2(rnd(-3, 3), fp.hz + rnd(1.8, 3.4)), place: pick };
    if (roll < 0.7) return { spot: w2(fp.hx + 1.6, rnd(-fp.hz, fp.hz)), place: pick }; if (roll < 0.85) return { spot: w2(-fp.hx - 1.6, rnd(-fp.hz, fp.hz)), place: pick }; return { spot: w2(rnd(-fp.hx, fp.hx), -fp.hz - 1.6), place: pick };
  }
  // a creature at a door imitates the voice of someone who is not there. Occupants who care about that person may open the door.
  lure(c, pl) {
    const away = this.npcs.filter(n => n.alive && !pl.inside(n.x, n.z)); if (!away.length) return; const V = away[Math.floor(Math.random() * away.length)], L = OFFLINE_TEXT[this.lang] || OFFLINE_TEXT.en;
    const lines = [`${V.name}? It's me. Let me in, please.`, `Open up, it's ${V.name}. I'm hurt.`, `${V.name} here. They're right behind me!`]; this.knockAt(pl.id, true, lines[Math.floor(Math.random() * lines.length)]); this.dir.note('story', `a creature mimicked ${V.name} at ${pl.id}`);
    for (const o of this.story.occupants(pl)) { const bond = Math.max(0, this.story.relOf(o.id, V.id)) + 0.2 * Math.max(0, o.trust || 0), p = (0.1 + 0.12 * bond + (o.cast.timid ? 0.1 : 0) - (o.cast.armed ? 0.08 : 0)) * (o.cast.veteran ? 0.1 : 1); if (pl.door && !pl.door.target && !pl.barricade && Math.random() < p) { pl.door.target = 1; this.audio.creak(); this.npcSpeak(o, `That's ${V.name}! Open the door!`); this.dir.note('story', `${o.id} opened the door of ${pl.id} for a mimicked ${V.id}`); this.flags.lured_open = true; break; } else if (!(o.say > 0) && Math.random() < 0.3) this.npcSpeak(o, Math.random() < 0.5 ? 'Do not open it. That is not ' + V.name + '.' : 'Nobody move. Nobody answer.'); }
  }
  stepCreature(c, dt) {
    this.world.colLevel = c.lvl || 0; const W = this.world, P = this.player, night = this.isNight() || c.ug; c.t += dt; c.think -= dt; if (c.claw > 0) c.claw -= dt; if (c.say > 0) c.say -= dt; if (c.alertT > 0) c.alertT -= dt; if (c.sideT > 0) c.sideT -= dt;
    if (c.down > 0) { c.down -= dt; c.h.group.rotation.x = -1.5 * (c.down > 0.5 ? 1 : Math.max(0, c.down) / 0.5); c.h.group.position.y = W.heightAt(c.x, c.z) + 0.2; if (c.down <= 0) { c.hp = 25; c.h.group.rotation.x = 0; c.angered = c.angered; } return; }
    if (c.sleeping) { const d0 = Math.hypot(P.x - c.x, P.z - c.z), loud = this.underground && d0 < 5 && (P.speed > 3.4 || (this.torchOn && d0 < 2.6)); c.hp = Math.min(40, c.hp + 1.5 * dt); if (c.alertT > 0 || c.stun > 0 || c.angered || loud) this.wakeCreature(c); else { c.state = 'sleep'; c.h.group.rotation.x = -1.5; c.h.group.rotation.y = c.a; c.h.group.position.set(c.x, 0.15, c.z); c.h.pose(c.t, 0, 0); return; } }
    // daylight kills them: a creature that is still out in the open some seconds after sunrise burns up
    if (!this.isNight() && !c.ug && !c.sleeping && !W.placeAt(c.x, c.z)) { c.sun = (c.sun || 0) + dt; if (c.sun > 26) { c.dead = true; this.flags.burned_creature = true; this.dir.note('creature', 'a creature burned up in the morning sun'); if (Math.hypot(c.x - this.player.x, c.z - this.player.z) < 70) this.say('narrator', 'In the morning light the creature stiffens, smiles once more, and crumbles to ash.'); return; } } else if (this.isNight()) c.sun = 0;
    if (c === this.talking || c.calm > 0 || c.stun > 0) { if (c !== this.talking) { if (c.calm > 0) c.calm -= dt; if (c.stun > 0) c.stun -= dt; } c.a += angDiff(c.a, Math.atan2(-(P.x - c.x), -(P.z - c.z))) * Math.min(1, dt * 5); c.h.pose(c.t, 0, c.stun > 0 ? Math.sin(c.t * 30) : Math.sin(c.t * 2.3) * 0.5); c.h.group.position.set(c.x, W.heightAt(c.x, c.z), c.z); c.h.group.rotation.y = c.a; return; }
    const pIn = W.placeAt(P.x, P.z), pSafe = pIn && pIn.protected && pIn.barrier && !pIn.barrier.off && !(pIn.inside && pIn.inside(c.x, c.z)), pExposed = !pSafe && P.hp > 0, pleased = !c.angered && (this.favor >= 2 || (this.favor >= 1 && c.rnd < 0.6));
    const px = this.inCar ? this.car.x : P.x, pz = this.inCar ? this.car.z : P.z, dP = Math.hypot(px - c.x, pz - c.z);
    // ---- decide (a few times per second)
    if (c.think <= 0) {
      c.think = 0.35 + Math.random() * 0.3; c.tgt = null; const R = (c.ug ? 32 : this.pack.rules.creature.sightRange) * this.play.diff('perception'), sneak = this.keys.KeyC && !this.inCar ? 0.45 : 1, light = this.torchOn && !this.inCar && night && !c.ug ? 1.2 : 1, rEff = R * sneak * light;
      if (c.hp < 14 && !c.fleeing) { c.fleeing = true; this.say('narrator', 'A badly hurt creature limps away into the dark, still smiling.'); }
      const mmin = this.clock.min, predawn = !c.ug && mmin >= this.pack.clock.sunrise - 70 && mmin < this.pack.clock.sunrise;   // they start for the caves well before the sun comes up
      if ((!night && !c.gm) || c.fleeing || (predawn && !c.gm)) { c.state = c.fleeing ? 'flee' : 'retreat'; if (!c.exitId) c.exitId = this.creatureExit(c); }
      else {
        c.exitId = null; let seen = false;
        if (pExposed && !pleased && dP < rEff && (dP < 7 || this.clearShot(c.x, c.z, px, pz))) { c.tgt = [px, pz, 'player']; c.last = [px, pz, this.time]; seen = true; c.state = 'hunt'; }
        if (!seen) for (const n of this.npcs) if (n.alive && this.npcExposed(n, c) && Math.hypot(n.x - c.x, n.z - c.z) < R * 0.8 && this.clearShot(c.x, c.z, n.x, n.z)) { c.tgt = [n.x, n.z, n]; c.state = 'hunt'; seen = true; break; }
        if (!seen && c.gm && pExposed && !pleased && dP < 320) { c.tgt = [px, pz, 'player']; c.last = [px, pz, this.time]; seen = true; c.state = 'hunt'; }   // a creature the game master sent keeps coming, day or night
        if (!seen && c.alertT > 0 && c.alertPos) { c.tgt = [c.alertPos[0], c.alertPos[1], 'alert']; c.state = 'investigate'; seen = true; }
        if (!seen && c.last && this.time - c.last[2] < 8 && pExposed && !pleased) { c.tgt = [c.last[0], c.last[1], 'memory']; c.state = 'search'; seen = true; if (Math.hypot(c.last[0] - c.x, c.last[1] - c.z) < 2) c.last = null; }
        if (!seen && pleased && pExposed) { c.tgt = [px, pz, 'friend']; c.state = 'friend'; seen = true; }
        if (!seen && c.ug) { c.state = 'watch'; if (!c.route || !c.route.length) { if (!c.spot || Math.hypot(c.spot[0] - c.x, c.spot[1] - c.z) < 1.5) { const ks = Object.keys(W.tunnels.nodes); c.spot = W.tunnels.nodes[ks[Math.floor(Math.random() * ks.length)]]; } } }
        else if (!seen) { c.state = 'watch'; if (!c.spot || Math.hypot(c.spot[0] - c.x, c.spot[1] - c.z) < 1.5 || (c.spotAge = (c.spotAge || 0) + 1) > 90) { const w = this.pickWatchSpot(c, P); if (w) { c.spot = w.spot; c.spotPlace = w.place; c.spotAge = 0; } } }
        if (c.ug && c.tgt && c.tgt[2] === 'player' && this.underground) { const T = W.tunnels, a = T.roomAt(c.x, c.z), b = T.roomAt(P.x, P.z); if (a && b && a.id !== 'tunnel' && b.id !== 'tunnel' && a.id !== b.id) c.route = T.route(a.id, b.id).slice(); else if (a && b && a.id === b.id) c.route = null; }
      }
    }
    // ---- goal + speed per state
    let gx, gz, sp = 0, spd = c.speed;
    if (c.state === 'retreat' || c.state === 'flee') { const e = c.exitId && W.tunnels.entrances[c.exitId]; if (!e) { c.dead = true; return; } gx = e.surface[0]; gz = e.surface[1]; spd *= c.state === 'flee' ? 1.35 : 1.1; if (Math.hypot(gx - c.x, gz - c.z) < 2.5) { this.enterNest(c); return; } }
    else if (c.route && c.route.length && (!c.tgt || (c.ug && Math.hypot(c.tgt[0] - c.x, c.tgt[1] - c.z) > 10))) { const w = c.route[0]; gx = w[0]; gz = w[1]; if (Math.hypot(w[0] - c.x, w[1] - c.z) < 1.8) { c.route.shift(); if (!c.route.length && c.leaveExit) this.emerge(c); } }
    else if (c.tgt) { gx = c.tgt[0]; gz = c.tgt[1]; if (c.state === 'hunt') { const d = Math.hypot(gx - c.x, gz - c.z); if (d > 6 && !c.ug) { const o = (c.angleOff || 0) + c.t * 0.05; gx += Math.cos(o) * 3.5; gz += Math.sin(o) * 3.5; } spd *= 1.15; } else if (c.state === 'investigate') spd *= 1.05; }
    else if (c.spot) { gx = c.spot[0]; gz = c.spot[1]; spd *= 0.8; } else { gx = 0; gz = 0; }
    let stopD = c.tgt && c.tgt[2] === 'friend' ? 3.5 : 1.1;
    if (c.y === undefined) c.y = W.heightAt(c.x, c.z); c.lvl = this.levelOf(c.x, c.z, c.y);
    { const cpl = W.placeAt(c.x, c.z); if (cpl && cpl.stairs && c.tgt && !c.ug && (c.state === 'hunt' || c.state === 'investigate') && c.tgt[2] !== 'friend') { const tl = c.tgt[2] === 'player' ? (P.level || 0) : ((c.tgt[2] && c.tgt[2].level) || 0); if (W.placeAt(c.tgt[0], c.tgt[1]) === cpl && tl !== c.lvl) { const g2 = this.stairGoal(cpl, c, tl > c.lvl); gx = g2[0]; gz = g2[1]; stopD = 0.35; c.wantStairs = true; c.wantDown = tl < c.lvl; } else c.wantStairs = c.wantDown = false; } else c.wantStairs = c.wantDown = false; }
    { const cpl = W.placeAt(c.x, c.z); if (cpl && cpl.stairs && c.lvl >= 1 && !c.wantStairs && !c.ug && stopD !== 0.35) { const f = cpl.fp, { sx0, sz0, sz1 } = cpl.stairs, ddx = c.x - cpl.at[0], ddz = c.z - cpl.at[1], lx = ddx * f.c - ddz * f.s, lz = ddx * f.s + ddz * f.c;
        if (Math.abs(lx - sx0) < 1.4 && lz > sz0 - 0.9 && lz < sz1 + 0.9) { const ex = sx0 + 1.7, tz = lz < sz0 + 0.3 ? sz0 - 0.3 : lz; gx = cpl.at[0] + ex * f.c + tz * f.s; gz = cpl.at[1] - ex * f.s + tz * f.c; stopD = 0.3; } } }
    { const g3 = this.navGoal(c, gx, gz, dt); if (g3[0] !== gx || g3[1] !== gz) stopD = Math.min(stopD, 0.35); gx = g3[0]; gz = g3[1]; }
    const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
    if (d > stopD) {
      let ta = Math.atan2(-dx, -dz); if (c.sideT > 0) ta += c.side * 1.3; c.a += angDiff(c.a, ta) * Math.min(1, dt * 4); sp = spd; const jit = Math.sin(c.t * 9) > 0.8 ? 0.4 : 1, r = W.collide(c.x - Math.sin(c.a) * sp * jit * dt, c.z - Math.cos(c.a) * sp * jit * dt, 0.45, true);
      if (r[2]) { c.stuck = (c.stuck || 0) + dt; if (c.stuck > 0.5 && !(c.sideT > 0)) { c.side = Math.random() < 0.5 ? 1 : -1; c.sideT = 1.1; c.stuck = 0; } } else c.stuck = Math.max(0, (c.stuck || 0) - dt); const ox = c.x, oz = c.z; c.x = r[0]; c.z = r[1];
      if (c.lvl >= 1 && !c.wantDown && !c.ug) { const sn = this.supportAt(c.x, c.z, c.y), mdx = c.x - ox, mdz = c.z - oz, ml = Math.hypot(mdx, mdz) || 1, sn2 = this.supportAt(c.x + mdx / ml * 0.3, c.z + mdz / ml * 0.3, c.y); if (sn < c.y - 0.8 && sn2 < c.y - 0.8) { c.x = ox; c.z = oz; c.stuck = (c.stuck || 0) + dt; if (!(c.sideT > 0)) { c.side = Math.random() < 0.5 ? 1 : -1; c.sideT = 0.6; } } }   // never walk off a floor into the stairwell
    } else { const fx = px - c.x, fz = pz - c.z; if (Math.hypot(fx, fz) < 40) c.a += angDiff(c.a, Math.atan2(-fx, -fz)) * Math.min(1, dt * 2); }
    { const sup = this.supportAt(c.x, c.z, c.y); if (sup < c.y - 0.5) { c.vy = (c.vy || 0) - 15 * dt; c.y = Math.max(sup, c.y + c.vy * dt); } else { c.vy = 0; c.y += (sup - c.y) * Math.min(1, dt * 12); } }
    c.h.pose(c.t, sp, Math.sin(c.t * 2.3) * 0.5); c.h.group.position.set(c.x, c.y, c.z); c.h.group.rotation.y = c.a;
    for (const w of this.wardList()) { const wx = c.x - w.x, wz = c.z - w.z, wd = Math.hypot(wx, wz); if (wd < 1.9) { const k2 = 1.9 / (wd || 0.01); c.x = w.x + wx * k2; c.z = w.z + wz * k2; } if (wd < 3) w.drain = (w.drain || 0) + 1.1 * dt; }
    { const q = this.pushOutOfCar(c.x, c.z, 0.45); c.x = q[0]; c.z = q[1]; }
    // ---- at doors: open unprotected ones, wear down talismans, lure the people inside
    if (night && !c.ug) for (const id in W.places) { const pl = W.places[id], dr = pl.door; if (!dr) continue; const dd = Math.hypot(dr.wx - c.x, dr.wz - c.z); if (dd > 4) continue; const weak = !pl.talisman || pl.talisman.hp <= 0 || pl.talisman.taken;
      if (pl.barricade) { if (weak && dd < 2.8) { c.doorT = (c.doorT || 0) + dt; if (c.doorT > 2.5) { c.doorT = 0; pl.barricade.hp -= 10; this.audio.thump(0.6, 90); if (pl.barricade.hp <= 0) this.removeBarricade(pl, true); } } continue; }
      if (weak) { if (dr.open <= 0.2 && !dr.target && dd < 2.4) { c.doorT = (c.doorT || 0) + dt; if (c.doorT > 3.5) { c.doorT = 0; dr.target = 1; this.audio.creak(); this.say('narrator', 'Something outside pushes the door open.'); } } }
      else { pl.talisman.hp = Math.max(0.5, pl.talisman.hp - 0.0035 * dt); if (pl.talisman.hp < 45 && !pl.wearMsg1) { pl.wearMsg1 = true; this.say('narrator', `The talisman at ${pl.name.en} is wearing thin. Creatures have been standing there all night.`); } if (pl.talisman.hp > 60) pl.wearMsg1 = false;
        c.lureT = (c.lureT === undefined ? 20 + Math.random() * 40 : c.lureT) - dt; if (c.lureT <= 0 && dd < 3.2 && this.story.occupants(pl).length && !(pl.lureCd > this.time)) { c.lureT = 50 + Math.random() * 80; pl.lureCd = this.time + 70; this.lure(c, pl); } } }
    // ---- contact: claws (no instant death), greetings, demands to get out of the car, villagers outside are prey
    if (night) {
      const dd = dP, L = OFFLINE_TEXT[this.lang] || OFFLINE_TEXT.en;
      if (pleased) { if (!c.said4 && dd < 9 && P.hp > 0) { c.said4 = true; c.say = 5; this.npcSpeak(c, L.pleased[Math.floor(Math.random() * L.pleased.length)]); } }
      else if (pExposed && !c.greeted && dd < 7) { c.greeted = true; c.say = 5; this.npcSpeak(c, this.inCar ? L.demand[0] : L.greet[Math.floor(Math.random() * L.greet.length)]); }
      else if (!pExposed && !c.greetIn && dd < 8 && P.hp > 0) { c.greetIn = true; c.say = 5; this.npcSpeak(c, L.creature[Math.floor(Math.random() * L.creature.length)]); }
      if (pleased) { /* friendly to you */ } else if (pExposed && !this.inCar && c.lvl === (P.level || 0) && dd < this.pack.rules.creature.killRadius * 1.15 && !(c.claw > 0) && !this.wallBetween(c.x, c.z, px, pz)) { c.claw = 0.9; c.swing = 0.3; this.hurtPlayer(45, c, 'creature'); }
      else if (pExposed && this.inCar && !pleased) {
        if (dd < 4.5 && Math.abs(this.car.v) < 4) { c.demand = (c.demand || 0) + dt; if (c.demand > 4 && !c.said2) { c.said2 = true; c.say = 5; this.npcSpeak(c, L.demand[1]); } if (c.demand > 7 && !c.said3) { c.said3 = true; c.say = 5; this.npcSpeak(c, L.demand[2]); }
          if (c.demand > 9.5 && !(c.claw > 0)) { c.claw = 1.1; c.swing = 0.3; this.hurtPlayer(30, c, 'creature'); } } else { c.demand = 0; c.said2 = c.said3 = false; } }
      for (const n of this.npcs) if (n.alive && (n.level || 0) === c.lvl && this.npcExposed(n, c) && Math.hypot(n.x - c.x, n.z - c.z) < 1.3 && !(c.claw > 0)) { c.claw = 0.9; c.swing = 0.3; n.hp -= 45; this.audio.thump(0.4, 80); this.dir.note('combat', `a creature clawed ${n.id}`); if (n.hp <= 0) this.killNpc(n, false); else if (!(n.say > 0)) this.npcSpeak(n, L.scared); } }
    if (c.swing > 0) { c.swing -= dt; c.h.parts.armR.rotation.x = -Math.sin((1 - c.swing / 0.3) * Math.PI) * 1.8; }
  }
  // Death is a short scene, not a cut: the nearest creature grabs you, the camera closes in on its face, you fall, the screen goes red then black.
  die(why, killer) {
    if (this.dead) return; this.dead = true; this.state = 'dead'; this.deathT = 0; this.deathShown = false; document.exitPointerLock?.(); this.dir.note('death', why);
    this.killer = killer || this.nearestCreature(this.inCar ? this.car.x : this.player.x, this.inCar ? this.car.z : this.player.z); this.ui.death.querySelector('#why').textContent = why === 'shot' ? this.t('deadShot') : why === 'fall' ? 'You fell too far.' : why === 'beaten' ? this.t('deadBeat') : this.deathHint === 'door' ? this.t('deadDoor') : this.t('deadWhy'); this.talking = null; this.ui.dlg.hidden = true; this.sleeping = false; this.timeMult = 1;
    this.play.onDeath(); this.ui.log.hidden = true; this.ui.act.hidden = true; this.ui.prompt.hidden = true; this.audio.noiseBurst(0.5, 500, 0.4); this.audio.thump(0.9, 55); this.deathCamFrom = this.camera.position.clone(); this.ui.fade.style.transition = 'opacity 1.6s'; this.ui.fade.style.background = '#5a0000'; this.ui.fade.style.opacity = 0;
  }
  deathScene(dt) {
    const t = this.deathT += dt, P = this.player, k = this.killer, tx = this.inCar ? this.car.x : P.x, tz = this.inCar ? this.car.z : P.z, gy = this.world.heightAt(tx, tz);
    if (k) { // killer turns to you and reaches out
      k.a += angDiff(k.a, Math.atan2(-(tx - k.x), -(tz - k.z))) * Math.min(1, dt * 8); k.h.group.rotation.y = k.a; k.h.parts.armL.rotation.x = -1.4 + Math.sin(t * 20) * 0.15; k.h.parts.armR.rotation.x = -1.5 + Math.cos(t * 19) * 0.15; k.h.parts.head.rotation.z = 0.35; }
    if (!this.inCar && P.h.people) { if (P.h.state !== 'die') P.h.setState('die'); } else if (!this.inCar) { const fall = Math.min(1, Math.max(0, (t - 0.5) / 0.9)), e = fall * fall * (3 - 2 * fall); P.h.group.rotation.x = -e * 1.5; P.h.group.position.y = gy + e * 0.15; P.h.parts.armL.rotation.z = -e * 1.2; P.h.parts.armR.rotation.z = e * 1.2; }
    // camera: from the follow position to a close shot of the creature's face, then it sinks to ground level and looks up at it
    const cam = this.camera; let hx, hy, hz, lx, ly, lz;
    if (k) { const dx = k.x - tx, dz = k.z - tz, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, close = Math.min(1, t / 1.1), e = close * close * (3 - 2 * close), low = Math.min(1, Math.max(0, (t - 1.4) / 1.2));
      const from = this.deathCamFrom; hx = lerp(from.x, tx + ux * (L - 2.3), e); hz = lerp(from.z, tz + uz * (L - 2.3), e); hy = lerp(from.y, gy + lerp(1.75, 0.5, low), e); lx = k.x; lz = k.z; ly = gy + lerp(1.55, 1.9, low); cam.fov = lerp(62, 38, e); cam.updateProjectionMatrix(); }
    else { hx = this.deathCamFrom.x; hz = this.deathCamFrom.z; hy = this.deathCamFrom.y; lx = tx; lz = tz; ly = gy + 0.3; }
    cam.position.set(hx + Math.sin(t * 40) * 0.01 * (1 - Math.min(1, t)), hy, hz); cam.lookAt(lx, ly, lz);
    if (t > 1.0 && t < 1.1) this.audio.thump(0.7, 45);
    if (t > 1.6) this.ui.fade.style.opacity = Math.min(0.92, (t - 1.6) / 1.6);
    if (t > 3.6 && !this.deathShown) { this.deathShown = true; this.ui.death.hidden = false; this.ui.fade.style.opacity = 0; cam.fov = 62; cam.updateProjectionMatrix(); }
  }
  // ---------------------------------------------------------------- van (Thomas)
  pathAt(s) { const rp = this.world.roadPath; if (!this.cum) { this.cum = [0]; for (let i = 1; i < rp.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(rp[i][0] - rp[i - 1][0], rp[i][1] - rp[i - 1][1])); }
    s = clamp(s, 0, this.cum[this.cum.length - 1]); let i = 1; while (i < this.cum.length - 1 && this.cum[i] < s) i++; const u = (s - this.cum[i - 1]) / (this.cum[i] - this.cum[i - 1] || 1), a = rp[i - 1], b = rp[i]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))]; }
  // ---------------------------------------------------------------- vehicles, keys and things lying around
  keyName(id) { const d = (this.pack.vehicles || []).find(v => v.id === id); return 'Keys: ' + (d ? d.label : id); }
  hasKey(v) { return this.items.includes('Keys: ' + v.label); }
  initVehicles() {
    for (const v of this.vehicles || []) this.scene.remove(v.g); this.vehicles = []; const W = this.world;
    for (const d of this.pack.vehicles || []) { const p = W.places[d.at]; if (!p || !p.size) continue; const fp = p.fp, lx = p.size[0] * 0.36, lz = p.size[1] / 2 + 5.5, x = p.at[0] + lx * fp.c + lz * fp.s, z = p.at[1] - lx * fp.s + lz * fp.c, a = p.a + Math.PI / 2;
      const g = d.kind === 'pickup' ? M.makePickup(d.color) : M.makeCar({ body: d.color }); if (!g.userData.lampMat) g.userData.lampMat = new THREE.MeshBasicMaterial({ color: 0x666650 }); this.scene.add(g);
      const v = { id: d.id, label: d.label, owner: d.owner, x, z, a, v: 0, fuel: 0.8, g, home: { x, z, a }, driver: null }; g.position.set(x, W.heightAt(x, z), z); g.rotation.y = a; this.vehicles.push(v); }
  }
  initDrops() { for (const d of this.drops || []) this.scene.remove(d.g); this.drops = []; }
  telescope() {
    const P = this.player, day = !this.isNight(), pick = a => a[Math.floor(Math.random() * a.length)], W = this.world; this.revealAround(P.x, P.z, 700); this.flags.saw_valley = true;
    const known = [['the town', 'the town and its one road'], ['the colony', 'Colony House on its hill'], ['the bottle tree', 'a tree glittering with hanging bottles'], ['the radio tower', 'the radio tower'], ['the cave', 'a dark mouth in the rock where the trees thin out']];
    const seen = [pick(known), pick(known)].map(k => k[1]).filter((v, i, a) => a.indexOf(v) === i).join(' and ');
    const dayText = ['Through the lens the valley lies open: ' + seen + '. The road is a thin grey thread through endless trees.', 'You turn the brass wheel. ' + seen + '. Nothing moves, except the crows.', 'From up here you can see that the forest has no end. ' + seen + ' are the only things people ever built.'], nightText = ['Dark, and in the dark, small lights where people keep their candles: ' + seen + '. Between the trees, other shapes, standing still.', 'You find the town by its few windows. Around it the forest breathes. Something tall and yellow stands where the road leaves the trees, and when you blink it is gone.', 'The lens shows pale faces turned up towards the lamp. They are smiling.'];
    this.say('narrator', pick(day ? dayText : nightText)); this.tension = Math.min(1, this.tension + (day ? 0 : 0.12)); this.dir.note('act', 'looked through the lighthouse telescope');
  }
  tendPlot(pt) { const S = this.settlement; if (pt.growth >= 100) { const y = 8 + Math.floor(Math.random() * 5); S.food += y; pt.growth = 12; S.paintPlot(pt); this.say('narrator', `You harvest ${y} portions of vegetables. They go to the common stock.`); for (const n of this.npcs) if (n.alive && Math.hypot(n.x - this.player.x, n.z - this.player.z) < 30) n.trust = (n.trust || 0) + 0.3; } else { pt.growth = Math.min(100, pt.growth + 5); S.paintPlot(pt); this.say('system', 'You weed and water the crops.'); } }
  repairPlace(pl) { const i = this.items.indexOf('Planks'); if (i < 0) return; this.items.splice(i, 1); pl.integrity = Math.min(100, (pl.integrity ?? 100) + 25); this.settlement.paintDamage(pl); this.audio.thump(0.4, 120); this.say('narrator', `You nail planks over the damage at ${pl.name.en}. It is ${Math.round(pl.integrity)}% sound now.`); for (const n of this.npcs) if (n.alive && Math.hypot(n.x - this.player.x, n.z - this.player.z) < 40) n.trust = (n.trust || 0) + 0.25; }
  // you can drive any vehicle whose keys you carry; your old car stays where you leave it
  enterVehicle(v) {
    if (v.driver) { this.say('system', 'Somebody is driving it.'); return; } const old = this.car; this.play.carSwitch(old); old.v = 0; this.vehicles = this.vehicles.filter(o => o !== v); this.vehicles.push(old); this.car = v; v.v = 0; v.home = null; this.enterCar(); this.say('system', 'You get into ' + v.label + '.');
  }
  dropItem(name) {
    if (name === 'Talisman') { this.placeTalisman(); return; } const i = this.items.indexOf(name); if (i < 0) return; this.items.splice(i, 1); if ((name === 'Pistol' || name === 'Rifle') && this.weapon === name.toLowerCase()) this.equip('fists', true);
    const P = this.player, x = P.x - Math.sin(P.a) * 0.9, z = P.z - Math.cos(P.a) * 0.9, isKey = name.startsWith('Keys'), g = new THREE.Group(), m = new THREE.Mesh(isKey ? new THREE.BoxGeometry(0.22, 0.05, 0.1) : new THREE.BoxGeometry(0.34, 0.2, 0.34), new THREE.MeshLambertMaterial({ color: isKey ? 0xd8b84a : /pistol|rifle/i.test(name) ? 0x2a2a2e : 0x9a7a4a }));
    m.position.y = isKey ? 0.04 : 0.12; g.add(m); g.position.set(x, this.world.heightAt(x, z), z); this.scene.add(g); this.drops.push({ name, x, z, g, t: this.time, by: 'player' }); this.say('system', 'Dropped ' + name + '.'); this.dir.note('act', 'dropped ' + name);
  }
  pickUpDrop(d) { this.scene.remove(d.g); this.drops = this.drops.filter(o => o !== d); this.items.push(d.name); this.say('system', 'Picked up ' + d.name + '.'); this.dir.note('act', 'picked up ' + d.name); }
  // hand something to the nearest person
  giveItem(name) {
    const P = this.player; let n = null, bd = 4; for (const o of this.npcs) if (o.alive && !o.inVan) { const d = Math.hypot(o.x - P.x, o.z - P.z); if (d < bd) { bd = d; n = o; } } if (!n) { this.say('system', 'Nobody is close enough.'); return; }
    if (n.hostile) { this.npcSpeak(n, 'I do not want anything from you.'); return; } const i = this.items.indexOf(name); if (i < 0) return; this.items.splice(i, 1); (n.items = n.items || []).push(name); n.trust = (n.trust || 0) + 0.5;
    if ((name === 'Pistol' || name === 'Rifle') && this.weapon === name.toLowerCase()) this.equip('fists', true); this.say('system', `You give ${name} to ${n.name}.`); this.npcSpeak(n, name.startsWith('Keys') ? 'Thanks. I will look after these.' : 'Thank you.'); this.dir.note('act', `gave ${name} to ${n.id}`);
  }
  // people give each other things (and the player) too: the game master can order it, and so can the story
  transfer(fromN, name, to) {
    const i = (fromN.items || []).indexOf(name); if (i < 0) return false; fromN.items.splice(i, 1);
    if (to === 'player' || !to) { this.items.push(name); this.say('system', `${fromN.name} gives you ${name}.`); } else { const t = this.npcs.find(n => n.id === to); if (!t) { fromN.items.push(name); return false; } (t.items = t.items || []).push(name); }
    this.dir.note('act', `${fromN.id} gave ${name} to ${to || 'player'}`); return true;
  }
  // the people look after things: a talisman lying around is carried back to a house that lacks one; dropped keys go back to their owner
  npcDuty(n, dt) {
    if (n.drive || n.hostile || n.afraid || this.talking === n || (this.isNight() && !this.world.placeAt(n.x, n.z))) return false; const abs = this.clock.abs, W = this.world; n.dutyT = (n.dutyT || 0) - dt;
    const pull = (x, z) => { const same = n.override && n.override.pos && Math.hypot(n.override.pos[0] - x, n.override.pos[1] - z) < 0.6; if (same) n.override.until = abs + 4; else { n.override = { pos: [x, z], until: abs + 4 }; n.destKey = null; } };
    if (n.carryWard !== undefined && n.carryWard !== null) { // carrying a talisman to its mount
      const t = n.dutyTarget; if (!t) { n.carryWard = null; return false; } pull(t.wx, t.wz);
      if (Math.hypot(t.wx - n.x, t.wz - n.z) < 1.6) { const pl = W.places[t.place]; if (t.taken) { t.hp = n.carryWard; t.taken = false; t.mesh.visible = true; t.stone.visible = true; if (pl.barrier) pl.barrier.off = t.hp <= 0; this.say('narrator', `${n.name} hangs the talisman back on its mount at ${pl.name.en}.`); this.dir.note('act', `${n.id} reattached the talisman at ${t.place}`); } else { t.hp = Math.min(100, Math.max(t.hp, n.carryWard)); } n.carryWard = null; n.dutyTarget = null; n.override = null; n.destKey = null; if (n.dutyT < 0.5) n.dutyT = 4; }
      return true;
    }
    if (n.errand) { const o = n.errand.to === 'player' ? { x: this.player.x, z: this.player.z, id: 'player' } : this.npcs.find(q => q.id === n.errand.to && q.alive); if (!o) { n.errand = null; return false; } pull(o.x, o.z); if (Math.hypot(o.x - n.x, o.z - n.z) < 2.4) { const e = n.errand; n.errand = null; n.override = null; n.destKey = null; this.transfer(n, e.item, e.to); this.npcSpeak(n, e.to === 'player' ? 'You dropped these. Here.' : 'These are yours, I think.'); } return true; }
    if (n.dutyT > 0) return false; n.dutyT = 1.2;
    for (const w of this.wards) { if (w.hp <= 0 || (w.claim && w.claim !== n && this.npcs.includes(w.claim) && w.claim.alive)) continue; if (Math.hypot(w.x - n.x, w.z - n.z) > 70) continue; w.claim = n; pull(w.x, w.z);
      if (Math.hypot(w.x - n.x, w.z - n.z) < 1.6) { this.scene.remove(w.g); this.wards = this.wards.filter(o => o !== w); n.carryWard = w.hp; const open = W.talismans.filter(t => t.taken && W.places[t.place].protected).sort((a, b) => (b.place === n.cast.home) - (a.place === n.cast.home) || Math.hypot(a.wx - n.x, a.wz - n.z) - Math.hypot(b.wx - n.x, b.wz - n.z)); const home = W.places[n.cast.home];
        n.dutyTarget = open[0] || (home && home.talisman ? home.talisman : null); this.npcSpeak(n, open[0] ? 'Somebody left this lying around. It belongs on a house. I will put it back.' : 'I will keep this safe.'); }
      return true; }
    for (const d of this.drops) { if (Math.hypot(d.x - n.x, d.z - n.z) > 16 || this.time - d.t < 4) continue; const isKey = d.name.startsWith('Keys'), v = (this.vehicles.concat([this.car])).find(c => 'Keys: ' + c.label === d.name), owner = v && v.owner; if (!isKey && Math.random() > 0.02) continue;
      pull(d.x, d.z); if (Math.hypot(d.x - n.x, d.z - n.z) < 1.3) { this.scene.remove(d.g); this.drops = this.drops.filter(o => o !== d); (n.items = n.items || []).push(d.name); if (isKey && owner && owner !== n.id && (owner === 'player' || this.npcs.some(q => q.id === owner && q.alive))) { n.errand = { item: d.name, to: owner }; this.npcSpeak(n, owner === 'player' ? 'Keys. Those must be yours.' : 'These belong to someone. I will bring them back.'); } n.override = null; n.destKey = null; }
      return true; }
    return false;
  }
  // villagers run from the creatures: to the nearest house with a working talisman, or straight away from the creature
  npcFlee(n) {
    if (n.drive || n.inVan || n.hostile) return; const W = this.world, here = W.placeAt(n.x, n.z); if (here && here.protected && here.barrier && !here.barrier.off) return;
    const cr = this.nearestCreature(n.x, n.z, 30); if (!cr || cr.down > 0 || cr.sleeping || cr.ug) return; const abs = this.clock.abs; let best = null, bd = 1e9;
    for (const id in W.places) { const p = W.places[id]; if (!p.size || !p.protected || !p.talisman || p.talisman.taken || p.talisman.hp <= 15) continue; const d = Math.hypot(p.doorOut[0] - n.x, p.doorOut[1] - n.z); if (d < bd) { bd = d; best = p; } }
    if (best && bd < 110) n.override = { place: best.id, until: abs + 4 }; else { const dx = n.x - cr.x, dz = n.z - cr.z, L = Math.hypot(dx, dz) || 1; n.override = { pos: [n.x + dx / L * 45, n.z + dz / L * 45], until: abs + 3 }; }
    n.fleeUntil = abs + 3; if (!(n.say > 0) && Math.hypot(cr.x - n.x, cr.z - n.z) < 20 && Math.random() < 0.03) this.npcSpeak(n, ['Run!', 'Get inside!', 'They are coming!'][Math.floor(Math.random() * 3)]);
  }
  // people with the keys drive between faraway places in the daytime; you see them go
  npcDriveStart(n, tg) {
    if (n.drive || this.isNight() || n.hostile || !tg.place || tg.place === 'patrol') return false; const p = this.world.places[tg.place]; if (!p || !p.doorOut || this.clock.min > this.pack.clock.sunset - 50) return false; if (Math.hypot(p.doorOut[0] - n.x, p.doorOut[1] - n.z) < 110) return false;
    const v = (this.vehicles || []).find(c => !c.driver && (n.items || []).includes('Keys: ' + c.label) && Math.hypot(c.x - n.x, c.z - n.z) < 90); if (!v) return false; n.drive = { v, dest: [p.doorOut[0], p.doorOut[1]], phase: 'walk' }; v.driver = n; return true;
  }
  npcDriveStep(n, dt) {
    const D = n.drive, v = D.v, W = this.world; if (!v || !n.alive) { n.drive = null; return false; }
    if (D.phase === 'walk') { const dx = v.x - n.x, dz = v.z - n.z, d = Math.hypot(dx, dz); if (d < 2.6) { if (!this.play.beforeDrive(n, D, dt)) return true; D.phase = 'drive'; n.h.group.visible = false; D.route = this.driveRoute(v, D.dest); D.ri = 0; return true; }
      n.a += angDiff(n.a, Math.atan2(-dx, -dz)) * Math.min(1, dt * 7); const r = W.collide(n.x - Math.sin(n.a) * 2.2 * dt, n.z - Math.cos(n.a) * 2.2 * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; n.speed = 2.2; n.h.pose(n.t, 2.2); this.placeNpc(n); return true; }
    if (D.phase === 'drive') return this.play.driveStep(n, D, dt);   // lane following, braking for people and creatures, honking, pickups (engine/play.js)
    if (D.phase === 'exit') { v.v = 0; this.play.afterDrive(n, D); const c = Math.cos(v.a), sn = Math.sin(v.a); n.x = v.x - c * 2.2; n.z = v.z + sn * 2.2; n.h.group.visible = true; n.wp = []; n.destKey = null; n.drive = null; v.driver = null; v.home = null; this.placeNpc(n); return false; }
    return false;
  }
  driveRoute(v, dest) {
    const W = this.world, main = W.streets[0], pts = main.pts.slice(0, main.join), ni = (arr, x, z) => { let k = 0, bd = 1e9; arr.forEach((q, i) => { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; k = i; } }); return k; };
    const route = [[v.x, v.z]]; let track = null, tk = 0, td = 1e9; for (const st of W.streets) { if (st.main) continue; const k = ni(st.pts, dest[0], dest[1]), d = Math.hypot(st.pts[k][0] - dest[0], st.pts[k][1] - dest[1]); if (d < td) { td = d; track = st; tk = k; } }
    const useTrack = track && td < 40, endMain = useTrack ? ni(pts, track.pts[0][0], track.pts[0][1]) : ni(pts, dest[0], dest[1]), i0 = ni(pts, v.x, v.z), step = endMain >= i0 ? 1 : -1; for (let i = i0; i !== endMain + step; i += step) if ((i - i0) % 2 === 0 || i === endMain) route.push(pts[i]);
    if (useTrack) for (let i = 0; i <= tk; i += 2) route.push(track.pts[i]); route.push(dest); return route;
  }
  // the road the opening vehicle drives: the arrival road, continued along the village road to the sheriff's station
  leadAt(s) {
    if (!this._lead) { const W = this.world, rp = W.roadPath, main = W.streets[0], sh = W.places.sheriff; let k = 1, bd = 1e9; for (let i = 0; i < main.join; i++) { const d = Math.hypot(main.pts[i][0] - sh.doorOut[0], main.pts[i][1] - sh.doorOut[1]); if (d < bd) { bd = d; k = i; } }
      const pts = rp.concat(main.pts.slice(1, k + 1)), cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this._lead = { pts, cum }; }
    const { pts, cum } = this._lead; s = clamp(s, 0, cum[cum.length - 1]); let i = 1; while (i < cum.length - 1 && cum[i] < s) i++; const u = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), a = pts[i - 1], b = pts[i];
    return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), Math.atan2(-(b[0] - a[0]), -(b[1] - a[1]))];
  }
  // The opening is rolled by the story engine (who arrives, how, with whom). This runs that scenario on the arrival road.
  stepVan(dt) {
    const S = this.story, sc = S.scenario, A = this.arr; if (!sc || !A || A.stage === 'done') return; const car = this.car, rp = this.world.roadPath, tree = this.pack.road.fallenTree.at; if (!this.cum) this.pathAt(0);
    if (A.stage === 'wait') {
      A.t += dt; if (A.delay === undefined) A.delay = sc.delay[0] + S.r() * (sc.delay[1] - sc.delay[0]);
      if (!sc.people.length) { if (A.t > 8) { this.say('narrator', sc.intro); this.flags.vanDone = true; A.stage = 'done'; } return; }
      const pr = polyDist(rp, car.x, car.z), stopped = Math.abs(car.v) < 0.5 && Math.hypot(car.x - tree[0], car.z - tree[1]) < 90;
      if ((stopped && A.t > 6) || A.t > A.delay + 40) {
        this.say('narrator', sc.intro); A.t = 0;
        if (sc.vehicle === 'none') { this.spawnScenarioPeople(null, pr.t); A.stage = 'people'; }
        else { const color = S.pick(POOLS.vehicleColors), g = sc.vehicle === 'car' ? M.makeCar({ body: color }) : sc.vehicle === 'pickup' ? M.makePickup(S.pick([0x3a5a3a, 0x5a3a2a, 0x3a4a5a])) : M.makeVan(); this.scene.add(g); this.van = { g, s: pr.t + 300, v: 0, state: 'approach' }; A.stage = 'vehicle'; }
      }
      return;
    }
    const v = this.van; const pr = polyDist(rp, this.inCar ? car.x : this.player.x, this.inCar ? car.z : this.player.z);
    if (v) {
      if (v.state === 'approach') { const gap = v.s - pr.t; v.v = gap > 70 ? 15 : Math.max(0, (gap - 28) * 1.2); v.s -= v.v * dt; if (gap < 29) { v.state = 'parked'; this.spawnScenarioPeople(v); A.stage = 'people'; } }
      if (v.state === 'parked' && !v.obb) v.obb = this.world.addObb(v.x, v.z, 1.1, 2.7, v.g.rotation.y);
      if (v.state === 'parked' && S.follow) { A.parkT = (A.parkT || 0) + dt; const moved = Math.hypot(this.player.x - (A.ox ?? this.player.x), this.player.z - (A.oz ?? this.player.z)) > 40; if (A.parkT > 26 || moved || this.flags.turned) this.vanDepart(); }
      if (v.state === 'turning') { v.turnT += dt; const u = clamp(v.turnT / 3.6, 0, 1), e = u * u * (3 - 2 * u); v.lat = lerp(1.9, -1.9, e); v.yawOff = lerp(Math.PI, 2 * Math.PI, e); v.v = 2.5 * Math.sin(u * Math.PI); if (u >= 1) { v.state = 'lead'; v.v = 0; v.leadT = 0; } }
      if (v.state === 'lead') { // drive to town; keep ahead of the player, wait for them when they fall far behind
        const lp = this._lead, endS = lp.cum[lp.cum.length - 1], pt = polyDist(lp.pts, this.inCar ? car.x : this.player.x, this.inCar ? car.z : this.player.z).t; v.leadT += dt; const behind = v.s - pt, want = (behind > 110 && v.leadT < 70) ? 0 : behind > 70 ? 6 : 13;
        v.v += clamp(want - v.v, -9 * dt, 4 * dt); v.s = Math.min(endS, v.s + v.v * dt); if (v.s >= endS - 0.5) this.vanArrive();
      }
      if (v.state === 'approach' || v.state === 'parked' || v.state === 'turning' || v.state === 'lead' || v.state === 'arrived') { const [x, z, a] = this.leadAt(v.s), lat = v.lat ?? 1.9, ox = Math.cos(a) * lat, oz = -Math.sin(a) * lat; v.g.position.set(x + ox, this.world.heightAt(x, z), z + oz); v.g.rotation.y = a + (v.yawOff ?? Math.PI); v.x = x + ox; v.z = z + oz; }
      if (v.g.userData.wheels) { if (v.state === 'parked') for (const w of v.g.userData.wheels) w.rotation.x = 0; else for (const w of v.g.userData.wheels) w.rotation.x += v.v * dt * 2.4; }
    }
    if (A.stage === 'people') { const leading = v && (v.state === 'turning' || v.state === 'lead'); const far = Math.hypot(this.player.x - (A.ox ?? this.player.x), this.player.z - (A.oz ?? this.player.z)) > 160 && Math.hypot(car.x, car.z) < 220; if (!leading && (far || this.flags.arrivedTown)) this.resolveArrival(); if (leading && (v.leadT || 0) > 400) this.vanArrive(); }
  }
  vanDepart() {
    const v = this.van, S = this.story; if (!v || v.state !== 'parked') return; v.state = 'turning'; v.turnT = 0; if (v.obb) v.obb.off = true;
    for (const n of S.peopleNpcs()) if (n.alive) { n.inVan = true; n.override = null; n.wp = []; n.h.group.visible = false; }
    this.say('narrator', this.lang === 'nl' ? 'De wagen keert om en rijdt naar het dorp. Volg hem.' : 'The truck turns around and heads for town. Follow it.'); this.dir.note('story', 'the opening people board their vehicle and drive to town; follow them');
  }
  vanArrive() {
    const v = this.van, S = this.story, sh = this.world.places.sheriff; if (!v || v.state === 'arrived' || v.state === 'town') return; v.state = 'arrived'; v.v = 0; v.obb = this.world.addObb(v.x, v.z, 1.1, 2.7, v.g.rotation.y); let i = 0;
    for (const n of S.peopleNpcs()) if (n.alive) { n.inVan = false; n.inScenario = false; n.override = null; n.destKey = null; n.wp = []; n.h.group.visible = true; n.x = v.x + Math.cos(v.g.rotation.y) * (2.6 + i * 1.0); n.z = v.z - Math.sin(v.g.rotation.y) * (2.6 + i * 1.0); n.x += 0; this.placeNpc(n); i++; }
    this.flags.followed_to_town = true; this.arr.stage = 'done'; this.dir.note('story', 'the opening vehicle arrived at the sheriff station');
  }
  spawnScenarioPeople(v, roadS) {
    const S = this.story, px = this.inCar ? this.car.x : this.player.x, pz = this.inCar ? this.car.z : this.player.z; let i = 0; this.flags.vanDone = true;
    for (const p of S.people) {
      let x, z; if (v) { const k = Math.cos(v.g.rotation.y), l = Math.sin(v.g.rotation.y); x = v.x - k * (2.2 + i * 0.9); z = v.z + l * (2.2 + i * 0.9); } else { const s = this.pathAt(Math.max(5, (roadS || 0) - 55 - i * 3)); x = s[0]; z = s[1]; }
      const n = this.makeNpc(p.entry, x, z); n.destKey = 'x'; n.inScenario = true; if (p.entry.hurt) n.hp = 60; const dx = px - n.x, dz = pz - n.z, d = Math.hypot(dx, dz) || 1; n.override = { pos: [px - dx / d * (2.6 + i * 1.1), pz - dz / d * (2.6 + i * 1.1) + (i % 2 ? 0.8 : -0.8)], until: 1e9 }; this.placeNpc(n); this.arr.ox = x; this.arr.oz = z; i++;
    }
  }
  // you drove off (or reached town): do the people follow, or are they left on the road? Left behind means consequences later.
  resolveArrival() {
    const S = this.story, A = this.arr, d = this.world.places.diner, people = S.peopleNpcs().filter(n => n.alive); A.stage = 'done';
    if (S.follow) {
      if (this.van) { const v = this.van; v.state = 'town'; if (v.obb) v.obb.off = true; v.g.position.set(d.at[0] + 14, this.world.heightAt(d.at[0] + 14, 6), 6.5); v.g.rotation.y = Math.PI / 2; v.obb = this.world.addObb(d.at[0] + 14, 6.5, 1.1, 2.7, Math.PI / 2); }
      people.forEach((n, i) => { n.override = null; n.inScenario = false; n.x = d.at[0] + 11 + i * 1.2; n.z = 4 + i; n.destKey = null; this.placeNpc(n); }); this.flags.followed_to_town = true; this.dir.note('story', 'opening people followed to town');
    } else if (people.length) {
      this.flags.stayed_on_road = true; this.flags.vanLeft = true; S.timers.push({ at: this.clock.abs + 40 + S.r() * 60, event: S.r() < 0.62 ? 'stragglers_arrive' : 'stragglers_lost' }); this.dir.note('story', 'left ' + people.map(n => n.name).join(', ') + ' on the road');
    }
  }
  // dawn: ask the game master to review the run and add up to 3 new events/threads to the library
  async storyPlan() { if (this.dir.online === false && this.time - (this.dir.lastFail || 0) < 90) return; const r = await this.dir.ask('plan', 'dawn'); if (!r) { this.dir.lastFail = this.time; return; } if (r.library_add) { const n = this.story.addEvents(r.library_add); if (n) this.dir.note('story', `game master added ${n} events to the library`); } this.dir.apply(r); }
  // ---------------------------------------------------------------- vehicle + player motion
  stepCar(dt) {
    if (this.pax) return;   // somebody else is driving: the NPC drive step moves the vehicle
    const c = this.car, k = this.keys, W = this.world; if (c.fuel <= 0) { c.v *= 1 - Math.min(1, dt * 1.5); }
    const thr = c.broken ? 0 : (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), steer = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
    // the longer you keep the pedal down at speed, the more the car has: after about 8 seconds it reaches roughly 160 km/h
    this.carBoost = this.carBoost || 0; if (this.inCar && c.fuel > 0 && thr > 0 && c.v > 14 && !k.Space) this.carBoost = Math.min(1, this.carBoost + dt / 7.5); else this.carBoost = Math.max(0, this.carBoost - dt * (thr < 0 || k.Space ? 0.8 : 0.22)); const boost = this.carBoost;
    if (this.inCar && c.fuel > 0) { if (thr > 0) c.v += (c.v < 0 ? 16 : 8.5 + 6 * boost) * dt; else if (thr < 0) c.v -= (c.v > 0 ? 16 : 5) * dt; }
    if (this.inCar && !this.play.handbrake(c, steer, dt) && k.Space) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 24 * dt);
    c.v *= 1 - (0.28 - 0.2 * boost) * dt; if (!thr) c.v -= Math.sign(c.v) * Math.min(Math.abs(c.v), 2.2 * dt); c.v = clamp(c.v, -6, 21 + 25 * boost);
    if (this.inCar) c.a += steer * 1.45 * (1 + 0.9 * (c.drift || 0)) * dt * clamp(c.v / 6, -1, 1) / (1 + Math.max(0, Math.abs(c.v) - 15) / 16);   // fast cars turn more gently
    const fx = -Math.sin(c.a), fz = -Math.cos(c.a); let nx = c.x + fx * c.v * dt, nz = c.z + fz * c.v * dt, hit = false;
    for (const off of [1.35, -1.35, 0]) { const r = W.collide(nx + fx * off, nz + fz * off, 1.0); if (r[2]) { hit = true; nx += r[0] - (nx + fx * off); nz += r[1] - (nz + fz * off); } }
    // people are solid for the car too (NPCs, the girl, creatures): you cannot drive through them
    for (const o of this.extra) for (const off of [1.5, 0, -1.5]) { const ox = nx + fx * off, oz = nz + fz * off, dx = ox - o.x, dz = oz - o.z, d = Math.hypot(dx, dz); if (d < 1.5) { const k = d > 1e-4 ? 1.5 / d : 0; nx += (o.x + (d > 1e-4 ? dx * k : 1.5)) - ox; nz += (o.z + (d > 1e-4 ? dz * k : 0)) - oz; hit = true; } }
    for (const o of [...this.npcs.filter(n => n.alive && !n.ride), ...this.creatures]) {
      if (o.ramCd > 0) o.ramCd -= dt; if (o.down > 0) continue;
      for (const off of [1.5, 0, -1.5]) { const ox = nx + fx * off, oz = nz + fz * off, dx = ox - o.x, dz = oz - o.z, d = Math.hypot(dx, dz);
        if (d < 1.5) { const sp = Math.abs(c.v);
          if (sp > 2.5) { if (!(o.ramCd > 0)) { o.ramCd = 0.7; o.x += fx * Math.sign(c.v) * 1.6; o.z += fz * Math.sign(c.v) * 1.6; if (o.id === 'creature') this.hitCreature(o, sp * 4.5, 2.2, true); else this.hitNpc(o, sp * 7, 'car'); c.v *= 0.75; this.audio.crash(); } break; }
          const k = d > 1e-4 ? 1.5 / d : 0; nx += (o.x + (d > 1e-4 ? dx * k : 1.5)) - ox; nz += (o.z + (d > 1e-4 ? dz * k : 0)) - oz; hit = true; } } }
    const vv = this.van && this.van.g && this.van.state !== 'town' && this.van.g.visible !== false && this.van.x !== undefined ? { x: this.van.x, z: this.van.z, a: this.van.g.rotation.y } : null;   // the arriving van / pickup is solid too
    for (const o of vv ? [...this.vehicles, vv] : this.vehicles) { for (const off of [1.5, 0, -1.5]) { const ox = nx + fx * off, oz = nz + fz * off; for (const so of [1.5, 0, -1.5]) { const qx = o.x - Math.sin(o.a) * so, qz = o.z - Math.cos(o.a) * so, dx = ox - qx, dz = oz - qz, d = Math.hypot(dx, dz); if (d < 2.1) { const k = d > 1e-4 ? 2.1 / d : 0; nx += (qx + (d > 1e-4 ? dx * k : 2.1)) - ox; nz += (qz + (d > 1e-4 ? dz * k : 0)) - oz; hit = true; } } } }
    if (hit && Math.abs(c.v) > 3) { this.audio.crash(); this.play.crash(c, Math.abs(c.v)); } if (hit) { c.v *= 0.35; this.carBoost = 0; } c.x = nx; c.z = nz; if (this.inCar && Math.abs(c.v) > 0.5) c.fuel = Math.max(0, c.fuel - Math.abs(c.v) * dt * 0.000011);
    const y = W.heightAt(c.x, c.z), yf = W.heightAt(c.x + fx * 1.4, c.z + fz * 1.4), yb = W.heightAt(c.x - fx * 1.4, c.z - fz * 1.4); c.g.position.set(c.x, y, c.z); c.g.rotation.order = 'YXZ'; c.g.rotation.y = c.a; c.g.rotation.x = Math.atan2(yf - yb, 2.8);
    for (const w of c.g.userData.wheels) w.rotation.x -= c.v * dt * 2.6;
  }
  stepPlayer(dt) {
    const p = this.player, k = this.keys, W = this.world; p.h.group.visible = !this.inCar; if (this.inCar) { p.x = this.car.x; p.z = this.car.z; p.speed = this.car.v; return; }
    const fw = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0), rt = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    if (this.talking || this.sleeping || this.dead) { p.speed = 0; return; }
    const cy = this.camYaw, fx = -Math.sin(cy), fz = -Math.cos(cy), rx = Math.cos(cy), rz = -Math.sin(cy); let mx = fx * fw + rx * rt, mz = fz * fw + rz * rt; const L = Math.hypot(mx, mz);
    let sp = 0; if (L > 0.01) { mx /= L; mz /= L; sp = k.ShiftLeft ? 2.2 : 4.4; if (k.ControlLeft) sp = 5.6; if (k.KeyC) sp = 2.0; if (W.heightAt(p.x, p.z) < -0.6 && !(W.bridgeY && W.bridgeY(p.x, p.z) > -1e8)) sp *= 0.55; const ta = Math.atan2(-mx, -mz); p.a += angDiff(p.a, ta) * Math.min(1, dt * 12); let r = W.collide(p.x + mx * sp * dt, p.z + mz * sp * dt, 0.38); for (const o of [...this.npcs.filter(n => n.alive && !n.ride), ...this.extra]) { const dx = r[0] - o.x, dz = r[1] - o.z, d = Math.hypot(dx, dz); if (d < 0.8 && d > 1e-4) { r[0] = o.x + dx / d * 0.8; r[1] = o.z + dz / d * 0.8; } } { const q = this.pushOutOfCar(r[0], r[1], 0.38); r[0] = q[0]; r[1] = q[1]; } if (W.heightAt(r[0], r[1]) < -2.4 && !(W.bridgeY && W.bridgeY(r[0], r[1]) > -1e8)) { r[0] = p.x; r[1] = p.z; if (!(this.waterMsg > 0)) { this.waterMsg = 8; this.say('narrator', 'The water is too deep and far too cold.'); } } p.x = r[0]; p.z = r[1]; }
    p.speed = sp; this.stepT = (this.stepT || 0) - dt; if (this.stepT <= 0 && sp > 5) { this.stepT = 0.6; this.makeNoise(p.x, p.z, 16); } if (this.keys.KeyC) sp = Math.min(sp, 2.2); p.t += dt * (sp > 0 ? 1 : 0); p.h.pose(p.t, sp); if (this.weapon && this.weapon !== 'fists') { p.h.parts.armR.rotation.x = -1.45 + (this.recoil > 0 ? this.recoil * 1.2 : 0); if (this.recoil > 0) this.recoil -= dt; } else if (this.punchT > 0) { this.punchT -= dt; p.h.parts.armR.rotation.x = -Math.sin((1 - this.punchT / 0.28) * Math.PI) * 1.9; }
    if (this.kickT > 0) { this.kickT -= dt; p.h.parts.legR.rotation.x = -Math.sin((1 - this.kickT / 0.35) * Math.PI) * 1.5; } if (p.h.syncPlayer) p.h.syncPlayer(this); this.verticalStep(dt); p.h.group.position.set(p.x, p.y, p.z); p.h.group.rotation.y = p.a;
    if (this.prayAt > 0 || k.KeyR) { const t = this.nearTalisman(); if (t) { t.hp = Math.min(100, t.hp + 7 * dt); if (this.world.places[t.place].barrier) this.world.places[t.place].barrier.off = false; } else if (this.carried) this.carried.hp = Math.min(100, this.carried.hp + 5 * dt); this.prayAt = Math.max(0, this.prayAt - dt); }
  }
  loopCheck() {
    if (this.underground || (this.player.x > 39000)) { this.edge = 0; return; }   // the caves are far off the map grid: never treat them as the edge of the world
    const px = this.inCar ? this.car.x : this.player.x, pz = this.inCar ? this.car.z : this.player.z, d = Math.hypot(px, pz), road = this.pack.road, near = polyDist(this.world.roadPath, px, pz);
    // the road loop: the land before the seam is an exact copy of the land after it, so moving everything LP.P back changes nothing on screen
    { const LP = this.world.loop; if (pz > LP.zb && !this.looping && !this.underground) { const P = LP.P; if (this.inCar) { this.car.z -= P; this.player.z = this.car.z; } else { this.player.z -= P; } this.player.lz = this.player.z; for (const c of this.creatures) if (c.z > LP.zc) c.z -= P; for (const n of this.npcs) if (n.z > LP.zc) n.z -= P; for (const e of this.extra) if (e.z > LP.zc) e.z -= P; for (const w of this.wards) if (w.z > LP.zc) w.z -= P; this.flags.looped = true; this.dir.note('loop', 'the road looped back to the arrival road'); this.world.updateForest(this.camera.position.x, this.camera.position.z - P); this.updateCamera(0); this.world.updateForest(this.camera.position.x, this.camera.position.z); return; } }
    const seamZone = pz > 2500 && Math.abs(px) < 900;
    this.edge = seamZone ? 0 : smoothstep(4300, 5200, d); if (!seamZone && d > 4350 && !this.flags.edgeWarn) { this.flags.edgeWarn = true; this.say('narrator', this.t('edgeWarn')); } if (d < 4000) this.flags.edgeWarn = false;
    if (d > 5200 && !this.looping && !seamZone) {
      this.looping = true; this.fadeColor = '#b9c2be'; this.ui.fade.style.background = this.fadeColor; this.ui.fade.style.transition = 'opacity 1.8s'; this.ui.fade.style.opacity = 1;
      setTimeout(() => { const fromCar = this.inCar; const [x, z] = this.pathAt(this.cum[this.cum.length - 1] - 260); if (fromCar) { this.car.x = x; this.car.z = z; this.car.a = Math.PI; this.car.v = 8; } else { this.player.x = x + 3; this.player.z = z; } this.clock.min += fromCar ? 20 : 90; this.clock.abs += fromCar ? 20 : 90; this.say('narrator', fromCar ? this.t('edgeCar') : this.t('edgeFoot')); this.flags.looped = true; this.world.updateForest(x, z); this.edge = 0; this.ui.fade.style.opacity = 0; setTimeout(() => { this.looping = false; this.fadeColor = null; }, 1900); }, 2000);
    }
  }
  // ---------------------------------------------------------------- lighting
  updateLight(dt) {
    const c = this.pack.clock, m = this.clock.min; let f = smoothstep(c.sunrise - 45, c.sunrise + 50, m) * (1 - smoothstep(c.sunset - 35, c.sunset + 45, m)); const dusk = Math.max(0, 1 - Math.abs(m - c.sunset) / 55) + Math.max(0, 1 - Math.abs(m - c.sunrise) / 55); f *= 1 - 0.3 * this.rain; if (this.underground) f = 0; this.f = f;
    const ang = clamp((m - c.sunrise) / (c.sunset - c.sunrise), 0, 1) * Math.PI, dir = new THREE.Vector3(Math.cos(ang), Math.sin(ang) * 0.9 + 0.12, 0.35).normalize();
    const px = this.player.x, pz = this.player.z; this.sun.position.set(px + dir.x * 120, dir.y * 120, pz + dir.z * 120); this.sun.target.position.set(px, 0, pz); this.sun.intensity = 2.6 * f; this.sun.color.setRGB(1, 0.9 - dusk * 0.36, 0.75 - dusk * 0.48);
    this.moon.position.set(px - 60, 120, pz + 80); this.moon.intensity = 1.5 * (1 - f); this.hemi.intensity = 0.55 + 0.7 * f; this.hemi.color.setRGB(lerp(0.2, 0.62, f), lerp(0.26, 0.7, f), lerp(0.4, 0.75, f)); this.hemi.groundColor.setRGB(0.08 + f * 0.1, 0.1 + f * 0.1, 0.07 + f * 0.05);
    const dayC = new THREE.Color(0x92a29f), duskC = new THREE.Color(0xb7805a), nightC = new THREE.Color(0x070b13); const sky = nightC.clone().lerp(dayC, f).lerp(duskC, clamp(dusk * 0.9, 0, 0.75) * (1 - Math.abs(f - 0.5) * 0.6));
    this.scene.fog.color.copy(sky); this.scene.background.copy(sky); this.scene.fog.density = lerp(0.0122, 0.0068, f) * (this.blackoutT > 0 ? 1.5 : 1) * (this.weather.type === 'fog' ? 2.3 : 1) * (1 + this.rain * 0.5) * (1 + 7 * (this.edge || 0)); if (this.edge > 0) { this.scene.fog.color.lerp(new THREE.Color(0xb9c2be), this.edge * 0.8); this.scene.background.copy(this.scene.fog.color); } if (this.thunder > 0) this.hemi.intensity += 2.2 * (this.thunder / 0.3);
    this.stars.material.opacity = clamp(1 - f * 1.4, 0, 1); this.stars.position.copy(this.camera.position);
    if (this.underground) { this.scene.fog.color.set(0x030405); this.scene.background.set(0x030405); this.scene.fog.density = 0.028; this.hemi.intensity = 0.9; this.hemi.color.setRGB(0.55, 0.5, 0.45); this.hemi.groundColor.setRGB(0.3, 0.26, 0.22); this.sun.intensity = 0; this.moon.intensity = 0; this.stars.material.opacity = 0; }
    const dark = f < 0.55 || this.inside; const on = this.torchOn && !this.inCar && (f < 0.7); { const pa = this.player.a, pp = this.player; this.torch.position.set(pp.x - Math.sin(pa) * 0.4, (pp.y || 0) + 1.5, pp.z - Math.cos(pa) * 0.4); this.torch.target.position.set(pp.x - Math.sin(pa) * 12, (pp.y || 0) + 0.2, pp.z - Math.cos(pa) * 12); }
    this.torch.intensity = on ? lerp(380, 150, f) * (this.underground ? 2 : 1) * (this.torchBoost > this.time ? 1.5 : 1) * (this.blackoutT > 0 ? 0.4 + 0.6 * Math.random() : 1) : 0;
    this.headL.intensity = this.inCar && f < 0.75 ? 700 : 0; const c0 = this.car; this.headL.position.set(c0.x - Math.sin(c0.a) * 2, 1.0, c0.z - Math.cos(c0.a) * 2); this.headL.target.position.set(c0.x - Math.sin(c0.a) * 20, 0.2, c0.z - Math.cos(c0.a) * 20);
    if (this.car.g.userData.lampMat) this.car.g.userData.lampMat.color.setHex(this.inCar && f < 0.75 ? 0xfff2b0 : 0x666650);
    // windows + porch + interior lights
    this.winT = (this.winT || 0) - dt; if (this.winT <= 0) { this.winT = 0.4; const night = 1 - f, off = this.blackoutT > 0;
      for (const w of this.world.windows) { if (w.place.hash === undefined) w.place.hash = ['sheriff', 'diner', 'colony', 'matthews'].includes(w.place.id) || Math.abs(Math.sin(w.place.at[0] * 12.9898 + w.place.at[1] * 78.233)) > 0.35; const lit = !off && night > 0.3 && w.place.hash; w.mat.color.setHex(lit ? 0xffd78a : 0x1a2128); }
      for (const l of this.world.lights) l.bulb.visible = !off && night > 0.3;
      const cand = Object.values(this.world.places).filter(p => p.size && night > 0.3 && !off && (p.hash)).map(p => ({ p, d: Math.hypot(p.at[0] - px, p.at[1] - pz) })).sort((a, b) => a.d - b.d).slice(0, 4);
      if (this.underground) { const tt = this.world.tunnels.torches.map(t => ({ t, d: Math.hypot(t.x - px, t.z - pz) })).sort((a, b) => a.d - b.d); this.pl.forEach((l, i) => { const e = tt[i]; if (e && e.d < 26) { l.position.set(e.t.x, 2.3, e.t.z); l.intensity = 90; } else l.intensity = 0; }); } else this.pl.forEach((l, i) => { const e = cand[i]; if (e && e.d < 70) { l.position.set(e.p.at[0], (e.p.y || 0) + 2.4, e.p.at[1]); l.intensity = 22 * night; } else l.intensity = 0; });
      for (const t of this.world.talismans) { const hp = t.hp; t.mesh.material.color.setHex(hp <= 0 ? 0x1a1a1a : hp > 60 ? 0x66d6ff : hp > 30 ? 0xffa040 : 0xff3a2a); }
      for (const p of this.world.roofs) { const inn = this.player.x !== undefined && p.inside(this.player.x, this.player.z, 0.5) && !this.inCar; p.roof.visible = !inn; if (p.levelGroups) { const PL = inn ? (this.player.level || 0) : 99; p.levelGroups.forEach((lg, k) => { if (lg) lg.visible = k <= PL; }); } }
      const lh = this.world.places.lighthouse; if (lh && lh.lampMesh) lh.lampMesh.visible = night > 0.3; else if (lh && lh.obj) lh.obj.userData.lamp.visible = night > 0.3; const rt = this.world.places.radiotower; if (rt && rt.obj) rt.obj.userData.lamp.visible = Math.sin(this.time * 3) > 0; }
  }
  // ---------------------------------------------------------------- main loop
  renderLoop() { let last = performance.now(); const fr = now => { requestAnimationFrame(fr); const dt = Math.min(0.05, (now - last) / 1000); last = now; this.t_ = (this.t_ || 0) + dt; if (this.state === 'play' || this.state === 'dead') this.update(dt); else this.titleCam(dt); this.fx.render(dt); }; requestAnimationFrame(fr); }
  titleCam(dt) { this.time = (this.time || 0) + dt; if (!this.titleSet) { this.titleSet = true; this.clock.min = 1050; this.f = 0.4; this.initEntitiesLite(); } this.camera.position.set(Math.cos(this.time * 0.05) * 60, 30, -190 + Math.sin(this.time * 0.05) * 30); this.camera.lookAt(0, 4, -40); this.world.updateForest(0, -100, 380); this.updateLight(dt); }
  initEntitiesLite() { this.player = { x: 0, z: -100, y: 0, a: 0, hp: 100, h: M.makeHuman({}), t: 0, speed: 0 }; this.scene.add(this.player.h.group); this.car = { x: 0, z: -110, a: 0, v: 0, fuel: 1, g: M.makeCar() }; this.scene.add(this.car.g); this.car.g.position.set(0, this.world.heightAt(0, -110), -110); }
  update(dt) {
    peopleFrame(this.camera.position);
    this.underground = inUG(this.player.x, this.player.z); this.trackRoom();
    this.time += dt; const dead = this.state === 'dead'; const rdt = dt; if (dead) dt *= 0.3;
    // clock
    if (!this.talking && !dead) { const mult = this.timeMult * (this.inside ? 1 : 1); this.clock.min += dt / this.pack.clock.secPerMin * mult; this.clock.abs += dt / this.pack.clock.secPerMin * mult; if (this.clock.min >= 1440) { this.clock.min -= 1440; this.clock.day++; } const mi = Math.floor(this.clock.min); if (mi !== this.lastMinute) { this.lastMinute = mi; this.minuteTick(); } }
    if (this.blackoutT > 0) this.blackoutT -= dt;
    if (this.sleeping && Math.floor(this.clock.min) === this.pack.clock.sunrise) { this.sleeping = false; this.timeMult = 1; }
    if (this.sleeping && (this.keys.KeyW || this.keys.KeyS || this.keys.KeyA || this.keys.KeyD)) { this.sleeping = false; this.timeMult = 1; }
    const sdt = dt * Math.min(this.timeMult, 6);
    this.world.colLevel = 0; this.stepCar(dt); this.world.colLevel = this.player.level || 0; this.stepPlayer(dt); this.world.colLevel = 0; this.stepVan(dt);
    if (!this.away) for (const n of this.npcs) this.stepNpc(n, sdt);
    for (const c of this.creatures) this.stepCreature(c, sdt); this.creatures = this.creatures.filter(c => { if (c.dead) { this.scene.remove(c.h.group); return false; } return true; });
    for (const e of this.extra) this.stepExtra(e, dt); this.extra = this.extra.filter(e => !e.dead); this.play.update(dt); this.ai2.update(dt); this.life2.update(dt);
    this.inside = !!(this.world.placeAt(this.player.x, this.player.z)); if (this.looping === undefined) this.looping = false; this.loopCheck(); this.dormancy();
    // first-town beat
    const dc = Math.hypot(this.player.x, this.player.z - 30); if (!this.flags.arrivedTown && dc < 270 && this.inCar !== undefined && this.flags.drove !== false) this.arriveTown();
    if (this.flags.vanDone && !this.flags.turned && this.inCar && Math.cos(this.car.a) < -0.6 && this.car.v > 3) { this.flags.turned = true; this.say('narrator', this.lang === 'nl' ? BEAT_NL.turnback : this.pack.beats[2].text); this.setObjective(this.lang === 'nl' ? 'Volg de weg terug en zoek mensen.' : 'Follow the road back and look for people.'); }
    this.weatherUpdate(dt); this.stepWorldBits(dt); if (this.world2) this.world2.tick(dt);
    if (this.sleeping && this.sleepUntil && this.clock.abs >= this.sleepUntil) { this.sleeping = false; this.timeMult = 1; this.sleepUntil = 0; }
    this.computeInteract(); if (dead) this.deathScene(rdt); else this.updateCamera(dt); this.updateLight(dt); if (this.world2) this.world2.postLight(dt); if (!this.underground) this.world.updateForest(this.camera.position.x, this.camera.position.z, 410); if (this.world.crows) this.world.crows.userData.update(this.time);
    this.tension = Math.max(0.05, this.tension - dt * 0.004);
    const cn = this.nearestCreature(this.player.x, this.player.z, 200); this.audio.update(dt, { rain: this.rain, night: this.isNight() ? 1 : 0, tension: this.tension, inCar: this.inCar, speed: this.car.v, creatureNear: cn ? Math.hypot(cn.x - this.player.x, cn.z - this.player.z) : 0 }); this.audio.frame(dt);
    this.ui.tickBubbles(dt); this.updateHud(dt);
  }
  // Shout at any time (Y to type it, H for a quick one). Creatures within earshot come to you (or to your door), people react, the game master answers.
  async shout(text) {
    if (this.state !== 'play' || this.dead) return; const L = OFFLINE_TEXT[this.lang] || OFFLINE_TEXT.en, P = this.player, t = (text || '').trim() || L.shoutDefault, px = this.inCar ? this.car.x : P.x, pz = this.inCar ? this.car.z : P.z, pl = this.world.placeAt(px, pz), pick = a => a[Math.floor(Math.random() * a.length)];
    this.say('you', `(shouting) ${t}`); this.audio.voice(); this.dir.note('act', `shouted: ${t}`);
    for (const c of this.creatures) if (!(c.down > 0) && Math.hypot(c.x - px, c.z - pz) < 80) { c.alertT = 10; c.alertPos = pl && pl.protected ? [pl.doorOut[0], pl.doorOut[1]] : [px, pz]; }
    if (shoutRequest(this, t)) return;
    const res = await this.dir.ask('action', `I shout out loud: "${t}"`); if (res) { this.dir.apply(res); return; }
    const nc = this.nearestCreature(px, pz, 45); if (nc) { nc.say = 5; this.npcSpeak(nc, pick(L.shoutReply)); return; }
    let nn = null, bd = 25; for (const n of this.npcs) if (n.alive && !n.hostile) { const d = Math.hypot(n.x - px, n.z - pz); if (d < bd) { bd = d; nn = n; } } if (nn) this.npcSpeak(nn, pick(L.hearShout));
  }
  wallBetween(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az); for (let t = 0.3; t < d - 0.2; t += 0.14) { if (this.world.collide(ax + (bx - ax) * t / d, az + (bz - az) * t / d, 0.09)[2]) return true; } return false; }
  doorAlertText() { const P = this.player, pl = this.world.placeAt(P.x, P.z); if (pl && pl.protected && pl.door && !this.inCar && this.isNight() && (pl.door.target || pl.door.open > 0.3) && !pl.barricade) return 'THE DOOR IS OPEN! Anything outside can walk in. Go to the door and press F to close it.'; return ''; }
  // from dusk: people shut their doors; if only you are inside you get a loud warning
  checkDoors(m) {
    const c = this.pack.clock; if (!(m >= c.sunset - 25 || m < c.sunrise)) return;
    for (const id in this.world.places) { const pl = this.world.places[id], d = pl.door; if (!d || !pl.size || pl.barricade) continue; const occ = this.story.occupants(pl), pIn = pl.inside(this.player.x, this.player.z) && !this.inCar; if (!occ.length && !pIn) continue; if (!(d.target || d.open > 0.3)) continue;
      if (occ.some(n => n.speed > 0.2 && Math.hypot(n.x - d.wx, n.z - d.wz) < 3)) continue;
      if (occ.length) { d.target = 0; this.audio.creak(); if (pIn && !(this.doorWarn > this.time)) { this.doorWarn = this.time + 40; this.npcSpeak(occ[0], 'Shut the door. Never leave it open after dark.'); } }
      else if (pIn && !(this.doorWarn > this.time)) { this.doorWarn = this.time + 45; this.say('narrator', 'The door is open. Anything outside can walk straight in. Close it (F at the door).'); this.audio.thump(0.5, 70); } }
  }
  // ---- inventory (I), day summary at dawn, weather, heat and jail, barricades, graves, the Man in Yellow ----
  // N cycles a navigation target among the places you know; the compass points to it
  cycleNav() { const C = 60, known = pl => this.discovered.has(Math.floor(pl.at[0] / C) * 100003 + Math.floor(pl.at[1] / C)); const list = this.pack.places.filter(pl => !pl.hidden && pl.name && known(pl) && !pl.id.startsWith('house_')).sort((a, b) => Math.hypot(a.at[0] - this.player.x, a.at[1] - this.player.z) - Math.hypot(b.at[0] - this.player.x, b.at[1] - this.player.z)); if (!list.length) { this.say('system', 'No known places yet.'); return; } const i = list.findIndex(p => p.id === this.navTarget); this.navTarget = list[(i + 1) % list.length].id; this.say('system', 'Heading for: ' + list[(i + 1) % list.length].name.en + '. (N to change)'); }
  toggleInv() { const el = this.ui.inv; el.hidden = !el.hidden; if (el.hidden) return; document.exitPointerLock?.(); this.renderInv(); }
  renderInv() {
    const el = this.ui.inv, counts = {}; for (const i of this.items) counts[i] = (counts[i] || 0) + 1; const FOOD = /food|sandwich|soup|meal|coffee|thermos/i;
    const rows = Object.entries(counts).map(([name, n]) => { const a = []; if (FOOD.test(name)) a.push(['Eat', 'eat']); if (name === 'Bandages') a.push(['Use', 'use']); if (name === 'Batteries' || name === 'Torch') a.push(['Use', 'use']); if (name === 'Pistol' || name === 'Rifle') a.push(['Equip', 'equip']); if (name === 'Planks') a.push(['Barricade', 'barricade']); if (name === 'Fuel can') a.push(['Refuel car', 'fuel']); if (/diary|drawing|page|compass|photograph|sensor/i.test(name)) a.push(['Study', 'study']); a.push(['Drop', 'drop']); if (!name.startsWith('Keys: Your') || true) a.push(['Give', 'give']);
      return `<div class="row"><b>${name}${n > 1 ? ' x' + n : ''}</b>${a.map(x => `<button data-n="${name}" data-a="${x[1]}">${x[0]}</button>`).join('')}</div>`; }).join('');
    el.innerHTML = `<h3>Inventory</h3><div class="dim">Health ${Math.round(this.player.hp)} / Heat ${this.heat} / Weapon: ${this.weapon || 'fists'}${this.carried ? ' / Carrying a talisman (' + Math.round(this.carried.hp) + '%)' : ''}</div><hr>${rows || '<div class="dim">Nothing.</div>'}<div class="dim" style="margin-top:8px">I or Esc closes.</div>`;
    el.querySelectorAll('button').forEach(b => { b.onclick = () => { this.useItem(b.dataset.n, b.dataset.a); this.renderInv(); }; });
  }
  useItem(name, how) {
    const rm = () => { const i = this.items.indexOf(name); if (i >= 0) this.items.splice(i, 1); };
    if (how === 'drop') { this.dropItem(name); } else if (how === 'give') { this.giveItem(name); } else if (how === 'eat') { rm(); this.player.hp = Math.min(100, this.player.hp + 18); this.say('narrator', `You eat the ${name.toLowerCase()}. It helps.`); }
    else if (how === 'use' && name === 'Bandages') this.useBandage(); else if (how === 'use' && name === 'Torch') this.play.useCraft('Torch'); else if (how === 'use' && name === 'Batteries') { rm(); this.torchBoost = this.time + 300; this.say('narrator', 'Fresh batteries. The torch burns brighter for a while.'); }
    else if (how === 'equip') this.equip(name === 'Rifle' ? 'rifle' : 'pistol'); else if (how === 'barricade') this.barricadeNearest();
    else if (how === 'fuel') { if (Math.hypot(this.car.x - this.player.x, this.car.z - this.player.z) < 5) { rm(); this.car.fuel = Math.min(1, this.car.fuel + 0.4); this.say('narrator', 'You pour fuel into the tank.'); } else this.say('system', 'Stand next to the car.'); }
    else if (how === 'study') this.act('I study my ' + name + ' carefully.');
  }
  showSummary() {
    const S = this.story, since = this.clock.abs - 780, died = this.npcs.filter(n => !n.alive && n.diedAt > since).map(n => n.name), ev = S.recent.filter(r => r.t > since && r.kind === 'event').map(r => r.text.split(' [')[0].replace(/_/g, ' ')), arr = S.recent.filter(r => r.t > since && r.kind === 'arrival').map(r => r.text);
    const wear = S.houses().filter(h => h.talisman && !h.talisman.taken && h.talisman.hp < 70).map(h => ({ n: h.name.en, hp: Math.round(h.talisman.hp) })).sort((a, b) => a.hp - b.hp).slice(0, 3), friends = this.npcs.filter(n => n.alive && n.trust >= 3).map(n => n.name), foes = this.npcs.filter(n => n.alive && n.trust <= -3).map(n => n.name);
    const el = this.ui.sum; el.innerHTML = `<h3>Dawn of day ${this.clock.day}. You survived the night.</h3>${died.length ? `<div>Lost: <b>${died.join(', ')}</b></div>` : '<div>Nobody was lost.</div>'}${arr.length ? `<div>Arrived: ${arr.join(', ')}</div>` : ''}${ev.length ? `<div class="dim">What happened: ${ev.join(' / ')}</div>` : ''}${wear.length ? `<div>Weakening talismans: ${wear.map(w => w.n + ' ' + w.hp + '%').join(', ')}</div>` : ''}${friends.length ? `<div>Trust you: ${friends.join(', ')}</div>` : ''}${foes.length ? `<div>Distrust you: ${foes.join(', ')}</div>` : ''}<div class="dim" style="margin-top:8px">Click or press Esc to continue.</div>`; el.hidden = false; document.exitPointerLock?.(); el.onclick = () => { el.hidden = true; };
  }
  setupRain() { if (this.rainMesh) return; const n = 900, pos = new Float32Array(n * 3); this.rainOff = new Float32Array(n * 3); for (let i = 0; i < n; i++) { this.rainOff[i * 3] = (Math.random() - 0.5) * 44; this.rainOff[i * 3 + 1] = Math.random() * 22 - 2; this.rainOff[i * 3 + 2] = (Math.random() - 0.5) * 44; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.rainMesh = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xaabbcc, size: 0.14, transparent: true, opacity: 0.55, fog: false, depthWrite: false })); this.rainMesh.frustumCulled = false; this.scene.add(this.rainMesh); }
  weatherUpdate(dt) {
    const key = this.clock.day * 4 + Math.floor(this.clock.min / 360), W = this.weather;
    if (W.key !== key) { W.key = key; const v = Math.abs(Math.sin(key * 12.9898 + this.story.seed * 0.001) * 43758.5453) % 1, prev = W.type; W.type = v < 0.45 ? 'clear' : v < 0.7 ? 'fog' : 'rain'; if (W.type !== prev && this.state === 'play' && !this.underground) this.say('system', W.type === 'rain' ? 'Rain begins to fall.' : W.type === 'fog' ? 'Fog creeps out of the trees.' : 'The sky clears.'); }
    this.rain += ((W.type === 'rain' ? 1 : 0) - this.rain) * Math.min(1, dt * 0.3);
    if (this.rain > 0.05 && !this.underground) { this.setupRain(); this.rainMesh.visible = true; const p = this.rainMesh.geometry.attributes.position, c = this.camera.position; for (let i = 0; i < p.count; i++) { let y = this.rainOff[i * 3 + 1] - 17 * dt; if (y < -2) y += 24; this.rainOff[i * 3 + 1] = y; p.setXYZ(i, c.x + this.rainOff[i * 3], c.y + y, c.z + this.rainOff[i * 3 + 2]); } p.needsUpdate = true; this.rainMesh.material.opacity = 0.55 * this.rain; }
    else if (this.rainMesh) this.rainMesh.visible = false;
    if (W.type === 'rain' && this.isNight() && !this.underground) { W.thunderT -= dt; if (W.thunderT <= 0) { W.thunderT = 25 + Math.random() * 40; this.thunder = 0.3; this.audio.thump(0.9, 38); } } if (this.thunder > 0) this.thunder -= dt;
  }
  attackedNow() { this.lastAttackAt = this.time; }
  arrestStep(n, dt, dP) {
    const P = this.player; n.a += angDiff(n.a, Math.atan2(-(P.x - n.x), -(P.z - n.z))) * Math.min(1, dt * 8); n.arrestT = n.arrestT || 0;
    if (this.time - this.lastAttackAt < 2.5 || this.heat > 2) { n.arrestFail = true; return false; }
    if (dP > 3.2) { const r = this.world.collide(n.x - Math.sin(n.a) * 2.8 * dt, n.z - Math.cos(n.a) * 2.8 * dt, 0.35, false, true); n.x = r[0]; n.z = r[1]; if (!n.arrestSaid) { n.arrestSaid = true; this.npcSpeak(n, 'Stop right there! Hands where I can see them!'); } return true; }
    n.arrestT += dt; if (n.arrestT > 4.5) { this.jail(n); return false; } if (n.arrestT > 0.5 && !n.arrestSaid2) { n.arrestSaid2 = true; this.npcSpeak(n, 'Stay still. You are coming with me. Do not make me shoot you.'); } return false;
  }
  jail(by) {
    const sh = this.world.places.sheriff, fp = sh.fp, lx = fp.hx - 2.6, lz = -fp.hz + 2.2; this.ui.fade.style.transition = 'opacity .5s'; this.looping = true; this.ui.fade.style.opacity = 1;
    setTimeout(() => { const P = this.player; P.x = fp.cx + lx * fp.c + lz * fp.s; P.z = fp.cz - lx * fp.s + lz * fp.c; this.inCar = false; this.player.h.group.visible = true; this.items = this.items.filter(i => i !== 'Pistol' && i !== 'Rifle'); this.ammos = { pistol: 0, rifle: 0 }; this.equip('fists', true); this.heat = 0; for (const o of this.npcs) if (o.cast.armed) { o.hostile = false; o.arrestFail = false; o.arrestT = 0; o.arrestSaid = o.arrestSaid2 = false; o.mood = 'neutral'; } by.trust = (by.trust || 0) - 1; this.sleeping = true; this.timeMult = 40; this.sleepUntil = this.clock.abs + 300; this.say('narrator', 'They put you in a cell. Your weapons are gone. Boyd says you can think about what you did until morning.'); this.dir.note('story', 'the player was arrested and jailed'); this.looping = false; this.ui.fade.style.opacity = 0; }, 600);
  }
  barricadeNearest() { for (const id in this.world.places) { const pl = this.world.places[id]; if (pl.door && !pl.barricade && Math.hypot(pl.door.wx - this.player.x, pl.door.wz - this.player.z) < 3) return this.barricade(pl); } this.say('system', 'Stand at a door.'); }
  barricade(pl) {
    const i = this.items.indexOf('Planks'); if (i < 0) { this.say('system', 'You need planks.'); return; } this.items.splice(i, 1); const fp = pl.fp, door = pl.door; door.target = 0; const lz = fp.hz + 0.3, x = fp.cx + lz * fp.s, z = fp.cz + lz * fp.c;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.3, 0.16), new THREE.MeshLambertMaterial({ color: 0x6b5236 })); m.position.set(0, 1.15, lz); pl.group.add(m); pl.barricade = { hp: 40, mesh: m, obb: this.world.addObb(x, z, 0.95, 0.3, pl.a) }; this.audio.thump(0.7, 120); this.say('narrator', `You nail planks across the door of ${pl.name.en}. Nobody gets in, or out, quickly.`); this.dir.note('act', 'barricaded ' + pl.id);
  }
  removeBarricade(pl, broken) { const b = pl.barricade; if (!b) return; pl.group.remove(b.mesh); b.obb.off = true; pl.barricade = null; this.audio.thump(0.7, 90); this.say('narrator', broken ? `The barricade at ${pl.name.en} splinters and gives way.` : 'You pull the planks off the door.'); if (broken) pl.door.target = 1; else this.items.push('Planks'); }
  bury(n) {
    const i = this.graves.length, gx = -102 + (i % 5) * 3.4, gz = -96 - Math.floor(i / 5) * 3.6, m = M.makeGrave(); m.position.set(gx, this.world.heightAt(gx, gz), gz); m.rotation.y = 0.3; this.scene.add(m); this.graves.push({ id: n.id, name: n.name, x: gx, z: gz }); n.buried = true; n.h.group.visible = false; this.flags['buried_' + n.id] = true;
    for (const o of this.npcs) if (o.alive && (this.story.relOf(n.id, o.id) >= 1 || Math.random() < 0.3)) o.trust = Math.min(6, (o.trust || 0) + 1); this.say('narrator', `You lay ${n.name} to rest at the cemetery. Someone says a few words. It matters to the people watching.`); this.dir.note('act', 'buried ' + n.id);
  }
  apparitionYellow(placeId) {
    const pl = placeId ? this.world.places[placeId] : this.world.placeAt(this.player.x, this.player.z), base = pl && pl.doorOut ? [pl.doorOut[0] + Math.sin(pl.a) * 9, pl.doorOut[1] + Math.cos(pl.a) * 9] : [this.player.x + 14, this.player.z]; const old = this.extra.find(e => e.id === 'yellowman'); if (old) { this.scene.remove(old.h.group); this.extra = this.extra.filter(e => e !== old); }
    const h = M.makeHuman({ skin: 0.35, shirt: [0.95, 0.8, 0.1], pants: [0.9, 0.75, 0.12], hair: [0.8, 0.7, 0.2] }, { scale: 1.1 }); this.scene.add(h.group); const e = { id: 'yellowman', name: 'Man in Yellow', x: base[0], z: base[1], a: 0, h, talk: true, life: 80, alive: true }; this.extra.push(e); this.placeNpc(e);
    this.say('narrator', 'A tall man in a yellow coat stands in the road, perfectly still, hands folded, smiling at nothing. The creatures keep their distance from him.'); this.flags.yellow_seen = true; this.tension = Math.min(1, this.tension + 0.2);
  }
  // ---- the caves under the town ----
  trackRoom() { const T = this.world.tunnels; if (!this.underground) { this.tunnelRoom = null; return; } const rm = T.roomAt(this.player.x, this.player.z); if (rm && rm.id !== this.tunnelRoom) { this.tunnelRoom = rm.id; if (rm.id !== 'tunnel') this.story.onTunnelRoom(rm); } }
  enterTunnels(id, instant) {
    const T = this.world.tunnels, e = T.entrances[id]; if (!e || this.entering) return; const go = () => { const P = this.player; P.x = e.ug[0]; P.z = e.ug[1]; P.a = e.ug[2]; this.camYaw = P.a + Math.PI; this.underground = true; this.entering = false; this.looping = false; this.ui.fade.style.opacity = 0; if (!this.flags.cave_entered) { this.flags.cave_entered = true; this.say('narrator', 'You step into the dark. The air is warm and smells of earth and something sweet and wrong. Somewhere ahead, in the rock, a great many things are breathing.'); } this.dir.note('act', 'entered the caves via ' + id); this.trackRoom(); };
    this.entering = true; if (instant) return go(); this.looping = true; this.ui.fade.style.transition = 'opacity .5s'; this.ui.fade.style.opacity = 1; setTimeout(go, 550);
  }
  leaveTunnels(id, instant) {
    const T = this.world.tunnels, e = T.entrances[id]; if (!e || this.entering) return; const go = () => { const P = this.player; P.x = e.surface[0]; P.z = e.surface[1]; P.a = Math.atan2(-(0 - P.x), -(0 - P.z)); this.camYaw = P.a; this.underground = false; this.entering = false; this.looping = false; this.ui.fade.style.opacity = 0; this.say('narrator', 'Cool air and the smell of pine. The sky is enormous after the rock.'); this.dir.note('act', 'left the caves via ' + id); };
    this.entering = true; if (instant) return go(); this.looping = true; this.ui.fade.style.transition = 'opacity .5s'; this.ui.fade.style.opacity = 1; setTimeout(go, 550);
  }
  spawnNest() { const T = this.world.tunnels, have = this.creatures.filter(c => c.ug && c.sleeping).length; for (let i = have; i < 10; i++) { const bed = T.nestBeds[i % T.nestBeds.length], [c] = this.spawnCreature(1, bed[0], bed[1]); c.ug = true; c.sleeping = true; c.a = bed[2]; c.h.group.rotation.x = -1.5; } }
  // at dusk the nest wakes: most climb to the surface through one of the three exits, a few stay to guard the caves
  wakeNest() {
    const T = this.world.tunnels; let leaving = 0; const exits = [['cave', 'entry'], ['cave', 'entry'], ['mine', 'cache'], ['ruin', 'ruin']];
    for (const c of this.creatures) if (c.ug && c.sleeping) { this.wakeCreature(c, true); if (Math.random() < 0.65) { const [ex, room] = exits[Math.floor(Math.random() * exits.length)]; c.leaveExit = ex; c.route = T.route('nest', room).slice(); leaving++; } else c.resident = true; }
    return leaving;
  }
  wakeCreature(c, quiet) { c.sleeping = false; c.h.group.rotation.x = 0; c.alertT = 0; if (!quiet && this.underground && Math.hypot(this.player.x - c.x, this.player.z - c.z) < 14) this.say('narrator', 'Something in the dark opens its eyes.'); }
  emerge(c) { const e = this.world.tunnels.entrances[c.leaveExit]; if (!e) return; c.ug = false; c.x = e.surface[0] + (Math.random() - 0.5) * 2; c.z = e.surface[1] + (Math.random() - 0.5) * 2; c.route = null; c.leaveExit = null; c.spot = null; c.tgt = null; }
  makeNoise(x, z, r) { r *= 1 - 0.4 * this.rain; for (const c of this.creatures) if (!(c.down > 0) && Math.hypot(c.x - x, c.z - z) < r) { c.alertT = Math.max(c.alertT || 0, 6); c.alertPos = [x, z]; } }
  drawTunnelMap() {
    const cv = this.ui.map.querySelector('canvas'), ctx = cv.getContext('2d'), S = cv.width, T = this.world.tunnels, P = this.player, N = T.n || 76, cs = S / N; this.ugSeen = this.ugSeen || new Set(); ctx.fillStyle = '#05070a'; ctx.fillRect(0, 0, S, S);
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const wx = 40000 + (x + 0.5) * 2.5, wz = 40000 + (z + 0.5) * 2.5; if (this.ugSeen.has(x * 100 + z) && T.isFloor(wx, wz)) { ctx.fillStyle = '#4a463e'; ctx.fillRect(x * cs, z * cs, cs + 0.5, cs + 0.5); } }
    ctx.font = '12px Georgia'; ctx.textAlign = 'center'; for (const r of T.rooms) { const x = 40000 + (r.cx + 0.5) * 2.5, z = 40000 + (r.cz + 0.5) * 2.5; if (this.ugSeen.has(r.cx * 100 + r.cz) || this.ugSeen.has((r.cx + 2) * 100 + r.cz)) { ctx.fillStyle = '#e8d8b0'; ctx.fillText(r.name, (x - 40000) / 2.5 * cs, (z - 40000) / 2.5 * cs); } }
    for (const k in T.entrances) { const e = T.entrances[k]; if (this.ugSeen.has(Math.floor((e.stairs[0] - 40000) / 2.5) * 100 + Math.floor((e.stairs[1] - 40000) / 2.5))) { ctx.fillStyle = '#80d0ff'; ctx.beginPath(); ctx.arc((e.stairs[0] - 40000) / 2.5 * cs, (e.stairs[1] - 40000) / 2.5 * cs, 5, 0, 7); ctx.fill(); ctx.fillText('exit: ' + e.name, (e.stairs[0] - 40000) / 2.5 * cs, (e.stairs[1] - 40000) / 2.5 * cs - 8); } }
    ctx.save(); ctx.translate((P.x - 40000) / 2.5 * cs, (P.z - 40000) / 2.5 * cs); ctx.rotate(-P.a + Math.PI); ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    this.ui.map.querySelector('#maplegend').textContent = 'The caves. Only what you have walked past is drawn. M or Esc to close.';
  }
  // ---- exploration map (M): the world is endless, the map shows what you have walked past
  revealAround(px, pz, R) { const C = 60; for (let cx = Math.floor((px - R) / C); cx <= Math.floor((px + R) / C); cx++) for (let cz = Math.floor((pz - R) / C); cz <= Math.floor((pz + R) / C); cz++) if (Math.hypot((cx + 0.5) * C - px, (cz + 0.5) * C - pz) < R) this.discovered.add(cx * 100003 + cz); }
  trackDiscovery(dt) { this.discT = (this.discT || 0) - dt; if (this.discT > 0) return; this.discT = 0.5; if (this.underground) { this.ugSeen = this.ugSeen || new Set(); const gx = Math.floor((this.player.x - 40000) / 2.5), gz = Math.floor((this.player.z - 40000) / 2.5); for (let z = gz - 5; z <= gz + 5; z++) for (let x = gx - 5; x <= gx + 5; x++) if (Math.hypot(x - gx, z - gz) <= 5) this.ugSeen.add(x * 100 + z); return; } this.revealAround(this.player.x, this.player.z, 150); }
  toggleMap() { const m = this.ui.map; m.hidden = !m.hidden; if (m.hidden) return; document.exitPointerLock?.(); this.drawMap(); }
  drawMap() {
    if (this.underground) return this.drawTunnelMap();
    const cv = this.ui.map.querySelector('canvas'), ctx = cv.getContext('2d'), S = cv.width, span = this.mapSpan, P = this.player, W = this.world, G = 110, cell = span / G, C = 60, sx = x => (x - P.x) / span * S + S / 2, sz = z => (z - P.z) / span * S + S / 2;
    const known = (x, z) => this.discovered.has(Math.floor(x / C) * 100003 + Math.floor(z / C)); ctx.fillStyle = '#080b0e'; ctx.fillRect(0, 0, S, S);
    for (let gz = 0; gz < G; gz++) for (let gx = 0; gx < G; gx++) { const x = P.x + (gx - G / 2 + 0.5) * cell, z = P.z + (gz - G / 2 + 0.5) * cell, h = W.heightAt(x, z), k = known(x, z) ? 1 : 0.22;
      let r, g, b; if (h < -0.9) { r = 30; g = 62; b = 92; } else { const f = fbm(x / 240, z / 240, 77), t = Math.min(1, Math.max(0, h / 22)); r = 48 + t * 90 - f * 20; g = 82 + t * 60 - f * 36; b = 48 + t * 70 - f * 20; } ctx.fillStyle = `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`; ctx.fillRect(gx * S / G, gz * S / G, S / G + 1, S / G + 1); }
    const line = (pts, col, w) => { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); let pen = false; for (const [x, z] of pts) { if (known(x, z)) { if (!pen) ctx.moveTo(sx(x), sz(z)); else ctx.lineTo(sx(x), sz(z)); pen = true; } else pen = false; } ctx.stroke(); };
    line(W.roadPath, '#b9a47a', 3); for (const st of W.streets) line(st.pts, '#a08e68', 2);
    ctx.font = '12px Georgia'; ctx.textAlign = 'center';
    const wide = span > 1700; let townLabel = false; for (const pl of this.pack.places) { if (pl.hidden || pl.id.startsWith('house_')) continue; if (!known(pl.at[0], pl.at[1]) && pl.canon !== 'high' && pl.canon !== 'med') continue; if (wide && Math.hypot(pl.at[0], pl.at[1]) < 170 && pl.id !== 'colony') { if (!townLabel) { townLabel = true; ctx.fillStyle = '#f0d9a0'; ctx.beginPath(); ctx.arc(sx(0), sz(0), 5, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText('Town', sx(0), sz(0) - 10); } continue; } const x = sx(pl.at[0]), z = sz(pl.at[1]); if (x < 0 || z < 0 || x > S || z > S) continue; ctx.fillStyle = pl.protected ? '#f0d9a0' : '#d0d0c0'; ctx.beginPath(); ctx.arc(x, z, 4, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillText(pl.name[this.lang] || pl.name.en, x, z - 8); }
    for (const o of W.allPois()) { if (!this.knownPois.has(o.id + ':' + Math.round(o.x)) || !known(o.x, o.z)) continue; ctx.fillStyle = '#d8a060'; ctx.beginPath(); ctx.arc(sx(o.x), sz(o.z), 3, 0, 7); ctx.fill(); if (span < 3500) { ctx.fillStyle = '#e8d8b0'; ctx.fillText(o.name.en, sx(o.x), sz(o.z) - 6); } }
    ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(-P.a + Math.PI); ctx.fillStyle = '#ff5a3a'; ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill(); ctx.restore();
    this.ui.map.querySelector('#maplegend').textContent = `Explored: ${this.discovered.size} areas · view ${(span / 1000).toFixed(1)} km · + / - zoom · M or Esc close · the woods never end`;
  }
  useBandage() { const i = this.items.indexOf('Bandages'); if (i < 0) { this.say('system', 'You have no bandages.'); return; } this.items.splice(i, 1); this.player.hp = Math.min(100, this.player.hp + 40); this.say('narrator', 'You bind your wounds.'); }
  stepWorldBits(dt) {
    { const gt = this.world.tunnels.gate; if (gt) { gt.open += (gt.target - gt.open) * Math.min(1, dt * 3); gt.mesh.position.y = gt.open * 3; gt.obb.off = gt.open > 0.6; } }
    this.trackDiscovery(dt); if (this.waterMsg > 0) this.waterMsg -= dt;
    this.roamT = (this.roamT || 120) - dt; if (this.roamT <= 0) { this.roamT = 140 + Math.random() * 120; if (Math.hypot(this.player.x, this.player.z) > 320 && !this.dead) this.story.onRoam(); }
    this.forestT = (this.forestT || 0) - dt; if (this.forestT <= 0 && this.isNight() && !this.dead && this.state === 'play') { // deep in the woods at night they find you
      this.forestT = 16; const P = this.player; if (Math.hypot(P.x, P.z) > 320 && this.creatures.length < 40) { let near = 0; for (const c of this.creatures) if (Math.hypot(c.x - P.x, c.z - P.z) < 130) near++;
        if (near < 4) { const a = Math.random() * 6.283, d = 70 + Math.random() * 30, x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d; if (this.world.heightAt(x, z) > -0.5) this.spawnCreature(1, x, z); } } }
    if (!this.dead && this.player.hp < 100 && this.time - (this.hurtAt || -99) > 10) this.player.hp = Math.min(100, this.player.hp + 0.4 * dt);
    if (this.punchCd > 0) this.punchCd -= dt; if (this.hurtT > 0) this.hurtT -= dt; if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flashL.intensity = 0; }
    for (const t of this.tracers) { t.t -= dt; if (t.t <= 0) { this.scene.remove(t.l); t.l.geometry.dispose(); } } this.tracers = this.tracers.filter(t => t.t > 0);
    for (const id in this.world.places) { const pl = this.world.places[id], d = pl.door; if (!d) continue; let want = d.target; for (const n of this.npcs) if (n.alive && n.speed > 0.2 && Math.hypot(n.x - d.wx, n.z - d.wz) < 1.8) { want = 1; break; } d.open += (want - d.open) * Math.min(1, dt * 5); d.g.rotation.y = d.open * 1.75; d.obb.off = d.open > 0.5; if (pl.barrier) pl.barrier.off = d.open > 0.35 || !pl.talisman || pl.talisman.hp <= 0 || pl.talisman.taken; }
    for (const w of this.wards) { w.hp -= (w.drain || 0); w.drain = 0; w.gl.material.color.setHex(w.hp <= 0 ? 0x1a1a1a : w.hp > 60 ? 0x66d6ff : w.hp > 30 ? 0xffa040 : 0xff3a2a); }
    if (this.carriedWard && this.carried) { this.carried.hp -= (this.carriedWard.drain || 0); this.carriedWard.drain = 0; if (this.carried.hp <= 0) { this.carried = null; const i = this.items.indexOf('Talisman'); if (i >= 0) this.items.splice(i, 1); this.say('narrator', 'The talisman crumbles to dust in your hand.'); } }
  }
  arriveTown() {
    this.navTarget = 'sheriff'; this.flags.arrivedTown = true; this.say('narrator', this.lang === 'nl' ? BEAT_NL.town : this.pack.beats[3].text); this.setObjective(this.lang === 'nl' ? 'Praat met de sheriff. Wees voor zonsondergang binnen.' : 'Talk to the sheriff. Be indoors before sunset.'); this.dirAsk('arrive');
    for (const id of ['boyd', 'kenny']) { const n = this.npcs.find(n => n.id === id); if (!n) continue; const px = this.player.x, pz = this.player.z; n.override = { pos: [px + (id === 'boyd' ? 4 : -4), pz + 4], until: this.clock.abs + 25 }; n.x = id === 'boyd' ? -30 : -28; n.z = 3; n.wp = []; n.destKey = null; this.placeNpc(n); }
    setTimeout(() => { const b = this.npcs.find(n => n.id === 'boyd'); if (b && b.alive) this.npcSpeak(b, this.lang === 'nl' ? 'Jullie moeten naar binnen. Nu. We hebben niet veel tijd meer.' : 'You need to get inside. Now. We do not have much time left.'); }, 6000);
  }
  updateCamera(dt) {
    this.world.colLevel = this.player.level || 0; const cam = this.camera, tx = this.inCar ? this.car.x : this.player.x, tz = this.inCar ? this.car.z : this.player.z, ty = (this.inCar ? this.car.g.position.y : this.player.y || 0) + (this.inCar ? 1.7 : 1.55);
    if (this.inCar && Math.abs(this.car.v) > 2 && this.camAuto <= 0) this.camYaw += angDiff(this.camYaw, this.car.a) * Math.min(1, dt * 1.6); if (this.camAuto > 0) this.camAuto -= dt;
    const k = this.keys; if (k.KeyQ) this.camYaw += 1.8 * dt; if (k.KeyE) this.camYaw -= 1.8 * dt; this.camAuto = Math.max(this.camAuto, k.KeyQ || k.KeyE ? 0.5 : 0);
    const D = this.inCar ? this.camDist + 3.4 : this.camDist, cy = this.camYaw, pit = this.camPitch, hx = Math.sin(cy) * Math.cos(pit) * D, hz = Math.cos(cy) * Math.cos(pit) * D, hy = Math.sin(pit) * D;
    let cx = tx + hx, cz = tz + hz, cyy = ty + hy; const gh = this.world.heightAt(cx, cz) + 0.6; if (cyy < gh) cyy = gh; if (this.underground) cyy = Math.min(cyy, 2.9); cam.position.set(cx, cyy, cz);
    if (this.underground || this.world.placeAt(tx, tz)) for (let t = 1; t > 0.1; t -= 0.1) { const x = tx + (cx - tx) * t, z = tz + (cz - tz) * t; if (!this.world.collide(x, z, 0.35)[2]) { cam.position.set(x, ty + (cyy - ty) * t, z); break; } }
    { const bf = (window.__settings && window.__settings.fov) || 62, tf = this.inCar ? bf + clamp((Math.abs(this.car.v) - 14) * 0.55, 0, 16) : bf; if (Math.abs(cam.fov - tf) > 0.05) { cam.fov += (tf - cam.fov) * Math.min(1, dt * 3 + 0.001); cam.updateProjectionMatrix(); } }
    cam.lookAt(tx, ty + (this.inCar ? 0.2 : 0.1), tz);
    if (this.sleeping) cam.position.y += 0;
  }
  updateHud(dt) {
    this._h = (this._h || 0) - dt; if (this._h > 0) return; this._h = 0.15; const t = this.S(), c = this.clock, ss = this.pack.clock.sunset; const night = this.isNight(); const left = ss - c.min;
    const pl = this.world.placeAt(this.player.x, this.player.z), nm = pl && pl.name ? pl.name[this.lang] : '';
    this.ui.hud.querySelector('#clock').innerHTML = `${t.day} ${c.day} · <b>${fmtTime(c.min)}</b>${night ? ` · <span class="night">${t.night}</span>` : left > 0 && left < 180 ? ` · ${t.sunsetIn} <b>${Math.round(left)}</b> ${t.min}` : ''}${nm ? ` · ${nm}` : ''}${pl && pl.protected ? ` · <span class="safe">${t.safe}</span>` : night ? ` · <span class="night">${t.outside}</span>` : ''}`;
    { const yaw = this.camYaw, deg = Math.round(((-yaw * 180 / Math.PI) % 360 + 360) % 360), card = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8]; let txt = `${card} ${deg}`; if (this.underground) txt += ' / in the caves'; else { const vx = -this.player.x, vz = -this.player.z, rel = Math.atan2(vx, -vz) + yaw; const arrow = ['^', '/>', '>', '\\>', 'v', '<\\', '<', '</'][((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8]; txt += ` / Town ${arrow} ${Math.round(Math.hypot(vx, vz))} m`; } { const nt = this.world.places[this.navTarget]; if (nt && !this.underground) { const vx = nt.at[0] - this.player.x, vz = nt.at[1] - this.player.z, rel = Math.atan2(vx, -vz) + this.camYaw, arrow = ['^', '/>', '>', '\\>', 'v', '<\\', '<', '</'][((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8]; txt += ` / ${nt.name.en} ${arrow} ${Math.round(Math.hypot(vx, vz))} m`; } } if (this.heat > 0) txt += ' / WANTED ' + '*'.repeat(Math.ceil(this.heat)); if (this.weather.type !== 'clear') txt += ' / ' + this.weather.type; this.ui.hud.querySelector('#compass').textContent = txt; }
    this.ui.hud.querySelector('#stats').innerHTML = `${t.hp} ${Math.round(this.player.hp)}% · ${t.fuel} ${Math.round(this.car.fuel * 100)}%${this.weapon && this.weapon !== 'fists' ? ' · ' + this.weapon + ' ' + this.ammos[this.weapon] : ''}<br>${this.items.map(i => (i === 'Talisman' && this.carried ? 'Talisman ' + Math.round(this.carried.hp) + '%' : i)).join(' · ')}`;
    { const da = this.doorAlertText(); this.ui.prompt.textContent = this.talking || this.dead ? '' : (da && !(this.interact && this.interact.kind === 'door')) ? da : this.interact ? this.interact.label : ''; } this.ui.gm.textContent = this.dir.online === null ? '' : this.dir.online ? t.gmOnline : t.gmOffline;
    // plates
    const items = []; for (const n of this.npcs) if (n.alive && Math.hypot(n.x - this.player.x, n.z - this.player.z) < 22) items.push({ key: n.id, name: n.name, pos: new THREE.Vector3(n.x, n.h.group.position.y + 2.0 * (n.cast.look.small ? 0.72 : 1) + 0.15, n.z) });
    for (const e of this.extra) items.push({ key: e.id, name: e.name, pos: new THREE.Vector3(e.x, e.h.group.position.y + 1.6, e.z) });
    for (const gr of this.graves) if (Math.hypot(gr.x - this.player.x, gr.z - this.player.z) < 18) items.push({ key: 'gr' + gr.id, name: 'RIP ' + gr.name, pos: new THREE.Vector3(gr.x, this.world.heightAt(gr.x, gr.z) + 1.8, gr.z) });
    for (const c of this.creatures) if (c.say > 0 || c === this.talking) items.push({ key: c.bk, name: 'Creature', pos: new THREE.Vector3(c.x, c.h.group.position.y + 1.95, c.z) });
    this.ui.updatePlates(items, this.camera, this.W, this.H);
    if (!this.dead) { if (!this.looping) this.ui.fade.style.transition = ''; this.ui.fade.style.background = this.fadeColor || (this.sleeping ? 'rgba(0,0,0,0.55)' : '#000'); if (!this.looping) this.ui.fade.style.opacity = this.sleeping ? 1 : this.blackoutT > 0 ? 0.6 : 0; if (this.hurtT > 0) { this.ui.fade.style.background = '#a00'; this.ui.fade.style.opacity = 0.35; } }
  }
}
