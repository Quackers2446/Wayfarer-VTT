import test from 'node:test';
import assert from 'node:assert/strict';
import {statBlockHtml} from '../dist/stat-block.mjs';
import {creatureActor} from '../dist/encounters.mjs';
import {toFile,fromFile} from '../dist/dungeon-edit.mjs';
import {newDungeon,setFloor} from '../dist/custom-dungeon.mjs';

// A made-up creature written the way the books write theirs.
const warden={name:'Warden',source:'HB',size:['L'],type:'construct',ac:[{ac:15,from:['{@item bracers of defense}']}],
  hp:{special:'127 ({@dice 17d8 + 51}) reduced to 107; subtract 1 for each day that passes'},speed:{walk:30,fly:{number:60,condition:'(hover)'}},
  str:16,dex:12,con:18,int:10,wis:11,cha:8,resist:[{resist:['bludgeoning','piercing'],note:'from nonmagical attacks'}],cr:'7',
  trait:[{name:'Unsleeping',entries:['It never sleeps & <never> rests.']}],
  spellcasting:[{name:'Spellcasting',headerEntries:['It casts from memory.'],daily:{'1e':['{@spell blink}']},spells:{3:{slots:3,spells:['{@spell fireball}']}}}],
  action:[{name:'Slam',entries:['{@atk mw} {@hit 6} to hit, reach 5 ft. {@h}10 ({@damage 2d6 + 3}) bludgeoning damage.']}],
  legendary:[{name:'Stride',entries:['It moves.']}]};

test('a stat block shows everything a DM rolls from, with the book marks read',()=>{
  const html=statBlockHtml(warden,'Old Warden');
  for(const words of ['Old Warden','Large construct','bracers of defense','107','fly 60 ft. (hover)','16 (+3)','bludgeoning, piercing from nonmagical attacks',
    'Unsleeping','1/day each:','blink','Level 3 (3 slots):','fireball','Slam','to hit','Legendary actions'])assert.ok(html.includes(words),words);
  assert.ok(!html.includes('{@'));
  assert.ok(!html.includes('<never>'));
});

test('hit points written as a sentence still make a creature',async()=>{
  const actor=await creatureActor({name:'Warden',source:'HB',data:warden,side:'hostile'});
  assert.equal(actor.maxHp,107);
  await assert.rejects(creatureActor({name:'Warden',source:'HB',data:{...warden,hp:{special:'ten times its level'}},side:'hostile'}));
});

test('a creature keeps the name a map gives it',()=>{
  const dungeon=newDungeon(12,12);
  for(let z=2;z<8;z++)for(let x=2;x<8;x++)setFloor(dungeon,x,z,true);
  dungeon.monsters=[{name:'Mage',x:3,z:3,size:'M',side:'hostile',hidden:true,label:'  Zagmira '},{name:'Thug',x:4,z:3,size:'M',side:'neutral',hidden:false}];
  const [named,plain]=fromFile(toFile(dungeon)).monsters;
  assert.equal(named.label,'Zagmira');
  assert.ok(!('label' in plain));
});
