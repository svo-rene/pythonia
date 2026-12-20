// Einstieg: Titel, Karte des Akts, Talentbaum, Run-Ende, Einstellungen.
import { ROOM_INFO, TALENTS, CONCEPTS, EXP_PER_LEVEL, RUN_SKILLS, HEROES, CARDS, FORGE_LEVEL, RELICS, EVOLUTIONS, FORGES, ACHIEVEMENTS, RIDDLES, STUFEN, ACTS, BUILDS, CARD_SETS, WORLDS } from './data.js';
import { eventRoom } from './events.js';
import { showRelics, relicCode, relicView } from './relics.js';
import { explainCode } from './explain.js';
import { tutorialMap, resetTutorials, runTutorial } from './tutorial.js';
import { game, save, load, newRun, cardDef, exportCode, importCode, exportFile, importFile, resetAll, reachable, startNextAct, worldDef, setSaveSlot } from './state.js';
import { heroSprite, enemySprite } from './sprites.js';
import { loadNatter } from './natter.js';
import { startCombat, rerenderCombat } from './combat.js';
import { forgeRoom, debugRoom, shopRoom, restRoom, rewardScreen } from './rooms.js';
import { app, esc, modal, toast, cardView, codeView } from './ui.js';
import { weltkarteSVG, ORTE as KARTEN_ORTE, KARTE_B, KARTE_H } from './weltkarte.js';
import { startFrostbert } from './frostbert.js';

// ---------- Kopfleiste ----------
function topbar() {
  const run = game.run;
  const s = game.meta.settings;
  const el = document.getElementById('topbar');
  el.innerHTML = `
    <button class="brand" data-go="title"><img class="logo-small" src="assets/logo.svg" alt=""> Pythonia</button>
    ${run ? `<span class="pill">❤ ${run.hp}/${run.maxHp}</span><span class="pill">💰 ${run.gold}</span>
      <span class="pill" title="Erfahrung">Lv ${run.level} · ${run.exp}/${EXP_PER_LEVEL} EXP</span>
      <button class="pill btnlike" data-go="deck">🂠 Deck ${run.deck.length}</button>
      ${run.seedCode ? `<span class="pill" title="Klassen-Code: alle mit diesem Code spielen dieselbe Höhle">🏫 ${esc(run.seedCode)}</span>` : ''}
      ${run.stufe ? `<span class="pill" title="Prüfungsstufe">⚔ Stufe ${run.stufe}</span>` : ''}
      <button class="pill btnlike" data-go="relics" title="Relikte und ihre Reihenfolge">🧿 ${run.relics.map((id) => RELICS[id].icon).join('') || 'Relikte'}</button>` : ''}
    <span class="spacer"></span>
    <label class="toggle"><input type="checkbox" data-set="lesehilfe" ${s.lesehilfe ? 'checked' : ''}> Lesehilfe</label>
    <label class="toggle"><input type="checkbox" data-set="tempo" ${s.tempo === 'schnell' ? 'checked' : ''}> Schnell</label>`;
  el.querySelector('[data-go="title"]').onclick = () => { if (!document.querySelector('.combat') || confirm('Zum Titel? Der Kampf startet beim Fortsetzen neu.')) showTitle(); };
  el.querySelector('[data-go="deck"]')?.addEventListener('click', showDeck);
  el.querySelector('[data-go="relics"]')?.addEventListener('click', () => showRelics(() => { topbar(); rerenderCombat(); }));
  el.querySelectorAll('[data-set]').forEach((i) => i.addEventListener('change', () => {
    if (i.dataset.set === 'lesehilfe') s.lesehilfe = i.checked;
    if (i.dataset.set === 'tempo') s.tempo = i.checked ? 'schnell' : 'normal';
    save();
    rerenderCombat();
  }));
}

function showDeck() {
  const run = game.run;
  const conc = game.meta.concepts.map((c) => CONCEPTS[c].name).join(', ');
  const skills = run.skills.map((k) => RUN_SKILLS[k].name).join(', ') || 'keine';
  const { el, close } = modal(`<h3>Dein Deck (${run.deck.length} Karten)</h3>
    <p class="hint small">Gelernte Konzepte: ${esc(conc)} · Run-Skills: ${esc(skills)}</p>
    <p class="hint small">Tippe eine Karte an, um dir ihren Code erklären zu lassen.</p>
    <div class="card-grid">${run.deck.map((c, i) => cardView(cardDef(c), { lesehilfe: game.meta.settings.lesehilfe, extra: `data-ex="${i}"` })).join('')}</div>
    <div class="row"><button class="btn ok">Schließen</button></div>`, { wide: true, onClose: () => {} });
  el.querySelector('.ok').addEventListener('click', close);
  el.querySelectorAll('[data-ex]').forEach((d) => d.addEventListener('click', () => {
    const def = cardDef(run.deck[Number(d.dataset.ex)]);
    explainCode(def.name, def.code);
  }));
}

// Mail-Link erst beim Antippen zusammensetzen (Adresse steht so nicht lesbar im Quelltext)
document.addEventListener('click', (e) => { const a = e.target.closest('[data-m]'); if (!a) return; e.preventDefault(); const [u, d] = a.dataset.m.split('|'); location.href = `mailto:${u}@${d}?subject=${encodeURIComponent('Pythonia')}`; });

// ---------- Direktlink auf eine Welt (?welt=labyrinth) ----------
// Öffnet nur diese Welt, mit eigenem Spielstand; die Weltkarte bleibt verborgen.
const LINK_WELT = (() => { const w = new URLSearchParams(location.search).get('welt'); return w && WORLDS[w] ? w : null; })();
const neuerRun = () => (LINK_WELT === 'frostbert' ? frostbertStart() : LINK_WELT ? showHeroSelect({ act: WORLDS[LINK_WELT].level, world: LINK_WELT }) : showWorldMap());

// ---------- Weihnachtsspecial: Frostberts Eistruhe (?welt=frostbert) ----------
// Kurzer Lauf ohne Figurenwahl: zwei kleine Kämpfe, dann Frostbert. Besiegt verrät er die Zahl.
// LK 12 bekommt über ?lk=12 eine andere Zahl (eigener Kurzlink frost-pythonia12)
const FROSTBERT_ZAHL = new URLSearchParams(location.search).get('lk') === '12' ? 12 : 9;

/** Startet den Lauf sofort mit fester Figur (keine Figurenwahl, spart Zeit). */
function frostbertStart() {
  newRun('magierin', { act: 1, world: 'frostbert' });
  game.run.maxHp = WORLDS.frostbert.leben;
  game.run.hp = game.run.maxHp;
  // Die Raum-Erklärungen passen hier nicht (keine Belohnungen) und kosten Zeit: als gesehen markieren
  game.meta.raeume = Object.keys(ROOM_INFO);
  save();
  showMap();
}

function frostbertTitel() {
  document.title = 'Pythonia – Frostberts Eistruhe';
  topbar();
  const run = game.run;
  app().innerHTML = `<div class="title-screen frostbert-titel">
    <div class="frostbert-bild">${enemySprite('frostbert')}</div>
    <h1>Frostberts Eistruhe</h1>
    <p class="subtitle">Pythonia · Weihnachtsspecial</p>
    <div class="frostbert-box">
      <h3>Worum es geht</h3>
      <p>Der Eiskobold <b>Frostbert</b> hat eine Zahl für euren Safe-Code in seiner Eistruhe versteckt. Bewacht wird sie von seinem Gehilfen, dem Schneemann <b>Eisbart</b>. Kämpft euch mit Zauberkarten durch zwei kleine Wachen und besiegt dann Eisbart. Eure Zauber sind <b>Python-Code</b>: Was eine Karte bewirkt, steht nirgends dran, ihr müsst ihren Code lesen.</p>
      <h3>So geht’s</h3>
      <ol>
        <li>Tippt auf einen leuchtenden Raum der Karte. Im ersten Kampf zeigt euch ein Zeigefinger Schritt für Schritt, wie alles geht.</li>
        <li>Karte antippen, dann <b>Ausspielen</b>. Jede Karte kostet Energie (Zahl oben links). Über jedem Gegner steht als Code, was er vorhat.</li>
        <li>Keine Energie mehr? <b>Zug beenden</b>. Verliert ihr, startet ihr den Kampf sofort neu.</li>
      </ol>
    </div>
    <div class="menu">
      ${run ? '<button class="btn big" data-a="continue">Weiterspielen</button>' : ''}
      <button class="btn ${run ? 'secondary' : 'big'}" data-a="new">${run ? 'Ganz von vorn beginnen' : '▶ Los geht’s'}</button>
    </div></div>`;
  app().querySelector('[data-a="continue"]')?.addEventListener('click', () => { enterPendingOrMap(); });
  app().querySelector('[data-a="new"]').addEventListener('click', () => {
    if (run && !confirm('Den laufenden Versuch abbrechen und ganz von vorn beginnen?')) return;
    frostbertStart();
  });
}

/** Verloren: Kampf sofort mit vollem Leben wiederholen. */
function frostbertNiederlage(node) {
  const run = game.run;
  topbar();
  app().innerHTML = `<div class="title-screen frostbert-titel">
    <div class="frostbert-bild">${enemySprite('frostbert')}</div>
    <h1>❄ Eingefroren!</h1>
    <p class="sub">${node.typ === 'boss' ? '„Hohoho! So schnell bekommt ihr Frostberts Zahl nicht!“, lacht Eisbart.' : 'Frostberts Wache hat euch eingefroren.'}</p>
    <p class="act-intro">Kein Problem: Ihr taut sofort wieder auf und versucht denselben Kampf noch einmal, mit vollem Leben. Tipp: Lest vor jedem Zug den Code über dem Gegner. Wie viel Schaden plant er? Dann lohnt sich Block.</p>
    <div class="menu"><button class="btn big" data-a="retry">❄ Kampf nochmal</button></div></div>`;
  app().querySelector('[data-a="retry"]').addEventListener('click', () => {
    run.hp = run.maxHp;
    run.pending = node.id;
    save();
    enterRoom(node);
  });
}

/** Frostbert ist besiegt: Er verrät die Zahl. */
function frostbertSieg() {
  game.meta.wins++;
  if (!game.meta.worldsDone.includes('frostbert')) game.meta.worldsDone.push('frostbert');
  game.run = null;
  save();
  topbar();
  app().innerHTML = `<div class="title-screen frostbert-titel">
    <div class="frostbert-bild geschmolzen">${enemySprite('frostbert')}</div>
    <h1>🎁 Eisbart ist geschmolzen!</h1>
    <p class="sub">Eisbart ist nur noch eine Pfütze mit Hut. Frostberts Eistruhe springt auf, und darin liegt ein Zettel.</p>
    <p class="frostbert-sagt">„Grrr … na gut. Ihr habt meinen Code gelesen. Frostbert wird toben, aber hier ist seine Zahl.“</p>
    <div class="frostbert-zahl">Eure Zahl für die Zahlenwand: <b>${FROSTBERT_ZAHL}</b></div>
    <p class="hint">Merkt euch die Zahl und macht mit eurem Escape Game weiter.</p>
    <div class="menu"><button class="btn secondary" data-a="new">Noch einmal spielen</button></div></div>`;
  app().querySelector('[data-a="new"]').addEventListener('click', () => { if (confirm('Wirklich noch einmal von vorn spielen?')) frostbertStart(); });
}

function showLinkTitle() {
  if (LINK_WELT === 'frostbert') { frostbertTitel(); return; }
  topbar();
  const w = WORLDS[LINK_WELT];
  const run = game.run;
  app().innerHTML = `<div class="title-screen">
    <img class="logo-big" src="assets/logo.svg" alt="">
    <h1>${w.icon} ${esc(w.name)}</h1>
    <p class="subtitle">Pythonia</p>
    <p class="act-intro">${esc(w.intro ?? w.text)}</p>
    <div class="menu">
      ${run ? '<button class="btn big" data-a="continue">Weiterspielen</button>' : ''}
      ${WORLDS.aufwaermen && LINK_WELT === 'labyrinth' ? `<button class="btn big ${run ? 'secondary' : ''}" data-a="warm">${run ? '▶ Neu beginnen' : '▶ Abenteuer beginnen'} <small>(mit Einführung)</small></button>` : ''}
      <button class="btn secondary" data-a="new">${w.icon} ${WORLDS.aufwaermen && LINK_WELT === 'labyrinth' ? 'Einführung überspringen, direkt ins Labyrinth' : run ? 'Neu beginnen' : 'Los geht’s'}</button>
      <button class="btn secondary" data-a="howto">So funktioniert's</button>
    </div>
    <p class="hint small">Versuche: ${game.meta.runs} · geschafft: ${game.meta.worldsDone.includes(LINK_WELT) ? 'ja ✔' : 'noch nicht'}</p></div>`;
  app().querySelector('[data-a="continue"]')?.addEventListener('click', () => { enterPendingOrMap(); });
  app().querySelector('[data-a="new"]').addEventListener('click', () => {
    if (run && !confirm('Den laufenden Versuch abbrechen und neu beginnen?')) return;
    neuerRun();
  });
  app().querySelector('[data-a="warm"]')?.addEventListener('click', () => {
    if (run && !confirm('Den laufenden Versuch abbrechen und neu beginnen?')) return;
    showHeroSelect({ act: 1, world: 'aufwaermen' });
  });
  app().querySelector('[data-a="howto"]').addEventListener('click', showHowto);
}

// ---------- Titel ----------
function showTitle() {
  if (LINK_WELT) { showLinkTitle(); return; }
  topbar();
  const run = game.run;
  const m = game.meta;
  app().innerHTML = `<div class="title-screen">
    <img class="logo-big" src="assets/logo.svg" alt="">
    <h1>Pythonia</h1>
    <p class="subtitle">Die Höhle der Verzweigungen</p>
    <p class="sub">Ein Deckbuilder, in dem deine Zauber Python sind.<br>Lies Code im Kampf, schreibe Code in der Schmiede, repariere Bugs.</p>
    <div class="menu">
      ${run ? '<button class="btn big" data-a="continue">Run fortsetzen</button>' : ''}
      <button class="btn big ${run ? 'secondary' : ''}" data-a="new">🗺 Neuer Run</button>
      <button class="btn secondary" data-a="talents">Talentbaum ${m.talentPoints ? `(${m.talentPoints} ${m.talentPoints === 1 ? "Punkt" : "Punkte"} frei)` : ''}</button>
      <button class="btn secondary" data-a="book">📖 Zauberbuch</button>
      <button class="btn secondary" data-a="howto">So funktioniert's</button>
      <button class="btn secondary" data-a="saves">Spielstand</button>
    </div>
    <p class="hint small">Runs: ${m.runs} · Siege: ${m.wins} · Akte geschafft: ${m.actsDone.length} von ${Object.keys(ACTS).length}</p>
    <p class="hint small about">Entstanden für meine Schülerinnen und Schüler am Gymnasium Dresden-Pieschen. Über Feedback und Hinweise freue ich mich sehr. – René Richter, <a href="#" data-m="richter|gdpie.lernsax.de">✉️ E-Mail</a><br>© 2026 René Richter · Code: MIT · Inhalte: CC BY 4.0 · Python im Browser: <a href="https://github.com/wi-wissen/Natter" target="_blank" rel="noopener">Natter</a> von Julian Dorn (MIT) · <a href="https://github.com/svo-rene/pythonia/blob/main/LIZENZEN.md" target="_blank" rel="noopener">Lizenzen</a></p></div>`;
  app().querySelector('[data-a="continue"]')?.addEventListener('click', () => { enterPendingOrMap(); });
  app().querySelector('[data-a="new"]').addEventListener('click', () => {
    if (run && !confirm('Den laufenden Run abbrechen und neu beginnen?')) return;
    showWorldMap();
  });
  app().querySelector('[data-a="talents"]').addEventListener('click', showTalents);
  app().querySelector('[data-a="howto"]').addEventListener('click', showHowto);
  app().querySelector('[data-a="book"]').addEventListener('click', showBook);
  app().querySelector('[data-a="saves"]').addEventListener('click', showSaves);
}

function showHowto() {
  const { el, close } = modal(`<h3>So funktioniert's</h3>
    <ul class="howto">
      <li><b>Karten sind Python.</b> Beim Ausspielen läuft der Code Zeile für Zeile. Links stehen deine Werte, rechts die der Gegner.</li>
      <li><b>Gegner zeigen ihre Absicht als Code.</b> Lies ihn, bevor du entscheidest. Er läuft mit den Werten nach deinem Zug.</li>
      <li><b>❓ Erklären:</b> Verstehst du einen Code nicht? Tippe auf ❓ und lass ihn dir Zeile für Zeile erklären.</li>
      <li><b>⌨ Eingabe-Karten</b> fragen beim Ausspielen nach einer Zahl, wie <code>input()</code> in Python. Du entscheidest: viele kleine Treffer oder wenige große?</li>
      <li><b>Eingebung 🔮:</b> Manchmal leuchtet eine Karte auf der Hand. Sag vorher, was sie bewirkt: Stimmt es, wirkt sie doppelt. Die Chance steigt mit deinem Level.</li>
      <li><b>Relikte 🧿</b> sind Funktionen wie <code>def zug_start():</code>. Das Spiel ruft sie selbst auf. Die Reihenfolge legst du fest, und sie zählt!</li>
      <li><b>?-Räume:</b> Code im Kopf verfolgen oder eine Entscheidung treffen. Richtig gerechnet gibt es eine Belohnung.</li>
      <li><b>Schmiede:</b> Schreibe oder ordne Code. Bestehen alle Tests, wird dein Code zu einer neuen Karte.</li>
      <li><b>Rastplatz:</b> Heilen, eine Karte verbessern oder zwei Karten zu einer <b>Evolution</b> verschmelzen (eine muss verbessert sein).</li>
      <li><b>Debug-Raum:</b> Bug-Karten haben typische Fehler. Repariert werden sie stärker.</li>
      <li><b>Händler:</b> Neue Python-Konzepte (elif, for, while), Karten, Relikte und Karten entfernen.</li>
      <li><b>Zauberbuch 📖:</b> Alles, was du entdeckt hast, und Erfolge, die neue Relikte freischalten.</li>
      <li><b>Klassen-Code 🏫:</b> Gleicher Code = gleiche Höhle für alle. Nach einem Sieg wird die nächste Prüfungsstufe frei.</li>
      <li><b>Kämpfe</b> geben Gold, <b>Schmieden</b> geben EXP. Ab 50 EXP steigst du ein Level auf.</li>
      <li><b>Talentbaum:</b> Auch verlorene Runs geben Punkte.</li>
    </ul><div class="row"><button class="btn ok">Los geht's</button><button class="btn secondary tut-reset">Einführung noch einmal zeigen</button></div>`, { onClose: () => {} });
  el.querySelector('.ok').addEventListener('click', close);
  el.querySelector('.tut-reset').addEventListener('click', () => { resetTutorials(); toast('Die Einführung startet wieder beim nächsten Kampf, in der Schmiede usw.', 'good'); close(); });
}

function showSaves() {
  const { el, close } = modal(`<h3>Spielstand</h3>
    <p>Der Spielstand wird automatisch in diesem Browser gespeichert. Mit dem Code kannst du ihn auf ein anderes Gerät mitnehmen.</p>
    <textarea class="savecode" rows="4" readonly>${esc(exportCode())}</textarea>
    <div class="row"><button class="btn secondary copy">Code kopieren</button><button class="btn secondary download">💾 Als Datei herunterladen</button><button class="btn secondary upload">📂 Datei laden</button></div>
    <input type="file" class="savefile" accept=".json,application/json" hidden>
    <p>Code eines anderen Geräts einfügen:</p>
    <textarea class="importcode" rows="3"></textarea>
    <div class="row"><button class="btn secondary import">Laden</button><button class="btn secondary danger reset">Alles zurücksetzen</button><button class="btn ok">Schließen</button></div>`, { onClose: () => {} });
  el.querySelector('.copy').addEventListener('click', () => { navigator.clipboard?.writeText(exportCode()); toast('Kopiert.'); });
  el.querySelector('.download').addEventListener('click', () => {
    save();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([exportFile()], { type: 'application/json' }));
    a.download = `pythonia-spielstand-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  });
  const fileInput = el.querySelector('.savefile');
  el.querySelector('.upload').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const f = fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    const text = await f.text();
    if (!confirm('Spielstand aus der Datei laden? Dein aktueller Stand in diesem Browser wird ersetzt.')) return;
    try { importFile(text); close(); toast('Spielstand geladen.', 'good'); showTitle(); } catch { toast('Das ist keine Spielstand-Datei von Pythonia.', 'bad'); }
  });
  el.querySelector('.import').addEventListener('click', () => {
    try { importCode(el.querySelector('.importcode').value); close(); toast('Spielstand geladen.', 'good'); showTitle(); } catch { toast('Der Code ist ungültig.', 'bad'); }
  });
  el.querySelector('.reset').addEventListener('click', () => { if (confirm('Wirklich alles löschen, auch den Talentbaum?')) { resetAll(); close(); showTitle(); } });
  el.querySelector('.ok').addEventListener('click', close);
}

// ---------- Heldenauswahl ----------
function showHeroSelect(start = { act: 1, world: 'haupt' }) {
  topbar();
  const ziel = start.world === 'haupt' ? `Akt ${start.act}: ${ACTS[start.act].name}` : `${WORLDS[start.world].icon} ${WORLDS[start.world].name}`;
  const heroes = Object.entries(HEROES).map(([id, h]) => {
    const counts = {};
    const startdeck = start.world !== 'haupt' ? WORLDS[start.world].startdeck : null;
    for (const c of startdeck ?? h.deck) counts[c] = (counts[c] ?? 0) + 1;
    const deck = Object.entries(counts).map(([c, n]) => `${n}× ${esc(CARDS[c].name)}`).join(', ');
    if (h.advanced && !game.meta.advanced) {
      return `<div class="hero-pick locked"><div class="hero-pick-fig">${heroSprite(id)}</div><b>${esc(h.name)}</b>
        <span class="hint small">🔒 Wird frei, sobald du Akt 1 zum ersten Mal geschafft hast.</span></div>`;
    }
    return `<button class="hero-pick" data-hero="${id}">
      <div class="hero-pick-fig">${heroSprite(id)}</div>
      <b>${esc(h.name)}</b>
      <span class="hint small">${esc(h.text)}</span>
      <span class="hero-stat">❤ ${h.hp} Leben</span>
      <span class="hero-gabe"><b>${RELICS[h.trait].icon} Grundeigenschaft ${esc(RELICS[h.trait].name)}:</b><code class="relic-mini">${esc(relicCode(h.trait))}</code>
        <br><small>Spielweise: ${BUILDS[h.build].icon} ${esc(BUILDS[h.build].name)}</small>${h.extra ? `<br>${esc(h.extra)}` : ''}</span>
      <span class="hero-deck">${deck}</span></button>`;
  }).join('');
  app().innerHTML = `<div class="hero-select">
    <h2>Wähle deine Figur</h2>
    <p class="hint">Ziel: <b>${esc(ziel)}</b>${start.world === 'haupt' && start.act > 1 ? ' · Du startest mit Ausgleich für die übersprungenen Akte (Karten, Gold, Leben, Level).' : ''}</p>
    <div class="run-options">
      <label>🏫 Klassen-Code <input class="seed-input" maxlength="20" placeholder="leer = zufällig"></label>
      <button class="btn secondary small day-code">Tages-Code</button>
      ${game.meta.stufeMax > 0 ? `<label>⚔ Prüfungsstufe <select class="stufe-select">${STUFEN.slice(0, game.meta.stufeMax + 1).map((t, i) => `<option value="${i}">${i}: ${esc(t)}</option>`).join('')}</select></label>` : ''}
      <p class="hint small">Gleicher Klassen-Code = gleiche Höhle und gleiche Angebote für alle. So könnt ihr vergleichen, wer am weitesten kommt.</p>
    </div>
    <div class="hero-list">${heroes}</div>
    <div class="row center"><button class="btn secondary back">Zurück</button></div></div>`;
  app().querySelector('.day-code').addEventListener('click', () => {
    const d = new Date();
    app().querySelector('.seed-input').value = `TAG-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  });
  app().querySelectorAll('[data-hero]').forEach((b) => b.addEventListener('click', () => {
    const seedCode = app().querySelector('.seed-input').value.trim().toUpperCase();
    const stufe = Number(app().querySelector('.stufe-select')?.value ?? 0);
    newRun(b.dataset.hero, { seedCode, stufe, ...start });
    showMap();
  }));
  app().querySelector('.back').addEventListener('click', LINK_WELT ? showTitle : showWorldMap);
}

// ---------- Weltkarte: Hauptpfad und Nebenwelten ----------
function showWorldMap() {
  topbar();
  const m = game.meta;
  const orte = {};
  const status = {};
  Object.entries(ACTS).forEach(([n, a]) => {
    const num = Number(n);
    const done = m.actsDone.includes(num);
    const open = !a.bald && (num === 1 || m.actsDone.includes(num - 1));
    const id = 'akt' + num;
    status[id] = done ? 'done' : open ? 'open' : 'locked';
    orte[id] = { titel: a.name, kurz: a.name.replace(/^(Die|Der|Das) /, ''), nr: num, text: a.thema, zeichen: num,
      sperre: a.bald ? 'kommt bald' : `🔒 öffnet sich nach Akt ${num - 1}`, start: () => showHeroSelect({ act: num, world: 'haupt' }) };
  });
  Object.entries(WORLDS).filter(([, w]) => !w.nurLink).forEach(([id, w]) => {
    const open = m.actsDone.includes(w.nach);
    status[id] = m.worldsDone.includes(id) ? 'done' : open ? 'open' : 'locked';
    orte[id] = { titel: w.name, kurz: w.name.replace(/^(Die|Der|Das) /, ''), text: w.text, zeichen: w.icon, frei: true,
      sperre: `🔒 öffnet sich nach Akt ${w.nach}`, start: () => showHeroSelect({ act: w.level, world: id }) };
  });
  const knoepfe = Object.entries(KARTEN_ORTE).filter(([id]) => orte[id]).map(([id, p]) => {
    const o = orte[id];
    return `<button class="wk-ort ${o.frei ? 'frei' : 'haupt'} ${status[id]}" data-ort="${id}" style="left:${(p.lx / KARTE_B) * 100}%;top:${(p.ly / KARTE_H) * 100}%">
      <span class="wk-nr">${o.zeichen}</span>${esc(o.kurz)}${status[id] === 'done' ? ' ✔' : status[id] === 'locked' ? ' 🔒' : ''}</button>`;
  }).join('');
  app().innerHTML = `<div class="worldmap">
    <h2>🗺 Weltkarte</h2>
    <p class="hint">Folge dem <b>goldenen Weg</b>: Jeder geschaffte Akt öffnet den nächsten. Die schmalen Nebenwege führen zu <b>freien Welten</b>, in denen du spielen kannst, wie du willst.</p>
    <div class="wk">${weltkarteSVG(status)}${knoepfe}</div>
    <div class="wk-info" aria-live="polite"></div>
    <div class="row center"><button class="btn secondary back">Zurück</button></div></div>`;
  const info = app().querySelector('.wk-info');
  const waehle = (id) => {
    const o = orte[id];
    const st = status[id];
    app().querySelectorAll('[data-ort]').forEach((el) => el.classList.toggle('aktiv', el.dataset.ort === id));
    info.innerHTML = `<span class="wk-nr gross ${o.frei ? 'frei' : ''}">${o.zeichen}</span>
      <div><b>${o.frei ? 'Freie Welt' : `Akt ${o.nr}`}: ${esc(o.titel)}${st === 'done' ? ' ✔' : ''}</b>
      <p>${esc(o.text)}</p>${st === 'locked' ? `<p class="wk-sperre">${esc(o.sperre)}</p>` : ''}</div>
      ${st !== 'locked' ? `<button class="btn ${st === 'done' ? 'secondary' : ''} wk-los">${st === 'done' ? 'Nochmal spielen' : 'Betreten'}</button>` : ''}`;
    info.querySelector('.wk-los')?.addEventListener('click', o.start);
  };
  app().querySelectorAll('[data-ort]').forEach((el) => el.addEventListener('click', () => waehle(el.dataset.ort)));
  const ziel = Object.keys(orte).find((id) => id.startsWith('akt') && status[id] === 'open')
    ?? Object.keys(orte).find((id) => status[id] === 'open') ?? 'akt1';
  waehle(ziel);
  app().querySelector('.back').addEventListener('click', showTitle);
}

// ---------- Höhlenkarte ----------
const ROW_H = 92;

function showMap() {
  topbar();
  const run = game.run;
  // Welten mit nur einem Kampf (Lichtung): keine Karte, sofort hinein
  if (worldDef(run).direkt && !run.pos) {
    run.pos = 'boss';
    run.path.push('boss');
    run.pending = 'boss';
    save();
    enterRoom(run.map.nodes.boss);
    return;
  }
  const { nodes, edges, rows } = run.map;
  const open = new Set(reachable());
  const visited = new Set(run.path);
  const height = rows * ROW_H + 80;
  const yOf = (n) => height - 60 - n.r * ROW_H + (n.y ?? 0);
  const walked = (a, b) => visited.has(a) && visited.has(b) && run.path.indexOf(b) === run.path.indexOf(a) + 1;
  const lines = edges.map(([a, b]) => {
    const A = nodes[a];
    const B = nodes[b];
    const cls = walked(a, b) ? 'walked' : (a === run.pos && open.has(b)) ? 'next' : '';
    return `<line x1="${A.x}%" y1="${yOf(A)}" x2="${B.x}%" y2="${yOf(B)}" class="${cls}"/>`;
  }).join('');
  const entry = !run.pos ? Object.values(nodes).filter((n) => n.r === 0)
    .map((n) => `<line x1="50%" y1="${height - 22}" x2="${n.x}%" y2="${yOf(n)}" class="next"/>`).join('') : '';
  const buttons = Object.values(nodes).map((n) => {
    const info = ROOM_INFO[n.typ];
    const isOpen = open.has(n.id);
    const label = info.name + (n.forge ? ` (${FORGE_LEVEL[n.forge]})` : '');
    return `<button class="mnode ${n.typ} ${visited.has(n.id) ? 'done' : ''} ${n.id === run.pos ? 'here' : ''} ${isOpen ? 'open' : ''}"
      style="left:${n.x}%;top:${yOf(n)}px" title="${esc(label)}" aria-label="${esc(label)}"
      ${isOpen ? `data-node="${n.id}"` : 'disabled'}><span>${info.icon}</span>${n.forge ? `<i>${FORGE_LEVEL[n.forge] === 'schwer' ? '★★' : '★'}</i>` : ''}</button>`;
  }).join('');
  const legend = Object.entries(ROOM_INFO).map(([k, i]) => `<li title="${esc(i.info ?? '')}"><span class="mnode mini ${k}"><span>${i.icon}</span></span>${i.name}</li>`).join('');
  app().innerHTML = `<div class="map">
    <div class="map-head"><h2>${run.world && run.world !== 'haupt' ? `${WORLDS[run.world].icon} ${esc(WORLDS[run.world].name)}` : `Akt ${run.act ?? 1}: ${esc(ACTS[run.act ?? 1].name)}`}</h2>
      <p class="hint">Wähle einen leuchtenden Raum. Du kannst nur den Linien nach oben folgen.</p>
      ${run.world && WORLDS[run.world]?.weiter ? `<button class="btn secondary small skip-warm">Aufwärmen überspringen → ${WORLDS[WORLDS[run.world].weiter].icon} ${esc(WORLDS[WORLDS[run.world].weiter].name)}</button>` : ''}</div>
    <div class="map-wrap">
      <div class="cave" style="height:${height}px">
        <svg class="cave-walls" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M0 0 L9 0 Q4 8 8 15 Q12 24 5 32 Q2 42 8 50 Q12 60 4 68 Q1 78 7 86 Q11 94 6 100 L0 100 Z"/>
          <path d="M100 0 L91 0 Q96 9 92 17 Q88 27 95 35 Q99 45 92 53 Q88 62 96 71 Q99 80 93 88 Q89 95 94 100 L100 100 Z"/>
        </svg>
        <svg class="cave-lines" width="100%" height="${height}">${lines}${entry}</svg>
        ${buttons}
        <div class="cave-entry">Höhleneingang</div>
      </div>
      <ul class="legend">${legend}</ul>
    </div></div>`;
  app().querySelector('.skip-warm')?.addEventListener('click', () => weiterInWelt(WORLDS[run.world].weiter, 'Aufwärmen übersprungen'));
  const betreten = (id) => {
    run.pos = id;
    run.path.push(id);
    run.stats.rooms = (run.stats.rooms ?? 0) + 1;
    run.pending = id;
    save();
    enterRoom(nodes[id]);
  };
  app().querySelectorAll('.mnode.open').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.node;
    const typ = nodes[id].typ;
    const info = ROOM_INFO[typ];
    game.meta.raeume ??= [];
    if (game.meta.raeume.includes(typ) || !info?.info) { betreten(id); return; }
    // Beim ersten Mal: kurz sagen, was dort passiert
    const { el, close } = modal(`<h2>${info.icon} ${esc(info.name)}${nodes[id].forge ? ` <small class="tag">${FORGE_LEVEL[nodes[id].forge] === 'schwer' ? '★★ schwer' : '★ leicht'}</small>` : ''}</h2>
      <p>${esc(info.info)}</p>
      <div class="row"><button class="btn ok">Hineingehen</button><button class="btn secondary anders">Anderen Raum wählen</button></div>`);
    el.querySelector('.ok').addEventListener('click', () => { game.meta.raeume.push(typ); save(); close(); betreten(id); });
    el.querySelector('.anders').addEventListener('click', () => close());
  }));
  // zur aktuellen Ebene scrollen
  const target = app().querySelector('.mnode.open') ?? app().querySelector('.mnode.here');
  target?.scrollIntoView({ block: 'center' });
  if (!run.pos) tutorialMap();
}

/** Aus einer Vorwelt (Aufwärmen) mit derselben Figur in die eigentliche Welt wechseln. */
function weiterInWelt(ziel, titel) {
  const run = game.run;
  newRun(run.hero, { seedCode: run.seedCode, stufe: run.stufe ?? 0, act: WORLDS[ziel].level, world: ziel });
  const { el, close } = modal(`<h2>${titel}</h2><p>Jetzt geht es ins <b>${WORLDS[ziel].icon} ${esc(WORLDS[ziel].name)}</b>. ${esc(WORLDS[ziel].intro ?? WORLDS[ziel].text)}</p><button class="btn ok">Los geht’s</button>`);
  el.querySelector('.ok').addEventListener('click', () => { close(); showMap(); });
}

/** Story nach dem Übungskampf: Die Labyrinthkönigin verhext die Figur und zieht sie ins Labyrinth. */
function fluchDerKoenigin(ziel) {
  const run = game.run;
  const w = WORLDS[ziel];
  newRun(run.hero, { seedCode: run.seedCode, stufe: run.stufe ?? 0, act: w.level, world: ziel });
  const neu = [...new Set(w.startdeck)].filter((id) => CARDS[id]?.set === w.set);
  const { el, close } = modal(`<div class="fluch">
      <div class="fluch-bild">${enemySprite('labkoenigin')}</div>
      <h2>Die Labyrinthkönigin</h2>
      <p>Kaum ist die Übungspuppe gefallen, wird es dunkel auf der Lichtung. Eine Gestalt tritt aus dem Nebel.</p>
      <p class="sagt">„Funke und Schutz? Damit kommst du in meinem Labyrinth nicht weit.“</p>
      <p>${w.fluchtext}</p>
      <ul class="fluch-karten">${neu.map((id) => `<li><b>${esc(CARDS[id].name)}</b> – ${esc(CARDS[id].text.split('. ')[0].replace(/\.$/, ''))}.</li>`).join('')}</ul>
      <p class="sagt">„Finde den Weg zu mir – wenn du kannst.“</p>
      <p>Der Boden gibt nach. Du landest im <b>${w.icon} ${esc(w.name)}</b>.</p>
      <button class="btn big ok">Ins Labyrinth</button></div>`, { wide: true });
  el.querySelector('.ok').addEventListener('click', () => { close(); showMap(); });
}

function enterPendingOrMap() {
  const run = game.run;
  if (run.pending) enterRoom(run.map.nodes[run.pending]);
  else showMap();
}

function roomDone() {
  const run = game.run;
  run.pending = null;
  save();
  if (run.pos === 'boss') {
    const m = game.meta;
    if (run.world === 'frostbert') { frostbertSieg(); return; }
    if (run.world && run.world !== 'haupt' && WORLDS[run.world].weiter) {
      if (WORLDS[run.world].fluch) fluchDerKoenigin(WORLDS[run.world].weiter);
      else weiterInWelt(WORLDS[run.world].weiter, '🔥 Aufgewärmt!');
      return;
    }
    if (run.world && run.world !== 'haupt') {
      if (!m.worldsDone.includes(run.world)) m.worldsDone.push(run.world);
      save();
      runOver(true);
      return;
    }
    if (!m.actsDone.includes(run.act)) m.actsDone.push(run.act);
    save();
    const next = ACTS[(run.act ?? 1) + 1];
    if (next && !next.bald) actDone(); else runOver(true);
    return;
  }
  showMap();
}

function enterRoom(node) {
  topbar();
  const t = node.typ;
  if (t === 'kampf' || t === 'elite' || t === 'boss') {
    // Weihnachtsspecial: Gegen Frostbert immer mit vollem Leben (beim ersten Mal und bei jedem neuen Versuch gleich schwer)
    if (t === 'boss' && game.run.world === 'frostbert' && game.run.hp < game.run.maxHp) {
      game.run.hp = game.run.maxHp;
      save();
      toast('❄ Vor Frostberts Truhe taut ihr auf: volles Leben!');
    }
    startCombat(node.enc, t, ({ won }) => {
      topbar();
      if (!won && game.run.world === 'frostbert') { frostbertNiederlage(node); return; }
      if (won && t !== 'boss' && game.run.world === 'frostbert') toast('✔ Gewonnen! Tippt auf den nächsten leuchtenden Raum.', 'good');
      if (!won) { runOver(false); return; }
      if (t === 'boss') { game.run.elitesWon += 0; roomDone(); return; }
      if (worldDef(game.run).ohneBelohnung) { roomDone(); return; }
      rewardScreen(t, roomDone);
    });
    // Weihnachtsspecial: kurzer Lesehinweis beim Boss (nur beim ersten Mal)
    if (t === 'boss' && game.run.world === 'frostbert') {
      setTimeout(() => runTutorial('frostbertboss', [{ sel: '.foe .intent', text: '<b>Eisbart</b> zeigt seinen Plan als Code. Die Absicht oben nennt nur den Schaden <b>dieser</b> Runde. Lest den Code: Was macht <code>lawine(runde)</code> in den nächsten Runden? Plant danach, wann ihr angreift und wann ihr blockt.' }]), 600);
    }
  } else if (t === 'schmiede') forgeRoom(node.forge, roomDone);
  else if (t === 'debug') debugRoom(roomDone);
  else if (t === 'haendler') shopRoom(roomDone);
  else if (t === 'rast') restRoom(roomDone);
  else if (t === 'raetsel') eventRoom(roomDone);
  topbar();
}

// ---------- Akt geschafft ----------
function actDone() {
  const run = game.run;
  const next = ACTS[run.act + 1];
  const newAdvanced = run.act === 1 && !game.meta.advanced;
  if (newAdvanced) { game.meta.advanced = true; save(); }
  topbar();
  app().innerHTML = `<div class="title-screen act-done">
    ${newAdvanced ? `<div class="unlock-box"><h2>✨ Neu freigeschaltet!</h2>
      <p>Zwei neue Spielweisen, ihre Karten tauchen ab sofort als Belohnung auf:</p>
      <div class="build-list">${Object.values(BUILDS).filter((b) => b.advanced).map((b) => `<div class="build"><b>${b.icon} ${esc(b.name)}</b><p>${esc(b.text)}</p></div>`).join('')}</div>
      <p>Und zwei neue Figuren für deinen nächsten Run: ${Object.values(HEROES).filter((h) => h.advanced).map((h) => `<b>${esc(h.name)}</b>`).join(' und ')}.</p></div>` : ''}
    <img class="logo-big" src="assets/logo.svg" alt="">
    <h1>Akt ${run.act} geschafft!</h1>
    <p class="sub">Der Boss ist besiegt. Ein Gang führt tiefer hinab …</p>
    <h2>Akt ${run.act + 1}: ${esc(next.name)}</h2>
    <p class="act-intro">${esc(next.intro ?? '')}</p>
    <p class="hint">Thema: <b>${esc(next.thema)}</b> · Du wirst vollständig geheilt.</p>
    ${Object.values(CARD_SETS).some((s) => s.act === run.act + 1) ? `<div class="unlock-box"><h3>Neue Kartensets in diesem Akt</h3><div class="build-list">${Object.values(CARD_SETS).filter((s) => s.act === run.act + 1).map((s) => `<div class="build"><b>${s.icon} ${esc(s.name)}</b><p>${esc(s.text)}</p></div>`).join('')}</div><p class="hint small">Ihre Karten tauchen als Belohnung und beim Händler auf, für jede Figur.</p></div>` : ''}
    ${next.geschenk ? `<p>Als Geschenk bekommst du:</p><div class="card-grid">${next.geschenk.map((id) => cardView(CARDS[id], { lesehilfe: true })).join('')}</div>` : ''}
    <div class="menu"><button class="btn big" data-a="go">Hinab in ${esc(next.name)}</button></div></div>`;
  app().querySelector('[data-a="go"]').addEventListener('click', () => { startNextAct(); showMap(); });
}

// ---------- Run-Ende ----------
function runOver(won) {
  const run = game.run;
  const meta = game.meta;
  const points = won ? 3 : 1 + run.elitesWon;
  meta.talentPoints += points;
  if (won) meta.wins++;
  const newStufe = won && (run.stufe ?? 0) + 1 > meta.stufeMax && (run.stufe ?? 0) + 1 < STUFEN.length;
  if (newStufe) meta.stufeMax = (run.stufe ?? 0) + 1;
  game.run = null;
  save();
  topbar();
  app().innerHTML = `<div class="title-screen">
    <h1>${won ? (run.world === 'labyrinth' ? '♛ Die Labyrinthkönigin ist bezwungen!' : '♛ Pythonia ist bezwungen!') : 'Der Run ist vorbei'}</h1>
    <p class="sub">${won ? (run.world && run.world !== 'haupt' ? `${esc(WORLDS[run.world].name)} ist geschafft!` : `Du hast Akt ${run.act} geschafft! Auf der Weltkarte geht es weiter, sobald der nächste Akt fertig ist.`) : `Du bist in Akt ${run.act ?? 1} gefallen. Kein Run ist verschwendet: Du bekommst trotzdem Talentpunkte.`}</p>
    <p>+${points} Talentpunkt${points === 1 ? '' : 'e'}${!won && run.elitesWon ? ` (1 + ${run.elitesWon} für Elite-Siege)` : ''}</p>
    <p class="hint">${run.stats?.rooms ?? run.path.length} ${(run.stats?.rooms ?? run.path.length) === 1 ? 'Raum' : 'Räume'} geschafft · Level ${run.level} · ${run.forgesDone.length} Schmieden gelöst${run.seedCode ? ` · Klassen-Code <b>${esc(run.seedCode)}</b>` : ''}${run.stufe ? ` · Stufe ${run.stufe}` : ''}</p>
    ${newStufe ? `<p class="good-note">⚔ Prüfungsstufe ${meta.stufeMax} freigeschaltet: ${esc(STUFEN[meta.stufeMax])}</p>` : ''}
    ${runReview(run, won)}
    <div class="menu"><button class="btn big" data-a="talents">Zum Talentbaum</button><button class="btn secondary" data-a="new">Neuer Run</button></div></div>`;
  app().querySelector('[data-a="talents"]').addEventListener('click', showTalents);
  app().querySelector('[data-a="new"]').addEventListener('click', neuerRun);
}

/** Rückblick wie bei Hades: Was war dein bester Zauber, was sagt der Meister dazu? */
function runReview(run, won) {
  const s = run.stats ?? {};
  const fav = Object.entries(s.relicFires ?? {}).sort((a, b) => b[1] - a[1])[0];
  const preds = (s.predRight ?? 0) + (s.predWrong ?? 0);
  let says;
  if (!won) says = s.bestHit && s.bestHit.dmg >= 15
    ? `„Dein ${s.bestHit.name} mit ${s.bestHit.dmg} Schaden war stark. Nächstes Mal kommst du weiter!“`
    : '„Jeder Fehler ist ein Test, der dir etwas verrät. Versuch es noch einmal.“';
  else if (s.bestHit && s.bestHit.dmg >= 20) says = `„${s.bestHit.dmg} Schaden mit einer einzigen Karte! Genau so rechnet ein Meister.“`;
  else if (preds && s.predRight / preds >= 0.6) says = '„Du liest Code, bevor er läuft. Das ist die halbe Zauberkunst.“';
  else if ((s.riddlesRight ?? 0) >= 2) says = '„Die Rätselgeister reden schon über dich.“';
  else says = '„Sauber gezaubert. Der Verzweiger hat keine Verzweigung mehr übrig.“';
  return `<div class="review">
    <h3>📜 Rückblick</h3>
    <div class="review-grid">
      <div><b>${s.damage ?? 0}</b><small>Schaden insgesamt</small></div>
      <div><b>${s.cardsPlayed ?? 0}</b><small>Karten gespielt</small></div>
      <div><b>${s.predRight ?? 0}/${preds}</b><small>Eingebungen richtig</small></div>
      <div><b>${s.riddlesRight ?? 0}</b><small>Rätsel gelöst</small></div>
    </div>
    ${s.bestHit ? `<p>Dein stärkster Zauber: <b>${esc(s.bestHit.name)}</b> mit ${s.bestHit.dmg} Schaden</p>${codeView(s.bestHit.code, { small: true })}` : ''}
    ${fav ? `<p>Fleißigstes Relikt: ${RELICS[fav[0]].icon} <b>${esc(RELICS[fav[0]].name)}</b> (${fav[1]}-mal ausgelöst)</p>` : ''}
    <p class="mentor">🧙 Der Meister sagt: ${esc(says)}</p></div>`;
}

// ---------- Zauberbuch ----------
function showBook() {
  topbar();
  const b = game.meta.book;
  const cards = Object.entries(CARDS).map(([id, c]) => b.cards.includes(id)
    ? cardView(c, { lesehilfe: false }) : '<div class="card unknown"><b>???</b></div>').join('');
  const relics = Object.keys(RELICS).map((id) => b.relics.includes(id) ? relicView(id)
    : `<div class="relic unknown"><b>???</b><p class="hint small">${RELICS[id].unlock ? `Erfolg: ${esc(ACHIEVEMENTS[RELICS[id].unlock].text)}` : 'Noch nicht gefunden.'}</p></div>`).join('');
  const evos = Object.entries(EVOLUTIONS).map(([id, e]) => {
    const known = b.evos.includes(id);
    const f = FORGES[e.forge];
    return `<div class="evo-entry ${known ? '' : 'unknown'}">
      <span>${e.zutaten.map((z) => b.cards.includes(z) ? esc(CARDS[z].name) : '???').join(' + ')} = <b>${known ? esc(f.karte.name) : '???'}</b></span>
      ${known ? codeView(f.zeilen.join('\n'), { small: true }) : '<p class="hint small">Liegen beide Karten im Deck und ist eine davon verbessert (+), kannst du sie am Rastplatz verschmelzen.</p>'}</div>`;
  }).join('');
  const ach = Object.entries(ACHIEVEMENTS).map(([id, a]) => {
    const done = game.meta.achievements.includes(id);
    return `<li class="${done ? 'done' : ''}">${done ? '🏆' : '🔒'} <b>${esc(a.name)}</b>: ${esc(a.text)} → ${RELICS[a.relic].icon} ${esc(RELICS[a.relic].name)}</li>`;
  }).join('');
  const nCards = b.cards.filter((id) => CARDS[id]).length;
  app().innerHTML = `<div class="book">
    <h2>📖 Zauberbuch</h2>
    <p class="hint">Alles, was du schon entdeckt hast. Rätsel gelöst: ${game.meta.riddles.length} von ${Object.keys(RIDDLES).length}.</p>
    <h3>Karten <small class="tag">${nCards}/${Object.keys(CARDS).length}</small></h3><div class="card-grid">${cards}</div>
    <h3>Evolutionen <small class="tag">${b.evos.length}/${Object.keys(EVOLUTIONS).length}</small></h3><div class="evo-list">${evos}</div>
    <h3>Relikte <small class="tag">${b.relics.length}/${Object.keys(RELICS).length}</small></h3><div class="relic-grid">${relics}</div>
    <h3>Erfolge <small class="tag">${game.meta.achievements.length}/${Object.keys(ACHIEVEMENTS).length}</small></h3><ul class="achievements">${ach}</ul>
    <div class="row"><button class="btn back">Zurück</button></div></div>`;
  app().querySelector('.back').addEventListener('click', showTitle);
}

// ---------- Talentbaum ----------
function showTalents() {
  topbar();
  const meta = game.meta;
  const canRespec = !game.run;
  const lines = Object.entries(TALENTS).map(([id, t]) => {
    const from = t.req ? TALENTS[t.req] : TALENTS.vit;
    if (id === 'vit') return '';
    const on = meta.talents.includes(id);
    return `<line x1="${from.x}" y1="${from.y}" x2="${t.x}" y2="${t.y}" class="${on ? 'on' : ''}"/>`;
  }).join('');
  const nodes = Object.entries(TALENTS).map(([id, t]) => {
    const owned = meta.talents.includes(id);
    const reqOk = !t.req || meta.talents.includes(t.req);
    const buyable = !owned && reqOk && meta.talentPoints > 0;
    return `<button class="tnode ${owned ? 'owned' : ''} ${buyable ? 'buyable' : ''} ${t.cluster}" style="left:${t.x}%;top:${t.y}%" data-t="${id}" ${buyable ? '' : 'aria-disabled="true"'}>
      <b>${esc(t.name)}</b><small>${esc(t.text)}</small></button>`;
  }).join('');
  app().innerHTML = `<div class="talents">
    <h2>Talentbaum <small class="tag">${meta.talentPoints} Punkte frei</small></h2>
    <p class="hint">Talente gelten für alle künftigen Runs. Punkte: Boss-Sieg 3, verlorener Run 1 plus 1 je Elite-Sieg, je 5 Schmiede-Sterne 1.</p>
    <div class="tree"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${lines}</svg>${nodes}
      <span class="cluster-label" style="left:14%;top:0">Glut</span><span class="cluster-label" style="left:86%;top:0">Frost</span>
      <span class="cluster-label" style="left:14%;top:100%">Takt</span><span class="cluster-label" style="left:86%;top:100%">Gelehrte</span></div>
    <div class="row">
      <button class="btn secondary respec" ${canRespec && meta.talents.length ? '' : 'disabled'}>Alle Punkte zurückholen</button>
      <button class="btn back">${game.run ? 'Zurück zum Run' : 'Zurück'}</button>
    </div>
    ${canRespec ? '' : '<p class="hint small">Umverteilen geht zwischen zwei Runs.</p>'}</div>`;
  app().querySelectorAll('.tnode.buyable').forEach((b) => b.addEventListener('click', () => {
    meta.talents.push(b.dataset.t);
    meta.talentPoints--;
    save();
    showTalents();
  }));
  app().querySelector('.respec').addEventListener('click', () => {
    meta.talentPoints += meta.talents.length;
    meta.talents = [];
    save();
    showTalents();
  });
  app().querySelector('.back').addEventListener('click', () => (game.run ? enterPendingOrMap() : showTitle()));
}

// ---------- Start ----------
async function boot() {
  // Rätsel-Fassung des Weihnachtsspecials (?welt=eistruhe): eigenständig, ohne Spielstand und ohne Natter (Ersatz ohne Internet)
  if (new URLSearchParams(location.search).get('welt') === 'eistruhe') { startFrostbert(); return; }
  if (LINK_WELT) { setSaveSlot(LINK_WELT); document.body.classList.add('linkwelt'); }
  load();
  if (LINK_WELT) {
    // Übungslink: alle Konzepte und Figuren frei, damit nur das Thema der Welt zählt
    for (const k of Object.keys(CONCEPTS)) if (!game.meta.concepts.includes(k)) game.meta.concepts.push(k);
    game.meta.advanced = true;
    // Die Akt-Einführungen der Hauptwelt passen hier nicht
    game.meta.tut ??= {};
    for (const k of ['akt2', 'akt3', 'akt4', 'builds']) game.meta.tut[k] = true;
    save();
  }
  app().innerHTML = '<div class="title-screen"><p class="sub">Lade den Python-Interpreter …</p></div>';
  try {
    await loadNatter();
  } catch (e) {
    app().innerHTML = `<div class="title-screen"><h1>Natter konnte nicht geladen werden</h1><p class="sub">Das Spiel braucht beim Start eine Internetverbindung (jsDelivr). ${esc(e.message)}</p></div>`;
    return;
  }
  showTitle();
  if (game.meta.runs === 0 && !LINK_WELT) showHowto();   // im Übungslink führen Aufwärmen und Einführung durchs Spiel
}

boot();
