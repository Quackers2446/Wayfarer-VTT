---
name: wayfarer-dungeon-expansion
description: Expand a playable Wayfarer dungeon from local 5etools adventure data and supplied maps. Use when authoring connected areas, secret doors, traps, encounters, or transitions on a new or saved floor.
---

# Expand a Wayfarer dungeon

Work in a connected group of rooms with a playable route from the current entrance. Keep unfinished branches gated. Paths below are relative to the Wayfarer repo.

## Read the source

- Read the local `adventure-<module>.json` chapter and its DM map. Match `mapRegions` to source area IDs, including nested rooms, untagged corridors, and areas with multiple polygons. Record exits, clues, doors and triggers, lighting, starting and conditional creatures, and loot. Check DM text and map symbols for features the parser missed.
- Start with `node scripts/build-adventure-draft.mjs --module WDMM --map "<DM map title or path>" --roster --out /tmp/roster.json`. Review the extracted roster and every `unresolvedCreatures` entry. Count sleeping residents and creatures visible under a disguise. Verify when concealed creatures, reinforcements, and shared rosters appear.
- Review the same draft’s `treasure` and `unresolvedTreasure` for each room. Check item quantities, coin denominations, appraisal values, and access. Use authored triggers for carried, locked, and puzzle-gated loot.
- Use `dist/scene-populate.mjs` and the deterministic mode of `scripts/compile-features.mjs` for placement and feature drafts. Review DCs, creature variants, counts, and player-facing text against the source.

## Build the playable area

- Keep the DM map's canonical grid and origin. Register player and custom art against several landmarks across the floor. Use Map Studio or `scripts/build-map-walls.mjs` to draft the floor mask and walls, then verify corridors, corners, pillars, steps, and door edges by hand. Room polygons drive story and placement. Floor cells and walls govern movement and sight.
- Register the blueprint under `dist/adventure-library/`. Give props, creatures, and triggers stable IDs. Pin secret doors to real blocking edges. Verify that Search reveals the door without opening it, and author the latch side, obvious side, keys, and one-time alarms where applicable. Keep DM-only information out of room descriptions.
- Reuse authored props, triggers, lighting, parley, and AI. Add a small scene handler for behaviors that need one, such as a lookout fleeing to warn another room or a hidden creature emerging. Seed once and persist discoveries, alerts, defeated creatures, and loot. Keep the expedition ID and upgrade saved geometry through `dist/room-upgrades.mjs` with the room revision check. Preserve fog, party positions, vitals, inventory, and the hub link.

## Package and verify

- Keep supplied art and generated files Git-ignored. Use a registered overview with viewport-loaded detail tiles. For Undermountain, run `node scripts/prepare-wdmm-artwork.mjs` and `node scripts/build.mjs --wdmm-artwork` to require the artwork in the build. Use `--no-wdmm-artwork` to test fallback. Pages needs the built `dist/client` output to serve ignored artwork.
- Run focused tests and the build. In the browser, enter through the usual route, cross the new rooms, search for and open a door, trigger an encounter or alarm, and rejoin with a second player. Verify shared state, movement, fog, and artwork after reload.

The worked example is WDMM chapter `02c`, map `add`. See `dist/adventure-library/wdmm/dungeon-level.mjs`, `dist/undermountain-opening.mjs`, `scripts/test-wdmm-opening.mjs`, and `Updates/dungeon_of_the_mad_mage_level_1_plan.md`.
