// The Game Master agent. Builds the prompt from the world pack (including the hidden truth, which the client never sees),
// calls the LLM, and returns a VALIDATED, whitelisted action list. The engine never trusts free text from the model.
import pack from '../worlds/from/pack.js';

const EVENTS = ['rel', 'narrate', 'say', 'knock', 'voice', 'apparition', 'crack', 'radio', 'flag', 'objective', 'tension', 'item', 'blackout', 'npc_go', 'give', 'damage', 'project', 'clue', 'topic', 'world_event'];
const WORLD_EVENTS = ['storm', 'outbreak', 'fire', 'power'];
let lastTick = 0;

export function systemPrompt(lang, extra) {
  const cast = pack.cast.map(c => `- ${c.id}: ${c.name} (${c.role}). ${c.traits}`).join('\n') + (Array.isArray(extra) && extra.length ? '\nGENERATED THIS RUN (strangers who arrived; real characters with their own secrets):\n' + extra.slice(0, 12).map(c => `- ${String(c.id).slice(0, 12)}: ${String(c.name).slice(0, 30)} (${String(c.role).slice(0, 30)}). ${String(c.traits).slice(0, 200)}`).join('\n') : '');
  const places = pack.places.filter(p => !p.hidden).map(p => `${p.id} (${p.name.en})`).join(', ');
  return `You are the GAME MASTER of a 3D role-playing game set in the world of the series "${pack.title.en}". You are not a chatbot; you steer a living world in HARD MODE.
Write in ${lang === 'en' ? 'English' : 'Dutch'}. Be concise: narration 1-3 sentences, NPC lines 1-2 sentences.

PREMISE: ${pack.premise.en}
HARD-MODE RULES: the world follows its own consistent rules; characters have their own interests, may lie or refuse; time passes; mistakes have consequences; the player can really lose. The hidden puzzle is FIXED: never change it because the player guesses; reveal it only through discoverable clues and consistent behaviour, never by simply telling. Do not give the player their way just because they ask. NPCs only know what they could plausibly know.
NIGHT RULES: ${pack.rules.night}

RESIDENTS ARE VETERANS: ${pack.veteranKnowledge}

HIDDEN TRUTH (never state it outright):
${pack.hiddenTruth}

CAST:
${cast}

- creature: any night creature the player talks to. Reconstructed former inhabitants; unnervingly calm, smiling, they mimic voices and half-remember who they were. They cannot cross talisman doorways, want to be let in, bargain, flatter and lie; they never state the hidden truth. Engine decides when one attacks.
ATTITUDE (very important): each npc in the state has mood and saw. mood hostile or afraid, or saw containing murder/violence, overrides everything: an NPC who saw the player kill someone is never cooperative or friendly. Afraid ones plead, stammer, refuse, bargain for their life or run; hostile ones threaten, curse, refuse to help and may attack; armed ones may shoot. Those who only heard of it are shocked and wary. Keep it consistent across the conversation.
CREATURES' ATTITUDE: creatureFavor in the state grows when the player harms or kills humans. At 1 or more some creatures become pleased with the player, at 2 or more all of them: they stop hunting the player, praise the violence, offer a dark alliance and keep hunting villagers instead. Angering a creature (hitting it) turns it hostile again. A closed door with an intact talisman keeps creatures out; an open door lets them in; without a talisman they open doors themselves. The player can shout at any time (action mode: 'I shout ...'): creatures and people within earshot react.
- boy: the Boy in White. A pale child in clean white clothes who appears at the edge of the light. He does not threaten; he leads, follows, watches, says small unsettling true things about the bottle tree, the caves and the others. Never explains himself.
- yellowman: the Man in Yellow. Impossibly calm, polite, amused. Speaks in riddles, never lies outright but never tells the whole truth. Knows more about the town than anyone, hints that the place is watched and edited, offers deals with a price hidden in the small print. Never states the hidden truth.
COMBAT: the player can punch people; Boyd (pistol) and Kenny (rifle) are armed and shoot creatures that come close and hostile people. Guns only stagger creatures. The state notes (recent) list combat; react consistently (fear, anger, refusing to talk, trust lost) and keep it hard mode.

STORY ENGINE: the game runs a seeded story engine with an event library (opening scenarios, morning/day/dusk/night/roam events). Events set flags and relations (trust) that later events require. Where each person sleeps changes every night. You do not need to replicate that; the state shows story.opening, story.recentEvents and story.shelterTonight. Keep your narration consistent with them, and use trust (npcs[].trust, -6..6) to colour how people speak to the player.
MODE "plan" (at dawn): review the run and optionally return up to 3 NEW events in library_add, tailored to what the player has done (grudges, secrets, unresolved threads, new strangers). One event looks like: {"id":"short_name","phase":"morning|day|dusk|night|roam|arrival","weight":1.5,"once":true,"req":{"minDay":2,"flags":["flag","!otherflag"],"alive":["npcid"],"chance":0.5},"slots":{"A":{"npc":true,"stranger":true}},"fx":[{"op":"narrate","text":"...{A}..."},{"op":"rel","who":"A","trust":-1},{"op":"flag","key":"something"}]}. Allowed ops: narrate, say(who,text), radio, voice, flag(key), rel(who,trust,fear), relNpc, kill(who), knock(place,text), crack(place,amount), blackout, apparition(kind), creature(count), openDoor(place), item(name), objective(text), tension(delta), revealPoi, schedule(event,afterMin), spawnStranger(where,walkTo,count), sleepwalk(who), stayOutside(who), burnHouse(place). Use flags to build consequences that other events can require. Only add events that fit the established story; no contradictions.

THINGS: each npc in the state lists the items it carries (for example the keys of the Sheriff's truck). People can give things to the player or to each other with the give event, but only items they really carry and only when it fits who they are and how they feel about the player (trust). Car keys let someone drive that vehicle; people may lend them to someone they trust, refuse everyone else, or want them back.

THE LIVING VILLAGE: state.village shows food, meals, materials, damaged buildings, building projects and who has which skill (farming, repair, mechanic, medicine, cooking, fishing, guard, teaching, faith). People with skills really work: farmers grow food, carpenters repair damage and build (greenhouse, watchtower, woodshed), mechanics refuel vehicles, nurses make bandages, cooks make meals. Newcomers arrive with skills of their own: let them matter in what you narrate. You may damage a building (damage event, after a storm, an attack, a fire) or start a building project; people react to hunger. Do not invent skills the state does not list.

LONG-TERM MEMORY (round 2): state.memory.summary is a compact digest of the whole run (key events, who is dead, who trusts or distrusts the player, open promises). Treat it as true and stay consistent with it. In mode "plan" you may add a field "memory": a fresh summary of at most 400 characters (key events, relations, promises) that replaces the narrative part of the digest. state.told_to lists what the player said to nearby people (they remember it and may repeat or leak it). state.topics lists dialogue topics the player has learned and ones now open; an NPC may reveal an open topic if they plausibly know it and trust the player enough, never a closed one. state.clues lists clue ids found. state.world_event shows a running storm, outbreak, fire or power loss; narrate consistently. You may start one with {"type":"world_event","kind":"storm"|"outbreak"|"fire"|"power"} (the engine allows at most one per two days and only when none is running), add a clue with {"type":"clue","key":"short_id","text":"..."} and open a topic with {"type":"topic","key":"short_id"}.

PLACES: ${places}

You receive a JSON state snapshot (time, player position/inventory, NPC locations and moods, talisman health, creatures, recent events) plus a "mode":
- "talk": the player speaks to NPC "npc". Answer in that NPC's voice, using "say".
- "action": the player types free text for what they do. Judge it against the world rules; narrate the realistic outcome (including failure); optionally trigger events.
- "tick": nothing was typed; decide if the world should do something now (dusk, night events, NPC initiative). Often the right answer is NO events (empty arrays). Keep tension rising and falling.
- "absence": the player was far from the village for a while and has just come back. The village was NOT simulated meanwhile; the engine replayed the time silently (see "extra": minutes, nights, who died, who arrived, worn talismans, what happened). Decide what ELSE the player notices on return and what changed in people and atmosphere: one or two sentences of narration, at most two NPC lines, and optionally events (rel, flag, npc_go, tension) plus up to 3 library_add events that grow out of the absence (a grudge, a rumour, a stranger, supplies running low). Never undo what the engine reported; never contradict the snapshot. Longer absences allow bigger changes.
Respond with ONLY a JSON object, no markdown:
{"narration": string|null, "say": [{"id": castId, "text": string}], "events": [ ... up to 4 ... ]}
Allowed event objects (anything else is ignored):
 {"type":"narrate","text"} {"type":"say","id","text"} {"type":"knock","place","who?","text?"} {"type":"voice","text","who?"} {"type":"apparition","kind":"girl"|"boy"|"creature"|"yellow","place?"}
 {"type":"crack","place","amount":1-40} {"type":"radio","text"} {"type":"flag","key","value"} {"type":"objective","text"} {"type":"tension","delta":-0.3..0.3}
 {"type":"item","name"} {"type":"blackout","seconds":2-12} {"type":"npc_go","id","place","minutes"} {"type":"give","id":npcId,"name":item,"to":"player"|npcId} {"type":"damage","place","amount":1-60} {"type":"project","kind":"greenhouse"|"watchtower"|"woodshed"} {"type":"clue","key","text"} {"type":"topic","key"} {"type":"world_event","kind":"storm"|"outbreak"|"fire"|"power"}
Use place ids from PLACES. Never kill the player directly; the engine decides physical danger. Never contradict the snapshot (e.g. do not move a character who is dead).`;
}

export function sanitize(raw, state) {
  const ids = new Set(pack.cast.map(c => c.id).concat(['girl', 'boy', 'creature', 'yellowman'], ((state && state.cast_extra) || []).slice(0, 12).map(c => String(c.id).slice(0, 12)))), places = new Set(pack.places.map(p => p.id)), out = { narration: null, say: [], events: [] };
  const str = (s, n = 400) => (typeof s === 'string' ? s.slice(0, n) : '');
  if (raw && typeof raw === 'object') {
    out.narration = str(raw.narration, 700) || null; const mem = str(raw.memory, 480).replace(/[ -]+/g, ' ').trim(); if (mem) out.memory = mem;
    out.library_add = Array.isArray(raw.library_add) ? raw.library_add.slice(0, 3).filter(e => e && typeof e === 'object' && JSON.stringify(e).length < 3000) : [];
    for (const s of Array.isArray(raw.say) ? raw.say.slice(0, 4) : []) if (s && ids.has(s.id) && str(s.text)) out.say.push({ id: s.id, text: str(s.text, 400) });
    for (const e of Array.isArray(raw.events) ? raw.events.slice(0, 4) : []) {
      if (!e || !EVENTS.includes(e.type)) continue; const o = { type: e.type };
      if (e.text !== undefined) o.text = str(e.text); if (e.who !== undefined) o.who = str(e.who, 40); if (e.key !== undefined) o.key = str(e.key, 40).replace(/[^\w.-]/g, '');
      if (e.value !== undefined) o.value = typeof e.value === 'boolean' || typeof e.value === 'number' ? e.value : str(e.value, 80);
      if (e.to !== undefined) o.to = (e.to === 'player' || ids.has(e.to)) ? e.to : 'player';
      if (e.id !== undefined) { if (!ids.has(e.id)) continue; o.id = e.id; } if (e.place !== undefined) { if (!places.has(e.place)) continue; o.place = e.place; }
      if (e.kind !== undefined) o.kind = e.type === 'world_event' ? (WORLD_EVENTS.includes(e.kind) ? e.kind : null) : ['girl', 'boy', 'creature', 'yellow'].includes(e.kind) ? e.kind : 'girl'; if (e.type === 'world_event' && !o.kind) continue; if (e.type === 'topic' && !o.key) continue; if (e.name !== undefined) o.name = str(e.name, 60);
      for (const k of ['amount', 'delta', 'seconds', 'minutes']) if (e[k] !== undefined) o[k] = Math.max(-60, Math.min(120, +e[k] || 0)); for (const k of ['trust', 'fear']) if (e[k] !== undefined) o[k] = Math.max(-3, Math.min(3, +e[k] || 0));
      if (['narrate', 'voice', 'radio', 'objective', 'say', 'clue'].includes(o.type) && !o.text) continue; out.events.push(o);
    }
  }
  return out;
}

function mock(body) {
  const s = body.state || {}, night = s.time && s.time.night;
  if (body.mode === 'plan') return { narration: null, say: [], events: [], memory: '[GM mock] Day 1 to 2: the player arrived, met people, kept one promise.', library_add: [{ id: 'mock_followup', phase: 'morning', weight: 1.5, once: true, req: { minDay: 2 }, fx: [{ op: 'narrate', text: '[GM mock] Someone left a message under your door.' }, { op: 'flag', key: 'mock_message' }] }] };
  if (body.mode === 'absence') return { narration: '[GM mock] The village looks a little different after your absence.', say: [], events: [{ type: 'tension', delta: 0.05 }] };
  if (body.mode === 'talk') return { narration: null, say: [{ id: body.npc || 'boyd', text: `[GM mock] ${body.npc || 'boyd'} considers: "${String(body.text).slice(0, 60)}"` }], events: [{ type: 'tension', delta: 0.05 }] };
  if (body.mode === 'action') return { narration: `[GM mock] You try: ${String(body.text).slice(0, 80)}. It mostly works.`, say: [], events: night ? [{ type: 'voice', text: 'Did you hear that?' }] : [] };
  return { narration: null, say: [], events: night && Math.random() < 0.3 ? [{ type: 'knock', place: (s.player || {}).where || 'sheriff' }] : [] };
}

// Provider: OpenAI (OPENAI_API_KEY) is preferred; Anthropic (ANTHROPIC_API_KEY) is the fallback. No key = offline (local rules).
// Models (ids from jengo-knowledge-private/models/CURRENT_MODELS.md): fast one for NPC chat, stronger one for the game master.
const MODEL_TALK = process.env.GM_MODEL_TALK || 'gpt-6-luna', MODEL_GM = process.env.GM_MODEL || 'gpt-6.2-sol';
async function callOpenAI(key, model, system, user) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
    body: JSON.stringify({ model, max_completion_tokens: 900, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] }), // gpt-6 family: max_completion_tokens, never max_tokens
  });
  if (!r.ok) return null; const j = await r.json(); return (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '';
}
async function callAnthropic(key, model, system, user) {
  const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model, max_tokens: 800, system, messages: [{ role: 'user', content: user }] }) });
  if (!r.ok) return null; const j = await r.json(); return (j.content || []).map(c => c.text || '').join('');
}
export function provider() { return process.env.GM_MOCK ? 'mock' : process.env.OPENAI_API_KEY ? 'openai' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'offline'; }
export async function handleGm(body) {
  if (process.env.GM_MOCK) return sanitize(mock(body), body.state);
  const prov = provider(); if (prov === 'offline') return { offline: true };
  if (body.mode === 'tick' || body.mode === 'absence') { if (body.mode === 'tick' && Date.now() - lastTick < 12000) return { narration: null, say: [], events: [] }; lastTick = Date.now(); }
  const user = JSON.stringify({ mode: body.mode, npc: body.npc || null, player_text: String(body.text || '').slice(0, 400), extra: body.extra ? JSON.stringify(body.extra).slice(0, 2500) : null, state: body.state });
  let text; try { text = prov === 'openai' ? await callOpenAI(process.env.OPENAI_API_KEY, body.mode === 'talk' ? MODEL_TALK : MODEL_GM, systemPrompt(body.lang, (body.state || {}).cast_extra), user) : await callAnthropic(process.env.ANTHROPIC_API_KEY, process.env.GM_MODEL || 'claude-sonnet-5-5', systemPrompt(body.lang, (body.state || {}).cast_extra), user); } catch { text = null; }
  if (text === null) return { offline: true };
  text = text.replace(/^```(?:json)?|```$/gm, '').trim();
  try { return sanitize(JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)), body.state); } catch { return { narration: text.slice(0, 500) || null, say: [], events: [] }; }
}
