// Oséa Cutter – läuft komplett im Browser (iPad-Safari). Videos und Projekte bleiben auf dem Gerät (IndexedDB).
import { W, H, remapWords, chunkWords, drawOverlay, drawEndCard, drawSafeZones, zoomFor } from "./overlay.js";
import { renderReel, pickMime } from "./render.js";

const $ = (id) => document.getElementById(id);

const CUT_MODES = {
  yapping:    { name: "Rasant",       text: "Fast keine Pausen. Wort an Wort, schnell und dicht.", maxGap: 0.08, padB: 0.03, padA: 0.05 },
  straff:     { name: "Straff",       text: "Kurze Atempausen bleiben, alles andere fliegt raus.", maxGap: 0.25, padB: 0.06, padA: 0.10 },
  natuerlich: { name: "Natürlich",    text: "Klingt wie du, nur ohne lange Pausen und Ähs.",       maxGap: 0.60, padB: 0.10, padA: 0.18 },
  enden:      { name: "Nur Anfang & Ende", text: "Nur vorne und hinten kürzen, Mitte bleibt.",    maxGap: 1e9,  padB: 0.15, padA: 0.30 },
};
const FILLERS = new Set(["äh","ähm","öh","öhm","ähh","ähmm","hm","hmm","mh","mhm","ehm","eh","em","uh","um","uhm","erm"]);
const norm = (t) => t.toLowerCase().replace(/[.,!?;:„“"'»«()\-–]/g, "");

const DEFAULTS = {
  appName: "Oséa Cutter", brand: "", textColor: "#EEEAE7", accentColor: "#E8B4B8", boxColor: "#350E13",
  hookBg: "#EEEAE7", hookText: "#350E13", font: "Montserrat", hookFont: "", look: "box", cutMode: "natuerlich",
  whisperModel: "schnell", apiKey: "", captionExamples: "", dictionary: "Oséa",
};
const SYSTEM_FONTS = ["Montserrat", "Helvetica Neue", "Avenir Next", "Futura", "Gill Sans", "Georgia", "Didot", "Baskerville", "Arial", "Verdana", "Trebuchet MS", "Times New Roman", "Courier New"];
const LOOKS = [
  { id: "klar", kat: "Klar", name: "Klar", beschreibung: "Aktives Wort in deiner Akzentfarbe", fontSize: 74, wordsPerLine: 4, highlight: true, outline: 5 },
  { id: "box", kat: "Klar", name: "Box", beschreibung: "Text auf deiner Markenfarbe, gut lesbar", fontSize: 66, wordsPerLine: 5, highlight: true, box: true, boxPadding: 16 },
  { id: "marker", kat: "Klar", name: "Marker", beschreibung: "Aktives Wort wird farbig hinterlegt", fontSize: 72, wordsPerLine: 4, highlight: true, wordBox: true, outline: 5 },
  { id: "zweizeilig", kat: "Klar", name: "Erklärung", beschreibung: "Mehr Text pro Zeile, ideal für Tipps", fontSize: 56, wordsPerLine: 8, highlight: true, box: true, boxAlpha: 60, boxPadding: 14 },
  { id: "leise", kat: "Ruhig", name: "Leise", beschreibung: "Klein, ohne Hervorhebung", fontSize: 58, wordsPerLine: 6, highlight: false, outline: 3, bold: false, shadow: 1 },
  { id: "kursiv", kat: "Ruhig", name: "Kursiv", beschreibung: "Sanft und persönlich, schräg gestellt", fontSize: 64, wordsPerLine: 5, highlight: true, italic: true, bold: false, shadow: 2 },
  { id: "editorial", kat: "Edel", name: "Editorial", beschreibung: "Durchsichtige Box, elegante Wirkung", fontSize: 62, wordsPerLine: 5, highlight: true, box: true, boxAlpha: 90, boxPadding: 18, bold: false },
  { id: "magazin", kat: "Edel", name: "Magazin", beschreibung: "Großbuchstaben mit Abstand, wie ein Titel", fontSize: 54, wordsPerLine: 4, highlight: true, uppercase: true, spacing: 6, shadow: 2, bold: false },
  { id: "hell", kat: "Edel", name: "Hell", beschreibung: "Helle Box mit dunkler Schrift", fontSize: 62, wordsPerLine: 5, highlight: false, box: true, invert: true, boxPadding: 16 },
  { id: "notiz", kat: "Verspielt", name: "Notiz", beschreibung: "Kleinbuchstaben, locker wie eine Notiz", fontSize: 70, wordsPerLine: 4, highlight: true, lowercase: true, wordBox: true, box: true, invert: true, boxPadding: 14 },
  { id: "bounce", kat: "Verspielt", name: "Hüpfen", beschreibung: "Aktives Wort springt und leuchtet", fontSize: 80, wordsPerLine: 3, highlight: true, pop: true, outline: 7 },
  { id: "pop", kat: "Laut", name: "Pop", beschreibung: "Großbuchstaben, aktives Wort springt", fontSize: 86, wordsPerLine: 3, highlight: true, pop: true, uppercase: true, outline: 7 },
  { id: "wort", kat: "Laut", name: "Wort für Wort", beschreibung: "Immer nur ein Wort, groß", fontSize: 110, oneWord: true, highlight: false, uppercase: true, outline: 8 },
  { id: "riesig", kat: "Laut", name: "Laut & groß", beschreibung: "Zwei Wörter, riesig, mit Marker", fontSize: 104, wordsPerLine: 2, highlight: true, uppercase: true, wordBox: true, outline: 8 },
  { id: "rasantbox", kat: "Laut", name: "Rasant", beschreibung: "Ein Wort pro Moment auf Farbfläche", fontSize: 100, oneWord: true, highlight: false, uppercase: true, box: true, boxPadding: 18 },
];

const S = { settings: null, looks: LOOKS, fonts: [], project: null, segments: [], kept: [], clickMode: "cut",
            cutMode: "natuerlich", saveTimer: null, srcUrl: null, resultUrl: null, chunks: null };

// ------------------------------------------------------------ Speicher auf dem Gerät (IndexedDB)
let dbP = null;
function db() {
  if (!dbP) dbP = new Promise((ok, fail) => {
    const r = indexedDB.open("osea-cutter", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("projects", { keyPath: "id" }); r.result.createObjectStore("blobs"); r.result.createObjectStore("kv"); };
    r.onsuccess = () => ok(r.result); r.onerror = () => fail(r.error);
  });
  return dbP;
}
async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((ok, fail) => {
    const t = d.transaction(store, mode); const st = t.objectStore(store); let res;
    const r = fn(st); if (r) r.onsuccess = () => { res = r.result; };
    t.oncomplete = () => ok(res); t.onerror = () => fail(t.error); t.onabort = () => fail(t.error || new Error("Speichern fehlgeschlagen (Speicher voll?)"));
  });
}
const putProject = (p) => tx("projects", "readwrite", s => s.put(p));
const getProject = (id) => tx("projects", "readonly", s => s.get(id));
const allProjects = () => tx("projects", "readonly", s => s.getAll());
const putBlob = (k, b) => tx("blobs", "readwrite", s => s.put(b, k));
const getBlob = (k) => tx("blobs", "readonly", s => s.get(k));
const kvGet = (k) => tx("kv", "readonly", s => s.get(k));
const kvPut = (k, v) => tx("kv", "readwrite", s => s.put(v, k));
async function deleteProject(id) {
  await tx("projects", "readwrite", s => s.delete(id));
  for (const k of ["src", "reel", "cover"]) await tx("blobs", "readwrite", s => s.delete(id + ":" + k));
}

function toast(msg, ms = 3500) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add("hidden"), ms); }
function show(view) { for (const v of ["home", "prep", "edit"]) $("view-" + v).classList.toggle("hidden", v !== view); }
const fmt = (t) => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); };

// ------------------------------------------------------------ Einstellungen & Schriften
async function loadSettings() {
  S.settings = { ...DEFAULTS, ...((await kvGet("settings")) || {}) };
  S.settings.hasApiKey = !!S.settings.apiKey;
  const custom = (await kvGet("fonts")) || [];
  for (const f of custom) { try { const ff = new FontFace(f.family, f.data); await ff.load(); document.fonts.add(ff); } catch {} }
  S.fonts = [...custom.map(f => f.family), ...SYSTEM_FONTS].filter((v, i, a) => a.indexOf(v) === i);
  S.customFonts = custom;
  $("appName").textContent = S.settings.appName; document.title = S.settings.appName;
  S.cutMode = S.settings.cutMode || "natuerlich";
}
async function addFont(file) {
  try {
    const data = await file.arrayBuffer();
    const family = file.name.replace(/\.(ttf|otf|woff2?)$/i, "").replace(/[-_](regular|bold|black|semibold|medium|light|extrabold)$/i, "").replace(/[-_]/g, " ").trim();
    const ff = new FontFace(family, data); await ff.load(); document.fonts.add(ff);
    const list = ((await kvGet("fonts")) || []).filter(f => f.family !== family); list.push({ family, data });
    await kvPut("fonts", list); await loadSettings(); fontOptions($("s_font"), family); toast(`Schrift „${family}“ hinzugefügt.`);
  } catch (e) { toast("Diese Schrift-Datei konnte ich nicht lesen."); }
  showFontList();
}
function showFontList() { $("s_fontList").textContent = S.customFonts.length ? "Eigene Schriften: " + S.customFonts.map(f => f.family).join(", ") : ""; }

function renderModes(el, small) {
  el.innerHTML = "";
  for (const [id, m] of Object.entries(CUT_MODES)) {
    const b = document.createElement(small ? "button" : "div");
    b.className = (small ? "chip" : "mode") + (S.cutMode === id ? " active" : "");
    b.innerHTML = small ? m.name : `<b>${m.name}</b><span>${m.text}</span>`;
    b.title = m.text;
    b.onclick = () => { S.cutMode = id; if (S.project) { S.project.cutMode = id; recompute(); save(); } renderModes(el, small); };
    el.appendChild(b);
  }
}

async function home() {
  $("video").pause(); show("home"); renderModes($("modes"), false);
  const list = (await allProjects()).sort((a, b) => b.created - a.created);
  $("projects").innerHTML = list.length ? "" : `<p class="hint">Noch keine Reels. Wähle oben dein erstes Video.</p>`;
  for (const p of list) {
    const d = document.createElement("div"); d.className = "proj";
    d.innerHTML = `<div><b></b><small>${new Date(p.created).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}</small></div>
      <div>${p.rendered ? '<span class="tag">fertig</span>' : ""}<button class="x" title="Löschen">✕</button></div>`;
    d.querySelector("b").textContent = p.name;
    d.onclick = () => openProject(p.id);
    d.querySelector(".x").onclick = async (e) => {
      e.stopPropagation();
      const x = e.currentTarget;
      if (x.dataset.sure) { await deleteProject(p.id); home(); }
      else { x.dataset.sure = 1; x.textContent = "Wirklich löschen?"; setTimeout(() => { x.textContent = "✕"; delete x.dataset.sure; }, 3000); }
    };
    $("projects").appendChild(d);
  }
}

// ------------------------------------------------------------ Video wählen & vorbereiten
function setupUpload() {
  const drop = $("drop");
  $("file").onchange = (e) => e.target.files[0] && createProject(e.target.files[0]);
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) createProject(f); };
}
function probeDuration(blob) {
  return new Promise((ok) => {
    const v = document.createElement("video"); v.preload = "metadata"; v.src = URL.createObjectURL(blob);
    v.onloadedmetadata = () => { ok(v.duration || 0); URL.revokeObjectURL(v.src); };
    v.onerror = () => ok(0);
  });
}
async function createProject(file) {
  $("uploadBar").classList.remove("hidden");
  try {
    try { navigator.storage && navigator.storage.persist && await navigator.storage.persist(); } catch {}
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const s = S.settings;
    const p = {
      id, name: (file.name || "Reel").replace(/\.[^.]+$/, ""), created: Date.now(), status: "transkript",
      words: [], duration: await probeDuration(file), cutMode: S.cutMode, look: s.look,
      style: { textColor: s.textColor, accentColor: s.accentColor, boxColor: s.boxColor, hookBg: s.hookBg, hookText: s.hookText,
               font: s.font, hookFont: s.hookFont, position: 68, sizeScale: 1, subtitles: true, zoom: 1, brightness: 0 },
      hook: { text: "", duration: 3, position: 14, uppercase: false }, caption: "", rendered: false,
    };
    await putBlob(id + ":src", file);
    await putProject(p);
    openProject(id);
  } catch (e) { toast("Das Video konnte nicht gespeichert werden: " + e.message, 7000); }
  finally { $("uploadBar").classList.add("hidden"); $("file").value = ""; }
}

async function decodeAudio16k(blob) {
  const buf = await blob.arrayBuffer();
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Ctx(1, 16000, 16000);
  const ab = await ctx.decodeAudioData(buf);
  if (ab.sampleRate === 16000 && ab.numberOfChannels === 1) return ab.getChannelData(0);
  // auf 16 kHz Mono umrechnen
  const off = new Ctx(1, Math.ceil(ab.duration * 16000), 16000);
  const src = off.createBufferSource(); src.buffer = ab; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

let worker = null;
async function transcribe(p) {
  show("prep");
  $("prepTitle").textContent = "Ich höre dir zu …"; $("prepMsg").textContent = "Ton wird vorbereitet …"; $("prepBar").style.width = "2%";
  const blob = await getBlob(p.id + ":src");
  let audio;
  try { audio = await decodeAudio16k(blob); }
  catch (e) { throw new Error("Den Ton aus diesem Video konnte ich nicht lesen. Versuch es bitte mit einem .mp4 oder .mov vom iPhone."); }
  if (!worker) worker = new Worker(new URL("./transcribe-worker.js", import.meta.url), { type: "module" });
  const files = {};
  return new Promise((ok, fail) => {
    worker.onmessage = (e) => {
      const m = e.data;
      if (m.type === "status") $("prepMsg").textContent = m.text;
      if (m.type === "download") {
        files[m.file] = [m.loaded, m.total];
        const l = Object.values(files).reduce((s, f) => s + f[0], 0), t = Object.values(files).reduce((s, f) => s + f[1], 0);
        $("prepMsg").textContent = `Sprachmodell wird einmalig geladen … ${Math.round(l / 1e6)} von ${Math.round(t / 1e6)} MB`;
        $("prepBar").style.width = Math.round(l / t * 30) + "%";
      }
      if (m.type === "progress") { $("prepBar").style.width = Math.round(30 + m.value * 70) + "%"; $("prepMsg").textContent = `Ich höre zu und schreibe mit … ${Math.round(m.value * 100)} %`; }
      if (m.type === "done") ok(m.words);
      if (m.type === "error") fail(new Error(m.text));
    };
    worker.onerror = () => { worker = null; fail(new Error("Die Spracherkennung konnte nicht geladen werden. Bitte prüfe die Internetverbindung und lade die Seite neu.")); };
    worker.postMessage({ audio, model: S.settings.whisperModel }, [audio.buffer]);
  });
}

let currentId = null;
function retry() { if (currentId) openProject(currentId); }
async function openProject(id) {
  currentId = id;
  let p = await getProject(id);
  if (p.status === "transkript") {
    try {
      p.words = applyDict(await transcribe(p)); p.status = "bereit"; await putProject(p);
    } catch (e) {
      show("prep"); $("prepTitle").textContent = "Das hat leider nicht geklappt"; $("prepMsg").textContent = e.message;
      $("prepBar").style.width = "0";
      p.status = "transkript"; return;
    }
  }
  S.project = p; S.cutMode = p.cutMode || S.cutMode;
  if (!p.autoDone) { autoMark(p.words); p.autoDone = true; }
  show("edit");
  $("projName").value = p.name;
  if (S.srcUrl) URL.revokeObjectURL(S.srcUrl);
  S.srcUrl = URL.createObjectURL(await getBlob(id + ":src"));
  $("video").src = S.srcUrl;
  renderModes($("cutModesSmall"), true);
  fillLook(); fillHook(); recompute(); renderWords(); showTab("schnitt");
  $("renderMsg").textContent = ""; $("renderBarWrap").classList.add("hidden"); $("coverBox").classList.add("hidden");
  $("result").classList.add("hidden");
  if (p.rendered) showResult();
  save();
}

// ------------------------------------------------------------ Schnitt-Logik
function autoMark(words) {
  words.forEach(w => { if (w.auto) { w.cut = false; delete w.auto; } });
  for (let i = 0; i < words.length; i++) {
    const n = norm(words[i].t);
    if (FILLERS.has(n)) { words[i].cut = true; words[i].auto = "Füllwort"; continue; }
    // Versprecher: gleiches Wort / gleiche zwei Wörter direkt hintereinander -> das erste raus
    if (i + 1 < words.length && n && n === norm(words[i + 1].t)) { words[i].cut = true; words[i].auto = "Wiederholung"; continue; }
    if (i + 3 < words.length && n && n + norm(words[i + 1].t) === norm(words[i + 2].t) + norm(words[i + 3].t)) {
      words[i].cut = words[i + 1].cut = true; words[i].auto = words[i + 1].auto = "Wiederholung"; i++;
    }
  }
}

function computeSegments(words, mode, duration) {
  const m = CUT_MODES[mode] || CUT_MODES.natuerlich;
  const kept = words.map((w, i) => ({ ...w, i })).filter(w => !w.cut);
  if (!kept.length) return [];
  if (mode === "enden") {
    // nur vorne/hinten kürzen, aber rausgeklickte Wörter trotzdem entfernen
    const segs = []; let a = Math.max(0, kept[0].s - m.padB), prev = kept[0];
    for (const w of kept.slice(1)) {
      if (w.i !== prev.i + 1) { segs.push([a, prev.e + 0.05]); a = w.s - 0.05; }
      prev = w;
    }
    segs.push([a, Math.min(duration, prev.e + m.padA)]);
    return segs;
  }
  const segs = []; let a = Math.max(0, kept[0].s - m.padB), prev = kept[0];
  for (const w of kept.slice(1)) {
    const gap = w.s - prev.e;
    if (w.i === prev.i + 1 && gap <= m.maxGap) { prev = w; continue; }
    const half = Math.max(0, gap / 2);
    segs.push([a, prev.e + Math.min(m.padA, half)]);
    a = w.s - Math.min(m.padB, half);
    prev = w;
  }
  segs.push([a, Math.min(duration || 1e9, prev.e + m.padA)]);
  return segs.filter(([x, y]) => y - x > 0.04);
}

function recompute() {
  const p = S.project;
  S.segments = computeSegments(p.words, S.cutMode, p.duration);
  S.kept = p.words.filter(w => !w.cut);
  S.outLen = S.segments.reduce((s, [a, b]) => s + b - a, 0);
  const before = p.duration || 0;
  $("lengths").innerHTML = `Vorher <b>${fmt(before)}</b> → nachher <b>${fmt(S.outLen)}</b>` +
    (before ? ` · ${Math.max(0, Math.round((1 - S.outLen / before) * 100))} % kürzer` : "");
  if (S.wordEls) S.wordEls.forEach((el, i) => el.classList.toggle("cut", !!p.words[i].cut));
  S.segVersion = (S.segVersion || 0) + 1; rebuildChunks();
  renderPauses();
}
function srcToOut(t) { // Zeit im Original -> Zeit im fertigen Reel
  let off = 0; for (const [a, b] of S.segments) { if (t < a) return off; if (t <= b) return off + t - a; off += b - a; } return off;
}
function outToSrc(o) {
  let off = 0; for (const [a, b] of S.segments) { if (o <= off + (b - a)) return a + (o - off); off += b - a; }
  return S.segments.length ? S.segments[S.segments.length - 1][1] : 0;
}

// ------------------------------------------------------------ Wort-Editor
function renderWords() {
  const box = $("words"); box.innerHTML = ""; S.wordEls = [];
  S.project.words.forEach((w, i) => {
    const el = document.createElement("i");
    el.className = "w" + (w.cut ? " cut" : "") + (w.auto ? " auto" : "") + (w.deleted ? " del" : "");
    el.textContent = w.t; el.dataset.i = i;
    if (w.auto) el.title = "Automatisch erkannt: " + w.auto;
    el.onclick = () => wordClick(i, el);
    box.appendChild(el); box.appendChild(document.createTextNode(" "));
    S.wordEls.push(el);
  });
  renderPauses();
}
function renderPauses() {
  if (!S.wordEls) return;
  $("words").querySelectorAll(".pause").forEach(e => e.remove());
  const m = CUT_MODES[S.cutMode]; const ws = S.project.words;
  for (let i = 0; i + 1 < ws.length; i++) {
    const gap = ws[i + 1].s - ws[i].e;
    if (gap > Math.max(0.35, m.maxGap) && S.cutMode !== "enden") {
      const p = document.createElement("i"); p.className = "pause"; p.textContent = "⏸ " + gap.toFixed(1).replace(".", ",") + " s";
      S.wordEls[i].after(p);
    }
  }
}
function wordClick(i, el) {
  const w = S.project.words[i];
  if (S.clickMode === "cut") { w.cut = !w.cut; if (!w.cut) delete w.auto; el.classList.toggle("auto", !!w.auto); recompute(); save(); }
  else if (S.clickMode === "play") { const v = $("video"); v.currentTime = Math.max(0, w.s - 0.05); v.play(); }
  else if (S.clickMode === "edit") {
    el.contentEditable = "true"; el.focus();
    document.getSelection().selectAllChildren(el);
    const done = () => { el.contentEditable = "false"; const t = el.textContent.trim(); if (t) { w.t = t; rebuildChunks(); S.segVersion++; save(); } else el.textContent = w.t; };
    el.onblur = done; el.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } };
  }
}
function resetCuts(auto) {
  S.project.words.forEach(w => { w.cut = false; delete w.auto; });
  if (auto) autoMark(S.project.words);
  renderWords(); recompute(); save(); toast(auto ? "Füllwörter und Wiederholungen neu markiert." : "Alle Wörter sind wieder drin.");
}

// ------------------------------------------------------------ Vorschau

// ------------------------------------------------------------ Wörterbuch
const plain = (t) => norm(t).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function applyDict(words) {
  const rules = (S.settings.dictionary || "").split("\n").map(l => l.trim()).filter(Boolean).map(l => {
    const [a, b] = l.includes("=") ? l.split("=").map(x => x.trim()) : [l, l];
    return { from: plain(a), to: b };
  }).filter(r => r.from && r.to);
  let n = 0;
  for (const w of words) for (const r of rules) {
    if (plain(w.t) === r.from) {
      const trail = (w.t.match(/[.,!?;:]+$/) || [""])[0];
      const nt = r.to + trail; if (nt !== w.t) { w.t = nt; n++; }
    }
  }
  return Object.assign(words, { changed: n });
}
function dictNow() {
  const r = applyDict(S.project.words); renderWords(); rebuildChunks(); S.segVersion++; save();
  toast(r.changed ? `${r.changed} Wörter korrigiert.` : "Nichts zu korrigieren. Wörter trägst du in den Einstellungen ein.");
}

// ------------------------------------------------------------ Storyboard
let boardMode = "text";
function setBoard(m) {
  boardMode = m;
  document.querySelectorAll("#viewMode button").forEach(b => b.classList.toggle("active", b.dataset.v === m));
  $("textView").classList.toggle("hidden", m !== "text"); $("board").classList.toggle("hidden", m !== "board");
  if (m === "board") renderBoard();
}
let thumbJob = 0;
function renderBoard() {
  const box = $("board"); box.innerHTML = ""; const p = S.project; const job = ++thumbJob;
  const cards = [];
  S.chunks.forEach((ch) => {
    const srcIdx = ch.map(w => w.i);
    const card = document.createElement("div"); card.className = "sb";
    const cv = document.createElement("canvas"); cv.width = 180; cv.height = 320; cv.title = "Antippen: Vorschau springt hierher";
    cv.onclick = () => { $("video").currentTime = p.words[srcIdx[0]].s; };
    const meta = document.createElement("div"); meta.className = "sb-meta"; meta.textContent = fmt(ch[0].s);
    const ta = document.createElement("textarea"); ta.rows = 3; ta.value = ch.map(w => w.t).join(" ");
    ta.onchange = () => editChunk(srcIdx, ta.value);
    const cut = document.createElement("button"); cut.className = "ghost small"; cut.textContent = "✂ Stelle rausschneiden";
    cut.onclick = () => { srcIdx.forEach(i => { p.words[i].cut = true; }); recompute(); renderWords(); save(); renderBoard(); toast("Stelle rausgeschnitten. Im Text-Modus holst du sie zurück."); };
    card.append(cv, meta, ta, cut); box.appendChild(card);
    cards.push({ cv, t: p.words[srcIdx[0]].s + 0.15 });
  });
  if (!cards.length) box.innerHTML = '<p class="hint">Keine Untertitel vorhanden.</p>';
  drawThumbs(cards, job);
}
async function drawThumbs(cards, job) {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = S.srcUrl;
  await new Promise(r => { v.onloadeddata = r; v.onerror = r; });
  for (const c of cards) {
    if (job !== thumbJob) break;
    v.currentTime = c.t; await new Promise(r => { v.onseeked = r; setTimeout(r, 1500); });
    const x = c.cv.getContext("2d"), vw = v.videoWidth, vh = v.videoHeight; if (!vw) continue;
    const sc = Math.max(180 / vw, 320 / vh); x.drawImage(v, (180 - vw * sc) / 2, (320 - vh * sc) / 2, vw * sc, vh * sc);
  }
  v.removeAttribute("src"); v.load();
}
function editChunk(idxs, value) {
  const ws = S.project.words, tokens = value.trim().split(/\s+/).filter(Boolean);
  idxs.forEach((wi, k) => {
    if (k < tokens.length) { ws[wi].t = tokens[k]; delete ws[wi].deleted; } else ws[wi].deleted = true;
  });
  if (tokens.length > idxs.length && idxs.length) ws[idxs[idxs.length - 1]].t += " " + tokens.slice(idxs.length).join(" ");
  rebuildChunks(); S.segVersion++; renderWords(); save();
}

// ------------------------------------------------------------ Vorschau
function curLook() { return S.looks.find(l => l.id === S.project.look) || S.looks[0]; }
const ovc = () => $("ov").getContext("2d");
function rebuildChunks() {
  const { words } = remapWords(S.project.words, S.segments);
  const look = curLook();
  S.chunks = chunkWords(words, look.oneWord ? 1 : (look.wordsPerLine || 4));
}
let lastKey = "";
function tick() {
  const v = $("video"), p = S.project;
  if (p && !$("view-edit").classList.contains("hidden")) {
    if (!v.paused && S.segments.length) {
      const t = v.currentTime;
      if (!S.segments.find(([a, b]) => t >= a && t < b)) {
        const next = S.segments.find(([a]) => a > t);
        if (next) v.currentTime = next[0];
        else {
          v.pause(); v.currentTime = S.segments[0][0];
          const en = p.end; if (en && (en.text || "").trim()) S.endUntil = performance.now() + (+en.duration || 2) * 1000;
        }
      }
    }
    const o = srcToOut(v.currentTime);
    $("scrubFill").style.width = (S.outLen ? Math.min(100, o / S.outLen * 100) : 0) + "%";
    $("timeLbl").textContent = fmt(o) + " / " + fmt(S.outLen);
    $("playBtn").textContent = v.paused ? "▶" : "❚❚";
    const segI = S.segments.findIndex(([a, b]) => v.currentTime >= a - 0.001 && v.currentTime < b);
    v.style.transform = `scale(${zoomFor(segI, p.style)})`;
    if (!v.paused) S.endUntil = 0;
    v.style.filter = `brightness(${1 + (+p.style.brightness || 0) * 1.6})`;
    // aktuelles Wort im Editor markieren
    let idx = -1; const ws = p.words, t = v.currentTime;
    for (let i = 0; i < ws.length; i++) { if (t >= ws[i].s - 0.02 && t < ws[i].e + 0.15) { idx = i; break; } }
    if (S.wordEls && S._now !== idx) { if (S._now >= 0 && S.wordEls[S._now]) S.wordEls[S._now].classList.remove("now"); if (idx >= 0 && S.wordEls[idx]) S.wordEls[idx].classList.add("now"); S._now = idx; }
    const endOn = S.endUntil && performance.now() < S.endUntil;
    const key = o.toFixed(2) + JSON.stringify(p.style) + p.look + JSON.stringify(p.hook) + S.segVersion + (endOn ? "E" + Math.round(performance.now() / 50) : "");
    if (key !== lastKey) {
      lastKey = key; const c = ovc();
      if (endOn) { c.clearRect(0, 0, W, H); drawEndCard(c, p.end, p.style, 1 - (S.endUntil - performance.now()) / 1000 / (+p.end.duration || 2)); }
      else drawOverlay(c, o, S.chunks, curLook(), p.style, p.hook);
      if (S.safe) drawSafeZones(c);
    }
  }
  requestAnimationFrame(tick);
}

function shadowRing(r, c) { const s = []; for (let a = 0; a < 16; a++) { const x = Math.cos(a / 16 * 2 * Math.PI) * r, y = Math.sin(a / 16 * 2 * Math.PI) * r; s.push(`${x.toFixed(1)}px ${y.toFixed(1)}px 0 ${c}`); } return s.join(","); }
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function esc(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function togglePlay() {
  const v = $("video");
  if (v.paused) { if (!S.segments.find(([a, b]) => v.currentTime >= a && v.currentTime < b)) v.currentTime = outToSrc(srcToOut(v.currentTime)); v.play(); }
  else v.pause();
}
function setupScrub() {
  const sc = $("scrub");
  const go = (e) => { const r = sc.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); $("video").currentTime = outToSrc(f * S.outLen) + 0.001; };
  sc.onpointerdown = (e) => { go(e); sc.setPointerCapture(e.pointerId); sc.onpointermove = (ev) => go(ev); };
  sc.onpointerup = sc.onpointercancel = () => { sc.onpointermove = null; };
  document.addEventListener("keydown", (e) => { if (e.code === "Space" && S.project && !$("view-edit").classList.contains("hidden") && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && !e.target.isContentEditable) { e.preventDefault(); togglePlay(); } });
}

// ------------------------------------------------------------ Look & Hook
function fontOptions(sel, value, withEmpty) {
  sel.innerHTML = (withEmpty ? `<option value="">wie Untertitel</option>` : "") + S.fonts.map(f => `<option>${esc(f)}</option>`).join("");
  sel.value = value || (withEmpty ? "" : "Arial");
}
let lookKat = "Alle";
function lookDemo(l, st) {
  const big = document.createElement("canvas"); big.width = W; big.height = H;
  const words = (l.oneWord ? ["Echt"] : ["So", "sieht", "es", "bei", "dir", "aus"].slice(0, Math.min(6, l.wordsPerLine || 4)))
    .map((t, i) => ({ t, s: i * 0.5, e: i * 0.5 + 0.45 }));
  const ch = chunkWords(words, l.oneWord ? 1 : (l.wordsPerLine || 4));
  drawOverlay(big.getContext("2d"), l.oneWord ? 0.1 : 1.1, ch, l, { ...st, position: 50, sizeScale: 1, subtitles: true }, null);
  const c = document.createElement("canvas"); c.width = 540; c.height = 200;
  const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 540, 200); g.addColorStop(0, "#8a8079"); g.addColorStop(1, "#3b3430");
  x.fillStyle = g; x.fillRect(0, 0, 540, 200); x.drawImage(big, 0, 760, 1080, 400, 0, 0, 540, 200);
  return c;
}
function fillLook() {
  const st = S.project.style, box = $("looks"); box.innerHTML = "";
  const kats = ["Alle", ...new Set(S.looks.map(l => l.kat))];
  $("lookKats").innerHTML = "";
  for (const k of kats) { const b = document.createElement("button"); b.className = "chip" + (k === lookKat ? " active" : ""); b.textContent = k; b.onclick = () => { lookKat = k; fillLook(); }; $("lookKats").appendChild(b); }
  for (const l of S.looks.filter(l => lookKat === "Alle" || l.kat === lookKat)) {
    const d = document.createElement("div"); d.className = "look" + (S.project.look === l.id ? " active" : "");
    const demo = document.createElement("div"); demo.className = "demo"; demo.appendChild(lookDemo(l, st));
    d.appendChild(demo); d.insertAdjacentHTML("beforeend", `<b>${l.name}</b><p>${l.beschreibung}</p>`);
    d.onclick = () => { S.project.look = l.id; rebuildChunks(); S.segVersion++; fillLook(); save(); };
    box.appendChild(d);
  }
  fontOptions($("font"), st.font);
  for (const k of ["textColor", "accentColor", "boxColor", "position", "sizeScale", "zoom", "brightness"]) $(k).value = st[k] ?? { position: 68, sizeScale: 1, zoom: 1, brightness: 0 }[k];
  $("subOn").checked = st.subtitles !== false;
  $("jumpZoom").value = st.jumpZoom || "aus";
  $("safeOn").checked = !!S.safe;
}
function bindLook() {
  const st = () => S.project.style;
  $("jumpZoom").onchange = (e) => { st().jumpZoom = e.target.value; save(); };
  $("safeOn").onchange = (e) => { S.safe = e.target.checked; S.segVersion++; };
  $("endText").oninput = (e) => { endOf().text = e.target.value; save(); };
  $("endSub").oninput = (e) => { endOf().sub = e.target.value; save(); };
  $("endDur").onchange = (e) => { endOf().duration = +e.target.value; save(); };
  $("endPreview").onclick = () => { S.endUntil = performance.now() + (+endOf().duration || 2) * 1000; $("video").pause(); };
  for (const k of ["textColor", "accentColor", "boxColor", "font"]) $(k).oninput = (e) => { st()[k] = e.target.value; fillLook(); save(); };
  for (const k of ["position", "sizeScale", "zoom", "brightness"]) $(k).oninput = (e) => { st()[k] = +e.target.value; save(); };
  $("subOn").onchange = (e) => { st().subtitles = e.target.checked; save(); };
  $("hookText").oninput = (e) => { S.project.hook.text = e.target.value; save(); };
  $("hookDur").onchange = (e) => { S.project.hook.duration = +e.target.value; save(); };
  $("hookPos").oninput = (e) => { S.project.hook.position = +e.target.value; save(); };
  $("hookUpper").onchange = (e) => { S.project.hook.uppercase = e.target.checked; save(); };
  $("hookBg").oninput = (e) => { st().hookBg = e.target.value; save(); };
  $("hookTextColor").oninput = (e) => { st().hookText = e.target.value; save(); };
  $("hookFont").onchange = (e) => { st().hookFont = e.target.value; save(); };
  $("caption").oninput = (e) => { S.project.caption = e.target.value; save(); };
}
function endOf() { if (!S.project.end) S.project.end = { text: "", sub: "", duration: 2 }; return S.project.end; }
function fillHook() {
  const h = S.project.hook, st = S.project.style;
  const en = endOf(); $("endText").value = en.text || ""; $("endSub").value = en.sub || ""; $("endDur").value = String(en.duration || 2);
  $("hookText").value = h.text || ""; $("hookDur").value = String(h.duration ?? 3); $("hookPos").value = h.position ?? 14;
  $("hookUpper").checked = !!h.uppercase; $("hookBg").value = st.hookBg; $("hookTextColor").value = st.hookText;
  fontOptions($("hookFont"), st.hookFont, true);
  $("caption").value = S.project.caption || "";
  $("kiHint").textContent = S.settings.hasApiKey ? "" : "Für die ✨-Knöpfe brauchst du einen Claude-API-Schlüssel (Einstellungen). Ohne Schlüssel funktioniert alles andere ganz normal.";
  $("hookIdeas").innerHTML = "";
}
function showTab(name) {
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("hidden", t.id !== "tab-" + name));
}
// ------------------------------------------------------------ KI (Claude, optional)
let sdkP = null;
async function claude() {
  if (!S.settings.apiKey) throw new Error("Für diese Funktion brauchst du einen Claude-API-Schlüssel (Einstellungen).");
  if (!sdkP) sdkP = import("https://cdn.jsdelivr.net/npm/@anthropic-ai/sdk@1.12.0/+esm");
  const { default: Anthropic } = await sdkP;
  return new Anthropic({ apiKey: S.settings.apiKey, dangerouslyAllowBrowser: true });
}
async function ask(prompt, schema) {
  const client = await claude();
  const resp = await client.beta.messages.create({
    model: "claude-opus-5-5", max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"], fallbacks: "default",
    output_config: { effort: "low", format: { type: "json_schema", schema } },
    messages: [{ role: "user", content: prompt }],
  });
  if (resp.stop_reason === "refusal") throw new Error("Claude hat diese Anfrage abgelehnt.");
  return JSON.parse(resp.content.find(b => b.type === "text").text);
}
const transcriptText = () => S.project.words.filter(w => !w.cut).map(w => w.t).join(" ");
async function kiHooks() {
  const b = $("btnHooks"); b.disabled = true; b.textContent = "Claude denkt nach …";
  try {
    const r = await ask("Du schreibst Hook-Texte für Instagram-Reels auf Deutsch. Ein Hook ist der kurze Text, der in den ersten 3 Sekunden oben im Video steht und zum Weiterschauen bringt.\n" +
      `Über die Marke: ${S.settings.brand || "keine Angaben"}\n\nDas wird im Video gesagt:\n<transkript>\n${transcriptText()}\n</transkript>\n\n` +
      "Schreibe 6 verschiedene Hooks (je höchstens 9 Wörter), passend zum Inhalt, in Du-Form, ohne Emojis und ohne Hashtags. Mische Stile: Frage, Versprechen, Fehler-Warnung, Zahl, Neugier, Meinung.",
      { type: "object", properties: { hooks: { type: "array", items: { type: "string" } } }, required: ["hooks"], additionalProperties: false });
    $("hookIdeas").innerHTML = "";
    for (const h of r.hooks) { const x = document.createElement("button"); x.className = "idea"; x.textContent = h; x.onclick = () => { $("hookText").value = h; S.project.hook.text = h; save(); }; $("hookIdeas").appendChild(x); }
  } catch (e) { toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Hook-Ideen von Claude";
}
async function kiCaption() {
  const b = $("btnCaption"); b.disabled = true; b.textContent = "Claude schreibt …";
  try {
    const ex = S.settings.captionExamples;
    const r = await ask("Schreibe eine Instagram-Caption auf Deutsch zu diesem Reel. Du-Form, natürlich und persönlich, erste Zeile als starker Einstieg, dann 2–4 kurze Absätze, am Ende eine Frage oder Handlungsaufforderung. Höchstens 2 Emojis. Dazu 3 bis 5 passende Hashtags (mit #).\n" +
      `Über die Marke: ${S.settings.brand || "keine Angaben"}\n` + (ex ? `So schreibt die Person sonst (Stil übernehmen):\n<beispiele>\n${ex}\n</beispiele>\n` : "") +
      `\nDas wird im Video gesagt:\n<transkript>\n${transcriptText()}\n</transkript>`,
      { type: "object", properties: { caption: { type: "string" }, hashtags: { type: "array", items: { type: "string" } } }, required: ["caption", "hashtags"], additionalProperties: false });
    const text = r.caption.trim() + "\n\n" + r.hashtags.join(" ");
    $("caption").value = text; S.project.caption = text; save();
  } catch (e) { toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Caption von Claude schreiben lassen";
}
function copyCaption() { navigator.clipboard.writeText($("caption").value).then(() => toast("Caption kopiert.")); }

// ------------------------------------------------------------ Speichern & Export
function save() { clearTimeout(S.saveTimer); S.saveTimer = setTimeout(saveNow, 600); }
async function saveNow() {
  clearTimeout(S.saveTimer);
  if (!S.project) return;
  S.project.cutMode = S.cutMode; S.project.segments = S.segments;
  await putProject(S.project);
}
function rename(v) { S.project.name = v.trim() || "Reel"; save(); }

async function render() {
  if (!window.MediaRecorder || !pickMime()) { toast("Dieser Browser kann leider keine Videos aufnehmen. Bitte nimm Safari auf dem iPad.", 7000); return; }
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)(); // muss sofort beim Tippen passieren
  const b = $("btnRender"); b.disabled = true; $("renderBarWrap").classList.remove("hidden"); $("result").classList.add("hidden");
  $("renderMsg").textContent = "Reel wird erstellt … bitte Seite offen und Bildschirm an lassen.";
  $("video").pause();
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    await saveNow();
    await document.fonts.load(`800 60px "${S.project.style.font}"`).catch(() => {});
    const p = S.project;
    const blob = await renderReel({
      blob: await getBlob(p.id + ":src"), segments: S.segments, words: p.words, look: curLook(), style: p.style, hook: p.hook, end: p.end,
      audioCtx, onProgress: (x) => { $("renderBar").style.width = Math.round(x * 100) + "%"; },
    });
    await putBlob(p.id + ":reel", blob);
    p.rendered = true; p.renderedAt = Date.now(); p.reelType = blob.type; await putProject(p);
    $("renderMsg").textContent = "Dein Reel ist fertig."; $("renderBarWrap").classList.add("hidden");
    showResult();
  } catch (e) { $("renderMsg").textContent = "Das hat nicht geklappt: " + e.message; }
  finally { b.disabled = false; audioCtx.close().catch(() => {}); try { wake && wake.release(); } catch {} }
}
async function showResult() {
  const blob = await getBlob(S.project.id + ":reel"); if (!blob) return;
  if (S.resultUrl) URL.revokeObjectURL(S.resultUrl);
  S.resultUrl = URL.createObjectURL(blob);
  $("result").classList.remove("hidden");
  $("resultVideo").src = S.resultUrl;
  const ext = blob.type.includes("webm") ? "webm" : "mp4";
  $("dlReel").href = S.resultUrl; $("dlReel").download = `${S.project.name}.${ext}`;
  $("shareReel").classList.toggle("hidden", !(navigator.canShare && navigator.share));
}
async function shareReel() {
  try {
    const blob = await getBlob(S.project.id + ":reel");
    const ext = blob.type.includes("webm") ? "webm" : "mp4";
    const file = new File([blob], `${S.project.name}.${ext}`, { type: blob.type });
    if (navigator.canShare({ files: [file] })) await navigator.share({ files: [file] });
    else $("dlReel").click();
  } catch (e) { if (e.name !== "AbortError") toast("Teilen hat nicht geklappt. Nimm „Herunterladen“."); }
}
async function cover() {
  const v = $("resultVideo"); const c = document.createElement("canvas"); c.width = W; c.height = H;
  c.getContext("2d").drawImage(v, 0, 0, W, H);
  const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.92));
  const url = URL.createObjectURL(blob);
  $("coverBox").classList.remove("hidden"); $("coverImg").src = url; $("dlCover").href = url; $("dlCover").download = `${S.project.name}-cover.jpg`;
}

// ------------------------------------------------------------ Einstellungen
const SKEYS = ["dictionary", "appName", "brand", "textColor", "accentColor", "boxColor", "hookBg", "hookText", "font", "whisperModel", "captionExamples"];
function openSettings() {
  fontOptions($("s_font"), S.settings.font);
  for (const k of SKEYS) if (k !== "font") $("s_" + k).value = S.settings[k] || "";
  $("s_apiKey").value = "";
  $("s_keyState").textContent = S.settings.hasApiKey ? "✓ Ein Schlüssel ist auf diesem iPad gespeichert." : "Noch kein Schlüssel. Einen bekommst du unter console.anthropic.com (kostet pro Nutzung ein paar Cent). Der Schlüssel bleibt nur auf diesem Gerät.";
  showFontList();
  $("settings").classList.remove("hidden");
}
function closeSettings() { $("settings").classList.add("hidden"); }
async function saveSettings() {
  const d = { ...S.settings }; for (const k of SKEYS) d[k] = $("s_" + k).value;
  const key = $("s_apiKey").value.trim(); if (key) d.apiKey = key;
  delete d.hasApiKey;
  await kvPut("settings", d);
  await loadSettings(); closeSettings(); toast("Gespeichert.");
  if (S.project && !$("view-edit").classList.contains("hidden")) { fillLook(); fillHook(); }
}

// ------------------------------------------------------------ Los geht's
async function _debugWords(id, words) { const p = await getProject(id); p.words = words; p.status = "bereit"; await putProject(p); openProject(id); }
window.App = { dictNow, setBoard, retry, _debugWords, home, openSettings, closeSettings, saveSettings, togglePlay, resetCuts, kiHooks, kiCaption, copyCaption, render, cover, rename, shareReel };
(async function init() {
  try { await loadSettings(); } catch (e) { toast("Der Speicher im Browser ist nicht verfügbar (privates Surfen?)."); return; }
  setupUpload(); setupScrub(); bindLook();
  $("s_fontFile").onchange = (e) => e.target.files[0] && addFont(e.target.files[0]);
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  document.querySelectorAll("#clickMode button").forEach(b => b.onclick = () => {
    S.clickMode = b.dataset.m; document.querySelectorAll("#clickMode button").forEach(x => x.classList.toggle("active", x === b));
  });
  document.fonts.load('800 20px "Montserrat"').catch(() => {});
  tick();
  home();
})();
