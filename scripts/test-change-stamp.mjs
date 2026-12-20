import assert from 'node:assert/strict';
import {changeStamp} from '../dist/change-stamp.mjs';

const walls={walls:[{x1:0,y1:0,x2:4,y2:0}],doors:[{x1:4,y1:0,x2:4,y2:2,state:'closed'}]};
const closed=changeStamp(walls);
assert.equal(changeStamp(walls),closed,'unchanged data keeps its stamp');
walls.doors[0].state='open';
const open=changeStamp(walls);
assert.notEqual(open,closed,'a door edited in place is noticed');
walls.walls.push({x1:1,y1:1,x2:2,y2:2});
const added=changeStamp(walls);
assert.notEqual(added,open,'an added wall is noticed');
walls.walls.pop();
assert.notEqual(changeStamp(walls),added,'a removed wall is noticed');
walls.walls[0].blocksVision=false;
const clear=changeStamp(walls);
delete walls.walls[0].blocksVision;
assert.notEqual(changeStamp(walls),clear,'a removed property is noticed');

assert.notEqual(changeStamp([[1],[2]]),changeStamp([[1,2]]));
assert.equal(changeStamp(undefined),undefined);
const slot={},first=changeStamp([{x:1}],slot);
assert.equal(changeStamp([{x:1}],slot),first,'equal copies share a stamp within a slot');
assert.notEqual(changeStamp([{x:2}],slot),first);
console.log('change stamps follow in-place edits and ignore identical copies');
