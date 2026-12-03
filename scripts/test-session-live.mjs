import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
import { sessionLiveUrl } from "../dist/session-live.mjs";
import { STATE_PATCH_PROTOCOL } from "../dist/state-patch.mjs";

// jsdom-free: patch location for the URL helper.
globalThis.location = { protocol: "https:", host: "wayfarer-vtt.pages.dev" };

const url = sessionLiveUrl("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "ffffffff-1111-2222-3333-444444444444");
assert.match(url, /^wss:\/\/wayfarer-vtt\.pages\.dev\/api\/sessions\/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee\/live\?/);
assert.match(url, /controller=ffffffff-1111-2222-3333-444444444444/);

globalThis.location = { protocol: "http:", host: "localhost:8788" };
assert.match(sessionLiveUrl("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "ffffffff-1111-2222-3333-444444444444"), /^ws:\/\/localhost:8788\//);

const live = await readFile(new URL("../dist/session-live.mjs", import.meta.url), "utf8");
assert.match(live, /protocols: \[STATE_PATCH_PROTOCOL\]/, "live sockets advertise state-patch-v1");
assert.match(live, /msg\.type === "patch"/, "live sockets handle patch messages");
assert.equal(STATE_PATCH_PROTOCOL, "state-patch-v1");

const play = await readFile(new URL("../dist/play.mjs", import.meta.url), "utf8");
assert.match(play, /patchRecoveryNeeded = true/, "a gap during recovery queues another fetch");
assert.match(play, /while \(table === connection && connection\.patchRecoveryNeeded\)/, "recovery drains queued gaps");
assert.match(play, /if \(ingested === "queued"\)/, "recovery waits when the snapshot is deferred behind a local save");
const flushStart = play.indexOf("function flushPendingTableState(");
const flushEnd = play.indexOf("\nfunction renderDeferredChrome(", flushStart);
assert.ok(flushStart >= 0 && flushEnd > flushStart);
for (const pendingRemote of [null, { revision: 2 }]) {
  const table = { revision: 2, pendingRemote, pendingPatches: [{ fromRevision: 2, toRevision: 3 }] };
  const replayed = [];
  runInNewContext(play.slice(flushStart, flushEnd) + "\nflushPendingTableState(table);", {
    table, camera: null, replayLivePatches: (connection) => replayed.push(connection),
  });
  assert.deepEqual(replayed, [table], "flush resumes patch replay after a matching save acknowledgment");
  assert.equal(table.pendingRemote, null);
}

console.log("test-session-live: ok");
