# Spell engine v2

Wayfarer casts combat spells from **data rules**, not hand-written JS, whenever a rule exists. This document is the source of truth for authoring built-ins (Phase 2) and for the spell editor UI (Phase 3).

## Lookup order

1. User override in the room (`battle.spellRules`) or localStorage (`wayfarer-spell-rules-v1`) — only if `enabled` and valid.
2. Built-in library (`dist/spell-library/`, keyed by `phb|spell name`).
3. Legacy Wall of Fire starter (migration path).

Built-ins are **never** copied into rooms or localStorage (size + the 200-rule cap). User overrides always win while enabled; a disabled override falls through to the built-in.

Entry points: `customSpellRule` / `customSpellEffect` in `dist/spell-rule-store.mjs`, `supportedSpell` / `castSpell` in `dist/combat.mjs`.

## Files

| File | Role |
|------|------|
| `dist/spell-rule-schema.mjs` | Validation (`ruleProblems`), v1→v2 `migrateRule`, `starterRule` |
| `dist/spell-library/builders.mjs` | Helpers: `spell`, `dmg`, `damage`, `healing`, `status`, `condition`, … |
| `dist/spell-library/exemplars.mjs` | One exemplar per primitive (copy these) |
| `dist/spell-library/migrated.mjs` | Former natives expressed as data (Fire Bolt, Magic Missile, …) |
| `dist/spell-library/batch-*.mjs` | Phase 2 batches (PHB/TCE by level, plus `batch-xge.mjs`) |
| `dist/spell-library/index.mjs` | Merges batches into `builtinRules` |
| `dist/conditions.mjs` | Condition table + status model (`modsOf`) |
| `dist/custom-spells.mjs` | Data-driven cast / zones / spheres |
| `dist/reactions.mjs` | Armed reaction spells (Shield, Absorb Elements, Hellish Rebuke) |
| `dist/summons.mjs` | Summoned creatures, familiar forms and recall, Bestial Spirit slot scaling |
| `dist/forced-movement.mjs` | Push / pull |
| `dist/spell-shapes.mjs` / `spell-scaling.mjs` | Geometry + upcast math |
| `scripts/spell-test-kit.mjs` | Headless cast helpers |
| `scripts/test-spell-engine.mjs` | Regression for every exemplar |

## Writing a built-in spell

1. Pick the closest exemplar in `exemplars.mjs`.
2. Add a rule to the right batch file (`batch-cantrips.mjs`, `batch-level1.mjs`, …) using `spell(...)` from `builders.mjs`.
3. `reference` is always `phb|<ruleKey(name)>` (lowercase, no apostrophes). TCE spells use `tce|…`; XGE spells use `xge|…`.
4. Run `node scripts/test-spell-engine.mjs` and add a short case with `setup('phb|your spell')` from `spell-test-kit.mjs`.
5. Do **not** put functions, classes, or closures on the rule or on battle state — rooms JSON-sync through the worker.

### Minimal example

```js
import {spell, dmg, damage} from './builders.mjs';

export const batch = [
  spell('Chromatic Orb', 1, {
    range: 90, attack: 'ranged',
    effects: [damage(dmg('3d8', 'fire', {upcast: '1d8'}))],
  }),
];
```

## Rule fields (v2)

Top-level keys (unknown keys fail validation):

`version` (must be `2`), `name`, `reference`, `source`, `edition` (`2014`/`2024`), `level` (0–9), `enabled`, `timing` (`action`/`bonus`/`reaction`), `reactionTrigger`, `reactionDamageTypes`, `range`, `sight`, `hearing`, `shape`, `radius`, `side`, `length`, `width`, `origin`, `targets`, `attack` (`''`/`ranged`/`melee`), `concentration`, `duration` (seconds), `scale`, `persistent`, `endNextTurn`, `difficult`, `blocksVision`, `blocksRanged`, `blocksMovement`, `nearby`, `move`, `transfer`, `ignoresCover`, `sustain`, `spellBarrier`, `blocksSpellPath`, `effects`, `visual`, `importNotes`, `nativeKey`, `notes`.

### Shapes

| Shape | Targeting UI | Notes |
|-------|--------------|-------|
| `creature` | Pick creature(s) | Use `targets` for multi-target / beams / darts |
| `self` | No pick | Buffs / reactions on the caster |
| `point` | Empty square | Teleport destination, summons |
| `circle` | Point + radius | Fireball, Moonbeam |
| `cube` | Point or caster origin | Thunderwave (`origin:'caster'`), Faerie Fire |
| `cone` | Direction from caster | Burning Hands (`length`) |
| `line` | Direction | Lightning Bolt (`length`, `width`) |
| `wall` | Two points | Wall of Fire (legacy `line` migrates here) |
| `ring` | Point + radius | Ring walls |
| `aura` | Follows caster | Spirit Guardians (`persistent` required) |
| `movable` | Place + bonus move | Flaming Sphere (`persistent`, `move`) |

### Targets (creature shape)

```js
targets: {base: 3, perSlot: 1, perTier: 0, repeat: true, sharedRoll: false, side: 'enemy', types: ['humanoid'], exclude: [], maxHp: null, self: false}
```

- `repeat: true` → Scorching Ray / Eldritch Blast (one attack or dart per count, may split).
- `sharedRoll: true` → Magic Missile (one roll, applied N times).
- `perTier` → cantrip beam growth at levels 5 / 11 / 17.
- `side` accepts `any`, `ally`, `enemy`, or `other`.
- `cluster` limits the distance between every pair of targets. `chain` measures secondary targets from the primary target, as in Chain Lightning.
- `transfer: true` on the rule → Hex / Hunter's Mark can move to a new target for a bonus action with no slot when the mark drops.

### Effect blocks

Kinds include `damage`, `healing`, `effect`, `teleport`, `summon`, `dispel`, `sleep`, `revive`, and `special` (`polymorph`, `wish`, `time-stop`, `antimagic`; code in `greater-spells.mjs`).

Triggers: `cast`, `enter`, `start`, `end`, `ram`, `step` (per 5 ft of movement through a zone).

Common fields: `save`, `onSave` (`half`/`none`), `condition`, `repeatSave` (`start`/`end`/`damaged`), `escape: {ability}`, `status`, `push: {mode:'away'|'toward', distance, maxSize}`, `tempHp`, `excludeTypes`, `affects` (`all`/`enemies`/`allies`/`others`), `to` (`targets`/`self`/`source`).

Newer block fields: `cure: ['Poisoned', …]` (on `effect`/`healing` blocks) removes those conditions from each target; `teleport.leap: true` marks a bounded leap (logged as "leaps", emits a `kind:'move'` event, no opportunity attacks, and a leap of 10+ ft counts as movement for Vernal Bloom's Spring's Momentum).

The `splash` block measures its radius from the attack target. Set `single` for a second creature selected in the form, `includePrimary` to include the impact target, and `always` to resolve the burst after a miss. Chaos Bolt uses `chaos: true` on a ranged damage block starting with 2d8. The match selects a damage type from the two d8s, and doubles can chain to a creature that this cast has not hit.

`cureChoice` ends one selected condition. Pair it with `cureDustCp` to consume diamond dust. A `revive` block defines `within` in game seconds and `materialCp` in copper, plus optional `fullHp` and `penalty` (Raise Dead’s −4, one less per long rest). Shared rooms validate each resurrection spell (`revivalSpells` in `worker/session.mjs`) against the caster’s saved seat, preparation, range, expended slot, and consumed inventory. `disintegrate` marks a creature destroyed if the damage reduces it to 0 HP.

Persistent zones may set `difficult: true` plus `difficultFor: 'enemies'` (the caster's side walks through freely), and a status with `zone: true` (persistent rule, on-cast effect) follows creatures in and out of the area (`syncZoneStatuses`), lasting only while they stand in it.

Use `ignoresCover: true` for Sacred Flame’s Dexterity save. A solid zone with `blocksSpellPath: true` intercepts lines of effect. A fixed aura with `spellBarrier` protects creatures inside the footprint from outside spells through the listed base spell level, increased by higher slots.

### Sustained spells

The `sustain` mode stores the active spell’s slot, original target, and other casting information in concentration. Heat Metal pulses with a bonus action against the original equipment. Call Lightning, Flame Blade, and Sunbeam add aimed actions to the spell hotbar. Phantasmal Force uses a stationary illusion centered where the creature is targeted. A damaging illusion triggers on the caster’s turns when the target is close, and Investigation can end the effect.

### Item powers (Vernal Bloom, Hestia's Fury)

Items grant level-0 `HB` spells with `castUsage: {maximum, rest, resource, itemOnly, itemPower: true}`. `itemOnly` ties the cast to the item (`castSpell` `itemOwner`), `itemPower` skips the one-leveled-spell-per-turn rule (only the bonus action itself is checked), and `resource` points at the pool in `actor.resources`. Item riders that are not castable (Vernal Bloom's Spring's Momentum and Verdant Shot) are listed as disabled built-ins in `spell-library/batch-items.mjs` so their clips resolve and appear in the Spell FX gallery. See `dist/vernalbloom.mjs` (hydration) and `dist/vernalbloom-combat.mjs` (hit riders); pools with `rest: 'dawn'` regain 1d3 on a long rest.

### Extra fields

`castSeconds` marks a spell too long to cast in combat and advances game time by that much. A damage component’s `fullHpDie` swaps in a smaller die against an unhurt target (Toll the Dead). `teleport: {who: 'target'}` on a point spell moves another creature: the first square picks it, the second is the destination (Vortex Warp). The statuses `goading` and `seeInvisible` cover Compelled Duel and See Invisibility.

### Status model

Anything that changes numbers for a while is an entry in `actor.conditions` with optional `mods` / `rollModifiers`. Table conditions (`Restrained`, `Hasted`, …) live in `dist/conditions.mjs` `conditionTable`. Spell statuses (Bless, Mage Armor, Shield, Hex) use the same list.

Useful `status` fields: `acBonus`, `acBase: {base, dex}`, `speedBonus`, `speedMultiplier`, `attack`/`attackedBy`/`check` (`adv`/`dis`), `save` / `saveBonus`, `rollModifiers`, `resist`/`immune`/`vulnerable` (damage types; `'triggering'` for Absorb Elements), `blockMagicMissile` (2014 Shield), `riders` (extra damage on your hits), `markRiders` (extra damage when you hit this marked creature), `until` (`casterStart`/`casterEnd`/`targetStart`/`targetEnd`), `ends: {onAttacked, onAttack, onDamaged, onCheck, onSave}`. An entry with `tableCondition` uses the condition table’s standard effects. `moveDamage` triggers once on voluntary movement. The `strike` modes are `searing`, `thunderous`, `wrathful`, `ensnaring`, and `hail`, with each waiting for an eligible weapon hit.

`reactionTrigger` may be a single value or an array (Shield uses `['hit','magicMissile']`).

### Reactions

Arm with `armReaction(actor, 'phb|shield')`, or toggle reaction spells from the hotbar Passives tab / class controls. Triggers:

| Trigger | When | Exemplar |
|---------|------|----------|
| `hit` | Attack roll would hit (before damage) | Shield |
| `damage` | About to take damage | Absorb Elements |
| `damaged` | After taking damage | Hellish Rebuke |
| `falling` | Just before the falling damage is resolved | Feather Fall, armed by a nearby ally or the falling creature |
| `spellCast` | Another creature casts | Counterspell |
| `magicMissile` | Targeted by Magic Missile | Shield (also `hit`) |

## Primitive → exemplar table

| Primitive | Exemplar |
|-----------|----------|
| Multi-target buff / debuff + concentration | Bless, Bane |
| AC bonus / AC base | Shield of Faith, Mage Armor |
| Haste / Slow statuses | Haste, Slow |
| Reaction AC | Shield |
| Reaction resistance + rider | Absorb Elements |
| Reaction damage to attacker | Hellish Rebuke |
| Cube from caster + push | Thunderwave |
| Line | Lightning Bolt |
| Cube status (adv against) | Faerie Fire |
| Multi-attack rays | Scorching Ray |
| Next-attack advantage rider | Guiding Bolt |
| Mark + transfer | Hex, Hunter's Mark |
| Summon | Spiritual Weapon |
| Zone step damage | Spike Growth |
| Zone enter / start | Moonbeam |
| Aura following caster | Spirit Guardians |
| Restrained + escape | Web |
| Dispel | Dispel Magic |
| HP-pool sleep | Sleep (`kind:'sleep'`, `sleepPool`) |
| Forced flee on failed save | Dissonant Whispers (`flee:true`) |
| Temp HP + retaliation | False Life, Armor of Agathys (`tempHp`, `retaliation`) |
| Max-HP bump | Aid (`maxHpBonus` + `maxHpBonusPerSlot`) |
| Vision zones | Fog Cloud, Darkness (`blocksVision`, `zoneName`) |
| Ranged deflection | Wind Wall (`blocksRanged`) |
| Solid walls | Wall of Ice (`blocksMovement` + `blocksRanged` + `blocksVision`) |
| Wall beam follow-up | Wall of Light (`trigger:'beam'` + hotbar Beam action) |
| Concentration tether | Witch Bolt (`tether`) |
| Delayed / lingering damage | Melf's Acid Arrow (`pendingDamage`) |
| Heal from damage dealt | Vampiric Touch (`healFraction`) |
| Counterspell | Counterspell (`reactionTrigger:'spellCast'`; failed checks still spend the slot/reaction) |
| Mirror Image | Mirror Image (`images` on status) |
| Weapon cantrips | Booming Blade / Green-Flame Blade (`weaponAttack`) |
| Grant exhalation | Dragon's Breath (`exhale` on status) |
| Teleport (bonus) | Misty Step |
| Migrated cantrips / heals | Fire Bolt, Eldritch Blast, Magic Missile, Cure Wounds, Healing Word, Burning Hands, … |

## Test kit

```js
import {setup, fixed, natural, sequence, nextRound, passUntil, hasStatus, map} from './spell-test-kit.mjs';

const s = setup('phb|bless', {allies: [{}]});
s.cast(s.byId.ally);
assert(hasStatus(s.byId.ally, 'Bless'));
```

- Dice: `fixed(.45)` → dN shows about the middle face (d6→3, d8→4, d10→5). Prefer exact expected totals over “≥”.
- Place allies within range (touch spells need `x`/`y` within 5 ft of the caster at `2,10`).
- `setup` starts initiative by default; `kit.fresh()` clears action / bonus / reaction for the next cast.

## Levels 6–9

`batch-level5-9.mjs` holds the combat spells. These fields exist for them:

| Field | Meaning |
|-------|---------|
| `points: {count, adjacent}` | Several instant circles or cubes (Meteor Swarm, Fire Storm). Casting takes `options.points`; a creature is hit once. |
| `squared` | A ring that is the border of a box (Forcecage). |
| `targetHp` / `targetHpAbove` | The block applies only within that band of current hit points (power words, Divine Word). |
| `slay`, `fullHeal`, `healPool` | Kill outright, restore all hit points, or share one healing total. |
| `noInitialSave`, `tally`, `banishOnFail` | Repeated saves without a first one, three-strikes saves, and a second save that banishes. |
| `minHp`, `drainMaxHp` | Harm’s floor and maximum hit point loss. |
| `prismatic` | A random ray per creature. |
| Status `regen`, `noSpells`, `minSwings`, `banished`, `conditionImmune`, `maxHpBonusRoll`, `escape` | See `conditions.mjs`. `escape.urgent` makes monsters spend their action getting free. |

Warlocks of 11th level and higher cast one 6th–9th level spell of each rank per long rest (`arcanum:<rank>` pools).

Not automated:

- **Left to the table:** Shapechange and True Polymorph, Gate and other planar travel, Simulacrum, Prismatic Wall, Earthquake, and the higher-level summons.
- **Polymorph** offers the Monster Manual beasts Wild Shape uses. **Wish** duplicates a built-in spell of 8th level or lower (cast it next, at no cost), restores the party, grants a resistance, or creates 25,000 gp; anything else is the table’s call, and the Strength drop from Wish stress is not applied. **Time Stop** ends once the caster changes another creature. **Antimagic Field** blocks spells and potions, suppresses spell conditions and magic weapon bonuses, but does not dismiss summons or suppress Polymorph.
- **Delayed Blast Fireball** detonates at once, **Incendiary Cloud** does not drift, and **Finger of Death** raises no zombie.
- **Forcecage** has no teleport save, **Divine Word** banishes nothing, **Holy Aura** has no blinding flash, and **Tenser’s Transformation** gives no save proficiencies.
- Costly material components for these spells are not charged.

## Utility spells and simplified combat spells

`utility-spells.mjs` holds what these change outside their effect blocks: Mage Hand’s 30 ft reach (doors, chests, levers and loot, not bodies), Comprehend Languages (foes with their own tongue can plead and surrender), Disguise Self, Enlarge/Reduce, the Floating Disk that follows its caster, and Illusory Armor. A choice made while casting uses a `special` block (`disguise`, `resize`, `stabilize` in `greater-spells.mjs`). `batch-combat.mjs` adds further combat spells; a rule’s `notes` says where it is simpler than the book.

Illusions (Minor Illusion, Major Image) block sight for everyone; no Investigation check sees through them. Minor Illusion’s sounds are left to the table.

## Spells worked turn after turn

`held-spells.mjs` holds the casting and later uses of Levitate, Telekinesis, Eyebite, Grasping Vine, Compulsion, Aura of Vitality and Dispel Evil and Good. A held spell names a `sustain` mode; `spell-sustain.mjs` says whether it takes an action or a bonus action, what it aims at (`creature`, `point` or `any`) and the prompt. `heldActions` checks the aim before anything is spent.

New rule fields: status `repeatSave` (a save at the end of each turn) with `endsSpell`, zone `charges`/`chargesPerSlot` (Cordon of Arrows), and `barsLiving` (Antilife Shell). `actor.lifted` remembers where a levitated creature came from; `syncStatusHp` puts it back when the condition goes.

Where these are simpler than the book: Levitate cannot raise or lower after casting; Telekinesis moves creatures only; Compulsion marches everyone at once on the caster’s bonus action; Antilife Shell stops movement but not attacks across it.

## Guessing a square

Any rule with `attack` and `shape:'creature'` (and Flame Blade’s later swings) can be loosed at a square: `options.guessedSquare`. Whoever stands there is the target, at disadvantage if unseen and unnamed in the log. An empty square is a miss that still costs the action and slot, though a shard that bursts either way (Ice Knife) bursts there.

## Still deferred

Find Familiar covers animal forms, independent turns, Help, dismissal and recall, and touch delivery. Its normal cast advances an hour and consumes one set of familiar components. Summon Beast offers Air, Land, and Water forms and acts immediately after its summoner. A few follow-ups still need distinct engine behavior.

| Spell or feature | Work remaining |
|------------------|----------------|
| Find Familiar | Ritual casting and seeing through the familiar’s senses |
| Find Steed and Conjure spells | Mounted combat and group summon management |
| Phantasmal Force | Free-form physical interactions with imagined terrain or objects |
| Heat Metal | Creatures picking up and reheating a previously dropped item |
| Call Lightning | Full cloud clearance and separate cloud height above complex terrain |
| True Strike and Compelled Duel | Next-turn attack advantage; the duel’s 30-foot leash and early-end triggers |
| Enlarge/Reduce | Footprint changes (the token is drawn larger or smaller; its space is not) |
| Wall of Stone and Bigby’s Hand | Destructible wall panels and hand-specific actions |
| Guardian of Faith | Stationary creature with a shared damage limit |
| Disintegrate | Targeting objects and creations of magical force |
| Invisibility | Audit breaking the effect on attack or spellcasting |
| Thunder Step | Resolve the blast at the departure point |
| Melf’s Minute Meteors | Track and launch the individual meteors |

Native definitions remain as a fallback for Foundry imports that set `nativeKey`. Casting prefers built-in data when present.

## Phase 2 checklist (spell batches)

1. Read this doc + copy an exemplar; do not invent new schema fields without updating `ruleProblems` and this file.
2. Prefer PHB + TCE + XGE 2014 combat spells levels 0–5 (inventory hint: `wayfarer/.spell-combat-inventory.json`). Skip pure utility (Alarm, Identify, Message, Control Flames, …) unless trivial. XGE combat entries live in `batch-xge.mjs`.
3. One batch file ownership: cantrips / L1 / L2–3 / L4–6 — no overlapping references.
4. Every new rule must pass `ruleProblems(rule) === []` and have at least one kit assertion.
5. Animations: matched by name via `dist/spell-animation-library.mjs`; no need to set `visual` unless overriding.
6. Leave editor UI to Phase 3; do not redesign `spell-rule-editor.mjs` here.

## Phase 3 notes (editor)

The current editor still speaks a mix of v1 field names (`shape:'target'`, boolean `attack`). It must be rebuilt against v2 shapes, status blocks, reactions, and the built-in library browser (`builtinList()`). Keep draft/save/publish/test encounter flows.
