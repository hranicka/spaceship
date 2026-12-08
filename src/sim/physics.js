import { constsAt, clamp, BOOST_CAP, TURN_ACC, TURN_MAX, TURN_DAMP, TURN_RATE_EASE,
         DMG_LEAK, DMG_SIDE_POWER, DMG_SIDE_JITTER, DMG_TORQUE,
         SPOOL_START, SPOOL_TAU, G_UNIT } from "../config.js";

export function makeRocket(W, H){
  return { x: W / 2, y: H - 196, vx: 0, vy: 0, ang: 0, rv: 0,
           m: SPOOL_START, g: 0 };
}

/* free 360-degree orientational flight: left/right rotate the hull unbounded
   through full circles (including upside down), main engine thrusts along the
   nose direction, reverse fires a retro brake along the nose axis (bleeding
   lateral slip and forward speed, then shoving aft). Every force scales with
   atmospheric density except reaction-control torque. `dmg` ({ side: -1|0|1 })
   adds a gentle leak force & torque plus mildly weaker jittery rotation on the
   damaged side. R.g tracks proper acceleration (every force except gravity). */
export function stepRocket(R, input, alt, dt, dmg){
  const C = constsAt(alt);
  const side = dmg ? dmg.side : 0;
  /* an analog turn axis (the tilt stick) commands a turn rate: full torque
     until the hull nears it, easing in over TURN_RATE_EASE, and held there —
     the digital keys keep their plain spin-up toward TURN_MAX */
  const stick = input.axisTurn ? clamp(input.axisTurn, -1, 1) : 0;
  const turn = stick || (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (turn !== 0){
    const dmgHit = (side < 0 && turn < 0) || (side > 0 && turn > 0);
    const rev = turn * R.rv < 0 ? 1.45 : 1;
    let tAcc = turn * TURN_ACC * rev * (dmgHit ? DMG_SIDE_POWER : 1);
    if (stick) tAcc = TURN_ACC * rev * clamp((stick * TURN_MAX - R.rv) / TURN_RATE_EASE, -1, 1) *
                     (dmgHit ? DMG_SIDE_POWER : 1);
    if (dmgHit) tAcc += (Math.random() * 2 - 1) * DMG_SIDE_JITTER;
    R.rv = clamp(R.rv + tAcc * dt, -TURN_MAX, TURN_MAX);
  } else {
    R.rv *= Math.exp(-TURN_DAMP * dt);
  }
  if (side) R.rv = clamp(R.rv + side * DMG_TORQUE * dt, -TURN_MAX, TURN_MAX);
  R.ang += R.rv * dt;

  const nx = Math.sin(R.ang), ny = -Math.cos(R.ang);   // nose direction
  const rx = Math.cos(R.ang), ry = Math.sin(R.ang);    // hull-right normal
  const thr = input.burn ? (input.throttle ?? 1) : 0;
  const firing = thr > 0 || input.reverse;
  R.m += ((firing ? 1 : 0) - R.m) * (1 - Math.exp(-dt / SPOOL_TAU));
  let ax = 0, ay = 0;
  if (thr > 0){
    const b = C.ACC * (input.boost ? 1.7 : 1) * R.m * thr;
    ax += nx * b; ay += ny * b;
  }
  if (side){
    ax -= side * rx * DMG_LEAK;
    ay -= side * ry * DMG_LEAK;
  }
  if (input.reverse){
    const vN = R.vx * nx + R.vy * ny;
    const vR = R.vx * rx + R.vy * ry;
    const k = Math.min(1, 2.2 * dt);
    const dN = vN > 0 ? -vN * k : 0;
    const dR = -vR * k;
    R.vx += nx * dN + rx * dR;
    R.vy += ny * dN + ry * dR;
    const s = C.ACC * 0.6 * R.m;
    ax -= nx * s; ay -= ny * s;
  }
  const lam = 2 * C.d;
  R.g = Math.hypot(ax - lam * R.vx, ay - lam * R.vy) / G_UNIT;
  ay += C.G;                                           // gravity fades out
  const drag = Math.exp(-lam * dt);                   // air drag, vacuum above
  R.vx = (R.vx + ax * dt) * drag;
  R.vy = (R.vy + ay * dt) * drag;
  const spd = Math.hypot(R.vx, R.vy);
  const cap = C.MAXV * (input.boost ? BOOST_CAP : 1);
  if (spd > cap){
    const f = Math.max(cap / spd, 1 - 1.6 * dt);
    R.vx *= f; R.vy *= f;
  }
  return C;
}
