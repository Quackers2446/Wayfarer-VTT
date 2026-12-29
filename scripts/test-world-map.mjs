// The world map: what a party sees of it, and that the editor's file still draws.
import assert from 'node:assert/strict';
import {gameMap,standing,worldMapView} from '../dist/world-map-view.mjs';

const vale={key:'glasswater-vale'},hero=(name,y,sceneKey='glasswater-vale')=>({name,y,x:128,sceneKey});

const doc=gameMap();
assert.ok(doc.items.every(item=>!['side','find','chamber','badge','cave','darkgate','volcano','ruin','spires'].includes(item.kind)),'what is only planned is left off');
assert.ok(doc.items.every(item=>!item.note),'nor are the editor’s notes shown');
assert.equal(doc.paths.filter(path=>path.kind==='open').length,2,'the town road and the road to the Keep are open');
const out=(x,y)=>standing({name:'a',x,y,sceneKey:'counts-march'},vale).where;
assert.equal(out(5,70),'the March Road');assert.equal(out(44,70),'Cresswell');assert.equal(out(108,45),'the Count’s country, by the Keep');

assert.equal(standing(hero('a',116),vale).where,'Bellwater and its country');
assert.equal(standing(hero('a',180),vale).where,'the South Road');
assert.equal(standing(hero('a',218),vale).where,'Thistledown');
assert.equal(standing(hero('a',5,'driftwood-tavern'),vale).where,'the Driftwood, in Bellwater');
assert.equal(standing(hero('a',5,'some-other-map'),vale),null);
assert.ok(standing(hero('a',180),vale).y>standing(hero('a',116),vale).y,'the mark moves south with the hero');

const fresh=worldMapView({map:vale,heroes:[hero('<Aria>',116)]});
assert.match(fresh.markup,/a village down the south road/);
assert.doesNotMatch(fresh.markup,/broken wagon|<Aria>/);
assert.match(fresh.markup,/&lt;Aria&gt;/,'names are escaped');
assert.equal(fresh.line,'Your party is in Bellwater and its country.');

const walked=worldMapView({map:vale,heroes:[hero('Aria',218),hero('Brom',180)],places:['The South Road','The Broken Wagon','Thistledown'],cleared:['keep']});
assert.doesNotMatch(walked.markup,/a village down the south road/);
assert.match(walked.markup,/broken wagon/);
assert.match(walked.markup,/its delve is won/);
assert.match(fresh.markup,/east from Bellwater/);
const east=worldMapView({map:vale,places:['The East Road','Cresswell','The Keep Gate']});
assert.match(east.markup,/Cresswell/);assert.doesNotMatch(east.markup,/east from Bellwater/);
assert.equal(walked.line,'Your party is split between Thistledown and the South Road.');
assert.equal(worldMapView({map:vale,heroes:[hero('Aria',180)]}).line,'Your party is on the South Road.');
console.log('world map ok');
