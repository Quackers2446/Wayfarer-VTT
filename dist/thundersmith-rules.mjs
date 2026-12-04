import {ruleKey} from "./rules-library.mjs";

export const stormWeapons = {
  "thunder-cannon":{name:"Thunder Cannon",dice:12,type:"piercing",range:[60,180],twoHanded:true,stormcharged:true},
  "hand-cannon":{name:"Hand Cannon",dice:10,type:"piercing",range:[30,90],light:true,stormcharged:true},
  "kinetic-hammer":{name:"Kinetic Hammer",dice:10,type:"bludgeoning",extra:"thunder",twoHanded:true},
  "charged-blade":{name:"Charged Blade",dice:6,type:"slashing",extra:"lightning",finesse:true},
  "lightning-pike":{name:"Lightning Pike",dice:8,type:"piercing",extra:"lightning",reach:10,twoHanded:true},
};
export const stormUpgrades = [
  ["adaptable","Adaptable Weapon",3],["silencer","Silencer",3],["harpoon","Harpoon Reel",5],["jump","Thunder Jump",9],
  ["elemental","Elemental Swapping",9],["blast-radius","Blast Radius",11],
];
export const thunderJumpPool = "thundersmith:jump";
export const stormAmmo = "Stormforged ammunition";
export const stormArmoryItem=(id,attunedBy=null)=>({name:stormWeapons[id].name,reference:"hb|stormforged "+id,
  stormforgedWeapon:id,stormAttunedBy:attunedBy,quantity:1});
export const isMeelit = ({name}) => ruleKey(name) === "meelit wheatloaf";
export const thundermongerDice = level => Math.max(0,Math.min(9,Math.floor((level-1)/2)));
const meelit = {level:12,weapon:"charged-blade",upgrades:["adaptable","silencer","harpoon","jump"],bladeVariant:true,damageType:"thunder"};

export function thundersmithConfig(record) {
  const selected = record.sheetEdits?.thundersmith ?? record.thundersmith ?? (isMeelit(record) ? meelit : null);
  if (!selected || !Number.isInteger(selected.level) || selected.level < 1 || selected.level > 20) return null;
  const weapon = Object.hasOwn(stormWeapons,selected.weapon) ? selected.weapon : "charged-blade";
  const upgrades = stormUpgrades.filter(([key,,level])=>selected.level>=level && selected.upgrades?.includes(key))
    .slice(0,thundermongerDice(selected.level)).map(([key])=>key);
  return {level:selected.level,weapon,upgrades,bladeVariant:Boolean(selected.bladeVariant),
    damageType:["thunder","lightning"].includes(selected.damageType) ? selected.damageType : null};
}

export function readThundersmith(data,character) {
  if (!data.has("thundersmith-present")) return character?.sheetEdits?.thundersmith;
  const level = Number(data.get("thundersmith-level"));
  if (!level) return false;
  const picked = data.getAll("thundersmith-upgrade");
  const upgrades = stormUpgrades.filter(([key,,min])=>level>=min && picked.includes(key)).map(([key])=>key);
  const required=stormUpgrades.filter(([key])=>picked.includes(key)).map(([, ,min])=>min).sort((a,b)=>b-a);
  const unlocks=Array.from({length:thundermongerDice(level)},(_,i)=>3+i*2).reverse();
  if (upgrades.length !== picked.length || required.some((min,i)=>min>(unlocks[i] ?? 0))) {
    throw Error("Choose Thundersmith upgrades available at this specialization level.");
  }
  const config = thundersmithConfig({thundersmith:{level,weapon:data.get("thundersmith-weapon"),
    damageType:data.get("thundersmith-damage"),bladeVariant:Boolean(character?.thundersmith?.bladeVariant || isMeelit(character ?? {})),upgrades}});
  if (!config) throw Error("Specialization level must be between 1 and 20.");
  return config;
}

export function normalizeThundersmithCharacter(record) {
  if (!isMeelit(record) || !thundersmithConfig(record)) return record;
  const className = record.sheetEdits?.characterClass ?? record.characterClass ?? "Rogue";
  const rogue = className.split(/\s*[/|+,]\s*|\s+and\s+/i).find(part=>/\brogue\b/i.test(part)) ?? "Rogue";
  const {classLevels,...edits} = record.sheetEdits ?? {};
  const rogueLevels = Object.fromEntries(Object.entries(classLevels ?? {}).filter(([key])=>/^rogue\|/.test(key))
    .map(([key,level])=>[key,edits.level ?? record.level ?? level]));
  return {...record,characterClass:rogue,sheetEdits:{...edits,characterClass:rogue,
    ...(Object.keys(rogueLevels).length ? {classLevels:rogueLevels} : {})}};
}

export function stormSpellCards(config,weapon=config?.weapon) {
  if (!config || !weapon) return [];
  return [
    ...(config.upgrades.includes("silencer") ? [{name:"Silence · Silencer",key:"silence",level:2,source:"PHB",reference:"phb|silence",
      stormPower:"silencer",grantedBy:"Silencer"}] : []),
    ...(config.upgrades.includes("jump") ? [{name:"Thunder Jump",key:"thunder step",level:3,source:"XGE",reference:"xge|thunder step",
      stormPower:"jump",grantedBy:"Stormforged Weapon",castUsage:{resource:thunderJumpPool,maximum:1,rest:"short"}}] : []),
  ].map(spell=>({...spell,edition:"2014",timing:"action",castingAbility:"int",prepared:true,customUse:false}));
}

export const stormPool = () => ({name:"Thunder Jump",maximum:1,current:1,rest:"short"});
const signed = n => n > 0 ? "+"+n : n < 0 ? String(n) : "";
const olderWeapon = entry => /^(charged blade|thunder sword|thunder cannon|hand cannon|kinetic hammer|lightning pike)(?:\b|$)/.test(ruleKey(entry.name));

export function stormAttackCards(actor,config=actor.thundersmith,weapon=actor.stormforge ? actor.stormforge.attuned : config?.weapon) {
  if (!config || !weapon) return [];
  function build(key,two=false) {
    const spec=stormWeapons[key];
    const ranged=Boolean(spec.range);
    const modifier=ranged ? actor.ability?.dex ?? 0 : spec.finesse ?
      Math.max(actor.ability?.str ?? 0,actor.ability?.dex ?? 0) : actor.ability?.str ?? 0;
    const blade=config.bladeVariant && key==="charged-blade";
    const twoHanded=two || Boolean(spec.twoHanded);
    return {name:spec.name+(two ? " (two-handed)" : ""),stormWeapon:key,stormcharged:spec.stormcharged,
      stormAmmo:ranged,stormLoud:!config.upgrades.includes("silencer"),stormDamageType:config.damageType ??
      (["charged-blade","lightning-pike"].includes(key) ? "lightning" : "thunder"),
      animation:key==="charged-blade" ? "melee:longsword" : key==="kinetic-hammer" ? "melee:maul" : undefined,
      reach:spec.reach ?? 5,normalRange:spec.range?.[0],longRange:spec.range?.[1],rangedWeapon:ranged,
      magical:true,twoHanded,light:spec.light,versatile:blade,finesse:Boolean(spec.finesse),weaponPropertiesEdited:true,
      bonus:modifier+(actor.proficiency ?? 0),damage:"1d"+(blade ? two ? 10 : 8 : spec.dice)+signed(modifier),type:spec.type,
      damageRiders:spec.extra ? [{formula:"1d4",type:spec.extra}] : []};
  }
  const result=[build(weapon)];
  if (config.bladeVariant && weapon==="charged-blade") result.push(build(weapon,true));
  if (config.upgrades.includes("adaptable")) {
    const secondary=stormWeapons[weapon].range ? "charged-blade" : "hand-cannon";
    result.push({...build(secondary),name:stormWeapons[secondary].name+" · Adaptable Weapon"});
    if (config.bladeVariant && secondary==="charged-blade") result.push({...build(secondary,true),name:"Charged Blade (two-handed) · Adaptable Weapon"});
  }
  if (config.upgrades.includes("harpoon")) result.push({name:"Harpoon",stormHarpoon:true,bonus:(actor.ability?.dex ?? 0)+(actor.proficiency ?? 0),
    damage:"1d6",type:"piercing",rangedWeapon:true,normalRange:30,longRange:60,weaponPropertiesEdited:true});
  return result;
}

export function applyThundersmith(actor,config=thundersmithConfig(actor)) {
  if (!config || actor.side !== "party" || actor.wildShape) return actor;
  const first = !actor.stormforge;
  actor.thundersmith = config;
  if (isMeelit(actor) && (actor.classRules?.levels?.Rogue !== (actor.level ?? 12) || actor.classRules?.levels?.Artificer)) {
    const rogueLevel=actor.level ?? 12;
    const traits=[...(actor.classRules?.traits ?? []),...[
      [1,"Sneak Attack"],[2,"Cunning Action"],[5,"Uncanny Dodge"],[7,"Evasion"],[11,"Reliable Talent"],
    ].filter(([required])=>rogueLevel>=required).map(([,name])=>name)];
    actor.classRules={...actor.classRules,edition:"2014",levels:{Rogue:rogueLevel},
      traits:[...new Set(traits)],sneakDice:Math.ceil(rogueLevel/2),swings:1};
    actor.swings=1;
  }
  actor.stormforge ??= {attuned:null,owned:[]};
  actor.items ??= [];
  if (!actor.stormforgeStocked) {
    if (!actor.items.some(item=>item.stormforgedWeapon)) {
      const old=(actor.stormforge.owned ?? []).filter(id=>Object.hasOwn(stormWeapons,id));
      actor.items.push(...(old.length ? old : [config.weapon]).map(id=>
        stormArmoryItem(id,id===(actor.stormforge.attuned ?? config.weapon) ? actor.id : null)));
    }
    actor.stormforgeStocked=true;
  }
  const owned=actor.items.filter(item=>Object.hasOwn(stormWeapons,item.stormforgedWeapon) && (item.quantity ?? 1)>0);
  actor.stormforge.owned=[...new Set(owned.map(item=>item.stormforgedWeapon))];
  actor.stormforge.attuned=owned.find(item=>item.stormAttunedBy===actor.id)?.stormforgedWeapon ?? null;
  const aliases = first && config.bladeVariant;
  actor.attacks = [...(actor.attacks ?? []).filter(entry=>!entry.stormWeapon && !entry.stormHarpoon && !(aliases && olderWeapon(entry))),
    ...stormAttackCards(actor)];
  actor.spells = [...(actor.spells ?? []).filter(spell=>!spell.stormPower),...stormSpellCards(config,actor.stormforge.attuned)];
  if (config.upgrades.includes("jump")) (actor.resources ??= {})[thunderJumpPool] ??= stormPool();
  return actor;
}

export function syncStormArmory(actor) {
  if (!actor.thundersmith || actor.wildShape) return;
  const items = (actor.items ?? []).filter(item=>item.stormforgedWeapon && (item.quantity ?? 1)>0);
  const attuned = items.find(item=>item.stormAttunedBy===actor.id)?.stormforgedWeapon ?? null;
  if (!actor.stormforgeStocked || actor.stormforge?.attuned !== attuned ||
      actor.stormforge.owned.length !== new Set(items.map(item=>item.stormforgedWeapon)).size ||
      items.some(item=>!actor.stormforge.owned.includes(item.stormforgedWeapon))) applyThundersmith(actor);
}

export function sheetStormAttacks(character,attacks) {
  if (!character.thundersmith) return attacks;
  const config=character.thundersmith;
  const ability=Object.fromEntries(character.abilities.map(({abbr,modifier})=>[abbr.toLowerCase(),modifier]));
  return [...attacks.map((attack,sheetIndex)=>({...attack,sheetIndex})).filter(attack=>!config.bladeVariant || !olderWeapon(attack)),
    ...stormAttackCards({ability,proficiency:character.proficiency},config,
      character.stormforgeStocked ? (character.items ?? []).find(item=>item.stormAttunedBy==="party:"+character.id && item.quantity!==0)?.stormforgedWeapon ?? null : config.weapon).map(attack=>({...attack,damage:attack.damage+" "+attack.type}))];
}
