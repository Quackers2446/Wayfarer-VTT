# Random dungeons: design plan

Written 2026-12-19. **Art style: pixel isometric** (your pick).

Playable now, in the game (not deployed yet):

- **Descend from the Driftwood Tavern.** Pick a difficulty at the delve board, everyone
  readies up, and the whole party lands on one saved floor of the Count's Keep: 8 or 9
  rooms, fights matched to the party, two chests or more, a boss.
- **Or into the Underdark**, chosen at the same board: caverns cut by chasms, its own 13 rooms
  and 16 monsters, webs that slow and spore patches that poison (CON 12) friend and foe.
  A leap crosses a chasm. Shoving something over the edge loses it for good, and counts as a
  kill; heroes and lords catch the ledge instead, taking 4d6 and landing prone. Fliers don't
  fall. Those numbers are mine, not the DMG's.
- **It is dark down there.** You see by darkvision, a torch, or the light of glowcaps and
  crystals. Heroes with no darkvision and no light are handed three torches. A lit hero is
  noticed from 60 ft instead of 30.
- **Monsters fight by their stat blocks** (`dist/monster-specials.mjs`): all their attacks a
  turn, paralysis, clinging, draining, auras, webs, nets, spores, drow and drider faerie fire
  and darkness, duergar enlarge and invisibility, darkmantle darkness, the mouther's doughy
  ground and the kuo-toa's sticky shield. Simplified: confusion's wandering roll just loses the
  turn, drow skip dancing lights (they see in the dark), and only the owner can
  pull their weapon off the shield (they can let go of it for free and collect it later, or when
  the kuo-toa drops). Each player can switch monsters between portrait tokens (the default) and
  Dungeon Crawl sprites (Menu, on the tile board); custom looks are never replaced. Mummy rot lifts on a long rest, since nothing else down there can.

And on this computer only (`node prototypes/iso-crypt/serve.mjs`):

- **One room at a time** at <http://127.0.0.1:5410/rooms>, including rows you type yourself.
- **A floor without a tavern** at <http://127.0.0.1:5410/dungeon>.

The generator is `dist/dungeon-generator.mjs`, the rooms `dist/dungeon-rooms-keep.mjs`,
the delve itself `dist/delve.mjs` and the drawing `dist/pixel/`.

## The goal

Press **Descend**, get a dungeon that has never existed before: a theme, a floor layout,
a chain of hand-built rooms, monsters matched to your party, chests to open and a boss at
the bottom. Soul Knight's run structure, with D&D's freedom to talk, sneak, shove and
improvise. Ideas come from the best dungeons in D&D's history; rooms and layouts are ours.

The rule that makes it work: **rooms are hand-built, floors are generated.** A person decides
what makes a room fun. The generator decides which rooms you meet and how they connect.

## How a run plays

A run is 3 floors in one theme. A floor is 8 to 10 rooms, with one safe route to the boss
and side branches that are worth the risk.

```
 [Entrance]───[Fight]───[Fight]───[Elite]───[Boss]──▶ stairs down
                 │         │         │
             [Chest]    [Fight]   [Shrine]───[Fight]
```

| Room | What happens | Per floor |
|---|---|---|
| Entrance | Safe. Read-aloud text sets the theme | 1 |
| Fight | Monsters on a budget. Resolving it earns a small chest | 3–4 |
| Elite | One strong monster plus support, better chest | 1 |
| Shrine | A statue: pay gold for a blessing, or take a short rest | 1 |
| Chest | A big chest: pick 1 of 3 items. Or it bites | 1 |
| Boss | Its own arena and gimmick, then the boss chest | 1 |

Hazard, puzzle and merchant rooms **take the place of a side fight** when they exist; they
don't make the floor longer.

**Built (generator version 3):** every floor has 9 or 10 rooms, with a chest room, a shrine
and two of peddler, guarded chest and spring (half of floors keep an extra side fight).

| Room | What it does |
|---|---|
| Shrine | Once per character: mend (2d8 + level) or ward (temporary HP) |
| Spring | Once per character: a d6 drink, mostly good, sometimes foul |
| Peddler | Sells potions, torches and rations; buys monster parts at 3/4 price |
| Guarded chest | A locked chest with something asleep beside it: one big guardian among strewn coins, or a watch dozing round its keg. Iron grade or better |

**Guarded chests** (`dist/delve-guards.mjs`, `dist/delve-hoard.mjs`) replaced the lever locks on 24
December, at the user's asking: they liked a sleeping guardian better than a puzzle with one right
answer. So there is no order of play. Ease the key off its holder (Sleight of Hand), pick the lock,
force the lid (loud: everything wakes), hum or calm the sleepers deeper, strike first, shove the
cracked column onto them, or walk away. Coins, the creak of the lid and coming close are heard as
they are on any hoard. A guard that is dead leaves the key, and the lock can then be broken at
leisure, so nobody is shut out.

**Things to break.** Pots, crates, barrels, egg sacs, crystal clusters and the like smash with
one click (a weapon and one attack in a fight) and may spill coins or items. Powder kegs and
gas pods burst on everyone beside them and set off their neighbours.

**Monster parts.** Creatures carry what can be cut from them (spider eyes, old bones, a
grell's beak). Walking next to loose loot out of a fight picks it up. Mme Roseanne buys parts
at full price, and so does the Guild shop.

**A room is resolved, not only cleared.** Kill its monsters, talk them down or slip past them,
and it counts: the way forward opens and there is a reward. Proposed (your call):

| How | XP | Room's chest |
|---|---|---|
| Fought | Full | Yes |
| Talked down or surrendered | Full | Yes, and sometimes a favour or a clue |
| Slipped past | Half | Still there if you can open it quietly |

The game gives XP only for defeated creatures today, so this needs a new award. The Keep is
mostly undead, so it leans on sneaking; talking matters more in the Warring Caves.

**Rests.** Decided and built 24 December 2026: **HP and spell slots carry between floors, with a
limited rest at the stairs.** Half of the HP lost and of the spell slots spent at each level comes
back, rounded up (warlock slots too). A hero at 0 HP gets up with half; the dead stay dead.
Hurt pets are put right. Class resources, hit dice and lasting conditions are carried as they are.
As generated, one floor is about one full adventuring day (below), so whether half is enough over
three floors needs playtesting. The game already allows two short rests between long rests; a
shrine is a safe place to spend one.

Between floors, each player also picks **1 of 3 gifts** (a temporary feat, an extra spell
slot, a free revive), and the party chooses to go deeper or leave with what it has.

**Twists.** Floors 2 and 3 may roll one at random: the floor is flooded, your torches fail,
nobody may rest, monsters are feuding. A floor with a twist has a better boss chest.

What D&D adds that Soul Knight can't: rival factions, parleying past a fight, sneaking
through a sleeping room, and using the room as a weapon (pits, braziers, ledges, water).

## Difficulty

The game measures your party from each character's level and the party's size, so mixed
levels and odd party sizes work. **Every run uses the 2014 DMG rules**, even if some
characters are 2024 builds. Those rules count a group as more dangerous than the XP it
pays: the budgets here are the adjusted figure, and characters earn each monster's base XP. You then pick a step, two down
or two up. The dungeon is built as if everyone were that many levels lower or higher.

Example for four level 3 characters:

| Step | Built as level | Boss fight budget (XP) | Chest coins |
|---|---|---|---|
| Gentle (−2) | 1 | 400 | ¼ |
| Easy (−1) | 2 | 800 | ½ |
| Matched | 3 | 1,600 | normal |
| Hard (+1) | 4 | 2,000 | 1¼ |
| Brutal (+2) | 5 | 4,400 | 2¾ |

Brutal is a real cliff here, because 5th level is where D&D characters jump in power; the
picker should say so before you start (it doesn't yet). Below level 1, budgets are cut to
¾ and ½. Every theme needs a lord of challenge 1 or less so that Gentle runs have a boss
that fits; a party too weak even for that meets the least one alone.

### What it pays

Measured over 300 generated floors of the Keep, four characters, every fight won, before
the game's final-blow bonus:

| Party | Step | XP each per floor | Three floors | Compared with a level |
|---|---|---|---|---|
| Level 1 | Matched | 224 | 670 | 300 reaches level 2, 900 level 3 |
| Level 3 | Gentle | 224 | 670 | 1,800 from level 3 to 4 |
| Level 3 | Matched | 590 | 1,770 | about one level |
| Level 3 | Brutal | 1,918 | 5,750 | two levels |
| Level 5 | Matched | 1,918 | 5,750 | 7,500 from 5 to 6: three quarters |

So "one level per run" holds around level 3 and not everywhere. For the same level 3 party, a
floor's required fights come to 960 adjusted XP each and all of them to 1,170, against the
DMG's 1,200 for a whole day. The Keep's monsters top out at challenge 5, so it suits levels
1 to 5 until the wraith and vampire are bundled.

## Rewards

Rewards follow difficulty, and **everything carries back to your character**, settled once.

**The run keeps its own purse.** Today gold, items and XP reach your saved character the
moment they are picked up, in every room of the game. A run must not work that way, or a
wipe would have to take back gold that was already spent or handed to someone.

- What you find sits in the run's record. You can use it inside the run (drink the potion),
  but it can't be sold, traded or dropped outside.
- It is paid to your character once, when the party leaves or wipes. Doing it twice (a retry,
  a reconnect) must change nothing.
- What you **brought** and used stays used, straight away, whatever happens to the run.

| Source | What's in it |
|---|---|
| Resolved rooms | XP, as above, so harder runs pay more by themselves |
| Fight-room chest | Coins and a potion or other consumable |
| Chest room | Pick 1 of 3 items |
| Boss chest | Coins, gems and magic items |

- Built (`dist/delve-loot.mjs`): a chest stays shut and shows its chances until opened. Wooden
  and iron chests get 2 rolls, gilded and the lord's 3 (the lord's 4 on Hard and Brutal, with
  no plain supplies). Iron rolls rarity as if 2 levels deeper, gilded and the lord's 4, while
  the share that is gear to keep follows the floor's own level. Each roll picks a rarity, then a one-use find or, much less often, gear to keep. Potions
  of healing, spell scrolls (anyone can read one), spell components, +1 to +3 weapons,
  armour and shields, and the cloak and ring of protection. Not the DMG's own tables.
- **Chests can lie.** Some are mimics, some trapped, some locked (the key is in another
  room), and some cursed: open it, fight, get something better. Searching can spot these.
  Mimics become more common on harder steps.
- Coins split and contested items roll, as they do now.
- **Leaving:** between floors you can walk out and keep everything.
- **Wiping:** you keep the XP, lose the gold and items found in this run, and your
  characters wake up alive.
- **Repeating the first floor** (your call): XP that survives a wipe means floor 1 can be
  farmed. I'd pay it in full once per character level and half after that. Floors 2 and 3
  always pay in full.
- Gifts, blessings and twists end with the run.

## Playing together

Descend is built on the tavern's expeditions. **Working today:** each player readies their
own characters; unclaimed characters come along; changing the difficulty asks everyone
again; the floor opens on the last ready and survives a reload; the board offers a way back
to it; characters go home from the entrance, or from anywhere once the lord is down.
**Not yet:** the two-minute timeout, late arrivals and the vote to go deeper.

| Moment | Who decides |
|---|---|
| Descend | Each player readies their own characters. The roster and difficulty lock together, and both are shown before the last ready |
| Opening a chest | Whoever reaches it; the game's existing claim and roll settle items |
| Going deeper or leaving | Every connected player, for their own characters |
| Someone disconnects | Their characters Dodge on their turns. After two minutes their vote no longer blocks, and their share is still paid to them |
| Someone arrives late | Joins at the next stairs; the next floor is built for the new roster |

**Saving.** The room keeps the generated floor itself, not just its seed, so an update can't
change a floor someone is standing on (the generator's version isn't recorded yet).
Monsters, doors and chests have fixed ids. A floor is about 30 KB. A freshly loaded floor with four
characters saved as 158 KB locally, against the server's 1,280 KB limit, and 46 KB of that
is the same scenery stored twice. Generated floors should be stored once, and a floor left by
the stairs thrown away.

## Themes

Each theme has one thing no other theme does.

| Theme | Inspired by | Layout | Only here |
|---|---|---|---|
| **The Underdark** | Descent into the Depths, Out of the Abyss | Caverns and chasms | Light gives you away; spores, webs, long drops |
| **The Count's Keep** | Castle Ravenloft | Halls | The lord hunts you. A card reading hides the one weapon that hurts them |
| **Tomb of Riddles** | Tomb of Horrors, White Plume Mountain | Three wings | Traps and riddles first; three relics open the vault |
| **Warring Caves** | Caves of Chaos, The Lost City | Warren | Two tribes at war. Back one, betray one, or let them fight |
| **Dragon's Forge** | Forge of Fury | Halls | Lava channels, and a sleeping dragon you can rob around |
| **Giant's Hall** | Against the Giants | Huge rooms | Everything is oversized: hide under tables, stay unheard |
| **The Rotting Grove** | The Sunless Citadel | Warren | A heart tree spreads blight, so dawdling makes it stronger |
| **The Slave Pits** | The Slave Lords series | One long path | You start with no gear and have to take it back |

Later, if we find or make the art: **Fallen Starship** (Expedition to the Barrier Peaks),
with keycards and robots.

Monsters, checked against your bestiary. "Low" is party level 1–5, "High" is 6 and up.
Each theme also needs a challenge 1 lord for gentle and first-level runs: kuo-toa whip
(Underdark), animated armor (Keep, Tomb), goblin boss (Caves), fire snake (Forge), bugbear
(Giant's Hall, Slave Pits), dryad (Grove).

| Theme | Low: foes → boss | High: foes → boss |
|---|---|---|
| Underdark | myconid, darkmantle, piercer, kuo-toa, drow → kuo-toa whip, hook horror | umber hulk, drider, roper, phase spider → mind flayer, aboleth |
| Count's Keep | zombie, wolf, swarm of bats, ghoul → wight | wraith, vampire spawn → vampire |
| Tomb of Riddles | skeleton, animated armor, flying sword, iron cobra → mummy | flameskull, clay golem → mummy lord, demilich |
| Warring Caves | goblin, kobold, hobgoblin, orc, worg → ogre | hobgoblin captain, orc war chief, ettin → hill giant |
| Dragon's Forge | duergar, rust monster, magma mephit, fire snake → black dragon wyrmling | salamander, helmed horror, shield guardian → young red dragon |
| Giant's Hall | goblin, worg, orc, ogre → ettin | hill, stone and frost giants → fire giant |
| Rotting Grove | twig, needle and vine blight, giant wolf spider → green hag | shambling mound, displacer beast → treant |
| Slave Pits | bandit, thug, hobgoblin → bandit captain | cult fanatic, gladiator, otyugh → mage |

### Art for the Underdark

We have enough to do it. The free CC0 library the crypt already uses (Poly Haven) has cave
rock, cliffs, boulders, roots and dead trees. It has no mushrooms, crystals or webs, so
those and the chasms would be made in code, as the crypt's bones are. Monsters appear as
their bestiary art on standing miniatures, as now. How good the code-made pieces look is
the main risk, so the first Underdark room is a look test.

## Building rooms

A room is a small text grid, the same idea the Candle Crypt already uses:

```js
room('chapel', 'fight', 'medium', 'Braziers burn around stone coffins.', [
  '#####D#####',
  '#.........#',
  '#.f..m..f.#',
  'D..c.c.c..D',
  '#..c.c.c..#',
  '#.f.....f.#',
  '#..m...s..#',
  '#####D#####',
])
```

Every room uses the same marks: `#` wall, `.` floor, `D` door, `c` cover, `f` fire,
`p` pillar, `h` hazard, `C` chest, `S` shrine, `T` peddler, `L` lever, `W` spring, `~` chasm,
`w` web, and `s`, `m`, `b` for a
strong monster, a minion and the boss.

- **Doors are sockets.** `D` marks where a door *may* go, on one edge of the room, facing
  out. Unused sockets become wall.
- **Doorways are two squares wide**, the `D` and the next square along, and so are the
  corridors, so a Large creature (a mount, a bear, an ogre) gets everywhere.
- **The marks decide the rules**, whatever a board draws: `p` blocks movement and sight;
  `f` blocks movement only; `c` is difficult ground that gives half cover; `C` and `S` are
  difficult ground.
- **Spawn marks say a role, not a monster**, so one room works at any level.
- **Furniture marks are generic** (cover, fire, chest). Each theme supplies its own
  model: a coffin in the keep is a fallen mushroom in the Underdark.
- **Sizes:** small 7×7, medium 11×9, large 15×13, boss 17×17.
- **Free variety:** the generator rotates and mirrors rooms, so 1 room gives up to 8.

You describe or sketch a room to me, or type its rows into the preview page, and the checker
rejects blocked doors, unreachable squares, oversize rooms and doorways a Large creature
can't walk between. A paint-the-tiles editor
comes later. Target per theme: 8 fight, 2 hazard, 2 chest, 2 shrine or merchant, 2 boss.

## The generator

One **seed number** produces the whole floor, the same way every time.

1. Draw the room graph in the theme's layout: main route first, then branches.
2. Choose a room for each node by type and size; rotate or mirror it.
3. Carve corridors, open only the used doors, place keys before their locks.
4. Fill spawn marks from the theme's monsters within the XP budget: medium or hard for
   fights, deadly for bosses. No single monster far above what the party can take.
5. Dress it: theme materials, props, lights, hazards, chests.
6. Check it: every room reachable, budget respected. When locked doors arrive, walk the
   floor collecting keys until nothing new opens and require the boss to be reached;
   checking each key against its own lock would miss two locks holding each other's keys.

The generator is plain game code with no drawing, so it can be tested on thousands of
seeds, and the same floor can show on the flat board or the 3D one.

## What exists and what's missing

**Already in the game:** fog and line of sight, doors and locked doors, difficult terrain
and water, elevation and jumping, stealth, surprise, parley, shops, rests with risk, loot
rolls and coin splits, step-on traps, legendary and lair actions, regeneration, undead
fortitude, magic resistance, monster spellcasting, and automatic cover on attack rolls
and targeted Dexterity saves that allow cover.

**Missing:**

- The run's purse, leaving and wiping. Today a chest opened on a floor pays your saved
  character at once.
- XP for slipping past enemies. Talking a foe down already awards XP.
- Trapped and locked chests, and the pick-1-of-3 chest room. Mimics already appear in delves.
- Squeezing through narrow gaps. Floors are built so nobody needs to.
- Hazard rooms. Shrines bless but don't offer a rest yet.
- Monster abilities: paralysis and grabbing on a hit (ghoul, roper, mimic), spores and
  death bursts.
- Theme mechanics: light that draws monsters, rising blight, moving lava, hiding under
  furniture, keys and levers.
- The rest of the Keep's monsters (ghast, wraith, vampire) need their stat blocks bundled,
  as does every later theme.

## Build order

Each step ends with something you can play.

1. **Rooms.** Format, checker and preview page. **Done.**
2. **First random floor.** The Count's Keep. **Done.**
3. **Play it together.** Descend from the tavern, one saved floor, everyone on it. **Done.**
4. **Stakes.** The run's purse and leaving first, then XP for resolved rooms, then chests,
   mimics and treasure.
5. **A full run.** Three floors with stairs, shrines, merchant, gifts, twists, run summary.
6. **The Underdark.** Caverns, chasms and darkness. **Done**, ahead of steps 4 and 5.
7. **More themes**, their monster abilities, puzzles and the room editor.

Tomb of Annihilation is left out on purpose: your character sheets suggest you're playing
that campaign, and I didn't want to spoil it.

## The Frozen Reach: an open floor (built 2026-12-24)

A fourth choice at the delve board, and a different format: one cavern of about 92×70 squares
(`dist/dungeon-open.mjs`), not a chain of hand-built rooms, and one floor with no descent. Sites are
spread over it and joined by trails; the lord waits behind the Rime Gate, which cannot be opened,
picked or broken. A floor holds five of six events and **any three** shards open the gate
(`dist/delve-quest.mjs`): a yeti larder (clear it), a lost caravan (free the captive), three signal
fires (light them), a raiders' camp (a strongbox among sleepers), a frozen warden (skill checks, each once; the third
failure still yields the shard, at a price) and a sleeping beast (take the shard without waking it).
Also a camp with a scout who knows the way, two of peddler, spring and shrine, and two wild bands.

Added the same day, at the user's "try to add what it's missing":

- **The road** (`dist/delve-road.mjs`, texts in `dungeon-frost.mjs`): a floor holds six encounters,
  one met for every three new stretches of country walked (never in a fight, never an ambush first):
  two ambushes, fresh tracks (creep up for a surprised foe, or slip past), a blizzard (find shelter,
  or push through), a stranded traveller (rations for a potion and a bearing) and a buried sledge.
  Walking 120 ft away leaves one behind, except the blizzard, which follows. Road bands are mustered
  a difficulty step lighter.
- **Cold powers**: winter wolf and abominable yeti cold breath, the yetis' Chilling Gaze and Fear of
  Fire, the young remorhaz's heated body. This also fixed a bug on every floor: creatures of one kind
  shared a single breath weapon, so one breathing spent all of them.
- **Balance**: each floor's fights were simulated against a plain four-hero party (no spells or
  healing, open ground) at levels 1, 3, 5 and 8. The Reach's ordinary fights matched the other floors;
  its level 1 lord was far harsher, so a first-level lord now comes alone, and bands are capped at six.
  The lord at 3rd and 8th level sits at the hard end of the other floors' range. The Reach is one floor
  with about 1.2 adventuring days of XP, against about 3 for the three-floor delves.
- **Music** (CC BY 4.0, Kevin MacLeod): "Night Vigil" exploring, "Five Armies" in a fight. Tabletop
  Audio's "The Frozen Trail" would suit too, but its server refuses scripted downloads.

The count of shards, the events, the fail-forward, the road's pace and rewards and the choice of music
are not yet confirmed. Still open: the road shows nothing on the map except its ambushers, and nobody
has played a whole run through.

**Under the sky** (same day, at the user's "a little more of an open world feeling with no roof, and
more wintery vibes"). The board draws an open floor as winter country (`dist/pixel/winter.mjs`):
snowbanks, pine forest and boulders in place of rock walls, a pale sky, falling snow (off with
reduced motion or ambient effects off) and no ceiling in first person. The lord's hold stays a
fortress of blue ice, drawn whole once any of it is sighted.

- **Cabins** (`dist/dungeon-shelters.mjs`): log walls, a snowy gabled roof and a smoking chimney where
  there is a hearth. A floor has a small, a middling and a big one, each with its door in a different
  wall (north, south, east or west); the roof runs from the door to the back wall, and a cabin takes a
  smaller size rather than cut into a cave beside it. The roof lifts once someone has seen inside, and
  turns see-through when it would hide someone standing behind. Trading Post (safe), Hunter's Cabin
  (safe, chest) and Silent Homestead (undead inside, chest).
- **Caves**: the yeti larder, the sleeper's lair and a small Ice Grotto with a cache, each a mound of
  snow and rock with an open mouth facing east. They are not mechanically dark, since most winter
  monsters lack darkvision.

Which places are cabins or caves, what is in them and the forest's look are my choices.

## Finishing a run: bosses, results, the tavern's memory, boons (built 2026-12-24)

- **A bottom to reach.** The Keep, the Underdark and the Forge each end in one of three named bosses, met
  nowhere else; a run picks one the party has not beaten while there are any. Stats follow party level and
  size (`dist/delve-finale-data.mjs`). Each calls up help at half health and has a trick of its own
  (`dist/delve-finale.mjs`). Floor lords don't repeat within a run.

  | Place | Boss | Trick |
  |---|---|---|
  | Keep | The Count | heals while his coffins stand |
  | Keep | The Iron Castellan | rows of spikes rise |
  | Keep | The Weeping Lady | her wail lands round each hero |
  | Underdark | The Mind Below | takes half damage while the thrall stones stand |
  | Underdark | The Brood Queen | egg sacs hatch spiders |
  | Underdark | Old Tremor | burrows, then bursts up where the ground glows |
  | Forge | Old Smoulder | embers fall round each hero |
  | Forge | The Slag Tyrant | rows of slag |
  | Forge | The Anvil Warden | takes half damage while the anvils stand |
  | Hollow Crown | The Hollow King | the crown's light falls round each hero |

  A final room's escort is sized for the party's own level, not for the deeper floor it stands on. The
  things to break are drawn in `dist/delve-anchors.mjs`.
- **Two ways out.** `cleared` means the boss fell. `spoils` means the party left after a floor lord.
  Going deeper and leaving before the next lord falls still forfeits the run's gold and items.
- **Results screen** (`dist/delve-summary.mjs`): one card per hero with XP, loot, level-up and a few moments
  from the run. On a first clear of a place, each hero picks one of three items from its hoard.
- **The tavern remembers** (`dist/delve-records.mjs`): trophies on the Driftwood's back wall
  (`dist/pixel/trophies.mjs`), patrons talk about them, and the delve board shows the hardest clear.
  Clearing all three opens the last delve, the Hollow Crown.
- **Boons** (`dist/delve-boons.mjs`): from floor 2 each hero takes one of three, for that floor.

Still open: the boss numbers come from a crude simulation (no spells or healing) and need real play; the
Frozen Reach has no finale of its own.

