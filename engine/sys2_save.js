// Systems II: save system v2. Versioned saves with migration (old v1 saves keep loading), a checksum, a backup slot ('from.save.bak') that is used when the main save
// is corrupt, autosave on dawn (the base game already saves then) and when you leave a building, and export / import of a save as JSON text or a file.
const KEY = 'from.save', BAK = 'from.save.bak', VER = 2;
const ls = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } } };
export const fnv = str => { let h = 0x811c9dc5; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); };
const sealOf = s => { const { chk, ...rest } = s; return fnv(JSON.stringify(rest)); };

// v0/v1 (no version field) -> v2. Returns null when the object cannot be a save at all.
export function migrate(s) {
  if (!s || typeof s !== 'object' || Array.isArray(s)) return null; if (!s.story || typeof s.story !== 'object' || !Array.isArray(s.items) || typeof s.flags !== 'object' || s.flags === null || typeof s.day !== 'number') return null;
  const from = s.v | 0; if (from < 2) { s.sys2 = s.sys2 || null; s.migratedFrom = from; s.v = VER; }
  s.npcs = Array.isArray(s.npcs) ? s.npcs : []; s.disc = Array.isArray(s.disc) ? s.disc : []; s.dead = Array.isArray(s.dead) ? s.dead : []; s.tension = typeof s.tension === 'number' ? s.tension : 0.3; return s;
}

export class SaveV2 {
  constructor(S) {
    this.S = S; this.lastAuto = -999; this.usedBackup = false; const g = S.g, self = this;
    const save = g.save.bind(g); g.save = (...a) => { const prev = ls.get(KEY); save(...a); self.seal(prev); };
    g.loadSave = () => self.load();
    const cont = g.continueGame.bind(g); g.continueGame = (...a) => { const r = cont(...a); try { S.fromJSON(g.saved && g.saved.sys2); if (self.usedBackup) { self.usedBackup = false; S.say('The main save was damaged. The backup was loaded instead.'); } } catch (e) { S.fail('continue', e); } return r; };
    this.refreshTitle();
  }
  refreshTitle() { const g = this.S.g; g.saved = g.loadSave(); try { const bc = g.ui.title.querySelector('#bcont'); if (bc && g.saved) { bc.hidden = false; bc.onclick = () => g.continueGame(); } } catch { /* title not built */ } }
  seal(prevRaw) {
    const S = this.S, g = S.g, s = g.saved; if (!s) return; s.v = VER; s.ts = Date.now(); s.sys2 = S.toJSON(); delete s.chk; s.chk = sealOf(s);
    if (prevRaw) { try { if (this.parseRaw(prevRaw)) ls.set(BAK, prevRaw); } catch { /* keep the old backup */ } }
    ls.set(KEY, JSON.stringify(s));
  }
  parseRaw(raw) { let o; try { o = JSON.parse(raw); } catch { return null; } if (!o || typeof o !== 'object') return null; if (o.chk && o.chk !== sealOf(o)) return null; return migrate(o); }
  load() { const main = ls.get(KEY); let s = main ? this.parseRaw(main) : null; if (!s) { const b = ls.get(BAK); const sb = b ? this.parseRaw(b) : null; if (sb && main) { this.usedBackup = true; } s = sb; } return s; }
  autosave(reason) { const S = this.S, g = S.g; if (g.state !== 'play' || g.dead || S.t - this.lastAuto < 25) return false; this.lastAuto = S.t; g.save(); S.emit('autosave', { reason }); return true; }
  exportText() { const g = this.S.g; g.save(); return JSON.stringify(g.saved); }
  importText(txt) {
    const S = this.S, g = S.g; txt = String(txt || '').trim().replace(/^FROMSAVE2:/, ''); if (!txt) return { ok: false, msg: 'Nothing to import.' }; const s = this.parseRaw(txt); if (!s) return { ok: false, msg: 'That is not a valid FROM save (damaged or wrong file).' };
    const prev = ls.get(KEY); if (prev) ls.set(BAK, prev); s.chk = undefined; delete s.chk; s.chk = sealOf(s); ls.set(KEY, JSON.stringify(s)); g.saved = s; if (g.state === 'play' || g.state === 'title') { try { g.continueGame(); } catch (e) { return { ok: false, msg: 'Loaded the file but starting it failed: ' + e.message }; } } return { ok: true, msg: `Save imported (day ${s.day}).` };
  }
  dialog() {
    const S = this.S, ui = S.ui; if (!ui.modal) return; const txt = this.exportText(), m = ui.modal(`<h3 style="margin:0 0 8px">Export / import save</h3><div class="dim" style="margin-bottom:6px">Copy this text somewhere safe, or download it as a file.</div><textarea id="s2exp" readonly style="width:100%;height:90px;background:#0b0b0e;color:#9fd0ff;border:1px solid #555;font:11px monospace"></textarea><div style="margin:6px 0"><button id="s2copy">Copy</button> <button id="s2dl">Download .json</button></div><div class="dim" style="margin:10px 0 6px">Import: paste a save or choose a file.</div><textarea id="s2imp" style="width:100%;height:70px;background:#0b0b0e;color:#eee;border:1px solid #555;font:11px monospace"></textarea><div style="margin:6px 0"><button id="s2load">Load this save</button> <input type="file" id="s2file" accept=".json,application/json"></div><div id="s2msg" class="dim"></div><div style="margin-top:8px"><button id="s2close">Close</button></div>`);
    const q = s => m.querySelector(s), msg = t => { q('#s2msg').textContent = t; }; q('#s2exp').value = txt;
    q('#s2copy').onclick = () => { try { navigator.clipboard.writeText(txt).then(() => msg('Copied.'), () => { q('#s2exp').select(); msg('Select and copy the text.'); }); } catch { q('#s2exp').select(); msg('Select and copy the text.'); } };
    q('#s2dl').onclick = () => { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `from-save-day${S.g.clock.day}.json`; a.click(); msg('Downloaded.'); } catch { msg('Download is blocked here. Use Copy.'); } };
    q('#s2load').onclick = () => { const r = this.importText(q('#s2imp').value); msg(r.msg); if (r.ok) setTimeout(() => m.close(), 600); };
    q('#s2file').onchange = e => { const f = e.target.files[0]; if (!f) return; const rd = new FileReader(); rd.onload = () => { q('#s2imp').value = String(rd.result); msg('File read. Press Load.'); }; rd.readAsText(f); }; q('#s2close').onclick = () => m.close(); return m;
  }
}
