// Ink measurement on rendered pages: where is the printed content on the paper?
// Pages are rendered by poppler (`pdftoppm -gray`) into binary PGM files; this module only parses them (pure, testable).

export interface Gray { width: number; height: number; data: Uint8Array }

/** Parse a binary PGM (P5, maxval ≤ 255). */
export function parsePgm(buf: Uint8Array): Gray {
  const h = parsePnmHeader(buf, "P5");
  const data = buf.subarray(h.offset, h.offset + h.width * h.height);
  if (data.length < h.width * h.height) throw new Error("truncated PGM");
  return { width: h.width, height: h.height, data };
}

/** Bounding box of ink in pixels (x1/y1 exclusive), or null for a blank page. Ink = value < threshold. */
export interface PxBox { x0: number; y0: number; x1: number; y1: number }
export function inkBox(img: Gray, threshold = 235): PxBox | null {
  const { width: w, height: h, data } = img;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      if (data[row + x] < threshold) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

/** Distances from each paper edge to the ink, in mm. */
export interface EdgeMm { left: number; right: number; top: number; bottom: number }
export function edgesMm(box: PxBox, img: { width: number; height: number }, dpi: number): EdgeMm {
  const mm = (px: number) => Math.round((px * 25.4 / dpi) * 10) / 10;
  return { left: mm(box.x0), right: mm(img.width - box.x1), top: mm(box.y0), bottom: mm(img.height - box.y1) };
}

/** Inside/outside view of one page. Page 1 is a right-hand (recto) page: spine on the LEFT of odd pages, RIGHT of even. */
export function insideOutside(pageNo: number, e: EdgeMm, mirror = true): { inside: number; outside: number } {
  const spineLeft = !mirror || pageNo % 2 === 1;
  return spineLeft ? { inside: e.left, outside: e.right } : { inside: e.right, outside: e.left };
}

/** Share of inked pixels that carry colour (channels differ beyond tolerance) in a binary PPM (P6). Greyscale check. */
export function colourShare(buf: Uint8Array, tolerance = 12): number {
  const g = parsePnmHeader(buf, "P6");
  let coloured = 0, inked = 0;
  const end = g.offset + g.width * g.height * 3;
  for (let i = g.offset; i + 2 < end; i += 3) {
    const r = buf[i], gg = buf[i + 1], b = buf[i + 2];
    if (r > 240 && gg > 240 && b > 240) continue; // paper
    inked++;
    if (Math.max(r, gg, b) - Math.min(r, gg, b) > tolerance) coloured++;
  }
  return inked === 0 ? 0 : coloured / inked;
}

function parsePnmHeader(buf: Uint8Array, magic: string): { width: number; height: number; offset: number } {
  const head = new TextDecoder("latin1").decode(buf.subarray(0, 128));
  const m = head.match(/^(P\d)\s+(?:#[^\n]*\n\s*)*(\d+)\s+(\d+)\s+(\d+)\s/);
  if (!m || m[1] !== magic) throw new Error(`not a ${magic} file`);
  if (Number(m[4]) > 255) throw new Error("16-bit PNM not supported");
  return { width: Number(m[2]), height: Number(m[3]), offset: m[0].length };
}
