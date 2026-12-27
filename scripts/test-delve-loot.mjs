// What a delve's chests hold, how likely each rarity is, and that the finds can be used.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {castSpell,makeActor,newBattle,supportedSpell} from '../dist/combat.mjs';
import {ARMOR,RARITIES,SCROLL_SPELLS,WEAPONS,chestChances,chestMarkers,chestOdds,chestRolls,rollChest,seeded} from '../dist/delve-loot.mjs';
import {equipmentItem} from '../dist/equipment.mjs';
import {generateFloor} from '../dist/dungeon-generator.mjs';
import {keep} from '../dist/dungeon-rooms-keep.mjs';
import {scrollSpells} from '../dist/magic-inventory.mjs';
import {loadRules} from '../dist/rules-library.mjs';
import {copperBalance,rewardCoins} from '../dist/coin-purse.mjs';

globalThis.fetch=async()=>new Response(await readFile(new URL('../dist/rules.json',import.meta.url)));
await loadRules();

// Each roll's chances add to 100%; the deeper the dungeon, the likelier the rare things and the gear.
{
  let last;
  for(let level=1;level<=20;level++){
    const {tiers,permanent}=chestOdds(level);
    assert.equal(Object.values(tiers).reduce((a,b)=>a+b,0),1000,'level '+level);
    if(last){
      assert.ok(permanent>=last.permanent,'gear at level '+level);
      for(const id of ['rare','veryRare','legendary'])assert.ok(tiers[id]>=last.tiers[id],id+' at level '+level);
    }
    assert.ok(tiers.rare<tiers.uncommon+tiers.common&&tiers.legendary<=tiers.veryRare&&tiers.veryRare<=tiers.rare);
    last={tiers,permanent};
  }
  assert.ok(chestOdds(1).permanent<=20,'gear to keep is very rare at first');
  assert.ok(chestOdds(17).permanent>300);
  assert.equal(chestOdds(3,{boss:true}).tiers.mundane,0,'the lord’s chest has no plain supplies');
  assert.deepEqual(['wooden','iron','gilded','lord'].map(grade=>chestRolls({grade})),[2,2,3,3]);
  assert.equal(chestRolls({grade:'lord',step:1}),4);
  assert.equal(chestChances({odds:chestOdds(1)}).some(row=>row.id==='legendary'),false,'only what can drop is listed');
  assert.equal(RARITIES.length,6);
}

// A floor's chests know how deep it is, and difficulty moves that.
{
  const depth=step=>generateFloor({theme:keep,seed:5,levels:[5,5,5],step}).chests.map(chest=>chest.level)[0];
  assert.deepEqual([depth(-2),depth(0),depth(2)],[3,5,7]);
}

// A finer chest has better chances and more coin than a plain one on the same floor.
{
  const of=grade=>rollChest({level:3,grade,random:seeded(1)}).odds;
  const rare=odds=>odds.tiers.rare+odds.tiers.veryRare+odds.tiers.legendary;
  assert.ok(rare(of('iron'))>rare(of('wooden'))&&rare(of('gilded'))>rare(of('iron')));
  assert.ok(of('gilded').permanent>of('iron').permanent&&of('iron').permanent>of('wooden').permanent);
  const [wooden,gilded]=chestMarkers({seed:1,step:0,chests:['wooden','gilded'].map(grade=>({id:grade,x:0,z:0,gp:100,level:3,grade}))});
  assert.deepEqual([wooden.name,gilded.name],['Wooden chest','Gilded chest']);
  assert.ok(copperBalance(gilded.lootCurrency)>copperBalance(wooden.lootCurrency));
  const grades=[];
  for(let seed=1;seed<=200;seed++)grades.push(...generateFloor({theme:keep,seed,levels:[3,3,3]}).chests.filter(chest=>!chest.lock).map(chest=>chest.grade));
  const count=grade=>grades.filter(entry=>entry===grade).length;
  assert.equal(count('lord'),200,'one lord’s chest to a floor');
  assert.ok(count('wooden')>count('iron')&&count('iron')>count('gilded')&&count('gilded')>0);
}

// Coin is scarce: five gold to a plain chest for each level, whoever goes down.
{
  for(const [levels,gold] of [[[1],5],[[1,1,1,1],5],[[5,5,5],25]]){
    const chests=generateFloor({theme:keep,seed:3,levels}).chests;
    assert.ok(chests.every(chest=>chest.gp===(chest.boss?gold*2:gold)),JSON.stringify(levels));
  }
  const marks=chestMarkers({seed:1,step:0,chests:['wooden','iron','gilded'].map(grade=>({id:grade,x:0,z:0,gp:5,level:1,grade}))});
  assert.deepEqual(marks.map(mark=>copperBalance(mark.lootCurrency)),[500,800,1000]);
  assert.ok(marks.every(mark=>Object.keys(mark.lootCurrency).length>1));
  const random=seeded(82),purses=new Set(),denominations=new Set();
  for(let index=0;index<40;index++){
    const mixed=rewardCoins(5000,random);
    assert.equal(copperBalance(mixed),5000);
    purses.add(JSON.stringify(mixed));
    for(const unit of Object.keys(mixed))denominations.add(unit);
  }
  assert.ok(purses.size>1,'equal rewards can have different coin mixes');
  assert.deepEqual([...denominations].sort(),['cp','ep','gp','pp','sp']);
}

// The same seed finds the same things; over many chests, one-use finds far outnumber gear early on.
{
  const roll=()=>rollChest({level:3,random:seeded(42)});
  assert.deepEqual(roll(),roll());
  const count=level=>{
    let gear=0,all=0;const random=seeded(level);
    for(let i=0;i<2000;i++)for(const item of rollChest({level,random}).items){
      all+=item.quantity;
      if(item.magic&&!item.formula&&!item.scroll&&!item.effects?.drink)gear+=item.quantity;
    }
    return gear/all;
  };
  assert.ok(count(1)<.04);
  assert.ok(count(17)>.25);
}

// Every piece of gear on the table can be worn or wielded.
for(const bonus of [1,2,3]){
  for(const base of WEAPONS)assert.equal(equipmentItem({name:'+'+bonus+' '+base,magic:true})?.enhancement,bonus,base);
  for(const base of ARMOR)assert.ok(equipmentItem({name:'+'+bonus+' '+base,magic:true})?.ac>10,base);
  assert.equal(equipmentItem({name:'+'+bonus+' Shield'}).ac,2+bonus);
}

// Every scroll holds a spell the game can resolve, and reading one uses it up without a spell slot.
{
  for(const spell of SCROLL_SPELLS.flat())assert.ok(supportedSpell(spell.replace('*','').toLowerCase()),spell);
  const scroll={name:'Spell Scroll of Magic Missile',reference:'dmg|spell scroll of magic missile',quantity:2,
    scroll:{name:'Magic Missile',rank:1,reference:'phb|magic missile',timing:'action',dc:13,attack:5}};
  const reader=makeActor({id:'reader',name:'Reader',side:'party',level:3,hp:20,maxHp:20,ac:14,x:1,y:1,items:[scroll]});
  const foe=makeActor({id:'foe',name:'Foe',side:'hostile',hp:30,maxHp:30,ac:12,x:3,y:1});
  const battle=newBattle();battle.actors.push(reader,foe);
  const [spell]=scrollSpells(reader);
  assert.equal(spell.name,'Magic Missile');
  const slots=structuredClone(reader.slots);
  castSpell(battle,reader,foe,spell,0,{},()=>.5);
  assert.ok(foe.hp<30);
  assert.equal(reader.items[0].quantity,1);
  assert.deepEqual(reader.slots,slots);
  castSpell(battle,reader,foe,spell,0,{},()=>.5);
  assert.deepEqual(scrollSpells(reader),[]);
  assert.throws(()=>castSpell(battle,reader,foe,spell,0,{},()=>.5),/already been used/);
}
console.log('Delve loot odds, gear and scrolls passed.');
