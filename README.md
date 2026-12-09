# print-gutter

**Your puzzle or text disappears into the binding.** You export a book as a PDF with the same margin on every page, bind it, and the inner column ends up under the comb, the punch holes or the glue. Fixing it normally means re-laying out the book.

print-gutter fixes the PDF you already have: it adds **mirrored binding margins** and then **measures the output** to check every page.

![Before: content sits inside the 18 mm binding strip (red). After: the strip is clear on the correct side of each page (green).](examples/before-after.png)

- Odd pages get the wide margin on the left, even pages on the right
- One scale for the whole book, so pages stay consistent; content is never enlarged
- Writes `<name>_gutter.pdf`; your original is never modified
- Runs on your computer. Nothing is uploaded
- Works as a plain command or as a Claude Code skill

## Requirements
- Node.js 22.18 or newer
- poppler: macOS `brew install poppler` · Debian/Ubuntu `sudo apt install poppler-utils` · Windows: install a poppler build, then add its `bin` folder to PATH or set `POPPLER_BIN`

Tested on macOS. Linux and Windows are not tested yet.

## Install
Download or clone this repository, then in its folder:
```bash
npm install
```
To use it as a Claude Code skill, put the folder at `~/.claude/skills/print-gutter` and run `npm install` there. Then ask Claude: *"add gutter margins to book.pdf"*.

## Try it
```bash
node scripts/fix.ts examples/sample.pdf
```
```
PASS examples/sample_gutter.pdf
pages 6 · scale 92.1% · margins in/out/top/bottom 18/10/10/12 mm
```
Input: [examples/sample.pdf](examples/sample.pdf) · Output: [examples/sample_gutter.pdf](examples/sample_gutter.pdf)

## Use
```bash
node scripts/fix.ts book.pdf --inside 18 --outside 10 --top 10 --bottom 12 --out book_bound.pdf
```
Margins are in millimetres. The defaults are a starting point for comb or spiral binding. Use your printer's numbers if you have them, print one sheet double-sided at 100% (Actual size), bind it and check before printing the whole book.

## Limits
- All pages must be the same size; rotated pages and offset MediaBoxes are rejected
- Links, bookmarks and form fields are not carried over
- Very light content (close to white) is not counted as ink
- Not designed for full-bleed artwork books
- It does **not** certify a file for any publisher or printer

## Tests
```bash
npm test
```

## Licence
MIT (see [LICENSE](LICENSE)). Dependency: [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT) and its dependencies (MIT, Zlib, 0BSD), installed by npm and not bundled here. poppler (GPL) is a separate program you install yourself; this project only runs it and does not include it.
