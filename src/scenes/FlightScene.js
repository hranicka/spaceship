import Phaser from "phaser";
import { KM_PX, BOX, GOD_ALT, GOD_LINES, rnd, clamp, INK, WHITE } from "../config.js";
import { makeRocket, stepRocket } from "../sim/physics.js";
import { World } from "../sim/world.js";
import {
  drawSky, drawStars, drawGround, drawShip, drawShield, drawBird,
  drawCloud, drawMonster, drawBolt, drawGod,
} from "../render/art.js";
import { SFX } from "../audio/sfx.js";
import { meta } from "../state.js";
import { showOverlay, setOverCard, updateHud, toggleHelp } from "../ui/hud.js";

/* the whole flight: countdown, altitude-driven physics, world streaming,
   the god encounter, wrecks and mission failure — one continuous climb */
export class FlightScene extends Phaser.Scene {
  constructor(){ super("Flight"); }

  create(){
    const W = this.scale.width, H = this.scale.height;
    this.run = {
      phase: "launch", t: 0, countdown: 5, time: 0, alt: 0,
      hearts: 3, shield: 0, invuln: 0,
      onPad: true, lifted: false, godSpent: false,
      god: null, godTimer: 0, godPlan: "bolts", godFired: 0, godStep: 0,
      paused: false, impactT: 0,
      groundY: H - 120, R: makeRocket(W, H),
    };
    this.world = new World();
    this.gSky = this.add.graphics().setDepth(0);
    this.gEnt = this.add.graphics().setDepth(1);
    this.gShip = this.add.graphics().setDepth(2);
    this.gFx = this.add.graphics().setDepth(5);
    /* engine-native particles: gas puffs, cloud poofs, explosion debris */
    if (!this.textures.exists("puff")){
      const g = this.add.graphics();
      g.fillStyle(0xffffff, 1); g.fillCircle(8, 8, 8);
      g.generateTexture("puff", 16, 16); g.destroy();
    }
    this.ePuff = this.add.particles(0, 0, "puff", {
      speed: { min: 60, max: 170 }, lifespan: 380,
      scale: { start: 0.5, end: 0 }, alpha: { start: 0.85, end: 0 },
      tint: 0xdfe8ee, emitting: false,
    }).setDepth(3);
    this.ePoof = this.add.particles(0, 0, "puff", {
      speed: { min: 30, max: 130 }, lifespan: 520,
      scale: { start: 1.2, end: 0 }, alpha: { start: 0.9, end: 0 },
      emitting: false,
    }).setDepth(3);
    this.eBoom = this.add.particles(0, 0, "puff", {
      speed: { min: 80, max: 520 }, lifespan: 900, gravityY: 240,
      scale: { start: { min: 0.5, max: 1.2 }, end: 0 }, alpha: { start: 1, end: 0 },
      tint: [0xff8c1a, 0xffd23f, 0x9a9a9a, 0xe8e8e8], emitting: false,
    }).setDepth(4);
    this.shipLabel = this.add.text(0, 0, "NASA", {
      fontFamily: "Arial, sans-serif", fontSize: "9px", fontStyle: "bold",
      color: "#ffffff",
    }).setOrigin(0.5).setDepth(5);
    this.countText = this.add.text(0, 0, "", {
      fontFamily: "'Courier New', monospace", fontSize: "110px", fontStyle: "bold",
      color: "#ffffff", stroke: "#2b1d0e", strokeThickness: 10,
    }).setOrigin(0.5).setVisible(false).setDepth(6);
    this.bubble = this.add.text(0, 0, "", {
      fontFamily: "'Comic Sans MS', cursive", fontSize: "17px", fontStyle: "bold",
      color: "#2b1d0e", backgroundColor: "#ffffff", padding: { x: 12, y: 8 },
    }).setOrigin(0.5, 0).setVisible(false).setDepth(7);
    this.gBub = this.add.graphics().setDepth(8);   // ink border + tail
    showOverlay(null);
    this.keys = this.input.keyboard.addKeys(
      "W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,P,M,H,R");
    this.input.keyboard.on("keydown", e => {
      SFX.ensure();
      if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "KeyH") toggleHelp();
      else if (e.code === "KeyP" && this.run.phase === "launch"){
        this.run.paused = !this.run.paused;
        if (this.run.paused) SFX.update(0, 0, 0, false);
      }
      else if (e.code === "KeyR") this.scene.restart();
    });
  }

  /* ---------------- simulation ---------------- */
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    const W = this.scale.width, H = this.scale.height;
    const run = this.run, R = run.R;
    if (!run.paused && run.phase !== "over"){
      run.invuln = Math.max(0, run.invuln - dt);
      run.shield = Math.max(0, run.shield - dt);
      run.t += dt;
      /* the score is flown time: not on the pad, not during the countdown */
      if (!run.onPad && run.countdown <= 0) run.time += dt;
      const input = {
        left: this.keys.LEFT.isDown || this.keys.A.isDown,
        right: this.keys.RIGHT.isDown || this.keys.D.isDown,
        burn: this.keys.UP.isDown || this.keys.W.isDown,
        reverse: this.keys.DOWN.isDown || this.keys.S.isDown,
        boost: this.keys.SHIFT.isDown,
      };
      this.stepLaunch(dt, W, H, input);
    }
    this.render(W, H);
    updateHud(run);
  }

  stepLaunch(dt, W, H, input){
    const run = this.run, R = run.R;
    /* derived ground line: the true distance below the ship */
    run.groundY = (run.onPad ? H - 196 : R.y) + 76 + run.alt * KM_PX;

    if (run.countdown > 0){
      const prev = Math.ceil(run.countdown);
      run.countdown -= dt;
      if (Math.ceil(run.countdown) !== prev) SFX.beep(run.countdown <= 3);
      R.vx = 0; R.vy = 0; R.rv = 0;
      R.y = run.groundY - 76;
      SFX.update(0.6, 0, 0, false);
      return;
    }
    if (run.impactT > 0){
      run.impactT -= dt;
      if (run.impactT <= 0) this.relaunch(W, H);
      return;
    }

    const C = stepRocket(R, input, run.alt, dt);

    /* side-thruster gas: visible puffs on the opposite side of the burn */
    const rx = Math.cos(R.ang), ry = Math.sin(R.ang);
    if (input.left) this.rcsPuff(rx, ry, 1);
    if (input.right) this.rcsPuff(rx, ry, -1);

    if (run.onPad){
      /* pad friction: docked ships cannot slide or fly */
      R.vx = 0; R.vy = 0;
      R.x = clamp(R.x, 50, W - 50);
      R.y = run.groundY - 76;
      if (input.burn && Math.cos(R.ang) < 0.8){ this.wreck(); return; }
      const lift = input.burn ? C.ACC * (input.boost ? 1.7 : 1) * Math.cos(R.ang) : 0;
      if (lift > C.G * 1.02) run.onPad = false;
    } else {
      R.x += R.vx * dt;
      R.y += R.vy * dt;
      /* the central play box takes over once the ship is really airborne */
      if (!run.lifted && run.alt > 0.4) run.lifted = true;
      if (run.lifted){
        this.holdInBox();
        if (run.alt <= 0){ this.missionFail(); return; }
      } else if (run.alt <= 0 && R.vy > 40){
        /* touchdown before the box takes over: upright and gentle re-docks
           on the pad, tilted or fast wrecks */
        if (Math.cos(R.ang) > 0.8 && R.vy < 260){
          run.onPad = true;
          R.vx = 0; R.vy = 0; R.ang = 0; R.rv = 0;
        } else this.wreck();
        return;
      }
    }

    this.stepGod(dt, H);

    /* signed scroll: climbing streams the world down, falling reverts it */
    const climbPx = R.vy < 0 ? -R.vy - this.world.cloudSlow : -R.vy;
    run.alt = Math.max(0, run.alt + climbPx * dt / KM_PX);

    this.world.update(dt, {
      W, H, R, alt: run.alt, climbPx,
      onHurt: kind => this.hurt(kind),
      onPoof: (x, y) => { SFX.poof(); this.ePoof.explode(8, x, y); },
    });
    const density = C.d;
    const thrust = input.burn ? (input.boost ? 1.6 : 1.15)
                              : (run.onPad ? 0.3 : 0.45);
    SFX.update(thrust, density, Math.hypot(R.vx, R.vy), !run.onPad);
    if (run.alt >= GOD_ALT && !run.godSpent){ run.godSpent = true; this.beginGod(W); }
  }

  /* one gas puff per frame-ish while a side thruster fires: emitted at
     the nozzle on the opposite side of the burn, sprayed in a cone away
     from it (ops.angle is the EmitterOp; emitter.angle is not) */
  rcsPuff(rx, ry, side){
    if (Math.random() < 0.7){
      const deg = Math.atan2(ry * side, rx * side) * 180 / Math.PI;
      this.ePuff.ops.angle.start = deg - 24;
      this.ePuff.ops.angle.end = deg + 24;
      this.ePuff.emitParticleAt(this.run.R.x + rx * 26 * side,
                                this.run.R.y + ry * 26 * side, 1);
    }
  }

  /* hard play-box walls: position snaps to the wall. Lateral velocity
     into the wall is absorbed so screen motion and HS telemetry agree;
     vertical velocity keeps streaming, so the climb feeds altitude and a
     fall streams back down to the ground (alt 0 = mission failed) */
  holdInBox(){
    const run = this.run, R = run.R;
    const W = this.scale.width, H = this.scale.height;
    const x0 = W * BOX.x0, x1 = W * BOX.x1;
    const y0 = H * BOX.y0, y1 = H * BOX.y1;
    if (R.x < x0){ R.x = x0; R.vx = Math.max(0, R.vx); }
    else if (R.x > x1){ R.x = x1; R.vx = Math.min(0, R.vx); }
    if (R.y < y0) R.y = y0;
    else if (R.y > y1) R.y = y1;
  }

  /* the god encounter: he descends, holds the climb below his cloud throne
     (the ship stays fully controllable the whole time), speaks, throws
     dodgeable bolts or blesses, then departs upward — flight resumes */
  stepGod(dt, H){
    const run = this.run, g = run.god;
    if (!g) return;
    const R = run.R;
    if (run.godTimer < 5.2){
      run.godTimer += dt;
      g.y += (H * 0.30 - g.y) * Math.min(1, dt * 1.6);
      /* divine ceiling: the ship may never stay over the god */
      const ceil = g.y + 170;
      if (R.y < ceil){
        R.y += (ceil - R.y) * Math.min(1, 6 * dt);
        R.vy = Math.max(R.vy, 0);
      }
      const line = GOD_LINES[Math.min(GOD_LINES.length - 1,
                                       Math.floor(run.godTimer / 1.5))];
      /* bubble under the cloud throne, tail pointing up at the god */
      this.bubble.setVisible(true).setPosition(g.x, g.y + 72).setText(line);
      /* classic bubble look: ink border + upward tail */
      const b = this.bubble;
      this.gBub.clear();
      this.gBub.lineStyle(5, INK, 1);
      this.gBub.strokeRect(b.x - b.width / 2, b.y, b.width, b.height);
      this.gBub.fillStyle(WHITE, 1);
      this.gBub.fillTriangle(b.x - 9, b.y + 3, b.x + 9, b.y + 3, b.x, b.y - 15);
      if (run.godPlan === "bolts"){
        const shots = [2.2, 3.0, 3.8];
        while (run.godFired < shots.length && run.godTimer >= shots[run.godFired]){
          this.world.spawnBolt(R.x + R.vx * 0.35 + rnd(-40, 40));
          run.godFired++;
        }
      } else if (run.godTimer >= 2.2 && run.godStep === 0){
        run.godStep = 1; run.shield = 8;
        SFX.bless(); this.cameras.main.flash(200, 255, 255, 255);
      }
    } else {
      /* departure: he rises and fades while the climb simply continues */
      g.y -= 240 * dt; g.alpha -= dt * 0.7;
      if (g.alpha <= 0) run.god = null;
      this.bubble.setVisible(false);
      this.gBub.clear();
    }
  }

  beginGod(W){
    const run = this.run;
    run.godStep = 0; run.godTimer = 0; run.godFired = 0;
    run.godPlan = Math.random() < 0.5 ? "bolts" : "bless";
    run.god = { x: W * 0.5, y: -170, alpha: 1 };
    this.world.ents = this.world.ents.filter(e => e.kind === "cloud");
    this.world.tMon = 6;      // no alien drops while the god holds the stage
  }

  hurt(kind){
    const run = this.run;
    if (run.invuln > 0 || run.phase === "over") return;
    if (run.shield > 0){
      run.shield = 0; run.invuln = 1.2;
      SFX.bless(); this.cameras.main.flash(180, 255, 255, 255);
      return;
    }
    run.hearts--; run.invuln = 2;
    SFX.hit();
    this.cameras.main.shake(200, 0.012);
    if (run.hearts <= 0) this.gameOver();
  }

  wreck(){
    const run = this.run, R = run.R;
    SFX.thunder(); SFX.hit();
    this.eBoom.explode(46, R.x, R.y);
    this.cameras.main.flash(220, 255, 255, 255);
    this.cameras.main.shake(300, 0.02);
    run.hearts--; run.invuln = 2;
    R.vx = 0; R.vy = 0; R.ang = 0; R.rv = 0;
    run.onPad = true;
    if (run.hearts <= 0) this.gameOver();
    else run.impactT = 1.4;
  }

  missionFail(){
    const run = this.run, R = run.R;
    SFX.thunder(); SFX.hit();
    this.eBoom.explode(54, R.x, R.y);
    this.cameras.main.flash(260, 255, 255, 255);
    this.cameras.main.shake(350, 0.024);
    this.gameOver("MISSION FAILED");
  }

  gameOver(msg){
    const run = this.run;
    run.phase = "over";
    run.god = null;                       // no frozen god behind the card
    this.bubble.setVisible(false);
    this.gBub.clear();
    SFX.update(0, 0, 0, false);   // silence the rumble under the card
    SFX.over();
    const newBest = meta.submit(run.time);
    this.scene.start("Over", {
      title: msg || (newBest ? "NEW BEST!" : "GAME OVER"),
      time: run.time,
    });
  }

  relaunch(W, H){
    const run = this.run;
    run.R = makeRocket(W, H);
    run.onPad = true; run.lifted = false;
    run.alt = 0; run.countdown = 5;
    this.world.ents = [];
    this.world.tBird = 1; this.world.tCloud = 2; this.world.tMon = 0;
    SFX.ignition();
  }

  /* ---------------- rendering ---------------- */
  render(W, H){
    const run = this.run, R = run.R;
    drawSky(this.gSky, W, H, run.alt);
    drawStars(this.gSky, this.world.stars, W, H,
              clamp((run.alt - 45) / 40, 0, 1), run.t);
    drawGround(this.gSky, W, H, run.groundY);

    this.gEnt.clear();
    for (const e of this.world.ents){
      if (e.kind === "bird") drawBird(this.gEnt, e);
      else if (e.kind === "cloud") drawCloud(this.gEnt, e);
      else if (e.kind === "mon") drawMonster(this.gEnt, e, R.x, R.y, run.t);
      else if (e.kind === "bolt") drawBolt(this.gEnt, e, run.t, H);
    }
    if (run.god) drawGod(this.gEnt, run.god, run.t);

    const sx = R.x, sy = R.y;
    const input = {
      burn: this.keys.UP.isDown || this.keys.W.isDown,
      boost: this.keys.SHIFT.isDown,
    };
    const thrust = run.paused || run.phase === "over" ? 0
      : input.burn ? (input.boost ? 1.6 : 1.15)
      : (run.onPad ? 0.3 : 0.45);
    this.gShip.clear();
    this.gShip.setPosition(sx, sy).setRotation(R.ang);
    /* hit feedback: a soft pulse, not a square-wave strobe */
    this.gShip.alpha = run.invuln > 0 ? 0.55 + 0.3 * Math.sin(run.t * 18) : 1;
    drawShip(this.gShip, thrust, run.t);
    if (run.shield > 0) drawShield(this.gShip, run.t);
    this.shipLabel.setPosition(sx - Math.sin(R.ang) * 29.4, sy + Math.cos(R.ang) * 29.4)
      .setRotation(R.ang);

    this.gFx.clear();
    if (run.countdown > 0 && run.phase === "launch"){
      this.countText.setVisible(true)
        .setPosition(W / 2, H * 0.34)
        .setText("T-" + Math.max(1, Math.ceil(run.countdown)))
        .setScale(1 + Math.max(0, (run.countdown % 1) - 0.8) * 1.2);
      const frac = run.countdown / 5;
      this.gFx.fillStyle(0x2b1d0e, 0.6); this.gFx.fillRect(W / 2 - 210, H * 0.34 + 80, 420, 18);
      this.gFx.fillStyle(0xffd23f, 1); this.gFx.fillRect(W / 2 - 204, H * 0.34 + 84, 408 * frac, 10);
    } else this.countText.setVisible(false);
  }
}