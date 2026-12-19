// Weihnachtsspecial „Frostbert“ (nur über index.html?welt=frostbert).
// Kurzes Code-Lese-Rätsel für Teams: vier Eisschlösser, je ein kleines Python-Programm, Ausgabe vorhersagen.
// Eigenständig: kein Spielstand, kein Natter, das normale Spiel bleibt unberührt.
import { app, esc, codeView } from './ui.js';

/** Zahl in Frostberts Truhe (erst ganz am Ende sichtbar). */
const ZAHL = 9;

/**
 * Die vier Eisschlösser. antwort ist eine Liste von Zahlen (eine Zahl oder die Einträge einer Liste).
 * Die Programme wurden mit Python geprüft (Ausgaben 4, 8, [5, 7, 4, 2, 8], 9).
 */
const SCHLOESSER = [
  {
    name: 'Der Schneeball',
    story: 'Frostbert rollt einen Schneeball. Bei jedem Schritt halbiert er ihn, bis nur noch ein Krümel übrig ist.',
    code: `def schneeball(n):
    schritte = 0
    while n > 1:
        n = n // 2
        schritte = schritte + 1
    return schritte

print(schneeball(20))`,
    antwort: [4],
    tipp: 'Schreibt n und schritte nach jedem Durchlauf auf: 20, 10, … // rundet ab.',
    weg: 'n wird 20 → 10 → 5 → 2 → 1. Das sind 4 Durchläufe, also 4.',
  },
  {
    name: 'Der Eiszapfen',
    story: 'Jeder Eiszapfen wächst aus den beiden Eiszapfen davor.',
    code: `def eiszapfen(n):
    if n <= 1:
        return 1
    return eiszapfen(n - 1) + eiszapfen(n - 2)

print(eiszapfen(5))`,
    antwort: [8],
    tipp: 'Fangt unten an: eiszapfen(0) und eiszapfen(1) sind 1. Was ist dann eiszapfen(2), eiszapfen(3), …?',
    weg: 'Von unten: 1, 1, 2, 3, 5, 8. eiszapfen(5) ist 8.',
  },
  {
    name: 'Der Geschenkesack',
    story: 'Frostbert packt die gestohlenen Geschenke in seinen Sack, aber nach einer seltsamen Regel.',
    code: `def packen(stapel):
    sack = []
    for g in stapel:
        if g % 2 == 0:
            sack.append(g)
        else:
            sack.insert(0, g)
    return sack

print(packen([4, 7, 2, 5, 8]))`,
    antwort: [5, 7, 4, 2, 8],
    liste: true,
    tipp: 'Geht die Geschenke einzeln durch und schreibt sack nach jedem Schritt auf. insert(0, g) setzt ganz nach vorn.',
    weg: '[4] → [7, 4] → [7, 4, 2] → [5, 7, 4, 2] → [5, 7, 4, 2, 8]. Gerade Zahlen hinten anhängen, ungerade vorn einfügen.',
  },
  {
    name: 'Frostberts Truhenschloss',
    story: 'Das letzte Schloss zählt, wie oft sich ein Zauber selbst aufruft. Frostbert ist sicher: Das rechnet niemand im Kopf aus.',
    code: `def aufrufe(n):
    if n <= 1:
        return 1
    return 1 + aufrufe(n - 1) + aufrufe(n - 2)

print(aufrufe(4))`,
    antwort: [ZAHL],
    tipp: 'Zeichnet den Aufrufbaum: aufrufe(4) ruft aufrufe(3) und aufrufe(2) auf, … Oder rechnet von unten: aufrufe(0) = aufrufe(1) = 1.',
    weg: 'Von unten: aufrufe(2) = 1 + 1 + 1 = 3, aufrufe(3) = 1 + 3 + 1 = 5, aufrufe(4) = 1 + 5 + 3 = 9.',
  },
];

// Zustand nur im Speicher: Neu laden = neu beginnen
let nr = 0;          // aktuelles Schloss
let fehler = 0;      // Fehlversuche am aktuellen Schloss
let fehlerGesamt = 0;
let gesperrt = false;
let timer = null;

/** Eisbart (Frostberts Schneemann-Gehilfe) als SVG; je mehr Schlösser offen, desto mehr schmilzt er. */
function schneemann(offen) {
  const s = 1 - offen * 0.14;
  const pfuetze = 30 + offen * 22;
  return `<svg class="frost-mann" viewBox="0 0 200 230" role="img" aria-label="Eisbart, Frostberts Schneemann-Gehilfe">
    <ellipse cx="100" cy="218" rx="${pfuetze}" ry="8" fill="#5fa8ff" opacity="0.45"/>
    <g transform="translate(100 214) scale(${s.toFixed(2)}) translate(-100 -214)">
      <circle cx="100" cy="170" r="46" fill="#f4f8ff" stroke="#b9c8e6" stroke-width="3"/>
      <circle cx="100" cy="100" r="34" fill="#f4f8ff" stroke="#b9c8e6" stroke-width="3"/>
      <circle cx="100" cy="48" r="26" fill="#f4f8ff" stroke="#b9c8e6" stroke-width="3"/>
      <rect x="76" y="6" width="48" height="22" rx="3" fill="#2a2340"/><rect x="68" y="25" width="64" height="7" rx="3" fill="#2a2340"/>
      <line x1="84" y1="38" x2="96" y2="43" stroke="#16131f" stroke-width="3"/><line x1="116" y1="38" x2="104" y2="43" stroke="#16131f" stroke-width="3"/>
      <circle cx="91" cy="46" r="3.5" fill="#16131f"/><circle cx="109" cy="46" r="3.5" fill="#16131f"/>
      <polygon points="100,51 124,56 100,58" fill="#ff8a3d"/>
      <path d="M88 64 Q100 58 112 64" stroke="#16131f" stroke-width="3" fill="none"/>
      <path d="M70 80 Q100 92 130 80 L128 90 Q100 100 72 90 Z" fill="#e0566b"/>
      <circle cx="100" cy="100" r="3.5" fill="#16131f"/><circle cx="100" cy="114" r="3.5" fill="#16131f"/>
      <line x1="68" y1="98" x2="30" y2="78" stroke="#7a5a3a" stroke-width="4"/><line x1="132" y1="98" x2="170" y2="78" stroke="#7a5a3a" stroke-width="4"/>
    </g></svg>`;
}

function schlossLeiste(offen) {
  return `<div class="frost-schloesser" aria-label="Eisschlösser">${SCHLOESSER.map((_, i) => `<span class="${i < offen ? 'auf' : i === offen ? 'jetzt' : ''}">${i < offen ? '🔓' : '🔒'}</span>`).join('')}</div>`;
}

function kopf() {
  document.getElementById('topbar').innerHTML = '<span class="brand"><img class="logo-small" src="assets/logo.svg" alt=""> Pythonia</span><span class="pill">🎄 Weihnachtsspecial</span><span class="spacer"></span>';
}

/** Startbildschirm: Worum es geht und Bedienung. */
function start() {
  nr = 0; fehler = 0; fehlerGesamt = 0; gesperrt = false;
  clearInterval(timer);
  kopf();
  app().innerHTML = `<div class="frost">
    <h1 class="frost-titel">❄ Frostberts Eistruhe</h1>
    <div class="frost-buehne">${schneemann(0)}
      <div class="frost-box">
        <h3>Worum es geht</h3>
        <p>Der Eiskobold <b>Frostbert</b> hat eine Zahl für den Safe-Code in seiner Eistruhe versteckt. Die Truhe hat <b>vier Eisschlösser</b>. Jedes Schloss ist ein kleines Python-Programm. Sagt ihr richtig vorher, was es ausgibt, taut das Schloss auf. Sind alle vier offen, springt die Truhe auf, und ihr bekommt eure Zahl für die Zahlenwand.</p>
        <h3>So geht’s</h3>
        <ol>
          <li>Lest den Code auf dem Schloss gemeinsam. Niemand erklärt ihn euch, ihr müsst ihn lesen.</li>
          <li>Tippt ein, was <code>print</code> am Ende ausgibt (eine Zahl oder eine Liste), und drückt <b>Prüfen</b> oder Enter.</li>
          <li>Falsch? Frostbert friert euch ein paar Sekunden ein, dann versucht ihr es noch einmal. Ab dem zweiten Fehlversuch gibt es einen Tipp.</li>
        </ol>
        <div class="row"><button class="btn big" data-a="los">❄ Zum ersten Schloss</button></div>
      </div>
    </div></div>`;
  app().querySelector('[data-a="los"]').addEventListener('click', () => schloss());
}

/** Ein Eisschloss: Code, Eingabe, Meldung. */
function schloss(meldung = '') {
  const s = SCHLOESSER[nr];
  kopf();
  app().innerHTML = `<div class="frost">
    ${schlossLeiste(nr)}
    <div class="frost-buehne">${schneemann(nr)}
      <div class="frost-box">
        <h3>Schloss ${nr + 1} von ${SCHLOESSER.length}: ${esc(s.name)}</h3>
        <p class="hint">${esc(s.story)}</p>
        ${codeView(s.code)}
        <form class="frost-eingabe" autocomplete="off">
          <label>Was gibt das Programm aus? <input type="text" inputmode="${s.liste ? 'text' : 'numeric'}" placeholder="${s.liste ? 'z. B. [1, 2, 3]' : 'Zahl'}" aria-label="Eure Vorhersage"></label>
          <button class="btn" type="submit">Prüfen</button>
        </form>
        <div class="frost-meldung" aria-live="polite">${meldung}</div>
      </div>
    </div></div>`;
  const form = app().querySelector('.frost-eingabe');
  const input = form.querySelector('input');
  input.focus();
  form.addEventListener('submit', (e) => { e.preventDefault(); pruefen(input.value); });
}

/** Zahlen aus der Eingabe lesen: „[5, 7, 4]“, „5 7 4“ und „5,7,4“ gelten gleich. */
function zahlen(text) {
  return (String(text).match(/-?\d+/g) ?? []).map(Number);
}

function meldungSetzen(html, art) {
  const m = app().querySelector('.frost-meldung');
  m.className = `frost-meldung ${art}`;
  m.innerHTML = html;
}

function pruefen(text) {
  if (gesperrt) return;
  const s = SCHLOESSER[nr];
  const z = zahlen(text);
  if (!z.length) { meldungSetzen('Tippt erst eure Vorhersage ein, dann „Prüfen“.', 'info'); return; }
  const richtig = z.length === s.antwort.length && z.every((v, i) => v === s.antwort[i]);
  if (richtig) { geschafft(); return; }
  fehler++; fehlerGesamt++;
  const sek = Math.min(20, 5 + 5 * (fehler - 1));
  gesperrt = true;
  const form = app().querySelector('.frost-eingabe');
  form.querySelectorAll('input, button').forEach((el) => { el.disabled = true; });
  const extra = s.liste && z.length !== s.antwort.length ? ` Tipp zur Form: In der Liste stehen ${s.antwort.length} Zahlen.` : '';
  const tipp = fehler >= 2 ? `<p class="frost-tipp">💡 ${esc(s.tipp)}</p>` : '';
  let rest = sek;
  const zeige = () => meldungSetzen(`<b>❄ Falsch!</b> ${esc(text.trim())} ist es nicht.${esc(extra)} Frostbert lacht und friert euch ein: noch <b>${rest} s</b>.${tipp}`, 'falsch');
  zeige();
  timer = setInterval(() => {
    rest--;
    if (rest > 0) { zeige(); return; }
    clearInterval(timer);
    gesperrt = false;
    form.querySelectorAll('input, button').forEach((el) => { el.disabled = false; });
    const input = form.querySelector('input');
    input.select();
    input.focus();
    meldungSetzen(`Ihr könnt euch wieder bewegen. Lest den Code noch einmal und versucht es erneut.${tipp}`, 'info');
  }, 1000);
}

function geschafft() {
  const s = SCHLOESSER[nr];
  const letztes = nr === SCHLOESSER.length - 1;
  fehler = 0;
  const form = app().querySelector('.frost-eingabe');
  form.querySelectorAll('input, button').forEach((el) => { el.disabled = true; });
  meldungSetzen(`<b>🔓 Richtig!</b> Das Schloss taut auf, Frostberts Wächter Eisbart schmilzt ein Stück.<br><span class="hint">${esc(s.weg)}</span>
    <div class="row"><button class="btn" data-a="weiter">${letztes ? '🎁 Truhe öffnen' : `Weiter zu Schloss ${nr + 2}`}</button></div>`, 'richtig');
  const b = app().querySelector('[data-a="weiter"]');
  b.focus();
  b.addEventListener('click', () => {
    nr++;
    if (nr < SCHLOESSER.length) schloss(`Schloss ${nr} ist offen. Noch ${SCHLOESSER.length - nr} ${SCHLOESSER.length - nr === 1 ? 'Schloss' : 'Schlösser'}.`);
    else ende();
  });
}

function ende() {
  kopf();
  app().innerHTML = `<div class="frost">
    ${schlossLeiste(SCHLOESSER.length)}
    <div class="frost-buehne">${schneemann(SCHLOESSER.length)}
      <div class="frost-box frost-ende">
        <h3>🎁 Die Truhe springt auf!</h3>
        <p>Eisbart ist nur noch eine Pfütze mit Hut. Die Truhe springt auf, und darin liegt ein Zettel:</p>
        <div class="frost-zahl">Eure Zahl für die Zahlenwand: <b>${ZAHL}</b></div>
        <p class="hint small">Geschafft mit ${fehlerGesamt} ${fehlerGesamt === 1 ? 'Fehlversuch' : 'Fehlversuchen'}. Merkt euch die Zahl und macht mit eurem Escape Game weiter.</p>
        <div class="row"><button class="btn secondary" data-a="neu">Noch einmal von vorn</button></div>
      </div>
    </div></div>`;
  app().querySelector('[data-a="neu"]').addEventListener('click', () => {
    if (confirm('Wirklich von vorn beginnen? Die Truhe schließt sich wieder.')) start();
  });
}

export function startFrostbert() {
  document.title = 'Pythonia – Frostberts Eistruhe';
  document.body.classList.add('frostbert');
  start();
}
