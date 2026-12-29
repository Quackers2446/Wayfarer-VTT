# The world: regions, a goal, and quest lines

Planned 26 December 2026. Built so far: the south road, Thistledown, the in-game world map and the Count's
Keep region. Names marked
*(working)* are placeholders.

## The goal

A party starts in a little town and works across a huge world toward the **Hollow Crown**, which they can
see early and cannot reach. Finding out what it is, and getting to it, is the game. It has an ending.

## The opening: tutorial and first chapter

It teaches the game and starts the plot. A new character wakes in a goblin cage with no class, and becomes
who they are on the way out. It ends at the little town, with a question only the wider world can answer.

| Beat | What you choose | What it teaches |
| --- | --- | --- |
| The cage | Name, race, look | Looking around, clicking things |
| Slipping out | | Moving, sight and dark, doors and locks, sneaking |
| Another prisoner | Who you were before (background). Free them or leave them | Talking, choices that are remembered |
| The plunder room | Class, by picking up what calls to you: sword, holy symbol, spellbook, lute. Gear comes with it; spells next | Equipping |
| The way out | | A real fight as your class, with something to knock over or set alight |
| Daylight | A last look over the character, with changes allowed | |

- Built on the rules the character builder already uses (`dist/character-builder-rules.mjs`), asked in story order.
- Ability scores are set from the class, and can be changed at the last look.
- A group wakes in neighbouring cages and plays it together, each choosing for themselves.
- It can be skipped: the ordinary builder stays, for second characters and experienced players.
- Freed prisoners are the little town's first people.
- Why the goblins took you is the first thread toward the Crown.
- New work: the board has not had a character with no class before.

## Decisions

| Question | Answer |
| --- | --- |
| Hub | The Driftwood stays in Bellwater: the one place to start from, come back to and delve from |
| Story start | A new story character begins small, in Thistledown *(working)*, and walks up to the city |
| Delve board | **Quick delves** (pick a place and go; loot, no story) and **story delves** (places you have walked to; the boss opens the next road). The Keep and its two side delves are entered where they are; the board is unchanged |
| World | One world map; large areas joined at their edges; grows outward a region at a time |
| Opening a region | Beat the boss of the one before. No XP, gold or collection threshold |
| Side content | Optional, and it leaves something lasting behind |
| Travel | Walk there once, then signposts. The party travels together |
| Difficulty | Regions scale to the party, so branches can be done in either order |
| Progress | Belongs to the room: one room is one campaign |

## The world

```
                          Frozen Reach
                               |
        Broken Hold            |            Dragon's Forge
             |                 |                  |
         Underdark ------- BELLWATER ------- Count's Keep
                               |
                          (the South Road)
                               |
                          Thistledown

     Hollow Crown: past it all, in sight early, sealed
```

The five places and the Crown are the delve places the game already has (`dist/delve-finale-data.mjs`), each
with its bosses. The Keep comes first and opens two roads. All five are needed to unseal the Crown. The roads
to the Black Tarn ask for all five; the Delve board's own Crown still opens after the Keep, the Underdark and
the Forge (`CROWN_NEEDS`, `dist/delve-finale-data.mjs`).

**The Underdark is reached through caves.** A cave mouth west of Bellwater leads down through a cave system
(its own area, with chambers and side delves) to the Underdark below. Like any road it is walked once, then
signposted. A far stair comes back up under the Broken Hold.

The unwalked world shows as blank map with a few rumours on it, and fills in as it is explored.

## What a region is

- A settlement with a few people, each with a problem.
- Country round it with something every short walk: a ruin, a camp, a stranger, a locked door for later.
- Two or three **side delves**, one floor each.
- One **boss delve**, the three-floor delve the game has now.
- About two or three sessions of play.

**Lasting rewards** from quests and side delves: a blessing, a companion, a new shop or service, a shortcut,
or an edge on the boss (which of the three bosses waits below, two coffins already broken). The boss delve is
open from the start; skipping the side content makes it harder.

**Afterwards** the region changes: its road opens, people recover, and the party gets one piece of the
Crown's story.

**Gold** buys passage, guides, warm gear, rumours and healing. It stays scarce.

## The caves

The way down to the Underdark is a maze, not a corridor.

- At least two ways through, loops, and dead ends that hold something.
- Named chambers on the way (a flooded gallery, a fungus grove, a long drop) and optional ones off it.
- **The Gnawed Ways** *(working; our own take on the Wormwrithings of Out of the Abyss)*: round, looping worm
  tunnels, optional and dangerous, where something still digs. They could be laid afresh each visit.
- Draft map: two made-up routes down, the worm tunnels to one side. The real layout is still to design.
- A maze has many walls and the server takes 2,000 segments a map, so the caves will need to be several areas.

## On the road

Travel should be full of small things to look into.

- **Finds** that are always there, unmarked until the party is close: a witch's shack in the woods, a wrecked
  caravan, standing stones, a hermit's tower, a ferryman, a hot spring, an old battlefield.
- **Happenings** drawn at random on a journey, none repeating until the others have been seen, about one a leg
  at most. The vale's trail meetings are the start of this.
- Most aren't fights: someone to talk to, a puzzle, a choice. Some lead to quests, and some pay off later (the
  witch remembers how she was treated).

## Quest lines

One format for the quests that ship with the game and the ones players write.

- A quest has a giver, a region, ordered steps, and what changes at the end.
- Step kinds: **talk**, **go to**, **find or bring**, **fight**, **delve**, **choose** (which can branch).
- Endings can: pay XP, coin or an item; give a blessing; open a road or shop; move someone to town; weaken a boss.
- A quest log shows what is open and where to go next. The next step is marked on the map.
- Quest state lives in the room's story and is shared by the party. The server ignores a repeated completion,
  so a reward pays once.

### Writing your own

A builder beside the dungeon builder: pick a giver and where they stand, write their lines, add steps, choose
the ending. A delve step can use one of your painted dungeons.

- Saved with the account, not only in the browser, so a quest line survives a new computer.
- Rewards default to a budget for the party's level; the author may change it.
- Custom quests can't open the roads or Crown pieces of the main story.

## Build order

Each step ends with something to play.

1. **Quests.** The format, quest log, map marker and saving. Proven in Glasswater Vale by turning the three
   errands into short quest lines with one real choice.
2. **Done: the little town.** The South Road out of Bellwater with two finds (a broken wagon with a chest, a
   fairy ring), Thistledown with three people and Berta's Stores, a signpost each way, and the **Map**
   button: fog over what hasn't been walked, rumours of the far places, and where your party is. The town is
   laid in 80 rows added under the vale (`dist/wilds-south.mjs`); the map drawings are shared with the
   editor (`dist/world-map-art.js`, `dist/world-map-view.mjs`). Not yet deployed or playtested.
3. **The opening.** Chapter one of the story, ending at the town's door. The ordinary builder stays.
4. **Done: the Count's Keep** (built before steps 1 and 3, to get the map down first). The East Road out of
   Bellwater into the Count's Country, a second area with its own map (`dist/march-map.mjs`,
   `dist/wild-areas.mjs`): Cresswell and its store, two camps, chests, signposts, and three places to go down
   (`dist/delve-sites.mjs`). The **Mill Cellar** (one floor) lights the smith's forge, which opens as a shop.
   The **Chapel Crypt** (one floor) gives a blessing on the Keep's first floor and leaves the Count one coffin
   short. The **Keep** (three floors) is entered at its gate; beating it changes what people say and opens the
   Ash Road and the caves. Not yet deployed or playtested by a party.
5. **Quest builder.** After the Keep, because writing a real quest line will show what the format lacks.
6. **Done: the other regions**, as places without a story. Each is its own map built by `dist/region-map.mjs`,
   with a settlement and stores, camps that scale, chests, signposts and places to go down.

   | Region | File | Opens after | Delves |
   | --- | --- | --- | --- |
   | The Deep Ways (the caves) | `region-deeps.mjs` | the Keep | Flooded Gallery, Deep Bore |
   | The Underdark | `region-underdark.mjs` | walking the caves | two side delves, the three-floor boss below |
   | The Ashlands (Dragon's Forge) | `region-forge.mjs` | the Keep | two side delves, the Forge |
   | The Broken Hold | `region-hold.mjs` | the Underdark | two side delves, the Hold |
   | The Frozen Reach | `region-frost.mjs` | the Forge | two side delves, one floor at the standing stones |
   | Black Tarn (the Hollow Crown) | `region-crown.mjs` | all five | the Crown |

   The Reach has no boss: the game has no frost finale yet. Names and lines are placeholders, and the Crown's
   ending is still to write. Not yet deployed or played through by a party.
7. **Later:** sealed maps (cursed delves for better loot, after the ending), trouble spreading in regions left
   waiting, holdings in cleared regions.

## What the code already has, and what it lacks

Has:

- Rooms hold several maps, and each character records which one they are on (`dist/room-state.mjs`).
- The vale draws in pieces near the camera and lays its scenery in the browser, so it isn't sent with the room.
- Signposts that list a place once somebody has walked there.
- Delve places, bosses, per-party delve records, and the dungeon builder with DM-run fights.

Lacks, and these are the risks:

- **Save size.** A room's state is capped at 1.25 MB and a map's walls at 2,000 segments. New areas must be
  laid from code and save only what changed.
- **Fights pause travel** between floors for the whole table. That matters more with a big world.
- **Content.** Every area needs layout, art, people and writing. This is the largest cost by far.

## To settle

- **First:** you write one quest line yourself before quests are built. Its needs shape the step 1 format.
- Whether *Thistledown* and its people keep their names.
- Why the goblins were taking people. This decides the opening and the Crown's story together.
- The Crown's story: who wore it, who broke it, and what each of the five places knows.
- Whether blessings stay with the campaign (the default here) or follow a character into other rooms.
