import {actorIsUp,canTakeTurn,handsOccupied,incapacitated,log,spendObjectAction,turnView} from './combat.mjs';
import {occupiedEquipmentHands} from './equipment.mjs';

const torch=/^torch(?:\s*\(|$)/i;
// Plain "Lantern" plus the PHB hooded/bullseye forms (and "Lantern, hooded" catalogue order).
const lantern=/^(?:(?:hooded|bullseye|oil)\s+)?lantern(?:,\s*(?:hooded|bullseye))?(?:\s*\(|$)/i;
const oil=/^oil(?:\b|$)/i;
const held=(actor,test)=>actor.items?.find(item=>test.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const isTorchItem=item=>Boolean(item&&torch.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const isLanternItem=item=>Boolean(item&&lantern.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const activeHandLight=(actor,battle)=>actor?.handLight?.expires>(battle.elapsed??0)?actor.handLight:null;
export const canLightTorch=actor=>Boolean(actor&&held(actor,torch));
export const canLightLantern=actor=>Boolean(actor&&held(actor,lantern)&&held(actor,oil));
/** Inventory-row action for a light source, or "" when the item cannot be lit from the sheet. */
export function lightActionForItem(actor,item){
  if(isTorchItem(item)&&canLightTorch(actor))return 'torch';
  if(isLanternItem(item)&&canLightLantern(actor))return 'lantern';
  return '';
}

export function changeHandLight(battle,map,actor,action){
  if(!actorIsUp(actor)||incapacitated(actor)||actor.wildShape||handsOccupied(actor)||actor.x==null||actor.y==null)throw Error('A conscious character with a free hand can manage a light.');
  if(battle.round&&!canTakeTurn(battle,actor))throw Error('Wait for your turn to manage a light.');
  const lit=activeHandLight(actor,battle);
  if(action==='drop'){
    if(!lit)throw Error('There is no lit item to put down.');
    const marker={id:'light:'+crypto.randomUUID(),name:lit.name,type:'object',presentAs:'prop',x:actor.x,y:actor.y,
      sceneKey:actor.sceneKey??map?.key,light:{...lit},detail:'A burning light source.'};
    if(lit.name==='Lantern'){
      const device=held(actor,lantern);
      if(!device)throw Error('This lantern has already left your inventory.');
      device.quantity=(device.quantity??1)-1;
      actor.rewardsRevision=(actor.rewardsRevision??0)+1;
      Object.assign(marker,{type:'treasure',presentAs:'bag',dropped:true,items:[{...device,quantity:1}],lootCurrency:{},lootInitialized:true,looted:false});
    }else marker.spentLight=true;
    (battle.markers??=[]).push(marker);
    delete actor.handLight;
    log(battle,actor.name+' sets down a lit '+lit.name.toLowerCase()+'.');
    return marker;
  }
  if(action==='extinguish'){
    if(!lit)throw Error('There is no light to extinguish.');
    delete actor.handLight;
    log(battle,actor.name+' extinguishes their '+lit.name.toLowerCase()+'.');
    return;
  }
  if(lit)throw Error('Set down or extinguish your current light first.');
  if(occupiedEquipmentHands(actor)===2)throw Error('Free a hand before lighting an item.');
  const isTorch=action==='torch';
  const item=isTorch?held(actor,torch):held(actor,oil);
  if(!item||!isTorch&&!canLightLantern(actor))throw Error(isTorch?'Carry a torch to light one.':'Carry a lantern and a flask of oil.');
  spendObjectAction(turnView(battle,actor),actor,'light');
  item.quantity=(item.quantity??1)-1;
  if((item.quantity??0)<=0)actor.items=(actor.items??[]).filter(entry=>entry!==item);
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  actor.handLight={name:isTorch?'Torch':'Lantern',bright:isTorch?20:30,dim:isTorch?40:60,color:'#ffaf59',
    expires:(battle.elapsed??0)+(isTorch?3600:21600),flicker:true};
  log(battle,actor.name+' lights a '+actor.handLight.name.toLowerCase()+'.');
}
