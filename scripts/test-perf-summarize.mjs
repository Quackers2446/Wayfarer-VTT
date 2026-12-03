import assert from 'node:assert/strict';
import { parseFanoutLog, renderMarkdown, stats, summarizeRun } from './perf-summarize.mjs';

assert.equal(stats([]), null);
assert.deepEqual(stats([10, 20, 30, 40]), {
  count: 4, median: 25, p50: 20, p95: 40, max: 40, mean: 25,
});

const fanoutText = [
  '[wayfarer-room-sync] {"perf":"room-sync","sessionId":"room-1","kind":"state","revision":1,"d1Reads":1,"bytes":100,"ms":10}',
  '{"logs":[{"level":"log","message":["{\\"perf\\":\\"room-sync\\",\\"sessionId\\":\\"room-1\\",\\"kind\\":\\"state\\",\\"revision\\":2,\\"d1Reads\\":1,\\"bytes\\":200,\\"ms\\":20}"]}]}',
  '{"perf":"room-sync","sessionId":"room-1","kind":"state","revision":2,"d1Reads":1,"bytes":200,"ms":20}',
  '{"perf":"room-sync","sessionId":"room-1","kind":"state","revision":3,"d1Reads":1,"bytes":300,"ms":30}',
].join('\n');

const records = parseFanoutLog(fanoutText);
assert.equal(records.length, 3, 'repeated notifications for the same revision are deduplicated');
assert.deepEqual(records.map(record => record.revision), [1, 2, 3]);

const snapshot = {
  enabled: true,
  counters: { wsState: 4, redraw: 4, camera: 4, canvas: 4, paint: 8, applyState: 4, cues: 4, saves: 2, wsMessages: 6,
    cameraReraster: 10, cameraRerasterDrag: 7, cameraScrollReuse: 30, cameraOverlayRepaint: 5, boardCacheHit: 34, boardCacheMiss: 10, boardPanRebuild: 7, boardKeyRebuild: 3 },
  timings: {
    redraw: { count: 4, p50: 12, p95: 20, last: 12, max: 20 },
    paint: { count: 8, p50: 4, p95: 9, last: 4, max: 9 },
    applyState: { count: 4, p50: 3, p95: 7, last: 3, max: 7 },
    cues: { count: 4, p50: 1, p95: 2, last: 1, max: 2 },
  },
  samples: {
    saveBytes: { count: 2, median: 800, p50: 800, p95: 900, last: 900, max: 900 },
    wsBytes: { count: 6, median: 220, p50: 220, p95: 300, last: 300, max: 300 },
  },
  bytes: { saveBytes: 1700, wsBytes: 1320 },
};

const summary = summarizeRun({
  snapshot,
  fanout: records,
  snapshotBytes: 180000,
  label: 'Desktop normal',
  device: 'Desktop',
  network: 'No throttling',
  manual: { inputP50: 42, inputP95: 88, allyP50: 210, allyP95: 640, cueP50: 60, cueP95: 120, frameP95: 14, conflicts: 0 },
});

assert.equal(summary.perState.redraw, 1);
assert.equal(summary.perState.paint, 2);
assert.equal(summary.fanout.count, 3);
assert.equal(summary.fanout.d1Reads, 3);
assert.equal(summary.fanout.bytes.median, 200);
assert.equal(summary.fanout.bytes.p95, 300);
assert.equal(summary.fanout.ms.median, 20);
assert.equal(summary.render.cameraRerasterDrag, 7);
assert.equal(summary.render.boardPanRebuild, 7);

const markdown = renderMarkdown(summary);
assert.match(markdown, /### Desktop normal/);
assert.match(markdown, /\| `redraw` per remote update \| 1\.00 \|/);
assert.match(markdown, /\| `paint` per remote update \| 2\.00 \|/);
assert.match(markdown, /\| Broadcast bytes median \/ p95 \| 200 B \/ 300 B \|/);
assert.match(markdown, /\| Save bytes median \/ p95 \| 800 B \/ 900 B \|/);
assert.match(markdown, /\| D1 reads for fanout \| 3 over 3 notifies \|/);
assert.match(markdown, /\| Camera rerasters \(drag \/ total\) \| 7 \/ 10 \|/);
assert.match(markdown, /\| Board rebuilds \(pan \/ state\) \| 7 \/ 3 \|/);
assert.match(markdown, /\| Largest fogged snapshot \| 175\.8 KB \|/);
assert.match(markdown, /\| Input → visible movement p50 \/ p95 \| 42 \/ 88 ms \|/);

const auto = summarizeRun({
  snapshot: {
    ...snapshot,
    snapshotBytes: 190000,
    samples: { ...snapshot.samples, frameGap: { count: 300, p50: 12, p95: 17, last: 17, max: 20 } },
  },
  fanout: records,
  label: 'Auto',
});
assert.equal(auto.snapshotBytes, 190000, 'saved snapshot size is used without a flag');
assert.equal(auto.manual.frameP95, 17, 'frame p95 is read from the saved sample');

const clientOnly = summarizeRun({
  snapshot: {
    ...snapshot,
    samples: {
      ...snapshot.samples,
      stateBytes: { count: 4, median: 420, p50: 420, p95: 900, last: 900, max: 900 },
    },
  },
  label: 'Client only',
});
assert.equal(clientOnly.fanout.bytes.median, 420, 'client state-byte samples stand in for the fanout log');
assert.equal(clientOnly.fanout.count, 0);
assert.equal(clientOnly.snapshotBytes, 900, 'largest state message is the default snapshot size');

console.log('Perf summarizer parses tail output, deduplicates revisions, and renders the baseline table.');
