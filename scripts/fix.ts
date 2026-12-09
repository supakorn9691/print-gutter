// print-gutter: write a COPY of an interior PDF with mirrored binding margins, then measure the copy.
//   node scripts/fix.ts book.pdf [--inside 18 --outside 10 --top 10 --bottom 12] [--out file.pdf]
// Margins are millimetres. Page 1 is a right-hand page. The source file is never modified.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { applyGutter, isFullBleed, planGutter, PT_PER_MM, type TargetMargins } from "./gutter.ts";
import { edgesMm, inkBox, insideOutside, parsePgm, type EdgeMm } from "./ink.ts";

const { values: v, positionals } = parseArgs({
  allowPositionals: true,
  options: { inside: { type: "string", default: "18" }, outside: { type: "string", default: "10" }, top: { type: "string", default: "10" }, bottom: { type: "string", default: "12" }, out: { type: "string" } },
});

function run(tool: string, args: string[]): string {
  try {
    return execFileSync(process.env.POPPLER_BIN ? join(process.env.POPPLER_BIN, tool) : tool, args, { encoding: "utf8", maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "pipe"] });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") throw new Error(`${tool} not found. Install poppler, or set POPPLER_BIN to its bin folder (see README)`);
    throw e;
  }
}

function measure(pdf: string, dpi: number): (EdgeMm | null)[] {
  const dir = mkdtempSync(join(tmpdir(), "gutter-"));
  try {
    run("pdftoppm", ["-gray", "-r", String(dpi), pdf, join(dir, "p")]);
    const no = (f: string) => Number(f.match(/(\d+)\.pgm$/)?.[1]);
    return readdirSync(dir).filter((f) => f.endsWith(".pgm")).sort((a, b) => no(a) - no(b)).map((f) => {
      const img = parsePgm(readFileSync(join(dir, f)));
      const box = inkBox(img);
      return box ? edgesMm(box, img, dpi) : null;
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

async function main() {
  const src = positionals[0];
  if (!src || !existsSync(src)) throw new Error("usage: node scripts/fix.ts <interior.pdf> [--inside 18 --outside 10 --top 10 --bottom 12] [--out file.pdf]");
  const out = v.out ?? src.replace(/(\.pdf)?$/i, "_gutter.pdf");
  if (resolve(out) === resolve(src)) throw new Error("output would overwrite the source");
  const target: TargetMargins = { insideMm: Number(v.inside), outsideMm: Number(v.outside), topMm: Number(v.top), bottomMm: Number(v.bottom) };
  if (Object.values(target).some((n) => !Number.isFinite(n) || n < 0)) throw new Error("margins must be numbers (mm), 0 or more");

  const sizes = [...run("pdfinfo", ["-f", "1", "-l", "100000", src]).matchAll(/^Page\s+\d+\s+size:\s+([\d.]+) x ([\d.]+)/gm)];
  if (!sizes.length) throw new Error("cannot read the page size");
  const W = Number(sizes[0][1]), H = Number(sizes[0][2]);
  if (sizes.some((m) => Math.abs(Number(m[1]) - W) > 1 || Math.abs(Number(m[2]) - H) > 1)) throw new Error("pages have different sizes; export the book with one page size");
  const before = measure(src, 72);
  const inked = before.filter((e): e is EdgeMm => e !== null);
  if (!inked.length) throw new Error("no printed content found");
  const normal = inked.filter((e) => !isFullBleed(e));
  const pad = 0.5 * PT_PER_MM;
  const boxOf = (es: EdgeMm[]) => {
    const min = (k: keyof EdgeMm) => Math.min(...es.map((e) => e[k])) * PT_PER_MM;
    return { left: min("left") - pad, right: W - min("right") + pad, bottom: min("bottom") - pad, top: H - min("top") + pad };
  };
  const book = planGutter(W, H, boxOf(normal.length ? normal : inked), target);
  const plans = before.map((e) => (e && isFullBleed(e) ? planGutter(W, H, boxOf([e]), target) : book));
  writeFileSync(out, await applyGutter(readFileSync(src), plans));

  const after = measure(out, 100);
  const failing: number[] = [];
  after.forEach((e, i) => {
    if (!e) return;
    const io = insideOutside(i + 1, e);
    const tol = 0.3;
    if (io.inside < target.insideMm - tol || io.outside < target.outsideMm - tol || e.top < target.topMm - tol || e.bottom < target.bottomMm - tol) failing.push(i + 1);
  });
  const passed = failing.length === 0 && after.length === before.length;
  console.log(`${passed ? "PASS" : "FAIL"} ${out}\npages ${after.length} · scale ${(book.scale * 100).toFixed(1)}% · margins in/out/top/bottom ${Object.values(target).join("/")} mm${failing.length ? ` · failing pages ${failing.join(", ")}` : ""}`);
  process.exit(passed ? 0 : 1);
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
