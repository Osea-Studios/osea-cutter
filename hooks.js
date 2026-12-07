import { THEMES, CTAS, matchTheme, findTaboo } from "./profil.js";
// Kostenlose Hook- und Caption-Vorlagen (ohne KI). {T} = Thema, {Z} = Zahl.
export const HOOK_TEMPLATES = {
  Frage: [
    "Machst du diesen Fehler beim Thema {T} auch?",
    "Warum klappt es bei dir mit {T} nicht?",
    "Was, wenn {T} viel einfacher ist, als du denkst?",
    "Kennst du das beim Thema {T}?",
    "Weißt du, was bei {T} wirklich zählt?",
  ],
  Fehler: [
    "Der größte Fehler beim Thema {T}",
    "Hör auf, das beim Thema {T} zu glauben",
    "{Z} Fehler beim Thema {T}, die dich ausbremsen",
    "Das hat mir beim Thema {T} keiner gesagt",
    "Bitte mach das nicht, wenn dir {T} wichtig ist",
  ],
  Zahl: [
    "{Z} Tipps zum Thema {T}, die sofort helfen",
    "{Z} Dinge über {T}, die ich gern früher gewusst hätte",
    "{T} in {Z} einfachen Schritten",
    "{Z} Zeichen, dass du beim Thema {T} umdenken solltest",
  ],
  Neugier: [
    "Das ändert alles beim Thema {T}",
    "Darüber spricht kaum jemand: {T}",
    "So gehe ich heute mit {T} um",
    "Das Geheimnis hinter {T}",
    "Schau bis zum Ende, wenn dir {T} wichtig ist",
  ],
  Meinung: [
    "Unpopuläre Meinung zum Thema {T}",
    "Ehrlich gesagt: Beim Thema {T} läuft vieles falsch",
    "Ich sag's, wie es ist: {T}",
    "Was ich wirklich über {T} denke",
  ],
  Geschichte: [
    "Wie {T} mein Leben verändert hat",
    "Vor einem Jahr hätte ich das über {T} nie gedacht",
    "Meine ehrliche Geschichte zum Thema {T}",
    "POV: Du verstehst endlich, worum es bei {T} geht",
  ],
};

const STOP = new Set(("Ich Du Er Sie Es Wir Ihr Und Oder Aber Denn Dann Also Das Der Die Den Dem Des Ein Eine Einen Einem Wenn Weil Wie Was Wer Wo Warum " +
  "Heute Morgen Jetzt Hier Da Dort So Ja Nein Nicht Auch Noch Schon Mal Einfach Genau Okay Ok Hallo Hey Leute Instagram Reel Video Teil Erstens Zweitens Drittens Ähm Äh").split(" "));

// Thema aus dem Gesprochenen schätzen: häufigste großgeschriebene Wörter (meist Hauptwörter)
export function guessTopic(text) {
  const words = String(text || "").split(/\s+/);
  const count = new Map();
  words.forEach((w, i) => {
    const c = w.replace(/[^A-Za-zÄÖÜäöüß-]/g, "");
    if (c.length < 4 || !/^[A-ZÄÖÜ]/.test(c) || STOP.has(c)) return;
    if (i > 0 && /[.!?]$/.test(words[i - 1])) return; // Satzanfang zählt nicht
    count.set(c, (count.get(c) || 0) + 1);
  });
  return [...count.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}
const pick = (a) => a[Math.floor(Math.random() * a.length)];
export function hookIdeas(topic, n = 8, taboo = "") {
  const t = (topic || "").trim(), out = [];
  const theme = THEMES[t] ? t : matchTheme(t);
  const pool = [];
  if (theme) pool.push(...THEMES[theme].hooks);
  // dazu Schmerzpunkt-Hooks aus den anderen Themen
  const others = Object.values(THEMES).flatMap(x => x.hooks).filter(x => !pool.includes(x)).sort(() => Math.random() - 0.5);
  pool.push(...others.slice(0, Math.max(0, n - pool.length - (t && !theme ? 3 : 0))));
  if (t && !theme) { // eigenes Thema: Vorlagen füllen
    const kats = Object.keys(HOOK_TEMPLATES);
    for (let i = 0; i < 3; i++) pool.unshift(pick(HOOK_TEMPLATES[kats[i % kats.length]]).replace("{T}", t).replace("{Z}", "3"));
  }
  for (const h of pool) { if (out.length >= n) break; if (!out.includes(h) && !findTaboo(h, taboo).length) out.push(h); }
  return out;
}

// Caption in Oséa-Tonalität: Hook aus dem Schmerzpunkt, weicher Text, Einladung, KEYWORDS, max. 5 Hashtags
export function captionDraft({ topic, transcript, hook, keywords = "", hashtags = "", taboo = "" }) {
  const theme = THEMES[topic] ? topic : matchTheme((topic || "") + " " + (transcript || ""));
  const said = String(transcript || "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map(x => x.trim())
    .filter(x => x.split(" ").length >= 5 && !findTaboo(x, taboo).length).slice(0, 2);
  const first = hook && hook.trim() ? hook.trim() : hookIdeas(theme || topic, 1, taboo)[0] || "";
  const soft = theme ? THEMES[theme].body : [];
  const body = [...said, ...soft].filter(x => x !== first).slice(0, 4).join("\n\n");
  const tags = String(hashtags || "").split(/\s+/).filter(x => x.startsWith("#")).slice(0, 5).join(" ");
  return [first, body, pick(CTAS), keywords.trim(), tags].filter(Boolean).join("\n\n");
}
