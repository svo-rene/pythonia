// Spielstand: dauerhafte Daten (meta) und der laufende Run (run). Gespeichert im Browser.
import { CARDS, BUGS, HEROES, CONCEPTS, TALENTS, MAP_COLS, RELICS, ACTS, WORLDS } from './data.js';

let KEY = 'zauberlehrling-v1';   // alter Projektname, bleibt, damit Spielstände erhalten bleiben

/** Direktlink auf eine Welt (?welt=…): eigener Spielstand, der den normalen nicht berührt. */
export function setSaveSlot(name) { KEY = `zauberlehrling-v1-${name}`; }

export function newMeta() {
  return {
    talentPoints: 0,
    talents: [],
    concepts: Object.keys(CONCEPTS).filter((k) => CONCEPTS[k].start),
    stars: {},          // bester Stern-Stand je Schmiede
    starsCounted: 0,    // Sterne, die schon in Talentpunkte umgerechnet wurden
    runs: 0,
    wins: 0,
    settings: { lesehilfe: true, tempo: 'normal' },
    riddles: [],        // gelöste Rätsel
    book: { cards: [], relics: [], evos: [] },   // Zauberbuch: schon gesehene Dinge
    achievements: [],
    stufeMax: 0,        // höchste freigeschaltete Prüfungsstufe
    builds: true,       // die drei Grund-Spielweisen gibt es von Anfang an
    advanced: false,    // Eis, Kombo und zwei neue Figuren: nach dem ersten Sieg über Akt 1
    actsDone: [],       // geschaffte Akte des Hauptpfads
    worldsDone: [],     // geschaffte Nebenwelten
  };
}

export const game = { meta: newMeta(), run: null };

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(game)); } catch { /* privat oder blockiert: Spiel läuft trotzdem */ }
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    game.meta = { ...newMeta(), ...data.meta, settings: { ...newMeta().settings, ...(data.meta?.settings ?? {}) } };
    game.meta.book = { ...newMeta().book, ...(data.meta?.book ?? {}) };
    game.meta.builds = true;
    if (game.meta.wins > 0) game.meta.advanced = true;   // wer schon gewonnen hat, hat Akt 1 geschafft
    game.meta.actsDone ??= [];
    game.meta.worldsDone ??= [];
    if (game.meta.advanced && !game.meta.actsDone.includes(1)) game.meta.actsDone.push(1);
    if (game.meta.wins > 0 && !game.meta.actsDone.includes(2)) game.meta.actsDone.push(2);
    game.run = data.run?.map ? data.run : null;   // Runs aus der alten Kartenversion verwerfen
    if (game.run) { game.run.relics ??= Object.keys(RELICS).filter((k) => RELICS[k].start === game.run.hero); game.run.stats ??= newStats(); game.run.stufe ??= 0; game.run.act ??= 1; game.run.world ??= 'haupt'; }
  } catch { /* kaputter Spielstand: neu anfangen */ }
}

export function exportCode() {
  return btoa(unescape(encodeURIComponent(JSON.stringify(game))));
}

export function importCode(code) {
  const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
  if (!data.meta) throw new Error('Kein Spielstand');
  game.meta = { ...newMeta(), ...data.meta };
  game.run = data.run ?? null;
  save();
}

/** Spielstand als JSON-Datei (Download/Upload). */
export function exportFile() {
  return JSON.stringify({ app: 'pythonia', version: 1, datum: new Date().toISOString(), game }, null, 1);
}

export function importFile(text) {
  const data = JSON.parse(text);
  const g = data?.app === 'pythonia' ? data.game : null;
  if (!g || typeof g.meta !== 'object') throw new Error('Kein Spielstand');
  localStorage.setItem(KEY, JSON.stringify(g));
  load();   // prüft und ergänzt den Stand wie beim normalen Start
  save();
}

export function resetAll() {
  game.meta = newMeta();
  game.run = null;
  save();
}

// ---------- Zufall mit Startwert (Runs sind reproduzierbar) ----------
/** Klassen-Code → Startwert. Gleicher Code = gleiche Höhle und gleiche Angebote. */
export function hashSeed(text) {
  let h = 2166136261;
  for (const ch of text.trim().toUpperCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h | 0;
}

export function rng() {
  const r = game.run;
  r.seed = (r.seed + 0x6d2b79f5) | 0;
  let t = r.seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const pick = (arr) => arr[Math.floor(rng() * arr.length)];
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const hasTalent = (id) => game.meta.talents.includes(id);
export const hasSkill = (id) => game.run?.skills.includes(id);

// ---------- Run ----------
let uidCounter = 1;
export function makeCard(id, extra = {}) {
  return { uid: `${Date.now().toString(36)}-${uidCounter++}`, id, up: false, ...extra };
}

export function newStats() {
  return { damage: 0, cardsPlayed: 0, bestHit: null, predRight: 0, predWrong: 0, riddlesRight: 0, riddlesWrong: 0, relicFires: {}, turnsTaken: 0 };
}

/** Merkt sich im Zauberbuch, dass man etwas gesehen hat. */
export function noteBook(kind, id) {
  const b = game.meta.book;
  if (!b[kind].includes(id)) b[kind].push(id);
}

export function newRun(heroId = 'magierin', { seedCode = '', stufe = 0, act = 1, world = 'haupt' } = {}) {
  const hero = HEROES[heroId];
  const maxHp = hero.hp + (hasTalent('vit') ? 6 : 0);
  game.run = {
    seed: seedCode ? hashSeed(seedCode) : Math.floor(Math.random() * 2 ** 31),
    seedCode,
    stufe,
    world,
    act: world === 'haupt' ? act : WORLDS[world].level,
    // Mit freigeschalteten Spielweisen startet jede Figur mit ihrer Grundeigenschaft
    // Welten mit ohneRelikte (Weihnachtsspecial): ohne Grundeigenschaft, damit nur der Kartencode zählt
    relics: world !== 'haupt' && WORLDS[world].ohneRelikte ? [] : hero.trait ? [hero.trait] : Object.keys(RELICS).filter((k) => RELICS[k].start === heroId),
    stats: newStats(),
    hero: heroId,
    map: null,
    pos: null,        // aktueller Knoten (null = Höhleneingang)
    path: [],         // besuchte Knoten
    hp: maxHp,
    maxHp,
    gold: 20,
    exp: 0,
    level: 1,
    deck: [],
    custom: {},       // geschmiedete und reparierte Karten: id → Definition
    skills: [],
    removeCount: 0,
    freeHintUsed: false,
    elitesWon: 0,
    forgesDone: [],
    pending: null,    // betretener, noch nicht abgeschlossener Knoten
    log: [],
  };
  const deck = hero.deck.map((id) => makeCard(id));
  if (hasTalent('glut1')) {
    const i = deck.findIndex((c) => c.id === 'funke');
    if (i >= 0) deck[i] = makeCard('salve');
  }
  if (stufe >= 3) deck.push(makeCard('zaunpfahl'));
  game.run.deck = deck;
  for (const c of deck) noteBook('cards', c.id);
  for (const r of game.run.relics) noteBook('relics', r);
  // Späterer Start: Ausgleich für jeden übersprungenen Akt (Geschenke, Konzepte, Karten, Gold)
  for (let a = 2; a <= game.run.act; a++) {
    const def = ACTS[a];
    for (const id of def.geschenk ?? []) game.run.deck.push(makeCard(id));
    if (def.konzept && !game.meta.concepts.includes(def.konzept)) game.meta.concepts.push(def.konzept);
    game.run.gold += 40;
    game.run.maxHp += 6;
    game.run.hp += 6;
    game.run.level += 1;
    game.run.skipBonus = (game.run.skipBonus ?? 0) + 1;
  }
  // Welten mit eigenem Startdeck (z. B. Wegelabyrinth): Deck ersetzen, Grundeigenschaft bleibt
  const welt = world !== 'haupt' ? WORLDS[world] : null;
  if (welt?.startdeck) {
    game.run.deck = welt.startdeck.map((id) => makeCard(id));
    for (const c of game.run.deck) noteBook('cards', c.id);
  }
  game.run.map = generateMap(worldDef(game.run));
  game.meta.runs++;
  save();
}

/** Höhlenkarte wie bei Slay the Spire: 4 Pfade laufen von unten nach oben, ohne sich zu kreuzen. */
/** Bauplan der aktuellen Welt: Akt des Hauptpfads oder Nebenwelt. */
export function worldDef(run) {
  return run.world && run.world !== 'haupt' ? WORLDS[run.world] : ACTS[run.act ?? 1];
}

function generateMap(def) {
  const MAP_PLAN = def.plan;
  const rows = MAP_PLAN.length;
  const edges = new Set();
  const used = new Set();
  for (let p = 0; p < 4; p++) {
    let c = p === 0 ? Math.floor(rng() * 2) : p === 1 ? MAP_COLS - 1 - Math.floor(rng() * 2) : Math.floor(rng() * MAP_COLS);
    used.add(`${0}-${c}`);
    for (let r = 0; r < rows - 1; r++) {
      const opts = [c - 1, c, c + 1].filter((n) => n >= 0 && n < MAP_COLS
        && !(n === c + 1 && edges.has(`${r}-${c + 1}>${r + 1}-${c}`))
        && !(n === c - 1 && edges.has(`${r}-${c - 1}>${r + 1}-${c}`)));
      const n = pick(opts);
      edges.add(`${r}-${c}>${r + 1}-${n}`);
      used.add(`${r + 1}-${n}`);
      c = n;
    }
  }
  const nodes = {};
  for (let r = 0; r < rows; r++) {
    const plan = MAP_PLAN[r];
    const ids = [...used].filter((id) => id.startsWith(`${r}-`)).sort((a, b) => Number(a.split('-')[1]) - Number(b.split('-')[1]));
    ids.forEach((id, i) => {
      const c = Number(id.split('-')[1]);
      let typ = plan.typ;
      if (plan.zufall) {
        const entries = Object.entries(plan.zufall);
        let x = rng() * entries.reduce((s, [, w]) => s + w, 0);
        typ = entries.find(([, w]) => (x -= w) < 0)?.[0] ?? entries[0][0];
      }
      const node = { id, r, c, typ, x: ((c + 0.5) / MAP_COLS) * 100 + (rng() * 8 - 4), y: rng() * 16 - 8 };
      if (typ === 'kampf') node.enc = pick(plan.pool);
      if (typ === 'elite') node.enc = plan.elite ?? 'schlange';
      nodes[id] = node;
    });
    // Schmiede-Reihen: mindestens eine Schmiede, damit man sie ansteuern kann, aber keine Pflicht
    if (plan.forges) {
      const row = ids.map((id) => nodes[id]);
      if (!row.some((n) => n.typ === 'schmiede')) {
        const n = row[Math.floor(rng() * row.length)];
        n.typ = 'schmiede';
        delete n.enc;
      }
      row.filter((n) => n.typ === 'schmiede').forEach((n, k) => { n.forge = plan.forges[k % plan.forges.length]; });
    }
  }
  nodes.boss = { id: 'boss', r: rows, c: 2, typ: 'boss', enc: def.boss, x: 50, y: 0 };
  const edgeList = [...edges].map((e) => e.split('>'));
  for (const id of Object.keys(nodes)) if (nodes[id].r === rows - 1) edgeList.push([id, 'boss']);
  return { rows: rows + 1, nodes, edges: edgeList };
}

/** Nächster Akt: neue Höhle, volle Heilung, Geschenk-Karten und das neue Grundkonzept. */
export function startNextAct() {
  const run = game.run;
  run.act++;
  const a = ACTS[run.act];
  run.map = generateMap(a);
  run.pos = null;
  run.path = [];
  run.pending = null;
  run.hp = run.maxHp;
  for (const id of a.geschenk ?? []) { run.deck.push(makeCard(id)); noteBook('cards', id); }
  if (a.konzept && !game.meta.concepts.includes(a.konzept)) game.meta.concepts.push(a.konzept);
  save();
}

/** Knoten, die man vom aktuellen Standort aus betreten kann. */
export function reachable() {
  const run = game.run;
  if (!run.pos) return Object.values(run.map.nodes).filter((n) => n.r === 0).map((n) => n.id);
  return run.map.edges.filter(([a]) => a === run.pos).map(([, b]) => b);
}

/** Definition einer Karte im Deck: Basiskarte, Bug oder eigene Karte, mit Upgrade. */
export function cardDef(card) {
  const base = game.run?.custom[card.id] ?? CARDS[card.id] ?? BUGS[card.id];
  if (!base) return { name: '???', cost: 0, code: 'pass', text: '' };
  const stufe = upStufe(card);
  if (stufe && base.up) {
    if (stufe === 1) return { ...base, ...base.up, name: base.name + '+' };
    const eigen = base['up' + stufe];   // eigener Code für diese Stufe (Labyrinth-Karten)
    if (eigen) return { ...base, ...base.up, eingabe: undefined, ...eigen, name: (eigen.name ?? base.name) + '+' + stufe };
    const code = hochrechnen(base.code, base.up.code, stufe);
    if (code) {
      const [vorher, nachher] = geaenderteZahl(base.up.code, code);
      return { ...base, ...base.up, code, name: base.name + '+' + stufe,
        text: `Stufe +${stufe}, stärker als +1: Im Code wird aus ${vorher} jetzt ${nachher}. Lies selbst nach, was das bewirkt.` };
    }
    return { ...base, ...base.up, name: base.name + '+' };
  }
  return base;
}

// ---------- Upgrade-Stufen +1 bis +3 ----------
// card.up: true (alte Spielstände) oder 1, 2, 3. Ab +2 werden die Zahlen, die sich von der Grundkarte
// zu +1 ändern, im gleichen Schritt weitergezählt (range(3) → range(4) → range(5) → range(6)).
export const MAX_UP = 3;
export const upStufe = (card) => (card.up === true ? 1 : Number(card.up) || 0);

function hochrechnen(code, upCode, stufe) {
  if (typeof code !== 'string' || typeof upCode !== 'string') return null;   // Upgrade ändert nur Kosten o. Ä.: nur +1
  const zahlen = (t) => t.match(/\d+/g) ?? [];
  const gerippe = (t) => t.replace(/\d+/g, '#');
  if (gerippe(code) !== gerippe(upCode)) return null;   // Code ändert sich beim Upgrade: nur +1
  const a = zahlen(code).map(Number);
  const b = zahlen(upCode).map(Number);
  if (a.every((x, i) => x === b[i])) return null;
  if (a.some((x, i) => x + stufe * (b[i] - x) < 0)) return null;   // nichts unter 0 hochrechnen
  let i = 0;
  return upCode.replace(/\d+/g, () => { const k = i++; return String(a[k] + stufe * (b[k] - a[k])); });
}

function geaenderteZahl(upCode, code) {
  const a = upCode.match(/\d+/g) ?? [];
  const b = code.match(/\d+/g) ?? [];
  const i = a.findIndex((x, k) => x !== b[k]);
  return i < 0 ? ['?', '?'] : [a[i], b[i]];
}

/** Kann die Karte noch eine Stufe höher? */
export function kannVerbessern(card) {
  const base = game.run?.custom[card.id] ?? CARDS[card.id];
  if (!base?.up) return false;
  const s = upStufe(card);
  if (s === 0) return true;
  return s < MAX_UP && (!!base['up' + (s + 1)] || !!hochrechnen(base.code, base.up.code, s + 1));
}

export const naechsteStufe = (card) => ({ ...card, up: upStufe(card) + 1 });
export function verbessere(card) { card.up = upStufe(card) + 1; }

export function conceptUnlocked(c) {
  return game.meta.concepts.includes(c);
}
