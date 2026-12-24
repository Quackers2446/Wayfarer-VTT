// The live arena: free movement, cooldowns, and monsters that use their own turn logic without walking by it.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {delveMap,seedDelve} from '../dist/delve.mjs';
import {createArena,ROUND,spellCooldown,WINDUP} from '../dist/arena-sim.mjs';
import {lowerGroundAt} from '../dist/elevation.mjs';

const {monsters}=JSON.parse(await readFile(new URL('../dist/rest-encounters.json',import.meta.url),'utf8'));

// A fixed stream, so a run is the same every time.
let seed=918273645;
const random=()=>(seed=(seed*48271)%2147483647)/2147483647;
const spell=(name,level)=>({name,key:name.toLowerCase(),level,edition:'2014',prepared:true});

async function arena(theme='keep',extra={}){
  const map=delveMap({plan:{id:'0123456789abcdef',seed:4242,step:-1,theme},levels:[3]});
  const hero=makeActor({id:'party:test',name:'Aria',side:'party',resolveDeath:true,hp:200,maxHp:200,ac:16,speed:30,proficiency:2,level:3,
    ability:{str:3,dex:2,con:2,int:3,wis:1,cha:0},saves:{},spellAbility:3,spellDC:13,spellAttack:5,slots:{1:{current:4,maximum:4},2:{current:2,maximum:2}},
    attacks:[{name:'Longsword',bonus:20,damage:'1d8+3',type:'slashing',reach:5},{name:'Longbow',bonus:20,damage:'1d8+2',type:'piercing',normalRange:150,longRange:600}],
    spells:[spell('Fire Bolt',0),spell('Magic Missile',1),spell('Misty Step',2)],...extra});
  const battle={...newBattle(),actors:[hero]};
  await seedDelve(map,battle,monsters);
  // Lit throughout: these checks are about the arena, and which rooms are dark varies with the floor plan.
  battle.wallData.sceneLighting={mode:'authored',ambient:'bright',regions:{},sources:[]};
  return {map,battle,hero,game:createArena({map,battle,heroId:hero.id,random})};
}
const run=(game,seconds,input)=>{for(let t=0;t<seconds;t+=.05)game.update(.05,input);};
const free=(map,x,y)=>!['#','p','f','~'].includes(map.pixel.grid[y]?.[x]??'#');
/** Pointing the mouse at a creature, and directly away from it. */
const at=foe=>({x:foe.x,y:foe.y});
const away=(hero,foe)=>({x:2*hero.x-foe.x,y:2*hero.y-foe.y});
/** A foe with an open square beside it, the hero put on that square. */
function beside({map,battle,game,hero}){
  for(const foe of battle.actors.filter(actor=>actor.side==='hostile'))for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){
    const x=foe.x+dx,y=foe.y+dy;
    // The same level as the foe: a square across a ledge is not beside it.
    if(!free(map,x,y)||lowerGroundAt(battle,x,y)!==lowerGroundAt(battle,foe.x,foe.y)||battle.actors.some(other=>other!==hero&&other.x===x&&other.y===y))continue;
    game.place(hero.id,x,y);
    return foe;
  }
  throw Error('No foe has room beside it.');
}

// Movement is free: fractions of a square, stopped by walls, and no turn is ever left running.
{
  const {map,battle,hero,game}=await arena();
  const start={...game.positions.get(hero.id)};
  game.update(.05,{x:1,y:0});
  const after=game.positions.get(hero.id);
  assert.ok(after.x>start.x&&after.x-start.x<.5,'a small step, not a square');
  for(const input of [{x:1,y:0},{x:-1,y:0},{x:0,y:1},{x:0,y:-1},{x:1,y:1}]){
    run(game,3,input);
    assert.ok(free(map,hero.x,hero.y),'never inside a wall');
    const at=game.positions.get(hero.id);
    assert.ok(Math.round(at.x)===hero.x&&Math.round(at.y)===hero.y,'the rules square follows the figure');
  }
  assert.equal(battle.round,0);
  assert.deepEqual(battle.order,[]);
  assert.ok(game.seen.size>0);
}

// Weapons: one swing, then a wait, then another. A miss of the key while waiting costs nothing.
{
  const world=await arena(),{hero,game}=world,foe=beside(world);
  const sword=game.actions().find(entry=>entry.name==='Longsword');
  assert.ok(sword,'weapons are on the bar');
  const before=foe.hp;
  const first=game.use(sword.id,at(foe));
  assert.ok(first.ok,first.message);
  assert.ok(foe.hp<before,'it landed');
  assert.equal(game.use(sword.id,at(foe)).waiting,true);
  assert.ok(Math.abs(game.cooldown(sword).left-ROUND)<.01,'one swing a round without Extra Attack');
  run(game,ROUND+.2);
  assert.equal(game.cooldown(sword).left,0);
  if(game.foes().includes(foe))assert.ok(game.use(sword.id,at(foe)).ok);
}

// Extra Attack means twice the pace.
{
  const world=await arena('keep',{swings:2}),{game}=world,foe=beside(world);
  const sword=game.actions().find(entry=>entry.name==='Longsword');
  assert.ok(game.use(sword.id,at(foe)).ok);
  assert.ok(Math.abs(game.cooldown(sword).left-ROUND/2)<.01);
}

// Spells spend the same slots they always did, and the bigger ones rest longer.
{
  const world=await arena(),{hero,game}=world,foe=beside(world);
  const by=name=>game.actions().find(entry=>entry.name===name);
  assert.ok(by('Fire Bolt')&&by('Magic Missile')&&by('Misty Step'));
  const bolt=game.use(by('Fire Bolt').id,at(foe));
  assert.ok(bolt.ok,bolt.message);
  run(game,ROUND+.2);
  const target=game.foes().find(other=>other===foe)??beside(world);
  const before=target.hp;
  const missile=game.use(by('Magic Missile').id,at(target));
  assert.ok(missile.ok,missile.message);
  assert.equal(target.hp,before,'the darts are still in the air');
  run(game,.5);
  assert.equal(hero.slots[1].current,3,'a slot was spent');
  assert.ok(target.hp<before);
  run(game,ROUND+.2);
  assert.ok(game.cooldown(by('Magic Missile')).left>0,'still resting after the shared wait is over');
  assert.equal(game.cooldown(by('Fire Bolt')).left,0,'while cantrips are ready');
  run(game,spellCooldown(1));
  assert.equal(game.cooldown(by('Magic Missile')).left,0);
}

// A spell the engine refuses costs nothing.
{
  const world=await arena('keep',{slots:{1:{current:0,maximum:4}}}),{game}=world,foe=beside(world);
  const missile=game.actions().find(entry=>entry.name==='Magic Missile');
  if(missile){
    const result=game.use(missile.id,at(foe));
    assert.equal(result.ok,false);
    assert.ok(result.message);
    assert.equal(game.cooldown(missile).left,0);
  }
}

// Monsters wake, show the swing coming, and hit with their own attacks.
{
  const world=await arena(),{hero,game}=world,foe=beside(world);
  run(game,.3);
  assert.ok(game.awake(foe.id));
  let warned=false;
  for(let t=0;t<30&&hero.hp===hero.maxHp;t+=.05){game.update(.05);warned||=game.windup(foe.id)>0&&game.windup(foe.id)<=WINDUP;}
  assert.ok(warned,'the swing was shown first');
  assert.ok(hero.hp<hero.maxHp,'and it hurt');
  assert.ok(!foe.halted,'walking is only switched off for the length of the swing');
}

// A monster that has noticed the hero walks up on its own, round walls, without spending a turn's movement.
{
  const world=await arena(),{map,game,hero,battle}=world,foe=beside(world);
  run(game,.3);
  const home={x:hero.x,y:hero.y};
  // Back away two squares along open floor.
  const back=[[-1,0],[1,0],[0,-1],[0,1]].map(([x,y])=>({x:x*3,y:y*3})).find(d=>[1,2,3].every(i=>free(map,home.x+d.x/3*i,home.y+d.y/3*i)&&!battle.actors.some(a=>a!==hero&&a.x===home.x+d.x/3*i&&a.y===home.y+d.y/3*i)));
  if(back){
    game.place(hero.id,home.x+back.x,home.y+back.y);
    const far=Math.hypot(game.positions.get(foe.id).x-hero.x,game.positions.get(foe.id).y-hero.y);
    run(game,2);
    assert.ok(Math.hypot(game.positions.get(foe.id).x-hero.x,game.positions.get(foe.id).y-hero.y)<far,'it closed in');
  }
}

// At 0 hit points the death saves roll themselves, and it ends the run one way or the other.
{
  const world=await arena('keep',{hp:1,maxHp:30,ac:1}),{hero,game}=world;
  beside(world);
  for(let t=0;t<120&&game.state.status==='playing';t+=.05)game.update(.05);
  assert.ok(hero.dead||hero.stable||hero.hp>0);
  if(hero.hp===0)assert.equal(game.state.status,'fallen');
}

// The Underdark runs too, and beating everyone ends it.
{
  const {battle,game}=await arena('underdark');
  for(const actor of battle.actors.filter(actor=>actor.side==='hostile')){actor.hp=0;actor.dead=true;}
  game.update(.05);
  assert.equal(game.state.status,'won');
}

// A grapple takes the place of a swing, a reaction is never hand-cast, and nobody keeps "joining initiative".
{
  const world=await arena('keep',{spells:[spell('Fire Bolt',0),{...spell('Shield',1),timing:'reaction'}]}),{battle,game}=world,foe=beside(world);
  assert.ok(!game.actions().some(entry=>entry.mode==='spell'&&entry.name==='Shield'));
  assert.ok(!game.actions().some(entry=>/^maneuver:(ready|help)/.test(entry.actionId??'')));
  const grapple=game.actions().find(entry=>entry.actionId==='maneuver:grapple');
  const result=game.use(grapple.id,at(foe));
  assert.ok(result.ok,result.message);
  assert.ok(game.cooldown(grapple).left>0);
  run(game,ROUND+.2);
  const bolt=game.actions().find(entry=>entry.name==='Fire Bolt');
  game.use(bolt.id,at(beside(world)));
  assert.ok(!battle.log.some(line=>line.includes('joins initiative')));
}

// Spiritual Weapon stays in the world, is swung with the bonus action, and nothing attacks it.
{
  const world=await arena('keep',{spells:[spell('Spiritual Weapon',2)]}),{battle,hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  const cast=game.use(game.actions().find(entry=>entry.name==='Spiritual Weapon').id,at(foe));
  assert.ok(cast.ok,cast.message);
  const weapon=battle.actors.find(actor=>actor.spectralWeapon||actor.summoner===hero.id);
  assert.ok(weapon&&game.positions.has(weapon.id));
  const strike=game.actions().find(entry=>entry.mode==='summon');
  assert.ok(strike,'it has a strike of its own on the bar');
  run(game,ROUND*3);
  assert.ok(battle.actors.includes(weapon),'still there three rounds on');
  const before=foe.hp;
  let landed=false;
  for(let tries=0;tries<6&&!landed;tries++){
    const result=game.use(strike.id,at(foe));
    assert.ok(result.ok,result.message);
    landed=foe.hp<before;
    assert.equal(game.use(strike.id,at(foe)).waiting,true);
    run(game,ROUND+.1);
  }
  assert.ok(landed);
}

// A lasting aura keeps hurting on its own, and concentrating on it is tracked.
{
  const world=await arena('keep',{level:5,slots:{3:{current:2,maximum:2}},spells:[spell('Spirit Guardians',3)]}),{battle,hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  const cast=game.use(game.actions().find(entry=>entry.name==='Spirit Guardians').id,{});
  assert.ok(cast.ok,cast.message);
  assert.equal(hero.concentration?.name,'Spirit Guardians');
  run(game,ROUND*4);
  if(hero.concentration)assert.ok(foe.hp<900,'burned by standing in it');
}

// A creature with several attacks makes all of them in its turn, the same as at the table.
{
  const world=await arena('keep',{hp:900,maxHp:900,ac:1}),{battle,game}=world,foe=beside(world);
  foe.attacks=[{name:'Claw',bonus:20,damage:'1d4',type:'slashing',reach:5}];
  foe.multiattack=[{name:'Claw'},{name:'Claw'},{name:'Claw'}];foe.swings=3;
  delete foe.spells;
  const swings=()=>battle.log.filter(line=>line.startsWith(foe.name+' · Claw')).length;
  for(let t=0;t<40&&!swings();t+=.05)game.update(.05);
  assert.equal(swings(),3);
}

// Swings and shots go where they are pointed. Aimed away from everyone, they cost the same and hurt nobody.
{
  const world=await arena('keep',{items:[{name:'Arrows',quantity:20}]}),{battle,hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  // Nobody else is close enough to be caught by a stray.
  battle.actors=battle.actors.filter(actor=>actor===hero||actor===foe);
  const by=name=>game.actions().find(entry=>entry.name===name);
  const swing=game.use(by('Longsword').id,away(hero,foe));
  assert.ok(swing.ok,swing.message);
  assert.equal(foe.hp,900,'a swing the other way misses');
  assert.ok(game.cooldown(by('Longsword')).left>0,'and still takes its time');
  const [mark]=game.drawn();
  assert.equal(mark.kind,'swing');
  run(game,ROUND+.2);
  game.place(foe.id,foe.x,foe.y);
  const side=beside(world);
  assert.ok(game.use(by('Longsword').id,at(side)).ok);
  assert.ok(foe.hp<900,'a swing toward it lands');

  run(game,ROUND+.2);
  beside(world);
  const hurt=foe.hp,missed=game.use(by('Magic Missile').id,away(hero,foe));
  assert.equal(missed.ok,false,'darts need something ahead to seek');
  assert.equal(hero.slots[1].current,4);

  const bolt=game.use(by('Fire Bolt').id,away(hero,foe));
  assert.ok(bolt.ok,bolt.message);
  assert.equal(game.shots.length,1,'it is on its way');
  run(game,3);
  assert.equal(game.shots.length,0);
  assert.equal(foe.hp,hurt,'and it found nothing');
}

// A levelled shot that hits a wall spends its slot all the same.
{
  const world=await arena('keep',{spells:[spell('Guiding Bolt',1)]}),{battle,hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  battle.actors=battle.actors.filter(actor=>actor===hero||actor===foe);
  const cast=game.use(game.actions()[2].name==='Guiding Bolt'?game.actions()[2].id:game.actions().find(entry=>entry.name==='Guiding Bolt').id,away(hero,foe));
  assert.ok(cast.ok,cast.message);
  run(game,4);
  assert.equal(hero.slots[1].current,3);
  assert.equal(foe.hp,900);
  assert.ok(battle.log.some(line=>line.includes('hits nothing')));
}

// An arrow takes time to arrive, and one that goes wide still leaves the quiver.
{
  const world=await arena(),{battle,hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  battle.actors=battle.actors.filter(actor=>actor===hero||actor===foe);
  const bow=game.actions().find(entry=>entry.name==='Longbow');
  assert.ok(game.use(bow.id,at(foe)).ok);
  assert.equal(foe.hp,900);
  assert.equal(game.shots[0].kind,'arrow');
  run(game,.5);
  assert.ok(foe.hp<900);
  assert.ok(game.events().every(event=>!event.visual||event.action!=='Longbow'||game.state.flown.has(event.id)),'its flight is not replayed');
}

// The key bound to Spiritual Weapon swings it once it is out.
{
  const world=await arena('keep',{spells:[spell('Spiritual Weapon',2)]}),{hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=900;
  const key=game.actions().find(entry=>entry.name==='Spiritual Weapon').id;
  assert.ok(game.use(key,at(foe)).ok);
  assert.equal(game.current(key).mode,'summon');
  const slots=hero.slots[2].current;
  run(game,ROUND+.2);
  assert.ok(game.use(key,at(foe)).ok);
  assert.equal(hero.slots[2].current,slots,'no second casting');
}

// A resource-backed spell uses its feature first, then falls back to normal spell slots.
{
  const gifted={...spell('Magic Missile',1),castUsage:{resource:'gift',cost:1}};
  const world=await arena('keep',{spells:[gifted],resources:{gift:{current:1,maximum:1},pactMagic:{slotLevel:2,current:1,maximum:1}},
    slots:{3:{current:1,maximum:1}}}),{hero,game}=world,foe=beside(world);
  foe.hp=foe.maxHp=200;
  const missile=game.actions().find(entry=>entry.name==='Magic Missile');
  assert.deepEqual(game.spellPayments(missile.data).map(option=>option.kind),['uses','pact','slot']);
  assert.equal(game.slotFor(missile.data).level,0);
  assert.ok(game.use(missile.id,at(foe)).ok);
  assert.equal(game.slotFor(missile.data).kind,'pact','the feature use is reserved while the darts fly');
  run(game,.5);
  assert.equal(hero.resources.gift.current,0);
  assert.equal(hero.resources.pactMagic.current,1);
  run(game,spellCooldown(1));
  assert.ok(game.use(missile.id,at(foe)).ok);
  run(game,.5);
  assert.equal(hero.resources.pactMagic.current,0);
  assert.equal(hero.slots[3].current,1);
}

// A scroll pays for its own spell even when the hero has no slots at all.
{
  const scroll={name:'Scroll of Magic Missile',quantity:1,scroll:{name:'Magic Missile',rank:1,reference:'phb|magic missile'}};
  const world=await arena('keep',{spells:[],slots:{},items:[scroll]}),{hero,game}=world,foe=beside(world);
  const missile=game.actions().find(entry=>entry.name==='Magic Missile');
  assert.equal(game.slotFor(missile.data).kind,'scroll');
  assert.ok(game.use(missile.id,at(foe)).ok);
  run(game,.5);
  assert.equal(hero.items[0].quantity,0);
  assert.ok(!game.actions().some(entry=>entry.id===missile.id));
}

// Light targets the hero and appears as utility. An active sphere key moves it as a bonus action.
{
  const world=await arena('keep',{spells:[spell('Light',0),spell('Flaming Sphere',2)]}),{hero,game,battle,map}=world;
  const light=game.actions().find(entry=>entry.name==='Light');
  assert.equal(light.spellRole,'Utility');
  assert.ok(game.use(light.id).ok);
  assert.ok(hero.spellLights?.length);
  run(game,ROUND+.1);
  const canPlace=({x,y})=>free(map,x,y)&&!battle.actors.some(other=>other.x===x&&other.y===y);
  const [start,end]=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>[1,2].map(step=>({x:hero.x+x*step,y:hero.y+y*step})))
    .find(pair=>pair.every(canPlace));
  const sphere=game.actions().find(entry=>entry.name==='Flaming Sphere');
  const cast=game.use(sphere.id,start);
  assert.ok(cast.ok,cast.message);
  assert.equal(game.current(sphere.id).timing,'bonus');
  const afterCast=hero.slots[2].current;
  const move=game.use(sphere.id,end);
  assert.ok(move.ok,move.message);
  assert.deepEqual(battle.spellZones.find(zone=>zone.name==='Flaming Sphere').square,end);
  assert.equal(hero.slots[2].current,afterCast);
}

// A wall cast has two distinct endpoints, even though Arena uses a single aim point.
{
  const world=await arena('keep',{spells:[spell('Wall of Fire',4)],slots:{4:{current:1,maximum:1}}}),{hero,game,battle,map}=world;
  const target=[[1,0],[-1,0],[0,1],[0,-1]].map(([x,y])=>({x:hero.x+x,y:hero.y+y}))
    .find(({x,y})=>free(map,x,y)&&[[-1,0],[1,0],[0,-1],[0,1]].filter(([dx,dy])=>free(map,x+dx,y+dy)).length>=3);
  const wall=game.actions().find(entry=>entry.name==='Wall of Fire');
  const result=game.use(wall.id,target);
  assert.ok(result.ok,result.message);
  const zone=battle.spellZones.find(zone=>zone.name==='Wall of Fire');
  assert.notDeepEqual(zone.square,zone.end);
  assert.ok(zone.cells.length>1);
  assert.equal(hero.slots[4].current,0);
}

console.log('arena ok');
