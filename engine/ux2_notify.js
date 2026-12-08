// Notification system: stacked toasts with icons and categories (system, item, achievement, save, hint) that can be muted in the settings,
// plus a visually hidden live region for screen readers. g.say('system', ...) is routed here (the log line is removed again, so the log keeps its story lines).
import { esc } from './ux2_util.js';

const ICON = {
  system: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/></svg>',
  item: '<svg viewBox="0 0 24 24"><path d="M5 8l7-4 7 4v8l-7 4-7-4z"/><path d="M5 8l7 4 7-4M12 12v8"/></svg>',
  achievement: '<svg viewBox="0 0 24 24"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  save: '<svg viewBox="0 0 24 24"><path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/></svg>',
  hint: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z"/></svg>',
  warn: '<svg viewBox="0 0 24 24"><path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/></svg>',
};
export function categorize(text) {
  const t = String(text);
  if (/^\+ /.test(t) || /^(You find|You take|You make|Picked up|Je vindt|Je pakt)/i.test(t)) return 'item';
  if (/^Achievement|^Prestatie/i.test(t)) return 'achievement';
  if (/saved\b|opgeslagen/i.test(t)) return 'save';
  if (/^(Press |Hint|Tip|Druk )|\((F|J|O|P|T)\)|P > /.test(t)) return 'hint';
  return 'system';
}

export function initNotify(g, X) {
  const S = () => window.__settings;
  const box = document.createElement('div'); box.id = 'toasts'; box.setAttribute('aria-hidden', 'true'); X.root.appendChild(box);
  const live = document.createElement('div'); live.id = 'ux2live'; live.className = 'vh'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', 'polite'); live.setAttribute('aria-atomic', 'true');
  const alertEl = document.createElement('div'); alertEl.className = 'vh'; alertEl.setAttribute('role', 'alert'); alertEl.setAttribute('aria-live', 'assertive'); document.body.append(live, alertEl);
  let lastTxt = '', lastT = 0;
  // announce important messages to screen readers (polite by default, assertive for danger)
  X.announce = (text, assertive) => { const el = assertive ? alertEl : live; el.textContent = ''; setTimeout(() => { el.textContent = String(text); }, 30); };

  X.toast = (cat, text, ms = 5200) => {
    const s = S(); if (!text) return false; if (cat in s.toastCats && s.toastCats[cat] === false) return true;   // muted category: swallowed
    if (text === lastTxt && performance.now() - lastT < 1500) return true; lastTxt = text; lastT = performance.now();
    if (X.announce && (cat !== 'hint' || s.screenReader)) X.announce(text, false);
    const el = document.createElement('div'); el.className = 'toast ' + cat; el.innerHTML = `<i class="ti">${ICON[cat] || ICON.system}</i><span>${esc(text)}</span>`;
    box.appendChild(el); while (box.children.length > 5) box.removeChild(box.firstChild);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms); return true;
  };
  window.__notify = (cat, text) => X.toast(cat, text); g.notify = X.toast;

  // route g.say('system', ...) to toasts; everything else only feeds the live region when the screen reader option is on
  const origSay = g.say.bind(g);
  g.say = (kind, text, who) => {
    const s = S();
    if (kind === 'system' && text && !g.capture) {
      const cat = categorize(text); origSay(kind, text, who);
      if (s.toasts || (s.toastCats && s.toastCats[cat] === false)) { const el = g.ui.log.lastChild; if (el && el.classList && el.classList.contains('system')) { X.toast(cat, String(text)); el.remove(); } }
      return;
    }
    origSay(kind, text, who);
    if (s.screenReader && text && !g.capture && ['narrator', 'npc', 'radio', 'voice', 'you'].includes(kind)) { const nm = kind === 'npc' ? ((g.npcs.find(n => n.id === who) || g.extra.find(n => n.id === who) || {}).name || '') : ''; X.announce((nm ? nm + ': ' : '') + text, false); }
  };
  // danger gets an assertive announcement
  const oh = g.hurtPlayer.bind(g); let lastHurt = 0; g.hurtPlayer = (...a) => { const r = oh(...a); if (S().screenReader && performance.now() - lastHurt > 4000) { lastHurt = performance.now(); X.announce(g.lang === 'nl' ? `Gezondheid ${Math.round(g.player.hp)}` : `Health ${Math.round(g.player.hp)}`, true); } return r; };
  return { categorize };
}
