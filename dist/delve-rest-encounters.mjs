import {adjustedXP, thresholds} from './dungeon-generator.mjs';
import {keep} from './dungeon-rooms-keep.mjs';
import {underdark} from './dungeon-rooms-underdark.mjs';
import {forge} from './dungeon-rooms-forge.mjs';
import {frost} from './dungeon-frost.mjs';
import {crystal} from './dungeon-crystal.mjs';
import {hold} from './dungeon-hold.mjs';
import {delveLevel} from './hub-expeditions.mjs';

const themes = {keep, underdark, forge, frost, crystal, ...Object.fromEntries(hold.storeys.map(storey => [storey.storey, storey]))};
/** A floor with its own tenants keeps its own wanderers; otherwise they go by the look of the place. */
const placeOf = map => map.pixel?.storey ?? map.pixel?.theme;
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
  crystal: [
    patrol('Claws click on stone, coming toward the light.', [['Kobold'], ['Darkmantle'], ['Cockatrice','Kobold'], ['Basilisk'], ['Xorn','Darkmantle']], true),
    patrol('Claim-jumpers have found your camp.', [['Kobold'], ['Kobold','Winged Kobold'], ['Duergar','Kobold'], ['Duergar','Duergar'], ['Gargoyle','Duergar']]),
    passing('A flight of tiny crystal dragons passes far overhead, chiming to one another.'),
    interruption('A shelf of crystal breaks loose nearby. The party waits for the ringing to stop.'),
    passing('Somewhere a single crystal sounds a long note, and another answers it.'),
    passing('The light in the walls dims, holds, and comes back.'),
  ],
  forge: [
    patrol('Kobold scouts follow the light from camp.', [['Kobold'], ['Kobold','Winged Kobold'], ['Duergar','Winged Kobold'], ['Azer','Duergar']], true),
    patrol('Creatures from the furnace come looking for an intruder.', [['Kobold'], ['Steam Mephit'], ['Magma Mephit'], ['Imp','Magmin'], ['Spined Devil','Steam Mephit'], ['Hell Hound','Magmin']], false),
    passing('A soot-covered worker passes and warns the party to stay clear of the steam vents.'),
    interruption('A steam vent bursts nearby. The party pauses while the air clears.'),
    passing('Hammer blows ring out from an empty doorway, then fade.'),
    passing('A line of glowing embers moves down the far hall without stopping.'),
  ],
  'hold-warrens': [
    patrol('Small feet patter toward the firelight.', [['Giant Rat'], ['Goblin'], ['Goblin','Goblin'], ['Goblin','Goblin','Worg'], ['Bugbear','Goblin','Goblin']], true),
    patrol('A goblin patrol has smelled your supper.', [['Kobold'], ['Wolf'], ['Kobold','Kobold'], ['Hobgoblin','Goblin'], ['Worg','Goblin','Goblin'], ['Ogre','Goblin']]),
    passing('A goblin runs past without looking, clutching an enormous cheese.'),
    interruption('A goblin alarm gong sounds somewhere close. The party holds its breath until it stops.'),
    passing('Two voices argue down the passage about whose turn it is, and move off.'),
    passing('Something squeaks in the wall, and thinks better of it.'),
  ],
  'hold-war': [
    patrol('Sentries with torches are working their way toward camp.', [['Goblin'], ['Orc'], ['Orc','Goblin'], ['Gnoll','Gnoll'], ['Orc','Orc','Orc']], true),
    patrol('The smell of your fire has drawn a hunting party.', [['Tribal Warrior'], ['Gnoll'], ['Hobgoblin','Hobgoblin'], ['Bugbear','Orc'], ['Orog','Orc'], ['Ogre','Orc']]),
    passing('A column of porters tramps by in the next hall, singing about ale.'),
    interruption('War drums start up close by. The party waits for them to finish.'),
    passing('Somebody is being shouted at about spearheads, a long way off.'),
    passing('A war beast howls in its pen, and is told to shut up.'),
  ],
  'hold-vaults': [
    patrol('Something scrapes along the flagstones toward you.', [['Giant Rat'], ['Skeleton'], ['Skeleton','Skeleton'], ['Ghoul','Skeleton'], ['Gargoyle','Ghoul']], true),
    patrol('Scavengers come out of the dark to see what is warm.', [['Giant Rat'], ['Darkmantle'], ['Rust Monster'], ['Ghoul'], ['Carrion Crawler'], ['Gelatinous Cube','Skeleton']]),
    passing('A cube slides by at the end of the corridor, polishing it, and does not turn.'),
    interruption('A counterweight drops somewhere in the walls. The party waits until the grinding stops.'),
    passing('A dwarf’s voice asks for the password, waits, and gives up.'),
    passing('Water drips. For once, that is all it is.'),
  ],
};

export function delveRestPolicy(map) {
  const id = map.module === 'Delve' && placeOf(map), theme = themes[id];
  if (!theme) return null;
  return {id:'delve-rest-'+id, caption:theme.name+' wanderers', delve:true, faces:6,
    chance:{faces:6,min:1,max:1}, rows:tables[id].map((row,i)=>({...row,min:i+1,max:i+1}))};
}

export function delvePatrol(map, party, row) {
  const levels = party.map(delveLevel), step = map.pixel.step ?? 0;
  const bars = thresholds(levels, step);
  const budget = Math.min(bars.easy + (bars.medium - bars.easy) / 2, thresholds(levels).medium);
  const monsters = themes[placeOf(map)].monsters;
  const group = row.groups.map(names=>({names,xp:adjustedXP(names.map(name=>lightWandererCR[name] ?? monsters.find(monster=>monster.name===name).cr),levels.length)}))
    .filter(group=>group.xp<=budget).sort((a,b)=>b.xp-a.xp)[0];
  if (!group) return [];
  const counts = new Map();
  for (const name of group.names) counts.set(name,(counts.get(name)??0)+1);
  return [...counts].map(([name,count])=>({name, source:'MM', count:String(count)}));
}
