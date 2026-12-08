import { INK, RED, YELLOW, WHITE, SKY, clamp } from "../config.js";

/* sample a quadratic bezier into fresh points (Phaser Graphics has no
   curves) — only for the load-time templates below; per-frame curves write
   into pooled buffers with qInto instead */
function q(ax, ay, cx, cy, bx, by, n = 10){
  const pts = [];
  for (let i = 0; i <= n; i++){
    const t = i / n, u = 1 - t;
    pts.push({ x: u * u * ax + 2 * u * t * cx + t * t * bx,
               y: u * u * ay + 2 * u * t * cy + t * t * by });
  }
  return pts;
}
/* the same sampling into a pooled buffer, from `off` points in */
function qInto(out, ax, ay, cx, cy, bx, by, n, off = 0){
  for (let i = 0; i <= n; i++){
    const p = out[off + i], t = i / n, u = 1 - t;
    p.x = u * u * ax + 2 * u * t * cx + t * t * bx;
    p.y = u * u * ay + 2 * u * t * cy + t * t * by;
  }
}
/* per-frame point buffers: every fill/stroke takes its own buffer, so no
   two shapes queued in a frame ever share one — the renderer reads the
   coordinates from its command buffer, not from here, and the drawing
   stays correct whichever way a renderer consumes them. beginFrame()
   releases the last frame's claims; poolTake() hands out the next buffer,
   grown on demand */
const POOL = [];
let poolAt = 0;
export function beginFrame(){ poolAt = 0; }
function poolTake(n){
  if (poolAt >= POOL.length) POOL.push([]);
  const buf = POOL[poolAt++];
  while (buf.length < n) buf.push({ x: 0, y: 0 });
  if (buf.length > n) buf.length = n;
  return buf;
}
const ink = (g, w) => g.lineStyle(w, INK, 1);
const fill = (g, c) => g.fillStyle(c, 1);

function lerpC(a, b, t){
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g2 = Math.round(a[1] + (b[1] - a[1]) * t);
  const b2 = Math.round(a[2] + (b[2] - a[2]) * t);
  return (r << 16) | (g2 << 8) | b2;
}
export function skyColors(alt){
  let i = 0;
  while (i < SKY.length - 1 && SKY[i + 1][0] < alt) i++;
  const a = SKY[i], b = SKY[Math.min(i + 1, SKY.length - 1)];
  const t = b[0] === a[0] ? 0 : Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0])));
  return [lerpC(a[1], b[1], t), lerpC(a[2], b[2], t)];
}

/* ---------------- background layers ---------------- */
/* every layer is drawn relative to the camera scroll: the ship roams free
   sideways and the view follows, so the background never runs out */
/* the sky gradient itself lives in render/sky.js (cached texture); this is
   the star field streaming over it */
/* callers clear their graphics layer once per frame before drawing into it */
export function drawStars(g, stars, W, H, alpha, t, sc, scy){
  if (alpha <= 0) return;
  for (const s of stars){
    const tw = s.tw ? 0.6 + 0.4 * Math.sin(t * 4 + s.x * 40) : 1;
    g.fillStyle(s.c, alpha * s.z * tw);
    g.fillRect(sc + s.x * (W + 640) - 320, s.y * (H + 640) - 320 + scy, s.s, s.s);
  }
}
const wrapPar = (v, span) => ((v % span) + span) % span;
/* ultra-soft radial nebula smudges (zero hard edges): two slow-parallax backdrop sprites */
export function makeNebulaBackdrop(scene){
  const bake = (key, rgb) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, 128, 128);
    const c = tex.getContext();
    const g = c.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, `rgba(${rgb},0.12)`);
    g.addColorStop(0.45, `rgba(${rgb},0.04)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    tex.refresh();
  };
  bake("nebulaA", "58,36,122");
  bake("nebulaB", "22,90,110");
  const a = scene.add.image(0, 0, "nebulaA").setDepth(0.5).setVisible(false);
  const b = scene.add.image(0, 0, "nebulaB").setDepth(0.5).setVisible(false);
  return {
    update(W, H, alpha, sc, scy, alt){
      const vis = alpha > 0.01;
      a.setVisible(vis); b.setVisible(vis);
      if (!vis) return;
      const sx = W + 640, sy = H + 520;
      a.setPosition(sc + wrapPar(W * 0.25 - sc * 0.02, sx) - 320,
                    scy + wrapPar(H * 0.35 + alt * 0.3, sy) - 260)
       .setDisplaySize(Math.max(W, H) * 0.72, Math.max(W, H) * 0.56)
       .setAlpha(0.22 * alpha);
      b.setPosition(sc + wrapPar(W * 0.78 - sc * 0.02, sx) - 320,
                    scy + wrapPar(H * 0.72 + alt * 0.22, sy) - 260)
       .setDisplaySize(Math.max(W, H) * 0.65, Math.max(W, H) * 0.48)
       .setAlpha(0.20 * alpha);
    },
  };
}
export function drawSpaceBackdrop(g, W, H, alpha, sc, scy, alt){
  if (alpha <= 0) return;
  const px = sc + wrapPar(W * 0.80 - sc * 0.015, W + 260) - 130;
  const py = scy + wrapPar(H * 0.24 + alt * 0.10, H + 220) - 110;
  const pr = 10;
  const ring = poolTake(21);
  const ca = Math.cos(-0.32), sa = Math.sin(-0.32);
  for (let i = 0; i <= 20; i++){
    const an = i / 20 * Math.PI * 2;
    const rx = Math.cos(an) * pr * 2.1, ry = Math.sin(an) * pr * 0.46;
    ring[i].x = px + rx * ca - ry * sa;
    ring[i].y = py + rx * sa + ry * ca;
  }
  g.lineStyle(1.5, 0x8ea0b5, 0.16 * alpha);
  g.strokePoints(ring, true);
  g.fillStyle(0x6c7c92, 0.22 * alpha); g.fillCircle(px, py, pr);
  g.fillStyle(0x485468, 0.18 * alpha); g.fillCircle(px + pr * 0.25, py + pr * 0.18, pr * 0.76);
}
export function drawHills(g, W, H, y, sc, scy, alt){
  const sy = y - scy;
  const al = clamp((H + 220 - sy) / 240, 0, 1);
  if (al <= 0) return;
  const x0 = sc - 400, x1 = sc + W + 400;
  if (alt < 20){
    const cal = al * clamp(1 - alt / 20, 0, 1) * 0.32;
    const cw = 320;
    const cOff = sc * 0.15;
    const ci0 = Math.floor((x0 - cOff) / cw) - 1;
    const ci1 = Math.ceil((x1 - cOff) / cw) + 1;
    g.fillStyle(0xdff1ff, cal);
    for (let i = ci0; i <= ci1; i++){
      const cx = i * cw + cOff + 90;
      const cy = y - 140 - Math.abs(Math.sin(i * 1.9)) * 75;
      g.fillEllipse(cx, cy, 130, 34);
      g.fillEllipse(cx + 38, cy - 8, 86, 28);
    }
  }
  const drawLayer = (par, span, color, hScale, baseOff) => {
    const off = sc * par;
    const i0 = Math.floor((x0 - off) / span) - 1;
    const i1 = Math.ceil((x1 - off) / span) + 1;
    g.fillStyle(color, al);
    for (let i = i0; i <= i1; i++){
      const hx = i * span + off + span * 0.5;
      const h = (82 + Math.abs(Math.sin(i * 1.7 + baseOff)) * 54) * hScale;
      g.fillEllipse(hx, y + 6, span * 1.35, h * 2);
    }
  };
  drawLayer(0.2, 340, 0x6aa888, 1.0, 0.3);
  drawLayer(0.45, 250, 0x6ab462, 0.68, 1.7);
}
export function drawGround(g, W, H, y, sc, scy, t = 0){
  /* the ground recedes with the climb: fade it out over the last stretch
     instead of popping the launch complex out of existence. y is a world
     coordinate (the camera shifts it); the fade keys off the screen y */
  const sy = y - scy;
  const al = clamp((H + 160 - sy) / 200, 0, 1);
  if (al <= 0) return;
  const F = c => g.fillStyle(c, al);
  const S = (c, w) => g.lineStyle(w, INK, al);
  F(0x7ec850);
  g.fillRect(sc - 400, y, W + 800, scy + H + 240 - y);
  S(INK, 8); g.strokeRect(sc - 400, y, W + 800, 10);
  /* the launch complex at the home column: Czech pad flag, launch table
     with a flame trench, and the lattice service tower the rocket clears
     at liftoff (the flag needs room: narrow portrait screens skip it) */
  const px = W / 2;
  if (W >= 640){
    F(0x9a9a9a); g.fillRect(px - 218, y - 150, 5, 150);
    S(INK, 3); g.strokeRect(px - 218, y - 150, 5, 150);
    F(WHITE); g.fillRect(px - 213, y - 152, 48, 28);
    F(0xc0392b); g.fillRect(px - 213, y - 138, 48, 14);
    F(0x143f8c); g.fillTriangle(px - 213, y - 152, px - 213, y - 124, px - 189, y - 138);
    S(INK, 3); g.strokeRect(px - 213, y - 152, 48, 28);
  }
  F(0x9a9a9a); g.fillRect(px - 170, y - 26, 340, 26);
  S(INK, 6); g.strokeRect(px - 170, y - 26, 340, 26);
  F(0x565b63); g.fillRect(px - 46, y - 24, 92, 22);
  S(INK, 4); g.strokeRect(px - 46, y - 24, 92, 22);
  /* service tower: steel legs on the table, X bracing, two decks and a
     beacon over the top deck (the crew arm lives in the scene: the first
     liftoff drops it) */
  const tx = px + 56, tw = 74, th = 340, tb = y - 26;
  F(0x8fa3b3);
  g.fillRect(tx, tb - th, 10, th);
  g.fillRect(tx + tw - 10, tb - th, 10, th);
  S(INK, 4);
  g.strokeRect(tx, tb - th, 10, th);
  g.strokeRect(tx + tw - 10, tb - th, 10, th);
  g.lineStyle(3, INK, al);
  for (let k = 0; k * 66 + 66 <= th; k++){
    const y0 = tb - k * 66, y1 = y0 - 66;
    g.lineBetween(tx + 5, y0, tx + tw - 5, y1);
    g.lineBetween(tx + tw - 5, y0, tx + 5, y1);
  }
  F(0xe67e22);
  for (const k of [2, 4]) g.fillRect(tx - 4, tb - k * 66 - 4, tw + 8, 8);
  g.fillRect(tx - 4, tb - th - 8, tw + 8, 8);
  const bp = 0.55 + 0.45 * Math.sin(t * 4);
  g.fillStyle(0xe63329, 0.3 * bp * al); g.fillCircle(tx + tw / 2, tb - th - 14, 9 + 2 * bp);
  F(0xc0392b); g.fillCircle(tx + tw / 2, tb - th - 14, 5);
}

/* crew access arm: the orange holder bridging tower and hull, drawn by the
   scene so the first liftoff can drop it */
export function drawCrewArm(g, cx, cy, ang, alpha, len = 48){
  g.translateCanvas(cx, cy);
  g.rotateCanvas(ang);
  g.fillStyle(0xe67e22, alpha); g.fillRect(-len / 2, -4, len, 8);
  g.lineStyle(3, INK, alpha); g.strokeRect(-len / 2, -4, len, 8);
  g.rotateCanvas(-ang);
  g.translateCanvas(-cx, -cy);
}

/* ---------------- the ship (drawn in local space) ---------------- */
/* meatball-style insignia: blue sphere, stars, red chevron wing, white
   orbit; the lettering (a Text object in the scene) reads NAŠA */
/* chevron and orbit are the same points for a given spot and radius — the
   insignia draws at one fixed size in the ship — so they are cached per
   (x, y, r) instead of rebuilt every frame */
const MEATBALL_PTS = new Map();
function meatballPts(x, y, r){
  const key = x + "," + y + "," + r;
  let m = MEATBALL_PTS.get(key);
  if (!m){
    m = {
      wing: [[-0.95, 0.6], [0.1, -0.2], [1.08, -0.78], [1.08, -0.34],
             [0.1, 0.24], [-0.78, 0.92]]
        .map(([px, py]) => ({ x: x + px * r, y: y + py * r })),
      orb: [],
    };
    for (let i = 0; i <= 24; i++){
      const a = i / 24 * Math.PI * 2;
      const ex = Math.cos(a) * 1.16 * r, ey = Math.sin(a) * 0.44 * r;
      const ca = Math.cos(-0.35), sa = Math.sin(-0.35);
      m.orb.push({ x: x + ex * ca - ey * sa, y: y + ex * sa + ey * ca });
    }
    MEATBALL_PTS.set(key, m);
  }
  return m;
}
export function drawMeatball(g, x, y, r){
  g.fillStyle(0x0b3d91, 1); g.fillCircle(x, y, r);
  ink(g, 2); g.strokeCircle(x, y, r);
  g.fillStyle(WHITE, 1);
  for (const [sx, sy] of [[-0.6,-0.42],[0.42,-0.58],[0.62,0.28],[-0.52,0.5],[0.05,-0.12]])
    g.fillRect(x + sx * r - 0.8, y + sy * r - 0.8, 1.6, 1.6);
  const m = meatballPts(x, y, r);
  fill(g, RED); g.fillPoints(m.wing, true);
  g.lineStyle(1.8, WHITE, 1); g.strokePoints(m.orb, true);
}
/* curved retro hull, nose cone, nozzle, swept fins and damage shapes: cached once */
const SHIP_BODY = [
  ...q(-24, -26, -27, 8, -21, 44, 6),
  { x: 21, y: 44 },
  ...q(21, 44, 27, 8, 24, -26, 6),
];
const SHIP_SHADE_L = [
  ...q(-23, -25, -26, 8, -20, 43, 6),
  { x: -11, y: 43 }, { x: -13, y: -25 },
];
const SHIP_SHADE_R = [
  { x: 14, y: -25 }, { x: 12, y: 43 },
  { x: 20, y: 43 }, ...q(20, 43, 26, 8, 23, -25, 6),
];
const SHIP_NOZZLE = [{ x: -9, y: 44 }, { x: 9, y: 44 }, { x: 13, y: 51 }, { x: -13, y: 51 }];
const SHIP_NOSE = [...q(0, -60, 12, -45, 24, -26, 8), { x: -24, y: -26 },
                   ...q(-24, -26, -12, -45, 0, -60, 8)];
const SHIP_NOSE_GLINT = q(-4, -52, -11, -40, -16, -30, 5);
const SHIP_PARTS = new Map();
function shipPart(key, make){
  let pts = SHIP_PARTS.get(key);
  if (!pts){ pts = make(); SHIP_PARTS.set(key, pts); }
  return pts;
}
/* hull damage by hearts: `dmg` { level: 0..2, side: -1|0|1 } — 0 pristine,
   1 bold scratches, 2 the scratches plus a crushed leaking side (bite,
   bent fin, cracked pod). Shared by both hulls: the scars sit in the same
   local space on the rocket and the battleship */
function drawHullDamage(g, t, dmg){
  if (!dmg || dmg.level < 1) return;
  g.lineStyle(3, INK, 1);
  g.lineBetween(-13, 4, -6, 10);
  g.lineBetween(9, -16, 15, -9);
  g.lineBetween(-3, 26, 4, 31);
  g.lineBetween(-16, -8, -10, -2);
  g.lineBetween(6, 16, 12, 22);
  g.fillStyle(0x6b5a44, 0.55);
  g.fillEllipse(-9, 15, 12, 7);
  g.fillEllipse(11, -4, 10, 6);
  g.fillEllipse(2, 34, 8, 5);
  if (dmg.level < 2) return;
  const s = dmg.side || 1;
  const bite = shipPart("bite" + s, () => [
    { x: s * 10, y: -10 }, { x: s * 20, y: -14 }, { x: s * 27, y: -4 },
    { x: s * 22, y: 4 }, { x: s * 28, y: 12 }, { x: s * 16, y: 14 },
    { x: s * 11, y: 2 }]);
  g.fillStyle(0x2f2117, 1); g.fillPoints(bite, true);
  ink(g, 3); g.strokePoints(bite, true);
  g.lineStyle(2, 0x9a9a9a, 1);            // exposed ribs
  g.lineBetween(s * 14, -4, s * 24, -2);
  g.lineBetween(s * 13, 5, s * 22, 7);
  g.fillStyle(0x4a3b2a, 0.45);            // scorch trailing aft
  g.fillEllipse(s * 17, 24, 15, 8);
  g.fillEllipse(s * 21, 34, 9, 5);
  const pod = shipPart("pod" + s, () => [ // the cracked side thruster
    { x: s * 22, y: 6 }, { x: s * 31, y: 3 },
    { x: s * 33, y: 12 }, { x: s * 24, y: 15 }]);
  g.fillStyle(0x777c83, 1); g.fillPoints(pod, true);
  g.lineStyle(2, INK, 1); g.strokePoints(pod, true);
  g.lineBetween(s * 26, 6, s * 28, 9);
  g.lineBetween(s * 28, 9, s * 26, 12);
  if (Math.sin(t * 23) > 0.65){
    const spx = s * 32, spy = 8;
    g.lineStyle(2.5, YELLOW, 1);
    g.lineBetween(spx, spy, spx + s * 6, spy - 5);
    g.lineBetween(spx + s * 6, spy - 5, spx + s * 3, spy - 10);
    g.lineStyle(1.5, WHITE, 1);
    g.lineBetween(spx, spy, spx + s * 5, spy + 4);
  }
}
export function drawShip(g, thrust, t, dmg, boost = false){
  /* 3-layer flame behind the nozzle: throttle + boost animate length */
  if (thrust > 0){
    const f = 1 + Math.sin(t * 42) * 0.14;
    const len = 48 * thrust * f;
    const outer = poolTake(9);
    qInto(outer, -14, 48, 0, 48 + len, 14, 48, 8);
    fill(g, 0xff6a1a); g.fillPoints(outer, true);
    ink(g, 4); g.strokePoints(outer, true);
    const mid = poolTake(9);
    qInto(mid, -9, 48, 0, 48 + len * 0.68, 9, 48, 8);
    fill(g, YELLOW); g.fillPoints(mid, true);
    const core = poolTake(9);
    qInto(core, -4.5, 48, 0, 48 + len * 0.36, 4.5, 48, 8);
    fill(g, WHITE); g.fillPoints(core, true);
  }
  /* nozzle bell under the body */
  fill(g, 0x565b63); g.fillPoints(SHIP_NOZZLE, true);
  if (thrust > 0.04){
    g.fillStyle(0xff8c1a, Math.min(1, thrust));
    g.fillRect(-7, 45, 14, 4);
  }
  ink(g, 4); g.strokePoints(SHIP_NOZZLE, true);
  g.lineStyle(2, 0x8a929c, 1); g.lineBetween(-10, 47, 10, 47);
  /* body: warm cream retro capsule with cool sky glint and warm shade */
  fill(g, 0xfffdf5); g.fillPoints(SHIP_BODY, true);
  g.fillStyle(0xdcf0ff, 0.55); g.fillPoints(SHIP_SHADE_L, true);
  g.fillStyle(0xe5dec9, 0.75); g.fillPoints(SHIP_SHADE_R, true);
  ink(g, 5.5); g.strokePoints(SHIP_BODY, true);
  /* nose cone + yellow collar stripe + glossy highlight + cute antenna tip */
  fill(g, RED); g.fillPoints(SHIP_NOSE, true);
  g.lineStyle(3, 0xff7b73, 0.85); g.strokePoints(SHIP_NOSE_GLINT, false);
  ink(g, 5); g.strokePoints(SHIP_NOSE, true);
  fill(g, YELLOW); g.fillRect(-24, -27, 48, 5);
  ink(g, 2.5); g.strokeRect(-24, -27, 48, 5);
  fill(g, YELLOW); g.fillCircle(0, -61, 3.2);
  ink(g, 2); g.strokeCircle(0, -61, 3.2);
  /* curved retro fins */
  for (const s of [-1, 1]){
    const bent = dmg && dmg.level >= 2 && dmg.side === s;
    const fin = shipPart("fin3_" + s + (bent ? 1 : 0), () => bent
      ? [{ x: s * 23, y: 18 }, ...q(s * 23, 18, s * 35, 30, s * 33, 47, 5), { x: s * 21, y: 42 }]
      : [{ x: s * 23, y: 16 }, ...q(s * 23, 16, s * 44, 28, s * 40, 50, 6),
         ...q(s * 40, 50, s * 30, 42, s * 21, 44, 4)]);
    fill(g, RED); g.fillPoints(fin, true);
    ink(g, 4.5); g.strokePoints(fin, true);
    if (!bent){
      g.lineStyle(2.5, 0xff7b73, 0.8);
      g.lineBetween(s * 26, 23, s * 36, 44);
    } else {
      g.lineStyle(2, INK, 1);
      g.lineBetween(s * 26, 26, s * 31, 33);
      g.lineBetween(s * 31, 33, s * 28, 38);
    }
  }
  /* brass-bezeled porthole with cheerful smiling HOOMAN pilot inside */
  fill(g, 0x3b78b8); g.fillCircle(0, -7, 10.5);
  fill(g, WHITE); g.fillCircle(0, -5, 8.2);
  fill(g, 0xfcd7b0); g.fillCircle(0, -5, 6.2);
  fill(g, 0xff8a80); g.fillCircle(-3.6, -3.4, 1.5); g.fillCircle(3.6, -3.4, 1.5);
  fill(g, INK); g.fillCircle(-2.2, -6.4, 1.3); g.fillCircle(2.2, -6.4, 1.3);
  g.fillStyle(WHITE, 0.9); g.fillCircle(-2.6, -6.9, 0.55); g.fillCircle(1.8, -6.9, 0.55);
  if (dmg && dmg.level >= 2){
    fill(g, INK); g.fillCircle(0, -2.5, 1.7);
  } else if (boost || thrust > 1.25){
    fill(g, 0xd84315); g.fillEllipse(0, -2.8, 5, 3.6);
  } else {
    g.lineStyle(1.7, INK, 1);
    const sm = poolTake(5);
    qInto(sm, -2.8, -3.2, 0, -0.8, 2.8, -3.2, 4);
    g.strokePoints(sm, false);
  }
  g.fillStyle(WHITE, 0.45); g.fillCircle(-4.5, -11.5, 2.5);
  g.lineStyle(3.2, YELLOW, 1); g.strokeCircle(0, -7, 11);
  ink(g, 3); g.strokeCircle(0, -7, 12);
  drawMeatball(g, 0, 24, 13.5);
  drawHullDamage(g, t, dmg);
}

/* the battleship hull: armored steel plating over the same silhouette as
   the rocket (nose, fins and tail reach the same extents, so collisions,
   camera margins and the pad rest all stay valid), twin nose cannons,
   twin engine bells and a red ram nose — the HOOMAN still flies it */
const BS_BODY = [
  { x: -18, y: -30 }, { x: -26, y: -12 }, { x: -24, y: 30 }, { x: -16, y: 44 },
  { x: 16, y: 44 }, { x: 24, y: 30 }, { x: 26, y: -12 }, { x: 18, y: -30 },
];
const BS_SHADE_R = [
  { x: 12, y: -29 }, { x: 20, y: -12 }, { x: 18, y: 30 }, { x: 12, y: 43 },
  { x: 16, y: 44 }, { x: 24, y: 30 }, { x: 26, y: -12 }, { x: 18, y: -30 },
];
const BS_NOSE = [
  { x: 0, y: -60 }, { x: 12, y: -44 }, { x: 18, y: -30 },
  { x: -18, y: -30 }, { x: -12, y: -44 },
];
const BS_NOZZLE_L = [{ x: -16, y: 44 }, { x: -4, y: 44 }, { x: -2, y: 51 }, { x: -18, y: 51 }];
const BS_NOZZLE_R = [{ x: 4, y: 44 }, { x: 16, y: 44 }, { x: 18, y: 51 }, { x: 2, y: 51 }];
export function drawBattleship(g, thrust, t, dmg, boost = false){
  /* twin flames: shorter and angrier than the rocket's single plume */
  if (thrust > 0){
    const f = 1 + Math.sin(t * 46) * 0.16;
    const len = 40 * thrust * f;
    for (const nx of [-10, 10]){
      const outer = poolTake(9);
      qInto(outer, nx - 8, 48, nx, 48 + len, nx + 8, 48, 8);
      fill(g, 0xff6a1a); g.fillPoints(outer, true);
      ink(g, 3.5); g.strokePoints(outer, true);
      const mid = poolTake(9);
      qInto(mid, nx - 5, 48, nx, 48 + len * 0.66, nx + 5, 48, 8);
      fill(g, YELLOW); g.fillPoints(mid, true);
      const core = poolTake(9);
      qInto(core, nx - 2.5, 48, nx, 48 + len * 0.34, nx + 2.5, 48, 8);
      fill(g, WHITE); g.fillPoints(core, true);
    }
  }
  /* twin nozzle bells */
  for (const bell of [BS_NOZZLE_L, BS_NOZZLE_R]){
    fill(g, 0x565b63); g.fillPoints(bell, true);
    ink(g, 3.5); g.strokePoints(bell, true);
  }
  if (thrust > 0.04){
    g.fillStyle(0xff8c1a, Math.min(1, thrust));
    g.fillRect(-15, 45, 10, 3); g.fillRect(5, 45, 10, 3);
  }
  /* armored fins: angular plates, bent and cracked on the crushed side */
  for (const s of [-1, 1]){
    const bent = dmg && dmg.level >= 2 && dmg.side === s;
    const fin = shipPart("bsfin_" + s + (bent ? 1 : 0), () => bent
      ? [{ x: s * 22, y: 16 }, { x: s * 33, y: 28 }, { x: s * 30, y: 44 }, { x: s * 20, y: 40 }]
      : [{ x: s * 22, y: 14 }, { x: s * 44, y: 30 }, { x: s * 40, y: 50 }, { x: s * 20, y: 42 }]);
    fill(g, 0x8a95a1); g.fillPoints(fin, true);
    ink(g, 4.5); g.strokePoints(fin, true);
    if (!bent){
      g.lineStyle(2.5, RED, 0.9);
      g.lineBetween(s * 26, 22, s * 38, 42);
    } else {
      g.lineStyle(2, INK, 1);
      g.lineBetween(s * 26, 26, s * 30, 32);
      g.lineBetween(s * 30, 32, s * 27, 37);
    }
  }
  /* steel body with plate lines and rivets */
  fill(g, 0xb8c2cc); g.fillPoints(BS_BODY, true);
  g.fillStyle(0x8a95a1, 0.8); g.fillPoints(BS_SHADE_R, true);
  ink(g, 5.5); g.strokePoints(BS_BODY, true);
  g.lineStyle(2, 0x6b7684, 0.9);
  g.lineBetween(-24, 2, 24, 2);
  g.lineBetween(-22, 18, 22, 18);
  g.fillStyle(0x6b7684, 1);
  for (const [rx, ry] of [[-19, -6], [19, -6], [-18, 10], [18, 10], [-16, 26], [16, 26]])
    g.fillCircle(rx, ry, 1.6);
  /* red ram nose + yellow collar */
  fill(g, RED); g.fillPoints(BS_NOSE, true);
  g.lineStyle(2.5, 0xff7b73, 0.85); g.lineBetween(-3, -52, -10, -38);
  ink(g, 5); g.strokePoints(BS_NOSE, true);
  fill(g, YELLOW); g.fillRect(-18, -31, 36, 4);
  ink(g, 2.5); g.strokeRect(-18, -31, 36, 4);
  /* twin laser cannons flanking the nose */
  for (const s of [-1, 1]){
    fill(g, 0x5b6570); g.fillRect(s * 12 - 2.6, -54, 5.2, 28);
    ink(g, 2.8); g.strokeRect(s * 12 - 2.6, -54, 5.2, 28);
    fill(g, YELLOW); g.fillRect(s * 12 - 2.6, -54, 5.2, 3);
    fill(g, 0x8a95a1); g.fillRect(s * 12 - 4, -30, 8, 7);
    ink(g, 2.2); g.strokeRect(s * 12 - 4, -30, 8, 7);
  }
  /* armored cockpit: steel bezel, the same HOOMAN face — brow set for war */
  fill(g, 0x3b78b8); g.fillCircle(0, -7, 10.5);
  fill(g, WHITE); g.fillCircle(0, -5, 8.2);
  fill(g, 0xfcd7b0); g.fillCircle(0, -5, 6.2);
  fill(g, 0xff8a80); g.fillCircle(-3.6, -3.4, 1.5); g.fillCircle(3.6, -3.4, 1.5);
  fill(g, INK); g.fillCircle(-2.2, -6.4, 1.3); g.fillCircle(2.2, -6.4, 1.3);
  g.fillStyle(WHITE, 0.9); g.fillCircle(-2.6, -6.9, 0.55); g.fillCircle(1.8, -6.9, 0.55);
  g.lineStyle(1.6, INK, 1);
  g.lineBetween(-3.8, -9.2, -1, -8.2);
  g.lineBetween(3.8, -9.2, 1, -8.2);
  if (dmg && dmg.level >= 2){
    fill(g, INK); g.fillCircle(0, -2.5, 1.7);
  } else if (boost || thrust > 1.25){
    fill(g, 0xd84315); g.fillEllipse(0, -2.8, 5, 3.6);
  } else {
    g.lineStyle(1.7, INK, 1);
    const sm = poolTake(5);
    qInto(sm, -2.6, -2.6, 0, -1.4, 2.6, -2.6, 4);
    g.strokePoints(sm, false);
  }
  g.fillStyle(WHITE, 0.45); g.fillCircle(-4.5, -11.5, 2.5);
  g.lineStyle(3.2, 0x8a95a1, 1); g.strokeCircle(0, -7, 11);
  ink(g, 3); g.strokeCircle(0, -7, 12);
  drawMeatball(g, 0, 28, 10);
  drawHullDamage(g, t, dmg);
}

/* the battleship's own shield: one breathing ring per remaining level with
   a node orbiting for each — the pips read the same as the HUD's */
export function drawBattleshipShield(g, t, lvl){
  const w = Math.sin(t * 5);
  const r = 52 + lvl * 5 + w * 3;
  g.lineStyle(3 + lvl, 0x7ec8ff, 0.3 + 0.12 * lvl + 0.15 * w);
  g.strokeCircle(0, 0, r);
  g.lineStyle(1.6, WHITE, 0.4 - 0.2 * w);
  g.strokeCircle(0, 0, r - 6);
  for (let i = 0; i < lvl; i++){
    const a = t * 2.6 + i * (6.283 / lvl);
    g.fillStyle(WHITE, 0.6 + 0.3 * Math.sin(t * 8 + i * 2.1));
    g.fillCircle(Math.cos(a) * r, Math.sin(a) * r, 2.6);
  }
}

/* a player laser bolt: two-pass glow-over-core tracer along its flight,
   the house energy-beam style in weapon green */
export function drawLaser(g, e){
  const k = e.r / 6;
  const sp = Math.hypot(e.vx, e.vy) || 1;
  const ux = e.vx / sp, uy = e.vy / sp;
  const tx = e.x - ux * 24 * k, ty = e.y - uy * 24 * k;
  g.lineStyle(7 * k, 0x58ff9b, 0.5);
  g.lineBetween(tx, ty, e.x, e.y);
  g.lineStyle(2.6 * k, WHITE, 0.95);
  g.lineBetween(tx, ty, e.x, e.y);
  g.fillStyle(0xb9ffd6, 0.9); g.fillCircle(e.x, e.y, 2.6 * k);
}
export function drawMach(g, mach, t){
  if (mach <= 0.05) return;
  const f = 1 + Math.sin(t * 36) * 0.08;
  const outer = poolTake(9);
  qInto(outer, -32 * f, -14, 0, -90 - 8 * mach, 32 * f, -14, 8);
  g.lineStyle(7, 0xffb347, 0.52 * mach); g.strokePoints(outer, false);
  const inner = poolTake(9);
  qInto(inner, -26 * f, -18, 0, -80 - 6 * mach, 26 * f, -18, 8);
  g.lineStyle(3, 0xfff3c4, 0.85 * mach); g.strokePoints(inner, false);
}
export function drawShield(g, t){
  const w = Math.sin(t * 6);
  g.lineStyle(5, 0x7ec8ff, 0.5 + 0.3 * w);
  g.strokeCircle(0, 0, 52 + w * 4);
  /* shimmer: a thin white ring breathing against the main one, plus three
     sparkles orbiting the rim inside the bubble */
  g.lineStyle(2, WHITE, 0.5 - 0.28 * w);
  g.strokeCircle(0, 0, 46 - w * 2);
  for (let i = 0; i < 3; i++){
    const a = t * 3.1 + i * 2.094;
    const r = 48 + Math.sin(t * 2.3 + i * 1.9) * 3;
    g.fillStyle(WHITE, 0.55 + 0.35 * Math.sin(t * 9 + i * 2.4));
    g.fillCircle(Math.cos(a) * r, Math.sin(a) * r, 2.2);
  }
}

/* ---------------- entities ---------------- */
/* the bird draws at its collision radius' scale, so a small screen's smaller
   bird still reads as a bird and not as a speck */
const BIRD_COLORS = [
  [0x8d6e63, 0xa1887f], // sparrow brown
  [0xe8edf2, 0xbec8d2], // seagull grey-white
  [0x5d4037, 0x795548], // eagle dark brown
];
export function drawBird(g, e){
  const k = e.sz || 1;
  const dir = Math.sign(e.vx) || 1;
  const w = Math.sin(e.flap) * 0.9;
  const [bodyC, wingC] = BIRD_COLORS[e.variant || 0] || BIRD_COLORS[0];
  fill(g, bodyC); g.fillEllipse(e.x, e.y, 28 * k, 18 * k);
  ink(g, 4 * k); g.strokeEllipse(e.x, e.y, 28 * k, 18 * k);
  /* wing: two flapping beziers joined end to end in one pooled buffer */
  const wing = poolTake(14);
  qInto(wing, e.x - 2 * dir * k, e.y - 2 * k,
        e.x - 14 * dir * k, e.y - 14 * k - w * 10 * k,
        e.x - 22 * dir * k, e.y - 6 * k - w * 12 * k, 6);
  qInto(wing, e.x - 22 * dir * k, e.y - 6 * k - w * 12 * k,
        e.x - 12 * dir * k, e.y + 2 * k,
        e.x - 2 * dir * k, e.y + 2 * k, 6, 7);
  fill(g, wingC); g.fillPoints(wing, true);
  ink(g, 4 * k); g.strokePoints(wing, true);
  const beak = poolTake(3);
  beak[0].x = e.x + 13 * dir * k; beak[0].y = e.y - 2 * k;
  beak[1].x = e.x + 22 * dir * k; beak[1].y = e.y + 1 * k;
  beak[2].x = e.x + 13 * dir * k; beak[2].y = e.y + 4 * k;
  fill(g, 0xff9800); g.fillPoints(beak, true);
  ink(g, 3 * k); g.strokePoints(beak, true);
  fill(g, INK); g.fillCircle(e.x + 7 * dir * k, e.y - 3 * k, 2 * k);
}
export function drawCloud(g, e){
  /* two-pass silhouette: outer ink outline first, then white puffs + flat
     underside shade so overlapping puffs read as one comic cloud */
  fill(g, INK);
  for (const p of e.puffs)
    g.fillCircle(e.x + p.dx, e.y + p.dy, p.r + 4);
  for (const p of e.puffs){
    const x = e.x + p.dx, y = e.y + p.dy, r = p.r;
    fill(g, WHITE); g.fillCircle(x, y, r);
    g.fillStyle(0xdbe6ef, 1);
    g.fillEllipse(x, y + r * 0.28, r * 1.5, r * 1.24);
  }
}
export function drawOrb(g, e, t){
  const k = e.r / 18;
  const pulse = 1 + 0.1 * Math.sin(t * 5 + e.ph);
  const core = e.sub === "shield" ? 0x7ec8ff : e.sub === "repair" ? 0xff6b8b
    : e.sub === "heart" ? 0xff4747 : e.sub === "power" ? 0x58e08a : YELLOW;
  const aura = e.sub === "shield" ? 0xc5e8ff : e.sub === "repair" ? 0xffb3c4
    : e.sub === "heart" ? 0xffdf70 : e.sub === "power" ? 0xb9ffd6 : 0xffe994;
  if (e.pulled){
    g.lineStyle(2.5 * k, WHITE, 0.55 + 0.35 * Math.sin(t * 22));
    g.strokeCircle(e.x, e.y, e.r * 1.62);
  }
  if (e.sub === "upgrade"){
    /* the token announces itself: a slow gold beacon ring around the orb */
    g.lineStyle(3 * k, YELLOW, 0.45 + 0.3 * Math.sin(t * 3.4 + e.ph));
    g.strokeCircle(e.x, e.y, e.r * 1.75 * pulse);
  }
  g.fillStyle(aura, e.sub === "heart" ? 0.45 : 0.32); g.fillCircle(e.x, e.y, e.r * 1.38 * pulse);
  fill(g, core); g.fillCircle(e.x, e.y, e.r);
  g.lineStyle((e.sub === "heart" ? 4.5 : 4) * k, e.sub === "heart" ? YELLOW : INK, 1);
  g.strokeCircle(e.x, e.y, e.r);
  g.fillStyle(WHITE, 0.7); g.fillCircle(e.x - e.r * 0.3, e.y - e.r * 0.3, e.r * 0.24);
  if (e.sub === "shield"){
    g.lineStyle(3 * k, WHITE, 0.95);
    g.strokeCircle(e.x, e.y, e.r * 0.45);
  } else if (e.sub === "repair"){
    const s = e.r * 0.5, w = 5 * k;
    fill(g, WHITE);
    g.fillRect(e.x - w / 2, e.y - s, w, s * 2);
    g.fillRect(e.x - s, e.y - w / 2, s * 2, w);
  } else if (e.sub === "heart"){
    fill(g, WHITE);
    g.fillCircle(e.x - 4 * k, e.y - 2 * k, 4.4 * k);
    g.fillCircle(e.x + 4 * k, e.y - 2 * k, 4.4 * k);
    g.fillTriangle(e.x - 8.2 * k, e.y - 0.5 * k, e.x + 8.2 * k, e.y - 0.5 * k, e.x, e.y + 8.5 * k);
  } else if (e.sub === "power"){
    const bolt = poolTake(6);
    const bp = [[2, -8], [-5, 1], [-1, 1], [-2, 8], [5, -1], [1, -1]];
    for (let i = 0; i < 6; i++){
      bolt[i].x = e.x + bp[i][0] * k;
      bolt[i].y = e.y + bp[i][1] * k;
    }
    fill(g, WHITE); g.fillPoints(bolt, true);
  } else if (e.sub === "upgrade"){
    /* a tiny battleship glyph: ram nose, hull and fins */
    fill(g, WHITE);
    g.fillTriangle(e.x, e.y - 9 * k, e.x + 5 * k, e.y - 1 * k, e.x - 5 * k, e.y - 1 * k);
    g.fillRect(e.x - 4 * k, e.y - 1 * k, 8 * k, 7 * k);
    g.fillTriangle(e.x - 4 * k, e.y + 1 * k, e.x - 9 * k, e.y + 7 * k, e.x - 4 * k, e.y + 6 * k);
    g.fillTriangle(e.x + 4 * k, e.y + 1 * k, e.x + 9 * k, e.y + 7 * k, e.x + 4 * k, e.y + 6 * k);
    fill(g, RED); g.fillTriangle(e.x, e.y - 9 * k, e.x + 2.4 * k, e.y - 5 * k, e.x - 2.4 * k, e.y - 5 * k);
  } else {
    const pts = poolTake(8);
    for (let i = 0; i < 8; i++){
      const a = i * Math.PI / 4, rad = i % 2 === 0 ? e.r * 0.56 : e.r * 0.22;
      pts[i].x = e.x + Math.cos(a) * rad;
      pts[i].y = e.y + Math.sin(a) * rad;
    }
    fill(g, WHITE); g.fillPoints(pts, true);
  }
}

export function drawMonster(g, e, rx, ry, t){
  const c = hslToHex(e.hue, 70, 58);
  const k = e.r / 24;
  if (e.type === "hunter" && e.lunge > 0){
    const warn = e.lunge > 0.45;
    g.lineStyle(3 * k, warn ? YELLOW : 0xff6a1a, warn ? 0.85 : 0.65);
    g.strokeEllipse(e.x, e.y, e.r * (warn ? 2.4 : 2.25), e.r * (warn ? 2.1 : 1.95));
  }
  /* tentacles: the fixed spread scales with the body, so the whole alien
     shrinks together on a small view */
  g.lineStyle(6 * k, c, 1);
  for (let i = -1; i <= 1; i++){
    const pts = poolTake(7);
    qInto(pts, e.x + i * 10 * k, e.y + e.r * 0.6,
          e.x + i * 10 * k + Math.sin(e.ph + i) * 10 * k, e.y + e.r * 1.2,
          e.x + i * 12 * k + Math.sin(e.ph * 1.3 + i) * 14 * k, e.y + e.r * 1.7, 6);
    g.strokePoints(pts, false);
  }
  /* body */
  fill(g, c); g.fillEllipse(e.x, e.y, e.r * 2, e.r * 1.7);
  ink(g, Math.max(2.5, 5 * k)); g.strokeEllipse(e.x, e.y, e.r * 2, e.r * 1.7);
  /* type accents, all inside the body ellipse: hunter fin spikes, the
     zig's yellow stripe, the drifter's lighter spots */
  if (e.type === "hunter"){
    for (let i = -1; i <= 1; i++){
      const fx = e.x + i * e.r * 0.4;
      const fin = poolTake(3);
      fin[0].x = fx - e.r * 0.11; fin[0].y = e.y - e.r * 0.42;
      fin[1].x = fx;              fin[1].y = e.y - e.r * 0.7;
      fin[2].x = fx + e.r * 0.11; fin[2].y = e.y - e.r * 0.42;
      fill(g, WHITE); g.fillPoints(fin, true);
      g.lineStyle(2 * k, INK, 1); g.strokePoints(fin, true);
    }
  } else if (e.type === "zig"){
    const zig = poolTake(5);
    for (let i = 0; i <= 4; i++){
      zig[i].x = e.x + (i - 2) * e.r * 0.3;
      zig[i].y = e.y + e.r * (i % 2 ? 0.05 : 0.28);
    }
    g.lineStyle(4 * k, YELLOW, 1); g.strokePoints(zig, false);
  } else if (e.type === "drift"){
    g.fillStyle(WHITE, 0.35);
    g.fillEllipse(e.x - e.r * 0.45, e.y - e.r * 0.25, e.r * 0.3, e.r * 0.24);
    g.fillEllipse(e.x + e.r * 0.38, e.y - e.r * 0.42, e.r * 0.26, e.r * 0.2);
    g.fillEllipse(e.x - e.r * 0.5, e.y + e.r * 0.4, e.r * 0.24, e.r * 0.18);
  }
  /* horns */
  if (e.big){
    for (const s of [-1, 1]){
      const horn = poolTake(3);
      horn[0].x = e.x + s * e.r * 0.5; horn[0].y = e.y - e.r * 0.7;
      horn[1].x = e.x + s * e.r * 0.7; horn[1].y = e.y - e.r * 1.3;
      horn[2].x = e.x + s * e.r * 0.2; horn[2].y = e.y - e.r * 0.85;
      fill(g, WHITE); g.fillPoints(horn, true);
      ink(g, Math.max(2, 4 * k)); g.strokePoints(horn, true);
    }
  }
  /* eye looking at the rocket: widens on hunter lunge telegraph, blinks periodically */
  const dx = rx - e.x, dy = ry - e.y, d = Math.hypot(dx, dy) || 1;
  const ey = e.y - e.r * 0.15;
  const wide = e.type === "hunter" && e.lunge > 0.45;
  const blink = !wide && ((t + e.seed * 1.7) % 4.6) > 4.46;
  if (blink){
    g.lineStyle(Math.max(2.5, 4 * k), INK, 1);
    g.lineBetween(e.x - e.r * 0.42, ey, e.x + e.r * 0.42, ey);
  } else {
    const er = e.r * (wide ? 0.54 : 0.45);
    fill(g, WHITE); g.fillCircle(e.x, ey, er);
    ink(g, Math.max(2, 4 * k)); g.strokeCircle(e.x, ey, er);
    const pr = e.r * (wide ? 0.14 : 0.18);
    const px = e.x + dx / d * e.r * 0.18, py = ey + dy / d * e.r * 0.18;
    fill(g, INK); g.fillCircle(px, py, pr);
    if (wide){ fill(g, WHITE); g.fillCircle(px - pr * 0.45, py - pr * 0.45, Math.max(1.5, pr * 0.4)); }
  }
  if (e.type === "hunter"){
    g.lineStyle(Math.max(2, 3.2 * k), INK, 1);
    g.lineBetween(e.x - e.r * 0.42, e.y - e.r * 0.54, e.x - e.r * 0.04, e.y - e.r * 0.39);
    g.lineBetween(e.x + e.r * 0.42, e.y - e.r * 0.54, e.x + e.r * 0.04, e.y - e.r * 0.39);
  }
  /* grin */
  const grin = poolTake(4);
  for (let i = 0; i < 4; i++){
    grin[i].x = e.x - e.r * 0.35 + (i + 0.5) * e.r * 0.18;
    grin[i].y = e.y + e.r * (i % 2 ? 0.4 : 0.55);
  }
  g.lineStyle(Math.max(2, 3 * k), INK, 1); g.strokePoints(grin, false);
  /* a laser hit flashes the creature white for a beat */
  if (e.hitT > 0){
    g.fillStyle(WHITE, Math.min(0.85, e.hitT * 4.5));
    g.fillEllipse(e.x, e.y, e.r * 2.05, e.r * 1.75);
  }
}
export function drawSatellite(g, e, t){
  const k = e.r / 25;
  g.translateCanvas(e.x, e.y);
  g.rotateCanvas(e.rot || 0);
  /* twin gridded solar arrays */
  for (const s of [-1, 1]){
    const x0 = s < 0 ? -38 * k : 12 * k;
    fill(g, 0x1e64b4); g.fillRect(x0, -8 * k, 26 * k, 16 * k);
    g.lineStyle(1.5 * k, 0x7ec8ff, 0.8);
    g.lineBetween(x0 + 8 * k, -8 * k, x0 + 8 * k, 8 * k);
    g.lineBetween(x0 + 18 * k, -8 * k, x0 + 18 * k, 8 * k);
    g.lineBetween(x0, 0, x0 + 26 * k, 0);
    ink(g, Math.max(2, 3 * k)); g.strokeRect(x0, -8 * k, 26 * k, 16 * k);
    g.lineBetween(s * 8 * k, 0, s * 12 * k, 0);
  }
  /* gold-foil satellite bus */
  fill(g, YELLOW); g.fillRect(-10 * k, -10 * k, 20 * k, 20 * k);
  g.fillStyle(0xe6a100, 0.7); g.fillRect(2 * k, -10 * k, 8 * k, 20 * k);
  ink(g, Math.max(2, 3.5 * k)); g.strokeRect(-10 * k, -10 * k, 20 * k, 20 * k);
  /* top dish + blinking LED */
  g.lineStyle(2.5 * k, WHITE, 1); g.lineBetween(-7 * k, -16 * k, 7 * k, -16 * k);
  g.lineStyle(2 * k, INK, 1); g.lineBetween(0, -10 * k, 0, -16 * k);
  const blink = Math.sin(t * 7 + (e.ph || 0)) > 0;
  fill(g, blink ? 0x69f0ae : RED); g.fillCircle(0, 0, 3 * k);
  g.rotateCanvas(-(e.rot || 0));
  g.translateCanvas(-e.x, -e.y);
}
export function drawDebris(g, e){
  const k = e.r / 18;
  g.translateCanvas(e.x, e.y);
  g.rotateCanvas(e.rot || 0);
  const v = e.variant || 0;
  if (v === 0){
    /* spent striped booster segment */
    fill(g, 0xd8dee6); g.fillRect(-14 * k, -8 * k, 28 * k, 16 * k);
    fill(g, RED); g.fillRect(-14 * k, -8 * k, 7 * k, 16 * k);
    ink(g, Math.max(2, 3 * k)); g.strokeRect(-14 * k, -8 * k, 28 * k, 16 * k);
  } else if (v === 1){
    /* broken blue solar wing shard */
    fill(g, 0x2674c4); g.fillTriangle(-16 * k, -8 * k, 16 * k, -4 * k, -4 * k, 13 * k);
    g.lineStyle(1.5 * k, 0x9ad8ff, 0.8); g.lineBetween(-10 * k, -4 * k, 4 * k, 4 * k);
    ink(g, Math.max(2, 3 * k)); g.strokeTriangle(-16 * k, -8 * k, 16 * k, -4 * k, -4 * k, 13 * k);
  } else {
    /* chunky comic space wrench */
    fill(g, 0xbec7d1); g.fillRect(-13 * k, -3.5 * k, 26 * k, 7 * k);
    fill(g, 0xbec7d1); g.fillCircle(-12 * k, 0, 6.5 * k);
    fill(g, 0xbec7d1); g.fillCircle(12 * k, 0, 6.5 * k);
    ink(g, Math.max(2, 3 * k)); g.strokeRect(-13 * k, -3.5 * k, 26 * k, 7 * k);
    g.strokeCircle(-12 * k, 0, 6.5 * k); g.strokeCircle(12 * k, 0, 6.5 * k);
    fill(g, 0x0a1026); g.fillCircle(-15 * k, 0, 3 * k); g.fillCircle(15 * k, 0, 3 * k);
  }
  g.rotateCanvas(-(e.rot || 0));
  g.translateCanvas(-e.x, -e.y);
}
export function drawBalloon(g, e, t){
  const k = e.r / 22;
  const sway = Math.sin(t * 2.2 + e.ph) * 4 * k;
  /* tether + weather sonde */
  g.lineStyle(2 * k, INK, 0.8);
  g.lineBetween(e.x, e.y + e.r * 0.9, e.x + sway, e.y + e.r * 2.0);
  fill(g, YELLOW); g.fillRect(e.x + sway - 6 * k, e.y + e.r * 2.0, 12 * k, 9 * k);
  ink(g, Math.max(1.5, 2.5 * k)); g.strokeRect(e.x + sway - 6 * k, e.y + e.r * 2.0, 12 * k, 9 * k);
  /* balloon body */
  fill(g, 0xf8f9fa); g.fillCircle(e.x, e.y, e.r);
  g.fillStyle(RED, 0.85); g.fillRect(e.x - e.r * 0.92, e.y - 2.5 * k, e.r * 1.84, 5 * k);
  ink(g, Math.max(2, 4 * k)); g.strokeCircle(e.x, e.y, e.r);
  g.fillStyle(WHITE, 0.85); g.fillCircle(e.x - e.r * 0.34, e.y - e.r * 0.34, e.r * 0.24);
}
export function drawUfo(g, e, t){
  const k = e.r / 24;
  /* faint pulsing tractor cone */
  const beam = Math.sin(t * 2.5 + (e.seed || 0));
  if (beam > 0.15){
    const cone = poolTake(3);
    cone[0].x = e.x; cone[0].y = e.y + 4 * k;
    cone[1].x = e.x - 24 * k; cone[1].y = e.y + 62 * k;
    cone[2].x = e.x + 24 * k; cone[2].y = e.y + 62 * k;
    g.fillStyle(0x76ff03, 0.16 * beam); g.fillPoints(cone, true);
  }
  /* dome */
  g.fillStyle(0x69f0ae, 0.82); g.fillEllipse(e.x, e.y - 9 * k, 28 * k, 20 * k);
  ink(g, Math.max(2, 3.5 * k)); g.strokeEllipse(e.x, e.y - 9 * k, 28 * k, 20 * k);
  fill(g, 0x2e7d32); g.fillCircle(e.x, e.y - 9 * k, 4.5 * k);
  fill(g, INK); g.fillCircle(e.x - 1.5 * k, e.y - 10 * k, 1.2 * k); g.fillCircle(e.x + 1.5 * k, e.y - 10 * k, 1.2 * k);
  /* saucer hull */
  fill(g, 0xb0bec5); g.fillEllipse(e.x, e.y, 58 * k, 18 * k);
  g.fillStyle(0x78909c, 0.8); g.fillEllipse(e.x, e.y + 3 * k, 44 * k, 8 * k);
  ink(g, Math.max(2.5, 4 * k)); g.strokeEllipse(e.x, e.y, 58 * k, 18 * k);
  /* blinking rim lights */
  const cols = [YELLOW, 0xff4081, 0x40c4ff];
  const step = Math.floor(t * 6) % 3;
  for (let i = -2; i <= 2; i++){
    fill(g, cols[(i + 2 + step) % 3]);
    g.fillCircle(e.x + i * 10 * k, e.y, 2.4 * k);
  }
}

export function drawComet(g, e, t){
  const k = e.r / 22;
  const sp = Math.hypot(e.vx, e.vy) || 1, ux = e.vx / sp, uy = e.vy / sp;
  const ox = -uy, oy = ux;
  const pulse = 1 + 0.1 * Math.sin(t * 14 + e.ph);
  const tail = poolTake(3);
  tail[0].x = e.x + ox * 14 * k; tail[0].y = e.y + oy * 14 * k;
  tail[1].x = e.x - ux * 110 * k; tail[1].y = e.y - uy * 110 * k;
  tail[2].x = e.x - ox * 14 * k; tail[2].y = e.y - oy * 14 * k;
  g.fillStyle(0xffd23f, 0.45); g.fillPoints(tail, true);
  g.lineStyle(5 * k, 0xfff3b0, 0.85);
  g.lineBetween(e.x, e.y, e.x - ux * 74 * k, e.y - uy * 74 * k);
  g.fillStyle(0xffe994, 0.35); g.fillCircle(e.x, e.y, e.r * 1.45 * pulse);
  fill(g, YELLOW); g.fillCircle(e.x, e.y, e.r * 0.85);
  ink(g, 4 * k); g.strokeCircle(e.x, e.y, e.r * 0.85);
  const pts = poolTake(8);
  for (let i = 0; i < 8; i++){
    const a = t * 2 + i * Math.PI / 4, rad = (i % 2 === 0 ? 0.62 : 0.24) * e.r;
    pts[i].x = e.x + Math.cos(a) * rad;
    pts[i].y = e.y + Math.sin(a) * rad;
  }
  fill(g, WHITE); g.fillPoints(pts, true);
}
export function drawHazardMeteor(g, e, t, H){
  const k = e.r / 20;
  const sp = Math.hypot(e.vx, e.vy) || 1, ux = e.vx / sp, uy = e.vy / sp;
  if (e.warn > 0){
    const al = 0.25 + 0.2 * Math.sin(t * 22 + e.seed);
    const ex = e.x + ux / (uy || 1) * (H + 80);
    g.lineStyle(18 * k, 0xff6a1a, al * 0.55);
    g.lineBetween(e.x, e.y, ex, e.y + H + 80);
    g.lineStyle(3 * k, 0xffd23f, al * 1.4);
    g.lineBetween(e.x, e.y, ex, e.y + H + 80);
    return;
  }
  g.lineStyle(18 * k, 0xff6a1a, 0.42);
  g.lineBetween(e.x, e.y, e.x - ux * 68 * k, e.y - uy * 68 * k);
  g.lineStyle(8 * k, YELLOW, 0.78);
  g.lineBetween(e.x, e.y, e.x - ux * 42 * k, e.y - uy * 42 * k);
  const rock = poolTake(7);
  const rads = [1.0, 0.8, 1.08, 0.78, 0.96, 0.82, 1.04];
  for (let i = 0; i < 7; i++){
    const a = (e.rot || 0) + i * Math.PI * 2 / 7;
    rock[i].x = e.x + Math.cos(a) * e.r * rads[i];
    rock[i].y = e.y + Math.sin(a) * e.r * rads[i];
  }
  fill(g, 0x8d7b68); g.fillPoints(rock, true);
  ink(g, Math.max(2.5, 4 * k)); g.strokePoints(rock, true);
  g.fillStyle(0x5c4f42, 0.8);
  g.fillCircle(e.x + Math.cos(e.rot || 0) * e.r * 0.32, e.y + Math.sin(e.rot || 0) * e.r * 0.32, e.r * 0.24);
}
export function drawBolt(g, e, t, H){
  /* the column and the crack scale with the bolt's own width, so on a small
     screen the god's aim stays proportionate to the smaller ship */
  const k = (e.w || 30) / 30;
  if (e.warn > 0){
    /* warning column spans the whole view, from the bolt's spawn point down */
    g.fillStyle(YELLOW, 0.25 + 0.2 * Math.sin(t * 20));
    g.fillRect(e.x - 14 * k, e.y, 28 * k, H + 80);
    return;
  }
  /* crack joints: a dry count first, so the pooled buffer is exactly the
     length the strokes read (the joint count varies with the bolt width) */
  let n = 1;
  for (let y = e.y; y < e.y + 260 * k; y += 26 * k) n++;
  const pts = poolTake(n);
  let y = e.y, x = e.x, i = 0;
  pts[0].x = x; pts[0].y = y;
  while (y < e.y + 260 * k){
    y += 26 * k; x += Math.sin(y * 0.35 + e.seed) * 16 * k;
    i++;
    pts[i].x = x; pts[i].y = y;
  }
  g.lineStyle(7 * k, YELLOW, 1); g.strokePoints(pts, false);
  g.lineStyle(3 * k, WHITE, 1); g.strokePoints(pts, false);
}

/* ---------------- the god ---------------- */
/* drawn in local space around his own centre and scaled by the view, so on a
   small screen his throne, face and bolt stay proportionate to the ship */
/* every robe and face curve is the same local points every frame: templates
   built once, filled and stroked straight from them */
const GOD_ROBE = [...q(-24, 30, -26, -6, -14, -14, 6),
                  ...q(-14, -14, 0, -20, 14, -14, 6),
                  ...q(14, -14, 26, -6, 24, 30, 6)];
const GOD_ARM_L = q(-14, -8, -26, 9, -26, 10, 6);
const GOD_ARM_R = q(14, -8, 15, -6, 28, -20, 6);
const GOD_NOSE = [];
for (let i = 0; i <= 8; i++){
  const an = 0.2 + (Math.PI - 0.4) * i / 8;
  GOD_NOSE.push({ x: Math.cos(an) * 3.4, y: -36 + Math.sin(an) * 3.4 });
}
const GOD_MUS = [...q(-9, -31, 0, -26, 9, -31, 6),
                 ...q(9, -31, 0, -34, -9, -31, 6)];
const GOD_BEARD = [...q(-14, -32, -16, 4, 0, 10, 6),
                   ...q(0, 10, 16, 4, 14, -32, 6),
                   ...q(14, -32, 0, -24, -14, -32, 6)];
const GOD_BOLT = [{ x: 30, y: -34 }, { x: 24, y: -20 },
                  { x: 31, y: -20 }, { x: 22, y: -6 }];
export function drawGod(g, god, t, s = 1){
  const a = god.alpha;
  const F = (c, al = 1) => g.fillStyle(c, al * a);
  const S = (c, w, al = 1) => g.lineStyle(w, c, al * a);
  const gy = god.y + Math.sin(t * 2) * 3;
  g.translateCanvas(god.x, gy);
  g.scaleCanvas(s, s);
  /* halo: layered glow + bright rim so it stays luminous over dark space */
  const hr = 36 + Math.sin(t * 3) * 3;
  F(0xffe14d, 0.22); g.fillCircle(0, -52, hr + 10);
  F(0xffdf40, 0.48); g.fillCircle(0, -52, hr);
  S(0xfff5b0, 3, 0.85); g.strokeCircle(0, -52, hr - 1);
  /* cloud throne */
  F(WHITE); g.fillCircle(-34, 30, 26); S(INK, 5); g.strokeCircle(-34, 30, 26);
  F(WHITE); g.fillCircle(0, 38, 30); S(INK, 5); g.strokeCircle(0, 38, 30);
  F(WHITE); g.fillCircle(34, 30, 26); S(INK, 5); g.strokeCircle(34, 30, 26);
  /* robed torso */
  F(0xe8e4d8); g.fillPoints(GOD_ROBE, true);
  S(INK, 5); g.strokePoints(GOD_ROBE, true);
  /* arms: ink under-stroke then robe colour */
  S(INK, 13); g.strokePoints(GOD_ARM_L, false);
  S(0xe8e4d8, 8); g.strokePoints(GOD_ARM_L, false);
  S(INK, 13); g.strokePoints(GOD_ARM_R, false);
  S(0xe8e4d8, 8); g.strokePoints(GOD_ARM_R, false);
  F(0xfcd7b0); g.fillCircle(-26, 12, 6); S(INK, 3); g.strokeCircle(-26, 12, 6);
  F(0xfcd7b0); g.fillCircle(29, -22, 6); S(INK, 3); g.strokeCircle(29, -22, 6);
  /* head + face */
  F(0xfcd7b0); g.fillCircle(0, -40, 17); S(INK, 5); g.strokeCircle(0, -40, 17);
  F(WHITE); g.fillCircle(-15, -42, 7); S(INK, 3); g.strokeCircle(-15, -42, 7);
  F(WHITE); g.fillCircle(15, -42, 7); S(INK, 3); g.strokeCircle(15, -42, 7);
  S(WHITE, 4);
  g.lineBetween(-10, -49, -3, -47);
  g.lineBetween(10, -49, 3, -47);
  F(WHITE); g.fillCircle(-6, -41, 3.4); S(INK, 2); g.strokeCircle(-6, -41, 3.4);
  F(WHITE); g.fillCircle(6, -41, 3.4); S(INK, 2); g.strokeCircle(6, -41, 3.4);
  F(INK); g.fillCircle(-6, -41, 1.6); g.fillCircle(6, -41, 1.6);
  S(0xd99b6c, 3); g.strokePoints(GOD_NOSE, false);
  /* mustache */
  F(WHITE); g.fillPoints(GOD_MUS, true); S(INK, 3); g.strokePoints(GOD_MUS, true);
  /* beard */
  F(WHITE); g.fillPoints(GOD_BEARD, true); S(INK, 4); g.strokePoints(GOD_BEARD, true);
  /* lightning bolt in the raised hand */
  S(YELLOW, 6); g.strokePoints(GOD_BOLT, false);
  S(WHITE, 2.5); g.strokePoints(GOD_BOLT, false);
  g.scaleCanvas(1 / s, 1 / s);
  g.translateCanvas(-god.x, -gy);
}

/* small hsl→rgb hex helper for monster hues */
export function hslToHex(h, s, l){
  s /= 100; l /= 100;
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const to = v => Math.round(v * 255);
  return (to(f(0)) << 16) | (to(f(8)) << 8) | to(f(4));
}
