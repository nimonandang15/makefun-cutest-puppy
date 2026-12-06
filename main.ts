// Cutest Puppy — make.fun u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8
// A single-file TypeScript program (Node 22, zero dependencies) that draws
// one 1024x1024 PNG of an adorable cartoon puppy sitting on a picnic
// blanket in a sunny meadow, and writes it to /output/entry.png.
// Everything is drawn with code: a small software rasterizer (2x
// supersampling for smooth edges) plus a hand-rolled PNG encoder
// (zlib from Node's standard library only). No network, no extra files.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor
const SW = W * SS;
const SH = H * SS;

// ---------------------------------------------------------------------------
// PNG encoder (truecolour, 8 bit, no interlace)
// ---------------------------------------------------------------------------

const CRC_TABLE: Uint32Array = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(rgb: Uint8Array, w: number, h: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type 2 = RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------------------
// Canvas: RGBA buffer at supersampled resolution, alpha compositing
// ---------------------------------------------------------------------------

type RGB = [number, number, number];

function rgb(r: number, g: number, b: number): RGB {
  return [r, g, b];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

function rgba(c: RGB, a: number): [number, number, number, number] {
  return [c[0], c[1], c[2], a];
}

class Canvas {
  buf: Uint8ClampedArray;
  w: number;
  h: number;
  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.buf = new Uint8ClampedArray(w * h * 4);
  }
  // Blend one pixel (x,y in supersampled coords) with colour+alpha.
  px(x: number, y: number, c: [number, number, number, number]): void {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    if (xi < 0 || yi < 0 || xi >= this.w || yi >= this.h) return;
    const i = (yi * this.w + xi) * 4;
    const a = c[3];
    if (a >= 1) {
      this.buf[i] = c[0];
      this.buf[i + 1] = c[1];
      this.buf[i + 2] = c[2];
      this.buf[i + 3] = 255;
      return;
    }
    if (a <= 0) return;
    const inv = 1 - a;
    this.buf[i] = Math.round(c[0] * a + this.buf[i] * inv);
    this.buf[i + 1] = Math.round(c[1] * a + this.buf[i + 1] * inv);
    this.buf[i + 2] = Math.round(c[2] * a + this.buf[i + 2] * inv);
    this.buf[i + 3] = 255;
  }
  fillRect(x0: number, y0: number, x1: number, y1: number, c: [number, number, number, number]): void {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.w, Math.ceil(x1)); x++) {
        this.px(x, y, c);
      }
    }
  }
  // Vertical gradient rectangle.
  vgrad(x0: number, y0: number, x1: number, y1: number, top: RGB, bottom: RGB): void {
    for (let y = Math.max(0, Math.floor(y0)); y < Math.min(this.h, Math.ceil(y1)); y++) {
      const t = (y - y0) / Math.max(1, y1 - y0);
      const c = mix(top, bottom, Math.min(1, Math.max(0, t)));
      for (let x = Math.max(0, Math.floor(x0)); x < Math.min(this.w, Math.ceil(x1)); x++) {
        this.px(x, y, rgba(c, 1));
      }
    }
  }
  circle(cx: number, cy: number, r: number, c: [number, number, number, number]): void {
    const x0 = Math.floor(cx - r);
    const x1 = Math.ceil(cx + r);
    const y0 = Math.floor(cy - r);
    const y1 = Math.ceil(cy + r);
    for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) {
        const dx = x + 0.5 - cx;
        const dy = y + 0.5 - cy;
        if (dx * dx + dy * dy <= r * r) this.px(x, y, c);
      }
    }
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: [number, number, number, number]): void {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    for (let y = Math.max(0, y0); y < Math.min(this.h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(this.w, x1); x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.px(x, y, c);
      }
    }
  }
  // Filled polygon (even-odd scanline fill).
  poly(pts: [number, number][], c: [number, number, number, number]): void {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    for (let y = Math.max(0, Math.floor(minY)); y < Math.min(this.h, Math.ceil(maxY)); y++) {
      const cy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x1, y1] = pts[i];
        const [x2, y2] = pts[(i + 1) % pts.length];
        if ((y1 <= cy && y2 > cy) || (y2 <= cy && y1 > cy)) {
          xs.push(x1 + ((cy - y1) / (y2 - y1)) * (x2 - x1));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.max(0, Math.floor(xs[k])); x < Math.min(this.w, Math.ceil(xs[k + 1])); x++) {
          this.px(x, y, c);
        }
      }
    }
  }
  roundRect(x: number, y: number, w: number, h: number, r: number, c: [number, number, number, number]): void {
    const x0 = Math.floor(x);
    const x1 = Math.ceil(x + w);
    const y0 = Math.floor(y);
    const y1 = Math.ceil(y + h);
    for (let yy = Math.max(0, y0); yy < Math.min(this.h, y1); yy++) {
      for (let xx = Math.max(0, x0); xx < Math.min(this.w, x1); xx++) {
        const cx = Math.min(Math.max(xx + 0.5, x + r), x + w - r);
        const cy = Math.min(Math.max(yy + 0.5, y + r), y + h - r);
        const dx = xx + 0.5 - cx;
        const dy = yy + 0.5 - cy;
        const inside =
          xx + 0.5 >= x && xx + 0.5 <= x + w && yy + 0.5 >= y && yy + 0.5 <= y + h &&
          (dx * dx + dy * dy <= r * r || (xx + 0.5 > x + r && xx + 0.5 < x + w - r) || (yy + 0.5 > y + r && yy + 0.5 < y + h - r));
        if (inside) this.px(xx, yy, c);
      }
    }
  }
  // Thick line with round caps, drawn as a chain of circles.
  line(x1: number, y1: number, x2: number, y2: number, w: number, c: [number, number, number, number]): void {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(1, Math.ceil(dist));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      this.circle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t, w / 2, c);
    }
  }
  // Quadratic bezier stroke (sampled).
  curve(x1: number, y1: number, cx: number, cy: number, x2: number, y2: number, w: number, c: [number, number, number, number]): void {
    const steps = 48;
    let px = x1;
    let py = y1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * x1 + 2 * mt * t * cx + t * t * x2;
      const y = mt * mt * y1 + 2 * mt * t * cy + t * t * y2;
      this.line(px, py, x, y, w, c);
      px = x;
      py = y;
    }
  }
}

// All drawing coordinates below are in 1024-space; multiply by SS.
const S = (v: number): number => v * SS;
const C = (c: RGB, a = 1): [number, number, number, number] => rgba(c, a);

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------
const SKY_TOP = rgb(255, 214, 170);
const SKY_BOT = rgb(255, 244, 214);
const SUN = rgb(255, 196, 66);
const SUN_CORE = rgb(255, 224, 130);
const CLOUD = rgb(255, 255, 255);
const HILL_FAR = rgb(168, 214, 141);
const HILL_NEAR = rgb(139, 199, 110);
const GRASS = rgb(120, 190, 96);
const BLANKET_RED = rgb(244, 114, 128);
const BLANKET_PINK = rgb(255, 205, 210);
const BLANKET_CREAM = rgb(255, 248, 240);
const FUR_CREAM = rgb(255, 243, 224);
const FUR_TAN = rgb(214, 164, 110);
const FUR_BROWN = rgb(146, 96, 58);
const FUR_DARK = rgb(104, 66, 38);
const EAR_INNER = rgb(255, 183, 197);
const NOSE = rgb(64, 42, 34);
const EYE_DARK = rgb(43, 30, 26);
const BLUSH = rgb(255, 150, 168);
const PAD = rgb(255, 183, 197);
const BOW_RED = rgb(232, 72, 92);
const FLOWER_YELLOW = rgb(255, 205, 84);
const FLOWER_PURPLE = rgb(186, 140, 232);

// ---------------------------------------------------------------------------
// Scene: sky, sun, clouds, meadow, blanket
// ---------------------------------------------------------------------------

function drawCloud(cv: Canvas, cx: number, cy: number, s: number): void {
  const c = C(CLOUD, 0.95);
  cv.ellipse(S(cx), S(cy), S(52 * s), S(30 * s), c);
  cv.ellipse(S(cx - 38 * s), S(cy + 8 * s), S(34 * s), S(22 * s), c);
  cv.ellipse(S(cx + 40 * s), S(cy + 8 * s), S(36 * s), S(24 * s), c);
  cv.ellipse(S(cx - 8 * s), S(cy - 16 * s), S(34 * s), S(24 * s), c);
  cv.ellipse(S(cx + 22 * s), S(cy - 12 * s), S(30 * s), S(22 * s), c);
}

function drawFlower(cv: Canvas, x: number, y: number, s: number, petal: RGB, centre: RGB): void {
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    cv.ellipse(S(x + Math.cos(a) * 9 * s), S(y + Math.sin(a) * 9 * s), S(7 * s), S(7 * s), C(petal, 1));
  }
  cv.circle(S(x), S(y), S(6 * s), C(centre, 1));
}

function drawButterfly(cv: Canvas, x: number, y: number, s: number, wing: RGB): void {
  cv.ellipse(S(x - 9 * s), S(y - 4 * s), S(10 * s), S(7 * s), C(wing, 0.95));
  cv.ellipse(S(x + 9 * s), S(y - 4 * s), S(10 * s), S(7 * s), C(wing, 0.95));
  cv.ellipse(S(x - 7 * s), S(y + 6 * s), S(7 * s), S(5 * s), C(mix(wing, rgb(255, 255, 255), 0.35), 0.95));
  cv.ellipse(S(x + 7 * s), S(y + 6 * s), S(7 * s), S(5 * s), C(mix(wing, rgb(255, 255, 255), 0.35), 0.95));
  cv.line(S(x), S(y - 8 * s), S(x), S(y + 8 * s), S(2.5 * s), C(rgb(70, 50, 40), 1));
  cv.curve(S(x - 1 * s), S(y - 8 * s), S(x - 6 * s), S(y - 15 * s), S(x - 9 * s), S(y - 13 * s), S(1.6 * s), C(rgb(70, 50, 40), 1));
  cv.curve(S(x + 1 * s), S(y - 8 * s), S(x + 6 * s), S(y - 15 * s), S(x + 9 * s), S(y - 13 * s), S(1.6 * s), C(rgb(70, 50, 40), 1));
}

function drawHeart(cv: Canvas, x: number, y: number, s: number, col: RGB, alpha: number): void {
  cv.circle(S(x - 6 * s), S(y - 3 * s), S(7 * s), C(col, alpha));
  cv.circle(S(x + 6 * s), S(y - 3 * s), S(7 * s), C(col, alpha));
  cv.poly(
    [
      [S(x - 12.5 * s), S(y - 1 * s)],
      [S(x + 12.5 * s), S(y - 1 * s)],
      [S(x), S(y + 12 * s)],
    ],
    C(col, alpha),
  );
}

function drawScene(cv: Canvas): void {
  // Base fill so no pixel is ever left transparent (transparent reads as
  // black in the RGB PNG).
  cv.fillRect(0, 0, SW, SH, C(SKY_BOT, 1));
  // Sky gradient.
  cv.vgrad(0, 0, SW, S(640), SKY_TOP, SKY_BOT);
  // Sun with soft halo and rays.
  cv.circle(S(150), S(140), S(96), C(SUN, 0.18));
  cv.circle(S(150), S(140), S(72), C(SUN, 0.35));
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const x1 = 150 + Math.cos(a) * 62;
    const y1 = 140 + Math.sin(a) * 62;
    const x2 = 150 + Math.cos(a) * 82;
    const y2 = 140 + Math.sin(a) * 82;
    cv.line(S(x1), S(y1), S(x2), S(y2), S(7), C(SUN, 0.85));
  }
  cv.circle(S(150), S(140), S(52), C(SUN_CORE, 1));
  cv.circle(S(136), S(126), S(16), C(rgb(255, 240, 180), 1));
  // Clouds.
  drawCloud(cv, 700, 130, 1.0);
  drawCloud(cv, 880, 230, 0.7);
  drawCloud(cv, 330, 90, 0.62);
  drawCloud(cv, 120, 320, 0.55);
  // Far hill + near meadow.
  cv.ellipse(S(512), S(1020), S(900), S(330), C(HILL_FAR, 1));
  cv.ellipse(S(150), S(1080), S(620), S(300), C(HILL_NEAR, 1));
  cv.ellipse(S(900), S(1080), S(620), S(300), C(HILL_NEAR, 1));
  cv.ellipse(S(512), S(1180), S(760), S(330), C(GRASS, 1));
  // Grass tufts.
  const tufts: [number, number, number][] = [
    [90, 700, 1], [210, 760, 0.8], [820, 720, 1], [930, 790, 0.8],
    [60, 880, 0.9], [950, 900, 0.9], [300, 700, 0.7], [700, 690, 0.7],
    [160, 960, 0.8], [870, 970, 0.8],
  ];
  for (const [x, y, s] of tufts) {
    cv.line(S(x), S(y), S(x - 6 * s), S(y - 16 * s), S(3), C(rgb(96, 160, 74), 1));
    cv.line(S(x), S(y), S(x), S(y - 19 * s), S(3), C(rgb(96, 160, 74), 1));
    cv.line(S(x), S(y), S(x + 6 * s), S(y - 16 * s), S(3), C(rgb(96, 160, 74), 1));
  }
  // Meadow flowers.
  drawFlower(cv, 120, 740, 1, rgb(255, 255, 255), FLOWER_YELLOW);
  drawFlower(cv, 880, 745, 0.9, FLOWER_PURPLE, FLOWER_YELLOW);
  drawFlower(cv, 70, 830, 0.8, rgb(255, 150, 180), FLOWER_YELLOW);
  drawFlower(cv, 950, 850, 0.8, rgb(255, 255, 255), rgb(255, 150, 90));
  drawFlower(cv, 250, 700, 0.7, FLOWER_YELLOW, rgb(200, 120, 60));
  drawFlower(cv, 770, 700, 0.7, rgb(255, 150, 180), FLOWER_YELLOW);
  // Butterflies.
  drawButterfly(cv, 800, 330, 1.0, rgb(255, 150, 190));
  drawButterfly(cv, 200, 420, 0.8, rgb(150, 190, 255));
  // Floating hearts.
  drawHeart(cv, 640, 300, 0.9, rgb(255, 120, 150), 0.85);
  drawHeart(cv, 360, 380, 0.6, rgb(255, 150, 180), 0.7);
  drawHeart(cv, 700, 430, 0.55, rgb(255, 170, 190), 0.65);
  // Picnic blanket (gingham) under the puppy.
  cv.ellipse(S(512), S(880), S(330), S(92), C(rgb(0, 0, 0), 0.12));
  cv.roundRect(S(212), S(800), S(600), S(150), S(26), C(BLANKET_CREAM, 1));
  for (let i = 0; i < 6; i++) {
    cv.fillRect(S(212 + i * 100), S(800), S(212 + (i + 1) * 100), S(950), C(BLANKET_RED, i % 2 === 0 ? 0.28 : 0.0));
  }
  for (let j = 0; j < 2; j++) {
    cv.fillRect(S(212), S(800 + j * 75), S(812), S(800 + (j + 1) * 75), C(BLANKET_PINK, j % 2 === 0 ? 0.22 : 0.0));
  }
  // Re-draw blanket edge highlight after the stripes.
  cv.roundRect(S(212), S(800), S(600), S(150), S(26), C(rgb(255, 255, 255), 0.0));
  // A little bone toy on the blanket, right side.
  cv.circle(S(700), S(905), S(13), C(rgb(255, 250, 240), 1));
  cv.circle(S(700), S(925), S(13), C(rgb(255, 250, 240), 1));
  cv.circle(S(748), S(905), S(13), C(rgb(255, 250, 240), 1));
  cv.circle(S(748), S(925), S(13), C(rgb(255, 250, 240), 1));
  cv.roundRect(S(700), S(906), S(48), S(18), S(9), C(rgb(255, 250, 240), 1));
  cv.circle(S(700), S(905), S(13), C(rgb(230, 210, 190), 0.35));
}

// ---------------------------------------------------------------------------
// The puppy
// ---------------------------------------------------------------------------

function drawEye(cv: Canvas, cx: number, cy: number, r: number): void {
  // Eye white rim, dark glossy iris, sparkle highlights, lashes.
  cv.circle(S(cx), S(cy), S(r + 4), C(rgb(255, 255, 255), 1));
  cv.circle(S(cx), S(cy), S(r), C(EYE_DARK, 1));
  cv.circle(S(cx - r * 0.32), S(cy - r * 0.38), S(r * 0.42), C(rgb(90, 60, 50), 1));
  cv.circle(S(cx - r * 0.34), S(cy - r * 0.4), S(r * 0.34), C(rgb(255, 255, 255), 1));
  cv.circle(S(cx + r * 0.3), S(cy + r * 0.34), S(r * 0.16), C(rgb(255, 255, 255), 0.9));
  // Upper lashes.
  cv.curve(S(cx - r * 0.9), S(cy - r * 0.55), S(cx - r * 0.4), S(cy - r * 1.25), S(cx + r * 0.2), S(cy - r * 1.05), S(4), C(EYE_DARK, 1));
  cv.line(S(cx - r * 0.85), S(cy - r * 0.6), S(cx - r * 1.05), S(cy - r * 0.95), S(4), C(EYE_DARK, 1));
  cv.line(S(cx - r * 0.4), S(cy - r * 1.0), S(cx - r * 0.5), S(cy - r * 1.35), S(4), C(EYE_DARK, 1));
}

function drawPuppy(cv: Canvas): void {
  // Tail wagging out to the right, behind the body.
  cv.curve(S(660), S(800), S(730), S(820), S(760), S(740), S(34), C(FUR_TAN, 1));
  cv.circle(S(760), S(735), S(26), C(FUR_CREAM, 1));
  cv.circle(S(760), S(735), S(26), C(rgb(255, 255, 255), 0.25));
  // Haunches / sitting body.
  cv.ellipse(S(512), S(780), S(195), S(135), C(FUR_CREAM, 1));
  cv.ellipse(S(512), S(800), S(150), S(105), C(rgb(255, 250, 242), 1));
  // Tan patch on the body, left side.
  cv.ellipse(S(390), S(740), S(70), S(60), C(FUR_TAN, 1));
  cv.ellipse(S(390), S(740), S(70), S(60), C(rgb(255, 255, 255), 0.18));
  // Back paws peeking out at the sides.
  cv.ellipse(S(330), S(868), S(52), S(30), C(FUR_CREAM, 1));
  cv.ellipse(S(694), S(868), S(52), S(30), C(FUR_CREAM, 1));
  cv.ellipse(S(330), S(868), S(52), S(30), C(rgb(0, 0, 0), 0.05));
  // Floppy ears (behind the head).
  cv.poly(
    [
      [S(360), S(300)],
      [S(300), S(330)],
      [S(272), S(520)],
      [S(300), S(566)],
      [S(356), S(540)],
      [S(392), S(430)],
      [S(398), S(330)],
    ],
    C(FUR_BROWN, 1),
  );
  cv.poly(
    [
      [S(664), S(300)],
      [S(724), S(330)],
      [S(752), S(520)],
      [S(724), S(566)],
      [S(668), S(540)],
      [S(632), S(430)],
      [S(626), S(330)],
    ],
    C(FUR_BROWN, 1),
  );
  // Ear inner shading.
  cv.poly(
    [
      [S(352), S(340)],
      [S(318), S(368)],
      [S(306), S(500)],
      [S(330), S(528)],
      [S(360), S(470)],
      [S(372), S(380)],
    ],
    C(EAR_INNER, 0.55),
  );
  cv.poly(
    [
      [S(672), S(340)],
      [S(706), S(368)],
      [S(718), S(500)],
      [S(694), S(528)],
      [S(664), S(470)],
      [S(652), S(380)],
    ],
    C(EAR_INNER, 0.55),
  );
  // Head.
  cv.circle(S(512), S(470), S(200), C(FUR_CREAM, 1));
  // Soft cheek shading at the bottom of the head.
  cv.ellipse(S(512), S(600), S(150), S(60), C(rgb(255, 250, 242), 1));
  // Tan patch over the left eye and ear base.
  cv.ellipse(S(420), S(420), S(105), S(95), C(FUR_TAN, 1));
  cv.ellipse(S(420), S(420), S(105), S(95), C(rgb(255, 255, 255), 0.12));
  cv.ellipse(S(430), S(400), S(70), S(55), C(FUR_TAN, 1));
  // Forehead tuft.
  cv.poly([[S(480), S(288)], [S(500), S(240)], [S(520), S(288)]], C(FUR_TAN, 1));
  cv.poly([[S(512), S(286)], [S(536), S(244)], [S(552), S(290)]], C(FUR_TAN, 1));
  cv.poly([[S(452), S(292)], [S(470), S(252)], [S(488), S(292)]], C(FUR_BROWN, 1));
  // Eyebrows.
  cv.curve(S(392), S(398), S(420), S(382), S(452), S(396), S(7), C(FUR_BROWN, 1));
  cv.curve(S(572), S(396), S(600), S(382), S(628), S(398), S(7), C(FUR_BROWN, 1));
  // Big glossy eyes.
  drawEye(cv, 428, 470, 42);
  drawEye(cv, 596, 470, 42);
  // Blush.
  cv.ellipse(S(356), S(556), S(34), S(20), C(BLUSH, 0.75));
  cv.ellipse(S(668), S(556), S(34), S(20), C(BLUSH, 0.75));
  cv.ellipse(S(356), S(556), S(20), S(12), C(rgb(255, 180, 195), 0.8));
  cv.ellipse(S(668), S(556), S(20), S(12), C(rgb(255, 180, 195), 0.8));
  // Muzzle.
  cv.ellipse(S(470), S(566), S(56), S(42), C(rgb(255, 250, 242), 1));
  cv.ellipse(S(554), S(566), S(56), S(42), C(rgb(255, 250, 242), 1));
  // Nose.
  cv.poly(
    [
      [S(478), S(532)],
      [S(546), S(532)],
      [S(528), S(566)],
      [S(496), S(566)],
    ],
    C(NOSE, 1),
  );
  cv.ellipse(S(512), S(540), S(34), S(10), C(rgb(120, 90, 80), 1));
  cv.circle(S(496), S(538), S(7), C(rgb(255, 255, 255), 0.85));
  // Mouth + tongue.
  cv.curve(S(512), S(566), S(512), S(590), S(486), S(596), S(5), C(rgb(120, 80, 70), 1));
  cv.curve(S(512), S(566), S(512), S(590), S(538), S(596), S(5), C(rgb(120, 80, 70), 1));
  cv.ellipse(S(512), S(606), S(22), S(16), C(rgb(255, 140, 160), 1));
  cv.line(S(512), S(596), S(512), S(616), S(3), C(rgb(220, 110, 130), 1));
  // Whiskers.
  for (const [x1, y1, x2, y2] of [
    [400, 552, 330, 536],
    [404, 572, 336, 576],
    [624, 552, 694, 536],
    [620, 572, 688, 576],
  ] as [number, number, number, number][]) {
    cv.line(S(x1), S(y1), S(x2), S(y2), S(2.5), C(rgb(120, 100, 90), 0.6));
  }
  // Red bandana under the chin.
  cv.poly(
    [
      [S(420), S(648)],
      [S(604), S(648)],
      [S(560), S(730)],
      [S(512), S(690)],
      [S(464), S(730)],
    ],
    C(BOW_RED, 1),
  );
  cv.poly(
    [
      [S(420), S(648)],
      [S(604), S(648)],
      [S(600), S(664)],
      [S(424), S(664)],
    ],
    C(rgb(200, 50, 70), 1),
  );
  cv.circle(S(512), S(668), S(16), C(rgb(200, 50, 70), 1));
  cv.circle(S(512), S(668), S(16), C(rgb(255, 255, 255), 0.2));
  // Front legs + paws resting on the blanket.
  cv.roundRect(S(408), S(740), S(76), S(130), S(34), C(FUR_CREAM, 1));
  cv.roundRect(S(540), S(740), S(76), S(130), S(34), C(FUR_CREAM, 1));
  cv.ellipse(S(446), S(868), S(46), S(28), C(rgb(255, 250, 242), 1));
  cv.ellipse(S(578), S(868), S(46), S(28), C(rgb(255, 250, 242), 1));
  // Toe lines.
  for (const px of [428, 446, 464]) {
    cv.line(S(px), S(856), S(px), S(880), S(3), C(rgb(200, 170, 150), 1));
  }
  for (const px of [560, 578, 596]) {
    cv.line(S(px), S(856), S(px), S(880), S(3), C(rgb(200, 170, 150), 1));
  }
  // Paw pads.
  cv.ellipse(S(446), S(880), S(12), S(8), C(PAD, 0.9));
  cv.ellipse(S(578), S(880), S(12), S(8), C(PAD, 0.9));
  // Sparkles around the puppy.
  for (const [x, y, s] of [
    [300, 640, 1],
    [720, 640, 1],
    [250, 470, 0.7],
    [780, 470, 0.7],
    [640, 200, 0.8],
  ] as [number, number, number][]) {
    const w = rgb(255, 240, 150);
    cv.line(S(x - 10 * s), S(y), S(x + 10 * s), S(y), S(3), C(w, 0.95));
    cv.line(S(x), S(y - 10 * s), S(x), S(y + 10 * s), S(3), C(w, 0.95));
    cv.circle(S(x), S(y), S(3 * s), C(w, 0.95));
  }
}

// ---------------------------------------------------------------------------
// Main: render at 2x, downsample, encode, write /output/entry.png
// ---------------------------------------------------------------------------

function main(): void {
  const cv = new Canvas(SW, SH);
  drawScene(cv);
  drawPuppy(cv);
  // Downsample 2x2 box filter to 1024x1024 RGB.
  const rgbOut = new Uint8Array(W * H * 3);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = (((y * SS + dy) * SW + (x * SS + dx)) * 4);
          r += cv.buf[i];
          g += cv.buf[i + 1];
          b += cv.buf[i + 2];
        }
      }
      const o = (y * W + x) * 3;
      rgbOut[o] = Math.round(r / (SS * SS));
      rgbOut[o + 1] = Math.round(g / (SS * SS));
      rgbOut[o + 2] = Math.round(b / (SS * SS));
    }
  }
  const png = encodePNG(rgbOut, W, H);
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  console.log(`wrote ${outPath} (${png.length} bytes)`);
}

main();
