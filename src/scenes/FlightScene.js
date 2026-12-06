import Phaser from "phaser";
import { KM_PX, CAM, GOD_ALT, GOD_LINES, FONT, rnd, clamp, INK, WHITE, padCamY,
         SPOOL_START, SPOOL_TAU } from "../config.js";
import { makeRocket, stepRocket } from "../sim/physics.js";
import { World } from "../sim/world.js";
import {
  drawStars, drawGround, drawShip, drawShield, drawBird, drawCrewArm,
  drawCloud, drawMonster, drawBolt, drawGod,
} from "../render/art.js";
import { Sky } from "../render/sky.js";
import { SFX } from "../audio/sfx.js";
import { meta } from "../state.js";
import { showOverlay, setOverCard, updateHud, toggleHelp } from "../ui/hud.js";
import { onAction } from "../ui/actions.js";
import { touch } from "../ui/controls.js";

/* the whole flight: countdown, altitude-driven physics, world streaming,
   the god encounter — one continuous flight through a real, free sky */
export class FlightScene extends Phaser.Scene {
  constructor(){ super("Flight"); }

  create(){
    const W = this.scale.width, H = this.scale.height;
    this.run = {
      phase: "launch", t: 0, countdown: 5, time: 0, dist: 0, alt: 0, climb: 0,
      hearts: 3, shield: 0, invuln: 0,
      onPad: true, godSpent: false, dmgSide: 0,
      god: null, godTimer: 0, godPlan: "bolts", godFired: 0, godStep: 0,
      godBless: false,
      paused: false,
      groundY: H - 120, R: makeRocket(W, H),
    };
    this.world = new World();
    this.camOff = { x: 0, y: padCamY(H) };   // the shared pad framing
    /* the crew access arm: held against the hull until the first liftoff
       drops it (then it tumbles onto the table and fades for good) */
    this.arm = { held: true, y: 0, vy: 0, ang: 0, rv: 0, a: 1, landed: false };
    this.sky = new Sky(this);
    this.gSky = this.add.graphics().setDepth(1);   // stars + ground over the sky
    this.gEnt = this.add.graphics().setDepth(2);
    this.gShip = this.add.graphics().setDepth(3);
    this.gFx = this.add.graphics().setDepth(6);
    /* engine-native particles: gas puffs, cloud poofs, explosion debris */
    if (!this.textures.exists("puff")){
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 1); g.fillCircle(8, 8, 8);
      g.generateTexture("puff", 16, 16); g.destroy();
    }
    /* alien blood: a green goo blob (the Canvas renderer never tints, so
       the colour lives in the texture itself) */
    if (!this.textures.exists("goo")){
      const g = this.add.graphics();
      g.fillStyle(0x2e7d32, 1); g.fillCircle(8, 8, 8);
      g.fillStyle(0x66bb6a, 1); g.fillCircle(6, 6, 4);
      g.generateTexture("goo", 16, 16); g.destroy();
    }
    this.ePuff = this.add.particles(0, 0, "puff", {
      speed: { min: 60, max: 170 }, lifespan: 380,
      scale: { start: 0.5, end: 0 }, alpha: { start: 0.85, end: 0 },
      tint: 0xdfe8ee, emitting: false,
    }).setDepth(4);
    this.ePoof = this.add.particles(0, 0, "puff", {
      speed: { min: 30, max: 130 }, lifespan: 520,
      scale: { start: 1.2, end: 0 }, alpha: { start: 0.9, end: 0 },
      emitting: false,
    }).setDepth(4);
    this.eBoom = this.add.particles(0, 0, "puff", {
      speed: { min: 80, max: 640 }, lifespan: 900, gravityY: 240,
      /* constant size range: the Canvas renderer drops bursts whose scale
         interpolates from a min/max range, and it never tints — so debris
         is grey smoke that keeps its size and fades out via alpha */
      scale: { min: 0.5, max: 1.2 }, alpha: { start: 1, end: 0 },
      emitting: false,
    }).setDepth(5);
    /* the crushed side leaks: a thin grey stream from the cracked pod */
    this.eLeak = this.add.particles(0, 0, "puff", {
      speed: { min: 30, max: 85 }, lifespan: 260,
      scale: { start: 0.35, end: 0 }, alpha: { start: 0.55, end: 0 },
      tint: 0xb9c0c6, emitting: false,
    }).setDepth(4);
    /* feathers: a bird struck out of the sky bursts into a spray of falling
       feathers */
    this.eFeather = this.add.particles(0, 0, "puff", {
      speed: { min: 60, max: 230 }, lifespan: 700, gravityY: 150,
      scale: { start: 0.45, end: 0 }, alpha: { start: 0.9, end: 0 },
      tint: 0xf4f4f4, emitting: false,
    }).setDepth(4);
    /* alien blood: a struck monster bursts into green goo */
    this.eGoo = this.add.particles(0, 0, "goo", {
      speed: { min: 60, max: 320 }, lifespan: 800, gravityY: 300,
      scale: { min: 0.5, max: 1.1 }, alpha: { start: 1, end: 0 },
      emitting: false,
    }).setDepth(5);
    this.shipLabel = this.add.text(0, 0, "NAŠE", {
      fontFamily: FONT, fontSize: "9px", fontStyle: "bold",
      color: "#ffffff",
    }).setOrigin(0.5).setDepth(7);
    this.countText = this.add.text(0, 0, "", {
      fontFamily: FONT, fontSize: "110px", fontStyle: "bold",
      color: "#ffffff", stroke: "#2b1d0e", strokeThickness: 10,
    }).setOrigin(0.5).setVisible(false).setDepth(8);
    this.bubble = this.add.text(0, 0, "", {
      fontFamily: FONT, fontSize: "17px", fontStyle: "bold",
      color: "#2b1d0e", backgroundColor: "#ffffff", padding: { x: 12, y: 8 },
    }).setOrigin(0.5, 0).setVisible(false).setDepth(9);
    this.gBub = this.add.graphics().setDepth(10);   // ink border + tail
    showOverlay(null);
    this.keys = this.input.keyboard.addKeys(
      "W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,P,M,H,R");
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;             // holding M/P/R must not spam toggles
      SFX.ensure();
      if (e.code === "KeyM") this.onAction("mute");
      else if (e.code === "KeyH") this.onAction("help");
      else if (e.code === "KeyP") this.onAction("pause");
      else if (e.code === "KeyR") this.onAction("restart");
    });
    this.lastInput = { left: false, right: false, burn: false, reverse: false, boost: false };
    this.clLabel = null;          // countdown label cache (fresh text each run)
    this.thrustSm = 0;            // the flame starts cold on every run
    this.offAction = onAction(a => this.onAction(a));
    this.events.once("shutdown", () => this.offAction());
  }

  /* one handler for keyboard, utility buttons and overlay taps */
  onAction(a){
    if (a === "pause"){
      if (this.run.phase !== "launch") return;
      this.run.paused = !this.run.paused;
      if (this.run.paused) SFX.update(0, 0, 0, false);
    }
    else if (a === "mute") SFX.toggleMute();
    else if (a === "help") toggleHelp();
    else if (a === "restart") this.scene.restart();
  }

  /* ---------------- simulation ---------------- */
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    const W = this.scale.width, H = this.scale.height;
    const run = this.run, R = run.R;
    if (!run.paused && run.phase !== "over"){
      if (run.phase === "dying"){
        /* the wreck's explosion plays out before the card comes up */
        run.dieT -= dt;
        if (run.dieT <= 0) this.gameOver(run.dieMsg);
      } else {
        run.invuln = Math.max(0, run.invuln - dt);
        run.shield = Math.max(0, run.shield - dt);
        run.t += dt;
        /* the score is flown time and flown distance: not on the pad, not
           during the countdown */
        if (!run.onPad && run.countdown <= 0){
          run.time += dt;
          run.dist += Math.hypot(R.vx, R.vy) / 60 * dt;   // km on the game scale
        }
        /* keyboard and on-screen touch controls merge into one input state
           (reused object: no per-frame allocation) */
        const input = this.lastInput;
        input.left = this.keys.LEFT.isDown || this.keys.A.isDown || touch.left;
        input.right = this.keys.RIGHT.isDown || this.keys.D.isDown || touch.right;
        input.burn = this.keys.UP.isDown || this.keys.W.isDown || touch.burn;
        input.reverse = this.keys.DOWN.isDown || this.keys.S.isDown || touch.reverse;
        input.boost = this.keys.SHIFT.isDown || touch.boost;
        this.stepLaunch(dt, W, H, input);
      }
    }
    /* camera: platformer dead-zone follow — the ship roams a central zone
       while the camera holds still, and glides after it outside the zone */
    this.stepCamera(dt, W, H);
    /* flame follows the spooled throttle strictly — no burn, no flame; it
       eases so throttle changes never snap, and settles to exactly zero
       when cold */
    const inp = this.lastInput;
    const target = !run.paused && run.phase !== "over" && inp.burn
      ? (inp.boost ? 1.6 : 1.15) * run.R.m : 0;
    const prev = this.thrustSm === undefined ? target : this.thrustSm;
    this.thrustSm = prev + (target - prev) * Math.min(1, 10 * dt);
    if (target === 0 && this.thrustSm < 0.02) this.thrustSm = 0;
    this.render(W, H);
    updateHud(run);
  }

  stepLaunch(dt, W, H, input){
    const run = this.run, R = run.R;
    /* derived ground line: the true distance below the ship — background,
       V/S and ALT always agree with it */
    run.groundY = (run.onPad ? H - 196 : R.y) + 76 + run.alt * KM_PX;
    /* the last heart crushes one side for good: pick it once */
    if (run.hearts === 1 && !run.dmgSide) run.dmgSide = Math.random() < 0.5 ? -1 : 1;

    if (run.countdown > 0){
      const prev = Math.ceil(run.countdown);
      run.countdown -= dt;
      if (Math.ceil(run.countdown) !== prev) SFX.beep(run.countdown <= 3);
      R.vx = 0; R.vy = 0; R.rv = 0;
      R.y = run.groundY - 76;
      run.climb = 0;
      /* pre-spool: holding burn through the countdown spins the engines up
         to match the sound already playing — at T-0 thrust answers the roar;
         released, they settle back to the ignition-ready spool */
      const mt = input.burn ? 1 : SPOOL_START;
      R.m += (mt - R.m) * (1 - Math.exp(-dt / SPOOL_TAU));
      /* hold-down on the pad: engines stay cold until the player burns */
      SFX.update(input.burn ? (input.boost ? 1.6 : 1.15) * R.m : 0, 1, 0, false);
      return;
    }

    const C = stepRocket(R, input, run.alt, dt, this.dmgView(run));

    /* thruster gas: strafe puffs leave the nozzle opposite the push;
       the retro fires visible cones out of the front (nose) nozzles */
    if (input.left) this.strafePuff(1);
    if (input.right) this.strafePuff(-1);
    if (input.reverse) this.revPuff();
    if (run.hearts === 1 && run.dmgSide) this.leakPuff();

    if (run.onPad){
      /* pad friction + hold-down clamps: a docked rocket cannot slide or
         rotate — leaning on the pad is physically impossible — and it only
         releases straight up once thrust beats gravity */
      R.vx = 0; R.vy = 0; R.rv = 0;
      R.ang += (0 - R.ang) * Math.min(1, 10 * dt);
      R.x = clamp(R.x, 50, W - 50);
      R.y = run.groundY - 76;
      run.climb = 0;
      const lift = input.burn ? C.ACC * (input.boost ? 1.7 : 1) * R.m * Math.cos(R.ang) : 0;
      if (lift > C.G * 1.02){ run.onPad = false; SFX.ignition(); this.dropArm(); }
    } else {
      R.x += R.vx * dt;
      R.y += R.vy * dt;
      /* the scroll IS the ship's vertical motion: climbing streams the world
         down, falling streams it up, and with no vertical speed nothing in
         the background moves — like reality. Clouds slow the climb from
         inside */
      run.climb = -R.vy - this.world.cloudSlow;
    }

    this.stepStatics();
    this.stepArm(dt);
    this.stepGod(dt, H);

    const sc = this.cameras.main.scrollX, scy = this.cameras.main.scrollY;
    this.world.update(dt, {
      W, H, R, alt: run.alt, climbPx: run.climb, groundY: run.groundY,
      vx0: sc - 80, vx1: sc + W + 80,
      vy0: scy, vy1: scy + H,
      spawn: !run.onPad,
      onHurt: kind => this.hurt(kind),
      onPoof: (x, y) => { SFX.poof(); this.ePoof.explode(8, x, y); },
      /* a struck bird or monster dies: its cry and a burst in its place */
      onDie: e => {
        if (e.kind === "bird"){ SFX.cheep(); this.eFeather.explode(16, e.x, e.y); }
        else { SFX.squeal(); this.eGoo.explode(e.big ? 26 : 16, e.x, e.y); }
      },
    });
    run.alt += run.climb * dt / KM_PX;
    /* the ground is real: sink onto it with speed and the run ends as a
       crash landing — a heart, and the ship goes back on the pad */
    if (run.alt < 0){
      run.alt = 0;
      if (!run.onPad && R.vy > 0) this.crashLanding();
    }
    const density = C.d;
    /* engine sound follows the spooled throttle strictly — coasting is silent
       apart from the airspeed-driven wind layer; boost raises both */
    const thrust = input.burn ? (input.boost ? 1.6 : 1.15) * R.m : 0;
    SFX.update(thrust, density, Math.hypot(R.vx, R.vy), !run.onPad);
    if (run.alt >= GOD_ALT && !run.godSpent){ run.godSpent = true; this.beginGod(); }
  }

  /* strafe gas: cone from the nozzle opposite the strafe, sprayed away from
     it (ops.angle is the EmitterOp; emitter.angle is not) */
  strafePuff(side){
    if (Math.random() < 0.7){
      const deg = side > 0 ? 0 : 180;
      this.ePuff.ops.angle.start = deg - 24;
      this.ePuff.ops.angle.end = deg + 24;
      this.ePuff.emitParticleAt(this.run.R.x + side * 26, this.run.R.y + 4, 1);
    }
  }

  /* retro gas: front nozzles spray along the nose direction */
  revPuff(){
    if (Math.random() < 0.7){
      const R = this.run.R;
      const nx = Math.sin(R.ang), ny = -Math.cos(R.ang);
      const deg = Math.atan2(ny, nx) * 180 / Math.PI;
      this.ePuff.ops.angle.start = deg - 20;
      this.ePuff.ops.angle.end = deg + 20;
      this.ePuff.emitParticleAt(R.x + nx * 30, R.y + ny * 30, 1);
    }
  }

  /* the crushed side's cracked pod leaks gas outward — always, while the
     last heart holds */
  leakPuff(){
    const R = this.run.R, s = this.run.dmgSide, a = R.ang;
    const lx = s * 32, ly = 9;
    const wx = R.x + lx * Math.cos(a) - ly * Math.sin(a);
    const wy = R.y + lx * Math.sin(a) + ly * Math.cos(a);
    if (Math.random() < 0.55){
      const deg = (s > 0 ? 0 : 180) + a * 180 / Math.PI;
      this.eLeak.ops.angle.start = deg - 18;
      this.eLeak.ops.angle.end = deg + 18;
      this.eLeak.emitParticleAt(wx, wy, 1);
    }
  }

  /* the damage view shared by physics and renderer: three hearts pristine,
     two bold scratches, one the scratches plus a crushed leaking side */
  dmgView(run){
    const d = this.dmgV || (this.dmgV = { level: 0, side: 0 });
    d.level = run.hearts >= 3 ? 0 : run.hearts === 2 ? 1 : 2;
    d.side = d.level === 2 ? run.dmgSide : 0;
    return d;
  }

  /* platformer camera: a dead zone around the screen centre. Inside it the
     camera holds still and the ship roams free; outside it the camera glides
     after the ship toward the position that re-frames it at the zone edge —
     an exponential ease (rate scaled to the viewport, so the steady-state
     lag of a sustained climb never pushes the ship off screen). Corners are
     just both axes easing at once: no walls, no snaps, and the flight itself
     is never touched */
  stepCamera(dt, W, H){
    const run = this.run, R = run.R;
    const cam = this.camOff;
    /* docked: hold the pad framing — the ship rests on the dead zone's
       bottom edge, so liftoff starts with the camera already in place and
       never pans; a resize re-frames live */
    if (run.onPad){
      cam.x = 0;
      cam.y = R.y - H * CAM.y1;
      this.cameras.main.setScroll(cam.x, cam.y);
      return;
    }
    const kx = 1 - Math.exp(-5 * dt);
    const ky = 1 - Math.exp(-Math.max(4.5, 3600 / H) * dt);
    /* lateral: dead zone with a small velocity lead so the view looks ahead */
    const lead = clamp(R.vx * 0.10, -30, 30);
    const zx0 = W * CAM.x0 + lead, zx1 = W * CAM.x1 + lead;
    const sx = R.x - cam.x;
    let tx = cam.x;
    if (sx < zx0) tx = R.x - zx0;
    else if (sx > zx1) tx = R.x - zx1;
    /* vertical: dead zone, ease keeps a climbing ship framed near the top
       edge and a diving ship near the bottom one */
    const zy0 = H * CAM.y0, zy1 = H * CAM.y1;
    const sy = R.y - cam.y;
    let ty = cam.y;
    if (sy < zy0) ty = R.y - zy0;
    else if (sy > zy1) ty = R.y - zy1;
    cam.x += (tx - cam.x) * kx;
    cam.y += (ty - cam.y) * ky;
    this.cameras.main.setScroll(cam.x, cam.y);
  }

  /* the god encounter: he descends, holds the climb below his cloud throne
     and follows the ship across the sky, speaks, throws dodgeable bolts the
     moment the speech is done — and a blessed visit crowns the volley with
     the blessing line — then departs upward; flight resumes */
  stepGod(dt, H){
    const run = this.run, g = run.god;
    if (!g) return;
    const R = run.R;
    /* the act: four speech lines (1.5 s each), the warned volley right after
       the speech, the blessing line + shield after the volley on blessed
       visits, then departure */
    const blessAt = 9.8;
    const end = run.godBless ? blessAt + 2 : 10.7;
    if (run.godTimer < end){
      run.godTimer += dt;
      /* he follows the ship: the throne eases horizontally onto the rocket,
         so wherever the ship roams the god keeps its place above it */
      g.x += (R.x - g.x) * Math.min(1, dt * 3);
      /* he holds his throne at 16 % of the *view*, so he stays framed while
         the camera glides; the divine ceiling a throne-width below him keeps
         the ship at a clear distance — eased down, a soft press, never a
         slam, and the flight stays fully controllable */
      const throne = this.cameras.main.scrollY + H * 0.16;
      g.y += (throne - g.y) * Math.min(1, dt * 1.6);
      const ceil = g.y + 300;
      if (R.y < ceil){
        R.vy *= Math.exp(-6 * dt);
        R.y += (ceil - R.y) * Math.min(1, 4 * dt);
      }
      /* the speech: the four opening lines, then — on a blessed visit — the
         blessing line once the volley is loose */
      const line = GOD_LINES[run.godBless && run.godTimer >= blessAt ? 4
        : Math.min(3, Math.floor(run.godTimer / 1.5))];
      /* bubble under the cloud throne, tail pointing up at the god;
         hidden until he has descended into view (screen space) */
      const vis = g.y - this.cameras.main.scrollY > 40;
      if (run.godLine !== line){          // new line: pop the bubble in
        run.godLine = line;
        this.bubble.setScale(0.82);
      }
      this.bubble.setScale(this.bubble.scaleX + (1 - this.bubble.scaleX) * Math.min(1, 10 * dt));
      this.bubble.setVisible(vis).setPosition(g.x, g.y + 72).setText(line);
      /* classic bubble look: ink border + upward tail */
      this.gBub.clear();
      if (vis){
        const b = this.bubble;
        this.gBub.lineStyle(5, INK, 1);
        this.gBub.strokeRect(b.x - b.width / 2, b.y, b.width, b.height);
        this.gBub.fillStyle(WHITE, 1);
        this.gBub.fillTriangle(b.x - 9, b.y + 3, b.x + 9, b.y + 3, b.x, b.y - 15);
      }
      /* the storm always comes — and only once the speech is done: six
         warned shots with lead on the ship, each with a divine zap */
      this.world.tMon = Math.max(this.world.tMon, 2);   // field silent while he holds the stage
      const shots = [6.0, 6.7, 7.4, 8.1, 8.8, 9.5];
      while (run.godFired < shots.length && run.godTimer >= shots[run.godFired]){
        this.world.spawnBolt(R.x + R.vx * 0.35 + rnd(-40, 40),
                             this.cameras.main.scrollY);
        SFX.bolt();
        run.godFired++;
      }
      if (run.godBless && run.godTimer >= blessAt && run.godStep === 0){
        run.godStep = 1; run.shield = 8;
        SFX.bless(); this.cameras.main.flash(200, 255, 255, 255);
      }
    } else {
      /* departure: he rises and fades while the climb simply continues;
         the alien field wakes only a few seconds after he is gone */
      this.world.tMon = 3;
      g.y -= 240 * dt; g.alpha -= dt * 0.7;
      if (g.alpha <= 0) run.god = null;
      this.bubble.setVisible(false);
      this.gBub.clear();
    }
  }

  beginGod(){
    const run = this.run;
    run.godStep = 0; run.godTimer = 0; run.godFired = 0;
    run.godBless = Math.random() < 0.5;
    run.godPlan = run.godBless ? "bolts+bless" : "bolts";
    /* he appears straight above the ship, not above the view */
    run.god = { x: run.R.x, y: this.cameras.main.scrollY - 170, alpha: 1 };
    this.world.ents = this.world.ents.filter(e => e.kind === "cloud");
    this.world.tMon = 6;      // no alien drops while the god holds the stage
  }

  hurt(kind){
    const run = this.run;
    if (run.invuln > 0 || run.phase === "over" || run.phase === "dying") return;
    if (run.shield > 0){
      run.shield = 0; run.invuln = 1.2;
      SFX.bless(); this.cameras.main.flash(180, 255, 255, 255);
      return;
    }
    run.hearts--; run.invuln = 2;
    SFX.hit();
    this.cameras.main.shake(200, 0.012);
    if (run.hearts <= 0) this.die();
  }

  /* the last heart: the ship comes apart — boom, flash and shake — and the
     game-over card follows only once the explosion has played out */
  die(msg){
    const run = this.run;
    if (run.phase === "dying" || run.phase === "over") return;
    run.phase = "dying";
    run.dieT = 1.4; run.dieMsg = msg;
    SFX.boom();
    SFX.update(0, 0, 0, false);    // engine and wind fade under the boom
    this.eBoom.explode(90, run.R.x, run.R.y);
    this.cameras.main.flash(420, 255, 255, 255);
    this.cameras.main.shake(450, 0.032);
    this.bubble.setVisible(false);
    this.gBub.clear();
  }

  /* touching the ground with sink speed: a crash landing — one heart and the
     ship goes back on the pad to be reflown; a shield bounces it off instead */
  crashLanding(){
    const run = this.run, R = run.R;
    if (run.invuln > 0 || run.phase === "over") return;
    if (run.shield > 0){
      run.shield = 0; run.invuln = 1.2; R.vy = -260;
      SFX.bless(); this.cameras.main.flash(180, 255, 255, 255);
      return;
    }
    run.hearts--; run.invuln = 2;
    SFX.hit();
    this.cameras.main.shake(300, 0.02);
    this.eBoom.explode(30, R.x, R.y);
    if (run.hearts <= 0){ this.die("CRASH LANDING"); return; }
    const W = this.scale.width, H = this.scale.height;
    run.onPad = true;
    R.x = W / 2; R.vx = 0; R.vy = 0; R.rv = 0; R.ang = 0;
    R.m = SPOOL_START; R.g = 0;               // engines re-ignite cold on the pad
    R.y = H - 196;                       // the pad rest spot, world origin frame
    /* the reflown ship gets its crew arm back on the tower */
    const a = this.arm;
    a.held = true; a.a = 1; a.landed = false;
    /* cut the camera back to the pad framing — the world below is thousands
       of px up, and the flash/shake/boom hide the cut */
    this.camOff.x = 0; this.camOff.y = padCamY(H);
  }

  /* the first liftoff drops the crew arm: it tumbles down onto the launch
     table, settles flat and fades out — gone for the rest of the run */
  dropArm(){
    const a = this.arm;
    a.held = false; a.y = this.run.groundY - 100;
    a.vy = -30; a.landed = false;
    a.rv = rnd(2.2, 3.6) * (Math.random() < 0.5 ? -1 : 1);
  }

  stepArm(dt){
    const a = this.arm;
    if (a.held || a.a <= 0) return;
    const rest = this.run.groundY - 30;      // arm centre lying on the table
    if (!a.landed){
      a.vy += 520 * dt;
      a.y = Math.min(rest, a.y + a.vy * dt);
      a.ang += a.rv * dt;
      if (a.y >= rest){ a.landed = true; a.vy = 0; }
    } else {
      a.ang += (0 - a.ang) * Math.min(1, 8 * dt);
      a.a = Math.max(0, a.a - dt * 1.1);
    }
  }

  /* launch-site solids: flag pole, tower legs and the launch table are real
     obstacles — the ship bounces off them (restitution 0.35 + thud). The
     table's top is the crash landing's business (the ground recedes with
     altitude, so a full touchdown is a crash, not a bounce), leaving it
     only shallow side skims */
  stepStatics(){
    const run = this.run, R = run.R;
    if (run.onPad) return;
    const gy = run.groundY, px = this.scale.width / 2, r = 30;
    const bounce = (nx, ny) => {
      const vn = R.vx * nx + R.vy * ny;
      if (vn < 0){
        R.vx -= 1.35 * vn * nx; R.vy -= 1.35 * vn * ny;
        SFX.thud();
        this.cameras.main.shake(120, 0.006);
      }
    };
    const solid = (x0, y0, x1, y1) => {
      const cx = clamp(R.x, x0, x1), cy = clamp(R.y, y0, y1);
      const dx = R.x - cx, dy = R.y - cy, d2 = dx * dx + dy * dy;
      if (d2 >= r * r) return;
      if (d2 === 0){ R.x = x0 - r; bounce(-1, 0); return; }
      const d = Math.sqrt(d2);
      R.x = cx + dx / d * r; R.y = cy + dy / d * r;
      bounce(dx / d, dy / d);
    };
    if (R.y > gy - 26 && R.y < gy + 10){          // launch table, side skims
      const pl = R.x + r - (px - 170), pr = (px + 170) - (R.x - r);
      if (pl > 0 && pl < 26 && R.vx >= 0){ R.x = px - 170 - r; bounce(-1, 0); }
      else if (pr > 0 && pr < 26 && R.vx <= 0){ R.x = px + 170 + r; bounce(1, 0); }
    }
    if (this.scale.width >= 640) solid(px - 219, gy - 152, px - 212, gy);
    solid(px + 56, gy - 366, px + 66, gy - 26);     // tower legs
    solid(px + 120, gy - 366, px + 130, gy - 26);
  }

  gameOver(msg){
    const run = this.run;
    run.phase = "over";
    run.god = null;                       // no frozen god behind the card
    this.bubble.setVisible(false);
    this.gBub.clear();
    /* failure goes fully silent: loops and one-shots alike stop dead */
    SFX.kill();
    const newBest = meta.submit(run.time, run.dist);
    this.scene.start("Over", {
      title: msg || (newBest ? "NEW BEST!" : "GAME OVER"),
      time: run.time,
      dist: run.dist,
      score: meta.score(run.time, run.dist),
    });
  }

  /* ---------------- rendering ---------------- */
  render(W, H){
    const run = this.run, R = run.R;
    const sc = this.cameras.main.scrollX, scy = this.cameras.main.scrollY;
    this.sky.update(W, H, run.alt, sc, scy);
    this.gSky.clear();
    drawStars(this.gSky, this.world.stars, W, H,
              clamp((run.alt - 45) / 40, 0, 1), run.t, sc, scy);
    drawGround(this.gSky, W, H, run.groundY, sc, scy);

    this.gEnt.clear();
    for (const e of this.world.ents){
      if (e.kind === "bird") drawBird(this.gEnt, e);
      else if (e.kind === "cloud") drawCloud(this.gEnt, e);
      else if (e.kind === "mon") drawMonster(this.gEnt, e, R.x, R.y, run.t);
      else if (e.kind === "bolt") drawBolt(this.gEnt, e, run.t, H);
    }
    if (run.god) drawGod(this.gEnt, run.god, run.t);
    /* the crew arm rides the entity layer: held against the hull while
       docked, tumbling once the first liftoff drops it */
    const arm = this.arm;
    if (arm.held) drawCrewArm(this.gEnt, W / 2 + 38, run.groundY - 100, 0, 1);
    else if (arm.a > 0) drawCrewArm(this.gEnt, W / 2 + 38, arm.y, arm.ang, arm.a);

    const sx = R.x, sy = R.y;
    const thrust = this.thrustSm === undefined ? 0 : this.thrustSm;
    /* the wreck is gone: once the ship has exploded, only the debris shows */
    const wreck = run.phase === "dying";
    this.gShip.setVisible(!wreck);
    this.shipLabel.setVisible(!wreck);
    this.gShip.clear();
    this.gShip.setPosition(sx, sy).setRotation(R.ang);
    /* hit feedback: a soft pulse, not a square-wave strobe */
    this.gShip.alpha = run.invuln > 0 ? 0.55 + 0.3 * Math.sin(run.t * 18) : 1;
    /* the hull is drawn from the live run, every frame — even through the
       countdown, when no physics step runs, a restart shows a pristine ship */
    drawShip(this.gShip, thrust, run.t, this.dmgView(run));
    if (run.shield > 0) drawShield(this.gShip, run.t);
    this.shipLabel.setPosition(sx - Math.sin(R.ang) * 29.4, sy + Math.cos(R.ang) * 29.4)
      .setRotation(R.ang);

    this.gFx.clear();
    if (run.countdown > 0 && run.phase === "launch"){
      /* countdown scales down on small / landscape viewports; screen-space,
         so it follows the camera scroll back to viewport centre */
      const cx = W / 2 + this.cameras.main.scrollX;
      const cy = H * 0.34 + this.cameras.main.scrollY;
      const cs = Math.min(1, W / 760, H / 620);
      const pop = 1 + Math.max(0, (run.countdown % 1) - 0.8) * 1.2;
      /* the label only changes once per second: no per-frame text relayout */
      const lbl = "T-" + Math.max(1, Math.ceil(run.countdown));
      if (this.clLabel !== lbl){ this.clLabel = lbl; this.countText.setText(lbl); }
      this.countText.setVisible(true)
        .setPosition(cx, cy)
        .setScale(cs * pop);
      const frac = run.countdown / 5;
      const bw = Math.min(420, W * 0.84);
      this.gFx.fillStyle(0x2b1d0e, 0.6); this.gFx.fillRect(cx - bw / 2, cy + 80, bw, 18);
      this.gFx.fillStyle(0xffd23f, 1); this.gFx.fillRect(cx - bw / 2 + 6, cy + 84, (bw - 12) * frac, 10);
    } else this.countText.setVisible(false);
  }
}