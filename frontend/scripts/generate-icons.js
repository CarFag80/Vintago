#!/usr/bin/env node
/* Generates the PWA icons (terracotta rounded square + compass, matching
 * the header brand) as real PNGs into public/icons/.
 * Runs automatically via prestart/prebuild, so no binary assets are
 * committed. Pure Node (zlib only), deterministic output.
 * Override the output directory with VINTAGO_ICONS_DIR (used by tests). */
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");

const TERRA = [185, 92, 62];
const TERRA_LIGHT = [216, 121, 90];
const SAND = [252, 250, 248];

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y += 1) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Colour at normalised point (x, y in 0..1), or null for transparent.
function sample(x, y, mode) {
  const dx = x - 0.5;
  const dy = y - 0.5;
  if (mode === "rounded") {
    const r = 0.22;
    const qx = Math.abs(dx) - (0.5 - r);
    const qy = Math.abs(dy) - (0.5 - r);
    const outside =
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) > r;
    if (outside) return null;
  }
  const R = mode === "maskable" ? 0.26 : 0.3;
  const dist = Math.hypot(dx, dy);
  // Compass needle: two triangles along the NE-SW diagonal.
  const along = (dx - dy) / Math.SQRT2; // NE positive
  const across = (dx + dy) / Math.SQRT2;
  const needleHalf = R * 0.62;
  if (Math.abs(along) < needleHalf && Math.abs(across) < R * 0.2 * (1 - Math.abs(along) / needleHalf)) {
    if (dist < R * 0.09) return TERRA;
    return across > 0 ? SAND : TERRA_LIGHT;
  }
  if (Math.abs(dist - R) < R * 0.055) return SAND; // ring
  return TERRA;
}

function render(size, mode) {
  const SS = 3; // supersampling per axis
  const rgba = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py += 1) {
    for (let px = 0; px < size; px += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < SS; sy += 1) {
        for (let sx = 0; sx < SS; sx += 1) {
          const colour = sample((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, mode);
          if (colour) {
            [r, g, b] = [r + colour[0], g + colour[1], b + colour[2]];
            a += 1;
          }
        }
      }
      const i = (py * size + px) * 4;
      if (a > 0) {
        rgba[i] = Math.round(r / a);
        rgba[i + 1] = Math.round(g / a);
        rgba[i + 2] = Math.round(b / a);
        rgba[i + 3] = Math.round((a / (SS * SS)) * 255);
      }
    }
  }
  return encodePng(size, rgba);
}

const ICONS = [
  ["icon-192.png", 192, "rounded"],
  ["icon-512.png", 512, "rounded"],
  ["icon-maskable-512.png", 512, "maskable"],
  ["apple-touch-icon.png", 180, "square"],
  ["favicon-32.png", 32, "rounded"],
];

function generate(outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [name, size, mode] of ICONS) {
    fs.writeFileSync(path.join(outDir, name), render(size, mode));
  }
  return ICONS.map(([name]) => name);
}

if (require.main === module) {
  const outDir =
    process.env.VINTAGO_ICONS_DIR || path.join(__dirname, "..", "public", "icons");
  generate(outDir);
}

module.exports = { generate, ICONS };
