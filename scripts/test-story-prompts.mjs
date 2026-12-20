// The map flags whoever the story is waiting on, and stops once they have been heard.
import assert from 'node:assert/strict';
import {makeActor,newBattle} from '../dist/combat.mjs';
import {hubPartyQuest,hubPrompts,YP_FIRST} from '../dist/hub-quests.mjs';
import {storyPrompts} from '../dist/story-prompts.mjs';
import {actorPartyId} from '../dist/parties.mjs';

const map={key:YP_FIRST,module:'YPHub',cols:40,rows:30,size:20};
const hero=makeActor({id:'h',name:'Hero',side:'party',x:5,y:5});
const durnan=makeActor({id:'d',name:'Durnan',side:'neutral',hubId:'durnan',x:20,y:20});
const battle={...newBattle(),actors:[hero,durnan]};
const party=actorPartyId(hero) ?? 'party';

const actions=()=>storyPrompts(battle,map,party).map(mark=>mark.action);
assert.deepEqual(actions(),['talk-durnan'],'flagged from across the room');
assert.equal(storyPrompts(battle,map,party)[0].actor,durnan);
assert.equal(battle.story?.hubParties,undefined,'looking does not write quest state');

const quest=hubPartyQuest(battle,party);
Object.assign(quest,{metDurnan:true,quest:'offered'});
assert.deepEqual(actions(),['read-board']);
quest.quest='accepted';
assert.deepEqual(actions(),[]);
quest.quest='resolved';
assert.deepEqual(actions(),['homecoming']);
quest.homecoming=true;
assert.deepEqual(actions(),[]);

quest.metDurnan=false;
assert.deepEqual(storyPrompts({...battle,round:1},map,party),[],'quiet during a fight');
assert.deepEqual(hubPrompts(battle,{...map,module:'LMoP'},party),[]);

console.log('test-story-prompts: ok');
