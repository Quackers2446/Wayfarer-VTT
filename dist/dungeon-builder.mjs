// The dungeon builder: a top-down grid you paint on. The game draws it in the isometric view.
import {MAX_SIDE,PROPS,STYLES,doorSquares,doorwayAt,isFloor,newDungeon,removeDungeon,saveDungeon,savedDungeons,
  setFloor,startSquare,torchWall} from './custom-dungeon.mjs';
import {THEMES} from './delve.mjs';
import {generateFloor} from './dungeon-generator.mjs';
import {escape} from './format.mjs';

const TOOLS=[['floor','Floor'],['narrow','Floor (1 square)'],['wall','Wall'],['door','Door'],['torch','Torch'],
  ['prop','Furniture'],['start','Party start'],['erase','Erase things']];
const RUN_KEY='wayfarer-run-dungeon';

export function mountDungeonBuilder(host){
  if(!host)return;
  let dungeon=savedDungeons()[0] ? structuredClone(savedDungeons()[0]) : newDungeon();
  let tool='floor',prop='barrel',painting=false,message='',cell=18;

  const say=text=>{message=text;host.querySelector('[data-builder-status]').textContent=text;};
  const keep=()=>{
    try{saveDungeon(dungeon);}catch{say('This browser has no room to save the dungeon.');}
  };

  function draw(){
    const canvas=host.querySelector('canvas');
    cell=Math.max(10,Math.min(22,Math.floor(Math.max(320,canvas.parentElement.clientWidth)/dungeon.cols)));
    canvas.width=dungeon.cols*cell;canvas.height=dungeon.rows*cell;
    const g=canvas.getContext('2d');
    for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++){
      g.fillStyle=isFloor(dungeon,x,z)?'#cbbf9f':'#22302a';
      g.fillRect(x*cell,z*cell,cell,cell);
      g.strokeStyle=isFloor(dungeon,x,z)?'#a89c7e':'#2c3b34';
      g.strokeRect(x*cell+.5,z*cell+.5,cell-1,cell-1);
    }
    g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.floor(cell*.6)+'px system-ui';
    for(const item of dungeon.props){
      g.fillStyle=item.kind==='pillar'?'#4b4f4c':'#7a5230';
      g.fillRect(item.x*cell+2,item.z*cell+2,cell-4,cell-4);
      g.fillStyle='#f6f1e2';g.fillText(item.kind[0].toUpperCase(),item.x*cell+cell/2,item.z*cell+cell/2+1);
    }
    for(const door of dungeon.doors){
      const squares=doorSquares(door);
      g.fillStyle='#8a5a2b';
      if(door.turned)g.fillRect(door.x*cell-2,door.z*cell,5,cell*squares.length);
      else g.fillRect(door.x*cell,door.z*cell-2,cell*squares.length,5);
    }
    for(const torch of dungeon.torches){
      g.fillStyle='#ffb347';g.beginPath();
      g.arc(torch.x*cell+cell*(.5+torch.dx*.32),torch.z*cell+cell*(.5+torch.dz*.32),cell*.2,0,Math.PI*2);g.fill();
    }
    const start=startSquare(dungeon);
    if(start){
      g.fillStyle='#2f7d4f';g.beginPath();g.arc(start[0]*cell+cell/2,start[1]*cell+cell/2,cell*.42,0,Math.PI*2);g.fill();
      g.fillStyle='#fff';g.fillText('S',start[0]*cell+cell/2,start[1]*cell+cell/2+1);
    }
  }

  function paint(event,first){
    const canvas=event.target,box=canvas.getBoundingClientRect();
    const x=Math.floor((event.clientX-box.left)*canvas.width/box.width/cell);
    const z=Math.floor((event.clientY-box.top)*canvas.height/box.height/cell);
    if(x<0||z<0||x>=dungeon.cols||z>=dungeon.rows)return;
    let changed=false;
    if(tool==='floor'){
      for(const [dx,dz] of [[0,0],[1,0],[0,1],[1,1]])changed=setFloor(dungeon,x+dx,z+dz,true)||changed;
    }else if(tool==='narrow')changed=setFloor(dungeon,x,z,true);
    else if(tool==='wall')changed=setFloor(dungeon,x,z,false);
    else if(tool==='erase'){
      const before=dungeon.props.length+dungeon.torches.length+dungeon.doors.length;
      dungeon.props=dungeon.props.filter(item=>item.x!==x||item.z!==z);
      dungeon.torches=dungeon.torches.filter(item=>item.x!==x||item.z!==z);
      dungeon.doors=dungeon.doors.filter(door=>!doorSquares(door).some(([a,b])=>a===x&&b===z));
      changed=before!==dungeon.props.length+dungeon.torches.length+dungeon.doors.length;
    }else if(!first)return;
    else if(tool==='door'){
      const door=doorwayAt(dungeon,x,z);
      if(!door)return say('A door goes across a passage two squares wide, with wall at both ends.');
      if(!dungeon.doors.some(other=>doorSquares(other).some(([a,b])=>doorSquares(door).some(([c,d])=>a===c&&b===d)))){dungeon.doors.push(door);changed=true;}
    }else if(tool==='torch'){
      const wall=torchWall(dungeon,x,z);
      if(!wall)return say('A torch hangs on a wall: click a floor square beside one.');
      dungeon.torches=[...dungeon.torches.filter(item=>item.x!==x||item.z!==z),{x,z,dx:wall[0],dz:wall[1]}];changed=true;
    }else if(!isFloor(dungeon,x,z))return say('Paint floor there first.');
    else if(tool==='prop'){
      dungeon.props=[...dungeon.props.filter(item=>item.x!==x||item.z!==z),{kind:prop,x,z}];changed=true;
    }else if(tool==='start'){dungeon.start=[x,z];changed=true;}
    if(changed){say('');draw();keep();}
  }

  /** A delve floor with its monsters and treasure left out, to start from. */
  function roughOut(){
    const theme=THEMES[dungeon.style]??THEMES.keep;
    const floor=generateFloor({theme,seed:1+Math.floor(Math.random()*2147483000),levels:[3,3,3,3]});
    if(floor.cols>MAX_SIDE||floor.rows>MAX_SIDE)return say('That layout came out too large. Try again.');
    Object.assign(dungeon,{cols:floor.cols,rows:floor.rows,
      grid:floor.grid.map(line=>line.replace(/[^#]/g,'.')),
      // A door is saved by the square just below (or right of) the edge it closes.
      doors:floor.doors.map(door=>({x:door.x1,z:door.y1,turned:door.x1===door.x2})),
      // Furniture keeps what it did to its square, including kinds the palette doesn't offer.
      props:floor.props.filter(item=>floor.grid[item.z]?.[item.x]!=='#').map(({kind,x,z})=>({kind,x,z,
        mark:'cpf'.includes(floor.grid[item.z][item.x])?floor.grid[item.z][item.x]:'.'})),
      torches:floor.sconces.map(({x,z,dx,dz})=>({x,z,dx,dz})),start:floor.start[0]?[...floor.start[0]]:null});
    render();keep();
    say('A layout to change as you like. Monsters are yours to place at the table.');
  }

  function render(){
    const saved=savedDungeons();
    const options=(list,chosen)=>list.map(([value,label])=>'<option value="'+escape(value)+'"'+(value===chosen?' selected':'')+'>'+escape(label)+'</option>').join('');
    // Hold the page's height while it is rebuilt, so it doesn't jump under the pointer.
    host.style.minHeight=host.offsetHeight+'px';
    host.innerHTML='<div class="dungeon-builder"><header><h1>Dungeon builder</h1><p>Paint floor, add doors and furniture, then run it as the DM. You place the monsters at the table.</p></header>'+
      '<div class="builder-bar">'+
        (saved.length?'<label>Saved <select data-builder="open">'+options(saved.map(entry=>[entry.id,entry.name]),dungeon.id)+'</select></label>':'')+
        '<button type="button" class="button outline small" data-builder="new">New</button>'+
        '<label>Name <input data-builder="name" maxlength="60" value="'+escape(dungeon.name)+'"></label>'+
        '<label>Style <select data-builder="style">'+options(STYLES,dungeon.style)+'</select></label>'+
        '<label>Width <input type="number" data-builder="cols" min="12" max="'+MAX_SIDE+'" value="'+dungeon.cols+'"></label>'+
        '<label>Height <input type="number" data-builder="rows" min="10" max="'+MAX_SIDE+'" value="'+dungeon.rows+'"></label>'+
      '</div><div class="builder-bar" role="toolbar" aria-label="Painting tools">'+
        TOOLS.map(([id,label])=>'<button type="button" class="button outline small" data-builder="tool" data-id="'+id+'" aria-pressed="'+(tool===id)+'">'+label+'</button>').join('')+
        (tool==='prop'?'<label>Piece <select data-builder="prop">'+options(PROPS.map(([kind,label])=>[kind,label]),prop)+'</select></label>':'')+
      '</div><p data-builder-status role="status">'+escape(message)+'</p>'+
      '<div class="builder-canvas"><canvas aria-label="Dungeon plan"></canvas></div>'+
      '<div class="builder-bar"><button type="button" class="button primary" data-builder="run">Run this dungeon as DM</button>'+
        '<button type="button" class="button outline small" data-builder="rough">Start from a random layout</button>'+
        (saved.some(entry=>entry.id===dungeon.id)?'<button type="button" class="button outline small" data-builder="delete">Delete</button>':'')+
      '</div></div>';
    const canvas=host.querySelector('canvas');
    canvas.addEventListener('pointerdown',event=>{if(event.button)return;painting=true;canvas.setPointerCapture(event.pointerId);paint(event,true);});
    canvas.addEventListener('pointermove',event=>{if(painting)paint(event,false);});
    for(const type of ['pointerup','pointercancel'])canvas.addEventListener(type,()=>{painting=false;});
    draw();
    host.style.minHeight='';
  }

  host.onclick=event=>{
    const button=event.target.closest('button[data-builder]');
    if(!button)return;
    const action=button.dataset.builder;
    message='';
    if(action==='tool')tool=button.dataset.id;
    else if(action==='new'){dungeon=newDungeon();keep();}
    else if(action==='rough'){
      if(dungeon.grid.some(line=>line.includes('.'))&&!confirm('Replace what you have painted with a random layout?'))return;
      return roughOut();
    }else if(action==='delete'){
      if(!confirm('Delete '+dungeon.name+'?'))return;
      removeDungeon(dungeon.id);
      dungeon=savedDungeons()[0]?structuredClone(savedDungeons()[0]):newDungeon();
    }else if(action==='run'){
      if(!startSquare(dungeon))return say('Paint some floor first.');
      keep();
      sessionStorage.setItem(RUN_KEY,dungeon.id);
      location.hash='#play/new/custom';
      return;
    }
    render();
  };
  host.onchange=event=>{
    const field=event.target.dataset.builder,value=event.target.value;
    if(!field)return;
    if(field==='open')dungeon=structuredClone(savedDungeons().find(entry=>entry.id===value)??dungeon);
    else if(field==='name')dungeon.name=value.trim()||'My dungeon';
    else if(field==='style')dungeon.style=value;
    else if(field==='prop')prop=value;
    else if(field==='cols'||field==='rows'){
      const size=Math.max(field==='cols'?12:10,Math.min(MAX_SIDE,Math.round(Number(value))||dungeon[field]));
      const cols=field==='cols'?size:dungeon.cols,rows=field==='rows'?size:dungeon.rows;
      // Shrinking takes away what stood outside; growing adds rock.
      for(let z=0;z<dungeon.rows;z++)for(let x=0;x<dungeon.cols;x++)if(x>=cols||z>=rows)setFloor(dungeon,x,z,false);
      dungeon.grid=Array.from({length:rows},(_,z)=>(dungeon.grid[z]??'').slice(0,cols).padEnd(cols,'#'));
      Object.assign(dungeon,{cols,rows});
    }
    if(field!=='prop')keep();
    render();
  };
  render();
}
