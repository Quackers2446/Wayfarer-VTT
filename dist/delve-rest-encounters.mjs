import {adjustedXP, thresholds} from './dungeon-generator.mjs';
import {keep} from './dungeon-rooms-keep.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {frost} from './dungeon-frost.mjs';
import {delveLevel} from './hub-expeditions.mjs';

const themes = {keep, underdark, forge, frost};
const lightWandererCR = {'Giant Rat':.125, Stirge:.125};
const patrol = (text, groups, avoidOnWatch = false) => ({text, groups, avoidOnWatch});
const passing = text => ({text, passes:true});
const interruption = text => ({text, hazard:true});
const tables = {
  keep: [
    patrol('Something clatters down the hall toward camp.', [['Giant Rat'], ['Skeleton'], ['Skeleton','Skeleton'], ['Skeleton','Skeleton','Zombie'], ['Wight','Skeleton','Skeleton']], true),
    patrol('Scavengers come to investigate the noise from camp.', [['Giant Rat'], ['Flying Sword'], ['Swarm of Rats','Giant Rat'], ['Ghoul','Zombie'], ['Ghast','Swarm of Rats'], ['Wight','Ghoul']]),
    passing('A ghostly steward passes. It whispers that the old guard still walks the halls.'),
    interruption('An old bell starts tolling overhead. The party has to wait for it to fall silent.'),
    passing('Something drags chains down a side passage and disappears.'),
    passing('Dust falls from the rafters. The halls go quiet again.'),
  ],
  underdark: [
    patrol('Movement in the passage draws closer.', [['Stirge'], ['Kuo-toa'], ['Drow','Kuo-toa'], ['Duergar','Drow'], ['Duergar','Duergar','Drow']], true),
    patrol('Hunters follow the scent of camp into the cavern.', [['Stirge'], ['Giant Wolf Spider'], ['Darkmantle'], ['Carrion Crawler'], ['Phase Spider','Stirge'], ['Hook Horror','Darkmantle']]),
    passing('Passing foragers trade a warning about hunters on the ceiling.'),
    interruption('A rockfall rattles through the cavern. The party pauses until the dust settles.'),
    passing('Pale lights drift across a distant ledge and disappear.'),
    passing('Something splashes across a pool deeper in the caves and moves on.'),
  ],
  frost: [
    patrol('Something sniffs along the drifts toward the camp.', [['Kobold'], ['Wolf'], ['Wolf','Wolf'], ['Dire Wolf','Wolf'], ['Yeti','Wolf']], true),
    patrol('Hunters have followed the smoke of your fire.', [['Kobold'], ['Tribal Warrior','Wolf'], ['Ice Mephit'], ['Berserker','Tribal Warrior'], ['Winter Wolf','Ice Mephit']]),
    passing('A herd of reindeer crosses the snow at a distance and does not look your way.'),
    interruption('A squall tears at the camp. The party hunches down until it blows over.'),
    passing('Far off, something howls, and something else answers from farther still.'),
    passing('The ice booms underfoot, settles, and is quiet.'),
  ],
  forge: [
    patrol('Kobold scouts follow the light from camp.', [['Kobold'], ['Kobold','Winged Kobold'], ['Duergar','Winged Kobold'], ['Azer','Duergar']], true),
    patrol('Creatures from the furnace come looking for an intruder.', [['Kobold'], ['Steam Mephit'], ['Magma Mephit'], ['Imp','Magmin'], ['Spined Devil','Steam Mephit'], ['Hell Hound','Magmin']], false),
    passing('A soot-covered worker passes and warns the party to stay clear of the steam vents.'),
    interruption('A steam vent bursts nearby. The party pauses while the air clears.'),
    passing('Hammer blows ring out from an empty doorway, then fade.'),
    passing('A line of glowing embers moves down the far hall without stopping.'),
  ],
};

export function delveRestPolicy(map) {
  const theme = map.module === 'Delve' && themes[map.pixel?.theme];
  if (!theme) return null;
  return {id:'delve-rest-'+theme.id, caption:theme.name+' wanderers', delve:true, faces:6,
    chance:{faces:6,min:1,max:1}, rows:tables[theme.id].map((row,i)=>({...row,min:i+1,max:i+1}))};
}

export function delvePatrol(map, party, row) {
  const levels = party.map(delveLevel), step = map.pixel.step ?? 0;
  const bars = thresholds(levels, step);
  const budget = Math.min(bars.easy + (bars.medium - bars.easy) / 2, thresholds(levels).medium);
  const monsters = themes[map.pixel.theme].monsters;
  const group = row.groups.map(names=>({names,xp:adjustedXP(names.map(name=>lightWandererCR[name] ?? monsters.find(monster=>monster.name===name).cr),levels.length)}))
    .filter(group=>group.xp<=budget).sort((a,b)=>b.xp-a.xp)[0];
  if (!group) return [];
  const counts = new Map();
  for (const name of group.names) counts.set(name,(counts.get(name)??0)+1);
  return [...counts].map(([name,count])=>({name, source:'MM', count:String(count)}));
}
