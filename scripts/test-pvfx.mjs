// Pixel effects: the index matches its sheets, frames advance purely, every spell, damage type and
// condition resolves, the board stays uncluttered, and nothing is shown that a player cannot see.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {PVFX,PVFX_VARIANTS} from '../dist/pvfx-index.mjs';
import {effectInfo,frameAt,impactTime,rubOut} from '../dist/pvfx.mjs';
import * as M from '../dist/pvfx-map.mjs';
import {chosenVisual,eventCues,hitCues,keepsClip,spellCues} from '../dist/pvfx-cues.mjs';
import {auraCues,changeCues,snapshot,statusKey,warningCues,zoneCues} from '../dist/pvfx-state.mjs';
import {atmosphereCues} from '../dist/pvfx-atmosphere.mjs';
import {pixelReplaces} from '../dist/pvfx-settings.mjs';
import {conditionTable} from '../dist/conditions.mjs';
import {tacticalPayload} from '../worker/tactical-relay.mjs';
import {damageTypes,reach,spellNames} from './pvfx-coverage.mjs';

const dist=new URL('../dist/',import.meta.url);
const known=cue=>{
  assert.ok(effectInfo(cue.id),'unknown effect '+cue.id);
  if(cue.id.includes('@'))assert.ok(PVFX_VARIANTS.has(cue.id),'missing colour '+cue.id);
};

// Every indexed effect and colour has its sheet, credited with the hash it really has.
const credits=JSON.parse(await readFile(new URL('assets/pvfx/credits.json',dist),'utf8'));
assert.equal(credits.license,'CC0-1.0');
const listed=new Map(credits.files.map(entry=>[entry.file,entry.sha256]));
for(const id of [...Object.keys(PVFX),...PVFX_VARIANTS]){
  const file='assets/pvfx/'+id+'.png',data=await readFile(new URL(file,dist));
  assert.equal(createHash('sha256').update(data).digest('hex'),listed.get(file),'credit for '+file);
}
assert.equal(listed.size,Object.keys(PVFX).length+PVFX_VARIANTS.size);
for(const id of Object.keys(M.HELD_BACK))assert.ok(!PVFX[id],'held-back effect imported: '+id);

// Frames.
const info={ms:80,frames:4,loop:false};
assert.equal(frameAt(info,-1),-1);
assert.equal(frameAt(info,0),0);
assert.equal(frameAt(info,85),1);
assert.equal(frameAt(info,319),3);
assert.equal(frameAt(info,320),-1);
assert.equal(frameAt(info,320,true),0);
assert.equal(frameAt(info,NaN),-1);
assert.equal(effectInfo('nothing/here'),null);
assert.equal(effectInfo('fire/fire-cast@no-such-colour').id,'fire/fire-cast','an unknown colour falls back');
assert.equal(impactTime([]),0);

// Coverage: nothing unknown, and the only effects left unplayed are the scenery loops that were switched off,
// one whose only spell went back to its video clip, and the two warnings that point one way whatever the squares do.
const {used,unknown}=reach();
assert.deepEqual([...unknown],[]);
const off=['ambient/broken-wire-sparks','ambient/candle-flame','ambient/crystal-glow','ambient/dust-motes','ambient/heat-haze','ambient/lantern-glow',
  'ambient/spores-drift','ambient/underwater-caustics','ambient/wall-torch','ambient/water-sparkle','crafting/cooking-simmer',
  'crafting/quench-steam','smoke/chimney-smoke',
  'holy/barrier-block','telegraphs/aoe-cone-warn','telegraphs/aoe-line-warn'];
assert.deepEqual(Object.keys(PVFX).filter(id=>!used.has(id)&&!off.includes(id)),[]);

const battle=(extra={},actors=[])=>({actors,markers:[],spellZones:[],round:1,...extra});
const actor=(id,x,extra={})=>({id,name:id,side:'hostile',x,y:4,size:'M',hp:20,maxHp:40,conditions:[],...extra});
const pair=[actor('hero',2,{side:'party'}),actor('foe',6)];
const event=extra=>({id:1,actor:'hero',side:'party',x:2,y:4,targetActor:'foe',outcome:'Hit',messages:[],impacts:[{actor:'foe',x:6,y:4,amount:5,type:'fire'}],...extra});

// Every built-in spell, damage type and condition resolves.
assert.ok(spellNames.length>=200,'spell list found');
for(const name of spellNames){
  const cues=spellCues(event({kind:'spell',action:name}),battle({},pair));
  assert.ok(cues.length,'no effect for spell '+name);
  cues.forEach(known);
}
for(const type of damageTypes){
  const cues=hitCues(event({}),[{actor:'foe',x:6,y:4,amount:5,type}],battle({},pair));
  assert.ok(cues.length,'no effect for '+type);
  cues.forEach(known);
}
for(const name of Object.keys(conditionTable))assert.ok(statusKey(name),'no status for '+name);

// A weapon swings, a shot flies, and a hidden event shows nothing.
const swing=eventCues(event({kind:'attack',action:'Longsword',melee:true}),battle({},[pair[0],actor('foe',3)]));
assert.ok(swing.some(cue=>cue.id.startsWith('melee/')));
const shot=eventCues(event({kind:'attack',action:'Longbow',attackMotion:'projectile'}),battle({},pair));
assert.ok(shot.some(cue=>cue.kind==='flight'));
assert.deepEqual(eventCues(event({kind:'attack',action:'Longbow',visible:false}),battle({},pair)),[]);
// Where the video clips stay, only the additions play.
assert.ok(!eventCues(event({kind:'attack',action:'Longbow',attackMotion:'projectile'}),battle({},pair),{replace:false}).some(cue=>cue.kind==='flight'));
assert.deepEqual(eventCues(event({kind:'spell',action:'Fireball'}),battle({},pair),{replace:false}),[]);

// Two auras to a token, and none for a token that cannot be seen.
const sick=actor('foe',6,{conditions:[{name:'Poisoned'},{name:'Stunned'},{name:'Blinded'},{name:'Frightened'}]});
assert.equal(auraCues(battle({},[sick])).length,M.MAX_AURAS_PER_TOKEN);
assert.equal(auraCues(battle({},[sick]),{shows:()=>false}).length,0);
assert.equal(auraCues(battle({},[{...sick,dead:true}])).length,0);
const zone=battle({spellZones:[{id:'z',name:'Fog Cloud',cells:['1:1','2:1','1:2','2:2']}]});
assert.ok(zoneCues(zone).length);
// A wall of fire burns on every square it holds, and only on those the player can see.
{
  const cells=['1:1','2:1','3:1','4:1','5:1','6:1','7:1','8:1'],wall=battle({spellZones:[{id:'f',name:'Wall of Fire',cells}]});
  const flames=zoneCues(wall);
  assert.deepEqual(flames.map(cue=>cue.at.x+':'+cue.at.y),cells);
  assert.equal(new Set(flames.map(cue=>cue.key)).size,cells.length);
  flames.forEach(known);
  assert.equal(zoneCues(wall,{shows:cell=>cell.x<3}).length,2);
}
assert.equal(zoneCues(zone,{shows:()=>false}).length,0);
// Through a character's eyes no area can show a flat clip, so every one stands as loops.
{
  const area=name=>({spellZones:[{id:'z',name,cells:['1:1','2:1','1:2','2:2']}]});
  assert.equal(zoneCues(area('Moonbeam')).length,0);
  const beam=zoneCues(area('Moonbeam'),{eyes:true});
  assert.equal(beam[0].id,'holy/divine-beam');
  assert.ok(beam[0].sustain,'a one-shot beam is held on its standing frames');
  assert.equal(zoneCues(area('Fog'),{eyes:true}).length,4,'a cloud stands on square after square');
  assert.ok(zoneCues(area('Some unheard-of area'),{eyes:true}).length,'nothing is left invisible');
}
// Floor rings stay on the flat board: through a character's eyes they would stand up as arches.
{
  const cells=[];for(let x=1;x<=6;x++)for(let y=1;y<=6;y++)cells.push(x+':'+y);
  const meadow={spellZones:[{id:'m',name:'Arrow of Renewal',cells}]};
  assert.ok(zoneCues({spellZones:[{id:'g',name:'Grease',cells}]}).some(cue=>cue.id===M.ZONE_EDGE));
  assert.ok(!zoneCues({spellZones:[{id:'g',name:'Grease',cells}]},{eyes:true}).some(cue=>cue.id===M.ZONE_EDGE));
  const stood=zoneCues(meadow,{eyes:true});
  assert.ok(stood.length&&stood.every(cue=>cue.id==='nature/sprout-burst'&&cue.sustain),'a meadow is flowers, held open');
  stood.forEach(known);
  const blast={hazardTelegraphs:[{id:'w',type:'fire',cells:['1:1','2:1','3:1','1:2','2:2','3:2','1:3','2:3','3:3']}]};
  assert.ok(warningCues(blast,{eyes:true}).every(cue=>cue.id==='telegraphs/ground-crack-warn'));
}
assert.ok(warningCues(battle({hazardTelegraphs:[{id:'w',type:'fire',cells:['1:1','2:1','3:1','4:1']}]})).length);
// A ragged patch of floor is marked on its own squares, never with a cone or other shape laid over it.
for(const [id,cells] of [['surge:floor:2:1',['1:1','2:1','3:1','4:1','1:2','2:2','1:3','1:4']],['w',['1:1','2:1','3:1','4:1']]]){
  const marks=warningCues(battle({hazardTelegraphs:[{id,type:'fire',cells}]}));
  assert.equal(marks.length,3);
  for(const cue of marks){
    assert.equal(cue.id,'telegraphs/ground-crack-warn');
    assert.ok(cells.includes(cue.at.x+':'+cue.at.y));
  }
}
// A round blast still shows its ring of warning.
assert.ok(warningCues(battle({hazardTelegraphs:[{id:'w',type:'fire',cells:['1:1','2:1','3:1','1:2','2:2','3:2','1:3','2:3','3:3']}]}))
  .some(cue=>cue.id==='telegraphs/aoe-circle-warn@amber'));

// What changed: a new condition, a treasure opened, nothing on a second look, nothing across boards.
const calm=battle({markers:[{id:'c',type:'treasure',x:3,y:4}]},[actor('foe',6)]);
const after=battle({markers:[{id:'c',type:'treasure',x:3,y:4,looted:true,gp:3}]},[actor('foe',6,{conditions:[{name:'Poisoned'}]})]);
const changes=changeCues(snapshot(calm,{sceneKey:'a'}),after,{sceneKey:'a'});
assert.ok(changes.some(cue=>cue.id===M.STATUSES.poisoned.gain));
assert.ok(changes.some(cue=>cue.id===M.UI.chestOpen));
changes.forEach(known);
assert.deepEqual(changeCues(snapshot(after,{sceneKey:'a'}),after,{sceneKey:'a'}),[]);
assert.deepEqual(changeCues(snapshot(calm,{sceneKey:'a'}),after,{sceneKey:'b'}),[]);
assert.deepEqual(changeCues(snapshot(calm,{sceneKey:'a'}),after,{sceneKey:'a',shows:()=>false}),[]);

// The place: fogged squares are silent and 'off' is off.
const floor={theme:'keep',props:[{kind:'shrine',x:2,z:2}],cols:8,rows:8};
assert.equal(atmosphereCues(floor).length,1);
assert.deepEqual(atmosphereCues(floor,{level:'off'}),[]);
assert.equal(atmosphereCues(floor,{shows:()=>false}).length,0);
// Nothing is added to what the board already draws, or to things nobody is using.
const idle=['candle','anvil','trough','keg','fountain','mushrooms','eggsac','stalagmite','trader','crystals','bottles','chain','gate','stairs','hearth'];
assert.deepEqual(atmosphereCues({theme:'forge',props:idle.map((kind,x)=>({kind,x,z:1,lit:true})),rooms:[{index:0,x:0,z:0,w:8,d:8}],
  surges:[{room:0,patches:[['3:3']]}],cols:20,rows:8}),[]);
// Braziers keep their embers and floor vents their column of steam.
assert.deepEqual(atmosphereCues({theme:'forge',props:[{kind:'brazier',x:1,z:1},{kind:'vent',x:3,z:1}],cols:8,rows:8}).map(cue=>cue.id),
  ['ambient/rising-embers','smoke/steam-vent']);
// The steam's nozzle and thread are rubbed out of each frame; the puffs above them are left alone.
const frame={w:12,h:20,frames:1},bytes=new Uint8ClampedArray(12*20*4);
const fill=(x0,x1,y0,y1)=>{for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)bytes[(y*12+x)*4+3]=255;};
const solid=y=>Array.from({length:12},(_,x)=>bytes[(y*12+x)*4+3]).filter(Boolean).length;
fill(2,9,2,7);fill(5,6,8,14);fill(2,9,15,19);
rubOut(bytes,12,frame,{from:6,fitting:15});
assert.equal(solid(4),8);assert.equal(solid(7),8);
for(let y=8;y<20;y++)assert.equal(solid(y),0,'row '+y);
// A tavern gets one loop at its hearth, and a painting gets none of its own.
const {driftwoodFloor}=await import('../dist/driftwood-tavern.mjs');
assert.deepEqual(atmosphereCues(driftwoodFloor).map(cue=>cue.id),['fire/campfire']);
assert.deepEqual(atmosphereCues({painted:{bounds:[0,0,20,16],plan:{candles:[[1,1,1]],bottles:[[2,2,1]],pits:[{x:5,y:5}]}},props:[],cols:20,rows:16}),[]);
// Weather does not fall on ground nobody has seen.
const open={painted:true,cols:30,rows:20,props:[]};
assert.ok(atmosphereCues(open,{weather:'rain'}).length>0);
assert.equal(atmosphereCues(open,{weather:'rain',shows:()=>false}).length,0);
assert.ok(atmosphereCues(open,{weather:'rain',shows:x=>x<10}).every(cue=>cue.at.x<10));

// Auto keeps the clips on flat and painted boards.
assert.equal(pixelReplaces(null,'auto'),false);
assert.equal(pixelReplaces({painted:true},'auto'),false);
assert.equal(pixelReplaces({painted:false},'auto'),true);
assert.equal(pixelReplaces({painted:false},'cinematic'),false);
assert.equal(pixelReplaces(null,'pixel'),true);

// The relay accepts only emotes on the list, from the character the socket is watching with.
const meta={controller:'c',sessionId:'room',tacticalRevision:3,tacticalSource:'s',tactical:{actorId:'hero',sceneKey:'a',partyId:'p',cols:9,rows:9}};
const sent={type:'emote',emote:M.EMOTES[0][0],actorId:'hero',revision:3};
assert.equal(tacticalPayload(sent,meta).emote,M.EMOTES[0][0]);
assert.equal(tacticalPayload({...sent,emote:'<script>'},meta),null);
assert.equal(tacticalPayload({...sent,actorId:'foe'},meta),null);
// An emote points at nothing on the board, so one sent as the room saves still gets through.
assert.equal(tacticalPayload({...sent,revision:2},meta).emote,M.EMOTES[0][0]);
assert.equal(tacticalPayload(sent,{...meta,tactical:null}),null);


// A map keeps the weather it was made with, and a kind nobody knows is dropped.
// The template module also talks to the account service, which expects a page to listen on.
globalThis.document??={addEventListener(){}};
const {captureTemplateFromBattle,normalizeTemplate,applyMapTemplate}=await import('../dist/map-templates.mjs');
const made=captureTemplateFromBattle({actors:[],weather:'rain'});
assert.equal(made.weather,'rain');
assert.equal(normalizeTemplate({...made,weather:'frogs'}).weather,undefined);
const table={actors:[],markers:[],weather:'snow'};
await applyMapTemplate({module:'m',key:'k'},table,made,{loadActors:false});
assert.equal(table.weather,'rain');
const {weatherFor,setPixelSettings}=await import('../dist/pvfx-settings.mjs');
assert.equal(weatherFor('k',table),'rain');
setPixelSettings({weather:{k:'off'}});
assert.equal(weatherFor('k',table),undefined);
setPixelSettings({weather:{}});
// The video clip plays where the pack has no close match, and wherever a player picked a picture.
const clip={url:'/assets/animations/x.webm'};
const cast=(action,extra={})=>({id:1,actor:'hero',kind:'spell',action,visual:clip,...extra});
const none=battle({},pair);
for(const name of ['Web','Vicious Mockery','Tasha’s Hideous Laughter','Color Spray','Command Flee','Flaming Sphere · Move','Healing Spirit · Move','Storm Sphere · Ram'])
  assert.equal(keepsClip(cast(name),none),true,name+' keeps its clip');
for(const name of ['Fireball','Magic Missile','Sustain Witch Bolt','Wall of Light · Beam'])
  assert.equal(keepsClip(cast(name),none),false,name+' is drawn in pixels');
assert.equal(keepsClip(cast('Web',{visual:undefined}),none),false,'nothing to play instead');
assert.deepEqual(eventCues(cast('Flaming Sphere · Move',{x:2,y:4,visualPoint:{x:6,y:4}}),none,{replace:false}),[],'no ring over a travelling clip');
const rules=visual=>battle({spellRules:{'phb|fireball':{name:'Fireball',enabled:true,...(visual&&{visual})}}},pair);
assert.equal(keepsClip(cast('Fireball'),rules(clip)),true,'their own clip');
assert.equal(chosenVisual(cast('Fireball'),rules({url:''})),'none');
assert.equal(chosenVisual(cast('Fireball'),rules()),null,'an edited rule with the automatic picture');
const armed=animation=>battle({},[actor('hero',2,{side:'party',attacks:[{name:'Longsword',animation}]}),pair[1]]);
const sword={id:1,actor:'hero',kind:'attack',action:'Longsword',visual:clip,attackMotion:'swing'};
assert.equal(keepsClip(sword,none),false,'an ordinary sword is drawn in pixels');
assert.equal(keepsClip(sword,armed('melee:katana')),true,'their own clip');
assert.equal(chosenVisual({...sword,visual:undefined},armed('none')),'none');
assert.equal(keepsClip({...sword,action:'Vernal Bloom',attackMotion:'projectile'},none),true,'a weapon the pack has no match for');
for(const name of [...M.KEEP_CLIP_ZONES])assert.equal(name,M.fxKey(name),'area names are written the way they are looked up');
assert.equal(M.ZONES.find(([pattern])=>pattern.test('wall of ice'))[1][0],'ice/ice-wall');
console.log('pvfx: '+used.size+' of '+Object.keys(PVFX).length+' effects reached; all checks passed.');
