// Teil 3: Karussell-Studio und Planer. Alles bleibt auf dem Gerät (IndexedDB über die Helfer aus app.js).
const $ = (id) => document.getElementById(id);
const CW = 1080, CH = 1350;
let h = null; // Helfer aus app.js
let car = null, cur = 0;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export const LAYOUTS = [
  { id: "titel", name: "Titel" }, { id: "text", name: "Text" }, { id: "liste", name: "Liste" },
  { id: "zitat", name: "Zitat" }, { id: "foto", name: "Foto + Text" }, { id: "cta", name: "Abschluss" },
];
const THEMES = [
  { id: "dunkel", name: "Dunkel", bg: "#350e13", fg: "#eeeae7", accent: "#e8b4b8" },
  { id: "hell", name: "Hell", bg: "#f5f1ec", fg: "#350e13", accent: "#b5838d" },
  { id: "weiss", name: "Weiß", bg: "#ffffff", fg: "#350e13", accent: "#350e13" },
  { id: "rose", name: "Rosé", bg: "#f1e4e2", fg: "#350e13", accent: "#350e13" },
];

// ------------------------------------------------------------ Zeichnen
function rr(ctx, x, y, w, hh, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r); ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function lines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text || "").split("\n")) {
    let c = ""; const ws = para.split(/\s+/).filter(Boolean);
    if (!ws.length) { out.push(""); continue; }
    for (const w of ws) { const t = c ? c + " " + w : w; if (ctx.measureText(t).width > maxW && c) { out.push(c); c = w; } else c = t; }
    out.push(c);
  }
  return out;
}
// Text so groß wie möglich in eine Box setzen
function fit(ctx, text, maxW, maxH, size, min, weight, font, lh = 1.2, italic = "") {
  let s = size, ls;
  for (; s >= min; s -= 4) { ctx.font = `${italic}${weight} ${s}px "${font}", "Helvetica Neue", Arial, sans-serif`; ls = lines(ctx, text, maxW); if (ls.length * s * lh <= maxH) break; }
  return { size: Math.max(s, min), ls, lh: Math.max(s, min) * lh };
}
const imgCache = new Map();
async function slideImage(key) {
  if (!key) return null; if (imgCache.has(key)) return imgCache.get(key);
  const blob = await h.getBlob(key); if (!blob) return null;
  const im = new Image(); im.src = URL.createObjectURL(blob); try { await im.decode(); } catch { return null; }
  imgCache.set(key, im); return im;
}
export async function drawSlide(ctx, c, i) {
  const s = c.slides[i], th = c.theme, font = th.font || "Montserrat", n = c.slides.length;
  const P = 96; let y = P + 40;
  ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, CW, CH);
  let fg = th.fg;
  if (s.layout === "foto") {
    const im = await slideImage(s.img);
    if (im) {
      const k = Math.max(CW / im.naturalWidth, CH / im.naturalHeight), w = im.naturalWidth * k, hh = im.naturalHeight * k;
      ctx.drawImage(im, (CW - w) / 2, (CH - hh) / 2, w, hh);
      const g = ctx.createLinearGradient(0, CH * 0.35, 0, CH); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,0.75)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, CW, CH); fg = "#ffffff";
    }
  }
  const maxW = CW - P * 2;
  const drawLines = (r, x, yy, color, align = "left") => {
    ctx.fillStyle = color; ctx.textAlign = align;
    for (const l of r.ls) { yy += r.lh; ctx.fillText(l, align === "center" ? CW / 2 : x, yy - r.lh * 0.22); }
    ctx.textAlign = "left"; return yy;
  };
  if (s.layout === "titel") {
    const r = fit(ctx, s.title, maxW, 560, 120, 56, 800, font, 1.12);
    y = CH * 0.42 - r.ls.length * r.lh / 2; ctx.fillStyle = th.accent; ctx.fillRect(P, y - 50, 120, 12);
    y = drawLines(r, P, y, fg);
    if (s.body) { const b = fit(ctx, s.body, maxW, 260, 48, 30, 500, font, 1.35); y = drawLines(b, P, y + 30, fg); }
    if (n > 1) { ctx.font = `700 36px "${font}", Arial`; const t = "Wischen  →", w = ctx.measureText(t).width + 64; ctx.fillStyle = th.accent; rr(ctx, CW - P - w, CH - P - 100, w, 76, 38); ctx.fill(); ctx.fillStyle = th.bg; ctx.fillText(t, CW - P - w + 32, CH - P - 50); }
  } else if (s.layout === "liste") {
    const t = fit(ctx, s.title, maxW, 280, 80, 44, 800, font, 1.15); y = drawLines(t, P, y, fg) + 40;
    const items = String(s.body || "").split("\n").map(x => x.replace(/^\s*[-•\d.)]+\s*/, "").trim()).filter(Boolean);
    const avail = CH - y - P - 90, per = items.length ? avail / items.length : avail;
    items.forEach((it, k) => {
      const r = fit(ctx, it, maxW - 110, per - 20, 60, 28, 600, font, 1.25);
      ctx.fillStyle = th.accent; ctx.beginPath(); ctx.arc(P + 34, y + 38, 34, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = th.bg; ctx.font = `800 36px "${font}", Arial`; ctx.textAlign = "center"; ctx.fillText(String(k + 1), P + 34, y + 51); ctx.textAlign = "left";
      ctx.font = `600 ${r.size}px "${font}", "Helvetica Neue", Arial, sans-serif`;
      const end = drawLines(r, P + 100, y - 4, fg); y = Math.max(end, y + 76) + 24;
    });
  } else if (s.layout === "zitat") {
    ctx.fillStyle = th.accent; ctx.font = `800 260px Georgia, serif`; ctx.fillText("“", P - 10, P + 220);
    const r = fit(ctx, s.body || s.title, maxW, 640, 84, 40, 600, font, 1.25, "italic ");
    y = CH * 0.5 - r.ls.length * r.lh / 2; y = drawLines(r, P, y, fg);
    if (s.body && s.title) { ctx.font = `700 40px "${font}", Arial`; ctx.fillStyle = th.accent; ctx.fillText("– " + s.title, P, y + 70); }
  } else if (s.layout === "cta") {
    const r = fit(ctx, s.title, maxW, 420, 104, 52, 800, font, 1.12);
    y = CH * 0.4 - r.ls.length * r.lh / 2; y = drawLines(r, P, y, fg, "center");
    if (s.body) { const b = fit(ctx, s.body, maxW, 220, 46, 30, 500, font, 1.35); y = drawLines(b, P, y + 30, fg, "center"); }
    if (c.handle) { ctx.font = `700 46px "${font}", Arial`; const w = ctx.measureText(c.handle).width + 90; ctx.fillStyle = th.accent; rr(ctx, CW / 2 - w / 2, y + 60, w, 96, 48); ctx.fill(); ctx.fillStyle = th.bg; ctx.textAlign = "center"; ctx.fillText(c.handle, CW / 2, y + 124); ctx.textAlign = "left"; }
  } else { // text & foto
    const top = s.layout === "foto" ? CH * 0.5 : y;
    const t = fit(ctx, s.title, maxW, s.layout === "foto" ? 300 : 320, 84, 44, 800, font, 1.15);
    y = drawLines(t, P, top, fg);
    if (s.body) { const b = fit(ctx, s.body, maxW, CH - y - P - 120, 50, 28, 500, font, 1.4); drawLines(b, P, y + 30, fg); }
  }
  // Fußzeile
  ctx.font = `600 32px "${font}", Arial`; ctx.fillStyle = fg; ctx.globalAlpha = 0.75;
  if (c.handle && s.layout !== "cta") ctx.fillText(c.handle, P, CH - P + 30);
  if (c.numbers !== false && n > 1) { ctx.textAlign = "right"; ctx.fillText(`${i + 1}/${n}`, CW - P, CH - P + 30); ctx.textAlign = "left"; }
  ctx.globalAlpha = 1;
}

// ------------------------------------------------------------ Karussell-Liste & Editor
const cars = async () => (await h.kvGet("carousels")) || [];
async function saveCar() { const list = (await cars()).filter(x => x.id !== car.id); list.push(car); await h.kvPut("carousels", list); }
let saveT = null; const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(saveCar, 500); };

export async function openCarousels() {
  h.show("carousel"); $("carEditor").classList.add("hidden"); $("carHome").classList.remove("hidden");
  const list = (await cars()).sort((a, b) => b.created - a.created), box = $("carList");
  box.innerHTML = list.length ? "" : `<p class="hint">Noch keine Karussells.</p>`;
  for (const c of list) {
    const d = document.createElement("div"); d.className = "proj";
    d.innerHTML = `<div><b></b><small>${c.slides.length} Folien</small></div><div><button class="x">✕</button></div>`;
    d.querySelector("b").textContent = c.name; d.onclick = () => openCar(c.id);
    d.querySelector(".x").onclick = async (e) => {
      e.stopPropagation(); const x = e.currentTarget;
      if (!x.dataset.sure) { x.dataset.sure = 1; x.textContent = "Wirklich löschen?"; setTimeout(() => { x.textContent = "✕"; delete x.dataset.sure; }, 3000); return; }
      for (const s of c.slides) if (s.img) await h.delBlob(s.img);
      await h.kvPut("carousels", (await cars()).filter(y => y.id !== c.id)); openCarousels();
    };
    box.appendChild(d);
  }
}
export async function newCarousel(fromSlides, name) {
  const st = h.settings();
  car = { id: uid(), name: name || "Karussell", created: Date.now(), handle: st.handle || "", numbers: true,
          theme: { ...THEMES[0], font: st.font || "Montserrat" },
          slides: fromSlides || [{ layout: "titel", title: "Dein Titel", body: "" }, { layout: "text", title: "Punkt 1", body: "" }, { layout: "cta", title: "Speicher dir das!", body: "Und folge mir für mehr." }] };
  await saveCar(); openCar(car.id);
}
async function openCar(id) {
  car = (await cars()).find(c => c.id === id); if (!car) return; cur = 0;
  h.show("carousel"); $("carHome").classList.add("hidden"); $("carEditor").classList.remove("hidden");
  $("carName").value = car.name; $("carHandle").value = car.handle || ""; $("carNumbers").checked = car.numbers !== false;
  const fs = $("carFont"); fs.innerHTML = h.fonts().map(f => `<option>${esc(f)}</option>`).join(""); fs.value = car.theme.font || "Montserrat";
  $("carThemes").innerHTML = "";
  for (const t of THEMES) { const b = document.createElement("button"); b.className = "chip"; b.textContent = t.name; b.onclick = () => { Object.assign(car.theme, { bg: t.bg, fg: t.fg, accent: t.accent }); fillThemeColors(); redraw(); saveSoon(); }; $("carThemes").appendChild(b); }
  fillThemeColors(); showSlide();
}
function fillThemeColors() { $("carBg").value = car.theme.bg; $("carFg").value = car.theme.fg; $("carAccent").value = car.theme.accent; }
function warn() {
  const f = h.findTaboo($("slTitle").value + " " + $("slBody").value), el = $("slWarn");
  el.classList.toggle("hidden", !f.length); el.textContent = "⚠ Passt nicht zu deiner Marke: " + f.join(", ");
}
function showSlide() {
  const s = car.slides[cur];
  $("slLayout").innerHTML = LAYOUTS.map(l => `<option value="${l.id}">${l.name}</option>`).join(""); $("slLayout").value = s.layout;
  $("slTitle").value = s.title || ""; $("slBody").value = s.body || "";
  $("slImgRow").classList.toggle("hidden", s.layout !== "foto");
  $("slBodyHint").textContent = s.layout === "liste" ? "Ein Punkt pro Zeile." : s.layout === "zitat" ? "Das Zitat. Oben (Titel) steht, von wem es ist." : "";
  $("slPos").textContent = `Folie ${cur + 1} von ${car.slides.length}`; warn();
  redraw(); thumbs();
}
async function redraw() { await document.fonts.load(`800 40px "${car.theme.font}"`).catch(() => {}); await drawSlide($("carCanvas").getContext("2d"), car, cur); }
async function thumbs() {
  const box = $("carThumbs"); box.innerHTML = "";
  for (let i = 0; i < car.slides.length; i++) {
    const c = document.createElement("canvas"); c.width = CW; c.height = CH; c.className = i === cur ? "active" : "";
    c.onclick = () => { cur = i; showSlide(); }; box.appendChild(c); drawSlide(c.getContext("2d"), car, i);
  }
}
const sl = () => car.slides[cur];
let thumbT = null;
function changed() { redraw(); saveSoon(); clearTimeout(thumbT); thumbT = setTimeout(thumbs, 600); }
function bindCarousel() {
  $("carName").oninput = (e) => { car.name = e.target.value || "Karussell"; saveSoon(); };
  $("carHandle").oninput = (e) => { car.handle = e.target.value; changed(); };
  $("carNumbers").onchange = (e) => { car.numbers = e.target.checked; changed(); };
  $("carFont").onchange = (e) => { car.theme.font = e.target.value; changed(); };
  for (const [id, k] of [["carBg", "bg"], ["carFg", "fg"], ["carAccent", "accent"]]) $(id).oninput = (e) => { car.theme[k] = e.target.value; changed(); };
  $("slLayout").onchange = (e) => { sl().layout = e.target.value; showSlide(); saveSoon(); };
  $("slTitle").oninput = (e) => { sl().title = e.target.value; changed(); warn(); };
  $("slBody").oninput = (e) => { sl().body = e.target.value; changed(); warn(); };
  $("slImg").onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    const key = "carimg:" + uid(); await h.putBlob(key, f); if (sl().img) await h.delBlob(sl().img); sl().img = key; changed();
  };
}
function slideOp(op) {
  const s = car.slides;
  if (op === "add") { s.splice(cur + 1, 0, { layout: "text", title: "", body: "" }); cur++; }
  if (op === "dup") { s.splice(cur + 1, 0, JSON.parse(JSON.stringify(s[cur]))); cur++; }
  if (op === "del") { if (s.length <= 1) return; s.splice(cur, 1); cur = Math.min(cur, s.length - 1); }
  if (op === "left" && cur > 0) { [s[cur - 1], s[cur]] = [s[cur], s[cur - 1]]; cur--; }
  if (op === "right" && cur < s.length - 1) { [s[cur + 1], s[cur]] = [s[cur], s[cur + 1]]; cur++; }
  if (op === "prev" && cur > 0) cur--;
  if (op === "next" && cur < s.length - 1) cur++;
  showSlide(); saveSoon();
}
async function carFiles(cc) {
  await document.fonts.load(`800 40px "${cc.theme.font}"`).catch(() => {});
  const files = [];
  for (let i = 0; i < cc.slides.length; i++) {
    const c = document.createElement("canvas"); c.width = CW; c.height = CH; await drawSlide(c.getContext("2d"), cc, i);
    const b = await new Promise(r => c.toBlob(r, "image/jpeg", 0.93));
    files.push(new File([b], `${cc.name}-${String(i + 1).padStart(2, "0")}.jpg`, { type: "image/jpeg" }));
  }
  return files;
}
async function exportCarousel() {
  await saveCar();
  const files = await carFiles(car);
  try { if (navigator.canShare && navigator.canShare({ files })) { await navigator.share({ files }); return; } } catch (e) { if (e.name === "AbortError") return; }
  for (const f of files) { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); await new Promise(r => setTimeout(r, 300)); }
  h.toast("Folien werden heruntergeladen.");
}
const SLIDE_SCHEMA = { type: "object", additionalProperties: false, required: ["name", "slides"], properties: {
  name: { type: "string" },
  slides: { type: "array", items: { type: "object", additionalProperties: false, required: ["layout", "title", "body"], properties: {
    layout: { type: "string", enum: ["titel", "text", "liste", "zitat", "cta"] }, title: { type: "string" }, body: { type: "string" } } } } } };
async function aiCarousel(topic) {
  const st = h.settings();
  const r = await h.ask("Erstelle ein Instagram-Karussell auf Deutsch (Du-Form, warm und klar) mit 6 bis 8 Folien.\n" +
    "Folie 1: layout titel, starker Titel (höchstens 8 Wörter), kurzer Untertitel. Mittlere Folien: text oder liste (bei liste: ein Punkt pro Zeile im body, höchstens 4 Punkte), je höchstens 40 Wörter. Optional eine zitat-Folie. Letzte Folie: layout cta mit Handlungsaufforderung (speichern, teilen, folgen).\n" +
    `Über die Marke: ${(st.brand || "keine Angaben") + (st.taboo ? "\nDiese Wörter NIEMALS verwenden: " + st.taboo.split("\n").filter(Boolean).join(", ") : "")}\n\nThema oder Inhalt:\n<inhalt>\n${topic}\n</inhalt>\nGib auch einen kurzen Namen für das Karussell an.`, SLIDE_SCHEMA);
  await newCarousel(r.slides, r.name);
}
async function aiCarouselClick() {
  const t = $("carTopic").value.trim(); if (!t) { h.toast("Schreib zuerst ein Thema in das Feld."); return; }
  const b = $("carAiBtn"); b.disabled = true; b.textContent = "Claude schreibt …";
  try { await aiCarousel(t); } catch (e) { h.toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Mit Claude erstellen";
}
export async function carouselFromReel(name, transcript) {
  if (!h.settings().hasApiKey) {
    const parts = transcript.split(/(?<=[.!?])\s+/).filter(Boolean);
    const slides = [{ layout: "titel", title: name, body: "" }, ...parts.slice(0, 6).map(p => ({ layout: "text", title: "", body: p })), { layout: "cta", title: "Speicher dir das!", body: "Und folge mir für mehr." }];
    await newCarousel(slides, name); h.toast("Karussell aus dem Gesagten angelegt. Mit Claude-Schlüssel wird es schöner formuliert.", 6000); return;
  }
  h.toast("Claude macht aus deinem Reel ein Karussell …", 6000);
  await aiCarousel(`Mach aus diesem Reel-Text ein Karussell:\n${transcript}`);
}

// ------------------------------------------------------------ Planer
let shareFiles = null;
async function prepareShare(ref) {
  shareFiles = null; const b = $("peShare");
  if (!ref) { b.classList.add("hidden"); return; }
  b.classList.remove("hidden"); b.disabled = true; b.textContent = "Wird vorbereitet …";
  try {
    if (ref.startsWith("car:")) { const cc = (await cars()).find(x => x.id === ref.slice(4)); if (cc) shareFiles = await carFiles(cc); }
    else {
      const blob = await h.getBlob(ref + ":reel");
      if (blob) shareFiles = [new File([blob], "reel." + (blob.type.includes("webm") ? "webm" : "mp4"), { type: blob.type })];
    }
  } catch {}
  b.disabled = !shareFiles; b.textContent = shareFiles ? "📲 An Instagram geben" : "Reel zuerst erstellen (5 · Fertig)";
}
async function shareToInstagram() {
  if (!shareFiles) return;
  const cap = $("peNote").value || "";
  if (cap && navigator.clipboard) navigator.clipboard.writeText(cap).catch(() => {});
  try {
    if (navigator.canShare && navigator.canShare({ files: shareFiles })) await navigator.share({ files: shareFiles });
    else { h.toast("Teilen geht in diesem Browser nicht. Nimm Safari auf dem iPad."); return; }
    $("planHow").classList.remove("hidden");
    h.toast(cap ? "Caption ist kopiert. In Instagram einfach einfügen." : "Geteilt.", 6000);
  } catch (e) { if (e.name !== "AbortError") h.toast("Teilen hat nicht geklappt."); }
}
const KINDS = ["Reel", "Karussell", "Story", "Live", "Post"];
const STATES = ["Idee", "In Arbeit", "Fertig", "Gepostet"];
const plan = async () => (await h.kvGet("plan")) || [];
const savePlan = (list) => h.kvPut("plan", list);
let month = null, editId = null;
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export async function openPlanner(prefill) {
  h.show("plan");
  if (!month) { const d = new Date(); month = new Date(d.getFullYear(), d.getMonth(), 1); }
  await drawMonth();
  if (prefill) editEntry(null, prefill); else $("planForm").classList.add("hidden");
}
async function drawMonth() {
  const list = await plan(), grid = $("planGrid");
  $("planMonth").textContent = month.toLocaleDateString("de-DE", { month: "long", year: "numeric" });
  grid.innerHTML = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map(d => `<div class="dow">${d}</div>`).join("");
  const first = (month.getDay() + 6) % 7, days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate(), today = iso(new Date());
  for (let i = 0; i < first; i++) grid.insertAdjacentHTML("beforeend", `<div class="day empty"></div>`);
  for (let d = 1; d <= days; d++) {
    const date = iso(new Date(month.getFullYear(), month.getMonth(), d));
    const cell = document.createElement("div"); cell.className = "day" + (date === today ? " today" : "");
    cell.innerHTML = `<span class="num">${d}</span>`;
    for (const e of list.filter(x => x.date === date).sort((a, b) => (a.time || "").localeCompare(b.time || ""))) {
      const t = document.createElement("div"); t.className = "pe st-" + STATES.indexOf(e.status);
      t.textContent = (e.time ? e.time + " " : "") + (e.title || e.kind);
      t.onclick = (ev) => { ev.stopPropagation(); editEntry(e.id); }; cell.appendChild(t);
    }
    cell.onclick = () => editEntry(null, { date });
    grid.appendChild(cell);
  }
  // Ideen ohne Datum + Übersicht
  const ideas = list.filter(x => !x.date), ib = $("planIdeas"); ib.innerHTML = ideas.length ? "" : `<p class="hint">Keine offenen Ideen.</p>`;
  for (const e of ideas) { const d = document.createElement("div"); d.className = "item"; d.innerHTML = `<b></b><span class="tag">${esc(e.kind)}</span>`; d.querySelector("b").textContent = e.title || "(ohne Titel)"; d.onclick = () => editEntry(e.id); ib.appendChild(d); }
  const now = new Date(), wk = new Date(now); wk.setDate(now.getDate() + 7);
  const next = list.filter(x => x.date && x.date >= iso(now) && x.date <= iso(wk));
  $("planStats").textContent = `Nächste 7 Tage: ${next.length} geplant · ${next.filter(x => x.status === "Fertig").length} fertig · ${list.filter(x => x.status === "Gepostet").length} insgesamt gepostet`;
}
async function editEntry(id, pre) {
  const list = await plan(); const e = id ? list.find(x => x.id === id) : { id: null, date: "", time: "18:00", title: "", kind: "Reel", status: "Idee", note: "", ref: "", ...(pre || {}) };
  editId = e.id; $("planForm").classList.remove("hidden");
  $("peDate").value = e.date || ""; $("peTime").value = e.time || ""; $("peTitle").value = e.title || "";
  $("peKind").innerHTML = KINDS.map(k => `<option>${k}</option>`).join(""); $("peKind").value = e.kind;
  $("peStatus").innerHTML = STATES.map(k => `<option>${k}</option>`).join(""); $("peStatus").value = e.status;
  $("peNote").value = e.note || ""; $("peRef").value = e.ref || "";
  $("peOpen").classList.toggle("hidden", !e.ref); $("peDel").classList.toggle("hidden", !id);
  prepareShare(e.ref);
  $("planForm").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
async function saveEntry() {
  const list = await plan();
  const e = { id: editId || uid(), date: $("peDate").value, time: $("peTime").value, title: $("peTitle").value.trim(), kind: $("peKind").value, status: $("peStatus").value, note: $("peNote").value, ref: $("peRef").value };
  const i = list.findIndex(x => x.id === e.id); if (i >= 0) list[i] = e; else list.push(e);
  await savePlan(list); editId = e.id; if (e.date) { const d = new Date(e.date); month = new Date(d.getFullYear(), d.getMonth(), 1); }
  await drawMonth(); $("planForm").classList.add("hidden"); h.toast("Im Planer gespeichert.");
}
async function fillWeek() {
  const { WEEK } = await import("./profil.js");
  const list = await plan(); let added = 0;
  for (let k = 0; k < 7; k++) {
    const d = new Date(); d.setDate(d.getDate() + k); const date = iso(d);
    const r = WEEK.find(x => x.day === d.getDay()); if (!r) continue;
    if (list.some(e => e.date === date && e.title === r.title)) continue;
    list.push({ id: uid(), date, time: "18:00", title: r.title, kind: r.kind, status: "Idee", note: "", ref: "" }); added++;
  }
  await savePlan(list); drawMonth(); h.toast(added ? `${added} Termine für die nächsten 7 Tage eingetragen. Stories täglich 18–20 Uhr nicht vergessen.` : "Die nächsten 7 Tage sind schon eingetragen.", 6000);
}
async function delEntry() { if (!editId) return; await savePlan((await plan()).filter(x => x.id !== editId)); $("planForm").classList.add("hidden"); drawMonth(); }
function icsFor(entries) {
  const pad = (s) => s.replace(/[,;\\]/g, m => "\\" + m).replace(/\n/g, "\\n");
  const ev = entries.filter(e => e.date).map(e => {
    const dt = e.date.replace(/-/g, "") + "T" + (e.time || "09:00").replace(":", "") + "00";
    return ["BEGIN:VEVENT", `UID:${e.id}@osea-cutter`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`, `DTSTART:${dt}`, "DURATION:PT30M",
      `SUMMARY:${pad(e.kind + ": " + (e.title || ""))}`, `DESCRIPTION:${pad(e.note || "")}`, "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Posten", "END:VALARM", "END:VEVENT"].join("\r\n");
  });
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Osea Cutter//DE", ...ev, "END:VCALENDAR"].join("\r\n");
}
async function icsDownload(all) {
  const list = await plan(); const entries = all ? list.filter(e => e.date && e.status !== "Gepostet" && e.date >= iso(new Date())) : list.filter(e => e.id === editId);
  if (!entries.length) { h.toast(all ? "Keine kommenden Termine." : "Speichere den Eintrag zuerst mit Datum."); return; }
  const f = new File([icsFor(entries)], all ? "osea-planer.ics" : "post.ics", { type: "text/calendar" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
}
async function aiIdeas() {
  if (!h.settings().hasApiKey) {
    const t = $("planTopic").value.trim();
    if (!t) { h.toast("Schreib ein Thema in das Feld daneben, z. B. Selbstwert."); return; }
    const list = await plan(), kinds = ["Reel", "Karussell", "Reel", "Story"];
    h.hookIdeas(t, 8).forEach((title, i) => list.push({ id: uid(), date: "", time: "", title, kind: kinds[i % 4], status: "Idee", note: "", ref: "" }));
    await savePlan(list); drawMonth(); h.toast("8 Ideen im Ideen-Speicher."); return;
  }
  const b = $("planAiBtn"); b.disabled = true; b.textContent = "Claude denkt nach …";
  try {
    const st = h.settings();
    const r = await h.ask("Schlage 10 Content-Ideen für Instagram auf Deutsch vor, passend zur Marke. Mische Formate (Reel, Karussell, Story). Jede Idee: kurzer Titel (höchstens 10 Wörter) und ein Satz, worum es geht.\n" +
      `Über die Marke: ${(st.brand || "keine Angaben") + (st.taboo ? "\nDiese Wörter NIEMALS verwenden: " + st.taboo.split("\n").filter(Boolean).join(", ") : "")}\n` + ($("planTopic").value.trim() ? `Schwerpunkt: ${$("planTopic").value.trim()}\n` : ""),
      { type: "object", additionalProperties: false, required: ["ideas"], properties: { ideas: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "kind", "note"], properties: { title: { type: "string" }, kind: { type: "string", enum: ["Reel", "Karussell", "Story"] }, note: { type: "string" } } } } } });
    const list = await plan(); for (const i of r.ideas) list.push({ id: uid(), date: "", time: "", title: i.title, kind: i.kind, status: "Idee", note: i.note, ref: "" });
    await savePlan(list); drawMonth(); h.toast(`${r.ideas.length} Ideen im Ideen-Speicher.`);
  } catch (e) { h.toast(e.message, 7000); }
  b.disabled = false; b.textContent = "✨ Ideen von Claude";
}
function bindPlanner() {
  $("planPrev").onclick = () => { month = new Date(month.getFullYear(), month.getMonth() - 1, 1); drawMonth(); };
  $("planNext").onclick = () => { month = new Date(month.getFullYear(), month.getMonth() + 1, 1); drawMonth(); };
  $("peOpen").onclick = async () => { const ref = $("peRef").value; if (ref.startsWith("car:")) openCar(ref.slice(4)); else if (ref.startsWith("tr:")) window.App.openTr(ref.slice(3)); else if (ref) h.openProject(ref); };
}

export function initStudio(helpers) {
  h = helpers; bindCarousel(); bindPlanner();
  Object.assign(window.App, {
    openCarousels, newCarousel: () => newCarousel(), slideOp, exportCarousel, aiCarouselClick,
    openPlanner: () => openPlanner(), fillWeek, shareToInstagram, saveEntry, delEntry, icsDownload, aiIdeas, newIdea: () => editEntry(null, { date: "" }),
    planCarousel: () => { saveCar(); openPlanner({ title: car.name, kind: "Karussell", ref: "car:" + car.id, status: "Fertig", date: iso(new Date()) }); },
  });
}
