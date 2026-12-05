import { constsAt, clamp, BOOST_CAP } from "../config.js";

export function makeRocket(W, H){
  return { x: W / 2, y: H - 196, vx: 0, vy: 0, ang: 0, rv: 0 };
}

/* orientational flight: main engine burns along the nose, ←→ strafe in
   screen space while the hull banks into the push (the nose follows the
   bank, so burning while strafing curves the thrust like a racing craft),
   reverse fires a retro brake (front nozzles): exponential velocity bleed
   plus a nose-aft shove. No attitude control — the ship flies free in
   every direction and the camera keeps it framed. Every force scales with
   atmospheric density except the reaction control. Mutates R; returns the
   constant set. */
export function stepRocket(R, input, alt, dt){
  const C = constsAt(alt);
  const nx = Math.sin(R.ang), ny = -Math.cos(R.ang);   // nose direction
  let ax = 0, ay = 0;
  if (input.burn){
    const b = input.boost ? 1.7 : 1;
    ax += nx * C.ACC * b; ay += ny * C.ACC * b;
  }
  if (input.left) ax -= C.RCS;          // side-fly: screen-space strafing
  if (input.right) ax += C.RCS;
  if (input.reverse){
    /* retro: an air-brake that bleeds climb and lateral drift exponentially
       (never overshooting or locking) plus a strong nose-aft shove. The
       shove is unopposed while the ship sinks, so retro dives deep instead
       of settling into a hover; front nozzles spray */
    const k = Math.min(1, 2.2 * dt);
    R.vx -= R.vx * k;
    if (R.vy < 0) R.vy -= R.vy * k;
    ax -= nx * C.ACC * 0.6; ay -= ny * C.ACC * 0.6;
  }
  ay += C.G;                                           // gravity fades out
  const drag = Math.exp(-2.0 * C.d * dt);             // air drag, vacuum above
  R.vx = (R.vx + ax * dt) * drag;
  R.vy = (R.vy + ay * dt) * drag;
  /* speed cap per axis: lateral and vertical speed are capped
     independently, so a climb at the cap never steals lateral inertia —
     sideways motion coasts exactly like everything else in vacuum. Boost
     lifts the ceiling (BOOST_CAP), so a boosted climb keeps out-climbing a
     plain one after the plain cap is reached */
  const cap = C.MAXV * (input.boost ? BOOST_CAP : 1);
  if (Math.abs(R.vx) > cap)
    R.vx *= Math.max(cap / Math.abs(R.vx), 1 - 1.6 * dt);
  if (Math.abs(R.vy) > cap)
    R.vy *= Math.max(cap / Math.abs(R.vy), 1 - 1.6 * dt);
  /* bank: the hull tilts into the strafe (up to ~28 deg) and the nose
     follows, so thrust curves with lateral speed */
  const bank = clamp(R.vx / 420, -1, 1) * 0.5;
  R.ang += (bank - R.ang) * Math.min(1, 8 * dt);
  return C;
}