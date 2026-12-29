import assert from 'node:assert/strict';
import {BODY,TOP_SPEED,atRest,freeWalk,walkFrame} from '../dist/free-walk.mjs';
import {turnedStep,turnedWalk} from '../dist/pixel/eyes-math.mjs';
import {createTokenMotion} from '../dist/token-motion.mjs';

const FRAME=1/60;
/** A floor drawn in text: walk it for `seconds` holding `input`. */
function floor(rows){
  const open=(from,to)=>rows[to.y]?.[to.x]==='.';
  return (walk,input,seconds)=>{
    const entered=[];
    for(let t=0;t<seconds-1e-9;t+=FRAME)entered.push(...walkFrame(walk,input,FRAME,open));
    return entered;
  };
}
const hall=floor(['..........','..........','..........']);

// It gathers speed rather than starting at a run, and glides a little after the key is let go.
let walk=freeWalk({x:0,y:1});
hall(walk,{x:1,y:0},FRAME);
assert.ok(walk.vx>0&&walk.vx<TOP_SPEED/3);
let entered=hall(walk,{x:1,y:0},.8);
assert.ok(walk.vx>TOP_SPEED*.95&&walk.vx<=TOP_SPEED);
assert.deepEqual(entered[0],{x:1,y:1});
const released=walk.x;
hall(walk,{x:0,y:0},1.5);
assert.ok(atRest(walk)&&walk.x-released>.3&&walk.x-released<1,'glided '+(walk.x-released));
// It comes to rest wherever it got to, not on the middle of a square.
assert.ok(Math.abs(walk.x-Math.round(walk.x))>1e-3);

// A shorter push walks slower, as a sidestep through the eyes does; a diagonal is no faster than straight.
walk=freeWalk({x:0,y:1});
hall(walk,{x:.55,y:0},1);
assert.ok(Math.abs(walk.vx-TOP_SPEED*.55)<.05,'sidestep at '+walk.vx);
walk=freeWalk({x:0,y:0});
hall(walk,{x:1,y:1},.3);
assert.ok(Math.hypot(walk.vx,walk.vy)<=TOP_SPEED);

// Every square is told of once, in order, with none skipped.
walk=freeWalk({x:0,y:1});
entered=hall(walk,{x:1,y:0},1.5);
assert.deepEqual(entered.map(square=>square.x),entered.map((square,i)=>i+1));

// Two keys together walk a straight diagonal, no faster than one.
walk=freeWalk({x:0,y:0});
hall(walk,{x:1,y:1},.4);
assert.ok(Math.abs(walk.x-walk.y)<1e-9&&Math.hypot(walk.vx,walk.vy)<=TOP_SPEED);

// A wall stops the body short of it, and a diagonal slides along it.
walk=freeWalk({x:0,y:0});
hall(walk,{x:0,y:-1},1);
assert.ok(walk.y>=-BODY-1e-9&&walk.square.y===0&&!walk.vy);
hall(walk,{x:1,y:-1},1);
assert.ok(walk.x>2&&walk.y>=-BODY-1e-9);

// A doorway is found from a little to one side of it.
const door=floor(['...#...','.......','...#...']);
walk=freeWalk({x:1,y:1.3},{x:1,y:1});
door(walk,{x:1,y:0},1.2);
assert.ok(walk.x>4,'stuck at '+walk.x+','+walk.y);
// Running straight at the wall beside one goes nowhere.
walk=freeWalk({x:1,y:0});
door(walk,{x:1,y:0},1.5);
assert.equal(walk.square.x,2);
assert.equal(walk.square.y,0);

// Never into a wall, whatever is held and however late a frame is.
const maze=['..#...','.##.#.','....#.','#.#...'];
const open=(from,to)=>maze[to.y]?.[to.x]==='.';
walk=freeWalk({x:0,y:0});
let seed=7;
const rand=()=>(seed=(seed*16807)%2147483647)/2147483647;
let input={x:0,y:0};
for(let i=0;i<20000;i++){
  if(i%20===0)input={x:Math.round(rand()*2-1),y:Math.round(rand()*2-1)};
  for(const square of walkFrame(walk,input,rand()*.1,open))assert.equal(maze[square.y]?.[square.x],'.');
  assert.equal(maze[walk.square.y]?.[walk.square.x],'.');
  assert.ok(Math.abs(walk.x-walk.square.x)<.8&&Math.abs(walk.y-walk.square.y)<.8);
}

// Coasting to a stop beside a wall or a corner, the body is never shoved off its line.
for(const [rows,from,held] of [
  [['...#...','.......','...#...'],{x:1,y:1.3},{x:1,y:0}],
  [['......','...###','......'],{x:0,y:0},{x:1,y:.45}],
]){
  const open=(a,b)=>rows[b.y]?.[b.x]==='.';
  for(let frames=8;frames<70;frames++){
    const walk=freeWalk(from,{x:Math.round(from.x),y:Math.round(from.y)});
    for(let i=0;i<frames;i++)walkFrame(walk,held,FRAME,open);
    for(let i=0;i<60;i++){
      const was={x:walk.x,y:walk.y},heading={x:walk.vx,y:walk.vy};
      walkFrame(walk,{x:0,y:0},FRAME,open);
      const dx=walk.x-was.x,dy=walk.y-was.y,speed=Math.hypot(heading.x,heading.y);
      // What it moves other than along its own way is small against the way it was going.
      if(speed)assert.ok(Math.abs(dx*heading.y-dy*heading.x)/speed<=speed*FRAME*.75+1e-9,'shoved '+[frames,i,dx,dy]);
      else assert.ok(!dx&&!dy,'moved after stopping '+[frames,i,dx,dy]);
    }
  }
}

// Through a character's eyes the keys follow the view, at any angle.
for(const quarter of [0,1,2,3])for(const step of [[0,-1],[1,0]])
  turnedWalk(step,quarter*Math.PI/2).forEach((value,i)=>assert.ok(Math.abs(value-turnedStep(step,quarter*Math.PI/2)[i])<1e-9));

// A steered token is drawn where it is put, saves behind it do not drag it, and it rests where left.
globalThis.requestAnimationFrame??=()=>1;globalThis.cancelAnimationFrame??=()=>{};
const actor={id:'a',side:'party',hp:5,x:2,y:2},battle={actors:[actor],actionEvents:[]};
const motion=createTokenMotion(()=>{},()=>0,()=>false);
motion.sync('room',battle);
motion.steer('a',{x:2.4,y:2});
actor.x=3;motion.sync('room',battle);
assert.deepEqual(motion.positions.get('a'),{x:2.4,y:2,free:true});
motion.steer('a',{x:3.2,y:2});
motion.unsteer('a');motion.sync('room',battle);
assert.deepEqual(motion.positions.get('a'),{x:3.2,y:2,free:true});
assert.ok(!motion.moving('a'));
// A fight puts it back on its square.
battle.round=1;motion.sync('room',battle);
assert.ok(motion.moving('a'));
// A big body walking squarely into a pillar feels its way round it; a small one stops against it.
{
  const rows=['..........','..........','....#.....','..........','..........'];
  const open=(from,to)=>rows[to.y]?.[to.x]==='.';
  const go=around=>{
    const body=freeWalk({x:0,y:2});
    for(let t=0;t<3;t+=FRAME)walkFrame(body,{x:1,y:0},FRAME,open,around);
    return body;
  };
  assert.ok(go(0).x<4);
  assert.ok(go(2).x>8);
}

// A creature that finds itself over a pillar can still walk out, and cannot walk back in.
{
  const {makeActor,newBattle,previewMovement,canStand,stuckCells}=await import('../dist/combat.mjs');
  const board={key:'test',cols:12,rows:8};
  const big=makeActor({id:'big',name:'Big',side:'party',hp:10,maxHp:10,speed:30,creatureSize:'L',x:4,y:3});
  const room=newBattle();room.actors=[big];room.terrain={'4:3':'wall'};
  assert.ok(stuckCells(room,big,board));
  assert.ok(!canStand(room,big,3,3,board));
  assert.equal(previewMovement(room,big,3,3,board)?.path.length,1);
  big.x=5;
  assert.equal(stuckCells(room,big,board),null);
  assert.equal(previewMovement(room,big,4,3,board),null);
}
console.log('Free walk checks passed.');
