import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const root=new URL('../dist/one-in-a-dungeon/',import.meta.url);
const [data,page]=await Promise.all(['questions.js','index.html'].map(f=>readFile(new URL(f,root),'utf8')));
const matcher=page.slice(page.indexOf('// --- matching'),page.indexOf('// --- game')>0?page.indexOf('// --- game'):page.indexOf('// --- state')>0?page.indexOf('// --- state'):page.indexOf('const now=new Date()'));
const {SETS,judge}=new Function(`${data}\n${matcher}\nreturn {SETS,judge}`)();
const ask=(question,answer)=>judge(SETS.flat().find(p=>p.q.includes(question)),answer);
for(const day of SETS){assert.ok(day.length>=7);for(const p of day)assert.equal(judge(p,p.nat.split('|')[0])?.t,p.cap??4,`${p.q}: best answer must score top`)}
for(const [q,a] of [['weapon','rusty sword'],['race or species','teifling'],['D&D class','palladin'],['dungeon','bags of gold'],['flies','harpies']])assert.ok(ask(q,a),`${a} should count`);
for(const [q,a] of [['weapon','banana sword'],['flies','penguin'],['druid','unicorn'],['tavern','submarine'],['D&D spell','expelliarmus']])assert.equal(ask(q,a),null,`${a} should be refused`);
// A word that counts only after its spelling is corrected is marked, so the game can offer the correction first.
assert.equal(ask('race or species','teifling')?.fuzzy,true);
assert.ok(!ask('race or species','tiefling').fuzzy&&!ask('weapon','sword').fuzzy);
console.log('One in a Dungeon answers: OK');
// The well-known top answers count under each of their names; short lists never reach One in a Dungeon.
for(const p of SETS.flat())for(const a of (p.k??p.nat).split('|'))assert.equal(judge(p,a)?.t,p.cap??4,`${p.q}: ${a} should score top`);
assert.equal(ask('D&D class','artificer').t,2);
console.log('One in a Dungeon known top answers: OK');
// Fourteen-odd days of questions: seven each, none asked twice, and -es plurals count.
assert.ok(SETS.length>=12);
assert.equal(new Set(SETS.flat().map(p=>p.q)).size,SETS.flat().length,'A question is asked twice');
for(const [q,a] of [['vegetable','potatoes'],['vegetable','tomatoes'],['feast','roast boar']])assert.ok(ask(q,a),`${a} should count`);
console.log('One in a Dungeon question sets: OK');

// The server checks finished runs against answers.json, so it must match what the game accepts, and its
// table of monsters must match the game's.
import {answerBook} from './oiad-answers.mjs';
assert.equal(await readFile(new URL('answers.json',root),'utf8'),await answerBook(),'answers.json is out of date: run scripts/oiad-answers.mjs');
const line=page.split('\n').find(row=>row.startsWith('const LINE='));
const monsters=new Function(`${line}\nreturn LINE.map(m=>m[1])`)();
const served=/MONSTER_HP=\[([\d,]+)\]/.exec(await readFile(new URL('../worker/friends.mjs',import.meta.url),'utf8'))[1].split(',').map(Number);
assert.deepEqual(served,monsters,'worker/friends.mjs must count monsters the way the game does');
console.log('One in a Dungeon answer book: OK');
