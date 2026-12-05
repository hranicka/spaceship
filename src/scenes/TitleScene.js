import Phaser from "phaser";
import { drawGround, drawShip } from "../render/art.js";
import { Sky } from "../render/sky.js";
import { SFX } from "../audio/sfx.js";
import { showOverlay, updateHud, toggleHelp, syncButtons } from "../ui/hud.js";
import { onAction } from "../ui/actions.js";

/* splash scene: the pad at rest, title card over it */
export class TitleScene extends Phaser.Scene {
  constructor(){ super("Title"); }
  create(){
    this.sky = new Sky(this);
    this.gSky = this.add.graphics().setDepth(1);
    this.gShip = this.add.graphics().setDepth(2);
    this.t = 0;
    showOverlay("start");
    this.run = { phase: "title", time: 0, alt: 0, hearts: 3, shield: 0,
                 countdown: 0, paused: false, R: { vx: 0, vy: 0 } };
    updateHud(this.run);
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;
      SFX.ensure();
      if (e.code === "KeyH") toggleHelp();
      else if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "Space") this.scene.start("Flight");
    });
    /* tap / click on the title card, or the utility buttons */
    this.offAction = onAction(a => {
      if (a === "start") this.scene.start("Flight");
      else if (a === "mute") SFX.toggleMute();
      else if (a === "help") toggleHelp();
    });
    this.events.once("shutdown", () => this.offAction());
  }
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    this.t += dt;
    syncButtons(false);
    const W = this.scale.width, H = this.scale.height;
    this.sky.update(W, H, 0, 0, 0);
    this.gSky.clear();
    drawGround(this.gSky, W, H, H - 120, 0, 0);
    this.gShip.clear();
    /* idle: a slow breathing hover on a cold pad — no flame without thrust */
    this.gShip.setPosition(W / 2, H - 196 + Math.sin(this.t * 1.8) * 2).setRotation(0);
    drawShip(this.gShip, 0, this.t);
  }
}