import assert from 'node:assert/strict';
import {makeActor, newBattle} from '../dist/combat.mjs';
import {recordTale, withActionEvent} from '../dist/action-events.mjs';
import {showsInActivity} from '../dist/combat-cues.mjs';
import {runTavernGame, ROULETTE_DURATION} from '../dist/tavern-games.mjs';
import {reelIn} from '../dist/wilds.mjs';

const hero = () => makeActor({name: 'Ann', side: 'party', hp: 10, maxHp: 10, x: 1, y: 1, currency: {gp: 50}});
const tales = battle => (battle.actionEvents ?? []).filter(event => event.kind === 'tale');

// The wheel: told as won or lost, and held until it has stopped.
{
  const actor = hero(), battle = {...newBattle(), actors: [actor]};
  runTavernGame(battle, actor, 'spin', {stake: 1, bet: 'red'}, () => 0);
  const [lost] = tales(battle);
  assert.equal(lost.action, 'Roulette');
  assert.equal(lost.name, 'Ann');
  assert.match(lost.messages[0], /^Loses roulette .*lost/);
  assert.equal(lost.holdMs, ROULETTE_DURATION);
  assert.ok(showsInActivity(lost));
  runTavernGame(battle, actor, 'spin', {stake: 1, bet: 'red'}, () => 1);
  assert.match(tales(battle)[1].messages[0], /^Wins roulette .*\+/);
  assert.equal(tales(battle).length, 2);
}

// Cards: nothing while the hand is open, one line when it settles.
{
  const actor = hero(), battle = {...newBattle(), actors: [actor]};
  let card = 0;
  const deck = () => [4, 8, 5, 6, 9, 10, 11, 12][card++ % 8];
  runTavernGame(battle, actor, 'deal', {stake: 1}, deck);
  assert.equal(tales(battle).length, 0);
  runTavernGame(battle, actor, 'stand', {}, deck);
  assert.equal(tales(battle).length, 1);
  assert.equal(tales(battle)[0].action, 'Blackjack');
}

// A catch is told; an empty line is not.
{
  const actor = hero(), battle = {...newBattle(), actors: [actor]};
  reelIn(battle, actor, null);
  assert.equal(tales(battle).length, 0);
  reelIn(battle, actor, {id: 'trout', cm: 30});
  assert.match(tales(battle)[0].messages[0], /^Lands a .*30 cm/);
  assert.equal(tales(battle)[0].action, 'Fishing');
}

// Inside another action the line is already carried, so it is not said twice.
{
  const actor = hero(), battle = {...newBattle(), actors: [actor]};
  withActionEvent(battle, actor, {action: 'Spring', kind: 'ability'}, () => recordTale(battle, actor, 'Spring', 'Ann drinks.'));
  assert.equal(tales(battle).length, 0);
  assert.equal(battle.actionEvents.length, 1);
}

console.log('chat tales: ok');
