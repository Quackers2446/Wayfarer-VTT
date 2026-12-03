# Co-op combat performance plan

Make the board feel responsive while several players move, attack, and cast spells in the same encounter. Preserve the existing rules and the timing of reactions, damage reveals, and turn changes. Measure rendering and network improvements separately from the ability to accept simultaneous allied actions.

## 0. Instrument and capture a baseline

Before changing the renderer or sync protocol, record a six-player fight on a large fogged map. Include simultaneous allied turns, a multiattack, a spell with a persistent effect, several enemies moving together, and one player panning while everyone else acts. Run the same scenario on desktop and mobile with normal and throttled networking. Record the map, browser, device, and throttling settings so the baseline can be repeated.

Use opt-in timing marks around room state application, `redraw()`, `paintBoard()`, and cue processing. Count calls to `redraw()` and `createCamera()`, and count canvas initializations. Record input to first visible movement, action to ally-visible result, cue to visible damage, frame time during bursts, room save conflicts, payload bytes per action, and D1 reads attributable to fanout. Keep instrumentation separate from changes to normal game behavior.

Commit the measured results in `PERF_BASELINE.md` with the scenario, map, devices, browsers, network throttling, and counters. Record median and 95th-percentile timings after each phase using the same setup. Measure the serialized UTF-8 size of the largest representative fogged-map snapshot, including the WebSocket message envelope. Verify it fits the smallest applicable message limit with headroom before enabling Phase 2 fanout.

## 1. Keep the combat screen mounted

- Extend the partial update pattern in `syncGameFlyout()`. Keep the board canvases, camera, chat, and animation layers mounted through routine updates. Patch token positions, HP, initiative, and available actions where they appear.
- Separate room state application from rendering. Update remote tokens during a local pan or zoom without interrupting the gesture. Add an `onGestureEnd` callback to `createCamera()` in `map-camera.mjs`. Fire it once when the active pan or pinch ends or is canceled. Wire it to `flushPendingTableState()` in `play.mjs` to replace the 40 ms pending-update retry timer. Keep the save-completion flush for updates deferred by an in-flight save.
- Separate pointer previews, connection notifications, and action feedback. Clear feedback when its underlying action or target changes. An ally's movement should preserve an unrelated local error or targeting preview.
- Keep the activity log mounted and append by action-event ID or log watermark. Bound its DOM history and retain the visible entry while someone reads earlier events. Refresh the Story panel when its story data changes.
- Coalesce visual updates into animation frames. Rebuild the board for a map or grid geometry change. Update health bars when damage is revealed and keep existing artwork and fog caches. Verify that images stay sharp at the same zoom levels.

Routine remote updates should cause zero full-screen replacements, canvas reinitializations, or camera recreations. Use [play.mjs](dist/play.mjs), [game-screen.mjs](dist/game-screen.mjs), [map-camera.mjs](dist/map-camera.mjs), and [grid-view.mjs](dist/grid-view.mjs).

## 2. Remove the redundant D1 fanout read

- After a successful save, have the Worker provide RoomSync with the committed, client-visible state and its room revision for the existing full snapshot broadcast. Command receipts are private records in a separate table. They are outside the snapshot and patch base. Preserve revision checks for out-of-order notifications and keep full snapshot recovery for join and reconnect. Before rollout, confirm the largest fogged-map snapshot fits the live message path using the Phase 0 measurement.
- Compare D1 reads per notify, payload bytes, and action-to-ally latency with the baseline. Complete this phase independently of any patch protocol.

Use [session.mjs](worker/session.mjs), [room-sync.mjs](worker/room-sync.mjs), and [session-live.mjs](dist/session-live.mjs).

## 3. Add versioned patches if full broadcasts exceed the budget

Use the measured six-player run after Phase 2. Implement patches if the p95 full broadcast for ordinary combat updates exceeds 32 KB. Otherwise, keep the snapshot protocol and close this phase.

- Compute patches in RoomSync. Use its last broadcast client-visible state and revision as the base, and use the newly committed state and revision supplied by the Phase 2 save notification as the result. Ignore stale or duplicate notifications. Send a full snapshot from the notification and reset the baseline when RoomSync is cold, the base is missing, revisions are nonconsecutive, or a patch cannot represent the update. Keep the baseline in memory for the lifetime of the RoomSync instance. After hibernation or restart, the first accepted notification sends a full snapshot and seeds the new baseline. This adds zero D1 reads and zero Durable Object storage writes for patch generation. Count these fallback snapshots and include their bytes in the Phase 3 payload percentiles.
- Use an explicit `set` operation for scalar and object paths, addressing actors by stable ID, and a `remove` operation for fields that disappear. A field such as an actor’s conditions can be replaced as one value. Use a distinct append-by-ID operation for action events, with an explicit trim watermark when bounded history evicts old entries. Apply each event ID at most once. Start with movement, HP, conditions, turn state, shared-turn readiness, pending reaction ownership, and action events. Command authorization stays in the rules and save path.
- Advertise protocol support on connection. Use a versioned `patch` message with `fromRevision` and `toRevision`. Apply it only when the base matches the client's current revision. Retain the existing `state` snapshot for older clients, join, reconnect, and map transitions.
- Apply deferred patches in revision order. If a patch starts ahead of the applied revision, discard the deferred chain and call the existing `readSession(roomId)` without a revision to fetch a full snapshot over HTTP. Allow one recovery fetch at a time per room. While it runs, hold arriving patches for replay from the snapshot revision. Discard the response if the client has switched rooms or already applied a newer revision. Drop buffered patches covered by the applied revision, replay the contiguous chain, and fetch again only if a gap remains. Ignore patches at or below the applied revision. Track recovery reads separately from ordinary fanout. The existing latest-update-only buffer can continue to coalesce full snapshots.
- Keep action event IDs stable across patches and snapshots. Track event progress for the current room so resync does not replay cues already shown. On a fresh join, initialize the watermark to the latest event in the snapshot. On reconnect or gap recovery, preserve the watermark for the same event stream and clear it when switching rooms or when the stream genuinely resets.
- When per-viewer projection exists, compute both snapshots and patches from the same projected state. Keep the broadcast baseline per visibility scope and send a fresh snapshot when the scope changes. Verify that a patch exposes no hidden details beyond what the equivalent snapshot exposes. Keep presentation gated so early arrival of HP data does not reveal damage before its cue.

## 4. Make shared turns responsive under latency

### 4a. Movement, retries, and command receipts

- Keep the existing D1 compare-and-swap path with client rebase on `409`. The first valid save that commits wins. Allies converge on the same committed revision. Independent moves can rebase and succeed. For contested moves, revalidate the destination and path against the latest state, including occupancy, walls, the movement budget, initiative, and pending reactions. If the move is no longer legal, explain the specific conflict. There is no fixed ordering guarantee for simultaneous commands. Revisit a RoomSync single-writer queue only if the contested-square benchmark shows clients failing to converge or retry rates making shared turns feel slow.
- Generate the command ID and creation time once, before the first send and outside `interact()`'s retry recursion. Keep them, the actor, and the requested movement together as immutable intent. A retry may change the observed revision and recompute the legal path while preserving the same command ID and requested movement.
- A valid-looking move can start visually while the save is pending. If a newer full snapshot arrives before the acknowledgment, use the snapshot for committed position, resources, fog, and reactions. Clear the local prediction. If the intent is still pending, check its receipt before deciding whether to rebase and resend the same intent or drop it because the move is no longer legal. Late acknowledgments must not rewind committed state.
- Add `drizzle/0014_session_commands.sql` with a nullable internal `command_commit_token` on `game_sessions` and a `session_commands` table with a unique key on `(session_id, controller, command_id)` and an index on `expires_at`. Store the SHA-256 digest of the UTF-8 encoding of the validated immutable intent, the resulting revision, the expiry timestamp, and an acknowledgment of at most 256 bytes. Encode version 1 intent as compact JSON with object keys sorted recursively by Unicode code point, including nested coordinates and action parameters. Use validated JSON primitives with normalized grid coordinates, omit absent optional fields consistently, and preserve array order. Include the format version, action, actor, immutable creation timestamp, requested movement or destination, and chosen targets and other immutable action parameters. Exclude the observed revision and recomputed path. Keep raw intent, receipts, and the attempt token out of the acknowledgment and fanout. Add receipt cleanup to the room-deletion batch using the same room and revision guard as the other dependent rows. Receipt reads and expiry cleanup do not advance the room revision.
- Run the update and insert in one transactional `env.DB.batch()`. Generate a fresh server-side token for each database attempt. Bind the expected revision in the update and bind the expected revision plus one and the same token in the insert. Another save can already have advanced the room to that next revision, so the insert must match this attempt's token too. [D1 atomic batch behavior](https://developers.cloudflare.com/d1/worker-api/d1-database/#multi-write-atomic-batch)

  ```sql
  UPDATE game_sessions
  SET state = ?, revision = revision + 1, command_commit_token = ?
  WHERE id = ? AND revision = ?;

  INSERT INTO session_commands
    (session_id, controller, command_id, fingerprint, result_revision, ack, expires_at)
  SELECT id, ?, ?, ?, revision, ?, ?
  FROM game_sessions
  WHERE id = ? AND revision = ? AND command_commit_token = ?;
  ```

- Use a plain insert so a duplicate receipt key aborts the batch and rolls back the room update. On that constraint failure, read the existing receipt and return its acknowledgment if the fingerprint matches. For successful batches, check `results[0].meta.changes` and `results[1].meta.changes`. A result of one row each confirms the new commit. A result of zero rows each means the compare-and-swap lost. Look for a matching receipt before returning `409` with current state. Treat any other count combination as an invariant failure.
- Use a two-minute retry window and a 60-second clock-skew allowance. Encode the creation timestamp in the command ID alongside a random UUID and require it to match the intent timestamp. Compare that timestamp with server time. Reject timestamps more than 60 seconds ahead and reject expired commands at or after `createdAt + 120_000 + 60_000` milliseconds, even after cleanup. Set `expires_at` to that same cutoff so cleanup cannot remove a receipt while its command can still be retried. Refresh the room before accepting a new attempt with a fresh ID. Do not evict a live receipt to make space. If needed, bound receipt volume with an admission limit on new commands. Treat reuse of a command ID with different intent as an error.

### 4b. Attacks, spells, and end turn

- Extend the validated command path after movement is stable. Acknowledge accepted input immediately and present rolls and effects from the confirmed result. Preserve turn completion, reaction pauses, and per-character resource accounting during shared initiative.
- Derive **Ready**, **Acting**, and **Done** from committed battle state. Use shared-turn eligibility for **Ready**, committed `battle.movement.actor` and `battle.classReaction.actor` for **Acting**, and `battle.sharedEnded[actor.id]` for **Done**. Show whose committed class reaction is pending. The interactive `reactionPause` stays client-local, and immediate actions can resolve without a lasting **Acting** state. Include the committed fields in Phase 3 patches if they ship.

Use [play.mjs](dist/play.mjs), [combat.mjs](dist/combat.mjs), and [session.mjs](worker/session.mjs).

## 5. Keep animations readable at co-op speed

- Build on the existing cue backlog compression, batched movement paths, and coalesced board paints. Keep full dice animation for a player's own important rolls. Show routine allied rolls as compact cues with full breakdowns in the log.
- Overlap independent enemy movements and effects. Preserve dependencies between movement, reactions, attacks, and damage. Give critical hits, reaction prompts, and knockouts more prominence without delaying unrelated cues.
- Keep HP and defeated-state reveals synchronized to impact or the final roll. Verify that each cue appears once during bursts and resync.
- Treat the movement distance label as static content. Paint it with the token slide, keep it for its display window, and remove it with a timeout. Do not request animation frames just to redraw an unchanged label after the token stops.

Use [combat-cues.mjs](dist/combat-cues.mjs) and [token-motion.mjs](dist/token-motion.mjs).

## Release checks and initial targets

- Pan or zoom through a remote move, attack, spell, and turn end. Verify zero routine screen or camera rebuilds and stable focus, targeting feedback, chat, and log position. Release and cancel gestures and verify deferred updates flush once in both cases.
- Pan a large fogged map with `?perf` and verify `cameraScrollReuseDrag` covers most drag frames; `cameraRerasterDrag`/`boardPanRebuild` only appear when the pan buffer runs out, and `boardKeyRebuild` stays unchanged for camera-only movement. After a token stops, `paint` must stop even though its distance label is still visible.
- During an in-flight command save, receive a newer committed snapshot and verify exactly one board paint for that revision. A scheduled board-only frame and a soft redraw must never both run in the same frame.
- Submit two ally commands from the same revision. Test independent moves, a contested square, an opportunity attack interrupt, a newer snapshot arriving before the acknowledgment, and retries with the same command ID before and after expiry. Verify that everyone converges on the committed result regardless of which player wins the save, with zero double movement, damage, or resource spend over 100 forced conflicts.
- Test a losing compare-and-swap when the room already has the expected next revision, a duplicate receipt key after a successful guarded update, and deletion of a room with receipts. Verify the losing write creates no receipt, the duplicate rolls back the update, and room deletion removes its receipts. Verify equivalent intent with reordered object keys hashes identically, changed intent cannot reuse an ID, an expired ID cannot be replayed with a fresh timestamp, and timestamps on either side of the skew and expiration cutoffs behave as specified.
- If patches ship, start RoomSync without a baseline and verify the first notification sends a snapshot. Deliver out-of-order notifications, drop an intermediate patch, and verify a single HTTP recovery fetch while patches arrive. Reconnect during a dice cue. Verify snapshot recovery, restored initiative and spell zones, and no duplicate cue, damage, or resource spend. Verify that fogged updates follow the same visibility rules as snapshots.
- Compare the same six-player fight after each phase. Use the figures below as initial targets and revisit them after capturing the baseline.

| Measure | Initial target |
|---|---|
| Local input to visible movement | Median under 50 ms and p95 under 120 ms |
| Action to ally-visible result | Median under 250 ms on the normal network and p95 under 900 ms when throttled |
| Broadcast payload if patches ship | Median under 8 KB and p95 under 16 KB for ordinary combat updates |
| D1 reads for ordinary action fanout | Zero rereads of the saved room |
| Frame time during six-player bursts | p95 under 20 ms |

[Chrome DevTools runtime performance profiling](https://developer.chrome.com/docs/devtools/performance/)
