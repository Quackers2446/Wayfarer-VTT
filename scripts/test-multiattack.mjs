import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {currentActor, joinInitiative, makeActor, newBattle, startInitiative} from '../dist/combat.mjs';
import {creatureActor, monsterAttack, repeatedAttacks} from '../dist/encounters.mjs';
import {runEnemyTurns} from '../dist/enemy-turn.mjs';

const {monsters} = JSON.parse(readFileSync(new URL('../dist/rest-encounters.json', import.meta.url)));
const routine = id => monsters[id].multiattack?.map(swing => (swing.names ?? [swing.name]).join('/') + (swing.ifHit ? '?' : ''));

// --- The bundled stat blocks carry their whole routine ---
assert.deepEqual(routine('hook horror|mm'), ['Hook', 'Hook']);
assert.deepEqual(routine('umber hulk|mm'), ['Claw', 'Claw', 'Mandibles']);
assert.deepEqual(routine('wight|mm'), ['Longsword/Longbow', 'Longsword/Longbow']);
assert.deepEqual(routine('grick|mm'), ['Tentacles', 'Beak?']);
assert.deepEqual(routine('troglodyte|mm'), ['Bite', 'Claw', 'Claw']);

// --- Wordings the parser has to tell apart ---
const read = (text, ...weapons) => {
  const actions = [{name: 'Multiattack', entries: [text]},
    ...weapons.map(name => ({name, entries: ['{@atk mw} {@hit 4} to hit, reach 5 ft. {@h}5 ({@damage 1d6 + 2}) slashing damage.']}))];
  return repeatedAttacks(actions, actions.flatMap(monsterAttack))?.map(swing => (swing.names ?? [swing.name]).join('/')) ?? null;
};
assert.deepEqual(read('The vampire makes two attacks, only one of which can be a bite attack.', 'Bite', 'Claws'), ['Claws/Bite', 'Claws']);
assert.deepEqual(read('The marilith can make seven attacks: six with its longswords and one with its tail.', 'Longsword', 'Tail'),
  [...Array(6).fill('Longsword'), 'Tail']);
assert.deepEqual(read('The ki-rin makes three attacks: two with its hooves and one with its horn.', 'Hoof', 'Horn'), ['Hoof', 'Hoof', 'Horn']);
assert.equal(read('The worm makes as many Bite attacks as it has heads.', 'Bite'), null);
assert.equal(read('The horror makes one Bite attack and uses Constrict.', 'Bite'), null);

// --- Enemy turns ---
const map = {module: 'training', key: 'swings', title: 'Swings', cols: 14, rows: 6, size: 70, offsetX: 0, offsetY: 0, width: 980, height: 420, regions: []};
const hero = extra => makeActor({id: 'hero', name: 'Hero', side: 'party', x: 3, y: 2, hp: 200, maxHp: 200, ac: 10, initiative: 1, speed: 30,
  attacks: [{name: 'Club', bonus: 4, damage: '1d4+2', type: 'bludgeoning', reach: 5}], ...extra});

async function turn(id, {x = 4, random = () => .7, heroExtra, extra} = {}) {
  const [name, source] = id.split('|');
  const foe = await creatureActor({name, source, data: monsters[id], side: 'hostile'});
  Object.assign(foe, {id: 'foe', x, y: 2, initiative: 20, initiativeRoll: 20}, extra);
  const battle = {...newBattle(), manual: true, walls: [], doors: [], actors: [foe, hero(heroExtra)]};
  joinInitiative(battle, foe);
  joinInitiative(battle, battle.actors[1]);
  startInitiative(battle);
  assert.equal(currentActor(battle).id, 'foe');
  runEnemyTurns(battle, map, random);
  // One line per swing: "Hook Horror · Hook vs Hero — …".
  return battle.log.map(entry => entry.text ?? entry).filter(text => / vs Hero /.test(text));
}
const used = (lines, weapon) => lines.filter(line => line.includes(weapon)).length;

{
  const lines = await turn('hook horror|mm');
  assert.equal(used(lines, 'Hook'), 2, 'A hook horror swings twice: ' + lines.join(' | '));
}
{
  const hit = await turn('grick|mm');
  assert.equal(used(hit, 'Tentacles'), 1);
  assert.equal(used(hit, 'Beak'), 1, 'Landed tentacles earn the beak: ' + hit.join(' | '));
  const missed = await turn('grick|mm', {random: () => .1});
  assert.equal(used(missed, 'Tentacles'), 1);
  assert.equal(used(missed, 'Beak'), 0, 'Missed tentacles do not: ' + missed.join(' | '));
}
