// What there is to find, for the Field Journal's "x of y": the creatures of each place, read from the
// same rosters the delves and the vale are built from, so a new creature is counted the day it is added.
import {keep} from './dungeon-rooms-keep.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {frost} from './dungeon-frost.mjs';
import {hold} from './dungeon-hold.mjs';
import {FINALES} from './delve-finale-data.mjs';
import {CAMPS} from './wilds-map.mjs';

const roster=floor=>[...floor.monsters,...floor.sleepers??[],...floor.guardians??[]].map(entry=>entry.name);
const lords=place=>(FINALES[place]?.bosses??[]).flatMap(boss=>[...boss.tiers.map(tier=>tier.name),...(boss.adds??[]).flat()]);
const group=(title,names)=>({title,names:[...new Set(names)].sort((a,b)=>a.localeCompare(b))});

export function bestiaryGroups(){
  return [
    group('The Count’s Keep',[...roster(keep),...lords('keep')]),
    group('The Underdark',[...roster(underdark),...lords('underdark')]),
    group('Dragon’s Forge',[...roster(forge),...lords('forge')]),
    group('The Frozen Reach',[...roster(frost),...lords('frost')]),
    group('The Broken Hold',[...hold.storeys.flatMap(roster),...lords('hold')]),
    group('The Hollow Crown',lords('crown')),
    // Boar also come down the trails.
    group('Glasswater Vale',[...CAMPS.flatMap(camp=>camp.foes.map(([name])=>name)),'Boar','Wolf','Bandit']),
    group('Any delve',['Mimic']),
  ];
}
