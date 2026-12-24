import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile, readdir} from 'node:fs/promises';
import {sessionRequest} from '../worker/session.mjs';
import {commitRoomState, sceneFields} from '../dist/room-state.mjs';
import {newBattle} from '../dist/combat.mjs';
import {trainingMap, trainingActors} from '../dist/encounters.mjs';

// A floor the party has left keeps its own scenery in the save. The server must accept every
// field the client keeps there, or the room stops saving once someone changes a floor and moves on.
const db = new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys=ON');
for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter((name) => name.endsWith('.sql')).sort()) {
  db.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}
const DB = {
  prepare(sql) {
    let args = [];
    return {
      bind(...values) {args = values.map((value) => value instanceof ArrayBuffer ? new Uint8Array(value) : value); return this;},
      async first(key) {const row = db.prepare(sql).get(...args); return key ? row?.[key] ?? null : row ?? null;},
      async all() {return {results: db.prepare(sql).all(...args)};},
      async run() {return {meta: {changes: Number(db.prepare(sql).run(...args).changes)}};}
    };
  },
  async batch(items) {
    db.exec('BEGIN');
    try {
      const result = [];
      for (const item of items) result.push(await item.run());
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  },
};
const env = {DB}, origin = 'https://wayfarer.test', jar = new Map();

async function api(path, {method = 'GET', body} = {}) {
  const cookie = [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const response = await sessionRequest(new Request(origin + path, {
    method,
    headers: {Origin: origin, ...(cookie ? {Cookie: cookie} : {}), ...(body ? {'Content-Type': 'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined,
  }), env);
  for (const header of response.headers.getSetCookie()) {
    const [pair] = header.split(';'), at = pair.indexOf('=');
    jar.set(pair.slice(0, at), pair.slice(at + 1));
  }
  return response;
}

const controller = crypto.randomUUID();
const start = {room: {name: 'Scene save QA'}, battle: {...newBattle(), actors: trainingActors()}};
const created = await (await api('/api/sessions', {method: 'POST', body: {controller, map: trainingMap, state: start}})).json();
const room = '/api/sessions/' + created.id;
let revision = created.revision;

/** Change one scene field on a floor, move the party to another floor, and save. */
async function leaveFloorWith(field, value) {
  const current = (await (await api(room)).json());
  revision = current.revision;
  const first = {...trainingMap, key: 'floor-one'}, second = {...trainingMap, key: 'floor-two'};
  const battle = {...newBattle(), actors: trainingActors(), [field]: value};
  const onFirst = commitRoomState({room: current.state.room}, first, battle);
  const actors = onFirst.battle.actors.map((actor) => ({...actor, sceneKey: second.key}));
  const state = commitRoomState(onFirst, second, {...newBattle(), actors});
  assert.ok(Object.hasOwn(state.world.maps[first.key].environment, field), field + ' is kept with the floor left behind');
  return api(room, {method: 'PUT', body: {controller, revision, state}});
}

// Values only need the right shape where the server checks one.
const sample = (field) => field === 'wallData' ? {walls: [], doors: []} :
  field === 'terrain' || field === 'fogSettings' ? {} : {'3:4': true};

for (const field of sceneFields) {
  const response = await leaveFloorWith(field, sample(field));
  assert.equal(response.status, 200, `saving after leaving a floor with "${field}": ${await response.text()}`);
}

const unknown = await api(room, {method: 'PUT', body: {controller, revision: revision + 1, state: {
  ...start, currentMap: trainingMap, world: {version: 1, maps: {elsewhere: {environment: {notASceneField: true}}}},
}}});
assert.equal(unknown.status, 400, 'a field the client never keeps is still refused');

console.log(`Saves with all ${sceneFields.length} kept floor fields accepted; unknown fields refused.`);
