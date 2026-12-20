// Aurora Mail Run — world definition.
// A dawn alpine valley: a winding river, a still lake, pine forests,
// three villages with lit windows, a castle on a crag, snow peaks all
// round, hot-air balloons drifting, and one grass strip by the lake.
// Everything is a pure function of position, so the valley is identical
// on every load and in every screenshot. No images, no network.

export const WATER_Y = 42;            // lake / river surface height (m)
export const WORLD_R = 5200;          // playable radius from origin

// Deterministic hash noise in [0,1).
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function smooth(t) { return t * t * (3 - 2 * t); }
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  const u = smooth(xf), v = smooth(zf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, z, oct = 4) {
  let s = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { s += amp * noise2(x * f, z * f); f *= 2.03; amp *= 0.5; }
  return s;
}

// The river snakes north through the valley floor; its centre line is
// x = riverX(z). The lake sits in the south basin around ( -350, -1500 ).
export function riverX(z) { return 620 * Math.sin(z * 0.00042) + 260 * Math.sin(z * 0.0011 + 1.7); }

// Grass strip on the lake's east shore, heading north (heading 0 = +Z).
export const RUNWAY = { x: 420, z: -1750, y: 58, heading: 0, length: 620, width: 46 };

export const VILLAGES = [
  { name: "Lakeside", x: 760, z: -1250, houses: 26, seed: 11 },
  { name: "Millbrook", x: -540, z: 240, houses: 22, seed: 23 },
  { name: "High Pasture", x: 980, z: 1560, houses: 18, seed: 37 },
];
export const CASTLE = { x: -1180, z: 980 };
export const LIGHTHOUSE = { x: -820, z: -1980 };

// Terrain height in metres. Valley floor near the river/lake, rising
// to snow peaks at the rim. The runway plateau is flattened in.
export function terrainH(x, z) {
  const dRiver = Math.abs(x - riverX(z));
  const valley = Math.pow(Math.min(1, dRiver / 1900), 1.65);
  const rim = Math.pow(Math.min(1.25, Math.hypot(x, z) / WORLD_R), 2.4);
  let h = 46 + valley * 620 + rim * 980;
  h += (fbm(x * 0.00055 + 9, z * 0.00055 + 3) - 0.5) * (140 + valley * 560);
  h += (fbm(x * 0.004, z * 0.004) - 0.5) * 26;
  // Lake basin: carve a smooth bowl so the water reads as a real lake.
  const dLake = Math.hypot(x + 350, z + 1500);
  const lakeBlend = smooth(Math.max(0, Math.min(1, (1150 - dLake) / 520)));
  h = h * (1 - lakeBlend) + 18 * lakeBlend;
  // River channel.
  const chan = smooth(Math.max(0, Math.min(1, (210 - dRiver) / 210)));
  if (z > -900) h = h * (1 - chan * 0.85) + 34 * chan * 0.85;
  // Castle crag.
  const dCastle = Math.hypot(x - CASTLE.x, z - CASTLE.z);
  h += 150 * Math.exp(-(dCastle * dCastle) / (2 * 260 * 260));
  // Runway plateau.
  const dx = x - RUNWAY.x, dz = z - RUNWAY.z;
  const along = Math.abs(dz), across = Math.abs(dx);
  const flat = smooth(Math.max(0, Math.min(1, (RUNWAY.length / 2 + 780 - along) / 780)))
    * smooth(Math.max(0, Math.min(1, (RUNWAY.width / 2 + 170 - across) / 170)));
  h = h * (1 - flat) + RUNWAY.y * flat;
  return h;
}

// Biome colour for a terrain point, dawn-lit. Returns [r,g,b].
export function terrainColor(x, z, h, slope) {
  const n = fbm(x * 0.006 + 40, z * 0.006);
  let r, g, b;
  if (h < WATER_Y + 3) { r = 196; g = 178; b = 128; }                    // shore sand
  else if (h < 210) { r = 86 + n * 44; g = 138 + n * 40; b = 62; }       // meadow
  else if (h < 520) { r = 52 + n * 30; g = 104 + n * 34; b = 58; }      // pine forest
  else if (h < 900) { r = 112 + n * 36; g = 104 + n * 30; b = 96; }     // rock
  else { r = 232; g = 238; b = 248; }                                    // snow
  if (slope > 0.85 && h > 300 && h < 950) { r = 96; g = 90; b = 88; }   // cliff faces
  // Dawn warmth: east-facing slopes catch first light (handled by caller
  // shading); here we only add gentle patchwork to the meadows.
  if (h >= WATER_Y + 3 && h < 210 && hash2(Math.floor(x / 240), Math.floor(z / 240)) > 0.62) {
    r += 34; g += 22; b -= 8;                                            // hay fields
  }
  return [r, g, b];
}

// The mail route: eight sky-rings from the strip, up the valley, round
// the castle, over the peaks and home. y is absolute altitude.
export const RINGS = [
  { name: "Lakeside Ring", x: 420, y: 240, z: -820, r: 46 },
  { name: "Millbrook Ring", x: -180, y: 330, z: 60, r: 44 },
  { name: "Castle Ring", x: -900, y: 560, z: 1080, r: 42 },
  { name: "High Pasture Ring", x: 620, y: 520, z: 1900, r: 44 },
  { name: "Peak Ring", x: 1750, y: 980, z: 900, r: 48 },
  { name: "Riverbend Ring", x: 900, y: 430, z: -240, r: 42 },
  { name: "Balloon Ring", x: -620, y: 380, z: -1080, r: 44 },
  { name: "Home Ring", x: 420, y: 260, z: -2050, r: 46 },
];

// Scattered scenery, generated once from seeds: pines, houses, balloons.
function scatter(count, seed, place) {
  const out = [];
  let s = seed * 7919 + 13;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let guard = 0;
  while (out.length < count && guard++ < count * 30) {
    const p = place(rnd);
    if (p) out.push(p);
  }
  return out;
}

export const PINES = scatter(900, 5, (rnd) => {
  const a = rnd() * Math.PI * 2, d = 300 + rnd() * 4200;
  const x = Math.cos(a) * d, z = Math.sin(a) * d;
  const h = terrainH(x, z);
  if (h < WATER_Y + 6 || h > 640) return null;
  if (Math.abs(x - RUNWAY.x) < 130 && Math.abs(z - RUNWAY.z) < 520) return null;
  return { x, z, y: h, s: 0.8 + rnd() * 0.9, tint: rnd() };
});

export const HOUSES = [];
for (const v of VILLAGES) {
  const hs = scatter(v.houses, v.seed, (rnd) => {
    const x = v.x + (rnd() - 0.5) * 560, z = v.z + (rnd() - 0.5) * 560;
    const h = terrainH(x, z);
    if (h < WATER_Y + 5 || h > 420) return null;
    return { x, z, y: h, w: 16 + rnd() * 14, d: 13 + rnd() * 10, ht: 9 + rnd() * 7,
             roof: rnd(), lit: 0.35 + rnd() * 0.6, rot: Math.floor(rnd() * 4) * Math.PI / 2 };
  });
  HOUSES.push(...hs);
}

export const BALLOONS = [
  { x: -700, y: 470, z: -950, hue: 8, phase: 0.0 },
  { x: 1050, y: 640, z: 420, hue: 210, phase: 2.1 },
  { x: -250, y: 720, z: 1650, hue: 285, phase: 4.0 },
  { x: 1500, y: 560, z: -1500, hue: 130, phase: 1.2 },
];

export const CLOUDS = scatter(70, 9, (rnd) => ({
  x: (rnd() - 0.5) * 11000, z: (rnd() - 0.5) * 11000,
  y: 1050 + rnd() * 650, s: 260 + rnd() * 520, a: 0.35 + rnd() * 0.4,
}));
