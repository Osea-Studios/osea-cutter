// Oséa-Markenprofil: Standardwerte für Einstellungen, Hook-/Caption-Vorlagen, Tabuwörter, Wochenrhythmus.
// Alles ist in den Einstellungen sichtbar und änderbar.

export const PROFILE_TEXT = `Oséa Studios, Mainz (Studio in der Empower League). Gründerin: Sevda Özaltin, Maderotherapeutin mit eigener, intuitiver Technik und zertifizierte Kakaozeremonie-Leiterin. Instagram @oseastudios, osea-studios.com.
Nische: Maderotherapie (brasilianische Holzmassage) und Lymphaktivierung für Frauen in Mainz, mit Fokus auf Körper UND Nervensystem. Kein Bodyforming, keine Beauty-/Abnehm-Behandlung, sondern Entlastung, Regulation und Loslassen. Zweite Säule: Kakao-Rituale, Frauenabende, Rauhnächte, Workshops.
Angebote: Maderotherapie- & Lymph-Behandlungen (1:1), Oséa First Touch (sanfter Einstieg), Kakao-Zeremonien und Ritual-Abende, Self Ritual E-Book, Gutscheine, Free Guide (Kommentar-Wort ANKOMMEN).
Zielgruppe: Frauen ca. 30–55 in Mainz und Umgebung, die funktionieren, viel tragen und sich kaum noch spüren: erschöpft, schwere Beine, harter Bauch, Anspannung im Rücken, Nervensystem im Dauerbetrieb, viele Rollen (Mama, Partnerin, Kollegin, Tochter). Wunsch: ankommen, loslassen, sich wieder spüren. Nur Frauen ansprechen.
Tonalität: Sanft · Begleitend · Bewusst. Immer „du“, Ich-Sicht von Sevda („auf meiner Liege“, „meine Tools“). Ruhig, warm, kurze Sätze, körperlich konkret, physiologisch geerdet, nie esoterisch. Hooks direkt aus dem Schmerzpunkt der Frau, Text danach weich. Einladend statt fordernd, keine Heil- oder Wirkungsversprechen.
Kernwörter: ankommen, loslassen, spüren, Nervensystem, Gewebe, Rhythmus, Entlastung, Regulation, Körpergefühl, Stille, Oséa Welt.
Leitsätze: „Komm an. Lass los. Spür dich.“ · „Du wirst nicht verändert – du wirst begleitet, bis du dich wieder spürst.“ · „Was du loslässt, macht Platz für das, was kommen will.“
Video-Stil: ruhig, langsame Tool-Bewegungen, warmes gedämpftes Licht, wenige Schnitte, meist EIN kurzer Text auf dem Video, Cover-Hook separat.
Caption-Ende: Keywords in GROSSBUCHSTABEN, dann höchstens 5 Hashtags. Keine Preise in Posts (Ausnahme Events).`;

export const TABOO_TEXT = `Abnehmen
Cellulite
Problemzonen
Vorher/Nachher
Vorher-Nachher
Detox
Garantie
Rabatt
Druck
weich werden
leisten
Anti-Aging
Verjüngen
Bodyforming
Sommer-Body
warmes Holz
erwärmtes Holz
Nieder-Olm
Raum`;

export const KEYWORDS_TEXT = "MADEROTHERAPIE MAINZ · NERVENSYSTEM · LOSLASSEN · KÖRPERGEFÜHL · AUSZEIT FÜR FRAUEN";
export const HASHTAGS_TEXT = "#oseastudios #maderotherapiemainz #lymphmassagemainz #nervensystem #auszeitfürfrauen";

// Themen mit passenden Hooks (aus dem Schmerzpunkt) und weichen Sätzen für die Caption
export const THEMES = {
  "Schwere Beine": {
    hooks: ["Deine Beine fühlen sich abends an wie Blei?", "Wenn deine Beine mehr tragen als nur dich", "Schwere Beine sind kein Zufall", "Was deine schweren Beine dir sagen wollen"],
    body: ["Schwere Beine erzählen oft von einem Körper, der den ganzen Tag funktioniert.", "Auf meiner Liege arbeite ich langsam mit meinen Tools und dem Lymphfluss, damit dein Gewebe wieder in Bewegung kommt.", "Viele Frauen sagen danach: Ich spüre meine Beine wieder, nur leichter."],
  },
  "Harter Bauch": {
    hooks: ["Dein Bauch ist immer angespannt, auch wenn du sitzt?", "Ein harter Bauch hält oft mehr fest, als du denkst", "Wann hat dein Bauch das letzte Mal losgelassen?"],
    body: ["Der Bauch reagiert sehr direkt auf Stress und Anspannung.", "Mit ruhigen, langsamen Bewegungen darf das Gewebe nachgeben und dein Nervensystem zur Ruhe kommen.", "Es geht nicht um Form. Es geht darum, dass du wieder atmen kannst."],
  },
  "Erschöpfung": {
    hooks: ["Du funktionierst. Aber spürst du dich noch?", "Müde, obwohl du geschlafen hast?", "Wenn dein Körper im Dauerbetrieb läuft", "Du trägst alles. Wer trägt dich?"],
    body: ["Viele Frauen kommen zu mir, weil sie nur noch funktionieren.", "Dein Körper merkt sich jeden Tag, an dem du durchgehalten hast.", "Auf meiner Liege musst du nichts tun. Du darfst einfach ankommen."],
  },
  "Nervensystem": {
    hooks: ["Dein Nervensystem kennt keinen Feierabend?", "Warum du dich nicht entspannen kannst, obwohl du es willst", "Was in deinem Nervensystem passiert, wenn du endlich liegst", "Anspannung ist kein Charakterzug"],
    body: ["Wenn dein Nervensystem lange im Alarm ist, fällt es dir schwer, abzuschalten.", "Langsame, rhythmische Berührung gibt deinem Körper ein Signal von Sicherheit.", "Erst dann kann Loslassen wirklich passieren."],
  },
  "Loslassen": {
    hooks: ["Manchmal kommen auf meiner Liege Tränen. Und das ist gut so.", "Was dein Körper festhält, wenn du es nicht aussprichst", "Loslassen passiert nicht im Kopf", "Du darfst hier einfach loslassen"],
    body: ["Gefühle zeigen sich oft im Körper, bevor wir sie benennen.", "Wenn das Gewebe nachgibt, darf auch innerlich etwas gehen.", "Tränen dürfen sein. Sie sind ein Zeichen, dass dein Körper Sicherheit spürt."],
  },
  "Maderotherapie Wissen": {
    hooks: ["Was ist eigentlich Maderotherapie?", "Warum ich mit Holz arbeite", "Maderotherapie ist mehr als eine Massage", "3 Dinge, die in der Behandlung in deinem Körper passieren"],
    body: ["Maderotherapie ist eine Holzmassage aus Brasilien und Kolumbien.", "Mit meinen Tools und Vakuum-Holzcups löse ich Spannung im Gewebe und aktiviere den Lymphfluss.", "Ich arbeite nach deinem Körper, nicht nach Schema."],
  },
  "Die vielen Rollen": {
    hooks: ["Mama, Partnerin, Kollegin, Tochter. Und wo bist du?", "Du bist für alle da. Auch für dich?", "Dein Körper trägt jede Rolle mit"],
    body: ["Jeden Tag trägst du so viele Rollen.", "Dein Körper merkt sich all das, auch wenn du es nicht zeigst.", "Bei Oséa gibt es eine Stunde, in der du nur du sein darfst."],
  },
  "Rituale zuhause": {
    hooks: ["Ein kleines Ritual für heute Abend", "Zwei Minuten nur für dich", "So kommst du heute Abend bei dir an"],
    body: ["Du brauchst nicht viel. Eine Kerze, ein ruhiger Atem, ein paar Minuten Stille.", "Leg eine Hand auf deinen Bauch und atme langsam aus.", "Kleine Rituale geben deinem Nervensystem Rhythmus."],
  },
  "Kakao & Rauhnächte": {
    hooks: ["Warum ein Kakao-Abend mehr ist als ein Getränk", "Die Rauhnächte sind deine Einladung zum Loslassen", "13 Wünsche und ein Abend nur für dich"],
    body: ["Bei meinen Kakao-Ritualen kommen Frauen zusammen, um anzukommen und still zu werden.", "Wir nehmen uns Zeit für das, was gehen darf, und für das, was kommen will.", "Ganz in deinem eigenen Rhythmus."],
  },
  "Einblick Studio": {
    hooks: ["Ein Blick hinter die Kulissen bei Oséa", "So bereite ich mich auf dich vor", "Willkommen in der Oséa Welt"],
    body: ["Bevor du kommst, bereite ich alles in Ruhe vor.", "Gedämpftes Licht, warme Decken, meine Tools liegen bereit.", "Damit du vom ersten Moment an ankommen kannst."],
  },
};

export const CTAS = [
  "Kommentiere ANKOMMEN und ich schicke dir meinen Free Guide.",
  "Speicher dir das für einen Abend, an dem du es brauchst.",
  "Schick das einer Frau, die gerade alles trägt.",
  "Deinen Termin findest du über den Link in meiner Bio.",
  "Komm an. Lass los. Spür dich.",
];

// Wochenrhythmus: 0 = Sonntag
export const WEEK = [
  { day: 1, title: "Podcast-Reel", kind: "Reel" }, { day: 2, title: "Behandlung / Oséa Welt", kind: "Reel" },
  { day: 3, title: "Podcast-Reel", kind: "Reel" }, { day: 4, title: "Wissen", kind: "Karussell" },
  { day: 5, title: "Podcast-Reel", kind: "Reel" }, { day: 6, title: "Pain Point", kind: "Reel" },
  { day: 0, title: "Inspiration", kind: "Post" },
];

// Tabuwörter finden (Groß/klein egal, ganze Wörter bzw. Wortanfänge)
export function findTaboo(text, list) {
  const t = String(text || "").toLowerCase(), found = [];
  for (const raw of String(list || "").split("\n").map(x => x.trim()).filter(Boolean)) {
    const w = raw.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-zäöüß])${w}`, "i").test(t)) found.push(raw);
  }
  return found;
}
// Thema anhand von Stichworten im Text erraten
export function matchTheme(text) {
  const t = String(text || "").toLowerCase();
  const keys = { "Schwere Beine": ["bein"], "Harter Bauch": ["bauch"], "Erschöpfung": ["erschöpf", "müde", "funktionier", "dauerbetrieb", "kraft"],
    "Nervensystem": ["nervensystem", "anspann", "stress", "regulation"], "Loslassen": ["loslass", "tränen", "gefühl"],
    "Maderotherapie Wissen": ["madero", "holz", "lymph", "tool", "cups"], "Die vielen Rollen": ["mama", "rolle", "partnerin", "kollegin"],
    "Rituale zuhause": ["ritual", "kerze", "atem", "stille"], "Kakao & Rauhnächte": ["kakao", "rauhn", "zeremonie"], "Einblick Studio": ["studio", "vorbereit", "kulissen"] };
  let best = "", n = 0;
  for (const [k, ws] of Object.entries(keys)) { const c = ws.reduce((s, w) => s + (t.split(w).length - 1), 0); if (c > n) { n = c; best = k; } }
  return best;
}
