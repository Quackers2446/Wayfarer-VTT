// What the DM can do with a monster's turn beyond moving it and swinging: the special moves, breath
// weapons and spells that only the monster turns could use before.
import {actorIsUp,currentActor,log,occupies} from './combat.mjs';
import {bindAdventureBoard} from './adventure-triggers.mjs';
import {castBestSpell} from './monster-actions.mjs';
import {ensureRechargeActions,readyRechargeAbility,useRechargeAbility} from './enemy-ai-roles.mjs';
import {monsterAction,readySpecials} from './monster-specials.mjs';
import {dmTakesTurn} from './dm.mjs';
import {playTurnFor} from './enemy-turn.mjs';

// The chosen creature goes first, so a move aimed at one creature takes that one.
const heroes=(battle,targetId)=>battle.actors
  .filter(entry=>entry.side==='party' && battle.order.includes(entry.id) && actorIsUp(entry) && occupies(entry) && !entry.untargetable)
  .sort((a,b)=>Number(b.id===targetId)-Number(a.id===targetId));

export function dmAbilities(battle,map,actor){
  if(!dmTakesTurn(battle,actor) || currentActor(battle)!==actor)return [];
  const list=readySpecials(battle,map,actor,heroes(battle)).map(action=>({id:'special:'+action.name,name:action.name}));
  if(!battle.action){
    for(const action of ensureRechargeActions(actor)){
      if(readyRechargeAbility(actor,action.name))list.push({id:'recharge:'+action.name,name:action.name});
    }
    if(actor.spells?.length)list.push({id:'spell',name:'Cast its best spell'});
  }
  list.push({id:'auto',name:'Play this turn for me'});
  return list;
}

export function useDmAbility(battle,map,actor,id,targetId,random=Math.random){
  if(!dmAbilities(battle,map,actor).some(entry=>entry.id===id))throw Error(actor.name+' can’t do that right now.');
  if(id==='auto')return playTurnFor(battle,map,actor,random);
  bindAdventureBoard(battle,map);
  const before=battle.log.at(-1),name=id.slice(id.indexOf(':')+1);
  if(id==='spell')castBestSpell(battle,map,actor,random);
  else if(id.startsWith('recharge:'))useRechargeAbility(battle,map,actor,heroes(battle,targetId),random,name);
  else monsterAction(battle,map,actor,heroes(battle,targetId),random,name);
  if(battle.log.at(-1)===before)log(battle,actor.name+' finds no one it can use that on.');
}
