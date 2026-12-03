/**
 * Turn a client `perfSnapshot()` plus `wrangler tail` output into one results
 * block for PERF_BASELINE.md.
 *
 * Usage:
 *   node scripts/perf-summarize.mjs --snapshot perf-runs/desktop-normal.json \
 *     --fanout perf-runs/desktop-normal-room-sync.log \
 *     --label "Desktop normal" --device Desktop --network "No throttling" \
 *     --input-p50 42 --input-p95 88 --ally-p50 210 --ally-p95 640 \
 *     --cue-p50 60 --cue-p95 120 --frame-p95 14 --conflicts 0 --snapshot-bytes 184320 \
 *     --out perf-runs/desktop-normal.md
 */

import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

function round(value, digits = 2) {
  return Math.round(value * 10 ** digits) / 10 ** digits;
}

export function stats(values) {
  const list = values.filter((value) => Number.isFinite(value));
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const mean = list.reduce((sum, value) => sum + value, 0) / list.length;
  return {
    count: sorted.length,
    median: round(median),
    p50: round(at(0.5)),
    p95: round(at(0.95)),
    max: round(sorted[sorted.length - 1]),
    mean: round(mean),
  };
}

/**
 * Accepts `wrangler tail --format pretty` text, `--format json` NDJSON, or a
 * file containing only the raw log lines. Deduplicates repeated notifications
 * for the same session/revision/kind.
 */
export function parseFanoutLog(text) {
  const records = [];
  const seen = new Set();
  const add = (record) => {
    if (!record || record.perf !== "room-sync") return;
    const key = `${record.sessionId ?? ""}|${record.revision ?? ""}|${record.kind ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    records.push(record);
  };
  const visit = (value) => {
    if (value == null) return;
    if (typeof value === "string") {
      if (!value.includes("perf")) return;
      const text = value.includes('\\"') ? value.replace(/\\"/g, '"') : value;
      const start = text.indexOf("{");
      const end = text.lastIndexOf("}");
      if (start < 0 || end <= start) return;
      try { add(JSON.parse(text.slice(start, end + 1))); } catch { /* not our line */ }
      return;
    }
    if (typeof value === "object") {
      if (value.perf === "room-sync") { add(value); return; }
      for (const child of Object.values(value)) visit(child);
    }
  };
  for (const line of String(text).split(/\r?\n/)) {
    if (!line.trim()) continue;
    let parsed;
    try { parsed = JSON.parse(line); } catch { /* pretty format */ }
    if (parsed) { visit(parsed); continue; }
    if (!line.includes("perf")) continue;
    const text = line.includes('\\"') ? line.replace(/\\"/g, '"') : line;
    const start = text.indexOf('{"perf":"room-sync"');
    if (start < 0) continue;
    const end = text.lastIndexOf("}");
    try { add(JSON.parse(text.slice(start, end + 1))); } catch { /* ignore */ }
  }
  return records;
}

export function summarizeRun({
  snapshot, fanout = [], snapshotBytes = null, manual = {}, label = "Run",
  device = "", network = "", notes = "",
}) {
  const counters = snapshot?.counters ?? {};
  const timings = snapshot?.timings ?? {};
  const samples = snapshot?.samples ?? {};
  const bytes = snapshot?.bytes ?? {};
  const states = counters.wsState || 0;
  const perState = (name) => states ? round((counters[name] || 0) / states) : null;

  const fanoutRevisions = fanout.filter((record) => Number.isFinite(record.revision));
  const fanoutBytes = stats(fanoutRevisions.map((record) => record.bytes));
  const fanoutMs = stats(fanoutRevisions.map((record) => record.ms));
  const d1Reads = fanoutRevisions.reduce((sum, record) => sum + (Number(record.d1Reads) || 0), 0);

  const saveSamples = samples.saveBytes ?? null;
  const saveFallback = counters.saves && bytes.saveBytes
    ? { count: counters.saves, median: round(bytes.saveBytes / counters.saves), p95: null, max: null, mean: round(bytes.saveBytes / counters.saves) }
    : null;

  return {
    label,
    device,
    network,
    notes,
    snapshotBytes: Number.isFinite(snapshotBytes) ? snapshotBytes
      : (Number.isFinite(snapshot?.snapshotBytes) ? snapshot.snapshotBytes
        : (samples.stateBytes?.max ?? null)),
    counters,
    timings,
    samples,
    states,
    perState: {
      redraw: perState("redraw"),
      camera: perState("camera"),
      canvas: perState("canvas"),
      paint: perState("paint"),
      applyState: perState("applyState"),
      cues: perState("cues"),
    },
    render: {
      cameraReraster: counters.cameraReraster || 0,
      cameraRerasterDrag: counters.cameraRerasterDrag || 0,
      cameraScrollReuse: counters.cameraScrollReuse || 0,
      cameraOverlayRepaint: counters.cameraOverlayRepaint || 0,
      boardCacheHit: counters.boardCacheHit || 0,
      boardCacheMiss: counters.boardCacheMiss || 0,
      boardPanRebuild: counters.boardPanRebuild || 0,
      boardKeyRebuild: counters.boardKeyRebuild || 0,
    },
    fanout: {
      count: fanoutRevisions.length,
      d1Reads,
      bytes: fanoutBytes ?? samples.stateBytes ?? null,
      ms: fanoutMs,
    },
    saveBytes: saveSamples ?? saveFallback,
    manual: {
      ...manual,
      frameP95: manual.frameP95 ?? (samples.frameGap?.p95 > 0 ? samples.frameGap.p95 : null),
    },
  };
}

function formatDuration(statsValue) {
  return statsValue ? `${statsValue.median} / ${statsValue.p95 ?? "—"} ms` : "—";
}

function formatPair(p50, p95, unit = "ms") {
  if (p50 == null && p95 == null) return "—";
  return `${p50 ?? "—"} / ${p95 ?? "—"} ${unit}`;
}

function formatBytes(value) {
  if (value == null) return "—";
  return value >= 1024 ? `${(value / 1024).toFixed(1)} KB` : `${Math.round(value)} B`;
}

function formatBytePair(statsValue) {
  if (!statsValue) return "—";
  return `${formatBytes(statsValue.median)} / ${formatBytes(statsValue.p95)}`;
}

function formatRatio(value) {
  return value == null ? "—" : value.toFixed(2);
}

function valueOrDash(value) {
  return value == null || value === "" ? "—" : value;
}

export function renderMarkdown(summary) {
  const { manual, perState, timings, fanout, saveBytes, snapshotBytes, render } = summary;
  const rows = [
    ["Device / network", `${valueOrDash(summary.device)} / ${valueOrDash(summary.network)}`],
    ["State updates received", summary.states || "—"],
    ["Input → visible movement p50 / p95", formatPair(manual.inputP50, manual.inputP95)],
    ["Action → ally-visible p50 / p95", formatPair(manual.allyP50, manual.allyP95)],
    ["Cue → damage p50 / p95", formatPair(manual.cueP50, manual.cueP95)],
    ["Frame time p95 during burst", manual.frameP95 == null ? "—" : `${manual.frameP95} ms`],
    ["`redraw` per remote update", formatRatio(perState.redraw)],
    ["`camera` per remote update", formatRatio(perState.camera)],
    ["`canvas` per remote update", formatRatio(perState.canvas)],
    ["`paint` per remote update", formatRatio(perState.paint)],
    ["Camera rerasters (drag / total)", render ? `${render.cameraRerasterDrag} / ${render.cameraReraster}` : "—"],
    ["Camera scroll reuse (drag / total)", render ? `${render.cameraScrollReuse} / ${render.cameraScrollReuse + render.cameraOverlayRepaint}` : "—"],
    ["Board background cache hits / misses", render ? `${render.boardCacheHit} / ${render.boardCacheMiss}` : "—"],
    ["Board rebuilds (pan / state)", render ? `${render.boardPanRebuild} / ${render.boardKeyRebuild}` : "—"],
    ["`applyState` p50 / p95", formatPair(timings.applyState?.p50, timings.applyState?.p95)],
    ["`paint` p50 / p95", formatPair(timings.paint?.p50, timings.paint?.p95)],
    ["`cues` p50 / p95", formatPair(timings.cues?.p50, timings.cues?.p95)],
    ["Broadcast bytes median / p95", formatBytePair(fanout.bytes)],
    ["Broadcast fanout ms median / p95", formatDuration(fanout.ms)],
    ["Save bytes median / p95", formatBytePair(saveBytes)],
    ["D1 reads for fanout", fanout.count ? `${fanout.d1Reads} over ${fanout.count} notifies` : "—"],
    ["Save conflicts in 100 forced conflicts", valueOrDash(manual.conflicts)],
    ["Largest fogged snapshot", formatBytes(snapshotBytes)],
    ["Notes", valueOrDash(summary.notes)],
  ];
  const lines = [
    `### ${summary.label}`,
    "",
    "| Measure | Value |",
    "|---|---|",
    ...rows.map(([measure, value]) => `| ${measure} | ${value} |`),
  ];
  return lines.join("\n") + "\n";
}

function option(args, name, fallback = null) {
  const index = args.indexOf(name);
  return index >= 0 && index + 1 < args.length ? args[index + 1] : fallback;
}

function numberOption(args, name) {
  const value = option(args, name);
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function slug(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "run";
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--help") || args.includes("-h")) {
    console.log("Usage: node scripts/perf-summarize.mjs --snapshot <file> [--fanout <file>] [--label text] [--out <file>] [--append <file>] [--json]");
    return;
  }
  const snapshotPath = option(args, "--snapshot");
  if (!snapshotPath) {
    console.error("Missing --snapshot. Run with --help for usage.");
    process.exitCode = 2;
    return;
  }

  const snapshot = JSON.parse(await readFile(snapshotPath, "utf8"));
  const fanoutPath = option(args, "--fanout");
  const fanoutText = fanoutPath ? await readFile(fanoutPath, "utf8") : "";
  const label = option(args, "--label", basename(snapshotPath).replace(/\.json$/i, ""));

  const summary = summarizeRun({
    snapshot,
    fanout: fanoutText ? parseFanoutLog(fanoutText) : [],
    snapshotBytes: numberOption(args, "--snapshot-bytes"),
    label,
    device: option(args, "--device", ""),
    network: option(args, "--network", ""),
    notes: option(args, "--notes", ""),
    manual: {
      inputP50: numberOption(args, "--input-p50"),
      inputP95: numberOption(args, "--input-p95"),
      allyP50: numberOption(args, "--ally-p50"),
      allyP95: numberOption(args, "--ally-p95"),
      cueP50: numberOption(args, "--cue-p50"),
      cueP95: numberOption(args, "--cue-p95"),
      frameP95: numberOption(args, "--frame-p95"),
      conflicts: numberOption(args, "--conflicts"),
    },
  });

  if (args.includes("--json")) {
    process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
  } else {
    process.stdout.write(renderMarkdown(summary));
  }

  const defaultJson = join(dirname(snapshotPath), slug(label) + "-summary.json");
  await writeFile(defaultJson, JSON.stringify(summary, null, 2) + "\n");
  const out = option(args, "--out");
  if (out) await writeFile(out, renderMarkdown(summary));

  const append = option(args, "--append");
  if (append) {
    let existing = "";
    try { existing = await readFile(append, "utf8"); } catch { /* new file */ }
    await writeFile(append, existing.replace(/\s*$/, "") + (existing.trim() ? "\n\n" : "") + renderMarkdown(summary));
  }

  if (!args.includes("--json")) {
    console.error(`\nSummary JSON: ${defaultJson}${out ? `\nMarkdown: ${out}` : ""}${append ? `\nAppended: ${append}` : ""}`);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  await main();
}
