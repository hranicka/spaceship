import { rnd, MON_HUES, GOD_ALT } from "../config.js";

/* squared distance — compare against squared radii */
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/* world state: star field, entity pool, spawn timers. Everything streams
   with the signed climb rate, so falling reverts the climb and the screen
   travels back toward the pad. Visual particles live in the scene as
   Phaser emitters. */
export class World {
  constructor(){
    this.stars = [];
    for (let i = 0; i < 130; i++)
      this.stars.push({ x: Math.random(), y: Math.random(),
                        z: rnd(0.35, 1), s: rnd(1, 2.6), tw: Math.random() < 0.3 });
    this.ents = [];
    this.tBird = 1; this.tCloud = 2; this.tMon = 0;
    this.cloudSlow = 0;
    this.t = 0;
  }

  spawnBird(W, H){
    const fromLeft = Math.random() < 0.5;
    this.ents.push({ kind: "bird", x: fromLeft ? -40 : W + 40, y: rnd(-60, H * 0.5),
      vx: (fromLeft ? 1 : -1) * rnd(120, 220), vy: 0, r: 15,
      flap: Math.random() * 6, ph: 0, par: 0.9 });
  }
  spawnCloud(W){
    const puffs = [];
    const n = 3 + (Math.random() * 3 | 0);
    for (let i = 0; i < n; i++) puffs.push({ dx: rnd(-40, 40), dy: rnd(-16, 16), r: rnd(20, 34) });
    this.ents.push({ kind: "cloud", x: rnd(-80, W), y: -120, vx: rnd(-25, 25),
      vy: 0, r: rnd(38, 60), puffs, ph: 0, par: 0.6 });
  }
  /* aliens drop in from above and close faster the faster the ship flies */
  spawnMonster(W, speedKms){
    const big = Math.random() < 0.18;
    const type = ["drift", "hunter", "zig"][Math.random() * 3 | 0];
    this.ents.push({ kind: "mon", type, big,
      x: rnd(W * 0.32, W * 0.68), y: -60,
      vx: 0, vy: rnd(40, 120) + speedKms * 12 * (big ? 0.5 : 1),
      r: big ? 40 : 24, ph: Math.random() * 6.28,
      hue: MON_HUES[Math.random() * 4 | 0], par: 0.8 });
  }
  spawnBolt(x){
    this.ents.push({ kind: "bolt", x, y: -40, vy: 800, r: 12,
      warn: 0.7, seed: Math.random() * 10, ph: 0, par: 1 });
  }

  /* climbPx: signed world scroll (negative = climbing). env supplies the
     rocket, viewport and the hurt/poof callbacks. */
  update(dt, env){
    const { W, H, R, alt, climbPx } = env;
    this.t += dt;
    this.cloudSlow = Math.max(0, this.cloudSlow - this.cloudSlow * 1.5 * dt);

    /* stars: vertical stream + horizontal parallax against strafe speed */
    for (const s of this.stars){
      s.y += climbPx * s.z * 0.12 / H * dt;
      s.x -= R.vx * 0.02 * s.z * dt / 60;
      if (s.y > 1){ s.y -= 1; s.x = Math.random(); }
      if (s.y < 0){ s.y += 1; s.x = Math.random(); }
      if (s.x > 1) s.x -= 1;
      if (s.x < 0) s.x += 1;
    }

    const speedKms = Math.hypot(R.vx, R.vy) / 60;
    for (const e of this.ents){
      e.y += climbPx * dt * (e.par || 1);
      e.x += (e.vx || 0) * dt;
      e.ph += dt * 3;
      if (e.kind === "bird"){
        e.flap += dt * 10;
        if (dist2(e, R) < (e.r + 22) ** 2) env.onHurt("bird");
      } else if (e.kind === "cloud"){
        if (dist2(e, R) < (e.r + 24) ** 2){
          /* soft obstacle: one shove impulse on first touch plus a climb
             penalty while inside — never a continuous pin */
          if (!e.poofed){
            e.poofed = true;
            env.onPoof && env.onPoof(e.x, e.y);
            const dx = R.x - e.x, dy = R.y - e.y, d = Math.hypot(dx, dy) || 1;
            R.vx += dx / d * 160; R.vy += dy / d * 60;
          }
          this.cloudSlow = Math.min(180, this.cloudSlow + 600 * dt);
        }
      } else if (e.kind === "mon"){
        e.y += (e.vy || 0) * dt;
        if (e.type === "drift") e.x += Math.sin(e.ph) * (70 + speedKms * 18) * dt;
        else if (e.type === "zig")
          e.x += (Math.sin(e.ph * 2) > 0 ? 1 : -1) * (130 + speedKms * 12) * dt;
        else {
          /* hunters lead the ship: aim at where it will be */
          const tx = R.x + R.vx * 0.6;
          e.vx = Math.max(-220, Math.min(220, e.vx + Math.sign(tx - e.x) * 160 * dt));
        }
        if (dist2(e, R) < (e.r + 20) ** 2) env.onHurt("mon");
      } else if (e.kind === "bolt"){
        if (e.warn > 0){ e.warn -= dt; }
        else {
          e.y += e.vy * dt;
          if (R.y > e.y - 20 && R.y < e.y + 270 && Math.abs(R.x - e.x) < 30)
            env.onHurt("bolt");
        }
      }
    }
    this.ents = this.ents.filter(e => e.y < H + 160 && e.x > -160 && e.x < W + 160);

    /* spawns gated by altitude: birds in the lower atmosphere, clouds in
       the lower sky, aliens only in space */
    this.tBird -= dt; this.tCloud -= dt; this.tMon -= dt;
    if (this.tBird <= 0 && alt < 80){
      this.tBird = rnd(0.7, 1.5);
      this.spawnBird(W, H);
      if (alt > 25 && Math.random() < 0.6) this.spawnBird(W, H);
    }
    if (this.tCloud <= 0 && alt < 40){
      this.tCloud = rnd(1.6, 3.2);
      this.spawnCloud(W);
    }
    if (alt >= GOD_ALT && this.tMon <= 0){
      this.tMon = Math.max(0.45, 1.5 - Math.max(0, alt - GOD_ALT) * 0.004 - speedKms * 0.02);
      this.spawnMonster(W, speedKms);
    }
    if (alt >= 45) this.ents = this.ents.filter(e => e.kind !== "cloud");
  }
}