import Phaser from "phaser";
import { KM_PX, camZone, GOD_ALT, ORBIT_DEBRIS_DUR, MAX_HEARTS, FONT, SKY_CLEAR, rnd, clamp, INK, WHITE,
         YELLOW, padCamY, padGroundY, viewScale, SHIP_EXT, pressureAt, SPOOL_START,
         SPOOL_TAU, FLY_ZONE, densityAt, BSHIP_AT, KILL_BONUS } from "../config.js";
import { makeRocket, stepRocket } from "../sim/physics.js";
import { World } from "../sim/world.js";
import { makeCombat, upgradeShip, stepCombat, absorbHit, refillPower, toggleShield } from "../sim/combat.js";
import {
  beginFrame, drawStars, drawSpaceBackdrop, makeNebulaBackdrop, drawHills, drawGround, drawShip,
  drawBattleship, drawBattleshipShield, drawLaser,
  drawMach, drawShield, drawBird, drawCrewArm, drawCloud, drawMonster, drawBolt,
  drawOrb, drawBalloon, drawUfo, drawSatellite, drawDebris, drawComet, drawHazardMeteor, drawGod,
} from "../render/art.js";
import { Sky } from "../render/sky.js";
import { SFX } from "../audio/sfx.js";
import { meta } from "../state.js";
import { showOverlay, setOverCard, updateHud, toggleHelp, hudTopBottom, hitFlash, showToast } from "../ui/hud.js";
import { t } from "../ui/i18n.js";
import { onAction } from "../ui/actions.js";
import { touch, haptic } from "../ui/controls.js";
import { gyro, gyroTick } from "../ui/gyro.js";

/* the whole flight: countdown, altitude-driven physics, world streaming,
   the god encounter — one continuous flight through a real, free sky */
export class FlightScene extends Phaser.Scene {
  constructor(){ super("Flight"); }

  create(){
    const W = this.scale.width, H = this.scale.height;
    /* the framing margins follow the view and the HUD: measured once and on
       every resize; the panels also appear and re-wrap independently of the
       viewport (the touch pad with the menu, the phase chip with its status
       text), so their boxes are observed and re-measured whenever they move */
    this.measureHud = () => {
      const w = this.scale.width, h = this.scale.height;
      const sz = viewScale(w, h);
      /* the field in flight carries its scale: a viewport change moves every
         spawned entity to the new one in the same step */
      if (this.world && sz !== this.sz) this.world.rescale(this.sz, sz);
      this.sz = sz;
      this.zone = camZone(w, h);
      this.hudTop = hudTopBottom(w * 0.3 - 90, w * 0.7 + 90);
      const ctl = document.getElementById("ctl");
      const cr = ctl && ctl.getBoundingClientRect();
      this.ctlTop = cr && cr.height ? cr.top : h;
    };
    this.measureHud();
    this.scale.on("resize", this.measureHud);
    this.hudObs = new ResizeObserver(this.measureHud);
    for (const id of ["mission", "phase", "tele", "timeBox", "hudRight", "ctl"]){
      const node = document.getElementById(id);
      if (node) this.hudObs.observe(node);
    }
    this.events.once("shutdown", () => {
      this.scale.off("resize", this.measureHud);
      this.hudObs.disconnect();
    });
    this.run = {
      phase: "launch", t: 0, countdown: 5, time: 0, dist: 0, alt: 0, maxAlt: 0, climb: 0,
      bonus: 0, orbs: 0, grazes: 0, comets: 0, survivedGod: false,
      orbStreak: 0, orbStreakT: 0, mileFlags: {},
      hearts: 3, shield: 0, invuln: 0, postGodT: 0,
      c: makeCombat(), kills: 0,
      onPad: true, godSpent: false, dmgSide: 0, dmgWarned: false,
      god: null, godTimer: 0, godFired: 0, godStep: 0,
      godBless: false,
      paused: false,
      groundY: padGroundY(H, this.sz), R: makeRocket(W, H),
    };
    this.dashCd = 0; this.dashFlash = 0; this.prevBoost = false;
    this.camLeadX = 0; this.camLeadY = 0; this.hitStop = 0;
    this.world = new World();
    this.camOff = { x: 0, y: padCamY(W, H) };   // the shared pad framing
    /* the opening sky: clouds already on screen — the count runs under a
       lived-in sky, and the birds join it from T-1 */
    this.cameras.main.setScroll(this.camOff.x, this.camOff.y);
    this.world.seedClouds(3, 0, W, this.camOff.y, this.camOff.y + H,
                          padGroundY(H, this.sz) - SKY_CLEAR, this.sz);
    /* the crew access arm: held against the hull until the first liftoff
       drops it (then it tumbles onto the table and fades for good) */
    this.arm = { held: true, cx: 0, y: 0, len: 48, vy: 0, ang: 0, rv: 0, a: 1, landed: false };
    this.sky = new Sky(this);
    this.nebula = makeNebulaBackdrop(this);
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
    /* fireball and smoke sprites: radial gradients baked once (the Canvas
       renderer never tints, so every colour lives in its texture) */
    if (!this.textures.exists("flame")){
      const tex = this.textures.createCanvas("flame", 64, 64);
      const c = tex.getContext();
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      /* hot white core over yellow → orange → red; the tail fades in alpha
         only at the red hue, so a faded fireball cools to embers instead of
         drifting through maroon */
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.28, "#ffedb0");
      g.addColorStop(0.52, "#ffc23e");
      g.addColorStop(0.72, "#ff7a1a");
      g.addColorStop(0.88, "rgba(230,64,8,0.95)");
      g.addColorStop(1, "rgba(230,64,8,0)");
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      tex.refresh();
    }
    if (!this.textures.exists("ember")){
      const tex = this.textures.createCanvas("ember", 64, 64);
      const c = tex.getContext();
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      /* orange-red only, no white: the body that outlives the hot phase and
         cools to embers without ever drifting through grey */
      g.addColorStop(0, "rgba(255,157,58,0.95)");
      g.addColorStop(0.5, "rgba(255,106,18,0.85)");
      g.addColorStop(0.85, "rgba(230,64,8,0.6)");
      g.addColorStop(1, "rgba(200,50,6,0)");
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      tex.refresh();
    }
    if (!this.textures.exists("smoke")){
      const tex = this.textures.createCanvas("smoke", 32, 32);
      const c = tex.getContext();
      const g = c.createRadialGradient(16, 16, 2, 16, 16, 16);
      g.addColorStop(0, "rgba(96,98,104,0.9)");
      g.addColorStop(0.7, "rgba(62,64,70,0.5)");
      g.addColorStop(1, "rgba(40,42,48,0)");
      c.fillStyle = g; c.fillRect(0, 0, 32, 32);
      tex.refresh();
    }
    /* exhaust glow: a hot bloom at the nozzle, additive over the flame
       (the Canvas renderer never tints, so the colour lives in the texture) */
    if (!this.textures.exists("glow")){
      const tex = this.textures.createCanvas("glow", 64, 64);
      const c = tex.getContext();
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.25, "rgba(255,237,176,0.9)");
      g.addColorStop(0.55, "rgba(255,194,62,0.55)");
      g.addColorStop(0.8, "rgba(255,122,26,0.25)");
      g.addColorStop(1, "rgba(255,122,26,0)");
      c.fillStyle = g; c.fillRect(0, 0, 64, 64);
      tex.refresh();
    }
    this.glow = this.add.image(0, 0, "glow")
      .setDepth(2).setBlendMode("ADD").setVisible(false);
    if (!this.textures.exists("sparkle")){
      const tex = this.textures.createCanvas("sparkle", 24, 24);
      const c = tex.getContext();
      c.translate(12, 12);
      c.fillStyle = "#fff8d6";
      c.beginPath();
      for (let i = 0; i < 8; i++){
        const a = i * Math.PI / 4, r = i % 2 === 0 ? 10 : 3;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath(); c.fill();
      tex.refresh();
    }
    this.eSparkle = this.add.particles(0, 0, "sparkle", {
      speed: { min: 50, max: 190 }, lifespan: { min: 320, max: 560 },
      scale: { start: 0.9, end: 0 }, alpha: { start: 1, end: 0 },
      rotate: { min: 0, max: 180 }, blendMode: "ADD", emitting: false,
    }).setDepth(5);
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
    /* the bomb: fire sprites racing out on an additive glow, sparks thrown
       on an arc, dark smoke billowing up after — the Canvas renderer drops
       bursts whose scale interpolates from a min/max range, so every size
       here is a plain start/end ease */
    this.eFire = this.add.particles(0, 0, "flame", {
      speed: { min: 60, max: 430 }, lifespan: { min: 260, max: 660 },
      scale: { start: 1.15, end: 0 }, alpha: { start: 1, end: 0 },
      blendMode: "ADD", emitting: false,
    }).setDepth(5);
    this.eSpark = this.add.particles(0, 0, "flame", {
      speed: { min: 240, max: 760 }, lifespan: { min: 300, max: 780 },
      gravityY: 300, scale: { start: 0.42, end: 0 },
      alpha: { start: 1, end: 0 }, blendMode: "ADD", emitting: false,
    }).setDepth(5);
    this.eSmoke = this.add.particles(0, 0, "smoke", {
      speed: { min: 25, max: 150 }, lifespan: { min: 850, max: 1600 },
      gravityY: -50, scale: { start: 0.7, end: 1.8 },
      alpha: { start: 0.45, end: 0 }, emitting: false,
    }).setDepth(4);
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
    /* the bomb's fireball: additive flame sprites — an ember body under a
       white-hot overlay, two flickering lobes on the rim and three secondary
       pops, so the ball churns like fire instead of reading as flat discs */
    this.boomFx = [];
    for (let i = 0; i < 7; i++)
      this.boomFx.push(this.add.image(0, 0, "flame")
        .setDepth(6).setBlendMode("ADD").setVisible(false));
    this.boomFx[0].setTexture("ember");
    this.shipLabel = this.add.text(0, 0, "NAŠA", {
      fontFamily: FONT, fontSize: "9px", fontStyle: "bold",
      color: "#ffffff",
    }).setOrigin(0.5).setDepth(3.5);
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
      "W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,SPACE,E,P,M,H,R");
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;             // holding M/P/R must not spam toggles
      SFX.ensure();
      if (e.code === "KeyM") this.onAction("mute");
      else if (e.code === "KeyE") this.onAction("shield");
      else if (e.code === "KeyN") this.onAction("music");
      else if (e.code === "KeyH") this.onAction("help");
      else if (e.code === "KeyP" || e.code === "Escape") this.onAction("pause");
      else if (e.code === "KeyR") this.onAction("restart");
    });
    this.lastInput = { left: false, right: false, burn: false, reverse: false, boost: false,
                       fire: false, axisTurn: 0, throttle: 1 };
    this.clLabel = null;          // countdown label cache (fresh text each run)
    this.thrustSm = 0;            // the flame starts cold on every run
    this.boom = null;             // the live fireball animation (world space)
    this.birdT = rnd(0.6, 1.6);   // ambient birdsong timer
    this.meteor = null;           // the live deep-space shooting star
    this.meteorT = rnd(7, 14);    // seconds until the next meteor
    this.monSnd = 0;              // monster-voice budget: one pulse at a time
    this.churchOn = false;        // the god's chorale is not running
    this.popups = [];
    for (let i = 0; i < 6; i++){
      const txt = this.add.text(0, 0, "", {
        fontFamily: FONT, fontSize: "16px", fontStyle: "bold",
        color: "#ffd23f", stroke: "#2b1d0e", strokeThickness: 5,
      }).setOrigin(0.5).setVisible(false).setDepth(8);
      this.popups.push({ txt, t: 0, dur: 0.85, vy: -52 });
    }
    showToast("");
    SFX.ensure();
    SFX.startMusic("pad");
    this.onVis = () => {
      if (document.hidden && this.run.phase === "launch" && !this.run.paused)
        this.setPaused(true);
    };
    document.addEventListener("visibilitychange", this.onVis);
    this.offAction = onAction(a => this.onAction(a));
    /* leaving the scene (restart, game over) takes the chorale with it */
    this.events.once("shutdown", () => {
      document.removeEventListener("visibilitychange", this.onVis);
      this.offAction();
      showToast("");
      SFX.stopMusic();
      SFX.stopChurch();
      SFX.setPaused(false);
    });
  }

  spawnPopup(x, y, label, color = "#ffd23f"){
    const slot = this.popups.find(p => p.t <= 0) || this.popups[0];
    slot.t = slot.dur;
    slot.txt.setText(label).setColor(color).setPosition(x, y)
      .setScale(Math.max(0.8, this.sz)).setAlpha(1).setVisible(true);
  }

  checkMilestones(run){
    if (run.onPad || run.phase !== "launch") return;
    const f = run.mileFlags;
    if (!f.strato && run.alt >= 15){
      f.strato = true; showToast(t("mile.strato")); SFX.milestone();
    }
    if (!f.edge && run.alt >= 50){
      f.edge = true; showToast(t("mile.edge")); SFX.milestone();
    }
    if (!f.karman && run.alt >= GOD_ALT){
      f.karman = true; showToast(t("mile.karman"), "gold");
    }
    if (run.alt >= GOD_ALT && !run.god && run.godSpent){
      if (run.postGodT < ORBIT_DEBRIS_DUR){
        if (!f.debris){ f.debris = true; showToast(t("mile.debris"), "deep"); }
      } else {
        const p = pressureAt(run.time);
        if (!f.s1){ f.s1 = true; showToast(t("mile.s1"), "deep"); SFX.milestone(); }
        else if (!f.s2 && p >= 0.45){ f.s2 = true; showToast(t("mile.s2"), "deep"); SFX.milestone(); }
        else if (!f.s3 && p >= 1.0){ f.s3 = true; showToast(t("mile.s3"), "deep"); SFX.milestone(); }
        else if (!f.s4 && p >= 1.8){ f.s4 = true; showToast(t("mile.s4"), "gold"); SFX.milestone(); }
      }
    }
  }

  setPaused(on){
    if (this.run.phase !== "launch" || this.run.paused === on) return;
    this.run.paused = on;
    this.time.paused = on;
    for (const em of [this.ePuff, this.ePoof, this.eFire, this.eSpark,
                      this.eSmoke, this.eLeak, this.eFeather, this.eGoo,
                      this.eSparkle]){
      if (em) on ? em.pause() : em.resume();
    }
    if (on) SFX.update(0, 0, 0, false);
    SFX.setPaused && SFX.setPaused(on);
  }

  /* one handler for keyboard, utility buttons and overlay taps */
  onAction(a){
    if (a === "pause") this.setPaused(!this.run.paused);
    else if (a === "mute") SFX.toggleMute();
    else if (a === "music") SFX.toggleMusic();
    else if (a === "help") toggleHelp();
    else if (a === "restart") this.scene.restart();
    else if (a === "shield") this.toggleShields();
    else if (a === "gyroOn") showToast(t("toast.gyro"), "deep", 3200);
    else if (a === "gyroNo") showToast(t("toast.gyroNo"), "danger");
  }

  /* the pilot raises or drops the battleship shields — off is free but
     unprotected, on drains the shared pool. Key E, the power meter tap
     and a device shake all land here */
  toggleShields(){
    const run = this.run;
    if (run.phase !== "launch" || run.paused) return;
    if (!toggleShield(run.c)) return;
    const R = run.R;
    if (run.c.shieldOn){
      SFX.shieldHit();
      this.spawnPopup(R.x, R.y - 60 * this.sz, t("pop.shieldOn"), "#7ec8ff");
    } else {
      SFX.pop();
      this.spawnPopup(R.x, R.y - 60 * this.sz, t("pop.shieldOff"), "#cfd8ff");
    }
    haptic(15);
  }

  /* ---------------- simulation ---------------- */
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    const W = this.scale.width, H = this.scale.height;
    const run = this.run, R = run.R;
    if (!run.paused && run.phase !== "over"){
      this.monSnd = Math.max(0, this.monSnd - dt);
      if (this.boom) this.boom.t += dt;
      if (this.hitStop > 0){
        this.hitStop = Math.max(0, this.hitStop - dt);
      } else if (run.phase === "dying"){
        /* the wreck's explosion plays out before the card comes up */
        run.dieT -= dt;
        if (run.dieT <= 0) this.gameOver(run.dieMsg);
      } else {
        run.invuln = Math.max(0, run.invuln - dt);
        run.shield = Math.max(0, run.shield - dt);
        this.dashCd = Math.max(0, this.dashCd - dt);
        this.dashFlash = Math.max(0, this.dashFlash - dt);
        run.t += dt;
        /* the score is flown time and flown distance: not on the pad, not
           during the countdown */
        if (!run.onPad && run.countdown <= 0){
          run.time += dt;
          run.dist += Math.hypot(R.vx, R.vy) / 60 * dt;   // km on the game scale
          if (run.orbStreakT > 0){
            run.orbStreakT -= dt;
            if (run.orbStreakT <= 0) run.orbStreak = 0;
          }
        }
        /* keyboard and on-screen touch controls merge into one input state
           (reused object: no per-frame allocation) */
        const input = this.lastInput;
        input.left = this.keys.LEFT.isDown || this.keys.A.isDown || touch.left;
        input.right = this.keys.RIGHT.isDown || this.keys.D.isDown || touch.right;
        const kbBurn = this.keys.UP.isDown || this.keys.W.isDown || touch.burn;
        input.burn = kbBurn || gyro.burn > 0.05;
        input.reverse = this.keys.DOWN.isDown || this.keys.S.isDown || touch.reverse || gyro.reverse > 0.05;
        input.boost = this.keys.SHIFT.isDown || touch.boost;
        input.fire = this.keys.SPACE.isDown || touch.fire;
        /* gyro tilt flies analog: the gravity needle steers and throttles —
           the keys still override the tilt while held, and every non-gyro
           burn source (keys, pad, sky-finger) flies full throttle */
        gyroTick();
        const kbTurn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
        input.axisTurn = gyro.enabled ? (kbTurn !== 0 ? kbTurn : gyro.turn) : 0;
        input.throttle = kbBurn || !gyro.enabled ? 1 : gyro.burn;
        /* touch-to-fly: holding the sky steers the ship 360° toward the finger
           and fires the main engine once roughly pointed toward it */
        if (touch.fly && !gyro.enabled){
          const sc = this.cameras.main;
          const dx = touch.fly.x - (R.x - sc.scrollX);
          const dy = touch.fly.y - (R.y - sc.scrollY);
          if (Math.hypot(dx, dy) > FLY_ZONE){
            const targetAng = Math.atan2(dx, -dy);
            const diff = ((targetAng - R.ang + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
            if (diff < -0.14) input.left = true;
            else if (diff > 0.14) input.right = true;
            if (Math.abs(diff) < 1.1) input.burn = true;
          }
        }
        this.stepLaunch(dt, W, H, input);
      }
      this.stepMeteor(dt, W, H);
      for (const p of this.popups){
        if (p.t <= 0) continue;
        p.t -= dt;
        if (p.t <= 0){ p.txt.setVisible(false); continue; }
        p.txt.y += p.vy * dt;
        p.txt.setAlpha(clamp(p.t / 0.35, 0, 1));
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
      ? (inp.boost ? 1.6 : 1.15) * run.R.m * (inp.throttle ?? 1) : 0;
    const prev = this.thrustSm;
    this.thrustSm = prev + (target - prev) * Math.min(1, 10 * dt);
    if (target === 0 && this.thrustSm < 0.02) this.thrustSm = 0;
    this.render(W, H);
    updateHud(run);
  }

  stepLaunch(dt, W, H, input){
    const run = this.run, R = run.R;
    /* derived ground line: the true distance below the ship — background,
       V/S and ALT always agree with it */
    run.groundY = (run.onPad ? H - 196 : R.y) + 26 + 50 * this.sz + run.alt * KM_PX;
    /* the last heart crushes one side for good: pick it once and warn */
    if (run.hearts === 1 && !run.dmgSide) run.dmgSide = Math.random() < 0.5 ? -1 : 1;
    if (run.hearts === 1 && !run.dmgWarned && run.phase === "launch"){
      run.dmgWarned = true;
      showToast(t("toast.dmg"), "danger", 3200);
      SFX.alarm();
      this.spawnPopup(R.x, R.y - 60 * this.sz, t("pop.dmg"), "#ff4747");
    }

    if (run.countdown > 0){
      const prev = Math.ceil(run.countdown);
      run.countdown -= dt;
      if (Math.ceil(run.countdown) !== prev)
        SFX.beep(run.countdown <= 0 ? 2 : run.countdown <= 3 ? 1 : 0);
      R.vx = 0; R.vy = 0; R.rv = 0;
      R.x = W / 2;
      R.y = run.groundY - 26 - 50 * this.sz;
      run.climb = 0;
      R.g = 1;
      /* pre-spool: holding burn through the countdown spins the engines up
         to match the sound already playing — at T-0 thrust answers the roar;
         released, they settle back to the ignition-ready spool */
      const mt = input.burn ? 1 : SPOOL_START;
      R.m += (mt - R.m) * (1 - Math.exp(-dt / SPOOL_TAU));
      /* hold-down on the pad: engines stay cold until the player burns */
      SFX.update(input.burn ? (input.boost ? 1.6 : 1.15) * R.m : 0, 1, 0, false);
      /* the sky lives through the count: clouds keep drifting in and the
         birds arrive from T-1 — the sky band keeps both far above the pad,
         so nothing can ever reach the docked rocket */
      this.stepSky(dt, W, H, true, run.countdown);
      return;
    }

    const C = stepRocket(R, input, run.alt, dt, this.dmgView(run));

    /* reaction-control gas: rotating fires paired nose & tail jets; retro fires front nozzles */
    if (input.left) this.rotPuff(-1);
    if (input.right) this.rotPuff(1);
    if (input.reverse) this.revPuff();
    if (run.hearts === 1 && run.dmgSide) this.leakPuff();

    if (run.onPad){
      /* pad friction + hold-down clamps: a docked rocket cannot slide or
         rotate — leaning on the pad is physically impossible — and it only
         releases straight up once thrust beats gravity */
      R.vx = 0; R.vy = 0; R.rv = 0;
      R.ang += (0 - R.ang) * Math.min(1, 10 * dt);
      R.x = W / 2;
      R.y = run.groundY - 26 - 50 * this.sz;
      run.climb = 0;
      /* the clamps carry the ship, not the engine: the accelerometer
         reads a steady 1 g, engines leaning on them included */
      R.g = 1;
      const lift = input.burn ? C.ACC * (input.boost ? 1.7 : 1) * R.m * Math.cos(R.ang) : 0;
      if (lift > C.G * 1.02){
        run.onPad = false; SFX.ignition(); SFX.startMusic("earth");
        haptic(25);
        this.dropArm(); this.padSteam();
        this.time.delayedCall(150, () => this.padSteam());
      }
    } else {
      const boosting = input.boost && input.burn;
      if (boosting && !this.prevBoost && this.dashCd <= 0){
        this.dashCd = 0.8; this.dashFlash = 0.25;
        this.cameras.main.shake(90, 0.0045);
        SFX.boostDash();
      }
      this.prevBoost = boosting;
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

    this.stepSky(dt, W, H, !run.onPad, 0);
    run.alt += run.climb * dt / KM_PX;
    run.maxAlt = Math.max(run.maxAlt, run.alt);
    /* the ground is real: sink onto it with speed and the run ends as a
       crash landing — a heart, and the ship goes back on the pad */
    if (run.alt < 0){
      run.alt = 0;
      if (!run.onPad && R.vy > 0){
        if (run.invuln > 0) R.vy = -120;
        else this.crashLanding();
      }
    }
    /* a mid-step death (a strike, a crash landing) already faded the mix
       under its boom — that fade is the last word: nothing may re-inflate
       the engine and wind loops or summon the god over a wreck */
    if (run.phase === "dying") return;
    const density = C.d;
    /* engine sound follows the spooled throttle strictly — coasting is silent
       apart from the airspeed-driven wind layer; boost raises both */
    const thrust = input.burn ? (input.boost ? 1.6 : 1.15) * R.m * (input.throttle ?? 1) : 0;
    const rcs = !run.onPad && (input.left || input.right || input.reverse || input.axisTurn !== 0);
    SFX.update(thrust, density, Math.hypot(R.vx, R.vy), !run.onPad, rcs);
    if (!run.onPad && !run.god && run.phase === "launch"){
      const mode = run.alt >= GOD_ALT ? "space" : "earth";
      const p = mode === "space" ? pressureAt(run.time) : clamp(run.alt / GOD_ALT, 0, 1);
      if (SFX.musicMode !== mode || !SFX.music) SFX.startMusic(mode);
      SFX.setMusicMode(mode, p);
    }
    if (run.alt >= GOD_ALT && !run.godSpent){ run.godSpent = true; this.beginGod(); }
    if (run.alt >= GOD_ALT && run.godSpent && !run.god) run.postGodT += dt;
    /* battleship systems: the shared power pool drains and the guns answer
       the held fire key — a shot leaves the nose along the ship's attitude */
    const ev = stepCombat(run.c, dt, input.fire, !run.onPad && run.phase === "launch");
    if (ev & 1){
      const mx = R.x + Math.sin(R.ang) * 52 * this.sz;
      const my = R.y - Math.cos(R.ang) * 52 * this.sz;
      this.world.spawnLaser(mx, my, R.ang, this.sz);
      SFX.laser();
      this.eSpark.explode(3, mx, my);
      haptic(6);
    }
    if (ev & 2){
      SFX.powerDown();
      this.spawnPopup(R.x, R.y - 60 * this.sz, t("pop.powerLost"), "#ff85a2");
    }
    this.checkMilestones(run);
  }

  /* one world step for the whole flight: spawns and streaming run through
     the countdown too (cd > 0), so the sky is alive before liftoff — the
     field pressure of the run heats the alien field the longer it flies */
  stepSky(dt, W, H, spawn, cd){
    const run = this.run, R = run.R;
    const sc = this.cameras.main.scrollX, scy = this.cameras.main.scrollY;
    this.world.update(dt, {
      W, H, R, alt: run.alt, climbPx: run.climb, groundY: run.groundY,
      vx0: sc - 80, vx1: sc + W + 80,
      vy0: scy, vy1: scy + H,
      spawn, cd,
      hearts: run.hearts,
      hasShield: run.shield > 0 || (run.c.shieldOn && run.c.shieldLvl > 0),
      battleship: run.c.battleship,
      power: run.c.power,
      upgradeReady: run.alt >= GOD_ALT && run.godSpent && !run.god &&
                    run.postGodT >= BSHIP_AT && !run.c.battleship,
      godActive: !!run.god,
      debrisPhase: run.alt >= GOD_ALT && run.godSpent && !run.god && run.postGodT < ORBIT_DEBRIS_DUR,
      boost: !run.onPad && this.lastInput.boost && this.lastInput.burn,
      pressure: pressureAt(run.time),
      onHurt: kind => this.hurt(kind),
      onBoltStrike: () => SFX.bolt(),
      onPoof: (x, y) => { SFX.poof(); this.ePoof.explode(8, x, y); },
      onEvent: kind => {
        if (kind === "comet"){ showToast(t("event.comet"), "gold"); SFX.milestone(); }
        else if (kind === "shower"){ showToast(t("event.shower"), "danger", 2600); SFX.alarm(); }
      },
      onComet: e => {
        run.bonus += 50;
        run.shield = Math.max(run.shield, 6);
        run.comets++;
        SFX.powerup();
        this.ePoof.explode(14, e.x, e.y); this.eSparkle.explode(26, e.x, e.y);
        haptic(24);
        this.spawnPopup(e.x, e.y - 12, t("pop.comet", { n: 50 }), "#ffd23f");
      },
      onFun: (kind, e) => {
        if (kind === "balloon"){
          run.bonus += 25;
          SFX.pop(); this.ePoof.explode(14, e.x, e.y); this.eSparkle.explode(16, e.x, e.y);
          haptic(18);
          this.spawnPopup(e.x, e.y - 12, t("pop.balloon", { n: 25 }), "#ffffff");
        }
      },
      onUfo: e => {
        if (e.x > sc - 60 && e.x < sc + W + 60 && e.y > scy - 60 && e.y < scy + H + 60)
          SFX.ufo();
      },
      onOrb: e => {
        run.orbs++;
        run.orbStreak = Math.min(4, run.orbStreak + 1);
        run.orbStreakT = 6;
        if (e.sub === "upgrade"){
          upgradeShip(run.c);
          run.bonus += 75;
          this.shipLabel.setText("NAŠA‑X");
          showToast(t(document.body.classList.contains("touch")
            ? "toast.upgradeTouch" : "toast.upgrade"), "gold", 3200);
          SFX.transform();
          this.cameras.main.flash(260, 255, 240, 190);
          this.eSparkle.explode(34, e.x, e.y); this.ePoof.explode(16, e.x, e.y);
          haptic([30, 40, 60]);
          this.spawnPopup(e.x, e.y - 14, t("pop.upgrade"), "#ffd23f");
        } else if (e.sub === "power"){
          refillPower(run.c);
          run.bonus += 15;
          SFX.powerup(); this.ePoof.explode(12, e.x, e.y); this.eSparkle.explode(18, e.x, e.y);
          haptic(22);
          this.spawnPopup(e.x, e.y - 10, t("pop.power"), "#7dff9b");
        } else if (e.sub === "shield"){
          run.shield = Math.max(run.shield, 6);
          run.bonus += 15;
          SFX.powerup(); this.ePoof.explode(10, e.x, e.y); this.eSparkle.explode(14, e.x, e.y);
          haptic(20);
          this.spawnPopup(e.x, e.y - 10, t("pop.shield"), "#7ec8ff");
        } else if (e.sub === "repair"){
          if (run.hearts < 3) run.hearts++;
          if (run.hearts >= 2){ run.dmgSide = 0; run.dmgWarned = false; }
          run.bonus += 20;
          SFX.powerup(); this.ePoof.explode(12, e.x, e.y); this.eSparkle.explode(16, e.x, e.y);
          haptic(20);
          this.spawnPopup(e.x, e.y - 10, t("pop.repair"), "#ff85a2");
        } else if (e.sub === "heart"){
          run.hearts = Math.min(MAX_HEARTS, run.hearts + 1);
          run.dmgSide = 0; run.dmgWarned = false;
          run.bonus += 30;
          SFX.powerup(); this.ePoof.explode(14, e.x, e.y); this.eSparkle.explode(22, e.x, e.y);
          haptic(24);
          this.spawnPopup(e.x, e.y - 10, t("pop.heart"), "#ffd23f");
        } else {
          const pts = 15 + (run.orbStreak - 1) * 10;
          run.bonus += pts;
          SFX.pickup(run.orbStreak - 1); this.ePoof.explode(8, e.x, e.y); this.eSparkle.explode(14, e.x, e.y);
          haptic(14);
          this.spawnPopup(e.x, e.y - 10,
            run.orbStreak > 1 ? t("pop.streak", { n: pts, x: run.orbStreak }) : "+" + pts,
            "#ffd23f");
        }
      },
      onGraze: () => {
        if (run.invuln > 0) return;
        run.grazes++;
        run.bonus += 10;
        SFX.graze();
        this.spawnPopup(R.x, R.y - 54 * this.sz, t("pop.graze", { n: 10 }), "#ffffff");
      },
      onLunge: () => SFX.lunge(),
      /* a laser bolt found its mark: a kill pays out, a big one's first hit
         just sparks — the death itself sounds and splatters through onDie */
      onLaserHit: (m, killed) => {
        if (killed){
          run.kills++;
          run.bonus += KILL_BONUS;
          this.spawnPopup(m.x, m.y - 12, t("pop.kill", { n: KILL_BONUS }), "#7dff9b");
        } else {
          this.eSpark.explode(6, m.x, m.y);
        }
      },
      /* a struck bird, alien, UFO or orbital object dies with particles */
      onDie: e => {
        if (e.kind === "bird"){ SFX.cheep(); this.eFeather.explode(16, e.x, e.y); }
        else if (e.kind === "meteor" || e.kind === "satellite" || e.kind === "debris"){
          this.eFire.explode(14, e.x, e.y); this.eSpark.explode(18, e.x, e.y);
        }
        else if (e.kind === "ufo"){ SFX.squeal(); this.eSpark.explode(18, e.x, e.y); this.eGoo.explode(12, e.x, e.y); }
        else { SFX.squeal(); this.eGoo.explode(e.big ? 26 : 16, e.x, e.y); }
      },
      /* the monster voice: a console pulse per movement beat, nearest
         creature loudest — one pulse at a time keeps the field readable */
      onMon: e => {
        if (this.monSnd > 0) return;
        const d = Math.hypot(e.x - R.x, e.y - R.y);
        if (d > 1000) return;
        this.monSnd = 0.085;
        SFX.monPulse(e.type, e.big, 0.24 * clamp(1.1 - d / 1000, 0.3, 1));
      },
    });
    /* ambient birdsong: while birds are on screen the sky answers itself */
    this.birdT -= dt;
    if (this.birdT <= 0){
      this.birdT = rnd(1.1, 2.9);
      let n = 0;
      for (const e of this.world.ents)
        if (e.kind === "bird" &&
            e.x > sc - 40 && e.x < sc + W + 40 &&
            e.y > scy - 40 && e.y < scy + H + 40) n++;
      if (n) SFX.chirp(Math.min(0.12, 0.05 + 0.02 * n));
    }
  }

  /* deep-space shooting star: only while the stars are out (the same
     altitude gate drawStars gets), a meteor streaks across the sky every
     7–14 s — one tiny state object per meteor, no more */
  stepMeteor(dt, W, H){
    const run = this.run;
    if (run.phase === "over") return;
    if (!this.meteor){
      this.meteorT -= dt;
      if (this.meteorT <= 0 && clamp((run.alt - 45) / 40, 0, 1) > 0){
        this.meteorT = rnd(7, 14);
        const fromLeft = Math.random() < 0.5;
        const a = fromLeft ? rnd(0.35, 0.7) : Math.PI - rnd(0.35, 0.7);
        const spd = rnd(900, 1400);
        this.meteor = {
          x: fromLeft ? rnd(-60, W * 0.35) : rnd(W * 0.65, W + 60),
          y: rnd(-30, H * 0.4),
          dx: Math.cos(a) * spd, dy: Math.sin(a) * spd,
          t: 0, life: rnd(0.4, 0.6),
        };
      }
    } else {
      const m = this.meteor;
      m.t += dt; m.x += m.dx * dt; m.y += m.dy * dt;
      if (m.t >= m.life) this.meteor = null;
    }
  }

  /* the meteor: a bright head line over a fading warm tail, alpha riding
     the same star gate so it never shows under blue sky */
  drawMeteor(g, sc, scy){
    const m = this.meteor;
    if (!m) return;
    const a = clamp((this.run.alt - 45) / 40, 0, 1) * (1 - m.t / m.life);
    if (a <= 0) return;
    const sp = Math.hypot(m.dx, m.dy), ux = m.dx / sp, uy = m.dy / sp;
    const hx = m.x + sc, hy = m.y + scy;
    g.lineStyle(4, 0xffd9a0, 0.4 * a);
    g.lineBetween(hx - ux * 26, hy - uy * 26, hx - ux * 120, hy - uy * 120);
    g.lineStyle(2, 0xfff6dc, 0.8 * a);
    g.lineBetween(hx, hy, hx - ux * 60, hy - uy * 60);
    g.fillStyle(WHITE, a);
    g.fillCircle(hx, hy, 2.5);
  }

  /* single hull-local cold-gas jet rotated into world coordinates */
  jetPuff(lx, ly, localDeg){
    if (Math.random() >= 0.65) return;
    const R = this.run.R, a = R.ang, ca = Math.cos(a), sa = Math.sin(a);
    const wx = R.x + (lx * ca - ly * sa) * this.sz;
    const wy = R.y + (lx * sa + ly * ca) * this.sz;
    const deg = localDeg + a * 180 / Math.PI;
    this.ePuff.ops.angle.start = deg - 22;
    this.ePuff.ops.angle.end = deg + 22;
    this.ePuff.emitParticleAt(wx, wy, 1);
  }
  /* paired reaction-control jets spin the hull left (-1) or right (+1) */
  rotPuff(turn){
    if (turn < 0){
      this.jetPuff(20, -24, 0);
      this.jetPuff(-24, 34, 180);
    } else {
      this.jetPuff(-20, -24, 180);
      this.jetPuff(24, 34, 0);
    }
  }
  /* retro gas: front nozzles spray along the nose direction */
  revPuff(){ this.jetPuff(0, -34, -90); }

  /* the crushed side's cracked pod leaks gas outward — always, while the
     last heart holds */
  leakPuff(){
    const R = this.run.R, s = this.run.dmgSide, a = R.ang;
    const lx = s * 32 * this.sz, ly = 9 * this.sz;
    const wx = R.x + lx * Math.cos(a) - ly * Math.sin(a);
    const wy = R.y + lx * Math.sin(a) + ly * Math.cos(a);
    if (Math.random() < 0.55){
      const deg = (s > 0 ? 0 : 180) + a * 180 / Math.PI;
      this.eLeak.ops.angle.start = deg - 18;
      this.eLeak.ops.angle.end = deg + 18;
      this.eLeak.emitParticleAt(wx, wy, 1);
    }
    if (Math.random() < 0.05) this.eSpark.emitParticleAt(wx, wy, 1);
  }

  /* liftoff steam: the release floods the flame trench and the billow rolls
     sideways across the launch table, rising away from the hull */
  padSteam(){
    const y = this.run.groundY - 14, x = this.scale.width / 2;
    this.eSmoke.ops.angle.start = 190; this.eSmoke.ops.angle.end = 245;
    this.eSmoke.explode(9, x - 26, y);
    this.eSmoke.ops.angle.start = 295; this.eSmoke.ops.angle.end = 350;
    this.eSmoke.explode(9, x + 26, y);
    this.ePuff.ops.angle.start = 190; this.ePuff.ops.angle.end = 245;
    this.ePuff.explode(6, x - 14, y);
    this.ePuff.ops.angle.start = 295; this.ePuff.ops.angle.end = 350;
    this.ePuff.explode(6, x + 14, y);
  }

  /* the damage view shared by physics and renderer: three hearts pristine,
     two bold scratches, one the scratches plus a crushed leaking side */
  dmgView(run){
    const d = this.dmgV || (this.dmgV = { level: 0, side: 0 });
    d.level = run.hearts >= 3 ? 0 : run.hearts === 2 ? 1 : 2;
    d.side = d.level === 2 ? run.dmgSide : 0;
    return d;
  }

  /* velocity-lead spring camera: frames the ship well below center while
     climbing (wide runway ahead above) and shifts opposite lateral/diving
     velocity so the view always opens in the direction of motion */
  stepCamera(dt, W, H){
    const run = this.run, R = run.R;
    const cam = this.camOff;
    if (run.onPad){
      cam.x = 0;
      cam.y = R.y - H * this.zone.y1;
      this.camLeadX = 0; this.camLeadY = 0;
      this.cameras.main.setScroll(cam.x, cam.y);
      return;
    }
    const s = this.sz;
    const mTop = this.hudTop + SHIP_EXT.top * s + 10;
    const mSide = SHIP_EXT.x * s + 12;
    const mBot = (this.ctlTop < H ? H - this.ctlTop : 0) + SHIP_EXT.bottom * s + 10;
    const yLo = Math.min(mTop + 12, H - 40);
    const yHi = Math.max(yLo + 20, H - mBot);
    const baseX = W * 0.5;
    const baseY = clamp(H * (Math.min(W, H) < 620 ? 0.65 : 0.64), yLo + 20, yHi - 16);
    const maxClimbShift = Math.max(0, Math.min(yHi - 12, baseY + H * 0.10) - baseY);
    const maxDiveShift = Math.max(0, baseY - Math.max(yLo + 16, H * 0.36));
    const targetLeadY = clamp(-R.vy / 380, 0, 1) * maxClimbShift
                      - clamp(R.vy / 380, 0, 1) * maxDiveShift;
    const maxLeadX = Math.max(0, Math.min(W * 0.16, W * 0.5 - mSide - 20));
    const targetLeadX = -clamp(R.vx / 380, -1, 1) * maxLeadX;
    const lk = 1 - Math.exp(-3.2 * dt);
    this.camLeadX += (targetLeadX - this.camLeadX) * lk;
    this.camLeadY += (targetLeadY - this.camLeadY) * lk;
    const targetSX = clamp(baseX + this.camLeadX, mSide + 6, Math.max(mSide + 6, W - mSide - 6));
    const targetSY = clamp(baseY + this.camLeadY, yLo, yHi);
    const kCam = 1 - Math.exp(-8.5 * dt);
    cam.x += (R.x - targetSX - cam.x) * kCam;
    cam.y += (R.y - targetSY - cam.y) * kCam;
    /* safety rails: ship never hides behind HUD, controls, or viewport edges */
    cam.x = clamp(cam.x, R.x - (W - mSide), R.x - mSide);
    cam.y = clamp(cam.y, R.y - yHi, R.y - yLo);
    this.cameras.main.setScroll(cam.x, cam.y);
  }

  /* the god encounter: he descends, holds the climb below his cloud throne
     and follows the ship across the sky, speaks, throws dodgeable bolts the
     moment the speech is done — and a blessed visit crowns the volley with
     the blessing line — then departs upward; flight resumes */
  stepGod(dt, H){
    const run = this.run, g = run.god;
    if (!g){
      if (this.bubble.visible){ this.bubble.setVisible(false); this.gBub.clear(); }
      return;
    }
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
      /* he holds his throne at 16 % of the *view* — or below the top HUD
         band when the view is too short for that — so he stays framed and
         never hides behind a panel; the divine ceiling a throne-width below
         him keeps the ship at a clear distance — eased down, a soft press,
         never a slam, and the flight stays fully controllable */
      const throne = this.cameras.main.scrollY +
        Math.max(H * 0.16, this.hudTop + 100 * this.sz + 14);
      g.y += (throne - g.y) * Math.min(1, dt * 1.6);
      const ceil = g.y + 300 * this.sz;
      if (R.y < ceil){
        R.vy *= Math.exp(-6 * dt);
        R.y += (ceil - R.y) * Math.min(1, 4 * dt);
      }
      /* the speech: the four opening lines, then — on a blessed visit — the
         blessing line once the volley is loose */
      const line = t("god." + (run.godBless && run.godTimer >= blessAt ? 4
        : Math.min(3, Math.floor(run.godTimer / 1.5))));
      /* bubble under the cloud throne, clamped inside viewport edges with
         an ink-outlined upward tail pointing toward the god */
      const vis = g.y - this.cameras.main.scrollY > 40;
      const bScale = Math.max(0.78, this.sz);
      if (run.godLine !== line){          // new line: pop the bubble in
        run.godLine = line;
        this.bubble.setScale(0.82 * bScale);
      }
      const bs = this.bubble.scaleX + (bScale - this.bubble.scaleX) * Math.min(1, 10 * dt);
      this.bubble.setScale(bs).setVisible(vis).setText(line);
      const bw = this.bubble.displayWidth, bh = this.bubble.displayHeight;
      const sc = this.cameras.main.scrollX;
      const bx = clamp(g.x, sc + bw / 2 + 12, sc + this.scale.width - bw / 2 - 12);
      const by = g.y + 72 * this.sz;
      this.bubble.setPosition(bx, by);
      this.gBub.clear();
      if (vis){
        const tx = clamp(g.x, bx - bw / 2 + 16, bx + bw / 2 - 16);
        this.gBub.lineStyle(5, INK, 1);
        this.gBub.strokeRect(bx - bw / 2, by, bw, bh);
        this.gBub.fillStyle(WHITE, 1);
        this.gBub.fillTriangle(tx - 9, by + 3, tx + 9, by + 3, tx, by - 14);
        this.gBub.lineStyle(4, INK, 1);
        this.gBub.lineBetween(tx - 9, by, tx, by - 14);
        this.gBub.lineBetween(tx + 9, by, tx, by - 14);
      }
      /* the storm always comes — and only once the speech is done: six
         warned shots with lead on the ship, each with a divine zap */
      this.world.tMon = Math.max(this.world.tMon, 2);   // field silent while he holds the stage
      const shots = [6.0, 6.7, 7.4, 8.1, 8.8, 9.5];
      while (run.godFired < shots.length && run.godTimer >= shots[run.godFired]){
        this.world.spawnBolt(R.x + R.vx * 0.35 + rnd(-40, 40),
                             this.cameras.main.scrollY, this.sz);
        SFX.thunder();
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
      /* the chorale holds until he has completely left the screen — risen
         past the top edge (halo included) or faded out for good */
      if (this.churchOn && (g.y < this.cameras.main.scrollY - 70 || g.alpha <= 0)){
        this.churchOn = false;
        SFX.stopChurch();
      }
      if (g.alpha <= 0){ run.god = null; run.survivedGod = true; }
      this.bubble.setVisible(false);
      this.gBub.clear();
    }
  }

  beginGod(){
    const run = this.run;
    run.godStep = 0; run.godTimer = 0; run.godFired = 0;
    run.godBless = Math.random() < 0.5;
    /* he appears straight above the ship, not above the view */
    run.god = { x: run.R.x, y: this.cameras.main.scrollY - 170, alpha: 1 };
    this.world.ents = this.world.ents.filter(e => e.kind === "cloud");
    this.world.tMon = 6;      // no alien drops while the god holds the stage
    /* the chorale rises as he descends toward the ship */
    this.churchOn = true;
    SFX.startChurch();
  }

  hurt(kind){
    const run = this.run;
    if (run.invuln > 0 || run.phase === "over" || run.phase === "dying") return;
    if (absorbHit(run.c)){
      run.invuln = 1.2;
      SFX.shieldHit(); this.cameras.main.flash(140, 126, 200, 255);
      haptic(24);
      return;
    }
    if (run.shield > 0){
      run.shield = 0; run.invuln = 1.2;
      SFX.shieldBreak(); this.cameras.main.flash(180, 255, 255, 255);
      haptic(30);
      return;
    }
    run.hearts--; run.invuln = 2;
    this.hitStop = 0.045;
    SFX.hit();
    this.cameras.main.shake(200, 0.012);
    hitFlash();
    haptic([35, 30, 35]);
    if (run.hearts <= 0) this.die();
  }

  /* a bomb going off: the fireball, shockwave and secondary pops are drawn
     in render from this.boom's clock; the particle bursts carry the debris —
     fire and sparks loose now, smoke rolling in after so the bomb burns
     before it smokes */
  boomAt(x, y, k){
    this.boom = {
      x, y, t: 0, k,
      sec: [
        { dx: rnd(-150, 150), dy: rnd(-120, 90), t0: rnd(0.08, 0.18), r: rnd(45, 75) },
        { dx: rnd(-170, 170), dy: rnd(-130, 100), t0: rnd(0.2, 0.36), r: rnd(32, 60) },
        { dx: rnd(-110, 110), dy: rnd(-140, 60), t0: rnd(0.34, 0.5), r: rnd(28, 50) },
      ],
    };
    this.eFire.explode(Math.round(26 * k), x, y);
    this.eSpark.explode(Math.round(40 * k), x, y);
    this.time.delayedCall(700, () => {
      /* the boom's smoke billows all round — the pad steam's side fans end
         where their burst does */
      this.eSmoke.ops.angle.start = 0; this.eSmoke.ops.angle.end = 360;
      this.eSmoke.explode(Math.round(20 * k), x, y);
    });
  }

  /* the last heart: the ship goes up as a bomb — fireball, flash and shake —
     and the game-over card follows only once the explosion has played out;
     msg is an i18n key for the card title */
  die(msg){
    const run = this.run;
    if (run.phase === "dying" || run.phase === "over") return;
    run.phase = "dying";
    run.dieT = 1.4; run.dieMsg = msg;
    SFX.stopMusic();
    SFX.boom();
    haptic([60, 40, 80]);
    SFX.update(0, 0, 0, false);    // engine and wind fade under the boom
    this.boomAt(run.R.x, run.R.y, 1);
    /* a quick warm flash — a punch, not a wash, so the fireball itself
       stays the show from the first frames */
    this.cameras.main.flash(150, 255, 238, 195);
    this.cameras.main.shake(450, 0.032);
    this.bubble.setVisible(false);
    this.gBub.clear();
  }

  /* touching the ground with sink speed: a crash landing — one heart and the
     ship goes back on the pad to be reflown; a shield bounces it off instead */
  crashLanding(){
    const run = this.run, R = run.R;
    if (run.invuln > 0 || run.phase === "over") return;
    if (absorbHit(run.c)){
      run.invuln = 1.2; R.vy = -260;
      SFX.shieldHit(); this.cameras.main.flash(140, 126, 200, 255);
      haptic(24);
      return;
    }
    if (run.shield > 0){
      run.shield = 0; run.invuln = 1.2; R.vy = -260;
      SFX.shieldBreak(); this.cameras.main.flash(180, 255, 255, 255);
      haptic(30);
      return;
    }
    run.hearts--; run.invuln = 2;
    this.hitStop = 0.045;
    SFX.hit();
    this.cameras.main.shake(300, 0.02);
    hitFlash();
    haptic([35, 30, 35]);
    if (run.hearts <= 0){ this.die("title.crash"); return; }
    const W = this.scale.width, H = this.scale.height;
    run.onPad = true;
    SFX.startMusic("pad");
    R.x = W / 2; R.vx = 0; R.vy = 0; R.rv = 0; R.ang = 0;
    R.m = SPOOL_START; R.g = 1;               // engines re-ignite cold on the pad
    R.y = H - 196;                       // the pad rest spot, world origin frame
    /* the reflown ship gets its crew arm back on the tower */
    const a = this.arm;
    a.held = true; a.a = 1; a.landed = false;
    /* cut the camera back to the pad framing — the world below is thousands
       of px up, and the flash/shake/boom hide the cut */
    this.camOff.x = 0; this.camOff.y = padCamY(W, H);
    this.cameras.main.flash(220, 255, 220, 180);
    this.boomAt(R.x, R.y, 0.35);
  }

  /* the first liftoff drops the crew arm: it tumbles down onto the launch
     table, settles flat and fades out — gone for the rest of the run */
  dropArm(){
    const a = this.arm;
    a.held = false;
    a.cx = this.scale.width / 2 + 28 + 12 * this.sz;
    a.y = this.run.groundY - 26 - 74 * this.sz;
    a.len = 62 - 24 * this.sz;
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
    const gy = run.groundY, px = this.scale.width / 2, r = 30 * this.sz;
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
    run.shield = 0;
    this.bubble.setVisible(false);
    this.gBub.clear();
    /* failure goes fully silent: loops and one-shots alike stop dead */
    SFX.kill();
    const prevBest = meta.bestScore;
    const newBest = meta.submit(run.time, run.dist, run.bonus);
    const medals = [];
    if (run.maxAlt >= GOD_ALT) medals.push(["🚀", "medal.space"]);
    if (run.survivedGod) medals.push(["⚡", "medal.god"]);
    if (run.orbs >= 8) medals.push(["★", "medal.orbs"]);
    if (run.grazes >= 4) medals.push(["✨", "medal.graze"]);
    if (run.comets >= 1) medals.push(["☄", "medal.comet"]);
    if (run.c.battleship) medals.push(["⚔", "medal.battleship"]);
    if (run.kills >= 10) medals.push(["💥", "medal.hunter"]);
    updateHud(run);
    this.scene.start("Over", {
      title: msg || (newBest ? "title.newBest" : "title.over"),
      time: run.time,
      dist: run.dist,
      score: meta.score(run.time, run.dist, run.bonus),
      bonus: run.bonus,
      medals,
      prevBest,
    });
  }

  /* ---------------- rendering ---------------- */
  render(W, H){
    beginFrame();   // the pooled point buffers start the frame empty-handed
    const run = this.run, R = run.R;
    const sc = this.cameras.main.scrollX, scy = this.cameras.main.scrollY;
    this.sky.update(W, H, run.alt, sc, scy);
    this.gSky.clear();
    const starAlpha = clamp((run.alt - 45) / 40, 0, 1);
    this.nebula.update(W, H, starAlpha, sc, scy, run.alt);
    drawSpaceBackdrop(this.gSky, W, H, starAlpha, sc, scy, run.alt);
    drawStars(this.gSky, this.world.stars, W, H, starAlpha, run.t, sc, scy);
    this.drawMeteor(this.gSky, sc, scy);
    drawHills(this.gSky, W, H, run.groundY, sc, scy, run.alt);
    drawGround(this.gSky, W, H, run.groundY, sc, scy, run.t);

    this.gEnt.clear();
    for (const e of this.world.ents){
      if (e.kind === "bird") drawBird(this.gEnt, e);
      else if (e.kind === "cloud") drawCloud(this.gEnt, e);
      else if (e.kind === "balloon") drawBalloon(this.gEnt, e, run.t);
      else if (e.kind === "ufo") drawUfo(this.gEnt, e, run.t);
      else if (e.kind === "satellite") drawSatellite(this.gEnt, e, run.t);
      else if (e.kind === "debris") drawDebris(this.gEnt, e, run.t);
      else if (e.kind === "mon") drawMonster(this.gEnt, e, R.x, R.y, run.t);
      else if (e.kind === "orb") drawOrb(this.gEnt, e, run.t);
      else if (e.kind === "comet") drawComet(this.gEnt, e, run.t);
      else if (e.kind === "meteor") drawHazardMeteor(this.gEnt, e, run.t, H);
      else if (e.kind === "bolt") drawBolt(this.gEnt, e, run.t, H);
      else if (e.kind === "laser") drawLaser(this.gEnt, e);
    }
    if (run.god) drawGod(this.gEnt, run.god, run.t, this.sz);
    /* the crew arm rides the entity layer: held against the hull while
       docked, tumbling once the first liftoff drops it */
    const arm = this.arm;
    if (arm.held) drawCrewArm(this.gEnt, W / 2 + 28 + 12 * this.sz, run.groundY - 26 - 74 * this.sz, 0, 1, 62 - 24 * this.sz);
    else if (arm.a > 0) drawCrewArm(this.gEnt, arm.cx, arm.y, arm.ang, arm.a, arm.len);

    const sx = R.x, sy = R.y;
    const thrust = this.thrustSm;
    /* the wreck is gone: once the ship has exploded, only the debris shows */
    const wreck = run.phase === "dying";
    this.gShip.setVisible(!wreck);
    this.shipLabel.setVisible(!wreck);
    this.gShip.clear();
    this.gShip.setPosition(sx, sy).setRotation(R.ang).setScale(this.sz);
    /* hit feedback: a soft pulse, not a square-wave strobe */
    this.gShip.alpha = run.invuln > 0 ? 0.55 + 0.3 * Math.sin(run.t * 18) : 1;
    /* the hull is drawn from the live run, every frame — even through the
       countdown, when no physics step runs, a restart shows a pristine ship */
    const boosting = this.lastInput.boost && this.lastInput.burn;
    if (run.c.battleship) drawBattleship(this.gShip, thrust, run.t, this.dmgView(run), boosting);
    else drawShip(this.gShip, thrust, run.t, this.dmgView(run), boosting);
    const spd = Math.hypot(R.vx, R.vy);
    const mach = !wreck && !run.onPad && run.alt >= 4 && run.alt <= 50 && spd > 320
      ? clamp((spd - 320) / 360, 0, 1) * clamp(densityAt(run.alt) * 2.4, 0, 1) : 0;
    if (mach > 0.05) drawMach(this.gShip, mach, run.t);
    if (run.c.battleship && run.c.shieldOn && run.c.shieldLvl > 0)
      drawBattleshipShield(this.gShip, run.t, run.c.shieldLvl);
    if (run.shield > 0) drawShield(this.gShip, run.t);
    this.shipLabel.setPosition(sx - Math.sin(R.ang) * 24 * this.sz,
                               sy + Math.cos(R.ang) * 24 * this.sz)
      .setRotation(R.ang).setScale(this.sz).setAlpha(this.gShip.alpha);
    /* the exhaust glow rides the spooled throttle at the nozzle, under the
       ship layer — hidden cold and when the hull is gone */
    if (thrust > 0.02 && !wreck){
      const fl = 1 + 0.15 * Math.sin(run.t * 40);
      this.glow.setVisible(true)
        .setPosition(R.x - Math.sin(R.ang) * 46 * this.sz,
                     R.y + Math.cos(R.ang) * 46 * this.sz)
        .setScale(this.sz * thrust * 0.9 * fl)
        .setAlpha(Math.min(1, thrust * 0.72 * fl));
    } else this.glow.setVisible(false);

    this.gFx.clear();
    /* touch-to-fly reticle: subtle target ring under the held sky finger */
    if (touch.fly && !run.paused && run.phase === "launch"){
      const fx = sc + touch.fly.x, fy = scy + touch.fly.y;
      this.gFx.lineStyle(2, WHITE, 0.45);
      this.gFx.strokeCircle(fx, fy, FLY_ZONE);
      this.gFx.fillStyle(WHITE, 0.45);
      this.gFx.fillCircle(fx, fy, 3.5);
    }
    /* boost streaks: thin speed lines streaming past the hull while boosting
       and burning at real speed — keyed to speed, none when slow */
    const inp = this.lastInput;
    if (!run.paused && !wreck && (this.dashFlash > 0 || (inp.boost && inp.burn && spd > 150))){
      const k = Math.max(this.dashFlash > 0 ? this.dashFlash * 2.8 : 0, clamp((spd - 150) / 380, 0, 1));
      const sp = spd > 10 ? spd : 1;
      const dx = spd > 10 ? R.vx / sp : 0, dy = spd > 10 ? R.vy / sp : -1, ox = -dy, oy = dx;
      const len = (24 + 62 * k) * this.sz;
      for (let i = 0; i < 6; i++){
        const side = i < 3 ? -1 : 1, j = i % 3;
        const a = k * (0.55 + 0.45 * Math.sin(run.t * 26)) *
                  (0.7 + 0.3 * Math.sin(run.t * 21 + i * 1.9));
        const o = side * (36 + j * 18 + Math.sin(run.t * 13 + i * 2.1) * 5) * this.sz;
        const s = j * 18 * this.sz;
        const x = R.x + ox * o + dx * s, y = R.y + oy * o + dy * s;
        this.gFx.lineStyle(i % 2 ? 2 : 3, i % 2 ? WHITE : YELLOW, a);
        this.gFx.lineBetween(x, y, x - dx * len, y - dy * len);
      }
    }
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

    /* the bomb: a churn fireball of additive flame sprites — a big core
       with two flickering lobes riding its rim — a bright shock front
       racing ahead of it and secondary pops keeping the blast cooking;
       the heat holds through the first half and cools to embers by 1.3 s */
    const b = this.boom;
    if (b){
      const p = b.t / 1.3;
      if (p >= 1){
        this.boom = null;
        for (const s of this.boomFx) s.setVisible(false);
      } else {
        /* the ember body holds to 1.3 s; the white-hot overlay and the
           lobes die by 1.0 s, so the tail cools through red, never grey */
        const fade = Math.pow(Math.max(0, 1 - Math.max(0, b.t - 0.45) / 0.85), 1.2);
        const hotA = Math.pow(Math.max(0, 1 - Math.max(0, b.t - 0.4) / 0.6), 1.2);
        const grow = 1 - Math.pow(1 - Math.min(1, b.t / 0.55), 2.2);
        const r = b.k * (26 + 160 * grow + 28 * b.t);
        const body = this.boomFx[0];
        body.setVisible(r > 2).setPosition(b.x, b.y)
            .setScale(r / 30).setAlpha(fade);
        const hot = this.boomFx[6];
        hot.setVisible(r > 2 && hotA > 0.02).setPosition(b.x, b.y)
            .setScale(r * 0.98 / 30).setAlpha(hotA);
        /* the lobes orbit the rim and make the ball churn */
        for (let i = 0; i < 2; i++){
          const s = this.boomFx[i + 1];
          const a = b.t * (6 + i * 2.5) + i * 2.9;
          const lr = r * (0.5 + 0.12 * Math.sin(a * 1.9 + i));
          s.setVisible(hotA > 0.04 && lr > 2)
           .setPosition(b.x + Math.cos(a) * r * 0.62, b.y + Math.sin(a) * r * 0.62)
           .setScale(lr / 30).setAlpha(hotA * 0.85);
        }
        /* the shock front: a quick bright flash ring racing ahead of the
           fire — a thin hot stroke over a faint wide one, gone by ~0.55 s so
           it reads as a blast front and never as scenery */
        const rw = 470 * b.k * (1 - Math.pow(1 - Math.min(1, b.t / 0.35), 2.0));
        const ra = Math.pow(Math.max(0, 1 - b.t / 0.55), 1.3);
        if (rw > 6 && ra > 0.02){
          this.gFx.lineStyle(Math.max(5, 18 * ra), 0xffd9a0, 0.25 * ra);
          this.gFx.strokeCircle(b.x, b.y, rw);
          this.gFx.lineStyle(Math.max(2, 6 * ra), 0xfff6dc, 0.95 * ra);
          this.gFx.strokeCircle(b.x, b.y, rw);
        }
        /* secondary pops: smaller bursts keeping the blast alive */
        for (let i = 0; i < 3; i++){
          const s = this.boomFx[i + 3], sp = b.sec[i];
          const q = sp ? (b.t - sp.t0) / 0.55 : 1;
          if (!sp || q <= 0 || q >= 1){ s.setVisible(false); continue; }
          const rr = sp.r * b.k * (1 - Math.pow(1 - q, 2.2));
          s.setVisible(rr > 2).setPosition(b.x + sp.dx, b.y + sp.dy)
           .setScale(rr / 30).setAlpha(0.85 * (1 - q));
        }
      }
    }
  }
}
