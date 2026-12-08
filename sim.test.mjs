/* headless suite: the engine-agnostic sim layer plus the UI locale parity */
import { constsAt, GOD_ALT, KM_PX, SKY_CLEAR, densityAt, SPOOL_START,
         pressureAt, PRESSURE_T0, PRESSURE_TAU, MON_CAP, ORB_LOW_ALT, ORB_CAP,
         ORB_MAGNET_R, ORB_MAGNET_ACC, BALLOON_MIN_ALT, UFO_MIN_ALT, MAX_HEARTS,
         viewScale, VIEW_MIN, padGroundY, camZone, padCamY, CAM_LAG,
         POWER_MAX, LASER_COST, FIRE_CD, LASER_SPEED, LASER_LIFE,
         SHIELD_LEVELS, SHIELD_DRAIN, SHIELD_HIT_COST, POWER_REFILL,
         TURN_ACC, TURN_MAX } from "./src/config.js";
import { makeRocket, stepRocket } from "./src/sim/physics.js";
import { World, shipHits } from "./src/sim/world.js";
import { makeCombat, upgradeShip, stepCombat, absorbHit, refillPower, toggleShield } from "./src/sim/combat.js";
import { mapTilt, stickPos, thrustRange, tiltScreen, shakeStep, GYRO } from "./src/ui/gyro.js";
import { LOCALES, t as tr, setLang, detectLang, num, fmtTime } from "./src/ui/i18n.js";

const W = 1280, H = 800;
const dt = 1 / 60;
let fails = 0;
const ok = (cond, msg) => { if (!cond){ fails++; console.log("FAIL:", msg); } else console.log("ok:", msg); };

/* density model: an exponential thin shell times the Kármán fade */
ok(densityAt(0) === 1 && densityAt(GOD_ALT) === 0 && densityAt(150) === 0, "density is exactly 1 at the ground, exactly 0 at the Kármán line");
let prevD = densityAt(0) + 1, monotone = true;
for (let h = 0; h <= 100; h += 0.5){
  const d = densityAt(h);
  if (d > prevD + 1e-12) monotone = false;
  prevD = d;
}
ok(monotone, "density thins monotonically with altitude");
ok(Math.abs(densityAt(12) - 0.483) < 0.01 && Math.abs(densityAt(25) - 0.215) < 0.01 &&
   Math.abs(densityAt(45) - 0.058) < 0.01,
   "density tracks the real-atmosphere shape (12/25/45 km: " +
   densityAt(12).toFixed(3) + " / " + densityAt(25).toFixed(3) + " / " +
   densityAt(45).toFixed(3) + ")");
const cGround = constsAt(0), cSpace = constsAt(120);
ok(cGround.G === 380 && cSpace.G === 0, "gravity present on ground, none in space");
ok(cGround.ACC > cSpace.ACC && cGround.MAXV > cSpace.MAXV, "engines/cap scale with density");

/* climb: countdown skip, burn, expect steady altitude gain and a capped speed */
const R = makeRocket(W, H);
const world = new World();
let alt = 0, onPad = true, t = 0;
const input = { burn: true, reverse: false, left: false, right: false, boost: false };
let maxSpd = 0;
for (let i = 0; i < 60 * 60; i++){          // 60 s of flight
  t += dt;
  const C = constsAt(alt);
  if (onPad){
    const lift = C.ACC * Math.cos(R.ang);
    if (lift > C.G * 1.02) onPad = false;
    else { R.vy = 0; R.y = H - 196; }
  }
  if (!onPad){
    stepRocket(R, input, alt, dt);
    R.x += R.vx * dt; R.y += R.vy * dt;
  }
  const climbPx = -R.vy - world.cloudSlow;
  alt += climbPx * dt / KM_PX;
  maxSpd = Math.max(maxSpd, Math.hypot(R.vx, R.vy));
  world.update(dt, { W, H, R, alt, climbPx, groundY: R.y + 76 + alt * KM_PX,
                     vx0: 0, vx1: W,
                     vy0: R.y - H, vy1: R.y + H, onHurt(){}, onPoof(){} });
  if (alt >= 100) break;
}
ok(alt >= 100 && t < 20, "burning reaches 100 km in under 20 s (alt=" + alt.toFixed(1) + ", t=" + t.toFixed(1) + "s)");
ok(maxSpd <= 810, "soft speed cap respected (max=" + Math.round(maxSpd) + ")");
ok(alt >= 100 && world.tMon !== undefined, "monster timer armed in space");
/* keep climbing into space: monsters spawn */
for (let i = 0; i < 60 * 10; i++){
  t += dt;
  stepRocket(R, input, alt, dt);
  R.x += R.vx * dt; R.y += R.vy * dt;
  const climbPx = -R.vy - world.cloudSlow;
  alt += climbPx * dt / KM_PX;
  world.update(dt, { W, H, R, alt, climbPx, groundY: R.y + 76 + alt * KM_PX,
                     vx0: 0, vx1: W,
                     vy0: R.y - H, vy1: R.y + H, onHurt(){}, onPoof(){} });
}
ok(world.ents.some(e => e.kind === "mon"), "aliens spawn above 100 km");
ok(!world.ents.some(e => e.kind === "bird" || e.kind === "cloud"), "no birds/clouds in space");

/* cut throttle in space: coast (no gravity, no drag) */
const v0 = { vx: R.vx, vy: R.vy };
for (let i = 0; i < 60; i++){
  stepRocket(R, { burn: false, reverse: false, left: false, right: false, boost: false }, alt, dt);
}
ok(Math.abs(R.vx - v0.vx) < 1 && Math.abs(R.vy - v0.vy) < 1, "vacuum coast preserves velocity");

/* vertical speed IS the altitude rate: sinking on screen loses altitude */
const R7 = makeRocket(W, H);
R7.vy = 300;
const altB = alt;
for (let i = 0; i < 60 * 5; i++){
  const climbPx = -R7.vy - 0;
  alt += climbPx * dt / KM_PX;
}
ok(alt < altB - 5, "sinking on screen loses altitude (fall is real: " +
   (alt - altB).toFixed(1) + " km over 5 s)");

/* retro brakes a climb to neutral in 0.5 s, then dives deep (below) */
const R2 = makeRocket(W, H);
R2.vy = -300;
for (let i = 0; i < 30; i++) stepRocket(R2, { burn: false, reverse: true, left: false, right: false, boost: false }, 120, dt);
ok(R2.vy > -60 && R2.vy < 60, "retro brakes a climb to neutral (" + Math.round(R2.vy) + ")");
/* reverse also pushes aft: from rest nose-up on the ground it builds speed */
const R5 = makeRocket(W, H);
for (let i = 0; i < 60; i++) stepRocket(R5, { burn: false, reverse: true, left: false, right: false, boost: false }, 0, dt);
ok(R5.vy > 100, "reverse thrust pushes the ship aft (" + Math.round(R5.vy) + ")");
/* and in vacuum the retro shove is unopposed while sinking: a deep dive */
const R6 = makeRocket(W, H);
R6.vy = -300;
for (let i = 0; i < 150; i++) stepRocket(R6, { burn: false, reverse: true, left: false, right: false, boost: false }, 120, dt);
ok(R6.vy > 200, "retro dives a vacuum coast deep aft (vy=" + Math.round(R6.vy) + ")");
/* the brake still kills lateral drift exponentially */
const R8 = makeRocket(W, H);
R8.vx = -300;
for (let i = 0; i < 30; i++) stepRocket(R8, { burn: false, reverse: true, left: false, right: false, boost: false }, 120, dt);
ok(Math.abs(R8.vx) < 130, "retro brakes lateral drift (vx=" + Math.round(R8.vx) + ")");

/* free 360-degree rotation: holding left/right spins past pi (upside down)
   in atmosphere and vacuum alike, burning upside down pushes downward, and
   releasing keys dampens angular velocity smoothly */
const R3 = makeRocket(W, H), R4 = makeRocket(W, H);
for (let i = 0; i < 90; i++){
  stepRocket(R3, { burn: false, reverse: false, left: true, right: false, boost: false }, 0, dt);
  stepRocket(R4, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt);
}
ok(R3.ang < -Math.PI && R4.ang < -Math.PI,
   "rotation is unbounded past -pi / upside down (" + R3.ang.toFixed(2) + " / " + R4.ang.toFixed(2) + " rad)");
const Rdown = makeRocket(W, H); Rdown.ang = Math.PI;
for (let i = 0; i < 30; i++)
  stepRocket(Rdown, { burn: true, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Rdown.vy > 100 && Math.abs(Rdown.vx) < 2,
   "burning upside down thrusts downward (vy=" + Math.round(Rdown.vy) + ")");
const Rdamp = makeRocket(W, H); Rdamp.rv = 3.2;
for (let i = 0; i < 30; i++)
  stepRocket(Rdamp, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Math.abs(Rdamp.rv) < 0.05, "releasing turn dampens spin smoothly (rv=" + Rdamp.rv.toFixed(3) + ")");

/* hull damage at the last heart: subtle side leak push, gentle torque,
   and mildly weaker turn authority on the damaged side */
const Rd = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rd, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt, { side: -1 });
ok(Rd.vx > 15 && Rd.vx < 30 && Rd.rv < 0,
   "damage leak nudges ship subtly with gentle torque (vx=" + Math.round(Rd.vx) + ", rv=" + Rd.rv.toFixed(2) + ")");
const Rw = makeRocket(W, H), Rd2 = makeRocket(W, H);
for (let i = 0; i < 20; i++){
  stepRocket(Rw, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt);
  stepRocket(Rd2, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt, { side: -1 });
}
ok(Math.abs(Rd2.ang) < Math.abs(Rw.ang) * 0.92 && Math.abs(Rd2.ang) > Math.abs(Rw.ang) * 0.55,
   "damaged side turn rate stays controllable while weaker (" + Rd2.ang.toFixed(2) + " vs " + Rw.ang.toFixed(2) + ")");
const Rc = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rc, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt, { side: 0 });
ok(Math.abs(Rc.vx) < 1 && Math.abs(Rc.rv) < 1e-6, "a clean hull leaks nothing");

/* pad idle: docked means quiet — nothing spawns, and hovering low stays capped */
const R9 = makeRocket(W, H);
const w2 = new World();
for (let i = 0; i < 60 * 30; i++)
  w2.update(dt, { W, H, R: R9, alt: 0, climbPx: 0, groundY: H - 120,
                  vx0: 0, vx1: W,
                  vy0: 0, vy1: H, spawn: false, onHurt(){}, onPoof(){} });
ok(w2.ents.length === 0, "docked on the pad nothing spawns (no pad-side traffic jam)");
for (let i = 0; i < 60 * 30; i++)
  w2.update(dt, { W, H, R: R9, alt: 0, climbPx: 0, groundY: H - 120,
                  vx0: 0, vx1: W,
                  vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
const nb2 = w2.ents.filter(e => e.kind === "bird").length;
const nc2 = w2.ents.filter(e => e.kind === "cloud").length;
ok(nb2 <= 12 && nc2 <= 16, "hovering low keeps bird/cloud populations capped (" +
   nb2 + " birds / " + nc2 + " clouds)");

/* the low sky is busy: flocks and a cloudier deck cross the sky band above
   the launch complex, not an empty sky. Measured as the peak population over
   the run — clouds that spawn low dissolve on the sky floor, so an instant
   snapshot would measure spawn luck, not the deck */
const Rlow = makeRocket(W, H);
const w3 = new World();
let peakBird = 0, peakCloud = 0;
for (let i = 0; i < 60 * 6; i++){
  w3.update(dt, { W, H, R: Rlow, alt: 2, climbPx: 380, groundY: H,
                  vx0: 0, vx1: W,
                  vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
  peakBird = Math.max(peakBird, w3.ents.filter(e => e.kind === "bird").length);
  peakCloud = Math.max(peakCloud, w3.ents.filter(e => e.kind === "cloud").length);
}
ok(peakBird >= 4 && peakCloud >= 3, "the low sky carries flocks and a cloudier deck (" +
   peakBird + " birds / " + peakCloud + " clouds peak)");

/* a view with no sky in it — the ground strip fills it — gets no spawns */
const w3b = new World();
for (let i = 0; i < 60 * 10; i++)
  w3b.update(dt, { W, H, R: Rlow, alt: 2, climbPx: 0, groundY: 300,
                   vx0: 0, vx1: W,
                   vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
ok(w3b.ents.length === 0, "a view filled by the ground strip spawns nothing (" +
   w3b.ents.length + " ents)");

/* hovering low: nothing streams, so birds and clouds cross the visible
   span from the sides instead — a still sky is never empty either */
const w4 = new World();
for (let i = 0; i < 60 * 4; i++)
  w4.update(dt, { W, H, R: Rlow, alt: 2, climbPx: 0, groundY: H,
                  vx0: 0, vx1: W,
                  vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
const nb4 = w4.ents.filter(e => e.kind === "bird").length;
const nc4 = w4.ents.filter(e => e.kind === "cloud").length;
ok(nb4 >= 3 && nc4 >= 1, "hovering low still fills the sky from the sides (" +
   nb4 + " birds / " + nc4 + " clouds)");

/* the countdown sky: clouds own the sky through the whole count, the birds
   hold until the count reaches 1 — then they arrive */
const Rcd = makeRocket(W, H);
const wc = new World();
let cd = 5, birdsPre = 0, cloudsPre = 0, birdsAt1 = 0;
for (let i = 0; i < 60 * 5; i++){
  wc.update(dt, { W, H, R: Rcd, alt: 0, climbPx: 0, groundY: H - 120,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: true, cd,
                  onHurt(){}, onPoof(){} });
  let nb = 0, nc = 0;
  for (const e of wc.ents){
    if (e.kind === "bird") nb++; else if (e.kind === "cloud") nc++;
  }
  if (cd > 1){ birdsPre = Math.max(birdsPre, nb); cloudsPre = Math.max(cloudsPre, nc); }
  else birdsAt1 = Math.max(birdsAt1, nb);
  cd = Math.max(0, cd - dt);
}
ok(cloudsPre >= 2 && birdsPre === 0,
   "the countdown sky carries clouds but no birds before T-1 (" +
   cloudsPre + " clouds, " + birdsPre + " birds)");
ok(birdsAt1 >= 2, "birds arrive as soon as the countdown reaches 1 (" +
   birdsAt1 + " birds)");

/* the opening sky: seedClouds puts the clouds on screen, so the count
   starts under a lived-in sky instead of an empty one */
const ws1 = new World();
ws1.seedClouds(4, 0, W, 0, H, H - 120 - SKY_CLEAR);
ok(ws1.ents.length === 4 &&
   ws1.ents.every(e => e.kind === "cloud" && e.x >= 0 && e.x <= W &&
                       e.y >= 0 && e.y <= H),
   "seedClouds places the opening clouds on screen (" + ws1.ents.length + ")");

/* birds and clouds are sky-only: with the ground strip inside the view,
   neither spawns nor the evade veer nor the climb stream ever put one over
   the launch complex — the sky band above it is their whole world */
const Rg = makeRocket(W, H); Rg.y = 300;
for (const climb of [0, 300]){
  const w5 = new World();
  const gy5 = Rg.y + 76 + 3 * KM_PX;          // the ground line, in view
  const sky5 = gy5 - SKY_CLEAR;
  /* peak population over the run, not an end-of-run snapshot: clouds that
     dissolve at the sky floor make a snapshot measure spawn luck */
  let worst = -Infinity, peakBirds = 0, peakClouds = 0;
  for (let i = 0; i < 60 * 20; i++){
    w5.update(dt, { W, H, R: Rg, alt: 3, climbPx: climb, groundY: gy5,
                    vx0: 0, vx1: W,
                    vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
    let nb = 0, nc = 0;
    for (const e of w5.ents){
      if (e.kind === "bird" || e.kind === "cloud") worst = Math.max(worst, e.y);
      if (e.kind === "bird") nb++; else if (e.kind === "cloud") nc++;
    }
    peakBirds = Math.max(peakBirds, nb);
    peakClouds = Math.max(peakClouds, nc);
  }
  ok(worst <= sky5 + 40 && peakBirds > 0 && peakClouds > 0,
     "birds and clouds stay in the sky band (climb " + climb + ": worst " +
     Math.round(worst) + " vs sky floor " + sky5 + ", " +
     peakBirds + " birds / " + peakClouds + " clouds peak)");
}

/* a floating ship wakes the field: hunters home in, drifters cross the
   view, zigs swoop wide — stalling in space is never safe */
const Rf = makeRocket(W, H); Rf.y = -6000;
const wf = new World();
const envF = { W, H, R: Rf, alt: 150, climbPx: 0, groundY: 1e9,
               vx0: -80, vx1: W + 80,
               vy0: -6000 - H / 2, vy1: -6000 + H / 2,
               spawn: true, onHurt(){}, onPoof(){} };
const first = new Map();
let hunterMin = Infinity, driftMax = 0, zigMax = 0;
for (let i = 0; i < 60 * 120; i++){
  wf.update(dt, envF);
  for (const e of wf.ents){
    if (e.kind !== "mon") continue;
    if (!first.has(e)) first.set(e, { x: e.x, side: e.x < envF.vx0 || e.x > envF.vx1 });
    const dx = Math.abs(e.x - first.get(e).x);
    if (e.big) continue;
    if (e.type === "hunter")
      hunterMin = Math.min(hunterMin, Math.hypot(e.x - Rf.x, e.y - Rf.y));
    else if (e.type === "drift") driftMax = Math.max(driftMax, dx);
    else zigMax = Math.max(zigMax, dx);
  }
}
ok(hunterMin < 200, "hunters home in on a floating ship (closest " +
   Math.round(hunterMin) + " px)");
ok(driftMax > 100, "drifters cross the view while the ship floats (" +
   Math.round(driftMax) + " px)");
ok(zigMax > 40, "zigs swoop wide while the ship floats (" +
   Math.round(zigMax) + " px)");
let sideSpawns = 0, topSpawns = 0;
for (const f of first.values()) f.side ? sideSpawns++ : topSpawns++;
ok(sideSpawns >= 5 && topSpawns >= 2 && sideSpawns > topSpawns,
   "a camping ship also gets aliens from the sides (" + sideSpawns +
   " side / " + topSpawns + " above)");

/* the field hunts a cruising ship: the pursuit scales with the ship's
   speed — a hunter directly above a cruiser dives at it, not just sinks */
const Rl = makeRocket(W, H); Rl.y = -6000; Rl.vx = 456;
const wl = new World();
wl.ents.push({ kind: "mon", type: "hunter", big: false, x: 600, y: -6400,
               vx: 0, vy: 0, sink: 30, dvx: 0, r: 24, ph: 0, seed: 0,
               hue: 120, par: 0.8 });
let diveVy = 0;
for (let i = 0; i < 30; i++){
  Rl.x += Rl.vx * dt;
  wl.update(dt, { W, H, R: Rl, alt: 150, climbPx: 0, groundY: 1e9,
                  vx0: Rl.x - W / 2 - 80, vx1: Rl.x + W / 2 + 80,
                  vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                  spawn: false, onHurt(){}, onPoof(){} });
  const h = wl.ents.find(e => e.kind === "mon");
  if (h) diveVy = Math.max(diveVy, h.vy);
}
ok(diveVy > 250, "hunters dive at a cruising ship (vy " + diveVy.toFixed(0) + ")");

/* a hunter spawned head-on in the cruiser's path connects within ~1 s —
   the old gentle pursuit closed that run at barely a third of the rate */
const Ri = makeRocket(W, H); Ri.y = -6000; Ri.vx = 456;
const wi = new World();
wi.ents.push({ kind: "mon", type: "hunter", big: false, x: 1300, y: -6000,
               vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
               hue: 120, par: 0.8 });
let impactT = -1;
for (let i = 0; i < 60 * 2 && impactT < 0; i++){
  Ri.x += Ri.vx * dt;
  wi.update(dt, { W, H, R: Ri, alt: 150, climbPx: 0, groundY: 1e9,
                  vx0: Ri.x - W / 2 - 80, vx1: Ri.x + W / 2 + 80,
                  vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                  spawn: false, onHurt(){}, onPoof(){} });
  const m = wi.ents.find(e => e.kind === "mon");
  if (!m || Math.hypot(m.x - Ri.x, m.y - Ri.y) < 70) impactT = (i + 1) * dt;
}
ok(impactT > 0 && impactT < 1.15, "a head-on hunter connects with the cruiser in " +
   impactT.toFixed(2) + "s");

/* the pursuit scales with the ship's speed: a hunter runs at its base
   speed against a slow ship and nearly matches a fast one */
const huntAt = shipVx => {
  const R0 = makeRocket(W, H); R0.y = -6000; R0.vx = shipVx;
  const w0 = new World();
  w0.ents.push({ kind: "mon", type: "hunter", big: false, x: 900, y: -6000,
                 vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
                 hue: 120, par: 0.8 });
  let v = 0;
  for (let i = 0; i < 10; i++){
    R0.x += R0.vx * dt;
    w0.update(dt, { W, H, R: R0, alt: 150, climbPx: 0, groundY: 1e9,
                    vx0: R0.x - W / 2 - 80, vx1: R0.x + W / 2 + 80,
                    vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                    spawn: false, onHurt(){}, onPoof(){} });
    const m = w0.ents.find(e => e.kind === "mon");
    if (m) v = Math.max(v, Math.abs(m.vx));
  }
  return v;
};
const slowV = huntAt(150), fastV = huntAt(456);
ok(slowV > 150 && slowV < 220 && fastV > 300,
   "pursuit scales with the ship's speed (hunter |vx| " + slowV.toFixed(0) +
   " at 150 px/s, " + fastV.toFixed(0) + " at 456)");

/* side spawns come head-on: a rightward-flying ship only ever gets them
   from the right, a leftward one from the left, a floating one from both */
const sideCount = (shipVx, n) => {
  const w1 = new World();
  let left = 0, right = 0;
  for (let i = 0; i < n; i++){
    w1.ents.length = 0;
    w1.spawnMonster(0, 1280, -400, 400, 5, 0, shipVx);
    const e = w1.ents[0];
    if (e.x < -1) left++; else if (e.x > 1281) right++;
  }
  return { left, right };
};
/* 400 draws per ship: the floating ship's both-sides floor stays honest —
   at 80 it lands under the floor now and then */
const hiS = sideCount(400, 400), loS = sideCount(-400, 400), restS = sideCount(0, 400);
ok(hiS.left === 0 && hiS.right >= 5 && loS.right === 0 && loS.left >= 5 &&
   restS.left >= 3 && restS.right >= 3,
   "side spawns come head-on at a moving ship (" + hiS.right + "R/0L into a rightward ship, " +
   loS.left + "L/0R into a leftward one, a floating ship gets both)");

/* field pressure: calm for the first PRESSURE_T0 seconds, then a linear
   ramp that never plateaus — the field keeps heating up the longer the
   run goes on */
ok(pressureAt(0) === 0 && pressureAt(PRESSURE_T0) === 0,
   "the field starts calm (grace period)");
ok(pressureAt(PRESSURE_T0 + PRESSURE_TAU) === 1,
   "pressure reaches one unit per TAU of flight");
ok(pressureAt(600) > pressureAt(200) && pressureAt(600) > 3,
   "pressure keeps growing the longer the run (" +
   pressureAt(600).toFixed(1) + " at 10 min)");

/* the field heats up: the same hunter runs the ship's ceiling down once
   pressure is up — kiting through the field stops being free */
const huntP = (shipVx, pressure) => {
  const R0 = makeRocket(W, H); R0.y = -6000; R0.vx = shipVx;
  const w0 = new World();
  w0.ents.push({ kind: "mon", type: "hunter", big: false, x: 900, y: -6000,
                 vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
                 hue: 120, par: 0.8 });
  let v = 0;
  for (let i = 0; i < 10; i++){
    R0.x += R0.vx * dt;
    w0.update(dt, { W, H, R: R0, alt: 150, climbPx: 0, groundY: 1e9,
                    vx0: R0.x - W / 2 - 80, vx1: R0.x + W / 2 + 80,
                    vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                    spawn: false, pressure, onHurt(){}, onPoof(){} });
    const m = w0.ents.find(e => e.kind === "mon");
    if (m) v = Math.max(v, Math.abs(m.vx));
  }
  return v;
};
const coldH = huntP(420, 0), hotH = huntP(420, 2);
ok(coldH < 420 && hotH > 420,
   "pressure lifts the hunt past the ship's ceiling (hunter " + coldH.toFixed(0) +
   " → " + hotH.toFixed(0) + " px/s against a 420 px/s ship)");

/* the field thickens: at the same altitude a hot field arrives far more
   densely than a cold one */
const fieldDensity = pressure => {
  const R0 = makeRocket(W, H); R0.y = -6000;
  const w0 = new World();
  const seen = new Set();
  for (let i = 0; i < 60 * 30; i++){
    w0.update(dt, { W, H, R: R0, alt: 150, climbPx: 0, groundY: 1e9,
                    vx0: -80, vx1: W + 80, vy0: -6800, vy1: -5200,
                    spawn: true, pressure, onHurt(){}, onPoof(){} });
    for (const e of w0.ents) if (e.kind === "mon") seen.add(e);
  }
  return seen.size;
};
const coldF = fieldDensity(0), hotF = fieldDensity(3);
ok(hotF > coldF * 1.5, "a hot field arrives far denser (" + coldF +
   " → " + hotF + " aliens in 30 s)");

/* the population cap holds: a field already at the cap spawns nothing
   more, so density stays bounded however hot it runs */
const wcap = new World();
for (let i = 0; i < MON_CAP; i++)
  wcap.ents.push({ kind: "mon", type: "drift", big: false, x: 600, y: -6750 - i * 5,
                   vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
                   hue: 120, par: 0.8 });
for (let i = 0; i < 60 * 5; i++)
  wcap.update(dt, { W, H, R: Rf, alt: 150, climbPx: 0, groundY: 1e9,
                    vx0: -80, vx1: W + 80, vy0: -6800, vy1: -5200,
                    spawn: true, pressure: 3, onHurt(){}, onPoof(){} });
const nmCap = wcap.ents.filter(e => e.kind === "mon").length;
ok(nmCap === MON_CAP, "a field at the cap spawns nothing more (" +
   nmCap + " aliens)");

/* pressure widens the flanking: a ship on the move gets side spawns far
   more often once the field runs hot */
const wf2 = new World();
const flank = pressure => {
  let side = 0;
  for (let i = 0; i < 300; i++){
    wf2.ents.length = 0;
    wf2.spawnMonster(0, W, -400, 400, 5, 0, 0, pressure);
    const e = wf2.ents[0];
    if (e.x < 0 || e.x > W) side++;
  }
  return side;
};
const coldSide = flank(0), hotSide = flank(1);
ok(hotSide > coldSide + 40, "pressure widens the flanking (" + coldSide +
   " → " + hotSide + " side spawns of 300)");

/* gradual monster escalation: early space spawns mostly drifters/zigs, hot space
   ramps up hunters and bigs */
const mixAt = pressure => {
  const w = new World();
  let hunters = 0, bigs = 0;
  for (let i = 0; i < 400; i++){
    w.ents.length = 0;
    w.spawnMonster(0, W, -400, 400, 5, 0, 0, pressure);
    const e = w.ents[0];
    if (e.type === "hunter") hunters++;
    if (e.big) bigs++;
  }
  return { hunters, bigs };
};
const coldMix = mixAt(0), hotMix = mixAt(1.5);
ok(hotMix.hunters > coldMix.hunters + 50 && hotMix.bigs > coldMix.bigs + 30,
   "pressure escalates hunters and bigs (" + coldMix.hunters + "/" + coldMix.bigs +
   " → " + hotMix.hunters + "/" + hotMix.bigs + " of 400)");

/* hunter lunge: when pressure >= 0.25 at medium range, a hunter telegraphs and lunges */
const Rlu = makeRocket(W, H); Rlu.y = -6000;
const wlu = new World();
wlu.ents.push({ kind: "mon", type: "hunter", big: false, x: Rlu.x, y: -6240,
                vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
                hue: 120, par: 0.8, lunge: 0, lungeCd: 0 });
let lunged = false, lungePeakVy = 0;
for (let i = 0; i < 30; i++){
  wlu.update(dt, { W, H, R: Rlu, alt: 120, climbPx: 0, groundY: 1e9,
                   vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                   pressure: 0.5, onHurt(){}, onPoof(){}, onLunge(){ lunged = true; } });
  const h = wlu.ents.find(e => e.kind === "mon");
  if (h) lungePeakVy = Math.max(lungePeakVy, h.vy);
}
ok(lunged && lungePeakVy > 170, "hunters telegraph and lunge when pressure warms up (peak vy " +
   Math.round(lungePeakVy) + ")");

/* energy orbs: spawn in stratosphere & space, rescale with view, collect via onOrb */
const worb = new World();
const Rorb = makeRocket(W, H); Rorb.y = -2400;
for (let i = 0; i < 60 * 6; i++)
  worb.update(dt, { W, H, R: Rorb, alt: ORB_LOW_ALT + 10, climbPx: 200, groundY: 1e9,
                    vx0: 0, vx1: W, vy0: -2800, vy1: -2000, spawn: true,
                    onHurt(){}, onPoof(){} });
const nOrbs = worb.ents.filter(e => e.kind === "orb").length;
ok(nOrbs >= 1 && nOrbs <= ORB_CAP, "energy orbs spawn in stratosphere within cap (" + nOrbs + ")");
const orb0 = worb.ents.find(e => e.kind === "orb");
const rOrb0 = orb0.r;
worb.rescale(1, VIEW_MIN);
ok(Math.abs(orb0.r - rOrb0 * VIEW_MIN) < 1e-9, "energy orbs rescale with the view");
let orbHit = 0;
orb0.x = Rorb.x; orb0.y = Rorb.y;
worb.update(dt, { W, H, R: Rorb, alt: 40, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -2800, vy1: -2000, spawn: false,
                  onHurt(){}, onPoof(){}, onOrb(){ orbHit++; } });
ok(orbHit === 1 && !worb.ents.includes(orb0), "collecting an orb removes it and fires onOrb");

/* near-miss graze: passing close to a monster without colliding triggers onGraze once */
const Rgraze = makeRocket(W, H); Rgraze.y = -6000;
const wgr = new World();
wgr.ents.push({ kind: "mon", type: "drift", big: false, x: Rgraze.x + 55, y: Rgraze.y,
                vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
                hue: 120, par: 0.8 });
let grazes = 0, grazeHurt = 0;
wgr.update(dt, { W, H, R: Rgraze, alt: 120, climbPx: 0, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onHurt(){ grazeHurt++; }, onPoof(){}, onGraze(){ grazes++; } });
const gm = wgr.ents[0];
gm.x = Rgraze.x + 120;
wgr.update(dt, { W, H, R: Rgraze, alt: 120, climbPx: 0, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onHurt(){ grazeHurt++; }, onPoof(){}, onGraze(){ grazes++; } });
ok(grazes === 1 && grazeHurt === 0, "near-miss graze triggers once without colliding");

/* the monster voice: a moving monster chatters in time with its movement —
   pulses fire while it runs, and no monster ever chatters silently */
const Rv = makeRocket(W, H); Rv.y = -6000;
const wv = new World();
wv.ents.push({ kind: "mon", type: "hunter", big: false, x: 900, y: -6400,
               vx: 0, vy: 0, sink: 30, dvx: 0, r: 24, ph: 0, seed: 0,
               hue: 120, par: 0.8 });
let pulses = 0;
for (let i = 0; i < 60 * 2; i++){
  wv.update(dt, { W, H, R: Rv, alt: 150, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                  spawn: false, onHurt(){}, onPoof(){}, onMon(){ pulses++; } });
}
ok(pulses >= 2 && pulses <= 16, "a moving monster chatters with its movement (" +
   pulses + " pulses in 2 s)");

/* birds and monsters the ship touches die on impact: gone from the field,
   one death event each, and the hurt still lands */
const Rx = makeRocket(W, H); Rx.y = 300;
const wd = new World();
const died = [], hurtK = [];
wd.ents.push({ kind: "bird", x: Rx.x + 10, y: Rx.y, vx: 0, vy: 0, r: 15,
                bvx: 0, bvy: 0, flap: 0, ph: 0, par: 0.9 });
wd.ents.push({ kind: "mon", type: "hunter", big: false, x: Rx.x - 10, y: Rx.y,
               vx: 0, vy: 20, sink: 20, dvx: 40, r: 24, ph: 0, seed: 0,
               hue: 120, par: 0.8 });
wd.update(dt, { W, H, R: Rx, alt: 3, climbPx: 0, groundY: 1e9,
                vx0: 0, vx1: W, vy0: 0, vy1: H,
                spawn: false, onHurt: k => hurtK.push(k), onPoof(){},
                onDie: e => died.push(e.kind) });
ok(wd.ents.length === 0, "struck birds and monsters leave the field");
ok(died.length === 2 && died.includes("bird") && died.includes("mon"),
   "each struck creature reports its death (" + died.join(", ") + ")");
ok(hurtK.length === 2 && hurtK.includes("bird") && hurtK.includes("mon"),
   "the impact still hurts the ship (" + hurtK.join(", ") + ")");

/* collisions read the whole silhouette: the nose tip and both fins are
   ship too — a touch there counts even though a centre circle misses it */
const Rs = makeRocket(W, H);
const ws = new World();
let hits = 0;
for (const [dx, dy] of [[0, -58], [0, -46], [34, 42], [-34, 42]])
  ws.ents.push({ kind: "bird", x: Rs.x + dx, y: Rs.y + dy, vx: 0, vy: 0, r: 15,
                 bvx: 0, bvy: 0, flap: 0, ph: 0, par: 0.9 });
ws.update(dt, { W, H, R: Rs, alt: 3, climbPx: 0, groundY: 1e9,
                vx0: 0, vx1: W, vy0: Rs.y - H, vy1: Rs.y + H, spawn: false,
                onHurt: () => hits++, onPoof(){}, onDie(){} });
ok(hits === 4, "nose tip, cone and both fins register as ship touches (" +
   hits + "/4)");

/* view scale: views whose short side reaches 780 px fly at full size;
   smaller ones shrink the ship and the sky entities so a phone screen
   stays readable */
ok(viewScale(1280, 800) === 1 && viewScale(1280, 720) < 1 &&
   viewScale(390, 844) >= VIEW_MIN && viewScale(390, 844) < 0.7,
   "viewScale keeps desktop views full-size and shrinks phone views (" +
   viewScale(390, 844).toFixed(2) + ")");
/* the collision silhouette scales with the view: the shrunken fin tip is a
   touch on a small ship and air at full size */
const Rh = makeRocket(W, H);
const finTip = { x: Rh.x + 34 * VIEW_MIN, y: Rh.y + 42 * VIEW_MIN, r: 0 };
ok(shipHits(finTip, Rh, VIEW_MIN) && !shipHits(finTip, Rh, 1),
   "shipHits scales the silhouette with the view");
/* entity sizes follow the view: seeded clouds and spawned aliens stay inside
   the shrunken ranges on a phone view */
const wsc = new World();
wsc.seedClouds(6, 0, 390, 0, 844, padGroundY(844, VIEW_MIN) - SKY_CLEAR, VIEW_MIN);
ok(wsc.ents.length === 6 &&
   wsc.ents.every(e => e.kind === "cloud" &&
     e.r <= 60 * VIEW_MIN + 1e-9 && e.r >= 38 * VIEW_MIN - 1e-9 &&
     e.puffs.every(p => p.r <= 34 * VIEW_MIN + 1e-9)),
   "seedClouds scales the puff cluster with the view");
const wsm = new World();
for (let i = 0; i < 40; i++) wsm.spawnMonster(0, 390, 0, 844, 0, 0, 0, 0, VIEW_MIN);
ok(wsm.ents.length === 40 &&
   wsm.ents.every(e => e.r === (e.big ? 40 : 24) * VIEW_MIN &&
     Math.abs(e.sink) <= 55 * VIEW_MIN + 1e-9 &&
     Math.abs(e.dvx) <= 75 * VIEW_MIN + 1e-9),
   "alien radii and sink/drift speeds scale with the view");
/* a mid-flight rotation moves the whole field to the new view scale in one
   step: everything already in the sky follows, so no scale mix survives */
const wr = new World();
wr.seedClouds(2, 0, 1280, 0, 800, 800 - 120 - SKY_CLEAR, 1);
const oldPuffs = wr.ents.filter(e => e.kind === "cloud").map(e => e.puffs.map(p => ({ dx: p.dx, dy: p.dy, r: p.r })));
wr.spawnBird(0, 1280, 0, 800, 0, true, false, 800 - 120 - SKY_CLEAR, 1);
wr.spawnMonster(0, 1280, 0, 800, 0, 0, 0, 0, 1);
wr.spawnBolt(640, 0, 1);
wr.rescale(1, VIEW_MIN);
const wCloud = wr.ents.filter(e => e.kind === "cloud");
const wBird = wr.ents.find(e => e.kind === "bird");
const wMon = wr.ents.find(e => e.kind === "mon");
const wBolt = wr.ents.find(e => e.kind === "bolt");
ok(wCloud.length === 2 &&
   wCloud.every((e, ci) => e.r <= 60 * VIEW_MIN + 1e-9 &&
     e.puffs.every((p, pi) => Math.abs(p.r - oldPuffs[ci][pi].r * VIEW_MIN) < 1e-9 &&
       Math.abs(p.dx - oldPuffs[ci][pi].dx * VIEW_MIN) < 1e-9 &&
       Math.abs(p.dy - oldPuffs[ci][pi].dy * VIEW_MIN) < 1e-9)) &&
   wBird.r === 15 * VIEW_MIN && wBird.sz === VIEW_MIN &&
   wMon.r === (wMon.big ? 40 : 24) * VIEW_MIN &&
   Math.abs(wMon.sink) <= 55 * VIEW_MIN + 1e-9 &&
   Math.abs(wMon.dvx) <= 75 * VIEW_MIN + 1e-9 &&
   wBolt.r === 12 * VIEW_MIN && wBolt.w === 30 * VIEW_MIN,
   "rescale moves the whole field (including cloud puff offsets) to the new view scale");

/* warned lightning bolts stay pinned at the view top while climbing, then fall */
const wb = new World();
const Rwb = makeRocket(W, H); Rwb.y = -6000;
wb.spawnBolt(Rwb.x + 200, -6400, 1);
for (let i = 0; i < 15; i++)
  wb.update(dt, { W, H, R: Rwb, alt: 110, climbPx: 400, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false, onHurt(){}, onPoof(){} });
const boltWarn = wb.ents.find(e => e.kind === "bolt");
ok(boltWarn && boltWarn.warn > 0 && boltWarn.y === -6440,
   "warned bolt stays pinned at view top while climbing (" + (boltWarn && boltWarn.y) + ")");
for (let i = 0; i < 45; i++)
  wb.update(dt, { W, H, R: Rwb, alt: 110, climbPx: 400, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false, onHurt(){}, onPoof(){} });
const boltFall = wb.ents.find(e => e.kind === "bolt");
ok(boltFall && boltFall.warn <= 0 && boltFall.y > -6400,
   "bolt falls once warning expires (" + (boltFall && Math.round(boltFall.y)) + ")");
let boltStruck = 0;
const wbs = new World();
const Rwbs = makeRocket(W, H); Rwbs.y = -6000;
wbs.spawnBolt(Rwbs.x + 200, -6400, 1);
for (let i = 0; i < 60; i++)
  wbs.update(dt, { W, H, R: Rwbs, alt: 110, climbPx: 0, groundY: 1e9,
                   vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                   onBoltStrike: () => boltStruck++, onHurt(){}, onPoof(){} });
ok(boltStruck === 1, "onBoltStrike fires once when bolt warn expires (" + boltStruck + ")");

/* orb magnet pulls nearby orbs toward the ship only while boosting */
const wmag = new World();
const Rmag = makeRocket(W, H); Rmag.y = 400; Rmag.x = 640;
wmag.ents.push({ kind: "orb", sub: "score", x: Rmag.x + ORB_MAGNET_R * 0.6, y: Rmag.y,
                 vx: 0, vy: 40, r: 18, ph: 0, par: 0.75 });
wmag.update(dt, { W, H, R: Rmag, alt: 110, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: false, boost: false,
                  onHurt(){}, onPoof(){} });
const orbNoBoost = wmag.ents[0];
const vxCold = orbNoBoost.vx, pulledCold = !!orbNoBoost.pulled;
wmag.update(dt, { W, H, R: Rmag, alt: 110, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: false, boost: true,
                  onHurt(){}, onPoof(){} });
ok(!pulledCold && vxCold === 0 && orbNoBoost.pulled && orbNoBoost.vx < 0 && ORB_MAGNET_ACC > 0,
   "orb magnet stays dormant when not boosting and pulls orb inward when boosting");

/* Golden Comet & Meteor Shower space events + rescale */
const wev = new World();
const Rev = makeRocket(W, H); Rev.y = -6000;
wev.spawnComet(0, W, -6400, -5600, 1);
const cometEnt = wev.ents.find(e => e.kind === "comet");
ok(!!cometEnt && cometEnt.r === 22, "Golden Comet spawns in deep space");
cometEnt.x = Rev.x; cometEnt.y = Rev.y;
let gotComet = 0;
wev.update(dt, { W, H, R: Rev, alt: 115, climbPx: 0, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onComet: () => gotComet++, onHurt(){}, onPoof(){} });
ok(gotComet === 1, "Golden Comet triggers onComet on touch");

wev.spawnMeteorShower(0, W, -6400, 1);
const meteors = wev.ents.filter(e => e.kind === "meteor");
ok(meteors.length >= 3 && meteors.every(m => m.warn > 0),
   "Meteor Shower spawns 3-4 warned hazard meteors (" + meteors.length + ")");
wev.update(dt, { W, H, R: Rev, alt: 115, climbPx: 0, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onHurt(){}, onPoof(){} });
ok(meteors.every(m => m.y === -6430), "warned meteors stay pinned at view top while warning");
for (let i = 0; i < 95; i++)
  wev.update(dt, { W, H, R: Rev, alt: 115, climbPx: 0, groundY: 1e9,
                   vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                   onHurt(){}, onPoof(){}, onDie(){} });
ok(meteors.some(m => m.warn <= 0 && m.y > -6400),
   "meteors fall once warning expires");
wev.spawnComet(0, W, -6400, -5600, 1);
wev.spawnMeteorShower(0, W, -6400, 1);
wev.rescale(1, VIEW_MIN);
ok(wev.ents.filter(e => e.kind === "comet" || e.kind === "meteor").every(e => Math.abs(e.r - (e.kind === "comet" ? 22 : 20) * VIEW_MIN) < 1e-9),
   "rescale updates Golden Comet and Meteor Shower radii");

/* bird flocks carry tint variant (0..2) */
const wbv = new World();
wbv.spawnBird(0, W, 0, H, 0, true, false, H, 1, 2);
ok(wbv.ents[0].variant === 2, "spawnBird stores flock tint variant");

/* weather balloons, omnidirectional UFOs, orbital belt (satellites & debris), +1 heart orb */
const wsky = new World();
const Rsky = makeRocket(W, H); Rsky.y = 300;
wsky.tBalloon = 0; wsky.tUfo = 0; wsky.tSat = 0; wsky.tDebris = 0;
wsky.update(dt, { W, H, R: Rsky, alt: BALLOON_MIN_ALT + 4, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
wsky.update(dt, { W, H, R: Rsky, alt: UFO_MIN_ALT + 10, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
wsky.update(dt, { W, H, R: Rsky, alt: GOD_ALT + 5, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: true, debrisPhase: true, onHurt(){}, onPoof(){} });
const kinds = new Set(wsky.ents.map(e => e.kind));
ok(kinds.has("balloon") && kinds.has("ufo") && kinds.has("satellite") && kinds.has("debris") && !kinds.has("mon"),
   "altitude & debrisPhase spawn balloons, UFOs, satellites, and space debris while holding monsters");
const wUfoBot = new World();
for (let i = 0; i < 80; i++) wUfoBot.spawnUfo(0, W, 0, H, 80, 1);
ok(wUfoBot.ents.some(e => e.y > H && e.vy < 0) && MAX_HEARTS === 4,
   "high-altitude UFOs can enter from the bottom edge toward the screen");
const bal = wsky.ents.find(e => e.kind === "balloon");
const ufo = wsky.ents.find(e => e.kind === "ufo");
const sat = wsky.ents.find(e => e.kind === "satellite");
const deb = wsky.ents.find(e => e.kind === "debris");
bal.x = Rsky.x; bal.y = Rsky.y;
ufo.x = Rsky.x; ufo.y = Rsky.y;
sat.x = Rsky.x; sat.y = Rsky.y;
deb.x = Rsky.x; deb.y = Rsky.y;
const funs = [], hurtKinds = [];
wsky.update(dt, { W, H, R: Rsky, alt: 105, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: 0, vy1: H, spawn: false, debrisPhase: true,
                  onFun: k => funs.push(k),
                  onHurt: k => hurtKinds.push(k),
                  onPoof(){}, onDie(){} });
ok(funs.includes("balloon") && hurtKinds.includes("ufo") && hurtKinds.includes("satellite") &&
   hurtKinds.includes("debris") && hurtKinds.length === 3,
   "balloon rewards harmless pop while UFO, satellite, and debris count as hazards");
const wskyR = new World();
wskyR.spawnBalloon(0, W, 0, H, 1);
wskyR.spawnUfo(0, W, 0, H, 60, 1);
wskyR.spawnSatellite(0, W, 0, H, 1);
wskyR.spawnDebris(0, W, 0, H, 1);
wskyR.rescale(1, VIEW_MIN);
ok(wskyR.ents.every(e => Math.abs(e.r - (e.kind === "satellite" ? 25 : e.kind === "ufo" ? 24 : e.kind === "balloon" ? 22 : 18) * VIEW_MIN) < 1e-9),
   "rescale updates radii for balloon, UFO, satellite, and debris");

/* the sky's interactions scale with the view too: a phone's smaller sky
   shoves the ship and veers the birds proportionally less — fresh worlds
   per case, a cloud poofs after its first shove */
const cloudShove = (w, h) => {
  const Rc = makeRocket(w, h); Rc.y = 300;
  const wc = new World();
  wc.ents.push({ kind: "cloud", x: Rc.x - 50, y: Rc.y, vx: 0, vy: 0, r: 60,
                 puffs: [], ph: 0, par: 0.4 });
  wc.update(dt, { W: w, H: h, R: Rc, alt: 2, climbPx: 0, groundY: h,
                  vx0: 0, vx1: w, vy0: 0, vy1: h, spawn: false,
                  onHurt(){}, onPoof(){} });
  return Rc.vx;
};
const shoveBig = cloudShove(W, H), shoveSmall = cloudShove(390, 844);
ok(shoveSmall > 0 && shoveSmall < shoveBig &&
   Math.abs(shoveSmall - shoveBig * viewScale(390, 844)) < shoveBig * 0.02,
   "the cloud shove scales with the view (" + shoveBig.toFixed(0) +
   " px/s full, " + shoveSmall.toFixed(0) + " px/s phone)");
const birdVeer = (w, h) => {
  const Rb = makeRocket(w, h); Rb.y = 300;
  const wb = new World();
  wb.ents.push({ kind: "bird", x: Rb.x - 60, y: Rb.y, vx: 0, vy: 0, r: 15,
                 bvx: 0, bvy: 0, flap: 0, ph: 0, par: 0.55 });
  wb.update(dt, { W: w, H: h, R: Rb, alt: 2, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: w, vy0: 0, vy1: h, spawn: false,
                  onHurt(){}, onPoof(){}, onDie(){} });
  return Math.abs(wb.ents.find(e => e.kind === "bird").bvx);
};
const veerBig = birdVeer(W, H), veerSmall = birdVeer(390, 844);
ok(veerSmall > 0 && veerSmall < veerBig &&
   Math.abs(veerSmall - veerBig * viewScale(390, 844)) < veerBig * 0.02,
   "the bird evade veer scales with the view (" + veerBig.toFixed(2) +
   " px/s full, " + veerSmall.toFixed(2) + " px/s phone)");

/* boost lifts the ceiling: a boosted climb out-runs the plain cap */
const Rb = makeRocket(W, H), Rn = makeRocket(W, H);
for (let i = 0; i < 60 * 3; i++){
  stepRocket(Rb, { burn: true, reverse: false, left: false, right: false, boost: true }, 120, dt);
  stepRocket(Rn, { burn: true, reverse: false, left: false, right: false, boost: false }, 120, dt);
}
ok(Math.abs(Rb.vy) > Math.abs(Rn.vy) + 80 && Math.abs(Rb.vy) > 500,
   "boost lifts the speed ceiling in vacuum (" + Math.round(Math.abs(Rb.vy)) +
   " vs " + Math.round(Math.abs(Rn.vy)) + " px/s)");

/* engine spool: thrust eases up while firing and spins down when cut —
   and the ignition-ready spool still beats gravity on the pad (TWR > 1) */
const Rp = makeRocket(W, H);
for (let i = 0; i < 30; i++)
  stepRocket(Rp, { burn: true, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Rp.m > 0.88 && Rp.m < 0.97, "the spool ramps up while burning (m=" + Rp.m.toFixed(2) + " after 0.5 s)");
for (let i = 0; i < 60; i++)
  stepRocket(Rp, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Rp.m < 0.05, "the spool spins down when cut (m=" + Rp.m.toFixed(3) + " after 1 s)");
ok(constsAt(0).ACC * SPOOL_START > constsAt(0).G * 1.02,
   "spooled thrust still lifts off the pad (TWR > 1 from the ready spool)");

/* G telemetry — the proper acceleration (every force but gravity), regime
   by regime. Static hold first: a labelled regime flight never quite enters */
const Rg1 = makeRocket(W, H);
Rg1.m = 1;
stepRocket(Rg1, { burn: true, reverse: false, left: false, right: false, boost: false }, 0, dt);
ok(Math.abs(Rg1.g - 3.42) < 0.05, "static hold reads 3.4 g (" + Rg1.g.toFixed(2) + ")");
/* flight regime: the liftoff peak, the mid-ascent dip (thinning thrust meets
   still-thick air — drag eats the reading), space burn, coast, freefall */
const Rg2 = makeRocket(W, H);
let altG = 0, tG = 0, peakG = 0, dipG = Infinity, padG = true;
const inG = { burn: true, reverse: false, left: false, right: false, boost: false };
while (altG < 130 && tG < 60){
  tG += dt;
  if (padG){
    const CG = constsAt(altG);
    if (CG.ACC * Rg2.m > CG.G * 1.02) padG = false;
    else continue;
  }
  stepRocket(Rg2, inG, altG, dt);
  altG += (-Rg2.vy) * dt / KM_PX;
  peakG = Math.max(peakG, Rg2.g);
  if (altG > 8 && altG < 15) dipG = Math.min(dipG, Rg2.g);
}
ok(peakG > 1.5 && peakG < 2.5, "the flight peak stays launch-like (" + peakG.toFixed(2) + " g)");
ok(dipG > 0.3 && dipG < 1.0, "mid-ascent the G dips under 1 while burning (" +
   dipG.toFixed(2) + " g at 8–15 km)");
const Rg3 = makeRocket(W, H);
Rg3.m = 1;
stepRocket(Rg3, { burn: true, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Rg3.g > 1.0 && Rg3.g < 1.2, "space burn reads ~1.1 g (" + Rg3.g.toFixed(2) + ")");
stepRocket(Rg3, { burn: true, reverse: false, left: false, right: false, boost: true }, 120, dt);
ok(Rg3.g > 1.8 && Rg3.g < 2.0, "space boost reads ~1.9 g (" + Rg3.g.toFixed(2) + ")");
const Rg4 = makeRocket(W, H);
Rg4.m = 1; Rg4.vx = 200; Rg4.vy = -300;
stepRocket(Rg4, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt);
ok(Rg4.g < 0.01, "vacuum coast reads 0 g — weightless (" + Rg4.g.toFixed(3) + ")");
const Rg5 = makeRocket(W, H);
for (let i = 0; i < 60 * 10; i++)
  stepRocket(Rg5, { burn: false, reverse: false, left: false, right: false, boost: false }, 0, dt);
ok(Rg5.g > 0.9 && Rg5.g < 1.1, "freefall at the ground reads ~1 g — the skydiver's feeling (" +
   Rg5.g.toFixed(2) + " g at " + Math.round(Rg5.vy) + " px/s)");
/* the same terminal fall aloft reads the air, not ground g: at 12 km the
   drag hold balances only the weight left there, so the meter says 0.48 */
const Rg6 = makeRocket(W, H);
for (let i = 0; i < 60 * 10; i++)
  stepRocket(Rg6, { burn: false, reverse: false, left: false, right: false, boost: false }, 12, dt);
ok(Math.abs(Rg6.g - 0.48) < 0.02, "freefall terminal aloft reads the air, not ground g (" +
   Rg6.g.toFixed(2) + " g at 12 km)");

/* a dive from 90 km is a long, slow re-entry: the terminal speed is
   density-independent (~190 px/s) but the approach takes ~80 s, not ~30 */
const Rdive = makeRocket(W, H);
let altD = 90, tD = 0;
while (altD > 0 && tD < 150){
  tD += dt;
  stepRocket(Rdive, { burn: false, reverse: false, left: false, right: false, boost: false }, altD, dt);
  altD += (-Rdive.vy) * dt / KM_PX;
}
ok(Math.abs(Rdive.vy - 187) < 8 && tD > 55 && tD < 110,
   "the 90 km dive re-enters slowly at terminal (" + Math.round(Rdive.vy) +
   " px/s after " + tD.toFixed(0) + " s)");

/* camera framing: the dead zone sits below the middle of the view — much
   lower on phone-class views — and the pad framing rests the docked rocket
   exactly on the zone's bottom edge at any viewport */
const zd = camZone(1280, 800), zp = camZone(390, 844), zl = camZone(844, 390);
ok(zd.y0 > 0.3 && zd.y1 > 0.66 && zp.y0 > zd.y0 + 0.05 && zp.y1 > zd.y1 + 0.05,
   "the dead zone sits below the old centre band, and much lower on phones");
ok(zl.y0 === zp.y0 && zl.y1 === zp.y1, "landscape phones share the phone band");
ok(Math.abs((zd.y1 - zd.y0) - (zp.y1 - zp.y0)) < 1e-12 && zd.x0 === zp.x0 && zd.x1 === zp.x1,
   "the band keeps its height and the lateral band is shared");
ok(CAM_LAG > 0 && CAM_LAG < 120, "the climb lag cap is a small positive budget (" +
   CAM_LAG + " px)");
let padOk = true;
for (const [w, h] of [[1280, 800], [390, 844], [844, 390], [640, 480]]){
  const z = camZone(w, h);
  if (Math.abs(((h - 196) - padCamY(w, h)) - h * z.y1) > 1e-9) padOk = false;
}
ok(padOk, "the pad framing rests the docked rocket on the zone's bottom edge");

/* battleship combat: one shared power pool for guns and shields */
const c0 = makeCombat();
ok(!c0.battleship && c0.power === 0 && stepCombat(c0, dt, true, true) === 0,
   "a plain rocket has no combat systems — fire does nothing");
upgradeShip(c0);
ok(c0.battleship && c0.power === POWER_MAX && c0.shieldLvl === SHIELD_LEVELS,
   "the upgrade token fills the pool and raises all shield levels");
const cDrain = makeCombat(); upgradeShip(cDrain);
for (let i = 0; i < 60; i++) stepCombat(cDrain, dt, false, true);
ok(Math.abs(cDrain.power - (POWER_MAX - SHIELD_DRAIN * SHIELD_LEVELS)) < 0.05,
   "active shields drain the pool per level (" + cDrain.power.toFixed(1) + " after 1 s)");
const cPad = makeCombat(); upgradeShip(cPad);
for (let i = 0; i < 60; i++) stepCombat(cPad, dt, true, false);
ok(cPad.power === POWER_MAX && cPad.shieldLvl === SHIELD_LEVELS,
   "docked on the pad the systems idle — no drain, no gunfire");
const cFire = makeCombat(); upgradeShip(cFire);
ok((stepCombat(cFire, dt, true, true) & 1) === 1 &&
   Math.abs(cFire.power - (POWER_MAX - LASER_COST - SHIELD_DRAIN * SHIELD_LEVELS * dt)) < 1e-9,
   "holding fire pays the shot cost immediately");
let held = 0;
for (let i = 0; i < 5; i++) held += stepCombat(cFire, dt, true, true) & 1;
ok(held === 0, "the cooldown gates held fire");
let after = 0;
for (let i = 0; i < 10; i++) after += stepCombat(cFire, dt, true, true) & 1;
ok(after === 1, "fire answers again once the cooldown expires");
const cDry = makeCombat(); upgradeShip(cDry);
cDry.power = 0.01; cDry.shieldLvl = 1;
ok((stepCombat(cDry, dt, false, true) & 2) === 2 && cDry.power === 0 && cDry.shieldLvl === 0,
   "the last sliver of power collapses the shields");
ok(stepCombat(cDry, dt, true, true) === 0, "an empty pool fires nothing");
const cLast = makeCombat(); upgradeShip(cLast);
cLast.power = LASER_COST; cLast.shieldLvl = 0;
ok(stepCombat(cLast, dt, true, true) === 3 && cLast.power === 0,
   "a shot that exactly empties the pool reports fire and collapse together");
const cGuns = makeCombat(); upgradeShip(cGuns);
cGuns.shieldLvl = 0;
ok((stepCombat(cGuns, dt, true, true) & 1) === 1,
   "guns still fire with the shields down while power remains");
const cHit = makeCombat(); upgradeShip(cHit);
ok(absorbHit(cHit) && cHit.shieldLvl === SHIELD_LEVELS - 1 &&
   cHit.power === POWER_MAX - SHIELD_HIT_COST,
   "an absorbed hit costs one level and a chunk of power");
while (cHit.shieldLvl > 0) absorbHit(cHit);
ok(!absorbHit(cHit), "no levels left — the hit goes through to the hull");
const cSliver = makeCombat(); upgradeShip(cSliver);
cSliver.power = 5;
ok(absorbHit(cSliver) && cSliver.power === 0 && cSliver.shieldLvl === 0,
   "absorbing on the last sliver collapses whatever levels remain");
const cRef = makeCombat(); upgradeShip(cRef);
cRef.power = 0; cRef.shieldLvl = 0;
refillPower(cRef);
ok(cRef.power === POWER_REFILL && cRef.shieldLvl === 1,
   "a power drop refills the pool and raises one level");
refillPower(cRef); refillPower(cRef); refillPower(cRef);
ok(cRef.power === POWER_MAX && cRef.shieldLvl === SHIELD_LEVELS,
   "refills cap at the pool maximum and full shields");

/* laser bolts: straight flight along the nose direction, monsters only */
const wbz = new World();
const Rbz = makeRocket(W, H); Rbz.y = -6000;
wbz.spawnLaser(640, -6100, 0, 1);
const lz = wbz.ents[0];
ok(Math.abs(lz.vx) < 1e-9 && Math.abs(lz.vy + LASER_SPEED) < 1e-9,
   "a nose-up laser flies straight up at laser speed");
wbz.update(dt, { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                onHurt(){}, onPoof(){} });
ok(Math.abs(lz.y - (-6100 - LASER_SPEED * dt)) < 1e-9, "the bolt advances one speed-step");
/* the bolt flies the nose line exactly: it rides no world stream and
   inherits no ship speed — a fast climb or fall never bends the shot */
const wln = new World();
const Rln = makeRocket(W, H); Rln.y = -6000; Rln.vy = -500;   // fast climb
wln.spawnLaser(640, -6050, 0.5, 1);
const ln = wln.ents[0];
const expX = ln.x + ln.vx * dt, expY = ln.y + ln.vy * dt;
wln.update(dt, { W, H, R: Rln, alt: 50, climbPx: 500, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onHurt(){}, onPoof(){} });
ok(Math.abs(ln.x - expX) < 1e-9 && Math.abs(ln.y - expY) < 1e-9,
   "the bolt flies the nose line exactly — the climb stream never bends it");
wbz.spawnLaser(640, -6100, Math.PI / 2, 1);
const lzSide = wbz.ents.find(e => e.kind === "laser" && e !== lz);
ok(Math.abs(lzSide.vx - LASER_SPEED) < 1e-9 && Math.abs(lzSide.vy) < 1e-9,
   "a rotated ship fires along its own attitude");
const wlLife = new World();
wlLife.spawnLaser(640, -6000, 0, 1);
for (let i = 0; i < Math.ceil(LASER_LIFE / dt) + 2; i++)
  wlLife.update(dt, { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                      vx0: 0, vx1: W, vy0: -6800, vy1: -5200, spawn: false,
                      onHurt(){}, onPoof(){} });
ok(wlLife.ents.length === 0, "a bolt fizzes out when its life expires");

/* a laser kill: the monster dies and pays out, the ship is never hurt */
const wk = new World();
wk.ents.push({ kind: "mon", type: "drift", big: false, x: 640, y: -6150,
               vx: 0, vy: 0, sink: 0, dvx: 0, r: 24, ph: 0, seed: 0,
               hue: 120, par: 0.8, hp: 1, hitT: 0 });
wk.spawnLaser(640, -6050, 0, 1);
const killDied = [], killHits = [];
let killHurt = 0;
for (let i = 0; i < 30 && wk.ents.some(e => e.kind === "mon"); i++)
  wk.update(dt, { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                  onHurt(){ killHurt++; }, onPoof(){},
                  onDie: e => killDied.push(e.kind),
                  onLaserHit: (m, killed) => killHits.push(killed) });
ok(killDied.length === 1 && killDied[0] === "mon" && killHits.length === 1 &&
   killHits[0] === true && killHurt === 0 && wk.ents.length === 0,
   "a laser kill reports the death and the payout, never a hurt");

/* big monsters soak two shots: the first flashes, the second kills */
const wbig = new World();
wbig.ents.push({ kind: "mon", type: "drift", big: true, x: 640, y: -6200,
                 vx: 0, vy: 0, sink: 0, dvx: 0, r: 40, ph: 0, seed: 0,
                 hue: 120, par: 0.8, hp: 2, hitT: 0 });
const bigHits = [];
const bigEnv = { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                 vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                 onHurt(){}, onPoof(){}, onDie(){},
                 onLaserHit: (m, killed) => bigHits.push(killed) };
wbig.spawnLaser(640, -6050, 0, 1);
for (let i = 0; i < 30 && bigHits.length < 1; i++) wbig.update(dt, bigEnv);
const bigMon = wbig.ents.find(e => e.kind === "mon");
ok(bigHits.length === 1 && bigHits[0] === false && bigMon && bigMon.hp === 1 &&
   bigMon.hitT > 0 && !bigMon.dead,
   "the first bolt only flashes a big monster");
wbig.spawnLaser(640, -6050, 0, 1);
for (let i = 0; i < 30 && bigHits.length < 2; i++) wbig.update(dt, bigEnv);
ok(bigHits.length === 2 && bigHits[1] === true && !wbig.ents.some(e => e.kind === "mon"),
   "the second bolt finishes it");

/* lasers pass through the ship and its pickups untouched */
const wp = new World();
wp.ents.push({ kind: "orb", sub: "score", x: 640, y: -6200,
               vx: 0, vy: 0, r: 18, ph: 0, par: 0.75 });
wp.spawnLaser(640, -6100, Math.PI, 1);
let passHurt = 0, passOrb = 0;
for (let i = 0; i < 30; i++)
  wp.update(dt, { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                  vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: false,
                  onHurt(){ passHurt++; }, onPoof(){}, onOrb(){ passOrb++; } });
ok(passHurt === 0 && passOrb === 0 && wp.ents.some(e => e.kind === "orb"),
   "a bolt crossing the ship and an orb hurts and collects nothing");

/* laser sizes and speeds rescale with the view */
const wlr = new World();
wlr.spawnLaser(640, -6000, 0.4, 1);
const lr0 = wlr.ents[0];
const lrVx = lr0.vx, lrVy = lr0.vy, lrR = lr0.r;
wlr.rescale(1, VIEW_MIN);
ok(Math.abs(lr0.r - lrR * VIEW_MIN) < 1e-9 &&
   Math.abs(lr0.vx - lrVx * VIEW_MIN) < 1e-9 &&
   Math.abs(lr0.vy - lrVy * VIEW_MIN) < 1e-9,
   "laser bolts rescale with the view");

/* spawned monsters carry their hit points: big ones two, the rest one */
const whp = new World();
for (let i = 0; i < 40; i++) whp.spawnMonster(0, W, 0, H, 0, 0, 0, 0, 1);
ok(whp.ents.every(e => e.hp === (e.big ? 2 : 1)), "monsters spawn with their hit points");

/* the upgrade token: one at a time once earned, gone once taken */
const wu = new World();
const upEnv = { W, H, R: Rbz, alt: 50, climbPx: 0, groundY: 1e9,
                vx0: 0, vx1: W, vy0: -6400, vy1: -5600, spawn: true,
                upgradeReady: true, battleship: false,
                onHurt(){}, onPoof(){} };
wu.update(dt, upEnv);
const tokens = () => wu.ents.filter(e => e.kind === "orb" && e.sub === "upgrade");
ok(tokens().length === 1 && tokens()[0].r === 26, "the earned upgrade token arrives on screen");
for (let i = 0; i < 60 * 5; i++) wu.update(dt, upEnv);
ok(tokens().length === 1, "no second token while one is in flight");
const tok = tokens()[0];
tok.x = Rbz.x; tok.y = Rbz.y;
let upOrb = null;
wu.update(dt, { ...upEnv, onOrb: e => { upOrb = e; } });
ok(upOrb && upOrb.sub === "upgrade" && tokens().length === 0,
   "flying into the token collects it");
wu.update(dt, { ...upEnv, battleship: true });
ok(tokens().length === 0, "an upgraded ship gets no more tokens");
const wuCold = new World();
for (let i = 0; i < 60; i++)
  wuCold.update(dt, { ...upEnv, upgradeReady: false });
ok(!wuCold.ents.some(e => e.kind === "orb" && e.sub === "upgrade"),
   "no token before it is earned");
/* the token waits on screen: a fast climb never scrolls it away */
const wuStay = new World();
wuStay.update(dt, upEnv);
const stayTok = wuStay.ents.find(e => e.kind === "orb" && e.sub === "upgrade");
for (let i = 0; i < 60 * 4; i++)
  wuStay.update(dt, { ...upEnv, climbPx: 600 });
ok(stayTok && wuStay.ents.includes(stayTok) &&
   stayTok.y >= -6400 + 80 - 1 && stayTok.y <= -5600 - 80 + 1 &&
   stayTok.x >= 60 - 1 && stayTok.x <= W - 60 + 1,
   "the upgrade token stays inside the view through a fast climb");

/* power drops: the battleship's refill roll, gated on a hungry pool */
const wpw = new World();
for (let i = 0; i < 300; i++)
  wpw.spawnOrb(0, W, 0, H, 120, 3, false, 0, 1, true, 0);
const nPower = wpw.ents.filter(e => e.sub === "power").length;
ok(nPower > 50 && nPower < 130, "a hungry battleship rolls power drops (~30%: " +
   nPower + "/300)");
const wpwFull = new World();
for (let i = 0; i < 100; i++)
  wpwFull.spawnOrb(0, W, 0, H, 120, 3, false, 0, 1, true, POWER_MAX);
ok(!wpwFull.ents.some(e => e.sub === "power"), "a full pool rolls no power drops");
const wpwPlain = new World();
for (let i = 0; i < 100; i++)
  wpwPlain.spawnOrb(0, W, 0, H, 120, 3, false, 0, 1, false, 0);
ok(!wpwPlain.ents.some(e => e.sub === "power"), "a plain rocket never rolls power drops");

/* shields are the pilot's switch: off is free but unprotected, on drains */
const cSw = makeCombat();
ok(!toggleShield(cSw), "a plain rocket has no shields to toggle");
upgradeShip(cSw);
ok(cSw.shieldOn, "the upgrade raises the shields switched on");
ok(toggleShield(cSw) && !cSw.shieldOn, "the toggle drops the shields");
const cSwPow = cSw.power;
for (let i = 0; i < 60; i++) stepCombat(cSw, dt, false, true);
ok(cSw.power === cSwPow && !absorbHit(cSw),
   "shields down: no drain and hits go through to the hull");
toggleShield(cSw);
for (let i = 0; i < 60; i++) stepCombat(cSw, dt, false, true);
ok(Math.abs(cSw.power - (cSwPow - SHIELD_DRAIN * SHIELD_LEVELS)) < 0.05 && absorbHit(cSw),
   "shields up: the pool drains per level and hits are absorbed again");
const cSw0 = makeCombat(); upgradeShip(cSw0);
cSw0.shieldLvl = 0;
ok(!toggleShield(cSw0), "no levels left — nothing to switch");

/* analog flight axes: a tilt stick commands a turn rate — half stick holds
   half the top rate — while the keys keep their plain spin-up */
const idle = { burn: false, reverse: false, left: false, right: false, boost: false };
const Ra1 = makeRocket(W, H), Ra2 = makeRocket(W, H);
for (let i = 0; i < 60; i++){
  stepRocket(Ra1, { ...idle, axisTurn: 0.5 }, 120, dt);
  stepRocket(Ra2, { ...idle, axisTurn: 1 }, 120, dt);
}
ok(Math.abs(Ra1.rv - TURN_MAX / 2) < 0.01 && Math.abs(Ra2.rv - TURN_MAX) < 1e-9,
   "half a stick holds half the turn rate, a full one the top rate (" +
   Ra1.rv.toFixed(2) + " / " + Ra2.rv.toFixed(2) + " rad/s)");
const Ra4 = makeRocket(W, H);
for (let i = 0; i < 60; i++) stepRocket(Ra4, { ...idle, axisTurn: 1 }, 120, dt);
for (let i = 0; i < 60; i++) stepRocket(Ra4, { ...idle, axisTurn: -0.5 }, 120, dt);
ok(Math.abs(Ra4.rv + TURN_MAX / 2) < 0.01, "reversing the stick settles on the opposite rate");
const Ra3 = makeRocket(W, H);
for (let i = 0; i < 10; i++) stepRocket(Ra3, { ...idle, left: true, axisTurn: 0.8 }, 120, dt);
ok(Ra3.rv > 0, "the analog axis overrides the digital keys");
const Rk = makeRocket(W, H);
for (let i = 0; i < 10; i++) stepRocket(Rk, { ...idle, left: true }, 120, dt);
ok(Math.abs(Rk.rv + TURN_ACC * 10 * dt) < 1e-9, "the keys still spin the hull up at the plain torque");
const Rt1 = makeRocket(W, H), Rt2 = makeRocket(W, H);
Rt1.m = 1; Rt2.m = 1;
for (let i = 0; i < 60; i++){
  stepRocket(Rt1, { burn: true, reverse: false, left: false, right: false, boost: false, throttle: 0.5 }, 120, dt);
  stepRocket(Rt2, { burn: true, reverse: false, left: false, right: false, boost: false }, 120, dt);
}
ok(Math.abs(Rt1.vy - Rt2.vy / 2) < 2,
   "half throttle burns at half thrust (" + Math.round(Rt1.vy) + " vs " + Math.round(Rt2.vy) + ")");
const Rt0 = makeRocket(W, H); Rt0.m = 1; Rt0.vy = -100;
stepRocket(Rt0, { burn: true, reverse: false, left: false, right: false, boost: false, throttle: 0 }, 120, dt);
ok(Rt0.vy === -100, "zero throttle coasts even with burn held");

/* tilt stick map: the wheel angle (deg, clockwise) from the neutral steers
   through a small dead zone and an expo curve to the full rate; the tip
   opens the throttle forward of the neutral and the retro well behind it */
const m0 = mapTilt(0, 0), mDz = mapTilt(GYRO.DZ_STEER, -GYRO.DZ_BURN);
ok(m0.turn === 0 && m0.burn === 0 && m0.reverse === 0 &&
   mDz.turn === 0 && mDz.burn === 0 && mDz.reverse === 0,
   "the neutral pose and the dead zones fly straight and cold");
ok(mapTilt(GYRO.RANGE_STEER, 0).turn === 1 && mapTilt(-GYRO.RANGE_STEER, 0).turn === -1,
   GYRO.RANGE_STEER + "° of wheel is the full turn rate, both ways");
ok(Math.abs(mapTilt(10, 0).turn - Math.pow(7 / (GYRO.RANGE_STEER - GYRO.DZ_STEER), 1.4)) < 1e-9 &&
   mapTilt(10, 0).turn < 7 / (GYRO.RANGE_STEER - GYRO.DZ_STEER),
   "a slight turn rotates gentler than proportional");
ok(mapTilt(0, -30).burn === 1 && mapTilt(0, -30).reverse === 0 &&
   Math.abs(mapTilt(0, -(GYRO.DZ_BURN + GYRO.RANGE_BURN / 2)).burn - 0.5) < 1e-9,
   "tipping forward opens the throttle proportionally");
ok(mapTilt(0, GYRO.DZ_RETRO + GYRO.RANGE_RETRO).reverse === 1 &&
   mapTilt(0, GYRO.DZ_RETRO + GYRO.RANGE_RETRO).burn === 0 && mapTilt(0, 8).reverse === 0,
   "tipping well back fires the retro; a small sag does not");
ok(thrustRange(40) === GYRO.RANGE_BURN && thrustRange(10) === 17 && thrustRange(-20) === 6 &&
   mapTilt(0, -(GYRO.DZ_BURN + 17), thrustRange(10)).burn === 1,
   "full thrust stays within reach of an upright neutral");
const sp = stickPos(30, 0), spUp = stickPos(0, -30), spDn = stickPos(0, 32);
ok(sp.x === 1 && spUp.y === -1 && spDn.y === 1 && stickPos(0, 0).x === 0 && stickPos(0, 0).y === 0,
   "the stick point fills its box at full wheel, full thrust and full retro");

/* tilt in the screen frame: the wheel angle and the tip from vertical read
   independently — steering never bends the throttle, tipping never bends
   the turn — in portrait, both landscapes and upside down */
const near = (a, b) => Math.abs(a - b) < 1e-9;
/* the orientation angles of a screen-frame hold (wheel steer°, tip pitch°) */
const pose = (steer, pitch, angle = 0) => {
  const p = steer * Math.PI / 180, t = pitch * Math.PI / 180, a = angle * Math.PI / 180;
  const sx = Math.sin(p), sy = -Math.cos(p) * Math.cos(t), sz = -Math.cos(p) * Math.sin(t);
  const gdx = sx * Math.cos(a) + sy * Math.sin(a), gdy = -sx * Math.sin(a) + sy * Math.cos(a);
  return [Math.atan2(-gdy, Math.hypot(gdx, sz)) * 180 / Math.PI, Math.atan2(gdx, -sz) * 180 / Math.PI];
};
const hold = (s, p, a = 0) => tiltScreen(0, ...pose(s, p, a), a);
const up = tiltScreen(0, 90, 0, 0), flat = tiltScreen(0, 0, 0, 0), down = tiltScreen(0, 180, 0, 0);
ok(near(up.steer, 0) && near(up.pitch, 0) && near(flat.steer, 0) && near(flat.pitch, 90) &&
   near(down.steer, 0) && near(down.pitch, -90),
   "upright is no wheel and no tip, flat is tipped fully back, face-down fully forward");
let all = true;
for (const [s, p] of [[30, 45], [-20, 10], [12, 70]])
  if (!near(hold(s, p).steer, s) || !near(hold(s, p).pitch, p)) all = false;
ok(all, "the wheel angle and the tip read true together");
ok(near(hold(30, 45).pitch, hold(0, 45).pitch) && near(hold(30, 45).steer, hold(30, 5).steer),
   "turning never bends the throttle and tipping never bends the turn");
ok(near(hold(25, 40, 90).steer, 25) && near(hold(25, 40, 90).pitch, 40) &&
   near(hold(25, 40, 270).steer, 25) && near(hold(25, 40, 270).pitch, 40) &&
   near(hold(25, 40, 180).steer, 25) && near(hold(25, 40, 180).pitch, 40),
   "the stick reads the same in portrait, both landscapes and upside down");
const spec = tiltScreen(0, 0, 90, 270);
ok(near(spec.steer, 0) && near(spec.pitch, 0) && near(spec.pitch, up.pitch),
   "the spec's landscape hold — screen vertical, top edge to the right — reads upright and straight");

/* shake detector: one sharp jolt toggles once, the cooldown holds */
const sh = { last: 9.8, at: -1200 };
ok(!shakeStep(sh, 9.8, 100) && !shakeStep(sh, 12, 200),
   "rest and gentle motion are not shakes");
ok(shakeStep(sh, 30, 300), "a sharp jolt registers");
ok(!shakeStep(sh, 32, 400) && !shakeStep(sh, 9.8, 500),
   "the cooldown eats the immediate follow-up");
ok(shakeStep(sh, 28, 1700), "a later shake registers again");

/* locale: both dictionaries cover the same keys, the browser's tags pick
   the language, and numbers follow the locale decimal comma */
const enKeys = Object.keys(LOCALES.en).sort(), csKeys = Object.keys(LOCALES.cs).sort();
ok(enKeys.length === csKeys.length && enKeys.every((k, i) => k === csKeys[i]),
   "the cs dictionary covers exactly the en keys");
ok(detectLang(["cs-CZ", "en-US"]) === "cs" && detectLang(["en-US"]) === "en" &&
   detectLang(["sk-SK"]) === "en" && detectLang([]) === "en",
   "only Czech browser tags pick cs, the rest of the world en");
setLang("cs");
ok(fmtTime(12.25) === "T+12,3 s" && num(7.25) === "7,3" &&
   tr("phase.over") === "KONEC HRY" && tr("phase.ascent", { n: 12 }) === "STOUPÁNÍ — 12 KM" &&
   tr("god.3") === "UHNI MÝM BLESKŮM!" && tr("board.default") === "ESO",
   "cs writes the decimal comma, fills {n} placeholders and uses natural Czech");
setLang("en");
ok(fmtTime(12.25) === "T+12.3s" && num(7.25) === "7.3" && tr("phase.over") === "GAME OVER" &&
   tr("board.default") === "ACE",
   "en keeps dots and the original strings");
ok(tr("no.such.key") === "no.such.key", "an unknown key renders as itself");

console.log(fails === 0 ? "ALL SIM TESTS PASSED" : fails + " SIM TESTS FAILED");
process.exit(fails === 0 ? 0 : 1);
