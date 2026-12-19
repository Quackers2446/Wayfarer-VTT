import {reactToFalling} from "./reactions.mjs";
import {dungeonObjects as objects} from './adventure-library/wdmm/level-1-puzzles.mjs';
import {DEMIPLANE_AREA,undermountainMap} from './adventure-library/wdmm/dungeon-level.mjs';
import {matchesDungeonDoor} from './adventure-library/wdmm/level-1-doors.mjs';
import {arcaneLanding} from './adventure-library/wdmm/arcane-landing.mjs';
import {registerAdventureHandler,writeSceneFlag} from './adventure-triggers.mjs';
import {adventurePropsFor,normalizedMapPoint,projectAdventureProp,propDiscovered,propDelta} from './adventure-projection.mjs';
import {setAuthoredPropState} from './adventure-props.mjs';
import {environmentRule} from './adventure-schema.mjs';
import {addEnvironmentZone,customZoneTriggers} from './custom-spells.mjs';
import {recordAction,withActionEvent} from './action-events.mjs';
import {actorIsUp,addCondition,advanceTime,applyDamage,canStand,canTakeTurn,clampAltitude,condition,d20,distanceFt,
  fallingDamage,incapacitated,lineClear,log,occupies,placeToken,recordDamage,recordSpell,removeCondition,rollDice,
  saveDamageOutcome,savingThrow,spellcastingScores,spendObjectAction} from './combat.mjs';
import {actorCells} from './actor-space.mjs';
import {cellCenter,regionAt,regionCells} from './encounters.mjs';
import {mapFloor,doorDistanceFt} from './map-walls.mjs';
import {markerFromFeature,normalizeFeature} from './room-features.mjs';
import {inventoryQuantity} from './magic-inventory.mjs';
import {scopedRollRandom} from './inspiration-roll.mjs';
import {bodyWeight,grantInventoryItem,skillModifier,syncRewardSheets} from './world-interactions.mjs';

const at=([x,y])=>({x,y});
const area=(map,actor)=>regionAt(map,...cellCenter(map,actor))?.id;
const keyFor=key=>'wdmm_'+key.replaceAll('-','_');
const flag=(battle,key)=>battle.flags?.[keyFor(key)];
const set=(battle,map,key,value=true)=>writeSceneFlag(battle,map,keyFor(key),value);
const now=battle=>battle.elapsed ?? 0;
const minute=battle=>Math.floor(now(battle)/60);
const item=(name,properties={})=>({name,quantity:1,...properties});
const catalog=(name,source='phb',properties={})=>item(name,{reference:source+'|'+name.toLowerCase(),...properties});
const keyItem='Stone fresco key', maskName='Bronze Halaster mask', heartName='Withered heart';
const swordRef='wdmm|glowing longsword';
const wieldedSword=actor=>carried(actor,swordRef);
const stairs=at(objects.stairs), upperStairs={x:2,y:2};
const pitCells=new Set(['98:147','99:147','98:148','99:148']);
const hallPit=new Set(['88:170','89:170','88:171','89:171']);
const pitCondition=actor=>actor.conditions?.find(effect=>effect.wdmmPit);
const box=at(objects.stoneBox);
const shelves=objects.falseMirrors;
const planarExit={x:75,y:150};
const prepared=(actor,name)=>actor.spells?.find(spell=>spell.key===name && spell.prepared!==false &&
  spell.edition==='2014' && !spell.customUse);
const carried=(actor,value)=>actor.items?.find(entry=>inventoryQuantity(entry)>0 &&
  (entry.name?.toLowerCase()===value.toLowerCase() || entry.reference===value));
const awake=(actor,map)=>actor?.side==='party' && actorIsUp(actor) && occupies(actor) && !incapacitated(actor) &&
  (actor.sceneKey ?? map.key)===map.key;
const flat=(actor)=>({...actor,altitudeFt:0,absoluteAltitudeFt:0});
const close=(battle,map,actor,point,feet=5)=>distanceFt(flat(actor),point)<=feet && lineClear(battle,actor,point,map);
const belongs=(actor,map)=>(actor.sceneKey ?? map.key)===map.key;

function canCast(actor,name) {
  const spell=prepared(actor,name);
  if (!spell || !['action','bonus'].includes(spell.timing)) return;
  const use=spell.castUsage;
  if (use?.resource && actor.resources?.[use.resource]?.current>=(use.cost ?? 1)) return {spell,slot:0};
  if (use?.itemOnly) return;
  if (!spell.level) return {spell,slot:0};
  const pact=actor.resources?.pactMagic;
  const slots=Object.entries(actor.slots ?? {}).filter(([level,pool])=>Number(level)>=spell.level && pool.current>0)
    .map(([level])=>({slot:Number(level),slotPool:'spellcasting'}));
  if (pact?.current>0 && pact.slotLevel>=spell.level) slots.push({slot:pact.slotLevel,slotPool:'pact'});
  const choice=slots.sort((a,b)=>a.slot-b.slot)[0];
  if (choice) return {spell,...choice};
}

function castUtility(battle,actor,name) {
  const {spell,slot,slotPool}=canCast(actor,name);
  recordSpell(battle,actor,spell,slot,{slotPool,manual:false});
  return {spell,rank:slot || spell.level};
}

function say(battle,text) {
  log(battle,text);
  return {kind:'undermountain',status:text};
}

export function revealDungeonLoot(battle,id,regionId,point,name,surfaceText,items,lootCurrency) {
  const featureId='wdmm:'+regionId+':'+id;
  battle.features ??= [];
  battle.markers ??= [];
  if ([...battle.features,...battle.markers].some(entry=>entry.id===featureId)) return;
  const feature=normalizeFeature({id:featureId,regionId,...point,name,surfaceText,kind:'treasure',state:'revealed',
    items,lootCurrency});
  battle.features.push(feature);
  battle.markers.push(markerFromFeature(feature));
}

function check(battle,actor,name,skill,dc,random,apply,failure,{modifier}={}) {
  return withActionEvent(battle,actor,{kind:'check',action:name},()=>{
    const roll=d20(modifier ?? skillModifier(actor,skill),{actor,check:true,random,label:skill});
    recordAction(battle,actor,{outcome:roll.total>=dc ? 'Success' : 'Failure',total:roll.total,dc});
    return roll.total>=dc ? apply() : say(battle,failure);
  });
}

const acidDamage={kind:'damage',damage:[{formula:'2d10',type:'acid'}]};
function floodAcid(battle,map,actor,random) {
  const room=map.regions.find(region=>region.id==='06f');
  const chambers=regionCells(map,room);
  const acid=new Set(chambers.map(({x,y})=>x+':'+y));
  // Follow the slope back toward the tunnel. The spill stops at the bend
  // even if the little eastern room is open.
  for (const [x,y] of [[76,42],[77,42],[76,43],[77,43],[75,42],[74,42],[75,41],[74,41],
    [74,40],[75,40],[74,39],[75,39],[74,38],[75,38]]) {
    if (mapFloor(map,x,y,battle)) acid.add(x+':'+y);
  }
  const rule=environmentRule('acid-dome','Acid flood',[{...acidDamage,trigger:'start'}]);
  const zone=addEnvironmentZone(battle,map,normalizedMapPoint(map,box.x+.5,box.y+.5),rule,1,
    {duration:300,radius:0,difficult:true,tint:'#6fbb5abd'},{cells:acid});
  zone.environment.drainPerMinute=1;
  zone.environment.fixedCells=true;
  for (const target of battle.actors.filter(target=>!target.dead && belongs(target,map) && occupies(target) &&
    actorCells(target).some(cell=>acid.has(cell.x+':'+cell.y)))) {
    withActionEvent(battle,actor,{action:'Acid falls from the dome',kind:'hazard',target:target.name,targetActor:target.id},()=>{
      const damage=rollDice('2d10',{random,label:'Acid damage'});
      recordDamage(battle,target,damage.total,'acid',damage.breakdown,false,random,undefined,{map});
    });
  }
}

function openBox(battle,map,actor,random,usesKey) {
  set(battle,map,'box-open');
  const status=usesKey ? 'The stone key turns. A dry heart lies inside the lead-lined box.'
    : 'The lid lifts and the suspended acid crashes down. A dry heart lies inside the box.';
  revealDungeonLoot(battle,'heart','06f',box,heartName,'A dry heart rests in the lead-lined box.',[
    catalog(heartName,'wdmm',{magic:true,attunement:true}),
  ]);
  if (!usesKey) floodAcid(battle,map,actor,random);
  return say(battle,status);
}

const questions=[
  ['safe','Is the way down unguarded?','Big Ears guards the lower staircase. Its shrieker warns the entire post.'],
  ['lower','Where can we find the next staircase?','Look west of the stone king with two heads. The passage beyond the Map Room leads there.'],
  ['gates','How do the mirror gates open?','Read their frames. The wizard with the wand expects a charged wand against the glass.'],
  ['heart','Where is the missing heart?','Find the carved mountain. One of its miniature dwarves is the key to the heart’s box.'],
  ['guild','Who controls the watch posts?','Xanathar’s bugbears and goblins hold three posts. Big Ears guards the descent.'],
];
// Each question has its own false response so the player can choose which
// subject the simulacrum lies about, while the two subsequent answers are true.
const lies={safe:'No one guards the stairs. Walk straight down.',lower:'The painted green door is the only way down.',
  gates:'A plain torch opens every mirror gate.',heart:'The heart is buried beneath the skull closet.',
  guild:'The gricks run every post. Pay them in copper.'};

function seekDoorWithWand(battle,map,actor,wand,random) {
  const day=Math.floor(now(battle)/86400);
  if (day>(wand.wdmmChargeDay ?? 0)) wand.charges=Math.min(3,(wand.charges ?? 3)+rollDice('1d3',{random}).total);
  if ((wand.charges ?? 3)<1) return say(battle,'The wand has no charges remaining.');
  wand.wdmmChargeDay=day;
  wand.charges=(wand.charges ?? 3)-1;
  actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
  syncRewardSheets(battle);
  const walls=battle.wallData ?? map.wallData;
  const candidates=adventurePropsFor(map,walls).filter(prop=>['secretDoor','trap'].includes(prop.kind) || prop.id==='pit')
    .map(prop=>({prop,position:projectAdventureProp(prop,map,walls),delta:propDelta(battle,map,prop.id)}))
    .filter(({prop,position,delta})=>position && !propDiscovered(prop,delta))
    .map(entry=>({...entry,distance:entry.position.wall ? doorDistanceFt(actor,entry.position.wall) : distanceFt(actor,entry.position)}))
    .filter(entry=>entry.distance<=30).sort((a,b)=>a.distance-b.distance);
  const first=candidates[0]?.prop;
  if (!first) return say(battle,'The wand stays still.');
  setAuthoredPropState(battle,map,first.id,'visible');
  // A discovered secret door remains closed until it is opened separately.
  if (first.kind==='secretDoor') setAuthoredPropState(battle,map,first.id,'closed');
  return say(battle,'The wand points toward '+first.name+'.');
}

function options(battle,map,actor) {
  if (!awake(actor,map) || battle.movement || battle.classReaction || battle.round && !canTakeTurn(battle,actor)) return [];
  const current=area(map,actor);
  const near=(key,feet=5)=>close(battle,map,actor,at(objects[key]),feet);
  const out=[];
  const add=(id,label,execute,{spell=false,travel=false}={})=>out.push({id:'wdmm:'+id,label,execute,spell,travel});
  const ability=(name,skill,dc,win,lose,parts)=>(random)=>check(battle,actor,name,skill,dc,random,win,lose,parts);
  const reward=(id,region,place,name,text,items,coins)=>()=>{
    set(battle,map,id);
    revealDungeonLoot(battle,id,region,place,name,text,items,coins);
    return say(battle,text);
  };
  const cast=(id,name,label,apply)=>{
    if (canCast(actor,name)) add(id,label,random=>apply(castUtility(battle,actor,name),random),{spell:true});
  };
  if (current==='035' && near('sand',10) && !flag(battle,'well-gear')) {
    add('search-sand','Sift the sand',reward('well-gear','035',at(objects.sand),'Discarded gear','The sand gives up some lost gear.',[
      catalog('Iron Spikes','phb',{quantity:2}),catalog('Wineskin'),catalog('Tinderbox'),item('Pair of trousers'),item('Tiny silver bell without a clapper'),
    ]));
  }
  if (current==='035' && canCast(actor,'knock')) {
    const lock=adventurePropsFor(map,battle.wallData ?? map.wallData).find(prop=>prop.id==='north-stonework');
    const position=lock && projectAdventureProp(lock,map,battle.wallData ?? map.wallData);
    const delta=propDelta(battle,map,'north-stonework');
    if (delta.discovered && delta.state!=='open' && position && doorDistanceFt(actor,position.wall)<=60) {
      cast('knock-well','knock','Cast Knock on the well door',()=>{
        setAuthoredPropState(battle,map,'north-stonework','open');
        set(battle,map,'undertakers_warned');
        return say(battle,'The northern latch gives way with a sharp knock that echoes up the passage.');
      });
    }
  }
  if (current==='049' && near('staff') && !flag(battle,'broken-staff')) {
    // Mending takes a minute. The bench action uses the known cantrip and advances the clock.
    if (!battle.round && prepared(actor,'mending')) add('mend-staff','Mend the broken staff',()=>{
      advanceTime(battle,60);
      set(battle,map,'broken-staff');
      set(battle,map,'undertakers_plates_broken');
      return say(battle,'The staff knits together, cries out for help, and falls silent.');
    });
  }
  if (current==='04c' && near('fresco',10) && !flag(battle,'fresco-key')) {
    add('search-fresco','Inspect the carved dwarves',ability('Inspect the fresco','perception',13,
      reward('fresco-key','04c',at(objects.fresco),'Loose carved dwarf','One of the carved dwarves slides free, revealing the teeth of a stone key.',[item(keyItem)]),
      'The carved dwarves all seem to be part of the fresco.'));
  }
  if (current==='04c' && near('tub') && !flag(battle,'uktarl-supplies')) {
    add('search-tub','Check the stone tub',reward('uktarl-supplies','04c',at(objects.tub),'Gear in the tub',
      'A set of picks and a bundle of travel gear are tucked beneath the bedroll.',[catalog("Thieves' Tools"),catalog("Explorer's Pack")]));
  }
  if (current==='044' && near('sword') && !flag(battle,'sword-claimed')) {
    add('draw-sword','Pull the sword from its stand',()=>{
      set(battle,map,'sword-claimed');
      setAuthoredPropState(battle,map,'sword','used');
      grantInventoryItem(actor,item('Glowing longsword',{reference:swordRef,magic:true,curseBound:true,lightRadius:10}));
      actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
      syncRewardSheets(battle);
      return say(battle,'The sword slides free. Your hand closes around the hilt and refuses to let go.');
    });
  }
  if (wieldedSword(actor)?.curseBound) cast('lift-sword-curse','remove curse','Cast Remove Curse on yourself',()=>{
    delete wieldedSword(actor).curseBound;
    actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
    syncRewardSheets(battle);
    return say(battle,'Your fingers loosen. The blade no longer forces you to hold it.');
  });
  if (current==='065' && near('copperThrone',10) && !flag(battle,'secrets-wand')) {
    add('sit-in-copper','Sit on the copper throne',()=>say(battle,'The throne is cold. The copper helm still lies beside it.'));
    add('wear-copper-helm','Wear the helm and sit on the throne',
      reward('secrets-wand','065',at(objects.copperThrone),'Wand of Secrets',
        'A compartment opens overhead. A wand strikes the copper helmet and clatters to the floor.',
        [catalog('Wand of Secrets','dmg',{magic:true,charges:3})]));
  }
  const wand=carried(actor,'dmg|wand of secrets');
  if (wand && ((wand.charges ?? 3)>0 || Math.floor(now(battle)/86400)>(wand.wdmmChargeDay ?? 0))) {
    add('wand-of-secrets','Use the Wand of Secrets',random=>seekDoorWithWand(battle,map,actor,wand,random));
  }
  if (current==='06f' && !flag(battle,'box-open') && near('stoneBox')) {
    if (carried(actor,keyItem)) add('unlock-heart','Open the stone box with the key',random=>openBox(battle,map,actor,random,true));
    if (carried(actor,"Thieves' Tools") || carried(actor,'thieves’ tools')) {
      add('pick-heart','Pick the stone lock',random=>check(battle,actor,'Pick the stone lock','sleight of hand',15,random,
        ()=>openBox(battle,map,actor,random,false),'The stone lock stays shut.',{
          modifier:(actor.ability?.dex ?? 0)+(actor.proficiency ?? 0),
        }));
    }
    cast('knock-heart','knock','Cast Knock on the stone box',(_,random)=>openBox(battle,map,actor,random,false));
  }
  if (current==='087') for (const [i,mirror] of shelves.entries()) {
    if (!close(battle,map,actor,mirror,5) || flag(battle,'mirror-'+i)) continue;
    cast('mirror-'+i,'dispel magic','Dispel the glass in the '+['first','middle','last'][i]+' niche',()=>{
      set(battle,map,'mirror-'+i);
      if (i!==2) return say(battle,'The glass dissolves, revealing an empty stone shelf.');
      revealDungeonLoot(battle,'bronze-mask','087',mirror,maskName,'A bronze face looks out from the hidden shelf.',
        [catalog(maskName,'wdmm',{valueCp:5000})]);
      return say(battle,'The illusion dissolves. A bronze mask rests on the shelf.');
    });
  }
  if (current==='094' && (flag(battle,'mage-spoke-until') ?? 0)<=minute(battle) && near('deadMage',10)) cast('ask-dead-mage','speak with dead','Cast Speak with Dead on the skeleton',()=>{
    set(battle,map,'mage-clue');
    set(battle,map,'mage-spoke-until',minute(battle)+14400);
    return say(battle,'The skeleton rasps, “Find the dwarves carved beneath the mountain. One of them holds the key to my heart.”');
  });
  if (current==='09b' && !flag(battle,'candles-dispelled')) cast('dispel-candles','dispel magic','Dispel the floating candles',()=>{
    set(battle,map,'candles-dispelled');
    return say(battle,'The flames go out together. The candles fall and break on the stone.');
  });
  if (current==='09f' && near('mirrorGate',10)) {
    if ((flag(battle,'mirror-open-until') ?? 0)<=now(battle) && actor.items?.some(entry=>inventoryQuantity(entry)>0 &&
      entry.magic && /^wand\b/i.test(entry.name) && entry.charges>0)) {
      add('touch-gate-with-wand','Touch the mirror with a charged wand',()=>{
        set(battle,map,'mirror-open-until',now(battle)+60);
        return say(battle,'The glass ripples into an open gate. A warning in your mind says only seasoned adventurers can pass.');
      });
    }
    if ((flag(battle,'mirror-open-until') ?? 0)>now(battle)) add('inspect-mirror-gate','Approach the open mirror gate',()=>say(battle,
      (actor.level ?? 1)<11 ? 'A voice in your mind warns that you need to reach level 11 before you can pass.'
        : 'The gate leads to Muiral’s Gauntlet on level 10. That destination is outside this expedition.'));
  }
  if (!battle.round && current==='0a0' && near('harp') && carried(actor,maskName)) {
    add('wear-mask','Wear the bronze mask and step to the harp',()=>enterDemiplane(battle,map,actor));
  }
  if (!battle.round && current===DEMIPLANE_AREA && near('portal')) {
    add('return-through-mist','Step back through the mist',()=>returnFromDemiplane(battle,map,actor));
  }
  if (current===DEMIPLANE_AREA && near('simulacrum',10) && (flag(battle,'simulacrum-questions') ?? 0)<3) {
    for (const [id,topic,answer] of questions) {
      if (flag(battle,'asked-'+id)) continue;
      add('ask-'+id,topic,()=>{
        const count=(flag(battle,'simulacrum-questions') ?? 0)+1;
        set(battle,map,'asked-'+id);
        set(battle,map,'simulacrum-questions',count);
        if (count===3) setAuthoredPropState(battle,map,'simulacrum','used');
        return say(battle,(count===1 ? lies[id] : answer)+(count===3 ? ' The wizard melts into slush.' : ''));
      });
    }
  }
  if (current==='0a7' && near('obelisk',10) && !flag(battle,'obelisk-silenced')) {
    if (!flag(battle,'obelisk-vision')) add('touch-eye','Touch the obelisk with a bare hand',()=>{
      set(battle,map,'obelisk-vision');
      return say(battle,'A voice whispers in your mind. Find the secret passage south of here. The stairs are to the left of the Two-Headed King.');
    });
    const topple=()=>{set(battle,map,'obelisk-silenced');setAuthoredPropState(battle,map,'obelisk','broken');
      return say(battle,'The obelisk topples and shatters on the stone.');};
    add('topple-eye','Topple the obelisk',ability('Topple the obelisk','athletics',25,topple,'The obelisk does not move.'));
    cast('dispel-eye','dispel magic','Cast Dispel Magic on the obelisk',()=>{
      set(battle,map,'obelisk-silenced');
      return say(battle,'The divination fades out of the granite.');
    });
  }
  const trapped=pitCondition(actor);
  if (trapped) {
    add('climb-from-pit','Climb out of the pit',random=>climbOut(battle,map,actor,random,trapped));
  } else if (current==='0ab' && near('pit',10) && propDelta(battle,map,'pit').discovered &&
    !flag(battle,'pit-wedged') && (flag(battle,'pit-open-until') ?? 0)<=now(battle) && carried(actor,'iron spikes')) {
    add('wedge-pit','Wedge the pit cover with an iron spike',()=>{
      const spike=carried(actor,'iron spikes');
      spike.quantity=inventoryQuantity(spike)-1;
      actor.rewardsRevision=(actor.rewardsRevision ?? 0)+1;
      syncRewardSheets(battle);
      set(battle,map,'pit-wedged');
      return say(battle,'The spike holds the pivoting lid shut.');
    });
  }
  if (current==='0c2' && near('throneAbove',10) && !flag(battle,'inverted-throne-loot')) {
    const removeGravity=()=>reward('inverted-throne-loot','0c2',at(objects.throneAbove),'Treasure on the throne',
      'The greataxe and the mummy’s two gemstones come free.',[catalog('Greataxe'),
        catalog('Banded Agate','dmg',{valueCp:1000}),catalog('Zircon','dmg',{valueCp:5000})])();
    if ((actor.altitudeFt ?? 0)>=15) add('reach-inverted-throne','Take the axe and the gemstones',removeGravity);
    cast('dispel-inverted-throne','dispel magic','Cast Dispel Magic on the inverted throne',({spell,rank},random)=>{
      const end=()=>{
        set(battle,map,'gravity-ended');
        const fallers=battle.actors.filter(entry=>occupies(entry) && belongs(entry,map) && area(map,entry)==='0c2' && entry.wdmmInverted);
        reactToFalling(battle,fallers,map,random);
        for (const creature of fallers) endInversion(battle,map,creature,random);
        return removeGravity();
      };
      return rank>=7 ? end() : check(battle,actor,'Dispel Reverse Gravity','spellcasting',18,random,
        end,'The ceiling’s pull holds.',{modifier:spellcastingScores(actor,spell).spellAbility ?? 0});
    });
  }
  if (current==='0c5' && near('wallMap',10)) {
    const lines={skull:'Skullport gate access is disabled.',comet:'Stardock can be reached by gate from level 16 only.',
      tower:'Halaster’s tower can be reached by gate from level 23 only.'};
    for (const [symbol,line] of Object.entries(lines)) add('press-'+symbol,'Press the '+symbol,()=>say(battle,'A distant voice says, “'+line+'”'));
  }
  if (current==='0ce' && near('king') && !flag(battle,'king-circlet')) {
    if (!flag(battle,'king-hammer')) add('inspect-hammer','Examine the king’s warhammer',
      ability('Examine the stone hammer','perception',15,()=>{
        set(battle,map,'king-hammer');
        return say(battle,'The hammer is a separate piece of stone. Its handle can be turned.');
      },'The warhammer looks like part of the statue.'));
    else add('turn-hammer','Turn the warhammer',
      reward('king-circlet','0ce',at(objects.king),'Circlet of Blasting','The pedestal rises, revealing a gold circlet.',
        [catalog('Circlet of Blasting','dmg',{magic:true})]));
  }
  if (!battle.round && close(battle,map,actor,stairs,10)) {
    add('descend-stairs','Descend to the Arcane Chambers',()=>stairsTravel(battle,map,actor,stairs,arcaneLanding,
      'The expedition descends into the Arcane Chambers.'),{travel:true});
  }
  return out;
}

function stairsTravel(battle,map,actor,point,destination,status) {
  const missing=battle.actors.some(entry=>entry.side==='party' && !entry.dead && occupies(entry) &&
    !entry.summoner && !entry.homunculusOwner && (!belongs(entry,map) || !close(battle,map,entry,point,20)));
  if (missing) return say(battle,'Gather the expedition at the stairs before changing floors.');
  return {kind:'undermountain',status,travel:destination};
}

function enterDemiplane(battle,map,actor) {
  const target=demiplaneCell(battle,map,actor,at(objects.portal),DEMIPLANE_AREA);
  if (!target) return say(battle,'The far side of the mist is crowded.');
  placeToken(battle,actor,target.x,target.y,map);
  const used=(flag(battle,'simulacrum-questions') ?? 0)>=3;
  return say(battle,used ? 'A pool of slush lies beneath the chair.' :
    'The wizard offers three answers about Undermountain. He says one answer will be a lie.');
}

function demiplaneCell(battle,map,actor,point,region) {
  return [point,...regionCells(map,map.regions.find(entry=>entry.id===region))]
    .sort((a,b)=>distanceFt(a,point)-distanceFt(b,point)).find(cell=>canStand(battle,actor,cell.x,cell.y,map));
}

function returnFromDemiplane(battle,map,actor) {
  const target=demiplaneCell(battle,map,actor,planarExit,'0a0');
  if (!target) return say(battle,'The dungeon alcove is crowded.');
  placeToken(battle,actor,target.x,target.y,map);
  return say(battle,'You step out of the mist into the harp alcove.');
}

function pitFall(battle,map,actor,random,isHall) {
  const trapped=pitCondition(actor);
  if (trapped || (actor.altitudeFt ?? 0)>0) return;
  if (!isHall) {
    if (flag(battle,'pit-wedged') || bodyWeight(actor)<50 && (flag(battle,'pit-open-until') ?? 0)<=now(battle)) return;
    if ((flag(battle,'pit-open-until') ?? 0)<=now(battle)) set(battle,map,'pit-open-until',now(battle)+3600);
    setAuthoredPropState(battle,map,'pit','triggered');
    revealDungeonLoot(battle,'pit-goblin','0ab',{x:actor.x,y:actor.y},'Dead goblin’s gear',
      'The goblin’s weapons lie beneath the stone spikes.',[catalog('Scimitar'),catalog('Shortbow'),
        catalog('Arrow','phb',{quantity:9}),item('Dried dwarf thumb')]);
  }
  addCondition(battle,actor,'Restrained',86400,{wdmmPit:isHall ? 'map' : 'spiked'});
  fallingDamage(battle,actor,isHall ? 20 : 30,{},random);
  if (!isHall && !actor.dead) {
    const damage=rollDice('2d10',{random,label:'Stone spikes'});
    recordDamage(battle,actor,damage.total,'piercing',damage.breakdown,false,random,undefined,{map});
  }
  return say(battle,isHall ? 'You fall into the open pit in the Map Room.' : 'The floor swings open and drops you onto stone spikes.');
}

function climbOut(battle,map,actor,random,effect) {
  const isHall=effect.wdmmPit==='map';
  const cells=isHall ? hallPit : pitCells;
  const destination=[{x:actor.x,y:actor.y-1},{x:actor.x-1,y:actor.y},{x:actor.x+1,y:actor.y},
    {x:actor.x,y:actor.y+1},{x:actor.x,y:actor.y-2},{x:actor.x-2,y:actor.y},{x:actor.x+2,y:actor.y},
    {x:actor.x,y:actor.y+2}].find(cell=>!cells.has(cell.x+':'+cell.y) &&
    canStand(battle,actor,cell.x,cell.y,map) && lineClear(battle,actor,cell,map));
  if (!destination) return say(battle,'There is no free space at the lip of the pit.');
  const ascend=()=>{
    removeCondition(actor,effect);
    placeToken(battle,actor,destination.x,destination.y,map);
    return say(battle,actor.name+' climbs out of the pit.');
  };
  if (actor.flySpeed || actor.climbSpeed || carried(actor,"Climber's Kit") || carried(actor,'rope, hempen (50 feet)') ||
      carried(actor,'rope, silk (50 feet)')) return ascend();
  if (isHall) return say(battle,'The smooth walls offer no handholds. You need climbing equipment or magic.');
  return check(battle,actor,'Climb the stone pit','athletics',15,random,ascend,'You slip back down onto the floor of the pit.');
}

function oldGate(battle,map,actor,random) {
  const die=rollDice('1d12',{random,label:'Lingering wild magic'}).total;
  if (die<=2) {
    const save=savingThrow(actor,'con',{battle,map,random,dc:12,damaging:true});
    const damage=rollDice('4d10',{random,label:'Wild magic damage'});
    const {scale,note}=saveDamageOutcome(actor,'con',save,true);
    recordDamage(battle,actor,Math.floor(damage.total*scale),'force',[damage.breakdown,note].filter(Boolean).join(' · '),false,random,undefined,{map});
    return say(battle,'Force erupts between the ruined pillars.');
  }
  if (die>=8 && die<=11) {
    addCondition(battle,actor,'Invisible',3600);
    return say(battle,actor.name+' and everything they carry vanish from sight.');
  }
  if (die===12) {
    actor.wdmmGateEnchantment={expires:now(battle)+86400,weapons:actor.attacks.filter(weapon=>
      !weapon.unarmed && !weapon.spellAttack && !weapon.magic && !weapon.magical).map(weapon=>weapon.name)};
    return say(battle,'The nonmagical weapons you carry glow purple and take on a +1 enchantment.');
  }
}

function endInversion(battle,map,actor,random) {
  if (!actor.wdmmInverted) return;
  delete actor.wdmmInverted;
  actor.altitudeFt=0;
  clampAltitude(battle,map,actor);
  fallingDamage(battle,actor,20,{},random);
}

function step(battle,map,{actor,previous,random=scopedRollRandom()}) {
  if (!awake(actor,map)) return;
  const current=area(map,actor), cells=actorCells(actor).map(cell=>cell.x+':'+cell.y);
  const inHall=cells.some(cell=>hallPit.has(cell));
  if (inHall || cells.some(cell=>pitCells.has(cell))) return pitFall(battle,map,actor,random,inHall);
  if (current==='092' && actor.x===31 && [144,145].includes(actor.y) && !actor.wdmmInsideArch) {
    actor.wdmmInsideArch=true;
    return oldGate(battle,map,actor,random);
  }
  if (actor.wdmmInsideArch && (actor.x!==31 || ![144,145].includes(actor.y))) delete actor.wdmmInsideArch;
  if (actor.wdmmInverted && current!=='0c2') endInversion(battle,map,actor,random);
  altitude(battle,map,{actor});
  if (!battle.round && (battle.spellZones ?? []).some(zone=>zone.name==='Acid flood')) {
    const flood=battle.spellZones.find(zone=>zone.name==='Acid flood' && zone.environment?.sceneKey===map.key);
    if (flood) customZoneTriggers(battle,actor,'start',previous,random,{onlyZone:flood});
    if (!actorIsUp(actor)) return {kind:'undermountain',status:'The acid stops your advance.'};
  }
  if (current==='0ad' && !flag(battle,'shield-eye')) {
    set(battle,map,'shield-eye');
    return say(battle,'A floating eye appears among the shields. It watches you for a moment, then vanishes without a sound.');
  }
}

function altitude(battle,map,{actor}) {
  if (!awake(actor,map) || area(map,actor)!=='0c2' || flag(battle,'gravity-ended') ||
      !actor.wdmmInverted && (actor.altitudeFt ?? 0)<=10) return;
  actor.wdmmInverted=true;
  actor.altitudeFt=20;
  clampAltitude(battle,map,actor);
}

function actions(battle,map,{actor}) {
  return options(battle,map,actor).map(({id,label})=>({id,label}));
}

function use(battle,map,{actor,action,random=scopedRollRandom()}) {
  const choice=options(battle,map,actor).find(entry=>entry.id===action);
  if (!choice) return;
  if (!choice.spell && !choice.travel) spendObjectAction(battle,actor,'dungeon-object');
  return choice.execute(random);
}

function doorOpened(battle,map,{actor,door,random=scopedRollRandom()}) {
  if (matchesDungeonDoor(door,'wdmm-skull-door') && !flag(battle,'skulls-spilled')) {
    set(battle,map,'skulls-spilled');
    return say(battle,'A jumble of skulls tumbles out of the open door and rattles across the floor.');
  }
  if (matchesDungeonDoor(door,'wdmm-manticore-doors') && !flag(battle,'heroes-rune')) {
    set(battle,map,'heroes-rune');
    const choices=battle.actors.filter(entry=>occupies(entry) && !entry.dead && belongs(entry,map) &&
      area(map,entry)==='069' && doorDistanceFt(entry,door)<=60);
    const target=choices[Math.floor(random()*choices.length)] ?? actor;
    return elderRune(battle,map,target,random);
  }
}

function elderRune(battle,map,actor,random) {
  return withActionEvent(battle,actor,{kind:'hazard',action:'Elder Rune of the Mad Mage',target:actor.name},()=>{
    if (rollDice('1d6',{random,label:'Bane or boon'}).total%2===0) {
      const spent=Object.entries(actor.slots ?? {}).filter(([rank,pool])=>Number(rank)<=6 && pool.current<pool.maximum);
      if (spent.length) {
        for (const [,pool] of spent) pool.current=pool.maximum;
        return say(battle,'Halaster’s rune flashes. Your expended spell slots of sixth level and lower return.');
      }
      addCondition(battle,actor,'Halaster’s ward',3600,{mods:{resistAll:true}});
      return say(battle,'Halaster’s rune surrounds you with a ward that halves damage for one hour.');
    }
    const save=savingThrow(actor,'con',{battle,map,random,dc:22,damaging:true});
    const damage=rollDice('20d6',{random,label:'Force damage'});
    const {scale,note}=saveDamageOutcome(actor,'con',save,true);
    recordDamage(battle,actor,Math.floor(damage.total*scale),'force',[damage.breakdown,note].filter(Boolean).join(' · '),false,random,undefined,{map});
    return say(battle,'Halaster’s rune flares. A burst of force strikes '+actor.name+'.');
  });
}

export function resolveWitheredHeart(battle,map,actor,heart,action) {
  if (heart.reference!=='wdmm|withered heart') return;
  if (action==='identify') {
    return say(battle,'The heart exchanges places with the living heart of anyone who attunes to it. The exchange is fatal.');
  }
  if (action!=='attune' || ['construct','elemental','ooze','undead'].includes(actor.creatureType)) return;
  heart.attunedBy=null;
  heart.unidentified=false;
  applyDamage(battle,actor,actor.hp+actor.maxHp+(actor.tempHp ?? 0)+1,null,false,Math.random,undefined,{map,noReaction:true});
  return say(battle,'The withered heart exchanges places with '+actor.name+'’s heart.');
}

registerAdventureHandler('undermountain-puzzles',{actions,use,step,doorOpened,altitude});
registerAdventureHandler('undermountain-landing',{
  actions(battle,map,{actor}) {
    if (awake(actor,map) && !battle.round && close(battle,map,actor,upperStairs,10)) {
      return [{id:'wdmm:return-stairs',label:'Ascend to the Dungeon Level'}];
    }
    return [];
  },
  use(battle,map,{actor,action}) {
    if (action==='wdmm:return-stairs' && awake(actor,map) && !battle.round && close(battle,map,actor,upperStairs,10)) {
      return stairsTravel(battle,map,actor,upperStairs,undermountainMap,'The expedition returns to the Dungeon Level.');
    }
  },
});
