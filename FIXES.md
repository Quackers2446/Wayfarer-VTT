# Fix first: problems and quality of life

Things to fix or smooth out **before** new features. Compiled on 22 December 2026 from: a full run of the
test suite, the build and worker code, the gap documents already in the repo, and the problems you
reported in conversation. Every item says where the evidence came from. Where I am guessing, it says so.

Effort: **S** under a day, **M** a few days, **L** a week or more. Impact: how many players notice it.
New feature plans live in `ROADMAP.md`; this file is the work that should come first.

## What changed in this pass

- The four reported test failures are fixed. Ordinary checks now roll one d20 when neither modifier applies. The brazier fixture puts its target in the coals’ path and Tiny Hut reuses the bundled protective dome.
- The build checks the migration journal, imports the two packaged workers and sends requests through both. The README includes the production migration check. Missing sheet-share and purse tables return a migration-specific message for those features.
- Removing a player ends their current seat and removes their characters from the party. The player can deliberately rejoin through the room link. Animals can break morale and flee without pleading or rallying another room.
- Unavailable actions show a short reason on the tile and a full explanation when selected. Interact lists nearby doors and available Talk actions. Barred doors and Talk have contextual hints.
- Tactical cover now affects weapon attacks, spell attacks and targeted Dexterity saves that allow cover. The existing six-player relay tests cover scoped pings, intent clearing and zero D1 writes.
- Local Chrome checks covered wall and window targeting, Fireball splash on a door, the disabled action explanation, a runner rallying allies, and removal followed by a guest rejoin.

The list below records the original findings. The class and spell recount, production migration status, and six-player performance baseline are still open.

## The short list (do these first)

1. **Commit the work in slices** (A4). Over 100 files are changed and nothing since 21 December is saved in
   git. One bad command loses a week. *S, high.*
2. **Make the broken tests honest** (A1): four fail today; two look like regressions from unfinished
   edits (one cause unconfirmed), two are bad tests. *S to M, high.*
3. **Add a deploy safety net** (A2, A3): a smoke test for the built worker and a migration checklist. A
   forgotten migration most likely took the rooms down after the last deploy. *S, high.*
4. **Say why an action is unavailable** (C1): the gray shortsword is the example. *S, high.*
5. **Teach the things people can't find** (C2): Talk, barred doors, and the other hidden verbs. *M, high.*
6. **Finish Tactical Previews and Co-op Pings** (C3): the biggest co-op improvement, already partly built.
   *M to L, high.*
7. **Refresh the stale gap lists** (C5) so the next round of fixes is chosen from facts. *S, medium.*
8. **Check what I built this week in a real browser** (B): wall strikes, removing players, runners rallying.
   *S, medium.*

---

## A. Broken or risky right now

### A1. Failing tests (full run: 253 of 257 pass)

| Test | What fails | Cause | Who |
|---|---|---|---|
| `test-maneuvers` | A grapple at `test-maneuvers.mjs:27` leaves the target able to move (speed 30, expected 0) | `dist/maneuvers.mjs` is modified in the working tree so the checks now pass `battle` into `d20` (`check(battle, actor, ...)`). I did not make that edit. It looks like a half-finished change to how advantage is worked out | Needs the author to finish it, or revert it |
| `test-room-features` | An Inspiration-backed Investigate roll doesn't resolve (`test-room-features.mjs:254`) | Probably the same unfinished area: `player-inspiration.mjs` now passes `target` to class actions, and class-feature files are edited. **Unconfirmed** | Same |
| `test-braziers` | "the coals burn whoever is beyond it" | The test's seeded victim is a Gray Ooze, which resists fire. A test bug, not a game bug | Fix the test: pick a victim that doesn't resist fire |
| `test-spell-animation-index` | "Leomund's Tiny Hut should use a bundled video" | That spell points at a clip that isn't in `dist/assets/animations/` | Add the clip, or reuse a bundled one |

Also: `test-adventure-engine` fails now and then when the machine is busy (passes alone). Mark it as slow or
raise its timeout so a red run always means something.

### A2. A forgotten migration takes the whole service down

- After the last deploy, every room showed "the shared session couldn't be reached". The cause was a new
  table (`session_removed`) that didn't exist in production yet. I made the worker tolerate that one case.
- Nothing stops it happening again. `AGENT_CONTEXT.md` and the README give the deploy command but no
  migration step; `drizzle/meta/_journal.json` stops at migration 0014 while 0015, 0016 and 0017 exist.
- **Fix (S):** a short pre-deploy checklist in the README (build, tests, `wrangler d1 migrations apply DB
  --remote`, then deploy); bring the journal up to date; and make the worker tolerate a missing table
  anywhere a new migration is added. Check whether 0015 (shop purse) and 0017 (sheet shares) are already
  applied in production. I can't see that from here.

### A3. The worker is built by text replacement

- `scripts/build.mjs` makes the worker by replacing each `import` line with the file's text, by hand. An
  import that isn't on the list silently stays as a relative import and breaks at runtime.
- The committed `build.mjs` was missing `room-kick` and `shared-character-sheet`; the fix is in the working
  tree, uncommitted. A build from a clean checkout would ship a broken worker.
- **Fix (S):** a test that loads `dist/client/_worker.js` in Node and sends it a plain request (I did this
  by hand: it loads and exports its handler), and a test that every `../dist/` import in `worker/*.mjs` is
  covered by the build. Longer term, use a real bundler instead of replacing text (M).

### A4. Nothing is saved in git

- 118 modified and 14 new files, 97 files and about 3,300 lines changed since the last commit (21 December,
  "add variety and sound design"). It mixes several features and some edits that aren't mine.
- **Fix (S):** commit in slices so each is reviewable and revertable. Suggested slices: object rules
  (`structures.mjs` and its hooks), monster speech and rally, host removal and its migration, the pixel and
  delve changes, the build fix, and the unfinished class-feature work kept on its own branch. I won't commit
  without your say-so.
- Two old stashes (`stash@{0}`: voice, `stash@{1}`: map studio fixes) may hold lost work. Look at them, then
  apply or drop them.

### A5. Performance was never measured

`PERF_BASELINE.md` has an empty table ("Baseline (not yet captured)"), yet the co-op performance plan has
phases that depend on those numbers. Capture one six-player fight before optimising anything (M).

---

## B. Things I built recently that need a real-browser check

These pass their tests but were checked only in code, not on a screen. Each is a short session (S).

- **Breaking doors and walls** (`structures.mjs`): doors and Fire Bolt were checked in a browser; wall hover
  and click, windows, and spell splash on doors were not. Doors in the Driftwood tavern and the hub are
  deliberately excluded; confirm that's what you want.
- **Removing players** (`room-kick.mjs`): the server side is tested; the buttons, the confirmation, and what
  the removed player sees are not. Missing: a list of removed players and a way to let someone back in.
  Today a removal is permanent. The confirmation is the plain browser dialog.
- **Runners rallying**: tested in a generated delve; not watched live. Check the pacing (a runner opens
  one shut door a turn while it looks for a way out), that the log lines read well, and the cost of testing
  each door for a route on a large floor (about ten path searches per turn, probably fine).
- **Animals never break morale** (INT 2 to 5 are excluded): I offered this and you haven't decided. A wolf
  pack fighting to the death may be right, or it may feel stiff.

---

## C. Quality of life

### C1. Say why an action is unavailable

- **Evidence:** you saw Suraya's shortsword attack gray and couldn't tell why. The reason exists in code
  (`entryReason` in `action-bar.mjs`: used your action, no attacks left, wait for your turn, a missing
  attack bonus in the sheet, and so on) but shows on hover, which doesn't exist on a phone. Tapping a gray
  tile writes the reason to a status line (`play.mjs`, "if (entry.reason) { status = entry.reason ...").
- **Fix (S to M):** put a short reason on the tile itself ("used", "no slots", "not your turn"); on tap,
  show the full reason top-centre where it can't be missed (your rule: prompts must be obvious). Check the
  sheet-data case specifically: an imported attack with no number should say so and link to the sheet.
- **Suraya's shortsword, explained:** her sheet listed a Shortsword attack but her pack held none. Once a character has hand slots, only items in the hands make attacks, so the sheet-only weapon silently vanished (or showed gray with nothing to say). It worked once she added one to the inventory. Fixed: the hotbar now shows a gray tile that says it isn't in the inventory (`unbackedSheetWeapons`). Still open: whether to auto-create the pack item from the sheet.

### C2. Teach what players can't find

- **Evidence:** you asked how to get past a barred door and how Talk works. Both are in the game but give
  no hint until you hover the right thing, and Talk only appears when a foe qualifies, with no explanation
  when it doesn't.
- **Fix (M):**
  - Show why a verb isn't offered ("This goblin won't listen: its friends are near").
  - A one-time hint the first time something appears (a barred door, a talkable foe, a chest you can
    open, a ladder later). Dismissible, never repeated.
  - A small "What can I do here?" list for the selected character: the usable verbs right now.
  - Hover text for every object that says what it is and what works on it (done for barred doors; do the
    rest).

### C3. Finish Tactical Previews and Co-op Pings

- **Evidence:** `WAYFARER_SLOPDOC.md` names it as the next system; the rules refactor and
  `tactical-preview.mjs` exist; `play.mjs` references it once. The relay file exists
  (`worker/tactical-relay.mjs`). The remaining steps are listed in the handoff: hover aim and movement
  preview, caching, scoped pings (Alt+click, long press), and tests with six players.
- **Why it matters:** seeing hit chances, movement cost and cover before you commit, and pointing at things
  for teammates, is the biggest improvement for co-op play. It also fixes "cover is shown but not
  applied" (D3) because the preview already computes cover.
- **Effort:** M to L. Follow the plan in `Updates/tactical_previews_co_op_pings_plan.md`.

### C4. Smaller player-facing items

- **Error wording.** "The shared session could not be reached" appears for any server failure (it did after
  the last deploy, when the server was the problem). It sends people to check their wifi. When the status is
  a 5xx, say "the server had a problem; try again in a minute" (S).
- **Removed-player list** with a way to let someone back in (B).
- **Success or failure of Talk** shown top-centre, not only in the log (part of C2).

### C5. Documentation is out of date, so choices get made from wrong facts

- `CLASS_SPELL_GAPS.md` says the library has **180** built-in spells; it has **282** now (I counted). I
  spot-checked ten spells it lists as missing (Revivify, Guidance, Heat Metal, Call Lightning, Polymorph,
  Chain Lightning, Disintegrate, Searing Smite, Wall of Force, Greater Restoration): **all ten exist now**.
  Its numbers (about 53% covered, "only one level 6 rule") are wrong, so don't plan from them.
- `DUNGEON_PLAN.md` "What's missing" still lists mimics and XP for talking a foe down; both are built.
- `WAYFARER_SLOPDOC.md` dates from 3 December and its test status is old.
- **Fix (S):** recount the spell gaps by comparing `.spell-combat-inventory.json` with the current library
  (a small script), correct the dungeon list, and add a dated "status" line to each plan. Then they can be
  trusted. The class-feature gaps (D4) need the same recheck.

---

## D. Rules and engine gaps already known

Bigger than quality of life; listed so you can choose which are worth doing before new features. Sources are
`DUNGEON_PLAN.md` and `CLASS_SPELL_GAPS.md` (check against C5 first, since both are partly stale).

### D1. Delve stakes (dungeon plan, "Stakes" step)
- The run purse, leaving and wiping (see the earlier explanation): not built. Today a chest pays your saved
  character at once. **L**, but it's the heart of the roguelite mode.
- HP and spell slots don't carry between floors; each floor is a fresh start. The plan proposes that
  the stairs count as a long rest; decide that first. **M**.
- Co-op delve gaps: the two-minute timeout, late arrivals, and the vote to go deeper. **M**.
- Saved floors store scenery twice (46 KB of 158 KB) and don't record the generator's version, so an update
  could change a floor someone is standing on. **M**, and a real risk.

### D2. Monster behaviour
- Monster abilities that change the fight: paralysis or grabbing on a hit (ghoul, roper), spores, death
  bursts. **M each.**
- Light that draws monsters, rising blight, moving lava, keys and levers. **L**.
- Missing stat blocks for later themes (ghast, wraith, vampire). **S each.**

### D3. Cover
- The game shows "half cover available" but doesn't apply the bonus; monsters weigh cover when they move,
  but their attacks don't add it for you. This is a rules-fidelity gap (and `tacticalCover` already exists in
  `tactical-preview.mjs`). **M**, and best done with C3.

### D4. Classes and spells
- Class features: per the gap list, most subclasses are only a choice with no effect on the board, and the
  hotbar has a short list of class actions. That list is from 3 December; recheck it (C5). The audit's own
  advice is one finished "vertical" per class rather than more selectors. **L**.
- Spells: the gap list's numbers are out of date (C5). Recount before deciding whether spells are still a
  priority. **S** to recount.

---

## E. Open small questions for you

- Should a removed player ever be allowed back (B)?
- Should animals break morale (B)?
- Is "commit in slices" fine, and which branch should the unfinished class-feature work go on (A4)?
