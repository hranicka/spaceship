import { rnd, clamp, MON_HUES, MON_CAP, ORB_LOW_ALT, ORB_CAP, ORB_MAGNET_R, ORB_MAGNET_ACC, GOD_ALT, BIRD_ALT, BIRD_AT, CLOUD_ALT, CLOUD_LOW_ALT, BALLOON_MIN_ALT, BALLOON_MAX_ALT, UFO_MIN_ALT, SKY_CLEAR, LASER_SPEED, LASER_LIFE, POWER_MAX, viewScale, WHITE, STAR_WARM, STAR_COOL } from "../config.js";

/* squared distance — compare against squared radii */
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/* omnidirectional edge entry: enter from left, right, top, or bottom aimed
   through the central 60% of the view */
function edgeSpawn(vx0, vx1, vy0, vy1, allowBottom, sp, pad = 50){
  const edges = allowBottom ? 4 : 3;
  const side = Math.random() * edges | 0;
  let x, y;
  if (side === 0){ x = vx0 - pad; y = rnd(vy0 + 40, vy1 - 40); }
  else if (side === 1){ x = vx1 + pad; y = rnd(vy0 + 40, vy1 - 40); }
  else if (side === 2){ x = rnd(vx0 + 40, vx1 - 40); y = vy0 - pad; }
  else { x = rnd(vx0 + 40, vx1 - 40); y = vy1 + pad; }
  const tx = rnd(vx0 + (vx1 - vx0) * 0.2, vx1 - (vx1 - vx0) * 0.2);
  const ty = rnd(vy0 + (vy1 - vy0) * 0.2, vy1 - (vy1 - vy0) * 0.2);
  const d = Math.hypot(tx - x, ty - y) || 1;
  return { x, y, vx: (tx - x) / d * sp, vy: (ty - y) / d * sp };
}

/* the ship's silhouette as a few circles in local space — nose cone, mid
   body, tail and both fins: any of them touching an entity counts as a hit,
   so clipping the tip or a fin is a collision like any other. `s` scales the
   silhouette with the view, so a small screen's smaller ship still collides
   with what its eyes see */
const SHIP_PARTS = [[0, -48, 14], [0, -4, 22], [0, 34, 22], [-34, 42, 9], [34, 42, 9]];
export function shipHits(e, R, s = 1){
  const ca = Math.cos(R.ang), sa = Math.sin(R.ang);
  for (const [px, py, pr] of SHIP_PARTS){
    const x = R.x + (px * ca - py * sa) * s, y = R.y + (px * sa + py * ca) * s;
    const rr = pr * s + e.r;
    if ((e.x - x) ** 2 + (e.y - y) ** 2 < rr * rr) return true;
  }
  return false;
}

/* world state: star field, entity pool, spawn timers. Everything streams
   with the ship's vertical speed — the world down while climbing, up while
   falling, still while hovering — so the background always agrees with the
   V/S readout. Visual particles live in the scene as Phaser emitters. */
export class World {
  /* opts.birds === false gives a cloud-only sky (the title screen) */
  constructor(opts = {}){
    this.birds = opts.birds !== false;
    this.stars = [];
    for (let i = 0; i < 130; i++){
      const tr = Math.random();          // tint: ~15 % warm, ~10 % cool, rest white
      this.stars.push({ x: Math.random(), y: Math.random(),
                        z: rnd(0.35, 1), s: rnd(1, 2.6), tw: Math.random() < 0.3,
                        c: tr < 0.15 ? STAR_WARM : tr < 0.25 ? STAR_COOL : WHITE });
    }
    this.ents = [];
    this.tBird = 1; this.tCloud = 2; this.tMon = 0; this.tOrb = 1.8;
    this.tBalloon = rnd(1.8, 3.2); this.tUfo = rnd(2.2, 4.0);
    this.tSat = rnd(1.6, 2.8); this.tDebris = rnd(0.8, 1.5);
    this.tComet = rnd(26, 38); this.tShower = rnd(30, 44);
    this.tUpg = 0;
    this.cloudSlow = 0;
    this.t = 0;
  }

  /* birds cross the sky from off-screen sides — a whole flock arrives
     together on one side, staggered along the entry — but only through the
     sky band: `skyBot` is the ground line minus the launch complex, the
     floor of their sky, so no bird ever appears over the ground and a view
     with no sky left simply gets no spawns. Hovering birds enter inside the
     view; a climb lets them stream in from above it, floor still applied */
  spawnBird(vx0, vx1, vy0, vy1, i, fromLeft, hover, skyBot, s = 1, variant = 0){
    const dir = fromLeft ? 1 : -1;
    const lo = hover ? vy0 + 20 : vy0 - 240, hi = Math.min(vy1 - 20, skyBot);
    if (hi <= lo) return;              // the ground fills the view — no sky to enter
    const y = clamp(rnd(lo, hi) + i * rnd(10, 20), lo, hi);
    this.ents.push({ kind: "bird", variant,
      x: (fromLeft ? vx0 - 40 : vx1 + 40) - dir * i * rnd(34, 50),
      y,
      vx: dir * rnd(120, 220), vy: 0, r: 15 * s, sz: s,
      bvx: 0, bvy: 0, flap: Math.random() * 6, ph: 0, par: 0.55 });
  }
  /* clouds cross the same sky band from one side, so a still sky is never
     empty and the ground strip never carries one; a climb streams them in
     from above the view, hovering drifts them across what is visible */
  spawnCloud(vx0, vx1, vy0, vy1, hover, skyBot, s = 1){
    const lo = hover ? vy0 + 60 : vy0 - 240, hi = Math.min(vy1 - 60, skyBot);
    if (hi <= lo) return;              // no sky in the view — nothing enters
    const fromLeft = Math.random() < 0.5;
    this.cloudAt(fromLeft ? vx0 - 20 : vx1 + 20, rnd(lo, hi), fromLeft, s);
  }
  /* one cloud body: a puff cluster drifting across the sky band */
  cloudAt(x, y, fromLeft, s = 1){
    const puffs = [];
    const n = 3 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++)
      puffs.push({ dx: rnd(-40, 40) * s, dy: rnd(-16, 16) * s, r: rnd(20, 34) * s });
    this.ents.push({ kind: "cloud", x, y,
      vx: fromLeft ? rnd(30, 55) : -rnd(30, 55),
      vy: 0, r: rnd(38, 60) * s, puffs, ph: 0, par: 0.4 });
  }
  /* the opening sky: clouds already on screen when the run starts, so the
     count begins under a lived-in sky instead of an empty one */
  seedClouds(n, vx0, vx1, vy0, vy1, skyBot, s = 1){
    const lo = vy0 + 60, hi = Math.min(vy1 - 60, skyBot);
    for (let i = 0; i < n && hi > lo; i++)
      this.cloudAt(rnd(vx0 + 80, vx1 - 80), rnd(lo, hi), Math.random() < 0.5, s);
  }
  /* aliens drift in from above like debris in a field — slow sinkers —
     but they hunt at every speed: the pursuit scales with the ship's
     speed (see update), so flying straight through the field is never a
     free pass. A ship that camps gets them from the sides too, the chance
     growing with how still it is, and a ship on the move gets its side
     spawns head-on — into its own motion. Field pressure widens the
     flanking and the big share. `sink` is the base sink and
     `dvx` the drift direction: the wake movement a floating ship gets
     (see update) builds on both */
  spawnMonster(vx0, vx1, vy0, vy1, speedKms, still, shipVx = 0, pressure = 0, s = 1){
    const p = Math.min(1, pressure);
    const big = Math.random() < 0.10 + 0.18 * p;
    const r = Math.random();
    const pHunter = 0.15 + 0.25 * p;
    const pZig = 0.30 + 0.05 * p;
    const type = r < pHunter ? "hunter" : r < pHunter + pZig ? "zig" : "drift";
    const fromSide = Math.random() < 0.3 + 0.4 * still + 0.3 * p;
    const headOn = Math.abs(shipVx) > 60;
    const fromLeft = headOn ? shipVx < 0 : Math.random() < 0.5;
    const sink = (rnd(15, 55) * (big ? 0.45 : 1) + speedKms * 5 * (big ? 0.5 : 1)) * s;
    this.ents.push({ kind: "mon", type, big,
      x: fromSide ? (fromLeft ? vx0 - 50 : vx1 + 50) : rnd(vx0, vx1),
      y: fromSide ? rnd(vy0 + 60, vy1 - 60) : vy0 - 60,
      vx: 0, vy: sink, sink,
      dvx: (Math.random() < 0.5 ? -1 : 1) * rnd(40, 75) * s,
      r: (big ? 40 : 24) * s, ph: Math.random() * 6.28, seed: Math.random() * 6.28,
      hue: MON_HUES[Math.random() * 4 | 0], par: 0.8, sndT: rnd(0.05, 0.5),
      hp: big ? 2 : 1, hitT: 0,
      lunge: 0, lungeCd: rnd(1.5, 3.0) });
  }
  spawnOrb(vx0, vx1, vy0, vy1, alt, hearts, hasShield, pressure, s = 1,
           battleship = false, power = POWER_MAX){
    let sub = "score";
    if (battleship && alt >= 50 && power < POWER_MAX && Math.random() < 0.30) sub = "power";
    else if (alt >= 24){
      if (hearts < 3 && Math.random() < 0.28) sub = "repair";
      else if (hearts === 3 && alt >= 45 && Math.random() < 0.14) sub = "heart";
      else if (!hasShield && alt >= 50 && Math.random() < 0.20) sub = "shield";
    }
    this.ents.push({ kind: "orb", sub,
      x: rnd(vx0 + 110, vx1 - 110), y: vy0 - 40,
      vx: rnd(-28, 28) * s, vy: rnd(30, 60) * s,
      r: 18 * s, ph: Math.random() * 6.28, par: 0.75 });
  }
  /* the battleship upgrade token: a bigger gold orb that arrives inside
     the view and waits there — distinctive enough to read as "the thing
     you are waiting for" among the drops */
  spawnUpgrade(vx0, vx1, vy0, vy1, s = 1){
    this.ents.push({ kind: "orb", sub: "upgrade",
      x: rnd(vx0 + 110, vx1 - 110),
      y: rnd(vy0 + 100 * s, vy0 + (vy1 - vy0) * 0.35),
      vx: 0, vy: 0,
      r: 26 * s, ph: Math.random() * 6.28, par: 0.75 });
  }
  /* a player laser bolt: straight flight along the ship's nose direction,
     short-lived, deadly to monsters only — screen-anchored (par 0: it rides
     no world stream and inherits no ship speed), so it always flies exactly
     where the nose points */
  spawnLaser(x, y, ang, s = 1){
    this.ents.push({ kind: "laser", x, y, ang,
      vx: Math.sin(ang) * LASER_SPEED * s, vy: -Math.cos(ang) * LASER_SPEED * s,
      r: 6 * s, life: LASER_LIFE, ph: 0, par: 0 });
  }
  spawnBalloon(vx0, vx1, vy0, vy1, s = 1, hover = false){
    const fromLeft = Math.random() < 0.5;
    this.ents.push({ kind: "balloon",
      x: hover ? (fromLeft ? vx0 - 40 : vx1 + 40) : rnd(vx0 + 80, vx1 - 80),
      y: hover ? rnd(vy0 + 60, vy1 - 60) : vy0 - 40,
      vx: (fromLeft ? 1 : -1) * rnd(24, 46) * s, vy: -rnd(12, 24) * s,
      r: 22 * s, ph: Math.random() * 6.28, par: 0.65 });
  }
  spawnUfo(vx0, vx1, vy0, vy1, alt = 60, s = 1){
    const e = edgeSpawn(vx0, vx1, vy0, vy1, alt >= 45, rnd(155, 235) * s, 50);
    this.ents.push({ kind: "ufo", x: e.x, y: e.y, vx: e.vx, vy: e.vy,
      r: 24 * s, seed: Math.random() * 6.28, sndT: rnd(0.4, 1.2),
      wAmp: rnd(20, 42) * s, wFreq: rnd(1.2, 2.0),
      ph: Math.random() * 6.28, par: 0.78 });
  }
  spawnSatellite(vx0, vx1, vy0, vy1, s = 1){
    const e = edgeSpawn(vx0, vx1, vy0, vy1, true, rnd(65, 130) * s, 55);
    this.ents.push({ kind: "satellite", x: e.x, y: e.y, vx: e.vx, vy: e.vy,
      r: 25 * s, rot: Math.random() * 6.28, rv: rnd(-0.6, 0.6),
      ph: Math.random() * 6.28, par: 0.75 });
  }
  spawnDebris(vx0, vx1, vy0, vy1, s = 1){
    const e = edgeSpawn(vx0, vx1, vy0, vy1, true, rnd(80, 175) * s, 45);
    this.ents.push({ kind: "debris", x: e.x, y: e.y, vx: e.vx, vy: e.vy,
      r: 18 * s, variant: Math.random() * 3 | 0, rot: Math.random() * 6.28,
      rv: (Math.random() < 0.5 ? -1 : 1) * rnd(1.5, 3.8),
      ph: Math.random() * 6.28, par: 0.78 });
  }
  spawnBolt(x, vy0, s = 1){
    this.ents.push({ kind: "bolt", x, y: vy0 - 40, vy: 800, r: 12 * s, w: 30 * s,
      warn: 0.7, seed: Math.random() * 10, ph: 0, par: 1 });
  }
  spawnComet(vx0, vx1, vy0, vy1, s = 1){
    const fromLeft = Math.random() < 0.5;
    this.ents.push({ kind: "comet",
      x: fromLeft ? vx0 - 40 : vx1 + 40,
      y: rnd(vy0 + 30, vy0 + (vy1 - vy0) * 0.45),
      vx: (fromLeft ? 1 : -1) * rnd(240, 320) * s,
      vy: rnd(70, 120) * s,
      r: 22 * s, ph: Math.random() * 6.28, par: 0.7 });
  }
  spawnMeteorShower(vx0, vx1, vy0, s = 1){
    const count = 3 + (Math.random() < 0.45 ? 1 : 0);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const vx = dir * rnd(70, 130) * s;
    for (let i = 0; i < count; i++){
      this.ents.push({ kind: "meteor",
        x: clamp(rnd(vx0 + 80, vx1 - 80), vx0 + 60, vx1 - 60),
        y: vy0 - 30,
        vx, vy: rnd(520, 620) * s,
        r: 20 * s, warn: 0.7 + i * 0.28, rot: Math.random() * 6.28,
        seed: Math.random() * 10, ph: 0, par: 0.9 });
    }
  }

  /* a viewport change re-scales the field in flight: every entity carries its
     sizes and speeds at the view scale it spawned at, so a rotation moves the
     whole field to the new scale in one step instead of mixing scales */
  rescale(s0, s1){
    const k = s1 / s0;
    if (k === 1) return;
    for (const e of this.ents){
      if (e.kind === "cloud"){
        e.r *= k;
        for (const p of e.puffs){ p.dx *= k; p.dy *= k; p.r *= k; }
      }
      else if (e.kind === "bird"){ e.r *= k; e.sz *= k; }
      else if (e.kind === "mon"){ e.r *= k; e.sink *= k; e.dvx *= k; }
      else if (e.kind === "bolt"){ e.r *= k; e.w *= k; }
      else if (e.kind === "laser"){ e.r *= k; e.vx *= k; e.vy *= k; }
      else if (e.kind === "orb"){ e.r *= k; e.vx *= k; e.vy *= k; }
      else if (e.kind === "comet" || e.kind === "meteor"){ e.r *= k; e.vx *= k; e.vy *= k; }
      else if (e.kind === "balloon" || e.kind === "ufo" || e.kind === "satellite" || e.kind === "debris"){
        e.r *= k; e.vx *= k; e.vy *= k;
        if (e.wAmp) e.wAmp *= k;
      }
    }
  }

  /* climbPx: world scroll rate in px/s (+ streams the world down while
     climbing, − streams it up while falling, 0 docked or hovering).
     vx0/vx1, vy0/vy1: the visible view span in world coordinates — the
     ship roams free and the camera follows with a dead zone, so spawns
     and culling are always relative to the view. groundY: the ground
     line — birds are sky-only and never fly below it. cd: countdown
     seconds left (0 = none) — clouds keep coming through the count,
     birds only from BIRD_AT. pressure: field heat (see config) — scales
     the hunt, the spawn rate and the flanking. spawn: false
     pauses bird/cloud spawning (a re-docked pad stays quiet). env
     supplies the rocket and the hurt/poof/mon callbacks. */
  update(dt, env){
    const { W, H, R, alt, climbPx, vx0, vx1, vy0, vy1, groundY } = env;
    const cd = env.cd || 0, pressure = env.pressure || 0;
    /* entity sizes follow the view, so a phone sky stays readable */
    const s = viewScale(W, H);
    this.t += dt;
    this.cloudSlow = Math.max(0, this.cloudSlow - this.cloudSlow * 1.5 * dt);

    /* stars: vertical stream + horizontal parallax against strafe speed */
    for (const pt of this.stars){
      pt.y += climbPx * pt.z * 0.12 / H * dt;
      pt.x -= R.vx * 0.02 * pt.z * dt / 60;
      if (pt.y > 1){ pt.y -= 1; pt.x = Math.random(); }
      if (pt.y < 0){ pt.y += 1; pt.x = Math.random(); }
      if (pt.x > 1) pt.x -= 1;
      if (pt.x < 0) pt.x += 1;
    }

    const speedKms = Math.hypot(R.vx, R.vy) / 60;
    /* a ship floating still (no vertical or horizontal speed) wakes the
       alien field: 1 at rest, fading out over 120 px/s of ship speed —
       so stalling in space is neither safe nor possible */
    const still = 1 - clamp(speedKms * 60 / 120, 0, 1);
    /* the floor of the sky: the ground line minus the launch complex —
       birds and clouds belong to the blue sky above it, never to the
       ground strip */
    const skyBot = groundY - SKY_CLEAR;
    for (const e of this.ents){
      e.y += climbPx * dt * (e.par ?? 1);
      e.x += (e.vx || 0) * dt;
      e.ph += dt * 3;
      if (e.kind === "bird"){
        /* airflow: flapping quickens with the ship's climb rate */
        e.flap += dt * (10 + Math.min(26, Math.abs(climbPx) * 0.05));
        /* evade: a ship closing inside 150 px at full scale (· s) makes
           the bird veer off */
        const dx = e.x - R.x, dy = e.y - R.y, d = Math.hypot(dx, dy) || 1;
        if (d < 150 * s){
          e.bvx += dx / d * 260 * s * dt;
          e.bvy += dy / d * 260 * s * dt;
          e.flap += dt * 14;               // panic flap
        }
        e.bvx *= Math.exp(-1.6 * dt); e.bvy *= Math.exp(-1.6 * dt);
        e.x += e.bvx * dt; e.y += e.bvy * dt;
        /* the ground is a floor they never cross: near the sky floor a
           bird panics upward, and one that still slips past is removed */
        if (e.y > skyBot - 90 * s){ e.bvy -= 420 * s * dt; e.flap += dt * 10; }
        if (e.y > skyBot + 30 * s) e.gone = true;
        /* a bird the ship touches dies on impact */
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onDie && env.onDie(e);
          env.onHurt("bird");
        } else if (!e.dead && !e.grazed){
          const gd = Math.hypot(e.x - R.x, e.y - R.y);
          if (gd < e.r + 58 * s) e.near = true;
          else if (e.near && gd > e.r + 74 * s){
            e.grazed = true; e.near = false;
            env.onGraze && env.onGraze(e);
          }
        }
      } else if (e.kind === "cloud"){
        /* a cloud streamed down onto the sky floor dissolves instead of
           settling on the ground strip */
        if (e.y > skyBot + 40) e.gone = true;
        if (dist2(e, R) < (e.r + 24 * s) ** 2){
          /* soft obstacle: one shove impulse on first touch plus a climb
             penalty while inside — never a continuous pin */
          if (!e.poofed){
            e.poofed = true;
            env.onPoof && env.onPoof(e.x, e.y);
            const dx = R.x - e.x, dy = R.y - e.y, d = Math.hypot(dx, dy) || 1;
            R.vx += dx / d * 160 * s; R.vy += dy / d * 60 * s;
          }
          this.cloudSlow = Math.min(180, this.cloudSlow + 600 * s * dt);
        }
      } else if (e.kind === "mon"){
        if (e.hitT > 0) e.hitT = Math.max(0, e.hitT - dt);
        /* space fauna: debris-like sink, bob and sway — and a hunt that
           scales with the ship's speed, so a cruising ship is under real
           pressure: hunters dive at 325 px/s, zigs weave in at 174, and
           the field converges on whoever flies through it. Every movement
           rate scales with the view scale, so a phone's field crosses and
           hunts at the smaller screen's proportion. A floating ship wakes
           the field's quirks (the wake fading out over 120 px/s): drifters
           cross the view, zigs swoop fast and wide — a stall is never safe */
        const bob = Math.sin(e.ph * 0.5 + e.seed) * (e.big ? 14 : 24) * s;
        e.y += ((e.vy || 0) + bob) * dt;
        let sway = (e.type === "zig" ? 76 : e.type === "drift" ? 34 : 16) * s;
        let freq = e.type === "zig" ? 1.15 : 0.45;
        if (!e.big){
          if (e.type === "drift") e.x += e.dvx * (0.4 + 0.6 * still) * dt;
          else if (e.type === "zig" && still > 0){
            sway *= 1 + 1.2 * still; freq *= 1 + 0.5 * still;
          }
        }
        /* no lead point: a seeker slower than its target that aims ahead
           reaches the lead and then chases it — a decoy, not an impact.
           Field pressure multiplies the whole hunt and unlocks telegraphed
           hunter lunges once the field warms up */
        const dx = R.x - e.x, dy = R.y - e.y, d = Math.hypot(dx, dy) || 1;
        let lungeMul = 1;
        if (e.type === "hunter" && !e.big && pressure >= 0.25){
          if (e.lunge > 0){
            e.lunge -= dt;
            lungeMul = e.lunge > 0.45 ? 0.75 : 1.35;
          } else {
            e.lungeCd = (e.lungeCd ?? 2) - dt;
            if (e.lungeCd <= 0 && d > 120 * s && d < 360 * s){
              e.lunge = 0.8;
              e.lungeCd = rnd(2.4, 3.8);
              env.onLunge && env.onLunge(e);
            }
          }
        }
        const shipPx = speedKms * 60;
        const hunt = 1 + 0.25 * pressure;
        const seek = (e.big ? 25 + 0.10 * shipPx
          : e.type === "hunter" ? (120 + 0.45 * shipPx) * lungeMul
          : e.type === "zig" ? 60 + 0.25 * shipPx
          : 40 + 0.15 * shipPx) * hunt * s;
        e.vx = dx / d * seek;
        e.vy = dy / d * seek + e.sink;
        e.x += Math.sin(e.ph * freq + e.seed) * sway * dt;
        /* console chatter: a pulse per movement beat — the rate follows
           the movement, so a diving hunter barks and a heavy drifter
           moans, and the field sounds like what it is doing */
        if (e.sndT === undefined) e.sndT = rnd(0.05, 0.5);
        e.sndT -= dt;
        if (e.sndT <= 0 && env.onMon){
          e.sndT = clamp(60 / (Math.hypot(e.vx, e.vy) + 30), 0.15, 0.85) * rnd(0.85, 1.2);
          env.onMon(e);
        }
        /* a monster the ship touches dies on impact */
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onDie && env.onDie(e);
          env.onHurt("mon");
        } else if (!e.dead && !e.grazed){
          if (d < e.r + 58 * s) e.near = true;
          else if (e.near && d > e.r + 74 * s){
            e.grazed = true; e.near = false;
            env.onGraze && env.onGraze(e);
          }
        }
      } else if (e.kind === "orb"){
        if (env.boost){
          const dx = R.x - e.x, dy = R.y - e.y, d = Math.hypot(dx, dy) || 1;
          if (d < ORB_MAGNET_R * s){
            e.pulled = true;
            e.vx += (dx / d) * ORB_MAGNET_ACC * s * dt;
            e.vy += (dy / d) * ORB_MAGNET_ACC * s * dt;
            const sp = Math.hypot(e.vx, e.vy), maxSp = 360 * s;
            if (sp > maxSp){ e.vx = e.vx / sp * maxSp; e.vy = e.vy / sp * maxSp; }
          } else e.pulled = false;
        } else e.pulled = false;
        if (e.sub === "upgrade"){
          /* the token waits on screen: it cancels the world stream, bobs
             gently and stays inside the view until the ship takes it —
             the upgrade is never missed to the scroll */
          e.y -= climbPx * dt * (e.par ?? 1);
          if (!e.pulled){ e.vx = 0; e.vy = 0; }
          e.y += (e.vy || 0) * dt + Math.sin(e.ph * 0.8) * 16 * s * dt;
          e.x = clamp(e.x, vx0 + 60 * s, vx1 - 60 * s);
          e.y = clamp(e.y, vy0 + 80 * s, vy1 - 80 * s);
        } else {
          e.y += e.vy * dt;
          e.x += Math.sin(e.ph * 0.9) * 26 * s * dt;
        }
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onOrb && env.onOrb(e);
        }
      } else if (e.kind === "balloon"){
        e.y += e.vy * dt;
        e.x += Math.sin(e.ph * 0.6) * 10 * s * dt;
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onFun && env.onFun("balloon", e);
        }
      } else if (e.kind === "ufo"){
        e.y += (e.vy || 0) * dt;
        const sp = Math.hypot(e.vx || 1, e.vy || 0) || 1;
        const px = -(e.vy || 0) / sp, py = (e.vx || 0) / sp;
        const wob = Math.sin(e.ph * (e.wFreq || 1.4) + (e.seed || 0)) * (e.wAmp || 36 * s) * dt;
        e.x += px * wob; e.y += py * wob;
        e.sndT -= dt;
        if (e.sndT <= 0){
          e.sndT = rnd(1.5, 2.6);
          env.onUfo && env.onUfo(e);
        }
        const d = Math.hypot(R.x - e.x, R.y - e.y);
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onDie && env.onDie(e);
          env.onHurt("ufo");
        } else if (!e.dead && !e.grazed){
          if (d < e.r + 60 * s) e.near = true;
          else if (e.near && d > e.r + 78 * s){
            e.grazed = true; e.near = false;
            env.onGraze && env.onGraze(e);
          }
        }
      } else if (e.kind === "satellite" || e.kind === "debris"){
        e.y += (e.vy || 0) * dt;
        e.rot = (e.rot || 0) + (e.rv || 1) * dt;
        const d = Math.hypot(R.x - e.x, R.y - e.y);
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onDie && env.onDie(e);
          env.onHurt(e.kind);
        } else if (!e.dead && !e.grazed){
          if (d < e.r + 58 * s) e.near = true;
          else if (e.near && d > e.r + 74 * s){
            e.grazed = true; e.near = false;
            env.onGraze && env.onGraze(e);
          }
        }
      } else if (e.kind === "comet"){
        e.y += e.vy * dt;
        if (!e.dead && shipHits(e, R, s)){
          e.dead = true;
          env.onComet && env.onComet(e);
        }
      } else if (e.kind === "meteor"){
        if (e.warn > 0){
          e.warn -= dt; e.y = vy0 - 30;
          e.x -= (e.vx || 0) * dt;
        } else {
          e.y += e.vy * dt;
          e.rot = (e.rot || 0) + 3.2 * dt;
          const d = Math.hypot(R.x - e.x, R.y - e.y);
          if (!e.dead && shipHits(e, R, s)){
            e.dead = true;
            env.onDie && env.onDie(e);
            env.onHurt("meteor");
          } else if (!e.dead && !e.grazed){
            if (d < e.r + 58 * s) e.near = true;
            else if (e.near && d > e.r + 74 * s){
              e.grazed = true; e.near = false;
              env.onGraze && env.onGraze(e);
            }
          }
        }
      } else if (e.kind === "bolt"){
        if (e.warn > 0){
          e.warn -= dt; e.y = vy0 - 40;
          if (e.warn <= 0) env.onBoltStrike && env.onBoltStrike(e);
        }
        else {
          e.y += e.vy * dt;
          const k = (e.w || 30) / 30;   // the column and its reach share the view scale
          if (R.y > e.y - 20 * k && R.y < e.y + 270 * k &&
              Math.abs(R.x - e.x) < (e.w || 30)){
            e.grazed = true; e.near = false;
            env.onHurt("bolt");
          } else if (!e.grazed){
            if (R.y > e.y - 20 * k && R.y < e.y + 270 * k &&
                Math.abs(R.x - e.x) < (e.w || 30) + 34 * s)
              e.near = true;
            else if (e.near && (R.y < e.y - 40 * k || R.y > e.y + 290 * k ||
                                Math.abs(R.x - e.x) > (e.w || 30) + 50 * s)){
              e.grazed = true; e.near = false;
              env.onGraze && env.onGraze(e);
            }
          }
        }
      } else if (e.kind === "laser"){
        e.y += (e.vy || 0) * dt;
        e.life -= dt;
        if (e.life <= 0){ e.gone = true; continue; }
        /* monsters only: a bolt hits the first creature it touches — big
           ones soak two shots — and dies with it, never hurting the ship */
        for (const m of this.ents){
          if (m.kind !== "mon" || m.dead) continue;
          const rr = e.r + m.r;
          if ((e.x - m.x) ** 2 + (e.y - m.y) ** 2 < rr * rr){
            e.dead = true;
            m.hp = (m.hp ?? 1) - 1;
            m.hitT = 0.18;
            if (m.hp <= 0){
              m.dead = true;
              env.onDie && env.onDie(m);
              env.onLaserHit && env.onLaserHit(m, true);
            } else {
              env.onLaserHit && env.onLaserHit(m, false);
            }
            break;
          }
        }
      }
    }
    /* cull in place: no per-frame array allocations; struck entities go too */
    for (let i = this.ents.length - 1; i >= 0; i--){
      const e = this.ents[i];
      if (e.dead || e.gone || !(e.y < vy1 + 160 && e.y > vy0 - 400 && e.x > vx0 - 160 && e.x < vx1 + 160))
        this.ents.splice(i, 1);
    }

    /* spawns gated by altitude: birds only where real birds fly, clouds up
       to the cloud deck (denser below CLOUD_LOW_ALT), aliens only in space.
       Everything enters through the sky band above the launch complex —
       `spawn: false` pauses bird and cloud spawning entirely (a re-docked
       pad stays quiet, so idling there never stacks a traffic jam above
       it) and the populations are capped (12 birds, 10 clouds — 16 in the
       launch deck, 24 aliens) so hovering can never accumulate them
       either. Through the countdown (cd > 0) the clouds keep coming and
       the birds hold until T-BIRD_AT */
    this.tBird -= dt; this.tCloud -= dt; this.tMon -= dt; this.tOrb -= dt;
    const spawnOn = env.spawn !== false;
    /* hover (no climb): nothing streams, so spawns cross the visible span;
       a climb streams them in from above the view top */
    const hover = Math.abs(climbPx) < 60;
    const birdsDue = cd <= 0 || cd <= BIRD_AT;
    if (this.birds && spawnOn && birdsDue && this.tBird <= 0 && alt < BIRD_ALT){
      let nb = 0; for (const e of this.ents) if (e.kind === "bird") nb++;
      if (nb < 12){
        this.tBird = rnd(0.35, 0.8);
        const fromLeft = Math.random() < 0.5;
        const flock = 2 + (Math.random() * 3 | 0);
        const r = Math.random();
        const variant = r < 0.55 ? 0 : r < 0.8 ? 1 : 2;
        for (let i = 0; i < flock && nb + i < 12; i++)
          this.spawnBird(vx0, vx1, vy0, vy1, i, fromLeft, hover, skyBot, s, variant);
      }
    }
    if (spawnOn && this.tCloud <= 0 && alt < CLOUD_ALT){
      let nc = 0; for (const e of this.ents) if (e.kind === "cloud") nc++;
      /* the launch sky is cloudier: a denser deck (faster arrivals, higher
         cap) up to CLOUD_LOW_ALT, thinning to the steady deck above */
      const low = alt < CLOUD_LOW_ALT;
      if (nc < (low ? 16 : 10)){
        this.tCloud = low ? rnd(0.3, 0.65) : rnd(0.7, 1.6);
        this.spawnCloud(vx0, vx1, vy0, vy1, hover, skyBot, s);
      }
    }
    if (spawnOn && cd <= 0 && !env.godActive){
      if (alt >= BALLOON_MIN_ALT && alt < BALLOON_MAX_ALT){
        this.tBalloon -= dt;
        if (this.tBalloon <= 0){
          let nbl = 0; for (const e of this.ents) if (e.kind === "balloon") nbl++;
          this.tBalloon = rnd(4.5, 7.5);
          if (nbl < 2) this.spawnBalloon(vx0, vx1, vy0, vy1, s, hover);
        }
      }
      if (alt >= UFO_MIN_ALT){
        this.tUfo -= dt;
        if (this.tUfo <= 0){
          let nu = 0; for (const e of this.ents) if (e.kind === "ufo") nu++;
          this.tUfo = alt >= GOD_ALT ? rnd(6.5, 11.5) : rnd(4.0, 6.8);
          if (nu < 2) this.spawnUfo(vx0, vx1, vy0, vy1, alt, s);
        }
      }
    }
    if (alt >= GOD_ALT && !env.godActive){
      if (env.debrisPhase){
        this.tSat -= dt; this.tDebris -= dt;
        if (this.tSat <= 0){
          let nsat = 0; for (const e of this.ents) if (e.kind === "satellite") nsat++;
          this.tSat = rnd(1.8, 3.2);
          if (nsat < 3) this.spawnSatellite(vx0, vx1, vy0, vy1, s);
        }
        if (this.tDebris <= 0){
          let nd = 0; for (const e of this.ents) if (e.kind === "debris") nd++;
          this.tDebris = rnd(0.9, 1.7);
          if (nd < 6) this.spawnDebris(vx0, vx1, vy0, vy1, s);
        }
      } else if (!env.debrisPhase && this.tMon <= 0){
        /* the field heats up with pressure: the arrival floor drops and the
           whole interval shrinks, so a long run faces an ever denser field —
           within the population cap, so density stays bounded */
        this.tMon = Math.max(0.45 / (1 + 0.5 * pressure),
                             1.5 - Math.max(0, alt - GOD_ALT) * 0.004 - speedKms * 0.02)
          / (1 + 0.3 * pressure);
        let nm = 0; for (const e of this.ents) if (e.kind === "mon") nm++;
        if (nm < MON_CAP)
          this.spawnMonster(vx0, vx1, vy0, vy1, speedKms, still, R.vx, pressure, s);
      }
      if (!env.debrisPhase && spawnOn){
        this.tSat -= dt; this.tDebris -= dt;
        if (this.tSat <= 0){
          let nsat = 0; for (const e of this.ents) if (e.kind === "satellite") nsat++;
          this.tSat = rnd(9, 15);
          if (nsat < 2) this.spawnSatellite(vx0, vx1, vy0, vy1, s);
        }
        if (this.tDebris <= 0){
          let nd = 0; for (const e of this.ents) if (e.kind === "debris") nd++;
          this.tDebris = rnd(6, 11);
          if (nd < 3) this.spawnDebris(vx0, vx1, vy0, vy1, s);
        }
      }
    }
    if (spawnOn && cd <= 0 && !env.godActive && this.tOrb <= 0 &&
        ((alt >= ORB_LOW_ALT && alt < GOD_ALT - 6) || alt >= GOD_ALT)){
      let no = 0; for (const e of this.ents) if (e.kind === "orb") no++;
      this.tOrb = alt >= GOD_ALT ? rnd(2.8, 4.6) : rnd(1.8, 3.0);
      if (no < ORB_CAP)
        this.spawnOrb(vx0, vx1, vy0, vy1, alt, env.hearts ?? 3, !!env.hasShield, pressure, s,
                      !!env.battleship, env.power ?? POWER_MAX);
    }
    /* the upgrade token: once earned, one waits on screen at a time — it
       never scrolls away, so the gate only ever spawns the first one */
    if (env.upgradeReady && !env.battleship && cd <= 0 && !env.godActive){
      this.tUpg -= dt;
      let has = false;
      for (const e of this.ents) if (e.kind === "orb" && e.sub === "upgrade") has = true;
      if (!has && this.tUpg <= 0){
        this.tUpg = rnd(10, 16);
        this.spawnUpgrade(vx0, vx1, vy0, vy1, s);
      }
    }
    if (spawnOn && cd <= 0 && !env.godActive && alt >= GOD_ALT){
      this.tComet -= dt;
      if (this.tComet <= 0){
        this.tComet = rnd(36, 52);
        this.spawnComet(vx0, vx1, vy0, vy1, s);
        env.onEvent && env.onEvent("comet");
      }
      if (pressure >= 0.45){
        this.tShower -= dt;
        if (this.tShower <= 0){
          this.tShower = rnd(38, 54);
          this.spawnMeteorShower(vx0, vx1, vy0, s);
          env.onEvent && env.onEvent("shower");
        }
      }
    }
    if (alt >= 45)
      for (let i = this.ents.length - 1; i >= 0; i--)
        if (this.ents[i].kind === "cloud") this.ents.splice(i, 1);
  }
}
