import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS,createPlayerSheet,sheetNumbers,spend} from '../dist/player-sheet.mjs';
import {makeActor,newBattle} from '../dist/combat.mjs';

const hero=extra=>makeActor({id:'party:a',name:'Ada',side:'party',hp:20,maxHp:24,speed:30,proficiency:3,
  ability:{str:0,dex:3,con:1,int:4,wis:1,cha:-1},saves:{str:0,dex:3,con:1,int:7,wis:4,cha:-1},
  slots:{1:{current:2,maximum:4}},resources:{ki:{name:'Ki',current:1,maximum:3,rest:'short'}},...extra});

test('every skill has its number, with training and expertise marked',()=>{
  const numbers=sheetNumbers(hero(),{skills:[{name:'Arcana',bonus:10},{name:'Perception',bonus:4}]});
  assert.equal(numbers.skills.length,SKILLS.length);
  const by=name=>numbers.skills.find(skill=>skill.name===name);
  assert.deepEqual([by('Arcana').bonus,by('Arcana').expert],[10,true]);
  assert.deepEqual([by('Perception').bonus,by('Perception').trained,by('Perception').expert],[4,true,false]);
  assert.deepEqual([by('Acrobatics').bonus,by('Acrobatics').trained],[3,false]);
  assert.equal(numbers.passive,14);
  assert.deepEqual(numbers.abilities.filter(entry=>entry.trained).map(entry=>entry.key),['int','wis']);
});

test('slots and uses stay between none and full',()=>{
  const battle=Object.assign(newBattle(),{actors:[hero()]});
  for(let i=0;i<9;i++)spend(battle,'party:a','slot','1',1);
  assert.equal(battle.actors[0].slots[1].current,4);
  for(let i=0;i<9;i++)spend(battle,'party:a','resource','ki',-1);
  assert.equal(battle.actors[0].resources.ki.current,0);
  spend(battle,'party:a','resource','nothing',-1);
});

function page(){
  const nodes=[],listeners={};
  const node=()=>{
    const made={isConnected:true,innerHTML:'',className:'',dataset:{},classList:{add(){},remove(){},toggle(){}},
      addEventListener(type,run){listeners[type]??=run;},remove(){},append(){},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
    nodes.push(made);
    return made;
  };
  globalThis.document={createElement:node,activeElement:null,body:{append(){},classList:node().classList}};
  const written=()=>nodes.map(made=>made.innerHTML).join('');
  written.press=dataset=>listeners.click({target:{closest:()=>({dataset})},preventDefault(){}});
  return written;
}

// Sheets are room state that other people in the room can write.
test('nothing on a sheet reaches the page as markup',()=>{
  const bad='<img src=x onerror=alert(1)>';
  const actor=hero({name:bad,speed:30,attacks:[{name:bad,bonus:bad,damage:bad,type:bad,note:bad,reach:bad}],
    spells:[{name:bad,level:1,prepared:true,note:bad}],items:[{name:bad,quantity:2,description:bad}],currency:{gp:bad},
    resources:{x:{name:bad,current:bad,maximum:bad}},slots:{[bad]:{current:1,maximum:2}},hitDice:{[bad]:1},feats:[bad]});
  const sheet={species:bad,characterClass:bad,level:bad,abilities:[{abbr:'STR',score:bad,modifier:bad,save:bad}],skills:[{name:'Arcana',bonus:bad}],
    passivePerception:bad,homebrewFeatures:[{name:bad,description:bad}],
    rulesDetails:{languages:[bad],darkvision:bad,speciesNotes:[{name:bad,description:bad}],features:[{name:bad,entries:[bad]}],
      classDetails:{features:[{name:bad,level:bad,entries:[bad,{type:'list',name:bad,items:[bad]},{type:'table',caption:bad,colLabels:[bad],rows:[[bad]]}]}]}}};
  for(const hp of [0,20])for(const mine of ['me','someone else']){
    const written=page();
    const battle={actors:[{...actor,hp,ac:10}],controllers:{'party:a':mine},tracker:{on:true,conditions:{'party:a':[bad]},saves:{},list:[]}};
    const api={act:async()=>true,available:()=>[{id:bad,name:bad,meta:bad}],spell:()=>({facts:[[bad,bad]],html:''}),about:item=>item.description,feat:()=>undefined};
    createPlayerSheet(api,{open:true}).sync({battle,heroes:[{actor:battle.actors[0],sheet,ac:bad}],mine:'me',dm:false});
    for(const tab of ['stats','actions','spells','features','gear']){
      written.press({ps:'tab',value:tab});
      assert.ok(written().length>200);
      assert.ok(!written().includes('<img'),tab+': '+written().slice(written().indexOf('<img')-200,written().indexOf('<img')+60));
    }
  }
});
