// Summoned creatures: ordinary battle actors with extra bookkeeping fields.
//   summoner (caster id), summonSpell (rule reference), summonExpires (elapsed seconds), summonConcentration (bool)
// They join initiative right after the caster, so for party casters they act in the caster's shared-turn group.
import {makeActor,log,joinInitiative,actorIsUp,occupies,spendObjectAction,distanceFt,placeToken,canStand} from './combat.mjs';
import {extraSlots} from './spell-scaling.mjs';
import {familiarForms} from './familiar-forms.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';

const beastForms={air:{hp:20,flySpeed:60},land:{hp:30,climbSpeed:30},water:{hp:30,swimSpeed:30}};

export function summonForms(profile) {
  if(profile==='familiar')return Object.keys(familiarForms);
  return profile==='bestial-spirit'?Object.keys(beastForms):[];
}

export function familiarComponents(actor) {
  return actor.items?.find(item=>inventoryQuantity(item)>0 && /^(?:familiar (?:incense|components)|charcoal,? incense,? and herbs)$/i.test(item.name));
}

export function consumeFamiliarComponents(caster,item) {
  item.quantity=inventoryQuantity(item)-1;
  caster.rewardsRevision=(caster.rewardsRevision ?? 0)+1;
}

export function familiarOf(battle,owner) {
  return battle.actors.find(actor=>actor.familiar && actor.summoner===owner.id && actorIsUp(actor) && !actor.dismissed);
}

export function pocketFamiliar(battle,owner) {
  const familiar=familiarOf(battle,owner);
  if(!familiar || !occupies(familiar))throw Error('Your familiar is already dismissed.');
  spendObjectAction(battle,owner,'Dismiss Familiar');
  Object.assign(familiar,{pocketed:true,x:null,y:null});
  log(battle,familiar.name+' returns to its pocket dimension.');
}

export function recallFamiliar(battle,owner,point,map,random=Math.random) {
  const familiar=familiarOf(battle,owner);
  if(!familiar?.pocketed || !occupies(owner) || distanceFt(owner,point)>30 || !canStand(battle,familiar,point.x,point.y,map))
    throw Error('Choose an unoccupied space within 30 ft for your familiar.');
  spendObjectAction(battle,owner,'Recall Familiar');
  delete familiar.pocketed;
  familiar.sceneKey=map?.key;
  placeToken(battle,familiar,point.x,point.y,map);
  if(battle.round)joinInitiative(battle,familiar,random);
  log(battle,familiar.name+' returns.');
}

function summonForm(spec,form,slot,type) {
  if (spec.profile==='familiar') {
    return {...spec,...familiarForms[form],creatureType:type};
  }
  if (spec.profile==='bestial-spirit') {
    return {...spec,...beastForms[form],name:'Bestial Spirit · '+form,ac:11+slot,swings:Math.floor(slot/2),stats:{darkvision:60,flyby:form==='air',packTactics:form!=='air'}};
  }
  return spec;
}

export function summonFits(battle,spec,point,map,form,slot) {
  const selected=summonForm(spec,form,slot);
  return !spec.profile || canStand(battle,{id:'new-summon',creatureSize:selected.size},point.x,point.y,map);
}

export function summonedBy(battle, casterId) {
  return battle.actors.filter(actor => actor.summoner === casterId && !actor.dismissed);
}

function summonAttack(spec, rule, caster, slot) {
  const extra = Math.floor(extraSlots(rule, slot) / (spec.upcastStep ?? 1)), term = spec.upcast ? spec.upcast.replace(/\s+/g, '') : '';
  let damage = spec.damage + (term ? Array.from({length: extra}, () => /^[+-]/.test(term) ? term : '+' + term).join('') : '');
  const ability = spec.addAbility && Number.isFinite(caster.spellAbility) ? caster.spellAbility : 0;
  if (ability) damage += (ability > 0 ? '+' : '') + ability;
  const attack = {name: spec.name, bonus: spec.bonus === 'spell' ? caster.spellAttack ?? 0 : spec.bonus, damage, type: spec.type, magical: true, spellAttack: spec.bonus === 'spell'};
  if (spec.normalRange) {attack.normalRange = spec.normalRange; attack.longRange = spec.longRange ?? spec.normalRange;}
  else attack.reach = spec.reach ?? 5;
  return attack;
}

// Spiritual Weapon is a spectral force, not a creature: enemies cannot target it and
// it can only attack while the caster is able to command it.
const spectralWeapon = (rule) => String(rule?.name ?? '').trim().toLowerCase() === 'spiritual weapon' ||
  /(^|\|)spiritual weapon$/.test(String(rule?.reference ?? ''));

// Place `block.summon` creatures near `square`.  Returns the new actors.
export function spawnSummons(battle, caster, rule, spec, square, slot, {map,canStand,form,type,random=Math.random}) {
  const profile=spec.profile;
  spec=summonForm(spec,form,slot,type);
  const count = (spec.count?.base ?? 1) + extraSlots(rule, slot) * (spec.count?.perSlot ?? 0);
  const spectral = spectralWeapon(rule);
  const created = [];
  const taken = new Set();
  const spots = [square];
  if(profile==='familiar'){
    const old=familiarOf(battle,caster);
    if(old)dismissSummons(battle,caster.id,{only:old.id});
  }
  for (let radius = 1; radius <= 3; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === radius) spots.push({x: square.x + dx, y: square.y + dy});
  for (let index = 0; index < count; index++) {
    const hp = spec.hp + extraSlots(rule, slot) * (spec.hpPerSlot ?? 0);
    const actor = makeActor({
      ...spec.stats,partyId:caster.partyId,sceneKey:caster.sceneKey ?? map?.key,
      ...(profile==='familiar'?{familiar:true,summonOwnTurn:true,statName:spec.name,source:'MM'}:{}),
      ...(profile==='bestial-spirit'?{summonOwnTurn:true,summonInitiativeOwner:caster.id}:{}),
      flySpeed:spec.flySpeed,swimSpeed:spec.swimSpeed,climbSpeed:spec.climbSpeed,
      name: count > 1 ? spec.name + ' ' + (index + 1) : spec.name, side: caster.side, hp, maxHp: hp, ac: spec.ac, speed: spec.speed,
      attacks: (spec.attacks ?? []).map(attack => summonAttack(attack, rule, caster, slot)), swings: spec.swings ?? 1,
      creatureSize: spec.size ?? 'M', creatureType: spec.creatureType ?? 'construct', initiative: caster.initiative ?? 0, initiativeRoll: caster.initiativeRoll,
      summoner: caster.id, summonSpell: rule.reference, summonConcentration: Boolean(rule.concentration),
      summonExpires: rule.duration ? (battle.elapsed ?? 0) + rule.duration : null, conditionImmune: spectral ? ['charmed', 'frightened', 'poisoned'] : [],
      spectralWeapon: spectral, untargetable: spectral,
    });
    const spot = spots.find(candidate => !taken.has(candidate.x + ':' + candidate.y) && map && candidate.x >= 0 && candidate.y >= 0 && candidate.x < map.cols && candidate.y < map.rows && canStand(battle, actor, candidate.x, candidate.y, map));
    if (!spot) {log(battle, 'There is no room for ' + actor.name + '.'); continue;}
    taken.add(spot.x + ':' + spot.y);
    actor.x = spot.x; actor.y = spot.y;
    battle.actors.push(actor);
    if (battle.round && profile==='familiar') joinInitiative(battle,actor,random);
    else if (battle.round && battle.order.includes(caster.id)) {
      const at = battle.order.indexOf(caster.id) + 1 + created.length;
      battle.order.splice(at, 0, actor.id);
      if (at <= battle.turn) battle.turn += 1;
    }
    created.push(actor);
    log(battle, actor.name + ' appears.');
  }
  return created;
}

// Dismiss summons.  Marked, not removed, while combat runs so initiative indices stay valid; pruneDismissed removes them later.
export function dismissSummons(battle, casterId, {concentrationOnly = false, only = null} = {}) {
  for (const actor of battle.actors) {
    if (actor.dismissed || !actor.summoner) continue;
    if (only ? actor.id !== only : actor.summoner !== casterId || concentrationOnly && !actor.summonConcentration) continue;
    log(battle, actor.name + ' vanishes.');
    actor.dismissed = true; actor.dead = true; actor.hp = 0; actor.x = null; actor.y = null; actor.conditions = [];
    if (actor.carrying) {const body = battle.actors.find(other => other.id === actor.carrying); if (body) body.carriedBy = null; actor.carrying = null;}
    if (actor.dragging) {const body = battle.actors.find(other => other.id === actor.dragging); if (body) body.draggedBy = null; actor.dragging = null;}
  }
  pruneDismissed(battle);
}

export function pruneDismissed(battle) {
  if (battle.round || !battle.actors.some(actor => actor.dismissed)) return;
  const gone = new Set(battle.actors.filter(actor => actor.dismissed).map(actor => actor.id));
  battle.actors = battle.actors.filter(actor => !gone.has(actor.id));
  battle.order = (battle.order ?? []).filter(id => !gone.has(id));
}
