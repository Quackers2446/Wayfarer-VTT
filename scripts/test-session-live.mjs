import assert from "node:assert/strict";
import { sessionLiveUrl } from "../dist/session-live.mjs";

// jsdom-free: patch location for the URL helper.
globalThis.location = { protocol: "https:", host: "wayfarer-vtt.pages.dev" };

const url = sessionLiveUrl("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "ffffffff-1111-2222-3333-444444444444");
assert.match(url, /^wss:\/\/wayfarer-vtt\.pages\.dev\/api\/sessions\/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee\/live\?/);
assert.match(url, /controller=ffffffff-1111-2222-3333-444444444444/);

globalThis.location = { protocol: "http:", host: "localhost:8788" };
assert.match(sessionLiveUrl("aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "ffffffff-1111-2222-3333-444444444444"), /^ws:\/\/localhost:8788\//);

console.log("test-session-live: ok");
