import {readFile,readdir,writeFile} from 'node:fs/promises';
import {monsterAttack,repeatedAttacks,monsterRechargeActions} from '../dist/encounters.mjs';
import {adventureRestPolicies} from '../dist/rest-tables.mjs';
import {keepMonsters} from '../dist/dungeon-rooms-keep.mjs';
import {underdarkMonsters} from '../dist/dungeon-rooms-underdark.mjs';
import {forgeMonsters,forgeSleepers} from '../dist/dungeon-rooms-forge.mjs';
import {frostMonsters,frostSleepers} from '../dist/dungeon-frost.mjs';
import {crystalMonsters,crystalSleepers} from '../dist/dungeon-crystal.mjs';
import {finaleCreatures} from '../dist/delve-finale-data.mjs';
import {hold} from '../dist/dungeon-hold.mjs';
const root=new URL('../../5etools-v2.41.2/data/',import.meta.url),maps={},policies={},monsters={};
for(const file of await readdir(new URL('adventure/',root))){if(!/^adventure-.*\.json$/.test(file))continue;const data=JSON.parse(await readFile(new URL('adventure/'+file,root))),module=data.id??file.slice(10,-5),result=adventureRestPolicies(data,module);Object.assign(maps,result.maps);Object.assign(policies,result.policies);}
const required=new Set(Object.values(policies).flatMap(p=>p.rows.flatMap(r=>r.creatures.map(c=>c.name.toLowerCase()+'|'+c.source.toLowerCase()))));
const bestiary=new URL('bestiary/',root),raw=new Map();
for(const file of await readdir(bestiary)){if(!/^bestiary-.*\.json$/.test(file))continue;const data=JSON.parse(await readFile(new URL(file,bestiary)));for(const m of data.monster??[])raw.set(m.name?.toLowerCase()+'|'+m.source?.toLowerCase(),m);}
function resolve(m,depth=0){if(!m||depth>12)return null;const parent=m._copy?resolve(raw.get(m._copy.name.toLowerCase()+'|'+m._copy.source.toLowerCase()),depth+1):{};if(m._copy&&!parent)return null;const result={...structuredClone(parent),...structuredClone(m)};
 // Text substitutions do not change combat statistics. Unsupported structured
 // modifications are left to the existing source overrides / runtime behavior.
 for(const op of [m._copy?._mod?.['*']].flat().filter(Boolean))if(op.mode==='replaceTxt'){
  for(const field of ['action','trait'])if(result[field])result[field]=JSON.parse(JSON.stringify(result[field]).replace(new RegExp(op.replace,'gi'),op.with));
 }
 if(m._copy?._templates?.some(t=>t.name==='Reduced Threat')){result.hp.average=Math.floor(result.hp.average/2);if(['H','G'].includes(result.size?.[0]))result.size=['L'];for(const ability of ['str','dex','con','int','wis','cha'])(result.save??={})[ability]=String(Number(result.save?.[ability]??Math.floor((result[ability]-10)/2))-2);for(const field of ['action','trait'])if(result[field])result[field]=JSON.parse(JSON.stringify(result[field]).replace(/\{@(hit|dc) ([-+]?\d+)\}/g,(_,kind,n)=>'{@'+kind+' '+(Number(n)-2)+'}'));result.restXpMultiplier=.5;}
 return result;}
// Crystal dragons are only printed in Fizban's Treasury; everything else comes from the Monster Manual.
const reference=({name})=>name.toLowerCase()+(/crystal dragon/i.test(name)?'|ftd':'|mm');
const delveRoster=new Set([...keepMonsters,...underdarkMonsters,...forgeMonsters,...forgeSleepers,...frostMonsters,...frostSleepers,...crystalMonsters,...crystalSleepers,
  ...hold.storeys.flatMap(storey=>[...storey.monsters,...storey.sleepers])].map(reference));
// The named bosses at the bottom of each delve, the help they call and what hatches for them.
for(const name of finaleCreatures())delveRoster.add(reference({name}));
for(const id of delveRoster)required.add(id);
// A chest in a delve's treasure rooms is now and then a mimic.
required.add('mimic|mm');
// Only the traits the combat engine reads.  The worded ones carry their numbers in the text.
const readTraits=/^(Pack Tactics|Nimble Escape|Magic Resistance|Undead Fortitude|Echolocation|Incorporeal Movement|Legendary Resistance.*|Reckless|Magic Weapons|Flyby|Swarm|Fey Ancestry|Brave|Turn Immunity|Turn Resistance|(Lightning|Fire|Cold|Acid) Absorption|Keen (Smell|Hearing|Sight|Hearing and Smell|Hearing and Sight))$/;
const wordedTraits=/^(Regeneration|Pounce|Charge|Trampling Charge|Sneak Attack.*|Martial Advantage|Surprise Attack|Relentless.*)$/;
for(const id of required){const m=resolve(raw.get(id));if(!m?.hp?.average||!m.ac?.[0]){if(delveRoster.has(id))throw Error('Missing delve stat block '+id);continue;}const keys=['name','source','size','hp','ac','speed','str','dex','con','int','wis','cha','save','cr','type','attachedItems','resist','immune','vulnerable','conditionImmune','senses','passive','tokenHref','hasToken','token','isNpc','restXpMultiplier'];const attacks=m.action?.flatMap(monsterAttack)??[];
 const breath=monsterRechargeActions(m.action)
  // A mind blast stuns as well as hurts; each target saves again at the end of its turns.
  .map(action=>action.name==='Mind Blast'?{...action,condition:'Stunned'}:action)
  // Ezmerelda's curse only hurts when it ends, so it is left out.
  .filter(action=>(action.damage||action.condition)&&action.name!=='Curse');
 monsters[id]={...Object.fromEntries(keys.filter(k=>m[k]!=null).map(k=>[k,m[k]])),...(breath.length&&{rechargeActions:breath}),attacks,multiattack:repeatedAttacks(m.action,attacks),// Only the traits the combat engine reads. Regeneration needs its wording for the amount and what stops it.
  trait:(m.trait??[]).filter(t=>readTraits.test(t.name)||wordedTraits.test(t.name)).map(t=>wordedTraits.test(t.name)?{name:t.name,entries:t.entries}:{name:t.name}),
  ...(m.reaction?.some(r=>/^(Parry|Split)$/.test(r.name))&&{reaction:m.reaction.filter(r=>/^(Parry|Split)$/.test(r.name)).map(r=>({name:r.name,entries:r.entries}))})};}
// Two final bosses whose printed limits the parser can't read. Extract Brain only works on a held, stunned
// victim, which nothing here checks, so it is left out; the vampire makes two attacks, one of them a bite.
if(monsters['mind flayer|mm'])monsters['mind flayer|mm'].attacks=monsters['mind flayer|mm'].attacks.filter(attack=>attack.name!=='Extract Brain');
if(monsters['vampire|mm']){
  const [strike,bite]=monsters['vampire|mm'].attacks.map(attack=>attack.name);
  monsters['vampire|mm'].multiattack=[{name:strike,disadvantage:false},{name:bite,disadvantage:false}];
}
for(const policy of Object.values(policies))for(const row of policy.rows){
 if(row.none)row.text='No encounter.';
 else if(row.creatures.length)row.text=row.creatures.map(c=>c.count+' × '+c.name).join(', ');
 else row.text='A narrative encounter occurs. See the corresponding result in the adventure table.';
}
await writeFile(new URL('../dist/rest-encounters.json',import.meta.url),JSON.stringify({version:1,maps,policies,monsters}));
console.log(Object.keys(maps).length+' map references, '+Object.keys(policies).length+' scoped encounter tables, '+Object.keys(monsters).length+' available monster stat blocks.');
