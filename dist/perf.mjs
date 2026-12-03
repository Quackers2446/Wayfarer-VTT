/**
 * Opt-in render and network instrumentation for the co-op performance work.
 * Disabled by default and inert (single boolean check per call) unless enabled
 * with `?perf`, `localStorage["wayfarer-perf-v1"] = "1"`, or `enablePerf()`.
 *
 * Keep this module free of gameplay imports so the Node tests can load it.
 */

const RING = 240;
const SAMPLE_RING = 18000;
const FRAME_IDLE_GAP = 250;
const counters = new Map();
const byteTotals = new Map();
const timings = new Map();
const samples = new Map();
const marks = new Map();

let enabled = readFlag();
let overlay = null;
let overlayTimer = 0;
let frameLoop = 0;
let lastFrame = 0;

const now = typeof performance !== "undefined" && typeof performance.now === "function"
  ? () => performance.now()
  : () => Date.now();

function noop() {}

function readFlag() {
  try {
    if (typeof location !== "undefined" && new URLSearchParams(location.search).has("perf")) return true;
    if (typeof localStorage !== "undefined" && localStorage.getItem("wayfarer-perf-v1") === "1") return true;
  } catch { /* storage or URL unavailable */ }
  return Boolean(globalThis.__WAYFARER_PERF__);
}

export function perfEnabled() {
  return enabled;
}

export function enablePerf({ overlay: showOverlay = true } = {}) {
  enabled = true;
  startFrameSampling();
  try { globalThis.__WAYFARER_PERF__ = true; } catch { /* ignore */ }
  try { localStorage.setItem("wayfarer-perf-v1", "1"); } catch { /* ignore */ }
  if (showOverlay) whenDomReady(() => installPerfOverlay());
  return true;
}

export function disablePerf({ persist = true } = {}) {
  enabled = false;
  stopFrameSampling();
  try { globalThis.__WAYFARER_PERF__ = false; } catch { /* ignore */ }
  if (persist) {
    try { localStorage.removeItem("wayfarer-perf-v1"); } catch { /* ignore */ }
  }
  stopOverlay();
}

export function perfCount(name, amount = 1) {
  if (!enabled || !Number.isFinite(amount) || amount <= 0) return;
  counters.set(name, (counters.get(name) || 0) + amount);
}

export function perfBytes(name, amount) {
  if (!enabled || !Number.isFinite(amount) || amount <= 0) return;
  byteTotals.set(name, (byteTotals.get(name) || 0) + amount);
}

/** Keep a per-event sample so a run can report median/p95, not just an average. */
export function perfSample(name, value) {
  if (!enabled || !Number.isFinite(value) || value < 0) return;
  let list = samples.get(name);
  if (!list) { list = []; samples.set(name, list); }
  list.push(value);
  if (list.length > SAMPLE_RING) list.splice(0, list.length - SAMPLE_RING);
}

/**
 * Sample animation-frame gaps while instrumentation is on. Gaps over
 * `FRAME_IDLE_GAP` (tab hidden, menu open) are dropped so the p95 describes
 * gameplay rather than idle time.
 */
export function startFrameSampling() {
  if (frameLoop || !enabled || typeof requestAnimationFrame !== "function") return false;
  lastFrame = 0;
  const tick = (time) => {
    if (!enabled) { frameLoop = 0; return; }
    const gap = lastFrame ? time - lastFrame : 0;
    lastFrame = time;
    if (gap > 0 && gap <= FRAME_IDLE_GAP) perfSample("frameGap", gap);
    frameLoop = requestAnimationFrame(tick);
  };
  frameLoop = requestAnimationFrame(tick);
  return true;
}

export function stopFrameSampling() {
  if (!frameLoop) return false;
  if (typeof cancelAnimationFrame === "function") cancelAnimationFrame(frameLoop);
  frameLoop = 0;
  lastFrame = 0;
  return true;
}

export function frameStats() {
  return summarize(samples.get("frameGap") || []);
}

export function perfBegin(name) {
  if (!enabled) return noop;
  const start = now();
  return () => pushTiming(name, now() - start);
}

export function perfTime(name, run) {
  const end = perfBegin(name);
  try {
    return run();
  } finally {
    end();
  }
}

export function perfMark(name) {
  if (!enabled) return;
  marks.set(name, now());
}

/** Milliseconds since a mark, recorded under `label`. Returns null when the mark is missing. */
export function perfSince(name, label = name + ":elapsed") {
  if (!enabled) return null;
  const start = marks.get(name);
  if (start == null) return null;
  const ms = now() - start;
  pushTiming(label, ms);
  return ms;
}

export function perfClearMark(name) {
  marks.delete(name);
}

function pushTiming(name, ms) {
  if (!Number.isFinite(ms) || ms < 0) return;
  let list = timings.get(name);
  if (!list) { list = []; timings.set(name, list); }
  list.push(ms);
  if (list.length > RING) list.splice(0, list.length - RING);
}

function summarize(list) {
  if (!list.length) return { count: 0, last: 0, p50: 0, p95: 0, max: 0 };
  const sorted = [...list].sort((a, b) => a - b);
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  const round = (value) => Math.round(value * 100) / 100;
  return {
    count: sorted.length,
    last: round(list[list.length - 1]),
    p50: round(pick(0.5)),
    p95: round(pick(0.95)),
    max: round(sorted[sorted.length - 1]),
  };
}

/** Plain snapshot so a baseline can be copied out of the console or a test. */
export function perfSnapshot() {
  const timing = {};
  for (const [name, list] of timings) timing[name] = summarize(list);
  const sampleSummary = {};
  for (const [name, list] of samples) sampleSummary[name] = summarize(list);
  return {
    enabled,
    counters: Object.fromEntries(counters),
    bytes: Object.fromEntries(byteTotals),
    timings: timing,
    samples: sampleSummary,
  };
}

export function resetPerf() {
  counters.clear();
  byteTotals.clear();
  timings.clear();
  samples.clear();
  marks.clear();
  renderOverlay();
}

function whenDomReady(run) {
  if (typeof document === "undefined") return;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run, { once: true });
  else run();
}

/** Download the current snapshot as JSON so it can be fed to perf-summarize. */
export function savePerfSnapshot(filename) {
  if (typeof document === "undefined" || typeof URL?.createObjectURL !== "function") return false;
  const name = filename || `perf-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const snapshot = perfSnapshot();
  const blob = new Blob([JSON.stringify(snapshot, null, 2) + "\n"], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  link.style.display = "none";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

export function installPerfOverlay() {
  if (!enabled || typeof document === "undefined" || overlay) return overlay;
  const panel = document.createElement("section");
  panel.setAttribute("aria-label", "Performance counters");
  panel.style.cssText = [
    "position:fixed", "z-index:2147483000", "right:10px", "bottom:10px",
    "min-width:196px", "max-width:280px", "padding:8px 10px", "border-radius:8px",
    "background:#0b1220ee", "color:#d8e2f3", "font:11px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace",
    "box-shadow:0 6px 24px #0009", "pointer-events:auto",
  ].join(";");

  const header = document.createElement("header");
  header.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;color:#f4e7c3";
  const title = document.createElement("strong");
  title.textContent = "Perf";
  const actions = document.createElement("span");
  actions.style.cssText = "display:flex;gap:4px";
  const buttonStyle = "font:inherit;padding:0 4px;border:0;border-radius:3px;background:#ffffff18;color:inherit;cursor:pointer";
  const save = document.createElement("button");
  save.type = "button";
  save.textContent = "Save";
  save.setAttribute("aria-label", "Download a snapshot of these counters");
  save.style.cssText = buttonStyle;
  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Reset";
  reset.style.cssText = buttonStyle;
  const close = document.createElement("button");
  close.type = "button";
  close.textContent = "×";
  close.setAttribute("aria-label", "Disable performance overlay");
  close.style.cssText = buttonStyle;
  save.addEventListener("click", () => savePerfSnapshot());
  reset.addEventListener("click", resetPerf);
  close.addEventListener("click", () => disablePerf());
  actions.append(save, reset, close);
  header.append(title, actions);

  const body = document.createElement("div");
  body.setAttribute("data-perf", "body");
  panel.append(header, body);
  document.body.append(panel);
  overlay = panel;
  renderOverlay();
  overlayTimer = setInterval(renderOverlay, 500);
  return panel;
}

function stopOverlay() {
  if (overlayTimer) {
    clearInterval(overlayTimer);
    overlayTimer = 0;
  }
  overlay?.remove?.();
  overlay = null;
}

function overlayRow(label, value) {
  const row = document.createElement("div");
  row.style.cssText = "display:flex;justify-content:space-between;gap:10px";
  const key = document.createElement("span");
  key.textContent = label;
  key.style.cssText = "color:#9fb0c9";
  const number = document.createElement("b");
  number.textContent = value;
  number.style.cssText = "font-weight:600;color:#f4e7c3";
  row.append(key, number);
  return row;
}

function timingText(summary) {
  if (!summary.count) return "—";
  return `p50 ${summary.p50} · p95 ${summary.p95} ms`;
}

function bytesText(value) {
  if (!value) return "0 B";
  return value >= 1024 ? `${(value / 1024).toFixed(1)} KB` : `${Math.round(value)} B`;
}

function renderOverlay() {
  if (!overlay) return;
  if (!overlay.isConnected) { stopOverlay(); return; }
  const body = overlay.querySelector('[data-perf="body"]');
  if (!body) return;
  const rows = [];
  const counterRow = (label, name) => rows.push(overlayRow(label, String(counters.get(name) || 0)));
  counterRow("redraw", "redraw");
  counterRow("soft redraw", "softRedraw");
  counterRow("camera", "camera");
  counterRow("canvas", "canvas");
  counterRow("paint", "paint");
  counterRow("camera reraster", "cameraReraster");
  counterRow("camera drag reraster", "cameraRerasterDrag");
  counterRow("camera reuse", "cameraScrollReuse");
  counterRow("board rebuild", "boardCacheMiss");
  counterRow("board pan rebuild", "boardPanRebuild");
  counterRow("state apply", "applyState");
  counterRow("cue sync", "cues");
  counterRow("WS messages", "wsMessages");
  counterRow("state updates", "wsState");
  counterRow("patches", "wsPatch");
  counterRow("patch recovery", "patchRecovery");
  counterRow("saves", "saves");
  rows.push(overlayRow("WS bytes", bytesText(byteTotals.get("wsBytes") || 0)));
  rows.push(overlayRow("save bytes", bytesText(byteTotals.get("saveBytes") || 0)));
  for (const name of ["redraw", "softRedraw", "paint", "applyState", "cues"]) {
    const summary = summarize(timings.get(name) || []);
    rows.push(overlayRow(name + " time", timingText(summary)));
  }
  const frames = frameStats();
  rows.push(overlayRow("frame p95", frames.count ? `${frames.p95} ms` : "—"));
  body.replaceChildren(...rows);
}

if (enabled) {
  startFrameSampling();
  whenDomReady(() => installPerfOverlay());
}
