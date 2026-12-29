// Kaira, Holifer and Akoya: their sprites, and the two big ones' size.
import assert from 'node:assert/strict';
import {creatureSize,tokenSize} from '../dist/actor-space.mjs';
import {beastSprite,partyPixelSprite,validPixelSprite} from '../dist/character-sprites.mjs';

for(const name of ['Kaira','Holifer','Akoya']){
  const sprite=name.toLowerCase();
  assert.equal(validPixelSprite(sprite),true);
  assert.equal(partyPixelSprite({side:'party',name}),sprite);
  assert.equal(beastSprite({side:'hostile',name:name+' 2'}),sprite);
}
assert.equal(beastSprite({name:'Akoya’s friend'}),undefined);
assert.equal(tokenSize({side:'party',name:'Kaira'}),2);
assert.equal(tokenSize({side:'hostile',name:'Holifer'}),2);
assert.equal(tokenSize({side:'party',name:'Akoya'}),1);
// Sight looks at a big creature one Medium square at a time; the name must not make that square big again.
assert.equal(creatureSize({side:'party',name:'Kaira',creatureSize:'M'}),'M');
console.log('beasts ok');

// Each can be placed by the DM, with the book's numbers read as attacks and a breath.
const {readFile}=await import('node:fs/promises');
globalThis.fetch=async path=>new Response(await readFile(new URL('../dist/'+String(path).split('/dist/').pop(),import.meta.url)));
const {creatureActor}=await import('../dist/encounters.mjs');
const {DM_CREATURES}=await import('../dist/dm-creatures.mjs');
for(const data of DM_CREATURES){
  const actor=await creatureActor({name:data.name,source:data.source,data,side:'hostile'});
  console.log(actor.name,'CR',actor.cr,'hp',actor.hp,'ac',actor.ac,'size',actor.creatureSize,'fly',actor.flySpeed,
    '| swings',actor.swings,actor.attacks.map(a=>a.name+' +'+a.bonus+' '+a.damage+' '+a.type).join(', '),
    '|',actor.rechargeActions.map(a=>a.name+' '+a.damage+' '+a.type+' '+a.save+' '+a.dc+' '+a.shape+' '+(a.length??a.radius)).join(', '),
    '| spells',(actor.spells??[]).map(s=>s.name??s.reference).join(', '));
  assert(actor.attacks.length&&actor.rechargeActions.length===1,data.name);
  assert.equal(tokenSize(actor),data.name==='Akoya'?1:2);
}
