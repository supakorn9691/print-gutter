---
name: print-gutter
description: Add mirrored binding (gutter) margins to an interior PDF before printing a bound book, and verify the result. Use when text or puzzles disappear into the spine, when a printer rejects inside margins, or before comb, spiral or glued binding.
---
# Print gutter

1. Ask for the PDF path. Ask for the margins in mm only if the user has a printer specification; otherwise use the defaults (inside 18, outside 10, top 10, bottom 12 — a starting point for comb or spiral binding).
2. First run in this folder: `npm install`.
3. Run `node scripts/fix.ts "<file.pdf>" --inside 18 --outside 10 --top 10 --bottom 12`.
4. Report PASS or FAIL, the scale percentage and the output path. The source file is not changed.
5. Tell the user to print one test sheet double-sided at 100% (Actual size) and bind it before printing the whole book.

Do not say the file meets any publisher's requirements. This tool only measures ink distance from the paper edges.
