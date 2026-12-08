// DOM overlay (HUD, log, dialogue, title, death) and a tiny generative audio engine.
export const STR = {
  nl: {
    title: 'FROM', sub: 'Een 3D-rollenspel in de wereld van de serie. Een game master-agent stuurt het spel bij op basis van wat jij doet.',
    start: 'Nieuw spel', cont: 'Doorgaan', controls: 'WASD lopen/rijden · muis kijken (klik op het spel) · Y roepen · H snel roepen · spatie springen · klik of V aanvallen · K schoppen · 1/2/3 vuist/pistool/geweer · G / rechtermuis schieten · B verband · F gebruiken/pakken/praten · R vasthouden: talisman versterken · X talisman neerzetten · Z slapen · L zaklamp · Enter: schrijf wat je doet · Esc terug · Tab: dagboek · M kaart · I rugzak · C sluipen',
    day: 'Dag', sunsetIn: 'Zonsondergang over', night: 'NACHT', min: 'min', items: 'Spullen', fuel: 'Brandstof', hp: 'Gezondheid',
    talkTo: 'Praat met', enterCar: 'Stap in de auto', exitCar: 'Stap uit', pray: 'Houd vast: talisman versterken', sleep: 'Slapen (Z)', placeholder: 'Wat doe je? (Enter sturen, Esc terug)', talkPh: 'Zeg of vraag iets... (Esc = terug naar het spel)',
    dead: 'Je bent dood.', edgeWarn: 'De bomen staan hier dicht en vreemd. Het licht is vlak en grijs geworden en elk geluid klinkt gedempt. Verder laat het dorp je niet gaan.', edgeFoot: 'De bomen sluiten zich tot het licht egaal wit is. Je loopt heel lang. Dan, zonder te hebben gedraaid, voel je een weg onder je voeten en ligt het dorp voor je.', edgeCar: 'De mist slikt de koplampen in. De weg wordt smaller en smaller. Als het opklaart rijd je het dorp weer binnen, vanaf dezelfde kant.', deadShot: 'Je bent neergeschoten.', deadDoor: 'Je liet de deur open staan. Ze liepen zo naar binnen.', deadBeat: 'Je bent doodgeslagen.', carry: 'Talisman', deadWhy: 'De wezens hebben je gevonden. Buiten, in het donker, is niemand veilig.', retry: 'Opnieuw vanaf de laatste ochtend', gmOnline: 'Game master: online', gmOffline: 'Game master: offline (lokale regels)',
    journal: 'Dagboek', objective: 'Doel', close: 'Sluiten', creak: 'Ergens kraakt het hout. Iets beweegt buiten.', radio_static: 'De radio sist. Tussen de ruis door is bijna een stem te horen.', voice_name: 'Buiten fluistert iemand je naam.',
    knock: 'Er wordt op de deur geklopt.', crack: 'De talisman kraakt. Er loopt een barst door de steen.', crackBad: 'De talisman is gebroken!', looped: 'Je rijdt weg. Na zeven minuten rijd je het dorp opnieuw binnen, vanaf dezelfde kant.', loopedFoot: 'Je loopt tussen de bomen. Na een uur sta je weer op de weg naar het dorp.',
    sleepNo: 'Je kunt alleen slapen binnen, bij een talisman, in het donker.', sleepGo: 'Je sluit je ogen... (Z om wakker te worden)', dawn: 'De zon komt op. De wezens verdwijnen in het bos.', nightfall: 'De zon zakt weg. Tussen de bomen komen figuren tevoorschijn.',
    safe: 'Veilig binnen', outside: 'BUITEN', talisman: 'Talisman',
  },
  en: {
    title: 'FROM', sub: 'A 3D role-playing game in the world of the series. A game master agent steers the game based on what you do.',
    start: 'New game', cont: 'Continue', controls: 'WASD walk/drive · mouse look (click the game) · Y shout · H quick shout · Space jump · click or V attack · K kick · 1/2/3 fists/pistol/rifle · G / right mouse shoot · B bandages · F use/take/talk · hold R strengthen talisman · X put talisman down · Z sleep · L torch · Enter: type what you do · Esc back · Tab: journal · M map · N navigate · I inventory · C sneak',
    day: 'Day', sunsetIn: 'Sunset in', night: 'NIGHT', min: 'min', items: 'Items', fuel: 'Fuel', hp: 'Health',
    talkTo: 'Talk to', enterCar: 'Get in the car', exitCar: 'Get out', pray: 'Hold: strengthen talisman', sleep: 'Sleep (Z)', placeholder: 'What do you do? (Enter to send, Esc back)', talkPh: 'Say or ask something... (Esc = back to the game)',
    dead: 'You are dead.', edgeWarn: 'The trees grow tight and strange ahead. The light has gone flat and grey, and every sound is muffled. This is as far as the town allows.', edgeFoot: 'The trees close in until the light is a flat white. You walk for a long time. Then, with no sense of having turned, there is a road under your feet and the town ahead.', edgeCar: 'The fog swallows the headlights. The road narrows and narrows. When it thins you are driving into the town again, from the same side.', deadShot: 'You were shot.', deadDoor: 'You left the door open. They walked straight in.', deadBeat: 'You were beaten to death.', carry: 'Talisman', deadWhy: 'The creatures found you. Outside, in the dark, nobody is safe.', retry: 'Retry from the last morning', gmOnline: 'Game master: online', gmOffline: 'Game master: offline (local rules)',
    journal: 'Journal', objective: 'Goal', close: 'Close', creak: 'Somewhere wood creaks. Something moves outside.', radio_static: 'The radio hisses. Between the noise you almost hear a voice.', voice_name: 'Someone outside whispers your name.',
    knock: 'Someone knocks on the door.', crack: 'The talisman groans. A crack runs through the stone.', crackBad: 'The talisman has broken!', looped: 'You drive away. Seven minutes later you drive into the town again, from the same side.', loopedFoot: 'You walk between the trees. An hour later you are back on the road to the town.',
    sleepNo: 'You can only sleep indoors, by a talisman, in the dark.', sleepGo: 'You close your eyes... (Z to wake up)', dawn: 'The sun rises. The creatures vanish into the woods.', nightfall: 'The sun sinks. Figures step out between the trees.',
    safe: 'Safe inside', outside: 'OUTSIDE', talisman: 'Talisman',
  },
};

export function buildUI(game) {
  const $ = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstChild; };
  const root = document.getElementById('ui');
  const hud = $(`<div id="hud"><div id="clock"></div><div id="compass"></div><div id="stats"></div><div id="obj"></div></div>`); root.appendChild(hud);
  const log = $(`<div id="log"></div>`); root.appendChild(log);
  const prompt = $(`<div id="prompt"></div>`); root.appendChild(prompt);
  const act = $(`<form id="actform"><input id="actin" autocomplete="off" maxlength="300"/></form>`); root.appendChild(act);
  const gm = $(`<div id="gm"></div>`); root.appendChild(gm);
  const dlg = $(`<div id="dlg" hidden><div id="dlgname"></div><div id="dlgtxt"></div><div id="dlgq"></div><form id="dlgform"><input id="dlgin" autocomplete="off" maxlength="300"/></form></div>`); root.appendChild(dlg);
  const jr = $(`<div id="journal" hidden></div>`); root.appendChild(jr);
  const fade = $(`<div id="fade"></div>`); root.appendChild(fade);
  const inv = $(`<div id="inv" hidden></div>`); root.appendChild(inv);
  const sum = $(`<div id="summary" hidden></div>`); root.appendChild(sum);
  const map = $(`<div id="map" hidden><canvas width="680" height="680"></canvas><div id="maplegend"></div></div>`); root.appendChild(map);
  const plates = $(`<div id="plates"></div>`); root.appendChild(plates);
  const title = $(`<div id="title"><h1>FROM</h1><p id="sub"></p><p id="ctl"></p><div id="btns"><button id="bstart"></button><button id="bcont" hidden></button><button id="blang">NL / EN</button></div></div>`); root.appendChild(title);
  const death = $(`<div id="death" hidden><h2></h2><p id="why"></p><button></button></div>`); root.appendChild(death);
  const ui = { inv, sum, hud, log, prompt, act, gm, dlg, jr, map, fade, plates, title, death, $ };
  ui.refreshText = () => { const t = game.S(); title.querySelector('#sub').textContent = t.sub; title.querySelector('#ctl').textContent = t.controls; title.querySelector('#bstart').textContent = t.start; title.querySelector('#bcont').textContent = t.cont; act.querySelector('input').placeholder = t.placeholder; dlg.querySelector('#dlgin').placeholder = t.talkPh; death.querySelector('h2').textContent = t.dead; death.querySelector('h2').dataset.why = t.deadWhy; death.querySelector('#why').textContent = t.deadWhy; death.querySelector('button').textContent = t.retry; };
  ui.addLog = (kind, who, text) => {
    const d = document.createElement('div'); d.className = 'l ' + kind; d.textContent = (who ? who + ': ' : '') + text; log.appendChild(d);
    while (log.children.length > 9) log.removeChild(log.firstChild); setTimeout(() => d.classList.add('old'), 14000);
  };
  const bubbles = new Map();
  ui.bubble = (key, text, ms = 5000) => { let b = bubbles.get(key); if (!b) { b = { el: document.createElement('div'), t: 0 }; b.el.className = 'bub'; plates.appendChild(b.el); bubbles.set(key, b); } b.el.textContent = text; b.t = ms / 1000; b.el.style.display = 'block'; };
  ui.updatePlates = (items, cam, W, H) => {
    // items: [{key,name,pos:Vector3,bubble}]
    const used = new Set();
    for (const it of items) { used.add(it.key); let b = bubbles.get(it.key); const p = it.pos.clone().project(cam); const vis = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
      let n = bubbles.get('n:' + it.key); if (!n) { n = { el: document.createElement('div'), t: 1e9 }; n.el.className = 'plate'; plates.appendChild(n.el); bubbles.set('n:' + it.key, n); }
      n.el.textContent = it.name; n.el.style.display = vis ? 'block' : 'none'; n.el.style.left = ((p.x * 0.5 + 0.5) * W) + 'px'; n.el.style.top = ((-p.y * 0.5 + 0.5) * H - 4) + 'px'; used.add('n:' + it.key);
      if (b) { b.el.style.display = vis && b.t > 0 ? 'block' : 'none'; b.el.style.left = n.el.style.left; b.el.style.top = ((-p.y * 0.5 + 0.5) * H - 28) + 'px'; } }
    for (const [k, b] of bubbles) { if (k.startsWith('n:') && !used.has(k)) b.el.style.display = 'none'; }
  };
  ui.tickBubbles = dt => { for (const [k, b] of bubbles) if (!k.startsWith('n:')) { b.t -= dt; if (b.t <= 0) b.el.style.display = 'none'; } };
  return ui;
}

// ---- audio ----
export function makeAudio() {
  let ctx = null, master, wind, windGain, eng, engGain, heart = 0;
  const A = {
    applyVolume() { if (master) master.gain.value = 0.55 * ((window.__settings && window.__settings.volume && window.__settings.volume.master) ?? 1); },   // music/sfx/voice buses: audio agent reads window.__settings.volume
    start() {
      if (ctx) return; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; }
      master = ctx.createGain(); master.gain.value = 0.55 * ((window.__settings && window.__settings.volume && window.__settings.volume.master) ?? 1); master.connect(ctx.destination);
      const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource(); wind.buffer = n; wind.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; windGain = ctx.createGain(); windGain.gain.value = 0.08; wind.connect(f); f.connect(windGain); windGain.connect(master); wind.start();
      eng = ctx.createOscillator(); eng.type = 'sawtooth'; eng.frequency.value = 40; engGain = ctx.createGain(); engGain.gain.value = 0; const ef = ctx.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 220; eng.connect(ef); ef.connect(engGain); engGain.connect(master); eng.start();
      A.noise = n;
    },
    update(dt, o) { if (!ctx) return; windGain.gain.value = 0.05 + o.night * 0.07 + o.tension * 0.04 + (o.rain || 0) * 0.1; engGain.gain.value = o.inCar ? 0.05 + Math.min(1, Math.abs(o.speed) / 22) * 0.07 : 0; eng.frequency.value = 38 + Math.abs(o.speed) * 4.5;
      if (o.creatureNear < 30 && o.creatureNear > 0) { heart -= dt; if (heart <= 0) { heart = 0.45 + o.creatureNear / 60; A.thump(0.22); } } },
    thump(g = 0.4, f = 70) { if (!ctx) return; const o = ctx.createOscillator(), gn = ctx.createGain(); o.frequency.setValueAtTime(f, ctx.currentTime); o.frequency.exponentialRampToValueAtTime(f * 0.4, ctx.currentTime + 0.18); gn.gain.setValueAtTime(g, ctx.currentTime); gn.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2); o.connect(gn); gn.connect(master); o.start(); o.stop(ctx.currentTime + 0.22); },
    knock() { if (!ctx) return; for (let i = 0; i < 3; i++) setTimeout(() => A.thump(0.7, 130), i * 330); },
    noiseBurst(dur = 0.4, f = 1800, g = 0.2) { if (!ctx) return; const s = ctx.createBufferSource(); s.buffer = A.noise; const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; const gn = ctx.createGain(); gn.gain.setValueAtTime(g, ctx.currentTime); gn.gain.linearRampToValueAtTime(0, ctx.currentTime + dur); s.connect(bp); bp.connect(gn); gn.connect(master); s.start(0, Math.random()); s.stop(ctx.currentTime + dur); },
    radio() { A.noiseBurst(0.9, 2400, 0.18); },
    voice() { if (!ctx) return; const o = ctx.createOscillator(), gn = ctx.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(190, ctx.currentTime); o.frequency.linearRampToValueAtTime(150, ctx.currentTime + 0.7); gn.gain.setValueAtTime(0.0, ctx.currentTime); gn.gain.linearRampToValueAtTime(0.09, ctx.currentTime + 0.2); gn.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.8); o.connect(gn); gn.connect(master); o.start(); o.stop(ctx.currentTime + 0.85); },
    bell() { if (!ctx) return; for (const f of [220, 330, 440]) { const o = ctx.createOscillator(), gn = ctx.createGain(); o.frequency.value = f; gn.gain.setValueAtTime(0.12, ctx.currentTime); gn.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 3); o.connect(gn); gn.connect(master); o.start(); o.stop(ctx.currentTime + 3.1); } },
    crash() { A.noiseBurst(0.3, 300, 0.35); },
    creak() { A.noiseBurst(0.45, 420, 0.12); },
    gun() { A.noiseBurst(0.22, 1400, 0.55); A.thump(0.9, 140); },
  };
  return A;
}
