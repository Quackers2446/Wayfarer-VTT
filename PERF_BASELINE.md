# Co-op combat performance baseline

Phase 0 of [COOP_COMBAT_PERFORMANCE_PLAN.md](COOP_COMBAT_PERFORMANCE_PLAN.md). Record the same six-player fight before each phase so the numbers are comparable.

## Quick path (no server logging)

1. Deploy this build, then open the room on the machine being measured as `https://wayfarer-vtt.pages.dev/?perf#game/<room-id>`. Leave the other players on the normal URL; only the measured client needs the overlay.
2. Build the encounter described under [Scenario](#scenario), then click **Reset** in the overlay.
3. Run the six scripted beats, then click **Save**. The downloaded JSON already contains counters, timings, frame p95, and the largest state message.
4. Move it to `perf-runs/desktop-normal.json` and summarize:
   ```bash
   node scripts/perf-summarize.mjs \
     --snapshot perf-runs/desktop-normal.json \
     --label "Desktop normal" --device Desktop --network "No throttling" \
     --input-p50 42 --input-p95 88 --ally-p50 210 --ally-p95 640 \
     --cue-p50 60 --cue-p95 120 --conflicts 0 \
     --append PERF_BASELINE.md
   ```
   Only the four manual timings and the conflict count need to be measured by hand; omit `--fanout` unless server logging is on.
5. Repeat for desktop throttled, mobile normal, and mobile throttled.

## Capturing a run

1. Open the play screen with `?perf` appended to the URL, or run `localStorage.setItem("wayfarer-perf-v1", "1")` and reload. The overlay appears bottom-right.
2. At the end of the run click **Save** in the overlay to download `perf-<timestamp>.json` with every counter, byte total, percentile, animation-frame p95, and the largest received state message. **Reset** clears the run; **×** disables the overlay. (The console equivalent is `import("./perf.mjs").then(module => module.savePerfSnapshot())`.)
3. Frame sampling starts automatically with instrumentation. Gaps over 250 ms (tab hidden, menu open) are ignored, so the frame p95 describes gameplay; the buffer holds roughly the last five minutes. Save promptly after the burst so later idle frames do not dilute it.
4. Optional: for server-side fanout timing and a D1-read confirmation, set the RoomSync `PERF_LOG` variable to `1` for the test deployment. Each state notify logs one JSON line:
   ```json
   {"perf":"room-sync","sessionId":"…","kind":"state","revision":42,"d1Reads":1,"bytes":…,"ms":…}
   ```
   Payload-size percentiles already come from the client's received `state` messages, so the log is only needed for the `fanout ms` and D1 rows.
5. Record D1 reads and fanout timings from those lines when enabled; record client counters and timings from the overlay and the saved snapshot.
6. Profile camera panning by dragging across a large fogged map for several seconds, then saving the snapshot. `cameraScrollReuseDrag` counts drag frames served from the baked pan buffer; `cameraRerasterDrag` and `boardPanRebuild` count frames that ran out of cached pixels and had to redraw artwork and fog. A token move should add only `cameraOverlayRepaint` paints; when the slide ends, paint callbacks must stop even while the distance label is still visible.
7. The saved snapshot's `samples.stateBytes.max` is the largest state message received, which stands in for the largest fogged snapshot; no extra step is needed. To spot-check a specific moment, run this in the console and compare with the live message limit:
   ```js
   const id = location.hash.split("/").pop();
   const { revision, state, hasArtwork } = await (await fetch(`/api/sessions/${id}`)).json();
   new TextEncoder().encode(JSON.stringify({ type: "state", revision, state, map: state.currentMap, hasArtwork })).length;
   ```

## Summarize a run

```bash
node scripts/perf-summarize.mjs \
  --snapshot perf-runs/desktop-normal.json \
  --fanout perf-runs/desktop-normal-room-sync.log \
  --label "Desktop normal" --device Desktop --network "No throttling" \
  --input-p50 42 --input-p95 88 \
  --ally-p50 210 --ally-p95 640 \
  --cue-p50 60 --cue-p95 120 --conflicts 0
```

The snapshot already carries the frame p95 and state size, so those need no flags; `--frame-p95` and `--snapshot-bytes` override them when you measure differently. The command prints the results table, writes `perf-runs/<label>-summary.json`, and accepts `--out <file>` or `--append <file>` for a markdown results log. `--json` prints the structured summary instead.

## Scenario

Run the same encounter on desktop and mobile, once with normal networking and once throttled (Fast 3G or equivalent). Record the device, browser, viewport, map, party composition, and throttle preset.

Scripted beats:

1. Six players in one encounter on a large fogged map; one player keeps panning while the others act.
2. A shared initiative block where two allies move and attack at nearly the same time.
3. A multiattack against a wounded target.
4. A spell with a persistent effect (zone or ongoing damage).
5. Several enemies moving together, then an opportunity attack during a move.
6. A reconnect mid-dice-cue.

Do not adjust party size, map, or zoom between phases.

## Metrics

| Metric | Source |
|---|---|
| Input to first visible movement | Manual stopwatch or `perfMark`/`perfSince` around the move and its first paint |
| Action to ally-visible result | Timestamp of the save versus the ally's cue render (screen recording, frame-stepped) |
| Cue to visible damage | Screen recording frame delta |
| Frame time during bursts | DevTools Performance panel, 95th percentile over the burst window |
| Full-screen replacements | `redraw` counter |
| Camera recreations | `camera` counter |
| Canvas initializations | `canvas` counter |
| Camera pan-buffer reuse / reraster | `cameraScrollReuse`, `cameraOverlayRepaint`, `cameraReraster` counters; `*Drag` variants isolate active gestures |
| Artwork/fog rebuilds per paint | `boardPanRebuild` (pan buffer ran out) and `boardKeyRebuild` (state/art/fog changed) counters |
| Board background cache reuse | `boardCacheHit` / `boardCacheMiss` counters |
| State-apply cost | `applyState` timing p50/p95 |
| Paint cost | `paint` timing p50/p95 |
| Cue-sync cost | `cues` timing p50/p95 |
| WebSocket payload | `wsBytes`, `wsMessages` counters plus RoomSync `bytes` |
| Save payload | `saveBytes`, `saves` counters |
| D1 reads attributable to fanout | RoomSync `d1Reads` log lines |
| Save conflicts | Console/network 409 count |

Cold-start RoomSync snapshots are included in payload percentiles.

## Baseline (not yet captured)

| Measure | Desktop normal | Desktop throttled | Mobile normal | Mobile throttled |
|---|---|---|---|---|
| Input → visible movement p50 / p95 | | | | |
| Action → ally-visible p50 / p95 | | | | |
| Cue → damage p50 / p95 | | | | |
| Frame time p95 during burst | | | | |
| `redraw` per remote update | | | | |
| `camera` per remote update | | | | |
| `canvas` per remote update | | | | |
| `applyState` p50 / p95 | | | | |
| `paint` p50 / p95 | | | | |
| Camera rerasters during drag / total | | | | |
| Camera scroll reuse during drag | | | | |
| Board rebuilds (pan / state) | | | | |
| `cues` p50 / p95 | | | | |
| Broadcast bytes median / p95 | | | | |
| Save bytes median / p95 | | | | |
| D1 reads per fanout | | | | |
| Save conflicts in 100 forced conflicts | | | | |
| Largest fogged snapshot (bytes) | | | | |

## Phase 2 gate (fanout without D1 re-read)

Room saves notify RoomSync with the committed `state`, `revision`, and `hasArtwork`. Ordinary combat fanout therefore records `d1Reads: 0`. Join and reconnect still load a full snapshot from D1. Only a room-wide broadcast advances RoomSync’s broadcast revision; a per-socket join snapshot must not, or a racing save notify for the same revision is dropped and peers still on the previous revision never catch up.

Save caps are `768 KiB` state and `512 KiB` map in `worker/session.mjs`. The live fanout message includes `state` and also `map: state.currentMap`, so a max-cap envelope is about **1.13 MiB** — above 1 MiB once the map is duplicated. Cloudflare documents a **32 MiB received-message** WebSocket limit for Durable Objects; that bound is the Phase 2 headroom check. Outbound send size is not given a separate documented cap.

## Phase 3 (versioned patches)

Ordinary combat fanout uses in-memory `state-patch-v1` patches when RoomSync has a baseline and the new revision is consecutive and representable. Cold starts, nonconsecutive revisions, map/roster/world changes, and unsupported clients still receive full `state` snapshots. Clients advertise `state-patch-v1` on hello, apply patches only at the matching base revision, and recover over HTTP when a gap appears. Patch fallback snapshots are counted in RoomSync `PERF_LOG` via `fallback`.

## Phase 4 (shared-turn commands)

Movement, attack, spell, and end-turn saves can carry an immutable `command` envelope (`id`, `createdAt`, intent). The Worker commits state and a `session_commands` receipt in one D1 batch keyed by `(session_id, controller, command_id)`. Matching retries replay the receipt ack without advancing revision; conflicting intent reuse is rejected. Clients generate the command once outside `interact()` retries, clear local prediction when a newer committed snapshot arrives mid-save, rebase `409` conflicts from the newest committed snapshot already held locally (so a delayed older conflict cannot rewind past live state), and keep late acks from rewinding ahead-of-ack state. Initiative chrome derives **Ready** / **Acting** / **Done** from committed `canTakeTurn`, `battle.movement` / `battle.classReaction`, and `battle.sharedEnded`. Apply `drizzle/0014_session_commands.sql` before rollout.

## After each phase

Repeat the same scenario and append a column or table per phase. Revisit the targets in the plan only after the baseline exists.

## Tactical previews and co-op pings

Local built-client run on December 3, 2026. Headless Chrome 158 on an Apple M2 with macOS 15.1.1 served `dist/client` over loopback. The fixture placed six party members and one hostile on the fog-enabled practice yard. Both runs traversed the same cells at fit zoom and used the `?perf` counters. The compact viewport used Chrome device emulation. The room transport supplied local WebSocket fixtures, including an AC change and a wall change while the pointer stayed on the target. It also exercised movement and Fireball aim ghosts.

| Measure | Desktop, 1440 × 900, DPR 1 | Compact, 390 × 844, DPR 3 |
|---|---:|---:|
| Movement hover samples | 96 | 80 |
| Hover handler and overlay paint p50 / p95 | 1.8 / 3.7 ms | 1.5 / 5.3 ms |
| Uncached movement evaluation p50 / p95 | 2.5 / 3.7 ms | 1.8 / 3.8 ms |
| Attack tap preview p50 / p95 (12 taps) | — | 1.2 / 1.5 ms |
| Frame gap p95 | 16.8 ms | 16.7 ms |
| Scenery cache rebuilds during hover | 0 | 0 |
| HTTP saves during previews and aim updates | 0 | 0 |

`tacticalHover` includes the hover handler and synchronous canvas paint. `tacticalMove` measures evaluation on a cache miss. Both hover runs were below the 20 ms p95 target for this fixture. The browser smoke check also exercised touch confirmation, enemy inspect, long-press pings, and Undo Move. The RoomSync regression used six in-party socket doubles and seats in another party and on another Yawning Portal floor, with D1 access set to fail on any ephemeral call.

## Sensory polish and dynamic lighting

The built client ran the same six-character practice-yard fixture and compact Chrome 158 emulation (390 × 844, DPR 3). The authored run enabled fog, a wall-clipped light source, and a bright ambient level so the same combat and targeting sequence remained playable. Samples come from the instrumented hover pass and 12 attack taps.

| Measure | Legacy lighting | Authored lighting |
|---|---:|---:|
| Hover handler and overlay paint p95 | 3.2 ms | 3.7 ms |
| Attack tap preview p95 | 1.3 ms | 1.4 ms |
| Frame gap p95 | 16.7 ms | 16.8 ms |
| Scenery cache rebuilds during hover | 0 | 0 |
| HTTP saves during previews | 0 | 0 |

The authored run recorded one frame gap of 33.3 ms. This was an emulated 60 Hz run on an Apple M2. Compact touch devices skip idle flicker redraws while motion and input frames still render the lighting. Separate built-browser checks exercised Cragmaw torch lighting and dropping, Yawning Portal fixtures, lazy ambience, volume persistence, and dice collision samples.
