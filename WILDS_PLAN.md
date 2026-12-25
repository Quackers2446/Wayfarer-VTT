# Glasswater Vale: the open country outside the Driftwood

Asked for 24 December 2026: a big, non-delve open area outside the tavern to explore — a lake to fish and
boat on, a mountain with sunset views, animals, berries, goblin camps, random encounters; peaceful things as
well as fights; fully built and tested; free pixel art.

## Decisions

- **A floor of the tavern hub**, not an expedition: module `YPHub`, key `glasswater-vale`. You walk out of the
  Driftwood's lake door and walk back. It saves with the room, needs no server change and works with several
  players. Cost: initiative is room-wide, so a fight out here pauses walking between floors for everyone.
- **One hand-laid map**, the same for every table (scatter is seeded), 80 × 64 squares. Camera looks
  north-west by default, so the Greyback stands in the north-west and never hides what is walked on.
- **Art:** Ninja Adventure by Pixel-boy and AAA, CC0 (trees, plants, animated water, waterfall, boat,
  animals, tents, music). Fetched from a copy that carries the pack's licence and README. Animals the pack
  lacks (deer, rabbit, fox, duck, heron) are drawn here, dot by dot.
- **Gold stays scarce.** Fish and forage are worth copper. Camp chests hold what a level 1 chest does.

## The country

| Where | What is there |
| --- | --- |
| South-east | Trailhead: the path back to the Driftwood, signpost, lantern |
| South | Perrin's Landing: dock, boats, shack, nets, campfire; Old Perrin (rod, bait, buys fish, errands) |
| Middle | Glasswater Lake: reeds, lilies, shallows to wade, Heron Isle reached only by boat |
| North-west | The Greyback: switchback to the summit, cairn and view; waterfall; owlbear cave |
| West | Pinewood: berries, mushrooms, deer glade, Mother Sorrel's hut (herbs, one potion a day) |
| North-east | Rattletooth goblin camp: tents, palisade, cookfire, chest |
| East | Meadow: flowers, rabbits, standing stones |
| South-west | Fallen watchtower, second camp |

## Things to do

- Fish (dock, any shore, from a boat): cast, wait, strike, reel. Species by water and hour; junk, a bottle
  holding a few gold.
- Boat outing: boats on the board itself, rowed by clicking the water; stepping out on any shore.
- Sunset and summit views through the hero's eyes, in the same world. Foraging that regrows. Cooking at a fire. A field journal of animals, fish and places.
- Goblin camps (fought with the ordinary rules), owlbear cave, random encounters on the trails.

## Files

`dist/wilds-map.mjs` layout · `dist/wilds.mjs` rules and prompt cards · `dist/wilds-fishing.mjs` fishing ·
`dist/wilds-boats.mjs` boats and rowing ·
`dist/wilds-angling.mjs` the rod on the board · `dist/wilds-views.mjs` field journal · `dist/pixel/wilds.mjs` scenery, water, animals ·
`dist/pixel/wilds-art.mjs` sprites · `dist/assets/pixel/wilds*.png` art · `dist/assets/audio/wilds-*.mp3`
music · `scripts/test-wilds.mjs`.

## Status

- [x] Art found, licence checked, previewed
- [x] Art in the repo with credits
- [x] Map and reachability test
- [x] Scenery, water and animals on the board
- [x] Door, travel, people, camps, chests
- [x] Forage, journal, cooking, errands, encounters
- [x] Fishing
- [x] Boat, fishing and views moved onto the board
- [x] Sound
- [x] Browser walkthrough, full test run, README

## How it behaves

- The camps fill again 30 minutes after they are cleared; bushes regrow in 8; trail meetings are at least 4
  minutes apart and never near the fires or the trailhead. The journal can turn them off altogether.
- Camps are sized from everyone at the table. Old Scratch the owlbear is asleep until woken, and hits hard:
  a lone level 3 character can be knocked down in one turn.
- A whole party down is carried to Perrin's fire (no tavern staff out here).

## Boats and views (changed 24 December)

The first version showed the boat, fishing and summit as painted full-screen scenes. They read as cutscenes, so
all of it now happens in the world: no separate screen for anything but the journal.

- A boat left empty drifts back to its mooring once nobody is within 30 ft of it.
- Nothing ambushes a boat. A fight ashore leaves rowers aboard; **Step ashore** still works.
- The vale has no fog of war: it is open country, seen as far as the eye goes.

## Not done

- Not tried with two real players at once (only the shared-room rules and one browser).
- Fighting out here still pauses walking between floors for the whole table.
