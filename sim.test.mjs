/* headless simulation test for the engine-agnostic sim layer */
import { constsAt, GOD_ALT, KM_PX, SKY_CLEAR, densityAt, SPOOL_START } from "./src/config.js";
import { makeRocket, stepRocket } from "./src/sim/physics.js";
import { World } from "./src/sim/world.js";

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
const monCount = world.ents.filter(e => e.kind === "mon").length;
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

/* strafe builds lateral speed in atmosphere and in vacuum alike */
const R3 = makeRocket(W, H), R4 = makeRocket(W, H);
for (let i = 0; i < 60; i++){
  stepRocket(R3, { burn: false, reverse: false, left: true, right: false, boost: false }, 0, dt);
  stepRocket(R4, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt);
}
ok(R3.vx < -60 && R4.vx < -100,
   "strafe works in atmosphere and vacuum (" + Math.round(R3.vx) + " / " + Math.round(R4.vx) + ")");

/* hull damage at the last heart: the crushed side leaks — the escaping gas
   acts like a small thruster on that side, pushing the ship away from the
   damage — and its strafe reacts weak; a clean hull leaks nothing */
const Rd = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rd, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt, { side: -1 });
ok(Rd.vx > 40, "the leak pushes the ship away from the damaged side (" +
   Math.round(Rd.vx) + " px/s after 1 s)");
const Rw = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rw, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt);
const Rd2 = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rd2, { burn: false, reverse: false, left: true, right: false, boost: false }, 120, dt, { side: -1 });
ok(Math.abs(Rd2.vx) < Math.abs(Rw.vx) * 0.8,
   "the damaged side's strafe reacts weakly (" + Math.round(Rd2.vx) +
   " vs " + Math.round(Rw.vx) + " px/s)");
const Rc = makeRocket(W, H);
for (let i = 0; i < 60; i++)
  stepRocket(Rc, { burn: false, reverse: false, left: false, right: false, boost: false }, 120, dt, { side: 0 });
ok(Math.abs(Rc.vx) < 1, "a clean hull leaks nothing");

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

/* birds and clouds are sky-only: with the ground strip inside the view,
   neither spawns nor the evade veer nor the climb stream ever put one over
   the launch complex — the sky band above it is their whole world */
const Rg = makeRocket(W, H); Rg.y = 300;
for (const climb of [0, 300]){
  const w5 = new World();
  const gy5 = Rg.y + 76 + 3 * KM_PX;          // the ground line, in view
  const sky5 = gy5 - SKY_CLEAR;
  let worst = -Infinity;
  for (let i = 0; i < 60 * 20; i++){
    w5.update(dt, { W, H, R: Rg, alt: 3, climbPx: climb, groundY: gy5,
                    vx0: 0, vx1: W,
                    vy0: 0, vy1: H, spawn: true, onHurt(){}, onPoof(){} });
    for (const e of w5.ents)
      if (e.kind === "bird" || e.kind === "cloud") worst = Math.max(worst, e.y);
  }
  const nb5 = w5.ents.filter(e => e.kind === "bird").length;
  const nc5 = w5.ents.filter(e => e.kind === "cloud").length;
  ok(worst <= sky5 + 40 && nb5 > 0 && nc5 > 0,
     "birds and clouds stay in the sky band (climb " + climb + ": worst " +
     Math.round(worst) + " vs sky floor " + sky5 + ", " +
     nb5 + " birds / " + nc5 + " clouds)");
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
for (let i = 0; i < 60 * 40; i++){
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

/* while the ship flies the pursuit stays gentle: every monster steers
   toward it, but a fast ship outruns it */
const Rm = makeRocket(W, H); Rm.y = -6000; Rm.vx = 300;
const wm = new World();
let huntVx = 0, towards = 0, total = 0;
for (let i = 0; i < 60 * 20; i++){
  Rm.x += Rm.vx * dt;
  wm.update(dt, { W, H, R: Rm, alt: 150, climbPx: 0, groundY: 1e9,
                  vx0: Rm.x - W / 2 - 80, vx1: Rm.x + W / 2 + 80,
                  vy0: -6000 - H / 2, vy1: -6000 + H / 2,
                  spawn: true, onHurt(){}, onPoof(){} });
  for (const e of wm.ents){
    if (e.kind !== "mon" || e.big) continue;
    huntVx = Math.max(huntVx, Math.abs(e.vx));
    if (e.vx === 0) continue;            // spawn frame: pursuit not applied yet
    const rel = Rm.x - e.x;
    if (Math.abs(rel) > 4){                 // outside the sway band
      total++;
      if (e.vx * rel > 0) towards++;
    }
  }
}
ok(huntVx <= 45, "pursuit stays gentle while the ship flies (max |vx| " +
   huntVx.toFixed(0) + ")");
ok(total > 0 && towards === total,
   "every monster steers its pursuit toward the ship");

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
ok(Rg5.g > 0.9 && Rg5.g < 1.1, "freefall at terminal reads ~1 g — the skydiver's feeling (" +
   Rg5.g.toFixed(2) + " g at " + Math.round(Rg5.vy) + " px/s)");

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

console.log(fails === 0 ? "ALL SIM TESTS PASSED" : fails + " SIM TESTS FAILED");
process.exit(fails === 0 ? 0 : 1);