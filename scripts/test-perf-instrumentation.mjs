import assert from 'node:assert/strict';
import {
  disablePerf, enablePerf, perfBegin, perfBytes, perfCount, perfEnabled,
  perfMark, perfSample, perfSince, perfSnapshot, perfTime, resetPerf,
  savePerfSnapshot, startFrameSampling,
} from '../dist/perf.mjs';

assert.equal(perfEnabled(), false, 'instrumentation must be opt-in');
assert.equal(savePerfSnapshot(), false, 'saving is a no-op outside a browser');
assert.equal(startFrameSampling(), false, 'frame sampling needs requestAnimationFrame');
perfCount('ignored');
perfBytes('ignored', 100);
perfSample('ignored', 100);
perfTime('ignored', () => 1);
perfMark('ignored');
assert.deepEqual(perfSnapshot(), {
  enabled: false, counters: {}, bytes: {}, timings: {}, samples: {},
}, 'disabled instrumentation records nothing');

enablePerf({ overlay: false });
try {
  assert.equal(perfEnabled(), true);

  perfCount('redraw');
  perfCount('redraw');
  perfCount('paint', 3);
  perfBytes('wsBytes', 2048);
  perfBytes('wsBytes', 1024);
  perfBytes('wsBytes', 0);
  perfSample('wsBytes', 2048);
  perfSample('wsBytes', 1024);

  const end = perfBegin('paint');
  end();
  perfTime('applyState', () => {});
  perfMark('input');
  assert.ok(perfSince('input', 'inputToPaint') >= 0);
  assert.equal(perfSince('missing'), null);

  const snapshot = perfSnapshot();
  assert.equal(snapshot.enabled, true);
  assert.equal(snapshot.counters.redraw, 2);
  assert.equal(snapshot.counters.paint, 3);
  assert.equal(snapshot.bytes.wsBytes, 3072);
  assert.equal(snapshot.samples.wsBytes.count, 2);
  assert.equal(snapshot.samples.wsBytes.max, 2048);
  assert.equal(snapshot.timings.paint.count, 1);
  assert.equal(snapshot.timings.applyState.count, 1);
  assert.equal(snapshot.timings.inputToPaint.count, 1);
  for (const summary of [...Object.values(snapshot.timings), ...Object.values(snapshot.samples)]) {
    assert.ok(summary.p50 <= summary.max);
    assert.ok(summary.p95 <= summary.max);
    assert.ok(summary.last >= 0);
  }

  resetPerf();
  assert.deepEqual(perfSnapshot().counters, {});
  assert.deepEqual(perfSnapshot().bytes, {});
  assert.deepEqual(perfSnapshot().timings, {});
  assert.deepEqual(perfSnapshot().samples, {});
} finally {
  disablePerf({ persist: false });
}

assert.equal(perfEnabled(), false, 'disable turns instrumentation off again');
console.log('Performance instrumentation is opt-in, inert when off, and summarizes counters, bytes, and timings.');
