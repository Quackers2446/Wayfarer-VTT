// The Crystal Hollows: a heart cavern sealed off from a ring of caves, with its shards to find.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';

import {newBattle,makeActor} from '../dist/combat.mjs';
import {delveMap,seedDelve,THEMES} from '../dist/delve.mjs';
import {advanceQuest,questView} from '../dist/delve-quest.mjs';
import {DIFFICULTIES,generateFloor} from '../dist/dungeon-generator.mjs';

globalThis.fetch=async url=>new Response(await readFile(new URL(url)));
const theme=THEMES.crystal;
const SIDES=[[1,0],[-1,0],[0,1],[0,-1]];

/** Every square that can be walked to from the camp, with the seal shut or open. */
function reach(floor,{open}){
  const shut='#pcfTSWC'+(open?'':'D');
  const seen=new Set([floor.start[0].join(',')]),queue=[floor.start[0]];
  for(const [fx,fz] of queue)for(const [dx,dz] of SIDES){
    const x=fx+dx,z=fz+dz,mark=floor.grid[z]?.[x]??'#';
    if(!seen.has(x+','+z)&&!shut.includes(mark)){seen.add(x+','+z);queue.push([x,z]);}
  }
  return seen;
}
const beside=(seen,{x,z})=>[[0,0],...SIDES].some(([dx,dz])=>seen.has((x+dx)+','+(z+dz)));

test('every floor can be walked, and only the seal lets a party into the heart',()=>{
  for(const level of [1,4,9,14])for(const {step} of DIFFICULTIES)for(let seed=1;seed<=15;seed++){
    const floor=generateFloor({theme,seed,levels:[level,level,level,level],step}),label=level+'/'+step+'/'+seed;
    const shut=reach(floor,{open:false}),opened=reach(floor,{open:true});
    assert.equal(floor.quest.goals.length,5,label);
    for(const goal of floor.quest.goals)assert.ok(shut.has(goal.x+','+goal.z)||[...shut].some(cell=>{const [x,z]=cell.split(',').map(Number);return Math.max(Math.abs(x-goal.x),Math.abs(z-goal.z))<=2;}),label+' '+goal.name);
    for(const fixture of floor.fixtures)assert.ok(beside(shut,fixture),label+' '+fixture.kind);
    const {x,z,r}=floor.cavern,inside=cell=>Math.hypot(Number(cell.split(',')[0])+.5-x,Number(cell.split(',')[1])+.5-z)<=r;
    assert.ok(![...shut].some(inside),label+' the heart is sealed');
    assert.ok([...opened].some(inside),label+' the seal leads in');
    const lord=floor.foes.find(foe=>foe.leader);
    assert.ok(lord&&beside(opened,lord),label+' has a lord');
    const boss=floor.chests.find(chest=>chest.boss);
    assert.ok(boss&&beside(opened,boss),label+' the hoard can be reached');
  }
});

test('a delve seeds its creatures, crystal dragons among them, and speaks of singing shards',async()=>{
  const dragons=new Set();
  for(let seed=1;seed<=12;seed++){
    const map=delveMap({plan:{id:'t'+seed,seed,step:0,theme:'crystal'},levels:[4,4,4,4]}),battle=newBattle();
    battle.actors=[1,2,3,4].map(n=>makeActor({id:'h'+n,name:'Hero '+n,side:'party',level:4,hp:30,maxHp:30,speed:30}));
    await seedDelve(map,battle);
    assert.equal(battle.actors.filter(actor=>actor.side==='hostile').length,map.pixel.foes.length);
    for(const actor of battle.actors)if(/Crystal Dragon/.test(actor.name)||/Wyrm|Geode/.test(actor.name))dragons.add(actor.name);
    const view=questView(battle,map,battle.actors[0]);
    assert.equal(view.shards,'Singing shards');
    battle.delveQuest={done:map.pixel.quest.goals.slice(0,3).map(goal=>goal.id)};
    advanceQuest(battle,map);
    assert.ok(battle.delveQuest.open);
    assert.equal(battle.wallData.doors.find(door=>door.id==='gate').state,'open');
  }
  assert.ok(dragons.size,'a crystal dragon turns up somewhere');
});
