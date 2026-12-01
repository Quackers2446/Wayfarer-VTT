# Wayfarer — The Yawning Portal Experience

> Product vision, gameplay design and implementation roadmap  
> Status: proposed design, not a description of shipped features  
> November 27, 2026

## 1. The vision

Wayfarer should feel like logging into a cooperative fantasy RPG, not opening a virtual tabletop to configure a combat encounter.

The **Yawning Portal** is the player's home in that world. It is a playable tavern, a social meeting point, an expedition staging area, and a place to return with stories, treasure and new ambitions. Players arrive as adventurers, meet their friends, discover opportunities, prepare their characters, and set out into published D&D adventures without requiring a Dungeon Master.

The experience takes inspiration from an MMORPG starting town and Baldur's Gate 3's exploration, dialogue and combat, while preserving Wayfarer's 5e rules, custom characters, browser accessibility and persistent campaign rooms.

The product promise:

> Bring your character. Meet your party at the tavern. Choose an adventure. Explore a world that reacts to you. Return with a story worth telling.

### Design pillars

- **Purpose:** players always have a reason to venture out, without being forced into a single quest.
- **Agency:** exploration, conversation, stealth, magic and combat are alternative ways of solving problems.
- **Discovery:** the world contains secrets, opportunities and surprises, not merely undiscovered enemy tokens.
- **Progression:** treasure, relationships, achievements and character advancement give players reasons to return.
- **Presence:** friends occupy the same physical space, with spatial voice, chat, visible movement and ambient activity.
- **Low friction:** no DM, no separate module installation, no manual encounter preparation for supported adventures.

Combat is a means of resolving the adventure, not the purpose of the adventure itself.

## 2. The new core loop

```mermaid
flowchart LR
    A[Enter the Yawning Portal] --> B[Meet party and discover rumors]
    B --> C[Choose an expedition]
    C --> D[Prepare and travel]
    D --> E[Explore, investigate and negotiate]
    E --> F[Resolve challenges]
    F --> G[Return or continue the campaign]
    G --> H[Rewards, relationships and progression]
    H --> B
    E --> E
```

There are three overlapping rhythms:

| Rhythm | What players do | Why they continue |
| --- | --- | --- |
| Moment to moment | Move, talk, inspect, experiment, roll dice, fight | Curiosity and immediate feedback |
| Expedition | Follow clues, make choices, overcome obstacles, achieve objectives | A meaningful outcome and a sense of completion |
| Campaign | Return to the tavern, spend rewards, improve characters, revisit NPCs, discover new quests | Attachment to a persistent world and party |

A session should have a beginning, a developing problem and an identifiable payoff, even if the larger campaign continues later.

## 3. First login: entering the world

A new player should not need to understand the distinction between a campaign room, a rules archive, a scene, and a battle ledger before playing.

1. Arrive at the Wayfarer home screen. Primary action: **Enter the Yawning Portal** (`#hub`) — this is the hub, not an Adventure room.
2. Choose characters and a username, then enter the tavern hub session.
3. Load the ground-floor tavern. Spawn near the front entrance, facing the common room. Show a short welcome, not a mandatory tutorial overlay.
4. Let the player immediately walk around, inspect the well, talk to Durnan, or approach the quest board.
5. A first-time guide offers an optional small objective: speak to the innkeeper or find an expedition. Controls appear contextually.
6. Invite friends into the same hub instance. Adventure rooms remain available separately under **Rooms** for campaigns/practice.
7. Accept an adventure, confirm readiness, and **Depart** — Wayfarer opens a **campaign room** for that expedition (linked back to the hub). Return from the dungeon rejoins the hub.

Returning players see **Resume adventure** if they have an unfinished expedition and **Enter the Yawning Portal** if they want to socialize or prepare. Do not forcibly teleport a player out of an active dungeon on login. A separate **Campaign Desk** remains available for sheets, library browsing, spell authoring and account management.

### The first five minutes

The player should hear a quiet tavern ambience, see other adventurers or authored patrons, and find something interesting to do without reading a manual. Durnan provides a useful lead; the quest board shows at least one clearly available adventure; the central well creates immediate curiosity. A friend joining should appear at a valid arrival point, not require a manual token placement operation.

## 4. The Yawning Portal as a playable hub

### 4.1 Map foundation

Use the supplied Yawning Portal battle maps rather than generating new artwork. Authoring PNGs live under `authoring/Yawning Portal/`; runtime WebP copies are in `dist/assets/yawning-portal/`.

Five floors, all **4480×3584**, calibrated as **35×28** cells at **128 px** (from `YP 1st floor 35x28.png`):

| Runtime asset | Scene ID | Role |
| --- | --- | --- |
| `1st-floor.webp` | `hub:yawning-portal:first` | Primary hub (common room, well, entrance, board, stairs) |
| `2nd-floor.webp` | `hub:yawning-portal:second` | Lodging / quiet space (stairs paired with first) |
| `3rd-floor.webp` | `hub:yawning-portal:third` | Later living-place expansion |
| `roof.webp` | `hub:yawning-portal:roof` | Later expansion |
| `cellar.webp` | `hub:yawning-portal:cellar` | Later / Undermountain tease |

There are **no seasonal variants** in this pack. Confirm redistribution rights before public deploy; see `assets/yawning-portal/CREDITS.txt` and `artwork-sources.json`. A free download is not automatically a redistribution license. Module id: `YPHub` (builtin, no 5etools ZIP).

### 4.2 Ground-floor destinations

The following assignments use visible landmarks on the supplied map. They are proposed gameplay placements, not exact grid coordinates or claims about the published adventure's prescribed NPC positions.

| Map landmark | Proposed gameplay use | Initial implementation |
| --- | --- | --- |
| Front entrance, south | New player spawn, arrival from expeditions, city travel | Arrival region and departure interaction |
| Main common room and tables, east/south of well | Meet friends, sit, chat, form parties, hear rumors | Walkable social space, table interactions |
| Central well and platform | Signature landmark; descend into Undermountain when supported | Inspect, talk about the well, gated descent |
| Durnan's office, southwest | Innkeeper-related business and special requests | Private area or NPC interaction; respect room access |
| Recreation room, northwest interior | Dice games, casual activities, friendly competition | One optional noncombat activity later |
| Kitchen and storage, northwest | Tavern staff and environmental details | Ambient NPCs; restricted areas rather than free loot |
| Living room, west | Quiet conversations or party planning | Optional seating; verify room access before use |
| Stairs | Travel to the upper floor | Paired arrival/transition regions |
| Rear entrance | Staff access or future service quests | Initially gated or decorative |
| Outdoor streets and stables | Caravans, travel to other regions, later merchants | Limited departure points; no need to build all Waterdeep |
| Quest board (new interaction near entrance/common room) | Browse available expeditions, rumors and ongoing leads | Clickable map prop, not assumed to be drawn in the art |

Place Durnan in a visible, accessible public position during the initial experience. Do not make the player enter a private office to start a quest. Place the quest board where newcomers naturally walk past it. Use subtle interaction highlights on hover/tap or when nearby, not permanent labels over every object.

The well is a landmark, not a universal magical portal. Its descent should lead to Undermountain content when that content is available. Other adventures use the door, a caravan, a contact, or an explicit travel sequence; the board is a way to discover them, not a literal teleporter to arbitrary settings.

### 4.3 Upper floors

Use the second floor (and later third/roof) to expand the feeling of a real inn: lodging, private party planning, quieter conversations, and character preparation. MVP pairs first ↔ second via stairs; cellar/third/roof stay loadable assets until a later living-place phase.

Moving between floors uses stairs and map travel (`travelRoom`). Preserve the character's arrival location, avoid spawning inside another token, and keep the camera focused on the arriving character. In a private hub, the first release may transition the group together; independently moving players across floors requires multi-scene presence support and should be introduced deliberately.

### 4.4 Stable scenes (no seasonal pack yet)

- Give each floor one stable logical scene ID (`hub:yawning-portal:cellar|first|second|third|roof`).
- Keep interaction IDs and NPC identities stable across art swaps.
- If seasonal artwork is added later, treat seasons as art variants on the same scene IDs; do not duplicate quest state per season.
- Do not gate core progression behind real-world dates.

### 4.5 Atmosphere

The tavern should feel inhabited even when only one player is online. Use a handful of authored NPC patrons, a bartender, occasional arrivals, short ambient dialogue bubbles, fireplace sound, muffled conversation, and gentle music. Avoid repetitive chatter and visual noise. Player presence should be distinct from NPC presence.

Positional audio is especially useful here: the hearth, common room, stairs and well can have different sound profiles. Existing spatial voice is a strong starting point for conversation among real players. Respect browser audio unlock requirements and provide separate volume/mute settings for music, ambient sound, effects and voice. All essential clues must also have a visual/text equivalent.

## 5. Social design: MMORPG feel without MMO scope creep

The hub should eventually feel like a place where real adventurers meet, not only a themed menu. That does not require building an MMO server first.

### Stage A — Private or friends-only tavern instances (first release)

Reuse the existing room/invite model for one to four adventurers. All participants can walk around, talk, inspect NPCs and join a departure together. Add authored patrons to make an empty instance feel alive. This is the recommended MVP, not a permanent limit on the product vision.

### Stage B — Shared social instances

After private hub gameplay is proven, add an optional public or friends-only shared lobby. Players can see nearby adventurers, sit together, use opt-in proximity chat/voice, inspect public character profiles, and send party invitations. An instance may contain multiple independent parties. The party limit remains one to four for expeditions; public hub capacity is a separate question determined by testing and server architecture.

A public hub is not a single shared combat or inventory ledger. Use separate presence state (position, appearance, emote, last seen), party membership and per-player/private-party adventure state. Avoid using the existing battle snapshot as an unbounded public lobby. Define admission, rate limits, privacy, blocking, reporting, moderation, disconnect cleanup and reconnection before a public launch. No unsolicited voice; show clear microphone controls. Do not expose private sheet, quest, inventory or account information to strangers.

### Stage C — Social retention

Potential later features: public expedition listings, friends lists, guilds, recurring patrons, seasonal festivals, achievement displays, emotes and casual tavern games. These are optional; do not prioritize them over a fun, complete adventure.

## 6. Expedition discovery and party formation

The quest board, NPC rumors and personal contacts are the primary methods of discovering adventures. The existing adventure library remains a convenient out-of-world browser and a direct-play alternative.

An expedition listing should communicate its hook, approximate recommended level, expected length (if known), location, content requirements and whether it is fully playable DM-less. Do not spoil hidden encounters or plot twists. Separate **available**, **in progress**, **completed**, and **not yet automated** content. A listing imported from 5etools does not automatically qualify as an executable adventure.

Example listing (original illustrative copy):

> **Missing on the Triboar Trail**  
> A merchant and his escort have not arrived. The last people to see them were travelling toward Phandalin. Someone at the tavern is looking for a party willing to investigate.  
> Recommended for a low-level party. Travel required.

A player can propose an expedition. The party sees the invitation, confirms readiness, and departs. Use one nominated party leader for launch/transition coordination and allow transfer of leadership. A player can decline or leave without forcing the group into an invalid state. Do not silently change an active adventure by clicking a notice board.

Where possible, use the adventure's actual opening hook. The Yawning Portal is a framing/staging location, not a replacement for every published campaign's opening scene. In the first example, travelling from Waterdeep to the Neverwinter/Phandalin region is a deliberate narrated travel transition, not geographically adjacent map movement. Preserve source context and make any Wayfarer-specific connective fiction explicit.

## 7. Make adventures playable rather than merely browsable

### 7.1 Quest journal

Extend the existing Story journal rather than creating an unrelated text log. Separate discovered story, active objectives and completed quests. Show the current objective compactly, with optional detail on demand. Do not reveal secret objectives before players discover them.

Quest states can be `unavailable`, `offered`, `active`, `completed`, `failed`, `abandoned` (or equivalent after inspecting the existing code). Objectives may be optional, mutually exclusive or hidden until discovered. Record outcomes, not just completion counts. Quest rewards are committed once per intended recipient or party.

A quest can change when a clue is discovered, an NPC is rescued, a choice is made, or an encounter is resolved. Failure should often produce a new situation rather than halt the adventure. Do not force the player to kill every enemy in a scene if another authored resolution satisfies the objective.

### 7.2 NPC dialogue

Click or tap a nearby NPC to open a compact dialogue panel with portrait, speaker name, text and available responses. Support ordinary conversation, questions, promises, trade, quest acceptance and skill-based options. Keep the map visible when practical; on mobile use the existing compact UI conventions.

One character speaks at a time; other party members can read the conversation and optionally suggest choices. The speaker's actual stats, proficiency, conditions and relevant abilities determine a check. Commit the roll and outcome through the shared action/event path; do not roll on each observing client. Allow a clearly identified party decision on important quest branches, with a leader/speaker resolution fallback if needed.

Dialogue options depend on discovered facts, items, class abilities, relationships, prior dialogue and NPC state. Failed checks should have consequences and cannot be rerolled indefinitely by reopening the conversation. Authored retry conditions may allow another attempt after a meaningful world change.

Start with deterministic authored dialogue trees. AI-assisted authoring can be considered later, but an LLM should not decide the authoritative world state or improvise unsupported mechanical actions.

### 7.3 Interactive objects and checks

Extend existing world interactions instead of building a second unrelated interaction system. Objects can expose actions based on proximity, visibility, actor eligibility and current state.

| Object or situation | Possible actions |
| --- | --- |
| Suspicious door | Inspect, listen, unlock, force, open |
| Chest | Search for traps, disarm, pick lock, open |
| Tracks | Follow with Survival, inspect with Investigation |
| Chained animal | Calm, feed, release, speak to if supported |
| Ancient inscription | Read, investigate, use Arcana or relevant language |
| Hazard or unstable bridge | Detect, cross, bypass, disable, trigger |
| Hidden cache | Discover with passive Perception or a deliberate search |
| NPC with information | Ask, persuade, intimidate, deceive, trade |

Reuse character-derived skills and existing dice presentation. Separate passive detection, active checks and automatic actions. Apply consequences to the shared world and avoid exposing undiscovered objects through the UI. A failed lockpick may consume a tool use, make noise or leave the lock intact; another solution should remain available when needed for progression.

Noncombat spells should be added where they create real alternatives, e.g. Knock, Detect Magic, Mage Hand and Speak with Animals. Implement actual supported effects before advertising them. Preserve slots, components and edition-specific mechanics when applicable. Do not turn every utility spell into a universal bypass.

### 7.4 World memory and consequences

Persist facts such as `sildarRescued`, `yeemikDealAccepted`, `wolvesCalmed`, `bridgeCollapsed`, and `clueDiscovered` under stable adventure-specific IDs. These are examples, not existing fields. NPC disposition, quest availability, environmental state and encounter behavior can derive from these facts.

Do not reveal secret facts to players through the journal or interaction hints. For a public/trust-sensitive game, authoritative secret data must not simply be sent to every client and hidden with CSS; a private cooperative MVP may explicitly accept limited anti-spoiler guarantees.

### 7.5 Reactive exploration AI

Build on existing enemy behavior with authored patrol paths and a small state machine: idle → patrol → suspicious → alerted → engaged; plus searching, fleeing and surrendering where supported. Sight, nearby noise, open doors and scripted alarms can affect transitions. Start with deterministic movement/event-driven awareness rather than constantly simulating every unseen creature. Define which player or server authority advances shared NPC decisions so multiple clients do not duplicate turns.

This makes darkness, sound and stealth meaningful. Players may avoid a fight, distract a guard, lure enemies into an ambush or negotiate a surrender. Preserve the existing combat engine once initiative begins. Do not globally activate every monster on a map when one encounter starts.

## 8. Return to the tavern: make progression matter

Successful expeditions should end with a satisfying change to the world, not merely a cleared map. Give players a brief outcome summary, actual treasure/XP when earned, relevant NPC updates, and a reason to take the next step.

The tavern supports:

- **Quest turn-ins:** report what happened, receive authored rewards once, and hear new leads.
- **Rest and lodging:** offer rests through the existing rules and resource model. Entering the tavern never automatically grants a free long rest or resets a dungeon.
- **Trading:** start with a basic merchant or quartermaster interaction offering equipment and consumables. Purchases/sales are atomic inventory-and-gold transactions with validated prices and stock.
- **Character advancement:** provide review of earned XP and eligible level-up choices; integrate the existing builder/character rules rather than implementing a parallel progression model.
- **Party moments:** sit, talk, celebrate, inspect discoveries and choose the next adventure.
- **Recognition:** returning NPCs acknowledge specific outcomes; the quest journal records the party's history. Later, add cosmetic souvenirs or achievements, not compulsory daily chores.

### Character persistence and expedition ownership

The existing system has a canonical battle ledger per adventure room, while account character sheets are separately synced. A cross-adventure character progression model is therefore an explicit new requirement, not an already-shipped capability.

**Current direction (MMO-style):** the Yawning Portal is a **central hub session** (`room.kind = hub`), entered via `#hub`, and is **not** listed among Adventure rooms. Campaign rooms (`room.kind = campaign`) host individual adventures. Departing from the hub opens a new campaign room seeded with the party and linked via `room.hubSession`; returning rejoins the hub. Character progression across hub ↔ campaign still needs an explicit versioned checkout/settlement flow (rewards settle once, no duplicate gold/items). Until that lands, treat the campaign room as the expedition ledger and the hub as the social staging area. Avoid adding a global economy before resolving settlement.

Hub return must be a valid authored exit, a completed expedition transition or an explicit party retreat, not unrestricted teleporting out of combat. Preserve remaining enemies, consumed resources, discovered rooms, NPC outcomes and quest state when returning later.

## 9. Adventure engine: data-driven, like the spell engine

Wayfarer already uses declarative spell definitions. Adopt the same architecture for adventure content: validated JSON-safe definitions composed of reusable events, predicates and effects. Keep content definitions distinct from mutable room state, and version both. No executable user-provided JavaScript or closures in synchronized saves.

### 9.1 Proposed content model

| Entity | Responsibility |
| --- | --- |
| Campaign manifest | Stable content ID/version, scene graph, starting scene, content dependencies |
| Scene definition | Map variants, geometry, arrival points, NPCs, props, ambient emitters |
| NPC definition | Identity, spawn, dialogue reference, behavior, available services |
| Quest definition | Hook, objective predicates, state transitions, completion/failure, rewards |
| Dialogue graph | Nodes, choices, requirements, checks, outcomes |
| Interaction definition | Target, prerequisites, range/visibility, available actions, effects |
| Encounter definition | Initial actors, activation conditions, resolution alternatives |
| Travel link | Source region/action, destination scene and arrival, requirements |
| Runtime state | Quest status, flags, discovered facts, object/NPC state, committed effect IDs |

Possible triggers: `scene.enter`, `region.enter`, `object.interact`, `dialogue.choose`, `check.resolve`, `actor.defeated`, `encounter.resolve`, `rest.complete`, `quest.complete`.

Possible predicates: quest status, flag equality, inventory, actor skill/class, discovered clue, NPC state, location and prior outcome. Possible effects: set flag, reveal clue, start/update quest, change NPC disposition, spawn or activate encounter, open route, grant reward, present dialogue, request travel.

### 9.2 Example rule (illustrative, not an existing API)

```json
{
  "id": "lmop:cragmaw:release-sildar",
  "trigger": { "type": "object.interact", "target": "sildar" },
  "when": [
    { "type": "flag", "key": "captiveReleased", "equals": false },
    { "type": "flag", "key": "captiveAccessible", "equals": true }
  ],
  "effects": [
    { "type": "setFlag", "key": "captiveReleased", "value": true },
    { "type": "quest.completeObjective", "quest": "rescue-captive", "objective": "free-sildar" },
    { "type": "dialogue.open", "id": "sildar-after-rescue" }
  ],
  "once": true
}
```

`captiveAccessible` can be set by successful negotiation or combat resolution. Avoid baking one specific combat solution into a reusable rescue rule. Stable identifiers, an event receipt/idempotency key and atomic state changes prevent repeated rewards when a client retries. Dialogue opening is presentation of committed state, not a second independent effect execution.

### 9.3 Integration with the existing codebase

| Existing area | Proposed extension |
| --- | --- |
| `dist/app.mjs` | Enter/resume hub, character selection, party/expedition entry |
| `dist/play.mjs`, `game-screen.mjs`, `game.css` | Map-first hub mode, contextual dialogue/quest UI, transitions |
| `dist/adventure-story.mjs` | Discovered story remains separate from quest/objective state; reuse toast patterns |
| `dist/world-interactions.mjs`, `exploration.mjs` | Contextual objects and exploration checks |
| `dist/scene-populate.mjs`, `encounters.mjs` | Authored actors, markers and encounter activation |
| `dist/combat.mjs`, `action-events.mjs`, `enemy-turn.mjs` | Reuse combat, committed rolls and NPC resolution primitives |
| `dist/room-state.mjs`, `room-upgrades.mjs` | Versioned campaign state, stable scene IDs, migration of existing saves |
| `dist/multiplayer.mjs`, `worker/session.mjs` | Revisioned commands, action ownership, conflict validation and durable receipts |
| `dist/spatial-voice.mjs`, `game-chat.mjs` | Party/social communication, future distinct public presence |
| Proposed new adventure modules | Schema/validation, event evaluator, quest/dialogue rules, hub manifest; names TBD after code inspection |

The runtime should resolve a player command, validate preconditions, commit the state change and its action event together, then let clients present the result. A stale revision should retry only if relevant conditions and actor permissions still hold. Preserve existing combat event ordering, mobile gestures, toast behavior and room ownership protections.

A private hub can use a distinct scene mode to disable PvP, accidental hostile actions and enemy initiative; enforce the restrictions in command validation, not only hidden buttons. Add safe-zone behavior explicitly rather than changing all exploration scenes.

## 10. First vertical slice: the Missing Expedition

Use Cragmaw Hideout and the existing authored Sildar interaction as a starting point. The goal is a complete playable journey from the tavern to an adventure and back, not comprehensive Lost Mine of Phandelver coverage. The following flow is a design proposal; consult the local adventure source for exact hooks, NPC motivations, DCs, geography, encounters and rewards before implementing.

| Beat | Player experience | Systems exercised |
| --- | --- | --- |
| 1. Tavern arrival | Meet a friend, talk to Durnan, hear of a missing expedition | Hub, dialogue, invites |
| 2. Accept and depart | Read the hook, prepare, ready the party, travel to the adventure opening | Quest state, travel, character continuity |
| 3. Road encounter | Inspect evidence, deal with the ambush, follow a trail | Checks, combat, clues, alternative outcomes |
| 4. Cave entrance | Discover hazards, consider stealth, hear/see environmental hints | Fog, interaction, awareness |
| 5. Chained wolves and cave hazards | Calm or avoid creatures, manipulate the environment | Noncombat options, consequences |
| 6. Captive and competing goblins | Negotiate, fight, or pursue another authored solution | Dialogue, skill checks, branching encounter |
| 7. Rescue and new lead | Free the captive, learn relevant information and secure rewards | Quest updates, story, persistent flags |
| 8. Resolution | Reach the appropriate local destination (e.g. Phandalin) or return to the hub through a valid travel sequence | Scene continuity, quest turn-in, settlement |
| 9. Homecoming | NPC acknowledges outcome, party spends rewards, sees the next lead | Progression and retention |

Do not arbitrarily rewrite the adventure so all roads lead back to Waterdeep. A narrated return or later chapter break may be appropriate; preserve an option to continue directly to Phandalin. Test the first adventure with both a successful combat route and a meaningful noncombat/negotiation route. Provide a recovery path if the party misses a clue or fails a check.

## 11. Roadmap and implementation gates

The phases below are proposed priorities, not calendar commitments. Deliver a small end-to-end experience before expanding its systems.

| Phase | Deliverable | Exit criterion |
| --- | --- | --- |
| 0 — Inspect and prepare | Verify current source, map assets/license, grid and room assumptions; create fixtures | Ground floor loads correctly; existing tests still pass |
| 1 — The tavern | Private hub, spawn, map movement, Durnan/board, invites, departure and return stub | Two players meet and depart together; reload works |
| 2 — Purpose | Quest state, dialogue, committed checks, contextual interactions, initial adventure rules | A player accepts and advances a real objective without a DM |
| 3 — Complete expedition | Road/cave scenes, at least one branching encounter, return and reward settlement | A full playthrough from the tavern to a meaningful resolution and back/continue |
| 4 — A living place | Upper floor, seasonal variants, basic trade/rest, ambient sound and lighting, limited reactive AI | Hub has useful repeat visits; alternative exploration tactics matter |
| 5 — Social expansion | Optional public presence instances, party discovery, privacy/moderation | Multiple independent parties can coexist safely; no state leakage |
| 6 — Content scalability | Adventure authoring tooling, reusable templates, verified import support | A second adventure can be authored largely with existing primitives |

A lightweight ambience track and the existing chat/voice can be included in phase 1 if inexpensive. Do not block phase 3 on advanced lighting, public lobbies, procedural dialogue, a complete Waterdeep map, all four seasons, or every 5e utility spell.

## 12. Acceptance criteria and testing

The main success test: invite someone who has never used Wayfarer, give them no verbal DM assistance, and see whether they can understand the objective, make a meaningful choice, finish the expedition and want to do another one.

### Functional gates

- A fresh guest and a returning account can enter the hub, select a character and spawn at a valid position; existing expeditions can be resumed directly.
- Two clients join one hub, see each other, chat, accept an expedition and arrive at the correct scene/position. Refresh and reconnect preserve state.
- One dialogue choice produces one committed outcome and one shared check result; rejected/stale actions do not consume resources or duplicate rewards.
- An alternative to combat can change the quest outcome; failed checks do not create an unintended dead end.
- The same party returns with correct HP, slots, inventory, XP and quest history. No double reward on refresh, retry, reconnect or two simultaneous interactions.
- A map/floor/season change preserves stable object IDs and campaign state. Any differing geometry is handled with calibrated overrides.
- Unavailable content is clearly marked; missing artwork/archives provide a recoverable error rather than a blank scene.
- Mobile map remains primary, one-finger pan and pinch work, and dialogue/quest UI is usable without blocking movement unintentionally.
- No combat regression: action budgets, concentration ordering, committed dice, fog, movement and existing room ownership remain intact.

### Technical verification

Add focused tests for manifest/schema validation, event predicates, quest transitions, duplicate/retried effects, dialogue branch resolution, travel arrivals, save upgrades, and character progression ownership. Exercise two browsers with simultaneous interactions and disconnects. Test built output, not only source modules. Follow existing development conventions: edit `dist/`, run relevant `scripts/test-*.mjs` with Node 24+, run `node scripts/build.mjs`, smoke-import or open `dist/client/`, and deploy only on explicit request. Apply required D1 migrations intentionally. Preserve the no-AI-generated-product-art rule and asset provenance.

### Playtest questions

- Did players know what they were trying to accomplish without outside explanation?
- Did they discuss a meaningful decision or attempt something other than attacking?
- Did they discover something unexpected and understand why it mattered?
- Did different characters get chances to contribute outside combat?
- Did the outcome visibly change something in the world?
- Did the return to the tavern feel like a reward or just another loading screen?
- Did they want to start another quest?

Track time to first useful interaction, time to expedition start, completion without assistance, noncombat interactions chosen, confusing/dead-end moments, and voluntary next-expedition starts. Treat these as playtest signals, not predetermined targets or existing telemetry. Collect only appropriate, disclosed analytics if implemented.

## 13. What not to build yet

Avoid a full MMORPG economy, globally shared combat, cross-party inventory trading, mandatory daily quests, extensive crafting, dynamic procedural towns, unrestricted AI DM simulation, all published adventures at once, or a complete engine rewrite. Each introduces significant scope or authority problems without proving that the core gameplay is enjoyable.

Do not let the hub become a forced slow menu: offer quick resume, party invites and a convenient quest list. The tavern's value is that players can spend time there when they want to, not that they must repeatedly walk across it to use basic features.

## 14. Decisions and open questions

This document assumes private tavern instances first, public social presence later, summer as the initial artwork variant, authored deterministic gameplay, and a single persistent campaign ledger for the first vertical slice where compatible with the current implementation. These are recommendations, not user-approved technical decisions.

Before implementation, verify the eight original map files and their licenses, actual upper-floor geometry, exact NPC placements and adventure source material, whether room creation can operate without an attached adventure archive for the hub, and how account characters and campaign ledgers currently reconcile. Inspect live code before committing to schema changes. Public hub capacity, moderation design, character progression across unrelated campaigns, calendar behavior and the scope of future content licensing remain open.

The project documents used as context are `AGENT_CONTEXT.md`, `WAYFARER_CONTEXT.md`, `SPELL_ENGINE.md`, `WAYFARER_EXPLAINED.md` and the README versions. The latest agent briefing takes precedence over older descriptions; actual code wins on exact behavior. No source code, live app or additional map variants were independently verified for this design.

---

**North star:** The player should log in because they want to see what happens next, not because they want to test another combat mechanic. The Yawning Portal is the place where that next story begins.
