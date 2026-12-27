// Magnum Tiny (Sable's Magnum with ternary weights, magnum_ternary), scored as Sable 1.5 scores Magnum (src/detector.rs, text.rs):
// the same cleaning, glued sentences spaced again and junk punctuation removed (spaceGlued, dejunk), the same passages, and
// Magnum Tiny's own calibration, made by aidetecor/scripts/calibrate_deberta.py as Magnum's was. Runs in the browser and in Node
// (test/compare.mjs checks it against Python). `infer(ids, mask, n, seq)` runs the model on n padded rows
// and returns one logit per row.

const QUOTES = { "‘": "'", "’": "'", "“": '"', "”": '"', "–": "-", "—": "-", " ": " " };
const CONFUSABLES = {
  "а": "a", "е": "e", "і": "i", "о": "o", "с": "c", "р": "p", "у": "y", "х": "x", "ѕ": "s", "ј": "j", "һ": "h",
  "А": "A", "В": "B", "Е": "E", "К": "K", "М": "M", "Н": "H", "О": "O", "Р": "P", "С": "C", "Т": "T", "Х": "X", "І": "I",
  "Α": "A", "Β": "B", "Ε": "E", "Ζ": "Z", "Η": "H", "Ι": "I", "Κ": "K", "Μ": "M", "Ν": "N", "Ο": "O", "Ρ": "P", "Τ": "T",
  "Χ": "X", "ο": "o",
};
const ZERO_WIDTH = /[​‌‍⁠﻿]/g;
const REF_HEADING = /\s(References|Works Cited|Reference List|Bibliography)\s/g;
const CITATION = /\((?:[^()]*?\b(?:19|20)\d{2}[a-z]?\b[^()]*?)\)/g;
const URL_RE = /https?:\/\/\S+|www\.\S+/g;
const LEAD_HEADING = /^(Introduction|Abstract)\b[:.]?\s+/;
const PLACEHOLDERS = [
  [/\b(?:Generic_Name|STUDENT_NAME|TEACHER_NAME|PROPER_NAME|Generic_Teacher)\b/g, "Alex"],
  [/\b(?:Generic_City|LOCATION_NAME|Generic_Location|Generic_State)\b/g, "Springfield"],
  [/\b(?:Generic_School|SCHOOL_NAME)\b/g, "Lincoln School"],
  [/\bGeneric_\w+\b/g, "Alex"],
];
const ENGLISH_WORDS = new Set(("the of and to a in is that for it as was with be by on not are this from or have an " +
  "which at but they his her their we you can has were been more one all there would").split(" "));
const SENTENCE_END = /(?<=[.!?])["')\]]?\s+(?=[A-Z0-9"'(\[])/;
const TARGET_WORDS = 60, MAX_WORDS = 120, MIN_WORDS = 25;
const CLS = 1, SEP = 2, PAD = 0;  // DeBERTa-v3 special token ids

const words = (t) => t.split(/\s+/).filter(Boolean);
const mapChars = (t, table) => Array.from(t, (c) => table[c] ?? c).join("");

export function normalize(text) {
  let t = mapChars(text.normalize("NFKC"), QUOTES).replace(ZERO_WIDTH, "");
  t = mapChars(t, CONFUSABLES);
  const refs = [...t.matchAll(REF_HEADING)];
  if (refs.length && refs[refs.length - 1].index > 0.5 * t.length) t = t.slice(0, refs[refs.length - 1].index);
  for (const [re, repl] of PLACEHOLDERS) t = t.replace(re, repl);
  t = t.replace(URL_RE, "").replace(CITATION, "").replace(/\s+/g, " ").trim();
  return t.replace(LEAD_HEADING, "").replace(/\s+([.,;:])/g, "$1");
}

// Sable's text.rs: Magnum reads sentences glued together ("study.We", "this,and") as human, and junk punctuation (";," after a
// full stop, ",,,," runs, "_URL1_") fools it, so the text is read without them. Only spacing and that junk change.
const GLUE = /(?<=[a-z0-9\])"'])([.!?;:])(?=[A-Z][a-z])/g;
const COMMA = /(?<=[A-Za-z\])]),(?=[A-Za-z])/g;
export const spaceGlued = (t) => t.replace(GLUE, "$1 ").replace(COMMA, ", ");
const JUNK = /(?<=[.!?])(?:;[;,:]*|:[;,]+|,[;,:]+|,\s*$)|[;,]{2,}|_URL\d*_|(?<=[^.]\.)\.(?!\.)/g;
export function dejunk(t) {
  let out = "", last = 0;
  for (const m of t.matchAll(JUNK)) {
    out += t.slice(last, m.index);
    const g = m[0], afterStop = ".!?".includes(t[m.index - 1] ?? "x");
    last = m.index + g.length;
    if (g.length > 1 && (g[0] === ";" || g[0] === ",") && !afterStop) out += g[0];   // "word,,,,, word" -> "word, word"
    else if (out.endsWith(" ") && t.slice(last).startsWith(" ")) last += 1;         // "word _URL1_ word": one space, not two
  }
  return out + t.slice(last);
}

export function segment(text) {
  const spans = [];
  let cursor = 0;
  for (const s of text.split(SENTENCE_END).map((p) => p.trim()).filter(Boolean)) {
    const start = text.indexOf(s, cursor);
    spans.push([start, start + s.length]);
    cursor = start + s.length;
  }
  const segs = [];
  let cur = null, curWords = 0;
  for (const [start, end] of spans) {
    const n = words(text.slice(start, end)).length;
    if (cur && (curWords >= TARGET_WORDS || curWords + n > MAX_WORDS)) { segs.push(cur); cur = null; curWords = 0; }
    cur = cur ? [cur[0], end] : [start, end];
    curWords += n;
  }
  if (cur) {
    if (segs.length && curWords < MIN_WORDS) segs[segs.length - 1] = [segs[segs.length - 1][0], cur[1]];
    else segs.push(cur);
  }
  return segs;
}

function interp(x, xp, fp) {  // numpy.interp: linear, clamped at both ends
  if (x <= xp[0]) return fp[0];
  if (x >= xp[xp.length - 1]) return fp[fp.length - 1];
  let lo = 0, hi = xp.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xp[mid] <= x) lo = mid; else hi = mid; }
  return xp[hi] === xp[lo] ? fp[hi] : fp[lo] + (fp[hi] - fp[lo]) * (x - xp[lo]) / (xp[hi] - xp[lo]);
}

function encode(tokenizer, texts, seq) {
  const ids = new BigInt64Array(texts.length * seq), mask = new BigInt64Array(texts.length * seq);
  texts.forEach((t, i) => {
    const toks = [CLS, ...tokenizer.encode(t, { add_special_tokens: false }).slice(0, seq - 2), SEP];
    toks.forEach((id, j) => { ids[i * seq + j] = BigInt(id); mask[i * seq + j] = 1n; });
    for (let j = toks.length; j < seq; j++) ids[i * seq + j] = BigInt(PAD);
  });
  return { ids, mask };
}

/** Score one text. docType: "essay" | "abstract" | "other". Returns {status, ...}. */
export async function scoreText(raw, docType, { tokenizer, infer, cal, batch = 8 }) {
  const text = spaceGlued(dejunk(normalize(raw)));
  const w = words(text);
  if (w.length < cal.min_words) return { status: "too_short", words: w.length };
  const lower = w.map((x) => x.replace(/^[.,;:!?"'()]+|[.,;:!?"'()]+$/g, "").toLowerCase());
  if (lower.filter((x) => ENGLISH_WORDS.has(x)).length / w.length < 0.08) return { status: "unsupported_language", words: w.length };

  const spans = segment(text);
  const segTexts = spans.map(([s, e]) => text.slice(s, e));
  const logits = [];
  for (let b = 0; b < segTexts.length; b += batch) {
    const part = segTexts.slice(b, b + batch);
    const { ids, mask } = encode(tokenizer, part, cal.seq);
    logits.push(...await infer(ids, mask, part.length, cal.seq));
  }
  const weights = segTexts.map((t) => words(t).length);
  const debDoc = logits.reduce((a, l, i) => a + l * weights[i], 0) / weights.reduce((a, x) => a + x, 0);
  const s = (debDoc - cal.doc.mean) / cal.doc.std;
  const domain = docType === "essay" || docType === "abstract" ? docType : "essay";
  const pct = interp(s, cal.percentile.scores[domain], cal.percentile.grid);
  const score = 1 / (1 + Math.exp(-(cal.platt.a * s + cal.platt.b)));
  const band = score >= cal.bands.review_prob ? "red" : score >= cal.bands.unsure_prob || pct >= 90 ? "orange" : "green";
  return {
    status: "scored", words: w.length, score, humanPercentile: pct, band, short: w.length < cal.short_text_words, text,
    segments: spans.map(([start, end], i) => {
      const z = (logits[i] - cal.seg.mean) / cal.seg.std;
      return { start, end, z, highlight: z >= cal.highlight };
    }),
  };
}

export const band = (r) => r.band;
export const shownPct = (r) => Math.min(99, Math.max(1, Math.round(100 * r.score)));
