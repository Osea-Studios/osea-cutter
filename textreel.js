// Text-Reel: Reel ohne Sprechen. Hintergrund (Videos, Bilder oder Farbe) + Texte nacheinander + Musik.
import { W, H } from "./overlay.js";
import { drawItems, syncItemVideos, makeMusic, wavBlob, MUSIC } from "./media.js";
import { loadMedia, pickMime } from "./render.js";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
let h = null, tr = null, media = new Map(), disposeMedia = null;
let playing = false, t0 = 0, tNow = 0, raf = 0, audio = null;

export const TR_LOOKS = [
  { id: "box", name: "Box" }, { id: "klar", name: "Klar" }, { id: "notiz", name: "Notiz" }, { id: "gross", name: "Groß" }, { id: "zeile", name: "Untertitel" },
];
const TEMPLATES = {
  "Schmerzpunkt": ["Du funktionierst. Aber spürst du dich noch?", "Dein Körper trägt jeden Tag mit.", "Auf meiner Liege darfst du loslassen.", "Komm an. Lass los. Spür dich."],
  "Ritual": ["Ein kleines Ritual für heute Abend", "Zünde eine Kerze an.", "Leg eine Hand auf deinen Bauch.", "Atme langsam aus.", "Spür dich."],
  "Wissen": ["Was ist eigentlich Maderotherapie?", "Eine Holzmassage aus Brasilien und Kolumbien.", "Sie löst Spannung im Gewebe und aktiviert den Lymphfluss.", "Und dein Nervensystem kommt zur Ruhe."],
  "Auf meiner Liege": ["Was auf meiner Liege passiert", "Erst kommst du an.", "Dann gibt das Gewebe nach.", "Und irgendwann lässt du los.", "Du wirst nicht verändert. Du wirst begleitet."],
  "Free Guide": ["Du willst wieder bei dir ankommen?", "Ich habe dir einen kleinen Guide geschrieben.", "Kommentiere ANKOMMEN", "und ich schicke ihn dir."],
  "3 Tipps": ["3 Tipps für {T}", "1. …", "2. …", "3. …", "Speicher dir das!"],
  "Mythos & Fakt": ["Mythos: …", "Fakt: …", "Mehr davon? Folge mir."],
  "POV": ["POV: …", "…", "…"],
  "Fehler": ["Der größte Fehler bei {T}", "Du denkst: …", "Dabei ist es so: …", "Probier stattdessen: …"],
};

const durOf = (x) => +x.dur || Math.min(7, Math.max(2, 1.4 + String(x.t || "").split(/\s+/).filter(Boolean).length * 0.33));
const total = () => tr.texts.reduce((s, x) => s + durOf(x), 0) || 3;
const starts = () => { let o = 0; return tr.texts.map(x => { const s = o; o += durOf(x); return s; }); };
// Hintergrund als „Material“ für drawItems/syncItemVideos
function bgItems() {
  if (!tr.bg.length) return [];
  const ss = starts(), out = [];
  if (tr.bgMode === "ganz") { // ein Hintergrund über alle Texte
    let o = 0; const T = total(); let k = 0;
    while (o < T) { const b = tr.bg[k % tr.bg.length]; const d = b.kind === "broll" ? Math.min(T - o, b.len || T) : T / tr.bg.length; out.push({ kind: b.kind, lib: b.lib, mime: b.mime, start: o, dur: d, full: true }); o += d; k++; if (k > 200) break; }
    return out;
  }
  tr.texts.forEach((x, i) => { const b = tr.bg[i % tr.bg.length]; out.push({ kind: b.kind, lib: b.lib, mime: b.mime, start: ss[i], dur: durOf(x), full: true }); });
  return out;
}

function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split("\n")) {
    let c = ""; for (const w of para.split(/\s+/).filter(Boolean)) { const n = c ? c + " " + w : w; if (ctx.measureText(n).width > maxW && c) { out.push(c); c = w; } else c = n; }
    if (c) out.push(c);
  }
  return out;
}
function rr(ctx, x, y, w, hh, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function drawText(ctx, text, age, left, st) {
  if (!String(text || "").trim()) return;
  const look = st.look || "box", font = st.font || "Montserrat";
  const inP = Math.min(1, age / 0.35), outP = Math.min(1, left / 0.25), ease = 1 - Math.pow(1 - inP, 3);
  let size = (look === "gross" ? 120 : look === "zeile" ? 58 : 82) * (+st.size || 1);
  const upper = look === "gross", txt = upper ? text.toUpperCase() : text;
  ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(inP * 1.4, outP));
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  let ls;
  for (; size > 34; size -= 4) { ctx.font = `${look === "notiz" ? 600 : 800} ${size}px "${font}", "Helvetica Neue", Arial, sans-serif`; ls = wrap(ctx, txt, W - 200); if (ls.length * size * 1.25 < H * 0.55) break; }
  const lh = size * 1.25, cy = H * (+st.pos || 50) / 100 + (1 - ease) * 40;
  let y = cy - (ls.length - 1) * lh / 2;
  for (const l of ls) {
    const w = ctx.measureText(l).width, pad = size * 0.32;
    if (look === "box" || look === "notiz" || look === "zeile") {
      ctx.fillStyle = look === "notiz" ? st.fg : st.box;
      if (look === "zeile") { ctx.globalAlpha *= 0.85; }
      rr(ctx, W / 2 - w / 2 - pad, y - lh / 2 + 4, w + pad * 2, lh - 8, look === "notiz" ? 14 : 10); ctx.fill();
      if (look === "zeile") ctx.globalAlpha = Math.max(0, Math.min(inP * 1.4, outP));
      ctx.fillStyle = look === "notiz" ? st.box : st.fg;
    } else {
      ctx.lineJoin = "round"; ctx.lineWidth = size * 0.12; ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.strokeText(l, W / 2, y);
      ctx.fillStyle = st.fg;
    }
    ctx.fillText(l, W / 2, y + size * 0.03); y += lh;
  }
  ctx.restore();
}
export function drawFrame(ctx, t) {
  ctx.fillStyle = tr.bgColor || "#350e13"; ctx.fillRect(0, 0, W, H);
  if (!tr.bg.length) { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "rgba(255,255,255,.08)"); g.addColorStop(1, "rgba(0,0,0,.18)"); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  drawItems(ctx, t, bgItems(), media, { brightness: 0, contrast: 1, saturation: 1, warmth: 0 });
  if (tr.bg.length && tr.style.dim) { ctx.fillStyle = `rgba(0,0,0,${tr.style.dim})`; ctx.fillRect(0, 0, W, H); }
  const ss = starts();
  tr.texts.forEach((x, i) => { const d = durOf(x); if (t >= ss[i] && t < ss[i] + d) drawText(ctx, x.t, t - ss[i], ss[i] + d - t, tr.style); });
  if (tr.handle) { ctx.save(); ctx.font = `600 34px "${tr.style.font || "Montserrat"}", Arial`; ctx.fillStyle = "rgba(255,255,255,.8)"; ctx.textAlign = "center"; ctx.fillText(tr.handle, W / 2, H - 300); ctx.restore(); }
}

// ------------------------------------------------------------ Speichern & Liste
const list = async () => (await h.kvGet("textreels")) || [];
async function saveTr() { const l = (await list()).filter(x => x.id !== tr.id); l.push(tr); await h.kvPut("textreels", l); }
let st = null; const saveSoon = () => { clearTimeout(st); st = setTimeout(saveTr, 500); };

export async function openTextReels() {
  stop(); h.show("text"); $("trHome").classList.remove("hidden"); $("trEditor").classList.add("hidden");
  const l = (await list()).sort((a, b) => b.created - a.created), box = $("trList");
  box.innerHTML = l.length ? "" : `<p class="hint">Noch keine Text-Reels.</p>`;
  for (const x of l) {
    const d = document.createElement("div"); d.className = "proj";
    d.innerHTML = `<div><b></b><small>${x.texts.length} Texte</small></div><div>${x.rendered ? '<span class="tag">fertig</span>' : ""}<button class="x">✕</button></div>`;
    d.querySelector("b").textContent = x.name; d.onclick = () => openTr(x.id);
    d.querySelector(".x").onclick = async (e) => {
      e.stopPropagation(); const b = e.currentTarget;
      if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Wirklich löschen?"; setTimeout(() => { b.textContent = "✕"; delete b.dataset.sure; }, 3000); return; }
      await h.delBlob("tr:" + x.id + ":reel"); await h.kvPut("textreels", (await list()).filter(y => y.id !== x.id)); openTextReels();
    };
    box.appendChild(d);
  }
}
async function newTextReel(tpl) {
  const s = h.settings();
  tr = { id: uid(), name: "Text-Reel", created: Date.now(), bg: [], bgMode: "pro", bgColor: s.boxColor || "#350e13", handle: s.handle || "",
    texts: [{ t: "Dein Hook hier", dur: 0 }, { t: "Dein zweiter Gedanke", dur: 0 }, { t: "Folge mir für mehr", dur: 0 }],
    style: { look: "box", font: s.font || "Montserrat", fg: "#350E13", box: "#F5F1EC", pos: 50, size: 0.9, dim: 0.2 },
    music: { src: "built:ruhig", vol: 0.6 } };
  await saveTr(); openTr(tr.id);
}
async function openTr(id) {
  stop(); tr = (await list()).find(x => x.id === id); if (!tr) return;
  h.show("text"); $("trHome").classList.add("hidden"); $("trEditor").classList.remove("hidden");
  $("trName").value = tr.name; $("trHandle").value = tr.handle || "";
  await reloadMedia(); fillEditor(); tNow = 0; drawNow();
  $("trResult").classList.add("hidden"); if (tr.rendered) showResult();
}
async function reloadMedia() {
  if (disposeMedia) disposeMedia(); media = new Map(); disposeMedia = null;
  const need = new Map();
  for (const b of tr.bg) { const blob = await h.getBlob(b.lib); if (blob) need.set(b.lib, { blob, kind: b.kind }); }
  if (need.size) { const r = await loadMedia(need); media = r.media; disposeMedia = r.dispose; }
}

// ------------------------------------------------------------ Editor
function fillEditor() {
  const tl = $("trTexts"); tl.innerHTML = "";
  tr.texts.forEach((x, i) => {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<b style="flex:0 0 auto;min-width:0">${i + 1}</b><textarea rows="2" style="flex:1;min-width:180px;margin:0"></textarea>
      <select>${[["0", "automatisch"], ["1.5", "1,5 s"], ["2", "2 s"], ["3", "3 s"], ["4", "4 s"], ["5", "5 s"], ["7", "7 s"], ["10", "10 s"]].map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
      <button class="ghost" data-a="up">↑</button><button class="ghost" data-a="del">✕</button>`;
    const ta = d.querySelector("textarea"); ta.value = x.t;
    const warn = () => { const f = h.findTaboo(ta.value); let w = d.querySelector(".taboo"); if (!f.length) { w && w.remove(); return; } if (!w) { w = document.createElement("div"); w.className = "taboo"; w.style.width = "100%"; d.appendChild(w); } w.textContent = "⚠ Passt nicht zu deiner Marke: " + f.join(", "); };
    warn(); ta.oninput = () => { x.t = ta.value; saveSoon(); drawNow(); warn(); };
    ta.onfocus = () => { tNow = starts()[i] + 0.4; drawNow(); };
    const se = d.querySelector("select"); se.value = String(x.dur || 0); se.onchange = () => { x.dur = +se.value; saveSoon(); timeLbl(); };
    d.querySelector("[data-a=up]").onclick = () => { if (i > 0) { [tr.texts[i - 1], tr.texts[i]] = [tr.texts[i], tr.texts[i - 1]]; fillEditor(); saveSoon(); } };
    d.querySelector("[data-a=del]").onclick = () => { tr.texts.splice(i, 1); fillEditor(); saveSoon(); drawNow(); };
    tl.appendChild(d);
  });
  $("trTpl").innerHTML = "";
  for (const name of Object.keys(TEMPLATES)) { const b = document.createElement("button"); b.className = "chip"; b.textContent = name; b.onclick = () => useTemplate(name); $("trTpl").appendChild(b); }
  // Hintergrund
  const bl = $("trBgList"); bl.innerHTML = "";
  tr.bg.forEach((b, i) => {
    const c = document.createElement("span"); c.className = "chip";
    c.innerHTML = `<span>${b.kind === "bild" ? "🖼" : "🎬"} ${esc((b.name || "").slice(0, 18))}</span><button style="padding:0 4px;background:none;border:none;color:inherit">✕</button>`;
    c.querySelector("button").onclick = async () => { tr.bg.splice(i, 1); await reloadMedia(); fillEditor(); saveSoon(); drawNow(); };
    bl.appendChild(c);
  });
  $("trBgColor").value = tr.bgColor; $("trBgMode").value = tr.bgMode || "pro"; $("trDim").value = tr.style.dim ?? 0.15;
  $("trLooks").innerHTML = "";
  for (const l of TR_LOOKS) { const b = document.createElement("button"); b.className = "chip" + (tr.style.look === l.id ? " active" : ""); b.textContent = l.name; b.onclick = () => { tr.style.look = l.id; fillEditor(); saveSoon(); drawNow(); }; $("trLooks").appendChild(b); }
  const fs = $("trFont"); fs.innerHTML = h.fonts().map(f => `<option>${esc(f)}</option>`).join(""); fs.value = tr.style.font;
  $("trFg").value = tr.style.fg; $("trBox").value = tr.style.box; $("trPos").value = tr.style.pos; $("trSize").value = tr.style.size;
  h.musicOptions($("trMusic"), tr.music.src); $("trMusicVol").value = tr.music.vol;
  timeLbl();
}
function bind() {
  $("trName").oninput = (e) => { tr.name = e.target.value || "Text-Reel"; saveSoon(); };
  $("trHandle").oninput = (e) => { tr.handle = e.target.value; saveSoon(); drawNow(); };
  $("trBgColor").oninput = (e) => { tr.bgColor = e.target.value; saveSoon(); drawNow(); };
  $("trBgMode").onchange = (e) => { tr.bgMode = e.target.value; saveSoon(); drawNow(); };
  $("trDim").oninput = (e) => { tr.style.dim = +e.target.value; saveSoon(); drawNow(); };
  $("trFont").onchange = (e) => { tr.style.font = e.target.value; saveSoon(); drawNow(); };
  for (const [id, k] of [["trFg", "fg"], ["trBox", "box"]]) $(id).oninput = (e) => { tr.style[k] = e.target.value; saveSoon(); drawNow(); };
  for (const [id, k] of [["trPos", "pos"], ["trSize", "size"]]) $(id).oninput = (e) => { tr.style[k] = +e.target.value; saveSoon(); drawNow(); };
  $("trMusic").onchange = (e) => { tr.music.src = e.target.value; saveSoon(); if (audio) audio.key = null; };
  $("trMusicVol").oninput = (e) => { tr.music.vol = +e.target.value; saveSoon(); };
  $("trBgFile").onchange = async (e) => {
    const files = [...e.target.files]; e.target.value = "";
    for (const f of files) {
      const kind = f.type.startsWith("image") ? "bild" : "broll";
      const x = await h.addToLib(f, kind, f.name.replace(/\.[^.]+$/, ""));
      const len = kind === "broll" ? await h.probeDuration(f) : 0;
      tr.bg.push({ lib: "lib:" + x.id, kind, mime: f.type, name: x.name, len });
    }
    await reloadMedia(); fillEditor(); saveSoon(); drawNow();
  };
  $("trCanvas").onclick = togglePlay;
}
function useTemplate(name) {
  const topic = $("trTopic").value.trim() || "dein Thema";
  const lines = TEMPLATES[name].map(x => x.replace("{T}", topic));
  tr.texts = lines.map(t => ({ t, dur: 0 })); fillEditor(); saveSoon(); tNow = 0.4; drawNow();
  h.toast("Vorlage eingefügt. Tippe in die Felder und ersetze die Punkte durch deinen Text.", 5000);
}
function hookToFirst() {
  const ideas = h.hookIdeas($("trTopic").value.trim() || "dein Thema", 6);
  const box = $("trHooks"); box.innerHTML = "";
  for (const x of ideas) { const b = document.createElement("button"); b.className = "idea"; b.textContent = x; b.onclick = () => { if (!tr.texts.length) tr.texts.push({ t: "", dur: 0 }); tr.texts[0].t = x; fillEditor(); saveSoon(); tNow = 0.4; drawNow(); box.innerHTML = ""; }; box.appendChild(b); }
}
function addText() { tr.texts.push({ t: "", dur: 0 }); fillEditor(); saveSoon(); const tas = $("trTexts").querySelectorAll("textarea"); tas[tas.length - 1].focus(); }
function timeLbl() { const T = total(); $("trTime").textContent = `${fmt(tNow)} / ${fmt(T)}`; }
const fmt = (t) => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
function drawNow() { if (!tr) return; const ctx = $("trCanvas").getContext("2d"); syncItemVideos(tNow, playing, bgItems(), media); drawFrame(ctx, tNow); timeLbl(); }

// ------------------------------------------------------------ Vorschau-Ton
async function previewMusic(play) {
  if (!audio) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const el = new Audio(); el.loop = true; const g = ctx.createGain();
    try { ctx.createMediaElementSource(el).connect(g).connect(ctx.destination); } catch {}
    audio = { ctx, el, g, key: null, url: null };
  }
  audio.ctx.resume().catch(() => {});
  if (audio.key !== tr.music.src) {
    audio.key = tr.music.src; audio.el.pause(); if (audio.url) URL.revokeObjectURL(audio.url); audio.url = null;
    let blob = null;
    if (tr.music.src.startsWith("built:")) blob = wavBlob(makeMusic(audio.ctx, tr.music.src.slice(6)));
    else if (tr.music.src) blob = await h.getBlob(tr.music.src);
    if (blob) { audio.url = URL.createObjectURL(blob); audio.el.src = audio.url; }
  }
  audio.g.gain.value = +tr.music.vol;
  if (play && audio.url) { audio.el.currentTime = tNow % (audio.el.duration || 1e9); audio.el.play().catch(() => {}); } else audio.el.pause();
}
function togglePlay() {
  if (playing) { stop(); return; }
  playing = true; if (tNow >= total() - 0.05) tNow = 0; t0 = performance.now() - tNow * 1000; $("trPlay").textContent = "❚❚";
  previewMusic(true);
  const loop = () => { if (!playing) return; tNow = (performance.now() - t0) / 1000; if (tNow >= total()) { tNow = total(); stop(); drawNow(); return; } drawNow(); raf = requestAnimationFrame(loop); };
  loop();
}
function stop() { playing = false; cancelAnimationFrame(raf); if (audio) audio.el.pause(); if ($("trPlay")) $("trPlay").textContent = "▶"; for (const el of media.values()) if (el.tagName === "VIDEO") el.pause(); }

// ------------------------------------------------------------ Erstellen
async function renderTr() {
  if (!window.MediaRecorder || !pickMime()) { h.toast("Dieser Browser kann leider keine Videos aufnehmen. Bitte nimm Safari."); return; }
  const actx = new (window.AudioContext || window.webkitAudioContext)();
  stop(); await saveTr();
  const b = $("trRender"); b.disabled = true; $("trMsg").textContent = "Text-Reel wird erstellt … Seite offen und Bildschirm an lassen.";
  let wake = null; try { wake = await navigator.wakeLock?.request("screen"); } catch {}
  try {
    await document.fonts.load(`800 60px "${tr.style.font}"`).catch(() => {});
    const T = total();
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const ctx = cv.getContext("2d");
    const dest = actx.createMediaStreamDestination();
    if (tr.music.src) {
      let buf = null;
      if (tr.music.src.startsWith("built:")) buf = makeMusic(actx, tr.music.src.slice(6));
      else { const blob = await h.getBlob(tr.music.src); if (blob) buf = await actx.decodeAudioData(await blob.arrayBuffer()); }
      if (buf) { const s = actx.createBufferSource(); s.buffer = buf; s.loop = true; const g = actx.createGain(); g.gain.value = +tr.music.vol;
        g.gain.setValueAtTime(+tr.music.vol, actx.currentTime + Math.max(0, T - 0.8)); g.gain.linearRampToValueAtTime(0, actx.currentTime + T);
        s.connect(g).connect(dest); s.start(); }
    }
    await actx.resume();
    const stream = new MediaStream([...cv.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
    const mime = pickMime(), rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 });
    const parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    drawFrame(ctx, 0); rec.start(1000);
    const start = performance.now();
    await new Promise((res) => {
      const loop = () => {
        const t = (performance.now() - start) / 1000;
        syncItemVideos(Math.min(t, T - 0.01), true, bgItems(), media); drawFrame(ctx, Math.min(t, T - 0.01));
        $("trMsg").textContent = `Text-Reel wird erstellt … ${Math.round(Math.min(1, t / T) * 100)} %`;
        if (t >= T) return res(); requestAnimationFrame(loop);
      }; loop();
    });
    const stopped = new Promise(r => rec.onstop = r); rec.stop(); await stopped;
    for (const el of media.values()) if (el.tagName === "VIDEO") el.pause();
    const blob = new Blob(parts, { type: (mime || "video/mp4").split(";")[0] });
    await h.putBlob("tr:" + tr.id + ":reel", blob); tr.rendered = true; await saveTr();
    $("trMsg").textContent = "Dein Text-Reel ist fertig."; showResult();
  } catch (e) { $("trMsg").textContent = "Das hat nicht geklappt: " + e.message; }
  finally { b.disabled = false; actx.close().catch(() => {}); try { wake && wake.release(); } catch {} }
}
async function showResult() {
  const blob = await h.getBlob("tr:" + tr.id + ":reel"); if (!blob) return;
  const v = $("trResultVideo"); if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(blob);
  $("trResult").classList.remove("hidden");
}
async function shareTr() {
  const blob = await h.getBlob("tr:" + tr.id + ":reel"); if (!blob) return;
  const f = new File([blob], `${tr.name}.${blob.type.includes("webm") ? "webm" : "mp4"}`, { type: blob.type });
  try { if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f] }); return; } } catch (e) { if (e.name === "AbortError") return; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
}

export function initTextReel(helpers) {
  h = helpers; bind();
  Object.assign(window.App, {
    openTr, openTextReels, newTextReel: () => newTextReel(), trAddText: addText, trHook: hookToFirst, trPlay: togglePlay, trRender: renderTr, trShare: shareTr,
    trPlan: () => { saveTr(); h.openPlanner({ title: tr.name, kind: "Reel", ref: "tr:" + tr.id, status: tr.rendered ? "Fertig" : "In Arbeit", date: new Date().toISOString().slice(0, 10) }); },
  });
}
