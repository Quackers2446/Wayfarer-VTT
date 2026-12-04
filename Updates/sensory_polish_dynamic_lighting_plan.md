# Sensory Polish, Audio Engine & Dynamic Lighting Plan

## Goal
Elevate Wayfarer's moment-to-moment feel from a crisp tactical VTT to a cohesive RPG by adding layered audio, mechanically real 5e dynamic lighting, and lightweight canvas combat juice—while respecting reduced-motion preferences and mobile performance.

---

Build and verify this system in its own implementation pass. Integrate through existing room, combat, and scene interfaces. Treat capabilities described in the other plans as integration points with working defaults until their own passes ship.

## 1. Layered Audio Engine (`dist/audio-engine.mjs`)

Built on the Web Audio API with zero external runtime dependencies and lazy asset loading (unlocked on first user gesture):

### Channels & Controls
* Four independent volume sliders persisted locally (with global mute): **Master**, **SFX**, **Ambience**, and **Voice** (integrating with existing spatial voice).
* **SFX Event Bus:** Subscribes directly to `action-events.mjs` and dice physics callbacks:
  * Dice clatter on `cannon-es` table/wall collisions (pitch-varied by die size).
  * Weapon swing, hit, miss/parry, and heavy natural-20 crit thump.
  * Spell cast chimes (by school/damage type), door creaks, lockpicks, coin pickups, and a subtle "Your Turn" chime.
* **Reactive Ambience:** Seamless crossfading loops tied to scene tags and combat state (e.g., *Yawning Portal hearth & murmur* → *dungeon wind/drip* → *low-key combat pulse*).
* **Asset Hygiene:** All bundled audio clips tracked in `dist/assets/audio/credits.json` with SHA-256 verification in `scripts/build.mjs` (matching the JB2A pipeline).

---

## 2. Dynamic Light Sources & True 5e Illumination (`dist/dynamic-fog.mjs`)

Extend the existing raycasted fog system to support **Bright Light**, **Dim Light**, and **Darkness** on scenes with `lightingMode: 'authored'`. Existing rooms and unauthored scenes default to `legacy` visibility. Enable authored mode on the verified Yawning Portal and Cragmaw Hideout scenes. Share the per-viewer illumination result with stealth, tactical previews, and the monster AI through the same vision interface.

* **Light Sources:** Attached to map props (wall sconces, campfires, braziers), actors (carried torches, lanterns), or active spells (*Light*, *Flaming Sphere*, *Daylight*, *Darkness*).
* **Visual Layer:** Render warm, subtly flickering radial light masks clipped by the existing wall raycaster onto the fog canvas. Darkvision renders Dim Light as desaturated grayscale within its range instead of full color.
* **5e Mechanical Hooks (`combat.mjs`):**
  * **Dim Light (Lightly Obscured):** Disadvantage on sight-based Perception checks (automatically surfaced in hover preview pills).
  * **Darkness (Heavily Obscured):** Applies effectively Blinded attack/defense modifiers for creatures without Darkvision or Devil's Sight.
  * **Torch Economy:** Carrying a torch occupies a hand (or drops onto a square as a persistent light prop) and actually matters in unlit dungeons.

---

## 3. Canvas Micro-Juice (`dist/grid-view.mjs`)

Lightweight, bounded animations on the token/overlay canvas (automatically disabled when `prefers-reduced-motion` is enabled):
* **Melee Lunge & Knockback:** 120 ms token lunge toward the target on melee attacks; brief directional recoil on heavy hits or forced movement.
* **Crit Hit-Stop & Shake:** 40 ms hit-stop + subtle 3 px camera shake on natural-20 crits and major AoE blasts.
* **Bloodied Visual Cues:** Cracked/crimson ring treatment on tokens below 50% HP so players read fight momentum at a glance without exposing exact enemy HP.
* **Fading Battlefield Aftermath:** Lightweight scorch marks (*Fireball*), frost patches, or impact decals on the scenery overlay that persist for the encounter and clear on scene exit.

---

## 4. Verification
* `scripts/test-lighting-rules.mjs` verifies legacy visibility after reopening existing rooms, authored illumination transitions, wall occlusion, Darkvision and Devil’s Sight, and magical darkness. Check visibility and previews across floors and parties.
* Verify `scripts/build.mjs` SHA-256 checks for audio assets and confirm zero frame-time regression on mobile.
