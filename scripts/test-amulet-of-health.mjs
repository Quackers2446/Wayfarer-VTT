import assert from 'node:assert/strict';
import {makeActor} from '../dist/combat.mjs';
import {characterPage} from '../dist/character-view.mjs';
import {manageMagicItem} from '../dist/magic-inventory.mjs';
import {syncItemSpells} from '../dist/weapon-effects.mjs';
import {createGift, itemScore} from '../dist/wondrous-items.mjs';

const amulet = () => createGift('amulet-of-health');
const abilities = () => [['STR', 'Strength', 10], ['CON', 'Constitution', 14]].map(([abbr, label, score]) =>
  ({abbr, label, score, modifier: Math.floor((score - 10) / 2), save: Math.floor((score - 10) / 2)}));
const sheet = extra => ({id: 'ann', name: 'Ann', level: 5, hp: 38, maxHp: 38, ac: 14, abilities: abilities(), skills: [],
  attacks: [], spells: [], items: [amulet()], sourceName: 'Test', characterClass: 'Monk', species: 'Human', speed: '30', ...extra});
const page = character => characterPage(character, 'overview', {embedded: true});
const wear = (actor) => {
  const key = actor.items[0].instanceId;
  manageMagicItem(actor, key, 'attune', {atSage: true});
  manageMagicItem(actor, key, 'equip');
};

// Worn and attuned, it lifts Constitution to 19 and the hit points with it. AC is none of its business.
{
  const actor = makeActor({id: 'party:ann', name: 'Ann', side: 'party', level: 5, hp: 38, maxHp: 38, ac: 14, ability: {con: 2}, items: [amulet()]});
  assert.equal(itemScore(actor, 'con'), 0);
  wear(actor);
  syncItemSpells(actor);
  assert.equal(itemScore(actor, 'con'), 19);
  assert.deepEqual([actor.hp, actor.maxHp, actor.ac], [48, 48, 14]);
  syncItemSpells(actor);
  assert.equal(actor.maxHp, 48, 'only counted once');
  // The open sheet of a character in a room shows the room's hit points, not those twice over.
  const shown = page({...sheet({items: actor.items}), id: 'ann', gameActorId: actor.id, hp: actor.hp, maxHp: actor.maxHp});
  assert.match(shown, /Score 19 · item/);
  assert.match(shown, /<strong>48<\/strong><span aria-label="Maximum hit points"> \/ 48/);
}

// On the desk the sheet shows the same numbers without rewriting the character.
{
  const character = sheet();
  assert.match(page(character), /Score 14</);
  wear(character);
  const shown = page(character);
  assert.match(shown, /Score 19 · item/);
  assert.match(shown, /<strong>48<\/strong><span aria-label="Maximum hit points"> \/ 48/);
  assert.equal(character.maxHp, 38);
  assert.equal(character.abilities[1].score, 14);
}

console.log('amulet of health: ok');
