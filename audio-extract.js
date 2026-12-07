// Liest NUR die Tonspur aus einem großen Video (MP4/MOV), ohne die ganze Datei in den Speicher zu laden.
// So klappen auch 10-Minuten-Videos auf dem iPad. Ergebnis: 16 kHz Mono für die Spracherkennung.

async function bytes(blob, a, b) { return new Uint8Array(await blob.slice(a, b).arrayBuffer()); }
const u32 = (d, o) => ((d[o] << 24) >>> 0) + (d[o + 1] << 16) + (d[o + 2] << 8) + d[o + 3];
const type = (d, o) => String.fromCharCode(d[o], d[o + 1], d[o + 2], d[o + 3]);

// Kinder-Boxen in einem Bereich durchgehen
function* boxes(d, start, end) {
  let o = start;
  while (o + 8 <= end) {
    let size = u32(d, o), hdr = 8; const t = type(d, o + 4);
    if (size === 1) { size = u32(d, o + 8) * 2 ** 32 + u32(d, o + 12); hdr = 16; }
    else if (size === 0) size = end - o;
    if (size < 8) return;
    yield { t, s: o + hdr, e: Math.min(end, o + size) };
    o += size;
  }
}
const child = (d, box, t) => { for (const b of boxes(d, box.s, box.e)) if (b.t === t) return b; return null; };
const path = (d, box, ...ts) => { let b = box; for (const t of ts) { b = b && child(d, b, t); } return b; };

async function findMoov(blob) {
  let o = 0;
  while (o + 8 <= blob.size) {
    const h = await bytes(blob, o, o + 16);
    let size = u32(h, 0); const t = type(h, 4);
    if (size === 1) size = u32(h, 8) * 2 ** 32 + u32(h, 12);
    else if (size === 0) size = blob.size - o;
    if (size < 8) break;
    if (t === "moov") { if (size > 200e6) throw new Error("moov zu groß"); return bytes(blob, o, o + size); }
    o += size;
  }
  throw new Error("Keine moov-Box gefunden");
}

function readLen(d, o) { let len = 0, n = 0; while (n < 4) { const b = d[o++]; len = (len << 7) | (b & 0x7f); n++; if (!(b & 0x80)) break; } return [len, o]; }
function parseEsds(d, s) { // gibt AudioSpecificConfig zurück
  let o = s + 4;
  while (o < d.length - 2) {
    const tag = d[o]; let len; [len, o] = readLen(d, o + 1);
    if (tag === 0x03) { const flags = d[o + 2]; o += 3; if (flags & 0x80) o += 2; if (flags & 0x40) o += 1 + d[o]; if (flags & 0x20) o += 2; continue; }
    if (tag === 0x04) { o += 13; continue; }
    if (tag === 0x05) return d.subarray(o, o + len);
    o += len;
  }
  return null;
}

export async function extractAac(blob) {
  const d = await findMoov(blob);
  const moov = { s: 8, e: d.length };
  for (const trak of boxes(d, moov.s, moov.e)) {
    if (trak.t !== "trak") continue;
    const mdia = child(d, trak, "mdia"); const hdlr = mdia && child(d, mdia, "hdlr");
    if (!hdlr || type(d, hdlr.s + 8) !== "soun") continue;
    const stbl = path(d, mdia, "minf", "stbl"); if (!stbl) continue;
    const stsd = child(d, stbl, "stsd"); const entry = [...boxes(d, stsd.s + 8, stsd.e)][0];
    if (!entry || entry.t !== "mp4a") throw new Error("Ton ist kein AAC (" + (entry && entry.t) + ")");
    // esds irgendwo in der Beschreibung suchen (bei .mov steckt sie in einer „wave“-Box)
    let asc = null;
    for (let o = entry.s; o < entry.e - 4; o++) if (d[o] === 0x65 && type(d, o) === "esds") { asc = parseEsds(d, o + 4); break; }
    if (!asc || asc.length < 2) throw new Error("Keine AAC-Beschreibung");
    let aot = asc[0] >> 3, fi = ((asc[0] & 7) << 1) | (asc[1] >> 7), ch = (asc[1] >> 3) & 15;
    if (aot === 31 || fi === 15) throw new Error("Ungewöhnliches AAC-Format");
    if (aot === 5 || aot === 29) aot = 2; // HE-AAC: Kern ist AAC-LC
    if (!ch) ch = 2;
    const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
    // Tabellen
    const stsz = child(d, stbl, "stsz"), stsc = child(d, stbl, "stsc"), stco = child(d, stbl, "stco") || child(d, stbl, "co64");
    const fixed = u32(d, stsz.s + 4), count = u32(d, stsz.s + 8);
    const sizes = new Uint32Array(count); for (let i = 0; i < count; i++) sizes[i] = fixed || u32(d, stsz.s + 12 + i * 4);
    const nCh = u32(d, stco.s + 4), offs = new Array(nCh), is64 = stco.t === "co64";
    for (let i = 0; i < nCh; i++) offs[i] = is64 ? u32(d, stco.s + 8 + i * 8) * 2 ** 32 + u32(d, stco.s + 12 + i * 8) : u32(d, stco.s + 8 + i * 4);
    const nSc = u32(d, stsc.s + 4), sc = []; for (let i = 0; i < nSc; i++) sc.push([u32(d, stsc.s + 8 + i * 12), u32(d, stsc.s + 12 + i * 12)]);
    const chunks = []; let si = 0;
    for (let c = 0; c < nCh && si < count; c++) {
      let per = sc[0][1]; for (const [first, n] of sc) { if (first - 1 <= c) per = n; else break; }
      const n = Math.min(per, count - si); let len = 0; for (let k = 0; k < n; k++) len += sizes[si + k];
      chunks.push({ off: offs[c], si, n, len }); si += n;
    }
    return { chunks, sizes, count, aot, fi, ch, rate: RATES[fi], blob };
  }
  throw new Error("Keine Tonspur gefunden");
}

function adts(t, frame) {
  const len = frame.length + 7, h = new Uint8Array(len);
  h[0] = 0xff; h[1] = 0xf1; h[2] = (((t.aot - 1) & 3) << 6) | (t.fi << 2) | ((t.ch >> 2) & 1);
  h[3] = ((t.ch & 3) << 6) | ((len >> 11) & 3); h[4] = (len >> 3) & 0xff; h[5] = ((len & 7) << 5) | 0x1f; h[6] = 0xfc;
  h.set(frame, 7); return h;
}

// Ganze Tonspur auf 16 kHz Mono bringen, in Stücken (wenig Speicher). onProgress(0..1)
export async function decodeLong(blob, onProgress) {
  const t = await extractAac(blob);
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const frameOut = 1024 * 16000 / t.rate; // Samples pro AAC-Frame bei 16 kHz
  const out = new Float32Array(Math.ceil(t.count * frameOut) + 16000);
  const PIECE = 2400; // ~50 Sekunden pro Stück
  let frames = [], firstFrame = 0, chunkI = 0;
  const flush = async (startFrame) => {
    if (!frames.length) return;
    const total = frames.reduce((s, f) => s + f.length, 0), buf = new Uint8Array(total); let o = 0;
    for (const f of frames) { buf.set(f, o); o += f.length; }
    const n = frames.length; frames = [];
    const ctx = new Ctx(1, 16000, 16000);
    const ab = await ctx.decodeAudioData(buf.buffer);
    const want = Math.round(n * frameOut), pos = Math.round(startFrame * frameOut);
    const c0 = ab.getChannelData(0), c1 = ab.numberOfChannels > 1 ? ab.getChannelData(1) : null;
    // Decoder-Vorlauf (Priming) am Anfang abschneiden, damit die Zeit genau stimmt
    const skip = Math.max(0, ab.length - want);
    for (let i = 0; i < want && pos + i < out.length; i++) { const j = i + skip; if (j >= ab.length) break; out[pos + i] = c1 ? (c0[j] + c1[j]) / 2 : c0[j]; }
  };
  while (chunkI < t.chunks.length) {
    // mehrere Stücke parallel lesen
    const batch = t.chunks.slice(chunkI, chunkI + 24); chunkI += batch.length;
    const datas = await Promise.all(batch.map(c => bytes(blob, c.off, c.off + c.len)));
    batch.forEach((c, k) => {
      let o = 0; for (let i = 0; i < c.n; i++) { const sz = t.sizes[c.si + i]; frames.push(adts(t, datas[k].subarray(o, o + sz))); o += sz; }
    });
    if (frames.length >= PIECE) { const f0 = firstFrame; firstFrame += frames.length; await flush(f0); }
    onProgress && onProgress(chunkI / t.chunks.length);
  }
  await flush(firstFrame);
  return out.subarray(0, Math.round(t.count * frameOut));
}
