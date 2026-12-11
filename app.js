// Oséa Cutter – läuft komplett im Browser (iPad-Safari). Videos und Projekte bleiben auf dem Gerät (IndexedDB).
import { W, H, remapWords, chunkWords, drawOverlay, drawEndCard, drawSafeZones, zoomFor } from "./overlay.js";
import { renderReel, pickMime, loadMedia } from "./render.js";
import { decodeLong } from "./audio-extract.js";
import { hookIdeas, guessTopic, captionDraft, hookCards, HOOK_KINDS, captionBuild, CAPTION_STYLES } from "./hooks.js";
import { PROFILE_TEXT, TABOO_TEXT, KEYWORDS_TEXT, HASHTAGS_TEXT, THEMES, findTaboo, matchTheme } from "./profil.js";
import { initTextReel } from "./textreel.js";
import { initStudio, openPlanner, carouselFromReel } from "./studio.js";
import { FILTERS, filterCss, tintColor, analyzeLight, drawItems, syncItemVideos, drawBadge, drawFiltered, activeItems, isVideoKind,
         SFX, MUSIC, makeSfx, makeMusic, wavBlob, speakingAt } from "./media.js";

const $ = (id) => document.getElementById(id);
// Vorschau mit zwei Videos im Wechsel: Das zweite springt schon vorher zum nächsten Stück, so gibt es an Schnitten keine Ruckler.
const vid = () => S.vids[S.vi], other = () => S.vids[1 - S.vi];
function pauseAll() { S.vids.forEach(x => x.pause()); }
const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// Merken, bei welchem Schritt wir sind. Stürzt Safari ab, sehen wir beim nächsten Start, wo es war.
const step = (name, info) => { try { if (name) localStorage.setItem("osea-step", JSON.stringify({ name, info, at: Date.now() })); else localStorage.removeItem("osea-step"); } catch {} };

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
  whisperModel: "schnell", taboo: TABOO_TEXT, keywords: KEYWORDS_TEXT, hashtags: HASHTAGS_TEXT, apiKey: "", captionExamples: "", dictionary: "Oséa", giphyKey: "", handle: "",
};
const SYSTEM_FONTS = ["Montserrat", "Helvetica Neue", "Avenir Next", "Futura", "Gill Sans", "Georgia", "Didot", "Baskerville", "Arial", "Verdana", "Trebuchet MS", "Times New Roman", "Courier New"];
const LOOKS = [
  { id: "osea", kat: "Oséa", name: "Oséa ruhig", beschreibung: "Klein und ruhig, ohne Hervorhebung", fontSize: 54, wordsPerLine: 6, highlight: false, bold: false, shadow: 2, outline: 2 },
  { id: "oseabox", kat: "Oséa", name: "Oséa hell", beschreibung: "Helle Box #F5F1EC, dunkle Schrift", fontSize: 56, wordsPerLine: 6, highlight: false, box: true, invert: true, boxPadding: 14, bold: false },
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

// Komplett-Looks nach Stimmung: Untertitel + Licht & Farbe + Zoom (+ Musik). Ein Tipp, alles sitzt.
const MOODS = [
  { id: "morgenruhe", kat: "Ruhig", name: "Morgenruhe", desc: "Leise Schrift, weiches Licht", look: "osea", filter: "weich", zoom: "aus", music: "ruhig" },
  { id: "stille", kat: "Ruhig", name: "Stille", desc: "Kaum Text, nichts lenkt ab", look: "leise", filter: "original", zoom: "aus" },
  { id: "kerzenschein", kat: "Gemütlich", name: "Kerzenschein", desc: "Warm wie der Abend", look: "kursiv", filter: "warm", zoom: "aus", music: "ruhig" },
  { id: "kakao", kat: "Gemütlich", name: "Kakao-Abend", desc: "Helle Box, warme Farben", look: "oseabox", filter: "film", zoom: "sanft" },
  { id: "leinen", kat: "Editorial", name: "Leinen", desc: "Edel, gedämpfte Farben", look: "editorial", filter: "film", zoom: "aus" },
  { id: "titel", kat: "Editorial", name: "Titelseite", desc: "Wie ein Magazin", look: "magazin", filter: "weich", zoom: "sanft" },
  { id: "erklaert", kat: "Erklären & Coaching", name: "Klar erklärt", desc: "Viel Text, gut lesbar", look: "zweizeilig", filter: "klar", zoom: "sanft" },
  { id: "tippkarte", kat: "Erklären & Coaching", name: "Tipp-Karte", desc: "Markenbox, aktives Wort", look: "box", filter: "original", zoom: "sanft" },
  { id: "notizbuch", kat: "Verspielt", name: "Notizbuch", desc: "Locker, wie handnotiert", look: "notiz", filter: "warm", zoom: "sanft", music: "hell" },
  { id: "leicht", kat: "Verspielt", name: "Leicht & froh", desc: "Wörter hüpfen mit", look: "bounce", filter: "klar", zoom: "sanft", music: "hell" },
  { id: "plauder", kat: "Laut & klar", name: "Plauder-Modus", desc: "Schnell, groß, mit Whoosh", look: "pop", filter: "klar", zoom: "stark", music: "beat", whoosh: true },
  { id: "einwort", kat: "Laut & klar", name: "Ein Wort", desc: "Immer nur ein Wort, riesig", look: "wort", filter: "klar", zoom: "stark", music: "beat" },
];
let moodKat = "Alle";

const S = { settings: null, looks: LOOKS, fonts: [], project: null, segments: [], kept: [], clickMode: "menu",
            vids: [], vi: 0, prepFor: -1, vstyle: "", neutral: (st) => !(+st.brightness) && (st.contrast ?? 1) == 1 && (st.saturation ?? 1) == 1 && !(+st.sepia),
            cutMode: "natuerlich", saveTimer: null, srcUrl: null, resultUrl: null, chunks: null,
            media: new Map(), mediaDispose: [], mediaVer: 0, sel: null, boxes: [], pa: null };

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
const srcKey = (p) => p.srcKey || p.id + ":src";
async function deleteProject(id) {
  const p = await getProject(id); if (!p) return;
  await tx("projects", "readwrite", s => s.delete(id));
  for (const k of ["reel", "cover"]) await tx("blobs", "readwrite", s => s.delete(id + ":" + k));
  for (const v of p.variants || []) await tx("blobs", "readwrite", s => s.delete(id + ":var:" + v.uid));
  const key = srcKey(p), others = (await allProjects()).filter(o => srcKey(o) === key);
  if (!others.length) await tx("blobs", "readwrite", s => s.delete(key));
  else if (key === id + ":src") { // eine Version nutzt das Video noch: dort weiterleben lassen
    for (const o of others) { o.srcKey = key; await putProject(o); }
  }
}
// ------------------------------------------------------------ Meine Medien (Songs, Geräusche, B-Roll, Bilder, GIFs)
const libList = async () => (await kvGet("library")) || [];
async function addToLib(blob, kind, name) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  await putBlob("lib:" + id, blob);
  const list = await libList(); list.push({ id, kind, name: name || kind, mime: blob.type || "", added: Date.now() });
  await kvPut("library", list); return list[list.length - 1];
}
async function libRemove(id) {
  await kvPut("library", (await libList()).filter(x => x.id !== id));
  await tx("blobs", "readwrite", s => s.delete("lib:" + id));
}

function toast(msg, ms = 3500) { const t = $("toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.add("hidden"), ms); }
function show(view) { for (const v of ["home", "prep", "edit", "carousel", "plan", "text"]) $("view-" + v).classList.toggle("hidden", v !== view); }
const fmt = (t) => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0"); };

// ------------------------------------------------------------ Einstellungen & Schriften
async function loadSettings() {
  const saved = (await kvGet("settings")) || {};
  if (!saved.profileV1) { // Oséa-Markenprofil einmalig übernehmen
    Object.assign(saved, { profileV1: true, brand: saved.brand && saved.brand.length > 200 ? saved.brand : PROFILE_TEXT, taboo: TABOO_TEXT, keywords: KEYWORDS_TEXT,
      hashtags: HASHTAGS_TEXT, look: "osea", hookBg: "#F5F1EC", hookText: "#350E13", handle: saved.handle || "@oseastudios" });
    await kvPut("settings", saved);
  }
  if (!saved.asrV2) { // genauere Spracherkennung als Standard
    saved.asrV2 = true; if (!saved.whisperModel || saved.whisperModel === "schnell") saved.whisperModel = "genau";
    if (!/Maderotherapie/i.test(saved.dictionary || "")) saved.dictionary = ((saved.dictionary || "Oséa") + "\nMaderotherapie\nLymphaktivierung\nKakaozeremonie\nOséa Studios\nMainz").trim();
    await kvPut("settings", saved);
  }
  S.settings = { ...DEFAULTS, ...saved };
  S.settings.hasApiKey = !!S.settings.apiKey;
  const custom = (await kvGet("fonts")) || [];
  for (const f of custom) { try { const ff = new FontFace(f.family, f.data); await ff.load(); document.fonts.add(ff); } catch {} }
  S.fonts = [...custom.map(f => f.family), ...SYSTEM_FONTS].filter((v, i, a) => a.indexOf(v) === i);
  S.customFonts = custom;
  $("appName").textContent = S.settings.appName; $("sideName").textContent = S.settings.appName.replace(/\s*cutter\s*$/i, "") || S.settings.appName; document.title = S.settings.appName;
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
  pauseAll(); show("home"); markSide("home"); renderModes($("modes"), false);
  const list = (await allProjects()).sort((a, b) => b.created - a.created);
  const tpl = await kvGet("template"), tb = $("tplBanner");
  tb.classList.toggle("hidden", !tpl);
  if (tpl) {
    tb.innerHTML = `<span>Nächster Teil: Wähle jetzt das Video für <b>Teil ${tpl.part}</b>. Stil, Musik und Endtafel werden übernommen.</span><button>Abbrechen</button>`;
    tb.querySelector("button").onclick = async () => { await kvPut("template", null); home(); };
  }
  $("projects").innerHTML = list.length ? "" : `<p class="hint">Noch keine Reels. Wähle oben dein erstes Video.</p>`;
  for (const p of list) {
    const d = document.createElement("div"); d.className = "proj";
    d.innerHTML = `<div><b></b><small>${new Date(p.created).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" })}</small></div>
      <div>${p.rendered ? '<span class="tag">fertig</span>' : ""}<button class="copy" title="Neue Version">⧉</button><button class="x" title="Löschen">✕</button></div>`;
    d.querySelector("b").textContent = p.name;
    if (p.series && p.series.part) { const t = document.createElement("span"); t.className = "ser"; t.textContent = `Teil ${p.series.part}` + (p.series.name ? " · " + p.series.name : ""); d.querySelector("div").appendChild(t); }
    d.querySelector(".copy").onclick = async (e) => { e.stopPropagation(); const n = await duplicate(p.id); toast(`„${n.name}“ angelegt.`); home(); };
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
    const tpl = await kvGet("template");
    if (tpl && tpl.from) {
      const from = await getProject(tpl.from);
      if (from) { ensureFields(from); ensureFields(p); copyStyle(from, p); p.series.part = tpl.part; p.cutMode = from.cutMode || p.cutMode; }
      await kvPut("template", null);
    }
    step("Video speichern", { mb: Math.round(file.size / 1e6) });
    await putBlob(id + ":src", file); step(null);
    await putProject(p);
    openProject(id);
  } catch (e) { toast("Das Video konnte nicht gespeichert werden: " + e.message, 7000); }
  finally { $("uploadBar").classList.add("hidden"); $("file").value = ""; }
}

async function decodeAudio16k(blob, onProgress) {
  // Zuerst sparsam: nur die Tonspur lesen (klappt auch bei 10-Minuten-Videos)
  try { return await decodeLong(blob, onProgress); }
  catch (e) { console.warn("Tonspur-Leser:", e.message); if (blob.size > (IS_IOS ? 120e6 : 700e6)) throw new Error("Den Ton aus diesem Video konnte ich nicht lesen (" + e.message + ")."); }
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
  const blob = await getBlob(srcKey(p));
  let audio;
  step("Ton lesen", { mb: Math.round(blob.size / 1e6), min: +((p.duration || 0) / 60).toFixed(1) });
  try { audio = await decodeAudio16k(blob, (x) => { $("prepMsg").textContent = `Ton wird gelesen … ${Math.round(x * 100)} %`; }); }
  catch (e) { throw new Error("Den Ton aus diesem Video konnte ich nicht lesen. Versuch es bitte mit einem .mp4 oder .mov vom iPhone."); }
  if (S.settings.whisperModel === "profi") {
    if (!S.settings.groqKey) toast("Für die Profi-Erkennung fehlt noch der Groq-Schlüssel (Einstellungen). Ich nehme solange die Erkennung auf dem iPad.", 8000);
    else {
      try { return await transcribeGroq(audio, p); }
      catch (e) { toast("Profi-Erkennung ging nicht (" + e.message + "). Ich nehme die Erkennung auf dem iPad.", 9000); }
    }
  }
  const model = S.settings.whisperModel === "schnell" ? "schnell" : "genau";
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
      if (m.type === "chunk") { // Zwischenstand sichern: bricht etwas ab, geht es später hier weiter
        p.partial = { words: [...(p.partial ? p.partial.words : []), ...m.words], upTo: m.upTo, model };
        putProject(p).catch(() => {});
      }
      if (m.type === "done") { ok([...(p.partial ? p.partial.words : [])]); worker.terminate(); worker = null; } // Speicher wieder freigeben
      if (m.type === "error") fail(new Error(m.text));
    };
    worker.onerror = () => { worker = null; fail(new Error("Die Spracherkennung konnte nicht geladen werden. Bitte prüfe die Internetverbindung und lade die Seite neu.")); };
    step("Spracherkennung", { mb: Math.round(blob.size / 1e6), min: +((p.duration || 0) / 60).toFixed(1), model: S.settings.whisperModel });
    const startAt = p.partial && p.partial.model === model ? p.partial.upTo : 0;
    if (!startAt) p.partial = null;
    else $("prepMsg").textContent = `Ich mache bei ${fmt(startAt)} weiter …`;
    worker.postMessage({ audio, model, startAt }, [audio.buffer]);
  });
}

// Profi-Erkennung: Whisper large-v3 bei Groq (kostenloses Konto). Der Ton geht dafür kurz an Groq.
function wavChunk(audio, a, b) {
  const n = b - a, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const w = (o, str) => { for (let i = 0; i < str.length; i++) v.setUint8(o + i, str.charCodeAt(i)); };
  w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { const x = Math.max(-1, Math.min(1, audio[a + i])); v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
  return new Blob([buf], { type: "audio/wav" });
}
function asrPrompt() {
  const dict = (S.settings.dictionary || "").split("\n").map(l => (l.split("=")[1] || l).trim()).filter(Boolean).slice(0, 25).join(", ");
  return ("Äh, also, ähm, ich zeig dir heute, ähm, wie das geht. " + (dict ? "Wörter: " + dict + "." : "")).slice(0, 600);
}
async function transcribeGroq(audio, p) {
  const SR = 16000, dur = audio.length / SR, step = 480; // 8-Minuten-Stücke (unter 25 MB)
  const words = [];
  for (let start = 0; start < dur; start += step) {
    const from = Math.max(0, start - 1), a = Math.floor(from * SR), b = Math.min(audio.length, Math.floor((start + step + 1) * SR));
    $("prepMsg").textContent = `Profi-Erkennung läuft … ${Math.round(start / dur * 100)} %`; $("prepBar").style.width = Math.round(10 + start / dur * 85) + "%";
    const fd = new FormData();
    fd.append("file", wavChunk(audio, a, b), "ton.wav"); fd.append("model", "whisper-large-v3"); fd.append("language", "de");
    fd.append("response_format", "verbose_json"); fd.append("timestamp_granularities[]", "word"); fd.append("timestamp_granularities[]", "segment");
    fd.append("temperature", "0"); fd.append("prompt", asrPrompt());
    let r;
    try { r = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + S.settings.groqKey }, body: fd }); }
    catch { throw new Error("keine Verbindung zu Groq"); }
    if (!r.ok) { const t = await r.text().catch(() => ""); throw new Error(r.status === 401 ? "Schlüssel ungültig" : r.status === 429 ? "Tageslimit erreicht" : "Fehler " + r.status + " " + t.slice(0, 80)); }
    const j = await r.json();
    const last = start + step >= dur;
    for (const x of j.words || []) {
      const s = from + x.start, e = from + x.end, t = (x.word || "").trim();
      if (!t || s < start - 0.05 || (!last && s >= start + step)) continue;
      words.push({ t, s: +s.toFixed(3), e: +Math.max(e, s + 0.05).toFixed(3) });
    }
    // Satzzeichen aus den Abschnitten übernehmen (die Wortliste hat keine)
    punctFromSegments(words, j.segments || [], from);
  }
  $("prepBar").style.width = "100%";
  return words;
}
function punctFromSegments(words, segs, off) {
  for (const sg of segs) {
    const toks = (sg.text || "").trim().split(/\s+/).filter(Boolean);
    const inSeg = words.filter(w => w.s >= off + sg.start - 0.3 && w.s < off + sg.end + 0.1 && !w._p);
    let k = 0;
    for (const w of inSeg) {
      const pw = plain(w.t);
      for (let j = k; j < Math.min(toks.length, k + 4); j++) if (plain(toks[j]) === pw) { w.t = toks[j]; w._p = 1; k = j + 1; break; }
    }
  }
  for (const w of words) delete w._p;
}
async function retranscribe() {
  if (!S.project) return;
  if (!confirm("Text neu erkennen? Deine Schnitte im Text gehen dabei verloren.")) return;
  pauseAll(); const p = await getProject(S.project.id);
  p.status = "transkript"; p.partial = null; p.autoDone = false; p.words = []; await putProject(p);
  openProject(p.id);
}

let currentId = null;
function retry() { if (currentId) openProject(currentId); }
async function openProject(id) {
  currentId = id;
  let p = await getProject(id);
  if (p.status === "transkript") {
    try {
      p.words = applyDict(await transcribe(p)); p.status = "bereit"; delete p.partial; await putProject(p); step(null);
    } catch (e) {
      step(null); show("prep"); $("prepTitle").textContent = "Das hat leider nicht geklappt"; $("prepMsg").textContent = e.message;
      $("prepBar").style.width = "0";
      p.status = "transkript"; return;
    }
  }
  S.project = p; S.cutMode = p.cutMode || S.cutMode; ensureFields(p); S.sel = null; kvPut("lastId", p.id).catch(() => {});
  S.mediaDispose.forEach(f => f()); S.mediaDispose = []; S.media = new Map(); if (S.pa) S.pa.key = null;
  if (!p.autoDone) { autoMark(p.words); p.autoDone = true; }
  show("edit");
  $("projName").value = p.name;
  if (S.srcUrl) URL.revokeObjectURL(S.srcUrl);
  S.srcUrl = URL.createObjectURL(await getBlob(srcKey(p)));
  S.vids.forEach((x, k) => { x.pause(); x.src = S.srcUrl; x.classList.toggle("on", k === 0); });
  S.vi = 0; S.prepFor = -1; S.vstyle = "";
  renderModes($("cutModesSmall"), true);
  fillLook(); fillHook(); recompute(); renderWords(); showTab("schnitt");
  await loadPreviewMedia(); fillExtras(); fillCover(); fillSeries(); fillVariants();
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

function computeSegments(words, mode, duration, extra = {}) {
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
    a = Math.max(prev.e, w.s - Math.min(m.padB, half) - (extra[w.i] || 0));
    prev = w;
  }
  segs.push([a, Math.min(duration || 1e9, prev.e + m.padA)]);
  return segs.filter(([x, y]) => y - x > 0.04);
}

function recompute() {
  const p = S.project;
  S.segments = computeSegments(p.words, S.cutMode, p.duration, p.cutPad || {});
  S.kept = p.words.filter(w => !w.cut);
  S.outLen = S.segments.reduce((s, [a, b]) => s + b - a, 0);
  const before = p.duration || 0;
  $("lengths").innerHTML = `Vorher <b>${fmt(before)}</b> → nachher <b>${fmt(S.outLen)}</b>` +
    (before ? ` · ${Math.max(0, Math.round((1 - S.outLen / before) * 100))} % kürzer` : "");
  if (S.wordEls) S.wordEls.forEach((el, i) => el.classList.toggle("cut", !!p.words[i].cut));
  S.segVersion = (S.segVersion || 0) + 1; rebuildChunks();
  renderPauses(); renderCutCheck();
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
    el.className = "w" + (w.cut ? " cut" : "") + (w.auto ? " auto" : "") + (w.deleted ? " del" : "") + (w.hi ? " hi" : "") + (w.zoom ? " zm" : "");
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
  if (S.clickMode === "menu") return wordMenu(i, el);
  if (S.clickMode === "cut") { w.cut = !w.cut; if (!w.cut) delete w.auto; el.classList.toggle("auto", !!w.auto); recompute(); save(); }
  else if (S.clickMode === "play") { const v = vid(); v.currentTime = Math.max(0, w.s - 0.05); v.play(); }
  else if (S.clickMode === "edit") {
    el.contentEditable = "true"; el.focus();
    document.getSelection().selectAllChildren(el);
    const done = () => { el.contentEditable = "false"; const t = el.textContent.trim(); if (t) { w.t = t; rebuildChunks(); S.segVersion++; save(); } else el.textContent = w.t; };
    el.onblur = done; el.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); el.blur(); } };
  }
}
// Wort antippen -> kleines Menü mit allem, was an diesem Wort passieren kann
function wordMenu(i, el) {
  closeWordMenu();
  const w = S.project.words[i];
  const m = document.createElement("div"); m.className = "wmenu"; m.id = "wmenu";
  const quick = ["🔥", "✨", "💡", "❤️", "😂", "👀", "✅", "📌"];
  m.innerHTML = `<div class="wm-head"><b></b><span class="mono">${fmt(srcToOut(w.s))}</span><button class="x" data-a="close">✕</button></div>
    <div class="wm-row">
      <button data-a="cut">${w.cut ? "↩ Wieder rein" : "✂ Rausschneiden"}</button>
      <button data-a="play">▶ Ab hier</button>
      <button data-a="edit">✎ Korrigieren</button>
    </div>
    <div class="wm-lbl">Effekt an diesem Wort</div>
    <div class="wm-row">
      <button data-a="hi" class="${w.hi ? "on" : ""}">★ Hervorheben</button>
      <button data-a="zoom" class="${w.zoom ? "on" : ""}">🔍 Ranzoomen</button>
    </div>
    <div class="wm-lbl">Geräusch</div>
    <div class="wm-row wm-small">${SFX.map(x => `<button data-sfx="${x.id}">${x.name}</button>`).join("")}</div>
    <div class="wm-lbl">Emoji</div>
    <div class="wm-row wm-emo">${quick.map(e => `<button data-emo="${e}">${e}</button>`).join("")}</div>`;
  m.querySelector("b").textContent = "„" + w.t + "“";
  const atWord = () => { const v = vid(); v.pause(); v.currentTime = Math.max(0, w.s + 0.01); };
  m.onclick = (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const a = b.dataset.a;
    if (a === "close") return closeWordMenu();
    if (a === "cut") { w.cut = !w.cut; if (!w.cut) delete w.auto; el.classList.toggle("auto", !!w.auto); recompute(); save(); return closeWordMenu(); }
    if (a === "play") { closeWordMenu(); const v = vid(); v.currentTime = Math.max(0, w.s - 0.05); v.play(); return; }
    if (a === "edit") { closeWordMenu(); const keep = S.clickMode; S.clickMode = "edit"; wordClick(i, el); S.clickMode = keep; return; }
    if (a === "hi") { w.hi = !w.hi; el.classList.toggle("hi", !!w.hi); rebuildChunks(); S.segVersion++; save(); b.classList.toggle("on", !!w.hi); return; }
    if (a === "zoom") { w.zoom = !w.zoom; el.classList.toggle("zm", !!w.zoom); rebuildChunks(); S.vstyle = ""; save(); b.classList.toggle("on", !!w.zoom); return; }
    if (b.dataset.sfx) { atWord(); const x = SFX.find(y => y.id === b.dataset.sfx); addSfx(x.id, x.name); return closeWordMenu(); }
    if (b.dataset.emo) { atWord(); addItem({ kind: "emoji", emoji: b.dataset.emo, size: 0.2, dur: 2, x: 0.5, y: 0.38 }); return closeWordMenu(); }
  };
  document.body.appendChild(m);
  const r = el.getBoundingClientRect(), mw = Math.min(330, innerWidth - 20);
  m.style.width = mw + "px";
  m.style.left = Math.max(10, Math.min(innerWidth - mw - 10, r.left + r.width / 2 - mw / 2)) + "px";
  const below = r.bottom + 8, h = m.offsetHeight;
  m.style.top = (below + h < innerHeight - 10 ? below : Math.max(10, r.top - h - 8)) + "px";
  el.classList.add("picked");
  setTimeout(() => document.addEventListener("pointerdown", outsideWM, true), 0);
}
function outsideWM(e) { if (!e.target.closest("#wmenu")) closeWordMenu(); }
function closeWordMenu() {
  document.removeEventListener("pointerdown", outsideWM, true);
  const m = $("wmenu"); if (m) m.remove();
  document.querySelectorAll(".w.picked").forEach(x => x.classList.remove("picked"));
}

// An den Schnitten reinhören: jede Schnittstelle einzeln prüfen, bei Bedarf etwas mehr Luft lassen
function renderCutCheck() {
  const box = $("cutCheck"); if (!box || !S.project) return;
  const p = S.project, ws = p.words; p.cutPad = p.cutPad || {};
  const segs = S.segments; box.innerHTML = "";
  $("cutCheckN").textContent = segs.length > 1 ? `${segs.length - 1} Schnitte` : "";
  if (segs.length < 2) { box.innerHTML = `<p class="hint">Noch keine Schnitte.</p>`; return; }
  let off = 0; const rows = [];
  segs.forEach(([a, b], k) => {
    if (k > 0) {
      const nextW = ws.findIndex(w => !w.cut && w.s >= a - 0.001);
      let prevW = -1; for (let j = ws.length - 1; j >= 0; j--) if (!ws[j].cut && ws[j].e <= a + 0.001) { prevW = j; break; }
      if (nextW >= 0) {
        const tight = nextW > 0 && ws[nextW - 1].cut && ws[nextW].s - ws[nextW - 1].e < 0.08;
        rows.push({ t: off, nextW, prevW, tight });
      }
    }
    off += b - a;
  });
  for (const r of rows.slice(0, 60)) {
    const d = document.createElement("div"); d.className = "cutrow" + (r.tight ? " tight" : "");
    const before = r.prevW >= 0 ? ws.slice(Math.max(0, r.prevW - 2), r.prevW + 1).filter(w => !w.cut).map(w => w.t).join(" ") : "";
    const after = ws.slice(r.nextW, r.nextW + 3).filter(w => !w.cut).map(w => w.t).join(" ");
    const extra = p.cutPad[r.nextW] || 0;
    d.innerHTML = `<span class="mono">${fmt(r.t)}</span><span class="cr-txt"><i></i> <b>|</b> <i></i>${r.tight ? `<small>Der Anfang von „${esc(ws[r.nextW].t)}“ klingt evtl. abgeschnitten.</small>` : ""}</span>
      <button class="ghost small" data-a="hear">▶ Anhören</button><button class="ghost small" data-a="more">+0,1 s${extra ? " (" + extra.toFixed(1).replace(".", ",") + ")" : ""}</button>`;
    const [i1, i2] = d.querySelectorAll("i"); i1.textContent = "… " + before; i2.textContent = after + " …";
    d.querySelector('[data-a=hear]').onclick = () => { const v = vid(); v.currentTime = outToSrc(Math.max(0, r.t - 1.5)); v.play(); };
    d.querySelector('[data-a=more]').onclick = () => { p.cutPad[r.nextW] = Math.min(0.5, +(extra + 0.1).toFixed(2)); recompute(); save(); toast("Etwas mehr Luft gelassen. Hör nochmal rein."); };
    box.appendChild(d);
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
    cv.onclick = () => { vid().currentTime = p.words[srcIdx[0]].s; };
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
  const { words } = remapWords(S.project.words, S.segments); S.outWords = words;
  const look = curLook();
  S.chunks = chunkWords(words, look.oneWord ? 1 : (look.wordsPerLine || 4));
}
let lastKey = "";
function tick() {
  let v = vid(); const p = S.project;
  if (p && !$("view-edit").classList.contains("hidden")) {
    if (!v.paused && S.segments.length) {
      const t = v.currentTime, segs = S.segments;
      const i = segs.findIndex(([a, b]) => t >= a - 0.08 && t < b);
      const endReel = () => {
        pauseAll(); v.currentTime = segs[0][0]; S.prepFor = -1;
        const en = p.end; if (en && (en.text || "").trim()) S.endUntil = performance.now() + (+en.duration || 2) * 1000;
      };
      if (i < 0) { const nx = segs.find(([a]) => a > t); if (nx) v.currentTime = nx[0]; else endReel(); }
      else {
        const b = segs[i][1], next = segs[i + 1], o2 = other();
        if (next && next[0] - b > 0.04) {
          if (S.prepFor !== i + 1) { S.prepFor = i + 1; o2.pause(); o2.currentTime = next[0]; }
          if (t >= b - 0.03) {
            if (!o2.seeking && o2.readyState >= 2 && Math.abs(o2.currentTime - next[0]) < 0.1) {
              o2.play().catch(() => {}); o2.classList.add("on"); v.classList.remove("on"); v.pause(); S.vi = 1 - S.vi; S.swaps = (S.swaps || 0) + 1;
            } else { v.currentTime = next[0]; S.jumps = (S.jumps || 0) + 1; } // Notlösung: im selben Video springen
            S.prepFor = -1;
          }
        } else if (!next && t >= b - 0.02) endReel();
      }
    }
    v = vid();
    const o = srcToOut(v.currentTime);
    $("scrubFill").style.width = (S.outLen ? Math.min(100, o / S.outLen * 100) : 0) + "%";
    $("timeLbl").textContent = fmt(o) + " / " + fmt(S.outLen);
    $("playBtn").textContent = v.paused ? "▶" : "❚❚";
    const segI = S.segments.findIndex(([a, b]) => v.currentTime >= a - 0.001 && v.currentTime < b);
    const vs = `scale(${zoomFor(segI, p.style, o, S.outWords)})|` + (S.neutral(p.style) ? "none" : filterCss(p.style));
    if (vs !== S.vstyle) { // nur ändern, wenn sich etwas geändert hat (spart auf dem iPad viel Rechenzeit)
      S.vstyle = vs; const [tf, fl] = vs.split("|");
      S.vids.forEach(x => { x.style.transform = tf; x.style.filter = fl; });
      const tint = tintColor(p.style); $("tint").style.background = tint || "transparent"; $("tint").classList.toggle("on", !!tint);
    }
    if (!v.paused) S.endUntil = 0;
    const playing = !v.paused;
    syncItemVideos(o, playing, p.items, S.media);
    previewAudio(o, playing);
    const vidOn = activeItems(p.items, o).some(it => isVideoKind(it.kind));
    // aktuelles Wort im Editor markieren
    let idx = -1; const ws = p.words, t = v.currentTime;
    for (let i = 0; i < ws.length; i++) { if (t >= ws[i].s - 0.02 && t < ws[i].e + 0.15) { idx = i; break; } }
    if (S.wordEls && S._now !== idx) { if (S._now >= 0 && S.wordEls[S._now]) S.wordEls[S._now].classList.remove("now"); if (idx >= 0 && S.wordEls[idx]) S.wordEls[idx].classList.add("now"); S._now = idx; }
    const endOn = S.endUntil && performance.now() < S.endUntil;
    const key = o.toFixed(2) + JSON.stringify(p.style) + p.look + JSON.stringify(p.hook) + S.segVersion + JSON.stringify(p.items) + JSON.stringify(p.series) + S.sel + S.mediaVer +
      (endOn ? "E" + Math.round(performance.now() / 50) : "") + (vidOn ? "V" + performance.now() : "");
    if (key !== lastKey) {
      lastKey = key; const c = ovc();
      if (endOn) { c.clearRect(0, 0, W, H); drawEndCard(c, p.end, p.style, 1 - (S.endUntil - performance.now()) / 1000 / (+p.end.duration || 2)); }
      else {
        c.clearRect(0, 0, W, H);
        S.boxes = drawItems(c, o, p.items, S.media, p.style, S.sel);
        drawBadge(c, p.series, p.style);
        drawOverlay(c, o, S.chunks, curLook(), p.style, p.hook, true);
      }
      if (S.safe) drawSafeZones(c);
    }
  }
  requestAnimationFrame(tick);
}

function shadowRing(r, c) { const s = []; for (let a = 0; a < 16; a++) { const x = Math.cos(a / 16 * 2 * Math.PI) * r, y = Math.sin(a / 16 * 2 * Math.PI) * r; s.push(`${x.toFixed(1)}px ${y.toFixed(1)}px 0 ${c}`); } return s.join(","); }
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function esc(s) { return s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
function togglePlay() {
  const v = vid(); ensurePreviewAudio();
  if (v.paused) {
    if (!S.unlocked) { S.unlocked = true; const o = other(); const pr = o.play(); o.pause(); pr && pr.catch(() => {}); } // zweites Video fürs iPad freischalten
    if (!S.segments.find(([a, b]) => v.currentTime >= a && v.currentTime < b)) v.currentTime = outToSrc(srcToOut(v.currentTime));
    S.prepFor = -1; v.play();
  } else pauseAll();
}
function setupScrub() {
  const sc = $("scrub");
  const go = (e) => { const r = sc.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); vid().currentTime = outToSrc(f * S.outLen) + 0.001; };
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
  const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, 540, 200); g.addColorStop(0, "#c9a28c"); g.addColorStop(0.5, "#8d6f63"); g.addColorStop(1, "#3b2a28");
  x.fillStyle = g; x.fillRect(0, 0, 540, 200); x.drawImage(big, 0, 760, 1080, 400, 0, 0, 540, 200);
  return c;
}
async function fillMoods() {
  const own = (await kvGet("moods")) || [];
  const all = [...MOODS, ...own.map(m => ({ ...m, kat: "Meine eigenen" }))];
  const kats = ["Alle", ...new Set(MOODS.map(m => m.kat)), "Meine eigenen"];
  $("moodKats").innerHTML = "";
  for (const k of kats) { const b = document.createElement("button"); b.className = "chip" + (k === moodKat ? " active" : ""); b.textContent = k; b.onclick = () => { moodKat = k; fillMoods(); }; $("moodKats").appendChild(b); }
  const box = $("moods"); box.innerHTML = "";
  const list = all.filter(m => moodKat === "Alle" || m.kat === moodKat);
  if (!list.length) box.innerHTML = `<p class="hint">Noch keine eigenen Looks. Stell alles ein, wie du es magst, und tippe auf „Aktuellen Look speichern“.</p>`;
  const st0 = S.project.style;
  for (const m of list) {
    const f = FILTERS.find(x => x.id === m.filter) || FILTERS[0];
    const l = S.looks.find(x => x.id === m.look) || S.looks[0];
    const d = document.createElement("div"); d.className = "mood" + (S.project.mood === m.id ? " active" : "");
    const c = lookDemo(l, st0); const fs = { ...st0, ...f.v, ...(m.style || {}) };
    c.style.filter = filterCss(fs);
    const demo = document.createElement("div"); demo.className = "demo"; demo.appendChild(c); d.appendChild(demo);
    d.insertAdjacentHTML("beforeend", `<b></b><p></p>${m.kat === "Meine eigenen" ? '<button class="x" title="Löschen">✕</button>' : ""}`);
    d.querySelector("b").textContent = m.name; d.querySelector("p").textContent = m.desc || "";
    d.onclick = (e) => {
      if (e.target.closest(".x")) { kvPut("moods", own.filter(x => x.id !== m.id)).then(fillMoods); e.stopPropagation(); return; }
      applyMood(m);
    };
    box.appendChild(d);
  }
}
function applyMood(m) {
  const p = S.project, st = p.style, f = FILTERS.find(x => x.id === m.filter) || FILTERS[0];
  p.look = m.look; p.mood = m.id;
  Object.assign(st, f.v, { filter: f.id, brightness: 0 }, m.style || {});
  st.jumpZoom = m.zoom || "aus";
  if (m.music && p.music && !p.music.src) { p.music.src = "built:" + m.music; p.music.vol = 0.16; fillExtras(); if (S.pa) setPreviewMusic(); }
  if (m.whoosh && !p.sfx.some(x => x.auto)) whooshCuts();
  rebuildChunks(); S.segVersion++; S.vstyle = ""; save(); fillLook(); fillMoods();
  toast(`Look „${m.name}“ ist drin.` + (m.music ? " Musik kannst du unter Musik ändern." : ""));
}
async function saveMood() {
  const name = (prompt("Wie soll dein Look heißen?", "Mein Look") || "").trim(); if (!name) return;
  const st = S.project.style, own = (await kvGet("moods")) || [];
  own.push({ id: "own-" + uid(), name, desc: "Dein eigener Look", look: S.project.look, filter: st.filter || "original", zoom: st.jumpZoom || "aus",
    style: { brightness: st.brightness || 0, contrast: st.contrast ?? 1, saturation: st.saturation ?? 1, warmth: st.warmth || 0, sepia: st.sepia || 0, textColor: st.textColor, accentColor: st.accentColor, boxColor: st.boxColor, font: st.font, sizeScale: st.sizeScale, position: st.position } });
  await kvPut("moods", own); moodKat = "Meine eigenen"; fillMoods(); toast("Gespeichert. Du findest ihn unter „Meine eigenen“.");
}
function fillLook() {
  if (S.moodsFor !== S.project.id) { S.moodsFor = S.project.id; fillMoods(); }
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
  for (const k of ["textColor", "accentColor", "boxColor", "position", "sizeScale", "zoom", "brightness", "contrast", "saturation", "warmth"]) $(k).value = st[k] ?? { position: 68, sizeScale: 1, zoom: 1, brightness: 0, contrast: 1, saturation: 1, warmth: 0 }[k];
  $("filters").innerHTML = "";
  for (const f of FILTERS) {
    const b = document.createElement("button"); b.className = "chip" + ((st.filter || "original") === f.id ? " active" : ""); b.textContent = f.name;
    b.onclick = () => { Object.assign(st, f.v, { filter: f.id }); fillLook(); save(); };
    $("filters").appendChild(b);
  }
  fillCopyFrom();
  $("subOn").checked = st.subtitles !== false;
  $("jumpZoom").value = st.jumpZoom || "aus";
  $("safeOn").checked = !!S.safe;
}
function bindLook() {
  const st = () => S.project.style;
  $("jumpZoom").onchange = (e) => { st().jumpZoom = e.target.value; save(); };
  $("safeOn").onchange = (e) => { S.safe = e.target.checked; S.segVersion++; };
  $("endText").oninput = (e) => { endOf().text = e.target.value; save(); tabooCheck("endText", e.target.value); };
  $("endSub").oninput = (e) => { endOf().sub = e.target.value; save(); };
  $("endDur").onchange = (e) => { endOf().duration = +e.target.value; save(); };
  $("endPreview").onclick = () => { S.endUntil = performance.now() + (+endOf().duration || 2) * 1000; pauseAll(); };
  for (const k of ["textColor", "accentColor", "boxColor", "font"]) $(k).oninput = (e) => { st()[k] = e.target.value; fillLook(); save(); };
  for (const k of ["position", "sizeScale", "zoom", "brightness", "contrast", "saturation", "warmth"]) $(k).oninput = (e) => { st()[k] = +e.target.value; save(); };
  $("subOn").onchange = (e) => { st().subtitles = e.target.checked; save(); };
  $("hookText").oninput = (e) => { S.project.hook.text = e.target.value; save(); tabooCheck("hookText", e.target.value); };
  $("hookDur").onchange = (e) => { S.project.hook.duration = +e.target.value; save(); };
  $("hookPos").oninput = (e) => { S.project.hook.position = +e.target.value; save(); };
  $("hookUpper").onchange = (e) => { S.project.hook.uppercase = e.target.checked; save(); };
  $("hookBg").oninput = (e) => { st().hookBg = e.target.value; save(); };
  $("hookTextColor").oninput = (e) => { st().hookText = e.target.value; save(); };
  $("hookFont").onchange = (e) => { st().hookFont = e.target.value; save(); };
  $("caption").oninput = (e) => { S.project.caption = e.target.value; save(); tabooCheck("caption", e.target.value); };
}
function endOf() { if (!S.project.end) S.project.end = { text: "", sub: "", duration: 2 }; return S.project.end; }
function fillHook() {
  const h = S.project.hook, st = S.project.style;
  const en = endOf(); $("endText").value = en.text || ""; $("endSub").value = en.sub || ""; $("endDur").value = String(en.duration || 2);
  $("hookText").value = h.text || ""; $("hookDur").value = String(h.duration ?? 3); $("hookPos").value = h.position ?? 14;
  $("hookUpper").checked = !!h.uppercase; $("hookBg").value = st.hookBg; $("hookTextColor").value = st.hookText;
  fontOptions($("hookFont"), st.hookFont, true);
  $("caption").value = S.project.caption || "";
  $("kiHint").textContent = S.settings.hasApiKey ? "Mit deinem Claude-Schlüssel schreibt Claude die Texte passend zu deinem Video." : "Ohne Claude-Schlüssel kommen Hooks und Caption aus meinen Vorlagen, kostenlos. Mit Schlüssel (Einstellungen) schreibt Claude sie passend zu deinem Video.";
  $("hookTopic").value = S.project.topic || "";
  $("hookThemes").innerHTML = "";
  for (const k of Object.keys(THEMES)) { const b = document.createElement("button"); b.className = "chip" + ((S.project.topic || "") === k ? " active" : ""); b.textContent = k; b.onclick = () => { $("hookTopic").value = k; document.querySelectorAll("#hookThemes .chip").forEach(x => x.classList.toggle("active", x === b)); freeHooks(); }; $("hookThemes").appendChild(b); }
  tabooCheck("hookText", h.text); tabooCheck("caption", S.project.caption); tabooCheck("endText", (endOf().text || "") + " " + (endOf().sub || ""));
  $("hookIdeas").innerHTML = ""; $("hookHead").classList.add("hidden");
  fillHookKinds(); fillCaptionBox();
  if (S.project.words && S.project.words.length) freeHooks();
}
function showTab(name) {
  $("ov").classList.toggle("drag", name === "extras");
  if (name === "export") drawCoverSoon();
  else if (S.cvV) { S.cvV.removeAttribute("src"); S.cvV.load(); S.cvV = null; } // Speicher freigeben
  document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  document.querySelectorAll(".tab").forEach(t => t.classList.toggle("hidden", t.id !== "tab-" + name));
  markSide({ schnitt: "schnitt", look: "look:sec-mood", extras: "extras:sec-musik", hook: "hook:sec-hook", export: "export:sec-render" }[name]);
}
// ------------------------------------------------------------ Teil 2: Felder, Versionen, Serie
function ensureFields(p) {
  const st = p.style;
  for (const [k, v] of Object.entries({ contrast: 1, saturation: 1, warmth: 0, sepia: 0, filter: "original", brightness: 0 })) if (st[k] === undefined) st[k] = v;
  p.items = p.items || []; p.sfx = p.sfx || [];
  p.music = { src: "", vol: 0.25, duck: true, offset: 0, voice: 1, ...(p.music || {}) };
  p.series = { name: "", part: 0, show: false, ...(p.series || {}) };
  p.cover = { t: 0.1, title: "", sub: "", font: "", size: 1, color: st.textColor, barColor: st.boxColor, bar: true, pos: 50, dark: 0.15, upper: false, grid: true, ...(p.cover || {}) };
}
const clone = (o) => JSON.parse(JSON.stringify(o));
function copyStyle(from, to) {
  to.style = clone(from.style); to.look = from.look;
  if (from.end) to.end = clone(from.end);
  to.music = clone(from.music);
  to.hook = { ...to.hook, duration: from.hook.duration, position: from.hook.position, uppercase: from.hook.uppercase };
  to.series = { ...clone(from.series), part: to.series.part || from.series.part };
  to.cover = { ...clone(from.cover), title: to.cover.title, sub: to.cover.sub, t: to.cover.t };
}
async function fillCopyFrom() {
  const sel = $("copyFrom"), list = (await allProjects()).filter(o => !S.project || o.id !== S.project.id).sort((a, b) => b.created - a.created);
  sel.innerHTML = `<option value="">anderes Reel wählen …</option>` + list.map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join("");
}
async function copyStyleFrom() {
  const id = $("copyFrom").value; if (!id) { toast("Wähle zuerst ein Reel aus der Liste."); return; }
  const from = await getProject(id); ensureFields(from);
  copyStyle(from, S.project); rebuildChunks(); S.segVersion++;
  fillLook(); fillHook(); fillExtras(); fillSeries(); fillCover(); save(); S.pa && (S.pa.key = null);
  toast(`Stil von „${from.name}“ übernommen.`);
}
async function duplicate(id) {
  const p = await getProject(id); ensureFields(p);
  const n = clone(p);
  n.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  n.srcKey = srcKey(p); n.created = Date.now(); n.rendered = false; delete n.renderedAt; n.variants = (n.variants || []).map(v => ({ ...v, done: false }));
  const base = p.name.replace(/ \(Version \d+\)$/, "");
  const count = (await allProjects()).filter(o => o.name.startsWith(base)).length;
  n.name = `${base} (Version ${count + 1})`;
  await putProject(n); return n;
}
async function newVersion() { await saveNow(); const n = await duplicate(S.project.id); toast(`„${n.name}“ ist offen. Das Original bleibt, wie es war.`); openProject(n.id); }
function fillSeries() {
  const s = S.project.series;
  $("serName").value = s.name || ""; $("serPart").value = s.part || ""; $("serShow").checked = !!s.show;
}
async function nextPart() {
  await saveNow();
  const s = S.project.series; if (!s.part) { s.part = 1; fillSeries(); await saveNow(); }
  await kvPut("template", { from: S.project.id, part: (+s.part || 1) + 1 });
  home(); window.scrollTo(0, 0);
}

// ------------------------------------------------------------ Teil 2: Licht & Farbe automatisch
async function grabFrames(times, w = 72, h = 128) {
  const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = S.srcUrl;
  await new Promise(r => { v.onloadeddata = r; v.onerror = r; setTimeout(r, 4000); });
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true });
  const out = [];
  for (const t of times) {
    v.currentTime = t; await new Promise(r => { v.onseeked = r; setTimeout(r, 2500); });
    x.drawImage(v, 0, 0, w, h); out.push(x.getImageData(0, 0, w, h));
  }
  v.removeAttribute("src"); v.load();
  return out;
}
async function autoLight() {
  const b = $("btnAutoLight"); b.disabled = true; b.textContent = "Ich schaue mir das Bild an …";
  try {
    const d = S.project.duration || 10;
    const frames = await grabFrames([0.15, 0.35, 0.55, 0.75, 0.9].map(f => f * d));
    Object.assign(S.project.style, analyzeLight(frames), { filter: "auto" });
    fillLook(); save(); toast("Licht & Farbe angepasst. Du kannst die Regler noch feiner stellen.");
  } catch (e) { toast("Das Bild konnte ich nicht auswerten."); }
  b.disabled = false; b.textContent = "✨ Licht & Farbe automatisch";
}

// ------------------------------------------------------------ Teil 2: Vorschau-Ton (Musik & Geräusche)
async function musicBuffer(ctx, src) {
  if (!src) return null;
  if (src.startsWith("built:")) return makeMusic(ctx, src.slice(6));
  if (src.startsWith("lib:")) { const blob = await getBlob(src); if (!blob) return null; return await ctx.decodeAudioData(await blob.arrayBuffer()); }
  return null;
}
async function sfxBuffer(ctx, kind, cache) {
  if (cache && cache.has(kind)) return cache.get(kind);
  let b;
  if (kind.startsWith("lib:")) { const blob = await getBlob(kind); b = blob ? await ctx.decodeAudioData(await blob.arrayBuffer()) : null; }
  else b = makeSfx(ctx, kind);
  cache && cache.set(kind, b); return b;
}
function ensurePreviewAudio() {
  if (!S.pa) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const el = new Audio(); el.loop = true; el.preload = "auto"; el.playsInline = true;
    const gain = ctx.createGain(); gain.gain.value = 0;
    try { ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination); } catch {}
    S.pa = { ctx, el, gain, key: null, sfx: new Map(), url: null };
  }
  S.pa.ctx.resume().catch(() => {});
  setPreviewMusic();
}
async function setPreviewMusic() {
  const pa = S.pa, m = S.project && S.project.music; if (!pa || !m) return;
  if (pa.key === m.src) return; pa.key = m.src;
  pa.el.pause(); if (pa.url) { URL.revokeObjectURL(pa.url); pa.url = null; }
  if (!m.src) { pa.el.removeAttribute("src"); return; }
  let blob = null;
  if (m.src.startsWith("built:")) blob = wavBlob(makeMusic(pa.ctx, m.src.slice(6)));
  else blob = await getBlob(m.src);
  if (!blob || pa.key !== m.src) return;
  pa.url = URL.createObjectURL(blob); pa.el.src = pa.url;
}
function previewAudio(o, playing) {
  const pa = S.pa, p = S.project; if (!pa) return;
  const m = p.music, el = pa.el;
  if (m.src && el.src) {
    if (playing) {
      const d = el.duration || 0, want = d ? (o + (+m.offset || 0)) % d : 0;
      if (el.paused) { if (d) el.currentTime = want; el.play().catch(() => {}); }
      else if (d && Math.abs(el.currentTime - want) > 0.4) el.currentTime = want;
      const words = S.outWords || [];
      const target = (+m.vol) * (m.duck && speakingAt(words, o) ? 0.35 : 1);
      pa.gain.gain.setTargetAtTime(target, pa.ctx.currentTime, 0.08);
    } else if (!el.paused) el.pause();
  } else if (!el.paused) el.pause();
  // Geräusche auslösen, wenn die Wiedergabe über ihre Stelle läuft
  const prev = S.prevO ?? o; S.prevO = o;
  if (playing && o > prev && o - prev < 0.5) {
    for (const s of p.sfx) if (s.t > prev && s.t <= o) {
      sfxBuffer(pa.ctx, s.kind, pa.sfx).then(b => {
        if (!b) return; const n = pa.ctx.createBufferSource(); n.buffer = b; const g = pa.ctx.createGain(); g.gain.value = s.vol ?? 0.8;
        n.connect(g).connect(pa.ctx.destination); n.start();
      });
    }
  }
}

// ------------------------------------------------------------ Teil 2: Extras-Tab
const EMOJIS = ["😍","😂","🥹","😮","🤯","🤔","🙈","😅","🔥","✨","💡","💯","❤️","🫶","🙌","💪","👀","👇","👉","👆","✅","❌","⚠️","📌","⭐️","🎉","🌸","🧠","💬","📣","⏰","💸","☕️","🌿","💄","📈"];
const QUICK = ["TIPP", "NEU", "Speichern!", "Teilen ↗", "👇 Link in Bio", "Fehler!", "Wusstest du?"];
const nowOut = () => srcToOut(vid().currentTime);
const uid = () => Math.random().toString(36).slice(2, 9);
async function loadPreviewMedia() {
  const p = S.project, lib = await libList();
  const need = new Map();
  for (const it of p.items) if (it.lib && !S.media.has(it.lib)) {
    const meta = lib.find(x => "lib:" + x.id === it.lib); const blob = await getBlob(it.lib);
    if (blob) need.set(it.lib, { blob, kind: meta ? meta.kind : it.kind });
  }
  if (!need.size) return;
  const { media, dispose } = await loadMedia(need);
  for (const [k, el] of media) S.media.set(k, el);
  S.mediaDispose.push(dispose); S.mediaVer++;
}
async function fillExtras() {
  const p = S.project, m = p.music, lib = await libList();
  const songs = lib.filter(x => x.kind === "audio");
  $("musicSel").innerHTML = `<option value="">Keine Musik</option>` + MUSIC.map(x => `<option value="built:${x.id}">${x.name}</option>`).join("") +
    songs.map(x => `<option value="lib:${x.id}">${esc(x.name)}</option>`).join("");
  $("musicSel").value = m.src || "";
  $("musicVol").value = m.vol; $("voiceVol").value = m.voice ?? 1; $("musicOffset").value = m.offset || 0; $("musicDuck").checked = m.duck !== false;
  $("sfxBtns").innerHTML = "";
  for (const x of [...SFX, ...songs.filter(s => s.sfx).map(s => ({ id: "lib:" + s.id, name: s.name }))]) {
    const b = document.createElement("button"); b.className = "chip"; b.textContent = "＋ " + x.name;
    b.onclick = () => addSfx(x.id, x.name); $("sfxBtns").appendChild(b);
  }
  // Meine Medien
  const vis = lib.filter(x => x.kind !== "audio").slice(-24).reverse();
  $("libList").innerHTML = vis.length ? "" : "";
  for (const x of vis) {
    const c = document.createElement("span"); c.className = "chip";
    c.innerHTML = `<span>${x.kind === "bild" ? "🖼" : x.kind === "gif" ? "GIF" : "🎬"} </span><span class="n"></span><button class="x" title="Aus Meine Medien löschen" style="padding:0 4px;background:none;border:none;color:inherit">✕</button>`;
    c.querySelector(".n").textContent = x.name.slice(0, 22);
    c.onclick = () => insertLib(x);
    c.querySelector(".x").onclick = async (e) => { e.stopPropagation(); if (p.items.some(i => i.lib === "lib:" + x.id)) { toast("Wird in diesem Reel noch benutzt."); return; } await libRemove(x.id); fillExtras(); };
    $("libList").appendChild(c);
  }
  if (vis.length) $("libList").insertAdjacentHTML("afterbegin", `<span class="hint" style="width:100%">Meine Medien (antippen = nochmal einfügen):</span>`);
  $("emojis").innerHTML = "";
  for (const e of EMOJIS) { const b = document.createElement("button"); b.textContent = e; b.onclick = () => addItem({ kind: "emoji", emoji: e, size: 0.2, dur: 2, x: 0.5, y: 0.38 }); $("emojis").appendChild(b); }
  $("stickerQuick").innerHTML = "";
  for (const q of QUICK) { const b = document.createElement("button"); b.className = "chip"; b.textContent = q; b.onclick = () => addItem({ kind: "text", text: q, size: 0.07, dur: 2.5, x: 0.5, y: 0.3 }); $("stickerQuick").appendChild(b); }
  $("gifHint").innerHTML = S.settings.giphyKey ? "GIFs von GIPHY. Sie erscheinen als kleines Fenster im Bild." : "Für die GIF-Suche brauchst du einen kostenlosen GIPHY-Schlüssel (developers.giphy.com). Trag ihn unter „Einstellungen“ ein.";
  renderItemList(); renderSfxList();
}
function bindExtras() {
  const m = () => S.project.music;
  $("musicSel").onchange = (e) => { m().src = e.target.value; save(); if (S.pa) setPreviewMusic(); };
  $("musicVol").oninput = (e) => { m().vol = +e.target.value; save(); };
  $("voiceVol").oninput = (e) => { m().voice = +e.target.value; save(); };
  $("musicOffset").oninput = (e) => { m().offset = +e.target.value; save(); };
  $("musicDuck").onchange = (e) => { m().duck = e.target.checked; save(); };
  $("musicFile").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try {
      const ctx = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, 44100, 44100);
      await ctx.decodeAudioData(await f.arrayBuffer());
    } catch { toast("Diesen Song kann ich nicht lesen (geschützt oder falsches Format). Nimm z. B. eine MP3.", 7000); return; }
    const x = await addToLib(f, "audio", f.name.replace(/\.[^.]+$/, ""));
    m().src = "lib:" + x.id; save(); await fillExtras(); if (S.pa) setPreviewMusic(); toast("Song hinzugefügt.");
  };
  $("sfxFile").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const x = await addToLib(f, "audio", f.name.replace(/\.[^.]+$/, ""));
    const list = await libList(); const it = list.find(l => l.id === x.id); it.sfx = true; await kvPut("library", list);
    addSfx("lib:" + x.id, it.name); fillExtras();
  };
  $("brollFile").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const kind = f.type.startsWith("image") ? "bild" : "broll";
    const x = await addToLib(f, kind, f.name.replace(/\.[^.]+$/, ""));
    await insertLib(x); fillExtras();
  };
  for (const [id, k] of [["serName", "name"], ["serPart", "part"]]) $(id).oninput = (e) => { S.project.series[k] = k === "part" ? +e.target.value || 0 : e.target.value; save(); };
  $("serShow").onchange = (e) => { S.project.series.show = e.target.checked; if (e.target.checked && !S.project.series.part) { S.project.series.part = 1; fillSeries(); } save(); };
  $("gifQ").onkeydown = (e) => { if (e.key === "Enter") gifSearch(); };
  $("stickerText").onkeydown = (e) => { if (e.key === "Enter") addTextSticker(); };
  setupDrag();
}
async function insertLib(x) {
  const lib = "lib:" + x.id;
  let dur = 3;
  if (x.kind === "broll") { const blob = await getBlob(lib); dur = Math.min(5, Math.max(1, (await probeDuration(blob)) || 3)); }
  const it = x.kind === "gif" ? { kind: "gif", lib, size: 0.5, dur: 2.5, x: 0.5, y: 0.4, full: false }
    : x.kind === "bild" ? { kind: "bild", lib, mime: x.mime, size: 0.6, dur: 3, x: 0.5, y: 0.42, full: !/png|webp|gif/.test(x.mime || "") }
    : { kind: "broll", lib, size: 0.55, dur: +dur.toFixed(1), x: 0.5, y: 0.4, full: true };
  await addItem(it);
}
async function addItem(it) {
  it.uid = uid(); it.start = +nowOut().toFixed(2);
  S.project.items.push(it); S.sel = it.uid;
  if (it.lib) await loadPreviewMedia();
  renderItemList(); save();
  toast("Eingefügt bei " + fmt(it.start) + ". In der Vorschau kannst du es verschieben.");
}
function addTextSticker() { const t = $("stickerText").value.trim(); if (!t) return; addItem({ kind: "text", text: t, size: 0.07, dur: 2.5, x: 0.5, y: 0.3 }); $("stickerText").value = ""; }
function itemLabel(it) {
  return it.kind === "emoji" ? it.emoji + " Emoji" : it.kind === "text" ? "„" + it.text + "“" : it.kind === "gif" ? "GIF" : it.kind === "bild" ? "🖼 Bild" : "🎬 Video";
}
function renderItemList() {
  const box = $("itemList"), items = [...S.project.items].sort((a, b) => a.start - b.start);
  box.innerHTML = items.length ? "" : `<p class="hint">Noch nichts eingefügt.</p>`;
  for (const it of items) {
    const d = document.createElement("div"); d.className = "item" + (S.sel === it.uid ? " sel" : "");
    const media = it.kind === "broll" || it.kind === "bild" || it.kind === "gif";
    d.innerHTML = `<b></b><span class="mono">ab ${fmt(it.start)}</span><button class="ghost" data-a="here">hierher</button>
      <select data-a="dur">${[1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 15].map(x => `<option value="${x}">${String(x).replace(".", ",")} s</option>`).join("")}<option value="999">bis zum Ende</option></select>
      ${media ? `<select data-a="full"><option value="1">Vollbild</option><option value="0">Fenster</option></select>` : ""}
      <input type="range" data-a="size" min="0.04" max="1" step="0.01" title="Größe">
      <button class="ghost" data-a="del">✕</button>`;
    d.querySelector("b").textContent = itemLabel(it);
    const dur = d.querySelector('[data-a=dur]'); dur.value = String(it.dur >= 999 ? 999 : it.dur);
    if (![...dur.options].some(o => o.selected)) { dur.insertAdjacentHTML("afterbegin", `<option value="${it.dur}">${String(it.dur).replace(".", ",")} s</option>`); dur.value = String(it.dur); }
    dur.onchange = (e) => { it.dur = +e.target.value; save(); };
    const full = d.querySelector('[data-a=full]'); if (full) { full.value = it.full ? "1" : "0"; full.onchange = (e) => { it.full = e.target.value === "1"; save(); }; }
    const size = d.querySelector('[data-a=size]'); size.value = it.size || 0.2; size.oninput = (e) => { it.size = +e.target.value; save(); };
    d.querySelector('[data-a=here]').onclick = (e) => { e.stopPropagation(); it.start = +nowOut().toFixed(2); renderItemList(); save(); };
    d.querySelector('[data-a=del]').onclick = (e) => { e.stopPropagation(); S.project.items = S.project.items.filter(x => x !== it); if (S.sel === it.uid) S.sel = null; renderItemList(); save(); };
    d.onclick = (e) => { if (e.target.closest("select,input,button")) return; S.sel = it.uid; vid().currentTime = outToSrc(it.start + 0.05); renderItemList(); };
    box.appendChild(d);
  }
}
function addSfx(kind, name) {
  S.project.sfx.push({ uid: uid(), kind, name, t: +nowOut().toFixed(2), vol: 0.8 });
  renderSfxList(); save(); toast(`${name} bei ${fmt(nowOut())} eingefügt.`);
}
function whooshCuts() {
  const p = S.project; p.sfx = p.sfx.filter(s => !s.auto);
  let off = 0; S.segments.forEach(([a, b], i) => { if (i > 0) p.sfx.push({ uid: uid(), kind: "whoosh", name: "Whoosh", t: Math.max(0, +(off - 0.12).toFixed(2)), vol: 0.45, auto: true }); off += b - a; });
  renderSfxList(); save(); toast(`${S.segments.length - 1} Whoosh-Geräusche an den Schnitten eingefügt.`);
}
function renderSfxList() {
  const box = $("sfxList"), list = [...S.project.sfx].sort((a, b) => a.t - b.t);
  box.innerHTML = "";
  const autos = list.filter(s => s.auto), rest = list.filter(s => !s.auto);
  if (autos.length) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<b>Whoosh an ${autos.length} Schnitten</b><input type="range" min="0" max="1.5" step="0.05" title="Lautstärke"><button class="ghost">✕</button>`;
    d.querySelector("input").value = autos[0].vol; d.querySelector("input").oninput = (e) => { autos.forEach(s => s.vol = +e.target.value); save(); };
    d.querySelector("button").onclick = () => { S.project.sfx = S.project.sfx.filter(s => !s.auto); renderSfxList(); save(); };
    box.appendChild(d);
  }
  for (const s of rest) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<b></b><span class="mono">bei ${fmt(s.t)}</span><button class="ghost" data-a="here">hierher</button><input type="range" min="0" max="1.5" step="0.05" title="Lautstärke"><button class="ghost" data-a="del">✕</button>`;
    d.querySelector("b").textContent = "🔊 " + s.name;
    d.querySelector("input").value = s.vol; d.querySelector("input").oninput = (e) => { s.vol = +e.target.value; save(); };
    d.querySelector("[data-a=here]").onclick = () => { s.t = +nowOut().toFixed(2); renderSfxList(); save(); };
    d.querySelector("[data-a=del]").onclick = () => { S.project.sfx = S.project.sfx.filter(x => x !== s); renderSfxList(); save(); };
    box.appendChild(d);
  }
}
function setupDrag() {
  const cv = $("ov"); let drag = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  cv.onpointerdown = (e) => {
    const [x, y] = pt(e), boxes = S.boxes || [];
    const hit = [...boxes].reverse().find(b => x >= b.x - 20 && x <= b.x + b.w + 20 && y >= b.y - 20 && y <= b.y + b.h + 20);
    if (!hit) { S.sel = null; renderItemList(); return; }
    const it = S.project.items.find(i => i.uid === hit.uid); if (!it) return;
    S.sel = it.uid; renderItemList();
    drag = { it, dx: (it.x ?? 0.5) * W - x, dy: (it.y ?? 0.4) * H - y };
    cv.setPointerCapture(e.pointerId); e.preventDefault();
  };
  cv.onpointermove = (e) => {
    if (!drag) return; const [x, y] = pt(e);
    drag.it.x = Math.max(0, Math.min(1, (x + drag.dx) / W)); drag.it.y = Math.max(0, Math.min(1, (y + drag.dy) / H));
  };
  cv.onpointerup = cv.onpointercancel = () => { if (drag) { drag = null; save(); } };
}
async function gifSearch() {
  const q = $("gifQ").value.trim(); if (!q) return;
  if (!S.settings.giphyKey) { toast("Trag zuerst deinen GIPHY-Schlüssel unter „Einstellungen“ ein.", 6000); return; }
  $("gifs").innerHTML = `<p class="hint">Suche …</p>`;
  try {
    const r = await fetch(`https://api.giphy.com/v1/gifs/search?api_key=${encodeURIComponent(S.settings.giphyKey)}&q=${encodeURIComponent(q)}&limit=18&rating=g&lang=de`);
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? "Der GIPHY-Schlüssel stimmt nicht." : "GIPHY antwortet nicht.");
    const data = (await r.json()).data || [];
    $("gifs").innerHTML = data.length ? "" : `<p class="hint">Nichts gefunden.</p>`;
    for (const g of data) {
      const im = document.createElement("img"); im.src = g.images.fixed_width_small?.url || g.images.fixed_width.url; im.alt = g.title || "GIF"; im.loading = "lazy";
      im.onclick = async () => {
        try {
          toast("GIF wird geladen …");
          const url = g.images.fixed_width?.mp4 || g.images.original?.mp4;
          const blob = await (await fetch(url)).blob();
          const x = await addToLib(blob, "gif", (g.title || q).slice(0, 30));
          await insertLib(x); fillExtras();
        } catch { toast("Dieses GIF konnte ich nicht laden."); }
      };
      $("gifs").appendChild(im);
    }
  } catch (e) { $("gifs").innerHTML = ""; toast(e.message, 6000); }
}

// ------------------------------------------------------------ Teil 2: Cover gestalten
function fillCover() {
  const c = S.project.cover;
  fontOptions($("cvFont"), c.font, true);
  for (const [id, k] of [["cvTitle", "title"], ["cvSub", "sub"], ["cvColor", "color"], ["cvBarColor", "barColor"], ["cvPos", "pos"], ["cvDark", "dark"], ["cvSize", "size"]]) $(id).value = c[k] ?? "";
  $("cvT").value = c.t ?? 0.1; $("cvBar").checked = !!c.bar; $("cvUpper").checked = !!c.upper; $("cvGrid").checked = c.grid !== false;
  $("dlCover2").classList.add("hidden");
}
function bindCover() {
  const c = () => S.project.cover;
  const map = [["cvTitle", "title"], ["cvSub", "sub"], ["cvColor", "color"], ["cvBarColor", "barColor"], ["cvFont", "font"]];
  for (const [id, k] of map) $(id).oninput = (e) => { c()[k] = e.target.value; save(); drawCoverSoon(); };
  for (const [id, k] of [["cvPos", "pos"], ["cvDark", "dark"], ["cvSize", "size"], ["cvT", "t"]]) $(id).oninput = (e) => { c()[k] = +e.target.value; save(); drawCoverSoon(); };
  for (const [id, k] of [["cvBar", "bar"], ["cvUpper", "upper"], ["cvGrid", "grid"]]) $(id).onchange = (e) => { c()[k] = e.target.checked; save(); drawCoverSoon(); };
}
let cvTimer = null;
function drawCoverSoon() { clearTimeout(cvTimer); cvTimer = setTimeout(() => drawCover($("cvCanvas"), true), 80); }
async function coverFrame() {
  if (!S.cvV || S.cvV._src !== S.srcUrl) {
    S.cvV = document.createElement("video"); S.cvV.muted = true; S.cvV.playsInline = true; S.cvV.preload = "auto"; S.cvV.src = S.srcUrl; S.cvV._src = S.srcUrl;
    await new Promise(r => { S.cvV.onloadeddata = r; setTimeout(r, 4000); });
  }
  const v = S.cvV, t = outToSrc((S.project.cover.t ?? 0.1) * (S.outLen || 1));
  if (Math.abs(v.currentTime - t) > 0.04) { v.currentTime = t; await new Promise(r => { v.onseeked = r; setTimeout(r, 2500); }); }
  return v;
}
async function drawCover(cv, preview) {
  const p = S.project, c = p.cover, st = p.style, ctx = cv.getContext("2d");
  const v = await coverFrame();
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  drawFiltered(ctx, v, +st.zoom || 1, st);
  if (c.dark) { ctx.fillStyle = `rgba(0,0,0,${c.dark})`; ctx.fillRect(0, 0, W, H); }
  const title = (c.upper ? (c.title || "").toUpperCase() : c.title || "").trim(), sub = (c.sub || "").trim();
  const font = c.font || st.hookFont || st.font, size = 96 * (+c.size || 1);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const lines = [];
  ctx.font = `800 ${size}px "${font}", "Helvetica Neue", Arial, sans-serif`;
  for (const para of title.split("\n")) {
    let cur = "";
    for (const w of para.split(/\s+/).filter(Boolean)) { const t = cur ? cur + " " + w : w; if (ctx.measureText(t).width > W - 200 && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
  }
  const lh = size * 1.22, subH = sub ? 90 : 0, total = lines.length * lh + subH;
  let y = H * (c.pos || 50) / 100 - total / 2 + lh / 2;
  for (const l of lines) {
    const w = ctx.measureText(l).width;
    if (c.bar) { ctx.fillStyle = c.barColor || st.boxColor; ctx.fillRect(W / 2 - w / 2 - 30, y - lh / 2, w + 60, lh); }
    ctx.fillStyle = c.color || st.textColor; ctx.fillText(l, W / 2, y + size * 0.04); y += lh;
  }
  if (sub) {
    ctx.font = `600 52px "${font}", "Helvetica Neue", Arial, sans-serif`;
    const w = ctx.measureText(sub).width + 70;
    ctx.fillStyle = st.accentColor; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(W / 2 - w / 2, y - 10, w, 84, 42) : ctx.rect(W / 2 - w / 2, y - 10, w, 84); ctx.fill();
    ctx.fillStyle = st.boxColor; ctx.fillText(sub, W / 2, y + 33);
  }
  if (preview && c.grid !== false) { // Profil-Ausschnitt 3:4
    const gh = W * 4 / 3, gy = (H - gh) / 2;
    ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillRect(0, 0, W, gy); ctx.fillRect(0, gy + gh, W, H - gy - gh);
    ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = 4; ctx.setLineDash([16, 10]); ctx.strokeRect(2, gy, W - 4, gh); ctx.setLineDash([]);
  }
}
async function saveCover() {
  await document.fonts.load(`800 60px "${S.project.cover.font || S.project.style.font}"`).catch(() => {});
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  await drawCover(cv, false);
  const blob = await new Promise(r => cv.toBlob(r, "image/jpeg", 0.93));
  await putBlob(S.project.id + ":cover", blob);
  const file = new File([blob], `${S.project.name}-cover.jpg`, { type: "image/jpeg" });
  const a = $("dlCover2"); if (a.href) URL.revokeObjectURL(a.href);
  a.href = URL.createObjectURL(blob); a.download = file.name; a.classList.remove("hidden");
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === "AbortError") return; }
  toast("Cover ist fertig. Tippe auf „Herunterladen“.");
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
const brandCtx = () => (S.settings.brand || "keine Angaben") + (S.settings.taboo ? "\nDiese Wörter NIEMALS verwenden: " + S.settings.taboo.split("\n").filter(Boolean).join(", ") : "");
const transcriptText = () => S.project.words.filter(w => !w.cut).map(w => w.t).join(" ");
// Warnung, wenn ein Wort aus deiner „Niemals“-Liste im Text steht
function tabooCheck(id, text) {
  const el = $(id); if (!el) return;
  let w = el.nextElementSibling && el.nextElementSibling.classList.contains("taboo") ? el.nextElementSibling : null;
  const found = findTaboo(text, S.settings.taboo);
  if (!found.length) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement("div"); w.className = "taboo"; el.after(w); }
  w.textContent = "⚠ Passt nicht zu deiner Marke: " + found.join(", ");
}
function showHookIdeas(list) {
  $("hookIdeas").innerHTML = "";
  $("hookHead").classList.toggle("hidden", !list.length);
  $("hookHead").querySelector("b").textContent = ["", "Ein Hook", "Zwei Hooks", "Drei Hooks", "Vier Hooks", "Fünf Hooks", "Sechs Hooks", "Sieben Hooks", "Acht Hooks"][list.length] || list.length + " Hooks";
  for (const it of list) { const h = typeof it === "string" ? it : it.text; const x = document.createElement("button"); x.className = "idea"; x.textContent = h; if (it.kat) x.dataset.kat = it.kat; x.onclick = () => { $("hookText").value = h; S.project.hook.text = h; save(); tabooCheck("hookText", h); document.querySelectorAll("#hookIdeas .idea").forEach(y => y.classList.toggle("picked", y === x)); }; if (h === S.project.hook.text) x.classList.add("picked"); $("hookIdeas").appendChild(x); }
}
function topicNow() { const t = $("hookTopic").value.trim() || matchTheme(transcriptText()) || guessTopic(transcriptText()); $("hookTopic").value = t; S.project.topic = t; save(); return t; }
let hookKind = "Gemischt";
function freeHooks() { showHookIdeas(hookCards(topicNow(), hookKind, 6, S.settings.taboo)); }
function fillHookKinds() {
  $("hookKinds").innerHTML = "";
  for (const k of ["Gemischt", ...Object.keys(HOOK_KINDS)]) {
    const b = document.createElement("button"); b.className = "chip" + (k === hookKind ? " active" : ""); b.textContent = k;
    b.onclick = () => { hookKind = k; fillHookKinds(); freeHooks(); }; $("hookKinds").appendChild(b);
  }
}
function capOpts() { const p = S.project; p.capOpts = p.capOpts || { style: "Frage an dich", tags: true, kws: true, keyword: "" }; return p.capOpts; }
function fillCaptionBox() {
  const o = capOpts(); $("capStyles").innerHTML = "";
  for (const k of CAPTION_STYLES) { const b = document.createElement("button"); b.className = "chip" + (k === o.style ? " active" : ""); b.textContent = k; b.onclick = () => { o.style = k; save(); fillCaptionBox(); freeCaption(); }; $("capStyles").appendChild(b); }
  $("capTags").checked = o.tags; $("capKws").checked = o.kws; $("capKeyword").value = o.keyword || "";
  $("capTags").onchange = (e) => { o.tags = e.target.checked; save(); };
  $("capKws").onchange = (e) => { o.kws = e.target.checked; save(); };
  $("capKeyword").oninput = (e) => { o.keyword = e.target.value; save(); };
}
function freeCaption() {
  const st = S.settings;
  const o = capOpts();
  const text = captionBuild({ style: o.style, keyword: o.keyword, withTags: o.tags, withKeywords: o.kws, topic: topicNow(), transcript: transcriptText(), hook: S.project.hook.text, keywords: st.keywords, hashtags: st.hashtags, taboo: st.taboo });
  tabooCheck("caption", text);
  $("caption").value = text; S.project.caption = text; save(); toast("Vorschlag eingefügt. Pass ihn gern noch an.");
}
async function kiHooks() {
  if (!S.settings.hasApiKey) { freeHooks(); return; }
  const b = $("btnHooks"); b.disabled = true; b.textContent = "Claude denkt nach …";
  try {
    const r = await ask("Du schreibst Hook-Texte für Instagram-Reels auf Deutsch. Ein Hook ist der kurze Text, der in den ersten 3 Sekunden oben im Video steht und zum Weiterschauen bringt.\n" +
      `Über die Marke: ${brandCtx()}\n\nDas wird im Video gesagt:\n<transkript>\n${transcriptText()}\n</transkript>\n\n` +
      "Schreibe 6 verschiedene Hooks (je höchstens 9 Wörter), passend zum Inhalt, in Du-Form, ohne Emojis und ohne Hashtags. Mische Stile: Frage, Versprechen, Fehler-Warnung, Zahl, Neugier, Meinung.",
      { type: "object", properties: { hooks: { type: "array", items: { type: "string" } } }, required: ["hooks"], additionalProperties: false });
    showHookIdeas(r.hooks);
  } catch (e) { toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Hook-Ideen";
}
async function kiCaption() {
  if (!S.settings.hasApiKey) { freeCaption(); return; }
  const b = $("btnCaption"); b.disabled = true; b.textContent = "Claude schreibt …";
  try {
    const ex = S.settings.captionExamples;
    const r = await ask("Schreibe eine Instagram-Caption auf Deutsch zu diesem Reel. Du-Form, natürlich und persönlich, erste Zeile als starker Einstieg, dann 2–4 kurze Absätze, am Ende eine Frage oder Handlungsaufforderung. Höchstens 2 Emojis. Dazu 3 bis 5 passende Hashtags (mit #).\n" +
      `Über die Marke: ${brandCtx()}\n` + (ex ? `So schreibt die Person sonst (Stil übernehmen):\n<beispiele>\n${ex}\n</beispiele>\n` : "") +
      `\nDas wird im Video gesagt:\n<transkript>\n${transcriptText()}\n</transkript>`,
      { type: "object", properties: { caption: { type: "string" }, hashtags: { type: "array", items: { type: "string" } } }, required: ["caption", "hashtags"], additionalProperties: false });
    const own = (S.settings.hashtags || "").split(/\s+/).filter(x => x.startsWith("#"));
    const tags = (own.length ? own : r.hashtags).slice(0, 5).join(" ");
    const text = [r.caption.trim(), (S.settings.keywords || "").trim(), tags].filter(Boolean).join("\n\n");
    tabooCheck("caption", text);
    $("caption").value = text; S.project.caption = text; save();
  } catch (e) { toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Caption-Vorschlag";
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

// Ein Reel bauen; over = { hook, look } für Test-Varianten
async function buildReel(audioCtx, over, onProgress, onMsg) {
  const p = S.project, look = over && over.look ? (S.looks.find(l => l.id === over.look) || curLook()) : curLook();
  const hook = over && over.hook != null ? { ...p.hook, text: over.hook } : p.hook;
  await document.fonts.load(`800 60px "${p.style.font}"`).catch(() => {});
  onMsg && onMsg("Musik und Material werden vorbereitet …");
  const lib = await libList(), mediaBlobs = new Map();
  for (const it of p.items) if (it.lib && !mediaBlobs.has(it.lib)) {
    const b = await getBlob(it.lib); const meta = lib.find(x => "lib:" + x.id === it.lib);
    if (b) mediaBlobs.set(it.lib, { blob: b, kind: meta ? meta.kind : it.kind });
  }
  const cache = new Map(), sfx = [];
  for (const s of p.sfx) { const b = await sfxBuffer(audioCtx, s.kind, cache); if (b) sfx.push({ t: s.t, buffer: b, vol: s.vol }); }
  let music = null; try { music = await musicBuffer(audioCtx, p.music.src); } catch { toast("Der Song konnte nicht geladen werden, das Reel wird ohne Musik erstellt.", 6000); }
  onMsg && onMsg("Reel wird erstellt … bitte Seite offen und Bildschirm an lassen.");
  return renderReel({
    items: p.items, mediaBlobs, series: p.series,
    audio: { voice: p.music.voice ?? 1, music, musicVol: p.music.vol, musicOffset: p.music.offset || 0, duck: p.music.duck !== false, sfx },
    blob: await getBlob(srcKey(p)), segments: S.segments, words: p.words, look, style: p.style, hook, end: p.end,
    audioCtx, onProgress,
  });
}
async function render() {
  if (!window.MediaRecorder || !pickMime()) { toast("Dieser Browser kann leider keine Videos aufnehmen. Bitte nimm Safari auf dem iPad.", 7000); return; }
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)(); // muss sofort beim Tippen passieren
  const b = $("btnRender"); b.disabled = true; $("renderBarWrap").classList.remove("hidden"); $("result").classList.add("hidden");
  $("renderMsg").textContent = "Reel wird erstellt … bitte Seite offen und Bildschirm an lassen." +
    (S.outLen > 180 ? ` Dein Video ist ${fmt(S.outLen)} lang, das Erstellen dauert genauso lange. Hinweis: Instagram-Reels dürfen höchstens 3 Minuten lang sein.` : "");
  pauseAll();
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    await saveNow();
    const p = S.project; step("Reel erstellen", { min: +(S.outLen / 60).toFixed(1) });
    const blob = await buildReel(audioCtx, null, (x) => { $("renderBar").style.width = Math.round(x * 100) + "%"; }, (m) => { $("renderMsg").textContent = m + (S.outLen > 180 ? ` Dein Video ist ${fmt(S.outLen)} lang, das Erstellen dauert genauso lange. Instagram-Reels dürfen höchstens 3 Minuten lang sein.` : ""); });
    await putBlob(p.id + ":reel", blob);
    p.rendered = true; p.renderedAt = Date.now(); p.reelType = blob.type; await putProject(p);
    $("renderMsg").textContent = "Dein Reel ist fertig."; $("renderBarWrap").classList.add("hidden"); step(null);
    showResult();
  } catch (e) { step(null); $("renderMsg").textContent = "Das hat nicht geklappt: " + e.message; }
  finally { b.disabled = false; audioCtx.close().catch(() => {}); try { wake && wake.release(); } catch {} }
}

// ------------------------------------------------------------ Teil 3: Test-Reels (bis zu 5 Varianten)
function variantsOf() { const p = S.project; if (!p.variants) p.variants = []; return p.variants; }
function fillVariants() {
  const box = $("varList"), vs = variantsOf(); box.innerHTML = "";
  vs.forEach((v, i) => {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<b style="flex:0 0 auto;min-width:0">${String.fromCharCode(65 + i)}</b><input data-a="hook" placeholder="Hook dieser Variante" style="flex:1;min-width:160px">
      <select data-a="look">${S.looks.map(l => `<option value="${l.id}">${esc(l.name)}</option>`).join("")}</select>
      <span class="vres"></span><button class="ghost" data-a="del">✕</button>`;
    const h = d.querySelector("[data-a=hook]"); h.value = v.hook || ""; h.oninput = (e) => { v.hook = e.target.value; save(); };
    const l = d.querySelector("[data-a=look]"); l.value = v.look || S.project.look; l.onchange = (e) => { v.look = e.target.value; save(); };
    d.querySelector("[data-a=del]").onclick = () => { vs.splice(i, 1); fillVariants(); save(); };
    if (v.done) {
      const r = d.querySelector(".vres"), btn = document.createElement("button"); btn.className = "primary"; btn.textContent = "Sichern";
      btn.onclick = () => shareBlobKey(S.project.id + ":var:" + v.uid, `${S.project.name} ${String.fromCharCode(65 + i)}`); r.appendChild(btn);
    }
    box.appendChild(d);
  });
  $("varAdd").disabled = vs.length >= 5;
}
function addVariant(hook) {
  const vs = variantsOf(); if (vs.length >= 5) { toast("Höchstens 5 Varianten."); return; }
  vs.push({ uid: uid(), hook: hook ?? S.project.hook.text ?? "", look: S.project.look }); fillVariants(); save();
}
async function variantsFromIdeas() {
  const ideas = [...document.querySelectorAll("#hookIdeas .idea")].map(x => x.textContent);
  if (!ideas.length) {
    if (S.settings.hasApiKey) toast("Ich hole Hook-Ideen von Claude …");
    await kiHooks();
  }
  const list = [...document.querySelectorAll("#hookIdeas .idea")].map(x => x.textContent);
  const vs = variantsOf(); const looks = ["box", "pop", "editorial", "marker", "wort"];
  for (const h of list) { if (vs.length >= 5) break; vs.push({ uid: uid(), hook: h, look: looks[vs.length % looks.length] }); }
  fillVariants(); save();
}
async function renderVariants() {
  if (!window.MediaRecorder || !pickMime()) { toast("Dieser Browser kann leider keine Videos aufnehmen. Bitte nimm Safari auf dem iPad.", 7000); return; }
  const vs = variantsOf(); if (!vs.length) { toast("Leg zuerst mindestens eine Variante an."); return; }
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const b = $("varRender"); b.disabled = true; pauseAll();
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    await saveNow();
    for (let i = 0; i < vs.length; i++) {
      const v = vs[i], L = String.fromCharCode(65 + i);
      const blob = await buildReel(audioCtx, { hook: v.hook, look: v.look },
        (x) => { $("varMsg").textContent = `Variante ${L} von ${vs.length}: ${Math.round(x * 100)} %`; }, () => {});
      await putBlob(S.project.id + ":var:" + v.uid, blob); v.done = true; await saveNow(); fillVariants();
    }
    $("varMsg").textContent = "Alle Varianten sind fertig. Tippe bei jeder auf „Sichern“.";
  } catch (e) { $("varMsg").textContent = "Das hat nicht geklappt: " + e.message; }
  finally { b.disabled = false; audioCtx.close().catch(() => {}); try { wake && wake.release(); } catch {} }
}
async function shareBlobKey(key, name) {
  const blob = await getBlob(key); if (!blob) return;
  const ext = blob.type.includes("webm") ? "webm" : blob.type.includes("jpeg") ? "jpg" : "mp4";
  const file = new File([blob], `${name}.${ext}`, { type: blob.type });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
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
const SKEYS = ["groqKey", "taboo", "keywords", "hashtags", "handle", "giphyKey", "dictionary", "appName", "brand", "textColor", "accentColor", "boxColor", "hookBg", "hookText", "font", "whisperModel", "captionExamples"];
function openSettings() {
  fontOptions($("s_font"), S.settings.font);
  for (const k of SKEYS) if (k !== "font") $("s_" + k).value = S.settings[k] || "";
  $("s_apiKey").value = "";
  $("s_keyState").textContent = S.settings.hasApiKey ? "✓ Ein Schlüssel ist auf diesem iPad gespeichert." : "Noch kein Schlüssel. Einen bekommst du unter console.anthropic.com (kostet pro Nutzung ein paar Cent). Der Schlüssel bleibt nur auf diesem Gerät.";
  showFontList(); brandSwatch();
  $("settings").classList.remove("hidden");
}
function brandSwatch() {
  const st = S.settings, f = st.font || "Montserrat";
  const dots = ["textColor", "accentColor", "boxColor", "hookBg", "hookText"].map(k => `<i style="background:${st[k] || "#fff"}"></i>`).join("");
  $("brandSwatch").innerHTML = `<span class="aa" style="font-family:'${f}',Montserrat">Aa</span>${dots}<span class="hint">${f} · ${st.handle || ""}</span>`;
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

// ------------------------------------------------------------ Seitenleiste: alle Funktionen auf einen Blick
function markSide(go) {
  document.querySelectorAll("#side .gi button").forEach(b => {
    const on = b.dataset.go === go; b.classList.toggle("active", on);
    if (on) { const g = b.closest(".grp"); if (g && !g.classList.contains("open")) toggleGrp(g, true); }
  });
}
function toggleGrp(g, open) {
  g.classList.toggle("open", open);
  const closed = [...document.querySelectorAll("#side .grp:not(.open)")].map(x => x.dataset.grp);
  try { localStorage.setItem("osea-side", JSON.stringify(closed)); } catch {}
}
function initSide() {
  let closed = []; try { closed = JSON.parse(localStorage.getItem("osea-side") || "[]"); } catch {}
  document.querySelectorAll("#side .grp").forEach(g => {
    g.classList.toggle("open", !closed.includes(g.dataset.grp));
    g.querySelector(".gh").onclick = () => toggleGrp(g, !g.classList.contains("open"));
  });
  document.querySelectorAll("#side [data-go]").forEach(b => b.onclick = () => goSide(b.dataset.go));
}
function closeSide() { document.body.classList.remove("side-open"); }
async function goSide(go) {
  closeSide();
  if (go === "new") { $("file").click(); home(); markSide("home"); return; }
  if (go === "home") { home(); markSide(go); return; }
  if (go === "text") { pauseAll(); window.App.openTextReels(); markSide(go); return; }
  if (go === "carousel") { pauseAll(); window.App.openCarousels(); markSide(go); return; }
  if (go === "plan") { pauseAll(); openPlanner(); markSide(go); return; }
  if (go === "settings") { openSettings(); setTimeout(() => $("settings").scrollTo(0, $("sec-brand").nextElementSibling.offsetTop - 20), 30); return; }
  if (go === "brand") { openSettings(); $("settings").scrollTo(0, 0); return; }
  // Funktionen im Reel: falls keins offen ist, das zuletzt bearbeitete öffnen
  if (!S.project || $("view-edit").classList.contains("hidden")) {
    const id = (S.project && S.project.id) || await kvGet("lastId");
    const p = id && await getProject(id);
    if (!p) { home(); toast("Wähle zuerst ein Video oder öffne ein Reel aus „Meine Reels“.", 5000); return; }
    await openProject(p.id); if ($("view-edit").classList.contains("hidden")) return;
  }
  const [tab, sec] = go.split(":");
  showTab(tab);
  if (tab === "schnitt") setBoard(sec === "board" ? "board" : "text");
  markSide(go);
  const el = sec && sec.startsWith("sec-") ? $(sec) : null;
  setTimeout(() => (el || $("tabs")).scrollIntoView({ behavior: "smooth", block: "start" }), 30);
}

// ------------------------------------------------------------ Los geht's
async function _debugWords(id, words) { const p = await getProject(id); p.words = words; p.status = "bereit"; await putProject(p); openProject(id); }
window.App = { freeHooks, freeCaption, _stats: () => ({ swaps: S.swaps || 0, jumps: S.jumps || 0, segs: S.segments.length }), planThisReel: async () => { await saveNow(); pauseAll(); openPlanner({ title: S.project.name, kind: "Reel", ref: S.project.id, status: S.project.rendered ? "Fertig" : "In Arbeit", note: S.project.caption || "" }); },
  reelToCarousel: async () => { try { pauseAll(); await carouselFromReel(S.project.name, transcriptText()); } catch (e) { toast(e.message, 7000); } }, addVariant, variantsFromIdeas, renderVariants, autoLight, copyStyleFrom, whooshCuts, addTextSticker, gifSearch, saveCover, newVersion, nextPart, dictNow, setBoard, retry, _debugWords, home, openSettings, closeSettings, saveSettings, retranscribe, goSide, saveMood, togglePlay, resetCuts, kiHooks, kiCaption, copyCaption, render, cover, rename, shareReel };
(async function init() {
  try { await loadSettings(); } catch (e) { toast("Der Speicher im Browser ist nicht verfügbar (privates Surfen?)."); return; }
  try {
    const last = JSON.parse(localStorage.getItem("osea-step") || "null");
    if (last && Date.now() - last.at < 6 * 3600e3) {
      S.crash = last; step(null);
      const i = last.info || {};
      setTimeout(() => toast(`Safari hat die App beim Schritt „${last.name}“ neu geladen (zu wenig Speicher)` +
        (i.min ? `, Video ${String(i.min).replace(".", ",")} Min.` : "") + (i.mb ? `, ${i.mb} MB` : "") +
        (last.name === "Spracherkennung" ? ". Öffne das Reel einfach wieder, ich mache an der letzten Stelle weiter." : ". Schließ andere Tabs und versuch es nochmal."), 12000), 800);
    }
  } catch {}
  initSide();
  $("burger").onclick = () => document.body.classList.toggle("side-open");
  $("sideBack").onclick = closeSide;
  S.vids = [$("video"), $("video2")];
  setupUpload(); setupScrub(); bindLook(); bindExtras(); bindCover();
  initStudio({ findTaboo: (t) => findTaboo(t, S.settings.taboo), hookIdeas: (t, n) => hookIdeas(t, n, S.settings.taboo), kvGet, kvPut, putBlob, getBlob, delBlob: (k) => tx("blobs", "readwrite", s => s.delete(k)), toast, show, ask,
    settings: () => S.settings, fonts: () => S.fonts, openProject });
  initTextReel({ findTaboo: (t) => findTaboo(t, S.settings.taboo), kvGet, kvPut, putBlob, getBlob, delBlob: (k) => tx("blobs", "readwrite", s => s.delete(k)), toast, show, hookIdeas: (t, n) => hookIdeas(t, n, S.settings.taboo), addToLib, probeDuration,
    settings: () => S.settings, fonts: () => S.fonts, openPlanner: (x) => openPlanner(x),
    musicOptions: async (sel, val) => { const songs = (await libList()).filter(x => x.kind === "audio");
      sel.innerHTML = `<option value="">Keine Musik</option>` + MUSIC.map(x => `<option value="built:${x.id}">${x.name}</option>`).join("") + songs.map(x => `<option value="lib:${x.id}">${esc(x.name)}</option>`).join("");
      sel.value = val || ""; } });
  $("s_fontFile").onchange = (e) => e.target.files[0] && addFont(e.target.files[0]);
  document.querySelectorAll("#tabs button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  document.querySelectorAll("#clickMode button").forEach(b => b.onclick = () => {
    S.clickMode = b.dataset.m; document.querySelectorAll("#clickMode button").forEach(x => x.classList.toggle("active", x === b));
  });
  document.fonts.load('800 20px "Montserrat"').catch(() => {});
  tick();
  home();
})();
