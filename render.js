// Erstellt das fertige Reel direkt im Browser: Video wird Stück für Stück abgespielt, auf ein
// 1080x1920-Canvas gezeichnet (mit Material, Untertiteln, Hook) und mit Ton, Musik und Geräuschen aufgenommen.
import { W, H, drawOverlay, remapWords, chunkWords, drawEndCard, zoomFor } from "./overlay.js";
import { drawFiltered, drawItems, syncItemVideos, drawBadge, speakingAt, isVideoKind } from "./media.js";

export function pickMime() {
  const c = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4",
             "video/webm;codecs=vp9,opus", "video/webm"];
  return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

const once = (el, ev) => new Promise(r => el.addEventListener(ev, r, { once: true }));

// Elemente für eingefügtes Material laden (blobs: Map lib -> {blob, kind})
export async function loadMedia(blobs) {
  const media = new Map(), urls = [];
  for (const [lib, { blob, kind }] of blobs) {
    const url = URL.createObjectURL(blob); urls.push(url);
    if (isVideoKind(kind)) {
      const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.preload = "auto"; v.loop = kind === "gif";
      v.src = url; v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
      document.body.appendChild(v);
      await Promise.race([once(v, "loadeddata"), new Promise(r => setTimeout(r, 4000))]);
      media.set(lib, v);
    } else {
      const im = new Image(); im.src = url; try { await im.decode(); } catch {} media.set(lib, im);
    }
  }
  const dispose = () => { for (const el of media.values()) { if (el.tagName === "VIDEO") { el.pause(); el.remove(); } } urls.forEach(u => URL.revokeObjectURL(u)); };
  return { media, dispose };
}

// audioCtx muss direkt beim Tippen auf „Reel erstellen“ angelegt werden (Vorgabe von Safari)
// audio = { voice, music: AudioBuffer|null, musicVol, musicOffset, duck, sfx: [{t, buffer, vol}] }
export async function renderReel({ blob, segments, words, look, style, hook, end, items, mediaBlobs, series, audio, audioCtx, onProgress, signal }) {
  const { words: outWords, total } = remapWords(words, segments);
  const chunks = chunkWords(outWords, look.oneWord ? 1 : (look.wordsPerLine || 4));
  audio = audio || {};

  const v = document.createElement("video");
  v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(blob);
  v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
  document.body.appendChild(v);
  await once(v, "loadedmetadata");
  const { media, dispose } = await loadMedia(mediaBlobs || new Map());

  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const ov = document.createElement("canvas"); ov.width = W; ov.height = H;
  const octx = ov.getContext("2d");

  const src = audioCtx.createMediaElementSource(v);
  const dest = audioCtx.createMediaStreamDestination();
  const voice = audioCtx.createGain(); voice.gain.value = audio.voice ?? 1;
  src.connect(voice).connect(dest);
  let music = null, musicGain = null;
  if (audio.music) {
    musicGain = audioCtx.createGain(); musicGain.gain.value = audio.musicVol ?? 0.25;
    music = audioCtx.createBufferSource(); music.buffer = audio.music; music.loop = true;
    music.connect(musicGain).connect(dest);
  }
  const sfx = (audio.sfx || []).map(s => ({ ...s, done: false }));
  await audioCtx.resume();

  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mimeType = pickMime();
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: total > 180 ? 5_000_000 : total > 90 ? 7_000_000 : 10_000_000, audioBitsPerSecond: 192_000 });
  const parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data);

  let offset = 0, segA = 0, segI = 0, running = true, endStart = 0, recording = false;
  const endDur = end && (end.text || "").trim() ? (+end.duration || 2) : 0;
  const draw = () => {
    if (!running) return;
    const outT = endStart ? total : offset + Math.max(0, v.currentTime - segA);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    drawFiltered(ctx, v, zoomFor(segI, style, outT, outWords), style);
    syncItemVideos(outT, recording && !endStart, items, media);
    if (endStart) drawEndCard(ctx, end, style, (performance.now() - endStart) / 1000 / endDur);
    else {
      drawItems(ctx, outT, items, media, style);
      drawBadge(ctx, series, style);
      drawOverlay(octx, outT, chunks, look, style, hook); ctx.drawImage(ov, 0, 0);
    }
    if (recording) {
      if (musicGain) {
        const base = audio.musicVol ?? 0.25;
        let target = audio.duck && !endStart && speakingAt(outWords, outT) ? base * 0.35 : base;
        if (endStart) target = base * Math.max(0, 1 - (performance.now() - endStart) / 1000 / endDur);
        musicGain.gain.setTargetAtTime(target, audioCtx.currentTime, 0.08);
      }
      for (const s of sfx) if (!s.done && outT >= s.t && outT < s.t + 0.4 && !endStart) {
        s.done = true; const n = audioCtx.createBufferSource(); n.buffer = s.buffer;
        const g = audioCtx.createGain(); g.gain.value = s.vol ?? 0.8; n.connect(g).connect(dest); n.start();
      }
    }
    requestAnimationFrame(draw);
  };

  try {
    for (let i = 0; i < segments.length; i++) {
      if (signal && signal.aborted) throw new Error("Abgebrochen.");
      const [a, b] = segments[i]; segA = a; segI = i;
      v.currentTime = a; await once(v, "seeked");
      if (i === 0) {
        requestAnimationFrame(draw); await new Promise(r => setTimeout(r, 120));
        rec.start(1000); if (music) music.start(0, audio.musicOffset || 0);
      } else { await audioCtx.resume(); rec.resume(); }
      recording = true;
      await v.play();
      const segEnd = Math.min(b, (v.duration || b) - 0.02);
      await new Promise((res) => {
        let done = false;
        const fin = () => { if (!done) { done = true; clearInterval(iv); v.removeEventListener("ended", fin); res(); } };
        const check = () => {
          if (done) return;
          if (v.currentTime >= segEnd - 0.01 || v.ended || v.paused && v.currentTime > a + 0.05) return fin();
          onProgress && onProgress(Math.min(1, (offset + v.currentTime - a) / (total + endDur)));
          if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(check); else requestAnimationFrame(check);
        };
        const iv = setInterval(check, 50); // Sicherheitsnetz, falls keine neuen Bilder mehr kommen
        v.addEventListener("ended", fin);
        check();
      });
      v.pause(); rec.pause(); recording = false;
      await audioCtx.suspend(); // Musik hält an, solange zum nächsten Stück gesprungen wird
      offset += b - a;
    }
    if (endDur) { // Endtafel: letztes Bild stehen lassen, Karte einblenden
      endStart = performance.now(); await audioCtx.resume(); rec.resume(); recording = true;
      await new Promise(r => setTimeout(r, endDur * 1000));
      rec.pause(); recording = false;
    }
    const stopped = once(rec, "stop"); rec.stop(); await stopped;
  } finally {
    running = false; src.disconnect(); try { music && music.stop(); } catch {}
    v.remove(); URL.revokeObjectURL(v.src); dispose();
  }
  onProgress && onProgress(1);
  return new Blob(parts, { type: (mimeType || "video/mp4").split(";")[0] });
}
