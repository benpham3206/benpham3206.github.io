// Reads a plain sentence and says what it asks for. Each part is one thing the site knows how to do, or `null`
// when it does not. Nothing here runs text as code: a sentence can only pick from the list below.
const NUMBERS = { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const count = (word) => Math.min(60, NUMBERS[word] ?? parseFloat(word));
const SECONDS = String.raw`(\d+(?:\.\d+)?|${Object.keys(NUMBERS).join("|")}) seconds?`;

const PLACES = [
  [/\b(top|home|start|beginning)\b/, "top"],
  [/\b(keyboard|chasm)\b/, "chasm"],
  [/\bwork\b/, "work"],
  [/\b(lab|coral|reef|3n ?\+ ?1)\b/, "lab"],
  [/\babout\b/, "about"],
];
const SITES = [
  [/\bgithub\b/, "https://github.com/benpham3206"],
  [/\btides\b/, "https://benpham3206.github.io/tides/"],
  [/\bpac-?man\b/, "https://pac-man-scanner.vercel.app"],
  [/\b(x|twitter)\b/, "https://x.com/benpham3206"],
];
const find = (list, words) => list.find(([pattern]) => pattern.test(words))?.[1];

/** What one part of a sentence asks for, as [what, detail], or null. */
function read(part) {
  const said = part.match(/^(?:dew )?(?:says?|then says?) (.+)$/i);
  if (said) return ["say", said[1].replace(/^["“'‘]|["”'’]$/g, "").slice(0, 120)];
  const words = part.toLowerCase().replaceAll("’", "'").replace(/^(please|then|and|now) /, "");
  const wait = words.match(new RegExp(`^(?:wait|after) (?:for )?${SECONDS}$`));
  if (wait) return ["wait", count(wait[1])];
  if (/^(go|scroll|jump|take me|move)\b/.test(words)) { const place = find(PLACES, words); return place ? ["go", place] : null; }
  if (/^(open|visit|show me)\b/.test(words)) { const site = find(SITES, words); return site ? ["open", site] : null; }
  if (/\bparty\b/.test(words)) {
    const long = words.match(new RegExp(`for ${SECONDS}$`));
    if (/^(stop|end|no)\b/.test(words)) return ["party", false];
    return /^(start|have|throw|party)\b/.test(words) ? ["party", true, long ? count(long[1]) : 0] : null;
  }
  if (/^(freeze|frost) (dew|it)$|^dew (freezes|frosts over)$/.test(words)) return ["frost", true];
  if (/^(melt|thaw) (dew|it)$|^dew (melts|thaws)$/.test(words)) return ["frost", false];
  if (/^(call|summon|bring|fetch)( for)? dew\b|^dew comes\b/.test(words)) return ["call"];
  if (/^(boop|poke|nudge|tickle) dew$/.test(words)) return ["boop"];
  return null;
}

/** Every step of a sentence, in order. `unknown` keeps the words of a step the site cannot do yet. */
export function understand(sentence) {
  const quotes = [];
  // Quoted words stay whole, whatever they hold.
  const text = sentence.replace(/["“]([^"”]*)["”]/g, (all) => `\u0001${quotes.push(all) - 1}\u0001`);
  const back = (part) => part.replace(/\u0001(\d+)\u0001/g, (_, at) => quotes[at]);
  return text.split(/(?:[.!;\n]+|,? then |,? and (?=\S)|, (?!or ))\s*/i).map((part) => part.trim()).filter(Boolean).map((part) => {
    const [first, otherwise] = part.split(/,? or /i);
    const step = read(back(first));
    if (!step) return { unknown: back(part) };
    if (!otherwise) return { step };
    // "Freeze Dew, or melt it if it's frozen." The other way round belongs to the same thing.
    const other = read(back(otherwise).replace(/ if .*$/i, "").replace(/\bstop it\b/i, "stop the party"));
    return other && other[0] === step[0] ? { step, other } : { unknown: back(part) };
  });
}

/** The sentences in site.txt, by the name of their button. */
export function sentences(text) {
  return new Map(text.split("\n").filter((line) => line.trim() && !line.startsWith("#")).map((line) => {
    const at = line.indexOf(":");
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
}
