# Wayfarer class / spell implementation gaps

Snapshot of where the class and spell systems fall short of full 2014-rules automation. Derived from `CLASS_FEATURE_IMPLEMENTATION_AUDIT.md` (Dec 2–3, 2026), `SPELL_ENGINE.md`, and a live compare of `.spell-combat-inventory.json` against `dist/spell-library/` (Dec 12, 2026).

**Verdict:** Catalog and sheet population are broad (13 classes, ~124 subclasses), but **runtime automation is thin**. Most subclasses are choice/selectors only. Spells cover about half the combat inventory, with almost nothing at level 6+.

## How the system splits work

Three separate layers exist, and only some are filled:

1. **Sheet / catalog** — level tables, subclass picks, spell grants, rules text
2. **Hotbar / resources** — pools and buttons (`class-actions.mjs` / `class-abilities.mjs`)
3. **Board resolution** — combat hooks that actually change state

A feature can sit on the sheet without ever resolving on the board.

## Class features: what’s real vs missing

### Solid engine slices (mostly base class)

Rage / Reckless Attack, Pact Magic + short rest, Wild Shape core, Lay on Hands, Divine Smite, Arcane / Natural Recovery, Font of Magic, Turn Undead, Second Wind / Action Surge, Ki basics (Flurry / Patient Defense / Step of the Wind), Bardic Inspiration (partial), several fighting styles, a handful of Eldritch Blast invocations, Homunculus Servant (partial), Lorehold companions.

### Largest class gaps

| Class | Biggest missing runtime |
|---|---|
| **Artificer** | Shared infusion limit, other infusions, Steel Defender, cannons, elixirs, Armorer |
| **Barbarian** | Nearly all path riders (Totem, Berserker, Zealot, Beast, etc.); Primal Champion |
| **Bard** | Countercharm; Valor / Swords / Glamour / Whispers / Creation / Eloquence / Spirits |
| **Cleric** | Domain Channel Divinities, Divine Intervention, Blessed Strikes; Life / Light / War / etc. |
| **Druid** | Circle features (Stars / Spores / Wildfire / Shepherd / Dreams); Wild Companion |
| **Fighter** | Indomitable; Champion crit; EK / Echo / Rune / Psi / Arcane Archer / Cavalier; remaining maneuvers / styles |
| **Monk** | Mercy, Shadow Step, Diamond Soul / Empty Body / Perfect Self; Open Hand high levels |
| **Paladin** | Divine Sense, Channel Divinity, Find Steed, auras beyond Protection, all oath features |
| **Ranger** | Favored Enemy / Foe, exploration features, Beast Master / Drakewarden, most archetype riders |
| **Rogue** | Assassin / Thief / Soulknife / Phantom / Arcane Trickster specifics; Blindsense → Stroke of Luck |
| **Sorcerer** | Origin features (Wild Magic, Draconic, Shadow, Divine Soul, Aberrant, Clockwork) |
| **Warlock** | Mystic Arcanum, remaining invocations, Blade / Chain / Tome / Talisman, patron features |
| **Wizard** | Portent, Arcane Ward, Sculpt Spells, Spell Mastery; most schools beyond Bladesinging |

### Hotbar-wired actions today

A short list: Rage, Smite, Lay on Hands, recoveries, Wild Shape, Homunculus, Turn Undead, monk / ki kit, Second Wind, Action Surge, Rally, Inspiration, Steady Aim, Mastermind Help, Bladesong, Astral Self, Wholeness — plus Lorehold.

**Almost no subclass features appear there.**

## Cross-cutting blockers

Why subclasses stay incomplete:

- **Choice ≠ effect** — selecting an infusion / style / invocation / maneuver often only records the pick
- **Inconsistent combat hooks** — weapon vs spell vs reaction / save paths don’t share one event model
- **Resource model too coarse** — can’t express partial restore, per-option uses, or item bindings cleanly
- **Companions / forms** — Wild Shape + Homunculus exist; Steel Defender / Beast Master / Find Familiar–class companions are still thin

## Spells: coverage gaps

Against `.spell-combat-inventory.json` (**238** combat-relevant targets) vs `dist/spell-library` (**180** builtins):

- **~127 inventory spells covered (~53%)**
- **~111 missing**; ~72 of those are still combat-relevant (not pure utility)
- Builtins skew low-level: strong through L1–L5; **only 1 L6 rule** — L6+ combat is essentially empty

### Hard deferred cases (`SPELL_ENGINE.md`)

Richer summons (Familiar / Steed / Conjure \*), Heat Metal / Phantasmal Force loops, Green-Flame / Booming Blade extras, Ice Knife splash, Chaos Bolt bounce, Feather Fall (`falling` reaction unwired), clustering UI for Hold / Charm Person, Sacred Flame cover, several smite on-hit riders (Searing / Thunderous / Wrathful still missing as builtins).

### Notable missing combat spells by band

- **L0–2** — Guidance, Resistance, True Strike, Color Spray, Compelled Duel, ranger / paladin strike package (Ensnaring Strike, Hail of Thorns, Searing / Thunderous / Wrathful Smite), Heat Metal, Enlarge / Reduce, Flame Blade, Lesser Restoration
- **L3–5** — Call Lightning, Revivify, Polymorph, Guardian of Faith, Bigby’s Hand, Wall of Force / Stone, Greater Restoration
- **L6** — Chain Lightning, Disintegrate, Heal, Sunbeam, Globe of Invulnerability, and most other L6 combat staples

## Practical priority order

Matches the audit’s own plan:

1. Finish shared primitives (resources, roll windows, auras, companions)
2. Close first-playable class set regressions + choice families (styles, metamagic, maneuvers, invocations)
3. One subclass “vertical” per class rather than more selectors
4. Spell Phase 2: remaining L0–5 combat inventory, then L6 combat staples; leave pure utility for later

## Related docs

- [CLASS_FEATURE_IMPLEMENTATION_AUDIT.md](CLASS_FEATURE_IMPLEMENTATION_AUDIT.md) — full class inventory with Engine / Partial / Review tags
- [SPELL_ENGINE.md](SPELL_ENGINE.md) — spell rule schema, exemplars, and deferred hard cases
- [.spell-combat-inventory.json](.spell-combat-inventory.json) — combat spell inventory target list
- [dist/spell-library/](dist/spell-library/) — built-in data rules
- [dist/class-abilities.mjs](dist/class-abilities.mjs) / [dist/class-actions.mjs](dist/class-actions.mjs) — hotbar-wired class actions
