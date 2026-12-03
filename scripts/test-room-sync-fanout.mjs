/**
 * Phase 2: save notifies carry the committed snapshot so RoomSync can fan out
 * without a second D1 read. Join/reconnect still load from D1. Only a room-wide
 * broadcast advances the broadcast revision — a join snapshot must not.
 */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { RoomSync } from '../worker/room-sync.mjs';
import { sessionRequest } from '../worker/session.mjs';
import { trainingMap, trainingActors } from '../dist/encounters.mjs';
import { newBattle } from '../dist/combat.mjs';

globalThis.WebSocketRequestResponsePair ??= class {};

const maxMapBytes = 512 * 1024;
const maxStateBytes = 768 * 1024;

const sqlite = new DatabaseSync(':memory:');
for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter((file) => file.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}

let d1Selects = 0;
const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first(column) {
        if (/^\s*SELECT\b/i.test(sql) && /game_sessions/i.test(sql)) d1Selects += 1;
        const row = sqlite.prepare(sql).get(...values);
        return column ? row?.[column] ?? null : row ?? null;
      },
      async all() { return { results: sqlite.prepare(sql).all(...values) }; },
      async run() {
        const result = sqlite.prepare(sql).run(...values);
        return { meta: { changes: Number(result.changes) } };
      },
    };
  },
  async batch(statements) { return Promise.all(statements.map((statement) => statement.run())); },
};

function makeSocket(sessionId) {
  return {
    attachment: { sessionId, controller: crypto.randomUUID() },
    messages: [],
    deserializeAttachment() { return this.attachment; },
    serializeAttachment(attachment) { this.attachment = attachment; },
    send(message) { this.messages.push(JSON.parse(message)); },
  };
}

const sessionId = crypto.randomUUID();
const state = {
  room: { name: 'Fanout QA', adventure: 'QA', kind: 'campaign' },
  battle: { ...newBattle(), actors: trainingActors(), controllers: {} },
  currentMap: { ...trainingMap, key: 'fanout', module: 'QA', title: 'Fanout' },
  alignment: null,
};
sqlite.prepare('INSERT INTO game_sessions (id, map, state, revision) VALUES (?, ?, ?, ?)')
  .run(sessionId, JSON.stringify(state.currentMap), JSON.stringify(state), 3);

const sockets = [makeSocket(sessionId)];

const sync = new RoomSync({
  setWebSocketAutoResponse() {},
  getWebSockets: () => sockets,
  storage: {
    sql: {
      exec(sql, ...bindings) {
        const rows = sql.includes('CREATE TABLE') ? (sqlite.exec(sql), []) : sqlite.prepare(sql).all(...bindings);
        return { toArray: () => rows };
      },
    },
  },
}, { DB, PERF_LOG: '1' });

const logs = [];
const originalLog = console.log;
console.log = (...args) => {
  logs.push(args.map(String).join(' '));
};

d1Selects = 0;
sockets[0].messages.length = 0;
const next = structuredClone(state);
next.battle.actors[0].hp = Math.max(1, next.battle.actors[0].hp - 1);
await sync.handleNotify({
  sessionId,
  kind: 'state',
  revision: 4,
  state: next,
  hasArtwork: false,
});
console.log = originalLog;

const fanout = sockets[0].messages.find((message) => message.type === 'state');
assert.ok(fanout, 'RoomSync broadcasts the supplied snapshot');
assert.equal(fanout.revision, 4);
assert.equal(fanout.state.battle.actors[0].hp, next.battle.actors[0].hp);
assert.equal(d1Selects, 0, 'committed-state notify must not read game_sessions');
assert.match(logs.at(-1) ?? '', /"d1Reads":0/);
assert.match(logs.at(-1) ?? '', /"fallback":"cold"/);
assert.equal(sync._lastBroadcastRevision, 4);

sockets[0].serializeAttachment({
  ...sockets[0].deserializeAttachment(),
  protocols: ['state-patch-v1'],
});
const patched = structuredClone(next);
patched.battle.actors[0].x += 1;
sockets[0].messages.length = 0;
await sync.handleNotify({
  sessionId,
  kind: 'state',
  revision: 5,
  state: patched,
  hasArtwork: false,
});
const patchMsg = sockets[0].messages.find((message) => message.type === 'patch');
assert.ok(patchMsg, 'consecutive combat updates send a patch to supporting sockets');
assert.equal(patchMsg.fromRevision, 4);
assert.equal(patchMsg.toRevision, 5);
assert.equal(sync._lastBroadcastRevision, 5);

const legacy = makeSocket(sessionId);
sockets.push(legacy);
const again = structuredClone(patched);
again.battle.actors[0].hp = Math.max(1, again.battle.actors[0].hp - 1);
sockets[0].messages.length = 0;
legacy.messages.length = 0;
await sync.handleNotify({
  sessionId,
  kind: 'state',
  revision: 6,
  state: again,
  hasArtwork: false,
});
assert.ok(sockets[0].messages.some((message) => message.type === 'patch' && message.toRevision === 6));
assert.ok(legacy.messages.some((message) => message.type === 'state' && message.revision === 6),
  'sockets without patch support still receive full snapshots');

sockets[0].messages.length = 0;
d1Selects = 0;
await sync.handleNotify({
  sessionId,
  kind: 'state',
  revision: 3,
  state,
  hasArtwork: false,
});
assert.equal(sockets[0].messages.length, 0, 'stale revision notifies are ignored');
assert.equal(d1Selects, 0);

sockets[0].messages.length = 0;
legacy.messages.length = 0;
d1Selects = 0;
sqlite.prepare('UPDATE game_sessions SET state=?, revision=? WHERE id=?')
  .run(JSON.stringify(again), 7, sessionId);
await sync.handleNotify({ sessionId, kind: 'state', revision: 7 });
assert.equal(d1Selects, 1, 'legacy notifies without state still fall back to D1');
assert.ok(
  sockets[0].messages.some((message) => message.type === 'patch' && message.toRevision === 7)
    || legacy.messages.some((message) => message.type === 'state' && message.revision === 7),
);

// Join race: D1 already has revision 8 while a connected peer is still on 7.
const raceId = crypto.randomUUID();
const raceSockets = [];
const raceSync = new RoomSync({
  setWebSocketAutoResponse() {},
  getWebSockets: () => raceSockets,
  storage: {
    sql: {
      exec(sql, ...bindings) {
        const rows = sql.includes('CREATE TABLE') ? (sqlite.exec(sql), []) : sqlite.prepare(sql).all(...bindings);
        return { toArray: () => rows };
      },
    },
  },
}, { DB });
const connected = makeSocket(raceId);
raceSockets.push(connected);
const at7 = structuredClone(state);
at7.battle.actors[0].hp = 7;
await raceSync.handleNotify({
  sessionId: raceId,
  kind: 'state',
  revision: 7,
  state: at7,
  hasArtwork: false,
});
assert.equal(raceSync._lastBroadcastRevision, 7);

const at8 = structuredClone(at7);
at8.battle.actors[0].hp = 8;
sqlite.prepare('INSERT INTO game_sessions (id, map, state, revision) VALUES (?, ?, ?, ?)')
  .run(raceId, JSON.stringify(at8.currentMap), JSON.stringify(at8), 8);

const joiner = makeSocket(raceId);
raceSockets.push(joiner);
connected.messages.length = 0;
await raceSync.sendSnapshot(joiner);
assert.equal(joiner.messages.find((message) => message.type === 'state')?.revision, 8);
assert.equal(raceSync._lastBroadcastRevision, 7, 'join snapshot must not advance the room broadcast revision');
assert.equal(connected.messages.length, 0, 'join recovery is per-socket');

connected.messages.length = 0;
joiner.messages.length = 0;
await raceSync.handleNotify({
  sessionId: raceId,
  kind: 'state',
  revision: 8,
  state: at8,
  hasArtwork: false,
});
assert.equal(
  connected.messages.find((message) => message.type === 'state')?.revision,
  8,
  'save notify must still room-broadcast after a joiner already loaded the same revision from D1',
);
assert.equal(raceSync._lastBroadcastRevision, 8);

// Worker save path must hand RoomSync the committed state.
const notifies = [];
const owner = crypto.randomUUID();
const origin = 'https://test.example';
async function api(path, method = 'GET', body) {
  return sessionRequest(new Request(origin + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), {
    DB,
    ROOM_SYNC: {
      idFromName: (name) => name,
      get() {
        return {
          async fetch(request) {
            notifies.push(await request.json());
            return Response.json({ ok: true });
          },
        };
      },
    },
  });
}

const created = await api('/api/sessions', 'POST', {
  controller: owner,
  map: state.currentMap,
  state: { ...state, room: { name: 'Save Fanout', adventure: 'QA', kind: 'campaign' } },
});
assert.equal(created.status, 201, await created.clone().text());
const createdBody = await created.json();
const path = '/api/sessions/' + createdBody.id;
const current = await (await api(path)).json();
const bumped = structuredClone(current.state);
bumped.battle.actors[0].hp = Math.max(1, bumped.battle.actors[0].hp - 2);
notifies.length = 0;
assert.equal((await api(path, 'PUT', { revision: current.revision, state: bumped, controller: owner })).status, 200);
assert.equal(notifies.length, 1);
assert.equal(notifies[0].kind, 'state');
assert.equal(notifies[0].revision, current.revision + 1);
assert.equal(notifies[0].state.battle.actors[0].hp, bumped.battle.actors[0].hp);
assert.equal(typeof notifies[0].hasArtwork, 'boolean');

// Realistic max-cap live envelope: state.currentMap is also sent as `map`.
function fitJson(build, limit) {
  let low = 0;
  let high = limit;
  let best = build(0);
  while (low <= high) {
    const mid = Math.floor((low + high) / 2);
    const candidate = build(mid);
    const size = new TextEncoder().encode(JSON.stringify(candidate)).length;
    if (size <= limit) {
      best = candidate;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return best;
}

const currentMap = fitJson(
  (pad) => ({
    ...trainingMap,
    key: 'cap',
    module: 'QA',
    title: 'Cap',
    pad: 'm'.repeat(pad),
  }),
  maxMapBytes,
);
const maxState = fitJson(
  (pad) => ({
    room: { name: 'Cap', adventure: 'QA', kind: 'campaign' },
    battle: { ...newBattle(), actors: trainingActors(), controllers: {} },
    currentMap,
    alignment: null,
    pad: 's'.repeat(pad),
  }),
  maxStateBytes,
);
const liveEnvelope = {
  type: 'state',
  revision: 1,
  state: maxState,
  map: maxState.currentMap,
  hasArtwork: false,
};
const envelopeBytes = new TextEncoder().encode(JSON.stringify(liveEnvelope)).length;
const oneMiB = 1024 * 1024;
const thirtyTwoMiB = 32 * 1024 * 1024;
assert.equal(liveEnvelope.map, liveEnvelope.state.currentMap);
assert.ok(
  envelopeBytes > oneMiB,
  `max-cap live envelope must reflect map duplication (got ${envelopeBytes} bytes)`,
);
assert.ok(
  envelopeBytes < thirtyTwoMiB,
  `max-cap live envelope must stay under Cloudflare's 32 MiB received-message limit (got ${envelopeBytes} bytes)`,
);

console.log(
  `RoomSync fanout uses the Worker snapshot (0 D1 reads), keeps join recovery from advancing the broadcast revision, and max-cap live envelopes are ${envelopeBytes} bytes.`,
);
