# Wayfarer class feature audit · 2014 rules

Reviewed December 2, 2026 against the local Wayfarer build and 5etools v2.41.2. The scope is the 2014 rules family, including published supplements such as Xanathar’s and Tasha’s. The Artificer rules come from Tasha’s Cauldron of Everything.

**Class features are only partially automated.** Wayfarer reads level tables, subclass choices, spell grants, and rules text. A feature appearing on a sheet, a resource appearing on the hotbar, and a feature resolving on the board are three separate checks. This audit covers 13 classes, 296 base feature references, 124 subclass records, 552 subclass feature references, and 171 optional-feature records available under Wayfarer’s 2014 catalog filter. [Catalog inventory](#catalog-inventory) · [Shipped character data](dist/character-rules.json) · [Local 5etools class records](../5etools-v2.41.2/data/class/) · [2014 Basic Rules](https://www.dndbeyond.com/sources/dnd/basic-rules-2014)

## The features you asked about

| Feature | What Wayfarer does today | What to build |
|---|---|---|
| **Artificer · Homunculus Servant** | The artificer can learn the infusion, then bind a qualifying 100 gp gem at the end of a long rest. The servant scales from Artificer level, Intelligence, and proficiency, takes its own initiative slot, Dodges by default, accepts bonus-action orders, delivers supported touch spells with Channel Magic, and leaves a lootable heart on death. | Integrate the active binding with a shared limit across other infusions. Add explicit reposition commands, more legal actions, and an infusion replacement workflow. |
| **Bard · Bardic Inspiration** | Bards can grant a die in combat or exploration to a party member within 60 feet who can hear. The recipient can choose after seeing the d20 on skill checks, player-initiated weapon and spell attacks, death saves, and saves triggered during automated enemy turns, and saves prompted by another player’s supported spell, weapon or class action. Search, Investigate, wolf taming, and the tavern’s repair and inquiry checks also offer the die. Shared rooms preserve combat offers through reconnect and proceed without spending the die after 20 seconds. Players can also arm the die for the next supported roll. Font of Inspiration refreshes the pool on short rests. | Extend offers to additional scripted paths such as movement-triggered hazards. Complete Cutting Words triggers and subclass uses. |
| **Barbarian · Rage** | **Works.** Rage is a bonus action with the source’s string counts and structured damage bonus, a one-minute duration, hostile-attack/damage upkeep, physical resistance, Strength check and save advantage, and the Strength melee damage bonus. It drops concentration, blocks spellcasting, respects heavy armor, and ends on unconsciousness or a rest. Persistent Rage, Relentless Rage, Brutal Critical and the unlimited-use tier are wired. Reckless Attack grants this turn’s Strength melee advantage and exposes the barbarian until their next turn. | Keep regression coverage for each tier and subclass rider. Add Instinctive Pounce and Primal Champion. |
| **Warlock · Pact Magic on a short rest** | **Works.** The short rest refills Pact slots and preserves spent ordinary slots in the tested Warlock/Wizard multiclass. Pact rank and slot count are separate. A test also confirms that reopening an older pure-Warlock save preserves spent slots. Four Eldritch Invocations now resolve on Eldritch Blast: Agonizing Blast, Repelling Blast, Grasp of Hadar and Lance of Lethargy; Devil’s Sight ignores magical darkness. | Keep regression coverage for Pact-only and multiclass casting and rests. Add separate Mystic Arcanum choices and uses, Eldritch Master, the remaining invocation effects, and the actual mechanics for selected pacts. |
| **Druid · Wild Shape** | The hotbar offers 92 Monster Manual forms with CR and movement gates, separate form HP, damage overflow, short-rest recovery, and Moon bonus-action and elemental forms. The actor keeps its ID and ownership in saved rooms. Land’s Natural Recovery uses the same slot picker as Arcane Recovery. | The chooser relies on the player to select a beast they have seen. Equipment merges by default. All 14 included forms with a listed Multiattack enforce their attack sequence. Add remaining beast-specific effects, other equipment dispositions, supplemental sources, and alternate uses such as Wild Companion. Exercise forced reversion in elevated and crowded scenes. |

[Local optional-feature records](../5etools-v2.41.2/data/optionalfeatures.json) · [Class actions](dist/class-actions.mjs) · [Resource and progression extraction](dist/class-features.mjs) · [Roll and damage rules](dist/combat.mjs)

## Cross-class blockers

| Blocker | Evidence in this audit | Implementation |
|---|---|---|
| **Structured source data** | Rage counts are strings and Rage Damage is a bonus object. Generic resource detection and literal inventory-name checks miss rules that use structured values. | Normalize typed numbers, dice, modifiers, limits, and prerequisites when building or loading the catalog. Use dedicated recharge rules for each resource. Cover spreadsheet imports and saved characters with fixtures. |
| **Choice recording versus effect application** | Subclass and optional-feature selectors can record choices, and some choices grant spells or proficiencies. Choice selection alone does not apply an infusion, fighting style, invocation, or maneuver. Homunculus still needs a qualifying inventory-item binding at creation time. | Separate learning a feature from using it. Record typed loadouts with stable IDs and parameters such as item, form, cantrip, or weapon. Validate build prerequisites when selecting and validate materials, targets, and amounts when executing. Show implementation status from the registry on the sheet and hotbar. |
| **Combat hooks are inconsistent across entry points** | Feature checks live across weapon, spell, fall, skill, and rest paths. For example, Uncanny Dodge is automatic in a weapon path and Evasion has path-specific handling. Attack and spell hotbars use separate selection and confirmation paths. | Centralize typed events for declared attack, rolled d20, hit, save result, damage, movement, spell declaration, turn start/end, and rest. Cover weapon and spell paths with the same timing contracts. Add opt-in reaction policies to the existing passives UI. |
| **Resource and equipment state** | Generic `short` or `long` pools cannot express partial restoration, independent per-option uses, mixed counters, unlimited uses, slot exchanges, or bound items. | Define source-specific resource rules for max uses, reset triggers, restore amount, once-per-turn counters, and conversions. Store item bindings by inventory instance with a derived effect and clear or migrate links when an item leaves inventory. Treat attunement, charged items, and rest application as real state. |
| **Companion and transformation ownership** | Generic spell summons already create actors and join initiative. Companion-specific command budgets, persistent ownership, and Wild Shape form state need their own logic. | Build on the actor/summon model with an owner-bound companion record, a distinct initiative policy, a permitted-action list, and a default behavior. Store transformation overlays on the same actor. Make all lifecycle changes survive save, reconnect, death, reset, and room/map transitions. |
| **Scope of authored play** | Some features grant languages, contacts, exploration information, divination, or narrative authority. A DM-less room needs a way to resolve or record such effects. | Connect capabilities to authored Story and interaction checks. Add bounded information responses for senses and divination, and a visible manual resolution for effects that depend on content the encounter does not specify. |

[Feature gate and combat hooks](dist/combat.mjs) · [Prerequisite parser](dist/class-choice-rules.mjs) · [Sheet labels](dist/class-feature-view.mjs) · [Spell grants](dist/class-spell-choices.mjs) · [Rest implementation](dist/class-actions.mjs) · [Generic summons](dist/summons.mjs) · [Room state](dist/room-state.mjs)

## Class-by-class work

The current coverage column lists paths found in code or exercised in a test. Spellcasting coverage means a class can obtain and spend slots for spells with supported effects. Check each spell’s resolver separately.

| Class | Verified or identified today | Missing or partial and how to close it |
|---|---|---|
| **Artificer** | Infusion and subclass selectors, prepared spell progression, subclass spell grants, ordinary slot use, and Battle Smith’s Extra Attack data. | The Homunculus has its own active binding. Build the shared active limit and replacement flow, then Enhanced Defense, Enhanced Weapon, Repeating Shot, and Mind Sharpener. Add Replicate Magic Item, attunement, Magical Tinkering, Tool Expertise, Flash of Genius, Spell-Storing Item and Soul of Artifice. Add Steel Defender commands and Deflect Attack, Eldritch Cannon variants and activation, Alchemist elixirs and riders, and Armorer equipment models. |
| **Barbarian** | Extra Attack, Rage and Reckless Attack, Unarmored Defense, Fast Movement, Danger Sense, Feral Instinct, Brutal Critical, Relentless Rage, Persistent Rage, Indomitable Might, and the unlimited Rage tier. | Add Instinctive Pounce and Primal Champion. Use the Rage activation, damage, upkeep, and exit hooks for Totem Warrior, Berserker, Zealot, Ancestral Guardian, Beast, Storm Herald, Wild Magic, and Giant. |
| **Bard** | Inspiration grants, after-roll prompts, consumption and recovery, Jack of All Trades on untrained sheet skills, Lore’s Cutting Words path, Song of Rest, Superior Inspiration, and Magical Secrets selectors. | Extend the remaining scripted check and save paths. Add Countercharm and Magical Inspiration. Test all Magical Secrets choice tiers. Implement Valor Combat Inspiration, Swords Flourishes, Glamour movement and temporary HP, Whispers abilities, Creation items and companion, Eloquence, and Spirits tales. |
| **Cleric** | Prepared spell and domain spell data, supported Cleric spells, Channel Divinity: Turn Undead, and Destroy Undead by CR. | Add domain Channel Divinity options, Divine Intervention, Harness Divine Power, and the optional Blessed Strikes rider. Start subclass coverage with Life’s healing modifiers and Preserve Life. Reuse aura, reaction, and mark mechanics for Light, War, Grave, Peace, Twilight, Tempest, Trickery, and other domains. |
| **Druid** | Spell progression and circle grants, the Monster Manual Wild Shape picker, core form lifecycle, Moon form limits and healing, elemental forms, and Natural Recovery. | Add creature-specific Wild Shape actions and Wild Companion, then Stars’ forms, Spores’ alternate use, Wildfire’s spirit, Dreams’ healing, and Shepherd’s summons. Verify Druidic, Beast Spells, and Archdruid. |
| **Fighter** | Second Wind, Action Surge, all base Extra Attack tiers, Battle Master’s Precision, Trip, Pushing, Menacing and Goading Attacks, Rally, Parry, Riposte, and Brace, and five fighting styles (Archery, Defense, Dueling, Great Weapon Fighting, Thrown Weapon Fighting). | Verify timing and rest recovery, and add Indomitable after a failed save. Finish Protection, Interception, Blind Fighting, Superior Technique, Unarmed Fighting and Two-Weapon Fighting, then the remaining Battle Master maneuvers, followed by Champion’s critical range, Eldritch Knight’s weapon bond and War Magic, Echo Knight’s duplicate, Arcane Archer shots, Rune Knight’s runes, Cavalier marks, Psi Warrior dice and recovery, and other archetypes. |
| **Monk** | Ki, Martial Arts and unarmored math, Flurry, Patient Defense, Step of the Wind actions, Stunning Strike, Deflect Missiles, several Tasha’s options, Astral Arms, Visage, Body, Deflect Energy, Empowered Arms and Awakening. Open Hand Technique and Wholeness of Body also resolve in play. | Step of the Wind doubles jump reach for its turn. Audit Evasion across damage paths, conditional AC and speed, Deflect timing, Astral arms/visage interactions, and later features such as Diamond Soul, Empty Body, and Perfect Self. Prioritize Mercy healing and harm, Shadow Step, and Open Hand’s higher-level features. |
| **Paladin** | Spellcasting, prepared spells, oath grants, Extra Attack, Lay on Hands healing at 0 HP and one-affliction cures, Divine Health, Aura of Protection, Divine Smite (critical, undead/fiend and Pact slot rules), Improved Divine Smite, and the resolved fighting styles. | Add Divine Sense, Channel Divinity, Find Steed, Aura of Courage, Cleansing Touch, and oath auras and capstones. Verify auras as tokens move or reconnect. |
| **Ranger** | Spell progression and subclass grants, Extra Attack, supported Hunter’s Mark, Hunter’s Colossus Slayer, the resolved fighting styles, and some recorded choices. | Implement Favored Enemy, Favored Foe, Natural Explorer, Deft Explorer, Primeval and Primal Awareness, Land’s Stride, Hide in Plain Sight, Nature’s Veil, Vanish, Feral Senses and Foe Slayer. Build Beast Master and Drakewarden companions. Then add Hunter’s selectable riders and defenses, Gloom Stalker’s opener and sight, Swarmkeeper’s displacement, Fey Wanderer’s damage and charm, and remaining archetypes. Use authored prompts for travel and scouting. |
| **Rogue** | Sneak Attack with qualifying weapon and ally or advantage checks, Cunning Action, optional Steady Aim, Reliable Talent on supported checks, Mastermind Help, Swashbuckler’s Rakish Audacity, and parts of Evasion and Uncanny Dodge. | Test the once-per-turn marker across opportunity attacks and shared turns, advantage cancellation, and the existing party-aware adjacency check. Extend Uncanny Dodge and Evasion to every eligible path. Add Blindsense, Slippery Mind, Elusive and Stroke of Luck. Add Thief item timing, Assassin openings, Swashbuckler’s remaining features, Soulknife, Phantom, and Arcane Trickster’s Mage Hand control. |
| **Sorcerer** | A Sorcery Points counter, Metamagic choices, Font of Magic slot and point conversions, Sorcerous Restoration after short rests, all ten 2014-family Metamagic options, origin spell grants, and ordinary spellcasting. | Expand Twinned Spell’s verified spell list and cover unusual spells with multiple damage or save stages. Extend Subtle Spell’s perceptibility handling to additional scripted reactions. Add Magical Guidance, Wild Magic, Draconic riders, Shadow Hound, Divine Soul hooks, Aberrant Mind conversions and Clockwork choices. |
| **Warlock** | Pact Magic ranks and slot separation, short-rest recovery, patron-expanded spell choices, invocation selection and some spell grants. Devil’s Sight ignores magical darkness out to 120 feet, and Eldritch Blast resolves Agonizing Blast, Repelling Blast, Grasp of Hadar and Lance of Lethargy. | Add separate Arcanum choices and uses, Eldritch Master, and the remaining invocation effects such as at-will spells and resistances. Implement Blade weapon binding and attack tiers, Chain familiars, Tome rituals and Talisman conditional rolls. Add patron effects including Fiend temporary HP, Hexblade’s Curse, Archfey control, Genie vessel, and Fathomless tentacle. |
| **Wizard** | Spellbook and preparation data, subclass spell grants, ordinary casting, Arcane Recovery with an eligible slot picker and daily allowance, Bladesong’s AC and movement, Song of Victory, and a toggle for Song of Defense. Song of Defense spends the smallest available slot that can absorb the damage, or the highest remaining slot if none can absorb it. | Add spellbook copying and ritual access, Spell Mastery and Signature Spells. Complete Bladesong’s remaining end conditions and Bladesinger’s cantrip substitution. Then implement Portent, Arcane Ward, Sculpt Spells, War Magic reactions, and the source-specific mechanics for the other schools and traditions. |

## Implementation order

1. **Make the character model reliable.** Decode numeric, dice, and bonus tables. Give each class and subclass feature a source-qualified ID and an implementation status. Keep old workbook scores and explicit choices. Populate capabilities independently of base-sheet display text. Add expected values at levels 1, 2, 3, 5, 9, 11, 17 and 20 to catch mismatched progression and unlocks. Give the sheet a status for each feature using the same registry as the hotbar.
2. **Add reusable rules primitives.** Implement typed resource recovery, scoped modifiers, roll offers, attack riders, on-hit spend, and spatial auras. Use explicit roll windows such as after-die, before-result, on-failure, on-hit, and before-damage. A player can arm, always use, decline, or be prompted for a feature when applicable. Show one combined outcome and preserve the existing damage reveal timing.
3. **Ship a first playable set.** Rage and Reckless Attack, Bardic Inspiration fixes, reinforced Pact Magic coverage, Lay on Hands, Divine Smite, Arcane Recovery, Channel Divinity and Font of Magic. Add the companion and transformation models in parallel conceptually, with Wild Shape and Homunculus/Steel Defender as their first consumers. An end-to-end slice includes builder or import, hotbar, character target/board target, cost, effect, result log, rest or expiry, and multiplayer resume.
4. **Resolve build-choice families.** Add fighting styles, infusions, Metamagic, maneuvers, pacts and invocations, then bulk-audit subclass features against the registered effect types. Use reusable effects with explicit hook timing for simple cases. Keep bespoke handlers for form overlays, controllable summons, reaction spell delivery, roll replacement, and effects with multi-step state.
5. **Close the long tail.** Work through the catalog index by class, subclass and source. Handle noncombat time, languages, crafting, exploration and narrative effects with authored interactions. Treat undocumented adjudication as an explicit manual action. Publish coverage for the source actually tested. Keep unreviewed or unsupported effects visible in the sheet with a clear status.

### Integration contracts

- **Character and sheet**. Compile source IDs, prerequisites, progression, granted spells, and resource specs from the local 5etools data. Retain imported choices and distinguish past score increases from choices applied in Wayfarer. Reference spells, items, and creatures by source-qualified ID. Late class or subclass changes should prompt reconciliation of incompatible persistent items, companions, or forms.
- **Combat execution**. Use the existing hotbar and feature action flow to select eligible targets and cost before mutating state. A canceled choice or blocked destination spends nothing. A submitted reaction records the triggering roll/action and actor, and duplicate delivery can consume only one resource. Scope once-per-turn to the actual turn and actor in shared initiative.
- **Forms and companions**. Render with the existing token, grid size, portrait, and fog systems. A Wild Shape overlay is not a separate character sheet or a fresh party seat. Persistent companions should inherit ownership from their source feature, follow explicit travel rules, and join initiative as prescribed by that feature. Spell summons should retain their current lifecycle.
- **Inventory and rests**. Bind generated items to their creator and item instance. Persist learned versus active choices separately. A rest may be interrupted, so restore resources and apply end-of-rest actions only after completion. Keep Wayfarer’s existing two-short-rest and half-max-HP house rule explicit. Track any effects that depend on Hit Dice or a particular rest milestone explicitly.
- **Multiplayer**. Use the existing command receipt and revision paths for feature actions that change shared state. Revalidate an attempted action after conflict and keep the actor, target and intent stable. Extend patch coverage for new durable actor, item, roll-window, and form state, with full snapshot recovery on map changes and unsupported patches. Confirm join/reconnect preserves the latest committed use and does not duplicate animations or resource spend.
- **Verification**. For each feature, cover source and subclass gating, level before/at unlock, multiclass interactions, old sheet import, insufficient cost, blocked/no target, rest thresholds, end-of-turn duration, and persistence. Exercise one two-client browser path per mechanic family, including overlap, retries and reaction order. For a full automation label, the numerical effect and final state must agree with the source and the UI must express the correct action and result.

[Action bar](dist/action-bar.mjs) · [Slot and ability runtime](dist/combat.mjs) · [Spell rule schema](dist/spell-rule-schema.mjs) · [Condition model](dist/conditions.mjs) · [Summons](dist/summons.mjs) · [Dungeon rest policy](dist/dungeon-rests.mjs) · [Command receipts](dist/session-commands.mjs) · [Room patches](dist/state-patch.mjs)

### Acceptance scenarios for the first playable set

| Scenario | Expected result |
|---|---|
| Artificer · Homunculus | Learn the infusion without a gem. A qualifying gem enables creation. A failed placement spends nothing. Creation occupies one active infusion. The owner can command the creature with a bonus action and it Dodges by default. Travel and reconnect preserve the creature and gem binding. |
| Bard · Inspiration | Verify d6, d8, d10 and d12 at the appropriate levels. The recipient can decline after rolling and before resolution. Refusal and ineligible targets spend nothing. Verify expiration, overlapping rolls, and short-rest recovery with Font of Inspiration. |
| Barbarian · Rage | Qualifying attacks get the damage bonus. Verify STR advantage, physical resistance, armor, spell and concentration restrictions, end conditions, duration, and long-rest recovery. Test Persistent Rage and the unlimited-use tier separately. |
| Warlock/Wizard · Pact Magic | Spend a Pact slot and an ordinary slot at the same rank. Short rest restores only Pact slots and leaves Arcanum spent. Long rest follows both pools’ policies. Verify old saves and ensure retries cannot restore or consume a use twice. |
| Druid · Wild Shape | Reject a beast outside the character’s eligibility and a footprint that does not fit. Test form HP, excess damage on reversion, gear handling, spell restrictions and concentration. Verify that travel, rejoining, and reversion all keep the same character ID and controller. |
| Paladin, Cleric, Wizard and Sorcerer · shared hooks | Exercise post-hit Smite, Channel Divinity, legal Arcane Recovery ranks, and a Metamagic option. A declined prompt or invalid target spends nothing. |

## Verification performed

- Parry, Riposte, and Brace have reaction and resource regression checks. Search and Investigate checks can preview and replay an Inspiration decision before revealing content. Two isolated Chrome profiles against the local session Worker verified recipient-only access, reload recovery, and one spell-slot and damage commit. The API regression separately rejects an unauthenticated request that presents the recipient’s controller ID. [Class checks](scripts/test-class-abilities.mjs) · [Authored checks](scripts/test-room-features.mjs) · [Shared-room authorization](scripts/test-player-inspiration-room.mjs)

- Regression tests cover Bardic Inspiration’s attack and death-save replay, automated enemy-turn saves surviving serialization, post-roll Empowered Spell dice selection, the added Metamagic choices and maneuvers, Astral Self, Open Hand, Bladesinging, and Rakish Audacity. Local Chrome runs exercised the live spell attack Inspiration and Empowered prompts and resuming a saved enemy saving-throw offer. The subsequent shared-room pass verified a player-triggered save in two browser profiles. [Class ability tests](scripts/test-class-abilities.mjs)

- New regressions cover the Homunculus from an actual Artificer sheet choice through creation, room serialization, Channel Magic, initiative, commands, and loss of the heart. The same suite covers cross-target Multiattack, the first four Metamagic choices, and Battle Master’s Precision and Trip Attacks. [Class ability tests](scripts/test-class-abilities.mjs)

- Local Chrome practice rooms exercised the Wild Shape picker, Wolf hit points, manual reversion, spending Inspiration after a skill d20 roll, and choosing a Homunculus gem heart from the hotbar and saving the resulting companion.
- The December 3 implementation pass added regression checks for the shared Channel Divinity pool, sight and hearing for Turn Undead, Lay on Hands and Divine Health, Aura of Protection range and party membership, skill-check Inspiration, Wild Shape activation and room serialization, Natural Recovery, Step of the Wind, Sorcerous Restoration, and learning the Homunculus infusion. The implementation remains partial where the tables above call out gaps. [Regression suite](scripts/test-class-abilities.mjs)

- `test-class-progression`, `test-character-builder`, `test-action-bar`, `test-shared-turns`, `test-dungeon-rests`, `test-manual-reactions`, and `test-spell-engine` passed during the audit. [Class progression](scripts/test-class-progression.mjs) · [Shared turns](scripts/test-shared-turns.mjs) · [Dungeon rests](scripts/test-dungeon-rests.mjs)
- The first playable set has regression coverage in `test-class-abilities`: Rage, Reckless Attack, Lay on Hands, Divine Smite, Arcane Recovery, Font of Magic, Turn Undead/Destroy Undead, Song of Rest, Superior Inspiration, Danger Sense, Feral Instinct, Brutal Critical, Relentless Rage, Persistent Rage, Fast Movement, Unarmored Defense and Improved Divine Smite. `test-fighting-styles` covers Archery, Defense, Dueling, Great Weapon Fighting and Thrown Weapon Fighting. `test-eldritch-invocations` covers Agonizing Blast, Repelling Blast, Grasp of Hadar and Lance of Lethargy on every Eldritch Blast beam. [Class abilities](scripts/test-class-abilities.mjs) · [Fighting styles](scripts/test-fighting-styles.mjs) · [Eldritch Invocations](scripts/test-eldritch-invocations.mjs)
- All 260 class-and-level combinations and all 124 subclass selections at level 20 enriched successfully in the 2014-only subset of the sheet sweep. This verified build resolution and sheet population.
- Sheet-to-actor probes checked Rage and Wild Shape pools and actions, the Artificer infusion choice, Inspiration scaling and controls, Monk Ki, Fighter attacks and Second Wind, and Pact Magic. The spell probe found no built-in resolver for Find Familiar or Find Steed. Runtime findings refer to local checks.

## Catalog inventory

This appendix enumerates the feature references the shipped 5etools-derived class records actually expose. The source in parentheses identifies a referenced feature from another book. These names are an implementation inventory. The rules remain in the catalog.

- **Engine** means a runtime path exists for the feature’s core behavior, subject to the caveats above.
- **Partial** means a choice, pool, or subset exists. Complete the missing mechanics before marking the feature supported.
- **Build** means the sheet records a training or advancement choice or rules entry. Verify its downstream effect independently.
- **Selector** means a class-progression entry selects or points at another feature. The actual subclass rules are listed below.
- **Review** means the audit found no dedicated verified path for the whole feature. Treat it as backlog until its relevant behavior is exercised.

Subclass rows list every feature reference and group the work by likely implementation family. Families are inferred from phrasing in the source and help find shared mechanics. They are review hints. Where a runtime slice was found, it is called out separately. Apply the source-specific lifecycle checks above to every row.

### Artificer inventory

| Class level | Feature and coverage · TCE |
|---|---|
| 1 | Optional Rule: Firearm Proficiency · review<br>Magical Tinkering · review<br>Spellcasting · engine |
| 2 | Infuse Item · partial |
| 3 | Artificer Specialist · selector<br>The Right Tool for the Job · review |
| 4 | Ability Score Improvement · build |
| 5 | Artificer Specialist Feature · selector |
| 6 | Tool Expertise · review |
| 7 | Flash of Genius · review |
| 8 | Ability Score Improvement · build |
| 9 | Artificer Specialist Feature · selector |
| 10 | Magic Item Adept · review |
| 11 | Spell-Storing Item · review |
| 12 | Ability Score Improvement · build |
| 14 | Magic Item Savant · review |
| 15 | Artificer Specialist Feature · selector |
| 16 | Ability Score Improvement · build |
| 18 | Magic Item Master · review |
| 19 | Ability Score Improvement · build |
| 20 | Soul of Artifice · review |

<details>
<summary>Artificer subclass inventory · TCE · 4 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Alchemist · TCE | **3** Alchemist<br>**5** Alchemical Savant<br>**9** Restorative Reagents<br>**15** Chemical Mastery | active effect, spell grant, build / equipment |
| Armorer · TCE | **3** Armorer<br>**5** Extra Attack<br>**9** Armor Modifications<br>**15** Perfected Armor | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Artillerist · TCE | **3** Artillerist<br>**5** Arcane Firearm<br>**9** Explosive Cannon<br>**15** Fortified Position | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Battle Smith · TCE | **3** Battle Smith<br>**5** Extra Attack<br>**9** Arcane Jolt<br>**15** Improved Defender | companion, roll / reaction, active effect, spell grant, build / equipment. Prepared spell and Extra Attack data present. Implement Battle Ready equipment behavior, Steel Defender, Arcane Jolt and upgrades. |

</details>

### Barbarian inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Rage · engine<br>Unarmored Defense · engine |
| 2 | Danger Sense · engine<br>Reckless Attack · engine |
| 3 | Primal Path · selector<br>Primal Knowledge (TCE) · partial · optional |
| 4 | Ability Score Improvement · build |
| 5 | Extra Attack · engine<br>Fast Movement · engine |
| 6 | Path Feature · selector |
| 7 | Feral Instinct · engine<br>Instinctive Pounce (TCE) · review · optional |
| 8 | Ability Score Improvement · build |
| 9 | Brutal Critical (1 die) · engine |
| 10 | Path feature · selector |
| 11 | Relentless Rage · engine |
| 12 | Ability Score Improvement · build |
| 13 | Brutal Critical (2 dice) · engine |
| 14 | Path feature · selector |
| 15 | Persistent Rage · engine |
| 16 | Ability Score Improvement · build |
| 17 | Brutal Critical (3 dice) · engine |
| 18 | Indomitable Might · engine |
| 19 | Ability Score Improvement · build |
| 20 | Primal Champion · review |

<details>
<summary>Barbarian subclass inventory · PHB · 9 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Path of the Ancestral Guardian · XGE | **3** Path of the Ancestral Guardian<br>**6** Spirit Shield<br>**10** Consult the Spirits<br>**14** Vengeful Ancestors | companion, roll / reaction, active effect, spell grant, movement / space |
| Path of the Battlerager · SCAG | **3** Path of the Battlerager<br>**6** Reckless Abandon<br>**10** Battlerager Charge<br>**14** Spiked Retribution | active effect, movement / space |
| Path of the Beast · TCE | **3** Path of the Beast<br>**6** Bestial Soul<br>**10** Infectious Fury<br>**14** Call the Hunt | roll / reaction, active effect, build / equipment, movement / space |
| Path of the Berserker · PHB | **3** Path of the Berserker<br>**6** Mindless Rage<br>**10** Intimidating Presence<br>**14** Retaliation | roll / reaction, active effect, build / equipment, movement / space |
| Path of the Giant · BGG | **3** Path of the Giant<br>**6** Elemental Cleaver<br>**10** Mighty Impel<br>**14** Demiurgic Colossus | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Path of the Storm Herald · XGE | **3** Path of the Storm Herald<br>**6** Storm Soul<br>**10** Shielding Storm<br>**14** Raging Storm | roll / reaction, active effect, build / equipment |
| Path of the Totem Warrior · PHB | **3** Path of the Totem Warrior<br>**6** Aspect of the Beast<br>**10** Spirit Walker<br>**14** Totemic Attunement | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Path of the Zealot · XGE | **3** Path of the Zealot<br>**6** Fanatical Focus<br>**10** Zealous Presence<br>**14** Rage beyond Death | roll / reaction, active effect, spell grant, movement / space |
| Path of Wild Magic · TCE | **3** Path of Wild Magic<br>**6** Bolstering Magic<br>**10** Unstable Backlash<br>**14** Controlled Surge | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |

</details>

### Bard inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Bardic Inspiration · partial<br>Spellcasting · engine |
| 2 | Jack of All Trades · partial<br>Song of Rest (d6) · engine<br>Magical Inspiration (TCE) · review · optional |
| 3 | Bard College · selector<br>Expertise · build |
| 4 | Ability Score Improvement · build<br>Bardic Versatility (TCE) · review · optional |
| 5 | Bardic Inspiration (d8) · engine<br>Font of Inspiration · engine |
| 6 | Countercharm · review<br>Bard College feature · selector |
| 8 | Ability Score Improvement · build |
| 9 | Song of Rest (d8) · engine |
| 10 | Bardic Inspiration (d10) · engine<br>Expertise · build<br>Magical Secrets · partial |
| 12 | Ability Score Improvement · build |
| 13 | Song of Rest (d10) · engine |
| 14 | Magical Secrets · partial<br>Bard College feature · selector |
| 15 | Bardic Inspiration (d12) · engine |
| 16 | Ability Score Improvement · build |
| 17 | Song of Rest (d12) · engine |
| 18 | Magical Secrets · partial |
| 19 | Ability Score Improvement · build |
| 20 | Superior Inspiration · engine |

<details>
<summary>Bard subclass inventory · PHB · 8 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| College of Creation · TCE | **3** College of Creation<br>**6** Animating Performance<br>**14** Creative Crescendo | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| College of Eloquence · TCE | **3** College of Eloquence<br>**6** Unfailing Inspiration · Universal Speech<br>**14** Infectious Inspiration | roll / reaction, active effect, movement / space |
| College of Glamour · XGE | **3** College of Glamour<br>**6** Mantle of Majesty<br>**14** Unbreakable Majesty | roll / reaction, active effect, spell grant, movement / space |
| College of Lore · PHB | **3** College of Lore<br>**6** Additional Magical Secrets<br>**14** Peerless Skill | roll / reaction, active effect, spell grant, build / equipment, movement / space. Cutting Words has a weapon-roll path. Additional Magical Secrets has a selector. Other timings need review. |
| College of Spirits · VRGR | **3** College of Spirits<br>**6** Spirit Session<br>**14** Mystical Connection | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| College of Swords · XGE | **3** College of Swords<br>**6** Extra Attack<br>**14** Master's Flourish | active effect, spell grant, build / equipment, movement / space |
| College of Valor · PHB | **3** College of Valor<br>**6** Extra Attack<br>**14** Battle Magic | roll / reaction, active effect, spell grant, build / equipment |
| College of Whispers · XGE | **3** College of Whispers<br>**6** Mantle of Whispers<br>**14** Shadow Lore | roll / reaction, active effect, spell grant, movement / space |

</details>

### Cleric inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Spellcasting · engine<br>Divine Domain · selector |
| 2 | Channel Divinity · partial<br>Channel Divinity: Harness Divine Power (TCE) · partial · optional<br>Divine Domain feature · selector |
| 4 | Ability Score Improvement · build<br>Cantrip Versatility (TCE) · partial · optional |
| 5 | Destroy Undead (CR 1/2) · engine |
| 6 | Channel Divinity · partial<br>Divine Domain feature · selector |
| 8 | Ability Score Improvement · build<br>Destroy Undead (CR 1) · engine<br>Divine Domain feature · selector |
| 10 | Divine Intervention · review |
| 11 | Destroy Undead (CR 2) · engine |
| 12 | Ability Score Improvement · build |
| 14 | Destroy Undead (CR 3) · engine |
| 16 | Ability Score Improvement · build |
| 17 | Destroy Undead (CR 4) · engine<br>Divine Domain feature · selector |
| 18 | Channel Divinity · partial |
| 19 | Ability Score Improvement · build |
| 20 | Divine Intervention Improvement · review |

<details>
<summary>Cleric subclass inventory · PHB · 19 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Ambition Domain (PSA) · PSA | **1** Ambition Domain (PSA)<br>**2** Channel Divinity: Invoke Duplicity<br>**6** Channel Divinity: Cloak of Shadows<br>**8** Potent Spellcasting · Blessed Strikes (TCE)<br>**17** Improved Duplicity | roll / reaction, active effect, spell grant, movement / space |
| Arcana Domain · SCAG | **1** Arcana Domain<br>**2** Channel Divinity: Arcane Abjuration<br>**6** Spell Breaker<br>**8** Potent Spellcasting · Blessed Strikes (TCE)<br>**17** Arcane Mastery | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Death Domain · DMG | **1** Death Domain<br>**2** Channel Divinity: Touch of Death<br>**6** Inescapable Destruction<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Improved Reaper | active effect, spell grant, build / equipment |
| Forge Domain · XGE | **1** Forge Domain<br>**2** Channel Divinity: Artisan's Blessing<br>**6** Soul of the Forge<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Saint of Forge and Fire | active effect, build / equipment, movement / space |
| Grave Domain · XGE | **1** Grave Domain<br>**2** Channel Divinity: Path to the Grave<br>**6** Sentinel at Death's Door<br>**8** Potent Spellcasting · Blessed Strikes (TCE)<br>**17** Keeper of Souls | roll / reaction, active effect, spell grant, movement / space |
| Knowledge Domain · PHB | **1** Knowledge Domain<br>**2** Channel Divinity: Knowledge of the Ages<br>**6** Channel Divinity: Read Thoughts<br>**8** Potent Spellcasting · Blessed Strikes (TCE)<br>**17** Visions of the Past | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Knowledge Domain (PSA) · PSA | **1** Knowledge Domain (PSA)<br>**2** Channel Divinity: Knowledge of the Ages (PHB)<br>**6** Channel Divinity: Read Thoughts (PHB)<br>**8** Potent Spellcasting (PHB) · Blessed Strikes (TCE)<br>**17** Visions of the Past (PHB) | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Life Domain · PHB | **1** Life Domain<br>**2** Channel Divinity: Preserve Life<br>**6** Blessed Healer<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Supreme Healing | active effect, spell grant, build / equipment, movement / space |
| Light Domain · PHB | **1** Light Domain<br>**2** Channel Divinity: Radiance of the Dawn<br>**6** Improved Flare<br>**8** Potent Spellcasting · Blessed Strikes (TCE)<br>**17** Corona of Light | roll / reaction, active effect, spell grant, movement / space |
| Nature Domain · PHB | **1** Nature Domain<br>**2** Channel Divinity: Charm Animals and Plants<br>**6** Dampen Elements<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Master of Nature | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Order Domain · TCE | **1** Order Domain<br>**2** Channel Divinity: Order's Demand<br>**6** Embodiment of the Law<br>**8** Divine Strike · Blessed Strikes<br>**17** Order's Wrath | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Peace Domain · TCE | **1** Peace Domain<br>**2** Channel Divinity: Balm of Peace<br>**6** Protective Bond<br>**8** Potent Spellcasting · Blessed Strikes<br>**17** Expansive Bond | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Solidarity Domain (PSA) · PSA | **1** Solidarity Domain (PSA)<br>**2** Channel Divinity: Preserve Life<br>**6** Oketra's Blessing<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Supreme Healing | roll / reaction, active effect, build / equipment, movement / space |
| Strength Domain (PSA) · PSA | **1** Strength Domain (PSA)<br>**2** Channel Divinity: Feat of Strength<br>**6** Rhonas's Blessing<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Avatar of Battle | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Tempest Domain · PHB | **1** Tempest Domain<br>**2** Channel Divinity: Destructive Wrath<br>**6** Thunderbolt Strike<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Stormborn | roll / reaction, active effect, build / equipment, movement / space |
| Trickery Domain · PHB | **1** Trickery Domain<br>**2** Channel Divinity: Invoke Duplicity<br>**6** Channel Divinity: Cloak of Shadows<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Improved Duplicity | roll / reaction, active effect, spell grant, movement / space |
| Twilight Domain · TCE | **1** Twilight Domain<br>**2** Channel Divinity: Twilight Sanctuary<br>**6** Steps of Night<br>**8** Divine Strike · Blessed Strikes<br>**17** Twilight Shroud | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| War Domain · PHB | **1** War Domain<br>**2** Channel Divinity: Guided Strike<br>**6** Channel Divinity: War God's Blessing<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Avatar of Battle | roll / reaction, active effect, build / equipment, movement / space |
| Zeal Domain (PSA) · PSA | **1** Zeal Domain (PSA)<br>**2** Channel Divinity: Consuming Fervor<br>**6** Resounding Strike<br>**8** Divine Strike · Blessed Strikes (TCE)<br>**17** Blaze of Glory | roll / reaction, active effect, build / equipment, movement / space |

</details>

### Druid inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Druidic · build<br>Spellcasting · engine |
| 2 | Wild Shape · review<br>Wild Companion (TCE) · review · optional<br>Druid Circle · selector |
| 4 | Wild Shape Improvement · review<br>Ability Score Improvement · build<br>Cantrip Versatility (TCE) · partial · optional |
| 6 | Druid Circle feature · selector |
| 8 | Wild Shape Improvement · review<br>Ability Score Improvement · build |
| 10 | Druid Circle feature · selector |
| 12 | Ability Score Improvement · build |
| 14 | Druid Circle feature · selector |
| 16 | Ability Score Improvement · build |
| 18 | Timeless Body · review<br>Beast Spells · review |
| 19 | Ability Score Improvement · build |
| 20 | Archdruid · review |

<details>
<summary>Druid subclass inventory · PHB · 7 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Circle of Dreams · XGE | **2** Circle of Dreams<br>**6** Hearth of Moonlight and Shadow<br>**10** Hidden Paths<br>**14** Walker in Dreams | active effect, spell grant, movement / space |
| Circle of Spores · TCE | **2** Circle of Spores<br>**6** Fungal Infestation<br>**10** Spreading Spores<br>**14** Fungal Body | companion, roll / reaction, change form, active effect, spell grant, movement / space |
| Circle of Stars · TCE | **2** Circle of Stars<br>**6** Cosmic Omen<br>**10** Twinkling Constellations<br>**14** Full of Stars | roll / reaction, change form, active effect, spell grant, build / equipment, movement / space |
| Circle of the Land · PHB | **2** Circle of the Land<br>**6** Land's Stride<br>**10** Nature's Ward<br>**14** Nature's Sanctuary | roll / reaction, active effect, spell grant, movement / space |
| Circle of the Moon · PHB | **2** Circle of the Moon<br>**6** Primal Strike<br>**10** Elemental Wild Shape<br>**14** Thousand Forms | change form, active effect, spell grant |
| Circle of the Shepherd · XGE | **2** Circle of the Shepherd<br>**6** Mighty Summoner<br>**10** Guardian Spirit<br>**14** Faithful Summons | companion, roll / reaction, active effect, spell grant, movement / space |
| Circle of Wildfire · TCE | **2** Circle of Wildfire<br>**6** Enhanced Bond<br>**10** Cauterizing Flames<br>**14** Blazing Revival | companion, roll / reaction, change form, active effect, spell grant, build / equipment, movement / space |

</details>

### Fighter inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Fighting Style · partial (Archery, Defense, Dueling, Great Weapon Fighting, Thrown Weapon Fighting)<br>Second Wind · engine |
| 2 | Action Surge · engine |
| 3 | Martial Archetype · selector |
| 4 | Ability Score Improvement · build<br>Martial Versatility (TCE) · partial · optional |
| 5 | Extra Attack · engine |
| 6 | Ability Score Improvement · build |
| 7 | Martial Archetype feature · selector |
| 8 | Ability Score Improvement · build |
| 9 | Indomitable · review |
| 10 | Martial Archetype feature · selector |
| 11 | Extra Attack (2) · engine |
| 12 | Ability Score Improvement · build |
| 13 | Indomitable (two uses) · review |
| 14 | Ability Score Improvement · build |
| 15 | Martial Archetype feature · selector |
| 16 | Ability Score Improvement · build |
| 17 | Action Surge (two uses) · engine<br>Indomitable (three uses) · review |
| 18 | Martial Archetype feature · selector |
| 19 | Ability Score Improvement · build |
| 20 | Extra Attack (3) · engine |

<details>
<summary>Fighter subclass inventory · PHB · 10 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Arcane Archer · XGE | **3** Arcane Archer<br>**7** Magic Arrow · Curving Shot · Additional Arcane Shot Option<br>**10** Additional Arcane Shot Option<br>**15** Ever-Ready Shot · Additional Arcane Shot Option<br>**18** Additional Arcane Shot Option | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Battle Master · PHB | **3** Battle Master<br>**7** Additional Maneuvers · Additional Superiority Die · Know Your Enemy<br>**10** Additional Maneuvers · Improved Combat Superiority (d10)<br>**15** Additional Maneuvers · Additional Superiority Die · Relentless<br>**18** Improved Combat Superiority (d12) | companion, roll / reaction, active effect, build / equipment, movement / space |
| Cavalier · XGE | **3** Cavalier<br>**7** Warding Maneuver<br>**10** Hold the Line<br>**15** Ferocious Charger<br>**18** Vigilant Defender | roll / reaction, active effect, build / equipment, movement / space |
| Champion · PHB | **3** Champion<br>**7** Remarkable Athlete<br>**10** Additional Fighting Style<br>**15** Superior Critical<br>**18** Survivor | roll / reaction, active effect, build / equipment |
| Echo Knight · EGW | **3** Echo Knight<br>**7** Echo Avatar<br>**10** Shadow Martyr<br>**15** Reclaim Potential<br>**18** Legion of One | companion, roll / reaction, active effect, build / equipment, movement / space |
| Eldritch Knight · PHB | **3** Eldritch Knight<br>**7** War Magic<br>**10** Eldritch Strike<br>**15** Arcane Charge<br>**18** Improved War Magic | companion, roll / reaction, active effect, spell grant, movement / space |
| Psi Warrior · TCE | **3** Psi Warrior<br>**7** Telekinetic Adept<br>**10** Guarded Mind<br>**15** Bulwark of Force<br>**18** Telekinetic Master | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Purple Dragon Knight (Banneret) · SCAG | **3** Purple Dragon Knight (Banneret)<br>**7** Royal Envoy<br>**10** Inspiring Surge<br>**15** Bulwark<br>**18** Inspiring Surge | roll / reaction, active effect, build / equipment, movement / space |
| Rune Knight · TCE | **3** Rune Knight<br>**7** Runic Shield · Additional Rune Known<br>**10** Great Stature · Additional Rune Known<br>**15** Master of Runes · Additional Rune Known<br>**18** Runic Juggernaut | companion, roll / reaction, change form, active effect, build / equipment, movement / space |
| Samurai · XGE | **3** Samurai<br>**7** Elegant Courtier<br>**10** Tireless Spirit<br>**15** Rapid Strike<br>**18** Strength before Death | roll / reaction, active effect, build / equipment |

</details>

### Monk inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Unarmored Defense · partial<br>Martial Arts · partial |
| 2 | Ki · partial<br>Dedicated Weapon (TCE) · partial · optional<br>Unarmored Movement · partial |
| 3 | Deflect Missiles · partial<br>Monastic Tradition · selector<br>Ki-Fueled Attack (TCE) · engine · optional |
| 4 | Ability Score Improvement · build<br>Slow Fall · partial<br>Quickened Healing (TCE) · engine · optional |
| 5 | Extra Attack · engine<br>Stunning Strike · review<br>Focused Aim (TCE) · engine · optional |
| 6 | Ki-Empowered Strikes · engine<br>Monastic Tradition feature · selector |
| 7 | Evasion · partial<br>Stillness of Mind · engine |
| 8 | Ability Score Improvement · build |
| 9 | Unarmored Movement improvement · review |
| 10 | Purity of Body · review |
| 11 | Monastic Tradition feature · selector |
| 12 | Ability Score Improvement · build |
| 13 | Tongue of the Sun and Moon · review |
| 14 | Diamond Soul · review |
| 15 | Timeless Body · review |
| 16 | Ability Score Improvement · build |
| 17 | Monastic Tradition feature · selector |
| 18 | Empty Body · review |
| 19 | Ability Score Improvement · build |
| 20 | Perfect Self · review |

<details>
<summary>Monk subclass inventory · PHB · 10 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Way of Mercy · TCE | **3** Way of Mercy<br>**6** Physician's Touch<br>**11** Flurry of Healing and Harm<br>**17** Hand of Ultimate Mercy | active effect, build / equipment |
| Way of Shadow · PHB | **3** Way of Shadow<br>**6** Shadow Step<br>**11** Cloak of Shadows<br>**17** Opportunist | active effect, spell grant, movement / space. Shadow Arts has supported Ki-funded spell grants. Shadow Step, Cloak of Shadows, and Opportunist still need runtime review. |
| Way of the Ascendant Dragon · FTD | **3** Way of the Ascendant Dragon<br>**6** Wings Unfurled<br>**11** Aspect of the Wyrm<br>**17** Ascendant Aspect | roll / reaction, active effect, build / equipment, movement / space |
| Way of the Astral Self · TCE | **3** Way of the Astral Self<br>**6** Visage of the Astral Self<br>**11** Body of the Astral Self<br>**17** Awakened Astral Self | companion, roll / reaction, active effect, movement / space. Astral Arms and Visage have runtime actions and tested hooks. Audit higher features and combined effects. |
| Way of the Drunken Master · XGE | **3** Way of the Drunken Master<br>**6** Tipsy Sway<br>**11** Drunkard's Luck<br>**17** Intoxicated Frenzy | roll / reaction, build / equipment, movement / space |
| Way of the Four Elements · PHB | **3** Way of the Four Elements<br>**6** Extra Elemental Discipline<br>**11** Extra Elemental Discipline<br>**17** Extra Elemental Discipline | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Way of the Kensei · XGE | **3** Way of the Kensei<br>**6** One with the Blade<br>**11** Sharpen the Blade<br>**17** Unerring Accuracy | roll / reaction, active effect, build / equipment |
| Way of the Long Death · SCAG | **3** Way of the Long Death<br>**6** Hour of Reaping<br>**11** Mastery of Death<br>**17** Touch of the Long Death | companion, roll / reaction, active effect, movement / space |
| Way of the Open Hand · PHB | **3** Way of the Open Hand<br>**6** Wholeness of Body<br>**11** Tranquility<br>**17** Quivering Palm | roll / reaction, active effect, spell grant, build / equipment |
| Way of the Sun Soul · XGE | **3** Way of the Sun Soul<br>**6** Searing Arc Strike<br>**11** Searing Sunburst<br>**17** Sun Shield | roll / reaction, active effect, spell grant |

</details>

### Paladin inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Divine Sense · review<br>Lay on Hands · engine |
| 2 | Divine Smite · engine<br>Fighting Style · partial (Archery, Defense, Dueling, Great Weapon Fighting, Thrown Weapon Fighting)<br>Spellcasting · engine |
| 3 | Divine Health · review<br>Sacred Oath · selector |
| 4 | Ability Score Improvement · build<br>Martial Versatility (TCE) · partial · optional |
| 5 | Extra Attack · engine |
| 6 | Aura of Protection · review |
| 7 | Sacred Oath feature · selector |
| 8 | Ability Score Improvement · build |
| 10 | Aura of Courage · review |
| 11 | Improved Divine Smite · engine |
| 12 | Ability Score Improvement · build |
| 14 | Cleansing Touch · review |
| 15 | Sacred Oath feature · selector |
| 16 | Ability Score Improvement · build |
| 18 | Aura improvements · review |
| 19 | Ability Score Improvement · build |
| 20 | Sacred Oath feature · selector |

<details>
<summary>Paladin subclass inventory · PHB · 9 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Oath of Conquest · XGE | **3** Oath of Conquest<br>**7** Aura of Conquest<br>**15** Scornful Rebuke<br>**20** Invincible Conqueror | roll / reaction, active effect, movement / space |
| Oath of Devotion · PHB | **3** Oath of Devotion<br>**7** Aura of Devotion<br>**15** Purity of Spirit<br>**20** Holy Nimbus | roll / reaction, active effect, movement / space |
| Oath of Glory · TCE | **3** Oath of Glory<br>**7** Aura of Alacrity<br>**15** Glorious Defense<br>**20** Living Legend | companion, roll / reaction, active effect, spell grant, movement / space |
| Oath of Redemption · XGE | **3** Oath of Redemption<br>**7** Aura of the Guardian<br>**15** Protective Spirit<br>**20** Emissary of Redemption | roll / reaction, active effect, spell grant, movement / space |
| Oath of the Ancients · PHB | **3** Oath of the Ancients<br>**7** Aura of Warding<br>**15** Undying Sentinel<br>**20** Elder Champion | roll / reaction, change form, active effect, spell grant, movement / space |
| Oath of the Crown · SCAG | **3** Oath of the Crown<br>**7** Divine Allegiance<br>**15** Unyielding Spirit<br>**20** Exalted Champion | roll / reaction, active effect, movement / space |
| Oath of the Watchers · TCE | **3** Oath of the Watchers<br>**7** Aura of the Sentinel<br>**15** Vigilant Rebuke<br>**20** Mortal Bulwark | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Oath of Vengeance · PHB | **3** Oath of Vengeance<br>**7** Relentless Avenger<br>**15** Soul of Vengeance<br>**20** Avenging Angel | roll / reaction, change form, active effect, movement / space |
| Oathbreaker · DMG | **3** Oathbreaker<br>**7** Aura of Hate<br>**15** Supernatural Resistance<br>**20** Dread Lord | roll / reaction, active effect |

</details>

### Ranger inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Favored Enemy · partial<br>Favored Foe (TCE) · review · optional<br>Natural Explorer · partial<br>Deft Explorer (TCE) · partial · optional |
| 2 | Fighting Style · partial (Archery, Defense, Dueling, Great Weapon Fighting, Thrown Weapon Fighting)<br>Spellcasting · engine<br>Spellcasting Focus (TCE) · review · optional |
| 3 | Ranger Archetype · selector<br>Primeval Awareness · review<br>Primal Awareness (TCE) · partial · optional |
| 4 | Ability Score Improvement · build<br>Martial Versatility (TCE) · partial · optional |
| 5 | Extra Attack · engine |
| 6 | Favored Enemy and Natural Explorer improvements · review<br>Deft Explorer Improvement (TCE) · review · optional |
| 7 | Ranger Archetype feature · selector |
| 8 | Ability Score Improvement · build<br>Land's Stride · review |
| 10 | Hide in Plain Sight · review<br>Nature's Veil (TCE) · review · optional<br>Natural Explorer improvement · review<br>Deft Explorer Improvement (TCE) · review · optional |
| 11 | Ranger Archetype feature · selector |
| 12 | Ability Score Improvement · build |
| 14 | Vanish · review<br>Favored Enemy improvement · review |
| 15 | Ranger Archetype feature · selector |
| 16 | Ability Score Improvement · build |
| 18 | Feral Senses · review |
| 19 | Ability Score Improvement · build |
| 20 | Foe Slayer · review |

<details>
<summary>Ranger subclass inventory · PHB · 8 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Beast Master · PHB | **3** Beast Master<br>**7** Exceptional Training<br>**11** Bestial Fury<br>**15** Share Spells | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Drakewarden · FTD | **3** Drakewarden<br>**7** Bond of Fang and Scale<br>**11** Drake's Breath<br>**15** Perfected Bond | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Fey Wanderer · TCE | **3** Fey Wanderer<br>**7** Beguiling Twist<br>**11** Fey Reinforcements<br>**15** Misty Wanderer | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Gloom Stalker · XGE | **3** Gloom Stalker<br>**7** Iron Mind<br>**11** Stalker's Flurry<br>**15** Shadowy Dodge | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Horizon Walker · XGE | **3** Horizon Walker<br>**7** Ethereal Step<br>**11** Distant Strike<br>**15** Spectral Defense | active effect, spell grant, movement / space |
| Hunter · PHB | **3** Hunter<br>**7** Defensive Tactics<br>**11** Multiattack<br>**15** Superior Hunter's Defense | roll / reaction, active effect, spell grant, movement / space |
| Monster Slayer · XGE | **3** Monster Slayer<br>**7** Supernatural Defense<br>**11** Magic-User's Nemesis<br>**15** Slayer's Counter | roll / reaction, active effect, spell grant, movement / space |
| Swarmkeeper · TCE | **3** Swarmkeeper<br>**7** Writhing Tide<br>**11** Mighty Swarm<br>**15** Swarming Dispersal | roll / reaction, active effect, spell grant, build / equipment, movement / space |

</details>

### Rogue inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Expertise · build<br>Sneak Attack · partial<br>Thieves' Cant · build |
| 2 | Cunning Action · partial |
| 3 | Roguish Archetype · selector<br>Steady Aim (TCE) · engine · optional |
| 4 | Ability Score Improvement · build |
| 5 | Uncanny Dodge · partial |
| 6 | Expertise · build |
| 7 | Evasion · partial |
| 8 | Ability Score Improvement · build |
| 9 | Roguish Archetype feature · selector |
| 10 | Ability Score Improvement · build |
| 11 | Reliable Talent · engine |
| 12 | Ability Score Improvement · build |
| 13 | Roguish Archetype feature · selector |
| 14 | Blindsense · review |
| 15 | Slippery Mind · review |
| 16 | Ability Score Improvement · build |
| 17 | Roguish Archetype feature · selector |
| 18 | Elusive · review |
| 19 | Ability Score Improvement · build |
| 20 | Stroke of Luck · review |

<details>
<summary>Rogue subclass inventory · PHB · 9 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Arcane Trickster · PHB | **3** Arcane Trickster<br>**9** Magical Ambush<br>**13** Versatile Trickster<br>**17** Spell Thief | roll / reaction, active effect, spell grant. Spell progression and the Mage Hand grant are tested. Review feature-specific spell and hand behavior. |
| Assassin · PHB | **3** Assassin<br>**9** Infiltration Expertise<br>**13** Impostor<br>**17** Death Strike | roll / reaction, build / equipment |
| Inquisitive · XGE | **3** Inquisitive<br>**9** Steady Eye<br>**13** Unerring Eye<br>**17** Eye for Weakness | roll / reaction, active effect, movement / space |
| Mastermind · XGE | **3** Mastermind<br>**9** Insightful Manipulator<br>**13** Misdirection<br>**17** Soul of Deceit | active effect, build / equipment, movement / space. Master of Tactics has a Help action. Other subclass effects need review. |
| Phantom · TCE | **3** Phantom<br>**9** Tokens of the Departed<br>**13** Ghost Walk<br>**17** Death's Friend | roll / reaction, change form, active effect, build / equipment, movement / space |
| Scout · XGE | **3** Scout<br>**9** Superior Mobility<br>**13** Ambush Master<br>**17** Sudden Strike | companion, roll / reaction, active effect, build / equipment, movement / space |
| Soulknife · TCE | **3** Soulknife<br>**9** Soul Blades<br>**13** Psychic Veil<br>**17** Rend Mind | roll / reaction, active effect, build / equipment, movement / space |
| Swashbuckler · XGE | **3** Swashbuckler<br>**9** Panache<br>**13** Elegant Maneuver<br>**17** Master Duelist | companion, roll / reaction, active effect, spell grant, movement / space |
| Thief · PHB | **3** Thief<br>**9** Supreme Sneak<br>**13** Use Magic Device<br>**17** Thief's Reflexes | companion, roll / reaction, active effect, build / equipment |

</details>

### Sorcerer inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Spellcasting · engine<br>Sorcerous Origin · selector |
| 2 | Font of Magic · engine |
| 3 | Metamagic · partial<br>Metamagic Options (TCE) · partial · optional |
| 4 | Ability Score Improvement · build<br>Sorcerous Versatility (TCE) · partial · optional |
| 5 | Magical Guidance (TCE) · review · optional |
| 6 | Sorcerous Origin feature · selector |
| 8 | Ability Score Improvement · build |
| 10 | Metamagic · partial |
| 12 | Ability Score Improvement · build |
| 14 | Sorcerous Origin feature · selector |
| 16 | Ability Score Improvement · build |
| 17 | Metamagic · partial |
| 18 | Sorcerous Origin feature · selector |
| 19 | Ability Score Improvement · build |
| 20 | Sorcerous Restoration · review |

<details>
<summary>Sorcerer subclass inventory · PHB · 9 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Aberrant Mind · TCE | **1** Aberrant Mind<br>**6** Psionic Sorcery · Psychic Defenses<br>**14** Revelation in Flesh<br>**18** Warping Implosion | roll / reaction, change form, active effect, spell grant, movement / space |
| Clockwork Soul · TCE | **1** Clockwork Soul<br>**6** Bastion of Law<br>**14** Trance of Order<br>**18** Clockwork Cavalcade | companion, roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Divine Soul · XGE | **1** Divine Soul<br>**6** Empowered Healing<br>**14** Otherworldly Wings<br>**18** Unearthly Recovery | roll / reaction, active effect, spell grant, movement / space |
| Draconic Bloodline · PHB | **1** Draconic Bloodline<br>**6** Elemental Affinity<br>**14** Dragon Wings<br>**18** Draconic Presence | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Lunar Sorcery · DSotDQ | **1** Lunar Sorcery<br>**6** Lunar Boons · Waxing and Waning<br>**14** Lunar Empowerment<br>**18** Lunar Phenomenon | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| Pyromancer (PSK) · PSK | **1** Pyromancer (PSK)<br>**6** Fire in the Veins<br>**14** Pyromancer's Fury<br>**18** Fiery Soul | spell grant, movement / space |
| Shadow Magic · XGE | **1** Shadow Magic<br>**6** Hound of Ill Omen<br>**14** Shadow Walk<br>**18** Umbral Form | companion, roll / reaction, active effect, spell grant, movement / space |
| Storm Sorcery · XGE | **1** Storm Sorcery<br>**6** Heart of the Storm · Storm Guide<br>**14** Storm's Fury<br>**18** Wind Soul | roll / reaction, active effect, spell grant, movement / space |
| Wild Magic · PHB | **1** Wild Magic<br>**6** Bend Luck<br>**14** Controlled Chaos<br>**18** Spell Bombardment | roll / reaction, spell grant |

</details>

### Warlock inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Pact Magic · engine<br>Otherworldly Patron · selector |
| 2 | Eldritch Invocations · partial (Agonizing Blast, Repelling Blast, Grasp of Hadar, Lance of Lethargy; Devil’s Sight) |
| 3 | Pact Boon · partial |
| 4 | Ability Score Improvement · build<br>Eldritch Versatility (TCE) · partial · optional |
| 6 | Otherworldly Patron feature · selector |
| 8 | Ability Score Improvement · build |
| 10 | Otherworldly Patron feature · selector |
| 11 | Mystic Arcanum (6th level) · review |
| 12 | Ability Score Improvement · build |
| 13 | Mystic Arcanum (7th level) · review |
| 14 | Otherworldly Patron feature · selector |
| 15 | Mystic Arcanum (8th level) · review |
| 16 | Ability Score Improvement · build |
| 17 | Mystic Arcanum (9th level) · review |
| 19 | Ability Score Improvement · build |
| 20 | Eldritch Master · review |

<details>
<summary>Warlock subclass inventory · PHB · 9 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| The Archfey · PHB | **1** The Archfey<br>**6** Misty Escape<br>**10** Beguiling Defenses<br>**14** Dark Delirium | roll / reaction, active effect, spell grant, movement / space |
| The Celestial · XGE | **1** The Celestial<br>**6** Radiant Soul<br>**10** Celestial Resilience<br>**14** Searing Vengeance | roll / reaction, active effect, spell grant, movement / space |
| The Fathomless · TCE | **1** The Fathomless<br>**6** Oceanic Soul · Guardian Coil<br>**10** Grasping Tentacles<br>**14** Fathomless Plunge | companion, active effect, spell grant, build / equipment, movement / space |
| The Fiend · PHB | **1** The Fiend<br>**6** Dark One's Own Luck<br>**10** Fiendish Resilience<br>**14** Hurl Through Hell | roll / reaction, active effect, spell grant |
| The Genie · TCE | **1** The Genie<br>**6** Elemental Gift<br>**10** Sanctuary Vessel<br>**14** Limited Wish | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| The Great Old One · PHB | **1** The Great Old One<br>**6** Entropic Ward<br>**10** Thought Shield<br>**14** Create Thrall | roll / reaction, active effect, spell grant, movement / space |
| The Hexblade · XGE | **1** The Hexblade<br>**6** Accursed Specter<br>**10** Armor of Hexes<br>**14** Master of Hexes | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| The Undead · VRGR | **1** The Undead<br>**6** Grave Touched<br>**10** Necrotic Husk<br>**14** Spirit Projection | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| The Undying · SCAG | **1** The Undying<br>**6** Defy Death<br>**10** Undying Nature<br>**14** Indestructible Life | roll / reaction, active effect, spell grant |

</details>

### Wizard inventory

| Class level | Feature and coverage · PHB |
|---|---|
| 1 | Arcane Recovery · engine<br>Spellcasting · engine |
| 2 | Arcane Tradition · selector |
| 3 | Cantrip Formulas (TCE) · review · optional |
| 4 | Ability Score Improvement · build |
| 6 | Arcane Tradition feature · selector |
| 8 | Ability Score Improvement · build |
| 10 | Arcane Tradition feature · selector |
| 12 | Ability Score Improvement · build |
| 14 | Arcane Tradition feature · selector |
| 16 | Ability Score Improvement · build |
| 18 | Spell Mastery · review |
| 19 | Ability Score Improvement · build |
| 20 | Signature Spells · review |

<details>
<summary>Wizard subclass inventory · PHB · 13 catalogued choices</summary>

| Subclass and source | Feature references by class level | Implementation families and known coverage |
|---|---|---|
| Bladesinging · TCE | **2** Bladesinging<br>**6** Extra Attack<br>**10** Song of Defense<br>**14** Song of Victory | roll / reaction, active effect, spell grant, build / equipment, movement / space. Bladesong runtime present. Review subclass attack substitutions, termination, and higher features. |
| Chronurgy Magic · EGW | **2** Chronurgy Magic<br>**6** Momentary Stasis<br>**10** Arcane Abeyance<br>**14** Convergent Future | roll / reaction, active effect, spell grant, movement / space |
| Graviturgy Magic · EGW | **2** Graviturgy Magic<br>**6** Gravity Well<br>**10** Violent Attraction<br>**14** Event Horizon | roll / reaction, active effect, spell grant, movement / space |
| Order of Scribes · TCE | **2** Order of Scribes<br>**6** Manifest Mind<br>**10** Master Scrivener<br>**14** One with the Word | companion, active effect, spell grant, build / equipment, movement / space |
| School of Abjuration · PHB | **2** School of Abjuration<br>**6** Projected Ward<br>**10** Improved Abjuration<br>**14** Spell Resistance | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| School of Conjuration · PHB | **2** School of Conjuration<br>**6** Benign Transposition<br>**10** Focused Conjuration<br>**14** Durable Summons | companion, active effect, spell grant, movement / space |
| School of Divination · PHB | **2** School of Divination<br>**6** Expert Divination<br>**10** The Third Eye<br>**14** Greater Portent | roll / reaction, active effect, spell grant, movement / space |
| School of Enchantment · PHB | **2** School of Enchantment<br>**6** Instinctive Charm<br>**10** Split Enchantment<br>**14** Alter Memories | roll / reaction, active effect, spell grant, movement / space |
| School of Evocation · PHB | **2** School of Evocation<br>**6** Potent Cantrip<br>**10** Empowered Evocation<br>**14** Overchannel | roll / reaction, active effect, spell grant |
| School of Illusion · PHB | **2** School of Illusion<br>**6** Malleable Illusions<br>**10** Illusory Self<br>**14** Illusory Reality | roll / reaction, active effect, spell grant |
| School of Necromancy · PHB | **2** School of Necromancy<br>**6** Undead Thralls<br>**10** Inured to Undeath<br>**14** Command Undead | roll / reaction, active effect, spell grant, build / equipment, movement / space |
| School of Transmutation · PHB | **2** School of Transmutation<br>**6** Transmuter's Stone<br>**10** Shapechanger<br>**14** Master Transmuter | roll / reaction, change form, active effect, spell grant, build / equipment |
| War Magic · XGE | **2** War Magic<br>**6** Power Surge<br>**10** Durable Magic<br>**14** Deflecting Shroud | roll / reaction, spell grant, movement / space |

</details>

### Optional feature catalog

These 171 records match Wayfarer’s 2014 catalog filter. Some options belong to multiple type groups. Verify each option’s prerequisite, resource, timing, and effect before marking it automated.

#### Artificer infusions (AI)

Choose learned recipes separately from active item bindings and companion creation.

Arcane Propulsion Armor (TCE), Armor of Magical Strength (TCE), Boots of the Winding Path (TCE), Enhanced Arcane Focus (TCE), Enhanced Defense (TCE), Enhanced Weapon (TCE), Helm of Awareness (TCE), Homunculus Servant (TCE), Mind Sharpener (TCE), Radiant Weapon (TCE), Repeating Shot (TCE), Replicate Magic Item (TCE), Repulsion Shield (TCE), Resistant Armor (TCE), Returning Weapon (TCE), Spell-Refueling Ring (TCE).

#### Arcane Shot options (AS)

Add shot uses, hit-time riders, save outcomes and duration.

Banishing Arrow (XGE), Banishing Shot (AU), Beguiling Arrow (XGE), Beguiling Shot (AU), Bursting Arrow (XGE), Bursting Shot (AU), Enfeebling Arrow (XGE), Enfeebling Shot (AU), Grasping Arrow (XGE), Grasping Shot (AU), Piercing Arrow (XGE), Piercing Shot (AU), Seeking Arrow (XGE), Seeking Shot (AU), Shadow Arrow (XGE), Shadow Shot (AU).

#### Way of the Four Elements disciplines (ED)

Check each discipline for a supported Ki-funded spell grant or implement its own shape, effect and cost.

Breath of Winter (PHB), Clench of the North Wind (PHB), Elemental Attunement (PHB), Eternal Mountain Defense (PHB), Fangs of the Fire Snake (PHB), Fist of Four Thunders (PHB), Flames of the Phoenix (PHB), Gong of the Summit (PHB), Mist Stance (PHB), Ride the Wind (PHB), River of Hungry Flame (PHB), Rush of the Gale Spirits (PHB), Shape the Flowing River (PHB), Sweeping Cinder Strike (PHB), Unbroken Air (PHB), Water Whip (PHB), Wave of Rolling Earth (PHB).

#### Eldritch Invocations (EI)

Evaluate typed prerequisites and bind selected spells or weapons. Implement modifiers, passive abilities and independent uses per option.

Agonizing Blast (PHB), Armor of Shadows (PHB), Ascendant Step (PHB), Aspect of the Moon (XGE), Beast Speech (PHB), Beguiling Influence (PHB), Bewitching Whispers (PHB), Bond of the Talisman (TCE), Book of Ancient Secrets (PHB), Call of the Void (WoW), Chains of Carceri (PHB), Cloak of Flies (XGE), Curse of Corruption (WoW), Devil's Sight (PHB), Dreadful Word (PHB), Eldritch Mind (TCE), Eldritch Sight (PHB), Eldritch Smite (XGE), Eldritch Spear (PHB), Expendable Minions (WoW), Eyes of the Rune Keeper (PHB), Far Scribe (TCE), Fiendish Vigor (PHB), Gaze of Two Minds (PHB), Ghostly Gaze (XGE), Gift of the Depths (XGE), Gift of the Ever-Living Ones (XGE), Gift of the Protectors (TCE), Grasp of Hadar (XGE), Health Funnel (WoW), Improved Pact Weapon (XGE), Investment of the Chain Master (TCE), Lance of Lethargy (XGE), Legion Summoning (WoW), Lifedrinker (PHB), Maddening Hex (XGE), Mask of Many Faces (PHB), Master Demonologist (WoW), Master of Myriad Forms (PHB), Minions of Chaos (PHB), Mire the Mind (PHB), Misty Visions (PHB), One with Shadows (PHB), Otherworldly Leap (PHB), Pact of the Legion (WoW), Protection of the Talisman (TCE), Rebuke of the Talisman (TCE), Relentless Hex (XGE), Repelling Blast (PHB), Sculptor of Flesh (PHB), Shroud of Shadow (XGE), Sign of Ill Omen (PHB), Thief of Five Fates (PHB), Thirsting Blade (PHB), Tomb of Levistus (XGE), Trickster's Escape (XGE), Undying Servitude (TCE), Visions of Distant Realms (PHB), Voice of the Chain Master (PHB), Whispers of the Grave (PHB), Witch Sight (PHB).

#### Bard fighting styles (FS:B)

Apply selected weapon, armor and roll rules.

Dueling (PHB), Two-Weapon Fighting (PHB).

#### Fighter fighting styles (FS:F)

Apply selected weapon, armor and roll rules.

Archery (PHB), Blind Fighting (TCE), Defense (PHB), Dueling (PHB), Great Weapon Fighting (PHB), Interception (TCE), Protection (PHB), Superior Technique (TCE), Thrown Weapon Fighting (TCE), Two-Weapon Fighting (PHB), Unarmed Fighting (TCE).

#### Paladin fighting styles (FS:P)

Apply selected weapon, armor and roll rules.

Blessed Warrior (TCE), Blind Fighting (TCE), Defense (PHB), Dueling (PHB), Great Weapon Fighting (PHB), Interception (TCE), Protection (PHB).

#### Ranger fighting styles (FS:R)

Apply selected weapon, armor and roll rules.

Archery (PHB), Blind Fighting (TCE), Defense (PHB), Druidic Warrior (TCE), Dueling (PHB), Thrown Weapon Fighting (TCE), Two-Weapon Fighting (PHB).

#### Metamagic options (MM)

Resolve each cast modification using source-specific timing, costs and stacking.

Careful Spell (PHB), Distant Spell (PHB), Empowered Spell (PHB), Extended Spell (PHB), Heightened Spell (PHB), Quickened Spell (PHB), Seeking Spell (TCE), Subtle Spell (PHB), Transmuted Spell (TCE), Twinned Spell (PHB).

#### Battle Master maneuvers (MV:B)

Register each spend and timing window, including attacks, defense, movement and ability checks.

Ambush (TCE), Bait and Switch (TCE), Battle Shout (WoW), Brace (TCE), Commander's Strike (PHB), Commanding Presence (TCE), Demoralizing Shout (WoW), Disarming Attack (PHB), Distracting Strike (PHB), Evasive Footwork (PHB), Feinting Attack (PHB), Goading Attack (PHB), Grappling Strike (TCE), Heroic Leap (WoW), Lunging Attack (PHB), Maneuvering Attack (PHB), Menacing Attack (PHB), Mortal Strike (WoW), Parry (PHB), Precision Attack (PHB), Pushing Attack (PHB), Quick Toss (TCE), Rally (PHB), Riposte (PHB), Sweeping Attack (PHB), Tactical Assessment (TCE), Trip Attack (PHB), Warding Maneuver (WoW).

#### Pact Boons (PB)

Track the actual weapon, familiar, book or talisman and its granted behavior.

Pact of the Blade (PHB), Pact of the Chain (PHB), Pact of the Talisman (TCE), Pact of the Tome (PHB).

#### Runes (RN)

Add a bound item, persistent modifier, activation and recovery per rune.

Cloud Rune (TCE), Fire Rune (TCE), Frost Rune (TCE), Hill Rune (TCE), Stone Rune (TCE), Storm Rune (TCE).

[Shipped records](dist/character-rules.json) · [5etools class sources](../5etools-v2.41.2/data/class/) · [Optional-feature source](../5etools-v2.41.2/data/optionalfeatures.json) · [Catalog builder](scripts/build-character-rules.py)
