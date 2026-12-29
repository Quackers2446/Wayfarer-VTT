# Wayfarer roadmap

**Fix these first:** problems and quality-of-life work that should come before new features are in
`FIXES.md`.

Things to build, in the order they should be built. Keep this file current: when a step ships, mark it
**Done** and say what it left behind; when a plan changes, change it here first. Older plans live in
`DUNGEON_PLAN.md` (random dungeons) and `plan.md` (voice signalling).

Each step ends with something you can play, so any of them can stop there.

| # | Plan | Status |
|---|------|--------|
| 1 | More height in dungeons: slopes, stairs, ladders, climbing, tall rooms | All 8 steps and walk-under bridges **done**, not yet deployed or playtested |
| 2 | First-person view as an option | **Playable** on generated floors (`/first-person.html` locally; **V** in any delve), not yet deployed; see "The demo" |
| 3 | Pixel effects: wire in as many of the 453 PVFX Foundry effects as we can | **Done**, steps 0 to 8: 425 of 453 effects wired; the old clips stay where they are the better picture. Not yet deployed |
| 4 | Daily login rewards: a big calendar window, in the style of Realm of the Mad God | **Built** (24 December 2026), not yet deployed or playtested; needs migration 0018 |
| 5 | A UI theme that matches the game: try it on buttons, hotbar, panels and prompts | **Step 1 built** (Menu or Profile, "Carved look"); table controls only, not going further; live, off by default |
| 6 | Pets that follow you, with small benefits; some fight | **Built** (24 December 2026), not yet deployed or playtested; see "Pets" |
| 7 | Field Journal: creatures met, fish, pets, and records (kills, deaths, table losses) | **Built** (26 December 2026), not yet deployed or playtested; counting starts with this version |
| 8 | PvP bouts: any two sides of the room's characters in a random themed arena, out of each other's sight | **Built** (26 December 2026), not yet deployed or playtested with friends; friendly (nobody dies, nothing spent is kept). Called at the Colosseum in Bellwater, south of High Street; each side may bet gold |
| 9 | The world: a starting town, regions on one world map, the Hollow Crown as the goal, quest lines and a quest builder | **Started** (26 December 2026): South Road, Thistledown, the world map and every region (Keep, caves, Underdark, Forge, Hold, Reach, Black Tarn) built, without plot or quests, not yet deployed; see `WORLD_PLAN.md` |

Suggested order, with plan 3 done: the first-person **spike** (2.0, cheap, tells us how much of plan 2 is
real), then plan 1 steps 1 to 3, then the rest of plan 2. Height is what makes first person worth having:
looking down from a gallery is the payoff. The pixel effects will need a height offset (plan 1) and a
billboard mode (plan 2).
Plan 4 (the login calendar) is mostly separate: its rules, server and window (steps 0 to 4) can be built
any time, and its claim effects and cosmetic rewards use plan 3, so do those last.

---

## 1. More height in dungeons

### The goal

Rooms and the ways between them have real vertical shape, like the isometric dungeons with huge drops:
sunken floors, galleries, ledges, bridges, stairs, ladders, climbable rock. It does not need to be
immense every time. Most floors get a few changes of height; now and then one room is a tall set piece.

### What is already in the game

Don't rebuild these. Most of the rules exist; what's missing is the shapes and the ways to move between them.

- **Heights per square.** `wallData.floorBands` gives a set of squares a height in feet (`groundFt`).
  A band can be solid ground or a `passUnder` deck (a floor above a floor: a bridge or gallery you can
  walk under). `floorBandGroundAt` / `floorBandDeckAt` in `map-walls.mjs` read them.
- **The rules, in `elevation.mjs`.** Altitude, ceilings (`ceilingAt`), flying, high ground (`hasHighGround`:
  standing 5 ft or more above a foe gives advantage), the walk-up limit (`WALK_STEP_FT` = 5 ft, `canStepUp`),
  and `walkSurfaceAt` for stepping onto a cell. Movement in `combat.mjs` (`findPath`) already checks the
  step rule, so a path will not climb a 10 ft ledge.
- **Falling.** Fall damage (`fallingDamage`), drop edges (`isDropEdge`, with `onJump`), jumping, and an
  altitude change action that logs "climbs"/"descends".
- **Generated dais and galleries.** `dungeon-platforms.mjs` raises a 5 ft step to a 10 ft top against a
  wall in a room, and `platformBands` turns it into floor bands. The renderer builds them from
  `floor.platforms` (`heights` in `pixel/scene.mjs`) and `footing()` stands figures on top.
- **Camera.** Orthographic, 42 degrees down, rotatable (`view.azimuth` in `pixel/scene.mjs`).

### What is missing

- Ground that **slopes** (heights are whole 5 ft steps today; the mesh is boxes).
- **Stairs and ladders** as things you walk or climb. Today a rise over 5 ft is simply a wall.
- **Climbing**: no climb speed, no Athletics checks, no climbable rock faces, no ropes.
- **Stacked rooms**: a tall room with several galleries, bridges across a chasm, a shaft between levels.
- **Height in the generator.** Every room is level except for the occasional dais. The paths *between*
  rooms (corridors, doors) are always flat, so there is no height "in travelling".
- **Seeing height.** A tall block hides the squares behind it in the fixed camera. (Sight and fog
  count height since step 4.)
- **Monsters that use it**: archers who take the gallery, things that pull a ladder up or drop on you.
- Check whether distance for ranged attacks counts altitude (I haven't confirmed it does).

### Design choices to settle first

These are recommendations; change them here if you disagree.

1. **One map, stacked surfaces, not separate levels.** Use the existing deck idea (a surface above a
   surface) for galleries and bridges instead of loading a second map for "upstairs". It keeps fog,
   multiplayer saves and the party together on one board. The stairs between *floors* of a run stay as
   they are.
2. **Stairs and gentle slopes cost nothing extra**, as in the 5th edition rules. A **steep** slope or rough
   scramble costs 1 extra foot per foot, like climbing.
3. **A ladder is an object**, so the object rules apply (`structures.mjs`: AC, HP, weak to fire if wood). It
   can be burned, cut or pulled up. It takes both hands, so you can't carry or drag while on it, and it
   is a choke point (one creature per rung run).
4. **Climbing a rock face** is Athletics (DC 10 easy, 15 hard) or a climb speed. A failure by 5 or more is a
   fall. A rope or ladder makes it automatic. Fall damage keeps the existing rule.
5. **Facing doesn't matter and neither does the camera.** No rule depends on which way the view points.

### Build order

1. **Slopes and stairs you can see and walk.** Let heights be finer than 5 ft (2.5 ft steps), build a
   proper height-field mesh in `pixel/scene.mjs` (ramps as sloped quads, stairs as steps, cliffs as rock
   faces down to the lower floor), and let `floorBands` carry a slope or a `steep` flag. Pathing already
   works if each step is within `WALK_STEP_FT`. *Playable:* a hand-built test room with a stair and a ramp.
   Watch the worker's save validation, which may reject new band fields.

   **Done.** A platform square can carry `way`, `kind` (`ramp` or `stairs`), `riseFt` and `steep`; its
   shape is worked out in `pixel/relief.mjs`. Going up a steep square costs double. To try it, run
   `python3 scripts/serve.py` and open `/height-test.html` (not published); the room is
   `height-test-floor.mjs`. Daises in delves are now drawn taller (5 ft is half a square) with rock faces.

   Left behind, for later steps:
   - The generator places stairs (steps 5 and 6) but still no ramps or steep scrambles.
   - The camera hides squares behind tall ground, and a stair climbing away from it looks flat, because
     its risers face the other way (step 4; turning the camera shows them).
   2. **Ladders and climbing.** A climbable link between two squares that differ by more than 5 ft: a ladder
   object, climbing movement cost, the Athletics check for bare rock, and enemies using them in
   `findPath`. A click-to-climb prompt on the ladder (obvious, on the map). *Playable:* climb to a gallery.

   **Done.** A floor plan lists `climbs` (ladder, rope or rock); `climbing.mjs` has the rules. Ladders and
   ropes are part of ordinary movement for heroes and monsters (each foot climbed costs one extra) and can
   be burned or cut down. Rock is an Athletics check from the card at the top of the screen; a climbing
   speed walks it. Reaching for things now counts height everywhere, so loot, chests, bodies and
   monsters that are up high can be got at from up there and not through a ledge.

   Left behind, for later steps:
   - A climb is instant, so there is no being caught halfway and no choke point.
   - Monsters never try bare rock without a climbing speed, and no character sheet feature grants one yet.
3. **Edges and falls.** Shove or knock a creature off a ledge (hook into `forced-movement.mjs` and Shove),
   rope descents, a "jump down" prompt, falling onto someone. Most of the fall rules exist; this is
   wiring and checking.

   **Done.** Shoving or pushing a creature off a drop of 10 ft or more makes it fall; if someone is
   underneath, they make a DC 15 Dexterity save or take half the damage and go down too. Standing at an
   edge, a card at the top of the screen offers "Jump down" (5 ft of movement). Leaping off raised ground
   takes fall damage, and on floors built from a floor plan a leap only rises 5 ft (more with Jump or
   Step of the Wind), so it no longer replaces stairs and ladders. Ropes came with step 2.

4. **Seeing it right.** Fade or dither anything tall that stands between the camera and a token; show
   which level you're on; make the camera follow vertical moves; give fog and line of sight a height
   (a cell higher than the viewer's eye blocks the cells behind it; looking down from a gallery sees
   past low cover). Do this before the generator makes tall rooms common, or they will be unplayable.

   **Done.** On floors built from a floor plan, sight runs straight from one pair of eyes to the other,
   and ground above that line is in the way (`sight-height.mjs`): fog, targeting and monsters noticing
   you all follow it, the same in both directions. So the foot of a ledge can't be seen from back on it,
   or the reverse. The camera follows people up and down, and looping spell clips are drawn on the
   ground they cover. Figures behind tall ground already showed as faint outlines, and name plates
   already say how high someone is, so neither needed new work.

   Left behind (lantern and brazier light now respects height too, see step 9):
   - A looping area that straddles a ledge is drawn at the height of its middle.
5. **Generator, rooms.** More shapes in `dungeon-platforms.mjs`: sunken floor with a stair, mezzanine
   over a lower floor (deck plus stair), bridge across a pit, stepped pyramid. Keep the existing
   guarantee that enough level floor remains to fight on.

   **Done.** Raised furnishings now come as a dais, a stepped gallery, a gallery up a flight of stairs or
   a sheer loft with a ladder or rope. New room shapes: a sunken cistern, stepped terraces, a causeway
   between cuts of lava, and the three set pieces below. No furnishing may cut off a square, for one-square
   creatures or for large ones.

   Left behind (walk-under bridges came later, step 9):
   - The mezzanine is still a solid gallery.
6. **Generator, travelling.** Give each room a base height and let corridors and doors slope or stair
   between rooms, so loops can join a low route to an upper gallery. This changes the graph in
   `dungeon-generator.mjs`; the connectivity check must become height-aware, and every room must be
   reachable by walking with no climbing check (shortcuts may need one).

   **Done.** Rooms sit at 0, 5 or 10 ft, a child room within 5 ft of its parent and a lord's room usually
   5 ft above it, with stairs in the corridors between. Every floor is checked in the tests to be
   walkable to every square, chest and monster without a roll (ladders, ropes and lifts count).
7. **Set pieces per theme.** At most one tall room a floor: the Underdark's chasm cavern with ledges and
   ropes, the Forge's gantries and lifts over lava, the Keep's tower stair with galleries.

   **Done.** The great stair, the chasm cavern and the gantries, on about three floors in five. A chain lift
   is a new kind of climb: anyone rides it, hands full or not, for 5 ft of movement.
8. **Monsters use height.** Ranged foes prefer galleries (`enemy-tactics`, `enemy-ai-roles`), brutes drop
   onto the party, foes pull ladders. Re-check difficulty: high ground helps both sides.

   **Done.** Shooters start on the high ground and step up to it when nobody gets a free swing for it.
   Smart foes already shove people off ledges. A brute that cannot walk to anyone this turn jumps down.
   A shooter at the head of a ladder or rope can haul it up (bonus action, once a fight for each); it drops
   back after a round, when the fight ends or when the holder goes down, so nothing up there is lost.
   Where shooters may start high, the floor brings about a tenth less. Large monsters start at doorway
   level or on a dais, and flyers now cross drops.

   Left behind:
   - The difficulty figure is a guess. Nobody has played these fights yet.
   - In 116 simulated fights ladders were pulled 10 times and brutes jumped 3 times, so both are rare.
   - The Driftwood tavern and painted maps have no new height.
9. **Walk-under bridges, and light with height.** Asked for after the first eight.

   **Done.** Three set pieces have a bridge to walk under or over: a plank bridge on the Keep's great
   stair, a stone arch in the Underdark and an iron catwalk in the Forge (room templates have a `decks`
   layer). Clicking a bridge square means the level you are already on. A bridge turns see-through while
   someone is under it or your character is below and near, and is clicked through while it is. Bridges
   block sight and torchlight through them; torch, lantern and brazier light counts up and down as
   distance and is shadowed by ledges. You can jump off the side of a bridge.

   **Over and under are two squares, and areas have height.** Two creatures can stop one above the other
   (on a bridge and under it, or under someone flying 10 ft or more up), and a flyer cannot descend onto
   one. Click a figure to mean that creature; click the bare square to walk to your own level there. Spell
   areas, breath weapons, lasting zones, fog, magical darkness and Silence reach only so far up and down,
   and do not pass through a ledge or a bridge; aiming picks the surface or creature you click.

   Left behind:
   - While someone is under a bridge its planks are click-through; **B**, or the button at the top of the
     board, turns clicks back onto them.
   - Large creatures walk under bridges, not along them (they are one square wide).
   - Nothing makes a knocked-out or prone flyer fall: it stays in the air. That rule is not written yet.
   - Frost floors have no bridge room.

### Risks

- The fixed isometric camera is the weakest point. A 30 ft shaft can hide half the room. Step 4 is not
  optional.
- The generator is the part most likely to produce an unplayable floor. Add a checker that fails floors
  with unreachable rooms and test it across many seeds before turning it on.
- Painted and drawn maps (like the Yawning Portal painting) have no height-field. This plan covers the
  pixel-floor maps only: delves first, then the Driftwood tavern.

---

## 2. First-person view (option)

### The goal

An option, per player, to see the same game through the selected character's eyes. The rules do not
change: delving, combat, doors, fog, turns and saves all work as they do now. Only what you see and how
you point at things changes. Other players can stay on the isometric board.

### Does it already work, since the game renders in 3D?

Partly. The world does, the camera does not.

**What carries over**

- The pixel board is a real three.js scene (`pixel/scene.mjs`): wall, floor and prop meshes, lights
  (braziers and torches in a pool of 20), shadows and doors that animate. A first-person camera can look at
  the same scene.
- The renderer only shows state ("Nothing here decides anything" in `pixel/figures.mjs`). Every rule
  stays where it is, so this is a view, not a second game.
- Views are already pluggable (`registerBoardView` in `board-views.mjs`), and the rest of the screen asks
  the board where things are through `boardProjection`, not through the canvas. A first-person board
  can answer the same questions.
- Fog is a set of visible and explored squares (`fog.visible`, `hasExplored`), which first person can use
  as it is.

**What doesn't carry over**

- **The camera and the pixel look.** The camera is orthographic and the "render small, edge and band the
  colours" pass (`finish` shader in `scene.mjs`) is tuned for it: the dot grid comes from
  `pixelsPerUnit()` and the outline test reads orthographic depth. A perspective camera needs a fixed
  low-resolution target (for example 384 by 216, upscaled with nearest neighbour, which is the classic
  look and simpler than today) and outlines on linearised depth.
- **Figures.** Creatures are upright flat planes stretched by `1 / cos(42 degrees)` to look right under the tilted camera, with
  face art drawn on a separate layer. In first person they need scale 1, to turn to face you (the
  Doom look), and the face layer reworked.
- **Ceilings.** I found no ceiling geometry in `scene.mjs`; the view is from above. Rooms need ceilings (or
  an open dark void in caves) and the walls need checking from inside.
- **Picking.** Clicks are turned into squares by intersecting a ray with the flat ground plane
  (`unproject` in `pixel/board.mjs`). It needs to intersect real heights and token sprites, and a
  crosshair or mouse-look.
- **Knowing what's behind you.** A turn-based game needs the whole party and the foes in view at once.
  First person needs a minimap (the isometric board in a corner is the obvious one), edge markers for
  tokens out of view and quick turns.
- **Effects.** Spell and attack effects (`board-effects.mjs`, `drawn-projectiles.mjs`) are placed by
  projecting squares to the screen. Whether they survive a perspective camera is **unchecked**; the spike
  should look.
- **Maps with no 3D floor.** Painted and drawn maps have no wall geometry. The option is only offered on
  pixel-floor maps (delves, the Driftwood tavern).
- **Cost.** Seeing far means more draw calls and more shadow work. Needs a view-distance cull and fog, and
  a check on phones.

### How it plays

Keep the rules exactly; choose the controls to fit them.

- **Grid steps, not free running.** W and S move one square (5 ft) with a smooth glide; Q and E turn; the
  mouse looks. In exploration it is free; in combat each step spends movement like any other move. Clicking
  a square (found by ray) still moves there along the same path with a ghost preview.
- **Facing is only a view.** No rule uses it, so turning is free and never provokes anything.
- **Whose eyes.** Your selected character. In combat the camera follows the active creature on your side;
  on a foe's turn it holds on you, with a short cut to the foe when it acts. Each player chooses their own
  mode; the shared state is untouched.
- **Targeting.** A crosshair and hover tooltips reuse the existing hover and prompt code. Prompts stay
  on screen top-centre, never in a corner only.
- **Comfort.** FOV slider, head bob off, reduced motion respected.

### Build order

### The demo (24 December 2026)

Built in `dist/pixel/first-person.mjs` and `eyes-math.mjs`, with a second camera in `scene.mjs`. It covers
the spike and most of steps 1 to 4. `dist/first-person.html` opens a solo delve in it (local only, keeps
your room); **V**, or the game Menu, switches any delve.

**Works, checked in a muted headless Chrome at 1440×900, 60 fps:** walking and turning with the keys,
drag to look, click to move, opening a door, a chest, a monster's body and a dropped purse, longbow
attack and monster turns, ceilings per room, name tags hidden behind walls, a small map, markers for foes
out of view, all three themes, raised ground (walking up a ramp onto the height test room's dais), switching back to the
map view. Each new character or fight opens facing the nearest foe.

**Walking smoothness (same day):** the eyes cross a keyboard step at an even pace (`walkEye`), a held key
steps every 205 ms rather than 205 ms plus the step's own work (both views), ceiling heights are kept
instead of rebuilt every frame. To shorten each step's stall in both views, sight now tries each wall only
against the rays pointing at it (same polygons as trying every wall, over 3,900 viewpoints), dark floor is
shaded in one draw, and unchanged map notes are kept. Sixteen steps went from 26 stalls over 50 ms to 5,
on a busy machine both times; not re-measured on a quiet one.

**Second pass (24 December 2026), checked in a muted headless Chrome**

Works through the eyes: stairs, ramps, ladders, ropes, rock faces (from the card), jumping down, chain
lifts, walking over and under a bridge, flying, a large hero and a large foe, longbow and monster turns,
Fire Bolt, Fireball and Web, and a phone-sized touch screen (drag to look, tap to walk). The desktop app
opens it offline on an M2 at 59 frames a second standing and 54 walking, in one hidden-window run.

Fixed in that pass:
- The view turns to a foe that attacks from outside it.
- Lasting areas now stand in the room: loops for every area (`EYES_ZONES` in `pvfx-map.mjs`), strands
  painted on the floor for Web.
- A party member just ahead draws in instead of filling the view.
- In a shared room the eyes are one of your own characters.
- The little map opens into a big one of everything explored, with party names (click or tap it, or **M**).

**What is left**
- **Not checked:** a real second player, the desktop app in a visible window, and most spells and weapons
  one by one.
- A large burst such as Fireball covers much of the view for a moment.
- No field of view slider (scroll or − / + instead). Rock handholds, levers and loot marks are blocky up
  close; the art was drawn to be seen from above.
- Generated floors only: painted maps, the tavern included, keep the map view.

0. **Spike (do first, small).** A key toggles a perspective camera at the selected token's eye height,
   free look only, on a generated delve. No new rules, no clicking. Output: a screenshot, a frame rate and a
   list of what broke, written into this section. This decides how much of the rest is real.
1. **View mode and the pixel look.** Register it as a board view, the fixed low-resolution target, the
   outline pass on linear depth, eye height by creature size, a field of view setting.
2. **Figures, ceilings and fog.** Camera-facing sprites at the right scale, ceilings and wall checks,
   distance fog, hide your own token.
3. **Picking and the screen.** Ray picking against floor and sprites, crosshair, hover tooltips, nameplates
   and floating numbers through `boardProjection.point`, minimap, off-screen markers.
4. **Moving and acting.** Step, turn and click-to-move with a path ghost; attack, cast, talk, open doors and
   chests from the view. *Playable:* a full delve in first person.
5. **Turn flow and effects.** Camera follow, foe-turn cuts, spell and attack effects checked and fixed.
6. **Polish.** Door opening animation from inside, light and shadow tuning, and the elevation payoff:
   looking down from galleries once plan 1 step 4 has landed.

### Risks

- Combat readability. The isometric board is good at showing everything at once, first person is not.
  The minimap and markers (step 3) matter more than any rendering polish.
- The orthographic-only assumptions in `scene.mjs`. The spike should list every one before the plan is
  finalised.
- Multiplayer. The option is local and changes no saved state, but check that nothing on screen quietly
  assumes the shared camera.
- Testing. The renderer has little unit testing. Put camera maths, picking and projection in pure
  functions with tests, and check the rest in a real (muted) browser.

---

## 3. Pixel effects: PVFX Foundry 1.4

### Status: Done (steps 0 to 8), not yet deployed

**425 of 453 effects are wired**, plus 87 of the 207 colour variants. `node scripts/pvfx-coverage.mjs --list`
shows what plays each one. 14 were not imported: the 13 sci-fi weapon effects under P, and
`crafting/fishing-bobber-splash`, because the game has no fishing. Another 13 are imported but switched off:
scenery loops (torch, candle, lantern, dust, spores, haze, crystal glow, water shine, chimney smoke,
pot and trough steam, sparking wires). They were tried and read as random clutter. One more,
`holy/barrier-block`, lost its only spell when Wall of Force went back to its video.

"Wired" means a rule plays the effect when its name, event or board state turns up. It does not mean that
today's content sets off all 439: many hazard, monster-move and feature effects wait for something with a
matching name, and no new traps or hazards were added to the delve generator.

**Old clips are kept on purpose** where the pack has no close match (your call, 24 December 2026): they
play even on a pixel board. `KEEP_CLIP` and `KEEP_CLIP_ZONES` in `pvfx-map.mjs` list the spells and lasting
areas, judged clip beside effect; add or remove a name to switch it. The same rule covers spells and weapons
with no pixel entry of their own, a sphere or whirlwind being moved, summoned weapons, the wall aiming
preview, and any clip (or "no animation") a player picks in the editor.

Left behind:

- Atmosphere is deliberately sparse and replaces section I: the Driftwood hearth fire, coals kicked out of a
  brazier, embers over a standing brazier, steam from Forge floor vents (with the art's nozzle rubbed out, see
  `BARE` in `pvfx.mjs`), motes on a shrine, bubbles on Forge lava, the way out once a floor is won, and
  weather you choose.
  The board already draws its own fires, lamps and water. **Ambient effects** is now just On or Off.
- `dist/pvfx-map.mjs` is now the truth for what plays where. It differs from the lists under A to O in places.
- Most mappings have not been watched in play. Check them in `pvfx-gallery.html` (local only) and at the table.
- Effects are 24 dots to a square, the board's own size. One-shots on creatures are capped in width, and big
  areas are drawn with larger, chunkier dots.
- Only the lit tier was imported (15 MB in `dist/assets/pvfx/`). The strict, retro tier was not.
- The arena still uses `damage-effects.mjs`, as do boards set to Cinematic.
- The emote wheel has not been tried between two live players.
- Deploying needs both Pages and the RoomSync Worker (the emote message).

### The goal

Use as many of the pack's 453 pixel-art effects as make sense, so that every hit, spell, condition, trap,
loot drop and bit of atmosphere in the pixel board has a matching effect in the same art style. The target
is **at least 95% of the pack used** (at least 430 effects; the 13 sci-fi weapon effects are the planned exception), with every skipped effect listed with a reason.
A script reports the count, so "as many as we can" is measured, not guessed (step 1).

### The pack

`/Users/quackers/Downloads/pvfx-foundry-thirteen-spritesheets.zip` (95 MB unpacked). I unpacked it into a
scratch folder, read it as data only, ran nothing from it, and `CHECKSUMS.sha256` verified clean. Keep the
zip out of the repo; the import script (step 0) reads it from wherever it is.

- **453 effects in 23 families**: 294 one-shots and 159 seamless loops, 7,866 frames per tier, plus 207
  colour variants of 52 effects (healing palettes, hazard colours, UI rarity colours, crystal colours).
- **Licence: CC0** for the sheets, manifests and docs. No credit is required. Still, add an entry to
  `dist/assets/pixel/credits.json` (the same shape as the other CC0 packs there), noting PVFX Foundry 1.4.0
  and that its toolkit (pixelfx) is MIT. This matters: **the game's current spell and attack clips are JB2A,
  CC BY-NC-SA** (see `NONCOMMERCIAL_ASSETS.md`, 255 MB in `dist/assets/animations/`). PVFX could eventually
  replace them and remove that commercial blocker.
- **Small.** Every effect, lit tier, grid layout: **10.5 MB** (strict tier 3.4 MB). Against 255 MB of video.
- **Format** (`FORMAT.md`, `IMPORTING.md`): `effects/<family>/<effect>/<lit|strict>/<grid|packed>/` with a
  `sprite-sheet.png` and `manifest.json`. A grid sheet is 8 columns, row-major, cells of `size`
  (`source_size` in the manifest), nearest-neighbour. `pack.json` carries, per effect: `size`, `pivot`
  (where it anchors), `frames`, `frame_ms`, `loop`, tags, a description, and for build-ups `impact_ms`: the
  moment of the hit. That last one lets damage numbers and sounds land on the hit. Use grid sheets (they
  need only `pack.json`); packed sheets need the manifests.
- **Two tiers.** `lit` is full colour with soft glows. `strict` is a limited palette with hard alpha. Use
  lit; keep strict as an option for a retro or low-power setting.
- **Sizes run 12x20 to 180x136 px.** The board draws 24 dots to a square (5 ft), so a fireball impact
  (96x64) is about 4 squares wide. I looked at three sheets (an area warning ring, a spike trap, a dagger
  slash): the ground effects are already drawn at an oblique angle, close to the board's 42 degrees, so
  they should sit on the floor without re-projecting.

### How the game shows effects today (so we know what to hook)

- **Spells** play JB2A video clips as page overlays (`spell-visuals.mjs`), placed through
  `boardProjection`, at most 10 at once. 278 of the 282 built-in spells already have a clip; four force
  spells fall back to a plain coloured burst (`builtin()` in `spell-animation-library.mjs`). Clips have a
  kind (burst, ray, cone, line, wall) and an anchor (caster or target).
- **Weapon attacks** play small video clips (`attack-visuals.mjs`, gallery `attack-fx-gallery.html`), or a
  tiny drawn projectile for weapons with no clip (`drawn-projectiles.mjs`: arrow, bolt, dart, axe, ...).
- **Damage** shows a small procedural effect for each of the 13 damage types (`damage-effects.mjs`).
- **Spell zones** loop JB2A clips (`zone-loop-catalog.mjs`, `zone-visuals.mjs`).
- Conditions show as icons (`conditionIcon`), not on the token. Traps, hazards, telegraphs, structures,
  speech and movement have no sprite effects that I found.
- Visuals only read battle events; they never change rules, so adding effects is safe for multiplayer as
  long as every client plays from the same event stream, as now.

### What goes where

"Effect" below means a pack id (`family/name`). Counts are rough; the coverage script (step 1) is the truth.

**A. Weapon strikes** (`melee` 28, picked by weapon and by action)
Dagger and shortsword: `dagger-slash`. Rapier: `rapier-flurry`. Longsword and scimitar: `quickdraw-slash`.
Greatsword: `greatsword-sweep`. Axes: `axe-smear`; greataxe and Great Weapon Master: `heavy-cleave`. Hammers
and mauls: `hammer-smash`. Spears, pikes, tridents: `spear-thrust`; lance: `lance-charge-cone`. Whip:
`whip-crack`. Scythe and sickle: `scythe-reap`. Unarmed: `punch-hit`, `uppercut`, `kick-arc`, `palm-strike-burst`;
Flurry of Blows: `flurry-strikes`. Claws and natural weapons: `dual-claw-rend`, `shadow-claw`. Extra Attack
chains: `sword-combo`. Sneak Attack: `backstab-flash`. Shield bash and shove: `shield-bash`. Stunning
blows: `pommel-stun`. Whirlwind and spin: `spin-slash`, `whirlwind-cyclone-slash`. Divine Smite: `holy-sword-fall`
and `smite-chain`. Drawing a weapon: `weapon-charge-glint`, `iaijutsu-sheathe-flash`. Also `blade-beam-slash`,
`x-slash`, `ground-uppercut-wave` for special attacks and monster moves.

**B. Hits and reactions** (`impacts` 27, `shock-cone`/`thunderclap` etc.)
- By damage type (replace the 13 procedural ones): acid `acid-splash`; bludgeoning `punch-hit` and
  `heavy-punch-ring`; cold `ice-shatter` and `snowball-impact`; fire `small-explosion` and
  `fireball-impact`; force `magic-hit`; lightning `static-burst` and `arc-discharge`; necrotic `shadow-burst`
  and `soul-drain`; piercing `hit-spark`; poison `poison-dart-puff` and `toxic-explosion`; psychic
  `shock-lines`-style burst from `emotes` or `arcane-burst`; radiant `radiant-burst`; slashing `hit-spark`
  and `blood-slash`; thunder `thunderclap` and `shockwave-ring`.
- Critical hit: `crit-hit` and `combo-flash`. Resisted: `elemental-resist-plink`. Armour absorbs or breaks:
  `block-guard`, `parry`, `perfect-parry-flash`, `metal-clang`, `armor-break-shards`, `guard-crush-shatter`.
  Counter and opportunity attacks: `counter-hit-burst`, `clash-sparks`. Stagger, prone, knock-out:
  `stagger-flash`, `launcher-burst`, `knockout-blast`. Blood: `blood-splat`, `blood-nova`.
- Shoves, falls and forced movement: `wall-bounce-slam`, `floor-bounce-shock`, `ground-slam`,
  `crater-impact`, `knockback-trail`, `landing-dust`, `skid-dust`. Plan 1's ledges and ladders feed these.
- Deaths: `death-poof` (monsters), `bone-shatter` (skeletons), `slime-splat` (oozes), `ghost-wisp` and
  `soul-harvest` (undead and spirits), `grave-rise` (undead standing up), `petrified` (turned to stone).

**C. Ranged shots** (`projectiles` 27): arrows `arrow-flight` and `arrow-impact`; crossbow bolts the same,
tinted; darts `poison-dart`; thrown spears and javelins `bone-spear-flight`; thrown axes and blades
`shuriken-flight`; boulders from giants `boulder-toss`; magic bolts `arcane-bolt`, `fireball-flight`,
`ice-shard-flight`, `lightning-bolt-flight`, `shadow-bolt-flight`, `holy-lance-flight`, `acid-glob`,
`water-bolt`, `thorn-shot`, `magic-missile`. The `-flight` loops stretch along the path; `-impact` plays at
the end. This replaces `drawn-projectiles.mjs` and the weapon clips, one weapon at a time.

**D. Spells** (arcane 16, fire 15, ice 14, lightning 14, holy 30, nature 23, shadow 23, water 14, wind 12,
explosions 14, smoke 12, plus the above). These are a data table keyed by spell, so any spell, built-in or
homebrew, can take one:
- Fire Bolt, Produce Flame: `fire-cast` then `fireball-flight` and `fireball-impact`. Fireball: `big-explosion`
  or `fire-nova` with a `flame-ring`. Burning Hands: `fire-breath`. Wall of Fire: `fire-wall`. Meteor
  Swarm: `meteor-shadow` then `meteor-strike`. Flaming Sphere: `fire-tornado`. Scorching Ray: `incinerate`.
- Ray of Frost, Ice Knife: `ice-shard-flight`. Cone of Cold: `frost-breath`. Wall of Ice: `ice-wall`. Ice
  Storm and Sleet Storm: `icicle-rain` and `blizzard`. Hold Person, Slow on a foe: `freeze-encase`,
  `slowed`.
- Lightning Bolt, Chain Lightning: `lightning-bolt-flight`, `chain-lightning`. Call Lightning:
  `thunder-cloud` and `lightning-strike`. Thunderwave: `shock-cone`. Shocking Grasp: `lightning-whip`.
  Storm: `storm-field`.
- Cure Wounds, Healing Word, Prayer of Healing: `holy-heal`, `healing-circle`, `light-orb-heal`,
  `healing-rain` (mass). Revivify, Raise Dead: `revive-pillar`, `resurrect`. Lesser Restoration: `purify`,
  `cleanse-wave`. Bless: `blessed`. Shield of Faith and Shield: `shield-bubble`, `shielded-orbit`. Sanctuary:
  `sanctuary`. Spirit Guardians: `consecrated-ground` and `paladin-aura`. Guiding Bolt: `holy-lance-flight`.
  Sacred Flame: `divine-beam`. Daylight: `sunbeams`. Banishment, Dispel Magic: `dispel`.
- Eldritch Blast, Magic Missile: `arcane-bolt-flight`, `magic-missile`. Misty Step, Dimension Door,
  Teleport: `blink-out`, `blink-dash`, `teleport-in`. Counterspell: `shield-shatter`. Mage Armor: `fortify-armor`.
  Polymorph: `polymorph-poof`. Time Stop: `time-stop`. Gravity spells: `gravity-well`. Magic Circle:
  `magic-circle`. Glyph and Symbol: `rune-trap`. Conjure and summon: `portal-summon`.
- Inflict Wounds, Chill Touch, Vampiric Touch: `shadow-bolt`, `soul-drain`. Hex, Bestow Curse: `hex-sigil`
  and `curse`. Darkness: `dark-mist`. Animate Dead, Create Undead: `necro-summon-circle`, `grave-rise`.
  Hunger of Hadar, Black Tentacles: `shadow-tendrils`, `void-rift`. Blight: `shadow-burst`.
- Entangle: `vine-snare`. Spike Growth, Earthquake: `earth-spike`, `fissure`. Wall of Thorns: `thorn-wall`.
  Stinking Cloud, Cloudkill: `poison-cloud`. Plant Growth, Barkskin: `sprout-burst`, `barkskin-ward`.
  Moonbeam: `holy-nova` tinted. Healing nature spells: `rejuvenation-vines`, `healing-spring`, `lotus-bloom`.
- Gust of Wind, Whirlwind, Tornado: `wind-gust`, `whirlwind`, `tornado`. Fog Cloud: `fog-bank`. Create or
  Destroy Water: `water-splash`. Tsunami: `tidal-wave`. Watery Sphere: `water-prison-bubble`.
- Breath weapons: `fire-breath`, `frost-breath`, `flamethrower`, plus `poison-cloud` and `acid-spit` by type.

**E. Conditions and statuses on tokens** (`status` 26, mostly loops)
Poisoned `poisoned`; Charmed `charm-hearts`; Stunned and Incapacitated `stun-stars`; Paralyzed
`electrified` or `spectral-chains`; Petrified `petrified`; Restrained `vine-snare` or `spectral-chains`;
Unconscious and Sleep `sleep`; Frightened `gloom-cloud`; Confused `confused`; Silenced `silenced`; Blinded
`dark-mist`; Invisible and Hidden `stealth-cloak`; Burning `burning-aura`; Bleeding `bleeding`; Frozen and
cold `frozen-chill`; Slowed `slowed`; Hasted `haste`; Blessed `blessed`; Rage `berserk`; Shield spell
`shielded-orbit`; temporary hit points `fortify-armor`; Inspiration `power-up-aura`; Hunter's Mark, Faerie
Fire `target-mark`; Hex `doom-mark`; Wet `soaked`; Dodge `invincible-shimmer`; Dash `speed-lines`; Help
`taunt-aura` or `buff-arrow`; stat boosts and penalties `buff-arrow` and `debuff-arrow`; life steal
`lifesteal-orb`; spell slot regain `mana-regen`; reflect and Absorb Elements `reflect-barrier`; Mage Armor
`fortify-armor`. Rules: at most two auras per token (most important first, by a priority list); at most
about 24 loops on screen; skip anything hidden by fog.

**F. Spell zones and areas** (replace `zone-loop-catalog.mjs`): `fire-wall`, `ground-flames`,
`frozen-ground`, `blizzard`, `storm-field`, `thunder-cloud`, `poison-cloud`, `fog-bank`, `dark-mist`,
`consecrated-ground`, `sanctuary`, `healing-circle`, `quicksand`, `spore-burst`, `whirlpool`, `gravity-well`,
`magic-circle`, `thorn-wall`, `ice-wall`, `earth-spike`, `tornado`, `updraft`, `gale-tunnel`, `ash-drift`.

**G. Traps and hazards** (`hazards` 24, wire into the delve generator and the trap markers)
Spike pressure plate (already generated): `pressure-plate-click` then `spike-trap-pop`. Pit and snare traps:
`bear-trap-snap`, `thorny-briar-snap`. Wall darts and arrow slits: `arrow-slit-fire`, `poison-dart-puff`.
Keep: `pendulum-whoosh` (swinging blade), `cursed-floor-rune`, `rune-trap`, `laser-tripwire` on tripwires.
Forge: `flame-jet-vent`, `steam-pipe-leak`, `sawblade-sparks`, `electric-floor-pad`, `lava-geyser`,
`lava-bubbles`, `explosive-fuse`, `forge-sparks`. Underdark: `poison-gas-vent`, `frost-jet-vent`,
`ice-slick-shimmer`, `acid-pool-bubble`, `tar-pit-bubble`, `falling-stalactite-dust`, `boulder-roll-dust`,
`crumbling-tile-dust` (plan 1's crumbling ledges). Alarms: `alarm-beacon` when a monster raises the alarm
(`raiseAlarm`, the rally shout) and `danger-exclamation` on ambush.

**H. Telegraphs and boss moves** (`telegraphs` 16): the restless-room surges and lair actions show
`ground-crack-warn` or `aoe-circle-warn` before they land, then the theme's burst (`lava-burst`,
`fire-pillar`, `ground-flames`, `frost-nova`, `shockwave-ring`). Cone, line, cross and donut areas:
`aoe-cone-warn`, `aoe-line-warn`, `aoe-cross-warn`, `aoe-ring-donut`. Boss moves: `boss-roar-wave`,
`enrage-flare` (bloodied), `super-flash-ring` and `unblockable-flash` (legendary actions), `attack-glint`
(ready), `laser-sightline` and `lock-on-reticle` (aimed shots, Hunter's Mark target), `meteor-shadow`.
The warnings are fixed size; for a big or odd area keep the board's coloured squares and use the effect as
the centre flourish (see risks).

**I. Atmosphere** (`ambient` 25, all seamless loops; some tile)
Keep: `wall-torch`, `candle-flame`, `lantern-glow`, `dust-motes`, `fog-bank`, `sunbeams`. Underdark:
`spores-drift`, `crystal-glow` (with its ember and solar variants), `underwater-caustics`, `fireflies`.
Forge: `rising-embers`, `heat-haze`, `lava-bubbles`, `broken-wire-sparks`, `steam-vent`, `chimney-smoke`.
Driftwood tavern: `candle-flame`, `lantern-glow`, `dust-motes`, `sunbeams`, hearth `campfire`, `cooking-simmer`,
`alchemy-bubbles` at the potion shelf, `forge-sparks` and `quench-steam` for a smith, `music-notes` for
musicians. The Yawning Portal well and delve stairs: `portal-idle`, `waypoint-beacon`. Weather and mood for
painted maps (a Map Studio option): `rain`, `snowfall`, `cloud-drift`, `falling-leaves`, `cherry-petals`,
`sandstorm`, `starfield-twinkle`, `waterfall`, `water-sparkle`, `magic-motes`.

**J. Loot, interface and progress** (`ui` 30)
`chest-open` and `lock-unlock` (opening, picking, Knock); `treasure-glint` (idle chests) and `loot-beam`
(rare finds and the lord's chest, tinted by rarity with the colour variants); `coin-pickup`, `gem-pickup`,
`key-pickup`; `potion-drink`; `heal-plus`, `hp-restore-flash`, `mp-restore-flash`, `mana-pickup`,
`heart-pickup`; `shield-gain` (temporary hit points); `debuff-cleanse`; `revive-heart` and `respawn-shimmer`
(stabilised or revived); `level-up`; `xp-orb-absorb` (XP after a fight); `quest-complete` (boss down, floor
cleared); `checkpoint-lit` (a rest); `click-ripple` (move target); `interact-prompt-pulse` (doors, chests and
levers you can use: prompts must be obvious); `card-reveal-flash` (Rook's blackjack); `guard-break`;
`star-burst-pickup`; `buff-arrow`, `debuff-arrow`.

**K. Movement** (`movement` 16, `smoke` 12): `air-dash-burst` and `speed-lines` (Dash), `dodge-roll-whoosh`
(Dodge, Evasion), `double-jump-ring` and `super-jump-launch` (Jump), `landing-dust` (landing), `footstep-puff`
(dusty floors), `ledge-grab-puff` and `wall-jump-kick` (plan 1 climbing), `grapple-snap`, `ground-slide-trail`
and `skid-dust` (prone slides), `swim-kick-bubbles`, `water-dive-splash`, `water-surface-ripples` (water
terrain), `dash-dust`, `dust-puff`, `smoke-bomb` (Disengage, Hide), `smoke-screen`.

**L. Emotes and speech** (`emotes` 12): the broken-morale speech gets a bubble effect: pleas
`sweat-drop` and `heart-break`, gibberish `question-mark` or `anger-vein`, screeches and flight
`alert-exclaim` and `shock-lines`; Talk success `happy-sparkles`, failure `anger-vein`; noticing something
`alert-exclaim`; waiting on another player `thinking-dots`; Inspiration and discoveries `lightbulb-idea`;
Charm `heart-pop`; fear `gloom-cloud`; music `music-notes`. Later, a small emote wheel for players (sent
over the existing tactical relay in `worker/tactical-relay.mjs`).

**M. Broken things** (hook into `structures.mjs`): wood hit and break `wood-splinter`; stone `rock-shatter`;
iron `metal-clang`; ice and glass `ice-shatter` or `shield-shatter`; a barrel or oil keg
`barrel-explosion` or `small-explosion`; toppled props `dust-puff`; a broken door or wall `crumbling-tile-dust`
and `shrapnel-blast` for blasts.

**N. Crafting and gathering** (`crafting` 14): only where the game gains the feature: `craft-complete` and
`craft-fail-puff` (identifying or brewing), `mining-chip` (Underdark ore), `dig-dirt-clods` (buried treasure),
`sickle-grass-cut` and `crop-harvest-pop` (foraging), `tree-chop-chips`, `fishing-bobber-splash`,
`watering-splash`. Low priority.

**O. Everything else has a home too**
- **A cast flourish for each school**, played on the caster as any spell of that school starts, then the
  spell's own effect: `arcane-cast`, `fire-cast`, `ice-cast`, `lightning-cast`, `holy-cast`, `shadow-cast`,
  `nature-cast`, `water-cast`.
- **Every flight has its impact**: `acid-glob-impact`, `arcane-bolt-impact`, `bone-spear-impact`,
  `holy-lance-impact`, `ice-shard-impact`, `lightning-bolt-impact`, `shadow-bolt-impact`, `shuriken-impact`,
  `thorn-shot-impact`, `water-bolt-impact` (and the matching `acid-glob-flight`, `thorn-shot-flight`,
  `water-bolt-flight`); `ice-shard` for Ice Knife.
- **More blasts by element** (`explosions`): `frost-explosion`, `holy-explosion`, `lightning-explosion`,
  `shadow-explosion` for area spells of those types; `implosion` for Gravity Sinkhole and pulls;
  `cluster-bomb` for thrown alchemist's fire and splash flasks; `firework-burst` for level-ups, cleared
  floors and tavern celebrations.
- **Arcane**: `arcane-beam` (Eldritch Blast, Disintegrate), `arcane-orb-projectile` (Chromatic Orb),
  `arcane-rain` (Prismatic Spray and mass volleys), `mana-shield` (Resilient Sphere, Forcecage).
- **Holy**: `blessing-beam` (Bless cast on each ally), `holy-smite` (Searing and Branding Smite),
  `aegis-ward` (Protection from Evil and Good), `barrier-block` (Wall of Force), `divine-shield-break`
  (a ward ending), `halo-crown` (Death Ward, celestial features), `angelic-wings` and `angel-feathers`
  (celestial features and Spare the Dying), `prayer-motes` (Prayer of Healing, Aid), `regen-aura`
  (**monster regeneration**, such as trolls, at the start of their turn), `sacred-bell-ring` (Turn Undead,
  Divine Word), `spirit-mend` (healing over time).
- **Ice, lightning, shadow, nature, water, wind**: `cryo-crystal-ring` and `glacial-lance-burst` (Cone of
  Cold and Ray of Frost endings), `frost-armor`, `ice-spike`; `ball-lightning` (Storm Sphere), `emp-shock-ring`
  (Counterspell, Antimagic), `lightning-dash` and `volt-step-trail` (storm features), `overcharge-aura`;
  `shadow-step` (Misty Step in shadow, hiding), `shadow-spikes`, `bone-spike-erupt` (skeletons rising),
  `void-implosion`, `crimson-mist` (blood drain); `bloom-heal`, `herbal-poultice` (healer's kit, Medicine),
  `fairy-motes` (Faerie Fire, Dancing Lights), `leaf-storm`, `mud-splash` (Grease, mud), `pollen-drift`
  (Sleep), `rockfall` (falling-rock trap, Earth Tremor); `bubble-burst`, `bubble-shield` (Water Breathing),
  `frost-mist-spray`, `healing-wave`, `water-geyser`, `water-jet` and `water-whip` (Shape Water), `drip-splash`
  and `ripple` (Underdark water); `air-burst`, `sonic-boom` (Thunderwave, Shatter), `vacuum-pull`
  (telekinesis, pulls), `wind-blade`, `wind-slash-wave`, `petal-gust`.
- **Fire and movement**: `fire-dash` (Dash while burning), `phoenix-burst` (fire elementals and fire
  creatures dying); `wall-slide-sparks` (sliding down rock on a rope, plan 1).
- **Smoke and fire aftermath**: `soot-burst` (a scorched hit), `steam-burst` (fire meets water, quenching),
  `oil-smoke` (burning oil), `gunpowder-smoke` (barrel and bomb blasts); `campfire-sparks` for rests at a fire.
- **Zones**: `aoe-circle-loop` as the edge of any long-lasting area (Spirit Guardians' radius, a
  concentration zone).
- **Borrowed from sci-fi**: `shield-hit` (the Shield spell absorbing a blow), `emp-pulse` (Dispel Magic and
  Antimagic Field).

**P. Held back on purpose** (`scifi`, 13 effects): `bullet-impact`, `bullet-tracer`, `drone-thruster`,
`laser-beam`, `laser-impact`, `laser-sword-slash`, `mech-explosion`, `muzzle-flash`, `plasma-bolt-flight`,
`plasma-impact`, `railgun-shot`, `rocket-exhaust` and `shotgun-blast` don't fit a fantasy game and wait for a
clockwork or construct theme. Eight others are borrowed: `cloak-shimmer` (invisibility), `hologram-glitch`
(Mirror Image and illusions), `scanner-sweep` (Detect Magic), `energy-shield`, `teleport-beam`, `warp-jump`,
`shield-hit` and `emp-pulse`. If the coverage report ends with more unused than these 13, find them a hook
or write down why not.

### Build order

0. **Done. Import the pack.** `scripts/import-pvfx.mjs <path to zip>`: unzip into a fresh folder, refuse any path
   that escapes it, verify `CHECKSUMS.sha256`, then copy the lit grid sheets and write one compact index
   (id, size, pivot, frames, frame_ms, loop, impact_ms, tags) to `dist/assets/pvfx/`. Add the credits entry.
   Copy colour variants only for effects that use them. No code from the pack is used. *Playable:* nothing
   yet; the files are in place and a test checks every index entry has its sheet.
1. **Done. The player and a gallery.** `dist/pvfx.mjs`: lazy image loading with a small cache, a pure
   `frameAt(effect, elapsed)` (unit tested), and `play(id, {at, scale, flip, speed, onImpact})` that draws
   onto a canvas overlay placed with `boardProjection`, like `damage-effects.mjs`. Integer, nearest-neighbour
   scale. Reduced motion shows one frame. Cap at 10 one-shots and about 24 loops, skip anything under fog.
   Add `pvfx-gallery.html`, modelled on `attack-fx-gallery.html` and `spell-fx-gallery.html`, to preview
   every effect at game scale and tune the scale and anchor. Add `scripts/pvfx-coverage.mjs`, which lists
   used and unused effects from the mapping tables and fails if a mapping names an id that doesn't exist.
2. **Done. The mapping tables.** `dist/pvfx-map.mjs` holds sections A to O above as data: each entry is
   `{id, scale, anchor: target | caster | ground | above, variant, delay}`. Weapon, damage type, condition,
   spell key and hazard kind are the lookups. Tests: every built-in spell resolves to something; every
   damage type and condition does too.
3. **Done. Hits and strikes (A, B, C, M).** The effects every fight shows, first. Start with damage types, crits,
   resistance, deaths and weapon swings, then ranged shots and broken doors. Use `impact_ms` so numbers and
   sounds land on the hit.
4. **Done. Statuses (E).** Auras on tokens by priority, with the caps above; the icons stay as the readable
   summary.
5. **Done** (spells were not compared one by one). **Spells (D, F).** Add an "Effects" setting: Pixel or Cinematic (the JB2A clips). Pixel is the default on
   the pixel board; painted maps and the flat board keep Cinematic until decided. Compare each spell side by
   side in the spell gallery before switching it. Zones follow.
6. **Done** for what the generator already makes. **Delve world (G, H, I).** Traps and hazards in the generator, surge and lair telegraphs, and
   per-theme atmosphere. Atmosphere loops live in the 3D scene as depth-tested sprites, behind walls and
   under fog (see risks).
7. **Done. Interface, movement, speech, emotes (J, K, L).** Loot, level-ups, progress and prompts, movement and
   water, and the monster-speech and Talk bubbles. The multiplayer emote wheel is last, since it needs a
   small new message.
8. **Done. Leftovers and the report (N, O, P).** Wire what remains, review the coverage report, justify every unused
   effect, and update this section with the final count.
9. **Dropped for now: retire JB2A.** The old clips are still wanted where no pixel effect matches, so
   `dist/assets/animations/` stays, along with its CC BY-NC-SA licence. Retiring it would first need new or
   better art for everything on the keep lists.

### Risks and open questions

- **Scale.** An effect pixel is bigger than a board dot. Areas are bigger than any sprite: a Fireball is
  8 squares wide (about 256 dots), more than the largest explosion (176x136). Use integer scales (2x or 3x),
  and for large areas combine a `flame-ring` or ground effect with several bursts rather than stretching
  one. Decide in step 1 whether to draw effects into the 3D scene (so they share the board's dot size and
  pixel finish) or on an overlay on top (simpler, sharper, but chunkier).
- **Overlay or scene.** The overlay is what spells use now. Ambient loops and ground effects should be in
  the scene so walls hide them and fog dims them. This needs a new layer like the `FACES` layer in
  `pixel/scene.mjs`, and its own handling of the pixel-finish pass. Plan 1 gives effects a height offset;
  plan 2 gives them a billboard mode (ground-flat ones must be skipped or re-projected in first person).
- **Variable-size areas.** The telegraphs are fixed size. Keep the existing tinted squares for exact
  shape and use PVFX as the flourish, unless the gallery shows a clean way to tile them.
- **Clutter.** Many auras, hazards and ambient loops at once will hurt readability and frame rate. The
  caps and priority lists are part of the design, and a setting turns ambient loops down.
- **Loading.** 453 small images. Load on demand, decode with `createImageBitmap`, keep a least-recently-used
  cache, and preload the combat set at the start of a fight.
- **Four force spells** fall back to a plain burst today; give them `magic-hit` or `arcane-burst` at once.
- **Mistakes in my mapping.** The names above come from the pack's own descriptions, not from watching
  every animation. The gallery (step 1) is where each mapping is checked and corrected.

---

## 4. Daily login rewards: the Ledger

### The goal

A big calendar window that opens when you sign in, with one reward to claim each day, bigger prizes on
milestone days, and a month you can watch fill up. Modelled on the daily login calendar in Realm of the Mad
God. I'm going from memory of that game: a calendar grid of days, one claim a day, a counter for
consecutive days and a second tally of total days that doesn't reset, and large prizes on set days. The
design below is ours.

**Settled (24 December 2026):**
- **Streaks are forgiving.** A monthly tally fills the squares and pays the grand prize, a consecutive streak
  pays small bonuses, and one missed day a week can be made up.
- **The day changes at midnight where the player is**, in a time zone saved on the account at the first claim
  and changeable once a month. The server still decides what day it is.
- **Rewards as drafted below:** mostly supplies and cosmetics, a month's coin worth less than one level 1
  chest, and one Potion of Healing a month.

### Status: built, not yet deployed (24 December 2026)

- **Rules:** `dist/login-calendar.mjs` (days, streaks, make-up, time zone) and `dist/login-rewards.mjs`
  (twelve monthly themes and what each day pays). December is "Midwinter".
- **Server:** `worker/ledger.mjs` and `drizzle/0018_login_rewards.sql`. **The migration has to be applied on
  deploy.** The calendar rides on the sign-in request only (two reads), not the 20-second sync.
- **Window:** `dist/login-ledger.mjs`. Opens once a day on the desk pages; also from the top bar and the
  ledger on the Driftwood bar. Claim, make-up, choice of three, inbox, giving rewards to a character, titles,
  token frames and dice. Effects are left out with reduced motion.
- **Admin (your account only):** preview next month, and start your own calendar over.
- **Tests:** `test-login-calendar.mjs`, `test-login-rewards.mjs`, `test-login-ledger.mjs`.

**Left behind:**
- The level-up burst and loot beam colours, tavern decor and banners are not built, and the calendar does not
  hand them out.
- Token frames show on the 2.5D board only.
- Checked in a local browser against the real worker with an in-memory database. Not yet tried with a real
  Google account, on a real phone, or in a shared room with two players.

### Rules it has to respect

- **Gold is scarce** (about 5 gp in a level 1 chest, rising with level). A login calendar must not turn the
  economy upside down: a Potion of Healing is worth about ten level-1 chests. So the calendar pays mostly in
  *supplies and cosmetics*, and only a trickle of coin.
- **Multiplayer first and fair.** Rewards are personal. Nothing a streak earns may make one player stronger
  than the others at the same table, so no magic gear beyond what a chest of that level could pay.
- **Accounts only.** Guests have nowhere to keep a reward. The calendar needs a Google account, like the
  character library does, and the closed beta already requires one.
- **Cheap on the database.** The voice plan above came from D1 reads getting out of hand. Showing the
  calendar must ride on a request the page already makes at sign-in, and a claim is one small write.

### What exists

- Accounts with a Google identity (`account_users`) and a saved workspace of characters
  (`account_workspaces`, with a revision for safe saves).
- A per-character purse and receipt system for the shop (`character_purses`, `shop_receipts`,
  `worker/accounts.mjs` `shopPurchase`, `dist/shop-authority.mjs`). It already knows how to change a
  character's items and coin safely, and to refuse a repeated request. Reuse its pattern.
- Coin maths (`coin-purse.mjs`), shop stock and items, ammunition and supply bookkeeping (`survival.mjs`).
- An admin email list (`BETA_ADMIN_EMAILS`) for tools only you see.
- **No** daily, streak or calendar feature of any kind (I searched).

### How it works

**The calendar.** One calendar per month, 28 to 31 squares, laid out as a grid. Each square shows its
reward; claimed days are stamped; today glows; days ahead show a preview. Four **big days** (7, 14, 21,
28) and a **month-end grand prize** for claiming a set number of days. Two tallies, as the original has:
- *Consecutive:* a missed day resets the streak; streak milestones (3, 7, 14, 30 days) pay small bonuses.
- *Monthly:* total days claimed this month, whatever the gaps. The squares and grand prize use this one, so a
  missed day costs a square, never everything.
Plus **one make-up day a week**: claim a missed square in the last seven days. That keeps it a habit, not a
punishment.

**The day.** The server decides what day it is, never the browser. Days change at midnight in a time zone
saved on the account: set at the first claim from the browser, changeable once a month so it can't be
gamed.

**Claiming.** A claim writes one row into a reward inbox and stamps the day; it does not touch characters.
The claim is idempotent: a repeated or replayed request returns the same reward, like a shop receipt.
**Collecting** is separate: from the tavern, the player moves an inbox reward to one of their characters,
using the same safe-save path as a shop purchase (checks the character's revision, writes a receipt). Rewards
wait in the inbox until there is a character to give them to, and never expire.

**What it pays** (illustrative; tune once there is a table of real items):
| Kind | Examples | How often |
|---|---|---|
| Adventurer's supplies | torches, rations, oil flasks, ammunition bundles, a healer's kit, antitoxin, candles | most days |
| A little coin | copper and silver, scaled to the character's level, never more than a chest | a few days |
| Cosmetics | token frames and borders, a title, dice skins (the game already has dice libraries), the colour of a loot beam or level-up burst (plan 3's colour variants), tavern decor, a banner | many days, and the big days |
| A single Potion of Healing | one a month, on day 14 | rare |
| A choice of three | on each big day: pick one reward from three (the chest-room idea from `DUNGEON_PLAN.md`) | big days |
| A story reward | grand prize: a named, one-of-a-kind cosmetic or trinket for the month, a month badge that stays on the profile | month end |

Rewards come from a data file (`dist/login-rewards.mjs`), one table per month with a theme, so adding a month
or a season needs no database change. A test checks every reward points at a real item or cosmetic.

**The window.** A large modal, shown once a day after sign-in on the rooms screen, never in the middle of
play or a fight. A big **Claim** button at the top centre (prompts must be obvious). A badge on the menu
re-opens it. A small Ledger prop on the Driftwood bar opens it in the world as well. The claim plays a short
chest-opening and light-beam effect (plan 3: `chest-open`, `loot-beam`, `star-burst-pickup`; `firework-burst`
and `level-up` for big days and the grand prize), with sound from the existing audio build. It works on a
phone, and with reduced motion the effects shrink to a single frame.

### Build order

0. **Settle the choices**: the two tallies, the day boundary, the make-up day, and the reward list. Write
   them into this section.
1. **The rules, with tests.** A pure module `dist/login-calendar.mjs`: given the saved record and a server
   time, answer what day it is, what can be claimed, what the streak is, and how a claim changes the record.
   Tests cover day change, missed days, the make-up day, month change, time zone and daylight-saving changes,
   a double claim, and a claim "from the future".
2. **The server.** A migration (`drizzle/0018_login_rewards.sql`) for the calendar record and the inbox, and
   routes to read the calendar (returned with the existing account request, not a new poll), claim, list the
   inbox and collect. Idempotent claims. A test against an in-memory database, like `test-guest-join.mjs`.
   *Playable:* claim with a tool; nothing on screen yet.
3. **The window.** The calendar modal, claim button, streak and big-day previews, placeholder art. *Playable:*
   sign in, see the calendar, claim, see it stamped.
4. **Collecting.** Move an inbox reward to a character through the shop's safe-save path. Receipts, a
   "rewards waiting" badge, and the case where no character exists yet.
5. **Content.** The first month's rewards, the big days with their choice of three, the grand prize and the
   supplies table. Check them against the economy: a month's coin should be less than one level-1 chest.
6. **Look and sound.** Real calendar art, claim effects (plan 3), the audio cue, the Driftwood ledger prop.
7. **Cosmetic unlocks.** Hooks so the things the calendar hands out show up: token frames, dice skins, effect
   colours, titles on the profile. Each is a small change in its own system.
8. **Admin and care.** An admin-only preview and reset of a calendar, a log of claims, and a check on the
   database cost of the sign-in request.

### Risks and open questions

- A daily reward tied to a streak can pressure people. The forgiving design above (a monthly tally, a
  weekly make-up day, rewards that never expire) is deliberate.
- Supplies must be useful without being required, or players will feel obliged to log in to keep up.
  Nothing on the calendar may be needed to finish a delve.
- Time zones and daylight saving are the usual source of bugs; the tests in step 1 exist for them.
- Rewards a character can't hold (a cosmetic with no home yet) wait in the inbox. Don't ship a cosmetic
  before the system that shows it exists.
- Not paid and not tradeable: nothing here is for sale or can be sent to another player. That keeps it simple
  and out of any store rules.

---

## 5. A UI theme that matches the game

### The goal

The buttons, hotbar, panels and prompts should look like part of a fantasy tavern adventure, not a generic
dark web app. This is a **trial**: build one look on a small slice, play with it, then keep, change or drop it.

### Starting points

- `dist/game.css` holds most of the game chrome, built on the `--game-*` variables, which follow the display
  themes in `dist/theme.mjs` (Grove, Dusk, Ember and the rest, plus custom colors).
- The delve board already has a warm wood-and-gilt treatment (`.delve-board-panel`). Use it as the first
  sample of the direction, and judge what works before copying it.

### Direction to try

Carved wood frames, iron or brass corners, parchment for reading surfaces, wax-seal or gilt primary buttons,
and hotbar slots that look like pouches or inset plates. Keep edges crisp enough to sit beside the pixel art
and effects. Readability comes before decoration.

### Build order

1. **Sample.** Skin only the hotbar, one standard button and one panel, behind a setting so the old and new
   looks can be compared in the same game. *Playable:* switch between them mid-session and decide.
2. **Shared pieces.** If it is kept, turn it into shared variables and classes (frame, button, slot, panel,
   header) so screens don't each restyle themselves.
3. **In-game screens.** Turn order, character panel, prompts, menus, shop, tavern conversations.
4. **Outside the game.** Lobby, account, character builder and map studio, only if it suits them.

**Step 1, as built.** A "carved" look, off by default and remembered per device: wooden top bar and hotbar,
bevelled wooden buttons with gilt for pressed and primary, inset hotbar slots, parchment for the hotbar tooltip
and the story card, and brass-cornered frames on the menu and the nearby-actions card. `dist/ui-skin.mjs`
paints the pixel art in code from the display theme (original, nothing to licence); `dist/skin-carved.css` says
where it goes. Buttons carry no corner ornaments: they crowded the small ones.

**Where it stops.** Wood and parchment were then tried on the popups, character sheets, dialogs and desk pages.
The user turned that down (2026-12-24): the interface should stay smooth and feel like the rest of the app. So
the carved look covers the table's own controls only; don't carry it further. Alongside, for both looks:
hotbar tiles hold two full lines of name, hotbar and portrait text is at least 11px, a **Sheet** button sits
under the selected portrait, and phones show the words on the portrait buttons.

### Rules it has to respect

- Display themes keep working: the skin changes shapes and materials, the theme still supplies the colors.
- Prompts stay obvious (on the map or top-center), and the hotbar keeps one button per verb.
- Disabled, hover, focus and selected states stay easy to tell apart, and text keeps good contrast.
- Works on a phone, and costs nothing noticeable in frame rate (CSS and small images, no heavy filters).
- Any textures, icons or fonts are original or properly licensed, and recorded.

---

## 6. Pets

A character can own pets and have one walking with them (hotbar: **Call** / **Send home**, between fights).
A pet is an item in the pack (`pets.mjs`), so it saves to the account like any other; it cannot be sold,
dropped or traded.

| Pet | How you get it | What it does |
| --- | --- | --- |
| Tavern cat | Tavern, 10 gp | Advantage when you listen at a door |
| Scruffy hound | Tavern, 25 gp | Growls at a chest that is a mimic |
| Magpie | Tavern, 25 gp | 1d6 extra silver from each chest you open |
| Glow moth | Delve, offer a torch | Bright light 10 ft, dim 10 ft more |
| Faerie dragon | Delve, offer rations, level 3+ | Fights; its nip can leave a foe giddy |
| Red dragon wyrmling | Delve, offer 20 gp, level 5+ | Fights; bite and fire breath (returns on 5 or 6) |

The first four are only company: never creatures, so they cannot be hit, block or scout. The two dragons
become creatures when a fight starts, take their turn after the party's, grow with their owner's level, and
if knocked out sit out until a rest. A generated floor has a 30% chance of a creature to befriend (not on
the open frost floor).

### Eggs

A lord's chest has a 20% chance of a speckled egg on top of its usual loot. It hatches after 3 won delves
carried into (the delve it was found on does not count; lost or abandoned delves do not either). A top-center
card and a **Hatch egg** hotbar button then open the token drawing editor: draw the creature, name it, choose
one knack, and say whether it flies.

| Choice | What it does |
| --- | --- |
| Keen ears, Nose for trouble, Silver finder, Glow | The same as the cat, hound, magpie and moth |
| Fighter: bite | A strong bite (1d8+2, 2d8+2 from level 5, 3d8+2 from level 11) |
| Fighter: breath | Bite and a breath of fire, cold, lightning, acid or poison |
| Fighter: giddy nip | The same as the faerie dragon |

The drawing walks and strikes like a drawn token. Hatched pets can be owned in any number.

## Ideas not yet planned

Kept short on purpose; see `DUNGEON_PLAN.md` ("What exists and what's missing") for the longer list.

- Chandeliers and swinging; elevators and lifts (after plan 1 step 2).
- Twisted stat blocks (goblins riding centipedes).
- Hazard rooms, keys and levers, rising blight and moving lava.
- Run purse, leaving and wiping; HP and slots carried between floors.
