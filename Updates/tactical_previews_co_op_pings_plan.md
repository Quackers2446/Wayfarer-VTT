# Pre-Commit Tactical Readability & Co-op Planning Plan

## Goal
Answer the tabletop questions *"Do I get cover there?"*, *"Will I provoke an Opportunity Attack?"*, *"What are my odds?"*, and *"Where is my ally aiming?"* directly on the board **before** a player clicks—without hurting frame time or adding D1 writes.

---

Build and verify this system in its own implementation pass. Integrate through existing room, combat, and scene interfaces. Treat capabilities described in the other plans as integration points with working defaults until their own passes ship.

## 1. Pure Pre-Commit Evaluator (`dist/tactical-preview.mjs`)

A side-effect-free evaluator caches by grid cell and active action. Invalidate on committed changes to relevant inputs such as position, turn budget, conditions, walls, lighting, or visibility. Pointer motion within a cell reuses the cached result.

Enemy hover and inspect show AC, current and maximum HP, resistances, and active conditions for each enemy in the viewer’s current line of sight.

### Movement Hover Preview
* **Path & Budget:** Runs the existing movement pathfinder to show exact route, remaining feet, and difficult-terrain segments.
* **Opportunity Attack Threats:** Inspects each step edge for exits from hostile melee reach (respecting Disengage, Nimble Escape, reach weapons, and Large+ footprints), returning `oaThreats: [{ enemyId, fromCell, toCell }]`.
* **Destination Sightline & Cover:** Runs a lightweight raycast from the *hovered destination* to visible hostiles, flagging which targets will be in line of sight and their cover tier (`none | half | threeQuarters | total`).

### Attack & Spell Hover Preview
* Calls the **exact same** modifier, advantage/disadvantage, AC, and save DC helpers in `combat.mjs` (single source of truth—no duplicated math).
* Returns:
  ```js
  {
    hitChance: 0.72,          // or saveFailChance for save spells
    critChance: 0.0975,
    pills: ['Advantage: Prone', '+2 Half Cover', 'Bless +1d4']
  }
  ```
* Show exact hit and save-failure percentages and modifier pills for visible enemies on desktop and `.game-compact` mobile. Calculate against the current committed rules and selected action, including the full die distributions for effects such as Bless and Bane.

---

## 2. Zero-D1 Ephemeral Co-op Channel (`worker/room-sync.mjs`)

Route tactical pings and aim ghosts through RoomSync WebSockets with zero D1 writes and zero revision bumps. Scope pings, ghosts, and locally generated enemy sight cones to `(roomId, sceneKey, partyId)`. The relay derives the sender’s identity, scene, and party from authorized room context. Filter each recipient by scope, then clip the drawing against that viewer’s current line of sight. Clear overlays when the scope or authorization changes. Cap payload size and update frequency in the relay.

### Message Types
* **Tactical Ping (`Alt+Click` on desktop / long-press on mobile):**
  ```json
  { "type": "ping", "x": 14, "y": 9, "kind": "alert", "by": "playerId", "color": "#e0a96d", "ttlMs": 3000 }
  ```
  * Kinds: `move` ("Move here"), `target` ("Focus target"), `alert` ("Danger / Wait").
* **Ally Aim Ghost (Shared Party Turns):**
  ```json
  { "type": "intent", "actorId": "pc-2", "mode": "aoe", "cells": [[10,8],[10,9]], "path": null }
  ```
  * Throttled to ~120 ms while an ally is hovering a movement path or AoE template; cleared immediately on commit, cancel, or WebSocket disconnect.

---

## 3. Safe Movement Undo
Eliminate grid-VTT misclick tilt without breaking rules integrity:
* Keep a lightweight `lastMoveUndo` hint locally and enough evidence in the bounded command receipt to validate the inverse move. Submit undo as a revisioned command so eligibility is checked against current committed state.
* Allow a single-click **Undo Move** (restoring position and movement budget) **only if**:
  1. No new fog cells were revealed,
  2. No trap, trigger, or opportunity attack fired,
  3. No dice were rolled and no subsequent action occurred, and
  4. It is still the same turn.

---

## 4. Canvas Rendering (`dist/grid-view.mjs`)
* Draw movement paths, OA warning arcs, cover badges, ally aim ghosts, and ping ripples strictly on the **token/overlay canvas layer**—never invalidating the pre-rendered scenery or fog canvases.
* Enforce a 3-second static timeout for pings and zero idle `requestAnimationFrame` loops when no ping/ghost is active.

---

## 5. Verification
* `scripts/test-tactical-preview.mjs`: Verify OA threat detection (reach, Disengage, Large footprints), cover tiers from destination cells, hit/crit probability math (normal, advantage, disadvantage, Bless/Bane), and Safe Movement Undo eligibility guards.
* Test six-player pings and ghosts across parties and tavern floors, visibility changing during an aim, invalidated previews after remote actions, and zero D1 writes for ephemeral messages. Capture comparable desktop and mobile hover measurements using `PERF_BASELINE.md` and check the 20 ms p95 target.
