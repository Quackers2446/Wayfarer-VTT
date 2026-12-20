// A tabbed-away player sees a badge when the table needs them, and a notification only if asked.
import assert from 'node:assert/strict';
import {createTurnNudge} from '../dist/turn-nudge.mjs';

const icon={href:'assets/wayfarer.svg',getAttribute(){return this.href;},setAttribute(_,value){this.href=value;}};
let visibility;
const doc={title:'Room · Wayfarer',hidden:false,querySelector:()=>icon,addEventListener:(_,listener)=>visibility=listener};
const sent=[],store=new Map();
class Notification {
  static permission='default';
  static async requestPermission() {return this.permission='granted';}
  constructor(title,options) {sent.push({title,...options});}
  close() {}
}
const nudge=createTurnNudge({doc,win:{Notification,localStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)},focus(){}}});
const turn={title:'Your turn',body:'Aria'};

nudge.update(turn);
assert.equal(doc.title,'Room · Wayfarer','no badge while looking at the table');
doc.hidden=true;visibility();
assert.equal(doc.title,'● Your turn | Room · Wayfarer');
assert.match(icon.href,/alert/);
doc.hidden=false;visibility();
assert.equal(doc.title,'Room · Wayfarer');
assert.equal(icon.href,'assets/wayfarer.svg');

nudge.update(null);
doc.hidden=true;
nudge.update(turn);
assert.equal(sent.length,0,'notifications stay off until asked for');
assert.equal(await nudge.toggle(),'on');
nudge.update(null);
nudge.update(turn);
nudge.update(turn);
assert.deepEqual(sent.map(entry=>[entry.title,entry.body,entry.silent]),[['Your turn','Aria',true]]);
assert.equal(doc.title,'● Your turn | Room · Wayfarer','the badge is not stacked twice');
nudge.update(null);
assert.equal(doc.title,'Room · Wayfarer');
assert.equal(await nudge.toggle(),'off');

console.log('test-turn-nudge: ok');
