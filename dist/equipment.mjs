import {spellDarkvision} from './utility-spells.mjs';
import {itemDarkvision} from './wondrous-items.mjs';
import {scaleAttack,abilityModifiers} from './attack-scaling.mjs';
import {catalogWeapon,monkWeapon,weaponProperties} from './weapon-properties.mjs';
import {ruleKey} from './rules-library.mjs';
import {cleanLoadout,equipmentSlots} from './loadout-state.mjs';

export const armorTable = {
  unarmored:['Unarmored (10 + Dexterity modifier)',10,Infinity],
  padded:['Padded',11,Infinity,0,true],leather:['Leather',11,Infinity],
  'studded-leather':['Studded Leather',12,Infinity],hide:['Hide',12,2],
  'chain-shirt':['Chain Shirt',13,2],'scale-mail':['Scale Mail',14,2,0,true],
  breastplate:['Breastplate',14,2],'half-plate':['Half Plate',15,2,0,true],
  'ring-mail':['Ring Mail',14,null,0,true],'chain-mail':['Chain Mail',16,null,13,true],
  splint:['Splint',17,null,15,true],plate:['Plate',18,null,15,true],
};

const armorKey=name=>ruleKey(name).replace(/^(?:armor )?of /,'').replace(/ (?:armor|armour)$/,'').replaceAll(' ','-');
const typeName=type=>({LA:'light',MA:'medium',HA:'heavy'})[type];
const damageType=type=>({B:'bludgeoning',P:'piercing',S:'slashing'})[type];
const quantity=item=>item?.quantity ?? 1;
const ownsSlot=(actor,slot)=>Object.hasOwn(actor.loadout ?? {},slot);
const identified=item=>item && quantity(item)>0 && !item.unidentified;
const flat=n=>n>0 ? '+'+n : n<0 ? String(n) : '';
export const itemAttunement = item => item?.artificerInfusion?.attunement || item?.attunement;
export const itemAttunedBy = item => item?.artificerInfusion?.attunement ? item.artificerInfusion.attunedBy : item?.attunedBy;
export const isStaffOfFrost = item => identified(item) && /^staff of frost\b/i.test(item.name ?? "");

function baseItemName(item) {
  return item.name.replace(/^\+[123]\s+|,?\s+\+[123]$|\s+\(\+[123]\)$/g,'').trim();
}

export function equipmentItem(item) {
  if (!identified(item) || typeof item.name!=='string') return null;
  const infusion=item.artificerInfusion;
  const type=item.type?.split('|')[0];
  const name=baseItemName(item), baseName=item.baseArmor || String(item.baseItem ?? '').split('|')[0];
  const key=armorKey(baseName || name);
  const armor=Object.hasOwn(armorTable,key) && key!=='unarmored' ? armorTable[key] : null;
  const enhancement=(item.enhancement ?? Number(item.name.match(/\+([123])\b/)?.[1] ?? 0)) + (infusion?.bonus ?? 0);
  if (type==='S' || key==='shield') return {kind:'shield',slots:['offHand'],ac:2+enhancement};
  if (armor || typeName(type) && Number.isFinite(item.ac)) {
    const cap=armor ? armor[2] : type==='LA' ? Infinity : type==='MA' ? 2 : null;
    return {kind:'armor',slots:['armor'],category:cap===Infinity ? 'light' : cap===null ? 'heavy' : 'medium',
      ac:(item.ac ?? armor?.[1])+enhancement,cap,strength:item.strength ?? armor?.[3] ?? 0,stealth:Boolean(item.stealth ?? armor?.[4])};
  }
  const printed=['M','R'].includes(type) && item.dmg1 ? {...item,type,property:item.property?.map(value=>value.split('|')[0])} : null;
  const frostStaff=isStaffOfFrost(item);
  const weapon=catalogWeapon({...item,name,baseWeapon:item.baseWeapon ?? (baseName || (frostStaff?'Quarterstaff':undefined))}) ?? printed;
  if (frostStaff || item.kind==='weapon' || item.weapon || weapon && (ruleKey(weapon.name)===ruleKey(name) ||
      enhancement || item.baseWeapon || item.baseItem || item.reference==='wdmm|glowing longsword' ||
      /^(?:vernal bloom|verdant bloom|hestia s fury)$/.test(ruleKey(name)))) {
    const props=weaponProperties({...item,name,baseWeapon:item.baseWeapon ?? weapon?.name,
      finesse:item.finesse ?? weapon?.property?.includes('F'),rangedWeapon:item.rangedWeapon ?? weapon?.type==='R',
      twoHanded:item.twoHanded ?? weapon?.property?.includes('2H'),versatile:item.versatile ?? weapon?.property?.includes('V'),
      light:item.light===true || Boolean(weapon?.property?.includes('L'))});
    return {kind:'weapon',slots:props.twoHanded ? ['mainHand'] : ['mainHand','offHand'],weapon,props,enhancement};
  }
  if (item.wondrous && item.slot) return {kind:'accessory',slots:item.slot==='ring' ? ['ring1','ring2'] : [item.slot]};
  if (infusion?.name==='Weapon of Warning' && !weapon) return {kind:'accessory',slots:['mainHand','offHand']};
  if (infusion?.name==='+1 Wraps of Unarmed Power') return {kind:'accessory',slots:['gloves']};
  if ((item.bonuses || infusion) && (type==='RG' || /\bring\b/i.test(name))) return {kind:'accessory',slots:['ring1','ring2']};
  if (infusion?.vessel==='focus' || infusion?.vessel==='wand') return {kind:'accessory',slots:['mainHand','offHand']};
  if (infusion?.name==='Mind Sharpener') return {kind:'accessory',slots:infusion.source==='EFA' ? ['ring1','ring2'] : ['cloak']};
  if (infusion?.vessel==='boots' || infusion?.vessel==='head' || infusion?.vessel==='gloves' || infusion?.vessel==='cloak') {
    return {kind:'accessory',slots:[infusion.vessel]};
  }
  if (item.bonuses && /^cloak of /i.test(name)) return {kind:'accessory',slots:['cloak']};
  return null;
}

export function slotItem(actor,slot) {
  const id=actor.loadout?.[slot];
  return id ? actor.items?.find(item=>item.instanceId===id && identified(item) &&
    (!itemAttunement(item) || attunedTo(actor,item))) : undefined;
}

const attunedTo=(actor,item)=>Boolean(itemAttunedBy(item) &&
  [actor.id,actor.gameActorId,'party:'+actor.id,actor.id?.replace(/^party:/,'')].includes(itemAttunedBy(item)));

export function equippedInfusion(actor,name) {
  if (actor?.wildShape || !actor) return null;
  return equipmentSlots.map(slot=>slotItem(actor,slot)).find(item=>item?.artificerInfusion?.name===name)?.artificerInfusion ?? null;
}

// Table ruling: Pebbly sees 60 ft in the dark, whatever species their imported sheet names.
export const grantedDarkvision = name => /\bpebbly\b/i.test(name ?? '') ? 60 : 0;
export const darkvisionRange = actor => itemDarkvision(actor, Math.max(actor.darkvision ?? 0, spellDarkvision(actor),
    actor.side === 'party' && !actor.wildShape ? grantedDarkvision(actor.name) : 0)) +
  (equippedInfusion(actor,'Replicate Magic Item · Goggles of Night') ? 60 : 0);

export function legacyEquipment(actor) {
  return actor.equipmentRules ?? {
    armor:actor.sheetEdits?.armor, shield:Boolean(actor.sheetEdits?.shield),
    armorTraining:actor.rulesDetails?.classDetails?.classes?.length ? actor.rulesDetails.armor : null,
    weaponTraining:actor.rulesDetails?.weapons ?? [],
  };
}

export function equipmentDefenses(actor) {
  const sheet=legacyEquipment(actor);
  const armor=ownsSlot(actor,'armor') ? slotItem(actor,'armor') :
    sheet.armor && sheet.armor!=='unarmored' ? {name:armorTable[sheet.armor]?.[0] ?? sheet.armor} : null;
  const offHand=ownsSlot(actor,'offHand') ? slotItem(actor,'offHand') : sheet.shield ? {name:'Shield'} : null;
  const shield=equipmentItem(offHand)?.kind==='shield' ? offHand : null;
  return {armor,armorRule:equipmentItem(armor),shield,shieldRule:equipmentItem(shield)};
}

function armorTrained(actor,category,name) {
  const training=legacyEquipment(actor).armorTraining;
  if (!training) return true; // An unparsed import keeps its training as entered on the sheet.
  return training.map(ruleKey).some(label=>[category,category+' armor',category+'s',ruleKey(name)].includes(label));
}

export function equipmentDisadvantage(actor,ability,{stealth=false}={}) {
  if (actor.wildShape || !ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return false;
  const {armor,armorRule,shield}=equipmentDefenses(actor);
  // Elven chain asks for no training.
  const untrainedArmor=armorRule && armor.wondrous!=='elven-chain' && !armorTrained(actor,armorRule.category,armor.name);
  const untrainedShield=shield && actor.classRules?.edition!=='2024' && !armorTrained(actor,'shield',shield.name);
  if (ability==='cast') return Boolean(untrainedArmor || untrainedShield);
  return Boolean(stealth && armorRule?.stealth || ['str','dex'].includes(ability) && (untrainedArmor || untrainedShield));
}

export function equipmentArmorClass(actor) {
  const base=actor.equipmentBaseAC ?? actor.ac;
  if (actor.wildShape || !ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return base;
  const {armor,armorRule,shield,shieldRule}=equipmentDefenses(actor);
  const mod=actor.ability ?? abilityModifiers(actor), dex=mod.dex ?? 0;
  const shieldAC=shieldRule && (actor.classRules?.edition!=='2024' || armorTrained(actor,'shield',shield.name)) ? shieldRule.ac : 0;
  // Imported AC remains the armor baseline until the character manages the armor slot.
  if (!ownsSlot(actor,'armor')) return Number.isFinite(base) ? base-(legacyEquipment(actor).shield ? 2 : 0)+shieldAC : null;
  if (armorRule) {
    return armorRule.ac+(armorRule.cap===null ? 0 : Math.min(dex,armorRule.cap))+
      shieldAC+(actor.classRules?.traits?.includes('Defense') ? 1 : 0);
  }
  const {levels,traits}=actor.classRules ?? {};
  if (!armor && traits?.includes('Unarmored Defense')) {
    if (levels?.Monk && !shield) return 10+dex+(mod.wis ?? 0);
    if (levels?.Barbarian && !levels?.Monk) return 10+dex+(mod.con ?? 0)+shieldAC;
  }
  const draconic=traits?.includes('Draconic Resilience');
  const innate=draconic ? (actor.classRules?.edition==='2024' ? 10+Math.max(0,mod.cha ?? 0) : 13) : 10;
  return innate+dex+shieldAC;
}

export const managesWeapons=actor=>ownsSlot(actor,'mainHand') || equipmentItem(slotItem(actor,'offHand'))?.kind==='weapon';
export const equipmentSlotNames={mainHand:'Main hand',offHand:'Off hand',armor:'Armor',cloak:'Cloak',ring1:'Ring',ring2:'Second ring',boots:'Boots',head:'Head',gloves:'Gloves'};

function newInstance(actor,item) {
  const stem='equipment:'+String(actor.gameActorId ?? actor.id).replace(/^party:/,'').toLowerCase()+':'+
    encodeURIComponent(String(item.reference ?? item.name).toLowerCase())+':';
  let copy=1;
  const ids=new Set(actor.items.map(entry=>entry.instanceId));
  while (ids.has(stem+copy)) copy++;
  return stem+copy;
}

export function planEquipmentChange(actor,{slot,item:chosen,grip}={}) {
  if (!equipmentSlots.includes(slot)) throw Error('Choose an equipment slot.');
  if (actor.wildShape) throw Error('Return to your normal form to change equipment.');
  const loadout={...cleanLoadout(actor.loadout,actor.items)};
  let items=actor.items ?? [];
  const previous=slotItem(actor,slot);
  const oldRule=equipmentItem(previous) ?? (slot==='offHand' && !ownsSlot(actor,slot) && legacyEquipment(actor).shield ?
    equipmentItem({name:'Shield'}) : slot==='armor' && !ownsSlot(actor,slot) ? equipmentDefenses(actor).armorRule : null);
  const info=equipmentItem(chosen);
  if (chosen) {
    if (!items.includes(chosen) || !info?.slots.includes(slot)) throw Error('Choose a compatible item from the backpack.');
    if (itemAttunement(chosen) && !attunedTo(actor,chosen)) {
      throw Error('Attune to this item before equipping it.');
    }
  }
  if (grip) {
    if (slot!=='mainHand' || !equipmentItem(previous)?.props?.versatile) throw Error('Choose a versatile weapon.');
    if (grip==='two' && (slotItem(actor,'offHand') || !ownsSlot(actor,'offHand') && legacyEquipment(actor).shield)) {
      throw Error('Free the off hand before using both hands.');
    }
    if (grip==='two') loadout.grip='two';
    else loadout.grip='one';
    return {items,loadout,slot,previous,item:previous,grip,oldRule,info:equipmentItem(previous)};
  }
  const main=equipmentItem(slotItem(actor,'mainHand'));
  if (chosen && (slot==='offHand' && (main?.props?.twoHanded || loadout.grip==='two') ||
      slot==='mainHand' && info.props?.twoHanded && (slotItem(actor,'offHand') || !ownsSlot(actor,'offHand') && legacyEquipment(actor).shield))) {
    throw Error('A two-handed weapon needs both hands.');
  }
  if (previous?.curseBound && previous!==chosen) throw Error('The curse keeps this item in your hand.');
  const sourceSlot=chosen?.instanceId ? equipmentSlots.find(key=>key!==slot && loadout[key]===chosen.instanceId) : null;
  if (sourceSlot) loadout[sourceSlot]=null;
  if (slot==='mainHand' || sourceSlot==='mainHand') loadout.grip='one';
  let item=chosen;
  if (item && (!item.instanceId || quantity(item)>1)) {
    item={...chosen,instanceId:newInstance(actor,chosen),quantity:1,
      equipmentOrigin:String(chosen.instanceId ?? chosen.reference ?? chosen.name).toLowerCase()};
    items=items.flatMap(entry=>entry!==chosen ? [entry] : quantity(entry)>1 ? [{...entry,quantity:quantity(entry)-1},item] : [item]);
  }
  if (item && info.props?.twoHanded && item.twoHanded!==true) {
    const twoHanded={...item,twoHanded:true};
    items=items.map(entry=>entry===item ? twoHanded : entry);
    item=twoHanded;
  }
  if (item || previous) {
    // Explicit slots take over from the older magic-item equip toggle.
    items=items.map(entry=>{
      if (!entry.equippedBy || entry!==item && entry!==previous) return entry;
      const {equippedBy,...rest}=entry;
      if (entry===item) item=rest;
      return rest;
    });
  }
  loadout[slot]=item?.instanceId ?? null;
  // Managing the off-hand weapon also retires the imported list of assumed active weapons.
  if (slot==='offHand' && info?.kind==='weapon' && !ownsSlot(actor,'mainHand')) loadout.mainHand=null;
  return {items,loadout,slot,item,previous,info,oldRule};
}

export function applyEquipmentChange(actor,change) {
  actor.items=change.items;
  actor.loadout=change.loadout;
  actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
  return actor;
}

export function usesEquippedGear(actor,item) {
  return Boolean(item.instanceId && equipmentSlots.some(slot=>actor.loadout?.[slot]===item.instanceId));
}

/**
 * Sheets note things beside the dice. "d8 + (d6) + 3" brackets a die that only sometimes applies, which the
 * item's own rule adds. "(2)d6 + 3" is a pair of weapons, one die for each swing.
 */
function swing(attack) {
  const written=String(attack.damage ?? '');
  if (!written.includes('(')) return attack;
  const pair=/\(\s*2\s*\)\s*d\d/i.test(written);
  const damage=written.replace(/\s*\+\s*\(\s*\d*d\d+\s*\)/gi,'').replace(/\(\s*\d+\s*\)\s*(?=d\d)/gi,'');
  return damage===written ? attack : {...attack,damage,...(pair ? {pair} : {})};
}
export const equippedAttacks=(actor,attacks=actor.attacks ?? [])=>weaponsToHand(actor,attacks).map(swing);

function weaponsToHand(actor,attacks) {
  if (actor.wildShape) return attacks;
  // A weapon left in the tavern chest is not to hand, whatever the sheet lists.
  const named=(items,attack)=>(items ?? []).some(item=>quantity(item)>0 && (item.homebrewId ?? ruleKey(item.name))===(attack.homebrewId ?? ruleKey(attack.name)));
  if (actor.stash) attacks=attacks.filter(attack=>attack.unarmed || attack.generatedUnarmed || !named(actor.stash.items,attack) || named(actor.items,attack));
  const managesHands=managesWeapons(actor);
  if (!managesHands && !ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return attacks;
  // A sheet may say "Shortswords" for the one Shortsword in the pack.
  const ident=attack=>attack.homebrewId ?? ruleKey(attack.name).replace(/s$/,'');
  const slots=['mainHand','offHand'];
  const training=legacyEquipment(actor).weaponTraining;
  const modifiers=actor.ability ?? abilityModifiers(actor);
  const monk=equipmentMonk(actor);
  const context={modifiers,proficiency:actor.proficiency,training,monk,dedicatedWeapon:actor.classRules?.dedicatedWeapon,
    martialDie:actor.classRules?.martialDie,archery:actor.classRules?.traits?.includes('Archery')};
  const listed=attacks.filter(attack=>!attack.generatedUnarmed);
  if (!managesHands && listed.length===attacks.length && !monk) return attacks.slice();
  // Every weapon on the sheet is to hand without swapping slots. What is slotted, or lies in the pack under
  // the same name, is read from the item so that its magic comes with it.
  const held=slots.map(slot=>[slot,slotItem(actor,slot)]);
  const stowed=(actor.items ?? []).filter(item=>quantity(item)>0 && !held.some(([,used])=>used===item) &&
    listed.some(attack=>ident(attack)===ident(item))).map(item=>[null,item]);
  const built=[];
  for (const [slot,item] of [...held,...stowed]) {
    const info=equipmentItem(item);
    if (info?.kind!=='weapon' || !slot && built.some(attack=>ident(attack)===ident(item))) continue;
    const existing=attacks.find(attack=>ident(attack)===ident(item));
    const {weapon,props,enhancement}=info;
    const base=existing ?? item;
    const bonus=(item.artificerInfusion?.bonus ?? 0)+(item.efaReplica && !item.artificerInfusion.bonus ? enhancement : 0);
    const scaled=existing ? {...existing,bonus:existing.bonus+bonus,damage:existing.damage} : scaleAttack({...base,...props,name:item.name,baseWeapon:weapon?.name ?? base.baseWeapon,
      weaponDice:base.weaponDice ?? weapon?.dmg1,autoWeapon:true,enhancement,damageType:base.damageType ?? damageType(weapon?.dmgType)},context,context);
    const twoHands=slot==='mainHand' && actor.loadout.grip==='two' && props.versatile && !slotItem(actor,'offHand');
    const range=String(weapon?.range ?? '').split('/').map(Number);
    const suffix=String(scaled.damage ?? '').match(/\s+(bludgeoning|piercing|slashing|acid|cold|fire|force|lightning|necrotic|poison|psychic|radiant|thunder)$/i);
    let damage=suffix ? scaled.damage.slice(0,suffix.index) : scaled.damage;
    if (existing && bonus && damage) damage+=flat(bonus);
    if (twoHands && weapon?.dmg2 && !existing?.damageOverride) damage=damage?.replace(/^\d*d\d+/i,weapon.dmg2);
    built.push({...props,...scaled,name:item.name,damage,type:scaled.type ?? suffix?.[1] ?? damageType(weapon?.dmgType),
      reach:scaled.reach ?? (weapon?.property?.includes('R') ? 10 : 5),magical:Boolean(scaled.magical || item.magic || enhancement),
      ...(slot ? {equipmentId:item.instanceId,equipmentSlot:slot} : {}),infusion:item.artificerInfusion?.name,
      ...(item.wondrous ? {wondrous:item.wondrous} : {}),
      ...(item.effects?.riders ? {itemRiders:item.effects.riders} : {}),
      monkWeapon:monkWeapon(scaled,weapon,context.dedicatedWeapon),twoHanded:Boolean(props.twoHanded || twoHands),
      ...(weapon?.type==='R' && range[0] && !scaled.normalRange ? {normalRange:range[0],longRange:range[1] ?? range[0]} : {}),
      ...(weapon?.property?.includes('T') && range[0] ? {thrown:{normalRange:range[0],longRange:range[1]}} : {})});
  }
  const result=[...built,...listed.filter(attack=>!built.some(used=>ident(used)===ident(attack)))];
  if (!result.some(attack=>attack.unarmed || /^unarmed strike\b/i.test(attack.name))) {
    const str=modifiers.str ?? 0, ability=monk ? Math.max(str,modifiers.dex ?? 0) : str;
    result.push({name:'Unarmed Strike',bonus:ability+(actor.proficiency ?? 0),damage:monk && context.martialDie ?
      '1d'+context.martialDie+flat(ability) : String(Math.max(0,1+str)),type:'bludgeoning',reach:5,unarmed:true,monkWeapon:true,
      generatedUnarmed:true});
  }
  return result;
}

export function equipmentMonk(actor) {
  if (!ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return Boolean(actor.classRules?.unarmoredMonk);
  const {armor,shield}=equipmentDefenses(actor);
  return Boolean(!armor && !shield && actor.classRules?.levels?.Monk && actor.classRules.traits?.includes('Unarmored Defense'));
}

export function equipmentAllowsBladesong(actor) {
  if (!ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return actor.classRules?.bladesongAllowed!==false;
  const {armorRule,shield}=equipmentDefenses(actor);
  return !shield && !['medium','heavy'].includes(armorRule?.category);
}

export function wearsHeavyArmor(actor) {
  if (actor.wildShape) return false;
  if (!ownsSlot(actor,'armor')) return Boolean(actor.classRules?.heavyArmor);
  return equipmentDefenses(actor).armorRule?.category==='heavy';
}

export function occupiedEquipmentHands(actor) {
  if (actor.wildShape) return 0;
  const main=slotItem(actor,'mainHand');
  if (main && (equipmentItem(main)?.props?.twoHanded || actor.loadout.grip==='two')) return 2;
  return Number(Boolean(main))+Number(Boolean(slotItem(actor,'offHand') || equipmentDefenses(actor).shield));
}

export function equipmentSpeedAdjustment(actor) {
  if (actor.wildShape || !ownsSlot(actor,'armor') && !ownsSlot(actor,'offHand')) return 0;
  const {armorRule}=equipmentDefenses(actor);
  const requirements=ownsSlot(actor,'armor') && armorRule?.strength &&
    Number.isFinite(actor.strength) && actor.strength<armorRule.strength && !actor.equipmentRules?.ignoreArmorSpeed ? -10 : 0;
  const traits=actor.classRules;
  const fast=traits?.levels?.Barbarian>=5 && traits.traits?.includes('Fast Movement') ?
    (armorRule?.category!=='heavy' ? 10 : 0)-(traits.heavyArmor ? 0 : 10) : 0;
  return requirements+fast;
}
