import Phaser from "phaser";
import { drawGround, drawHills, drawShip, drawCrewArm, drawCloud } from "../render/art.js";
import { Sky } from "../render/sky.js";
import { World } from "../sim/world.js";
import { padCamY, padGroundY, viewScale, FONT, SKY_CLEAR } from "../config.js";
import { SFX } from "../audio/sfx.js";
import { showOverlay, updateHud, toggleHelp } from "../ui/hud.js";
import { onAction } from "../ui/actions.js";

/* splash scene: the launch site at rest under a cloud sky, title card over it */
export class TitleScene extends Phaser.Scene {
  constructor(){ super("Title"); }
  create(){
    this.sky = new Sky(this);
    this.gSky = this.add.graphics().setDepth(1);
    this.gShip = this.add.graphics().setDepth(2);
    this.shipLabel = this.add.text(0, 0, "NAŠA", {
      fontFamily: FONT, fontSize: "9px", fontStyle: "bold",
      color: "#ffffff",
    }).setOrigin(0.5).setDepth(3);
    this.t = 0;
    this.sz = viewScale(this.scale.width, this.scale.height);
    showOverlay("start");
    this.run = { phase: "title", time: 0, dist: 0, alt: 0, hearts: 3, shield: 0,
                 countdown: 0, paused: false,
                 R: { x: this.scale.width / 2, y: this.scale.height - 196,
                      vx: 0, vy: 0, g: 1 } };
    /* a cloud-only sky: clouds already on screen before the countdown ever
       starts, drifting across until the flight takes over */
    this.world = new World({ birds: false });
    const scy = padCamY(this.scale.width, this.scale.height);
    this.world.seedClouds(3, 0, this.scale.width, scy, scy + this.scale.height,
                          padGroundY(this.scale.height, this.sz) - SKY_CLEAR,
                          this.sz);
    updateHud(this.run);
    this.ambOn = false;
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;
      SFX.ensure();
      if (e.code === "KeyH") toggleHelp();
      else if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "KeyN") SFX.toggleMusic();
      else if (e.code === "Space" || e.code === "Enter" || e.code === "KeyR") this.scene.start("Flight");
    });
    /* tap / click on the title card, or the utility buttons */
    this.offAction = onAction(a => {
      if (a === "start" || a === "restart") this.scene.start("Flight");
      else if (a === "mute") SFX.toggleMute();
      else if (a === "music") SFX.toggleMusic();
      else if (a === "help") toggleHelp();
    });
    this.events.once("shutdown", () => { this.offAction(); SFX.stopAmbience(); });
  }
  update(_, delta){
    if (!this.ambOn && SFX.state === "running"){
      this.ambOn = true;
      SFX.startAmbience("title");
    }
    const dt = Math.min(0.033, delta / 1000);
    this.t += dt;
    updateHud(this.run);
    const W = this.scale.width, H = this.scale.height;
    this.sz = viewScale(W, H);
    /* the shared pad framing: the rocket rests exactly where the flight
       scene docks it — on the dead zone's bottom edge — so starting never
       re-frames or moves the ship */
    const scy = padCamY(W, H);
    this.cameras.main.setScroll(0, scy);
    /* the cloud sky drifts on: clouds cross the view from the sides while
       the launch site waits */
    this.world.update(dt, { W, H, R: this.run.R, alt: 0, climbPx: 0,
      groundY: padGroundY(H, this.sz), vx0: -80, vx1: W + 80, vy0: scy, vy1: scy + H,
      spawn: true, onHurt(){}, onPoof(){} });
    this.sky.update(W, H, 0, 0, scy);
    this.gSky.clear();
    const gy = padGroundY(H, this.sz);
    drawHills(this.gSky, W, H, gy, 0, scy, 0);
    drawGround(this.gSky, W, H, gy, 0, scy, this.t);
    const armLen = 62 - 24 * this.sz;
    drawCrewArm(this.gSky, W / 2 + 28 + 12 * this.sz, gy - 26 - 74 * this.sz, 0, 1, armLen);
    for (const e of this.world.ents) drawCloud(this.gSky, e);
    this.gShip.clear();
    this.gShip.setPosition(W / 2, gy - 26 - 50 * this.sz).setRotation(0).setScale(this.sz);
    drawShip(this.gShip, 0, this.t);
    this.shipLabel.setPosition(W / 2, gy - 26 - 50 * this.sz + 24 * this.sz)
      .setScale(this.sz);
  }
}
