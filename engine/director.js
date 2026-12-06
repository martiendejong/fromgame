// The Game Master Director. Two layers:
//  1. a local event deck (deterministic-ish, always works offline), driven by tension and the clock;
//  2. an LLM game master (server /api/gm) that gets a compact state snapshot + the player's free text and answers with
//     narration, NPC lines and a list of whitelisted EVENTS. The engine executes only whitelisted events.
// The hidden truth of the world lives only on the server side (pack.hiddenTruth), never in the client UI.
import { fmtTime } from './util.js';

export const EVENT_TYPES = ['rel', 'narrate', 'say', 'knock', 'voice', 'apparition', 'crack', 'radio', 'flag', 'objective', 'tension', 'item', 'blackout', 'npc_go', 'give', 'damage', 'project'];

export class Director {
  constructor(game) { this.g = game; this.log = []; this.pending = false; this.lastCall = -1e9; this.nightFired = new Set(); this.online = null; this.queue = []; }
  // compact snapshot sent to the GM
  snapshot() {
    const g = this.g, p = g.player, pl = g.world.placeAt(p.x, p.z), near = g.npcs.filter(n => n.alive && Math.hypot(n.x - p.x, n.z - p.z) < 25).map(n => n.id);
    return {
      time: { day: g.clock.day, min: Math.round(g.clock.min), text: fmtTime(g.clock.min), sunset: g.pack.clock.sunset, sunrise: g.pack.clock.sunrise, night: g.isNight() },
      player: { where: g.underground ? 'tunnels:' + ((g.world.tunnels.roomAt(p.x, p.z) || {}).name || 'tunnel') : pl ? pl.id : g.world.roadDist(p.x, p.z) < 3 ? 'road' : 'outside', pos: [Math.round(p.x), Math.round(p.z)], inCar: g.inCar, hp: Math.round(p.hp), inside_protected: !!(pl && pl.protected), items: g.items.slice(0, 20) },
      tension: Math.round(g.tension * 100) / 100, creatureFavor: Math.round(g.favor * 10) / 10, creatures: g.creatures.length, nearNpcs: near, flags: g.flags,
      story: g.story.summary(), village: g.settlement.summary(), cast_extra: g.story.castExtra(),
      npcs: g.npcs.map(n => ({ items: (n.items || []).slice(0, 6), trust: Math.round((n.trust || 0) * 10) / 10, name: n.name, id: n.id, alive: n.alive, at: (g.world.placeAt(n.x, n.z) || {}).id || 'outside', mood: n.hostile ? (n.afraid ? 'afraid' : 'hostile') : n.mood, saw: (n.saw || []).slice(-4) })),
      talismans: g.world.talismans.map(t => ({ place: t.place, hp: Math.round(t.hp) })).filter(t => t.hp > 0),
      recent: this.log.slice(-14),
    };
  }
  note(kind, text) { this.log.push({ t: fmtTime(this.g.clock.min), kind, text: String(text).slice(0, 240) }); if (this.log.length > 60) this.log.shift(); }
  // ---- LLM call ----
  async ask(mode, text, npcId, extra) {
    const body = { mode, text, npc: npcId || null, state: this.snapshot(), lang: this.g.lang, extra: extra || null };
    try {
      const r = await fetch('/api/gm', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      if (r.status === 401 && !this.expiredShown) { this.expiredShown = true; this.g.say('system', 'Your sign-in has expired. Reload the page to sign in again (your last saved morning is kept).'); }
      if (!r.ok) throw new Error('http ' + r.status); const j = await r.json(); this.online = !j.offline; return j.offline ? null : j;
    } catch (e) { this.online = false; return null; }
  }
  apply(res) {
    if (!res) return; const g = this.g;
    if (res.narration) g.say('narrator', res.narration);
    for (const s of res.say || []) { const n = g.npcs.find(n => n.id === s.id) || g.extra.find(n => n.id === s.id) || (s.id === 'creature' ? g.talking : null); if (n && n.alive !== false) g.npcSpeak(n, s.text); else if (s.text) g.say('npc', s.text, s.id); }
    for (const e of (res.events || []).slice(0, 6)) this.run(e);
  }
  // execute one whitelisted event
  run(e) {
    const g = this.g; if (!e || !EVENT_TYPES.includes(e.type)) return;
    switch (e.type) {
      case 'rel': { const n = g.npcs.find(n => n.id === e.id); if (n) { n.trust = Math.max(-6, Math.min(6, (n.trust || 0) + Math.max(-3, Math.min(3, +e.trust || 0)))); n.fear = Math.max(-6, Math.min(6, (n.fear || 0) + Math.max(-3, Math.min(3, +e.fear || 0)))); } break; }
      case 'narrate': g.say('narrator', e.text); break;
      case 'say': { const n = g.npcs.find(n => n.id === e.id); if (n) g.npcSpeak(n, e.text); break; }
      case 'knock': g.knockAt(e.place || (g.world.placeAt(g.player.x, g.player.z) || {}).id, e.who, e.text); break;
      case 'voice': g.say('voice', e.text || '...', e.who); g.audio.voice(); break;
      case 'apparition': g.apparition(e.kind || 'girl', e.place, e.near); break;
      case 'crack': g.crackTalisman(e.place || (g.world.placeAt(g.player.x, g.player.z) || {}).id, Math.min(60, +e.amount || 20)); break;
      case 'radio': g.say('radio', e.text); g.audio.radio(); break;
      case 'flag': g.flags[e.key] = e.value ?? true; break;
      case 'objective': g.setObjective(e.text); break;
      case 'tension': g.tension = Math.max(0, Math.min(1, g.tension + (+e.delta || 0))); break;
      case 'item': if (e.name && !g.items.includes(e.name)) { g.items.push(e.name); g.say('system', '+ ' + e.name); } break;
      case 'blackout': g.blackout(+e.seconds || 8); break;
      case 'damage': if (e.place) g.settlement.damage(e.place, Math.min(60, +e.amount || 20)); break;
      case 'project': g.settlement.startProject(['greenhouse', 'watchtower', 'woodshed'].includes(e.kind) ? e.kind : undefined); break;
      case 'give': { const n = g.npcs.find(n => n.id === e.id); if (n && n.alive && e.name) g.transfer(n, String(e.name), e.to); break; }
      case 'npc_go': { const n = g.npcs.find(n => n.id === e.id); if (n) n.override = { place: e.place, until: g.clock.abs + (+e.minutes || 30) }; break; }
    }
  }
  // ---- offline deck: night events ----
  // called once per game minute while it is night; fires a few events per night, scaled by tension
  nightTick() {
    const g = this.g, c = g.clock, minute = c.min < g.pack.clock.sunrise ? c.min + 1440 : c.min, t0 = g.pack.clock.sunset + 1440 * 0; const key = c.day + ':' + Math.floor(minute / 45);
    if (this.nightFired.has(key)) return; if (Math.random() > 0.35 + g.tension * 0.4) return; this.nightFired.add(key);
    const pl = g.world.placeAt(g.player.x, g.player.z), place = pl && pl.protected ? pl.id : null, deck = [];
    if (place) deck.push(() => g.knockAt(place), () => g.knockAt(place, 'a familiar voice'), () => g.crackTalisman(place, 8 + Math.random() * 10), () => g.apparition('girl', place), () => g.say('narrator', g.t('creak')), () => g.blackout(6));
    deck.push(() => g.say('radio', g.t('radio_static')), () => g.say('voice', g.t('voice_name')), () => g.apparition('creature'));
    deck[Math.floor(Math.random() * deck.length)](); g.tension = Math.min(1, g.tension + 0.08);
  }
}
