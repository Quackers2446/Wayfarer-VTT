# Glasswater Vale: the open country outside the Driftwood

Asked for 24 December 2026: a big, non-delve open area outside the tavern to explore — a lake to fish and
boat on, a mountain with sunset views, animals, berries, goblin camps, random encounters; peaceful things as
well as fights; fully built and tested; free pixel art.

## Decisions

- **A floor of the tavern hub**, not an expedition: module `YPHub`, key `glasswater-vale`. You walk out of the
  Driftwood's lake door and walk back. It saves with the room, needs no server change and works with several
  players. Cost: initiative is room-wide, so a fight out here pauses walking between floors for everyone.
- **One hand-laid map**, the same for every table (scatter is seeded), 208 × 160 squares. Camera looks
  north-west by default, so the Greyback stands in the north-west and never hides what is walked on. The first
  vale (80 × 64) is its north-west corner, unchanged; Bellwater and the rest of the country are round it.
- **Art:** Ninja Adventure by Pixel-boy and AAA, CC0 (trees, plants, animated water, waterfall, boat,
  animals, tents, music). Fetched from a copy that carries the pack's licence and README. Animals the pack
  lacks (deer, rabbit, fox, duck, heron) are drawn here, dot by dot.
- **Gold stays scarce, but fishing pays.** Forage is worth copper. A creel of 12 fish from the bank is worth about 4 to 8 gp, and 11 to 16 gp from deep water. Camp chests hold what a level 1 chest does.

## The country

| Where | What is there |
| --- | --- |
| South-east | Trailhead: the North Road from Bellwater, signpost, lantern |
| South | Perrin's Landing: dock, boats, shack, nets, campfire; Old Perrin (rod, bait, buys fish, errands) |
| Middle | Glasswater Lake: reeds, lilies, shallows to wade, Heron Isle reached only by boat |
| North-west | The Greyback: switchback to the summit, cairn and view; waterfall; owlbear cave |
| West | Pinewood: berries, mushrooms, deer glade, Mother Sorrel's hut (herbs, one potion a day) |
| North-east | Rattletooth goblin camp: tents, palisade, cookfire, chest |
| East | Meadow: flowers, rabbits, standing stones |
| South-west | Fallen watchtower, second camp |

## Bellwater and the wider country (asked 25 December)

"Driftwood Tavern as just one of the buildings in a beautiful city that overlooks the plains and mountains and
also forests and a lake that borders it and a river that runs through it", open world, much larger, drawn in
chunks. The picture sent for mood was a film still; the city, its buildings and names are our own.

| Where | What is there |
| --- | --- |
| Bellwater | Red-roofed streets, the Driftwood among them, Market Square, the Bell Tower, Millbridge, Lake Quay |
| Lantern Hill | South-east of the city: two flights up, and the view over roofs, Mere and mountains (V) |
| South of High Street | The Colosseum (`dist/colosseum.mjs`, art in `dist/pixel/colosseum-art.mjs`): walled oval; Varro, Master of Games, takes PvP challenges. Laid after everything else so the rest of the country does not shift |
| Far east | The East Road out of Eastwood to the Count's Country: a second area with its own map (`dist/march-map.mjs`); see `WORLD_PLAN.md`. Everything the two areas share is listed per area in `dist/wild-areas.mjs` |
| The other regions | The caves, the Underdark, the Ashlands, the Broken Hold, the Frozen Reach and Black Tarn (`dist/region-*.mjs`): each its own map, with its own ground, weather and light. A region's map is left out of the save while nobody is in it |
| Far south | The South Road (a broken wagon and its chest, a fairy ring) down to Thistledown: Berta's Stores, a well, three people (`dist/wilds-south.mjs`, rows 160 to 239) |
| West | Bellwater Mere with boats and Chapel Isle (a chest, herbs; boat only) |
| North | The Silverrun from Silverrun Head, Gannet's Mill, Longmeadow, Orchard Farms |
| South-west | The Elderwood, the Mossy Shrine, Woodcutters' Rest, Thornwood Hideout (bandits, a chest) |
| East | Eastwood |

**Finds** (`dist/wild-finds.mjs`) are small themed clusters laid by seed in open ground off the ways, about
150 across all the areas: camps and wrecks to search, apples, honey and mushrooms to gather, graves and
carvings to read, wells, shrines and haystacks, crystal seams, snowmen. A new kind is one entry there; where
they stand follows from the area's seed. Searched or picked, one is spent for half an hour.

**Animals can be petted** (`dist/petting.mjs`): click one, press F, or use the button over it. Cats, dogs,
chickens and ducks stay put; rabbits and frogs keep a short distance; deer, foxes and herons only let a hero
near who carries foraged food. A petted dog follows for a while. Others nearby see it, sent like an emote.

**The first-person map** (`dist/pixel/minimap.mjs`) starts blank out in the country and fills in where the party
has been (`dist/explored.mjs`, twelve squares' sight, shared by the room). Marked from the start: the city, roads
out, each area's main delve and where its towns lie. Side delves, chests, signposts and camps have to be found.

- The Driftwood's back door opens onto Driftwood Lane. Its front door still leads to the Yawning Portal.
- **Signposts** walk a hero (and followers) to another. Only the Driftwood is listed from the start; the
  others are painted on once somebody has walked there.
- **Cards wait to be asked for.** Standing beside something raises a small marker on the board; the card opens
  when the marker (or the thing) is clicked, and a step away puts it away again. Chests, climbs, ledges and
  eggs still show by themselves.
- **Chunks:** the board builds the country in 16 × 16 pieces near the eye and lets go of far ones
  (`dist/pixel/wilds.mjs`). The scenery is not sent with the room: each browser lays it from `wilds-map.mjs`.
- **Room limits:** walls are joined into runs (the server takes 2,000 segments), and a vale nobody is looking
  at is saved without its ground and walls.
- **Long walks:** on boards over 20,000 squares the path search aims at the target (`findPath`, `combat.mjs`).

## Seasons (asked 26 December)
The country wears the season the calendar says: winter December to February, spring to May, summer (the art as
drawn) to August, autumn to November. It is paint only; no rule or route changes with it.
- **Winter:** snowy ground with trodden ways, snow on roofs, walls and lamps, snow-laden trees, frozen
  fountain, ice on the shallows and margins (the deeps stay open for boats), falling snow. No flowers, wheat,
  lilies, frogs, butterflies or fireflies.
- **Autumn:** turned leaves (pines stay green), fallen leaves on the ground and on the air.
- **Spring:** fresher green, small flowers in the grass, petals on the air.
- To look at another season on one screen: `localStorage['wayfarer-season']='autumn'` and reload
  (`dist/pixel/seasons.mjs`).

## Shops (asked 26 December)

"More buildings with meaning (weapon/armor store, magic item shop, bakery, or actually useful things)." Five
shops stand along High Street between the Driftwood and the church, each with a hanging sign, a keeper at the
door and something out front. Walk up to the keeper and click the marker.

| Building | What it does |
| --- | --- |
| Maud's Bakery | A hot pie (5 sp, 3 + level temporary HP, once a day); rations |
| The Ember Anvil | Weapons, armour, ammunition. Buys armour and ammunition |
| Rope & Lantern | Torches, oil, rope, tools. Buys supplies and monster parts |
| The Green Phial | Healing potions, thrown flasks. Buys potions and monster parts |
| The Curiosity Shelf | Scrolls (up to Revivify), magic items, gems and components |
| The Lantern Chapel | Heals heroes at the door, the fallen (not the dead) too: 1 gp per level a head |

- They are counters over the quartermaster's ledger (`dist/town-shops.mjs`), so the server checks every trade.
- **New goods are buy-only** (weapons, the added scrolls and magic items): a resale price would turn gear
  already found in delves into coin.
- No shop has an inside; raising the dead is not offered.

## Things to do

- Fish (dock, any shore, from a boat): cast, wait, strike, reel. Species by water and hour; junk, a bottle
  holding a few gold.
- Boat outing: boats on the board itself, rowed by clicking the water; stepping out on any shore.
- Sunset and summit views through the hero's eyes, in the same world. Foraging that regrows. Cooking at a fire. A field journal of animals, fish and places.
- Goblin camps (fought with the ordinary rules), owlbear cave, random encounters on the trails.

## Files

`dist/wilds-map.mjs` layout · `dist/wilds-country.mjs` Bellwater and the wider country · `dist/pixel/city.mjs` buildings · `dist/wilds.mjs` rules and prompt cards · `dist/wilds-fishing.mjs` fishing ·
`dist/wilds-boats.mjs` boats and rowing ·
`dist/wilds-angling.mjs` the rod on the board · `dist/wilds-angling-panel.mjs` its panel ·
`dist/wilds-fish-art.mjs` the catch pictures · `dist/pixel/rod-hand.mjs` the rod in first person · `dist/wilds-views.mjs` field journal · `dist/pixel/wilds.mjs` scenery, water, animals ·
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

- Fish show as shadows (bigger shadow, bigger fish). Click water within 30 ft to cast there; a float
  dropped by a shadow draws that fish. Striking during a nibble scares it off. The float others see is where
  you threw it; the shadows are on your screen only.
- A boat left empty drifts back to its mooring once nobody is within 30 ft of it.
- Nothing ambushes a boat. A fight ashore leaves rowers aboard; **Step ashore** still works.
- The vale has no fog of war: it is open country, seen as far as the eye goes.

## Not done

- Not tried with two real players at once (only the shared-room rules and one browser).
- The far country (mill, farms, woods, hideout, shrine) has been seen in a test renderer and the map tests, not
  walked end to end in the app. The shrine is scenery and a place name; nothing happens there.
- Fighting out here still pauses walking between floors for the whole table.
