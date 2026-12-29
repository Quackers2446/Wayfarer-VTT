import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {cleanJournal,combineJournals,mergeJournal,noteFish,noteSeen,noteSlain,noteWager} from '../dist/journal.mjs';
import {bestiaryGroups,bestiarySource} from '../dist/journal-catalogue.mjs';
import {economyOf,syncActorEconomy} from '../dist/character-sync.mjs';
import {makeActor,startInitiative} from '../dist/combat.mjs';
import {awardDefeatXP} from '../dist/encounter-rewards.mjs';

// Every creature the bestiary promises has a stat block behind it.
const stats=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url))).monsters;
const listed=bestiaryGroups().flatMap(group=>group.names);
assert.deepEqual(listed.filter(name=>!stats[name.toLowerCase()+'|'+bestiarySource(name).toLowerCase()]),[]);
assert.ok(new Set(listed).size>100);

// Only player characters keep a journal, and a numbered creature is counted as its kind.
const hero={id:'party:a',side:'party'},wolf={id:'w',side:'party',summoner:'party:a'};
noteSeen(hero,{name:'Goblin 2'});noteSlain(hero,{name:'Goblin 2',statName:'Goblin'});noteSeen(wolf,{name:'Orc'});
assert.deepEqual(hero.journal,{best:{'seen:Goblin':1},count:{'kill:Goblin':1}});
assert.equal(wolf.journal,undefined);
assert.equal(cleanJournal(undefined),undefined);
assert.equal(cleanJournal({count:{},best:{}}),undefined);
assert.equal('journal' in economyOf({items:[]}),false,'a hero who has done nothing carries nothing');

noteWager(hero,'roulette',100,0);noteWager(hero,'roulette',100,300);noteFish(hero,'trout',40);noteFish(hero,'trout',31);
assert.deepEqual([hero.journal.count['roulette:staked'],hero.journal.count['roulette:paid'],hero.journal.count['roulette:wins'],
  hero.journal.best['roulette:win'],hero.journal.count['fish:trout'],hero.journal.best['fish:trout']],[200,300,1,200,2,40]);

// Both sides moving on from the same page are added; with nothing to compare, the larger stands.
const at=(n,cm)=>({count:{deaths:n},best:{'fish:trout':cm}});
assert.deepEqual(mergeJournal(at(2,20),at(3,20),at(4,55)),at(5,55));
assert.deepEqual(mergeJournal(undefined,at(3,20),at(3,20)),at(3,20));
assert.deepEqual(mergeJournal(at(3,20),at(3,20),at(3,20)),at(3,20));
assert.equal(combineJournals([at(3,20),at(4,55),undefined]).count.deaths,7);

// The room and the saved sheet agree once, and syncing again changes nothing.
const actor={level:1,items:[],currency:{},journal:at(1,30)},record={level:1,items:[],currency:{}};
syncActorEconomy(actor,record);
assert.deepEqual(record.journal,at(1,30));
actor.journal.count.deaths=2;record.journal={count:{deaths:1,dealt:9},best:{}};
syncActorEconomy(actor,record);syncActorEconomy(actor,record);
assert.deepEqual([record.journal.count,actor.journal.count.deaths],[{deaths:2,dealt:9},2]);

// A real fight: what you face is seen, and what you bring down is counted once.
const fighter=makeActor({id:'party:a',name:'Aria',side:'party',hp:10,maxHp:10,x:1,y:1});
const goblin=makeActor({id:'g1',name:'Goblin 1',statName:'Goblin',source:'MM',side:'hostile',hp:7,maxHp:7,cr:.25,x:2,y:1});
const battle={actors:[fighter,goblin],order:[],round:0,turn:0,log:[],terrain:{}};
startInitiative(battle,()=>.5);
assert.equal(fighter.journal.best['seen:Goblin'],1);
goblin.hp=0;goblin.dead=true;
awardDefeatXP(battle,goblin,fighter);awardDefeatXP(battle,goblin,fighter);
assert.equal(fighter.journal.count['kill:Goblin'],1);
console.log('Field journal counting, merging and the bestiary roster verified.');
