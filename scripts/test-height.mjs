import assert from 'node:assert/strict';
globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};
globalThis.sessionStorage=globalThis.localStorage;
globalThis.document={addEventListener(){},removeEventListener(){},dispatchEvent(){},querySelector:()=>null,querySelectorAll:()=>[]};
const {heightIn,reliefOf,surfaceFt,tops}=await import('../dist/pixel/relief.mjs');
const {floorBandDeckAt,floorBandGroundAt,floorBandSteepAt,normalizeFloorBands}=await import('../dist/map-walls.mjs');
const {floorWalls,floorTerrain}=await import('../dist/dungeon-generator.mjs');
const {platformBands}=await import('../dist/dungeon-platforms.mjs');
const {elevationLabel,setAltitude,walkSurfaceAt,hasHighGround}=await import('../dist/elevation.mjs');
const {approachPath,makeActor,newBattle}=await import('../dist/combat.mjs');
const {floorMap}=await import('../dist/floor-map.mjs');
const {heightTestFloor}=await import('../dist/height-test-floor.mjs');

// The shape of a sloping square: its middle is its band's height, its ends meet the squares either side.
{
  const ramp={ft:2.5,way:'e',kind:'ramp'};
  assert.equal(heightIn(ramp,0,.5),0);assert.equal(heightIn(ramp,.5,.5),2.5);assert.equal(heightIn(ramp,1,.5),5);
  assert.equal(heightIn({ft:2.5,way:'w'},0,0),5);assert.equal(heightIn({ft:2.5,way:'n'},0,0),5);assert.equal(heightIn({ft:2.5,way:'s'},0,1),5);
  assert.equal(heightIn(undefined,.5,.5),0);assert.equal(heightIn({ft:10},0,0),10);
  // A stair is level treads that end at the height of the square above.
  const stair=tops({ft:7.5,way:'e',kind:'stairs'});
  assert.equal(stair.length,4);
  assert.deepEqual(stair.map(tread=>tread.ft[0]),[6.25,7.5,8.75,10]);
  assert.deepEqual([stair[0].x0,stair[3].x1],[0,1]);
  assert.equal(tops({ft:7.5,way:'w',kind:'stairs'}).at(-1).x0,0);
}

const floor=heightTestFloor(),map=floorMap(floor,{module:'Delve',key:'delve-heighttest'});
const height=new Map(floor.platforms.flatMap(platform=>platform.cells.map(cell=>[cell.x+':'+cell.z,cell])));
// The bands say what the plan says, half steps and steepness with them, and survive being read back.
for(const walls of [floorWalls(floor),{floorBands:normalizeFloorBands(floorWalls(floor).floorBands)}])for(const [key,cell] of height){
  const [x,z]=key.split(':').map(Number);
  assert.equal(floorBandGroundAt(walls,x,z),cell.ft,'ground at '+key);
  assert.equal(floorBandSteepAt(walls,x,z),Boolean(cell.steep),'steepness at '+key);
}
assert.ok(platformBands(floor.platforms).every(band=>band.cells.length));
// The drawn surface meets itself: up the stair and onto the gallery with no jump.
const relief=reliefOf(floor.platforms);
assert.ok(surfaceFt(relief,6.5,4.999)<.01);assert.equal(surfaceFt(relief,6.5,4),5);assert.equal(surfaceFt(relief,6.5,3),10);
assert.ok(Math.abs(surfaceFt(relief,4.999,9.5)-5)<.01);
// Nothing stands on a square that is rock, and no square is raised twice.
assert.equal(height.size,floor.platforms.reduce((sum,platform)=>sum+platform.cells.length,0));
for(const key of height.keys()){const [x,z]=key.split(':').map(Number);assert.notEqual(floor.grid[z][x],'#');}

// Walking it.
const stand=(x,y)=>{
  const hero=makeActor({id:'hero',name:'Hero',side:'party',hp:20,maxHp:20,speed:30,x,y});
  const battle=newBattle();
  Object.assign(battle,{actors:[hero],wallData:structuredClone(map.wallData),terrain:floorTerrain(floor)});
  return {hero,battle};
};
const way=(from,to)=>{const {hero,battle}=stand(...from);return approachPath(battle,hero,map,cell=>cell.x===to.x&&cell.y===to.y,{budget:200});};
// Up the stair to the gallery, one rise at a time, at the ordinary price.
{
  const path=way([6,5],{x:6,y:2});
  assert.ok(path,'the gallery can be walked to by the stair');
  assert.equal(path.cost,15,'a stair costs nothing extra');
}
// Straight from the floor beneath it, ten feet is a wall: the way goes round by the stair.
{
  const path=way([8,3],{x:8,y:2});
  assert.ok(path&&path.path.length>1,'the gallery is not stepped onto from below');
  assert.ok(path.path.some(step=>step.y===3&&(step.x===6||step.x===7)),'the way up is the stair');
}
// The rock shelf is reached by its ladder and no other way.
{
  const up=way([13,6],{x:13,y:5});
  assert.equal(up.cost,20,'ten feet of ladder costs twenty');
  assert.equal(up.path.at(-1).climb,'height-test:ladder');
  const {hero,battle}=stand(13,6);
  battle.structures={'climb:height-test:ladder':{hp:0}};
  assert.equal(approachPath(battle,hero,map,cell=>cell.x===13&&cell.y===5,{budget:200}),null,'a burned ladder leads nowhere');
}
// The scramble costs double going up, and nothing extra coming down.
{
  const up=way([6,9],{x:3,y:9}),down=way([3,9],{x:6,y:9});
  assert.equal(up.cost,25,'two steep squares, then the top');
  assert.equal(down.cost,15);
  // The mound has no other way up.
  assert.ok(way([3,7],{x:3,y:8}).path.some(step=>step.x===4&&step.y===9),'round by the scramble');
}
// The ramp and the dais.
assert.equal(way([7,7],{x:9,y:7}).cost,10);
// Height is an advantage from the gallery, not from the first stair.
{
  const {hero,battle}=stand(8,2),foe=makeActor({id:'foe',name:'Foe',hp:5,maxHp:5,x:8,y:6});
  battle.actors.push(foe);
  assert.ok(hasHighGround(battle,hero,foe));
  Object.assign(hero,{x:6,y:4});
  assert.ok(!hasHighGround(battle,hero,foe));
}
// Creatures in the plan are told apart by their ids.
assert.equal(new Set(floor.foes.map(foe=>foe.id)).size,floor.foes.length);
assert.ok(floor.foes.every(foe=>foe.id));
// Standing on a half step is standing on the ground, and altitude counts in fives above it.
{
  const {hero,battle}=stand(6,4);
  assert.equal(walkSurfaceAt(battle,6,4,0),2.5);
  assert.equal(elevationLabel(battle,hero),'2.5 ft up');
  setAltitude(battle,map,hero,0);
  assert.equal(hero.altitudeFt??0,0,'not floating, not sunk');
  setAltitude(battle,map,hero,10,{force:true});
  assert.equal(hero.altitudeFt,10);
}

// Ladders, ropes and rock.
const {climbRock,moveToken,exploreToken,distanceFt,joinInitiative,settleHeights}=await import('../dist/combat.mjs');
const {climbStructure,strikeStructure,structureAt}=await import('../dist/structures.mjs');
const {climbsAt}=await import('../dist/climbing.mjs');
{
  // Walking a ladder is not a fall, either way.
  const {hero,battle}=stand(13,6);
  exploreToken(battle,hero,13,5,map);
  assert.deepEqual([hero.x,hero.y,hero.hp,hero.absoluteAltitudeFt],[13,5,20,10],'up the ladder');
  exploreToken(battle,hero,13,6,map);
  assert.deepEqual([hero.x,hero.y,hero.hp,hero.absoluteAltitudeFt],[13,6,20,0],'and down it unhurt');
  // Somebody carrying a body has no hands for it.
  hero.dragging='a-body';
  assert.equal(approachPath(battle,hero,map,cell=>cell.x===13&&cell.y===5,{budget:200}),null);
}
{
  // Bare rock is a check; a climbing speed just walks it.
  const {hero,battle}=stand(2,11);
  assert.equal(approachPath(battle,hero,map,cell=>cell.x===2&&cell.y===10&&!cell.previous?.climb,{budget:10}),null,'nobody strolls up rock');
  const made=climbRock(battle,hero,'height-test:rock',map,()=>.95);
  assert.ok(made.made);assert.deepEqual([hero.x,hero.y,hero.absoluteAltitudeFt],[2,10,10]);
  climbRock(battle,hero,'height-test:rock',map,()=>.95);
  assert.deepEqual([hero.x,hero.y,hero.absoluteAltitudeFt],[2,11,0]);
  // A near miss goes nowhere; a bad one on the way up hurts.
  climbRock(battle,hero,'height-test:rock',map,()=>.3);
  assert.deepEqual([hero.y,hero.hp],[11,20]);
  climbRock(battle,hero,'height-test:rock',map,()=>0);
  assert.equal(hero.y,11);assert.ok(hero.hp<20,'a slip from the face is a fall');
  const spider=makeActor({id:'spider',name:'Spider',hp:5,maxHp:5,speed:30,climbSpeed:30,x:2,y:11});
  battle.actors=[spider];
  assert.equal(approachPath(battle,spider,map,cell=>cell.x===2&&cell.y===10,{budget:200}).cost,10,'a climber pays only the height');
}
{
  // A ladder is an object: it can be found by a click and cut down.
  const {hero,battle}=stand(13,6);
  const found=structureAt(battle,map,battle.wallData,13.5,6);
  assert.equal(found?.kind,'ladder');assert.equal(found.ac,15);assert.ok(found.vulnerable.includes('fire'));
  battle.structures={[found.id]:{hp:1}};
  hero.attacks=[];
  strikeStructure(battle,map,hero,climbStructure(battle,battle.wallData.climbs[0]),{name:'Axe',bonus:20,damage:'3d6',type:'slashing'},()=>.9);
  assert.equal(climbsAt(battle,13,6).length,0);
  assert.equal(climbStructure(battle,battle.wallData.climbs[0]),null);
}

// Loot and everything else you reach for, at every height.
const {takeLoot,openChest,withinReach,withinChestReach}=await import('../dist/world-interactions.mjs');
const {dropItems}=await import('../dist/item-exchange.mjs');
const {gather,lootLying}=await import('../dist/delve-objects.mjs');
{
  const open=(x,z)=>floor.grid[z]?.[x]==='.';
  let dropped=0;
  // On every square of the room, what one character puts down another standing there, or beside it
  // on the same level, can pick up.
  for(let z=0;z<floor.rows;z++)for(let x=0;x<floor.cols;x++){
    if(!open(x,z))continue;
    const {hero,battle}=stand(x,z);
    hero.items=[{name:'Rope',quantity:1}];hero.currency={gp:2};
    const bag=dropItems(battle,hero,{items:[{name:'Rope',quantity:1}],currency:{gp:2}});
    settleHeights(battle);
    const other=makeActor({id:'other',name:'Other',side:'party',hp:20,maxHp:20,speed:30,x,y:z,items:[],currency:{}});
    battle.actors.push(other);
    assert.ok(withinChestReach(battle,other,bag,map),'reach on the square '+x+','+z);
    takeLoot(battle,other,bag,map);
    assert.equal(other.items[0]?.name,'Rope','picked up at '+x+','+z);dropped++;
  }
  assert.ok(dropped>100);
}
{
  // Walking up to loose loot on the gallery or the shelf picks it up; the foot of the ledge does not.
  for(const [spot,from,below] of [[[5,2],[4,2],[5,3]],[[14,5],[13,5],[14,6]]]){
    const {hero,battle}=stand(...below);
    hero.items=[];hero.currency={};
    battle.markers=[{id:'purse',type:'treasure',drop:true,name:'Purse',x:spot[0],y:spot[1],lootInitialized:true,looted:false,items:[{name:'Potion',quantity:1}],lootCurrency:{}}];
    assert.equal(gather(battle,map,hero),0,'not from below at '+below);
    Object.assign(hero,{x:from[0],y:from[1]});
    assert.equal(gather(battle,map,hero),1,'gathered beside it at '+from);
    assert.equal(lootLying(battle,map).length,0);
  }
}
{
  // A monster that has never moved is still up on the gallery: its height counts, and so does its body.
  const {hero,battle}=stand(6,2);
  const foe=makeActor({id:'still',name:'Still',hp:7,maxHp:7,x:7,y:2});
  battle.actors.push(foe);
  settleHeights(battle);
  assert.equal(distanceFt(hero,foe),5,'side by side on the gallery');
  Object.assign(hero,{x:8,y:3,absoluteAltitudeFt:0});
  Object.assign(foe,{x:8,y:2});settleHeights(battle);
  assert.equal(distanceFt(hero,foe),10,'ten feet up is out of reach from the floor');
  Object.assign(foe,{dead:true,hp:0,loot:[{name:'Bone',quantity:1}]});delete foe.absoluteAltitudeFt;
  assert.ok(!withinReach(battle,hero,foe,map));
  Object.assign(hero,{x:8,y:1});hero.items=[];
  assert.ok(withinReach(battle,hero,foe,map),'the body is within reach up there');
  takeLoot(battle,hero,foe,map);
  assert.equal(foe.loot.filter(item=>item.quantity>0).length,0);
}
{
  // The chest on the shelf: not from the floor beneath, yes from beside it.
  const {hero,battle}=stand(14,6);
  const chest={id:'shelf-chest',type:'treasure',name:'Chest',x:14,y:4,sealed:true,lootInitialized:true,items:[{name:'Gem',quantity:1}],lootCurrency:{}};
  battle.markers=[chest];hero.items=[];
  assert.ok(!withinChestReach(battle,hero,chest,map));
  Object.assign(hero,{x:13,y:4});
  openChest(battle,hero,chest,map);
  assert.ok(!chest.sealed);assert.equal(hero.items[0].name,'Gem');
  // A dais is one step up: a chest on it opens from the floor beside it.
  const low={id:'dais-chest',type:'treasure',x:9,y:6};
  Object.assign(hero,{x:9,y:5});
  assert.ok(withinChestReach(battle,hero,low,map));
}
{
  // Clicking loot up there from across the room finds a way to it, ladder and all.
  const {approachForInteract}=await import('../dist/combat.mjs');
  const {hero,battle}=stand(8,10);
  const bag={id:'far',type:'treasure',drop:true,x:14,y:5,lootInitialized:true,looted:false,items:[{name:'Coin',quantity:1}],lootCurrency:{}};
  battle.markers=[bag];hero.items=[];
  approachForInteract(battle,hero,map,who=>withinChestReach(battle,who,bag,map));
  assert.ok(withinChestReach(battle,hero,bag,map),'walked and climbed into reach');
  assert.equal(hero.absoluteAltitudeFt,10);
}

// Every generated floor: whatever can be picked up, opened or used has a square to do it from that can be walked to.
{
  const {generateFloor}=await import('../dist/dungeon-generator.mjs');
  const themes=[(await import('../dist/dungeon-rooms-keep.mjs')).keep,(await import('../dist/dungeon-rooms-underdark.mjs')).underdark,(await import('../dist/dungeon-rooms-forge.mjs')).forge];
  let things=0;
  for(const theme of themes)for(let seed=1;seed<=60;seed++){
    const plan=generateFloor({theme,seed,levels:[3,3,3,3]}),walls=floorWalls(plan),battle={wallData:walls,features:[],terrain:{}};
    const ground=(x,z)=>floorBandGroundAt(walls,x,z)??0,open=(x,z)=>(plan.grid[z]?.[x]??'#')!=='#';
    const seen=new Set([plan.start[0].join(',')]),queue=[plan.start[0]],crossed=new Set();
    while(queue.length){
      const [x,z,over]=queue.pop(),here=over?floorBandDeckAt(walls,x,z):ground(x,z);
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const nx=x+dx,nz=z+dz,key=nx+','+nz,deck=floorBandDeckAt(walls,nx,nz);
        if(!open(nx,nz)||'pf'.includes(plan.grid[nz][nx]))continue;
        // Up on a bridge is a second place on the same square.
        if(deck!=null&&Math.abs(deck-here)<=5&&(over||here>ground(nx,nz)+5)){
          if(!crossed.has(key)){crossed.add(key);queue.push([nx,nz,true]);}
          continue;
        }
        if(seen.has(key)||Math.abs(ground(nx,nz)-here)>5)continue;
        seen.add(key);queue.push([nx,nz]);
      }
      // Ladders, ropes and lifts count; bare rock never may be the only way.
      if(!over)for(const {link,to} of climbsAt(battle,x,z)){
        const key=to.x+','+to.y;
        if(link.kind==='rock'||seen.has(key))continue;
        seen.add(key);queue.push([to.x,to.y]);
      }
    }
    for(const thing of [...plan.chests,...(plan.fixtures??[])]){
      const target={x:thing.x,y:thing.z};things++;
      const usable=[-1,0,1].some(dx=>[-1,0,1].some(dz=>seen.has((thing.x+dx)+','+(thing.z+dz))&&
        withinChestReach(battle,{x:thing.x+dx,y:thing.z+dz},target,{wallData:walls})));
      assert.ok(usable,theme.id+' '+seed+': nothing can reach the '+(thing.kind??'chest')+' at '+thing.x+','+thing.z);
    }
  }
  assert.ok(things>500);
}
// Edges and falls.
{
  const {jumpToken,dropDown,ledgeDrops,jumpLandingCells}=await import('../dist/combat.mjs');
  const {forcedMove}=await import('../dist/forced-movement.mjs');
  const board={...map,pixel:true};
  {
    // A leap clears gaps; it does not scale a ten-foot wall.
    const {hero,battle}=stand(8,3);
    hero.abilities={...hero.abilities,str:18};
    const reach=jumpLandingCells(battle,hero,board);
    assert.ok(reach.length,'there is somewhere to jump');
    assert.ok(!reach.some(cell=>cell.y<=2&&cell.x>=4),'but not up onto the gallery');
    assert.ok(jumpLandingCells(battle,{...hero,x:8,y:7},board).some(cell=>cell.x>=9&&cell.x<=11),'a five-foot dais is in reach');
  }
  {
    // Jumping off the gallery hurts, whether it is a leap or a step off the edge.
    const {hero,battle}=stand(8,2);
    jumpToken(battle,hero,8,4,board);
    assert.deepEqual([hero.x,hero.y,hero.absoluteAltitudeFt??0],[8,4,0]);
    assert.ok(hero.hp<20&&hero.prone,'a ten-foot jump down is a fall');
  }
  {
    const {hero,battle}=stand(8,2);
    const [to]=ledgeDrops(battle,hero,board);
    assert.deepEqual([to.x,to.y,to.height],[8,3,10]);
    dropDown(battle,hero,to.x,to.y,board,()=>.5);
    assert.deepEqual([hero.x,hero.y,hero.absoluteAltitudeFt??0,hero.hp,hero.prone],[8,3,0,16,true]);
    assert.equal(ledgeDrops(battle,hero,board).length,0,'nothing to drop off from the floor');
    assert.throws(()=>dropDown(battle,hero,8,4,board),/no drop/);
  }
  {
    // In a fight it is five feet of movement.
    const {hero,battle}=stand(8,2),foe=makeActor({id:'foe',name:'Foe',hp:30,maxHp:30,side:'hostile',x:2,y:6});
    battle.actors.push(foe);
    Object.assign(battle,{round:1,turn:0,order:['hero','foe'],spent:0});
    dropDown(battle,hero,8,3,board,()=>.5);
    assert.deepEqual([hero.y,hero.hp,battle.spent],[3,16,5]);
  }
  const shoved=(others=[])=>{
    const {hero,battle}=stand(8,1);
    const foe=makeActor({id:'foe',name:'Skeleton',hp:30,maxHp:30,x:8,y:2});
    battle.actors.push(foe,...others);
    return {hero,battle,foe};
  };
  {
    const {hero,battle,foe}=shoved();
    assert.equal(forcedMove(battle,foe,hero,5,board,{random:()=>.5}),5);
    assert.deepEqual([foe.x,foe.y,foe.hp,foe.prone,foe.absoluteAltitudeFt??0],[8,3,26,true,0]);
  }
  for(const [roll,hit] of [[.4,true],[.99,false]]){
    // Onto somebody: they dodge, or both take half. Either way the one who fell lands beside them.
    const under=makeActor({id:'under',name:'Under',hp:20,maxHp:20,side:'party',x:8,y:3});
    const {hero,battle,foe}=shoved([under]);
    assert.equal(forcedMove(battle,foe,hero,5,board,{random:()=>roll}),5,'shoved onto them');
    assert.ok(foe.prone&&(foe.x!==8||foe.y!==3)&&Math.max(Math.abs(foe.x-8),Math.abs(foe.y-3))===1,'lands beside');
    assert.equal(foe.absoluteAltitudeFt??0,0);
    assert.equal(Boolean(under.prone),hit);
    assert.equal(under.hp<20,hit);
  }
  {
    // Nobody is pushed up a wall, and a shove on the flat is still a shove.
    const {hero,battle,foe}=shoved();
    Object.assign(hero,{x:8,y:4});Object.assign(foe,{x:8,y:3});
    assert.equal(forcedMove(battle,foe,hero,5,board),0);
  }
}
// Seeing: ground that stands above the line between two pairs of eyes is in the way, both ways round.
{
  const {lineClear,canSee}=await import('../dist/combat.mjs');
  const {visionData}=await import('../dist/dynamic-fog.mjs');
  const board={...map,pixel:floor};
  const sees=(a,b)=>{
    const {hero,battle}=stand(...a),other=makeActor({id:'other',name:'Other',hp:5,maxHp:5,x:b[0],y:b[1]});
    battle.actors.push(other);
    const forth=lineClear(battle,hero,other,board,{vision:true}),back=lineClear(battle,other,hero,board,{vision:true});
    assert.equal(forth,back,'the same both ways between '+a+' and '+b);
    assert.equal(lineClear(battle,hero,other,board),forth,'no shooting what cannot be seen');
    return forth;
  };
  assert.ok(sees([8,3],[8,2]),'the one at the edge is in view from below');
  assert.ok(!sees([8,3],[8,1]),'but not the one standing back from it');
  assert.ok(sees([8,9],[8,1]),'from well back, the look clears the ledge');
  assert.ok(!sees([1,9],[4,8]),'the mound hides what is behind it');
  assert.ok(sees([8,2],[8,6]),'from the gallery edge the floor is in plain view');
  assert.ok(!sees([8,1],[8,3]),'from back on the gallery the foot of the ledge is not');
  assert.ok(sees([7,7],[14,7]),'a five-foot dais is looked over');
  assert.ok(sees([6,5],[6,2]),'a stair does not block the way up it');
  // Flat maps, and painted ones with heights of their own, are as they were.
  {
    const {hero,battle}=stand(8,3),other={x:8,y:1};
    assert.ok(lineClear(battle,hero,other,map.pixel?{...map,pixel:undefined}:map,{vision:true}));
  }
  // The fog follows the same rule.
  const {hero,battle}=stand(8,3);
  hero.side='party';
  const seen=visionData(battle,board).all;
  assert.ok(seen.has('8:2')&&!seen.has('8:1'),'fog stops at the ledge');
  assert.ok(seen.has('8:6'));
}
// Monsters use the height.
{
  const {tryDrop,tryPerch,tryPullUp}=await import('../dist/enemy-tactics.mjs');
  const {climbLinks}=await import('../dist/climbing.mjs');
  const {distanceFt,startInitiative}=await import('../dist/combat.mjs');
  const {lowerGroundAt}=await import('../dist/elevation.mjs');
  const fight=(foeAt,heroAt,foeExtra={})=>{
    const {hero,battle}=stand(...heroAt);
    const foe=makeActor({id:'foe',name:'Foe',side:'hostile',hp:30,maxHp:30,speed:30,intelligence:10,initiative:30,x:foeAt[0],y:foeAt[1],
      attacks:[{name:'Shortbow',bonus:4,damage:'1d6+2',type:'piercing',normalRange:80,longRange:320}],...foeExtra});
    hero.initiative=1;
    battle.actors.push(foe);
    startInitiative(battle,()=>.5,null,map);
    return {hero,foe,battle};
  };
  const ft=(battle,actor)=>lowerGroundAt(battle,actor.x,actor.y);
  {
    // A shooter at the head of the ladder hauls it up, and it is back a round later.
    const {hero,foe,battle}=fight([13,5],[12,7]);
    const ladder=()=>climbLinks(battle).some(link=>link.kind==='ladder');
    assert.ok(tryPullUp(battle,map,foe,[hero]));
    assert.ok(!ladder()&&battle.bonusUsed,'up it comes, for the bonus action');
    assert.equal(approachPath(battle,hero,map,cell=>cell.x===13&&cell.y===5,{budget:500}),null,'nothing else reaches the shelf');
    foe.hp=0;assert.ok(ladder(),'nobody left to hold it');foe.hp=30;
    const round=battle.round;
    battle.round=0;assert.ok(ladder(),'the fight is over');
    battle.round=round+2;assert.ok(ladder(),'it drops back');
    battle.bonusUsed=false;
    assert.ok(!tryPullUp(battle,map,foe,[hero]),'once a fight is enough');
  }
  {
    // Nobody pulls up a ladder with the party already at the top of it.
    const {hero,foe,battle}=fight([13,5],[14,5]);
    assert.ok(!tryPullUp(battle,map,foe,[hero]));
  }
  {
    // A brute with no way to walk there jumps down and gets up again.
    const {hero,foe,battle}=fight([9,2],[9,4],{attacks:[{name:'Club',bonus:4,damage:'1d6+2',type:'bludgeoning',reach:5}]});
    assert.ok(tryDrop(battle,map,foe,cell=>distanceFt(cell,hero)<=5,()=>false,()=>.5));
    assert.equal(ft(battle,foe),0);
    assert.ok(distanceFt(foe,hero)<=5&&foe.hp<30&&!foe.prone,'down, hurt and back on its feet');
  }
  {
    // One that can walk there does.
    const {hero,foe,battle}=fight([9,2],[9,4]);
    assert.ok(!tryDrop(battle,map,foe,cell=>distanceFt(cell,hero)<=5,()=>true,()=>.5));
  }
  {
    // A shooter that can get above the party does so before it shoots.
    const {hero,foe,battle}=fight([8,5],[8,10]);
    assert.equal(ft(battle,foe),0);
    assert.ok(tryPerch(battle,map,foe,[hero],foe.attacks,cell=>distanceFt(cell,hero)<=80));
    assert.ok(ft(battle,foe)>ft(battle,hero),'it took the high ground');
  }
}
console.log('height ok');
