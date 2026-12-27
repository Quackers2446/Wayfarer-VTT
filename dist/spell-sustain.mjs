import {actorIsUp,log,savingThrow} from './combat.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';
import {managesWeapons,slotItem} from './equipment.mjs';
import {cleanLoadout} from './loadout-state.mjs';

export const spellSustainActions=Object.freeze({
  'heat-metal':{name:'Pulse Heat Metal',timing:'bonus'},
  'aura-of-vitality':{name:'Mend with the Aura',timing:'bonus',aim:'creature',prompt:'Choose a creature within 30 feet to heal.'},
  telekinesis:{name:'Move with Telekinesis',timing:'action',aim:'any',prompt:'Choose a square to move the held creature to, or another creature to seize.'},
  eyebite:{name:'Turn the Eyebite gaze',timing:'action',aim:'creature',prompt:'Choose a creature within 60 feet.'},
  compulsion:{name:'March the compelled',timing:'bonus',aim:'point',prompt:'Choose a square in the direction they should march.'},
  'grasping-vine':{name:'Lash with the vine',timing:'bonus',aim:'creature',prompt:'Choose a creature within 30 feet of the vine.'},
  'dispel-evil-and-good':{name:'Dismiss or break a spell',timing:'action',aim:'creature',prompt:'Choose a creature within 5 feet. This ends the spell.'},
  'call-lightning':{name:'Call down lightning',timing:'action',aim:'point'},
  sunbeam:{name:'Release Sunbeam',timing:'action',aim:'point'},
  meteors:{name:'Hurl meteors',timing:'bonus',aim:'point',prompt:'Choose where the meteor lands, within 120 feet.'},
  'flame-blade':{name:'Strike with Flame Blade',timing:'action',aim:'creature',guess:true,prompt:'Choose a creature within melee reach, or guess a square.'},
});

const thisTurn=(battle,sustain)=>sustain.round===battle.round && sustain.combat===battle.combatId;
/** The volley that comes with casting Minute Meteors, still to be had: it costs no bonus action. */
export const meteorsFree=(battle,sustain)=>sustain?.mode==='meteors' && Boolean(sustain.free) && thisTurn(battle,sustain);
/** Meteors already hurled this turn. */
export const meteorsThrown=(battle,sustain)=>sustain?.mode==='meteors' && Boolean(battle.round) && !sustain.free && thisTurn(battle,sustain);

const metalArmor=/\b(chain(?: mail| shirt)?|scale mail|breastplate|half plate|plate|splint|ring mail|studded leather)\b/i;
const metalWeapon=/\b(dagger|(?:long|short|great|broad)?sword|rapier|scimitar|(?:battle|great|hand)?axe|javelin|spear|mace|flail|(?:war|light)?[ -]?hammer|sickle|pike|lance|halberd|glaive|trident|morningstar|naginata)\b/i;
const metallic=item=>!item.material || /metal|steel|iron|silver|copper|bronze|mithral|adamantine|brass/i.test(item.material);

export function heatMetalEquipment(actor,battle) {
  if(!actor || actor.wildShape)return [];
  const armor=String(actor.wornArmor ?? battle.sheets?.[actor.id]?.sheetEdits?.armor ?? '').replaceAll('-',' ');
  const options=!Object.hasOwn(actor.loadout ?? {},'armor') && metalArmor.test(armor)?[{id:'armor:'+armor,name:armor,worn:true}]:[];
  for (const slot of ['armor','mainHand','offHand']) {
    const item=slotItem(actor,slot);
    if (!item || !metallic(item) || !(item.material || metalArmor.test(item.name) || metalWeapon.test(item.name))) continue;
    options.push({id:'item:'+item.instanceId,name:item.name,worn:slot==='armor' || /\bshield\b/i.test(item.name),instanceId:item.instanceId});
  }
  for (const item of actor.items ?? []) {
    if (inventoryQuantity(item)>0 && item.equippedBy===actor.id && metallic(item) && (item.material || metalArmor.test(item.name))) {
      options.push({id:'item:'+(item.instanceId ?? item.reference ?? item.name),name:item.name,worn:true});
    }
  }
  const weapons=new Set();
  for (const weapon of managesWeapons(actor) ? [] : actor.attacks ?? []) {
    if (!weapon.spellAttack && !weapon.unarmed && metallic(weapon) && (weapon.material || metalWeapon.test(weapon.name))) weapons.add(weapon.name);
  }
  for (const name of weapons) options.push({id:'weapon:'+name,name,worn:false});
  return options;
}

export function heatMetalContact(ctx,target,equipment,addStatus) {
  const {battle,caster,rule,map,random,dc}=ctx;
  if (!actorIsUp(target) || ctx.heatedContact!==target.id || caster.concentration?.sustain?.mode!=='heat-metal') return;
  const save=savingThrow(target,'con',{battle,dc,map,random});
  log(battle,target.name+' Constitution save vs DC '+dc+' · '+(save.saved?'succeeds.':'fails.'));
  if (!save.saved && !equipment.worn) {
    if (!equipment.instanceId) target.attacks=target.attacks.filter(attack=>attack.name!==equipment.name);
    const item=target.items?.find(item=>inventoryQuantity(item)>0 &&
      (equipment.instanceId ? item.instanceId===equipment.instanceId : item.name===equipment.name));
    if(item){
      item.quantity=inventoryQuantity(item)-1;
      if (target.loadout) target.loadout=cleanLoadout(target.loadout,target.items);
      target.rewardsRevision=(target.rewardsRevision ?? 0)+1;
    }
    const dropped={...(item ?? {name:equipment.name}),quantity:1};
    delete dropped.equippedBy;
    delete dropped.attunedBy;
    delete dropped.equipmentOrigin;
    (battle.markers ??= []).push({id:'drop:'+crypto.randomUUID(),type:'treasure',name:equipment.name,presentAs:'bag',dropped:true,
      sceneKey:map?.key,x:target.x,y:target.y,...(target.onDeck?{onDeck:true}:{}),items:[dropped],lootCurrency:{},lootInitialized:true,looted:false});
    caster.concentration.sustain.equipment={...equipment,dropped:true};
    log(battle,target.name+' drops '+equipment.name+'.');
    return;
  }
  addStatus(ctx,target,{name:rule.name+' · Burning grip',attack:'dis',check:'dis',until:'casterStart',duration:6});
}
