// Story round 2 hub. ONE entry point: installStoryR2(game) is called from the Game constructor (right after installUIPlus).
// It wraps methods on the game INSTANCE and on Story.prototype, so engine/game.js and engine/story.js stay almost untouched.
//   state   : g.story.r2 (plain JSON, saved with the story: toJSON/fromJSON are patched here)
//   modules : memory (GM memory, told/leaks, topics), clues, puzzle (hatch, bunker, control room, endings, new game+), events (storm, outbreak, fire, power),
//             places (radio + lighthouse, bottle tree, clinic, church, Colony House roles)
//   new story ops (usable by events and GM-added events): clue, topic, worldEvent, remember, broadcast
//   GM event types (director): clue, topic, world_event      window events used: from:photo (in), from:power (out), from:r2 (out, detail {kind,...})
import { Story, OP_FIELDS } from './story.js';
import { EVENT_TYPES } from './director.js';
import { rng } from './util.js';
import { installMemory } from './story_r2_memory.js';
import { installClues } from './story_r2_clues.js';
import { installPuzzle } from './story_r2_puzzle.js';
import { installWorldEvents } from './story_r2_events.js';
import { installPlaces } from './story_r2_places.js';

export const freshR2 = () => ({
  v: 1, mem: { lines: [], promises: [], gm: '', summary: '', day: 0 }, told: {}, heard: {}, topics: {}, asked: {}, clues: {}, seenClueKeys: {},
  puz: { hatch: 0, bunker: 0, tries: 0, trial: {}, cr: {}, attempts: 0, far: false }, end: null,
  wev: { kind: null, phase: null, startAt: 0, endAt: 0, last: null, lastEnd: -9999, data: {}, log: [], gmAt: -9999 },
  radio: { key: 0, heardDays: {}, answered: 0, replies: [] }, bottles: { day: 0, notes: [], solved: false, tries: 0 }, clinic: { autopsies: 0, rests: 0, scav: {}, stock: 2 },
  church: { lastService: 0, confessions: 0, secrets: {}, sermons: 0 }, roles: { player: null, npc: {}, since: 0 }, over: { at: -9999 },
});

// ------------------------------------------------------------------ Story.prototype patches (persistence, reset, ops, clue getter)
const R2_OPS = {
  clue: (R, o) => R.clues.add(String(o.id || 'ev_' + String(o.text || '').slice(0, 12)).replace(/[^\w]/g, '').slice(0, 30), { text: String(o.text || '').slice(0, 220) }),
  topic: (R, o) => R.topics.unlock(String(o.key || '').replace(/[^\w]/g, '').slice(0, 30)),
  worldEvent: (R, o) => R.wev.start(String(o.kind || ''), { by: 'story' }),
  remember: (R, o) => R.mem.add('note', String(o.text || '').slice(0, 140)),
  broadcast: (R, o) => R.places.broadcast(String(o.kind || 'numbers')),
};
Object.assign(OP_FIELDS, { clue: ['id', 'text'], topic: ['key'], worldEvent: ['kind'], remember: ['text'], broadcast: ['kind'] });

{
  const reset0 = Story.prototype.reset, op0 = Story.prototype.op, toJSON0 = Story.prototype.toJSON, fromJSON0 = Story.prototype.fromJSON, onMinute0 = Story.prototype.onMinute, note0 = Story.prototype.note;
  Story.prototype.reset = function (seed) { reset0.call(this, seed); this.r2 = freshR2(); };
  Story.prototype.op = function (o, slots) {
    const R = this.g && this.g.r2, h = R2_OPS[o && o.op];
    if (h) { if (!R) return; if (this.g.capture && (o.op === 'broadcast' || o.op === 'worldEvent')) return; try { h(R, o); } catch (e) { console.warn('r2 op failed', o, e); } return; }
    return op0.call(this, o, slots);
  };
  Story.prototype.toJSON = function () { const j = toJSON0.call(this); j.r2 = this.r2; return j; };
  Story.prototype.fromJSON = function (j) { fromJSON0.call(this, j); if (!j) return; this.r2 = Object.assign(freshR2(), j.r2 || {}); for (const k of ['mem', 'puz', 'wev', 'radio', 'bottles', 'clinic', 'church', 'roles', 'over']) this.r2[k] = Object.assign(freshR2()[k], (j.r2 || {})[k] || {}); };
  Story.prototype.onMinute = function (m) { onMinute0.call(this, m); const R = this.g && this.g.r2; if (R) R.onMinute(m); };
  Story.prototype.note = function (k, t) { note0.call(this, k, t); const R = this.g && this.g.r2; if (R && R.mem) R.mem.fromNote(k, t); };
  Object.defineProperty(Story.prototype, 'clues', { get() { return this.g && this.g.r2 ? this.g.r2.clues.list() : []; }, configurable: true });
}
EVENT_TYPES.push('clue', 'topic', 'world_event');

// ------------------------------------------------------------------ the hub object
export class R2 {
  constructor(g) {
    this.g = g; this.things = new Map(); this.timers = []; this.acc = { s: 0, big: 0 };
    this.mem = installMemory(this); this.clues = installClues(this); this.puzzle = installPuzzle(this); this.wev = installWorldEvents(this); this.places = installPlaces(this);
    this.topics = this.mem.topics; this.endings = this.puzzle.endings;
  }
  get s() { return this.g.story.r2; }
  get day() { return this.g.clock.day; }
  get abs() { return this.g.clock.abs; }
  lang() { return this.g.lang === 'nl' ? 'nl' : 'en'; }
  // a deterministic rng that does not disturb the story's own seeded stream
  rngFor(tag, n = 0) { let h = (this.g.story.seed ^ (n * 2654435761)) >>> 0; for (const ch of String(tag)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0; return rng(h); }
  npc(id) { return this.g.npcs.find(n => n.id === id); }
  alive() { return this.g.npcs.filter(n => n.alive); }
  say(kind, text, who) { this.g.say(kind, text, who); }
  later(sec, fn) { this.timers.push({ at: (this.g.t_ || 0) + sec, fn }); }
  event(kind, detail) { try { window.dispatchEvent(new CustomEvent('from:r2', { detail: Object.assign({ kind }, detail || {}) })); } catch { /* no window */ } }
  onMinute(m) { this.mem.onMinute(m); this.wev.onMinute(m); this.places.onMinute(m); this.puzzle.onMinute(m); this.clues.onMinute(m); }
  update(dt) {
    const g = this.g; for (const t of this.timers.filter(t => t.at <= (g.t_ || 0))) { this.timers.splice(this.timers.indexOf(t), 1); try { t.fn(); } catch (e) { console.warn('r2 timer', e); } }
    this.acc.s += dt; if (this.acc.s < 1) return; const d = this.acc.s; this.acc.s = 0; if (g.state !== 'play' || g.paused) return;
    this.mem.tick(d); this.puzzle.tick(d); this.wev.tick(d); this.places.tick(d);
  }
  // ---- interactables: one handler per thing; computeInteract builds the label, useThing is wrapped below
  addThing(id, x, z, r, label, run, cond) { const it = { id: 'r2:' + id, kind: 'r2', label, x, z, r, r2: id }; this.things.set(id, { it, run, cond }); this.g.world.interactables.push(it); return it; }
  // ---- modal panels (uses the UI layer's modal when present)
  panel(title, render) {
    const X = window.__uiplus, g = this.g; this.closePanel();
    const el = document.createElement('div'); el.className = 'modal upx r2panel'; el.innerHTML = '<div class="panel zoomable" style="max-width:640px;max-height:86vh;overflow:auto"></div>';
    (document.getElementById('ui') || document.body).appendChild(el); const box = el.firstChild; try { document.exitPointerLock && document.exitPointerLock(); } catch { /* */ }
    const draw = () => {
      const r = render(); box.innerHTML = `<h2 style="margin-top:0">${title}</h2><div class="r2body">${r.html || ''}</div><div class="btnrow r2btns" style="margin-top:12px;display:flex;flex-wrap:wrap;gap:6px"></div>`;
      const row = box.querySelector('.r2btns'); const btns = (r.buttons || []).concat([{ label: g.lang === 'nl' ? 'Sluiten' : 'Close', fn: () => 'close', cls: '' }]);
      for (const b of btns) { const e = document.createElement('button'); e.className = 'btn' + (b.cls ? ' ' + b.cls : ''); e.innerHTML = b.label; if (b.disabled) e.disabled = true; if (b.style) e.style.cssText = b.style; e.onclick = () => { const res = b.fn && b.fn(); if (res === 'close') el.close(); else draw(); }; row.appendChild(e); }
    };
    el.close = () => { el.remove(); if (this.cur === el) this.cur = null; try { g.canvas.focus(); } catch { /* */ } }; this.cur = el; el.draw = draw; draw(); return el;
  }
  closePanel() { if (this.cur) { this.cur.close(); } }
  // ---- GM events (director) ----
  gmEvent(e) {
    if (e.type === 'clue') { this.clues.add('gm_' + String(e.key || (e.text || '').slice(0, 10)).replace(/[^\w]/g, '').slice(0, 24), { text: String(e.text || '').slice(0, 220) }); return true; }
    if (e.type === 'topic') { this.topics.unlock(String(e.key || '').replace(/[^\w]/g, '').slice(0, 30)); return true; }
    if (e.type === 'world_event') { if (this.abs - this.s.wev.gmAt < 1440 * 2) return true; this.s.wev.gmAt = this.abs; this.wev.start(String(e.kind || ''), { by: 'gm' }); return true; }
    return false;
  }
}

export function installStoryR2(g) {
  const R = g.r2 = new R2(g); window.__r2 = R;
  // new game / continue: reset UI-side stuff, apply new game+ perks
  { const ng = g.newGame.bind(g); g.newGame = (...a) => { R.closePanel(); const r = ng(...a); try { R.puzzle.onNewGame(); R.places.onNewGame(); } catch (e) { console.warn('r2 newGame', e); } return r; };
    const cg = g.continueGame.bind(g); g.continueGame = (...a) => { R.closePanel(); const r = cg(...a); try { R.places.onNewGame(true); R.puzzle.onNewGame(true); } catch (e) { console.warn('r2 continue', e); } return r; }; }
  // per-frame hook
  { const up = g.update.bind(g); g.update = dt => { const r = up(dt); try { R.update(dt); } catch (e) { if (!R.warned) { R.warned = 1; console.warn('r2 update', e); } } return r; }; }
  // interactables
  { const ut = g.useThing.bind(g); g.useThing = it => {
    if (it && it.kind === 'r2') { const t = R.things.get(it.r2); if (t) { if (t.cond && !t.cond()) return; return t.run(it); } return; }
    const r = ut(it); if (it && it.kind === 'radio') { try { R.places.sheriffRadio(); } catch (e) { console.warn('r2 radio', e); } } return r; }; }
  // escape closes our panel first
  { const es = g.escape.bind(g); g.escape = () => { if (R.cur) { R.closePanel(); return; } return es(); }; }
  // GM: snapshot extras, dir.run extensions, plan memory, offline topic answers
  R.mem.hookDirector(g.dir);
  { const run0 = g.dir.run.bind(g.dir); g.dir.run = e => { if (R.gmEvent(e)) return; return run0(e); }; }
  { const sp = g.storyPlan.bind(g); g.storyPlan = async () => { try { R.mem.dawn(); } catch (e) { console.warn('r2 dawn', e); } return sp(); }; }
  // talking: statements told, promises, topics, recall
  { const tk = g.talk.bind(g); g.talk = async (text, silent) => { const n = g.talking; try { if (n && !silent) R.mem.beforeTalk(n, String(text || '')); } catch (e) { console.warn('r2 beforeTalk', e); } const r = await tk(text, silent); try { if (n && !silent) R.mem.afterTalk(n, String(text || '')); } catch (e) { console.warn('r2 afterTalk', e); } return r; }; }
  // deaths and creature samples
  { const kn = g.killNpc.bind(g); g.killNpc = (n, by) => { const was = n && n.alive; const r = kn(n, by); try { if (was && n && !n.alive) R.mem.onDeath(n, by); } catch { /* */ } return r; };
    const hc = g.hitCreature.bind(g); g.hitCreature = (c, ...a) => { const was = c && c.down > 0; const r = hc(c, ...a); try { if (c && !was && c.down > 0) R.places.onCreatureDown(c); } catch { /* */ } return r; }; }
  // photos from the phone camera (systems agent): window event 'from:photo' { subject }
  window.addEventListener('from:photo', e => { try { R.clues.onPhoto((e && e.detail) || {}); } catch (err) { console.warn('r2 photo', err); } });
  R.puzzle.registerThings(); R.places.registerThings();
  return R;
}
