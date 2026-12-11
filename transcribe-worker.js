// Spracherkennung im Browser (Whisper über transformers.js). Läuft in einem eigenen Hintergrund-Prozess.
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";

env.allowLocalModels = false;
// Ohne besondere Server-Einstellungen gibt es im Browser nur einen Rechen-Faden
if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.numThreads = 1;
// Modelle kommen von huggingface.co und werden danach im Browser gespeichert

const MODELS = {
  schnell: "onnx-community/whisper-base_timestamped",
  genau: "onnx-community/whisper-small_timestamped",
};
let asr = null, loadedKey = null;

async function load(key) {
  if (asr && loadedKey === key) return asr;
  // Auf iPad/iPhone braucht der Grafikchip-Weg zu viel Speicher und Safari stürzt ab -> dort immer sparsam (WASM, 8 Bit)
  const ua = self.navigator ? navigator.userAgent : "";
  const apple = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome/.test(ua));
  const webgpu = !apple && !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null));
  const opts = {
    device: webgpu ? "webgpu" : "wasm",
    // Der Encoder entscheidet über die Genauigkeit: nie stark gestaucht laden
    dtype: webgpu ? { encoder_model: "fp32", decoder_model_merged: "q4" } : { encoder_model: "fp32", decoder_model_merged: "q8" },
    progress_callback: (p) => {
      if (p.status === "progress" && p.total) postMessage({ type: "download", file: p.file, loaded: p.loaded, total: p.total });
    },
  };
  postMessage({ type: "status", text: webgpu ? "Sprachmodell wird geladen (Grafikchip) …" : "Sprachmodell wird geladen …" });
  asr = await pipeline("automatic-speech-recognition", MODELS[key] || MODELS.schnell, opts);
  loadedKey = key;
  return asr;
}

self.onmessage = async (e) => {
  const { audio, model, startAt = 0 } = e.data;
  try {
    const t = await load(model);
    postMessage({ type: "status", text: "Ich höre zu und schreibe mit …" });
    const dur = audio.length / 16000;
    let words = [];
    // In 30-Sekunden-Stücken, damit wir Fortschritt zeigen können und der Speicher klein bleibt
    const step = 28;
    for (let start = startAt; start < dur; start += step) {
      const from = Math.max(0, start - 2); // 2 Sekunden Vorlauf, damit kein Wort abgeschnitten wird
      const a = Math.floor(from * 16000), b = Math.min(audio.length, Math.floor((start + step + 2) * 16000));
      const out = await t(audio.subarray(a, b), { language: "german", task: "transcribe", return_timestamps: "word" });
      const last = start + step >= dur;
      for (const c of out.chunks || []) {
        const s = from + (c.timestamp[0] ?? 0), en = from + (c.timestamp[1] ?? c.timestamp[0] ?? 0);
        const txt = (c.text || "").trim();
        if (!txt || s < start - 0.05 || (!last && s >= start + step)) continue;
        words.push({ t: txt, s: +s.toFixed(3), e: +Math.max(en, s + 0.05).toFixed(3) });
      }
      postMessage({ type: "chunk", words, upTo: start + step }); words = [];
      postMessage({ type: "progress", value: Math.min(1, (start + step) / dur) });
    }
    postMessage({ type: "done", words });
  } catch (err) {
    postMessage({ type: "error", text: String(err && err.message || err) });
  }
};
