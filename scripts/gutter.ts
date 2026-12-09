// Gutter fix: place every page's content inside a MIRRORED safe area (inside margin at the spine, which is on the
// left of odd pages and on the right of even pages), scaling down only when it would not fit. Never scales up.
// Pure maths here; the PDF rewrite (pdf-lib) is applyGutter() below.
import { PDFDocument } from "pdf-lib";

export const PT_PER_MM = 72 / 25.4;

export interface TargetMargins { insideMm: number; outsideMm: number; topMm: number; bottomMm: number }

/** Content box in PDF points, PDF coordinates (origin bottom-left). */
export interface PtBox { left: number; bottom: number; right: number; top: number }

export interface GutterPlan {
  scale: number;
  odd: { x: number; y: number };  // drawPage offset for odd (recto) pages
  even: { x: number; y: number }; // and for even (verso) pages
}

/**
 * One transform for the whole book (same scale on every page, so puzzles keep the same size from page to page).
 * `content` is the union of the ink on all pages. The content is centred inside the safe area.
 */
export function planGutter(pageW: number, pageH: number, content: PtBox, m: TargetMargins): GutterPlan {
  const ins = m.insideMm * PT_PER_MM, out = m.outsideMm * PT_PER_MM;
  const top = m.topMm * PT_PER_MM, bot = m.bottomMm * PT_PER_MM;
  const safeW = pageW - ins - out, safeH = pageH - top - bot;
  const cw = content.right - content.left, ch = content.top - content.bottom;
  if (safeW <= 0 || safeH <= 0 || cw <= 0 || ch <= 0) throw new Error("margins leave no room for the content");
  const scale = Math.min(1, safeW / cw, safeH / ch);
  const y = bot + (safeH - ch * scale) / 2 - content.bottom * scale;
  const xFor = (safeLeft: number) => safeLeft + (safeW - cw * scale) / 2 - content.left * scale;
  return { scale, odd: { x: xFor(ins), y }, even: { x: xFor(out), y } };
}

/** A page whose ink reaches (almost) every edge: a full-bleed background (e.g. the generated title page). */
export function isFullBleed(e: { left: number; right: number; top: number; bottom: number }, withinMm = 1.5): boolean {
  return [e.left, e.right, e.top, e.bottom].filter((x) => x <= withinMm).length >= 3;
}

/**
 * Rewrite a PDF; page 1 = odd. `plan` is one plan for the whole book or one per page (full-bleed pages get their own
 * fit so they do not shrink every puzzle page). Returns the new file's bytes (the source is never modified).
 */
export async function applyGutter(src: Uint8Array, plan: GutterPlan | GutterPlan[]): Promise<Uint8Array> {
  const doc = await PDFDocument.load(src);
  const out = await PDFDocument.create();
  const pages = doc.getPages();
  // a page without a content stream is blank: copy it as a blank page (pdf-lib cannot embed it)
  const hasContent = pages.map((p) => p.node.Contents() !== undefined);
  const embedded = await out.embedPages(pages.filter((_, i) => hasContent[i]));
  let k = 0;
  pages.forEach((p, i) => {
    const mb = p.getMediaBox();
    if (mb.x !== 0 || mb.y !== 0 || p.getRotation().angle !== 0) throw new Error(`page ${i + 1}: offset MediaBox or rotation not supported`);
    const page = out.addPage([mb.width, mb.height]);
    const pl = Array.isArray(plan) ? plan[i] : plan;
    if (!pl) throw new Error(`no plan for page ${i + 1}`);
    if (!hasContent[i]) return;
    const o = (i + 1) % 2 === 1 ? pl.odd : pl.even;
    page.drawPage(embedded[k++], { x: o.x, y: o.y, xScale: pl.scale, yScale: pl.scale });
  });
  out.setProducer("print-gutter");
  out.setTitle(doc.getTitle() ?? "");
  return out.save();
}
