// The app icon, drawn as pixel art: a red tomato kitchen timer with green
// leaves, a dial band with ticks and a cream pointer, on a deep navy tile.
//
// There are two hand-tuned sprites. The large one (31 x 31) is used for every
// size from 32 px up; the small one (15 x 15) keeps the 16 px icon readable.
// Both use odd sizes so the pointer and the middle tick sit on a real centre
// column. `scripts/icons.mjs` turns them into every icon file the app needs.

import { deflateSync } from "node:zlib";

export const COLOURS = {
  tile: [11, 24, 88],
  line: [8, 8, 46],
  red: [232, 40, 28],
  redDark: [170, 22, 22],
  redDeep: [128, 16, 20],
  cream: [246, 230, 182],
  leaf: [114, 176, 46],
  leafDark: [30, 104, 42],
  knob: [14, 66, 36],
};

export const TILE_HEX = "#0B1858";

// Leaf letters used in the sprite rows below.
const LEAF = { G: "leaf", g: "leafDark", K: "knob" };

const SPRITES = {
  large: {
    size: 31,
    body: { cx: 15.5, cy: 17.6, rx: 12.6, ry: 10.3 },
    leaves: {
      x: 7,
      y: 3,
      rows: [
        "........G........",
        ".......GGg.......",
        ".......GGg.......",
        "GG.....GGg.....GG",
        ".GGGG..GGg..GGGG.",
        "..gGGGGKKKGGGGg..",
        "...ggggKKKgggg...",
        ".....GGGgGGG.....",
        "....GGg...gGG....",
        "...Gg.......gG...",
      ],
    },
    // Row of the band's top edge, by distance from the centre column. It sits
    // one row higher near the sides so the band follows the curve of the fruit.
    bandTop: (d) => (d <= 8 ? 19 : 18),
    bandRows: 2,
    // [distance from centre, long tick?]
    ticks: [[0, true], [3, false], [6, true], [9, false]],
    // Pointer pixels relative to its tip, which sits just above the band.
    pointer: [[0, 0], [-1, -1], [0, -1], [1, -1], [-2, -2], [-1, -2], [0, -2], [1, -2], [2, -2]],
    glint: [[8, 10], [9, 10], [7, 11], [8, 11], [6, 13]],
    // Faint lines on the upper half, like the lobes of a tomato.
    ridges: [[10, 9], [10, 10], [9, 11], [9, 12], [9, 13], [9, 14], [21, 9], [21, 10], [22, 11], [22, 12], [22, 13], [22, 14]],
  },
  small: {
    size: 15,
    body: { cx: 7.5, cy: 8.9, rx: 6.4, ry: 5.2 },
    leaves: {
      x: 3,
      y: 1,
      rows: ["....G....", "GG..G..GG", ".GGGKGGG.", "..gG.Gg.."],
    },
    // At this size the band is a single dark row with three cream ticks.
    bandTop: () => 10,
    bandRows: 0,
    ticks: [[0, true], [4, true]],
    pointer: [[0, 0]],
    glint: [[4, 6]],
    ridges: [],
  },
};

const isFruit = (c) => c === "red" || c === "redDark" || c === "redDeep";
const isLeaf = (c) => c === "leaf" || c === "leafDark" || c === "knob";
const NEIGHBOURS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Returns the sprite as rows of colour names (null where it is empty).
export function drawSprite(name) {
  const s = SPRITES[name];
  const n = s.size;
  const mid = (n - 1) / 2;
  const grid = Array.from({ length: n }, () => new Array(n).fill(null));
  const at = (x, y) => (x >= 0 && y >= 0 && x < n && y < n ? grid[y][x] : undefined);
  const put = (x, y, c) => {
    if (x >= 0 && y >= 0 && x < n && y < n) grid[y][x] = c;
  };

  // The fruit, shaded as if lit from the upper left.
  const { cx, cy, rx, ry } = s.body;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      if (nx * nx + ny * ny > 1) continue;
      const light = -0.62 * nx - 0.78 * ny;
      put(x, y, light < -0.75 ? "redDeep" : light < -0.3 ? "redDark" : "red");
    }
  }
  for (const [x, y] of s.ridges) if (at(x, y) === "red") put(x, y, "redDark");

  // The dial band: an edge line, a darker strip, and another edge line.
  for (let x = 0; x < n; x++) {
    const top = s.bandTop(Math.abs(x - mid));
    if (!isFruit(at(x, top))) continue;
    put(x, top, "line");
    for (let k = 1; k <= s.bandRows; k++) {
      if (isFruit(at(x, top + k))) put(x, top + k, at(x, top + k) === "redDeep" ? "redDeep" : "redDark");
    }
    const bottom = top + s.bandRows + 1;
    if (s.bandRows > 0 && isFruit(at(x, bottom))) put(x, bottom, "line");
  }

  // Ticks: long ones fill the strip, short ones only its lower row.
  for (const [d, long] of s.ticks) {
    for (const x of d === 0 ? [mid] : [mid - d, mid + d]) {
      const top = s.bandTop(d);
      if (s.bandRows === 0) {
        if (at(x, top) === "line") put(x, top, "cream");
        continue;
      }
      for (let k = long ? 1 : s.bandRows; k <= s.bandRows; k++) {
        if (isFruit(at(x, top + k))) put(x, top + k, "cream");
      }
    }
  }

  const tip = s.bandTop(0) - 1;
  for (const [dx, dy] of s.pointer) put(mid + dx, tip + dy, "cream");
  for (const [x, y] of s.glint) if (isFruit(at(x, y))) put(x, y, "cream");

  s.leaves.rows.forEach((row, dy) => {
    [...row].forEach((ch, dx) => {
      if (LEAF[ch]) put(s.leaves.x + dx, s.leaves.y + dy, LEAF[ch]);
    });
  });

  // Outline: a one-pixel line around the whole shape, and where the fruit
  // meets the leaves. Collected first so new lines don't spread further.
  const lines = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const c = grid[y][x];
      const around = NEIGHBOURS.map(([dx, dy]) => at(x + dx, y + dy));
      if (c === null && around.some(Boolean)) lines.push([x, y]);
      else if (isFruit(c) && around.some(isLeaf)) lines.push([x, y]);
    }
  }
  for (const [x, y] of lines) put(x, y, "line");
  return grid;
}

// Pixel-art corners: one tile-pixel step cut from each corner of the tile.
function inCorner(x, y, size, step) {
  const ex = Math.min(x, size - 1 - x);
  const ey = Math.min(y, size - 1 - y);
  return (ex < step * 2 && ey < step) || (ex < step && ey < step * 2);
}

// Renders a sprite to RGBA pixels. Each sprite pixel becomes a `cell` x `cell`
// square, centred in a `size` x `size` image. With `tile` the background is the
// navy tile with stepped corners; otherwise it is transparent.
export function renderSprite(name, size, cell, { tile = true } = {}) {
  const grid = drawSprite(name);
  const n = grid.length;
  const offset = Math.floor((size - n * cell) / 2);
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const gx = Math.floor((x - offset) / cell);
      const gy = Math.floor((y - offset) / cell);
      const c = gx >= 0 && gy >= 0 && gx < n && gy < n ? grid[gy][gx] : null;
      let colour = c ? COLOURS[c] : null;
      if (!colour && tile && !inCorner(x, y, size, Math.max(1, cell))) colour = COLOURS.tile;
      if (!colour) continue;
      const o = (y * size + x) * 4;
      px[o] = colour[0];
      px[o + 1] = colour[1];
      px[o + 2] = colour[2];
      px[o + 3] = 255;
    }
  }
  return px;
}

// Minimal PNG writer for RGBA pixels (no extra packages needed).
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
export function encodePng(rgba, size) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  // Each row starts with a filter byte (0 = none).
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// The icon at a given size, drawn at a whole-pixel scale so it stays sharp.
// The large sprite has more detail, so it is used unless it would come out
// much smaller than the small one: a 48 px icon, for example, gets the small
// sprite at 3x (45 px) rather than the large one at 1x (31 px).
export function iconPng(size, { tile = true, fit = 1 } = {}) {
  const scaled = (name) => {
    const n = SPRITES[name].size;
    const cell = Math.floor((size * fit) / n);
    return { name, cell, drawn: n * cell };
  };
  const large = scaled("large");
  const small = scaled("small");
  const pick = large.cell >= 1 && large.drawn >= small.drawn * 0.85 ? large : small;
  return encodePng(renderSprite(pick.name, size, pick.cell, { tile }), size);
}

// An .ico file holding PNG images, as Windows Vista and later accept.
export function encodeIco(images) {
  const head = Buffer.alloc(6 + images.length * 16);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2); // icon
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + i * 16;
    head[e] = size >= 256 ? 0 : size; // 0 means 256
    head[e + 1] = size >= 256 ? 0 : size;
    head.writeUInt16LE(1, e + 4); // colour planes
    head.writeUInt16LE(32, e + 6); // bits per pixel
    head.writeUInt32LE(png.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...images.map((im) => im.png)]);
}

// The sprite as an SVG made of rectangles, for the browser tab icon. Runs of
// same-coloured pixels on a row are merged to keep the file small. Without
// `tile` the background stays transparent.
export function spriteSvg(name, { tile = true } = {}) {
  const grid = drawSprite(name);
  const n = grid.length;
  const size = n + 2; // one tile pixel of margin
  const hex = (c) => "#" + COLOURS[c].map((v) => v.toString(16).padStart(2, "0")).join("");
  const rects = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      const c = grid[y][x];
      let w = 1;
      while (x + w < n && grid[y][x + w] === c) w++;
      if (c) rects.push(`<rect x="${x + 1}" y="${y + 1}" width="${w}" height="1" fill="${hex(c)}"/>`);
      x += w;
    }
  }
  // Navy square with one-pixel steps cut from each corner.
  const tilePath =
    `<path d="M2 0H${size - 2}V1H${size - 1}V2H${size}V${size - 2}H${size - 1}V${size - 1}H${size - 2}V${size}` +
    `H2V${size - 1}H1V${size - 2}H0V2H1V1H2Z" fill="${TILE_HEX}"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges">`,
    "  <!-- Generated by `npm run icons` from scripts/pixel-icon.mjs. -->",
    ...(tile ? [`  ${tilePath}`] : []),
    ...rects.map((r) => `  ${r}`),
    "</svg>",
    "",
  ].join("\n");
}

// Android status-bar icon: a white silhouette of the small sprite, with the
// dial band left as a gap so it still reads as a timer.
export function statusBarVector() {
  const grid = drawSprite("small");
  const n = grid.length;
  const parts = [];
  for (let y = 0; y < n; y++) {
    let x = 0;
    while (x < n) {
      const solid = (c) => c !== null && c !== "line";
      if (!solid(grid[y][x])) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < n && solid(grid[y][x + w])) w++;
      parts.push(`M${x + 1},${y + 1}h${w}v1h-${w}z`);
      x += w;
    }
  }
  return `<?xml version="1.0" encoding="utf-8"?>
<!-- Status-bar notification icon: a single-colour silhouette of the app icon.
     Generated by \`npm run icons\` from scripts/pixel-icon.mjs. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="${n + 2}"
    android:viewportHeight="${n + 2}"
    android:tint="#FFFFFF">
    <path
        android:fillColor="#FFFFFFFF"
        android:pathData="${parts.join(" ")}" />
</vector>
`;
}
