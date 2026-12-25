// Pets. A pet is kept as an item in its owner's pack, so buying, saving to an account and keeping it
// between rooms all work the way they do for anything else. `petOut` marks the one walking with them.
// This file only reads and writes that; fighting pets become creatures in pet-combat.mjs.

/** An egg from a lord's chest hatches once it has been carried through this many won delves. */
export const EGG_WINS = 3;
/** How often a lord's chest holds one. */
export const EGG_CHANCE = 0.2;
export const BREATH_ELEMENTS = ['fire', 'cold', 'lightning', 'acid', 'poison'];

/** price is in copper. A pet met in a delve is won over with `offer`: an item from the pack, or coin. */
export const PETS = {
  'tavern-cat': {name: 'Tavern cat', short: 'Cat', price: 1000, perk: 'Hears what you might miss: advantage when you listen at a door.'},
  hound: {name: 'Scruffy hound', short: 'Hound', price: 2500, perk: 'Growls at a chest that is not really a chest.'},
  magpie: {name: 'Magpie', short: 'Magpie', price: 2500, perk: 'Turns up a few extra silver whenever you open a chest.'},
  'glow-moth': {name: 'Glow moth', short: 'Moth', perk: 'Glows: bright light for 10 ft and dim light for 10 ft more.',
    offer: {item: 'Torch'}, meet: 'A moth the size of your hand circles you, glowing softly. It seems to like a flame.'},
  'faerie-dragon': {name: 'Faerie dragon', short: 'Faerie', fights: true, gift: 'nip', minLevel: 3, offer: {item: 'Rations (1 day)'},
    perk: 'Fights beside you. Its nip can leave a foe giddy.',
    meet: 'A butterfly-winged dragon no bigger than a cat eyes your pack and giggles.'},
  'red-wyrmling': {name: 'Red dragon wyrmling', short: 'Wyrmling', fights: true, gift: 'breath', element: 'fire', minLevel: 5, offer: {cp: 2000},
    perk: 'Fights beside you with its bite and fire breath.',
    meet: 'A young red dragon sits on a very small heap of coins and waits to see what you will add to it.'},
};

/** What a pet of your own design can do: one exploring knack, or one way of fighting. */
export const GIFTS = {
  'tavern-cat': {name: 'Keen ears', perk: PETS['tavern-cat'].perk},
  hound: {name: 'Nose for trouble', perk: PETS.hound.perk},
  magpie: {name: 'Silver finder', perk: PETS.magpie.perk},
  'glow-moth': {name: 'Glow', perk: PETS['glow-moth'].perk},
  bite: {name: 'Fighter: bite', fights: true, perk: 'Fights beside you with a strong bite.'},
  breath: {name: 'Fighter: breath', fights: true, perk: 'Fights beside you with a bite and a breath.'},
  nip: {name: 'Fighter: giddy nip', fights: true, perk: 'Fights beside you. Its nip can leave a foe giddy.'},
};

/**
 * The pet an item is, or null. A tavern or delve pet is known by its kind; one hatched from an egg
 * carries its own drawing and gift. `gift` is what either of them does.
 */
export function petInfo(item) {
  if (!item || item.quantity === 0) return null;
  if (Object.hasOwn(PETS, item.pet)) return {...PETS[item.pet], id: item.pet, gift: PETS[item.pet].gift ?? item.pet};
  const own = item.pet === 'own' && item.instanceId ? item.custom : null;
  if (!own?.art || !Object.hasOwn(GIFTS, own.gift)) return null;
  const {fights, perk} = GIFTS[own.gift];
  return {id: 'own:' + item.instanceId, name: item.name, short: item.name, perk, fights: Boolean(fights), gift: own.gift,
    ...(own.gift === 'breath' && {element: BREATH_ELEMENTS.includes(own.element) ? own.element : 'fire'}),
    art: own.art, floats: Boolean(own.floats)};
}

export const petKind = item => petInfo(item)?.id ?? null;
export const petItem = kind => ({name: PETS[kind].name, reference: 'pet|' + kind, pet: kind, unsellable: true, quantity: 1});
export const petsOf = actor => [...new Set((actor?.items ?? []).map(petKind).filter(Boolean))];
/** One of this character's pets by its id. */
export const petById = (actor, id) => (actor?.items ?? []).map(petInfo).find(pet => pet?.id === id) ?? null;
/** The pet walking with this character, or null. */
export const petOutInfo = actor => (actor?.items ?? []).map(item => item.petOut ? petInfo(item) : null).find(Boolean) ?? null;
export const petOut = actor => petOutInfo(actor)?.id ?? null;
export const hasPet = (actor, gift) => petOutInfo(actor)?.gift === gift;

export const eggItem = () => ({name: 'Speckled egg', reference: 'pet|egg', egg: {wins: 0}, unsellable: true, quantity: 1});
export const eggsOf = actor => (actor?.items ?? []).filter(item => item.egg && item.instanceId && item.quantity !== 0);
export const eggWins = item => Math.min(EGG_WINS, Math.max(0, Math.trunc(Number(item.egg?.wins)) || 0));
/** An egg found on this delve has not been carried anywhere yet. */
export const eggReady = item => !item.delveLoot && eggWins(item) >= EGG_WINS;

/** A won delve warms every egg that was carried into it. Returns the ones that became ready. */
export function warmEggs(actor, runId) {
  const ready = [];
  for (const egg of eggsOf(actor)) {
    if (egg.delveLoot === runId || eggReady(egg)) continue;
    egg.egg = {wins: eggWins(egg) + 1};
    actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
    if (eggReady(egg)) ready.push(egg);
  }
  return ready;
}

/** A name fit to print anywhere. */
export const petName = value => String(value ?? '').replace(/[<>&"\p{Cc}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 24);

/** The egg opens into the pet its owner designed, which walks with them at once. */
export function hatchPet(battle, actor, eggId, {name, art, gift, element, floats}) {
  if (battle.round) throw Error('Eggs hatch between fights.');
  const egg = eggsOf(actor).find(item => item.instanceId === eggId);
  if (!egg || !eggReady(egg)) throw Error('That egg is not ready to hatch.');
  const called = petName(name);
  if (!called) throw Error('Give your pet a name.');
  if (!Object.hasOwn(GIFTS, gift)) throw Error('Choose what your pet can do.');
  if (!art) throw Error('Draw your pet first.');
  for (const item of actor.items) if (petKind(item)) delete item.petOut;
  const instanceId = 'hatched:' + eggId;
  actor.items[actor.items.indexOf(egg)] = {name: called, reference: 'pet|own|' + instanceId, instanceId, pet: 'own',
    custom: {art, gift, ...(gift === 'breath' && {element}), ...(floats && {floats: true})},
    unsellable: true, quantity: 1, petOut: true};
  delete actor.petHurt;
  delete actor.petDown;
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  return 'own:' + instanceId;
}

/** Put one pet at heel and send any other home; null sends them all home. */
export function callPet(battle, actor, kind) {
  if (battle.round) throw Error('Pets change over between fights.');
  if (kind && !petsOf(actor).includes(kind)) throw Error('That pet is not yours.');
  for (const item of actor.items ?? []) {
    if (!petKind(item)) continue;
    if (petKind(item) === kind) item.petOut = true;
    else delete item.petOut;
  }
  delete actor.petHurt;
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

/** Hand a character a new pet. It walks with them at once if nothing else is. */
export function adoptPet(actor, kind) {
  if (petsOf(actor).includes(kind)) throw Error('The ' + PETS[kind].name.toLowerCase() + ' is already yours.');
  (actor.items ??= []).push({...petItem(kind), ...(!petOut(actor) && {petOut: true})});
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
}

/** A night's or an hour's rest puts a hurt pet right. */
export function restPet(actor) {
  delete actor.petHurt;
  delete actor.petDown;
}
