import test from 'node:test';
import assert from 'node:assert/strict';
import {createTableScreen,rollable} from '../dist/table-screen.mjs';

// Just enough of a page for the screen to write its markup into.
function page(tab){
  const nodes=[];
  const node=()=>{
    const made={isConnected:true,innerHTML:'',className:'',dataset:{},classList:{add(){},remove(){},toggle(){}},on:{},
      addEventListener(type,listen){made.on[type]=listen;},remove(){},contains:()=>false,querySelector:()=>null,querySelectorAll:()=>[]};
    nodes.push(made);
    return made;
  };
  globalThis.document={createElement:node,querySelector:()=>null,activeElement:null,body:{append(){},classList:node().classList}};
  globalThis.localStorage={getItem:key=>key==='wayfarer-dm-tab' ? tab : null,setItem(){}};
  const written=()=>nodes.map(made=>made.innerHTML).join('');
  // A press of a button the screen drew, as its own listener would hear it.
  written.press=(className,act)=>nodes.find(made=>made.className===className).on.click(
    {target:{closest:query=>query==='[data-tm]' ? {dataset:{tm:act}} : null},preventDefault(){}});
  return written;
}

const bad='<img src=x onerror=alert(1)>';
const actor=(id,side)=>({id,name:id,side,x:1,y:1,hp:5,maxHp:5,ac:10,initiative:bad});
const room=round=>({dm:'d',terrain:{},actors:[actor('Hero','party'),actor('Ogre','hostile'),{...actor('Wisp',bad),name:bad}],
  tracker:{on:true,round,turn:0,list:[{id:'Hero',init:bad},{id:'Ogre',init:bad}],conditions:{Hero:[bad]},saves:{Hero:{s:bad,f:bad}},fog:'all',
    init:{Ogre:bad},curtain:{on:false,text:bad},areas:[{id:bad,shape:bad,size:bad,x:1,y:1}]}});
const map={key:'m',title:bad,cols:4,rows:4};
const show=(next)=>createTableScreen({act:async()=>true,traps:()=>[{id:bad,label:bad}],maps:()=>[{key:bad,title:bad}]})
  .sync({map,selectedId:null,dmTool:null,visible:null,shared:true,...next});

// The tracker is room state that other people in the room can write.
test('nothing written into the tracker reaches the page as markup',()=>{
  for(const tab of ['fight','monsters','map','players'])for(const table of [true,false])for(const round of [bad,0]){
    const written=page(tab);
    show({battle:room(round),role:'dm',table,pick:bad,game:{turn:bad,abilities:[{id:bad,name:bad}]}});
    assert.ok(written().includes('tm-tabs'),tab+' was drawn');
    assert.ok(!written().includes('<img'),[tab,table,round].join(' '));
  }
  for(const role of ['screen','player'])for(const round of [bad,0]){
    const written=page(null),battle=room(round);
    battle.tracker.curtain={on:round===0,text:bad};
    show({battle,role,table:true,mine:['Hero']});
    assert.ok(written().includes('Hero'),role+' drew the list');
    assert.ok(!written().includes('<img'),role+' with round '+round);
  }
});

test('the numbers in a stat block can be rolled, and its markup is left alone',()=>{
  const html=rollable('<p title="1d4">Bite. +7 to hit, reach 5 ft. Hit: 13 (2d8 + 4) piercing. DC 15</p>');
  assert.deepEqual([...html.matchAll(/data-value="([^"]+)"/g)].map(found=>found[1]),['+7','2d8 + 4']);
  assert.ok(html.startsWith('<p title="1d4">'));
});

test('a message on the players’ screen comes down when the next update says so',()=>{
  const written=page(null),screen=createTableScreen({act:async()=>true,traps:()=>[],maps:()=>[]});
  // Every update from the room is a new battle object, as it is in play.
  const update=(curtain,dark)=>{
    const battle=room(0);
    battle.tracker.curtain={on:curtain,text:'Back soon'};
    screen.sync({map,battle,role:'screen',table:true,selectedId:null,dmTool:null,visible:null,shared:true,dark,mine:[]});
  };
  update(false,true);
  assert.ok(written().includes('setting the scene'));
  update(false,false);
  assert.ok(!written().includes('setting the scene'),'the waiting message stayed up');
  update(true,false);
  assert.ok(written().includes('tm-curtain'));
  update(false,false);
  assert.ok(!written().includes('tm-curtain'),'the curtain stayed up');
});

test('Close takes a note off the screen',async()=>{
  const written=page(null),screen=createTableScreen({act:async()=>true,traps:()=>[],maps:()=>[]});
  screen.sync({map,battle:room(0),role:'dm',table:true,selectedId:null,dmTool:null,visible:null,shared:true,mine:[]});
  screen.newNote({x:1,y:1});
  assert.ok(written().includes('tm-note'));
  await written.press('tm-card-host','note-close');
  assert.ok(!written().includes('tm-note'),'the note stayed open');
});

test('the Players tab offers one button to show and hide, and says when the players see nothing',()=>{
  const written=page('players'),battle=room(0);
  battle.tracker.fog='manual';
  createTableScreen({act:async()=>true,traps:()=>[],maps:()=>[]})
    .sync({map,battle,role:'dm',table:true,selectedId:null,dmTool:'fog',visible:null,shared:true,mine:[]});
  const html=written();
  for(const words of ['Show all','Hide all','Heroes uncover as they walk','Right now they see only darkness','Drag to paint'])assert.ok(html.includes(words),words);
  assert.ok(!/<input type="checkbox" data-key="walking" checked/.test(html),'walking is off when only the DM uncovers');
});
