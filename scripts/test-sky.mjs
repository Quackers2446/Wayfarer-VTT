import assert from 'node:assert/strict';
import {DAY_MS,PEAK,boardLight,lightFrom,skyAt} from '../dist/pixel/sky-cycle.mjs';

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
// From above there is no sky to go by, so the board's light changes much more than the sky's does.
const weight=light=>light.fill*(light.above>>8&255)+light.strength*(light.direct>>8&255);
assert.deepEqual(['above','direct','fill','strength'].map(key=>boardLight(noon)[key]),['above','direct','fill','strength'].map(key=>noon[key]));
assert.ok(weight(boardLight(midnight))<weight(midnight)*.6&&weight(boardLight(midnight))<weight(boardLight(noon))*.25);
assert.ok(boardLight(midnight).lamps>midnight.lamps);
// Sunset is orange, and the sun is let down low enough to rake across the walls.
const dusk=boardLight(at(.5)).direct;
assert.ok((dusk>>16&255)>(dusk&255)*2);
assert.ok(lightFrom({...at(.5),...boardLight(at(.5))})[1]<lightFrom(at(.5))[1]);
// No jumps here either.
for(let i=1;i<=2000;i++){
  const now=boardLight(at(i/2000)),before=boardLight(at((i-1)/2000));
  assert.ok(Math.abs(now.strength-before.strength)<.03&&Math.abs(now.fill-before.fill)<.03);
}
console.log('Sky cycle checks passed.');
