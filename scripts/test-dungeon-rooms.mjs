import assert from 'node:assert/strict';
import {checkRoom,readRoom,variants,TYPES} from '../dist/dungeon-rooms.mjs';
import {keepRooms} from '../dist/dungeon-rooms-keep.mjs';

// Every shipped room is usable, in every way the generator may turn it.
for(const room of keepRooms)for(const shape of variants(room))assert.deepEqual(checkRoom(shape),[],room.id);
assert.equal(new Set(keepRooms.map(room=>room.id)).size,keepRooms.length,'ids are unique');
assert(keepRooms.every(room=>TYPES.includes(room.type)));

// Turning keeps the contents: same doors and monsters, only moved.
const chapel=keepRooms.find(room=>room.id==='keep-chapel'),shapes=variants(chapel);
assert(shapes.length>=4&&shapes.length<=8);
for(const shape of shapes){
  const read=readRoom(shape);
  assert.equal(read.doors.length,readRoom(chapel).doors.length);
  assert.equal(read.spawns.minion.length,2);
  assert(read.doors.every(door=>door.side));
}
assert.equal(variants({id:'x',grid:['#D#','D.D','#D#']}).length,1,'a symmetrical room has one look');

// Mistakes are caught and named.
const base={id:'bad',theme:'keep',type:'fight',size:'small'};
const problems=(grid,extra={})=>checkRoom({...base,...extra,grid}).join(' | ');
assert.match(problems(['#D#','#.#','###']),/monster spots/);
assert.match(problems(['#####','#...#','D.m.#','#c..#','#####']),/^(?!.*doorway)/);
assert.match(problems(['##D##','#mp.#','#...#','#####']),/Large creature/);
// A two-square gap between pillars lets a Large creature by; one square does not.
assert.deepEqual(checkRoom({...base,size:'medium',grid:['#####D###','#m......#','#.......#','#ppppp..#','D.......#','#.......#','#########']}),[]);
assert.match(problems(['#####D###','#m......#','#.......#','#pppppp.#','D.......#','#.......#','#########'],{size:'medium'}),/Large creature/);
assert.match(problems(['####D#','#m...#','######']),/corner/);
assert.match(problems(['#####','#m#.#','D.#.#','#####']),/cannot be reached/);
assert.match(problems(['#####','#mD.#','D...#','#####']),/outer wall/);
assert.match(problems(['D####','#m..#','#####']),/corner/);
assert.match(problems(['#####','Dm..#','#..x#','#####']),/unknown mark "x"/);
assert.match(problems(['########','Dm.....#','########']),/too big/);
assert.match(problems(['###','Dm#','##']),/equal/);
assert.match(problems(['#####','Dm..#','#####'],{type:'boss'}),/boss spot/);
assert.match(problems(['######','Dm...#','#..###','#..#C#','######'],{type:'chest'}),/nobody can reach the chest/);
console.log('test-dungeon-rooms: ok');
