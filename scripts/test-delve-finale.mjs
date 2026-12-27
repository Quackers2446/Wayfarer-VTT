// The end of a delve: who waits at the bottom, what the run pays, what the tavern remembers, and boons.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {applyDamage,armorClass,canStand,makeActor,newBattle,placeToken,speedOf,startInitiative} from '../dist/combat.mjs';
import {resolveHazardTelegraphs} from '../dist/enemy-ai-roles.mjs';
import {DESTINATIONS,deeperDelveMap,delveMap,seedDelve,setDelveReady,delveCheck} from '../dist/delve.mjs';
import {delveOutcome,delvePaid,delveResult,finishDelve,recordDelveStart,saveDelveResult} from '../dist/delve-result.mjs';
import {advanceFinale,bossView,runBossMoves} from '../dist/delve-finale.mjs';
import {CROWN_NEEDS,bossesOf,finaleTier} from '../dist/delve-finale-data.mjs';
import {boonOffers,boonPending,endBoons,takeBoon,BOONS} from '../dist/delve-boons.mjs';
import {choosePrize,clearsOf,delveUnlocked,pendingPrizes,prizeOptions,recordDelve,trophiesOf,trophyHeads} from '../dist/delve-records.mjs';
import {summaryModel,summaryMarkup,xpBar} from '../dist/delve-summary.mjs';
import {tavernConversation} from '../dist/tavern-life.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));
const PARTY='party-1';
const hero=(name,level=3,extra={})=>makeActor({id:name,name,side:'party',level,hp:8*level,maxHp:8*level,ac:15,x:1,y:1,...extra});
const plan=(theme,seed=4242,boss)=>({id:'aaaaaaaa-1111-2222-3333-444444444444',seed,step:0,theme,boss});

async function floorsOfRun(theme,level,size,seed,boss){
  const levels=Array(size).fill(level),maps=[delveMap({plan:plan(theme,seed,boss),levels})];
  while((maps.at(-1).delveDepth??1)<maps.at(-1).delveFloors){
    const last=maps.at(-1);
    maps.push(delveMap({plan:plan(theme,seed,boss),levels,depth:last.delveDepth+1,faced:last.delveFaced}));
  }
  return maps;
}
const leader=map=>map.pixel.foes.find(foe=>foe.leader);

// Every three-floor delve ends on one of its own named bosses, and no lord is met twice on the way.
for(const theme of ['keep','underdark','forge','hold','crown'])for(const boss of bossesOf(theme))for(const level of [1,3,6,11])for(let seed=1;seed<=10;seed++){
  const maps=await floorsOfRun(theme,level,4,seed*7919,boss.id);
  assert.equal(maps.length,3);
  const names=maps.map(map=>leader(map).nickname);
  assert.equal(new Set(names).size,3,theme+' '+level+' '+seed+': '+names);
  const bottom=maps[2];
  assert.equal(bottom.pixel.finale,true);
  assert.equal(leader(bottom).name,finaleTier(theme,level,boss.id).name,boss.boss+' at level '+level);
  assert.equal(leader(bottom).nickname,boss.boss);
  for(const map of maps.slice(0,2))assert.ok(!bossesOf(theme).some(other=>other.boss===leader(map).nickname),'saved for the bottom');
}

/** A boss fight set out and started, with four heroes standing a few squares off the lord. */
async function bossFight(theme,boss,level,size=4){
  const maps=await floorsOfRun(theme,level,size,31337,boss),map=maps.at(-1),battle=newBattle();
  battle.actors.push(...['Aria','Brom','Cyn','Dee'].slice(0,size).map(name=>hero(name,level)));
  await seedDelve(map,battle,monsters);
  const lord=battle.actors.find(actor=>actor.delveFinale),party=battle.actors.filter(actor=>actor.side==='party');
  let placed=0;
  for(let reach=1;reach<6&&placed<size;reach++)for(let dy=-reach;dy<=reach;dy++)for(let dx=-reach;dx<=reach;dx++){
    const next=party[placed],x=lord.x+dx,y=lord.y+dy;
    if(next&&Math.max(Math.abs(dx),Math.abs(dy))===reach&&map.pixel.area[y]?.[x]===map.pixel.area[lord.y][lord.x]&&canStand(battle,next,x,y,map)){
      placeToken(battle,next,x,y,map);placed++;
    }
  }
  startInitiative(battle,()=>.5,new Set(battle.actors.filter(actor=>actor.side==='party'||actor.origin===lord.origin).map(actor=>actor.id)),map);
  return {map,battle,lord,party};
}
const nextRound=battle=>{battle.round++;battle.turn=0;};

// Down to the last floor: the boss is fitted, help waits, and arrives once when the boss is half down.
for(const theme of ['keep','underdark','forge','frost','hold','crown'])for(const {id} of bossesOf(theme).length?bossesOf(theme):[{}])for(const level of [1,4,9]){
  const maps=await floorsOfRun(theme,level,4,31337,id),map=maps.at(-1);
  const battle=newBattle();
  battle.actors.push(...['Aria','Brom','Cyn','Dee'].map(name=>hero(name,level)));
  await seedDelve(map,battle,monsters);
  const boss=battle.actors.find(actor=>actor.delveFinale);
  assert.ok(boss,theme+' has a boss on the floor');
  assert.equal(boss.delveLord,true);
  const pool=battle.delveFinale?.pool.length;
  assert.equal(pool,level<=2?1:2,theme+' holds help back');
  assert.ok(!battle.actors.some(actor=>actor.id.includes(':rally-')),'the help is not on the board yet');
  assert.equal(advanceFinale(battle,map),false,'nothing happens out of a fight');
  startInitiative(battle);
  if(!battle.order.includes(boss.id)){battle.order.push(boss.id);}
  assert.equal(bossView(battle,map).finale,true);
  assert.equal(advanceFinale(battle,map),false,'nor while the boss is fresh');
  boss.hp=Math.floor(boss.maxHp/2);
  assert.equal(advanceFinale(battle,map,()=>.5),true);
  const help=battle.actors.filter(actor=>actor.id.includes(':rally-'));
  assert.ok(help.length>=1,theme+' help arrives');
  for(const actor of help)assert.ok(battle.order.includes(actor.id),'and joins the fight');
  assert.equal(advanceFinale(battle,map),false,'only once');
  assert.equal(bossView(battle,map).rallied,true);
}

// Each boss's own trick, at every level it is met.
for(const theme of ['keep','underdark','forge','hold','crown'])for(const boss of bossesOf(theme))for(const level of [1,5,9]){
  const {map,battle,lord}=await bossFight(theme,boss.id,level),move=boss.move,note=boss.boss+' at level '+level;
  const anchors=battle.actors.filter(actor=>actor.delveAnchor);
  assert.equal(anchors.length,move.anchor?2:0,note);
  assert.ok(bossView(battle,map).hint,note+' says what to do');
  if(move.anchor){
    for(const anchor of anchors){
      assert.equal(anchor.delveAnchor,move.anchor);
      assert.equal(map.pixel.area[anchor.y][anchor.x],map.pixel.area[lord.y][lord.x],note+': in the lord’s room');
    }
  }
  lord.hp=lord.maxHp-20>0?lord.maxHp-20:1;
  const hurt=lord.hp;
  assert.equal(runBossMoves(battle,map,()=>.5),true);
  assert.equal(runBossMoves(battle,map,()=>.5),false,'once a round');
  if(['marks','lines','burrow'].includes(move.kind)){
    const marked=battle.hazardTelegraphs;
    assert.ok(marked.length&&marked.every(entry=>entry.name===move.name&&entry.cells.length&&entry.resolveRound===2),note+' marks the floor');
    // Stand still and it lands.
    const before=battle.actors.filter(actor=>actor.side==='party').reduce((sum,actor)=>sum+actor.hp,0);
    if(move.kind!=='lines'){
      nextRound(battle);
      resolveHazardTelegraphs(battle,map,()=>0,{round:battle.round,turn:battle.turn});
      assert.ok(battle.actors.filter(actor=>actor.side==='party').reduce((sum,actor)=>sum+actor.hp,0)<before,note+' hurts whoever stays');
    }
    if(move.kind==='burrow'){
      runBossMoves(battle,map,()=>.5);
      assert.ok(!battle.delveFinale.dive,note+' comes up');
      assert.ok(battle.log.some(entry=>/bursts out of the floor/.test(entry)||/bursts out of the floor/.test(entry.text??'')),note);
    }
  }
  if(move.kind==='heal'){
    nextRound(battle);
    runBossMoves(battle,map);
    assert.ok(lord.hp>hurt,note+' drinks');
    for(const anchor of anchors)applyDamage(battle,anchor,999,'slashing');
    const dry=lord.hp;
    nextRound(battle);
    runBossMoves(battle,map);
    assert.equal(lord.hp,dry,'and cannot once they are broken');
    assert.equal(bossView(battle,map).hint,'');
  }
  if(move.kind==='ward'){
    const full=lord.hp;
    applyDamage(battle,lord,4,'slashing');
    assert.equal(full-lord.hp,2,note+' takes half');
    for(const anchor of anchors)applyDamage(battle,anchor,999,'slashing');
    assert.equal(advanceFinale(battle,map),true);
    const bare=lord.hp;
    applyDamage(battle,lord,4,'slashing');
    assert.equal(bare-lord.hp,4,note+' is bare once they are broken');
  }
  if(move.kind==='hatch'){
    nextRound(battle);
    runBossMoves(battle,map,()=>.5);
    const young=battle.actors.filter(actor=>actor.delveBrood);
    assert.ok(young.length>=1&&young.every(actor=>battle.order.includes(actor.id)),note+' hatches');
    for(const anchor of anchors)applyDamage(battle,anchor,999,'slashing');
    for(const round of [3,4]){nextRound(battle);runBossMoves(battle,map,()=>.5);}
    assert.equal(battle.actors.filter(actor=>actor.delveBrood).length,young.length,'broken sacs hatch nothing');
  }
  // When the lord falls, what it leaned on goes with it and nothing it started still lands.
  lord.hp=0;
  advanceFinale(battle,map);
  assert.ok(battle.actors.filter(actor=>actor.delveAnchor).every(actor=>actor.dead||actor.hp<=0),note);
  assert.ok(!(battle.hazardTelegraphs??[]).some(entry=>entry.id.startsWith('boss:')),note);
}

// A party meets a boss it has not beaten, and the wall shows the one it did.
{
  const battle=newBattle(),aria=hero('Aria',3);
  battle.actors.push(aria);
  const names=bossesOf('keep').map(boss=>boss.boss);
  const beat=(name,i)=>recordDelve(battle,PARTY,{id:'n'+i,status:'cleared',theme:'keep',step:0,depth:3,lords:[{name,finale:true}],members:[]});
  const next=seed=>{
    const draft=structuredClone(battle);
    (draft.story??={}).delve={[PARTY]:{step:0,ready:[],theme:'keep'}};
    const actor=draft.actors[0];
    actor.partyId=PARTY;draft.controllers={Aria:'me'};
    const plan=setDelveReady(draft,actor,true,()=>seed,{voting:new Set(['me'])});
    return bossesOf('keep').find(boss=>boss.id===plan.boss).boss;
  };
  assert.equal(new Set([0,1,2].map(k=>next((k+.5)/999999))).size,3,'any of them to begin with');
  beat(names[0],0);beat(names[1],1);
  for(const seed of [0,.000001,.000002,.5])assert.equal(next(seed),names[2],'the one still unbeaten');
  assert.equal(trophyHeads(battle).keep,'castellan');
}

// Walking out after a floor lord pays, but does not count as clearing the place.
{
  const maps=await floorsOfRun('keep',3,2,99),battle=newBattle();
  battle.actors.push(hero('Aria'),hero('Brom'));
  await seedDelve(maps[0],battle,monsters);
  assert.equal(delveOutcome(battle,maps[0]),'withdrawn');
  const lord=battle.actors.find(actor=>actor.delveLord),aria=battle.actors.find(actor=>actor.id==='Aria');
  aria.items=[{name:'Ruby',delveLoot:battle.story.delveRun.id,quantity:1}];
  applyDamage(battle,lord,999,'slashing',false,Math.random,aria);
  assert.equal(delveOutcome(battle,maps[0]),'spoils');
  assert.ok(delvePaid('spoils'));
  const result=finishDelve(battle,maps[0],delveOutcome(battle,maps[0]));
  assert.equal(result.status,'spoils');
  assert.equal(result.lords.length,1);
  assert.equal(result.floors,3);
  assert.ok(battle.story.delveRun.payout.Aria.items.length,'loot comes home');
  assert.ok(result.members.find(member=>member.id==='Aria').best,'the biggest blow is remembered');
}

// The tavern remembers clears, opens the Crown after three, and owes each hero one pick per place.
{
  const battle=newBattle(),aria=hero('Aria',5);
  battle.actors.push(aria);
  assert.equal(delveUnlocked(battle,PARTY,'crown'),false);
  const member={id:'Aria',name:'Aria',level:5,xpBefore:0,xp:900,copper:0,currency:{},items:[],kills:3,downs:1,dealt:40,best:{amount:19,target:'The Count'}};
  const run=(theme,i,status='cleared')=>({id:'run-'+theme+i,status,theme,step:0,depth:3,floors:3,lords:[{name:bossesOf(theme)[0]?.boss??'Lord',finale:true}],members:[{...member}]});
  recordDelve(battle,PARTY,run('keep',0,'spoils'));
  assert.equal(clearsOf(battle,PARTY,'keep'),0,'spoils is not a clear');
  assert.deepEqual(pendingPrizes(battle,PARTY,'Aria'),[]);
  const first=run('keep',1);
  recordDelve(battle,PARTY,first);
  recordDelve(battle,PARTY,first);
  assert.equal(clearsOf(battle,PARTY,'keep'),1,'a result is only counted once');
  recordDelve(battle,PARTY,run('keep',2));
  assert.equal(pendingPrizes(battle,PARTY,'Aria').length,1,'one pick per place');
  recordDelve(battle,PARTY,run('underdark',1));
  const third=run('forge',1);
  recordDelve(battle,PARTY,third);
  assert.equal(third.opened,'crown');
  for(const id of CROWN_NEEDS)assert.ok(trophiesOf(battle).includes(id));
  assert.equal(delveUnlocked(battle,PARTY,'crown'),true);

  // The results screen reads the same things back.
  const model=summaryModel(battle,third,{where:'hub',partyId:PARTY});
  assert.equal(model.opened,true);
  assert.equal(model.heroes[0].prize.options.length,3);
  assert.match(summaryMarkup(model),/The Hollow Crown is open/);
  assert.match(summaryMarkup(model),/data-summary="prize"/);
  assert.equal(model.epitaph,bossesOf('forge')[0].fallen);

  // Prizes: a real magic weapon, a protective piece, a wondrous item. Each works once taken.
  for(const place of ['keep','underdark','forge']){
    const options=prizeOptions(aria,pendingPrizes(battle,PARTY,'Aria').find(entry=>entry.place===place));
    assert.equal(new Set(options.map(item=>item.name)).size,3);
  }
  const before=armorClass(aria);
  const ring=choosePrize(battle,PARTY,'Aria','keep',1);
  assert.equal(ring.worn,true);
  assert.equal(armorClass(aria),before+1,'the protective prize raises AC');
  assert.throws(()=>choosePrize(battle,PARTY,'Aria','keep',1),/already been taken/);
  const blade=choosePrize(battle,PARTY,'Aria','underdark',0);
  assert.equal(blade.item.enhancement,1);
  assert.ok(aria.items.some(item=>item.name==='Deepfang'));
  choosePrize(battle,PARTY,'Aria','forge',2);
  assert.deepEqual(pendingPrizes(battle,PARTY,'Aria'),[]);
  recordDelve(battle,PARTY,run('keep',9));
  assert.deepEqual(pendingPrizes(battle,PARTY,'Aria'),[],'a place already picked from owes nothing more');
}

// A boon changes the hero for the floor, and is gone when the run ends.
{
  const [,second]=await floorsOfRun('forge',4,1,5),battle=newBattle(),aria=hero('Aria',4,{speed:30});
  battle.actors.push(aria);
  await seedDelve(second,battle,monsters);
  assert.equal(boonPending(battle,second,aria),true);
  const offers=boonOffers(second,aria);
  assert.equal(new Set(offers.map(offer=>offer.id)).size,3);
  assert.deepEqual(boonOffers(second,aria),offers,'the same every time');
  assert.throws(()=>takeBoon(battle,second,aria,Object.keys(BOONS).find(id=>!offers.some(offer=>offer.id===id))),/not on offer/);
  // Every boon, taken and returned, leaves the hero as they were.
  for(const id of Object.keys(BOONS)){
    const actor=hero('Boon'+id,4,{speed:30}),was={maxHp:actor.maxHp,ac:armorClass(actor),speed:speedOf(actor)};
    let map=second;
    for(let i=0;i<60&&!boonOffers(map,actor).some(offer=>offer.id===id);i++)map={...second,key:second.key+'-'+i};
    battle.actors.push(actor);
    actor.hp=1;
    takeBoon(battle,map,actor,id);
    assert.equal(boonPending(battle,map,actor),false);
    endBoons(actor);
    assert.deepEqual({maxHp:actor.maxHp,ac:armorClass(actor),speed:speedOf(actor)},was,id+' reverts');
    assert.ok(!actor.items?.some(item=>item.delveBoon)&&!actor.potions?.some(item=>item.delveBoon));
  }
  const [first]=await floorsOfRun('forge',4,1,5);
  assert.equal(boonPending(battle,first,aria),false,'none on the first floor');
}

// The bar never runs past the end, and says when there is a level to take.
assert.deepEqual(xpBar(1,0,150),{next:300,from:0,to:.5,ready:false});
assert.equal(xpBar(2,300,5000).to,1);
assert.equal(xpBar(2,300,900).ready,true);
console.log('delve finale: ok');

// A prize blade matches what the hero holds, and works as a weapon once in hand.
{
  globalThis.fetch=async path=>new Response(await readFile(new URL(path,new URL('../dist/rules-library.mjs',import.meta.url))));
  await (await import('../dist/rules-library.mjs')).loadRules();
  const {favouredWeapon}=await import('../dist/delve-records.mjs');
  const {partyActor}=await import('../dist/encounters.mjs');
  const {equippedAttacks}=await import('../dist/equipment.mjs');
  const actor=partyActor({id:'axe',name:'Axe',level:5,characterClass:'Fighter',maxHp:44,hp:44,ac:17,speed:30,abilities:[{abbr:'STR',score:16,modifier:3}],
    attacks:[{name:'Light Crossbow',bonus:5,damage:'1d8+2',normalRange:80},{name:'Battleaxe',bonus:6,damage:'1d8+3'}],
    items:[{name:'Battleaxe',reference:'phb|battleaxe',instanceId:'held',quantity:1}],loadout:{mainHand:'held'}});
  assert.equal(favouredWeapon(actor),'Battleaxe');
  const battle=newBattle();battle.actors.push(actor);
  recordDelve(battle,PARTY,{id:'axe-run',status:'cleared',theme:'keep',step:0,depth:3,lords:[],members:[{id:actor.id,level:5}]});
  const taken=choosePrize(battle,PARTY,actor.id,'keep',0);
  assert.equal(taken.held,true,'it goes straight to hand');
  const blade=equippedAttacks(actor).find(attack=>attack.name==='Gravebreaker');
  assert.ok(blade,'and can be swung');
  assert.match(blade.damage,/1d8/);
  assert.equal(blade.magical,true);
}
console.log('delve prizes: ok');
