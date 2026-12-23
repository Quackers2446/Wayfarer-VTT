import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {creatureSize,figureScale,tokenRadius,tokenSize} from '../dist/actor-space.mjs';
import {approachForStrike,makeActor,newBattle,resolveOpportunity,savingThrowProfile,startInitiative} from '../dist/combat.mjs';
import {enrichCharacter,loadCharacterRules,setCharacterSize} from '../dist/character-rules.mjs';
import {characterPage} from '../dist/character-view.mjs';
import {readSheetEdits} from '../dist/sheet-editor.mjs';
import {buildCharacter,loadBuilderData,newBuilderDraft} from '../dist/character-builder-rules.mjs';
import {partyActor} from '../dist/encounters.mjs';

globalThis.fetch=async url=>({ok:true,json:async()=>JSON.parse(readFileSync(new URL('../dist/'+url,import.meta.url)))});

test('Small creatures are drawn at half a Medium one and still fill one square',()=>{
  const map={size:100};
  const medium={side:'party',name:'Aria'};
  for(const actor of [{side:'party',name:'Pebbly'},{side:'party',name:'Meelit Wheatloaf'},{side:'hostile',name:'Goblin',creatureSize:'S'}]){
    assert.equal(creatureSize(actor),'S');
    assert.equal(tokenSize(actor),1);
    assert.equal(tokenRadius(map,actor),tokenRadius(map,medium)/2);
  }
  assert.equal(figureScale(medium),1);
  assert.ok(figureScale({creatureSize:'T'})<.5);
  assert.equal(creatureSize({side:'party',name:"Pebbly's Spiritual Weapon",summoner:'x'}),'M');
});

test('Mousefolk on a sheet are Small, with their traits',async()=>{
  await loadCharacterRules();
  for(const [species,extra] of [['Mousefolk',[]],['Softpaw Mousefolk',['Squirm']],['Mousefolk (Meadowgard)',['Brave']]]){
    const {rulesDetails,speed}=enrichCharacter({id:'m',name:'Nib',species,level:3,abilities:[],skills:[],spells:[],items:[],attacks:[]});
    assert.equal(rulesDetails.size,'Small',species);
    assert.equal(String(speed),'25');
    for(const trait of ['Nimble Dodge',...extra])assert.ok(rulesDetails.speciesTraits.includes(trait),species+' · '+trait);
    assert.ok(rulesDetails.weapons.includes('Rapier'));
  }
});

test('The builder makes a mousefolk whose traits reach the board',async()=>{
  const db=await loadBuilderData();
  const draft=Object.assign(newBuilderDraft(),{name:'Nib',speciesId:'mousefolk|hb',subraceId:'meadowgard-mousefolk',level:1,
    baseScores:{str:8,dex:15,con:14,int:12,wis:13,cha:10}});
  const {character}=buildCharacter(draft,db);
  assert.equal(character.species,'Meadowgard Mousefolk (HB)');
  assert.equal(character.abilities.find(a=>a.abbr==='DEX').score,17);
  assert.equal(character.abilities.find(a=>a.abbr==='WIS').score,14);
  const actor=partyActor(character);
  assert.equal(creatureSize(actor),'S');
  assert.ok(actor.speciesTraits.includes('Nimble Dodge'));
  assert.equal(savingThrowProfile(actor,'wis',{frighten:true}).advantage,true);
  assert.equal(savingThrowProfile(actor,'wis').advantage,false);
});

test('a Hadozee can change its choice to Medium on the Rules tab and in play',async()=>{
  await loadCharacterRules();
  const hadozee={id:'h',name:'Hadozee QA',species:'Hadozee (AAG)',level:1,characterClass:'Fighter',
    hp:10,maxHp:10,ac:12,speed:'30',abilities:[],skills:[],spells:[],items:[],attacks:[],creation:{size:'S'}};
  const small=enrichCharacter(hadozee);
  assert.deepEqual(small.rulesDetails.sizeChoices.map(choice=>choice.name),['Small','Medium']);
  assert.match(characterPage(small,'rules'),/id="character-species-size">\s*<option value="S" selected>Small/);
  assert.equal(figureScale(partyActor(hadozee)),.5);

  setCharacterSize(hadozee,'M');
  const medium=enrichCharacter(JSON.parse(JSON.stringify(hadozee)));
  assert.equal(medium.rulesDetails.size,'Medium');
  assert.match(characterPage(medium,'rules'),/<option value="M" selected>Medium/);
  assert.equal(figureScale(partyActor(hadozee)),1);
  assert.equal(tokenSize(partyActor(hadozee)),1);
  assert.equal(readSheetEdits(new FormData(),[],medium).size,'M','saving other sheet details keeps the size choice');
  assert.throws(()=>setCharacterSize(hadozee,'L'),/available to this species/);

  const imported={...hadozee,species:'Harengon',creation:undefined,sheetEdits:{}};
  setCharacterSize(imported,'S');
  assert.equal(creatureSize(partyActor(imported)),'S');
  setCharacterSize(imported,'M');
  assert.equal(creatureSize(partyActor(imported)),'M');

  const mousefolk={...hadozee,species:'Mousefolk'};
  assert.throws(()=>setCharacterSize(mousefolk,'M'),/available to this species/);
  assert.doesNotMatch(characterPage(enrichCharacter(mousefolk),'rules'),/id="character-species-size"/);
});

test('Nimble Dodge puts an opportunity attack at disadvantage and spends the reaction',()=>{
  const map={cols:20,rows:12,width:1400,height:840,size:70,offsetX:0,offsetY:0,regions:[]};
  const hero=makeActor({name:'Nib',side:'party',initiative:20,hp:40,maxHp:40,x:2,y:3,speciesTraits:['Nimble Dodge'],
    attacks:[{name:'Shortsword',damage:'1d6+3',bonus:5,reach:5}]});
  const sentry=makeActor({name:'Sentry',initiative:15,hp:20,maxHp:20,x:3,y:3,ac:10,attacks:[{name:'Scimitar',damage:'1d6+2',bonus:4,reach:5}]});
  const foe=makeActor({name:'Target',initiative:5,hp:20,maxHp:20,x:6,y:3,ac:10,attacks:[]});
  const battle={...newBattle(),actors:[hero,sentry,foe]};
  startInitiative(battle,()=>0.5);
  approachForStrike(battle,hero,foe,hero.attacks[0],map);
  const rolls=[0.99,0];
  resolveOpportunity(battle,0,()=>rolls.shift()??0,map);
  assert.equal(hero.reactionUsed,true);
  assert.equal(hero.hp,40,'the second, lower die is kept');
  assert.ok(battle.log.some(entry=>/Nimble Dodge/.test(entry.text??entry.message??entry)));
});
