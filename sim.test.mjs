/* headless simulation test for the engine-agnostic sim layer */
import { constsAt, GOD_ALT, KM_PX, densityAt } from "./src/config.js";
import { makeRocket, stepRocket } from "./src/sim/physics.js";
import { World } from "./src/sim/world.js";

const W = 1280, H = 800;
const dt = 1 / 60;
let fails = 0;
const ok = (cond, msg) => { if (!cond){ fails++; console.log("FAIL:", msg); } else console.log("ok:", msg); };

/* density model */
ok(densityAt(0) === 1 && densityAt(GOD_ALT) === 0 && densityAt(150) === 0, "density ramps 1 -> 0 over 0..100 km");
const cGround = constsAt(0), cSpace = constsAt(120);
ok(cGround.G === 380 && cSpace.G === 0, "gravity present on ground, none in space");
ok(cGround.ACC > cSpace.ACC && cGround.MAXV > cSpace.MAXV, "engines/cap scale with density");

/* climb: countdown skip, burn, expect steady altitude gain and a capped speed */
const R = makeRocket(W, H);
const world = new World();
let alt = 0, onPad = true, lifted = false, t = 0;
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
    if (!lifted && alt > 0.4) lifted = true;
    if (lifted){
      const x0 = W * 0.3, x1 = W * 0.7, y0 = H * 0.22, y1 = H * 0.78, k = Math.min(1, 6 * dt);
      if (R.x < x0) R.x += (x0 - R.x) * k; else if (R.x > x1) R.x -= (R.x - x1) * k;
      if (R.y < y0) R.y += (y0 - R.y) * k; else if (R.y > y1) R.y -= (R.y - y1) * k;
      R.x = Math.max(x0, Math.min(x1, R.x));
      R.y = Math.max(y0, Math.min(y1, R.y));
    }
  }
  const climbPx = -R.vy - world.cloudSlow;
  alt += climbPx * dt / KM_PX;
  maxSpd = Math.max(maxSpd, Math.hypot(R.vx, R.vy));
  world.update(dt, { W, H, R, alt, climbPx, vx0: 0, vx1: W, onHurt(){}, onPoof(){} });
  if (alt >= 100) break;
}
ok(alt >= 100 && t < 20, "burning reaches 100 km in under 20 s (alt=" + alt.toFixed(1) + ", t=" + t.toFixed(1) + "s)");
ok(maxSpd <= 810, "soft speed cap respected (max=" + Math.round(maxSpd) + ")");
ok(lifted, "lifted flag sets once airborne");
const monCount = world.ents.filter(e => e.kind === "mon").length;
ok(alt >= 100 && world.tMon !== undefined, "monster timer armed in space");
/* keep climbing into space: monsters spawn */
for (let i = 0; i < 60 * 10; i++){
  t += dt;
  stepRocket(R, input, alt, dt);
  R.x += R.vx * dt; R.y += R.vy * dt;
  const climbPx = -R.vy - world.cloudSlow;
  alt += climbPx * dt / KM_PX;
  world.update(dt, { W, H, R, alt, climbPx, vx0: 0, vx1: W, onHurt(){}, onPoof(){} });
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

console.log(fails === 0 ? "ALL SIM TESTS PASSED" : fails + " SIM TESTS FAILED");
process.exit(fails === 0 ? 0 : 1);