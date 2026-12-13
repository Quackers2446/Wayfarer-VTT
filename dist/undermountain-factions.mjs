import {registerAdventureHandler,writeSceneFlag} from './adventure-triggers.mjs';
import {matchesDungeonDoor} from './adventure-library/wdmm/level-1-doors.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {actorIsUp,canSee,canStand,condition,distanceFt,incapacitated,joinInitiative,log,occupies,placeToken,
  removeCondition} from './combat.mjs';
import {cellCenter,regionAt,regionCells} from './encounters.mjs';
import {doorDistanceFt} from './map-walls.mjs';
import {actorPartyId} from './parties.mjs';
import {scopedRollRandom} from './inspiration-roll.mjs';
import {engageEnemy} from './exploration.mjs';
import {revealDungeonLoot} from './undermountain-puzzles.mjs';

const watchOrigins=['08c','08e','090','0a5','0a9','0d1','0d2','0d4'];
const guildAlarm='wdmm_worgs_eye_alerted';
const guildBreach='wdmm_guild_breach';
const grickAlarm='wdmm_grick_snack_alerted';
const elementalAlert='wdmm_elemental_alerted';
const at=(x,y)=>({x,y});
const onFloor=(actor,map)=>(actor.sceneKey ?? map.key)===map.key;
const live=(entry,map)=>onFloor(entry,map) && actorIsUp(entry) && !entry.surrendered;
const present=(entry,map)=>live(entry,map) && occupies(entry) && !entry.escaped;
const area=(map,entry)=>regionAt(map,...cellCenter(map,entry))?.id;
const hostileGuild=(entry,map)=>live(entry,map) && entry.side==='hostile' && (watchOrigins.includes(entry.origin) || entry.wdmmSentry);
const byName=(battle,name)=>battle.actors.find(entry=>entry.name===name);
const leader=(entry)=>entry?.name==='Uktarl Krannoc' || entry?.name==='Harria Valashtar';
const openRefuge=(battle,map,id)=>setAuthoredPropState(battle,map,id,'open');

function report(battle,status) {
  log(battle,status);
  return {kind:'undermountain',status};
}

function rooms(battle,map,candidates,destination,anchor) {
  const regions=map.regions.filter(region=>region.id===destination);
  const cells=regions.flatMap(region=>regionCells(map,region)).sort((a,b)=>distanceFt(a,anchor)-distanceFt(b,anchor));
  let count=0;
  for (const actor of candidates) {
    const landing=cells.find(cell=>canStand(battle,actor,cell.x,cell.y,map));
    if (!landing) continue;
    placeToken(battle,actor,landing.x,landing.y,map);
    actor.escaped=false;
    count++;
  }
  return count;
}

function beginRetreat(battle,actor,target,destination,anchor) {
  if (actor.wdmmRetreat || actor.wdmmRetreated || !occupies(actor) || !actorIsUp(actor)) return;
  actor.wdmmRetreat={destination,anchor};
  actor.fleeExit=target;
  actor.fleeing=true;
  log(battle,actor.name+' breaks off and looks for an escape.');
}

function retreat(battle,map,{actor,random}) {
  if (!actor.wdmmRetreat) return;
  const {destination,anchor}=actor.wdmmRetreat;
  if (destination==='053') {
    openRefuge(battle,map,actor.name==='Harria Valashtar' ? 'refuge-north' : 'refuge-middle');
    writeSceneFlag(battle,map,'wdmm_refuge_stand',true);
  }
  if (destination==='0a7') writeSceneFlag(battle,map,grickAlarm,true,{actor,random});
  actor.escaped=true;
  actor.fleeing=false;
  delete actor.fleeExit;
  delete actor.fleeFromRegion;
  delete actor.wdmmRetreat;
  actor.wdmmRetreated={destination,anchor};
  log(battle,actor.name+' retreats out of sight.');
  return true;
}

function deployRetreats(battle,map,entrant) {
  const arrivals=battle.actors.filter(entry=>live(entry,map) && entry.escaped && entry.wdmmRetreated &&
    (!entrant || entry.wdmmRetreated.destination===area(map,entrant)));
  for (const entry of arrivals) {
    const {destination,anchor}=entry.wdmmRetreated;
    rooms(battle,map,[entry],destination,anchor);
  }
}

function ready(battle,map) {
  battle.regionCeilings={...{'057':70,'069':20,'06f':30,'07d':60,'092':20,'0c2':20,'0ce':30,'0d9':30},
    ...battle.regionCeilings};
  if (battle.round) return;
  deployRetreats(battle,map);
  rosterLoot(battle,map);
  for (const entry of battle.actors.filter(entry=>entry.wdmmSentry && entry.escaped && live(entry,map) && !entry.wdmmRetreated)) {
    if (rooms(battle,map,[entry],'08e',at(46,122))) entry.wdmmRejoinedPost=true;
  }
}

function rosterLoot(battle,map) {
  // The room chapter places this purse on each bandit, so it follows the
  // original actor when a watch moves rooms or when the save is reopened.
  if (battle.flags?.wdmm_carried_loot) return;
  const carriers=battle.actors.filter(entry=>onFloor(entry,map) &&
    (entry.origin==='04f' && entry.statName==='Bandit' ||
      entry.origin==='05d' && ['Bandit','Doppelganger'].includes(entry.statName) ||
      entry.origin==='0bf' && entry.name==='Kelim the Weasel'));
  if (!carriers.length) return;
  for (const entry of carriers) {
    entry.loot ??= [];
    if (entry.lootInitialized || entry.dead) continue;
    if (entry.name==='Kelim the Weasel') {
      entry.loot.push({name:'Pouch',reference:'phb|pouch',quantity:1},{name:'Explorer’s pack (mostly depleted)',quantity:1});
      entry.lootCurrency={pp:5,gp:24,sp:4};
    } else {
      entry.loot.push({name:'Pouch',reference:'phb|pouch',quantity:1});
      // Derive the purse once from the stable roster ID.
      const roll=1+[...entry.id].reduce((sum,char)=>sum+char.charCodeAt(0),0)%6;
      entry.lootCurrency={...entry.lootCurrency,gp:entry.lootCurrency?.gp ?? roll};
      if (entry.statName==='Doppelganger') entry.loot.push({name:'Tiger eye gemstone',quantity:1,valueCp:1000});
    }
    entry.lootInitialized=true;
  }
  writeSceneFlag(battle,map,'wdmm_carried_loot',true);
}

const factionActions=(battle,map,actor)=>{
  if (battle.round || actor?.side!=='party' || !present(actor,map) || incapacitated(actor)) return [];
  const near=(entry,feet)=>entry && present(entry,map) && distanceFt(actor,entry)<=feet && canSee(battle,actor,entry,map);
  const out=[];
  const harria=byName(battle,'Harria Valashtar'), uktarl=byName(battle,'Uktarl Krannoc');
  if (near(harria,10) && !condition(harria,'Asleep') && !battle.flags?.[actorPartyId(actor)+':wdmm_harria_revealed']) {
    out.push({id:'wdmm:harria-rivalry',label:'Ask Harria about Uktarl'});
  }
  if (near(uktarl,10) && !battle.flags?.wdmm_uktarl_guild_tip && battle.flags?.[actorPartyId(actor)+':wdmm_undertakers_toll_broken']) {
    out.push({id:'wdmm:uktarl-guild-tip',label:'Ask Uktarl about the goblins'});
  }
  const speaker=battle.actors.find(entry=>hostileGuild(entry,map) && entry.statName==='Bugbear' && near(entry,20));
  const golem=battle.actors.find(entry=>entry.origin==='05a' && entry.statName==='Flesh Golem' && live(entry,map));
  const party=actorPartyId(actor);
  if (speaker && golem && !battle.flags?.[party+':wdmm_guild_offer']) {
    out.push({id:'wdmm:guild-offer',label:'Hear the bugbear’s offer'});
    if (battle.flags?.[party+':wdmm_guild_parley']) out.push({id:'wdmm:guild-refuse',label:'Refuse the bugbear’s offer'});
  }
  const goblin=battle.actors.find(entry=>hostileGuild(entry,map) && entry.statName==='Goblin' && near(entry,15));
  if (goblin && !golem && battle.flags?.[party+':wdmm_guild_offer'] &&
      !battle.flags?.[party+':wdmm_goblin_passage'] && !battle.actors.some(entry=>hostileGuild(entry,map) &&
        ['Bugbear','Intellect Devourer'].includes(entry.statName) && !entry.escaped)) {
    out.push({id:'wdmm:goblin-truce',label:'Ask the goblins to honor the bargain'});
  }
  const kelim=byName(battle,'Kelim the Weasel');
  if (near(kelim,5) && !battle.flags?.wdmm_kelim_reward &&
      !battle.actors.some(entry=>entry.origin==='0bf' && entry.statName==='Grick' && present(entry,map))) {
    out.push({id:'wdmm:kelim-reward',label:'Tell Kelim the path is clear'});
  }
  return out;
};

function use(battle,map,{actor,action,random=scopedRollRandom()}) {
  if (!factionActions(battle,map,actor).some(choice=>choice.id===action)) return;
  const partyId=actorPartyId(actor);
  switch (action) {
    case 'wdmm:harria-rivalry':
      writeSceneFlag(battle,map,'wdmm_harria_revealed',true,{partyId,actor});
      return report(battle,'Harria leaves her weapon down. She suspects Uktarl wants the golem gone so he can take the gang for himself.');
    case 'wdmm:uktarl-guild-tip':
      writeSceneFlag(battle,map,'wdmm_uktarl_guild_tip',true);
      return report(battle,'Uktarl points you south, toward Xanathar’s goblins. He claims they have deeper pockets than his people.');
    case 'wdmm:guild-refuse': {
      const speaker=battle.actors.find(entry=>hostileGuild(entry,map) && entry.statName==='Bugbear' &&
        present(entry,map) && distanceFt(entry,actor)<=20 && canSee(battle,actor,entry,map));
      writeSceneFlag(battle,map,guildBreach,true,{partyId,actor});
      if (speaker) engageEnemy(battle,map,actor,speaker,false,random,{surprise:false});
      return report(battle,'The bugbear bares its teeth and calls for its guards.');
    }
    case 'wdmm:guild-offer':
      writeSceneFlag(battle,map,'wdmm_guild_offer',true,{partyId,actor});
      return report(battle,'The bugbear offers safe passage if you destroy Harria’s flesh golem. A goblin behind him looks relieved.');
    case 'wdmm:goblin-truce':
      writeSceneFlag(battle,map,'wdmm_goblin_passage',true,{partyId,actor});
      return report(battle,'The goblins agree to honor the bargain. With their overseers gone, they would rather let you pass.');
    case 'wdmm:kelim-reward': {
      const kelim=byName(battle,'Kelim the Weasel');
      writeSceneFlag(battle,map,'wdmm_kelim_reward',true);
      revealDungeonLoot(battle,'kelim-spellbook','0bf',at(kelim.x,kelim.y),'Kelim’s stolen spellbook',
        'Kelim parts with the stolen spellbook. It holds Blight, Burning Hands, Comprehend Languages, Darkvision, Dispel Magic, False Life, Feign Death, Gust of Wind, Invisibility, Lightning Bolt, and Sleep.',
        [{name:'Kelim’s spellbook',quantity:1}]);
      return report(battle,'Kelim thanks you for clearing the way and hands over the spellbook.');
    }
  }
}

function step(battle,map,{actor,random=scopedRollRandom()}) {
  if (actor?.side!=='party' || !present(actor,map) || incapacitated(actor)) return;
  const room=area(map,actor);
  if (!battle.round) deployRetreats(battle,map,actor);
  if (!battle.round && ['08c','08e','090'].includes(room) && battle.flags?.[guildAlarm]) ready(battle,map);
  if (room==='076' && battle.flags?.wdmm_manticores_defeated && !battle.flags.wdmm_manticore_eye) {
    const deadInside=battle.flags.wdmm_manticore_eye_wait;
    if (deadInside) {
      writeSceneFlag(battle,map,'wdmm_manticore_eye',true);
      return report(battle,'A floating eye waits above the empty nests. After watching you, it fades into the dark.');
    }
  } else if (battle.flags?.wdmm_manticores_defeated && !battle.flags.wdmm_manticore_eye_wait) {
    writeSceneFlag(battle,map,'wdmm_manticore_eye_wait',true);
  }
  if (room==='053' && battle.flags?.wdmm_refuge_stand && !battle.flags.wdmm_refuge_reproach) {
    if (battle.actors.filter(entry=>leader(entry) && present(entry,map) && area(map,entry)==='053').length===2) {
      writeSceneFlag(battle,map,'wdmm_refuge_reproach',true);
      log(battle,'Uktarl and Harria blame one another as they ready themselves for a final stand.');
    }
  }
  const party=actorPartyId(actor);
  const enemy=battle.actors.find(entry=>hostileGuild(entry,map) && ['Bugbear','Goblin'].includes(entry.statName) &&
    entry.origin===room && present(entry,map) && !condition(entry,'Asleep') && distanceFt(actor,entry)<=20 &&
    canSee(battle,actor,entry,map) && canSee(battle,entry,actor,map));
  const activeGolem=battle.actors.some(entry=>entry.origin==='05a' && entry.statName==='Flesh Golem' && live(entry,map));
  if (!battle.round && enemy?.statName==='Bugbear' && activeGolem && !condition(actor,'Hidden') &&
      !condition(actor,'Invisible') && !battle.flags?.[party+':wdmm_guild_parley'] && !battle.flags?.[party+':wdmm_guild_breach']) {
    writeSceneFlag(battle,map,'wdmm_guild_parley',true,{partyId:party,actor});
    return report(battle,'The bugbear holds up a hand. It has a proposal.');
  }
  if (!battle.round && enemy && !battle.flags?.[party+':wdmm_goblin_passage'] &&
      (battle.flags?.[party+':wdmm_guild_offer'] || battle.flags?.[party+':wdmm_guild_breach'])) {
    if (activeGolem && !battle.flags?.[party+':wdmm_guild_breach']) return;
    if (enemy.statName==='Bugbear') {
      writeSceneFlag(battle,map,guildBreach,true,{partyId:party,actor});
      if (engageEnemy(battle,map,actor,enemy,false,random,{surprise:false})) {
        return report(battle,'The bugbear draws its weapon. The promise of safe passage was a ruse.');
      }
    }
  }
}

function damaged(battle,map,{target}) {
  if (target?.name==='Uktarl Krannoc' && area(map,target)!=='053') {
    beginRetreat(battle,target,at(67,98),'053',at(69,74));
  }
  if (target?.name==='Harria Valashtar' && target.hp<=target.maxHp/2 && area(map,target)!=='053') {
    beginRetreat(battle,target,at(44,65),'053',at(69,70));
  }
  if (target?.origin==='05d' && target.hp<=target.maxHp/2) {
    beginRetreat(battle,target,at(41,52),'049',at(67,87));
  }
}

function defeated(battle,map,{actor,target,random}) {
  if (target?.origin==='04c' && !leader(target)) {
    const uktarl=byName(battle,'Uktarl Krannoc');
    if (uktarl && present(uktarl,map) && distanceFt(uktarl,target)<=30 && canSee(battle,uktarl,target,map)) {
      beginRetreat(battle,uktarl,at(67,98),'053',at(69,74));
    }
  }
  if (target?.origin==='08e' && target.statName==='Bugbear' &&
      !battle.actors.some(entry=>entry.origin==='08e' && entry.statName==='Bugbear' && live(entry,map))) {
    for (const goblin of battle.actors.filter(entry=>['08c','090'].includes(entry.origin) && present(entry,map))) {
      const sleep=condition(goblin,'Asleep');
      if (sleep?.startingSleep) removeCondition(goblin,sleep);
      beginRetreat(battle,goblin,at(36,145),'0a7',at(96,138));
      if (battle.round && actorIsUp(actor) && distanceFt(actor,goblin)<=60) joinInitiative(battle,goblin,random);
    }
  }
  if (target?.origin==='076' && target.statName==='Manticore' &&
      !battle.actors.some(entry=>entry.origin==='076' && entry.statName==='Manticore' && live(entry,map))) {
    writeSceneFlag(battle,map,'wdmm_manticores_defeated',true);
  }
}

function combatStart(battle,map,{random}) {
  const participants=battle.actors.filter(entry=>battle.order.includes(entry.id));
  const guard=participants.find(entry=>entry.origin==='0a5' && present(entry,map) && !entry.wdmmRetreated);
  if (guard) {
    for (const bugbear of participants.filter(entry=>entry.origin==='0a5' && present(entry,map))) {
      beginRetreat(battle,bugbear,at(106,139),'0a7',at(98,138));
    }
  }
  if (participants.some(entry=>entry.origin==='057' || entry.side==='party' && area(map,entry)==='057')) {
    const harria=byName(battle,'Harria Valashtar');
    const sleep=condition(harria,'Asleep');
    if (sleep?.startingSleep) removeCondition(harria,sleep);
  }
  for (const partyId of new Set(participants.filter(entry=>entry.side==='party').map(actorPartyId))) {
    if (participants.some(entry=>hostileGuild(entry,map)) &&
        (battle.flags?.[partyId+':wdmm_goblin_passage'] || battle.flags?.[partyId+':wdmm_guild_parley'])) {
      writeSceneFlag(battle,map,guildBreach,true,{partyId});
    }
  }
}

function combatEnd(battle,map) {
  deployRetreats(battle,map);
  if (battle.flags?.[grickAlarm]) {
    const troops=battle.actors.filter(entry=>entry.origin==='0a9' && present(entry,map) && area(map,entry)==='0a9');
    rooms(battle,map,troops,'0a7',at(98,138));
  }
}

function doorOpened(battle,map,{actor,door,random=scopedRollRandom()}) {
  if (!actor || doorDistanceFt(actor,door)>10) return;
  if (door.id!=='adventure:elemental-secret' &&
      !['wdmm-elemental-west','wdmm-elemental-east'].some(id=>matchesDungeonDoor(door,id))) return;
  const elemental=battle.actors.find(entry=>entry.origin==='0b1' && entry.statName==='Air Elemental' && present(entry,map));
  if (!elemental) return;
  if (!battle.flags?.[elementalAlert]) {
    writeSceneFlag(battle,map,elementalAlert,true);
    log(battle,'A howl in the zigzag hall cuts short. Something rushes toward the open door.');
  }
  if (battle.round) joinInitiative(battle,elemental,random);
  else engageEnemy(battle,map,actor,elemental,false,random,{surprise:false});
}

registerAdventureHandler('undermountain-factions',{ready,step,actions:(battle,map,{actor})=>factionActions(battle,map,actor),
  use,damaged,defeated,doorOpened,combatStart,retreat,combatEnd});
