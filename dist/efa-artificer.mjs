import {rollDice,canStand,canSee,distanceFt,occupies,log} from './combat.mjs';
import {tokenSize} from './actor-space.mjs';
import {efaLevel,tinkersGear} from './artificer-rules.mjs';
import {equipmentItem,slotItem} from './equipment.mjs';
import {attunedGear,ATTUNEMENT_LIMIT,inventoryKey,itemIdentity} from './magic-inventory.mjs';
import {cleanLoadout} from './loadout-state.mjs';

const hasStock = item => (item.quantity ?? 1)>0;
const hasTools = actor => !actor.wildShape && actor.items?.some(item=>hasStock(item) && /^tinker['’]s tools$/i.test(item.name));
const ownPlans = actor => actor.classRules?.artificer?.plans ?? [];
const holders = battle => [...battle.actors,...battle.markers ?? []].filter(holder=>holder.items);
const weaponPlans = new Set(['+1 Weapon','Dazzling Weapon','Repeating Shot','Returning Weapon']);
const ordinaryName = name => ['Boots of Elvenkind','Goggles of Night','Cloak of Elvenkind','Gloves of Thievery'].includes(name) ?
  'Replicate Magic Item · '+name : name;
const slotOptions = actor => Object.entries(actor.slots ?? {}).filter(([,slot])=>slot.current>0)
  .map(([rank])=>({value:rank,label:'Level '+rank}));
const replicaSpellRules={
  'Wand of Magic Missiles':{name:'Magic Missile',reference:'phb|magic missile',level:1,maximumRank:3},
  'Wand of Web':{name:'Web',reference:'xphb|web',level:2,maximumRank:2,dc:13},
  'Eyes of Charming':{name:'Charm Person',reference:'xphb|charm person',level:1,maximumRank:3,dc:13},
};

export function replicaSpellItem(actor,id) {
  if (!id || actor.wildShape) return;
  const held=['mainHand','offHand','head'].map(slot=>slotItem(actor,slot));
  return held.find(item=>item?.instanceId===id && item.efaReplica && replicaSpellRules[item.artificerInfusion?.name]);
}

export function replicaSpellRanks(actor,spell) {
  const item=replicaSpellItem(actor,spell.castUsage?.replica);
  if (!item) return [];
  const {maximumRank,level}=replicaSpellRules[item.artificerInfusion.name];
  const count=Math.min(maximumRank-level+1,item.artificerInfusion.charges);
  return Array.from({length:count},(_,i)=>({rank:level+i,cost:i+1}));
}

export function replicaSpells(actor) {
  return (actor.items ?? []).flatMap(item=>{
    if (!replicaSpellItem(actor,item.instanceId)) return [];
    const {name,reference,level}=replicaSpellRules[item.artificerInfusion.name];
    return [{name,key:reference.split('|')[1],reference,level,edition:reference.startsWith('xphb|') ? '2024' : '2014',
      timing:'action',prepared:true,grantedBy:item.name,components:{s:true},
      castUsage:{itemOnly:true,itemPower:true,replica:item.instanceId}}];
  });
}

export function replicaSpellUse(actor,spell,rank) {
  const item=replicaSpellItem(actor,spell.castUsage?.replica);
  const spec=item && replicaSpellRules[item.artificerInfusion.name];
  const pick=replicaSpellRanks(actor,spell).find(entry=>entry.rank===(rank || spell.level));
  if (!spec || spec.reference!==spell.reference || !pick) throw Error('Equip the replicated item and choose an available charge cost.');
  return {...spell.castUsage,...pick,dc:spec.dc};
}

export function finishReplicaCast(battle,actor,usage,random) {
  const item=replicaSpellItem(actor,usage?.replica);
  if (!item || item.artificerInfusion.charges || !/^Wand of (?:Magic Missiles|Web)$/.test(item.name)) return;
  const roll=rollDice('1d20',{random,label:item.name+' · last charge'});
  if (roll.total===1) {
    removeReplica(actor,item);
    log(battle,item.name+' crumbles after its last charge.');
  }
}

function replicaEntries(battle,actor) {
  return holders(battle).flatMap(holder=>holder.items.filter(item=>hasStock(item) && item.efaReplica?.owner===actor.id)
    .map(item=>({holder,item})));
}

function removeReplica(holder,item) {
  holder.items=holder.items.filter(entry=>entry!==item);
  if (holder.loadout) holder.loadout=cleanLoadout(holder.loadout,holder.items);
}

function nearbyReplicas(battle,actor,operation) {
  return replicaEntries(battle,actor).filter(({holder,item})=>(holder===actor ||
    occupies(holder) && occupies(actor) && (holder.sceneKey ?? actor.sceneKey)===actor.sceneKey && distanceFt(actor,holder)<=5) &&
    (operation!=='charge' || item.artificerInfusion.maximum>0 && item.artificerInfusion.charges<item.artificerInfusion.maximum));
}

const gearOptions = (battle,actor,map) => {
  if (!map || !occupies(actor)) return [];
  const squares=[];
  const x0=Math.floor(actor.x), y0=Math.floor(actor.y), size=tokenSize(actor);
  const gear={id:null,creatureSize:'T'};
  for (let y=y0-1;y<=y0+size+1;y++) for (let x=x0-1;x<=x0+size+1;x++) {
    if (distanceFt(actor,{x,y})<=5 && canStand(battle,gear,x,y,map) &&
        canSee(battle,actor,{x,y},map)) squares.push({x,y});
  }
  return squares;
};

function eligibleBaseItems(actor,name) {
  const kind=name==='+1 Armor' ? 'armor' : 'weapon';
  return (actor.items ?? []).filter(item=>{
    if (!hasStock(item) || item.magic || item.unidentified || item.efaGear || item.artificerInfusion) return false;
    const gear=equipmentItem(item);
    if (gear?.kind!==kind || gear.enhancement) return false;
    if (name==='Repeating Shot') return gear.weapon?.property?.some(prop=>prop.split('|')[0]==='A');
    if (name==='Returning Weapon') return gear.weapon?.property?.some(prop=>prop.split('|')[0]==='T');
    return true;
  });
}

function replicationOptions(battle,actor) {
  const active=new Set(replicaEntries(battle,actor).map(({item})=>item.efaReplica.plan));
  return ownPlans(actor).filter(plan=>!active.has(plan.id)).flatMap(plan=>{
    const bases=weaponPlans.has(plan.name) || plan.name==='+1 Armor' ? eligibleBaseItems(actor,plan.name) : [];
    const choices=new Map(bases.map(item=>[item.name,item]));
    if (weaponPlans.has(plan.name)) {
      for (const name of plan.name==='Repeating Shot' ? ['Light Crossbow','Shortbow','Longbow','Hand Crossbow','Heavy Crossbow','Sling'] :
        plan.name==='Returning Weapon' ? ['Dagger','Handaxe','Javelin','Spear','Light Hammer','Trident','Dart'] :
          ['Dagger','Quarterstaff','Mace','Longsword','Rapier','Warhammer','Greatsword','Shortbow','Longbow','Light Crossbow']) {
        if (!choices.has(name)) choices.set(name,{name});
      }
    }
    if (plan.name==='+1 Armor') for (const name of ['Leather Armor','Studded Leather','Chain Shirt','Scale Mail','Breastplate','Half Plate','Chain Mail','Plate']) {
      if (!choices.has(name)) choices.set(name,{name});
    }
    return choices.size ? [...choices.values()].map(base=>({plan,base,label:plan.name+' · '+base.name,
      value:JSON.stringify([plan.id,base.name])})) : [{plan,label:plan.name,value:JSON.stringify([plan.id])}];
  });
}

function createReplica(battle,actor,{plan,base},attune) {
  const name=plan.name;
  const chargeCount=Number(plan.charges) || (name==='Spell-Refueling Ring' ? 1 : 0);
  const vessel=/^Boots\b/.test(name) ? 'boots' : /^(?:Helm|Cap|Goggles|Eyes)\b/.test(name) ? 'head' :
    /^Gloves\b/.test(name) ? 'gloves' : /^Cloak\b/.test(name) ? 'cloak' :
      name.includes('Wand') ? 'wand' : undefined;
  const binding={name:ordinaryName(name),vessel,source:'EFA',owner:actor.id,
    ...(chargeCount ? {maximum:chargeCount,charges:chargeCount} : {}),
    ...(['Repulsion Shield','Repeating Shot','Returning Weapon','Dazzling Weapon'].includes(name) ? {bonus:1} : {}),
    ...(name==='Dazzling Weapon' ? {dc:15} : {})};
  const item={name:base ? (name.startsWith('+1') ? '+1 '+base.name : name+' · '+base.name) : name,
    quantity:1,instanceId:crypto.randomUUID(),reference:plan.source.toLowerCase()+'|'+name.toLowerCase(),magic:true,
    ...(base && weaponPlans.has(name) ? {baseWeapon:base.name} : {}),
    ...(base && name==='+1 Armor' ? {baseArmor:base.name} : {}),
    ...(plan.type ? {type:plan.type} : {}),
    ...(name==='Sentinel Shield' ? {type:'S'} : {}),
    ...(plan.reqAttune ? {attunement:true} : {}),
    artificerInfusion:binding,efaReplica:{owner:actor.id,plan:plan.id,rarity:plan.rarity,recharge:plan.rechargeAmount}};
  actor.items??=[];
  if (attune && item.attunement && attunedGear(actor).length<ATTUNEMENT_LIMIT &&
      !attunedGear(actor).some(entry=>entry.reference===item.reference)) item.attunedBy=actor.id;
  actor.items.push(item);
  log(battle,actor.name+' creates '+item.name+'.');
  return item;
}

function createGear(battle,actor,options) {
  const square=gearOptions(battle,actor,options.map).find(({x,y})=>options.square===x+':'+y);
  if (!square || !tinkersGear.includes(options.item)) throw Error('Choose a piece of gear and a free space within 5 feet.');
  const instanceId=crypto.randomUUID();
  const item={name:options.item,instanceId,quantity:1,efaGear:actor.id};
  (battle.markers??=[]).push({type:'treasure',id:'tinkers-gear:'+instanceId,name:item.name,revealed:true,hidden:false,
    items:[item],...square,origin:options.map.key,sceneKey:actor.sceneKey});
  actor.resources.tinkersMagic.current--;
  log(battle,actor.name+' creates '+item.name+' with Tinker’s Magic.');
}

export function efaArtificerRest(battle,actor) {
  if (!efaLevel(actor)) return;
  const limit=actor.classRules.artificer.itemLimit;
  actor.efaWorkshop=hasTools(actor) ? limit : 0;
  for (const holder of holders(battle)) {
    holder.items=holder.items.filter(item=>item.efaGear!==actor.id);
    if (holder.loadout) holder.loadout=cleanLoadout(holder.loadout,holder.items);
  }
  battle.markers=battle.markers?.filter(marker=>!marker.id?.startsWith('tinkers-gear:') || marker.items?.length);
  if (actor.efaDrainedRank) {
    const slot=actor.slots[actor.efaDrainedRank];
    if (slot) {
      slot.maximum--;
      slot.current=Math.min(slot.current,slot.maximum);
      if (slot.maximum<=0) delete actor.slots[actor.efaDrainedRank];
    }
    delete actor.efaDrainedRank;
  }
}

export function updateEfaItems(battle,actor,random=Math.random) {
  const plans=new Set(ownPlans(actor).map(plan=>plan.id));
  for (const {holder,item} of replicaEntries(battle,actor)) {
    if (actor.dead) {
      item.efaReplica.expires??=(battle.elapsed ?? 0)+rollDice('1d4',{random,label:'Replicated magic item duration'}).total*86400;
      if (battle.elapsed<item.efaReplica.expires) continue;
    } else if (!item.efaReplica.expires && plans.has(item.efaReplica.plan)) continue;
    else if (item.efaReplica.expires && battle.elapsed<item.efaReplica.expires && plans.has(item.efaReplica.plan)) continue;
    removeReplica(holder,item);
  }
}

export function rechargeEfaItems(battle,random=Math.random) {
  for (const holder of holders(battle)) for (const item of holder.items) {
    const charge=item.artificerInfusion;
    if (!item.efaReplica || !charge?.maximum || charge.charges>=charge.maximum) continue;
    const amount=item.efaReplica.recharge;
    const restored=Number(amount) || (typeof amount==='string' && amount.match(/\d+d\d+(?:\s*[+]\s*\d+)?/)?.[0]);
    if (!restored && charge.name!=='Spell-Refueling Ring') continue;
    charge.charges=Math.min(charge.maximum,charge.charges+(typeof restored==='string' ?
      rollDice(restored.replaceAll(' ',''),{random,label:item.name+' · dawn recharge'}).total : restored || 1));
  }
}

export const efaActions = [
  {id:'efa-tinker',name:"Tinker's Magic",feature:"Tinker's Magic",fields:'efa',timing:'action'},
  {id:'efa-replicate',name:'Replicate Magic Item',feature:'Replicate Magic Item',fields:'efa',timing:'free'},
  {id:'efa-charge',name:'Charge Magic Item',feature:'Magic Item Tinker',fields:'efa',timing:'bonus'},
  {id:'efa-drain',name:'Drain Magic Item',feature:'Magic Item Tinker',fields:'efa',timing:'bonus'},
  {id:'efa-transmute',name:'Transmute Magic Item',feature:'Magic Item Tinker',fields:'efa',timing:'action'},
].map(entry=>({...entry,outOfCombat:true,itemAction:true}));

export const efaActionVisible = (actor,entry) => efaLevel(actor)>0 && actor.classRules.traits.includes(entry.feature);
const pick = (id,label,options) => ({id,label,type:'select',options});
export function efaFields(battle,actor,id,map) {
  if (id==='efa-tinker') return [
    pick('efa-item','Gear',tinkersGear.map(name=>({value:name,label:name}))),
    pick('efa-square','Place gear',gearOptions(battle,actor,map).map(({x,y})=>({value:x+':'+y,label:'Column '+(x+1)+' · Row '+(y+1)}))),
  ];
  const plans=()=>pick('efa-plan','Magic item plan',replicationOptions(battle,actor));
  if (id==='efa-replicate') return [plans(),pick('efa-attune','Attune now',[{value:'yes',label:'If required'},{value:'no',label:'Later'}])];
  const choices=nearbyReplicas(battle,actor,id==='efa-charge' ? 'charge' : '');
  const options=choices
    .map(({item})=>({value:inventoryKey(item),label:itemIdentity(item)}));
  return [pick('efa-item','Replicated item',options),...(id==='efa-charge' ? [pick('efa-rank','Expend spell slot',slotOptions(actor))] :
    id==='efa-transmute' ? [plans()] : [])];
}

export function efaReason(battle,actor,id,map) {
  if (id==='efa-tinker') {
    if (!hasTools(actor)) return 'Carry Tinker’s Tools.';
    if (!(actor.resources?.tinkersMagic?.current>0)) return 'No uses remain until you finish a long rest.';
    return gearOptions(battle,actor,map).length ? '' : 'An unoccupied space within 5 feet is required.';
  }
  if (id==='efa-replicate' && (battle.round || !(actor.efaWorkshop>0) || !hasTools(actor))) {
    return 'Finish a long rest with Tinker’s Tools to create magic items.';
  }
  const resource=id==='efa-drain' ? 'drainMagicItem' : id==='efa-transmute' ? 'transmuteMagicItem' : null;
  if (resource && !(actor.resources?.[resource]?.current>0)) return 'No uses remain until you finish a long rest.';
  return efaFields(battle,actor,id,map).every(field=>field.options.length) ? '' :
    id==='efa-replicate' ? 'Learn an unused magic item plan first.' : 'No eligible item or spell slot is available.';
}

export function useEfaAction(battle,actor,id,options) {
  if (id==='efa-tinker') return createGear(battle,actor,options);
  const choice=replicationOptions(battle,actor).find(entry=>entry.value===options.plan);
  const entries=replicaEntries(battle,actor);
  if (id==='efa-replicate') {
    if (!choice) throw Error('Choose a known plan that has no active replica.');
    const limit=actor.classRules.artificer.itemLimit;
    // Creation order survives item transfers and moves between the ground and inventory.
    const ordered=entries.sort((a,b)=>(a.item.efaReplica.order ?? 0)-(b.item.efaReplica.order ?? 0));
    const order=(ordered.at(-1)?.item.efaReplica.order ?? 0)+1;
    for (const {holder,item} of ordered.slice(0,Math.max(0,ordered.length-limit+1))) removeReplica(holder,item);
    createReplica(battle,actor,choice,options.attune!=='no').efaReplica.order=order;
    actor.efaWorkshop--;
    return;
  }
  const selected=nearbyReplicas(battle,actor,id==='efa-charge' ? 'charge' : '').find(({item})=>inventoryKey(item)===options.item);
  if (!selected) throw Error('Choose a replicated item within reach.');
  const {item,holder}=selected;
  if (id==='efa-charge') {
    const rank=Number(options.rank), slot=actor.slots?.[rank];
    if (!(slot?.current>0)) throw Error('Choose an available spell slot.');
    const charge=item.artificerInfusion;
    slot.current--;
    charge.charges=Math.min(charge.maximum,charge.charges+rank);
    log(battle,actor.name+' recharges '+item.name+' to '+charge.charges+'/'+charge.maximum+'.');
  } else if (id==='efa-drain') {
    const rank=item.efaReplica.rarity==='common' ? 1 : 2;
    const slot=(actor.slots[rank]??={maximum:0,current:0});
    slot.maximum++;
    slot.current++;
    actor.efaDrainedRank=rank;
    actor.resources.drainMagicItem.current--;
    removeReplica(holder,item);
    log(battle,actor.name+' drains '+item.name+' to gain a level '+rank+' spell slot.');
  } else if (id==='efa-transmute') {
    if (!choice) throw Error('Choose a different known plan with no active replica.');
    const result=createReplica(battle,actor,choice,false);
    result.efaReplica.order=item.efaReplica.order;
    if (holder!==actor) {
      removeReplica(actor,result);
      holder.items.push(result);
    }
    removeReplica(holder,item);
    actor.resources.transmuteMagicItem.current--;
  }
}
