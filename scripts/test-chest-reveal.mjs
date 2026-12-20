import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BEFORE,drawnFrom,headline,iconFor,newlyOpened,reelCards} from '../dist/chest-reveal.mjs';
import {RARITIES,chestMarkers,seeded} from '../dist/delve-loot.mjs';

const floor={seed:4,step:0,chests:[{id:'chest-0',x:1,z:1,gp:15,level:3,grade:'gilded'}]};

test('A chest keeps what each roll gave, one to a reel, adding up to what is in it',()=>{
  for(let seed=1;seed<60;seed++){
    const [chest]=chestMarkers({...floor,seed});
    assert.equal(chest.drawn.length,chest.rolls);
    assert.equal(chest.items.reduce((sum,item)=>sum+item.quantity,0),chest.rolls);
    for(const {name} of chest.drawn)assert.ok(chest.items.some(item=>item.name===name));
  }
});

test('A chest is opened on screen once, only if it was seen shut, with its contents as they were then',()=>{
  const shut=new Map(),[chest]=chestMarkers(floor),open={...structuredClone(chest),sealed:undefined,openedBy:'Aria',lootCurrency:{gp:0}};
  assert.deepEqual(newlyOpened(new Map(),[open]),[],'already open when first seen');
  assert.deepEqual(newlyOpened(shut,[chest]),[]);
  const [shown]=newlyOpened(shut,[open]);
  assert.deepEqual([shown.openedBy,shown.lootCurrency.gp],['Aria',chest.lootCurrency.gp]);
  assert.deepEqual(newlyOpened(shut,[open]),[]);
});

test('A reel stops on the real find, among others the same chest could give',()=>{
  const [chest]=chestMarkers(floor),won=chest.drawn[0],cards=reelCards(chest,won,seeded(9));
  assert.equal(cards[BEFORE],won);
  assert.ok(cards.length>BEFORE+1);
  for(const card of cards)assert.ok(RARITIES.some(([,label])=>label===card.rarity),card.rarity);
});

test('An older chest still shows its finds, and every find has a picture and the line its opener',()=>{
  const [chest]=chestMarkers(floor),old={...chest,drawn:undefined};
  assert.equal(drawnFrom(old).length,chest.rolls);
  assert.deepEqual(['Potion of Healing','Spell Scroll of Bless','+1 Longbow','+2 Shield','+1 Plate Armor','Ring of Protection','Diamond Dust',"Thieves' Tools",'Familiar components'].map(iconFor),
    ['potion','scroll','bow','shield','armor','ring','gem','tools','pouch']);
  assert.equal(headline({name:'Iron chest',openedBy:'Aria'}),'Aria opens the iron chest');
  assert.equal(headline({name:"The lord's chest",openedBy:'Brom'}),"Brom opens the lord's chest");
});
