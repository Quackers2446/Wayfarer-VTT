# Campaign Progression Loop Plan

## Goal

Close the between-adventure RPG loop around the **Yawning Portal hub** and Wayfarer's 3-way account-synced economy (`character-sync.mjs`), giving parties a rewarding reason to spend gold, level up in-app, recap past sessions, and manage dungeon rest risk.

Build and verify this system in its own implementation pass. Integrate through existing room, combat, and scene interfaces. Treat capabilities described in the other plans as integration points with working defaults until their own passes ship.

## 1. Tavern Quartermaster & Magic Item Economy (`dist/shop-ui.mjs`)

* **Interactive Vendors in `YPHub`:** Talk to Durnan or a Quartermaster NPC in the Yawning Portal to open a clean buy/sell ledger stocked from bundled SRD/5etools equipment tables (healing potions, ammo, armor upgrades, spell scrolls, thieves' tools, torches/rations).

* **Atomic multi-room purchases.** Use a dedicated D1-backed shop endpoint authenticated to the character. In one transaction, validate the offer and price, conditionally debit the authoritative `gold_cp` balance with `gold_cp >= cost`, and record the item grant and an idempotent receipt. Concurrent purchases from different rooms use the same balance. Route sales through the same authority with an inventory check and conditional grant of proceeds.
* **Room reconciliation.** Return the committed inventory and balance with a receipt. Advance `actor.economyBase` from the committed economy while applying the confirmed purchase once and preserving unrelated room deltas. Use the existing `reconcileEconomy` flow for later sync and verify the same receipt can recover after a room save conflict or reconnect.

* **Identify & Attunement Flow:** Magic items looted in dungeons can be marked *Unidentified* until inspected via *Identify*, a Short Rest, or a tavern sage, with a 3-slot Attunement tracker on the character sheet that activates item modifiers only while attuned and equipped.

## 2. Guided In-App Level-Up Wizard

Extend the existing `character-level-up.mjs` and `level-up-view.mjs`. Account-synced XP crossing the 2014 threshold marks the character eligible. Offer the guided flow in the tavern or when the party successfully rests.

* Show a **Level Up** badge on an eligible character’s portrait.

* Open a focused step-by-step modal reusing the existing Character Builder data (`build-character-builder.py`):

  1. **Hit Points:** Roll hit die (with 3D dice) or take fixed average + CON modifier.

  2. **Class & Subclass Features:** Auto-grant level features and prompt for subclass, Fighting Style, Invocation, Maneuver, or Infusion choices.

  3. **ASI / Feat:** Choose ability score improvements or a qualifying feat.

  4. **Spells:** Update spell slot pools and pick newly learned/prepared spells.

  5. **Summary and commit.** Show before/after stats. Commit progression once against the account character and carry its new revision into the room actor. Recover the room update on retry while preserving room-local HP and spent resources.

## 3. "Previously On…" Session Chronicle (`dist/session-recap.mjs`)

* When a party resumes a campaign room after > 6 hours of inactivity, present a dismissible, parchment-styled **Session Chronicle** card compiled automatically from `battle.story`, `battle.flags`, and major combat log milestones:

  * Rooms explored and cleared

  * Bosses defeated and key NPCs rescued/parleyed

  * Party casualties or resurrections

  * Active quest objective and current map location

* Accessible anytime from the Story Journal header.

## 4. Dungeon Rest Risk & Camp Moments (`dist/rest-manager.mjs`)

Prevent Short and Long Rests inside active hostile dungeons from feeling like a free reset button:

* **Scene rest policy.** `safe` permits rest without a patrol roll. `securedRequired` gives the same safety at an authored safe spot or when the adjacent doors are barricaded. An unsecured rest requires confirmation and uses the scene’s wandering-encounter table. `forbidden` blocks both short and long rests. Clearing an encounter leaves the scene policy in force.

* **Hostile dungeon rests.** Extend the existing `dungeon-rests.mjs` path. Let the party assign watch and optionally spend rations. Show the checks and interrupt the rest if the table produces an encounter. Preserve partial rest progress and apply recovery benefits on successful completion.

## 5. Verification

* `scripts/test-shop-economy.mjs`: Verify buy/sell pricing, concurrent spends against one balance, duplicate retries, room-save conflicts, and attunement limits.

* `scripts/test-level-up.mjs`: Verify XP eligibility, the tavern and rest entry points, HP gain, proficiency, spell slots, ASIs and feats, and cancel behavior.

* `scripts/test-rest-risk.mjs`: Verify all three policies, cleared but unsecured scenes, barricades, watch checks, and interrupted-rest state preservation.
