import {spaceDistance} from './actor-space.mjs';
import {forms} from './wild-shape-forms.mjs';

export const senseKeys = ['darkvision','blindsight','truesight','tremorsense','blindBeyond','echolocation'];

export function creatureSenses(senses) {
  const fields={};
  for(const line of [senses ?? []].flat()) {
    const sense=String(line).replace(/\{@sense\s+([^|}]+)(?:\|[^}]*)?\}/gi,'$1');
    const match=/\b(darkvision|blindsight|truesight|tremorsense)\s+(\d+)\s*(?:ft\b|feet\b)/i.exec(sense);
    if(!match) continue;
    const [,name,feet]=match, key=name.toLowerCase();
    fields[key]=Math.max(fields[key]??0,Number(feet));
    if(key==='blindsight' && /blind beyond/i.test(line)) fields.blindBeyond=true;
  }
  return fields;
}

export const creatureSense = (actor,sense) => {
  if(sense==='blindsight' && creatureSense(actor,'echolocation') && actor.conditions?.some(entry=>entry.name==='Deafened')) return 0;
  return actor?.[sense] ?? forms[actor?.wildShape?.id]?.stats[sense] ?? 0;
};
export const senseReaches = (viewer,target,sense) => creatureSense(viewer,sense)>0 && spaceDistance(viewer,target)<=creatureSense(viewer,sense);
