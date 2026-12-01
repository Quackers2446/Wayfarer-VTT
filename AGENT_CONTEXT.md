# Wayfarer — agent briefing (local only)

**This file is gitignored.** It is a living handoff for Cursor/agents. Prefer the code over older docs when they disagree. Human README: `README.md`. Spell authoring: `SPELL_ENGINE.md`. Older long-form: `WAYFARER_EXPLAINED.md`, `WAYFARER_CONTEXT.md` (may lag).

Last oriented: **2026-11-27** (closed beta gate + invite links; admin matthew.zhou@gmail.com; D1 beta tables; Pages deploy f7410423).

---

## Product intent

- Standalone **DM-less** 5e for **1–4 players**. Loop: characters → adventure → shareable **room** → map-first play.
- BG3 is a *feel* reference for actions/resources/combat feedback; rules stay 5e (dice, slots, conditions) with deliberate game-specific notes when they differ.
- Dashboard = setup (sheets, builder, library, profile, spell editor). Play = separate map-first screen.
- **No AI-generated product art.** Optional Gemini is only for draft wall forecasting.
- Prefer faithful automation where built; a feature description in the sheet is **not** proof the effect is implemented.

---

## Workspace facts

| Item | Value |
|------|--------|
| Repo root | `…/untitled folder/wayfarer` |
| Editable client | `dist/*.mjs`, `dist/*.css`, `dist/index.html` |
| Deploy package | `dist/client/` via `node scripts/build.mjs` |
| Production | Cloudflare Pages `wayfarer-vtt` → https://wayfarer-vtt.pages.dev/ |
| Deploy | `npx wrangler pages deploy dist/client --project-name wayfarer-vtt --branch main --commit-dirty=true` |
| Local serve | `python3 scripts/serve.py` → http://127.0.0.1:5173/ |
| Tests | `scripts/test-*.mjs` (Node 24+); run the ones for your change |
| Sibling fixtures | `5etools` / ZIP, `Character Sheets/`, optional `foundry-reference/` |

**Gitignore of note:** `dist/client/`, `dist/server/`, `vendor/`, animation WebMs (`**/assets/animations/**` except `credits.json`), this file (`AGENT_CONTEXT.md`).

Pages deploy uploads the **built tree**, not necessarily git HEAD. After editing `dist/`, rebuild before deploy. Prefer a smoke `import('./dist/client/combat.mjs')` (or similar) after build.

---

## Architecture map (start here)

| Area | Files |
|------|--------|
| Dashboard router | `dist/app.mjs`, `styles.css`, `account-*.mjs` |
| Play controller | `dist/play.mjs` |
| Play HUD markup | `dist/game-screen.mjs`, `game.css` |
| Hotbar | `dist/action-bar.mjs` |
| Combat / movement | `dist/combat.mjs`, `actor-space.mjs`, `enemy-turn.mjs`, `exploration.mjs` |
| Action presentation | `dist/action-events.mjs`, `combat-cues.mjs`, `dice-theatre.mjs`, `health-presentation.mjs` |
| Camera / touch | `dist/map-camera.mjs`, `play.css` (`.board-frame` touch-action) |
| Fog / walls | `dist/dynamic-fog.mjs`, `wall-editor.mjs`, `baked-walls.mjs`, `spell-shapes.mjs` (centerline vision zones) |
| Room saves | `dist/room-state.mjs`, `room-upgrades.mjs`, `multiplayer.mjs`, `worker/session.mjs` |
| Story | `dist/adventure-story.mjs` (`discoverStory`, `createStoryToasts`, `storyPanel`) |
| Chat | `dist/game-chat.mjs` (history + ephemeral toasts) |
| Voice | `dist/spatial-voice.mjs` (speaking HUD chips) |
| Spells | `dist/spell-library/*`, `custom-spells.mjs`, `spell-rule-store.mjs`, `SPELL_ENGINE.md` |
| FX | `spell-visuals.mjs`, `attack-visuals.mjs`, local `*-fx-gallery.*` (not published) |
| Characters | `characters.mjs`, `character-builder.mjs`, `character-rules.mjs`, `sheet-editor.mjs` |

Worker sources: `worker/session.mjs`, `accounts.mjs`, `room-owner.mjs`, `player-auth.mjs`. D1 migrations: `drizzle/0000` … `0009_beta_allowlist.sql`. Closed beta: `CLOSED_BETA=1`, `BETA_ADMIN_EMAILS=matthew.zhou@gmail.com`; allowlist + invite redeem; SPA gate in `app.mjs` / `account-view.mjs`.

---

## Play UI (current behavior)

### Desktop
- Grid: top chrome · middle stage (party strip left, social dock right) · bottom HUD (resources + hotbar).
- Selecting a hotbar action opens floating `.game-action-content` for targeting/confirm.
- Chat/activity are floating panels in the social dock.

### Compact / mobile (`matchMedia (max-width: 820px)` → `compactPlayUi()`)
- Class `game-compact` on `.game-screen`.
- **Tap party portrait / token** → opens **actions sheet** (`actionsSheetOpen`); tap again toggles.
- **Pick a targeting action** → sheet closes; **aim banner** shows what you’re doing; **Actions** returns to sheet; **Cancel** clears aim.
- Top buttons collapse into **Menu**; social dock hidden; board stays primary.
- CSS: `game.css` `@media (max-width: 820px)` `.game-compact …`.
- Dashboard page titles / sheet heroes tightened on narrow screens (`styles.css`, `play.css`, `character-view.css`).

### Map gestures (`map-camera.mjs`)
- **One finger / pointer** pans (touch captures early; `touch-action: none` on frame + grid).
- **Two fingers** pinch-zoom only (midpoint locked to world point).
- Pans suppress the synthetic click so movement doesn’t fire after a drag.
- Hint copy: “One finger pans · Pinch zooms”.

### Story
- `discoverStory` records room read-alouds into `battle.story`.
- **Do not auto-open** the Story flyout on discovery.
- `createStoryToasts()` shows centered ephemeral cards; Story tab = journal only.
- `revealStory(previous)` in `play.mjs` toasts new keys; seeds “seen” when loading a filled journal (`previous === 0` with multiple discoveries, or `storyToasts.remember` on table catch-up / existing story).

### Chat
- While chat panel closed, new party messages (not activity spam / not first-history poll) show **right-side chips** (voice-chip aesthetic).
- Tap chip → open chat; opening chat clears toasts.
- Local chats toast immediately; multiplayer first `refresh` is `toast: false` then primed.

### Concentration / action events
- Nested `withActionEvent` (e.g. concentration save inside damage) **appends after the parent** so dice/cues stack: attack → damage → concentration (`action-events.mjs`).
- Do not regress the nested-order test in `scripts/test-action-events.mjs`.

### Vision walls
- Vision-blocking zones that are thin walls use **centerline** polylines so wall FX cells stay visible (`spell-shapes.mjs` / fog + `canSee`). Don’t “fix” wall self-fog by showing the whole square footprint again.

---

## Combat & spells (short)

- Exploration = free move; combat when engaged; shared consecutive party initiatives with **per-character** budgets.
- Committed rolls live in `battle.actionEvents`; presentation must not re-roll.
- Spell lookup: enabled user/room override → built-in library → legacy fallbacks. Built-ins are **not** copied into room snapshots.
- Dominate, reactions, zones, summons: see `dominate.mjs`, `reactions.mjs`, `custom-spells.mjs`, `SPELL_ENGINE.md`.
- When changing spell/attack **clips, mapping, credits, hue/keying**, also update the matching **local** gallery (`spell-fx-gallery.mjs` / `attack-fx-gallery.mjs`), bump `v=blfxN`, and keep alpha compositing for keyed BLFX/WebM. Galleries stay local-only.

---

## Multiplayer / accounts

- Room ID = invite. One canonical `state.battle` across maps; NPCs use `sceneKey`; scenes hold walls/fog/zones/arrivals.
- Writes are revisioned; retry conflicts only while actor + budget still match.
- Deletion: creator cookie + server hash only — never public player id.
- Google: `GOOGLE_CLIENT_ID` on Pages; worker verifies; guest mode remains.
- Voice: `drizzle/0007_session_voice.sql`, TURN caps in wrangler vars; speaking HUD left-bottom on stage.

---

## Agent working rules (project-specific)

1. **Edit `dist/` source**, then `node scripts/build.mjs` before deploy. Don’t hand-edit only `dist/client/` as source of truth.
2. **Deploy only when the user asks** (or an explicit standing preference). Production command above; needs Pages auth / approval.
3. **Don’t commit** animation binaries, `vendor/`, or this `AGENT_CONTEXT.md`.
4. Prefer **small focused diffs**; match existing vanilla ESM style (often dense one-liners in play/combat).
5. Run **relevant** `scripts/test-*.mjs` after rules/UI contract changes.
6. Frontend play: keep board readable; avoid cluttering the first viewport on mobile.
7. User date in prompts is authoritative for “today”.

---

## Common commands

```sh
python3 scripts/serve.py
node scripts/build.mjs
node scripts/test-spell-engine.mjs
node scripts/test-action-events.mjs
node scripts/test-room-campaign.mjs
npx wrangler pages deploy dist/client --project-name wayfarer-vtt --branch main --commit-dirty=true
```

Rebuild indexes from a newer 5etools ZIP: `scripts/build-catalog.py`, `build-rules.py`, `build-character-rules.py`.

---

## Known gaps / caution

- Not every PHB/XGE spell or class feature is automated; check `supportedSpell` / hotbar reasons.
- Foundry import is selective data binding — module scripts do not run.
- Baked walls are drafts (`blockMovement` often off for inferred geometry).
- AI wall forecast needs visual review; don’t treat as authoritative.
- `WAYFARER_EXPLAINED.md` / older context can describe pre-compact HUD or pre-toast story — verify against `play.mjs` / `game-screen.mjs` / `adventure-story.mjs`.

---

## Recent UX deltas to preserve

- Compact actions sheet + aim banner flow.
- One-finger pan / two-finger pinch.
- Chat toast HUD + story toast HUD (don’t obscure center map; story centered-bottom, chat right, voice left).
- Nested action-event flush order (concentration after attack).
- Mobile dashboard/header typography not oversized.
