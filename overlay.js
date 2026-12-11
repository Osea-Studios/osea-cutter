// Zeichnet Untertitel und Hook auf ein 1080x1920-Canvas. Wird für die Vorschau UND den Export benutzt,
// damit das fertige Reel genau so aussieht wie die Vorschau.
export const W = 1080, H = 1920;

export function remapWords(words, segments) {
  const out = []; const starts = []; let off = 0;
  for (const [a, b] of segments) { starts.push(off); off += b - a; }
  for (const w of words) {
    if (w.cut || w.deleted) continue;
    const mid = (w.s + w.e) / 2;
    for (let i = 0; i < segments.length; i++) {
      const [a, b] = segments[i];
      if (a <= mid && mid <= b) {
        const s = starts[i] + Math.max(0, w.s - a), e = starts[i] + Math.min(b - a, w.e - a);
        out.push({ t: w.t, s, e: Math.max(e, s + 0.05), i: words.indexOf(w), seg: i, hi: !!w.hi, zoom: !!w.zoom });
        break;
      }
    }
  }
  return { words: out, total: off };
}

export function chunkWords(words, per) {
  const out = []; let cur = [];
  for (const w of words) {
    if (cur.length && (cur.length >= per || w.s - cur[cur.length - 1].e > 0.6)) { out.push(cur); cur = []; }
    cur.push(w);
    if (/[.!?]$/.test(w.t)) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  // Ende jeder Zeile festlegen
  out.forEach((ch, i) => {
    const last = ch[ch.length - 1].e, nxt = out[i + 1] ? out[i + 1][0].s : 1e9;
    ch.end = nxt - last < 1.0 ? Math.min(nxt, last + 0.35) : last + 0.2;
  });
  return out;
}

function hexA(hex, a = 1) {
  const n = parseInt((hex || "#000000").slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function wrap(ctx, items, maxW) { // items: [{text, w}] -> Zeilen
  const space = ctx.measureText(" ").width; const lines = []; let cur = [], width = 0;
  for (const it of items) {
    const add = (cur.length ? space : 0) + it.w;
    if (cur.length && width + add > maxW) { lines.push({ items: cur, width }); cur = []; width = 0; }
    width += (cur.length ? space : 0) + it.w; cur.push(it);
  }
  if (cur.length) lines.push({ items: cur, width });
  return { lines, space };
}

// chunks = Ergebnis von chunkWords (vorberechnet), t = Zeit im fertigen Reel
export function drawOverlay(ctx, t, chunks, look, style, hook, keep) {
  if (!keep) ctx.clearRect(0, 0, W, H);
  const scale = +style.sizeScale || 1;
  ctx.textBaseline = "middle"; ctx.textAlign = "left"; ctx.lineJoin = "round";

  // ---- Untertitel
  if (style.subtitles !== false && chunks) {
    const ch = chunks.find(c => t >= c[0].s - 0.02 && t < c.end);
    if (ch) {
      const size = look.fontSize * scale;
      const weight = look.bold === false ? 500 : 800;
      ctx.font = `${look.italic ? "italic " : ""}${weight} ${size}px "${style.font}", "Helvetica Neue", Arial, sans-serif`;
      if ("letterSpacing" in ctx) ctx.letterSpacing = (look.spacing || 0) * scale + "px";
      const fg = look.invert ? style.boxColor : style.textColor, bg = look.invert ? style.textColor : style.boxColor;
      let active = -1;
      if (look.highlight) for (let i = 0; i < ch.length; i++) if (t >= ch[i].s - 0.03 && (i + 1 < ch.length ? t < ch[i + 1].s : true)) active = i;
      const items = ch.map((w, i) => { const text = look.uppercase ? w.t.toUpperCase() : look.lowercase ? w.t.toLowerCase().replace(/[.,!?;:]+$/, "") : w.t; const ow = ctx.measureText(text).width; return { text, w: w.hi ? ow * 1.14 : ow, ow, i, hi: w.hi }; });
      const { lines, space } = wrap(ctx, items, W - 180);
      const pad = look.box ? (look.boxPadding || 14) : 0;
      const lh = size * 1.22 + pad * 2 * (look.box ? 0.55 : 0);
      const cy = H * (+style.position || 68) / 100;
      let y = cy - (lines.length - 1) * lh / 2;
      for (const ln of lines) {
        let x = W / 2 - ln.width / 2;
        if (look.box) {
          ctx.fillStyle = hexA(bg, look.boxAlpha ? 1 - look.boxAlpha / 255 : 1);
          ctx.fillRect(x - pad * 1.3, y - size * 0.62 - pad * 0.5, ln.width + pad * 2.6, size * 1.24 + pad);
        }
        for (const it of ln.items) {
          const isA = it.i === active;
          ctx.save();
          if (it.hi) { ctx.translate(x + it.w / 2, y); ctx.scale(1.14, 1.14); ctx.translate(-(x + it.ow / 2), -y); }
          if (isA && look.pop) { const cx = x + it.w / 2; ctx.translate(cx, y); ctx.scale(1.12, 1.12); ctx.translate(-cx, -y); }
          if (!look.box && look.outline && !(isA && look.wordBox)) {
            ctx.lineWidth = look.outline * 2 * scale; ctx.strokeStyle = "rgba(0,0,0,0.92)";
            ctx.strokeText(it.text, x, y);
          }
          if (!look.box && look.shadow) { ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowOffsetY = look.shadow * 2; ctx.shadowBlur = 6; }
          if (isA && look.wordBox) {
            ctx.save(); ctx.shadowColor = "transparent";
            ctx.fillStyle = style.accentColor; const px = size * 0.18;
            roundRect(ctx, x - px, y - size * 0.6, it.w + px * 2, size * 1.2, size * 0.18); ctx.fill(); ctx.restore();
            ctx.fillStyle = style.boxColor;
          } else ctx.fillStyle = (isA && !look.wordBox) || it.hi ? style.accentColor : fg;
          ctx.fillText(it.text, x, y);
          ctx.restore();
          x += it.w + space;
        }
        y += lh;
      }
    }
  }

  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
  // ---- Hook
  const ht = (hook && hook.text || "").trim();
  const dur = hook ? +hook.duration : 0;
  if (ht && (dur === 0 || t < dur)) {
    const size = (look.hookSize || 78) * scale;
    ctx.font = `800 ${size}px "${style.hookFont || style.font}", "Helvetica Neue", Arial, sans-serif`;
    const lines = [];
    for (const para of (hook.uppercase ? ht.toUpperCase() : ht).split("\n")) {
      const items = para.split(/\s+/).filter(Boolean).map(text => ({ text, w: ctx.measureText(text).width }));
      lines.push(...wrap(ctx, items, W - 200).lines);
    }
    const pad = 22, lh = size * 1.18 + pad * 0.9;
    let y = H * (hook.position ?? 14) / 100 + size * 0.6 + pad;
    const { space } = wrap(ctx, [], 1);
    for (const ln of lines) {
      const x0 = W / 2 - ln.width / 2;
      ctx.fillStyle = style.hookBg; ctx.fillRect(x0 - pad * 1.4, y - size * 0.62 - pad * 0.45, ln.width + pad * 2.8, size * 1.24 + pad * 0.9);
      ctx.fillStyle = style.hookText; let x = x0;
      for (const it of ln.items) { ctx.fillText(it.text, x, y); x += it.w + space; }
      y += lh;
    }
  }
}

// Bild in 9:16 einpassen (füllen), mit Zoom
export function drawVideoCover(ctx, video, zoom = 1) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return;
  const s = Math.max(W / vw, H / vh) * zoom;
  const dw = vw * s, dh = vh * s;
  ctx.drawImage(video, (W - dw) / 2, (H - dh) / 2, dw, dh);
}

export function drawBrightness(ctx, b) {
  b = +b || 0; if (!b) return;
  ctx.save();
  if (b > 0) { ctx.globalCompositeOperation = "soft-light"; ctx.fillStyle = `rgba(255,255,255,${Math.min(1, b * 3)})`; }
  else { ctx.fillStyle = `rgba(0,0,0,${Math.min(1, -b * 1.6)})`; }
  ctx.fillRect(0, 0, W, H); ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// Endtafel: Schlusskarte über dem letzten Bild. p = 0..1 (Einblendung)
export function drawEndCard(ctx, end, style, p = 1) {
  const txt = (end && end.text || "").trim(); if (!txt) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, p * 3);
  ctx.fillStyle = hexA(style.boxColor, 0.82); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = style.textColor; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const size = 84; ctx.font = `800 ${size}px "${style.font}", "Helvetica Neue", Arial, sans-serif`;
  const lines = [];
  for (const para of txt.split("\n")) {
    const items = para.split(/\s+/).filter(Boolean).map(text => ({ text, w: ctx.measureText(text).width }));
    for (const ln of wrap(ctx, items, W - 220).lines) lines.push(ln.items.map(i => i.text).join(" "));
  }
  const sub = (end.sub || "").trim();
  const total = lines.length * size * 1.2 + (sub ? 120 : 0);
  let y = H / 2 - total / 2 + size * 0.6;
  for (const l of lines) { ctx.fillText(l, W / 2, y); y += size * 1.2; }
  if (sub) {
    ctx.font = `600 52px "${style.font}", "Helvetica Neue", Arial, sans-serif`;
    const w = ctx.measureText(sub).width + 80;
    ctx.fillStyle = style.accentColor; roundRect(ctx, W / 2 - w / 2, y + 10, w, 90, 45); ctx.fill();
    ctx.fillStyle = style.boxColor; ctx.fillText(sub, W / 2, y + 56);
  }
  ctx.restore();
}

// Sicherheitszonen: Bereiche, die Instagram mit Knöpfen und Text verdeckt (nur Vorschau)
export function drawSafeZones(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(220,40,60,0.22)"; ctx.strokeStyle = "rgba(255,255,255,0.7)"; ctx.setLineDash([14, 10]); ctx.lineWidth = 3;
  const zones = [[0, 0, W, 210], [0, H - 440, W, 440], [W - 150, 900, 150, H - 900 - 440]];
  for (const [x, y, w, h] of zones) { ctx.fillRect(x, y, w, h); ctx.strokeRect(x + 1, y + 1, w - 2, h - 2); }
  ctx.fillStyle = "rgba(255,255,255,0.9)"; ctx.font = "600 34px Montserrat, Arial"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("hier verdeckt Instagram", W / 2, H - 220); ctx.fillText("hier verdeckt Instagram", W / 2, 105);
  ctx.restore();
}

// Zoom-Sprünge: bei jedem Schnitt abwechselnd etwas näher ran (verdeckt die Schnitte)
export function zoomFor(segIndex, style, t, outWords) {
  let base = +style.zoom || 1; const m = style.jumpZoom || "aus";
  // Ranzoomen an einzelnen Wörtern: ab dem Wort bis zum nächsten Schnitt (höchstens 2,5 s)
  if (outWords && t != null && segIndex >= 0 && outWords.some(w => w.zoom && w.seg === segIndex && t >= w.s - 0.02 && t < w.s + 2.5)) base *= 1.16;
  if (m === "aus" || segIndex < 0) return base;
  const f = m === "stark" ? 1.18 : 1.09;
  return segIndex % 2 === 1 ? base * f : base;
}
