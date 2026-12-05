import Phaser from "phaser";
import { drawSky, drawGround, drawShip } from "../render/art.js";
import { SFX } from "../audio/sfx.js";
import { showOverlay, updateHud, toggleHelp } from "../ui/hud.js";

/* splash scene: the pad at rest, title card over it */
export class TitleScene extends Phaser.Scene {
  constructor(){ super("Title"); }
  create(){
    this.gSky = this.add.graphics();
    this.gShip = this.add.graphics();
    this.t = 0;
    showOverlay("start");
    this.run = { phase: "title", time: 0, alt: 0, hearts: 3, shield: 0,
                 countdown: 0, paused: false, R: { vx: 0, vy: 0 } };
    updateHud(this.run);
    this.input.keyboard.on("keydown", e => {
      SFX.ensure();
      if (e.code === "KeyH") toggleHelp();
      else if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "Space") this.scene.start("Flight");
    });
  }
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    this.t += dt;
    const W = this.scale.width, H = this.scale.height;
    drawSky(this.gSky, W, H, 0);
    drawGround(this.gSky, W, H, H - 120);
    this.gShip.clear();
    this.gShip.setPosition(W / 2, H - 196).setRotation(0);
    drawShip(this.gShip, 0.3, this.t);
  }
}