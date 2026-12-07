---
name: wayfarer-wall-review
description: Visually review a Wayfarer WDMM Map Studio wall-trace export and return an importable patch for false interior walls. Use after the local wall cleanup, or when the user supplies a traced-wall screenshot to review.
---

# Review Wayfarer traced walls

In Map Studio, open **Walls / doors**, then **Preview traced walls → Clean up preview → Visual review → Export review**. The local pass handles obvious interior artifacts and small bends. The export supplies cropped pairs for the ambiguous interior loops.

1. Unpack the export with `node .agents/skills/wayfarer-wall-review/scripts/unpack-review.mjs <export.json> <scratch-directory>`. Open the resulting JPEGs. Artwork is on the left, with the candidate outline added on the right.
2. Remove a candidate when its outline encloses floor texture, a shadow, decoration, or a tonal patch inside the real wall. Keep continuous artwork boundaries that enclose blank rock or separate passages. Leave uncertain candidates in the draft. Review the supplied crops before requesting a larger map view.
3. Put the IDs of confidently false outlines in `remove` in the generated `wall-review-result.json`. Return the file for **Import review results** in the same preview. The editor applies it to generated segments alongside the existing walls and doors. **Add traced walls** and **Save template** are separate actions.

For a screenshot alone, identify the specific lines to select and delete in Edit mode. **C** expands a selection to its connected chain. **Delete** or **Backspace** removes the selection. For a tiny bend, compare both neighboring edges and adjust only the short section with a clear right-angle continuation in the art. Retain genuine diagonals and curves. A screenshot lacks the review ID needed for an importable patch.
