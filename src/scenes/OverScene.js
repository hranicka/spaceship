import Phaser from "phaser";
import { drawSky, drawStars } from "../render/art.js";
import { SFX } from "../audio/sfx.js";
import { showOverlay, setOverCard } from "../ui/hud.js";

/* game-over card over a quiet star field */
export class OverScene extends Phaser.Scene {
  constructor(){ super("Over"); }
  init(data){ this.cardData = data || {}; }
  create(){
    setOverCard(this.cardData.title || "GAME OVER", this.cardData.time || 0);
    showOverlay("over");
    this.gSky = this.add.graphics();
    this.stars = [];
    for (let i = 0; i < 130; i++)
      this.stars.push({ x: Math.random(), y: Math.random(),
                        z: 0.35 + Math.random() * 0.65,
                        s: 1 + Math.random() * 1.6, tw: Math.random() < 0.3 });
    this.t = 0;
    this.input.keyboard.on("keydown", e => {
      SFX.ensure();
      if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "Space" || e.code === "KeyR") this.scene.start("Flight");
    });
  }
  update(_, delta){
    this.t += Math.min(0.033, delta / 1000);
    const W = this.scale.width, H = this.scale.height;
    drawSky(this.gSky, W, H, 400);
    drawStars(this.gSky, this.stars, W, H, 1, this.t);
  }
}
