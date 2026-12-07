// Teil 2: Licht & Farbe, eingefügtes Material (B-Roll, Bilder, Sticker, Emojis, GIFs), Serien-Abzeichen,
// eingebaute Geräusche und Hintergrundmusik. Wird von Vorschau UND Export benutzt.
import { W, H } from "./overlay.js";

// ------------------------------------------------------------ Licht & Farbe
export const FILTERS = [
  { id: "original", name: "Original", v: { contrast: 1, saturation: 1, warmth: 0, sepia: 0 } },
  { id: "warm", name: "Warm", v: { contrast: 1.02, saturation: 1.08, warmth: 0.35, sepia: 0 } },
  { id: "kuehl", name: "Kühl", v: { contrast: 1.02, saturation: 0.95, warmth: -0.35, sepia: 0 } },
  { id: "weich", name: "Weich", v: { contrast: 0.9, saturation: 0.92, warmth: 0.1, sepia: 0 } },
  { id: "klar", name: "Klar", v: { contrast: 1.15, saturation: 1.12, warmth: 0, sepia: 0 } },
  { id: "film", name: "Film", v: { contrast: 1.08, saturation: 0.82, warmth: 0.2, sepia: 0.08 } },
  { id: "vintage", name: "Vintage", v: { contrast: 0.95, saturation: 0.85, warmth: 0.15, sepia: 0.3 } },
  { id: "sw", name: "Schwarz-Weiß", v: { contrast: 1.1, saturation: 0, warmth: 0, sepia: 0 } },
];

export function filterCss(st) {
  const b = 1 + (+st.brightness || 0) * 1.6, c = st.contrast ?? 1, s = st.saturation ?? 1, sep = st.sepia || 0;
  return `brightness(${b.toFixed(3)}) contrast(${(+c).toFixed(3)}) saturate(${(+s).toFixed(3)}) sepia(${(+sep).toFixed(3)})`;
}
export function tintColor(st) {
  const w = +st.warmth || 0; if (Math.abs(w) < 0.01) return null;
  return w > 0 ? `rgba(255,150,60,${(w * 0.55).toFixed(3)})` : `rgba(60,140,255,${(-w * 0.55).toFixed(3)})`;
}

let canFilter = null;
export function canvasFilterOK() {
  if (canFilter !== null) return canFilter;
  try {
    const c = document.createElement("canvas"); c.width = c.height = 2; const x = c.getContext("2d");
    if (!("filter" in x)) return (canFilter = false);
    x.filter = "grayscale(1)"; x.fillStyle = "#f00"; x.fillRect(0, 0, 2, 2);
    const d = x.getImageData(0, 0, 1, 1).data; canFilter = Math.abs(d[0] - d[1]) < 12;
  } catch { canFilter = false; }
  return canFilter;
}

function coverRect(sw, sh, zoom, bw = W, bh = H, bx = 0, by = 0) {
  const s = Math.max(bw / sw, bh / sh) * zoom; const dw = sw * s, dh = sh * s;
  return [bx + (bw - dw) / 2, by + (bh - dh) / 2, dw, dh];
}
const srcSize = (el) => el.videoWidth ? [el.videoWidth, el.videoHeight] : [el.naturalWidth || el.width, el.naturalHeight || el.height];

// Bild/Video füllend zeichnen und Licht & Farbe anwenden
export function drawFiltered(ctx, el, zoom, st, box) {
  const [sw, sh] = srcSize(el); if (!sw || !sh) return;
  const [x, y, w, h] = box ? coverRect(sw, sh, zoom, box[2], box[3], box[0], box[1]) : coverRect(sw, sh, zoom);
  ctx.save();
  if (box) { ctx.beginPath(); ctx.rect(box[0], box[1], box[2], box[3]); ctx.clip(); }
  if (canvasFilterOK()) { ctx.filter = filterCss(st); ctx.drawImage(el, x, y, w, h); ctx.filter = "none"; }
  else {
    ctx.drawImage(el, x, y, w, h);
    const b = +st.brightness || 0;
    if (b > 0) { ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b * 3)})`; ctx.fillRect(0, 0, W, H); }
    if (b < 0) { ctx.globalCompositeOperation = "source-over"; ctx.fillStyle = `rgba(0,0,0,${Math.min(1, -b * 1.6)})`; ctx.fillRect(0, 0, W, H); }
    const s = st.saturation ?? 1;
    if (s < 0.99) { ctx.globalCompositeOperation = "saturation"; ctx.fillStyle = `rgba(128,128,128,${1 - s})`; ctx.fillRect(0, 0, W, H); }
  }
  const tint = tintColor(st);
  if (tint) { ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = tint; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

// Automatisch: Helligkeit/Kontrast aus ein paar Bildern schätzen
export function analyzeLight(frames) { // frames: Array von ImageData
  let sum = 0, n = 0, min = 255, max = 0, rs = 0, bs = 0;
  for (const d of frames) for (let i = 0; i < d.data.length; i += 16) {
    const r = d.data[i], g = d.data[i + 1], b = d.data[i + 2]; const l = 0.299 * r + 0.587 * g + 0.114 * b;
    sum += l; n++; rs += r; bs += b; if (l < min) min = l; if (l > max) max = l;
  }
  const avg = sum / n / 255, range = (max - min) / 255, cast = (rs - bs) / n / 255;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  return {
    brightness: +clamp((0.52 - avg) * 0.45, -0.1, 0.18).toFixed(2),
    contrast: +clamp(1 + (0.85 - range) * 0.35, 0.95, 1.2).toFixed(2),
    saturation: 1.06,
    warmth: +clamp(-cast * 1.2, -0.25, 0.25).toFixed(2),
    sepia: 0,
  };
}

// ------------------------------------------------------------ Eingefügtes Material
// item: { uid, kind: broll|bild|gif|emoji|text, lib, emoji, text, start, dur, x, y (0..1), size (Anteil der Breite), full }
export const isVideoKind = (k) => k === "broll" || k === "gif";
export const activeItems = (items, t) => (items || []).filter(it => t >= it.start && t < it.start + (it.dur || 3));

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Gibt die Umrisse der sichtbaren Elemente zurück (zum Verschieben in der Vorschau)
export function drawItems(ctx, t, items, media, st, selUid) {
  const boxes = [];
  for (const it of activeItems(items, t)) {
    const age = t - it.start, left = it.start + (it.dur || 3) - t;
    const pop = Math.min(1, age / 0.22), fade = Math.min(1, left / 0.15);
    ctx.save(); ctx.globalAlpha = Math.max(0, Math.min(pop * 1.5, fade, 1));
    const cx = (it.x ?? 0.5) * W, cy = (it.y ?? 0.4) * H;
    if (it.kind === "emoji" || it.kind === "text") {
      const sc = 0.6 + 0.4 * easeBack(pop);
      ctx.translate(cx, cy); ctx.scale(sc, sc); if (it.rot) ctx.rotate(it.rot * Math.PI / 180);
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (it.kind === "emoji") {
        const size = (it.size || 0.22) * W;
        ctx.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        ctx.fillText(it.emoji, 0, size * 0.05);
        boxes.push({ uid: it.uid, x: cx - size / 2, y: cy - size / 2, w: size, h: size });
      } else {
        const size = (it.size || 0.08) * W;
        ctx.font = `800 ${size}px "${st.font}", "Helvetica Neue", Arial, sans-serif`;
        const tw = ctx.measureText(it.text).width, pw = tw + size * 1.0, ph = size * 1.55;
        ctx.fillStyle = it.bg || st.accentColor; rr(ctx, -pw / 2, -ph / 2, pw, ph, ph * 0.3); ctx.fill();
        ctx.fillStyle = it.fg || st.boxColor; ctx.fillText(it.text, 0, size * 0.04);
        boxes.push({ uid: it.uid, x: cx - pw / 2, y: cy - ph / 2, w: pw, h: ph });
      }
    } else {
      const el = media.get(it.lib); if (!el) { ctx.restore(); continue; }
      const [sw, sh] = srcSize(el); if (!sw) { ctx.restore(); continue; }
      if (it.full) {
        if (it.kind === "broll") drawFiltered(ctx, el, 1, st); else { const [x, y, w, h] = coverRect(sw, sh, 1); ctx.drawImage(el, x, y, w, h); }
      } else {
        const w = (it.size || 0.45) * W, h = w * sh / sw, x = cx - w / 2, y = cy - h / 2;
        const sc = 0.85 + 0.15 * easeBack(pop); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
        if (it.kind === "bild" && /png|webp|gif/.test(it.mime || "")) ctx.drawImage(el, x, y, w, h);
        else {
          ctx.shadowColor = "rgba(0,0,0,.35)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
          rr(ctx, x, y, w, h, 28); ctx.fillStyle = "#000"; ctx.fill(); ctx.shadowColor = "transparent";
          ctx.save(); rr(ctx, x, y, w, h, 28); ctx.clip(); ctx.drawImage(el, x, y, w, h); ctx.restore();
        }
        boxes.push({ uid: it.uid, x, y, w, h });
      }
    }
    ctx.restore();
    if (selUid && selUid === it.uid) {
      const b = boxes[boxes.length - 1];
      if (b) { ctx.save(); ctx.strokeStyle = "#fff"; ctx.setLineDash([12, 8]); ctx.lineWidth = 4; ctx.strokeRect(b.x - 8, b.y - 8, b.w + 16, b.h + 16); ctx.restore(); }
    }
  }
  return boxes;
}
const easeBack = (p) => { const c = 1.7; p = Math.min(1, p) - 1; return 1 + (c + 1) * p * p * p + c * p * p; };

// Videos der eingefügten Clips mitlaufen lassen
export function syncItemVideos(t, playing, items, media) {
  const want = new Map();
  for (const it of activeItems(items, t)) if (isVideoKind(it.kind)) want.set(it.lib, it);
  for (const [lib, el] of media) {
    if (el.tagName !== "VIDEO") continue;
    const it = want.get(lib);
    if (!it) { if (!el.paused) el.pause(); continue; }
    const d = el.duration || 1;
    let exp = (t - it.start) + (it.in || 0);
    if (it.kind === "gif" || exp > d) exp = exp % d;
    if (playing) { if (el.paused) el.play().catch(() => {}); if (Math.abs(el.currentTime - exp) > 0.3) el.currentTime = exp; }
    else { if (!el.paused) el.pause(); if (Math.abs(el.currentTime - exp) > 0.06 && !el.seeking) el.currentTime = exp; }
  }
}

// Serien-Abzeichen („Teil 2 · Name“)
export function drawBadge(ctx, series, st) {
  if (!series || !series.show || !series.part) return;
  const txt = `Teil ${series.part}` + ((series.name || "").trim() ? ` · ${series.name.trim()}` : "");
  ctx.save(); ctx.font = `700 40px "${st.font}", "Helvetica Neue", Arial, sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
  const w = ctx.measureText(txt).width + 56, x = 60, y = 230;
  ctx.fillStyle = st.boxColor; rr(ctx, x, y, w, 72, 36); ctx.fill();
  ctx.fillStyle = st.textColor; ctx.fillText(txt, x + 28, y + 38);
  ctx.restore();
}

// ------------------------------------------------------------ Geräusche & Musik (selbst erzeugt, frei von Rechten)
export const SFX = [
  { id: "whoosh", name: "Whoosh" }, { id: "pop", name: "Pop" }, { id: "ding", name: "Ding" },
  { id: "klick", name: "Klick" }, { id: "erfolg", name: "Erfolg" }, { id: "bass", name: "Bass" }, { id: "swoosh", name: "Hoch-Swoosh" },
];
export const MUSIC = [
  { id: "ruhig", name: "Ruhige Fläche (eingebaut)" }, { id: "beat", name: "Leichter Beat (eingebaut)" }, { id: "hell", name: "Heller Puls (eingebaut)" },
];

function buf(ctx, sec, fn) {
  const sr = ctx.sampleRate, n = Math.floor(sec * sr), b = ctx.createBuffer(1, n, sr), d = b.getChannelData(0);
  fn(d, sr, n); return b;
}
export function makeSfx(ctx, kind) {
  const TAU = Math.PI * 2;
  switch (kind) {
    case "whoosh": case "swoosh": return buf(ctx, 0.6, (d, sr, n) => {
      let lp = 0, ph = 0;
      for (let i = 0; i < n; i++) {
        const p = i / n, env = Math.sin(Math.PI * p) ** 2;
        const cut = kind === "swoosh" ? 0.02 + 0.35 * p : 0.05 + 0.3 * Math.sin(Math.PI * p);
        lp += cut * ((Math.random() * 2 - 1) - lp);
        ph += TAU * (kind === "swoosh" ? 200 + 900 * p : 0) / sr;
        d[i] = (lp * 1.6 + (kind === "swoosh" ? 0.08 * Math.sin(ph) : 0)) * env * 0.8;
      }
    });
    case "pop": return buf(ctx, 0.14, (d, sr, n) => { let ph = 0; for (let i = 0; i < n; i++) { const p = i / n; ph += TAU * (700 * Math.pow(0.3, p)) / sr; d[i] = Math.sin(ph) * Math.exp(-p * 6) * 0.8; } });
    case "ding": return buf(ctx, 1.3, (d, sr, n) => { for (let i = 0; i < n; i++) { const t = i / sr; d[i] = (Math.sin(TAU * 1318 * t) + 0.35 * Math.sin(TAU * 2636 * t) + 0.15 * Math.sin(TAU * 3954 * t)) * Math.exp(-t * 3.5) * 0.35; } });
    case "klick": return buf(ctx, 0.04, (d, sr, n) => { for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / n * 9) * 0.7; });
    case "erfolg": return buf(ctx, 0.9, (d, sr) => {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, k) => {
        const o = Math.floor(k * 0.09 * sr);
        for (let i = o; i < d.length; i++) { const t = (i - o) / sr; d[i] += Math.sin(TAU * f * t) * Math.exp(-t * 4) * 0.2; }
      });
    });
    case "bass": return buf(ctx, 0.8, (d, sr, n) => { let ph = 0; for (let i = 0; i < n; i++) { const p = i / n; ph += TAU * (110 * Math.pow(0.4, p)) / sr; d[i] = Math.tanh(Math.sin(ph) * 2) * Math.exp(-p * 4) * 0.7; } });
  }
  return buf(ctx, 0.1, () => {});
}

// Eingebaute Hintergrundmusik: 16 Takte, die sich wiederholen
export function makeMusic(ctx, kind) {
  const TAU = Math.PI * 2, bpm = kind === "ruhig" ? 70 : kind === "hell" ? 112 : 92, beat = 60 / bpm;
  const chords = [[261.63, 329.63, 392.0], [196.0, 246.94, 293.66], [220.0, 261.63, 329.63], [174.61, 220.0, 261.63]];
  const bar = beat * 4, len = bar * 8;
  return buf(ctx, len, (d, sr, n) => {
    for (let i = 0; i < n; i++) {
      const t = i / sr, ci = Math.floor(t / (bar * 2)) % 4, ch = chords[ci], tc = t % (bar * 2);
      const env = Math.min(1, tc / 0.6) * Math.min(1, (bar * 2 - tc) / 0.4);
      let v = 0;
      for (const f of ch) v += Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.003 * t);
      v *= kind === "ruhig" ? 0.06 : 0.035;
      v += Math.sin(TAU * ch[0] / 2 * t) * 0.05; // Bass
      if (kind !== "ruhig") {
        const tb = t % beat, bi = Math.floor(t / beat) % 4;
        if (bi === 0 || bi === 2 || kind === "hell") v += Math.sin(TAU * 55 * tb * (1 + 3 * Math.exp(-tb * 30))) * Math.exp(-tb * 9) * 0.35; // Kick
        const th = t % (beat / 2); v += (Math.random() * 2 - 1) * Math.exp(-th * 60) * 0.04; // Hi-Hat
        if (kind === "hell") { const ta = t % (beat / 2), ni = Math.floor(t / (beat / 2)) % 3; v += Math.sin(TAU * ch[ni] * 2 * t) * Math.exp(-ta * 7) * 0.06; }
      }
      d[i] = v;
    }
    const fade = Math.floor(sr * 0.05); for (let i = 0; i < fade; i++) { d[i] *= i / fade; d[n - 1 - i] *= i / fade; }
  });
}

// AudioBuffer -> WAV-Datei (für die Vorschau in einem <audio>-Element)
export function wavBlob(ab) {
  const d = ab.getChannelData(0), sr = ab.sampleRate, out = new DataView(new ArrayBuffer(44 + d.length * 2));
  const s = (o, str) => { for (let i = 0; i < str.length; i++) out.setUint8(o + i, str.charCodeAt(i)); };
  s(0, "RIFF"); out.setUint32(4, 36 + d.length * 2, true); s(8, "WAVE"); s(12, "fmt "); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 2, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true); s(36, "data"); out.setUint32(40, d.length * 2, true);
  for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true);
  return new Blob([out], { type: "audio/wav" });
}

// Wann spricht die Person? (für „Musik leiser beim Sprechen“)
export function speakingAt(words, t) { return words.some(w => t >= w.s - 0.15 && t <= w.e + 0.3); }
