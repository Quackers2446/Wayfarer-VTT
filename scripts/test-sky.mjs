import assert from 'node:assert/strict';
import {DAY_MS,PEAK,lightFrom,skyAt} from '../dist/pixel/sky-cycle.mjs';

const at=through=>skyAt(through*DAY_MS);
assert.deepEqual([0,.25,.5,.75].map(through=>at(through).phase),['Dawn','Day','Dusk','Night']);
// The same moment on the clock is the same sky, for everyone, every day.
assert.deepEqual(at(.3).sun,skyAt(5*DAY_MS+.3*DAY_MS).sun);

const noon=at(.25),midnight=at(.75);
assert.ok(noon.sun.elevation>0&&noon.moon.elevation<0&&noon.stars===0&&noon.aurora===0);
assert.ok(midnight.moon.elevation>0&&midnight.sun.elevation<0&&midnight.stars===1&&midnight.aurora>.5);
assert.ok(midnight.lamps>noon.lamps);

let last=at(0);
for(let i=1;i<=2000;i++){
  const now=at(i/2000);
  // It snows the whole time: never a clear sky, never one shut completely.
  assert.ok(now.cover>.25&&now.cover<.75);
  assert.ok(Math.abs(now.sun.elevation)<=PEAK+1e-9);
  // No jumps in the light, at sunrise, sunset or the turn of the day.
  assert.ok(Math.abs(now.strength-last.strength)<.02);
  const light=lightFrom(now),before=lightFrom(last);
  assert.ok(light[1]>0&&Math.hypot(...light.map((value,axis)=>value-before[axis]))<.05);
  last=now;
}
console.log('Sky cycle checks passed.');
