# Wayfarer voice signaling plan

Use the existing RoomSync Durable Object to deliver WebRTC offers, answers, and ICE candidates. The normal WebSocket path should use zero D1 queries for voice signaling and voice presence after the player has joined. Keep spatial audio and peer-to-peer media working as they do today.

## Why this work matters

Production D1 Insights recorded roughly 4.15 million rows read in three hours across two voice signal cleanup queries. The current patch removes both scans from the per-candidate path and slows some reconnect attempts. RoomSync still writes every signal to D1. The HTTP fallback also writes presence and reads the roster for every signal. The client can reset its inbox cursor on a roster update and clear its reconnect backoff when it rebuilds a peer.

## 1. Stabilize the client and the existing fallback

- In `dist/spatial-voice.mjs`, use one retry schedule per remote controller for failed and stalled connections. Start around 8 seconds, add jitter, and cap the delay at 60 seconds. Preserve that state when rebuilding a peer. Clear it after a healthy connection, when the remote member leaves, or when the local player explicitly rejoins. Keep the existing single offer initiator per pair.
- Separate roster updates from inbox progress. Advance the HTTP replay cursor only after processing an ordered inbox response. Deduplicate deliveries by stable signal ID across both transports. Keep the same ID when resending a logical message. Associate candidates with the current negotiation so late candidates from a previous attempt cannot interfere.
- Reuse TURN credentials until their refresh window and share in-flight refresh requests. Preserve current TURN and direct-connect behavior.
- In `worker/session.mjs`, return a small acknowledgment for an HTTP signal and keep the roster lookup on the presence or inbox endpoints. Preserve the requirement that the sender has joined voice. Keep the current cleanup patch in place until the Durable Object path is verified.

## 2. Move signaling and live presence into RoomSync

- In `worker/room-sync.mjs`, relay a validated message directly to authenticated sockets for the target controller. Use the existing room and controller identity established during the WebSocket handshake. For HTTP requests, the Pages Worker continues to authorize the player and forwards the verified identity to the same room Durable Object.
- Keep joined state, mute, and deafen state in WebSocket attachments so a hibernation wake can rebuild the voice roster. Keep short-lived HTTP participant state in RoomSync as well. Publish a roster when someone joins, leaves, changes mute or deafen state, or times out. Handle duplicate tabs without announcing that a player left while another active voice socket remains.
- Use a bounded, expiring inbox in the existing SQLite-backed Durable Object for HTTP consumers and reconnect catch-up. Start with a 60-second expiry and explicit byte and message limits per recipient and room. Store an entry when replay is needed. For a healthy socket, deliver directly and renegotiate if the socket drops before delivery completes. Keep expiration and pruning in RoomSync on a shared cadence.
- Keep D1 as the source of truth for accounts, room membership, saved rooms, and chat. Keep voice media peer-to-peer and apply direction, distance falloff, and wall effects in the client.
- Measure first. If candidate traffic still dominates after the move, batch candidates for the same peer over a short window. Keep offers and answers immediate, preserve candidate order and the end-of-candidates marker, and cap the batch size.

## 3. Roll out in compatible stages

1. Run the existing voice and live session tests plus the regression checks below. Exercise both Pages and RoomSync locally with the D1 binding instrumented.
2. When approved for deployment, release the reconnect and cursor fixes with compatibility for the existing protocol.
3. Deploy the RoomSync Worker with support for both the current client protocol and the new internal HTTP forwarding. Then deploy the Pages Worker and client with `node scripts/build.mjs`. Use `worker/room-sync.wrangler.json` for RoomSync and `wrangler.json` for Pages.
4. Verify a real six-player room on the new path before retiring the legacy D1 voice tables. Keep the existing D1 fallback during rollout and rollback. If it stays in service, add and verify an index on `(session_id, sent_at)` for expiry, and on `(session_id, sequence)` if the count cap remains. Retire the old storage only after clients have moved over and the fallback has been exercised.

## Verification and acceptance

- Run `node scripts/test-spatial-voice.mjs` and `node scripts/test-session-live.mjs`. Add regression coverage for roster frames leaving the cursor alone, duplicate delivery across transports, bounded inbox expiry, retry state surviving a peer rebuild, and signal delivery reaching only the intended room member.
- In a six-player room, join everyone in close succession. Verify voice in both directions, mute and deafen, and spatial falloff while tokens move. Include Safari and Chromium. Exercise a relay-only connection where available.
- Drop one connection briefly, hold another offline long enough to hit the retry cap, and force one client to use HTTP fallback. Verify recovery, stale-message rejection, and no repeated roster fanout on ICE. Check that socket hibernation and a closed duplicate tab leave the roster correct.
- On the normal WebSocket path, assert zero D1 operations for voice signals or presence after authorization. Check that fallback traffic stays bounded and cannot trigger repeated D1 cleanup scans. Compare D1 rows read and written and RoomSync request volume against a baseline from the same six-player scenario.
- Count attempts, delivery failures, and fallback use. Keep ICE candidate contents and SDP out of logs.

## References

- [Cloudflare Durable Object WebSocket guidance](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
- [Cloudflare D1 analytics](https://developers.cloudflare.com/d1/observability/metrics-analytics/)
- [Cloudflare D1 index guidance](https://developers.cloudflare.com/d1/best-practices/use-indexes/)
