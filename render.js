// Erstellt das fertige Reel direkt im Browser: Video wird Stück für Stück abgespielt, auf ein
// 1080x1920-Canvas gezeichnet (mit Untertiteln und Hook) und mit dem Ton aufgenommen.
import { W, H, drawOverlay, drawVideoCover, drawBrightness, remapWords, chunkWords, drawEndCard, zoomFor } from "./overlay.js";

export function pickMime() {
  const c = ["video/mp4;codecs=avc1.640028,mp4a.40.2", "video/mp4;codecs=avc1,mp4a.40.2", "video/mp4",
             "video/webm;codecs=vp9,opus", "video/webm"];
  return c.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || "";
}

const once = (el, ev) => new Promise(r => el.addEventListener(ev, r, { once: true }));

// audioCtx muss direkt beim Tippen auf „Reel erstellen“ angelegt werden (Vorgabe von Safari)
export async function renderReel({ blob, segments, words, look, style, hook, end, audioCtx, onProgress, signal }) {
  const { words: outWords, total } = remapWords(words, segments);
  const chunks = chunkWords(outWords, look.oneWord ? 1 : (look.wordsPerLine || 4));

  const v = document.createElement("video");
  v.playsInline = true; v.preload = "auto"; v.src = URL.createObjectURL(blob);
  v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:0.01;pointer-events:none";
  document.body.appendChild(v);
  await once(v, "loadedmetadata");

  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d");
  const ov = document.createElement("canvas"); ov.width = W; ov.height = H;
  const octx = ov.getContext("2d");

  const src = audioCtx.createMediaElementSource(v);
  const dest = audioCtx.createMediaStreamDestination();
  src.connect(dest);
  await audioCtx.resume();

  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const mimeType = pickMime();
  const rec = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
  const parts = []; rec.ondataavailable = (e) => e.data.size && parts.push(e.data);

  let offset = 0, segA = 0, segI = 0, running = true, endStart = 0;
  const endDur = end && (end.text || "").trim() ? (+end.duration || 2) : 0;
  const draw = () => {
    if (!running) return;
    const outT = offset + Math.max(0, v.currentTime - segA);
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
    drawVideoCover(ctx, v, zoomFor(segI, style));
    drawBrightness(ctx, style.brightness);
    if (endStart) drawEndCard(ctx, end, style, (performance.now() - endStart) / 1000 / endDur);
    else { drawOverlay(octx, outT, chunks, look, style, hook); ctx.drawImage(ov, 0, 0); }
    requestAnimationFrame(draw);
  };

  try {
    for (let i = 0; i < segments.length; i++) {
      if (signal && signal.aborted) throw new Error("Abgebrochen.");
      const [a, b] = segments[i]; segA = a; segI = i;
      v.currentTime = a; await once(v, "seeked");
      if (i === 0) { requestAnimationFrame(draw); await new Promise(r => setTimeout(r, 120)); rec.start(1000); }
      else rec.resume();
      await v.play();
      const end = Math.min(b, (v.duration || b) - 0.02);
      await new Promise((res) => {
        let done = false;
        const fin = () => { if (!done) { done = true; clearInterval(iv); v.removeEventListener("ended", fin); res(); } };
        const check = () => {
          if (done) return;
          if (v.currentTime >= end - 0.01 || v.ended || v.paused && v.currentTime > a + 0.05) return fin();
          onProgress && onProgress(Math.min(1, (offset + v.currentTime - a) / (total + endDur)));
          if ("requestVideoFrameCallback" in v) v.requestVideoFrameCallback(check); else requestAnimationFrame(check);
        };
        const iv = setInterval(check, 50); // Sicherheitsnetz, falls keine neuen Bilder mehr kommen
        v.addEventListener("ended", fin);
        check();
      });
      v.pause(); rec.pause();
      offset += b - a;
    }
    if (endDur) { // Endtafel: letztes Bild stehen lassen, Karte einblenden
      endStart = performance.now(); rec.resume();
      await new Promise(r => setTimeout(r, endDur * 1000));
      rec.pause();
    }
    const stopped = once(rec, "stop"); rec.stop(); await stopped;
  } finally {
    running = false; src.disconnect(); v.remove(); URL.revokeObjectURL(v.src);
  }
  onProgress && onProgress(1);
  return new Blob(parts, { type: (mimeType || "video/mp4").split(";")[0] });
}
