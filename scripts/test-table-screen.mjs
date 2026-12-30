import test from 'node:test';
import assert from 'node:assert/strict';
import {createTableScreen} from '../dist/table-screen.mjs';

// Just enough of a page for the screen to write its markup into.
function page(){
  const nodes=[];
  const node=()=>{
    const made={isConnected:true,innerHTML:'',className:'',dataset:{},classList:{add(){},remove(){},toggle(){}},
      addEventListener(){},remove(){},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
    nodes.push(made);
    return made;
  };
  globalThis.document={createElement:node,querySelector:()=>null,activeElement:null,body:{append(){},classList:node().classList}};
  return ()=>nodes.map(made=>made.innerHTML).join('');
}

const bad='<img src=x onerror=alert(1)>';
const actor=(id,side)=>({id,name:id,side,x:1,y:1,hp:5,maxHp:5,ac:10,initiative:bad});

// The tracker is room state that other people in the room can write.
test('nothing written into the tracker reaches the page as markup',()=>{
  for(const role of ['dm','screen'])for(const round of [bad,0]){
    const written=page();
    const battle={dm:'d',terrain:{},actors:[actor('Hero','party'),actor('Ogre','hostile')],
      tracker:{on:true,round,turn:0,list:[{id:'Hero',init:bad},{id:'Ogre',init:bad}],conditions:{Hero:[bad]},saves:{},fog:'all'}};
    createTableScreen({act:async()=>true,traps:()=>[]}).sync({battle,map:{key:'m',cols:4,rows:4},role,selectedId:null,dmTool:null,visible:null,shared:true});
    assert.ok(written().includes('Hero'),role+' drew the list');
    assert.ok(!written().includes('<img'),role+' with round '+round);
  }
});
