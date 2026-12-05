import { constsAt } from "../config.js";

export function makeRocket(W, H){
  return { x: W / 2, y: H - 196, vx: 0, vy: 0, ang: 0, rv: 0 };
}

/* orientational flight: side thrusters rotate (and drift) the ship, the
   main engine burns along the nose, reverse thrust pushes aft from the
   nose. Every force scales with atmospheric density, so the same code
   feels like an Earth rocket in the air and a heavy ion glider in
   vacuum. Mutates R; returns the constant set for this frame. */
export function stepRocket(R, input, alt, dt){
  const C = constsAt(alt);
  let rot = 0;
  if (input.left) rot -= 1;
  if (input.right) rot += 1;
  R.rv = (R.rv + rot * C.ROT * dt) * Math.exp(-3.5 * dt);
  R.ang += R.rv * dt;
  const nx = Math.sin(R.ang), ny = -Math.cos(R.ang);   // nose direction
  const rx = Math.cos(R.ang), ry = Math.sin(R.ang);    // starboard direction
  let ax = 0, ay = 0;
  if (input.burn){
    const b = input.boost ? 1.7 : 1;
    ax += nx * C.ACC * b; ay += ny * C.ACC * b;
  }
  if (input.reverse){                    // nose-aft thrusters: reverse thrust
    ax -= nx * C.ACC * 0.55; ay -= ny * C.ACC * 0.55;
  }
  if (rot < 0){ ax -= rx * C.RCS; ay -= ry * C.RCS; }   // side thrusters
  if (rot > 0){ ax += rx * C.RCS; ay += ry * C.RCS; }
  ay += C.G;                                           // gravity fades out
  const drag = Math.exp(-2.0 * C.d * dt);             // air drag, vacuum above
  R.vx = (R.vx + ax * dt) * drag;
  R.vy = (R.vy + ay * dt) * drag;
  const sp = Math.hypot(R.vx, R.vy);
  if (sp > C.MAXV){                                   // ease to the cap
    const k = Math.max(C.MAXV / sp, 1 - 1.6 * dt);
    R.vx *= k; R.vy *= k;
  }
  return C;
}