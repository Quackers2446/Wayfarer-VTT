# Wayfarer · 5e Campaign Desk & Virtual Tabletop

[![Standard 5e SRD](https://img.shields.io/badge/5e%20Rules-2014%20%26%202024%20SRD-2d4939.svg)](#)
[![Zero Build Solo Play](https://img.shields.io/badge/Architecture-Client--First%20Vanilla%20ESM-e8cc8b.svg)](#)
[![Edge Multiplayer](https://img.shields.io/badge/Multiplayer-Cloudflare%20D1%20%2B%20R2-orange.svg)](#)
[![Live on Cloudflare](https://img.shields.io/badge/Live-wayfarer--vtt.pages.dev-blue.svg)](https://wayfarer-vtt.pages.dev/)

**Wayfarer** is a browser-based D&D 5e campaign desk and virtual tabletop for **one to six players without a DM**. Import or build characters, pick a published adventure, open a shareable room, and play on a map-first board with fog, combat automation, spells, story read-alouds, chat, and optional spatial voice.

- **Live Production App**: [https://wayfarer-vtt.pages.dev/](https://wayfarer-vtt.pages.dev/)
- For an in-depth breakdown of every subsystem, algorithm, and file, see [WAYFARER_EXPLAINED.md](WAYFARER_EXPLAINED.md).

---

## Quick Start (Run Locally)

Wayfarer runs with any static web server. A Python development server is included that enables direct local access to adjacent character workbooks and 5etools ZIP archives:

```bash
cd wayfarer
python3 scripts/serve.py
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/) in your web browser.

- On the **Character sheets** page, click **Import supplied sheets** to load sample workbooks from the adjacent `Character Sheets` directory.
- On the **Play** page, click **Use supplied archive** to load map data and creature art from the adjacent `5etools-v*.zip`.
- Local-only **Spell FX preview** gallery: [http://127.0.0.1:5173/spell-fx-gallery.html](http://127.0.0.1:5173/spell-fx-gallery.html) (not copied into `dist/client` or published).
- Local-only **Attack FX preview** gallery: [http://127.0.0.1:5173/attack-fx-gallery.html](http://127.0.0.1:5173/attack-fx-gallery.html) (same local-only rule).

---

## Key Features

### 1. Character Workbook Ingestion & Rules Engine
- **Excel & Google Sheets**: Drag-and-drop `.xlsx` files or paste public Google Sheets URLs. Supports complex template sheets (v1.3, v1.4, MPMB) and simple key-value sheets.
- **Automated Rule Derivation**: Computes Proficiency Bonus, ability modifiers, saving throws, AC based on worn armor categories and shields, passive Perception, walking speed, darkvision, and multiclass spell slots.
- **Custom Token Portraits**: Upload custom square PNG, JPEG, or WebP portraits; tokens automatically crop and sync across players.
- **Sheet Editor**: Live editing for class levels, subclasses, feats, skill training ranks (Untrained, Proficient, Expertise), worn equipment, and spell slot pools.
- **Class Build Choices**: Indexes class/subclass progressions, optional features, prerequisites, bonus spells, tools, and languages from the local 5etools release. Tracks monk Ki and separate Pact Magic resources. The feature list distinguishes playable controls from rules references whose effects still need automation.

### 2. 5etools Archive & Adventure Library
- **Offline IndexedDB Storage**: Attaches 5etools ZIP releases directly in the browser without re-uploading on refresh.
- **Searchable Catalog**: Filter official adventures and sourcebooks by title, series, and recommended party level (1–20).
- **Map & Chapter Indexes**: Access chapter breakdowns and map lists (identifying DM maps vs. player maps).

### 3. Tactical Virtual Tabletop (VTT)
- **Monster Sizes**: Local 5etools size categories set Large tokens to 2×2 squares, Huge to 3×3, and Gargantuan to 4×4. Existing monster tokens inherit their source size too. Placement, paths, collision, reach, area targeting, hover labels, and action callouts use the creature's space. Run `node scripts/test-token-sizes.mjs` for footprint checks; rebuild the size index with `python3 scripts/build-monster-sizes.py`.
- **Computer Vision Grid Snapping**: Auto-aligns the tactical 5-foot grid to printed battle map artwork using image luminance edge detection.
- **Fog of War & Line of Sight**: Raycasted field-of-view taking into account darkvision, walls, and vision-blocking screens. Explored terrain is saved compactly using binary bitsets.
- **A\* Movement & Opportunity Attacks**: Pathfinding accounts for difficult terrain, prone penalties, and wall barriers. Moving out of enemy melee reach automatically triggers real-time opportunity attacks.
- **Jumping (BG3-style house rule)**: One arc over creatures, rough ground and floor hazards for a bonus action plus 10 ft of movement (free while exploring). Distance is 15 ft, +5 per Strength modifier up to 30; Athlete adds half, Step of the Wind doubles it (no extra bonus action), and the *Jump* spell triples it. Leaving an enemy's reach still provokes; walls block the arc.
- **Party Follow**: Outside combat, your other characters within 30 ft walk along with the one you move. Only characters you have claimed follow (every hero in a solo game); toggle each between *Following* and *Staying* on the party strip.
- **Damage Preview**: Aiming shows the damage range after resistances next to the hit chance, and says when the hit could drop the target.
- **Story Markers**: A small **!** sits over whoever the story is waiting on (a parley, Durnan, the quest board, a captive to free), sized to the zoom and held at the board's edge when off screen. Hover it for the name. Clicking it, or the person themselves, walks your selected character over and starts talking.
- **Shared Loot**: Coins are split evenly across the living party on pickup. When another player could also want an item, it waits 10 seconds; anyone who reaches for it joins a random roll. Bags a player dropped are handed over as-is.
- **Turn Nudge**: A background tab is badged when the table is waiting on your turn, reaction or truce answer. **Menu → Turn alerts** adds a silent desktop notification.
- **Truces**: In player-versus-player fights an offer appears to everyone, with **Accept truce** and **Keep fighting**.
- **Shared Turns**: Consecutive party members in initiative can move, attack, cast, and use class abilities together until the next enemy. Each character keeps an independent action, bonus action, attacks, movement, casting restrictions, and class follow-ups. Each ends their own turn; enemies wait until the entire group finishes. Concurrent commands retry only while the acting character and their budget remain unchanged. Rapid clicks retain the latest destination while a write is in flight. Use **WASD** or **arrow keys** to step the selected character one square at a time; typing in chat or forms stays unaffected. Tokens animate along their recorded paths; movement messages update immediately instead of waiting behind attacks.
- **Sneak Attack & Criticals**: Finesse/ranged attacks automatically add Sneak Attack once per turn when an eligible party member is within 5 ft of the target, or advantage permits it. Net disadvantage blocks it. Weapon and spell attacks critically hit on a kept natural 20, and any hit from within 5 ft on a paralyzed or unconscious creature is also critical. A hit on a downed character costs one failed death save.
- **Automated Spell Mechanics**: AoE sphere flood-fills, cone projections, and concentration tracking for spells including *Fireball*, *Misty Step*, *Magic Missile*, *Sleep*, *Aid*, *Witch Bolt*, *Fog Cloud*, and *Darkness*.
- **Autonomous Hostile Monster AI**: Enemy creatures stand from prone, approach targets, dash when distant, use Nimble Escape, resolve multiattack routines, and dodge when idle. Monsters spread their attacks across the heroes they can reach, favouring whoever has been left alone longest and, among equals, the wounded or concentrating; they avoid needless opportunity attacks, knock a foe prone for an adjacent ally, and leap when walking will not reach; they never attack downed or hidden characters.
- **Character Action Hotbar**: A compact single-row bottom dock keeps the map full-width, with floating party portraits and action details that open only when needed. Scroll or expand to reach extra actions. Weapon, spell, item, and class-ability tiles show costs; filter by action, bonus action, Ki, or spell-slot level and select targets on the map. Flurry follow-ups stay visible after activation. Use **Checks** for skills and resting, **1–0** for visible tiles, and **Escape** to cancel targeting.
- **Action Messages & Dice Effects**: Player and monster actions appear in a taller log at the far left and animated token callouts, with floating damage/healing. Expand the log for the full available combat history, return to compact view, or minimize it to its header. The size preference persists locally; scrolling keeps the visible entry in place as new actions arrive. Beveled d4, d6, d8, d10, d12, and d20 models show the recorded dice pool on a flat table through a true overhead orthographic camera, then reveal the natural result, modifier, and total. A transparent full-screen canvas and viewport-sized physics bounds keep entire dice visible, including on mobile and during resizing. Player dice and attack callouts last longer than monster ones; callouts can be dismissed. Large pools retain every die type in the animation and report the full count. All players see the same committed results. Use **Tools → Dice animations** to switch to a brief static reveal; reduced-motion preferences and browsers without WebGL are also supported.
- **Story Journal**: Automatically reads room polygon entries and surfaces DM read-aloud boxed text as the party explores. Freeing captives like Sildar Hallwinter updates the campaign story journal.

### DM mode and your own dungeons
- **Dungeon builder** (side menu): paint floor, doors, torches, furniture and the party's start square, or begin from a random layout, then **Run this dungeon as DM**. Drawings are saved in the browser that made them. A room keeps the plan it was created with, so later edits need a new room.
- **Being the DM**: tick **I’ll be the DM** on a new room (any map), or use **Be the DM** in an existing one. Place any bundled monster as a foe, an ally you run or a bystander, hidden if you like; move anything; click a door to open or shut it; start and end fights.
- **The DM panel**: a side panel with four tabs. **Fight** (initiative and turns, or starting the game’s own fight; damage to several creatures at once; private dice), **Monsters** (search every creature by name or challenge, pick one and click the map), **Map** (move everyone to another map, the party’s formation, move creatures, measure, spell-area templates, notes, traps) and **Players** (the TV and phone links, what players see, where their screen looks, covering it, paper characters).
- **Formation**: drag heroes about a grid to draw how they walk, the way they’re heading at the top. Click a hero on the map and then a square, and those travelling within 30 ft come too in that shape, turned to face the way they went; where it doesn’t fit it slides over, and a passage draws them out into a file. Click heroes in the grid to send only them, so a party can split. In a fight each creature moves alone.
- **Moving on your turn**: in a table-mode fight, a player moves their own character on their turn and nothing else. Their board goes to their hero, the squares they can reach are lit, and a tap walks there; drag to look round, pinch or scroll to zoom. Speed is the limit (double with **Dash**), by the same walls, doors and difficult ground as the game, onto squares the players have seen. The player or the DM can take the move back. The sheet sits beside the board on a wide screen and takes the whole screen on a phone or an upright tablet, where **View map** opens the map at any time, not only on your turn; a phone shows the turn order over it at the press of a button.
- **Table mode** (in person): tick it on a new DM room, or use the switch at the foot of the panel. Players roll their own dice; the panel keeps initiative (typed in, sent from a phone, or rolled for you), turns, HP, temporary HP, conditions, death saves, concentration reminders, breath recharge and legendary uses, with Undo. **Stat block** shows a creature’s full entry, its dice and attack bonuses can be pressed to roll, and a map file can give a creature its own name (`label`). Nothing attacks, saves or springs a trap by itself.
- **Players’ screen**: opens a second window for a TV. It shows what the party can see and what the DM uncovers, monster health as a word, and no hidden creatures, DM notes or controls. **Show or hide rooms** under the Players tab: click a room or passage to show or hide it, or drag to paint; hidden squares are blue on the DM’s map, and the players’ fog fades in square by square. **Heroes uncover as they walk** turns their own line of sight on or off. It follows whoever is up (with no hero on the map, it takes in all that the players know of), or the DM drags and resizes a frame on their own map to say what it shows; that also steers anyone who hasn’t picked a character.
- **Changing maps**: **Map everyone is on**, under the panel’s Map tab, moves the whole room. A dungeon of yours gets its monsters, chests, traps and party start on the first visit and is kept as you left it; each map keeps its own fog, areas and notes. End the fight first.
- **Players’ sheets**: **Sheet link** (or **Copy players’ sheet link**) gives an address each player opens on a phone to claim or bring a character. It shows abilities, saves, skills, attacks, spells, features and gear, and HP, conditions, spell slots and limited uses change there and in the room. Spell, feat and item text comes from the DM’s 5etools archive, copied into the room while the DM has it open.
- **DM notes**: pinned to squares and seen only by the DM. A map file can carry them (`notes: [{x, z, title, text}]`).
- **Turns**: players control only their own characters. A monster's turn waits for you, with no timer, and attacks, damage and saves still resolve themselves. **Play this turn for me** hands one turn back to the monster AI. Opportunity attacks and legendary and lair actions stay automatic.

### Christmas (1 December to 6 January)
The Driftwood Tavern and the Frozen Reach dress up by themselves (`dist/season.mjs`): a tree, garlands, wreaths and stockings, fairy lights on the cabins, reindeer in the snow and a hat on everyone standing. Santa and Comet visit the tavern.

Talk to Santa for one present per character each Christmas, drawn from three items for that character's class, or to wrap something from your pack for a friend to open. The items and their rules are in `dist/wondrous-items.mjs`. To see it out of season, run `globalThis.wayfarerSeason = 'christmas'` before the tavern loads (`'none'` turns it off).

### Delves
- **Send-off**: when the last player readies, everyone sees a banner naming the destination and the party, a 3-2-1 countdown and a cheer from each hero, while the floor is made behind it.

Plan one at the board in the Driftwood Tavern. The Count's Keep, the Underdark and Dragon's Forge are three
floors each. Beat a floor's lord to leave with the spoils, or go deeper for the boss at the bottom: each place
has three, with different tricks to beat. Coming home
shows what each hero earned, a first clear lets them pick a prize, and the boss's head goes up on the wall.
Clear all three to open the Hollow Crown.

### Glasswater Vale

The back door of the Driftwood Tavern opens onto Bellwater, a red-roofed city on a lake with a river through
it, and the open country round it: plains, farms, woods, mountains and the older Glasswater lake, to wander
without a delve. **Signposts** walk you and your followers back to places you've found, and **Lantern Hill** looks out over
all of it.
Out there, a small marker shows what there is to do where you stand; click it for the choices. The country
follows the seasons of the calendar, with snow, ice and bare crowns through the winter.

- **Shops.** Along High Street: Maud's bakery, a smith, a general store, an apothecary and a curio shop, each
  under its own sign. At the chapel, Brother Aldous heals for a fee.

- **On the water.** The boats are on the lake itself. Get in (your nearby heroes come too), click water to row
  there, and click a shore or Heron Isle to step out. The walking keys row as well.
- **Fishing.** Cast from the dock, any bank or a boat, or just click water within 30 ft. Fish show as shadows, and
  a bigger shadow is a bigger fish; drop the float by one to draw it in. Strike when the float goes right under,
  then hold to reel and ease off when the fish runs (Space or the button). What bites depends on the water and the
  hour. In first person the rod is in your hand and the catch is held up to look at.
- **Selling the catch.** Hob in the vale and Mme Roseanne in the Driftwood buy fish. Value climbs steeply with
  length: a few coppers for a minnow, a few silver for most fish, several gold for a great pike or a moonfish.
  The catch shows its worth, the field journal lists your creel, and a full creel keeps the 12 best.
- **The view.** Where the card says so (the summit, Lantern Hill, some spots on the water), press **V** to look
  out through your hero's eyes while the sun goes down, on your screen only. Drag to look around; **Back to the board**, V or Escape returns.
- **Walking.** Berries, mushrooms and herbs to gather, animals to spot, standing stones, a summit with the whole
  vale below, and campfires to cook at.
- **People and trouble.** Old Perrin, Mother Sorrel and Hob the Peddler have errands. Two goblin camps, a sleeping
  owlbear and trail ambushes use the ordinary combat rules.
- **Field journal** (top bar): places, animals, biggest catches, satchel and errands. It can also keep the trails
  peaceful, or walk you home.

### 4. Adventure Rooms & Multiplayer Campaign Tables
- **Guided Character Builder**: Choose **Character sheets → Create character** for a seven-step builder with local draft saving. It supports single-class levels 1–20, 2014/2024 origins, standard-array/point-buy/manual scores, subclass and feature selections, proficiencies/languages, source starting-equipment packages, spellbooks/preparation, and a completion review. Created sheets work with **Party → Add** in rooms. Rebuild creation data with `python scripts/build-character-builder.py /path/to/5etools-v2.41.2`; validate with `node scripts/test-character-builder.mjs`.
- **Persistent Adventure Rooms**: Open **Rooms → New adventure room**, choose the adventure, map, and starting party, and give the room a name. Each room gets an independent server save and invite link, even when rooms use the same adventure or map. Resume from the room list or its invite. HP, slots, class resources, combat, monsters, terrain, fog memory, and story progress remain in that room. New rooms start fresh; **Use the prepared encounter** explicitly copies the setup state instead.
- **Room Deletion**: Room creators can choose **Delete room** on a room card and confirm its name. Deletion removes that room’s save, chat, membership, and uploaded room images; other rooms remain intact. Deletion requires a private Secure/HttpOnly creator cookie, verified against a hash stored outside shared room state. Public player IDs never authorize deletion. Existing rooms without this credential have deletion disabled; they cannot be claimed through an invite or old creator ID. Clearing the creator cookie loses deletion access. A changed revision blocks a stale confirmation, and connected players return to Rooms when the room disappears.
- **Room Discovery**: Joined rooms are indexed server-side using this browser’s player ID and cached locally for convenience. Opening an invite on another browser adds the room to that browser’s list. Existing shared-session links continue to work and appear in the room list. Apply `drizzle/0004_room_creator_auth.sql` for the private creator hash before deploying the updated deletion handler. Apply `drizzle/0014_session_commands.sql` before deploying shared-turn command receipts (room deletion and movement/attack/spell/end-turn saves depend on it).
- **Edge Architecture**: Powered by Cloudflare Workers, D1 SQLite database, and R2 image storage.
- **Shared Images**: Map artwork and custom tokens use R2 when a bucket is configured, or chunked D1 storage otherwise. Apply `drizzle/0003_session_images.sql` to enable the database image store. Run `node scripts/test-session-images.mjs` with Node 24+ to verify image sharing without R2.
- **Optimistic Concurrency**: Fast turn state synchronization with conflict reconciliation.
- **Party Seats**: Up to 4 players can claim character seats and control their cameras independently.
- **Party Chat**: Integrated chat with 200-message scrollback, unread badges, and speaker attribution.

---

## Project Layout

Run `node scripts/test-adventure-rooms.mjs` (Node 24+) for independent room saves, discovery, legacy rooms, and metadata preservation; `node scripts/test-shared-turns.mjs` for independent shared actions, spells, Ki, four-character turn endings, saved budgets, and next-round recovery; `node scripts/test-play-feedback.mjs` for Sneak Attack, natural-20 crits, mixed dice, shared movement, path animation, and message priorities; `node scripts/test-action-bar.mjs` for hotbar availability and resource filters, `node scripts/test-action-events.mjs` for committed roll events, `node scripts/test-dice-geometry.mjs` for accurate solids and numbering, and `node scripts/test-class-progression.mjs` for source-based choices, monk actions and reactions, spell grants, prerequisites, and Pact Magic recovery. Dynamic fog is configured per room under **Tools**. **Draw / edit walls** opens free-positioned wall chains, draggable shared vertices, vertex snapping (Alt bypasses), doors, segment splitting/erasing, and undo/redo. Escape, Enter, or right-click finishes a chain; Done returns to play. The wall editor reveals the map locally while tracing. Token vision supports range, cone, and facing; room settings control party/personal vision, exploration memory, opacity, inward soft edges, and movement blocking. Walls and vision settings persist with the room and sync to players. Run `node scripts/test-dynamic-fog.mjs` for geometry, door sight, vision polygons, and personal exploration memory.

```
wayfarer/
├── dist/                  # Web app root (served locally or deployed)
│   ├── index.html         # SPA entry point
│   ├── app.mjs            # Client router and state coordinator
│   ├── combat.mjs         # 5e rules, rolls, and pathfinding
│   ├── grid-view.mjs      # HTML5 Canvas 2D grid & fog renderer
│   ├── enemy-turn.mjs     # Automated enemy AI
│   ├── play.mjs           # Tactical table controller
│   └── ...                # Modular ES components and CSS
├── worker/
│   └── session.mjs        # Cloudflare Worker multiplayer API
├── drizzle/               # D1 SQL migration scripts
└── scripts/
    ├── serve.py           # Local dev server
    ├── build.mjs          # Wrangler distribution packaging
    ├── build-catalog.py   # Adventure index generator
    └── build-rules.py     # 5e rules index generator
```

---

## Developer Guide

### Rebuilding Metadata Indexes
To update the catalog or mechanics index from a newer 5etools ZIP:
```bash
python3 scripts/build-catalog.py /path/to/5etools.zip
python3 scripts/build-rules.py /path/to/5etools.zip
python3 scripts/build-character-rules.py /path/to/5etools.zip
```

### Packaging for Cloudflare Deployment
```bash
# Once: install the bundler the build uses
npm install --prefix scripts

# Package static assets into dist/client and worker into dist/server.
# The published app is bundled and minified; the build fails if the first load passes 400 KB compressed.
node scripts/build.mjs

# Apply D1 migrations locally with Wrangler
npx wrangler d1 migrations apply DB --local --config dist/server/wrangler.json

# Run local multiplayer worker
npx wrangler dev --local --config dist/server/wrangler.json
```

Before deploying to Cloudflare Pages, run these steps in order.

1. Run `node --test scripts/test-*.mjs` and `node scripts/build.mjs`. The build checks the migration journal and sends smoke-test requests through both packaged workers.
2. In the production Cloudflare account, run `npx wrangler d1 migrations list DB --remote`, then `npx wrangler d1 migrations apply DB --remote`. Verify that the list shows no pending migrations before publishing.
3. Run `npx wrangler pages deploy dist/client --project-name wayfarer-vtt --branch main`. Verify that an existing room opens and that the dashboard can list shared sheets.

### Google sign-in

Create a Web application client in [Google Auth Platform](https://console.cloud.google.com/auth/overview), complete Branding and Audience, and add `https://wayfarer-vtt.pages.dev` under Authorized JavaScript origins. If the project uses a test audience, add the Google accounts you plan to test. Wayfarer uses the Google Identity Services popup, so this setup only needs the public OAuth client ID.

Set `GOOGLE_CLIENT_ID` in the Cloudflare Pages production environment and apply `drizzle/0005_accounts.sql` to the bound D1 database if its account tables are absent. Then deploy the Pages build and verify sign-in from the authorized origin. Guests can continue playing while Google sign-in is awaiting configuration.

The account syncs saved characters, token images, spell rules, profile details, and linked rooms. On the first sign-in, it imports the browser's guest library. Existing room ownership follows the account when the browser can prove ownership with its creator cookie. Editing the same item on two devices opens a conflict in Profile. Drafts, the 5etools ZIP, and Gemini credentials stay local.

### Rebuilding the Dice Renderer

The 2.5D board uses Three.js r187 (0.187), kept with its MIT licence in `dist/pixel/vendor/` and committed to git.

The client includes a local bundle of Three.js and cannon-es; it loads on the first dice animation and needs no external CDN. Glass and gem dice are ray-traced in `scripts/dice-renderer/gem.mjs`. On a pixel floor the dice are thrown onto the map round whoever rolled, bouncing off walls (**Menu → Dice style → Throw dice onto the map**); elsewhere, or when the roller can't be seen, they use the open table. Rebuild the bundle after editing anything in `scripts/dice-renderer/`, `dist/dice-geometry.mjs`, `dist/dice-layout.mjs` or `dist/dice-styles.mjs`:

```bash
npm ci --prefix scripts/dice-renderer
npm run build --prefix scripts/dice-renderer
node scripts/dice-renderer/test-physics.mjs
node scripts/dice-renderer/test-viewport.mjs
node scripts/build.mjs
```

The physics check covers every result on all six standard dice, mixed pools, and advantage. The viewport check projects every hull vertex in every animation frame across desktop, phone, landscape, ultrawide, and resized displays; it also checks centered, equilateral d20 result faces and upright reading axes. Rendering only presents committed game results; it never rerolls them. Library licenses are included in `dist/assets/dice-libraries.txt`.

---

## Attribution & Licenses

- Rules mechanics are grounded in the System Reference Document 5.1 / 5.2. See [dist/assets/srd-attribution.txt](dist/assets/srd-attribution.txt).
- Bundles third-party libraries: SheetJS ([license](dist/assets/sheetjs-license.txt)) and JSZip ([license](dist/assets/jszip-license.txt)).
- Interface icons use Intrinsical's D&D 5e Icon Set by David Kor Kian Wei under CC BY-SA 4.0. [Icon credits](dist/assets/tw-dnd/credits.txt) · [License](dist/assets/tw-dnd/LICENSE.txt).
- Built-in illustrations come from the original 5etools publication references, with no generated artwork. [Artwork sources](dist/assets/artwork-sources.json) records each local data reference, image path, and SHA-256. The build rejects unlisted or modified raster artwork. The supplied release omits image binaries, so the matching source images are fetched once and bundled unchanged.
- Typography: DM Sans and Playfair Display under the SIL Open Font License.

Activity can appear as system messages in the party chat timeline using **Include activity log**, or as a separate panel through **Tools → Activity log**. Expanding the separate panel does not reposition party portraits. The chat timeline reuses visibility-filtered, roll-paced activity entries and preserves the reader’s scroll position.

### World interactions and movement rendering

The play screen renders map scenery and moving tokens on separate canvases. Animation frames reuse the prepared scene instead of recomputing visibility, artwork and UI; validated movement starts before the multiplayer save completes, and stale saves still roll back through revision checks. Shared-room polling speeds up during combat and recent activity.

`Interact` groups corpse loot, carrying, placement and throwing in one contextual menu. Potions and throwable weapons expose use choices beneath one item icon. Loot and currency persist in the room actor and its shared character sheet. Only explicit source equipment, tagged treasure, listed coins and recognized valuables become pickups; missing monster loot is not invented. Existing rooms gain supported treasure metadata without resetting encounters. Monster equipment/CR metadata comes from the local 5etools bestiary; regenerate with `python scripts/build-monster-rewards.py`.

Defeated hostiles award their CR XP once to initiative participants, splitting integer remainders deterministically. The finisher receives an additional 20% of their own share, rounded down. Bodies remain on the map. Carrying uses Strength/size capacity and halves speed; unspecified body weights use size estimates. Pickup and throwing cost an action in combat; placement within 5 feet is free. Throws reach 20 feet and deal 1d4 impact damage to the body; targeting a creature uses an improvised Strength attack, with a free adjacent landing space required. Healing a carried creature releases them when an adjacent space is available.

Focused rules verification: `node scripts/test-world-interactions.mjs`.

### Room-wide campaign saves

Each shared room owns one canonical `state.battle` ledger across its adventure. Party HP, resources, inventory, XP, initiative, actor identities, loot and story belong to that room. NPCs carry a `sceneKey` for their current physical map; rules/rendering use a filtered active-scene view, and saves merge it back into the one room ledger. Scene records store only map metadata, arrival coordinates and physical environment (walls, terrain, exploration, treasure markers and zones), never independent parties or battles.

Tools → Adventure map changes the map for every connected player between encounters. Visited-map metadata is retained in the room so guests can revisit without attaching the archive. The journal retains discoveries across maps, including identically numbered areas. Existing room saves normalize on resume; a migrated room rejects older clients attempting to drop campaign fields. Dashboard previews use one `wayfarer-preview-room-v2` save; old map-keyed browser entries remain untouched as migration backups.

Checks: `node scripts/test-room-campaign.mjs` and `node scripts/test-room-campaign-session.mjs`.

### Dashboard spell rules

Workspace → Spell rules opens the dashboard-only editor. It reads spell descriptions from the bundled 5etools index and supports source selection, effect blocks, damage and healing components/upcasting, optional spellcasting ability modifiers, cantrip scaling at levels 5/11/17, saves, conditions, targeting shapes, persistent areas, turn/entry triggers, concentration, difficult terrain, and movable spheres. Reviewed PHB starter configurations cover Wall of Fire, Ice Storm and Flaming Sphere; other spells begin with an empty effect list so unimplemented effects are not invented. Drafts and reusable definitions persist locally and can be imported/exported as JSON. The test encounter is a private mini board that runs the real rules engine plus cast videos and persistent-zone loops (dice off so FX are immediate), with sample actors and configurable caster level, slot level and spellcasting modifier. Healing can optionally exclude undead and constructs, caps at maximum HP and revives unconscious creatures without resurrecting the dead.

New rooms snapshot the saved rule library. The dashboard can publish a saved library to a known room between encounters, using revision checks. Existing areas retain their original definition until they expire. Editing is not exposed in the play interface; play exposes only normal targeting and ongoing spell controls. The schema is shared by browser validation and room saves. Unlisted interactions, heights and vertical movement still require manual adjudication.

Verification: `node scripts/test-spell-rules.mjs` plus room, fog, shared-turn and ownership regression checks.

### AI wall forecasting

Tools → AI Forecast scans the current artwork with Gemini 3.8 Flash or 3.6 Flash. Temporary service errors use exponential backoff with jitter, honor short provider cooldowns, and stop after four attempts per scan section. The dialog allows an optional final attempt on the other Flash model. Invalid credentials, exhausted quotas and long cooldowns stop without repeated requests. Retry progress and cancellation are available in the fog tools. Detailed scans use up to six overlapping crops (with the request count shown before starting); quick mode uses one overview. Results are drafts in a zoomable map preview, with weak image support highlighted and small image-based alignment corrections. Applying records wall-editor Undo history. Failed/cancelled scans preserve existing geometry; results are rejected if the room, map or wall data changed during scanning or review. Overlap cleanup merges duplicate lines, preserves separate door leaves, carves every doorway and exposes shared junction vertices without forcing the movement grid. Keys travel in headers, stay out of request URLs, and are only saved in browser storage when requested. A same-origin relay handles blocked direct browser connections without storing the key.

### Search suggestions

Search fields show ranked local matches with source labels, including adventure/sourcebook catalogues, character inventory and spell lists, spell-rule selection, builder choices, class-feature filters, and monster lookup. Arrow keys select a suggestion, Enter applies it, Escape dismisses it, and Tab leaves the field without choosing. Add/edit spell, equipment, weapon, class, species and background fields also offer source data; choosing a spell fills its level/description and preserves its source, equipment fills weight, and weapons fill base damage dice/type. Custom text remains available. The monster name/source index is generated with `python scripts/build-monster-search.py` from the local 5etools bestiary and fetched only when monster lookup is used.

### Play-interface behavior

Wall and doorway tracing overlays appear only while editing fog geometry; saved geometry continues to block vision and movement during normal play. Characters can be added from Party or Multiplayer during combat, spawn near the participating party when a free visible space is available, roll initiative and join the encounter reward participants without resetting the active turn. Each square still costs the same diagonally or orthogonally; equal-cost routes prefer cardinal steps and fewer bends. In-game character sheets and their edit forms dismiss when a click starts and finishes outside the dialog, while chat/activity panels remain open.

### Selective Foundry spell imports and native spell videos

Dashboard → Spell rules → Import Foundry spells accepts individual spell JSON,
arrays, actor exports with items, and newline-delimited text `.db` packs (up to
10 MB). Binary packs must be exported from Foundry as JSON first. Matching uses
source/name and edition; ambiguous matches are left for manual configuration.
Imports report whether each spell is runnable or needs support. A batch button
imports runnable spells while preserving existing saved overrides. Native bindings
preserve existing implementations instead of replacing them with simplified
metadata. Complete Bless/Bane Active Effect records run through native roll hooks:
multiple targets, slot scaling, attack/save dice, concentration and expiration.
Unsupported effects and module scripts remain reported as limitations; incomplete
entries are disabled drafts. The supplied 538-spell compendium currently yields
30 runnable entries (28 use existing implementations; Bless and Bane add imported
modifier behavior). This is not a complete Foundry rules engine.

The entire spell-specific free JB2A catalog is indexed: 314 video variants
automatically map to 48 spell names, with aliases for SRD spell names. Generic
weapon/UI/condition clips are not falsely assigned to spells. Fifty unmodified
clips cover the automatic defaults and wall-ring variants locally; additional
variants stream only when used from the pinned
JB2A Git revision. Bursts, caster auras, rays, cones and straight walls have
appropriate anchors and orientation. Wall of Fire picks the line or ring clip from the
cast form; rays pick the nearest 5/15/30/60/90 ft variant for the shot distance and
speed up shorter beams; flaming-sphere moves keep the sphere footprint. Persistent
areas keep a looping overlay for the zone lifetime (wall/ring forms, movable spheres,
auras, and ground zones), capped and shown only when every footprint cell is in
current sight so fog cannot leak through a continuous clip; soft cell tints still
mark the visible squares when the overlay is hidden.
Animation presets and custom HTTPS WebM/MP4 clips can be selected
on saved spell rules. Rules copied to rooms include their visual settings. Native
playback follows map pan/zoom and reveals HP/results after the clip; video errors
and stalled loads have a bounded fallback, and reduced-motion preferences skip
playback. This is a small native integration, not compatibility with Sequencer,
Automated Animations scripts, or the full 5e Animations configuration library.

Animation attribution, upstream paths, hashes and the CC BY-NC-SA 4.0 license link
are in `dist/assets/animations/credits.json` and linked from the spell editor and
table tools. Files are unmodified; scaling and positioning happen during playback.
The build verifies their hashes. The separate Foundry reference repositories are
in the sibling `foundry-reference` directory, outside the app/deployment; JB2A uses
a sparse checkout to avoid downloading the full media library.

Regenerate the animation index with `node scripts/index-jb2a-animations.mjs PATH_TO_JB2A`.
Only filenames and Git metadata are read; the full media library is not downloaded.
Built-ins without a dedicated JB2A spell folder map through `dist/spell-animation-supplements.mjs`;
download any missing Generic clips with `node scripts/bundle-remaining-spell-fx.mjs`.
Persistent-zone Loop overlays live in `dist/zone-loop-catalog.mjs`; fetch new ones with
`node scripts/bundle-zone-loops.mjs`.

Checks: `node scripts/test-foundry-spell-import.mjs`,
`node scripts/test-imported-active-effects.mjs`, `node scripts/test-spell-animation-index.mjs`,
`node scripts/test-spell-rules.mjs`, `node scripts/test-concurrent-cues.mjs`.

## Baked map walls (no AI)

`scripts/build-map-walls.mjs` detects floor, walls and doors from the printed 5-ft grid of official adventure maps and writes `dist/assets/map-walls/<MODULE>.json`. It costs no AI tokens and runs once per module, not per player.

```sh
cd scripts/map-bake && npm install        # one time, installs sharp
node scripts/build-map-walls.mjs --module LMoP --overlay /tmp/overlays --dry-run   # review overlays first
node scripts/build-map-walls.mjs --module LMoP                                      # write the JSON
```

- The 5etools room polygons are used only to self-calibrate the detector per map; maps below 60% room coverage are skipped.
- At runtime `dist/baked-walls.mjs` applies them when a map has no hand-edited `wallData` and no hand-calibrated walls (Cragmaw Hideout keeps its own). They are a draft: fog uses them, but `fogSettings.blockMovement` defaults to off so a detection error can never trap a token. Edit them in the wall editor like any other walls.
- Images are fetched from cdn.5e.tools (or `<5etools>/img`) and cached in `scripts/map-bake/cache/`.
- Test: `node scripts/test-map-detect.mjs`.

## Desktop app

`desktop/` wraps the site in an app for Mac, Windows and Linux. It serves its own copy of the site, passes `/api` through to the live site when online, and runs the same server locally (SQLite) when offline. After a deploy it downloads only the files that changed. Opening a tavern, room or adventure from the dashboard checks for a new version and reloads straight into it (web and desktop).

```bash
cd desktop
npm install
npm start          # build the site and open the app
npm run dist       # build the Mac, Windows and Linux installers into desktop/out/
npm run release    # upload them to Cloudflare R2 (needs `wrangler login`)
node ../scripts/test-desktop.mjs   # server tests (run a build first)
```

Deploy the site before handing out installers: signing in from the app and receiving updates both need it. The installers are unsigned, and too large for Pages, so `download.html` on the site links to them in the public R2 bucket `wayfarer-downloads` (its `r2.dev` address, which Cloudflare rate-limits; give the bucket a custom domain if many people download at once). Change `desktop/` itself and players need a new installer; everything else arrives through a normal deploy.

Needs a connection: joining online rooms, shop purchases and level-ups for signed-in players, voice, and any adventure map or portrait the computer has not loaded before.
