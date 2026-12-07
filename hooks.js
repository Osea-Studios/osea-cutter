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
export function hookIdeas(topic, n = 8) {
  const t = (topic || "dein Thema").trim(), out = [];
  const kats = Object.keys(HOOK_TEMPLATES);
  for (let i = 0; out.length < n && i < 60; i++) {
    const h = pick(HOOK_TEMPLATES[kats[i % kats.length]]).replace("{T}", t).replace("{Z}", pick(["3", "3", "5", "7"]));
    if (!out.includes(h)) out.push(h);
  }
  return out;
}

const CTAS = [
  "Speicher dir das für später 🤍",
  "Schick das jemandem, der das hören muss.",
  "Was ist deine Erfahrung? Schreib's mir in die Kommentare.",
  "Folge mir für mehr ehrliche Tipps.",
  "Welcher Punkt trifft auf dich zu? 👇",
];
const tag = (w) => "#" + w.toLowerCase().replace(/[^a-zäöüß0-9]/g, "");
export function captionDraft({ topic, transcript, hook, brandTags = [] }) {
  const t = (topic || "").trim();
  const sentences = String(transcript || "").replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map(s => s.trim())
    .filter(s => s.split(" ").length >= 5).slice(0, 3);
  const first = hook && hook.trim() ? hook.trim() : (t ? pick(hookIdeas(t, 4)) : sentences[0] || "");
  const body = sentences.filter(s => s !== first).join("\n\n");
  const tags = [...new Set([t && tag(t), "#reels", "#tipps", ...brandTags].filter(Boolean))].slice(0, 5);
  return [first, body, pick(CTAS), tags.join(" ")].filter(Boolean).join("\n\n");
}
