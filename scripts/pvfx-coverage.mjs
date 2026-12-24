// Which pixel effects the game can actually reach, found by running the cue functions over every
// name, event and board state they read. An id only written in a table but never produced counts as
// unused. Run: node scripts/pvfx-coverage.mjs [--list]   Fails on an id the pack does not have.
import {pathToFileURL} from 'node:url';
import * as M from '../dist/pvfx-map.mjs';
import {PVFX,PVFX_VARIANTS} from '../dist/pvfx-index.mjs';
import {eventCues,hitCues,moveCues} from '../dist/pvfx-cues.mjs';
import {auraCues,changeCues,promptCues,snapshot,treasureCues,warningCues,zoneCues} from '../dist/pvfx-state.mjs';
import {atmosphereCues} from '../dist/pvfx-atmosphere.mjs';
import {spellAnimations} from '../dist/spell-animation-library.mjs';
import {conditionTable} from '../dist/conditions.mjs';

export const spellNames=[...new Set(spellAnimations.flatMap(clip=>clip.spells??[]))];
export const damageTypes=Object.keys(M.DAMAGE);

/** Plain words a pattern could match, so every table row gets a name that reaches it if anything can. */
function wordsOf(pattern){
  const source=pattern.source.replace(/\\b/g,'').replace(/\((ancient\|homunculus)\)/,'ancient').replace(/\.\*/g,' ').replace(/[\^$\\]/g,'');
  return source.split('|').map(word=>word.replace(/[()?]/g,'').trim()).filter(Boolean);
}
const rows=[M.MELEE,M.RANGED,M.STRIKE_NOTES,M.ACTIONS,M.MONSTER_ACTIONS,M.OUTCOMES,M.HAZARDS,M.ZONES,M.PROP_AIR,M.PROP_FX,M.DEATHS,M.STATUS_ALIASES];
const vocabulary=[...new Set([...rows.flatMap(table=>table.flatMap(([pattern])=>wordsOf(pattern))),
  // Names whose pattern words are not how anyone types them.
  'cunning action dash','cunning action disengage','cunning action hide','command ancient protector','throw potion of healing',
  'fire breath','cold breath','lightning breath','acid breath','poison breath','shortbow','longbow','light crossbow',
  'pressure plate','bear trap','thorny briar','pendulum blade','boulder trap','steam pipe','powder keg','well'])];

export function reach(){
  const used=new Map(),unknown=new Set();
  const take=(cues,hook)=>{
    for(const cue of cues){
      const base=cue.id.split('@')[0];
      if(!PVFX[base]){unknown.add(cue.id);continue;}
      if(cue.id.includes('@')&&!PVFX_VARIANTS.has(cue.id))unknown.add(cue.id);
      if(!used.has(base))used.set(base,new Set());
      used.get(base).add(hook);
    }
  };
  const actor=(id,x,extra={})=>({id,name:id,side:'hostile',x,y:4,size:'M',hp:20,maxHp:40,conditions:[],...extra});
  const battle=(extra={},actors=[actor('hero',2,{side:'party'}),actor('foe',3)])=>({actors,markers:[],spellZones:[],round:1,...extra});
  const event=(extra)=>({id:1,actor:'hero',side:'party',x:2,y:4,targetActor:'foe',target:'foe',kind:'attack',action:'',outcome:'Hit',messages:[],impacts:[],...extra});
  const fight=battle();

  // Weapons and what their notes add.
  for(const word of vocabulary){
    for(const outcome of ['Hit','Miss','Critical hit'])for(const far of [false,true]){
      const b=battle({},[fight.actors[0],actor('foe',far?14:3)]);
      for(const previous of [false,true])
        take(eventCues(event({action:word,outcome,attackMotion:far?'projectile':undefined,melee:!far}),b,{previous}),'weapon strikes');
    }
    take(eventCues(event({action:'Longsword',messages:[word]}),fight),'attack notes');
  }
  for(const note of ['deflected','brutal critical'])take(eventCues(event({action:'Longsword',outcome:note==='deflected'?'Miss':'Hit',messages:[note]}),fight),'attack notes');
  take(eventCues(event({action:'Longsword',outcome:'Miss',blocked:true}),fight),'blocks');
  take(eventCues(event({action:'Longsword',outcome:'Miss',blocked:true}),battle({},[fight.actors[0],actor('foe',3,{shield:true})])),'blocks');
  take(eventCues(event({action:'Longsword',reaction:true}),fight),'reactions');

  // Spells: every built-in name, every table row, and the fallbacks by damage and shape.
  for(const name of new Set([...spellNames,...Object.keys(M.SPELLS),'unwritten spell']))if(!M.KEEP_CLIP.has(M.fxKey(name)))for(const type of ['',...damageTypes,'heal'])
    for(const [kind,diameter] of [[undefined,4],['cone'],['ray']]){
      const impacts=[{actor:'foe',x:3,y:4,amount:5,...(type==='heal'?{healing:true}:{type:type||undefined})}];
      take(eventCues(event({kind:'spell',action:name,visual:kind?{kind}:undefined,visualDiameter:diameter,visualDeparture:{x:1,y:4},
        impacts:type?impacts:[]}),fight),'spells');
      if(name!=='unwritten spell')break;
    }
  for(const type of ['',...damageTypes,'heal'])for(const kind of [undefined,'cone','ray'])
    take(eventCues(event({kind:'spell',action:'unwritten spell',visual:kind?{kind}:undefined,
      impacts:type?[{actor:'foe',x:3,y:4,amount:5,...(type==='heal'?{healing:true}:{type})}]:[]}),fight),'spell fallbacks');

  // Doors, windows and walls struck.
  for(const material of ['wooden','iron','stone','glass window','root wall'])for(const outcome of ['Hit','Broken'])
    take(eventCues(event({targetActor:undefined,target:material+' door',visualPoint:{x:3,y:4},action:'Longsword',outcome}),fight),'struck doors and walls');

  // Abilities, items, monster actions, hazards and the other logged events.
  const hurt=[{actor:'foe',x:5,y:4,amount:5,type:'fire'}];
  for(const word of vocabulary){
    for(const side of ['party','hostile'])for(const kind of ['ability','recharge','use'])
      take(eventCues(event({kind,side,action:word,outcome:'',impacts:hurt,targetActor:'foe'}),fight),'abilities and monster actions');
    take(eventCues(event({kind:'hazard',action:word}),fight),'traps and hazards');
    take(eventCues(event({kind:'save',action:'x',outcome:word}),fight),'saves');
  }
  for(const kind of ['rest','heal','door','lockpick','dominate','save'])take(eventCues(event({kind,action:'x',outcome:'failed'}),fight),'logged events');
  take(eventCues(event({kind:'spell',action:'Moonbeam · Beam',impacts:hurt}),fight),'zone turns');
  for(const value of [1,20])take(eventCues(event({kind:'chat-roll',rolls:[{dice:[{faces:20,value}]}]}),fight),'chat rolls');

  // Blows landing.
  for(const type of damageTypes)for(const amount of [3,30]){
    const target=actor('foe',3,{conditions:[{name:'Soaked'}],resist:[type],tempHp:0,dodging:true});
    for(const extra of [{},{critical:true},{absorbed:true}])
      take(hitCues(event({}),[{actor:'foe',x:3,y:4,amount,type,...extra}],battle({},[target])),'damage');
  }
  take(hitCues(event({}),[{actor:'foe',x:3,y:4,amount:30,healing:true}],fight),'healing');
  const change=(before,after,extra={})=>({actor:'foe',side:'hostile',x:3,y:4,before,after,...extra});
  const up={hp:5,dead:false,prone:false,successes:0,failures:0};
  for(const word of [...vocabulary,'skeleton','ooze','ghost','fire elemental','undead','water','construct'])
    take(hitCues(event({healthChanges:[change(up,{...up,hp:0,dead:true},{name:word})]}),[],battle({},[actor('foe',3,{statName:word})])),'deaths');
  take(hitCues(event({healthChanges:[change(up,{...up,hp:0,dead:true},{side:'party'}),change(up,{...up,hp:0}),
    change({...up,dead:true},up),change(up,{...up,prone:true}),change(up,{...up,successes:1}),change(up,{...up,failures:1})]}),[],fight),'falls and recoveries');

  // Movement.
  const move=(extra,mover={},water=false)=>take(moveCues(event({kind:'movement',action:'Moved',from:{x:2,y:4},path:[{x:10,y:4}],...extra}),
    battle({},[actor('hero',10,{speed:30,...mover})]),{isWater:()=>water}),'movement');
  move({});move({},{},true);move({},{conditions:[{name:'Haste'},{name:'Burning'},{name:'Storm'}]});move({interrupted:true});
  move({kind:'jump',action:'Jumped'},{speciesTraits:['x']});move({kind:'jump',action:'Jumped',path:[{x:3,y:4}]},{},true);
  for(const extra of [{},{blockedByWall:true},{action:'Pushed off a ledge'}])move({kind:'forced-move',pushTo:{x:6,y:4},...extra});
  move({kind:'forced-move',action:'Pushed',pushTo:{x:6,y:4}},{prone:true},true);
  move({kind:'fall',action:'Fell 30 ft'},{},true);move({action:'Changed altitude'});

  // Statuses: auras and the moment they start, one creature at a time.
  const states=[...Object.keys(M.STATUSES).map(name=>({conditions:[{name}]})),...Object.keys(conditionTable).map(name=>({conditions:[{name}]})),
    ...vocabulary.map(name=>({conditions:[{name}]})),
    {hp:0,side:'party'},{hp:0,stable:true},{tempHp:5},{dodging:true},{disengaged:true},{inspiration:true,side:'party'},{bladesong:true},
    {mirrorImages:2},{hp:5,traits:[{name:'Regeneration'}]},{side:'party',classRules:{levels:{Paladin:6}}},{concentration:{name:'Spirit Guardians'}}];
  for(const state of states){
    const sick=battle({},[actor('foe',3,state)]),well=battle({},[actor('foe',3,{side:state.side??'hostile'})]);
    take(auraCues(sick),'status auras');
    take(changeCues(snapshot(well),sick),'status gained');
    take(changeCues(snapshot(sick),well),'status lifted');
  }
  // What else changes between two looks.
  const look=(before,after,options,hook)=>take(changeCues(snapshot(before),after,options),hook);
  const hero=(extra={})=>actor('hero',2,{side:'party',level:3,resources:{a:{current:0}},...extra});
  look(battle({},[hero()]),battle({},[hero({level:4,xp:100,resources:{a:{current:2}},tempHp:4})]),{},'progress');
  const arrivals=[{summoner:'hero',side:'party'},{summoner:'hero'},{summoner:'hero',creatureType:'undead'},{summoner:'hero',name:'spirit'},{}];
  for(const extra of arrivals)look(battle({},[hero()]),battle({},[hero(),actor('new',5,extra)]),{},'arrivals');
  for(const kind of [{creatureType:'humanoid'},{creatureType:'beast'},{creatureType:'humanoid',name:'Gnoll'},{creatureType:'giant',statName:'Ogre'}])
    for(const flag of ['surrendered','fleeing','talkRefused','rallied','escaped'])
      look(battle({},[actor('foe',3,kind)]),battle({},[actor('foe',3,{...kind,[flag]:true})]),{},'morale and talk');
  look(battle({round:0},[actor('foe',3)]),battle({round:1},[actor('foe',3)]),{},'fight starts');
  const chest=extra=>({id:'c',type:'treasure',x:3,y:4,...extra});
  const loot=[{name:'Ruby gem'},{name:'Iron key'},{name:'Potion of healing'}];
  for(const rarity of Object.keys(M.RARITY))look(battle({markers:[chest()]}),battle({markers:[chest({looted:true,rarity,items:loot,gp:5})]}),{},'treasure');
  look(battle({markers:[chest({drop:true})]}),battle({markers:[chest({drop:true,looted:true,items:[{name:'Rope'}]})]}),{},'treasure');
  look(battle({},[hero()]),battle({markers:[chest({drop:true})]},[hero()]),{},'treasure');
  for(const name of vocabulary)for(const state of ['triggered','revealed','disarmed']){
    const trap=value=>({id:'t',kind:'trap',name,x:3,y:4,state:value});
    look(battle({markers:[trap('armed')]}),battle({markers:[trap(state)]}),{},'traps and hazards');
  }
  for(const kind of [...vocabulary,'chair'])
    look(battle(),battle({broken:{'3:4':{fall:'north'}}}),{floor:{props:[{kind,x:3,z:4}]}},'broken scenery');
  const door=extra=>({id:'d',x1:3,y1:4,x2:3,y2:5,state:'closed',...extra});
  for(const [was,now] of [[{},{broken:true}],[{state:'locked'},{}],[{},{state:'open'}]])
    look(battle({wallData:{doors:[door(was)]}}),battle({wallData:{doors:[door(now)]}}),{},'doors');
  for(const kind of ['shrine','fountain','lever','captive','trader'])
    look(battle(),battle({delveFixtures:{f:{used:true}}}),{floor:{fixtures:[{id:'f',kind,x:3,z:4}]}},'delve fixtures');
  for(const type of [...damageTypes,'other']){
    const telegraph={id:'g',type,cells:['3:4','4:4','5:4']};
    look(battle({hazardTelegraphs:[telegraph]}),battle(),{},'warnings landing');
  }
  // Warnings of every shape, zones, loot shine and prompts.
  const shapes=[['0:0','1:0','2:0','3:0'],['0:0','1:0','0:1','1:1'],['1:0','0:1','2:1','1:2'],
    ['0:0','1:0','2:0','0:1','2:1','0:2','1:2','2:2'],['2:0','2:1','0:2','1:2','2:2','3:2','4:2','2:3','2:4'],
    ['0:0','0:1','1:1','0:2','1:2','2:2','0:3','1:3','2:3','3:3'],['0:0','3:1','1:4','4:4']];
  for(const cells of shapes)for(const type of [...damageTypes,''])take(warningCues(battle({hazardTelegraphs:[{id:'w',type,cells}]})),'warnings');
  const block=[];for(let x=0;x<6;x++)for(let y=0;y<4;y++)block.push(x+':'+y);
  for(const name of vocabulary)take(zoneCues(battle({spellZones:[{id:name,name,cells:block}]})),'spell zones');
  for(const extra of [{},{sealed:true}])take(treasureCues(battle({markers:[chest(extra)]})),'treasure');
  take(promptCues(battle({markers:[chest()]}),{actor:hero()}),'prompts');

  // The places themselves.
  const props=[...vocabulary,'brazier','hearth'].map((kind,i)=>({kind,x:i%20,z:Math.floor(i/20),lit:true}));
  for(const theme of ['keep','underdark','forge'])for(const state of [{},{kicked:Object.fromEntries(props.map(p=>[p.x+':'+p.z,true]))}])
    for(const prop of props)
      take(atmosphereCues({theme,props:[prop],decor:[],fixtures:[],rooms:[{index:0,x:0,z:0,w:8,d:8}],gloom:[0],grid:['~~~~~~~~'],
        surges:[{room:0,patches:[['3:3']]}],start:[[1,1]],cols:20,rows:20},{state,won:true}),'scenery and air');
  take(atmosphereCues({style:'tavern',props:[{kind:'hearth',x:8,z:1,lit:true},{kind:'brazier',x:2,z:2},{kind:'vent',x:3,z:3}],cols:16,rows:14}),'the tavern hearth, braziers and vents');
  for(const weather of Object.keys(M.WEATHER))take(atmosphereCues({painted:true,props:[],cols:20,rows:16},{weather}),'painted maps and weather');

  // Hooks outside the cue functions: the board's own, the emote wheel, cards and the sheet.
  const hooked=(ids,hook)=>take(ids.map(id=>({id})),hook);
  hooked([M.UI.fireworks,M.UI.quest],'delve won');
  hooked([M.UI.click],'movement');
  hooked(M.EMOTES.map(entry=>entry[2]),'emote wheel');
  hooked(Object.values(M.CARD_FLASH),'blackjack');
  hooked([M.UI.levelUp,M.UI.fireworks],'level-up wizard');
  return {used,unknown};
}

if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
  const {used,unknown}=reach(),all=Object.keys(PVFX).sort();
  const unused=all.filter(id=>!used.has(id)),held=unused.filter(id=>M.HELD_BACK[id]),left=unused.filter(id=>!M.HELD_BACK[id]);
  console.log('PVFX coverage: '+used.size+' of '+all.length+' effects reached; '+held.length+' held back, '+left.length+' unused.');
  if(left.length)console.log('Unused:\n'+left.map(id=>'  '+id).join('\n'));
  if(process.argv.includes('--list'))for(const id of all)console.log(id+'  '+[...used.get(id)??[M.HELD_BACK[id]?'held back: '+M.HELD_BACK[id]:'unused']].join(', '));
  if(unknown.size){console.error('Unknown effect ids: '+[...unknown].join(', '));process.exitCode=1;}
}
