// The live arena: the same rules engine as the turn-based game, run in real time.
// Creatures move freely; the engine still thinks in squares, so each one stands on the square nearest to it.
// A "turn" is borrowed for the length of a single action and handed straight back, and a round is a few seconds.
import {
  actorIsUp,advanceTime,attacksLeft,breakInvisibility,canStand,castSpell,checkCast,deathSave,distanceFt,drinkPotion,endConcentration,
  enterSquare,incapacitated,isSpectralSummon,lineClear,log,needsDeathSave,occupies,passActorRound,placeToken,resolveDeflection,
  rollStrike,speedOf,spellHasAutomation,spellTargetCount,spendCast,supportedSpell,sustainWitchBolt,swingsOf,turnAction,weaponTurnReason,
  settleHeights,
} from './combat.mjs';
import {spendAmmo} from './survival.mjs';
import {tokenSize} from './actor-space.mjs';
import {classActions,classWeapons,useClassAction} from './class-actions.mjs';
import {buildActionBar} from './action-bar.mjs';
import {finishReplicaCast,replicaSpellItem,replicaSpells,replicaSpellRanks,replicaSpellUse} from './efa-artificer.mjs';
import {heldScroll,scrollSpells} from './magic-inventory.mjs';
import {customSpellRule} from './spell-rule-store.mjs';
import {fireZoneBeam,moveCustomSphere,sustainCustomSpell} from './custom-spells.mjs';
import {useManeuver} from './maneuvers.mjs';
import {armReaction,disarmReaction} from './reactions.mjs';
import {rageEntry} from './class-core.mjs';
import {bindAdventureBoard} from './adventure-triggers.mjs';
import {wildMagicFields,wildMagicTargets,wildSurgeTerrainSources} from './wild-magic-barbarian.mjs';
import {standingReach,takeStandingTurn} from './enemy-turn.mjs';
import {classifyEnemyRole,AI_ROLES} from './enemy-ai-roles.mjs';
import {regeneratingDown} from './monster-traits.mjs';
import {frostCharges,holdsStaffOfFrost} from './staff-of-frost.mjs';
import {lowerGroundAt,WALK_STEP_FT} from './elevation.mjs';
import {climbsAt} from './climbing.mjs';

/** Seconds that stand in for one six-second round: every cooldown is built from it. */
export const ROUND=3;
/** Squares a second for a creature with a 30 ft speed. */
export const HERO_PACE=3.6,FOE_PACE=2.4;
/** How long a monster shows it is about to strike, which is the window to get out of reach. */
export const WINDUP=.6;
/** Half the angle a swing covers, how near a shot's path must pass to a body, and squares a second in flight. */
export const SWING_ARC=Math.PI/3,HITBOX=.5,SHOT_PACE={arrow:17,thrown:12,spell:13};
/** A levelled spell rests longer the bigger it is, on top of costing its slot. */
export const spellCooldown=level=>level?ROUND+2*level:0;

const TURN_FIELDS=['spent','dash','action','attacksMade','bonusUsed','cast','martialAttack','kiAction','flurry','actionSurged','deathRolled','beastMultiattack','astralOnly','bonusAttack','lightStrike','polearmStrike'];
const BORROWED=['round','order','turn','actingActorId','sharedTurns','sharedEnded','movement','earlyMovement',...TURN_FIELDS];
const freshBudget=()=>({spent:0,dash:0,action:null,attacksMade:0,bonusUsed:false,cast:null,martialAttack:false,kiAction:false,flurry:0,actionSurged:false,deathRolled:false,beastMultiattack:false,astralOnly:true,bonusAttack:null,lightStrike:null,polearmStrike:null});
/** What the action bar offers that makes sense with no turns and no squares to pick. */
const COMMON=new Set(['dash','dodge','stand','escape','let-go','end-concentration','witch-bolt','sustain-spell','zone-beam','control-spell-zone']);
const SOLID=new Set(['#','p','f','~']);
/** How close a figure's middle may come to the edge of a square it cannot enter. */
const RADIUS=.28;
const WAKE=11,SIGHT=14;

const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const cellOf=point=>({x:Math.round(point.x),y:Math.round(point.y)});

/** The list the turn-based hotbar is built from. */
function choices(battle,actor){
  const weapons=classWeapons(actor,battle,{strikes:true}).flatMap(weapon=>weapon.thrown&&!weapon.bonusAttack?[weapon,{...weapon,...weapon.thrown,name:weapon.name+' (thrown)'}]:[weapon]);
  return [
    ...weapons.map(weapon=>({mode:'weapon',name:weapon.name,data:weapon,usable:Number.isFinite(weapon.bonus)&&Boolean(weapon.damage)})),
    ...[...actor.spells,...replicaSpells(actor),...scrollSpells(actor)].map(spell=>{
      const effect=supportedSpell(spell.reference||spell.key,battle.spellRules);
      const timing=effect?.definition?.timing ?? spell.timing ?? (effect?.reaction?'reaction':effect?.bonus?'bonus':'action');
      const usable=spell.prepared!==false&&!spell.castSeconds&&!effect?.definition?.castSeconds &&
        (timing==='action'||timing==='bonus')&&spellHasAutomation(spell,battle.spellRules);
      return {mode:'spell',name:spell.name,data:{...spell,timing},usable};
    }),
    ...(actor.potions??[]).map(potion=>({mode:'potion',name:potion.name,data:potion,usable:potion.quantity>0})),
  ];
}

export function createArena({map,battle,heroId,random=Math.random}){
  const grid=map.pixel.grid,rows=grid.length,cols=grid[0].length;
  const hero=battle.actors.find(actor=>actor.id===heroId);
  const budget=freshBudget();
  const positions=new Map(),minds=new Map(),seen=new Set();
  const state={time:0,round:1,nextRound:ROUND,status:'playing',upcast:0,dashUntil:0,dodgeUntil:0,standAt:0,doorsChanged:true,seenChanged:true,
    facing:{x:0,y:1},notice:'',flown:new Set()};
  const shots=[],marks=[];let shotCount=0;
  const ready={action:0,bonus:0,free:0,flurry:0,spells:new Map()};
  const totals={action:ROUND,bonus:ROUND};
  let field=null,fieldKey='',exploredFrom='',eventCursor=new Set((battle.actionEvents??[]).map(event=>event.id));
  let bar=null;

  const creature=id=>battle.actors.find(actor=>actor.id===id);
  const foes=()=>battle.actors.filter(actor=>actor.side==='hostile');
  const gone=foe=>foe.surrendered||foe.escaped||!actorIsUp(foe)&&!regeneratingDown(foe);
  const standing=()=>foes().filter(foe=>!gone(foe));
  const allies=()=>battle.actors.filter(actor=>actor.side==='party'&&actor!==hero&&actor.x!=null);

  /** Lend this creature a turn, run the rules, and put the board back the way it was. */
  function inTurn(actor,pool,run){
    bindAdventureBoard(battle,map);
    const kept=BORROWED.map(key=>[key,Object.hasOwn(battle,key),battle[key]]);
    for(const key of ['actingActorId','sharedTurns','sharedEnded','movement','earlyMovement'])delete battle[key];
    Object.assign(battle,pool,{round:state.round,order:[actor.id,...foes().filter(foe=>foe!==actor).map(foe=>foe.id)],turn:0});
    try{return run();}
    finally{
      // Nothing waits for an answer in a live fight: a caught missile is simply let drop.
      if(battle.classReaction){const reactor=creature(battle.classReaction.actor);if(reactor)resolveDeflection(battle,reactor,null,{map});else battle.classReaction=null;}
      for(const key of TURN_FIELDS)pool[key]=battle[key];
      for(const [key,had,value] of kept)if(had)battle[key]=value;else delete battle[key];
      sync();
    }
  }

  /** The engine may have moved someone (a shove, a teleport, a leap), or added or removed a creature. */
  function sync(){
    const present=new Set();
    for(const actor of battle.actors){
      if(!Number.isFinite(actor.x)||!Number.isFinite(actor.y))continue;
      present.add(actor.id);
      const at=positions.get(actor.id);
      if(!at)positions.set(actor.id,{x:actor.x,y:actor.y});
      else if(Math.round(at.x)!==actor.x||Math.round(at.y)!==actor.y){at.x=actor.x;at.y=actor.y;}
    }
    for(const id of positions.keys())if(!present.has(id))positions.delete(id);
    settleHeights(battle);
  }

  const closedDoors=()=>(battle.wallData?.doors??[]).filter(door=>door.state!=='open');
  /** Is there a shut door between two neighbouring squares? */
  function doorBetween(a,b,doors=closedDoors()){
    if(a.x!==b.x){const x=Math.max(a.x,b.x);return doors.some(door=>door.x1===x&&door.x2===x&&a.y>=Math.min(door.y1,door.y2)&&a.y<Math.max(door.y1,door.y2));}
    const y=Math.max(a.y,b.y);
    return doors.some(door=>door.y1===y&&door.y2===y&&a.x>=Math.min(door.x1,door.x2)&&a.x<Math.max(door.x1,door.x2));
  }
  const solid=(x,y)=>x<0||y<0||x>=cols||y>=rows||SOLID.has(grid[y][x]);
  /** A ledge is a wall from below and from above, unless a ladder, rope or lift joins the two squares. */
  const cliff=(from,to)=>Math.abs(lowerGroundAt(battle,to.x,to.y)-lowerGroundAt(battle,from.x,from.y))>WALK_STEP_FT&&
    !climbsAt(battle,from.x,from.y).some(climb=>climb.to.x===to.x&&climb.to.y===to.y);
  const canEnter=(actor,from,to)=>!solid(to.x,to.y)&&!doorBetween(from,to)&&!cliff(from,to)&&canStand(battle,actor,to.x,to.y,map);

  /** Slide a creature by a fraction of a square, along whichever axis is free. */
  function walk(actor,dx,dy){
    const at=positions.get(actor.id);if(!at)return false;
    let moved=false;
    for(const [axis,delta] of [['x',dx],['y',dy]]){
      if(!delta)continue;
      const side=Math.sign(delta),here=cellOf(at);
      let next=at[axis]+delta;
      // Look a body's width ahead: a figure stops at a wall, not halfway into it.
      const ahead={...here,[axis]:Math.round(next+side*RADIUS)};
      if(ahead[axis]!==here[axis]&&!canEnter(actor,here,ahead)){
        const limit=here[axis]+side*(.5-RADIUS);
        next=side>0?Math.max(at[axis],Math.min(next,limit)):Math.min(at[axis],Math.max(next,limit));
      }
      if(next===at[axis])continue;
      at[axis]=next;moved=true;
      const now=cellOf(at);
      if(now.x!==actor.x||now.y!==actor.y)inTurn(actor,actor===hero?budget:freshBudget(),()=>enterSquare(battle,actor,now.x,now.y,map,random));
    }
    return moved;
  }

  function squaresPerSecond(actor,pace){
    const difficult=battle.terrain?.[actor.x+':'+actor.y]==='difficult' ||
      wildSurgeTerrainSources(battle,actor).some(source=>distanceFt(source,actor)<=15);
    const rough=difficult ? .5 : 1;
    return speedOf(actor)/30*pace*rough;
  }

  function openDoors(){
    const at=positions.get(hero.id);
    for(const door of battle.wallData?.doors??[]){
      if(door.state==='open')continue;
      if(Math.hypot(at.x-((door.x1+door.x2)/2-.5),at.y-((door.y1+door.y2)/2-.5))>1.1)continue;
      door.state='open';battle.wallRevision=(battle.wallRevision??0)+1;
      state.doorsChanged=true;exploredFrom='';fieldKey='';
    }
  }

  const sees=(from,to)=>lineClear(battle,from,to,map,{vision:true});
  function explore(){
    const key=hero.x+':'+hero.y;
    if(key===exploredFrom)return;
    exploredFrom=key;
    for(let y=Math.max(0,hero.y-10);y<=Math.min(rows-1,hero.y+10);y++)for(let x=Math.max(0,hero.x-10);x<=Math.min(cols-1,hero.x+10);x++){
      const cell=x+':'+y;
      if(seen.has(cell)||grid[y][x]==='#'||Math.hypot(x-hero.x,y-hero.y)>10||!sees(hero,{x,y}))continue;
      seen.add(cell);state.seenChanged=true;
    }
  }

  /** Walking distance to the hero from every nearby square, so monsters round corners instead of pushing at walls. */
  function paths(){
    const key=hero.x+':'+hero.y;
    if(key===fieldKey)return field;
    fieldKey=key;
    const doors=closedDoors(),distance=new Map([[key,0]]),queue=[{x:hero.x,y:hero.y}];
    for(let head=0;head<queue.length;head++){
      const from=queue[head],steps=distance.get(from.x+':'+from.y);
      if(steps>=30)continue;
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const to={x:from.x+dx,y:from.y+dy},id=to.x+':'+to.y;
        if(distance.has(id)||solid(to.x,to.y)||doorBetween(from,to,doors)||cliff(from,to))continue;
        distance.set(id,steps+1);queue.push(to);
      }
    }
    return field=distance;
  }

  /** One step of walking toward (or away from) something: the best neighbouring square that will take this creature. */
  function stepToward(actor,score,dt,pace){
    const at=positions.get(actor.id),here={x:actor.x,y:actor.y},options=[];
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      if(!dx&&!dy)continue;
      const to={x:here.x+dx,y:here.y+dy};
      // No slipping diagonally past a corner.
      if(!canEnter(actor,here,to)||dx&&dy&&(!canEnter(actor,here,{x:to.x,y:here.y})||!canEnter(actor,here,{x:here.x,y:to.y})))continue;
      options.push({...to,value:score(to)});
    }
    const best=options.sort((a,b)=>a.value-b.value)[0];
    if(!best||best.value>=score(here))return false;
    const x=best.x-at.x,y=best.y-at.y,length=Math.hypot(x,y),stride=Math.min(length,squaresPerSecond(actor,pace)*dt);
    return length>0&&stride>0&&walk(actor,x/length*stride,y/length*stride);
  }

  function wake(foe){
    const mind=minds.get(foe.id)??minds.set(foe.id,{awake:false,ready:0,windup:0,check:0,reach:false}).get(foe.id);
    if(mind.awake)return mind;
    mind.awake=true;mind.ready=state.time+.5;
    for(const mate of foes())if(mate!==foe&&foe.origin&&mate.origin===foe.origin&&!gone(mate))wake(mate);
    return mind;
  }

  const targetsOf=()=>[hero,...allies().filter(ally=>!isSpectralSummon(ally))];
  const reaches=foe=>inTurn(foe,freshBudget(),()=>standingReach(battle,map,foe,targetsOf()));

  function monster(foe,dt){
    if(gone(foe)){const mind=minds.get(foe.id);if(mind)mind.windup=0;return;}
    let mind=minds.get(foe.id);
    const distance=span(positions.get(foe.id),positions.get(hero.id));
    if(!mind?.awake){
      if(foe.hp<foe.maxHp||distance<=WAKE&&sees(foe,hero))mind=wake(foe);
      else return;
    }
    if(incapacitated(foe)){mind.windup=0;return;}
    if(foe.prone&&speedOf(foe)){
      mind.standAt??=state.time+1;
      if(state.time<mind.standAt)return;
      foe.prone=false;delete mind.standAt;
    }
    if(mind.windup){
      if(state.time<mind.windup)return;
      mind.windup=0;mind.ready=state.time+ROUND;
      // Out of reach by the time it lands: the swing is wasted.
      if(!reaches(foe)&&!(foe.spells?.length&&sees(foe,hero))&&distance>1.6){mind.ready=state.time+ROUND/2;return;}
      inTurn(foe,freshBudget(),()=>takeStandingTurn(battle,map,foe,targetsOf(),random));
      // Dodge is what a creature does with a turn it cannot use; live, that would only make it unhittable.
      delete foe.dodging;
      // It may have grabbed, tripped or cursed the hero, which changes what can be pressed.
      bar=null;
      return;
    }
    if(state.time>=mind.check){
      mind.check=state.time+.15;
      mind.shot=reaches(foe);
      mind.reach=mind.shot||distance<=12&&Boolean(foe.spells?.length)&&sees(foe,hero);
    }
    if(mind.reach&&state.time>=mind.ready){mind.windup=state.time+WINDUP;return;}
    if(foe.fleeing){stepToward(foe,cell=>-span(cell,hero),dt,FOE_PACE);return;}
    const shooter=classifyEnemyRole(foe)===AI_ROLES.artillery||foe.ambushRole==='ranged';
    if(distance<=1.45||shooter&&mind.reach)return;
    const map_=paths();
    stepToward(foe,cell=>(map_.get(cell.x+':'+cell.y)??1000+span(cell,hero))+span(cell,hero)/100,dt,FOE_PACE);
  }

  /** Summoned creatures fight on their own, familiars only tag along, and a spectral weapon waits for its owner's bonus action. */
  function ally(friend,dt){
    if(isSpectralSummon(friend)||!actorIsUp(friend)||incapacitated(friend))return;
    const mind=minds.get(friend.id)??minds.set(friend.id,{ready:0,check:0}).get(friend.id);
    const near=standing().filter(foe=>minds.get(foe.id)?.awake).sort((a,b)=>span(a,friend)-span(b,friend))[0];
    if(near&&!friend.familiar&&state.time>=mind.ready&&inTurn(friend,freshBudget(),()=>standingReach(battle,map,friend,[near]))){
      mind.ready=state.time+ROUND;
      inTurn(friend,freshBudget(),()=>takeStandingTurn(battle,map,friend,standing(),random));
      delete friend.dodging;
      return;
    }
    const goal=!friend.familiar&&near||hero;
    if(span(positions.get(friend.id),positions.get(goal.id))>1.6)stepToward(friend,cell=>span(cell,goal),dt,HERO_PACE);
  }

  /** A round goes by: conditions tick and end, zones burn, the dying roll to live. */
  function passRound(){
    state.round++;
    advanceTime(battle,6);
    for(const actor of [...battle.actors]){
      if(!battle.actors.includes(actor)||actor.dead)continue;
      // Monsters that have not noticed anyone, and have nothing on them, are left alone.
      if(actor.side==='hostile'&&!minds.get(actor.id)?.awake&&!actor.conditions?.length)continue;
      const rage=actor===hero&&rageEntry(hero);
      // Rage lasts as long as there is a fight on, not only if a swing landed in the last three seconds.
      if(rage&&standing().some(foe=>minds.get(foe.id)?.awake))rage.attacked=true;
      inTurn(actor,actor===hero?budget:freshBudget(),()=>passActorRound(battle,actor,random));
    }
    if(state.time<state.dodgeUntil)hero.dodging=true;
    budget.deathRolled=false;
    if(needsDeathSave(battle,hero))inTurn(hero,budget,()=>deathSave(battle,hero,random));
    bar=null;
  }

  function settle(){
    if(state.status!=='playing')return;
    if(hero.dead||hero.hp===0&&hero.stable)state.status='fallen';
    else if(!standing().length)state.status='won';
  }

  function update(dt,input={}){
    if(state.status!=='playing')return;
    state.time+=dt;
    while(state.time>=state.nextRound){state.nextRound+=ROUND;passRound();settle();if(state.status!=='playing')return;}
    if(actorIsUp(hero)&&!incapacitated(hero)){
      const x=input.x??0,y=input.y??0,length=Math.hypot(x,y);
      if(length&&hero.prone&&speedOf(hero)){
        state.standAt||=state.time+.6;
        if(state.time>=state.standAt){hero.prone=false;state.standAt=0;bar=null;}
      } else if(length){
        const stride=squaresPerSecond(hero,HERO_PACE)*(state.time<state.dashUntil?2:1)*dt;
        walk(hero,x/length*stride,y/length*stride);
      }
    }
    openDoors();explore();fly(dt);
    for(const actor of [...battle.actors]){
      if(!positions.has(actor.id)||actor===hero)continue;
      if(actor.side==='hostile')monster(actor,dt);
      else if(actor.side==='party')ally(actor,dt);
    }
    settle();
  }

  /** Everything the hero can press right now, in hotbar order. */
  function actions(){
    if(bar)return bar;
    bar=inTurn(hero,{...budget,action:null,attacksMade:0,bonusUsed:false,cast:null},()=>
      buildActionBar(hero,battle,choices(battle,hero),{map}).filter(entry=>
        entry.mode==='weapon'||entry.mode==='potion'||entry.mode==='feature'&&entry.actionId!=='arcane-recovery'||entry.mode==='passive'&&!entry.inspect||
        entry.mode==='spell'&&entry.data.prepared!==false&&entry.usable!==false&&entry.timing!=='reaction'||
        // Readying and Help are about whose turn comes next, so they have no place here.
        entry.mode==='common'&&(COMMON.has(entry.actionId)||entry.actionId.startsWith('maneuver:')&&!/^maneuver:(ready|help)/.test(entry.actionId))));
    // A spiritual weapon is swung with its owner's bonus action.
    for(const friend of allies().filter(friend=>isSpectralSummon(friend)&&friend.summoner===hero.id&&friend.attacks?.length))
      {
      const spell=String(friend.summonSpell??'spiritual weapon').split('|').at(-1).toLowerCase();
      // Named for the spell, so a key bound to it stays bound each time the weapon is raised.
      bar.push({id:'summon:'+spell,spell,summonId:friend.id,mode:'summon',name:friend.name+' · strike',timing:'bonus',symbol:'sword'});
    }
    return bar;
  }

  const lane=entry=>entry.timing==='bonus'?'bonus':entry.timing==='flurry'?'flurry':entry.timing==='action'||entry.timing==='attack'?'action':'free';
  /** Attacks of the Attack action: Extra Attack makes these come faster. */
  const swing=entry=>entry.timing==='attack'||entry.mode==='weapon'&&entry.timing==='action';
  /** Seconds left before this can be used, and the length of the wait it is part of. */
  function cooldown(entry){
    const own=entry.mode==='spell'&&ready.spells.get(entry.id),shared=ready[lane(entry)]??0;
    if(own&&own.until>Math.max(shared,state.time))return {left:own.until-state.time,total:own.total};
    return {left:Math.max(0,shared-state.time),total:totals[lane(entry)]??ROUND};
  }

  /** Available ways to pay for a cast, including resources reserved by spells in flight. */
  function spellPayments(spell){
    const remaining=(key,current)=>current-shots.reduce((used,shot)=>used+(shot.payment?.key===key?shot.payment.cost:0),0);
    const rank=spell.level??0,usage=spell.castUsage,options=[];
    if(usage?.replica){
      const key='replica:'+usage.replica;
      const charges=remaining(key,replicaSpellItem(hero,usage.replica)?.artificerInfusion.charges??0);
      return replicaSpellRanks(hero,spell).filter(option=>option.cost<=charges)
        .map(({rank,cost})=>({level:rank,rank,key,cost,kind:'charges'}));
    }
    if(usage){
      const cost=usage.cost??1;
      const key=usage.scroll?'scroll:'+usage.scroll:usage.resource?'resource:'+usage.resource:null;
      const scroll=usage.scroll&&heldScroll(hero,usage.scroll);
      const available=usage.scroll?(scroll?scroll.quantity??1:0)
        : hero.resources?.[usage.resource]?.current??0;
      if(usage.atWill||usage.wish||key&&remaining(key,available)>=cost){
        options.push({level:0,rank:usage.rank??rank,key,cost,kind:usage.scroll?'scroll':usage.resource?'uses':'at-will',
          remaining:key?remaining(key,available):null});
      }
    } else if(!rank)return [{level:0,rank:0,kind:'cantrip'}];
    if(!rank||usage?.itemOnly||usage?.wish)return options;
    const slots=[];
    for(let level=rank;level<=9;level++){
      const key='slot:'+level,current=remaining(key,hero.slots?.[level]?.current??0);
      if(current>0)slots.push({level,rank:level,key,cost:1,kind:'slot',pool:'spellcasting',remaining:current});
    }
    const pact=hero.resources?.pactMagic;
    const pactUses=remaining('pact',pact?.current??0);
    if(pactUses>0&&pact.slotLevel>=rank)slots.push({level:pact.slotLevel,rank:pact.slotLevel,key:'pact',cost:1,kind:'pact',pool:'pact',remaining:pactUses});
    return [...options,...slots.sort((a,b)=>a.level-b.level)];
  }
  function slotFor(spell){
    const options=spellPayments(spell);
    return options[Math.min(state.upcast,options.length-1)]??null;
  }

  /* ----- aiming: everything goes where it is pointed, and lands only on what it touches ----- */

  const middle=actor=>{const at=positions.get(actor.id),half=(tokenSize(actor)-1)/2;return {x:at.x+half,y:at.y+half};};
  /** The way the hero is aiming: toward a point of the floor, or the last way it was. */
  function heading(aim){
    const me=middle(hero);
    if(Number.isFinite(aim?.x)){const x=aim.x-me.x,y=aim.y-me.y,length=Math.hypot(x,y);if(length>.05)state.facing={x:x/length,y:y/length};}
    return state.facing;
  }
  /** How far off the line of aim a creature is, allowing for the width of its body. */
  function off(foe,dir){
    const me=middle(hero),at=middle(foe),x=at.x-me.x,y=at.y-me.y,distance=Math.hypot(x,y);
    if(distance<.5)return 0;
    const angle=Math.acos(Math.max(-1,Math.min(1,(x*dir.x+y*dir.y)/distance)));
    return Math.max(0,angle-Math.asin(Math.min(1,.4*tokenSize(foe)/distance)));
  }
  const inLine=(dir,arc,fits)=>standing().filter(foe=>fits(foe)&&off(foe,dir)<=arc).sort((a,b)=>off(a,dir)-off(b,dir)||span(a,hero)-span(b,hero))[0];
  /** Who a swing this way catches: in reach by the rules and inside its arc. */
  const swung=(dir,feet)=>inLine(dir,SWING_ARC,foe=>distanceFt(hero,foe)<=feet&&lineClear(battle,hero,foe,map));
  /** Who is being pointed at, however far off, for the few things that are not thrown or swung. */
  const pointed=(dir,arc=.5)=>inLine(dir,arc,foe=>span(foe,hero)<=SIGHT&&sees(hero,foe));
  /** Walls, pillars and shut doors stop a shot; braziers and chasms are flown over. */
  function stops(from,to){
    if(from.x===to.x&&from.y===to.y)return false;
    const mark=grid[to.y]?.[to.x];
    if(mark===undefined||mark==='#'||mark==='p')return true;
    const doors=closedDoors();
    if(from.x===to.x||from.y===to.y)return doorBetween(from,to,doors);
    const corner={x:to.x,y:from.y};
    return doorBetween(from,corner,doors)||doorBetween(corner,to,doors);
  }
  /** The square meant for something that is placed: toward the cursor, within range, short of any wall. */
  function placement(aim,feet,{stand=null}={}){
    const dir=heading(aim),me=positions.get(hero.id);
    const wanted=Number.isFinite(aim?.x)?Math.hypot(aim.x-me.x,aim.y-me.y):2,reach=Math.min(wanted,feet/5);
    let cell={x:hero.x,y:hero.y},last=cell;
    for(let distance=.2;;distance+=.2){
      const far=Math.min(distance,reach),next={x:Math.round(me.x+dir.x*far),y:Math.round(me.y+dir.y*far)};
      if(stops(last,next))break;
      last=next;
      if(!stand||canStand(battle,stand,next.x,next.y,map))cell=next;
      if(distance>=reach)break;
    }
    return cell;
  }

  /** Place a wall crosswise at the aim point, keeping both ends inside the room. */
  function wallEndpoints(point,dir,feet){
    const axis=Math.abs(dir.x)>Math.abs(dir.y)?'y':'x',length=Math.max(0,Math.floor(feet/5)-1);
    const extend=(from,step,limit)=>{
      let end=from;
      for(let i=0;i<limit;i++){
        const next={...end,[axis]:end[axis]+step};
        if(stops(end,next))break;
        end=next;
      }
      return end;
    };
    const start=extend(point,-1,Math.floor(length/2));
    const end=extend(point,1,length-Math.abs(point[axis]-start[axis]));
    return [start,end];
  }

  /* ----- shots in flight ----- */

  function launch(shot,dir,feet){
    const me=middle(hero);
    shots.push({id:++shotCount,x:me.x,y:me.y,dx:dir.x,dy:dir.y,left:Math.max(1,feet/5-.3),speed:SHOT_PACE[shot.kind],...shot});
  }
  function fly(dt){
    for(let i=shots.length-1;i>=0;i--){
      const shot=shots[i];
      let travel=shot.speed*dt,end=null;
      while(travel>1e-6&&!end){
        const step=Math.min(.2,travel,shot.left);travel-=step;
        const mark=shot.seek&&creature(shot.seek);
        if(mark&&!gone(mark)){const at=middle(mark),length=Math.hypot(at.x-shot.x,at.y-shot.y)||1;shot.dx=(at.x-shot.x)/length;shot.dy=(at.y-shot.y)/length;}
        const next={x:shot.x+shot.dx*step,y:shot.y+shot.dy*step};
        if(stops(cellOf(shot),cellOf(next))){end={};break;}
        shot.x=next.x;shot.y=next.y;shot.left-=step;
        const foe=standing().find(foe=>{const at=middle(foe);return (!shot.seek||foe.id===shot.seek)&&Math.hypot(at.x-shot.x,at.y-shot.y)<=HITBOX*tokenSize(foe);});
        if(foe)end={foe};
        else if(shot.left<=1e-6)end={};
      }
      if(!end)continue;
      shots.splice(i,1);
      marks.push({kind:'burst',x:shot.x,y:shot.y,type:shot.type,hit:Boolean(end.foe)});
      // If the rules will not have it (out of ammunition by now, say), it simply goes wide.
      if(!end.foe||!resolve(shot,end.foe))resolve(shot,null);
      for(const foe of foes())if(foe.hp<foe.maxHp)wake(foe);
      bar=null;
    }
  }
  /** Settle something that left the hero's hand earlier, from the square it left. */
  function resolve(shot,foe){
    const pool={...shot.pool},known=new Set((battle.actionEvents??[]).map(event=>event.id));
    try{
      inTurn(hero,pool,()=>{
        const at={x:hero.x,y:hero.y};Object.assign(hero,shot.origin);
        try{if(foe)shot.hit(foe);else shot.miss();}
        finally{Object.assign(hero,at);}
      });
    }catch(error){state.notice=error.message;return false;}
    // It has already been seen flying, so its own flight is not played again.
    for(const event of battle.actionEvents??[])if(!known.has(event.id))state.flown.add(event.id);
    for(const flag of ['martialAttack','lightStrike','polearmStrike','kiAction'])if(pool[flag])budget[flag]=pool[flag];
    return true;
  }
  const turnSoFar=()=>Object.fromEntries(TURN_FIELDS.map(key=>[key,battle[key]]));

  const helpful=effect=>{
    const rule=effect?.definition;
    if(effect?.heal||effect?.aid||rule?.targets?.side==='ally')return true;
    if(effect?.attack||effect?.save||effect?.missiles||rule?.attack||rule?.weaponAttack||rule?.targets?.side==='enemy')return false;
    return Boolean(rule?.effects?.length)&&rule.effects.every(block=>block.kind==='healing'||block.kind==='revive'||!block.damage?.length&&!block.save&&!block.status?.markRiders);
  };

  const strikeOptions=weapon=>({map,cover:0,mode:'',stun:Boolean(hero.stunArmed&&hero.resources?.ki?.current>0&&!weapon.normalRange),verdant:Boolean(hero.verdantArmed)});
  const swingMark=(dir,feet,hit)=>marks.push({kind:'swing',...middle(hero),dx:dir.x,dy:dir.y,reach:feet/5+.5,arc:SWING_ARC,hit:Boolean(hit)});

  /** Swing or shoot a weapon the way the hero is aiming. */
  function weapon(entry,aim,extra={}){
    const data=entry,dir=heading(aim),ranged=Boolean(data.normalRange);
    const reason=weaponTurnReason(battle,hero,data);
    if(reason)throw Error(reason);
    if(!ranged){
      const feet=data.reach||5,target=swung(dir,feet);
      swingMark(dir,feet,target);
      if(target)rollStrike(battle,hero,target,data,{...strikeOptions(data),...extra},random);
      return 'loose';
    }
    const thrown=/\(thrown\)$/i.test(data.name);
    launch({kind:thrown?'thrown':'arrow',type:data.type,pool:turnSoFar(),origin:{x:hero.x,y:hero.y},
      hit:foe=>rollStrike(battle,hero,foe,data,{...strikeOptions(data),...extra},random),
      miss:()=>{spendAmmo(hero,data);breakInvisibility(battle,hero);}},dir,data.longRange||data.normalRange);
    return 'loose';
  }

  function cast(entry,aim){
    const spell=entry.data,effect=supportedSpell(spell.reference||spell.key,battle.spellRules);
    if(!effect)throw Error(spell.name+' cannot be cast here.');
    if(spell.castUsage?.itemOnly===frostCharges&&!holdsStaffOfFrost(hero))throw Error('Equip the Staff of Frost to cast '+spell.name+'.');
    const rule=effect.definition??customSpellRule(spell.reference||spell.key,battle.spellRules);
    const slot=slotFor(spell);
    if(!slot)throw Error(spell.castUsage?.itemOnly?'No uses remain for '+spell.name+'.':'No spell slot remains for '+spell.name+'.');
    const dir=heading(aim),count=spellTargetCount(effect,hero.level,slot.rank);
    const range=effect.range??rule?.range??0;
    const type=rule?.effects?.flatMap(block=>block.damage??[]).find(damage=>damage.type)?.type??effect.type;
    const usage=spell.castUsage?.replica?replicaSpellUse(hero,spell,slot.rank):slot.level===0?spell.castUsage:undefined;
    const slotPool=slot.pool;
    const melee=classWeapons(hero,battle).filter(weapon=>!weapon.normalRange&&Number.isFinite(weapon.bonus));
    const send=(target,point,others=[],end=point)=>castSpell(battle,hero,target,spell,slot.level,{mode:'',cover:0,map,square:point,end,
      points:[point],slotPool,targets:others,weapon:rule?.weaponAttack?melee[0]:undefined},random);
    // Spent on thin air: the slot and whatever else it costs are gone all the same.
    const fizzle=()=>{
      checkCast(battle,hero,spell.level,slot.rank,entry.timing,usage,slotPool);
      spendCast(battle,hero,spell.level,slot.rank,entry.timing,usage,slotPool);
      finishReplicaCast(battle,hero,usage,random);
      breakInvisibility(battle,hero);
      if((rule?.concentration||effect.concentration)&&hero.concentration)endConcentration(battle,hero);
      if(spell.level)log(battle,hero.name+' casts '+spell.name+' and it hits nothing.');
    };
    // A spell that takes several creatures spreads to those by the one it hit; rays and darts stay on it.
    const also=foe=>count>1&&!effect.beams&&!effect.missiles&&!rule?.targets?.repeat?
      standing().filter(other=>other!==foe&&sees(foe,other)&&span(other,foe)<=4).sort((a,b)=>span(a,foe)-span(b,foe)).slice(0,count-1):[];

    const teleportsSelf=effect.teleport||rule?.effects?.some(block=>block.teleport?.who==='self');
    if(effect.area||effect.cone||teleportsSelf){
      const stand=teleportsSelf?hero:rule?.shape==='movable'?{id:'spell-sphere'}:null;
      const point=placement(aim,effect.cone?Math.max(10,effect.cone):range||30,{stand});
      if(rule?.shape==='wall'){
        const [start,end]=wallEndpoints(point,dir,rule.length);
        send(null,start,[],end);
        return;
      }
      send(null,point);
      return;
    }
    if(effect.self||effect.objectLight||helpful(effect)){send(hero,square(hero));return;}
    checkCast(battle,hero,spell.level,slot.rank,entry.timing,usage,slotPool);
    if(rule?.weaponAttack||rule?.attack==='melee'||range>0&&range<=5){
      const feet=rule?.weaponAttack?melee[0]?.reach||5:5,target=swung(dir,feet);
      swingMark(dir,feet,target);
      if(target)send(target,square(target));else fizzle();
      return 'loose';
    }
    // Darts that never miss go after whoever is pointed at; everything else flies straight.
    const darts=effect.missiles||rule?.targets?.repeat&&!rule.attack;
    const seek=darts?pointed(dir,Math.PI/2)?.id:undefined;
    if(darts&&!seek)throw Error('Aim toward an enemy.');
    launch({kind:'spell',type,name:spell.name,count:darts||effect.beams||rule?.targets?.repeat?count:1,seek,payment:slot,pool:turnSoFar(),origin:{x:hero.x,y:hero.y},
      hit:foe=>send(foe,square(foe),also(foe)),miss:fizzle},dir,range||60);
    return 'loose';
  }
  const square=actor=>({x:actor.x,y:actor.y});

  function toggle(entry){
    const flags={'deflect-energy':'deflectEnergyArmed','song-defense':'songDefenseArmed','deflect-hand':'freeHand','cutting-words':'cuttingWords','war-echoes':'warEchoesArmed','arm-inspiration':'inspirationArmed','arm-power':'powerAttackArmed','arm-luck':'luckArmed','arm-nonlethal':'nonlethal','arm-stun':'stunArmed','arm-verdant':'verdantArmed'};
    const flag=flags[entry.actionId];
    if(flag)hero[flag]=!hero[flag];
    else if(entry.actionId==='arm-thundermonger')hero.thundermongerArmed=hero.thundermongerArmed===false;
    else if(entry.actionId==='arm-devastating')hero.devastatingBlastsArmed=hero.devastatingBlastsArmed===false;
    else if(entry.actionId==='arm-reaction')armReaction(hero,entry.reactionRef);
    else if(entry.actionId==='disarm-reaction')disarmReaction(hero,entry.reactionRef);
    else if(entry.actionId?.startsWith('maneuver-')){const flags=hero.maneuverReactions??={},id=entry.actionId.slice(9);flags[id]=!flags[id];}
  }

  /** Carry out one press. Returns 'loose' for a swing or a shot, which the rules have not been told about yet. */
  function perform(entry,aim){
    const dir=heading(aim);
    const meant=()=>{const foe=pointed(dir);if(!foe)throw Error('Aim at an enemy.');return foe;};
    if(entry.mode==='weapon')return weapon(entry.data,aim);
    if(entry.mode==='spell')return cast(entry,aim);
    if(entry.mode==='potion')drinkPotion(battle,hero,entry.data,random);
    else if(entry.mode==='feature'){
      const action=classActions(hero,battle).find(other=>other.id===entry.actionId);
      if(!action)throw Error('That is not available right now.');
      if(action.attack){
        const unarmed=classWeapons(hero,battle).find(weapon=>weapon.unarmed||action.monkWeapon&&weapon.monkWeapon);
        if(!unarmed)throw Error('No unarmed strike to make.');
        return weapon(unarmed,aim,{bonusStrike:true,kiFueled:action.id==='ki-fueled'});
      }
      if(action.roll || action.resource==='bolsteringMagic' || action.id==='claim-bolstered-slot'){
        const options={map};
        if(action.roll===1) options.targets=wildMagicTargets(battle,hero,action,map).filter(target=>target.side==='hostile');
        if(action.roll===2) options.square=placement(aim,30,{stand:hero});
        if(action.roll===3 || action.roll===8) options.target=meant();
        if(action.roll===3) {options.square={x:options.target.x,y:options.target.y};options.spirit='Flumph';}
        if(action.roll===4) options.weapon=wildMagicFields(hero,action)[0].options[0]?.value;
        if(action.resource==='bolsteringMagic') options.target=hero;
        if(action.id==='claim-bolstered-slot') options.key=wildMagicFields(hero,action)[0].options[0]?.value;
        useClassAction(battle,hero,entry.actionId,options,random);
        return;
      }
      const target=action.target==='ally'||action.target==='self'?hero:action.target?meant():undefined;
      useClassAction(battle,hero,entry.actionId,{map,target,square:placement(aim,30),targets:[]},random);
    } else if(entry.actionId==='control-spell-zone'){
      if(!Number.isFinite(aim.x)||!Number.isFinite(aim.y))throw Error('Aim at a square for the sphere.');
      moveCustomSphere(battle,hero,entry.zoneId,cellOf(aim),map,random);
    } else if(entry.actionId==='end-concentration')endConcentration(battle,hero);
    else if(entry.actionId==='witch-bolt')sustainWitchBolt(battle,hero,map,random);
    else if(entry.actionId==='sustain-spell')sustainCustomSpell(battle,hero,pointed(dir)??placement(aim,60),map,random);
    else if(entry.actionId==='zone-beam')fireZoneBeam(battle,hero,entry.zoneId,meant(),map,random);
    else if(entry.actionId.startsWith('maneuver:')){
      let target=null;
      if(!entry.instant){
        target=swung(dir,5);
        swingMark(dir,5,target);
        if(!target)return 'loose';
      }
      useManeuver(battle,hero,entry.actionId.slice(9),target,map,random);
    } else turnAction(battle,hero,entry.actionId,random);
  }

  /** A spiritual weapon flies to the foe nearest the cursor and strikes it. */
  function summonStrike(entry,aim){
    const friend=creature(entry.summonId),dir=heading(aim);
    const near=Number.isFinite(aim?.x)?standing().filter(foe=>span(middle(foe),aim)<=2.5&&sees(hero,foe)).sort((a,b)=>span(middle(a),aim)-span(middle(b),aim))[0]:null;
    const target=near??pointed(dir);
    if(!target)throw Error('Aim at an enemy.');
    // It glides to the target's side, as far as a move of its own would take it.
    const spot=[[0,1],[1,0],[0,-1],[-1,0],[1,1],[-1,-1],[1,-1],[-1,1]].map(([x,y])=>({x:target.x+x,y:target.y+y}))
      .filter(cell=>!solid(cell.x,cell.y)&&canStand(battle,friend,cell.x,cell.y,map)&&span(cell,friend)<=4.5&&lineClear(battle,cell,target,map)).sort((a,b)=>span(a,friend)-span(b,friend))[0];
    if(spot&&(span(friend,target)>1.5||!lineClear(battle,friend,target,map)))placeToken(battle,friend,spot.x,spot.y,map);
    sync();
    inTurn(friend,freshBudget(),()=>rollStrike(battle,friend,target,friend.attacks[0],{map,cover:0,mode:''},random));
  }

  /** While a spiritual weapon is out, the spell that made it swings it instead of casting another. */
  function current(id){
    const bar=actions(),entry=bar.find(other=>other.id===id);
    if(entry?.mode!=='spell')return entry;
    if(entry.controlZone)return {...entry,mode:'common',timing:'bonus',zoneId:entry.controlZone,
      actionId:'control-spell-zone',name:entry.name+' · Move'};
    return bar.find(other=>other.mode==='summon'&&other.spell===entry.data.name.toLowerCase())??entry;
  }

  /** Use something on the bar, aimed at a point of the floor. */
  function use(id,aim={}){
    const entry=current(id);
    if(!entry)return {ok:false,message:'That is not available right now.'};
    if(state.status!=='playing')return {ok:false,message:''};
    if(entry.mode==='passive'){toggle(entry);bar=null;return {ok:true,message:''};}
    if(cooldown(entry).left>0)return {ok:false,waiting:true,message:''};
    if(!actorIsUp(hero))return {ok:false,message:hero.name+' is down.'};
    const slot=lane(entry),before=structuredClone(budget),log=battle.log.at(-1);
    // Its wait is over, so this creature has the use of it again.
    if(slot==='action'&&!(swing(entry)&&budget.action==='attack'&&inTurn(hero,budget,()=>attacksLeft(battle,hero))>0))
      Object.assign(budget,{action:null,attacksMade:0,martialAttack:false,lightStrike:null,polearmStrike:null,kiAction:false,beastMultiattack:false,astralOnly:true,actionSurged:false,cast:null});
    if(slot==='bonus')Object.assign(budget,{bonusUsed:false,bonusAttack:null,cast:null});
    const wasDash=budget.dash,wasDodge=hero.dodging,swings=budget.attacksMade;
    let loose;
    try{
      if(entry.mode==='summon')summonStrike(entry,aim);
      else loose=inTurn(hero,budget,()=>perform(entry,aim));
    } catch(error){
      Object.assign(budget,before);
      return {ok:false,message:error.message};
    }
    // A swing or a shot is spent the moment it is loosed, whatever it goes on to hit.
    if(loose&&slot==='action'){budget.action??=swing(entry)?'attack':'cast';if(swing(entry)&&budget.attacksMade===swings)budget.attacksMade++;}
    if(loose&&slot==='bonus')budget.bonusUsed=true;
    const now=state.time;
    if(swing(entry)){totals.action=ROUND/Math.max(1,swingsOf(hero));ready.action=now+totals.action;}
    else if(slot==='action'&&budget.action){totals.action=ROUND;ready.action=now+ROUND;}
    else if(slot==='bonus'){totals.bonus=ROUND;ready.bonus=now+ROUND;}
    else if(slot==='flurry')ready.flurry=now+.3;
    else ready.free=now+.3;
    // Action Surge hands the action straight back.
    if(entry.actionId==='action-surge')ready.action=now;
    if(entry.mode==='spell'&&entry.data.level)ready.spells.set(entry.id,{until:now+spellCooldown(entry.data.level),total:spellCooldown(entry.data.level)});
    if(budget.dash>wasDash){state.dashUntil=now+ROUND;budget.dash=0;}
    if(hero.dodging&&!wasDodge)state.dodgeUntil=now+ROUND;
    for(const foe of foes())if(foe.hp<foe.maxHp)wake(foe);
    bar=null;settle();
    const message=battle.log.at(-1);
    return {ok:true,message:message===log?'':message};
  }

  /** Swings and bursts since the last call, for drawing. */
  const drawn=()=>marks.splice(0);

  /** What has happened since the last call, for sounds and effects. */
  function events(){
    const fresh=(battle.actionEvents??[]).filter(event=>!eventCursor.has(event.id));
    if(fresh.length)eventCursor=new Set(battle.actionEvents.map(event=>event.id));
    return fresh;
  }

  sync();openDoors();explore();
  return {
    state,hero,battle,map,positions,seen,shots,
    update,use,actions,current,cooldown,events,drawn,slotFor,spellPayments,
    foes:standing,
    awake:id=>Boolean(minds.get(id)?.awake),
    windup:id=>{const mind=minds.get(id);return mind?.windup?Math.max(0,mind.windup-state.time):0;},
    visible:actor=>actor===hero||actor.side==='party'||span(actor,hero)<=SIGHT&&sees(hero,actor),
    /** Put a creature down somewhere else, for tests and for setting a scene. */
    place(id,x,y){const actor=creature(id);actor.x=x;actor.y=y;positions.set(id,{x,y});exploredFrom='';fieldKey='';},
  };
}
