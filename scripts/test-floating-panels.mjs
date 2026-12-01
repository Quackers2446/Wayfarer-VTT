import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "dist/game.css"), "utf8");
const js = readFileSync(join(root, "dist/floating-panels.mjs"), "utf8");

assert.match(css, /\.game-social-dock\s*\{[^}]*inset:\s*8px\s+10px\s+48px\s+8px/s, "dock should span the play area");
assert.doesNotMatch(
  css.match(/\/\* Full play-area dock[\s\S]*?\.game-social-dock\s*\{[\s\S]*?\}/)?.[0] ?? "",
  /width:\s*min\(330px/,
  "primary dock rule should not pin to a 330px column"
);
assert.match(js, /defaultHeight/, "panel defaults should use a fixed height, not the full dock");
assert.match(js, /dock\.clientWidth-g\.width/, "drag should still clamp to the dock bounds");

console.log("floating-panels layout ok");
