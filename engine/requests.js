// What people do when you ask them for something: keys, food, bandages, planks, fuel, or to repair / grow / build. Deterministic rules so it works with or without the LLM.
const pick = a => a[Math.floor(Math.random() * a.length)];
export const holderOf = (g, v) => g.npcs.find(n => (n.items || []).includes('Keys: ' + v.label)) || null;
function vehicleFor(g, t) {
  const cand = g.vehicles.filter(v => v.id !== 'car_player'); if (!cand.length) return null; const P = g.inCar ? g.car : g.player;
  const byWord = cand.find(v => v.label.toLowerCase().split(/[\s']+/).some(w => w.length > 3 && t.includes(w)));
  return byWord || cand.slice().sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
}
export function decideGive(g, n, item, own) {
  if (n.hostile || n.afraid) return { ok: false, line: pick(['Stay away from me.', 'I am not giving you anything.']) };
  const trust = n.trust || 0, tr = n.cast.traits || ''; let need = item.startsWith('Keys') ? (own ? 2.5 : 1.5) : 0.4;
  if (/suspicious|controlling|hoards|offers nothing/i.test(tr)) need += 1; if (/kind|naive|trusts|gentle/i.test(tr)) need -= 1;
  const P = g.inCar ? g.car : g.player, late = g.isNight() || g.clock.min > g.pack.clock.sunset - 40, exposed = !g.world.placeAt(P.x, P.z) && late; if (exposed && item.startsWith('Keys')) need -= 1.5; if (g.flags.rampage) need += 3; if (g.flags.hunger) need += 0.5;
  if (trust >= need) return { ok: true, line: exposed ? pick(['You will not last the night out here. Take them. Bring it back.', 'Go. Get to shelter. I will want it back.']) : pick(['Take them. Bring it back in one piece.', 'Fine. Do not make me regret it.', 'You have earned that much. Be careful with it.']) };
  return { ok: false, line: trust < need - 2.5 ? pick(['No.', 'Not a chance.', 'You are a stranger. No.']) : pick(['I do not know you well enough yet. Help the people here and ask me again.', 'Earn it first. Then ask me.', 'Not now. Give me a reason to trust you.']) };
}
export function handleRequest(g, n, raw) {
  const t = String(raw || '').toLowerCase(), has = re => re.test(t), S = g.settlement, P = g.player;
  if (!n || !n.alive || n.id === 'creature' || n.hostile && n.afraid) return null;
  { const pr = g.play && g.play.request(n, t); if (pr) return pr; }   // ride along, drive me, barter, fix the car (engine/play.js)
  // ---- keys ----
  if (has(/\b(keys?|sleutels?)\b/)) {
    const v = vehicleFor(g, t); if (!v) return 'There is no car here to talk about.'; const holder = holderOf(g, v), name = 'Keys: ' + v.label;
    if (!holder) return `Nobody seems to have the keys of the ${v.label}. They might be lying somewhere.`; if (holder !== n) return holder.alive ? `${holder.name} keeps those. Ask ${holder.name}.` : `${holder.name} had them. Look on the body.`;
    const d = decideGive(g, n, name, v.owner === n.id); if (d.ok) { g.transfer(n, name, 'player'); g.dir.note('act', `${n.id} gave the keys of ${v.label}`); } return d.line;
  }
  // ---- things to carry ----
  const ask = has(/\b(give|have|need|get|bring|got|any|spare|geef|heb|nodig)\b|can i|could i|may i|do you/);
  const want = (re, name) => ask && has(re) ? name : null;
  const item = want(/bandage|medic|heal|wound/, 'Bandages') || want(/\b(food|eat|hungry|meal|soup|sandwich)\b|honger|eten/, 'Hot meal') || want(/plank|wood|board/, 'Planks') || want(/\bfuel|gas|petrol|diesel/, 'Fuel can');
  if (item) {
    const own = (n.items || []).includes(item); let source = own ? 'own' : null;
    if (!own && S) { if (item === 'Bandages' && n.cast.skill === 'medicine' && (S.stock.Bandages || 0) >= 1) source = 'stock'; else if (item === 'Hot meal' && (n.cast.skill === 'cooking' || n.cast.home === 'diner') && S.meals >= 1) source = 'stock'; else if (item === 'Planks' && n.cast.skill === 'repair' && S.materials >= 2) source = 'stock'; else if (item === 'Fuel can' && n.cast.skill === 'mechanic') source = 'stock'; }
    if (!source) return pick([`I have no ${item.toLowerCase()} to spare.`, `Sorry, I do not have any ${item.toLowerCase()}.`]);
    const d = decideGive(g, n, item, false); if (!d.ok) return d.line + (g.play ? g.play.tradeHint(n) : '');
    if (source === 'own') n.items.splice(n.items.indexOf(item), 1); else if (item === 'Bandages') S.stock.Bandages -= 1; else if (item === 'Hot meal') S.meals -= 1; else if (item === 'Planks') S.materials -= 2;
    g.items.push(item); g.say('system', '+ ' + item); g.dir.note('act', `${n.id} gave ${item}`); return d.line;
  }
  // ---- work ----
  if (S && has(/\b(repair|fix|mend|rebuild|broken|damaged|herstel|repareer)\b/)) {
    if (n.cast.skill !== 'repair') { const c = S.workers('repair')[0]; return c ? `That is ${c.name}'s work. Ask ${c.name}.` : 'I do not know how to fix things. Nobody here does, right now.'; }
    const dmg = Object.values(g.world.places).filter(p => p.size && (p.integrity ?? 100) < 90).sort((a, b) => a.integrity - b.integrity)[0]; if (!dmg) return 'Nothing is broken that I can see.'; n.job = { type: 'fix', x: dmg.doorOut[0], z: dmg.doorOut[1], ref: dmg }; n.override = { pos: [n.job.x, n.job.z], until: g.clock.abs + 90 }; n.destKey = null; return `All right. I will start with ${dmg.name.en}.`;
  }
  if (S && has(/\b(plant|grow|farm|harvest|crops?|vegetables?)\b/)) { if (n.cast.skill !== 'farming') return 'I am no farmer. Ask someone who is.'; const j = S.jobTarget(n); n.job = j; if (j) { n.override = { pos: [j.x, j.z], until: g.clock.abs + 90 }; n.destKey = null; } return 'The field needs me. I am on it.'; }
  if (S && has(/\b(build|construct|greenhouse|tower|shed)\b/)) { if (n.cast.skill !== 'repair') return 'Ask a carpenter.'; if (S.materials < 4) return 'We need more wood first.'; const pr = S.startProject(); return pr ? `Good idea. We will build a ${pr.kind}.` : 'There is no room left to build.'; }
  return null;
}
// shouting for keys next to a car: the person who holds them (if near) answers
export function shoutRequest(g, text) {
  const t = String(text || '').toLowerCase(); if (!/\b(keys?|sleutels?)\b/.test(t)) return false; const v = vehicleFor(g, t); if (!v) return false; const h = holderOf(g, v), P = g.inCar ? g.car : g.player;
  if (!h || !h.alive || Math.hypot(h.x - P.x, h.z - P.z) > 40) { g.say('narrator', h ? `${h.name} is too far away to hear you.` : 'Nobody answers.'); return true; }
  const r = handleRequest(g, h, text); if (r) g.npcSpeak(h, r); return true;
}
