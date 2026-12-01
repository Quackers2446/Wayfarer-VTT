# Co-op combat performance plan

Make the board feel responsive while several players move, attack, and cast spells in the same encounter. Keep the existing rules engine authoritative and preserve the timing of reactions, damage, and turn changes.

## Baseline

Record a six-player fight on a large fogged map before changing the renderer or sync protocol. Include simultaneous allied turns, a multiattack, a spell with a persistent effect, several enemies moving together, and one player panning while everyone else acts. Repeat on desktop and mobile, with normal and throttled networking.

Measure input to first visible movement, action to ally-visible result, frame time during bursts, full screen rebuilds, room save conflicts, bytes sent per action, and D1 reads per action. Record median and 95th-percentile timings across the same scenario after each phase. These are baseline measurements to collect during implementation.

## 1. Keep the combat screen mounted

- Keep the board canvases, camera, chat, and animation layers mounted during routine room updates. Reuse the artwork and fog caches already in the renderer. Update only the parts that changed, such as token positions, HP, initiative, and available actions.
- Split state application from rendering. Apply remote token updates while the local player is panning or zooming. Preserve the camera position, active gesture, focus, and chat and activity scroll positions.
- Coalesce visual updates into animation frames. Rebuild the board when the map or grid geometry changes. Update health bars directly when damage is revealed so a hit does not trigger a full screen rebuild.
- Verify that map and token images stay sharp at the same zoom levels. Profile fog separately before changing its resolution or update cadence.

Start here. This phase removes routine camera teardown without changing the room protocol. Main entry points are [play.mjs](dist/play.mjs), [game-screen.mjs](dist/game-screen.mjs), [map-camera.mjs](dist/map-camera.mjs), and [grid-view.mjs](dist/grid-view.mjs).

## 2. Make shared turns responsive under latency

- Start with movement. Send a small command containing a stable command ID, the actor, the intended move, and the revision the client observed. Validate against current ownership, initiative, movement budget, occupancy, walls, and pending reactions.
- Start legal-looking movement locally. Reconcile to the confirmed path or stop at the authoritative position if an ally moved into the destination or a reaction interrupts. Keep intermediate movement feedback separate from committed position and resource changes.
- Process independent commands from allies in shared initiative against the latest state. Serialize decisions that touch the same square, target, or reaction window. A retry must reuse the command ID and must spend resources and apply effects only once.
- Extend the command path to attacks, spellcasts, and end turn once movement is stable. Acknowledge input immediately and play dice and effects from the confirmed outcome.
- Show **Ready**, **Acting**, or **Done** on allied initiative portraits during shared turns. Identify who has a pending reaction so the group can see what the game is waiting for.

Main entry points are [play.mjs](dist/play.mjs), [combat.mjs](dist/combat.mjs), and [session.mjs](worker/session.mjs).

## 3. Send smaller updates through RoomSync

- Carry the committed revision and changed fields to RoomSync after a successful save. Start with token movement, HP, conditions, and turn state. Preserve action event IDs so animation and log entries play once.
- Apply a change only when its base revision matches the client’s current revision. Send a full snapshot for initial join, reconnect, a revision gap, or a map transition that needs it.
- Reuse committed data for live fanout so RoomSync can avoid reading the entire save back from D1 on ordinary combat updates. Keep D1 persistence and the existing compatibility path during rollout.
- Compare payload bytes, D1 reads, and action-to-ally latency with the baseline before extending the update format to other features.

Main entry points are [session.mjs](worker/session.mjs), [room-sync.mjs](worker/room-sync.mjs), and [session-live.mjs](dist/session-live.mjs).

## 4. Keep combat animation readable at co-op speed

- Keep full dice animation for a player’s own important rolls. Present routine allied rolls through brief cues with the result and keep the full breakdown in the activity log.
- Overlap independent enemy movements and effects. Preserve the sequence when an attack depends on movement, a reaction, or a previous hit.
- Reveal HP and defeated state at the hit or final roll. Give critical hits, reaction prompts, and knockouts more time and prominence without holding up unrelated animations.
- Stress-test a burst of several attacks. Confirm that the log keeps its place and that damage and defeat cues appear once.

Main entry points are [combat-cues.mjs](dist/combat-cues.mjs) and [token-motion.mjs](dist/token-motion.mjs).

## Release checks

- Keep a pan or zoom gesture active through another player’s move, attack, spell, and turn end. The camera and focused controls should stay in place.
- Have two allies move and attack at nearly the same time. Test independent actions, movement into the same square, and an opportunity attack that interrupts a move.
- Force one client to reconnect mid-fight. Confirm the snapshot restores initiative, positions, HP, reactions, and spell zones without duplicate damage, spending, or cues.
- Repeat the baseline fight on the same map and devices. Report which phase improved input response, frame time, and remote update latency.

[Chrome DevTools runtime performance profiling](https://developer.chrome.com/docs/devtools/performance/)
