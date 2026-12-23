import {sceneLightReader} from './adventure-lighting.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {registerAdventureHandler,writeSceneFlag} from './adventure-triggers.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {actorIsUp,addCondition,canStand,condition,d20,distanceFt,incapacitated,joinInitiative,lineClear,log,occupies,placeToken,
  armorClass,recordDamage,removeCondition,rollDice,saveDamageOutcome,savingThrow} from './combat.mjs';
import {UNDERTAKERS_ALARM,UNDERTAKERS_WARNED} from './adventure-library/wdmm/dungeon-level.mjs';
import {parleyGraphs,parleyPassage} from './adventure-parley-data.mjs';
import {revealBasiliskGlobe} from './adventure-library/wdmm/level-1-defaults.mjs';
import {cellCenter,regionAt,regionCells} from './encounters.mjs';
import {engageEnemy} from './exploration.mjs';
import {scopedRollRandom} from './inspiration-roll.mjs';
import {actorPartyId} from './parties.mjs';
import {beginParley,nearbyParleys,sceneParley} from './parley-engine.mjs';
import {bestiaryTokenPath} from './rules-library.mjs';
import {markerFromFeature,normalizeFeature} from './room-features.mjs';
import {passivePerception} from './surprise.mjs';
import {skillModifier} from './world-interactions.mjs';

const watchPostAlert='wdmm_worgs_eye_alerted';
const muster='wdmm_undertakers_mustered';
const bigEarsAlert='wdmm_big_ears_alerted';
const onFloor=(actor,map)=>(actor.sceneKey ?? map.key)===map.key;
const available=(actor,map)=>onFloor(actor,map) && actorIsUp(actor) && !actor.surrendered && !actor.escaped;
const regionOf=(map,cell)=>regionAt(map,...cellCenter(map,cell))?.id;
const at=(x,y)=>({x,y});
const awake=(actor)=>actorIsUp(actor) && occupies(actor) && !incapacitated(actor);
const coffin=at(74,81);
const throne=at(51,66);
const cryptLootId='wdmm:055:holy-water';

const interactions=[
  ['stone-box','06f',at(79,45),'Pry the box from the statue','The stone guardian comes to life.',20],
  ['basilisk-corpse','07b',at(96,75),'Pry open the basilisk’s claw','Centipedes spill out of the basilisk’s corpse.'],
  ['glossy-statue','07d',at(101,92),'Touch the glossy statue','Black ooze sloughs off the statue and attacks.'],
  ['kelim-closet','0bf',at(135,141),'Call through the closet door','Kelim the Weasel cautiously steps out of the closet.'],
  ['map-room-pit','0c5',at(89,168),'Help the stranger out of the pit','Halleth Garke climbs out of the pit and asks after his former companions.'],
  ['golden-spear','0d7',at(111,179),'Touch the golden spear','The stone figure lunges forward.'],
];

function cellsIn(map,area,anchor) {
  const cells=map.regions.filter(region=>region.id===area).flatMap(region=>regionCells(map,region));
  if (!anchor) return cells;
  return cells.sort((a,b)=>distanceFt(a,anchor)-distanceFt(b,anchor));
}

function waitingFor(battle,map,encounter) {
  return battle.actors.filter(actor=>actor.wdmmEncounter===encounter && available(actor,map) && actor.x==null);
}

function placeGroup(battle,map,actors,area,anchors=[]) {
  const cells=cellsIn(map,area,anchors[0]);
  const placed=[];
  for (const [index,actor] of actors.entries()) {
    const first=anchors[index];
    const cell=[...(first ? [first] : []),...cells].find(({x,y})=>canStand(battle,actor,x,y,map));
    if (!cell) continue;
    placeToken(battle,actor,cell.x,cell.y,map);
    placed.push(actor);
  }
  return placed;
}

function wake(actor) {
  const sleep=condition(actor,'Asleep');
  if (sleep?.startingSleep) removeCondition(actor,sleep);
}

function rallyUndertakers(battle,map) {
  if (battle.round || battle.flags?.[muster] || !battle.flags?.[UNDERTAKERS_WARNED] && !battle.flags?.[UNDERTAKERS_ALARM]) return;
  const guards=battle.actors.filter(actor=>available(actor,map) && occupies(actor) && actor.side==='hostile' &&
    (['04c','04f'].includes(actor.origin) || actor.origin==='wdmm-north-passage' && actor.name==='Well Lookout'));
  if (!guards.length) return;
  const toMove=guards.filter(guard=>regionOf(map,guard)!=='049');
  const moved=placeGroup(battle,map,toMove,'049',[at(67,89),at(66,89),at(68,89),at(67,88)]);
  for (const guard of guards) wake(guard);
  if (toMove.length===moved.length) writeSceneFlag(battle,map,muster,true);
}

function ready(battle,map) {
  rallyUndertakers(battle,map);
  if (battle.flags?.[watchPostAlert]) {
    for (const goblin of battle.actors.filter(actor=>actor.origin==='090' && available(actor,map))) wake(goblin);
  }
}

function startFight(battle,map,actor,creatures,random,options) {
  if (battle.round) {
    for (const enemy of creatures) joinInitiative(battle,enemy,random);
  } else if (creatures.length) {
    engageEnemy(battle,map,actor,creatures[0],false,random,options);
  }
}

function reveal(battle,map,actor,encounter,area,anchors,status,random,options) {
  const placed=placeGroup(battle,map,waitingFor(battle,map,encounter),area,anchors);
  if (!placed.length) return;
  options?.onPlaced?.(placed);
  log(battle,status);
  startFight(battle,map,actor,placed.filter(creature=>creature.side==='hostile'),random,options);
  return {kind:'undermountain',status};
}

function nearbyActions(battle,map,{actor}) {
  if (battle.round || actor?.side!=='party' || !awake(actor)) return [];
  const area=regionOf(map,actor);
  const actions=interactions.filter(([key,id,point])=>id===area && distanceFt(actor,point)<=10 && lineClear(battle,actor,point,map) &&
    waitingFor(battle,map,key).length).map(([key,,,label])=>({id:'wdmm:'+key,label}));
  if (area==='055' && distanceFt(actor,coffin)<=5 && lineClear(battle,actor,coffin,map) &&
      !(battle.features ?? []).some(feature=>feature.id===cryptLootId) &&
      !(battle.markers ?? []).some(marker=>marker.id===cryptLootId)) {
    actions.push({id:'wdmm:open-coffin',label:'Open the coffin'});
  }
  if (area==='057' && distanceFt(actor,throne)<=5 && lineClear(battle,actor,throne,map)) {
    actions.push({id:'wdmm:sit-throne',label:'Sit on the bone throne'},
      {id:'wdmm:lift-throne-seat',label:'Lift the throne’s seat'});
  }
  return actions;
}

function openCoffin(battle) {
  const status='You lift the lid and find a flask resting on a thin layer of grave dirt.';
  const feature=normalizeFeature({id:cryptLootId,regionId:'055',...coffin,kind:'treasure',state:'revealed',
    name:'Holy water',surfaceText:status,items:[{name:'Holy Water (Flask)',quantity:1,reference:'phb|holy water (flask)'}]});
  (battle.features ??= []).push(feature);
  (battle.markers ??= []).push(markerFromFeature(feature));
  log(battle,status);
  return {kind:'undermountain',status};
}

function springThrone(battle,map,actor,action,random) {
  const lifted=action==='wdmm:lift-throne-seat';
  return withActionEvent(battle,actor,{kind:'hazard',action:'Serpent armrests',target:actor.name},()=>{
    log(battle,'Both serpent armrests snap at '+actor.name+'.');
    let hits=0;
    for (let snake=0;snake<2 && !actor.dead;snake++) {
      const hit=d20(8,{random,label:'Serpent bite'});
      if (hit.kept===1 || hit.kept!==20 && hit.total<armorClass(actor,battle)) continue;
      hits++;
      const critical=hit.kept===20;
      const bite=rollDice('1d4+1',{random,doubleDice:critical,label:'Piercing damage'});
      recordDamage(battle,actor,bite.total,'piercing',bite.breakdown,critical,random,undefined,{map});
      if (actor.dead) break;
      const save=savingThrow(actor,'con',{battle,map,random,dc:13,damaging:true});
      const poison=rollDice('7d6',{random,label:'Poison damage'});
      const {scale,note}=saveDamageOutcome(actor,'con',save,true);
      recordDamage(battle,actor,Math.floor(poison.total*scale),'poison',[poison.breakdown,note].filter(Boolean).join(' · '),false,random,undefined,{map});
    }
    recordAction(battle,actor,{outcome:hits ? hits+' '+(hits===1 ? 'bite' : 'bites') : 'Both missed'});
    const status=lifted ? 'The snakes lunge, then go still. The compartment under the seat is empty.'
      : 'Both snakes snap at you and return to stone.';
    log(battle,status);
    return {kind:'undermountain',status};
  });
}

function use(battle,map,{actor,action,random=scopedRollRandom()}) {
  if (!nearbyActions(battle,map,{actor}).some(entry=>entry.id===action)) return;
  if (action==='wdmm:open-coffin') return openCoffin(battle);
  if (action==='wdmm:sit-throne' || action==='wdmm:lift-throne-seat') return springThrone(battle,map,actor,action,random);
  const [key,area,point,label,status,dc]=interactions.find(([id])=>'wdmm:'+id===action);
  const apply=()=>{
    const event=reveal(battle,map,actor,key,area,[point],status,random);
    if (event && key==='basilisk-corpse') revealBasiliskGlobe(battle);
    if (event && key==='map-room-pit') setAuthoredPropState(battle,map,'map-room-secret','closed');
    return event;
  };
  if (!dc) return apply();
  return withActionEvent(battle,actor,{kind:'check',action:label},()=>{
    const {total}=d20(skillModifier(actor,'athletics'),{actor,check:true,random,label:'Athletics'});
    recordAction(battle,actor,{outcome:total>=dc ? 'Success' : 'Failure',total,dc});
    if (total>=dc) return apply();
    const message='The statue’s grip holds.';
    log(battle,message);
    return {kind:'undermountain',status:message};
  });
}

function shriek(battle,map,actor) {
  const fungus=battle.actors.find(entry=>entry.origin==='0ce' && entry.statName==='Shrieker' && available(entry,map) && occupies(entry));
  if (!fungus || battle.flags?.[bigEarsAlert] || !lineClear(battle,actor,fungus,map) ||
    distanceFt(actor,fungus)>30 || distanceFt(actor,fungus)>5 && sceneLightReader(battle,map)(fungus)!=='bright') return;
  writeSceneFlag(battle,map,bigEarsAlert,true,{actor});
  const partyId=actorPartyId(actor);
  for (const guard of battle.actors.filter(entry=>['0d1','0d2','0d4'].includes(entry.origin) && available(entry,map))) {
    guard.awareness={...guard.awareness,[partyId]:{state:'alerted'}};
  }
  log(battle,'A piercing shriek rings out toward the watch post.');
}

function step(battle,map,{actor,random=scopedRollRandom()}) {
  if (actor?.side!=='party' || !awake(actor)) return;
  const area=regionOf(map,actor);
  if (area==='049' || area==='04b' || area==='04c' || area==='04f') rallyUndertakers(battle,map);
  const speaker=battle.controllers?.[actor.id] ?? 'local';
  if ((!battle.controllers || speaker!=='local') && !condition(actor,'Hidden') && !condition(actor,'Invisible') &&
      !sceneParley(battle,map,actorPartyId(actor)) && nearbyParleys(battle,map,actor).includes('undertakers')) {
    beginParley(battle,map,actor,'undertakers',speaker);
    return {kind:'undermountain',status:'Uktarl steps forward to demand a toll.'};
  }
  if (area==='0ce') shriek(battle,map,actor);
  if (['04f','090','0b9','0c2'].includes(area)) {
    for (const sleeper of battle.actors.filter(entry=>entry.origin===area && available(entry,map) && occupies(entry) &&
      condition(entry,'Asleep')?.startingSleep && lineClear(battle,actor,entry,map))) {
      const alerted=area==='090' && battle.flags?.[watchPostAlert];
      if (alerted || distanceFt(actor,sleeper)<10) wake(sleeper);
    }
  }
  if (area==='09e' && lineClear(battle,actor,at(41,182),map)) {
    return reveal(battle,map,actor,'clean-tunnel',area,[at(41,182)],'A gelatinous cube slides around the corner.',random,{
      surprise:false,onPlaced:()=>{
        if (!battle.round && passivePerception(actor)<15) addCondition(battle,actor,'Surprised',6);
      },
    });
  }
  if (area==='087' && actor.x===33 && (actor.creatureType ?? 'humanoid')==='humanoid') {
    return reveal(battle,map,actor,'mirror-shadows',area,[at(33,115),at(33,118)],'Two reflections step out of the mirrors.',random,{
      onPlaced:shades=>{
        for (const shade of shades) {
          shade.name=actor.name+'’s reflection';
          shade.summoner=actor.id;
          shade.summonExpires=(battle.elapsed ?? 0)+60;
        }
      },
    });
  }
  if (area==='0d9' && waitingFor(battle,map,'ceiling-stirges').length) {
    const light=sceneLightReader(battle,map)(at(126,192));
    if (battle.round && battle.order.includes(actor.id) || light==='bright') return reveal(battle,map,actor,'ceiling-stirges',area,[at(126,192)],
      'A swarm of stirges drops from the crack in the ceiling.',random);
  }
}

function combatStart(battle,map,{random}) {
  const participants=battle.actors.filter(actor=>onFloor(actor,map) && battle.order.includes(actor.id));
  const tollFought=participants.some(guard=>guard.side==='hostile' &&
    (parleyGraphs.undertakers.guardOrigins.includes(guard.origin) || guard.name==='Harria Valashtar'));
  for (const partyId of new Set(participants.map(actorPartyId).filter(Boolean))) {
    if (tollFought) writeSceneFlag(battle,map,parleyGraphs.undertakers.foughtFlag,true,{partyId});
    if (participants.some(guard=>(parleyGraphs.undertakers.guardOrigins.includes(guard.origin) || guard.name==='Harria Valashtar') &&
      parleyPassage(battle,map,partyId,guard))) {
      writeSceneFlag(battle,map,parleyGraphs.undertakers.breachFlag,true,{partyId});
    }
  }
  const intruder=battle.actors.find(actor=>actor.side==='party' && awake(actor) && onFloor(actor,map) &&
    battle.order.includes(actor.id) && regionOf(map,actor)==='0d9');
  if (intruder) reveal(battle,map,intruder,'ceiling-stirges','0d9',[at(126,192)],'A swarm of stirges drops from the crack in the ceiling.',random);
  for (const actor of battle.actors) {
    if (!onFloor(actor,map) || !battle.order.includes(actor.id)) continue;
    if (['04f','090','0b9'].includes(actor.origin)) wake(actor);
    if (actor.disguised && actor.statName==='Wererat' && ['0b2','0b9'].includes(actor.origin)) {
      actor.name=actor.origin==='0b2' ? 'Sylvia Featherstone' : 'Flyndol Greeth';
      actor.creatureSize='M';
      actor.tokenArt=bestiaryTokenPath({name:'Wererat',source:'MM'});
      delete actor.disguised;
      log(battle,'A rat twists into a humanoid shape.');
    }
  }
}

function defeated(battle,map,{target,random}) {
  if (target?.statName!=='Bugbear' || !onFloor(target,map)) return;
  if (target.origin==='08e') {
    const pending=waitingFor(battle,map,'watch-post-devourers')[0];
    if (!pending) return;
    const placed=placeGroup(battle,map,[pending],target.origin,[at(target.x,target.y)]);
    if (!placed.length) return;
    if (battle.round) joinInitiative(battle,pending,random);
    log(battle,'An intellect devourer slips out of the fallen bugbear.');
  } else if (target.origin==='0d1' && target===battle.actors.find(actor=>actor.origin==='0d1' && actor.statName==='Bugbear')) {
    const escaped=waitingFor(battle,map,'big-ears-devourer')[0];
    if (escaped) {
      escaped.escaped=true;
      log(battle,'A small, brain-like creature vanishes as the bugbear falls.');
    }
  }
}

registerAdventureHandler('undermountain-floor-one',{ready,step,actions:nearbyActions,use,combatStart,defeated});
