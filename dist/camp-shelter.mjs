import {actorCells, sizeRank} from './actor-space.mjs';
import {lineSquares} from './spell-shapes.mjs';
import {ruleKey} from './spell-rule-schema.mjs';
import {actorPartyId} from './parties.mjs';

export const hutDuration = 8 * 3600;
const altitude = actor => actor.absoluteAltitudeFt ?? actor.altitudeFt ?? 0;
const key = ({x,y}) => x+':'+y;
export const insideShelter = (zone, actor) => Number.isFinite(actor?.x) && Number.isFinite(actor?.y) &&
  Math.abs(altitude(actor)-zone.shelter.altitude)<=10 && actorCells(actor).every(cell=>zone.cells.includes(key(cell)));

const shelterPresent = (battle, zone, map) => zone.shelter && zone.expires>(battle.elapsed ?? 0) &&
  (zone.sceneKey ?? map?.key)===(map?.key ?? zone.sceneKey) && battle.actors.some(actor=>actor.id===zone.caster &&
    !actor.dead && !actor.escaped && !actor.carriedBy && !actor.draggedBy &&
    (actor.sceneKey ?? zone.sceneKey)===zone.sceneKey && insideShelter(zone,actor));

export function expireShelters(battle) {
  if (battle.spellZones?.some(zone=>zone.shelter && !shelterPresent(battle,zone))) {
    battle.spellZones=battle.spellZones.filter(zone=>!zone.shelter || shelterPresent(battle,zone));
  }
}

export function partyShelter(battle, map, party) {
  return battle.spellZones?.find(zone=>shelterPresent(battle,zone,map) && party.length &&
    party.every(actor=>zone.shelter.occupants.includes(actor.id) && insideShelter(zone,actor)) &&
    !battle.actors.some(actor=>actor.side==='hostile' && actor.hp>0 && !actor.dead && !actor.escaped && !actor.surrendered &&
      (actor.sceneKey ?? map.key)===map.key && zone.shelter.occupants.includes(actor.id) && insideShelter(zone,actor)));
}

export function shelterBlocksEntry(battle, map, actor, x, y) {
  return battle.spellZones?.some(zone=>shelterPresent(battle,zone,map) && !zone.shelter.occupants.includes(actor.id) &&
    Math.abs(altitude(actor)-zone.shelter.altitude)<=10 && actorCells({...actor,x,y}).some(cell=>zone.cells.includes(key(cell))));
}

export function shelterBlocksPath(battle, map, from, to, {vision, spellRank} = {}) {
  return battle.spellZones?.some(zone=>{
    if (!shelterPresent(battle,zone,map) || spellRank>3 && zone.rule.edition==='2024') return false;
    const start=Number.isFinite(from.x) && Number.isFinite(from.y) && zone.cells.includes(key(from)) &&
      Math.abs(altitude(from)-zone.shelter.altitude)<=10;
    const end=Number.isFinite(to.x) && Number.isFinite(to.y) && zone.cells.includes(key(to)) &&
      Math.abs(altitude(to)-zone.shelter.altitude)<=10;
    if (start) return !vision && !end;
    if (end) return true;
    if (![from.x,from.y,to.x,to.y].every(Number.isInteger) || Math.abs(altitude(from)-zone.shelter.altitude)>10 &&
        Math.abs(altitude(to)-zone.shelter.altitude)>10) return false;
    if (zone.square.x<Math.min(from.x,to.x)-2 || zone.square.x>Math.max(from.x,to.x)+2 ||
        zone.square.y<Math.min(from.y,to.y)-2 || zone.square.y>Math.max(from.y,to.y)+2) return false;
    return lineSquares(from,to).some(cell=>zone.cells.includes(key(cell)));
  });
}

export function makeShelter(battle, caster, map, rule, cells) {
  if (!map?.key || !cells.length) throw Error('Choose a place on the map to cast Tiny Hut.');
  const zone={id:crypto.randomUUID(),custom:true,caster:caster.id,name:rule.name,sceneKey:map.key,rule:{...rule,shape:'circle',radius:10},
    side:caster.side,concentration:false,blocksVision:false,tint:'#85b4ea48',square:{x:caster.x,y:caster.y},cells,
    shelter:{altitude:altitude(caster),occupants:[]}};
  const creatures=battle.actors.filter(actor=>!actor.dead && !actor.escaped && !actor.carriedBy && !actor.draggedBy &&
    (actor.sceneKey ?? map.key)===map.key && Number.isFinite(actor.x) && Number.isFinite(actor.y) &&
    Math.abs(altitude(actor)-zone.shelter.altitude)<=10 && actorCells(actor).some(cell=>cells.includes(key(cell))));
  if (!creatures.includes(caster) || creatures.some(actor=>!insideShelter(zone,actor)) ||
      rule.edition==='2014' && (creatures.length>10 || creatures.some(actor=>sizeRank(actor)>2))) {
    throw Error('Everyone in the area must fit inside Tiny Hut.');
  }
  zone.shelter.occupants=creatures.map(actor=>actor.id);
  return zone;
}

export const tinyHutSpell = spell => /^(?:(?:x?phb)\|)?(?:leomunds )?tiny hut$/.test(spell?.reference || spell?.key || ruleKey(spell?.name ?? ''));
export const tinyHutRitual = actor => actor?.spells?.find(spell=>tinyHutSpell(spell) && !spell.customUse && !spell.castUsage &&
  (spell.prepared!==false || spell.edition==='2014' && actor.classRules?.levels?.Wizard>0));

export function waitingCamp(battle,map,actor) {
  const key=map?.key+':'+actorPartyId(actor), ambush=battle.rest?.ambushes?.[key];
  if (!ambush) return null;
  const foes=battle.actors.filter(foe=>ambush.foes.includes(foe.id) && foe.hp>0 && !foe.dead && !foe.escaped &&
    !foe.surrendered && foe.x!=null && (foe.sceneKey ?? map.key)===map.key);
  return foes.length ? {key,ambush,foes} : null;
}

export function outsideCampFoe(battle,map,actor,foe) {
  const ambush=battle.rest?.ambushes?.[map?.key+':'+actorPartyId(actor)];
  return Boolean(ambush?.foes.includes(foe.id) && insideShelter(ambush,actor));
}
