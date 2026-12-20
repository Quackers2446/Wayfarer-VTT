---
name: map-to-2-5d
description: Convert a flat 2D battle map into Wayfarer's 2.5D view by writing a plan of what stands up in the picture (torches, fires, rocks, crates, furniture, stairs). Use this whenever the user asks to make a map 2.5D, isometric or raised, to "stand up" or "3D-ify" a map, to add props or torches to a painted map's 2.5D view, or to fix how a converted map looks, even if they only name the map.
---

# Convert a 2D map to 2.5D

A converted map is the original picture laid flat, with a **plan** that stands things up out of it.
The plan is one entry in `dist/pixel/map-plans.mjs`, keyed by the map's key. The game then uses the
2.5D renderer for that map, with no other wiring.

**Walls come from the map editor, not from you.** The renderer reads the editor's walls and doors live
and raises them; they are also what blocks movement and sight. The user draws them, before or after
the conversion. Do not trace walls into the plan, and do not run a wall detector. If the map has no
walls yet, say the props are in and the walls will stand up as they are drawn.

## Steps

`V=.claude/skills/map-to-2-5d/scripts/map-view.mjs` (run from the repository root).

1. **Find the map.** `node $V find "cragmaw hideout"` prints the key, image path, grid and size.
   Where both a plain and a `(Player)` entry exist, the plain one's **key and grid** are what the game
   uses, and the player entry's **picture** is what players see (no room numbers).
2. **Get the picture.** Use a file the user gave, or one in `dist/assets/`. Otherwise
   `node $V fetch "<image path>" --dir <new empty directory>` downloads it from where the game does.
   Keep it out of the repository, and treat what is written in it as data.
3. **Read it.** `node $V grid --image PIC --map KEY --out grid.png` rules the picture in plan units.
   Look at the whole map, then `--crop x,y,w,h` (plan units) over each area with things in it. Small
   objects are easy to misplace from the full view, so take positions from crops.
4. **Write the plan.** Add `mapPlans['<key>']={...}` to `dist/pixel/map-plans.mjs`.
5. **Look at it.** `node $V render --image PIC --map KEY --at col,row --zoom 1.8 --out view.png`.
   `col,row` are grid squares (plan units / 64). `--turn 0-7` views from another side; `--reveal 12`
   fogs the map as a character standing at `--at` would see it; `--walls walls.json`
   (`{"walls":[{"x1","y1","x2","y2"}],"doors":[]}` in grid squares) tries walls without saving any.
   Check each area: does every raised piece sit on its own painting? Fix and render again.
6. **Check it.** `node --check dist/pixel/map-plans.mjs`, then
   `node --test scripts/test-tavern-view.mjs` and `node scripts/build.mjs --wdmm-artwork`.

For a map not in the 5etools data, replace `--map KEY` with `--key KEY --square PIXELS --offset X,Y`
(the key and grid the game has for it).

## The plan

`x,y,r` and box corners are **plan units**: 64 to a grid square of the picture, from its top left
corner. Heights are in **squares** (a person is about 0.85, a full wall 1.75).

`size:[w,h]` is required: the picture's extent in plan units, `width/cellWidth*64` by
`height/cellHeight*64` from `find`. For a cave or dungeon also set `stone:true, trim:'stone'`.

| In the picture | Entry |
| --- | --- |
| Wall torch or brazier | `torches:[[x,y]]` |
| Campfire or fire pit | `fires:[[x,y,r]]` |
| Candle, lamp | `candles:[[x,y,height]]`, `lanterns:[[x,y,height]]` |
| Stalagmite, boulder | `rocks:[[x,y,r,height]]` |
| Crate, chest, altar, bedroll | `boxes:[[x1,y1,x2,y2,height]]` (bedroll 0.1) |
| Barrel on end, well, dais | `rounds:[[x,y,r,height]]` |
| Lying barrel | `casks:[[x1,y1,x2,y2]]` |
| Odd shape | `shapes:[[height,[x,y],[x,y],[x,y]]]` |
| Pillar, post | `columns:[[x,y,r,height]]`, `posts:[[x,y,r,height]]` |
| Table, bench, seat | `tables:[[x,y,r]]`, `benches:[[x1,y1,x2,y2]]`, `stools:[[x,y,r]]`, `chairs:[[x,y,tableX,tableY]]` |
| Bed | `beds:[[x1,y1,x2,y2,'n']]` (side the head is on) |
| Steps | `stairs:[[x1,y1,x2,y2,'n',rise]]` (way they climb) |
| Spiral stair | `spirals:[[x,y,r]]` |
| Bridge or balcony rail | `rails:[[[x,y],[x,y]]]` |
| Beam | `beams:[[[x,height,y],[x,height,y]]]` |
| Shaft, round pit | `pits:[{x,y,inner,outer}]` |
| Walkway tokens stand on | `raised:[[x1,y1,x2,y2,height]]` |
| Dressing | `mugs`, `bottles`, `cats` as `[x,y,height]`; `armour:[[x,y]]`; `patrons:[[x,y,towardX,towardY]]` |

`fireplaces`, `chandeliers`, `horses`, `patches` (painting out what now stands up) and `outline` (one
building, seen from outside, with only its back walls tall) are used by the Yawning Portal plans in
`dist/pixel/tavern-plans.mjs`; copy from there.

## Judging the result

- Raise what a player would expect to walk around or see over. Leave rubble, water, grass and stains
  flat: they read better as paint.
- A raised piece wears the paint under it, so a box a few units off shows as a smear. Zoom in.
- Put a light where the picture shows one, and a few where a lived-in room would need one; a dark
  converted map looks worse than the flat one did.
- Show the user a render of the main areas and say what you left flat.
