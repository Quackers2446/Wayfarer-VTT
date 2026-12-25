// Where a pet that is only company stands: a step behind its owner. This is for drawing and nothing
// else. It is never a creature, so it cannot be targeted, block a square or scout ahead.
import {canStand, occupies} from './combat.mjs';
import {petActorId} from './pet-combat.mjs';
import {PETS, petOutInfo} from './pets.mjs';

const beside = (battle, map, owner, taken) => {
  const probe = {id: 'pet-probe', creatureSize: 'T', side: 'party', sceneKey: owner.sceneKey, onDeck: owner.onDeck};
  for (const [dx, dy] of [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const x = owner.x + dx, y = owner.y + dy;
    if (x >= 0 && y >= 0 && x < map.cols && y < map.rows && !taken.some(pet => pet.x === x && pet.y === y) &&
        canStand(battle, probe, x, y, map)) return {x, y};
  }
  return {x: owner.x, y: owner.y};
};

const petFigure = (id, pet, at, extra) => ({
  id, petKind: pet.id, decor: true, name: pet.name, side: 'party', creatureSize: pet.art ? 'S' : 'T',
  ...(pet.art && {pixelSprite: 'custom', pixelArt: pet.art, floats: pet.floats}),
  hp: 1, maxHp: 1, conditions: [], x: at.x, y: at.y, ...extra,
});

/**
 * The pets to draw on this map. `memory` is a Map kept by the board, so each pet takes the square its
 * owner has just left. Creatures waiting to be befriended are drawn where they wait.
 */
export function petFigures(battle, map, memory) {
  const figures = [];
  for (const owner of battle.actors) {
    const pet = owner.side === 'party' && !owner.summoner ? petOutInfo(owner) : null;
    if (!pet || !occupies(owner) || (owner.sceneKey ?? map.key) !== map.key ||
        battle.actors.some(actor => actor.id === petActorId(owner))) continue;
    let seen = memory.get(owner.id);
    // A first sight, another map, or a jump: start beside the owner again.
    if (!seen || seen.map !== map.key || Math.max(Math.abs(owner.x - seen.owner.x), Math.abs(owner.y - seen.owner.y)) > 6) {
      seen = {map: map.key, owner: {x: owner.x, y: owner.y}, pet: beside(battle, map, owner, figures)};
      memory.set(owner.id, seen);
    } else if (owner.x !== seen.owner.x || owner.y !== seen.owner.y) {
      seen.pet = seen.owner;
      seen.owner = {x: owner.x, y: owner.y};
    }
    // A fighting pet hurt too badly to fight stays at heel.
    figures.push(petFigure('petfollow:' + owner.id, pet, seen.pet, {onDeck: owner.onDeck, sceneKey: map.key}));
  }
  for (const fixture of map.pixel?.fixtures ?? []) {
    if (fixture.kind === 'stray' && !battle.delveFixtures?.[fixture.id]?.taken)
      figures.push(petFigure(fixture.id, {id: fixture.pet, name: PETS[fixture.pet].name}, {x: fixture.x, y: fixture.z}, {stray: true}));
  }
  return figures;
}
