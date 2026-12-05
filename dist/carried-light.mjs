import {actorIsUp,canTakeTurn,handsOccupied,incapacitated,log,spendObjectAction,turnView} from './combat.mjs';

const torch=/^torch(?:\s*\(|$)/i;
const lantern=/^(?:hooded lantern|lantern, hooded|bullseye lantern|lantern, bullseye)(?:\s*\(|$)/i;
const oil=/^oil(?:\b|$)/i;
const held=(actor,test)=>actor.items?.find(item=>test.test(item.name)&&(item.quantity??1)>0&&!item.unidentified);
export const activeHandLight=(actor,battle)=>actor?.handLight?.expires>(battle.elapsed??0)?actor.handLight:null;
export const canLightTorch=actor=>Boolean(actor&&held(actor,torch));
export const canLightLantern=actor=>Boolean(actor&&held(actor,lantern)&&held(actor,oil));

export function changeHandLight(battle,map,actor,action){
  if(!actorIsUp(actor)||incapacitated(actor)||actor.wildShape||handsOccupied(actor)||actor.x==null||actor.y==null)throw Error('A conscious character with a free hand can manage a light.');
  if(battle.round&&!canTakeTurn(battle,actor))throw Error('Wait for your turn to manage a light.');
  const lit=activeHandLight(actor,battle);
  if(action==='drop'){
    if(!lit)throw Error('There is no lit item to put down.');
    const marker={id:'light:'+crypto.randomUUID(),name:lit.name,type:'object',presentAs:'prop',x:actor.x,y:actor.y,
      light:{...lit},detail:'A burning light source.'};
    if(lit.name==='Lantern'){
      const device=held(actor,lantern);
      if(!device)throw Error('This lantern has already left your inventory.');
      device.quantity=(device.quantity??1)-1;
      actor.rewardsRevision=(actor.rewardsRevision??0)+1;
      Object.assign(marker,{type:'treasure',presentAs:'bag',items:[{...device,quantity:1}],lootCurrency:{},lootInitialized:true});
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
  const isTorch=action==='torch';
  const item=isTorch?held(actor,torch):held(actor,oil);
  if(!item||!isTorch&&!canLightLantern(actor))throw Error(isTorch?'Carry a torch to light one.':'Carry a lantern and a flask of oil.');
  spendObjectAction(turnView(battle,actor),actor,'light');
  item.quantity=(item.quantity??1)-1;
  actor.rewardsRevision=(actor.rewardsRevision??0)+1;
  actor.handLight={name:isTorch?'Torch':'Lantern',bright:isTorch?20:30,dim:isTorch?40:60,color:'#ffaf59',
    expires:(battle.elapsed??0)+(isTorch?3600:21600),flicker:true};
  log(battle,actor.name+' lights a '+actor.handLight.name.toLowerCase()+'.');
}
