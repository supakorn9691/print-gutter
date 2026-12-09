// End-to-end tests of the command: build small PDFs, run it, check the files it writes. Needs poppler.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { degrees, PDFDocument, rgb } from "pdf-lib";

const CLI = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "fix.ts");
const dir = mkdtempSync(join(tmpdir(), "gutter-test-"));
const run = (args: string[], env: Record<string, string> = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
const MM = 72 / 25.4;

/** A4 pages with a black frame `inset` mm from the edges. */
async function pdf(name: string, opts: { pages?: number; inset?: number; blank?: number[]; rotate?: boolean; mixed?: boolean } = {}) {
  const doc = await PDFDocument.create();
  const inset = (opts.inset ?? 6) * MM;
  for (let i = 1; i <= (opts.pages ?? 4); i++) {
    const [w, h] = opts.mixed && i === 2 ? [612, 792] : [595.28, 841.89];
    const page = doc.addPage([w, h]);
    if (opts.rotate) page.setRotation(degrees(90));
    if (!opts.blank?.includes(i)) page.drawRectangle({ x: inset, y: inset, width: w - 2 * inset, height: h - 2 * inset, borderWidth: 2, borderColor: rgb(0, 0, 0) });
  }
  const file = join(dir, name);
  writeFileSync(file, await doc.save());
  return file;
}

test("adds mirrored margins, keeps the page count and leaves the source alone", async () => {
  const src = await pdf("a.pdf", { pages: 4 });
  const original = readFileSync(src);
  const r = run([src]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^PASS /);
  assert.match(r.stdout, /pages 4 /);
  assert.ok(readFileSync(src).equals(original));
  const out = join(dir, "a_gutter.pdf");
  assert.equal((await PDFDocument.load(readFileSync(out))).getPageCount(), 4);
  // odd and even pages are shifted in opposite directions
  spawnSync("pdftoppm", ["-gray", "-r", "50", "-f", "1", "-l", "2", out, join(dir, "px")]);
  const leftInk = (n: number) => {
    const b = readFileSync(join(dir, `px-${n}.pgm`));
    const [, w, h] = b.subarray(0, 32).toString("latin1").match(/P5\s+(\d+)\s+(\d+)/)!.map(Number);
    const data = b.subarray(b.length - w * h);
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) if (data[y * w + x] < 200) return x;
    return w;
  };
  assert.ok(leftInk(1) > leftInk(2), "odd pages must have the wider left margin");
});

test("keeps blank pages", async () => {
  const r = run([await pdf("b.pdf", { pages: 3, blank: [2] })]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /pages 3 /);
});

test("shrinks content that does not fit", async () => {
  const r = run([await pdf("c.pdf", { inset: 2 }), "--inside", "30"]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /scale (8|9)\d\.\d%/);
});

for (const [name, make, args, message] of [
  ["refuses to overwrite the source", () => pdf("d.pdf"), (f: string) => [f, "--out", f], /overwrite the source/],
  ["rejects rotated pages", () => pdf("e.pdf", { rotate: true }), (f: string) => [f], /rotation not supported/],
  ["rejects mixed page sizes", () => pdf("f.pdf", { mixed: true }), (f: string) => [f], /different sizes/],
  ["rejects a book with nothing printed", () => pdf("g.pdf", { pages: 2, blank: [1, 2] }), (f: string) => [f], /no printed content/],
  ["rejects bad margins", () => pdf("h.pdf"), (f: string) => [f, "--inside", "abc"], /margins must be numbers/],
  ["rejects margins larger than the page", () => pdf("i.pdf"), (f: string) => [f, "--inside", "300"], /no room/],
] as const) {
  test(name, async () => {
    const r = run(args(await make()));
    assert.equal(r.status, 1);
    assert.match(r.stderr, message);
  });
}

test("explains how to install poppler when it is missing", async () => {
  const r = run([await pdf("j.pdf")], { POPPLER_BIN: join(dir, "nowhere") });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /Install poppler/);
  assert.ok(!existsSync(join(dir, "j_gutter.pdf")));
});
