// Kleine Helfer für die Oberfläche.
import { game } from './state.js';
import { WORLDS } from './data.js';

export const app = () => document.getElementById('app');

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

const TOKEN = /(#.*$|"[^"\n]*"|'[^'\n]*'|\b\d+\b|\b(?:if|elif|else|for|in|while|and|or|not|True|False|None|def|return|import|global|class|pass)\b|\b(?:range|len|ziehe|print|int|input|super|self)\b)/g;

/** Eine Zeile Python mit einfacher Syntaxfärbung. */
export function hl(line) {
  let out = '';
  let last = 0;
  for (const m of line.matchAll(TOKEN)) {
    out += esc(line.slice(last, m.index));
    const t = m[0];
    const cls = t.startsWith('#') ? 'c' : /^["']/.test(t) ? 's' : /^\d/.test(t) ? 'n' : /^(range|len|ziehe|print|int|input|super|self)$/.test(t) ? 'f' : 'k';
    out += `<span class="py-${cls}">${esc(t)}</span>`;
    last = m.index + t.length;
  }
  return out + esc(line.slice(last));
}

/** Codeblock mit Zeilennummern; aktive Zeile und Fehlerzeile werden markiert. */
export function codeView(code, { active = null, error = null, small = false } = {}) {
  const lines = code.split('\n');
  return `<pre class="code${small ? ' small' : ''}">${lines.map((l, i) => {
    const n = i + 1;
    const cls = n === error ? ' err' : n === active ? ' active' : '';
    // Bricht eine Zeile um, läuft der Rest unter ihrem eigenen Code weiter (Einrückung + 2), nicht ganz links
    const ind = l.length - l.trimStart().length + 2;
    // Einrückung als eigener, nicht umbrechbarer Block: sonst bricht der Browser direkt nach den Leerzeichen um
    const lead = l.slice(0, ind - 2);
    return `<span class="ln${cls}"><i>${n}</i><span class="lc" style="--lead:${ind - 2}">${lead ? `<span class="ind">${lead}</span>` : ''}${hl(l.slice(lead.length)) || ' '}</span></span>`;
  }).join('')}</pre>`;
}

/** Variablen als Tabelle; geänderte Werte blinken. */
export function varsView(vars, prev = null, hide = []) {
  const fmt = (v) => Array.isArray(v) ? `[${v.map(fmt).join(', ')}]` : typeof v === 'string' ? (v.startsWith('‹') ? v : `"${v}"`) : String(v);
  const rows = Object.entries(vars).filter(([k]) => !hide.includes(k)).map(([k, v]) => {
    const changed = prev && fmt(prev[k]) !== fmt(v);
    return `<tr class="${changed ? 'changed' : ''}"><td>${esc(k)}</td><td>${esc(fmt(v))}</td></tr>`;
  }).join('');
  return `<table class="vars">${rows}</table>`;
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function toast(msg, kind = '') {
  const t = document.createElement('div');
  t.className = `toast ${kind}`;
  t.innerHTML = msg;
  document.body.appendChild(t);
  setTimeout(() => t.classList.add('out'), 2600);
  setTimeout(() => t.remove(), 3200);
}

/** Modal-Dialog; gibt eine Funktion zum Schließen zurück. */
export function modal(html, { onClose = null, wide = false } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap';
  wrap.innerHTML = `<div class="modal${wide ? ' wide' : ''}">${html}</div>`;
  document.body.appendChild(wrap);
  const close = () => { wrap.remove(); onClose?.(); };
  wrap.addEventListener('click', (e) => { if (e.target === wrap && onClose) close(); });
  return { el: wrap.querySelector('.modal'), close };
}

/**
 * Karten mit Wegenetz: Die Wörterbücher am Anfang des Codes (wege = {...}, kraft = {...}) werden als kleines Baumbild gezeigt.
 * So steht auf der Handkarte nur noch die Funktion. Der vollständige Code bleibt beim Erklären, Vorhersagen und Ausführen sichtbar.
 * Rückgabe: { bild, rest } oder null, wenn der Code nicht mit einem Wörterbuch wege beginnt.
 */
export function baumAusCode(code) {
  const daten = {};
  let rest = code;
  for (;;) {
    const m = rest.match(/^(\w+) = \{\n([\s\S]*?)\n\}\n/);
    if (!m) break;
    try { daten[m[1]] = JSON.parse(`{${m[2]}}`); } catch { break; }
    rest = rest.slice(m[0].length);
  }
  const wege = daten.wege;
  if (!wege || !Object.values(wege).every(Array.isArray)) return null;
  const werteName = Object.keys(daten).find((k) => k !== 'wege');
  const werte = werteName ? daten[werteName] : null;
  const wurzel = Object.keys(wege)[0];
  // Blätter gleichmäßig verteilen, Eltern mittig über ihre Kinder
  const pos = {};
  let blatt = 0;
  let tiefeMax = 0;
  const setze = (ort, tiefe) => {
    tiefeMax = Math.max(tiefeMax, tiefe);
    const kinder = wege[ort] ?? [];
    const x = kinder.length ? kinder.map((k) => setze(k, tiefe + 1)).reduce((a, b) => a + b, 0) / kinder.length : blatt++ + 0.5;
    pos[ort] = { x, tiefe };
    return x;
  };
  setze(wurzel, 0);
  const B = 224;
  const zeile = 30;
  const H = tiefeMax * zeile + 22;
  const px = (ort) => (pos[ort].x / blatt) * B;
  const py = (ort) => pos[ort].tiefe * zeile + 11;
  let kanten = '';
  let knoten = '';
  for (const ort of Object.keys(pos)) {
    for (const k of wege[ort] ?? []) kanten += `<line x1="${px(ort).toFixed(1)}" y1="${py(ort) + 8}" x2="${px(k).toFixed(1)}" y2="${py(k) - 8}"/>`;
    const text = werte && ort in werte ? `${ort} ${werte[ort]}` : ort;
    const w = Math.min(B / Math.max(1, blatt) - 4, text.length * 5.6 + 10);
    const x = Math.max(w / 2 + 1, Math.min(B - w / 2 - 1, px(ort)));
    knoten += `<rect x="${(x - w / 2).toFixed(1)}" y="${py(ort) - 8}" width="${w.toFixed(1)}" height="16" rx="4"/>`
      + `<text x="${x.toFixed(1)}" y="${py(ort) + 3.5}">${esc(ort)}${werte && ort in werte ? ` <tspan class="zahl">${esc(werte[ort])}</tspan>` : ''}</text>`;
  }
  const bild = `<div class="card-baum" title="Diese Daten stehen im Code als Wörterbuch. „Erklären“ zeigt den ganzen Code.">`
    + `<div class="baum-name">${werteName ? `wege, ${esc(werteName)}` : 'wege'} <span>als Bild</span></div>`
    + `<svg viewBox="0 0 ${B} ${H}" role="img" aria-label="Wegenetz der Karte">${kanten}${knoten}</svg></div>`;
  return { bild, rest };
}

/** Kartenansicht (Hand, Belohnung, Deck). */
export function cardView(def, { extra = '', lesehilfe = true, cls = '', cost = null } = {}) {
  const c = cost ?? def.cost;
  const baum = baumAusCode(def.code);
  // Welten mit ohneKartentext (Wegelabyrinth): Karten mit mehr als einer Zeile Code erklären sich nicht selbst, man muss den Code lesen
  const stumm = WORLDS[game.run?.world]?.ohneKartentext && def.code.includes(String.fromCharCode(10)) && !String(def.text ?? '').startsWith('🔮');
  return `<div class="card ${def.type ?? ''} ${def.bug ? 'bug' : ''} ${def.forged ? 'forged' : ''} ${cls}" ${extra}>
    <div class="card-head"><span class="cost">${esc(c)}</span><span class="name">${esc(def.name)}</span>${def.type ? `<span class="typ">${def.type === 'angriff' ? 'Angriff' : 'Skill'}</span>` : ''}</div>
    ${baum ? baum.bild + codeView(baum.rest, { small: true }) : codeView(def.code, { small: true })}
    ${lesehilfe && !stumm ? `<div class="card-text">${esc(def.text)}</div>` : ''}
  </div>`;
}
