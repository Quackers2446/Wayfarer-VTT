import assert from 'node:assert/strict';
import test from 'node:test';
import {cleanPixelArt,validPixelArt} from '../dist/pixel-art-schema.mjs';
import {TOKEN_TEMPLATES,TOKEN_POSES,TOKEN_WALK_LIFT,composePixelArt,guessParts,pixelateImage,templateFor} from '../dist/pixel-art.mjs';
import {gearFor,gearLayers,weaponShape,GEAR} from '../dist/pixel-gear.mjs';
import {partyPixelSprite,needsPixelSprite,validPixelSprite} from '../dist/character-sprites.mjs';
import {PARTY_DRAWINGS} from '../dist/pixel-party.mjs';

const mouse=TOKEN_TEMPLATES.find(template=>template.id==='mouse').make();
const drawn=drawing=>drawing.pixels.replaceAll('.','').length;

test('every starting drawing is a token the servers accept, apart from the blank one',()=>{
  for(const {id,make} of TOKEN_TEMPLATES){
    const drawing=make();
    if(id==='blank'){assert.equal(cleanPixelArt(drawing),undefined);continue;}
    assert.deepEqual(cleanPixelArt(drawing),drawing,id);
    for(const [pose,count] of Object.entries(TOKEN_POSES))for(let frame=0;frame<count;frame++){
      const {cells}=composePixelArt(drawing,pose,frame);
      assert.ok(cells.filter(Boolean).length>drawn(drawing)*.8,id+' '+pose+frame+' keeps its body');
    }
  }
  assert.equal(templateFor({name:'Meelit Wheatloaf'}).pixels,mouse.pixels);
});

test('walking swings the legs and a strike reaches forward with the hand',()=>{
  const still=composePixelArt(mouse,'idle',0),stride=composePixelArt(mouse,'walk',0),strike=composePixelArt(mouse,'attack',0);
  const foot=frame=>frame.cells.slice(29*32,30*32).map(Boolean).join();
  assert.notEqual(foot(stride),foot(still));
  assert.ok(strike.hand[0]>still.hand[0]);
});

test('walking and swinging lift the whole drawing even if its parts are unmarked',()=>{
  const unmarked={...mouse,parts:'.'.repeat(mouse.parts.length)};
  const poses=Array.from({length:TOKEN_POSES.walk},(_,frame)=>composePixelArt(unmarked,'walk',frame));
  assert.deepEqual(poses.map(({lift})=>lift),[0,TOKEN_WALK_LIFT,0,TOKEN_WALK_LIFT]);
  const standing=composePixelArt(unmarked);
  assert.equal(standing.lift,0);
  // Lift is applied after drawing the pixels and gear, so it never cuts off the top row.
  assert.deepEqual(poses[1].cells,standing.cells);
  assert.deepEqual(poses[1].hand,standing.hand);
  assert.ok(composePixelArt(unmarked,'attack').lift>0);
});

test('the tail follows the body, and bent seams use the tail colour',()=>{
  const size=32, tail='#d36b87', body='#587641';
  const dots=[[11,12,'b'],[12,12,'b'],[11,13,'b'],[12,13,'b'],
    [10,12,'t'],[9,11,'t'],[8,10,'t'],[7,9,'t'],[6,8,'t']];
  for(const mirrored of [false,true]){
    const pixels=Array(size*size).fill('.'), parts=[...pixels];
    const xOf=x=>mirrored ? size-1-x : x;
    const at=(x,y)=>y*size+xOf(x);
    for(const [x,y,part] of dots){
      pixels[at(x,y)]=part==='b' ? '0' : '1'; parts[at(x,y)]=part;
    }
    const drawing={palette:[body,tail],pixels:pixels.join(''),parts:parts.join(''),hand:[12,12],belt:[11,13]};
    for(const [pose,count] of Object.entries(TOKEN_POSES)) for(let frame=0;frame<count;frame++){
      const {cells}=composePixelArt(drawing,pose,frame);
      const connected=new Set([cells.indexOf(body)]);
      for(const i of connected){
        const x=i%size,y=Math.floor(i/size);
        for(let ny=Math.max(0,y-1);ny<=Math.min(size-1,y+1);ny++) for(let nx=Math.max(0,x-1);nx<=Math.min(size-1,x+1);nx++){
          const next=ny*size+nx;
          if(cells[next]) connected.add(next);
        }
      }
      assert.equal(connected.size,cells.filter(Boolean).length,`${pose} ${frame}${mirrored?' mirrored':''}`);
    }
    const {cells}=composePixelArt(drawing,'idle',3);
    assert.equal(cells[at(10,13)],tail,'the root follows the body down a row');
    assert.ok([at(7,10),at(8,10)].some(i=>cells[i]===tail),'the bend is filled with the original tail colour');
  }
});

test('anything malformed is turned away',()=>{
  for(const bad of [{},{...mouse,v:2},{...mouse,pixels:mouse.pixels.slice(1)},{...mouse,palette:['red']},{...mouse,palette:['#000000']},
    {...mouse,parts:mouse.parts.replace('b','z')},{...mouse,hand:[40,1]},{...mouse,belt:undefined}])
    assert.equal(validPixelArt(bad),false,JSON.stringify(bad).slice(0,60));
  assert.equal(validPixelArt(undefined),true);
  assert.equal(cleanPixelArt({...mouse,extra:'x'}).extra,undefined);
});

test('a drawing is used once chosen, and guessed parts give two legs',()=>{
  const actor={side:'party',name:'Aria',pixelSprite:'custom',pixelArt:mouse};
  assert.ok(validPixelSprite('custom'));
  assert.equal(partyPixelSprite(actor),'custom');
  assert.equal(needsPixelSprite(actor),false);
  assert.equal(partyPixelSprite({...actor,pixelArt:undefined}),undefined);
  const {parts}=guessParts(mouse.pixels);
  for(const code of 'hbfk')assert.ok(parts.includes(code),code);
});

test('a picture becomes a drawing with its plain backdrop removed',()=>{
  const size=60,data=new Uint8ClampedArray(size*size*4).fill(255);
  for(let y=10;y<50;y++)for(let x=20;x<40;x++)data.set([200,40,40,255],(y*size+x)*4);
  const drawing=pixelateImage(data,size,size);
  assert.ok(cleanPixelArt(drawing));
  assert.ok(drawing.palette.includes('#c82828'));
  assert.equal(drawing.pixels[0],'.');
});

test('weapons come from the hands, or from the attacks of a sheet without a loadout',()=>{
  assert.equal(weaponShape('+1 Longsword'),'sword');
  assert.equal(weaponShape('Hand Crossbow'),'crossbow');
  assert.equal(weaponShape('Quarterstaff'),'staff');
  assert.equal(weaponShape('Fire Bolt'),undefined);
  const items=[{instanceId:'a',name:'Dagger',type:'M',quantity:1},{instanceId:'s',name:'Shield',type:'S',quantity:1}];
  assert.deepEqual(gearFor({side:'party',items,loadout:{mainHand:'a',offHand:'s'}}),{main:'dagger',off:'shield'});
  assert.equal(gearFor({side:'party',items,loadout:{mainHand:null,offHand:null},attacks:[{name:'Longbow'}]}),null);
  assert.deepEqual(gearFor({side:'party',attacks:[{name:'Unarmed Strike',unarmed:true},{name:'Longbow'}]}),{main:'bow'});
  assert.equal(gearFor({side:'hostile',attacks:[{name:'Longbow'}]}),null);
  assert.equal(gearFor({side:'party',wildShape:{},attacks:[{name:'Longbow'}]}),null);
});

test('a held weapon leans, and goes with the body as it bobs',()=>{
  const body={w:28,h:28,hand:[20,23],belt:[9,22]},[held]=gearLayers({main:'sword'},body,{inHand:true});
  // The blade is further forward at its tip than at its grip.
  assert.ok(held.rows[0].indexOf('k')>held.rows.at(-1).indexOf('k'));
  for(const inHand of [true,false]){
    const at=bob=>gearLayers({main:'sword'},body,{inHand,bob})[0].y;
    assert.equal(at(2)-at(0),2);
    assert.equal(at(-1)-at(0),-1);
  }
});

test('long weapons ride on the back and short ones at the belt until a fight',()=>{
  const body={w:32,h:32,hand:[22,23],belt:[11,24]};
  assert.equal(gearLayers({main:'staff'},body)[0].behind,true);
  assert.equal(gearLayers({main:'sword'},body)[0].behind,false);
  // Stood upright, so the grip dot can be found where the drawing says it is.
  const [held]=gearLayers({main:'staff'},{...body,rake:0},{inHand:true});
  assert.equal(held.behind,false);
  assert.ok(Math.abs(held.x+GEAR.staff.grip[0]-body.hand[0])<=1);
  for(const shape of Object.keys(GEAR))for(const inHand of [false,true])
    assert.ok(gearLayers({main:shape},body,{inHand}).every(layer=>layer.y+layer.rows.length<=body.h),shape);
});

test('a built-in hero drawing has the same parts as any token, and a portrait is still a choice',()=>{
  for(const [name,{drawing}] of Object.entries(PARTY_DRAWINGS)){
    assert.deepEqual(cleanPixelArt(drawing),drawing,name);
    for(const code of 'bhfka')assert.ok(drawing.parts.includes(code),name+' '+code);
  }
  assert.ok(validPixelSprite('portrait'));
  const actor={side:'party',name:'Pebbly',pixelSprite:'portrait'};
  assert.equal(needsPixelSprite(actor),false);
  assert.equal(partyPixelSprite(actor),'pebbly');
});
