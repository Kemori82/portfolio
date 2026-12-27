// Page logic: downloads the model once (kept in the browser's cache), then scores texts on this device.
import * as ort from "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/ort.webgpu.min.mjs";
import { AutoTokenizer, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1";
import { scoreText, band, shownPct } from "./detector.js";

// Where the model pieces are: <meta name="model-base"> in the page (ethankreuzer.com loads them from k3mori.com), else model/ next to
// it. On this PC only (localhost), ?model=<address> points it elsewhere, for testing.
const params = new URLSearchParams(location.search);
const MODEL_BASE = (["localhost", "127.0.0.1"].includes(location.hostname) && params.get("model")) ||
  document.querySelector('meta[name="model-base"]')?.content || "model/";
const MODEL_URL = new URL("model.onnx", new URL(MODEL_BASE, location.href)).href;
const CACHE = "sable-magnum-tiny-v1";  // change the name when the model changes
const $ = (id) => document.getElementById(id);
const LABEL = { red: "AI-like", orange: "Unsure", green: "Human-like" };
const C = 2 * Math.PI * 80, ARC = 0.75 * C;
$("track").style.strokeDasharray = `${ARC} ${C}`;
$("arc").style.strokeDasharray = `0 ${C}`;

ort.env.wasm.wasmPaths = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/";
ort.env.logLevel = "error";  // hide the runtime's routine "nodes assigned to CPU" notices
env.allowRemoteModels = false;
env.allowLocalModels = true;  // the tokenizer files sit next to this page, under model/
env.localModelPath = new URL("./", location.href).href;

function progress(frac, text) {
  $("loadbar").style.width = `${Math.round(100 * frac)}%`;
  $("loadtext").textContent = text;
}

async function modelBytes() {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(MODEL_URL);
    if (hit) return new Uint8Array(await hit.arrayBuffer());
  } catch { cache = null; }  // no Cache API (private window, file://): just download
  // The deployed site splits the model into pieces listed in parts.json (hosts cap file size);
  // the unsplit dev folder has model.onnx itself.
  const base = new URL(MODEL_BASE, location.href);
  const manifest = await fetch(new URL("parts.json", base)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const urls = manifest ? manifest.parts.map((p) => new URL(p, base).href) : [MODEL_URL];
  const chunks = [];
  let total = manifest?.size ?? 0, got = 0;
  for (const url of urls) {
    const res = await fetch(url);
    if (!res.ok) throw new Error("Couldn't download the detector.");
    if (!manifest) total = Number(res.headers.get("Content-Length")) || 280e6;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      progress(got / total, `Downloading detector ${Math.round(got / 2 ** 20)} / ${Math.round(total / 2 ** 20)} MB`);
    }
  }
  const bytes = new Uint8Array(got);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.length; }
  try { await cache?.put(MODEL_URL, new Response(bytes)); } catch { /* storage full: next visit downloads again */ }
  return bytes;
}

const ready = (async () => {
  progress(0, "Loading…");
  const [tokenizer, cal, bytes] = await Promise.all([
    AutoTokenizer.from_pretrained("model"), fetch("calibration.json").then((r) => r.json()), modelBytes()]);
  progress(1, "Starting detector…");
  // WebGPU where the browser has it (~1 s per essay), else the CPU; ?cpu forces the CPU, for testing
  const eps = new URLSearchParams(location.search).has("cpu") ? ["wasm"] : ["webgpu", "wasm"];
  const session = await ort.InferenceSession.create(bytes, { executionProviders: eps, logSeverityLevel: 3 });  // 3: errors only (the fp16 model logs routine warnings)
  const infer = async (ids, mask, n, seq) => {
    const out = await session.run({
      input_ids: new ort.Tensor("int64", ids, [n, seq]), attention_mask: new ort.Tensor("int64", mask, [n, seq]),
    });
    return Array.from({ length: n }, (_, i) => out.logit.data[i]);
  };
  $("load").classList.add("done");
  $("loadtext").textContent = "Ready";
  return { tokenizer, cal, infer };
})();
ready.catch((e) => { $("loadtext").textContent = "Detector failed to load"; showError(e.message); });

function showError(msg) { $("error").textContent = msg; $("error").hidden = false; }

$("file").addEventListener("change", async () => {
  const f = $("file").files[0];
  if (!f) return;
  $("fname").textContent = f.name;
  $("text").value = await f.text();
});

$("form").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("error").hidden = true;
  const text = $("text").value;
  if (!text.trim()) return showError("Paste some text or choose a file.");
  if (text.split(/\s+/).length > 5000) return showError("Too long: 5000 words at most.");
  $("go").disabled = true; $("go").classList.add("busy"); $("golabel").textContent = "Checking…";
  try {
    const det = await ready;
    const docType = new FormData($("form")).get("doc_type");
    const r = await scoreText(text, docType, det);
    if (r.status === "too_short") throw new Error(`Too short: at least ${det.cal.min_words} words.`);
    if (r.status !== "scored") throw new Error("English only.");
    const b = band(r), pct = shownPct(r);
    $("gauge").className = "gauge " + b;
    $("pct").textContent = pct;
    $("chip").className = "chip " + b;
    $("band").textContent = LABEL[b];
    $("words").textContent = `${r.words} words · higher than ${Math.min(99, Math.round(r.humanPercentile))}% of human writing` + (r.short ? " · short text, so the score is noisier" : "");
    $("result").hidden = false;
    requestAnimationFrame(() => { $("arc").style.strokeDasharray = `${ARC * pct / 100} ${C}`; });
    const read = $("reading");
    read.replaceChildren();
    let cursor = 0;
    for (const s of r.segments) {
      if (s.start > cursor) read.append(r.text.slice(cursor, s.start));
      const piece = r.text.slice(s.start, s.end);
      read.append(s.highlight ? Object.assign(document.createElement("mark"), { textContent: piece }) : piece);
      cursor = s.end;
    }
    if (cursor < r.text.length) read.append(r.text.slice(cursor));
    $("passages").hidden = !r.segments.some((s) => s.highlight);
  } catch (err) {
    showError(err.message);
  } finally {
    $("go").disabled = false; $("go").classList.remove("busy"); $("golabel").textContent = "Check";
  }
});
