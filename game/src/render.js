// Aurora Mail Run — software 3D renderer (canvas 2D, no libraries).
// A heightfield valley mesh with dawn shading and distance haze, a
// reflective lake, pine forests, lit villages, a castle, balloons,
// glowing mail-rings and a grass strip — then the aeroplane itself in
// chase view, or a lit instrument panel in cockpit view. The HUD always
// shows altitude, airspeed and heading, plus a compass tape, a minimap
// of the route and a target arrow.
import { terrainH, terrainColor, WATER_Y, RUNWAY, RINGS, PINES, HOUSES,
         BALLOONS, CLOUDS, CASTLE, LIGHTHOUSE, VILLAGES, riverX, hash2 } from "./world.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
function mix(c1, c2, t) { return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)]; }
function css(c, a = 1) { return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`; }
const HAZE = [238, 196, 164];

export function makeCamera(plane, mode, time) {
  const h = plane.heading, p = plane.pitch;
  let cam;
  if (mode === "cockpit") {
    cam = { x: plane.x + Math.sin(h) * 2.2, y: plane.y + 2.6, z: plane.z + Math.cos(h) * 2.2 };
  } else {
    const back = 34, up = 11;
    cam = { x: plane.x - Math.sin(h) * back, y: plane.y + up, z: plane.z - Math.cos(h) * back };
    const ground = terrainH(cam.x, cam.z) + 4;
    if (cam.y < ground) cam.y = ground;
  }
  const buffet = plane.buffet * 0.012;
  const pitch = p * 0.82 + (mode === "cockpit" ? 0.015 : 0.085)
    + Math.sin(time * 47) * buffet;
  const roll = plane.roll * (mode === "cockpit" ? 0.92 : 0.55)
    + Math.cos(time * 39) * buffet;
  const F = [Math.sin(h) * Math.cos(pitch), Math.sin(pitch), Math.cos(h) * Math.cos(pitch)];
  let R = [Math.cos(h), 0, -Math.sin(h)];
  let U = [F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0]];
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const R2 = R.map((v, i) => v * cr + U[i] * sr);
  const U2 = U.map((v, i) => v * cr - R[i] * sr);
  return { cam, F, R: R2, U: U2 };
}

function projector(W, H, view) {
  const focal = H * 1.18, cx = W / 2, cy = H * 0.46;
  return (x, y, z) => {
    const dx = x - view.cam.x, dy = y - view.cam.y, dz = z - view.cam.z;
    const cz = dx * view.F[0] + dy * view.F[1] + dz * view.F[2];
    if (cz < 2) return null;
    const px = dx * view.R[0] + dy * view.R[1] + dz * view.R[2];
    const py = dx * view.U[0] + dy * view.U[1] + dz * view.U[2];
    return { x: cx + (px / cz) * focal, y: cy - (py / cz) * focal, z: cz, s: focal / cz };
  };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawSky(ctx, W, H, plane, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#1d2a52");
  g.addColorStop(0.34, "#4a5f96");
  g.addColorStop(0.58, "#c98a7d");
  g.addColorStop(0.72, "#f4b183");
  g.addColorStop(1, "#f7c489");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Fading dawn stars up high.
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 90; i++) {
    const sx = hash2(i, 7) * W, sy = hash2(i, 13) * H * 0.3;
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(time * 0.7 + i));
    ctx.globalAlpha = tw * (1 - sy / (H * 0.32));
    ctx.fillRect(sx, sy, 1.6, 1.6);
  }
  ctx.globalAlpha = 1;
  // Sun low in the east: glow shifts with heading so turning feels real.
  const sunAz = Math.PI / 2;                       // east
  let rel = sunAz - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.5) {
    const sx = W / 2 + Math.tan(rel) * H * 1.18;
    const sy = H * 0.46 - Math.tan(0.10 - plane.pitch * 0.8) * H * 1.18;
    const rg = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.55);
    rg.addColorStop(0, "rgba(255,236,190,0.95)");
    rg.addColorStop(0.12, "rgba(255,190,120,0.55)");
    rg.addColorStop(1, "rgba(255,160,110,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    ctx.beginPath(); ctx.arc(sx, sy, H * 0.035, 0, 7);
    ctx.fillStyle = "#fff3d0"; ctx.fill();
  }
  // Far peak silhouettes on the horizon.
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  for (let i = 0; i <= 24; i++) {
    const az = plane.heading + (i / 24 - 0.5) * 2.2;
    const peak = 0.50 + 0.13 * Math.abs(Math.sin(az * 3.1 + 1.3)) * (0.6 + 0.4 * Math.sin(az * 7.7));
    ctx.lineTo((i / 24) * W, H * peak + plane.pitch * H * 0.5);
  }
  ctx.lineTo(W, H * 0.66); ctx.lineTo(0, H * 0.66);
  ctx.closePath();
  ctx.fillStyle = "rgba(74,84,128,0.55)";
  ctx.fill();
}

function drawTerrain(ctx, W, H, view, proj, time) {
  const STEP = 92, N = 34;
  // Centre the mesh ahead of the camera so the near ground under the
  // aeroplane is drawn instead of leaving a hole at the frame bottom.
  const gx = Math.round((view.cam.x + view.F[0] * 850) / STEP);
  const gz = Math.round((view.cam.z + view.F[2] * 850) / STEP);
  const verts = [];
  for (let j = -N; j <= N; j++) {
    const row = [];
    for (let i = -N; i <= N; i++) {
      const x = (gx + i) * STEP, z = (gz + j) * STEP;
      row.push({ x, z, y: terrainH(x, z) });
    }
    verts.push(row);
  }
  const quads = [];
  for (let j = 0; j < 2 * N; j++) {
    for (let i = 0; i < 2 * N; i++) {
      const a = verts[j][i], b = verts[j][i + 1], c = verts[j + 1][i + 1], d = verts[j + 1][i];
      const mx = (a.x + c.x) / 2, mz = (a.z + c.z) / 2;
      const dist = Math.hypot(mx - view.cam.x, mz - view.cam.z);
      if (dist > 3950) continue;
      quads.push({ a, b, c, d, mx, mz, dist, my: (a.y + b.y + c.y + d.y) / 4 });
    }
  }
  quads.sort((p, q) => q.dist - p.dist);
  const sun = [0.86, 0.34, 0.2];
  for (const q of quads) {
    const pts = [q.a, q.b, q.c, q.d].map(v => proj(v.x, v.y, v.z));
    if (pts.some(p => !p)) continue;
    if (pts.every(p => p.x < -80 || p.x > W + 80 || p.y < -80 || p.y > H + 80)) continue;
    const slope = Math.abs(q.b.y - q.a.y) / STEP + Math.abs(q.d.y - q.a.y) / STEP;
    let col = terrainColor(q.mx, q.mz, q.my, slope);
    // Dawn shading from the height gradient against the eastern sun.
    const nx = (q.a.y - q.b.y) / STEP, nz = (q.a.y - q.d.y) / STEP;
    const shade = clamp(0.78 + (nx * sun[0] + nz * sun[2]) * 0.55, 0.52, 1.18);
    col = col.map(v => clamp(v * shade, 0, 255));
    const fog = clamp((q.dist - 900) / 2600, 0, 0.82);
    poly(ctx, pts, css(mix(col, HAZE, fog)));
    // Water where the ground dips under the lake/river surface.
    if (q.my < WATER_Y + 1) {
      const wpts = [q.a, q.b, q.c, q.d].map(v => proj(v.x, WATER_Y, v.z));
      if (wpts.every(p => p)) {
        const sparkle = hash2(Math.floor(q.mx / 90), Math.floor(q.mz / 90) + Math.floor(time * 2));
        const base = mix([64, 110, 150], [244, 170, 120], 0.34 + sparkle * 0.18);
        poly(ctx, wpts, css(mix(base, HAZE, fog * 0.7), 0.92));
      }
    }
  }
}

function drawRunway(ctx, proj, time) {
  const { x, z, y, length, width } = RUNWAY;
  const c = [[x - width / 2, z - length / 2], [x + width / 2, z - length / 2],
             [x + width / 2, z + length / 2], [x - width / 2, z + length / 2]];
  const pts = c.map(([px, pz]) => proj(px, y + 0.4, pz));
  if (pts.some(p => !p)) return;
  poly(ctx, pts, "#5d6b52");
  const inner = [[x - width / 2 + 4, z - length / 2 + 6], [x + width / 2 - 4, z - length / 2 + 6],
                 [x + width / 2 - 4, z + length / 2 - 6], [x - width / 2 + 4, z + length / 2 - 6]]
    .map(([px, pz]) => proj(px, y + 0.6, pz));
  if (inner.every(p => p)) poly(ctx, inner, "#6f7f5e");
  // Centreline dashes + threshold bars.
  ctx.strokeStyle = "rgba(255,250,230,0.9)";
  for (let i = 0; i < 12; i++) {
    const z0 = z - length / 2 + 30 + i * 48;
    const p1 = proj(x, y + 0.8, z0), p2 = proj(x, y + 0.8, z0 + 24);
    if (!p1 || !p2) continue;
    ctx.lineWidth = Math.max(1, p1.s * 1.6);
    ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
  }
  // Edge lights, warm and blinking gently — the strip reads from far off.
  for (let i = 0; i <= 10; i++) {
    const lz = z - length / 2 + (i / 10) * length;
    for (const side of [-1, 1]) {
      const p = proj(x + side * (width / 2 + 3), y + 1.6, lz);
      if (!p) continue;
      const glow = 0.65 + 0.35 * Math.sin(time * 2.4 + i);
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.4, p.s * 1.5), 0, 7);
      ctx.fillStyle = `rgba(255,196,92,${glow})`;
      ctx.fill();
    }
  }
  // Windsock.
  const pole = proj(x + width / 2 + 26, y, z - 60);
  const top = proj(x + width / 2 + 26, y + 13, z - 60);
  const tip = proj(x + width / 2 + 26 + 9, y + 11.4, z - 64);
  if (pole && top && tip) {
    ctx.strokeStyle = "#e8e2d2"; ctx.lineWidth = Math.max(1, pole.s);
    ctx.beginPath(); ctx.moveTo(pole.x, pole.y); ctx.lineTo(top.x, top.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(tip.x, tip.y);
    ctx.strokeStyle = "#e86a3a"; ctx.lineWidth = Math.max(1.5, pole.s * 2.2); ctx.stroke();
  }
}

function drawObjects(ctx, W, H, view, proj, time, plane) {
  const items = [];
  const near = (x, z, r) => Math.hypot(x - view.cam.x, z - view.cam.z) < r;
  for (const t of PINES) if (near(t.x, t.z, 2500)) items.push({ d: Math.hypot(t.x - view.cam.x, t.z - view.cam.z), kind: "pine", o: t });
  for (const hs of HOUSES) if (near(hs.x, hs.z, 3200)) items.push({ d: Math.hypot(hs.x - view.cam.x, hs.z - view.cam.z), kind: "house", o: hs });
  items.push({ d: Math.hypot(CASTLE.x - view.cam.x, CASTLE.z - view.cam.z), kind: "castle", o: CASTLE });
  items.push({ d: Math.hypot(LIGHTHOUSE.x - view.cam.x, LIGHTHOUSE.z - view.cam.z), kind: "lighthouse", o: LIGHTHOUSE });
  for (const b of BALLOONS) items.push({ d: Math.hypot(b.x - view.cam.x, b.z - view.cam.z), kind: "balloon", o: b });
  items.sort((a, b) => b.d - a.d);

  for (const it of items) {
    const o = it.o;
    if (it.kind === "pine") {
      const base = proj(o.x, o.y, o.z), top = proj(o.x, o.y + 17 * o.s, o.z);
      if (!base || !top) continue;
      const w = Math.max(1, base.s * 5.2 * o.s);
      const fog = clamp((it.d - 900) / 2200, 0, 0.8);
      const col = mix([34 + o.tint * 22, 84 + o.tint * 26, 44], HAZE, fog);
      ctx.fillStyle = css(col);
      for (let tier = 0; tier < 3; tier++) {
        const ty = base.y - (base.y - top.y) * (tier / 3);
        const tw = w * (1 - tier * 0.26);
        ctx.beginPath();
        ctx.moveTo(base.x - tw, ty);
        ctx.lineTo(base.x + tw, ty);
        ctx.lineTo(base.x, ty - (base.y - top.y) / 2.6);
        ctx.closePath(); ctx.fill();
      }
    } else if (it.kind === "house") {
      const p = proj(o.x, o.y, o.z);
      if (!p) continue;
      const w = Math.max(2, p.s * o.w), ht = Math.max(2, p.s * o.ht);
      const fog = clamp((it.d - 1000) / 2400, 0, 0.8);
      ctx.fillStyle = css(mix([238, 226, 204], HAZE, fog));
      ctx.fillRect(p.x - w / 2, p.y - ht, w, ht);
      ctx.beginPath();
      ctx.moveTo(p.x - w * 0.62, p.y - ht);
      ctx.lineTo(p.x + w * 0.62, p.y - ht);
      ctx.lineTo(p.x, p.y - ht * 1.72);
      ctx.closePath();
      ctx.fillStyle = css(mix(o.roof > 0.5 ? [164, 62, 44] : [96, 74, 66], HAZE, fog));
      ctx.fill();
      // Lit windows: the villages are waking up.
      if (p.s > 0.35) {
        ctx.fillStyle = `rgba(255,204,110,${0.55 + o.lit * 0.45})`;
        const ww = Math.max(1.2, w * 0.13);
        ctx.fillRect(p.x - w * 0.3, p.y - ht * 0.62, ww, ww * 1.3);
        ctx.fillRect(p.x + w * 0.16, p.y - ht * 0.62, ww, ww * 1.3);
        if (o.lit > 0.7) ctx.fillRect(p.x - ww / 2, p.y - ht * 0.3, ww, ww * 1.5);
      }
    } else if (it.kind === "castle") {
      const gy = terrainH(o.x, o.z);
      const p = proj(o.x, gy, o.z);
      if (!p) continue;
      const fog = clamp((it.d - 1000) / 2600, 0, 0.75);
      const stone = css(mix([168, 158, 148], HAZE, fog));
      const w = Math.max(3, p.s * 46), ht = Math.max(4, p.s * 52);
      ctx.fillStyle = stone;
      ctx.fillRect(p.x - w / 2, p.y - ht * 0.62, w, ht * 0.62);
      for (const side of [-0.42, 0.42]) {
        ctx.fillRect(p.x + side * w - w * 0.11, p.y - ht, w * 0.22, ht);
        ctx.beginPath();
        ctx.moveTo(p.x + side * w - w * 0.16, p.y - ht);
        ctx.lineTo(p.x + side * w + w * 0.16, p.y - ht);
        ctx.lineTo(p.x + side * w, p.y - ht * 1.34);
        ctx.closePath();
        ctx.fillStyle = css(mix([70, 84, 130], HAZE, fog));
        ctx.fill();
        ctx.fillStyle = stone;
      }
      ctx.fillStyle = "rgba(255,204,110,0.95)";
      const ww = Math.max(1.4, w * 0.05);
      ctx.fillRect(p.x - ww / 2, p.y - ht * 0.5, ww, ww * 1.8);
      ctx.fillRect(p.x - w * 0.42 - ww / 2, p.y - ht * 0.8, ww, ww * 1.8);
      ctx.fillRect(p.x + w * 0.42 - ww / 2, p.y - ht * 0.8, ww, ww * 1.8);
      // Banner.
      const fx = p.x, fy = p.y - ht * 1.34;
      ctx.beginPath();
      ctx.moveTo(fx, fy); ctx.lineTo(fx + w * 0.2, fy + ht * 0.05); ctx.lineTo(fx, fy + ht * 0.1);
      ctx.closePath(); ctx.fillStyle = "#c8402e"; ctx.fill();
    } else if (it.kind === "lighthouse") {
      const gy = Math.max(terrainH(o.x, o.z), WATER_Y);
      const p = proj(o.x, gy, o.z);
      if (!p) continue;
      const w = Math.max(2, p.s * 9), ht = Math.max(4, p.s * 44);
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 ? "#c8402e" : "#f2ead8";
        const segW = w * (1 - i * 0.12);
        ctx.fillRect(p.x - segW / 2, p.y - ht * (i + 1) / 4, segW, ht / 4);
      }
      const lampY = p.y - ht - Math.max(2, p.s * 4);
      const beam = 0.5 + 0.5 * Math.sin(time * 0.9);
      const rg = ctx.createRadialGradient(p.x, lampY, 1, p.x, lampY, Math.max(14, p.s * 60));
      rg.addColorStop(0, `rgba(255,230,160,${0.75 * beam + 0.2})`);
      rg.addColorStop(1, "rgba(255,230,160,0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(14, p.s * 60), 0, 7); ctx.fill();
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(p.x, lampY, Math.max(1.6, p.s * 2.4), 0, 7); ctx.fill();
    } else if (it.kind === "balloon") {
      const bob = Math.sin(time * 0.24 + o.phase) * 14;
      const drift = Math.sin(time * 0.05 + o.phase) * 60;
      const p = proj(o.x + drift, o.y + bob, o.z);
      if (!p) continue;
      const r = Math.max(3, p.s * 21);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r * Math.abs(Math.cos(i * 0.42)) * 0.92 + r * 0.08, r * 1.12, 0, 0, 7);
        ctx.fillStyle = `hsla(${o.hue + i * 26},72%,${52 + Math.abs(i) * 5}%,0.96)`;
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(60,44,30,0.8)";
      ctx.lineWidth = Math.max(1, p.s * 0.7);
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x - r * 0.22, p.y + r * 1.5);
      ctx.moveTo(p.x + r * 0.4, p.y + r * 0.95); ctx.lineTo(p.x + r * 0.22, p.y + r * 1.5);
      ctx.stroke();
      ctx.fillStyle = "#7a5230";
      ctx.fillRect(p.x - r * 0.24, p.y + r * 1.5, r * 0.48, r * 0.34);
    }
  }
  // Clouds drift over everything, soft and dawn-pink underneath.
  for (const c of CLOUDS) {
    const p = proj(c.x + Math.sin(time * 0.02 + c.z) * 40, c.y, c.z);
    if (!p || p.z > 9000 || p.z < 850) continue;
    const r = Math.min(c.s * p.s, H * 0.17);
    if (r < 6) continue;
    for (let i = 0; i < 5; i++) {
      const ox = (hash2(i, c.x) - 0.5) * r * 1.5, oy = (hash2(i, c.z) - 0.5) * r * 0.34;
      const rg = ctx.createRadialGradient(p.x + ox, p.y + oy, 1, p.x + ox, p.y + oy, r * 0.62);
      rg.addColorStop(0, `rgba(255,240,232,${c.a * 0.55})`);
      rg.addColorStop(0.7, `rgba(250,205,190,${c.a * 0.3})`);
      rg.addColorStop(1, "rgba(250,205,190,0)");
      ctx.fillStyle = rg;
      ctx.beginPath(); ctx.ellipse(p.x + ox, p.y + oy, r * 0.72, r * 0.34, 0, 0, 7); ctx.fill();
    }
  }
  void plane; void W; void H;
}

function drawRings(ctx, proj, time, ringIdx, plane) {
  RINGS.forEach((ring, i) => {
    const prev = i === 0 ? { x: RUNWAY.x, z: RUNWAY.z } : RINGS[i - 1];
    let nx = ring.x - prev.x, nz = ring.z - prev.z;
    const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const sx = nz, sz = -nx;                       // ring side axis
    const pts = [];
    for (let k = 0; k <= 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      const px = ring.x + sx * Math.cos(a) * ring.r;
      const pz = ring.z + sz * Math.cos(a) * ring.r;
      const py = ring.y + Math.sin(a) * ring.r;
      const p = proj(px, py, pz);
      if (!p) return;
      pts.push(p);
    }
    const active = i === ringIdx, done = i < ringIdx;
    const pulse = active ? 0.75 + 0.25 * Math.sin(time * 4) : 1;
    ctx.beginPath();
    pts.forEach((p, k) => k ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
    ctx.strokeStyle = done ? "rgba(120,220,150,0.35)"
      : active ? `rgba(255,196,64,${pulse})` : "rgba(255,220,150,0.4)";
    ctx.lineWidth = Math.max(2, pts[0].s * (active ? 3.4 : 2));
    ctx.shadowColor = active ? "rgba(255,180,60,0.9)" : "transparent";
    ctx.shadowBlur = active ? 18 : 0;
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (active) {
      // Light pillar so the target reads across the valley.
      const top = proj(ring.x, ring.y + 320, ring.z);
      const bot = proj(ring.x, Math.max(terrainH(ring.x, ring.z), WATER_Y), ring.z);
      const ctr = proj(ring.x, ring.y, ring.z);
      if (top && bot && ctr) {
        const g = ctx.createLinearGradient(0, top.y, 0, bot.y);
        g.addColorStop(0, "rgba(255,210,110,0)");
        g.addColorStop(0.5, "rgba(255,210,110,0.20)");
        g.addColorStop(1, "rgba(255,210,110,0.02)");
        ctx.fillStyle = g;
        const w = Math.max(3, ctr.s * ring.r * 0.5);
        ctx.fillRect(ctr.x - w / 2, top.y, w, bot.y - top.y);
      }
      // Chevrons pointing through the ring.
      const dist = Math.hypot(ring.x - plane.x, ring.z - plane.z);
      if (ctr && dist < 900) {
        ctx.fillStyle = "rgba(255,214,120,0.95)";
        ctx.font = `700 ${Math.max(13, ctr.s * 9)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(ring.name, ctr.x, ctr.y - ring.r * ctr.s - 12);
      }
    }
  });
}

function drawPlaneChase(ctx, W, H, plane, time) {
  const cx = W / 2, cy = H * 0.56 + Math.sin(time * 2.1) * 2;
  const s = H / 800;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll * 0.62);
  ctx.scale(s, s);
  // Wing shadow side then sun side.
  const wing = (side, col) => {
    ctx.beginPath();
    ctx.moveTo(side * 14, 6);
    ctx.lineTo(side * 168, -16 - Math.abs(plane.roll) * 8);
    ctx.lineTo(side * 176, -2);
    ctx.lineTo(side * 20, 26);
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  wing(-1, "#a52f24");
  wing(1, "#c8402e");
  // Wing stripes + roundels.
  for (const side of [-1, 1]) {
    ctx.fillStyle = "#f4e3c2";
    ctx.fillRect(side > 0 ? 118 : -146, -14, 28, 15);
    ctx.beginPath(); ctx.arc(side * 84, 2, 13, 0, 7);
    ctx.fillStyle = "#2e5f8a"; ctx.fill();
    ctx.beginPath(); ctx.arc(side * 84, 2, 7, 0, 7);
    ctx.fillStyle = "#f4e3c2"; ctx.fill();
  }
  // Tailplane + fin.
  ctx.beginPath();
  ctx.moveTo(-58, 74); ctx.lineTo(58, 74); ctx.lineTo(44, 92); ctx.lineTo(-44, 92);
  ctx.closePath(); ctx.fillStyle = "#a52f24"; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-7, 88); ctx.lineTo(0, 34); ctx.lineTo(9, 88);
  ctx.closePath(); ctx.fillStyle = "#c8402e"; ctx.fill();
  ctx.fillStyle = "#f4e3c2"; ctx.fillRect(-2.5, 52, 5, 26);
  // Fuselage.
  const fg = ctx.createLinearGradient(-26, 0, 26, 0);
  fg.addColorStop(0, "#8f2a20"); fg.addColorStop(0.45, "#d84c36"); fg.addColorStop(1, "#a52f24");
  ctx.beginPath();
  ctx.ellipse(0, 26, 27, 78, 0, 0, 7);
  ctx.fillStyle = fg; ctx.fill();
  ctx.fillStyle = "#f4e3c2";
  ctx.beginPath(); ctx.ellipse(0, 66, 20, 30, 0, 0, 7); ctx.fill();
  // Canopy with dawn glint.
  const cg = ctx.createLinearGradient(-14, -18, 14, 22);
  cg.addColorStop(0, "#bfe2f2"); cg.addColorStop(0.5, "#3d6a8c"); cg.addColorStop(1, "#22455e");
  ctx.beginPath(); ctx.ellipse(0, 2, 15, 30, 0, 0, 7);
  ctx.fillStyle = cg; ctx.fill();
  ctx.beginPath(); ctx.ellipse(-5, -10, 5, 13, -0.4, 0, 7);
  ctx.fillStyle = "rgba(255,240,210,0.75)"; ctx.fill();
  // Mail satchel stripe.
  ctx.fillStyle = "#7a5230"; ctx.fillRect(-24, 38, 48, 9);
  ctx.fillStyle = "#f4e3c2"; ctx.fillRect(-9, 39.5, 18, 6);
  // Gear.
  if (plane.gear) {
    ctx.strokeStyle = "#333"; ctx.lineWidth = 5;
    for (const side of [-1, 1]) {
      ctx.beginPath(); ctx.moveTo(side * 16, 34); ctx.lineTo(side * 30, 62); ctx.stroke();
      ctx.beginPath(); ctx.arc(side * 32, 68, 11, 0, 7);
      ctx.fillStyle = "#22252a"; ctx.fill();
      ctx.beginPath(); ctx.arc(side * 32, 68, 4.5, 0, 7);
      ctx.fillStyle = "#cfd4da"; ctx.fill();
    }
  }
  // Propeller disc at the nose (top of frame side).
  const blur = 0.16 + plane.throttle * 0.2;
  ctx.beginPath(); ctx.ellipse(0, -52, 58, 13, 0, 0, 7);
  ctx.fillStyle = `rgba(40,36,34,${blur})`; ctx.fill();
  ctx.beginPath(); ctx.arc(0, -52, 8, 0, 7);
  ctx.fillStyle = "#f4e3c2"; ctx.fill();
  ctx.restore();
}

function gauge(ctx, x, y, r, label, value, min, max, unit, fmt) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
  ctx.fillStyle = "#14181f"; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = "#8a93a3"; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, r - 4, 0, 7);
  ctx.strokeStyle = "rgba(255,214,140,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * 0.75 + (i / 10) * Math.PI * 1.5;
    const big = i % 5 === 0;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r - (big ? 13 : 9)), y + Math.sin(a) * (r - (big ? 13 : 9)));
    ctx.lineTo(x + Math.cos(a) * (r - 5), y + Math.sin(a) * (r - 5));
    ctx.strokeStyle = "#e8e2d2"; ctx.lineWidth = big ? 2.4 : 1.2; ctx.stroke();
  }
  const t = clamp((value - min) / (max - min), 0, 1);
  const a = Math.PI * 0.75 + t * Math.PI * 1.5;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  ctx.lineTo(x + Math.cos(a) * (r - 10), y + Math.sin(a) * (r - 10));
  ctx.strokeStyle = "#ffb84d"; ctx.lineWidth = 3.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fillStyle = "#e8e2d2"; ctx.fill();
  ctx.fillStyle = "#cfd6e2";
  ctx.font = `600 ${Math.max(10, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText(label, x, y + r * 0.44);
  ctx.fillStyle = "#ffd98c";
  ctx.font = `700 ${Math.max(11, r * 0.28)}px system-ui, sans-serif`;
  ctx.fillText(fmt(value) + unit, x, y + r * 0.72);
}

function drawCockpit(ctx, W, H, plane, time) {
  const panelY = H * 0.66;
  // Windshield pillars + glareshield.
  ctx.fillStyle = "#20242c";
  ctx.beginPath();
  ctx.moveTo(0, H); ctx.lineTo(0, H * 0.3); ctx.lineTo(W * 0.055, H * 0.3);
  ctx.lineTo(W * 0.13, panelY); ctx.lineTo(W * 0.13, H); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W, H); ctx.lineTo(W, H * 0.3); ctx.lineTo(W * 0.945, H * 0.3);
  ctx.lineTo(W * 0.87, panelY); ctx.lineTo(W * 0.87, H); ctx.closePath(); ctx.fill();
  const pg = ctx.createLinearGradient(0, panelY, 0, H);
  pg.addColorStop(0, "#2c313b"); pg.addColorStop(0.12, "#23272f"); pg.addColorStop(1, "#161a20");
  ctx.fillStyle = pg;
  ctx.fillRect(0, panelY, W, H - panelY);
  ctx.fillStyle = "#101318";
  ctx.fillRect(0, panelY, W, 10);
  // Rivets.
  ctx.fillStyle = "rgba(200,208,220,0.5)";
  for (let i = 0; i < 26; i++) {
    ctx.beginPath(); ctx.arc((i + 0.5) * W / 26, panelY + 22, 2.2, 0, 7); ctx.fill();
  }
  const gy = panelY + (H - panelY) * 0.52;
  const r = Math.min(W, H) * 0.088;
  const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  gauge(ctx, W * 0.30, gy, r, "AIRSPEED", plane.speed * 3.6, 0, 420, " km/h", v => v.toFixed(0));
  gauge(ctx, W * 0.70, gy, r, "ALTITUDE", plane.y, 0, 1600, " m", v => v.toFixed(0));
  gauge(ctx, W * 0.155, gy, r * 0.8, "HEADING", hdg, 0, 360, "°", v => v.toFixed(0).padStart(3, "0"));
  gauge(ctx, W * 0.845, gy, r * 0.8, "THROTTLE", plane.throttle * 100, 0, 100, "%", v => v.toFixed(0));
  // Attitude indicator centre.
  const ax = W * 0.5, ay = gy, ar = r * 1.06;
  ctx.save();
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, 7); ctx.clip();
  ctx.translate(ax, ay);
  ctx.rotate(plane.roll);
  const horizon = clamp(plane.pitch, -0.6, 0.6) * ar * 1.5;
  ctx.fillStyle = "#5b84b8"; ctx.fillRect(-ar * 1.6, -ar * 1.6 + horizon, ar * 3.2, ar * 1.6);
  ctx.fillStyle = "#7a5a3a"; ctx.fillRect(-ar * 1.6, horizon, ar * 3.2, ar * 1.6);
  ctx.fillStyle = "#fff"; ctx.fillRect(-ar * 1.6, horizon - 1.5, ar * 3.2, 3);
  ctx.restore();
  ctx.beginPath(); ctx.arc(ax, ay, ar, 0, 7);
  ctx.lineWidth = 3; ctx.strokeStyle = "#8a93a3"; ctx.stroke();
  ctx.strokeStyle = "#ffb84d"; ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(ax - ar * 0.62, ay); ctx.lineTo(ax - ar * 0.2, ay); ctx.lineTo(ax - ar * 0.2, ay + 8);
  ctx.moveTo(ax + ar * 0.62, ay); ctx.lineTo(ax + ar * 0.2, ay); ctx.lineTo(ax + ar * 0.2, ay + 8);
  ctx.stroke();
  ctx.beginPath(); ctx.arc(ax, ay, 4, 0, 7); ctx.fillStyle = "#ffb84d"; ctx.fill();
  ctx.fillStyle = "#cfd6e2";
  ctx.font = `600 ${Math.max(10, r * 0.24)}px system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.fillText("ATTITUDE", ax, ay + ar + 18);
  // Annunciators, lit.
  const lamps = [
    ["GEAR", plane.gear, "#57d977"],
    ["FLAP", plane.flaps, "#ffd98c"],
    ["STALL", plane.stalled && Math.sin(time * 9) > -0.2, "#ff5545"],
    ["MAIL", true, "#7ec8f2"],
  ];
  lamps.forEach(([label, on, col], i) => {
    const lx = W * 0.5 + (i - 1.5) * 86, ly = panelY + 34;
    ctx.beginPath();
    ctx.roundRect(lx - 38, ly - 13, 76, 26, 6);
    ctx.fillStyle = on ? col : "#2a2f38";
    ctx.globalAlpha = on ? 0.92 : 0.7;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = on ? "#14181f" : "#7c8595";
    ctx.font = "700 13px system-ui, sans-serif";
    ctx.fillText(label, lx, ly + 4.5);
  });
  // Yoke.
  const yx = W * 0.5, yy = H * 0.985;
  ctx.save();
  ctx.translate(yx, yy);
  ctx.rotate(-plane.roll * 0.7);
  ctx.strokeStyle = "#0e1013"; ctx.lineWidth = 17; ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(0, 0, W * 0.085, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.strokeStyle = "#3a404c"; ctx.lineWidth = 11;
  ctx.beginPath(); ctx.arc(0, 0, W * 0.085, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = "#20242c";
  ctx.fillRect(yx - 13, yy - H * 0.055, 26, H * 0.06);
  // Compass card on the glareshield.
  ctx.fillStyle = "rgba(16,19,24,0.85)";
  ctx.beginPath(); ctx.roundRect(W * 0.5 - 52, panelY - 44, 104, 34, 8); ctx.fill();
  ctx.fillStyle = "#ffd98c";
  ctx.font = "700 20px system-ui, sans-serif";
  ctx.fillText(`${hdg.toFixed(0).padStart(3, "0")}°`, W * 0.5, panelY - 20);
}

function drawHUD(ctx, W, H, state) {
  const { plane, ringIdx, score, elapsed, message } = state;
  const hdg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  // Compass tape.
  const tapeW = Math.min(560, W * 0.44), tapeX = W / 2 - tapeW / 2, tapeY = 16;
  ctx.fillStyle = "rgba(14,18,26,0.62)";
  ctx.beginPath(); ctx.roundRect(tapeX, tapeY, tapeW, 44, 10); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(tapeX, tapeY, tapeW, 44, 10); ctx.clip();
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 5) {
    const deg = Math.round((hdg + d) / 5) * 5;
    const x = W / 2 + (deg - hdg) * (tapeW / 120);
    const norm = ((deg % 360) + 360) % 360;
    const card = { 0: "N", 45: "NE", 90: "E", 135: "SE", 180: "S", 225: "SW", 270: "W", 315: "NW" }[norm];
    ctx.fillStyle = card ? "#ffd98c" : "rgba(232,226,210,0.75)";
    ctx.font = card ? "700 17px system-ui, sans-serif" : "600 11px system-ui, sans-serif";
    if (norm % 15 === 0) ctx.fillText(card || String(norm).padStart(3, "0"), x, tapeY + 27);
    ctx.fillRect(x - 1, tapeY + 34, 2, norm % 15 === 0 ? 8 : 5);
  }
  ctx.restore();
  ctx.fillStyle = "#ffb84d";
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, tapeY + 46); ctx.lineTo(W / 2 + 8, tapeY + 46); ctx.lineTo(W / 2, tapeY + 56);
  ctx.closePath(); ctx.fill();
  // Target marker on the tape.
  const target = ringIdx < RINGS.length ? RINGS[ringIdx] : { x: RUNWAY.x, z: RUNWAY.z, name: "Home strip" };
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  let relB = bearing - plane.heading;
  while (relB > Math.PI) relB -= Math.PI * 2;
  while (relB < -Math.PI) relB += Math.PI * 2;
  const tx = clamp(W / 2 + relB * 180 / Math.PI * (tapeW / 120), tapeX + 14, tapeX + tapeW - 14);
  ctx.fillStyle = "#ffd24d";
  ctx.beginPath();
  ctx.moveTo(tx, tapeY + 4); ctx.lineTo(tx - 7, tapeY + 16); ctx.lineTo(tx + 7, tapeY + 16);
  ctx.closePath(); ctx.fill();

  // Big flight readouts, top-left — always on screen.
  const panel = (x, y, w, label, value, sub) => {
    ctx.fillStyle = "rgba(14,18,26,0.66)";
    ctx.beginPath(); ctx.roundRect(x, y, w, 74, 12); ctx.fill();
    ctx.strokeStyle = "rgba(255,217,140,0.35)"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.textAlign = "left";
    ctx.fillStyle = "#9fb2c8";
    ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText(label, x + 14, y + 22);
    ctx.fillStyle = "#fff6e0";
    ctx.font = "800 31px system-ui, sans-serif";
    ctx.fillText(value, x + 13, y + 55);
    ctx.fillStyle = "#ffd98c";
    ctx.font = "600 12px system-ui, sans-serif";
    ctx.fillText(sub, x + 14, y + 69);
  };
  const agl = Math.max(0, plane.y - Math.max(terrainH(plane.x, plane.z), WATER_Y));
  panel(18, 18, 168, "ALTITUDE", `${plane.y.toFixed(0)} m`, `${agl.toFixed(0)} m above ground`);
  panel(18, 104, 168, "AIRSPEED", `${(plane.speed * 3.6).toFixed(0)} km/h`,
        plane.stalled ? "STALL — nose down!" : `${plane.vy >= 0 ? "+" : ""}${plane.vy.toFixed(1)} m/s climb`);
  panel(18, 190, 168, "HEADING", `${hdg.toFixed(0).padStart(3, "0")}°`,
        `wind ${(Math.hypot(plane.windX, plane.windZ) * 3.6).toFixed(0)} km/h`);
  // Throttle bar under the readouts.
  ctx.fillStyle = "rgba(216,207,184,0.92)";
  ctx.beginPath(); ctx.roundRect(18, 276, 168, 30, 9); ctx.fill();
  ctx.fillStyle = "#ffb84d";
  ctx.beginPath(); ctx.roundRect(24, 284, 156 * plane.throttle, 14, 6); ctx.fill();
  ctx.fillStyle = "#14181f";
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`THROTTLE ${(plane.throttle * 100).toFixed(0)}%`, 30, 295);

  // Score + route progress, top-right.
  ctx.fillStyle = "rgba(14,18,26,0.66)";
  ctx.beginPath(); ctx.roundRect(W - 216, 18, 198, 92, 12); ctx.fill();
  ctx.strokeStyle = "rgba(255,217,140,0.35)"; ctx.stroke();
  ctx.textAlign = "right";
  ctx.fillStyle = "#9fb2c8"; ctx.font = "700 12px system-ui, sans-serif";
  ctx.fillText("AURORA MAIL RUN", W - 32, 40);
  ctx.fillStyle = "#fff6e0"; ctx.font = "800 30px system-ui, sans-serif";
  ctx.fillText(String(score), W - 32, 72);
  ctx.fillStyle = "#ffd98c"; ctx.font = "600 13px system-ui, sans-serif";
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(Math.floor(elapsed % 60)).padStart(2, "0");
  ctx.fillText(`rings ${Math.min(ringIdx, RINGS.length)}/${RINGS.length} · ${mm}:${ss}`, W - 32, 94);
  // Ring pips.
  RINGS.forEach((_, i) => {
    ctx.beginPath();
    ctx.arc(W - 196 + i * 22, 126, 7, 0, 7);
    ctx.fillStyle = i < ringIdx ? "#57d977" : i === ringIdx ? "#ffd24d" : "rgba(232,226,210,0.35)";
    ctx.fill();
  });

  // Target arrow + distance, centre-bottom of the view.
  const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
  const arrowY = state.camMode === "cockpit" ? H * 0.585 : H - 92;
  ctx.save();
  ctx.translate(W / 2, arrowY);
  ctx.rotate(relB);
  ctx.beginPath();
  ctx.moveTo(0, -20); ctx.lineTo(11, 12); ctx.lineTo(0, 5); ctx.lineTo(-11, 12);
  ctx.closePath();
  ctx.fillStyle = "#ffd24d"; ctx.fill();
  ctx.restore();
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(14,18,26,0.6)";
  const label = `${target.name} · ${dist >= 1000 ? (dist / 1000).toFixed(2) + " km" : dist.toFixed(0) + " m"}`;
  ctx.font = "700 15px system-ui, sans-serif";
  const tw = ctx.measureText(label).width + 26;
  ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, arrowY + 26, tw, 30, 9); ctx.fill();
  ctx.fillStyle = "#fff6e0";
  ctx.fillText(label, W / 2, arrowY + 47);

  if (message) {
    ctx.font = "800 30px system-ui, sans-serif";
    const mw = ctx.measureText(message).width + 44;
    ctx.fillStyle = "rgba(14,18,26,0.72)";
    ctx.beginPath(); ctx.roundRect(W / 2 - mw / 2, H * 0.2, mw, 52, 14); ctx.fill();
    ctx.strokeStyle = "rgba(255,210,77,0.8)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = "#ffe9b0";
    ctx.fillText(message, W / 2, H * 0.2 + 36);
  }
  drawMinimap(ctx, W, H, plane, ringIdx, state.camMode);
}

function drawMinimap(ctx, W, H, plane, ringIdx, camMode) {
  const size = Math.min(196, W * 0.17), x0 = W - size - 18;
  const y0 = camMode === "cockpit" ? 150 : H - size - 18;
  const scale = size / 7600;
  const mx = x => x0 + size / 2 + x * scale;
  const mz = z => y0 + size / 2 - z * scale;
  ctx.fillStyle = "rgba(18,28,34,0.78)";
  ctx.beginPath(); ctx.roundRect(x0, y0, size, size, 14); ctx.fill();
  ctx.strokeStyle = "rgba(255,217,140,0.4)"; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x0, y0, size, size, 14); ctx.clip();
  // Lake + river.
  ctx.fillStyle = "rgba(96,150,190,0.85)";
  ctx.beginPath(); ctx.ellipse(mx(-350), mz(-1500), 880 * scale, 720 * scale, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = "rgba(96,150,190,0.9)"; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let z = -900; z <= 3400; z += 160) {
    const px = mx(riverX(z)), py = mz(z);
    z === -900 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
  }
  ctx.stroke();
  // Villages.
  ctx.fillStyle = "#f4e3c2";
  for (const v of VILLAGES) { ctx.beginPath(); ctx.arc(mx(v.x), mz(v.z), 3, 0, 7); ctx.fill(); }
  // Route.
  ctx.strokeStyle = "rgba(255,210,77,0.75)"; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(mx(RUNWAY.x), mz(RUNWAY.z));
  for (const r of RINGS) ctx.lineTo(mx(r.x), mz(r.z));
  ctx.lineTo(mx(RUNWAY.x), mz(RUNWAY.z));
  ctx.stroke();
  ctx.setLineDash([]);
  RINGS.forEach((r, i) => {
    ctx.beginPath(); ctx.arc(mx(r.x), mz(r.z), i === ringIdx ? 6 : 4, 0, 7);
    ctx.fillStyle = i < ringIdx ? "#57d977" : i === ringIdx ? "#ffd24d" : "rgba(255,240,210,0.8)";
    ctx.fill();
  });
  // Strip.
  ctx.save();
  ctx.translate(mx(RUNWAY.x), mz(RUNWAY.z));
  ctx.fillStyle = "#e8e2d2";
  ctx.fillRect(-2.5, -RUNWAY.length * scale / 2, 5, RUNWAY.length * scale);
  ctx.restore();
  // Plane.
  ctx.save();
  ctx.translate(mx(plane.x), mz(plane.z));
  ctx.rotate(plane.heading);
  ctx.beginPath();
  ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fillStyle = "#ff5545"; ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = "#ffd98c";
  ctx.font = "700 12px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("N ↑  VALLEY MAP", x0 + 12, y0 + 20);
}

export function drawScene(ctx, W, H, state) {
  const { plane, camMode, ringIdx, time } = state;
  const view = makeCamera(plane, camMode, time);
  const proj = projector(W, H, view);
  drawSky(ctx, W, H, plane, time);
  drawTerrain(ctx, W, H, view, proj, time);
  drawRunway(ctx, proj, time);
  drawObjects(ctx, W, H, view, proj, time, plane);
  drawRings(ctx, proj, time, ringIdx, plane);
  if (camMode === "cockpit") drawCockpit(ctx, W, H, plane, time);
  else drawPlaneChase(ctx, W, H, plane, time);
  drawHUD(ctx, W, H, state);
}
