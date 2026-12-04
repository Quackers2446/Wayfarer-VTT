# Role-Aware Monster AI & Living Dungeons Plan

## Goal
Upgrade `dist/enemy-turn.mjs` from a linear move-and-attack routine into **lightweight, stat-block-driven tactical archetypes** with morale and telegraphed boss abilities—so every encounter plays differently without requiring per-map AI scripts.

---

Build and verify this system in its own implementation pass. Integrate through existing room, combat, and scene interfaces. Treat capabilities described in the other plans as integration points with working defaults until their own passes ship.

## 1. Automatic Archetype Classification (`dist/enemy-ai-roles.mjs`)

Infer each hostile's tactical role directly from its existing 5etools stat block (with optional overrides in Adventure Engine blueprints):

| Archetype | Auto-Detection Signals | Core Tactical Behavior |
| :--- | :--- | :--- |
| **Skirmisher** | Nimble Escape, Pack Tactics, high speed/Dex, light armor + ranged/finesse | Shoot or strike, break line of sight behind walls/pillars, converge on isolated targets to trigger Pack Tactics |
| **Artillery / Caster** | Spellcasting trait, ranged attacks > 30 ft, low HP/AC | Score tiles to maximize range and cover, place AoEs to hit multiple PCs while avoiding allies, retreat or Dodge when concentrating and injured |
| **Brute / Frontliner** | High HP/Str, melee-only or Multiattack, Large+ size | Claim chokepoints, threaten squishy casters with Opportunity Attacks, use Shove/Grapple near ledges or hazards |
| **Support / Leader** | Healing/buff spells, Leadership/Command traits, Pack leader tag | Prioritize buffing/healing strongest ally or taking the Help action over weak melee swings |

---

## 2. Candidate-Tile Utility Scoring

Instead of always pathfinding to the nearest PC, each enemy evaluates reachable tiles (bounded to its movement budget + optional Dash) using a fast weighted score:
* **Damage / Threat Value:** Can attack or cast on a priority target (weighted by low HP, active Concentration, or Pack Tactics adjacency).
* **Safety & Cover:** Score cover and sightlines using the scene’s active visibility rules. Weight them more heavily for Skirmishers and Casters than for Brutes.
* **Hazard Avoidance:** Penalty for ending inside active persistent spell zones (*Wall of Fire*, *Spike Growth*, *Moonbeam*) or known traps.
* **AoE Placement (Casters):** Evaluate candidate aim points for signature spells/breath weapons, scoring `(+2 × PCs hit) - (3 × allies hit)`.

All scoring runs deterministically inside the existing turn commit so multiplayer clients always receive one canonical committed turn.

---

## 3. Morale, Fleeing & Reinforcements

Give intelligent hostiles (INT ≥ 6, non-construct/non-mindless-undead, configurable per room) a morale check when:
* Their leader falls, OR
* Half the hostile group is defeated and the creature is bloodied (< 50% HP).

Outcomes:
* **Surrender:** Drops hostility and opens a quick loot/parley prompt.
* **Flee / Call Reinforcements:** Dashes toward the nearest exit or adjacent room polygon; if not stopped before reaching the exit, triggers an `alarm_raised` flag or pulls nearby room guards into initiative.

---

## 4. Telegraphed Boss & Lair Actions

* Resolve normal attacks, recharge rolls, and uses of recharged abilities on their standard 5e initiative timing. Show recharge with an action callout or passive status glow.
* Ground telegraphs are reserved for explicitly delayed effects such as a multi-round ritual or an environmental or lair hazard scheduled for a later initiative count. Persist its footprint and resolution count together. Render it on the overlay using the viewer’s scene, party, and visibility scope.

---

## 5. Verification
* `scripts/test-enemy-ai-roles.mjs`: Deterministic board scenarios verifying Skirmisher cover-seeking, Caster AoE ally-avoidance and concentration protection, Brute chokepoint holding, persistent-zone avoidance, morale triggers, recharge use on the correct turn, and authored hazards resolving on their scheduled initiative count.
