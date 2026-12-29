// DM mode: one seat runs the monsters by hand while everyone else plays their own characters.
// battle.dm holds that seat's player id ('solo' on a board nobody shares). Attacks still resolve themselves.
import {withActionEvent} from './action-events.mjs';
import {actorIsUp,applyDamage,currentActor,incapacitated,joinInitiative,log,occupies} from './combat.mjs';
import {dominateSource} from './dominate.mjs';

export const dmRun=battle=>Boolean(battle?.dm);

/** Whether this viewer is the one holding the DM's seat. */
export const isDm=(battle,controller,shared)=>dmRun(battle) && (!shared || battle.dm===controller);

/**
 * Whether the game waits for the DM on this creature's turn. A monster that is down, stunned, running
 * scared or under a player's thumb still resolves itself, as it would without a DM.
 */
export function dmTakesTurn(battle,actor){
  return dmRun(battle) && actor?.side==='hostile' && actorIsUp(actor) && occupies(actor) && !incapacitated(actor) &&
    !actor.escaped && !actor.surrendered && !actor.delveAnchor && !dominateSource(actor) &&
    !actor.conditions?.some(effect=>effect.name==='Turned');
}

/** A creature the DM places can be kept off everyone else's board until it is time. */
export const unrevealed=actor=>Boolean(actor?.unrevealed) && actor.side!=='party';

export function setRevealed(battle,actor,revealed){
  if(revealed){
    delete actor.unrevealed;
    log(battle,actor.name+' appears.');
  }else actor.unrevealed=true;
}

/**
 * The DM rewrites a creature's hit points. `damage` and `heal` happen at the table where players see them;
 * `set` and `max` are quiet corrections. A defeated creature given hit points gets back up.
 */
export function dmChangeHp(battle,actor,kind,amount,{map,random=Math.random}={}){
  const least=kind==='set' ? 0 : 1;
  if(!Number.isSafeInteger(amount) || amount<least || amount>9999)throw new Error('Enter a number from '+least+' to 9999.');
  const seen=!unrevealed(actor), down=actor.dead || actor.hp===0;
  // Nothing about a hidden creature reaches the table, so its numbers are only written down.
  const hurt=damage=>{
    if(seen)return void withActionEvent(battle,actor,{action:'DM damage',kind:'damage'},
      ()=>applyDamage(battle,actor,damage,'untyped',false,random,undefined,{map}));
    const soaked=Math.min(actor.tempHp ?? 0,damage);
    if(soaked)actor.tempHp-=soaked;
    actor.hp=Math.max(0,actor.hp-(damage-soaked));
    if(!actor.hp)Object.assign(actor,{prone:true,dead:!actor.resolveDeath});
  };
  const write=hp=>{
    actor.hp=hp;
    if(!hp)return;
    Object.assign(actor,{dead:false,stable:false,successes:0,failures:0});
    if(!down)return;
    actor.prone=false;
    for(const key of ['knockedOut','missingVitalParts','defeatedAt','defeatedElapsed','finalBlow'])delete actor[key];
    joinInitiative(battle,actor,random);
    if(seen)log(battle,actor.name+' gets back up.');
  };
  // Zero goes through the ordinary rules, so XP, loot and death effects still happen.
  const defeat=()=>{
    if(down){actor.hp=0;return;}
    hurt(actor.hp+(actor.tempHp ?? 0));
    if(actor.hp)Object.assign(actor,{hp:0,prone:true,dead:!actor.resolveDeath});
  };
  if(kind==='damage'){
    if(actor.dead)throw new Error(actor.name+' is already defeated.');
    hurt(amount);
  }else if(kind==='heal'){
    write(Math.min(actor.maxHp,actor.hp+amount));
    if(seen && !down)log(battle,actor.name+' is healed.');
  }else if(kind==='set'){
    actor.maxHp=Math.max(actor.maxHp,amount);
    if(amount)write(amount);
    else defeat();
  }else if(kind==='max'){
    const full=actor.hp===actor.maxHp;
    actor.maxHp=amount;
    if(!down)actor.hp=full ? amount : Math.min(actor.hp,amount);
  }else throw new Error('Unknown hit point change.');
}

export const dmTurnActor=battle=>{
  const actor=battle.round ? currentActor(battle) : null;
  return actor && dmTakesTurn(battle,actor) ? actor : null;
};
