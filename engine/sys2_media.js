// Systems II: the handheld radio (village talk, static, numbers) and the phone camera (photos with a subject, album in g.photos).
// Window event 'from:photo' { subject, ... } is dispatched for the story agent; the same note goes to the director log.
import { isPhone } from './sys2_data.js';
const pick = a => a[Math.floor(Math.random() * a.length)];
export const CHANNELS = [{ id: 'village', name: 'Channel 1 · village talk', mhz: '88.4' }, { id: 'static', name: 'Channel 2 · static', mhz: '97.1' }, { id: 'numbers', name: 'Channel 3 · numbers', mhz: '103.7' }];

export class Media {
  constructor(S) {
    this.S = S; this.reset(); this.snapNext = null;
    const g = S.g, fx = g.fx; if (fx && fx.render) { const o = fx.render.bind(fx); fx.render = (...a) => { const r = o(...a); if (this.snapNext) this.capture(); return r; }; }
  }
  reset() { this.on = false; this.ch = 0; this.nextT = 8; this.digits = []; g_photos(this.S, []); this.flashEl = null; this.photoCd = 0; }
  toJSON() { return { on: this.on, ch: this.ch, photos: this.S.g.photos }; }
  fromJSON(j) { this.reset(); if (!j) return; this.on = !!j.on; this.ch = j.ch | 0; g_photos(this.S, Array.isArray(j.photos) ? j.photos.slice(-40) : []); }
  toggle() { const S = this.S; if (!S.have('Radio')) { S.say('You have no radio.'); return false; } if (S.items.durOf('Radio') <= 0) { S.say('The radio is broken.'); return false; } this.on = !this.on; this.nextT = 2; S.say(this.on ? `The radio crackles on. ${CHANNELS[this.ch].name}.` : 'You switch the radio off.'); if (this.on) S.g.audio.noiseBurst && S.g.audio.noiseBurst(0.4, 3000, 0.08); return true; }
  tune(dir) { const S = this.S; if (!this.on) { S.say('Switch the radio on first.'); return; } this.ch = (this.ch + (dir || 1) + CHANNELS.length) % CHANNELS.length; this.nextT = 1.2; S.say(`Tuned to ${CHANNELS[this.ch].name} (${CHANNELS[this.ch].mhz}).`); S.g.audio.noiseBurst && S.g.audio.noiseBurst(0.3, 2500, 0.08); }
  update(dt, dm) {
    const S = this.S, g = S.g; this.photoCd = Math.max(0, this.photoCd - dt); if (!this.on || g.talking || g.dead) return;
    if (!S.have('Radio')) { this.on = false; return; } this.nextT -= dt; if (this.nextT > 0) return;
    const c = CHANNELS[this.ch].id, P = g.player, cr = g.nearestCreature ? g.nearestCreature(P.x, P.z, 45) : null, night = g.isNight(); this.nextT = 14 + Math.random() * 16; if (S.items.hasDur('Radio')) S.items.wear('Radio', 0.15);
    if (cr && night && Math.random() < 0.7) { this.line('static', pick(['Kkkshhh... it is... kkkk... close...', '...sshhhh... do not... shhh... answer it...', 'kssh.. they are listening kssh..'])); g.audio.noiseBurst && g.audio.noiseBurst(0.7, 2000, 0.12); return; }
    if (c === 'village') this.line('radio', this.villageLine()); else if (c === 'static') { g.audio.noiseBurst && g.audio.noiseBurst(1.1, 1800, 0.1); if (Math.random() < 0.3) this.line('static', pick(['...kshhh... ...kkk... (someone is breathing)', '...is anybody... kkkk... sunrise... kkkk', '(a faint music box, then nothing)'])); else S.g.dir.note('radio', 'static'); }
    else this.line('radio', this.numbers());
  }
  line(kind, text) { const S = this.S; S.g.say('radio', text); S.g.dir.note('radio', `[${CHANNELS[this.ch].name}] ${text}`); S.emit('radio', { channel: CHANNELS[this.ch].id, text }); }
  villageLine() {
    const g = this.S.g, npcs = g.npcs.filter(n => n.alive && !n.hostile), n = npcs.length ? pick(npcs) : { name: 'Somebody' }, pl = Object.values(g.world.places).filter(p => p.name && p.size), p = pl.length ? pick(pl) : { name: { en: 'town' } }, set = g.settlement, news = set && set.news.length ? set.news[set.news.length - 1].text : null, night = g.isNight();
    const pool = [`${n.name} here. Checking in from ${p.name.en}. All quiet.`, `Reminder: be inside before sunset. Doors shut, talismans checked.`, news ? `Village notice: ${news}` : 'Village notice: the pump at the diner is working again.', night ? `Stay in. Somebody saw lights out by the road again.` : `Anyone seen ${pick(npcs.length ? npcs : [n]).name}? They were heading for ${p.name.en}.`, `Food count says ${Math.round(set ? set.meals + set.food : 10)} portions left. Ration carefully.`];
    if (g.flags.hunger) pool.push('We are short on food. If you find any, bring it to the diner.'); return pick(pool);
  }
  numbers() { const d = []; for (let i = 0; i < 6; i++) d.push(Math.floor(Math.random() * 10)); const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']; this.digits = d; try { this.S.g.audio.noiseBurst && this.S.g.audio.noiseBurst(0.25, 900, 0.1); } catch { /* audio */ } return d.map(x => words[x]).join('. ') + '. ' + pick(['Repeat.', 'Again.', 'Listen.']); }
  // ---- phone camera
  hasPhone() { return this.S.g.items.some(isPhone); }
  subjectInFront() {
    const g = this.S.g, P = g.inCar ? g.car : g.player, yaw = g.camYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = null, bs = 1e9;
    const consider = (type, o, name, id, maxD = 28) => { const dx = o.x - P.x, dz = o.z - P.z, d = Math.hypot(dx, dz); if (d > maxD || d < 0.5) return; const cos = (dx * fx + dz * fz) / d; if (cos < 0.82) return; const score = d * (2 - cos); if (score < bs) { bs = score; best = { type, id, name, x: o.x, z: o.z, dist: Math.round(d) }; } };
    for (const c of g.creatures) if (!c.dead) consider('creature', c, 'a creature', c.bk || 'creature', 35); for (const n of g.npcs) if (n.alive && !n.ride) consider('person', n, n.name, n.id, 22);
    for (const v of [g.car, ...g.vehicles]) consider('vehicle', v, v.label || 'a car', v.id, 24); for (const gr of g.graves || []) consider('grave', gr, 'the grave of ' + gr.name, 'gr' + gr.id, 14);
    for (const id in g.world.places) { const p = g.world.places[id]; if (!p.at || !p.name) continue; consider('place', { x: p.at[0], z: p.at[1] }, p.name.en, id, p.size ? 45 : 30); }
    for (const t of this.S.world.things) if (t.photo && t.state !== 'hidden') consider('clue', t, t.photo, t.id, 10);
    for (const f of this.S.fire.fires) consider('fire', f, 'a fire', 'fire' + f.id, 20); return best || { type: 'landscape', id: 'view', name: 'the view', x: P.x, z: P.z, dist: 0 };
  }
  photo() {
    const S = this.S, g = S.g; if (!this.hasPhone()) { S.say('You have no phone.'); return false; } if (this.photoCd > 0) return false; this.photoCd = 1.2; if (g.photos.length >= 40) g.photos.shift();
    const sub = this.subjectInFront(), night = g.isNight(), P = g.inCar ? g.car : g.player, ph = { id: 'p' + Date.now().toString(36), day: g.clock.day, min: Math.round(g.clock.min), x: Math.round(P.x), z: Math.round(P.z), subject: sub, night, flash: night, thumb: null, clue: sub.type === 'creature' || sub.type === 'clue' };
    g.photos.push(ph); this.flash(); this.snapNext = ph; if (night) { g.makeNoise && g.makeNoise(P.x, P.z, 16); } if (g.audio && g.audio.noiseBurst) g.audio.noiseBurst(0.05, 4000, 0.1);
    S.say(`Click. Photo of ${sub.name}${night ? ' (the flash lights you up)' : ''}.`); g.dir.note('photo', `took a photo of ${sub.name} (${sub.type})`);
    try { window.dispatchEvent(new CustomEvent('from:photo', { detail: { subject: sub, photo: ph.id, day: ph.day, clue: ph.clue, night } })); } catch { /* no window */ } S.emit('photo-taken', { subject: sub }); S.skills.gain('foraging', 0.5); return ph;
  }
  capture() {
    const ph = this.snapNext; this.snapNext = null; if (!ph) return;
    try { const c = this.S.g.canvas, w = 160, h = Math.round(160 * c.height / Math.max(1, c.width)), t = document.createElement('canvas'); t.width = w; t.height = h; t.getContext('2d').drawImage(c, 0, 0, w, h); ph.thumb = t.toDataURL('image/jpeg', 0.55); } catch { ph.thumb = null; }
  }
  flash() { const S = this.S; try { const el = S.ui.flashEl; if (!el) return; el.style.transition = 'none'; el.style.opacity = 0.85; requestAnimationFrame(() => { el.style.transition = 'opacity .45s'; el.style.opacity = 0; }); } catch { /* ui */ } }
  albumHtml() {
    const g = this.S.g, ph = g.photos || []; if (!ph.length) return `<div class="dim" style="margin-top:10px">Photo album: empty. Use the phone (E) to take pictures.</div>`;
    return `<div class="dim" style="margin-top:10px">Photo album (${ph.length})</div><div style="display:flex;flex-wrap:wrap;gap:6px">` + ph.slice(-12).reverse().map(p => `<figure style="margin:0;width:120px;font-size:11px">${p.thumb ? `<img src="${p.thumb}" width="120" style="display:block;border:1px solid #555">` : '<div style="width:120px;height:70px;background:#222;border:1px solid #555"></div>'}<figcaption>${esc(p.subject.name)}${p.clue ? ' ★' : ''} · day ${p.day}</figcaption></figure>`).join('') + '</div>';
  }
}
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function g_photos(S, v) { S.g.photos = v; }
