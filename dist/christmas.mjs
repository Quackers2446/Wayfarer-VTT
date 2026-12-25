// Santa's sack: one present per character each Christmas, and presents wrapped from one character to another.
import {isChristmas, christmasYear} from './season.mjs';
import {classGifts, createGift, giftClass, wondrousCatalog} from './wondrous-items.mjs';
import {attunedGear, ATTUNEMENT_LIMIT, inventoryKey, itemIdentity} from './magic-inventory.mjs';
import {equipmentSlots} from './loadout-state.mjs';
import {grantInventoryItem} from './world-interactions.mjs';
import {syncItemSpells} from './weapon-effects.mjs';

const ids = actor => [actor.id, actor.gameActorId, 'party:' + actor.id, actor.id?.replace(/^party:/, '')];
const friends = (battle, actor) => battle.actors.filter(other => other !== actor && other.side === 'party' && !other.dead && !other.summoner && !other.companionOf);
const gifts = battle => battle.story?.christmas?.gifts ?? [];
const owns = (actor, id) => ids(actor).includes(id);

/** Whether this character already had their present this year (a flag, or the present itself). */
export function hadPresent(actor, year = christmasYear()) {
  return actor.santaGift === year || (actor.items ?? []).some(item => item.santaYear === year && owns(actor, item.santaFor));
}

// Potions, scraps of the person's own body of magic and the rest: only plain things that can change hands.
export const wrappable = actor => (actor.items ?? []).filter(item => (item.quantity ?? 1) > 0 && !item.attunedBy && !item.equippedBy &&
  !item.curseBound && !item.delveLoot && !Object.values(actor.loadout ?? {}).includes(item.instanceId ?? Symbol()));

export function santaTalk(battle, actor) {
  const klass = giftClass(actor), choices = [];
  if (!hadPresent(actor)) choices.push({id: 'santa-present', label: 'Ask Santa for your present', detail: 'One present each, every Christmas'});
  for (const gift of gifts(battle).filter(gift => owns(actor, gift.to))) {
    choices.push({id: 'santa-open:' + gift.id, label: 'Open the present from ' + gift.fromName, detail: ''});
  }
  for (const gift of gifts(battle).filter(gift => owns(actor, gift.from))) {
    choices.push({id: 'santa-return:' + gift.id, label: 'Take back ' + gift.fromLabel + ' meant for ' + gift.toName, detail: ''});
  }
  const picked = friends(battle, actor).find(other => other.id === actor.wrappingFor);
  if (picked) {
    for (const item of wrappable(actor).slice(0, 12)) {
      choices.push({id: 'santa-wrap:' + inventoryKey(item), label: 'Wrap ' + itemIdentity(item) + ' for ' + picked.name, detail: ''});
    }
    choices.push({id: 'santa-wrap-cancel', label: 'Never mind the wrapping', detail: ''});
  } else if (wrappable(actor).length) {
    for (const other of friends(battle, actor)) choices.push({id: 'santa-for:' + other.id, label: 'Wrap a present for ' + other.name, detail: ''});
  }
  const text = picked ? '“Wrapping for ' + picked.name + '! Hand it here. I have paper with little bells on.”' :
    hadPresent(actor) ? '“You have had yours, and very fine you look with it. But there’s always time to give one.”' :
    '“Ho! There you are. I have something in this sack with your name on it' + (klass ? ', and it suits a ' + klass.toLowerCase() : '') + '.”';
  return {text, choices};
}

function giveFromSack(battle, actor, random) {
  if (hadPresent(actor)) throw Error('Santa checks his list. You have had your present this year.');
  const options = classGifts(actor), id = options[Math.min(options.length - 1, Math.floor(random() * options.length))];
  const item = createGift(id);
  item.santaYear = christmasYear();
  item.santaFor = actor.id;
  (actor.items ??= []).push(item);
  actor.santaGift = item.santaYear;
  let note = '';
  if (item.attunement) {
    if (attunedGear(actor).length < ATTUNEMENT_LIMIT) {
      item.attunedBy = actor.id;
      if (!item.weapon) item.equippedBy = actor.id;
      note = item.weapon ? ' You are attuned; equip it from your character sheet.' : ' You are attuned and wearing it.';
    } else note = ' All three attunement slots are full: swap one out after a rest.';
  } else note = ' Equip it from your character sheet.';
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  syncItemSpells(actor);
  return 'Santa rummages to the very bottom of the sack and hands you a ' + wondrousCatalog[id].name + '. ' + wondrousCatalog[id].description + note;
}

// A potion is listed twice, among the items and among the drinks; both lists move together.
function takePotion(actor, item, quantity) {
  const potion = actor.potions?.find(entry => entry.name.toLowerCase() === item.name.toLowerCase());
  if (potion) potion.quantity = Math.max(0, potion.quantity - quantity);
}

/** Returns the line to show, and the characters whose belongings changed. */
export function runSantaChoice(battle, actor, id, random = Math.random) {
  if (!isChristmas()) throw Error('Santa has gone home until December.');
  if (id === 'santa-present') return {text: giveFromSack(battle, actor, random), changed: [actor]};
  if (id.startsWith('santa-for:')) {
    actor.wrappingFor = id.slice('santa-for:'.length);
    return {text: '', changed: []};
  }
  if (id === 'santa-wrap-cancel') {
    delete actor.wrappingFor;
    return {text: '', changed: []};
  }
  battle.story ??= {visited: [], rescued: false};
  const book = (battle.story.christmas ??= {gifts: []});
  if (id.startsWith('santa-wrap:')) {
    const to = friends(battle, actor).find(other => other.id === actor.wrappingFor);
    const item = wrappable(actor).find(entry => inventoryKey(entry) === id.slice('santa-wrap:'.length));
    if (!to || !item) throw Error('That present can’t be wrapped just now.');
    // One of a stack goes in the box; the rest stay in the pack.
    const wrapped = {...structuredClone(item), quantity: 1};
    if ((item.quantity ?? 1) > 1) item.quantity -= 1;
    else {
      actor.items = actor.items.filter(entry => entry !== item);
      for (const slot of equipmentSlots) if (item.instanceId && actor.loadout?.[slot] === item.instanceId) actor.loadout[slot] = null;
    }
    takePotion(actor, wrapped, 1);
    book.gifts.push({id: crypto.randomUUID(), from: actor.id, fromName: actor.name, fromLabel: itemIdentity(wrapped), to: to.id, toName: to.name, item: wrapped});
    delete actor.wrappingFor;
    actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
    return {text: 'Santa ties the bow. ' + to.name + ' can open it by talking to him.', changed: [actor], log: actor.name + ' wraps a present for ' + to.name + '.'};
  }
  const [kind, giftId] = id.split(':');
  const gift = book.gifts.find(entry => entry.id === giftId && owns(actor, kind === 'santa-open' ? entry.to : entry.from));
  if (!gift) throw Error('That present is no longer under the tree.');
  book.gifts = book.gifts.filter(entry => entry !== gift);
  grantInventoryItem(actor, {...gift.item, ...(gift.item.instanceId ? {instanceId: crypto.randomUUID()} : {})});
  actor.rewardsRevision = (actor.rewardsRevision ?? 0) + 1;
  syncItemSpells(actor);
  return {text: kind === 'santa-open' ? 'Under the paper: ' + itemIdentity(gift.item) + ', from ' + gift.fromName + '.' :
    'Santa slips ' + itemIdentity(gift.item) + ' back to you without a word.', changed: [actor]};
}
