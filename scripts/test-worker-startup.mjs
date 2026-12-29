// The worker must parse and run its top level within Cloudflare's startup limit, or a deploy is refused.
// Building the world's maps at that point is what once broke it, so hold both halves of the fix in place.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {REGIONS} from '../dist/delve-sites.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const loaded=new Set();
const walk=file=>{
  if(loaded.has(file))return;
  loaded.add(file);
  for(const [,target] of readFileSync(file,'utf8').matchAll(/^\s*(?:import|export)\s+(?:[^'"`;]*?\s*from\s*)?['"](\.[^'"]+)['"]/gm)){
    walk(path.resolve(path.dirname(file),target.split('?')[0]));
  }
};
walk(path.join(root,'worker/session.mjs'));
const names=[...loaded].map(file=>path.basename(file));
assert.ok(names.includes('delve-sites.mjs'),'the walk reaches the shared site list');
for(const heavy of ['wild-areas.mjs','wilds-map.mjs','march-map.mjs']){
  assert.ok(!names.includes(heavy),`the worker must not load ${heavy}: it builds its map as soon as it is read`);
}
for(const region of REGIONS){
  assert.equal(typeof Object.getOwnPropertyDescriptor(region,'map').get,'function',`${region.key} is laid only when asked for`);
}
console.log('worker startup: ok');
