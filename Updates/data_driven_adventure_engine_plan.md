# Data-Driven Adventure Engine Plan

## Goal
Generalize Wayfarer's bespoke module scripting (such as Cragmaw Hideout's Area 7 flood and Western Passage ledge) into a reusable, pure-JSON **Adventure Engine** that turns published 5etools modules into playable, reactive DM-less RPG adventures—without bloating room saves or introducing runtime AI costs.

Build and verify this system in its own implementation pass. Integrate through existing room, combat, and scene interfaces. Treat capabilities described in the other plans as integration points with working defaults until their own passes ship.

## Design Principles
* **Mirror Spell Engine v2:** Static encounter blueprints live outside `state.battle` as pure JSON-serializable data (no functions/closures). Only tiny mutable deltas persist in D1.
* **No fabricated placements:** Secret doors and traps snap to real wall segments or verified map diffs; ambiguous prose degrades cleanly to room-scoped interactions.
* **Reuse combat & fog primitives:** Trap payloads execute through Spell Engine v2 effect blocks (`combat.mjs`), and enemy stealth vision reuses the existing wall raycaster (`dynamic-fog.mjs`).

---

## 1. State Architecture: Static Blueprints vs. Room Deltas

### Static Blueprints (`dist/adventure-library/<module>/<scene>.mjs`)
Validated by `dist/adventure-schema.mjs` (mirrored into `worker/` during `scripts/build.mjs`):
* **Normalized coordinates `(u, v)`:** Spatial props, trap polygons, and patrol waypoints store `0..1` image-space coordinates and project onto grid cells at scene load, surviving grid re-alignment.
* **Wall-pinned doors:** Secret and locked doors are properties on existing wall segments (`kind: "secretDoor" | "lockedDoor"`), preventing fog leaks and alignment drift.

### Mutable Deltas on `state.battle`
* `battle.flags`: Campaign-wide booleans and counters (`{ alarm_raised: true, sildar_freed: true }`) shared across maps.
* `battle.sceneProps[sceneKey][propId]`: Minimal state overrides (`{ state: 'disarmed', discovered: true, usesLeft: 0 }`).
* `battle.parley`: Active standoffs and NPC conversations keyed by scene and party. Each record carries the node, the speaker’s controller, attempted checks, and the latest committed choice or roll.
* **Scene configuration.** Blueprint scenes expose `restPolicy` and `lightingMode` for the campaign and lighting runtimes. Each expedition keeps its own campaign flags. Shared hub scenes scope party-specific state by `partyId`.
* **Actor stealth fields:** `alert` (`unaware | suspicious | alerted`), `patrolIndex`, `facing`, and `stealthTotal`.

---

## 2. Core Runtime Modules

| Module | Responsibility | Reused Systems |
| :--- | :--- | :--- |
| `dist/adventure-schema.mjs` | Pure-JSON validation & builder helpers (`prop()`, `trap()`, `parley()`, `trigger()`) | `scripts/build.mjs` worker mirror |
| `dist/adventure-props.mjs` | Secret/locked doors, traps, levers, destructibles, passive perception reveals | Spell Engine v2 effects, `combat.mjs`, `dynamic-fog.mjs` |
| `dist/stealth-engine.mjs` | Enemy vision cones, alert state machine, 2014 surprise | `dynamic-fog.mjs`, `exploration.mjs`, `conditions.mjs` |
| `dist/parley-engine.mjs` | Synced pre-combat standoffs and branching 5e skill checks | `action-events.mjs`, `adventure-story.mjs`, 3D dice |
| `dist/adventure-triggers.mjs` | Declarative `when → ifFlags → do` event router | `play.mjs`, `combat.mjs` lifecycle hooks |

### Props, Secret Doors & Traps (`adventure-props.mjs`)
* **Secret doors on walls:** Before `discovered: true`, fog, pathfinding, and rendering treat `kind: "secretDoor"` as a solid wall. Passing Passive Perception within range (or using Search) flips `discovered: true`, fades in the icon, and unlocks normal door interaction.
* **Trap payloads via Spell Engine v2:** Traps declare standard v2 effect blocks (`save`, `dc`, `onSave`, `damage`, `condition`, `push`, `zone`) so 3D dice, resistances, floating cues, and concentration checks work automatically.
* **Two-tier placement:**
  * *Wall/Tile-Pinned:* Secret doors, locked doors, tripwires, pit traps, collapsing ledges, destructibles.
  * *Room-Scoped:* Hidden treasure caches, Search/Investigation checks, lore inspections, and parley standoffs bound directly to existing 5etools `mapRegions`.

### Stealth, Vision Cones & Surprise (`stealth-engine.mjs`)
* **Step-driven evaluation:** Clicking **Hide** rolls Stealth once via `actionEvents`. After each party move in exploration mode, evaluate only nearby `unaware`/`suspicious` hostiles:
  * Inside unblocked vision cone + `stealthTotal < enemy.passivePerception` → `alerted` (or `suspicious` at dim-light/range edge, rotating to face the sound).
  * Before initiative, determine surprise per creature based on whether it noticed a threat. Surprised creatures take their turns in the regular order. They skip movement and actions on their first turn and regain reactions when that turn ends.
* **Viewer-scoped sight cones.** Scope each overlay to `(roomId, sceneKey, partyId)`. Show cones only for enemies visible to that viewer and clip the cone footprint to the viewer’s current line of sight. Read the scene’s illumination mode through the vision interface. Use legacy visibility until authored lighting is enabled.

### Synced Parley Standoffs (`parley-engine.mjs`)
* Compact 3–6 node state graphs triggered by entering a zone or clicking a parley-tagged NPC.
* The first player to start the conversation becomes its designated speaker. Only that controller can commit dialogue choices and checks. Validate the speaker and current node at commit, record each allowed attempt once, show its dice via `actionEvents`, and apply the node outcomes in the same room revision.
* Teammates on the same scene see a live, non-modal dialogue feed with the speaker’s choices and rolls. Their map controls stay available. The conversation keeps its speaker until it ends, the speaker disconnects, or the speaker leaves the scene. Use room presence for automatic release and let the next eligible initiator claim the conversation.

### Trigger Router (`adventure-triggers.mjs`)
* Five lifecycle hooks: `onEnterZone`, `onPropUsed`, `onActorDefeated`, `onFlagChanged`, `onRoundStart`.
* Pure actions: `setFlag`, `spawnReinforcements`, `openParley`, `fireEffect`, `setPropState`, `toastStory`.

---

## 3. Offline Baker & Editor Pipeline (`scripts/build-adventure-draft.mjs`)

Runs once per module on a dev machine (mirroring `scripts/build-map-walls.mjs`):
1. **Signal A (DM vs. Player Map Diff):** Align DM and Player maps, compute `|DM - Player|`, mask out known 5etools room-number blobs, and snap remaining wall-adjacent clusters (`S`) to nearest wall segments and floor clusters (`T`/pits) to `(u, v)` trap candidates.
2. **Signal B (Prose + Wall Topology):** Match 5etools room prose (*"secret door in the north wall to area 7"*) against shared walls between `mapRegions` and hallway chokepoints.
3. **Signal C (Optional Offline Vision Pass):** Feed cropped DM/Player room pairs + prose + numbered candidate wall/diff IDs to emit valid draft JSON and `--overlay` debug PNGs.
4. **Wall Editor Verification:** Add an **Encounters** toggle to the existing Wall Editor to toggle `Wall ↔ Door ↔ Secret Door ↔ Locked Door`, nudge trap pins, and mark `verified: true` (promoting the module to **Playable DM-less** on the Quest Board).

---

## 4. Rollout & Verification
1. **Phase 1:** Ship `adventure-schema.mjs`, `adventure-props.mjs`, `battle.flags`, and `scripts/test-adventure-engine.mjs`.
2. **Phase 2:** Migrate Cragmaw Hideout’s flood, 100 lb ledge, wolves, and Sildar. Add the lifecycle hooks those migrations need in this phase and verify that old room progress survives.
3. **Phase 3:** Add `stealth-engine.mjs` (vision cones, alert states, Surprise) with fog-leak regression tests.
4. **Phase 4:** Finish the trigger router, add `parley-engine.mjs`, the offline baker, and the Wall Editor Encounters overlay. Test concurrent speaker claims, reconnect and scene changes, teammate movement, and party isolation in the shared hub.
