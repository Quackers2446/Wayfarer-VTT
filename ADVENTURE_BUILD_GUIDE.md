# How to request adventure builds in Wayfarer

For the planning agent. Your job is to turn what the DM wants into build requests for the Claude Code session working in this repository (the "builder"). The DM owns story, plot, dialogue and encounters in play. You ask only for maps, assets and tools.

## Ground rules

1. **One map per request.** Send the next one after the DM has looked at the last.
2. **Send a grid, not a description.** An ASCII plan (below) is exact and needs no follow-up questions. Prose like "a spooky crypt with side rooms" costs a round of guessing.
3. **Keep features out of map requests.** Anything under "Needs new code" goes in its own request.
4. **Ask the DM, don't invent.** If a map's purpose, size or mood is unclear, ask the DM before writing the request.
5. **Original content only.** No art, maps or music copied from other games or books. New third-party art needs a licence that allows it, recorded in `dist/assets/pixel/credits.json`.

## Send this first (one-time setup)

Maps painted in the in-app Dungeon builder are saved in the DM's own browser or app, which the builder cannot write to. Paste this before any map:

> Set up a shipped adventure for DM mode, named `<adventure name>`:
> 1. A module in `dist/` that holds authored dungeons in the `custom-dungeon.mjs` shape, listed with "Your own dungeons" even when the DM has painted none.
> 2. Carry `rugs` and `decor` through `dungeonFloor`, so shipped maps can use them.
> 3. When the DM switches map, put the party on that map's Party start. Today it ignores it and lands them mid-map.
> 4. A test that loads every shipped map and checks that all floor is reachable and every door is a valid doorway.
> Don't commit or deploy unless I say.

Anything shipped this way is downloadable by anyone who uses the site, so a curious player could read the maps. Shipped maps reach the site and desktop app only after a deploy, which is the DM's call.

## What a map can be

- **Grid:** 12×10 to 96×96 squares, one square = 5 ft. About 30×20 to 50×40 suits one floor.
- **Style (one per map):** `keep` (stone), `underdark` (cavern), `forge`, `frost` (ice cave), `tavern`.
- **Floors and levels:** one flat level per map. For stairs or a second floor, ask for a second map. The DM switches maps outside combat from Table tools → Map & grid.
- **Doors:** two squares wide, across a two-wide passage, with wall at both ends.
- **Light:** wall torches and braziers. Rule of thumb: one every 5–8 squares, or the map reads dark.
- **Passages:** make them two wide so a party can move past each other.

### Furniture

Available in the in-app builder and in shipped maps:

| Effect on the square | Pieces |
| --- | --- |
| Cover (`c`) | barrel, crate, table, rack, coffin |
| Blocks (`p`) | pillar, brazier |
| Blocks, can be seen over (`f`) | fountain, shrine |
| Decoration (`.`) | bones, rubble, candles, coins, pot |

Also drawable in shipped maps (state the effect you want for each, and ask for a render check in your style):

- **Living and working:** books, bunk, bench, stool, chair, armchair, couch, hearth, cookfire, firewood, plant, banner, mapboard, cage
- **Tavern:** counter, casks, keg, bottles, roundtable, longtable, lowtable, cardtable, dicetable, roulette, cat
- **Forge and mine:** anvil, crucible, moulds, trough, coal, ore, orepile, orecart, ingots, vent
- **Cave and ice:** stalagmite, boulders, mushrooms, glowcap, crystals, spores, web, cocoon, eggsac, gaspod, iceboulder, pine, tent
- **Set pieces:** column, spire, colossus, post

**Wall decor** (after setup): window, net, herbs, wheel, shield, cardsign, lantern, painting. **Rugs** (after setup): position, size, colour (red, blue, green, ochre), round or not.

**Dressing:** every piece needs a reason to be there. Ask for small groups that show what a room is for, set against walls. A bare room beats random crates.

**Layout:** prefer loops, more than one way in, and one landmark the players can navigate by.

## Map request format

Copy this. Coordinates are `x` = column from the left, `z` = row from the top, both starting at 0.

```
BUILD MAP
id: cellar-01
name: The Old Cellar
style: keep
purpose: storage below a keep; a guard post on the west side   (for dressing, not plot)
mood: cramped, lived-in

legend:
  #  wall
  .  floor
  S  party start (exactly one)
  T  floor with a torch on the wall beside it
  D  door: two D side by side = door on their north edge; two stacked = on their west edge
  t table (c)   b barrel (c)   p pillar (p)

plan:
##################
#T.....####.....T#
#..t...####......#
#........D.......#
#S.......D.......#
#......####......#
#......####..p...#
#bb....####......#
#T.....####.....T#
##################

notes: east room should feel emptier than the west
done when: all floor reachable, renders in 2.5D and first person, screenshots of both
```

## Monsters, allies and tokens

Don't ask the builder to place these. The DM does it at the table with **Add monsters**, choosing monster, ally or bystander, and whether it is hidden from players. Give the DM a list instead:

| Map | Where (x,z) | Creature (exact name) | Count | Side | Hidden |
| --- | --- | --- | --- | --- | --- |

- About 300 creatures are built in. Use exact Monster Manual names where possible.
- For one that isn't listed, ask the DM to add it in the Homebrew desk.
- Ask the builder for new art only if a key creature or character needs its own look. One request each: who, size, colours, one reference sentence.

At the table the DM can also move anything, reveal or remove creatures, open doors, start and end fights, edit walls, adjust fog, mark difficult terrain and set spawn points.

## Needs new code (separate request each)

Ask only when a scene truly depends on it. Say what the players should see and do, and how the DM controls it.

- Raised ground, balconies or stairs within one map
- Water, lava, chasms, bridges
- Outdoor, town or wilderness maps
- Chests, traps or levers that players can interact with
- Monsters already placed on a map when it loads
- Read-aloud text or DM notes attached to rooms
- A new map style, furniture piece or monster sprite
- A map built from a supplied picture

## Asking for changes

Point at coordinates and say what is wrong: "cellar-01: at (13,6) swap the pillar for two barrels against the east wall." For looks, attach a screenshot.

## What to expect back from the builder

- The map added to the shipped adventure, its test passing, and the build succeeding (another session may share the build folder, so it waits its turn).
- 2.5D and first-person screenshots, taken in a muted browser that is closed afterwards.
- A plain list of anything it could not do as asked.
- No commit or deploy without the DM's say-so.
