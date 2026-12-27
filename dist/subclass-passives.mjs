// Subclass features that work on their own, with nothing to click.  combat.mjs calls each one at the
// moment it matters.  The ones that need a choice are buttons, in class-abilities.mjs.
import {actorIsUp,distanceFt,heal,incapacitated,log,occupies,rollDice} from './combat.mjs';
import {sizeRank} from './actor-space.mjs';
import {hasClassTrait as has,isRaging,levelOf} from './class-core.mjs';
import {forcedMove} from './forced-movement.mjs';
import {sameParty} from './parties.mjs';

const mod=(actor,ability)=>actor?.ability?.[ability] ?? 0;
const up=actor=>actorIsUp(actor) && occupies(actor);
export const allied=(first,second)=>first===second || (first.side==='party'
  ? second.side==='party' && sameParty(first,second) : first.side===second.side && first.side!=='neutral');
export const turnKey=battle=>(battle.combatId ?? '')+'|'+(battle.round ?? 0)+'|'+(battle.turn ?? 0);
/** True the first time in a turn; out of combat there are no turns to count. */
function once(battle,actor,key) {
  if (!battle.round) return true;
  if (actor[key]===turnKey(battle)) return false;
  actor[key]=turnKey(battle);
  return true;
}

// ── Attacking ──
/** Champion: the lowest die face that scores a critical hit with a weapon. */
export const critFrom=actor=>has(actor,'Superior Critical') ? 18 : has(actor,'Improved Critical') ? 19 : 20;

const strikeTypes={'Life Domain':'radiant','Twilight Domain':'radiant','Tempest Domain':'thunder','Trickery Domain':'poison',
  'Forge Domain':'fire','Order Domain':'psychic','Death Domain':'necrotic'};

/** Extra weapon damage that rides on a hit, once a turn: Divine Strike and Divine Fury. */
export function subclassStrikes(battle,attacker,weapon) {
  const riders=[];
  if (weapon.spellAttack) return riders;
  if (has(attacker,'Divine Strike') && once(battle,attacker,'divineStrikeTurn')) {
    const domain=Object.keys(strikeTypes).find(name=>has(attacker,name));
    riders.push({label:'Divine Strike',formula:(levelOf(attacker,'Cleric')>=14 ? 2 : 1)+'d8',type:strikeTypes[domain] ?? weapon.type});
  }
  if (isRaging(attacker) && has(attacker,'Divine Fury') && once(battle,attacker,'divineFuryTurn')) {
    riders.push({label:'Divine Fury',formula:'1d6+'+Math.floor(levelOf(attacker,'Barbarian')/2),type:'radiant'});
  }
  return riders;
}

/** Sacred Weapon adds Charisma to attack rolls while it lasts. */
export const sacredWeaponBonus=(actor,weapon)=>!weapon.spellAttack && actor.conditions?.some(effect=>effect.name==='Sacred Weapon')
  ? Math.max(1,mod(actor,'cha')) : 0;

/** Advantage from a vow, a wolf totem, or an assassin striking first. */
export function subclassAdvantage(battle,attacker,target,ranged) {
  if (attacker.conditions?.some(effect=>effect.vow===target.id)) return true;
  if (has(attacker,'Assassinate') && battle.round && target.actedCombat!==battle.combatId) return true;
  return !ranged && battle.actors.some(ally=>ally!==attacker && ally!==target && up(ally) && isRaging(ally) &&
    has(ally,'Totem Spirit: Wolf') && allied(ally,attacker) && distanceFt(ally,target)<=5);
}

/** Disadvantage on an opportunity attack against a Hunter who escapes the horde, or a raging eagle. */
export const slipsAway=target=>has(target,'Escape the Horde') || has(target,'Totem Spirit: Eagle') && isRaging(target);

/** Multiattack Defense: +4 AC against a creature that has already hit this turn. */
export const multiattackGuard=(battle,attacker,target)=>battle.round && target.guardedFrom===attacker.id+'|'+turnKey(battle) ? 4 : 0;
export function markHit(battle,attacker,target) {
  if (battle.round && has(target,'Multiattack Defense')) target.guardedFrom=attacker.id+'|'+turnKey(battle);
}

// ── Spells ──
/** Sheets carry a school as its letter or its full name. */
export const schoolCode=school=>({abjuration:'A',evocation:'V'})[String(school).toLowerCase()] ?? school;
/** What a subclass adds to a spell's damage roll. */
export function spellDamageBonus(caster,spell,type) {
  let bonus=0;
  if (spell.level===0 && has(caster,'Potent Spellcasting')) bonus+=Math.max(0,mod(caster,'wis'));
  if (schoolCode(spell.school)==='V' && has(caster,'Empowered Evocation')) bonus+=Math.max(0,mod(caster,'int'));
  if (type && has(caster,'Elemental Affinity') && has(caster,'Draconic Ancestry: '+type[0].toUpperCase()+type.slice(1))) {
    bonus+=Math.max(0,mod(caster,'cha'));
  }
  return bonus;
}
/** Potent Cantrip: a saved-against cantrip still does half. */
export const potentCantrip=(caster,spell)=>spell.level===0 && has(caster,'Potent Cantrip');

/** Sculpt Spells: up to 1 + spell level allies stand untouched inside an evocation. */
export function sculptedFrom(caster,spell,rank,creatures) {
  if (schoolCode(spell.school)!=='V' || !has(caster,'Sculpt Spells')) return new Set();
  return new Set(creatures.filter(creature=>creature!==caster && allied(caster,creature)).slice(0,1+(rank || spell.level || 0))
    .map(creature=>creature.id));
}

/** Disciple of Life: healing spells of 1st level and higher restore 2 + the spell's level more. */
export const healingBonus=(caster,rank)=>rank>=1 && has(caster,'Disciple of Life') ? 2+rank : 0;
export function blessedHealer(battle,caster,targets,rank) {
  if (rank<1 || !has(caster,'Blessed Healer') || !targets.some(target=>target!==caster)) return;
  const amount=heal(caster,2+rank);
  if (amount) log(battle,caster.name+' is healed '+amount+' HP as a Blessed Healer.');
}

// ── Defences ──
const auraBearers=(battle,actor,trait)=>(battle.actors ?? []).some(source=>has(source,trait) && up(source) && !incapacitated(source) &&
  allied(source,actor) && distanceFt(source,actor)<=(levelOf(source,'Paladin')>=18 ? 30 : 10));

/** The feature that keeps this condition off the creature, if one does. */
export function wardedBy(battle,actor,name) {
  if (name!=='Frightened' && name!=='Charmed') return null;
  if (isRaging(actor) && has(actor,'Mindless Rage')) return 'Mindless Rage';
  const aura=name==='Frightened' ? 'Aura of Courage' : 'Aura of Devotion';
  return auraBearers(battle,actor,aura) ? aura : null;
}
/** Aura of Warding: resistance to damage from spells. */
export const wardsSpells=(battle,actor)=>auraBearers(battle,actor,'Aura of Warding');

/** Arcane Ward soaks damage before the Abjurer does.  Returns how much it took. */
export function arcaneWardTakes(battle,actor,damage) {
  const taken=Math.min(actor.arcaneWard ?? 0,damage);
  if (taken>0) {
    actor.arcaneWard-=taken;
    log(battle,actor.name+'’s Arcane Ward absorbs '+taken+' damage ('+actor.arcaneWard+' left).');
  }
  return taken;
}
export function raiseArcaneWard(battle,caster,spell,rank) {
  if (schoolCode(spell.school)!=='A' || !(rank>=1) || !has(caster,'Arcane Ward')) return;
  const maximum=2*levelOf(caster,'Wizard')+Math.max(0,mod(caster,'int'));
  // The first abjuration since a long rest raises it whole; later ones mend it.
  caster.arcaneWard=caster.arcaneWard==null ? maximum : Math.min(maximum,caster.arcaneWard+2*rank);
  log(battle,caster.name+'’s Arcane Ward holds '+caster.arcaneWard+' HP.');
}

// ── Turns and kills ──
export function survivorHeals(battle,actor) {
  if (!has(actor,'Survivor') || actor.dead || !(actor.hp>0) || actor.hp>actor.maxHp/2) return;
  const amount=heal(actor,5+mod(actor,'con'));
  if (amount) log(battle,actor.name+' recovers '+amount+' HP as a Survivor.');
}
export function droppedFoe(battle,source,target) {
  if (!source || !has(source,"Dark One's Blessing") || !up(source) || allied(source,target)) return;
  const amount=Math.max(1,mod(source,'cha')+levelOf(source,'Warlock'));
  if (amount<=(source.tempHp ?? 0)) return;
  source.tempHp=amount;
  source.tempExpires=null;
  source.agathys=null;
  delete source.tempConcentration;
  log(battle,source.name+' gains '+amount+' temporary HP from Dark One’s Blessing.');
}
/** Dark One's Own Luck is kept for a save it can actually turn. */
export function darkLuck(battle,actor,result,dc,random) {
  const pool=actor.resources?.darkLuck;
  if (!pool?.current || result.kept===1 || result.total>=dc || result.total+10<dc) return;
  const roll=rollDice('1d10',{random,label:'Dark One’s Own Luck'});
  pool.current-=1;
  result.total+=roll.total;
  result.breakdown+=' + Dark One’s Own Luck '+roll.total;
  if (battle) log(battle,actor.name+' calls on Dark One’s Own Luck.');
}
/** Thunderbolt Strike: lightning shoves a Large or smaller creature away. */
export function thunderbolt(battle,source,target,map,random) {
  if (!source || !map || !has(source,'Thunderbolt Strike') || !up(target) || allied(source,target) ||
      sizeRank(target)>sizeRank({creatureSize:'L'})) return;
  forcedMove(battle,target,source,10,map,{mode:'away',random});
}
