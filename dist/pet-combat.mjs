// A fighting pet is only a creature while there is a fight. It comes in beside its owner, shares their
// initiative, is played by whoever plays them, and steps out again when the fight ends.
import {addCondition, canStand, condition, log, makeActor, occupies, rollDice} from './combat.mjs';
import {delveLevel} from './hub-expeditions.mjs';
import {petOutInfo} from './pets.mjs';

export const petActorId = owner => 'pet:' + owner.id;
const BREATH = 'Dragon’s Breath';

/** Numbers that grow with the owner, so a pet stays a sidekick at every level. */
export function petStats({gift, element = 'fire', art, floats}, level) {
  const proficiency = 2 + Math.floor((level - 1) / 4), own = Boolean(art);
  // A hatched pet keeps one size, and flies only if it was drawn to.
  const body = (statName, size, speed) => own
    ? {statName: 'Hatchling', creatureSize: 'S', speed, ...(floats && {flySpeed: 60})}
    : {statName, creatureSize: size, speed, flySpeed: 60};
  if (gift === 'nip') return {
    ...body('Faerie Dragon', 'T', own ? 30 : 10), hp: 8 + 2 * level, ac: 15, dex: 20, creatureType: own ? 'fey' : 'dragon',
    ability: {str: -4, dex: 5, con: 1, int: 2, wis: 1, cha: 3},
    attacks: [{name: 'Euphoria Nip', bonus: proficiency + 3, damage: '1d4+1', type: 'piercing', reach: 5, euphoria: 10 + proficiency}],
  };
  if (gift === 'bite') return {
    ...body('Hatchling', 'S', 40), hp: 10 + 5 * level, ac: 14 + Math.floor(proficiency / 2), dex: 12, creatureType: 'monstrosity',
    ability: {str: 4, dex: 1, con: 2, int: -2, wis: 0, cha: 0},
    attacks: [{name: 'Bite', bonus: proficiency + 3, damage: (level >= 11 ? 3 : level >= 5 ? 2 : 1) + 'd8+2', type: 'piercing', reach: 5}],
  };
  return {
    ...body('Red Dragon Wyrmling', 'M', 30), hp: 6 + 5 * level, ac: 14 + Math.floor(proficiency / 2), dex: 10, creatureType: 'dragon',
    ability: {str: 4, dex: 0, con: 3, int: 1, wis: 0, cha: 2}, immune: [element],
    attacks: [{name: 'Bite', bonus: proficiency + 3, damage: '1d8+2', type: 'piercing', reach: 5}],
    breath: {type: element, dice: Math.min(7, Math.ceil(level / 2)), dc: 9 + proficiency},
  };
}

const readyBreath = (battle, pet, breath) => {
  const label = breath.type[0].toUpperCase() + breath.type.slice(1) + ' Breath';
  addCondition(battle, pet, BREATH, null, {type: breath.type, dc: breath.dc, dice: breath.dice, label, summary: label + ' is ready: a 15 ft cone.'});
};

/** Bring the owner's fighting pet onto a free square beside them. Returns it, or null if none comes. */
export function spawnPet(battle, owner, board) {
  const pet = petOutInfo(owner);
  if (!pet?.fights || !board || owner.side !== 'party' || owner.summoner || owner.petDown || !occupies(owner) || owner.hp <= 0 ||
      battle.actors.some(actor => actor.id === petActorId(owner))) return null;
  const {breath, hp, ...stats} = petStats(pet, delveLevel(owner));
  const creature = makeActor({
    ...stats, id: petActorId(owner),
    name: pet.art ? pet.name : owner.name + '’s ' + pet.name.toLowerCase().replace('red dragon ', ''),
    side: owner.side, partyId: owner.partyId, sceneKey: owner.sceneKey ?? board.key, source: 'MM',
    hp: Math.max(1, hp - (owner.petHurt ?? 0)), maxHp: hp, darkvision: 60, saves: {}, swings: 1,
    petKind: pet.id, petGift: pet.gift, ...(breath && {petElement: breath.type}),
    ...(pet.art && {pixelSprite: 'custom', pixelArt: pet.art, floats: pet.floats}),
    summoner: owner.id, summonInitiativeOwner: owner.id, summonOwnTurn: true,
    initiative: stats.ability.dex,
  });
  for (let radius = 1; radius <= 3; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
    const x = owner.x + dx, y = owner.y + dy;
    if (x < 0 || y < 0 || x >= board.cols || y >= board.rows || !canStand(battle, {...creature, onDeck: owner.onDeck}, x, y, board)) continue;
    Object.assign(creature, {x, y}, owner.onDeck ? {onDeck: true} : {});
    battle.actors.push(creature);
    if (breath) readyBreath(battle, creature, breath);
    log(battle, creature.name + ' joins the fight.');
    return creature;
  }
  return null;
}

/** At the start of its turn a spent breath comes back on a 5 or 6. */
export function rechargePet(battle, pet, random) {
  if (pet?.petGift !== 'breath' || condition(pet, BREATH)) return;
  const owner = battle.actors.find(actor => actor.id === pet.summoner);
  if (!owner || rollDice('d6', {random, capture: false}).total < 5) return;
  readyBreath(battle, pet, petStats({gift: 'breath', element: pet.petElement}, delveLevel(owner)).breath);
  log(battle, pet.name + ' draws breath again.');
}

/** The fight is over: remember how each pet came out of it, and take them off the board. */
export function restPetsAfterFight(battle, only = null) {
  const pets = battle.actors.filter(actor => actor.petKind && (!only || only.has(actor.id)));
  if (!pets.length) return;
  for (const pet of pets) {
    const owner = battle.actors.find(actor => actor.id === pet.summoner);
    if (!owner) continue;
    if (pet.dead || pet.hp <= 0) {
      owner.petDown = true;
      log(battle, pet.name + ' is too hurt to fight again until you rest.');
    } else owner.petHurt = Math.max(0, pet.maxHp - pet.hp);
  }
  // Mid-fight, edit the list in place: the board is remembered against this very array.
  if (only) for (const pet of pets) battle.actors.splice(battle.actors.indexOf(pet), 1);
  else battle.actors = battle.actors.filter(actor => !actor.petKind);
}
