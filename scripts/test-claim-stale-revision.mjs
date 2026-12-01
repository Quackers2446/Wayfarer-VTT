import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { sessionRequest } from '../worker/session.mjs';
import { trainingMap, trainingActors } from '../dist/encounters.mjs';
import { newBattle } from '../dist/combat.mjs';

// A stale save that changes a protected character claim must reconcile at the
// current revision (409) instead of reporting the misleading claim 403. The
// client releases away claims in the background, so that 403 used to repeat on
// every poll and surface as a toast.

const sqlite = new DatabaseSync(':memory:');
for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter(file => file.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}
const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first(column) { const row = sqlite.prepare(sql).get(...values); return column ? row?.[column] ?? null : row ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...values) }; },
      async run() { const result = sqlite.prepare(sql).run(...values); return { meta: { changes: Number(result.changes) } }; },
    };
  },
  async batch(statements) { return Promise.all(statements.map(statement => statement.run())); },
};

const origin = 'https://test.example';
const owner = crypto.randomUUID(), signedIn = crypto.randomUUID();
const now = Date.now();
sqlite.prepare('INSERT INTO account_users (id,google_sub,email,display_name,bio,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
  .run(signedIn, 'google-claim-qa', 'claim-qa@example.com', 'Claim QA', '', now, now);

const cookies = new Map();
async function api(path, method = 'GET', body) {
  const cookie = [...cookies].map(([key, value]) => key + '=' + value).join('; ');
  const response = await sessionRequest(new Request(origin + path, {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  }), { DB });
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const pair = header.split(';')[0], at = pair.indexOf('=');
    cookies.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return response;
}

const actors = trainingActors();
const actorId = actors.find(actor => actor.side === 'party').id;
const map = { ...trainingMap, key: 'qa-claim', module: 'QA', title: 'Claim QA' };
const state = {
  room: { name: 'Claim QA', adventure: 'QA', kind: 'campaign' },
  battle: { ...newBattle(), actors, controllers: { [actorId]: signedIn } },
  alignment: null,
};
const created = await api('/api/sessions', 'POST', { controller: owner, map, state });
assert.equal(created.status, 201, await created.clone().text());
const id = (await created.json()).id, path = '/api/sessions/' + id;

// A legitimate save advances the room revision without touching the claim.
let current = await (await api(path)).json();
const bumped = structuredClone(current.state);
const hero = bumped.battle.actors.find(actor => actor.id === actorId);
hero.hp = Math.max(1, hero.hp - 1);
assert.equal((await api(path, 'PUT', { revision: current.revision, state: bumped })).status, 200);

// Replaying the stale snapshot while dropping a signed-in player's claim is a
// conflict, not a permission failure: the client must reload before retrying.
const stale = structuredClone(current.state);
stale.battle.controllers = {};
const staleWrite = await api(path, 'PUT', { revision: current.revision, state: stale });
assert.equal(staleWrite.status, 409, 'a stale claim change reconciles instead of claiming 403');
assert.deepEqual((await staleWrite.json()).state.battle.controllers, { [actorId]: signedIn });

// At the current revision the same claim change is still refused.
current = await (await api(path)).json();
assert.equal((await api(path, 'PUT', { revision: current.revision, state: stale })).status, 403);

console.log('Stale claim saves reconcile at the current revision; current-revision claim changes stay protected.');
