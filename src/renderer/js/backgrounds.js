// Procedural table surface textures (512x512 crisp heightmaps tinted to chosen color)

export const TEXTURES = {
  none: 'No texture',
  wool: 'Wool',
  felt: 'Felt',
  sheer: 'Linen',
  jacquard: 'Jacquard',
  leather: 'Leather',
  leather2: 'Leather 2',
  wood: 'Wood',
  cork: 'Cork',
  marble: 'Marble',
  // rewards for levels, see src/shared/extras.js
  bamboo: 'Bamboo mat',
  quilt: 'Quilt',
  parquet: 'Herringbone parquet',
  sand: 'Zen sand',
  honeycomb: 'Honeycomb',
  scales: 'Seigaiha waves',
  brickwork: 'Old bricks',
  constellation: 'Star map',
};

const DEFAULT_TILE_SIZE = 512;
const cache = new Map();

function rnd(seed) { let a = seed >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }
function hexToRgb(h) {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const n = m ? parseInt(m[1], 16) : 0x555555;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Tileable value noise for organic procedural surfaces
function valueNoise(size, cells, r) {
  const g = new Float32Array((cells + 1) * (cells + 1));
  for (let i = 0; i < g.length; i++) g[i] = r();
  for (let i = 0; i <= cells; i++) { g[i * (cells + 1) + cells] = g[i * (cells + 1)]; g[cells * (cells + 1) + i] = g[i]; }
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const fy = (y / size) * cells, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty);
    const row0 = iy * (cells + 1), row1 = row0 + (cells + 1);
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * cells, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx);
      const a = g[row0 + ix], b = g[row0 + ix + 1];
      const c = g[row1 + ix], d = g[row1 + ix + 1];
      const ab = a + (b - a) * sx;
      const cd = c + (d - c) * sx;
      out[y * size + x] = ab + (cd - ab) * sy;
    }
  }
  return out;
}

// Height map centered around 0 (-1..1), scale-consistent across S = 256..2048
function heightMap(kind, S) {
  const r = rnd(17 + kind.length * 31);
  const h = new Float32Array(S * S);
  const k = S / 512;
  const hiOct = S >= 1024 ? [512] : [];
  const fbm = (oct) => {
    const res = new Float32Array(S * S);
    let amp = 1, total = 0;
    for (const cells of oct) {
      if (cells >= S) continue;
      const n = valueNoise(S, cells, r);
      for (let i = 0; i < res.length; i++) res[i] += (n[i] - 0.5) * amp;
      total += amp; amp *= 0.55;
    }
    if (total > 0) for (let i = 0; i < res.length; i++) res[i] /= total;
    return res;
  };
  switch (kind) {
    case 'none': break;
    case 'wool': {
      const n = fbm([8, 32, 64, 128, 256, ...hiOct]);
      for (let i = 0; i < h.length; i++) h[i] = n[i] * 1.3 + (r() - 0.5) * 0.38;
      break;
    }
    case 'felt': {
      const n = fbm([16, 64, 128, 256, ...hiOct]);
      for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.8 + (r() - 0.5) * 0.28;
      break;
    }
    case 'sheer': {
      const n = fbm([8, 32, 128, ...hiOct]);
      const rowJ = Array.from({ length: 512 }, () => (r() - 0.5) * 0.75);
      const colJ = Array.from({ length: 512 }, () => (r() - 0.5) * 0.75);
      for (let y = 0; y < S; y++) {
        const py = y / k;
        const rj = rowJ[Math.floor(py) & 511];
        const sy = Math.sin(py * Math.PI / 4) * 0.35;
        for (let x = 0; x < S; x++) {
          const px = x / k;
          const t = sy + Math.sin(px * Math.PI / 4) * 0.35;
          h[y * S + x] = t + rj * 0.35 + colJ[Math.floor(px) & 511] * 0.35 + n[y * S + x] * 0.6 + (r() - 0.5) * 0.14;
        }
      }
      break;
    }
    case 'jacquard': {
      const n = fbm([16, 64, 128, ...hiOct]);
      for (let y = 0; y < S; y++) {
        const py = y / k;
        const v = (py % 64) - 32;
        for (let x = 0; x < S; x++) {
          const px = x / k;
          const u = (px % 64) - 32;
          const d = (Math.abs(u) + Math.abs(v)) / 32;
          const weave = (((px + py) % 6) < 3 ? 0.25 : -0.25) * (d < 0.85 ? 1 : 0.4);
          h[y * S + x] = weave + (d > 0.85 && d < 1 ? -0.6 : 0) + n[y * S + x] * 0.5;
        }
      }
      break;
    }
    case 'leather': {
      // Cell-accelerated periodic Voronoi for crisp leather grain at any resolution
      const G = 16, cell = S / G;
      const pts = new Float32Array(G * G * 2);
      for (let cy = 0; cy < G; cy++) for (let cx = 0; cx < G; cx++) {
        const idx = (cy * G + cx) * 2;
        pts[idx] = (cx + 0.1 + r() * 0.8) * cell;
        pts[idx + 1] = (cy + 0.1 + r() * 0.8) * cell;
      }
      const n = fbm([8, 32, 128, 256, ...hiOct]);
      const edgeW = 3.6 * k;
      for (let y = 0; y < S; y++) {
        const cy = Math.floor(y / cell);
        for (let x = 0; x < S; x++) {
          const cx = Math.floor(x / cell);
          let d1 = 1e9, d2 = 1e9;
          for (let oy = -1; oy <= 1; oy++) {
            const ny = (cy + oy + G) % G;
            for (let ox = -1; ox <= 1; ox++) {
              const nx = (cx + ox + G) % G;
              const idx = (ny * G + nx) * 2;
              let dx = Math.abs(x - pts[idx]), dy = Math.abs(y - pts[idx + 1]);
              if (dx > S * 0.5) dx = S - dx;
              if (dy > S * 0.5) dy = S - dy;
              const d = dx * dx + dy * dy;
              if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
            }
          }
          const edge = Math.sqrt(d2) - Math.sqrt(d1);
          h[y * S + x] = (edge < edgeW ? -0.85 : 0.25) + n[y * S + x] * 0.72;
        }
      }
      break;
    }
    case 'leather2': {
      const n = fbm([16, 48, 128, 256, ...hiOct]);
      for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.8;
      for (let j = 0; j < 4200; j++) {
        const cx = r() * S, cy = r() * S, rad = (2.5 + r() * 5.5) * k;
        const ir = Math.ceil(rad);
        for (let y = -ir; y <= ir; y++) for (let x = -ir; x <= ir; x++) {
          const d = Math.hypot(x, y) / rad;
          if (d > 1) continue;
          const xx = (Math.floor(cx + x) + S) % S, yy = (Math.floor(cy + y) + S) % S;
          h[yy * S + xx] += (1 - d) * 0.48;
        }
      }
      break;
    }
    case 'wood': {
      const n = fbm([4, 16, 64, 192, ...hiOct]);
      const plank = S / 4;
      const seamW = 3 * k;
      for (let y = 0; y < S; y++) {
        const py = y / k;
        const pi = Math.floor(y / plank);
        const shade = (rnd(pi * 7 + 3)() - 0.5) * 0.5;
        const seam = (y % plank) < seamW ? -1.2 : 0;
        for (let x = 0; x < S; x++) {
          const g = Math.sin((py * 0.5 + n[y * S + x] * 40) * 0.35 + pi * 3) * 0.35;
          h[y * S + x] = shade + g + n[y * S + x] * 0.65 + seam;
        }
      }
      break;
    }
    case 'cork': {
      const n = fbm([16, 64, 192, ...hiOct]);
      for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.65 + (r() < 0.05 ? -0.9 * r() : 0) + (r() < 0.035 ? 0.6 * r() : 0);
      break;
    }
    case 'marble': {
      const n = fbm([2, 4, 8, 16, 32, 96, ...hiOct]);
      for (let y = 0; y < S; y++) {
        const py = y / k;
        for (let x = 0; x < S; x++) {
          const px = x / k;
          const v = Math.sin((px * 0.01 + py * 0.006 + n[y * S + x] * 6) * Math.PI);
          h[y * S + x] = (Math.abs(v) < 0.06 ? -0.8 : 0) + Math.pow(Math.abs(v), 0.3) * 0.25 + n[y * S + x] * 0.3;
        }
      }
      break;
    }
    // The patterns below repeat every 512 px of the base size, so the tile has no seams
    case 'bamboo': {
      const n = fbm([8, 64, 192, ...hiOct]);
      const slat = Array.from({ length: 32 }, () => [(r() - 0.5) * 0.35, Math.floor(r() * 256)]);
      for (let y = 0; y < S; y++) {
        const py = y / k, row = Math.floor(py / 16) & 31, v = (py % 16) / 16, round = Math.sin(v * Math.PI) ** 0.6;
        for (let x = 0; x < S; x++) {
          const px = x / k, knot = Math.abs(((px + slat[row][1]) % 256) - 128), thread = Math.abs((px % 128) - 64);
          let v2 = round * 0.9 - 0.65 + slat[row][0] + n[y * S + x] * 0.5 + Math.sin(py * 2.1 + slat[row][1]) * 0.05;
          if (knot < 3) v2 -= 0.35 * (1 - knot / 3);
          if (thread < 3) v2 = (Math.floor(py / 16) % 2 ? 0.5 : -0.75) + (r() - 0.5) * 0.2;
          h[y * S + x] = v2;
        }
      }
      break;
    }
    case 'quilt': {
      const n = fbm([32, 128, 256, ...hiOct]);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const a = ((x + y) / k) / 64, b = ((x - y) / k) / 64;
        const u = Math.abs(Math.sin(a * Math.PI)), v = Math.abs(Math.sin(b * Math.PI));
        const seam = Math.min(u, v), stitch = seam < 0.07 && ((x / k) % 8) < 5;
        h[y * S + x] = Math.pow(u * v, 0.45) * 1.3 - 0.75 + (stitch ? 0.75 : 0) + n[y * S + x] * 0.3 + (r() - 0.5) * 0.08;
      }
      break;
    }
    case 'parquet': {
      const n = fbm([8, 32, 128, ...hiOct]);
      const shade = Array.from({ length: 512 }, () => (r() - 0.5) * 0.7);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const px = x / k, py = y / k, i = Math.floor(px / 32), j = Math.floor(py / 32), d = ((i - j) % 8 + 8) % 8;
        const flat = d < 4, along = flat ? d * 32 + (px % 32) : (7 - d) * 32 + (py % 32), across = flat ? py % 32 : px % 32;
        const id = flat ? ((i - d) & 15) * 16 + (j & 15) : 256 + (i & 15) * 16 + ((j - (7 - d)) & 15);
        const edge = Math.min(along, 128 - along, across, 32 - across);
        const grain = Math.sin(across * 0.9 + n[y * S + x] * 16 + id) * 0.13;
        h[y * S + x] = (edge < 1.3 ? -1.1 : 0) + shade[id] + grain + n[y * S + x] * 0.45;
      }
      break;
    }
    case 'sand': {
      const n = fbm([4, 32, 256, ...hiOct]);
      const stones = [[128, 160, 104], [392, 400, 88]];
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const px = x / k, py = y / k;
        let phase = (py + Math.sin((px / 256) * Math.PI) * 14) / 16;
        for (const [sx, sy, rad] of stones) {
          let dx = Math.abs(px - sx), dy = Math.abs(py - sy); if (dx > 256) dx = 512 - dx; if (dy > 256) dy = 512 - dy;
          const d = Math.hypot(dx, dy); if (d < rad) phase = d / 16;
        }
        h[y * S + x] = Math.sin(phase * Math.PI * 2) * 0.42 + n[y * S + x] * 0.4 + (r() - 0.5) * 0.3;
      }
      break;
    }
    case 'honeycomb': {
      const n = fbm([8, 64, 256, ...hiOct]);
      const RH = 51.2, shade = Array.from({ length: 80 }, () => (r() - 0.5) * 0.45);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const px = x / k, py = y / k, row = Math.floor(py / RH);
        let d1 = 1e9, d2 = 1e9, id = 0;
        for (let q = row - 1; q <= row + 2; q++) {
          const off = q & 1 ? 32 : 0, c0 = Math.floor((px - off) / 64);
          for (let c = c0; c <= c0 + 1; c++) {
            const d = Math.hypot(px - off - c * 64, (py - q * RH) * 1.083);
            if (d < d1) { d2 = d1; d1 = d; id = ((q + 10) % 10) * 8 + ((c + 8) & 7); } else if (d < d2) d2 = d;
          }
        }
        const wall = d2 - d1;
        h[y * S + x] = wall < 7 ? 0.65 - wall * 0.03 : -0.35 + shade[id] * 0.6 - Math.max(0, 1 - wall / 22) * 0.35 + n[y * S + x] * 0.35;
      }
      break;
    }
    case 'scales': {
      const n = fbm([16, 128, 256, ...hiOct]);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const px = x / k, py = y / k;
        let v = 0;
        for (let q = Math.floor(py / 32) + 2; q >= Math.floor(py / 32) - 1; q--) { // lower rows lie on top
          const off = q & 1 ? 64 : 0, dx = ((px - off) % 128 + 192) % 128 - 64, d = Math.hypot(dx, py - q * 32);
          if (d >= 64 || py > q * 32) continue;
          v = Math.sin((d / 64) * Math.PI * 7 + 1.2) > 0.15 ? 0.4 : -0.35;
          if (d > 60) v = -0.7;
          break;
        }
        h[y * S + x] = v * 0.8 + n[y * S + x] * 0.35;
      }
      break;
    }
    case 'brickwork': {
      const n = fbm([16, 64, 128, 256, ...hiOct]);
      const shade = Array.from({ length: 64 }, () => (r() - 0.5) * 0.8);
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const py = y / k, row = Math.floor(py / 32) & 15, px = (x / k + (row & 1) * 32) % 512, v = n[y * S + x];
        const ex = px % 64, ey = py % 32, edge = Math.min(ex, 64 - ex, ey, 32 - ey) + v * 4;
        h[y * S + x] = edge < 2.6 ? -0.85 + v * 0.4 : shade[(row % 8) * 8 + Math.floor(px / 64)] * 0.6 + v * 0.95 + (edge < 4.5 ? -0.12 : 0.12);
      }
      break;
    }
    case 'constellation': {
      const n = fbm([3, 6, 12, 48, ...hiOct]);
      for (let i = 0; i < h.length; i++) h[i] = n[i] * 0.9 - 0.12;
      const dot = (cx, cy, rad, v) => {
        const R2 = Math.ceil(rad * k) + 1, X = cx * k, Y = cy * k;
        for (let y = -R2; y <= R2; y++) for (let x = -R2; x <= R2; x++) {
          const d = Math.hypot(x, y) / (rad * k); if (d > 1) continue;
          const i = ((Math.floor(Y + y) + 2 * S) % S) * S + ((Math.floor(X + x) + 2 * S) % S);
          h[i] = Math.max(h[i], h[i] + (v - h[i]) * (1 - d * d));
        }
      };
      for (let i = 0; i < 260; i++) dot(r() * 512, r() * 512, 0.8 + r() * 0.9, 0.5 + r());
      for (let c = 0; c < 7; c++) { // chains of bright stars joined with thin lines
        let x = r() * 512, y = r() * 512, a = r() * 6.28;
        for (let s = 0; s < 5; s++) {
          const nx = x + Math.cos(a) * (34 + r() * 40), ny = y + Math.sin(a) * (34 + r() * 40), len = Math.hypot(nx - x, ny - y);
          dot(x, y, 3.4, 2.6);
          if (s < 4) for (let p = 7; p < len - 7; p += 0.5) dot(x + (nx - x) * (p / len), y + (ny - y) * (p / len), 0.8, 0.7);
          x = nx; y = ny; a += (r() - 0.5) * 2.2;
        }
      }
      break;
    }
  }
  return h;
}

const hmCache = new Map();

/** Crisp procedural surface tile tinted to `color` at resolution `size` (256..2048) */
export function backgroundTile(kind, color, strength = 1, size = DEFAULT_TILE_SIZE) {
  const S = Math.max(256, Math.min(2048, size | 0 || DEFAULT_TILE_SIZE));
  const key = kind + ':' + color + ':' + strength.toFixed(2) + ':' + S;
  if (cache.has(key)) return cache.get(key);
  const hmKey = kind + ':' + S;
  if (!hmCache.has(hmKey)) {
    if (hmCache.size > 16) hmCache.delete(hmCache.keys().next().value);
    hmCache.set(hmKey, heightMap(kind, S));
  }
  const h = hmCache.get(hmKey);
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const [R, G, B] = hexToRgb(color);
  const amp = 46 * strength;
  const step = Math.max(1, Math.round(S / 512));
  for (let i = 0; i < S * S; i++) {
    const x = i % S, y = (i / S) | 0;
    const hx = h[y * S + ((x + step) % S)] - h[i], hy = h[((y + step) % S) * S + x] - h[i];
    let bevel = (-hx - hy) * 0.9;
    if (step > 1) {
      const fx = h[y * S + ((x + 1) % S)] - h[i], fy = h[((y + 1) % S) * S + x] - h[i];
      bevel = bevel * 0.65 + (-fx - fy) * 0.55;
    }
    const v = h[i] * amp + bevel * amp;
    img.data[i * 4] = R + v; img.data[i * 4 + 1] = G + v; img.data[i * 4 + 2] = B + v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  cache.set(key, c);
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  return c;
}

/** Neutral grey material-matched micro-grain tile for zoom-adaptive detail overlay (no macro seams) */
const detailTileCache = new Map();
export function backgroundDetailTile(kind, strength = 1) {
  const key = kind + ':' + strength.toFixed(2);
  if (detailTileCache.has(key)) return detailTileCache.get(key);
  const S = 512;
  const r = rnd(911 + kind.length * 53);
  const n1 = valueNoise(S, 64, r);
  const n2 = valueNoise(S, 192, r);
  const h = new Float32Array(S * S);
  const isWood = kind === 'wood' || kind === 'bamboo';
  const isFabric = kind === 'sheer' || kind === 'jacquard' || kind === 'quilt';
  const isMineral = kind === 'marble';
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const i = y * S + x;
      let val = (n1[i] - 0.5) * 0.45 + (n2[i] - 0.5) * 0.55 + (r() - 0.5) * 0.25;
      if (isWood) {
        // Fine horizontal wood fiber micro-grain without plank seams
        val = (n1[y * S + ((x >> 2) % S)] - 0.5) * 0.7 + (n2[i] - 0.5) * 0.35 + (r() - 0.5) * 0.14;
      } else if (isFabric) {
        val = val * 0.75 + (Math.sin(x * Math.PI / 2) + Math.sin(y * Math.PI / 2)) * 0.16;
      } else if (isMineral) {
        val *= 0.45;
      }
      h[i] = val;
    }
  }
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  const amp = 42 * Math.min(1.2, strength * 0.9);
  for (let i = 0; i < S * S; i++) {
    const x = i % S, y = (i / S) | 0;
    const hx = h[y * S + ((x + 1) % S)] - h[i], hy = h[((y + 1) % S) * S + x] - h[i];
    const v = Math.max(-127, Math.min(127, Math.round(h[i] * amp + (-hx - hy) * amp * 0.85)));
    // Alpha-blended micro-relief (uses fast hardware source-over instead of costly overlay blend)
    const cVal = v >= 0 ? 255 : 0;
    img.data[i * 4] = cVal;
    img.data[i * 4 + 1] = cVal;
    img.data[i * 4 + 2] = cVal;
    img.data[i * 4 + 3] = Math.min(255, Math.abs(v) * 2);
  }
  g.putImageData(img, 0, 0);
  detailTileCache.set(key, c);
  if (detailTileCache.size > 12) detailTileCache.delete(detailTileCache.keys().next().value);
  return c;
}
