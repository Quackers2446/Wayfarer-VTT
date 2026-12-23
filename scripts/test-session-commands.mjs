import {createHash} from 'node:crypto';
import {parleyScope} from '../dist/adventure-parley-data.mjs';
/**
 * Phase 4: immutable move command intents, fingerprints, atomic receipts, and
 * Ready/Acting/Done chrome derived from committed battle state.
 */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFile, readdir } from 'node:fs/promises';
import { sessionRequest } from '../worker/session.mjs';
import { cragmawHideoutMap, trainingMap, trainingActors } from '../dist/encounters.mjs';
import {undermountainMap} from '../dist/adventure-library/wdmm/dungeon-level.mjs';
import { makeActor, moveToken, newBattle } from '../dist/combat.mjs';
import { commitRoomState, compactRoomSnapshot, roomBattle, travelExpedition, travelRoom } from '../dist/room-state.mjs';
import {DELVE_BOARD,driftwoodMap} from '../dist/driftwood-tavern.mjs';
import {deeperDelveMap,delveDeparture,delveMap,delvePlan,seedDelve,setDelveReady,setDelveStaying} from '../dist/delve.mjs';
import {delveResult,finishDelve,voteToDescend,voteToExtract} from '../dist/delve-result.mjs';
import {expeditionStateForParties} from '../dist/hub-quests.mjs';
import { arcaneLanding } from '../dist/adventure-library/wdmm/arcane-landing.mjs';
import { gameScreen } from '../dist/game-screen.mjs';
import { writeSession } from '../dist/multiplayer.mjs';
import {
  COMMAND_FORMAT,
  COMMAND_RETRY_MS,
  COMMAND_SKEW_MS,
  createActionCommand,
  createAttackCommand,
  createEndTurnCommand,
  createMoveCommand,
  createSpellCommand,
  encodeCommandIntent,
  fingerprintIntent,
  moveCommandIntent,
  parseCommandId,
  pickNewestSnapshot,
  validateCommandEnvelope,
} from '../dist/session-commands.mjs';

const now = Date.now();
const intentA = moveCommandIntent({ actor: 'hero-1', x: 3, y: 4, createdAt: now });
const intentB = moveCommandIntent({ actor: 'hero-1', x: 4, y: 3, createdAt: now });
assert.equal(intentA.format, COMMAND_FORMAT);
assert.equal(encodeCommandIntent({ b: 1, a: { d: 2, c: 3 } }), '{"a":{"c":3,"d":2},"b":1}');
assert.equal(
  await fingerprintIntent({ z: 1, a: 2, nested: { y: 3, x: 4 } }),
  await fingerprintIntent({ a: 2, nested: { x: 4, y: 3 }, z: 1 }),
  'equivalent intent with reordered keys hashes identically',
);
assert.notEqual(await fingerprintIntent(intentA), await fingerprintIntent(intentB));

const command = createMoveCommand('hero-1', 3, 4, { createdAt: now });
assert.deepEqual(parseCommandId(command.id), { createdAt: now, id: command.id.slice(String(now).length + 1) });
assert.equal(validateCommandEnvelope(command, now).ok, true);
assert.equal(validateCommandEnvelope({ ...command, createdAt: now + 1 }, now).error, 'The command timestamp did not match its id.');
assert.equal(
  validateCommandEnvelope(command, now + COMMAND_RETRY_MS + COMMAND_SKEW_MS).error,
  'The command has expired.',
);
assert.equal(validateCommandEnvelope(command, now - COMMAND_SKEW_MS).ok, true, 'creation within skew of server time is accepted');
assert.equal(
  validateCommandEnvelope(command, now - COMMAND_SKEW_MS - 1).error,
  'The command timestamp is too far in the future.',
);

const sqlite = new DatabaseSync(':memory:');
sqlite.exec('PRAGMA foreign_keys=ON');
for (const file of (await readdir(new URL('../drizzle/', import.meta.url))).filter((file) => file.endsWith('.sql')).sort()) {
  sqlite.exec(await readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8'));
}

const DB = {
  prepare(sql) {
    let values = [];
    return {
      bind(...args) { values = args; return this; },
      async first(column) {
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
  async batch(statements) {
    sqlite.exec('BEGIN');
    try {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  },
};

const env = { DB };
const origin = 'https://test.example';
const controller = crypto.randomUUID();
const cookies = new Map();

function cookieHeader() {
  if (!cookies.size) return '';
  return [...cookies].map(([name, value]) => `${name}=${value}`).join('; ');
}

function storeCookies(response) {
  for (const header of response.headers.getSetCookie?.() ?? []) {
    const [pair] = header.split(';');
    const at = pair.indexOf('=');
    const name = pair.slice(0, at);
    const value = pair.slice(at + 1);
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
  if (!(response.headers.getSetCookie?.() ?? []).length) {
    const cookie = response.headers.get('Set-Cookie');
    if (!cookie) return;
    const [pair] = cookie.split(';');
    const at = pair.indexOf('=');
    const name = pair.slice(0, at);
    const value = pair.slice(at + 1);
    if (value) cookies.set(name, value);
    else cookies.delete(name);
  }
}

async function api(path, method = 'GET', body) {
  const request = new Request(origin + path, {
    method,
    headers: {
      Origin: origin,
      'Content-Type': 'application/json',
      ...(cookieHeader() ? { Cookie: cookieHeader() } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const response = await sessionRequest(request, env);
  storeCookies(response);
  return response;
}

const created = await api('/api/sessions', 'POST', {
  controller,
  map: trainingMap,
  state: {
    battle: { ...newBattle(), actors: trainingActors(), controllers: {} },
    room: { name: 'Command QA', adventure: 'training', adventureName: 'Practice yard' },
  },
});
assert.equal(created.status, 201, await created.clone().text());
const { id } = await created.json();
const path = `/api/sessions/${id}`;
let snapshot = await (await api(path)).json();

const moved = structuredClone(snapshot.state);
moved.battle.actors[0].x += 1;
const moveCmd = createMoveCommand(moved.battle.actors[0].id, moved.battle.actors[0].x, moved.battle.actors[0].y);
const first = await api(path, 'PUT', {
  revision: snapshot.revision,
  state: moved,
  controller,
  command: { id: moveCmd.id, createdAt: moveCmd.createdAt, intent: moveCmd.intent },
});
assert.equal(first.status, 200, await first.clone().text());
const firstBody = await first.json();
assert.equal(firstBody.revision, snapshot.revision + 1);
assert.equal(firstBody.ack.revision, firstBody.revision);
const receipt = sqlite.prepare(
  'SELECT fingerprint, result_revision, ack FROM session_commands WHERE session_id=? AND controller=? AND command_id=?',
).get(id, controller, moveCmd.id);
assert.ok(receipt);
assert.equal(receipt.result_revision, firstBody.revision);
assert.equal(receipt.fingerprint, await fingerprintIntent(moveCmd.intent));

// Duplicate receipt with the same intent returns the original ack without advancing revision.
const replay = await api(path, 'PUT', {
  revision: snapshot.revision,
  state: moved,
  controller,
  command: { id: moveCmd.id, createdAt: moveCmd.createdAt, intent: moveCmd.intent },
});
assert.equal(replay.status, 200, await replay.clone().text());
const replayBody = await replay.json();
assert.equal(replayBody.revision, firstBody.revision);
assert.equal(replayBody.ack.revision, firstBody.revision);
assert.equal(
  sqlite.prepare('SELECT revision FROM game_sessions WHERE id=?').get(id).revision,
  firstBody.revision,
  'receipt replay must not advance the room revision',
);

// Same id with different intent is rejected.
const clash = await api(path, 'PUT', {
  revision: firstBody.revision,
  state: moved,
  controller,
  command: {
    id: moveCmd.id,
    createdAt: moveCmd.createdAt,
    intent: { ...moveCmd.intent, x: moveCmd.intent.x + 1 },
  },
});
assert.equal(clash.status, 400);
assert.match((await clash.json()).message, /different intent/);

// Losing compare-and-swap creates no receipt for a fresh command id.
snapshot = await (await api(path)).json();
const contested = structuredClone(snapshot.state);
contested.battle.actors[0].y += 1;
const other = createMoveCommand(contested.battle.actors[0].id, contested.battle.actors[0].x, contested.battle.actors[0].y);
const winnerState = structuredClone(snapshot.state);
winnerState.battle.actors[0].hp = Math.max(1, winnerState.battle.actors[0].hp - 1);
assert.equal((await api(path, 'PUT', { revision: snapshot.revision, state: winnerState, controller })).status, 200);
const lost = await api(path, 'PUT', {
  revision: snapshot.revision,
  state: contested,
  controller,
  command: { id: other.id, createdAt: other.createdAt, intent: other.intent },
});
assert.equal(lost.status, 409);
assert.ok((await lost.json()).state);
assert.equal(
  sqlite.prepare('SELECT 1 FROM session_commands WHERE session_id=? AND command_id=?').get(id, other.id),
  undefined,
  'a losing write creates no receipt',
);

// Room deletion removes receipts with the same revision guard as other dependent rows.
snapshot = await (await api(path)).json();
assert.ok(sqlite.prepare('SELECT 1 FROM session_commands WHERE session_id=?').get(id));
assert.equal((await api(path, 'DELETE', { revision: snapshot.revision, controller })).status, 204);
assert.equal(sqlite.prepare('SELECT 1 FROM session_commands WHERE session_id=?').get(id), undefined);
assert.equal(sqlite.prepare('SELECT 1 FROM game_sessions WHERE id=?').get(id), undefined);

const actors = trainingActors();
const hero = actors[0];
const foe = actors.find((actor) => actor.side === 'hostile') ?? actors[1];
const readyBattle = {
  ...newBattle(),
  round: 1,
  turn: 0,
  order: [hero.id, foe.id],
  actors,
  sharedEnded: {},
};
const readyScreen = {
  map: trainingMap,
  battle: readyBattle,
  roomName: 'Turn QA',
  saveStatus: 'Saved',
  selected: hero,
  party: actors.filter((actor) => actor.side === 'party'),
  category: 'move',
  actions: '',
  tacticalTools: '',
  status: '',
  logOpen: false,
  toolsOpen: false,
  storyOpen: false,
  storyContent: '',
  canAct: true,
  controllers: { [hero.id]: 'qa' },
  controller: 'qa',
  hotbar: '',
  resourceControls: '',
  destination: '',
  adventureName: '',
  hasToken: true,
  tableOpen: false,
  tableContent: '',
  shared: true,
  visibleInitiative: null,
  yourTurn: true,
  yourReadyIds: [hero.id],
};
const readyHtml = gameScreen(readyScreen);
assert.match(readyHtml, /data-turn-phase="ready"/);
assert.match(readyHtml, />Ready</);
assert.ok(readyHtml.includes(`data-play="end" data-id="${hero.id}"`),'End turn identifies the character shown in the HUD');
const turnButton = html => html.match(/<button[^>]+data-play="end"[^>]*>/)?.[0] ?? '';
const saving = turnButton(gameScreen({...readyScreen, busy:true}));
assert.ok(saving && !saving.includes('disabled'), 'End Turn can queue while another room action saves');
const ending = gameScreen({...readyScreen, busy:true, endingTurn:hero.id});
assert.match(turnButton(ending), /\bdisabled\b/, 'An accepted End Turn cannot be clicked again while in flight');
assert.match(ending, /Ending turn…/);

const actingBattle = {
  ...readyBattle,
  movement: { actor: hero.id, path: [{ x: hero.x + 1, y: hero.y }], index: 0 },
};
const actingHtml = gameScreen({
  map: trainingMap,
  battle: actingBattle,
  roomName: 'Turn QA',
  saveStatus: 'Saved',
  selected: hero,
  party: actors.filter((actor) => actor.side === 'party'),
  category: 'move',
  actions: '',
  tacticalTools: '',
  status: '',
  logOpen: false,
  toolsOpen: false,
  storyOpen: false,
  storyContent: '',
  canAct: true,
  controllers: { [hero.id]: 'qa' },
  controller: 'qa',
  hotbar: '',
  resourceControls: '',
  destination: '',
  adventureName: '',
  hasToken: true,
  tableOpen: false,
  tableContent: '',
  shared: true,
  visibleInitiative: null,
  yourTurn: true,
  yourReadyIds: [hero.id],
});
assert.match(actingHtml, /data-turn-phase="acting"/);
assert.match(actingHtml, /Acting ·/);

const doneBattle = {
  ...readyBattle,
  sharedEnded: { [hero.id]: true },
};
const doneHtml = gameScreen({
  map: trainingMap,
  battle: doneBattle,
  roomName: 'Turn QA',
  saveStatus: 'Saved',
  selected: hero,
  party: actors.filter((actor) => actor.side === 'party'),
  category: 'move',
  actions: '',
  tacticalTools: '',
  status: '',
  logOpen: false,
  toolsOpen: false,
  storyOpen: false,
  storyContent: '',
  canAct: true,
  controllers: { [hero.id]: 'qa' },
  controller: 'qa',
  hotbar: '',
  resourceControls: '',
  destination: '',
  adventureName: '',
  hasToken: true,
  tableOpen: false,
  tableContent: '',
  shared: true,
  visibleInitiative: null,
  yourTurn: false,
  yourReadyIds: [],
});
assert.match(doneHtml, /data-turn-phase="done"/);
assert.match(doneHtml, />Done</);
assert.doesNotMatch(doneHtml,/data-play="end"/,'completed characters cannot submit another End turn');

const attack = createAttackCommand('hero-1', { target: 'goblin', weapon: 'Longsword', mode: 'advantage' });
const spell = createSpellCommand('hero-1', { spell: 'phb|fireball', slot: 3, x: 4, y: 5, targets: ['b', 'a'] });
const end = createEndTurnCommand('hero-1');
assert.equal(attack.intent.action, 'attack');
const guessed = createAttackCommand('hero-1', { weapon:'Longsword', x:0, y:5 });
assert.deepEqual({x:guessed.intent.x,y:guessed.intent.y,target:guessed.intent.target}, {x:0,y:5,target:undefined});
assert.equal(spell.intent.action, 'spell');
assert.deepEqual(spell.intent.targets, ['a', 'b']);
assert.equal(end.intent.action, 'end-turn');
{
  const fetchOriginal = globalThis.fetch;
  const submissions = [];
  try {
    globalThis.fetch = async (_path, options) => {
      submissions.push(options.body);
      if (submissions.length === 1) throw new TypeError('Failed to fetch');
      return Response.json({revision: 2});
    };
    const reply = await writeSession('turn-room', 1, {currentMap:trainingMap,battle:readyBattle}, 'qa', end);
    assert.equal(reply.revision, 2);
    assert.equal(submissions.length, 2);
    assert.equal(submissions[0], submissions[1], 'A dropped response is retried with the same turn command');
  } finally {
    globalThis.fetch = fetchOriginal;
  }
}
const stamp = Date.now();
assert.equal(
  await fingerprintIntent(createSpellCommand('hero-1', { spell: 'phb|fireball', slot: 3, targets: ['b', 'a'] }, stamp).intent),
  await fingerprintIntent(createSpellCommand('hero-1', { spell: 'phb|fireball', slot: 3, targets: ['a', 'b'] }, stamp).intent),
  'spell target order is normalized before hashing',
);

const staleConflict = { state: { rev: 2 }, revision: 2 };
const live = { state: { rev: 3 }, revision: 3 };
assert.equal(pickNewestSnapshot(staleConflict, null, live).revision, 3);
assert.equal(pickNewestSnapshot(staleConflict, { state: { rev: 4 }, revision: 4 }, live).revision, 4);

const play = await readFile(new URL('../dist/play.mjs', import.meta.url), 'utf8');
assert.match(play, /createMoveCommand/);
assert.match(play, /createAttackCommand|createSpellCommand|createEndTurnCommand/);
assert.match(play, /pendingCommand/);
assert.match(play, /newestCommittedSnapshot/);
assert.match(play, /Keep the same immutable command id\/intent across rebase retries/);

console.log('Session command intents, receipts, deletion cleanup, and Ready/Acting/Done chrome verified.');

const parleyRoom=crypto.randomUUID();
const parleyPath='/api/sessions/'+parleyRoom;
const people=['Speaker','Companion'].map(name=>{
  const id=crypto.randomUUID();
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,'0')).join('');
  const hash=createHash('sha256').update(token).digest('hex');
  sqlite.prepare('INSERT INTO account_users (id,google_sub,email,display_name,created_at,updated_at) VALUES (?,?,?,?,?,?)')
    .run(id,id,name+'@example.test',name,Date.now(),Date.now());
  sqlite.prepare('INSERT INTO account_sessions (token_hash,user_id,expires_at) VALUES (?,?,?)')
    .run(hash,id,Date.now()+60000);
  return {id,token,name};
});
const [initiator,companion]=people;
const sceneKey=cragmawHideoutMap.key, scope=parleyScope(sceneKey,'party-1');
const initialParley={
  currentMap:cragmawHideoutMap,
  battle:{...newBattle(),controllers:{speaker:initiator.id,companion:companion.id},
    actors:people.map((person,index)=>({...trainingActors()[0],side:'party',id:index?'companion':'speaker',
      name:person.name,sceneKey,partyId:'party-1'}))},
};
sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)')
  .run(parleyRoom,JSON.stringify(cragmawHideoutMap),JSON.stringify(initialParley));
for (const person of people) {
  sqlite.prepare('INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,?,?)')
    .run(parleyRoom,person.id,person.name,person.name.toLowerCase(),Date.now(),Date.now());
}
const opened=structuredClone(initialParley);
const opening={graph:'yeemik',sceneKey,partyId:'party-1',speaker:initiator.id,actorId:'speaker',node:'opening',history:[]};
opened.battle.parley={[scope]:opening};
async function putParley(person,state,revision) {
  cookies.set('__Host-wayfarer-account',person.token);
  return api(parleyPath,'PUT',{controller:person.id,revision,state});
}
const accepted=await putParley(initiator,opened,0);
assert.equal(accepted.status,200,await accepted.text());
const rival=structuredClone(opened);
rival.battle.parley[scope]={...opening,speaker:companion.id,actorId:'companion'};
assert.equal((await putParley(companion,rival,0)).status,409,'An outdated save cannot replace the conversation');
const advanced=structuredClone(opened);
advanced.battle.parley[scope]={...opening,node:'bargain',history:[{node:'opening',choice:'offer',total:null}]};
assert.equal((await putParley(companion,advanced,1)).status,403);
advanced.battle.parley[scope]={...advanced.battle.parley[scope],speaker:companion.id,actorId:'companion'};
const reply=await putParley(companion,advanced,1);
assert.equal(reply.status,200,await reply.text());
const competing=structuredClone(opened);
competing.battle.parley[scope]={...opening,node:'refused',history:[{node:'opening',choice:'leave',total:null}]};
const stale=await putParley(initiator,competing,1);
assert.equal(stale.status,409,'Two players replying to the same line advance the conversation once');
assert.equal((await stale.json()).state.battle.parley[scope].node,'bargain');
const negotiated=structuredClone(advanced);
negotiated.battle.parley[scope]={...opening,node:'deal',history:[...advanced.battle.parley[scope].history,
  {node:'bargain',choice:'persuade',total:18}]};
const deal=await putParley(initiator,negotiated,2);
assert.equal(deal.status,200,await deal.text());
console.log('Claimed teammates can take turns in the same conversation and stale replies preserve the committed branch.');

{
  const room=crypto.randomUUID(), path='/api/sessions/'+room;
  const map=undermountainMap, key=parleyScope(map.key,'party-1');
  const state={
    currentMap:map,
    battle:{...newBattle(),controllers:{speaker:initiator.id,companion:companion.id},
      actors:people.map((person,index)=>({...trainingActors()[0],side:'party',id:index?'companion':'speaker',
        name:person.name,sceneKey:map.key,partyId:'party-1',currency:{gp:30}}))},
  };
  const demand={graph:'undertakers',sceneKey:map.key,partyId:'party-1',speaker:initiator.id,actorId:'speaker',node:'demand',history:[]};
  state.battle.parley={[key]:demand};
  sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)')
    .run(room,JSON.stringify(map),JSON.stringify(state));
  for (const person of people) {
    sqlite.prepare('INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,?,?)')
      .run(room,person.id,person.name,person.name.toLowerCase(),Date.now(),Date.now());
  }
  const paid=structuredClone(state);
  paid.battle.parley[key]={...demand,speaker:companion.id,actorId:'companion',node:'admitted',history:[{node:'demand',choice:'pay',total:null}]};
  cookies.set('__Host-wayfarer-account',companion.token);
  const put=(revision)=>api(path,'PUT',{controller:companion.id,revision,state:paid});
  assert.equal((await put(0)).status,400,'The Worker rejects passage without payment');
  paid.battle.actors[0].currency.gp=20;
  assert.equal((await put(0)).status,400,'Charging the conversation starter cannot cover another member’s reply');
  paid.battle.actors[0].currency.gp=30;
  paid.battle.actors[1].currency.gp=20;
  assert.equal((await put(0)).status,400,'One character’s fee does not pay for a two-character party');
  paid.battle.actors[1].currency.gp=10;
  const accepted=await put(0);
  assert.equal(accepted.status,200,await accepted.text());
  assert.equal((await put(0)).status,409,'Retrying an obsolete payment cannot charge twice');
  cookies.set('__Host-wayfarer-account',initiator.token);
  const saved=await (await api(path)).json();
  assert.equal(saved.state.battle.actors[0].currency.gp,30);
  assert.equal(saved.state.battle.actors[1].currency.gp,10);
  assert.equal(saved.state.battle.parley[key].node,'admitted','The other player receives the paid passage');
}
console.log('Undermountain toll charges the saved party size exactly once and shares passage on rejoin.');

{
  const hubId=crypto.randomUUID(),path='/api/sessions/'+hubId;
  const battle={...newBattle(),actors:people.map(person=>makeActor({id:person.name,name:person.name,side:'party',level:3,
    hp:24,maxHp:24,sceneKey:driftwoodMap.key,x:DELVE_BOARD.x,y:DELVE_BOARD.y+1})),
    controllers:Object.fromEntries(people.map(person=>[person.name,person.id]))};
  const hub=commitRoomState(null,driftwoodMap,battle);
  hub.room={name:'Driftwood Tavern',adventure:'YPHub',kind:'hub'};
  sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)')
    .run(hubId,JSON.stringify(driftwoodMap),JSON.stringify(hub));
  for (const person of people) sqlite.prepare('INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,?,?)')
    .run(hubId,person.id,person.name,person.name.toLowerCase(),Date.now(),Date.now());

  const votes=people.map(person=>createActionCommand('delve-ready',person.name,{vote:'delve-ready',step:0}));
  const initial=people.map((_,index)=>{
    const next=structuredClone(hub);
    assert.equal(setDelveReady(next.battle,next.battle.actors[index],true),null);
    return next;
  });
  async function vote(index,revision,state){
    cookies.set('__Host-wayfarer-account',people[index].token);
    return api(path,'PUT',{revision,state,controller:people[index].id,command:votes[index]});
  }
  assert.equal((await vote(0,0,initial[0])).status,200);
  const conflict=await vote(1,0,initial[1]);
  assert.equal(conflict.status,409);
  const {revision,state} = await conflict.json();
  const plan=setDelveReady(state.battle,state.battle.actors[1],true);
  assert.ok(plan);
  assert.equal((await vote(1,revision,state)).status,200);

  const map=delveMap(delveDeparture(state.battle,state.battle.actors[1],plan));
  const moved=travelExpedition(expeditionStateForParties(state,plan,'Delve'),map);
  const active=roomBattle(moved,map);
  const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
  await seedDelve(map,active,monsters);
  const floor=commitRoomState(moved,map,active);
  floor.room={name:map.title,adventure:'Delve',kind:'campaign',hubSession:hubId,expeditionPartyIds:plan.partyIds};
  const request={controller:companion.id,expeditionId:plan.id,map,state:floor};

  const changed=structuredClone(state);
  changed.battle.actors[0].sceneKey='elsewhere';
  const changedVote=await api(path,'PUT',{revision:2,state:changed,controller:companion.id});
  assert.equal(changedVote.status,200,await changedVote.clone().text());
  const staleDeparture=await api('/api/sessions','POST',request);
  assert.equal(staleDeparture.status,409,await staleDeparture.clone().text());
  const restored=await api(path,'PUT',{revision:3,state,controller:companion.id});
  assert.equal(restored.status,200,await restored.clone().text());

  const created=await api('/api/sessions','POST',request);
  assert.equal(created.status,201,await created.clone().text());
  assert.equal((await created.json()).id,plan.id);
  const repeated=await api('/api/sessions','POST',request);
  assert.equal(repeated.status,200);
  assert.equal((await repeated.json()).id,plan.id);
  const delvePath='/api/sessions/'+plan.id;
  const reopened=await (await api(delvePath)).json();
  assert.deepEqual(reopened.state.battle.actors.map(actor=>actor.id),active.actors.map(actor=>actor.id));
  assert.ok(delvePlan((await (await api(path)).json()).state.battle,'party-1').openedAt);
  const savedMap=()=>JSON.parse(sqlite.prepare('SELECT map FROM game_sessions WHERE id=?').get(plan.id).map);
  assert.equal(savedMap().pixel,undefined,'D1 stores only searchable map metadata alongside the room state');
  assert.deepEqual(reopened.map.pixel,map.pixel,'the API still reads the exact saved floor');
  const present=new Set(people.map(person=>person.id));
  for(const person of people)sqlite.prepare('INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,?,?)')
    .run(plan.id,person.id,person.name,person.name.toLowerCase(),Date.now(),Date.now());
  const putFloor=(person,revision,state)=>{
    cookies.set('__Host-wayfarer-account',person.token);
    return api(delvePath,'PUT',{revision,state,controller:person.id});
  };
  const current=reopened.state;
  const secondMap=deeperDelveMap(current.battle,map);
  const advance=()=>travelRoom(current,secondMap);
  assert.match(await (await putFloor(initiator,0,advance())).text(),/cannot descend/);
  for(const foe of current.battle.actors.filter(actor=>actor.side==='hostile'))foe.hp=0;
  current.battle.markers.find(marker=>marker.name==="The lord's chest").looted=true;
  assert.equal((await putFloor(initiator,0,current)).status,200);
  assert.match(await (await putFloor(initiator,1,advance())).text(),/rest of the party/);
  const [first,second]=current.battle.actors;
  assert.equal(voteToDescend(current.battle,map,first,present),false);
  assert.equal((await putFloor(initiator,1,current)).status,200);
  assert.equal(voteToDescend(current.battle,map,second,present),true);
  const advanced=advance();
  await seedDelve(secondMap,advanced.battle,monsters);
  const accepted=await putFloor(companion,2,commitRoomState(advanced,secondMap,advanced.battle));
  assert.equal(accepted.status,200,await accepted.clone().text());
  const floorTwo=await (await api(delvePath)).json();
  assert.equal(savedMap().pixel,undefined);
  assert.deepEqual(floorTwo.map.pixel,secondMap.pixel);
  assert.equal(floorTwo.state.world.maps[map.key],undefined);
  assert.equal(floorTwo.state.battle.story.delveRun.id,plan.id);
}
console.log('Two ready votes rebase into one saved delve. The Worker checks descent votes and saves each floor exactly once.');

{
  const hubId=crypto.randomUUID(),path='/api/sessions/'+hubId;
  const battle={...newBattle(),actors:people.map(person=>makeActor({id:person.name,name:person.name,side:'party',level:3,
    hp:18,maxHp:24,sceneKey:driftwoodMap.key,x:DELVE_BOARD.x,y:DELVE_BOARD.y+1,
    slots:{1:{current:1,maximum:3}},resources:{ki:{name:'Ki',current:1,maximum:4,rest:'short'}}})),
    controllers:Object.fromEntries(people.map(person=>[person.name,person.id]))};
  const state=commitRoomState(null,driftwoodMap,battle);
  state.room={name:'Driftwood Tavern',adventure:'YPHub',kind:'hub'};
  sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)').run(hubId,JSON.stringify(driftwoodMap),JSON.stringify(state));
  const now=Date.now();
  for (const person of people) sqlite.prepare('INSERT INTO session_players (session_id,controller,username,username_key,joined_at,last_seen) VALUES (?,?,?,?,?,?)')
    .run(hubId,person.id,person.name,person.name.toLowerCase(),now,now);
  const [leader,late]=state.battle.actors;
  const scope={shared:true,online:new Set([initiator.id])};
  assert.equal(setDelveReady(state.battle,leader,true,Math.random,scope),null);
  const timedOut=structuredClone(state),timeoutScope={...scope,voting:scope.online};
  const timeoutPlan=setDelveReady(timedOut.battle,timedOut.battle.actors[0],true,()=>.27,timeoutScope);
  assert.deepEqual(timeoutPlan.staying,[late.id]);
  cookies.set('__Host-wayfarer-account',initiator.token);
  const put=(revision,stateToSave=state)=>api(path,'PUT',{revision,state:stateToSave,controller:initiator.id});
  sqlite.prepare('UPDATE session_players SET last_seen=? WHERE session_id=? AND controller=?').run(now-61000,hubId,companion.id);
  assert.equal((await put(0,timedOut)).status,400,'an absent player can still block automatic departure during the grace period');
  setDelveStaying(state.battle,leader,late.id,true,scope);
  sqlite.prepare('UPDATE session_players SET last_seen=? WHERE session_id=? AND controller=?').run(now,hubId,companion.id);
  assert.equal((await put(0)).status,400,'the Worker rejects leaving behind an online player');
  sqlite.prepare('UPDATE session_players SET last_seen=? WHERE session_id=? AND controller=?').run(now-61000,hubId,companion.id);
  assert.equal((await put(0)).status,200);
  assert.deepEqual(state.battle.story.delve['party-1'].ready,[]);
  setDelveStaying(state.battle,leader,late.id,false,scope);
  assert.equal((await put(1)).status,200);
  sqlite.prepare('UPDATE session_players SET last_seen=? WHERE session_id=? AND controller=?').run(now-121000,hubId,companion.id);
  const plan=setDelveReady(state.battle,leader,true,()=>.27,timeoutScope);
  assert.deepEqual(plan.staying,[late.id]);
  assert.equal((await put(2)).status,200,'the Worker accepts automatic departure after the full grace period');
  const map=delveMap(delveDeparture(state.battle,leader,plan));
  const moved=travelExpedition(expeditionStateForParties(state,plan,'Delve'),map);
  const active=roomBattle(moved,map);
  const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
  await seedDelve(map,active,monsters);
  const floor=commitRoomState(moved,map,active);
  floor.room={name:map.title,adventure:'Delve',kind:'campaign',hubSession:hubId,expeditionPartyIds:plan.partyIds};
  const created=await api('/api/sessions','POST',{controller:initiator.id,expeditionId:plan.id,map,state:floor});
  assert.equal(created.status,201,await created.clone().text());
  const delvePath='/api/sessions/'+plan.id;
  const postJoin=controller=>api(delvePath+'/delve-join','POST',{controller});
  assert.equal((await postJoin(initiator.id)).status,403);
  cookies.set('__Host-wayfarer-account',companion.token);
  const joined=await postJoin(companion.id);
  assert.equal(joined.status,200,await joined.clone().text());
  assert.deepEqual(await (await postJoin(companion.id)).json(),await joined.json(),'repeated joins do not duplicate the character');
  const saved=await (await api(delvePath)).json();
  const travelers=saved.state.battle.actors.filter(actor=>actor.side==='party');
  assert.deepEqual(travelers.map(({id,hp,slots,resources})=>[id,hp,slots[1].current,resources.ki.current]),
    [[leader.id,18,1,1],[late.id,18,1,1]]);
  assert.ok(saved.state.battle.story.delveRun.start[late.id]);
  assert.equal(voteToExtract(saved.state.battle,map,travelers[0],new Set([initiator.id])),true,'a disconnected traveler cannot block the return');
  assert.equal(delveResult(saved.state.battle).status,'withdrawn');
  assert.equal(finishDelve(saved.state.battle,map,'withdrawn').members.length,2);
}
console.log('Offline roster confirmation, late joins, resource carryover, and extraction with an offline player verified.');

const movementRoom=crypto.randomUUID(), movementPath='/api/sessions/'+movementRoom;
const walker=makeActor({id:'walker',name:'Walker',side:'party',hp:12,maxHp:12,x:2,y:2,
  absoluteAltitudeFt:0,sceneKey:trainingMap.key});
const sentry=makeActor({id:'sentry',name:'Sentry',hp:12,maxHp:12,x:9,y:7,sceneKey:trainingMap.key});
const initialMove=commitRoomState(null,trainingMap,{
  ...newBattle(),actors:[walker,sentry],round:1,order:['walker','sentry'],fogEnabled:false,
  controllers:{walker:initiator.id},
});
sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)')
  .run(movementRoom,JSON.stringify(trainingMap),JSON.stringify(initialMove));
cookies.set('__Host-wayfarer-account',initiator.token);

const walkedBattle=structuredClone(initialMove.battle);
moveToken(walkedBattle,walkedBattle.actors[0],3,2,trainingMap);
const walkedState=commitRoomState(initialMove,trainingMap,walkedBattle);
const moveCommand=createMoveCommand('walker',3,2);
const moveRequest={controller:initiator.id,state:walkedState,revision:0,command:moveCommand};
const moveResponse=await api(movementPath,'PUT',moveRequest);
assert.equal(moveResponse.status,200,await moveResponse.clone().text());
const moveReceipt={revision:1,ack:{revision:1}};
assert.deepEqual(await moveResponse.json(),{...moveReceipt,sheetOwners:{walker:initiator.id}});
assert.deepEqual(await (await api(movementPath,'PUT',moveRequest)).json(),moveReceipt);

const removedCommand=createActionCommand('undo-move','walker',{moveId:moveCommand.id});
for (const revision of [1,0]) {
  const response=await api(movementPath,'PUT',{
    controller:initiator.id,state:initialMove,revision,command:removedCommand,
  });
  assert.equal(response.status,400);
  assert.match((await response.json()).message,/no longer available/);
}
const committed=await (await api(movementPath)).json();
assert.equal(committed.revision,1);
assert.equal(committed.state.battle.actors[0].x,3);
assert.equal(committed.state.battle.spent,5);
console.log('Movement commits and retries retain the destination and budget. Legacy undo requests are rejected.');

const dungeon=undermountainMap, dungeonRoom=crypto.randomUUID(), dungeonPath='/api/sessions/'+dungeonRoom;
const delvers=[0,1,2].map(index=>makeActor({
  id:'delver-'+index,name:'Delver '+index,side:'party',hp:24,x:84,y:107+index,sceneKey:dungeon.key,
}));
const dungeonBattle={...newBattle(),actors:delvers,sceneReady:true,wallData:structuredClone(dungeon.wallData),
  controllers:Object.fromEntries(delvers.map(actor=>[actor.id,initiator.id])),
  sceneProps:{[dungeon.key]:{'grick-west':{discovered:true,state:'open'}}},explored:['84:108']};
const complete=commitRoomState(null,dungeon,dungeonBattle);
const compact=compactRoomSnapshot(complete);
assert.deepEqual(roomBattle(compact),roomBattle(complete));
assert.ok(Buffer.byteLength(JSON.stringify(complete))-Buffer.byteLength(JSON.stringify(compact))>50000);
assert.equal(compactRoomSnapshot(compact),compact);
const below=travelRoom(compact,arcaneLanding);
assert.deepEqual(below.world.maps[dungeon.key],complete.world.maps[dungeon.key]);
const returned=travelRoom(below,dungeon);
assert.deepEqual(returned.battle.wallData,dungeonBattle.wallData);
assert.deepEqual(returned.battle.sceneProps,dungeonBattle.sceneProps);
assert.deepEqual(returned.battle.explored,dungeonBattle.explored);

// Represent an older, long-running room with a large battle log.
compact.battle.log=['The party explored the dungeon. '.repeat(28000)];
assert.ok(Buffer.byteLength(JSON.stringify(compact))>768*1024,'The former size limit would reject this save');
sqlite.prepare('INSERT INTO game_sessions (id,map,state) VALUES (?,?,?)')
  .run(dungeonRoom,JSON.stringify(dungeon),JSON.stringify(complete));
for (const [revision,x] of [[0,85],[1,86]]) {
  moveToken(compact.battle,compact.battle.actors[2],x,109,dungeon);
  const response=await api(dungeonPath,'PUT',{controller:initiator.id,revision,state:compact,
    command:createMoveCommand(delvers[2].id,x,109)});
  assert.equal(response.status,200,await response.clone().text());
}
const rejected=await api(dungeonPath,'PUT',{controller:initiator.id,revision:2,state:{
  ...compact,battle:{...compact.battle,log:['x'.repeat(1280*1024)]},
}});
assert.equal(rejected.status,413);
assert.match((await rejected.json()).message,/last action was not saved/);
const reopened=(await (await api(dungeonPath)).json());
assert.equal(reopened.revision,2,'An oversized write leaves the last good revision intact');
assert.equal(reopened.state.battle.actors[2].x,86);
console.log('A large three-character Dungeon Level room saves movement and preserves its last good revision after a size rejection.');
