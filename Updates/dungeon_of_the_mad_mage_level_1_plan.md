# Dungeon of the Mad Mage · Level 1

Extend the existing Yawning Portal descent into one continuous Dungeon Level. Use the local 5etools adventure for area IDs, room descriptions, encounters, treasure, traps, and connections. Use the supplied Tych Maps artwork as a visual layer over that same floor. Keep the winch, fares, saved expedition, and per-room character state working as the level grows.

## What’s available

The [local 5etools adventure](../../5etools-v2.41.2/data/adventure/adventure-wdmm.json) puts the **Dungeon Level** in chapter `02c`. Its DM reference is Map 1, ID `add` and path `adventure/WDMM/002-102.webp`. It contains 72 polygons for 71 distinct area IDs. Area `035` is the Entry Well, `03b` is Demon Reliefs, and `03d` is Pillar Forest. Area `04f` has two polygons for the Sleeping Quarters. The chapter numbers 41 main areas, several of which group separately mapped subareas. Its encounter baseline is four 5th-level characters.

| Supplied artwork | Dimensions | Approx. decoded RGBA |
| --- | ---: | ---: |
| Full composite | 4,480 × 5,916 | 101 MiB |
| Section A | 7,000 × 6,400 | 171 MiB |
| Section B | 4,550 × 3,500 | 61 MiB |
| Section C | 6,300 × 6,800 | 163 MiB |
| Section D | 4,410 × 4,340 | 73 MiB |
| Section E | 5,110 × 4,060 | 79 MiB |
| Section F | 4,900 × 3,570 | 67 MiB |

These are pixel-buffer estimates. The source folder takes about 20 MiB on disk, while decoding all seven images at once would take about 715 MiB before canvas and fog buffers. The six sections have individual bounds and large margins around the corridors.

## 1. Register the floor and the artwork

- Use the DM reference map’s coordinate system and stable area IDs for every room polygon, wall, door, token, and trigger. The current importer computes a 175 × 232 tactical grid from Map 1 metadata with 13 reference pixels per cell. Verify the grid and its origin against the walls at the well, the relief hallway, and two distant landmarks before committing placement. Keep the game’s 5-foot tactical grid consistent across all artwork versions.
- Register the composite using well-separated landmarks. Check the Entry Well, corridor corners, and the far staircase, then test several other landmarks against a quarter-cell alignment target. Store a small transform and measured bounds in a manifest. Register A–F independently before using them as high-detail sources. Review seams at corridor crossings and check visually where a redraw changes a wall or adds a decorative opening.
- Keep the DM reference available to the authoring tools. Use the clean 5etools player version as the fallback artwork when available, then the schematic. Test that fallback against the actual map. The 5etools player image has a distinct size and carries `mapParent` offset and scale data, while Wayfarer’s current paired-image path stretches the artwork to the DM map bounds. Verify the transform against landmarks before using that path for Level 1.
- Keep source JPEGs and generated artwork under the ignored `dist/assets/DungeonOfTheMadMageL1/` directory. Track area IDs, transforms, walls, and authored rules in source. Preserve the supplied artwork credits. The current build copies assets regardless of Git ignore rules, so add an explicit build opt-in for this asset pack when implementing the loader. A clean checkout should start and test the floor with its fallback.

## 2. Make the whole floor walkable

- Use Map Studio and the [wall baker](../scripts/build-map-walls.mjs) to draft a walkable floor mask, wall segments, pillars, and door edges on the canonical grid. Keep the tagged room polygons for stories and encounter placement. The floor mask also needs the untagged corridors between those polygons and the rock outside them. Verify that movement, diagonal corner crossings, jumping, line of sight, and token placement use the same geometry. The current manual-wall floor check only checks map bounds.
- Review one-way and secret doors, pits, stairs, solid columns, and elevation changes by hand. Store verified positions in authored data. Use darkness as the floor default with source-authored lanterns and other light sources. The existing moving fog and dim-light treatment should work across the whole floor.
- Attach the full floor to the existing expedition ID. Upgrade current Entry Well saves with the room’s normal revision check. Move existing party members to valid cells in area `035`, keep discovered entry features and journal history, and preserve HP, slots, items, fare receipts, and the Yawning Portal link. Reveal explored cells only where the old schematic can be mapped safely. Check that an older rejoin cannot seed another party or overwrite another player’s move.

## 3. Populate it from 5etools, then verify room behavior

Use the existing [room parser](../dist/scene-data.mjs), [scene population](../dist/scene-populate.mjs), and deterministic [feature compiler](../scripts/compile-features.mjs) to produce a reviewable draft keyed to `WDMM` and the source area IDs. The parser currently yields 13 initial creature records across 13 distinct mapped areas and 72 feature candidates across 27 areas on this floor. It finds no starting roster in Pillar Forest or the Goblin Den. Compile candidates, then review every area, including empty rooms, parent headings, and duplicate polygons. The existing `dotmm` feature sample covers one hidden creature and uses a different module and area key.

For each mapped area, record the verified placement, starting roster and attitude, conditions for hidden or later arrivals, searchable objects and loot, and links to other areas. Reuse the source DCs, creature variants, quantities, and treasure. Convert DM-only instructions into engine behavior and use player-facing summaries in the journal. Give roster members and props stable IDs so a guard who retreats into another room remains the same actor after a reload. A shared encounter rule or roster applies to both polygons of `04f` only as the source directs.

| Implementation pass | Source areas and behavior to verify |
| --- | --- |
| Entry route | **1–5.** Connect the winch landing to Demon Reliefs and Pillar Forest. Model the one-way well door, its lookout, the gray ooze approach, the cursed sword, and the two grells. The two bugbear hosts in 2b try to warn area 23. Their intellect devourers affect detection and emerge when their hosts drop. |
| Undertakers | **6–8.** Add the false-vampire toll scene, both leadership groups, the warning from the well, the alarm at the rigged door, and retreat or reinforcement choices. Reuse parley, stealth, and morale. Check that conditional forces and the two 6d polygons cannot multiply the roster or its loot. |
| Central and side rooms | **9–22.** Review searchable remains, treasure, trapped or hidden creatures, guarded routes, and environmental hazards. Include the statue-disguised black pudding in 17b and the Hall of Mirrors in 21 as tests for reveal timing and player-facing clues. |
| Xanathar posts and gates | **23–35.** Connect the early warning to the watch-post state. Implement local rosters, sleeping versus alerted guards, retreat, ambushes, and the spiked pit. Preserve the old gate’s wild-magic interaction, the separate Level 10 gate, and the mask prerequisite for the hidden demiplane. |
| Lost Halls and descent | **36–41.** Add Kelim, the Map Room, the secret tunnel, the last watch post, the disguised mimic, and the stirge trigger. Verify the staircase in **39a** as the Level 2 transition. Keep future destination prompts gated until their arrival scenes are supported. |

Use the existing adventure hooks, props, parley, and AI for supported behavior. For rules such as the intellect devourer’s emergence or the gate effects, add small authored handlers with focused tests. Track guard alerts, encounter state, and unique loot as persistent deltas. Keep the 5e stat-block lookups on the archive/catalog path and the artwork out of room saves.

## 4. Render by viewport and measure real play

- Start with an offline-resized composite and the current viewport-cropped renderer. A 1,120 × 1,479 overview costs around 6.3 MiB decoded and can remain visible through tile loads. Start the camera at the Entry Well or the returning player’s token. Measure input latency, frame time, and memory on desktop and mobile before choosing how much high-detail art to stream.
- For close zoom, generate 512-pixel tiles offline. Start from the registered composite and add A–F detail where the seam checks pass. Load only tiles intersecting the padded viewport, with a small neighbor margin. Keep a bounded decoded cache, initially 32 MiB for detail tiles, and evict tiles outside the active view first. Art resolution and tile changes stay client-side. Players can move, see fog update, and fight across an artwork seam without a scene change.
- Keep the board’s scenery cache, live token/lighting layers, and camera pan-buffer reuse. Measure fog and wall-query costs separately from artwork decode. Add spatial queries or active encounter groups where the profile shows a need, while retaining distant actor and room progress. Track room payload size and patch bytes as areas fill, especially the current per-scene copies of scenery and fog. Compare against the Worker’s 768 KiB state limit, 2,000 walls and 2,000 doors per wall set, and the authored prop limits before expanding the populated area.

## First playable milestone

Build areas **1–2b** first. Verify the well descent, movement through the relief hall, the sentries’ approach and warning, fog across the first corridor joins, and the return to the same saved expedition. Run the same route with fallback and custom artwork, with one player and two signed-in players, and with both clients near a tile seam during a save. Test a reload after an alert and a retry during a contested move. Expand by the reviewed encounter groups above once this route passes.

### Opening implementation

The expedition now connects the Entry Well, Demon Reliefs, Pillar Forest, the Slanted Room, the sword chamber, and the northern passage to the rigged door. The initial walkable mask covered the authored opening. The full-floor pass below expands it to every printed room and the far staircase. Saved expeditions upgrade with their fog, position, and prop discoveries.

The well door opens from its north face. The kenku skeleton hints at the nalfeshnee door into Area 3, where approaching the statue brings the psychic gray ooze out of the water. The dretch door is easy to see from Area 4. The well lookout warning and the plates at 6b set separate, persistent Undertaker flags. The later passes add both Undertaker crews, the cursed sword, and a Knock bypass for the well door.

The marked edges at the refuge, 14b, 28a and 28c, 30b and 31, 36c, and both ends of the 37–38–39a tunnel now use separate discovery and open states. The elemental reacts to the guard-room door. Rescuing Halleth reveals the Map Room door.

### Grell Hideout

Area 5 opens from the Pillar Forest's northern stair and west hall. Five columns provide cover. Entering the chamber stops exploration for separate Perception contests against two Grells in their alcoves. Their initiative, defeats, and lack of treasure persist with the expedition. Tentacles have paralyzing venom with a repeat save. Grapple and drag behavior is pending.

### Level 1 creature roster review

Ran the shared roster parser on all 71 mapped source areas. It found starting-roster candidates in 13 areas and flagged creature mentions in 24. Read the flagged passages, unmapped parent headings, and surrounding room text before applying changes. The third population revision adds 34 placed residents and 33 off-board actors reserved for scripted encounters. Previously published actors retain their IDs and saved condition.

| Source areas | Reviewed result |
| --- | --- |
| 1 and 6 | Added the well lookout, Uktarl’s four-person group in 6c, and five Undertakers in 6d. The alerted group moves into 6a once. The parent heading describes this same group. |
| 14b and 17 | Prying the box free animates the sahuagin baron. Disturbing the basilisk releases two centipedes. Touching the glossy statue releases the 120-HP pudding. The eleven other petrified victims are inspectable scenery. |
| 21 and 23 | The western mirrors release two temporary reflections on the first crossing. The Goblin Den adds nine sleeping goblins. The two bugbear hosts in 23b release their intellect devourers when defeated. |
| 26c, 30b, 31 and 35 | The cube appears at the bend and tests the first character’s passive Perception against 15. The air elemental starts in 30b, as specified by its parent heading. Sylvia, Flyndol, and ten giant rats populate the rat rooms. |
| 36 and 37 | The grick alpha starts asleep. Nearby story actions bring neutral Kelim out of his closet and Halleth out of the pit. Kelim rewards a rescue. Halleth points out the southern secret door and his pursuit of the Fine Fellows continues on Level 2. |
| 39–41 | The shrieker has an authored position at the north passage of 39a. The lone devourer in 39b escapes when its host falls. The Large mimic appears when its spear is touched. Twenty stirges descend in response to bright light or local combat. |

The wyvern, basilisk, dead goblins, and other remains are scenery. The scrying eyes are magical effects. Halaster’s portrait and simulacrum belong in the separate demiplane behind area 27’s portal. The source gives the shrieker’s watch-post role and leaves its exact square open. Its placement and the stirges’ light and noise triggers are authored defaults.

### Level 1 treasure review

The roster draft now includes treasure bundles and loot that requires review. The fourth population revision adds the card-table coins and ring, Harria’s trunk, the supplies in 8c, the malachite crown, and the guard-room longsword. Disturbing the basilisk in 17a releases its driftglobe. The manticore nests in area 16 hold a chain shirt, flail, wooden flute, necklace, two pouches, 21 gp, 14 sp, and 29 cp. The flute is worth 2 gp and the necklace 250 gp. Older expeditions preserve already collected loot.

The throne wand, false-mirror mask, inverted throne treasure, and king’s circlet are awarded through their room interactions. Coins and the doppelganger’s gemstone move with their original bearers.

### Undertakers, refuge, and bone throne

Uktarl intercepts an approaching party and demands 10 gp for each living character. The speaker can pay, attempt the source DC 14 Insight check to see through the disguise, or refuse and fight. A successful follow-up Intimidation check is a Wayfarer option for talking past him. Payment or a successful bluff grants that party passage past the gang’s watch and table crews. Attacking one of those guards breaks the agreement. Shared rooms verify the fee against the saved party and speaker’s purse before advancing dialogue.

Both secret openings into Area 7 use the marked edges on Map 1. Search exposes each door and opening it enables the route into the crypt. The coffin yields one flask of holy water through the normal loot panel. In Area 8a, sitting on the throne or lifting its seat triggers two serpent bites and the source poison saves. The compartment is empty and the armrests can spring again.

### Full-floor play

Layout and room-content revision 5 connect all 71 mapped areas and the Level 2 staircase on the registered grid. Merged boundary segments keep fog and sight inside the dungeon geometry. The revision adds eight secret doors and ordinary door pins beyond the opening. Published scenery keeps its wall traces and existing open doors. The harpist’s six-by-six demiplane uses a separate, wall-enclosed schematic on the same board so the mask transports only its wearer.

| Areas | Playable interactions |
| --- | --- |
| 1–8 | Sift the well sand, cast Knock on the one-way door, draw the cursed longsword, mend the broken staff, find the stone key in the fresco, and bargain with or fight the Undertakers. Retreating leaders keep their original actor records. The refuge doors, coffin, and throne trap persist. |
| 9–22 | Wear the copper helm on the throne to release the Wand of Secrets. Use the fresco key for a safe opening in the acid dome, or risk the flood with Knock or thieves’ tools. The two temple ambushes, hidden mirror shelves, and abandoned camp work through the usual play actions. |
| 23–35 | Sentries can rejoin the Worg’s Eye post. The ruined arch rolls wild magic, the dead mage gives a clue to the heart, and Dispel Magic extinguishes the candle hall. A charged wand opens the Level 10 mirror for one minute. The bronze mask leads to the demiplane and the three-question simulacrum. The watch posts have a passage bargain, a spiked pit, and an elemental door alarm. |
| 36–41 | Kelim offers his spellbook after the gricks are cleared. The inverted throne yields its axe and gems by reaching it or dispelling its magic. Halleth reveals the Map Room route. The king’s hammer exposes a gold circlet, and the staircase supports travel to and from the Arcane Chambers landing in the same expedition. |

The double doors in the Hall of Heroes use Halaster’s rune from the source deck with its DC 22 bane and spell-slot or ward boon. The rest loop uses an hourly one-in-six check in unsecured camps. It includes the source crawlers and skull-hunters. The abandoned camp has a safe rest option. The Level 2 landing has a schematic and a return route. The Goblin Bazaar, the Level 10 destination, and Halleth’s quest beyond the staircase need their own arrival and room passes.

### Build with the supplied artwork

Generate the registered overview and the 512-pixel detail tiles from the composite on the machine with the supplied map files.

```sh
node scripts/prepare-wdmm-artwork.mjs
node scripts/build.mjs --wdmm-artwork
```

The standard build includes the generated WebP overview and detail tiles when available. The `--wdmm-artwork` flag makes missing artwork a build error. Use `--no-wdmm-artwork` to build with the archive player map or schematic fallback. The original map files and generated artwork stay Git-ignored. For a Pages deployment with this artwork, upload `dist/client` from the machine with the generated assets. A Git build in a clean checkout uses the fallback. The A–F images remain local sources for a later high-detail pass.
