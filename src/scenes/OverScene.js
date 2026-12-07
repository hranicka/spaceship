import Phaser from "phaser";
import { drawStars } from "../render/art.js";
import { Sky } from "../render/sky.js";
import { SFX } from "../audio/sfx.js";
import { showOverlay, setOverCard, syncButtons } from "../ui/hud.js";
import { onAction } from "../ui/actions.js";

/* game-over card over a quiet star field — the laugh answers the wreck as the
   card lands, and is cut when the card is left */
export class OverScene extends Phaser.Scene {
  constructor(){ super("Over"); }
  init(data){ this.cardData = data || {}; }
  create(){
    showOverlay("over");          // before the card fills: the name input
    setOverCard(this.cardData.title || "GAME OVER", this.cardData.time || 0,
                 this.cardData.dist || 0, this.cardData.score || 0);
    this.sky = new Sky(this);
    this.gSky = this.add.graphics().setDepth(1);
    this.stars = [];
    for (let i = 0; i < 130; i++)
      this.stars.push({ x: Math.random(), y: Math.random(),
                         z: 0.35 + Math.random() * 0.65,
                         s: 1 + Math.random() * 1.6, tw: Math.random() < 0.3 });
    this.t = 0;
    /* the wreck is answered: the laugh rises as the card lands */
    SFX.ensure();
    SFX.laugh();
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;
      /* typing a name on the card must never trigger the flight keys */
      if (document.activeElement && document.activeElement.tagName === "INPUT") return;
      SFX.ensure();
      if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "Space" || e.code === "KeyR") this.startFlight();
    });
    /* tap / click on the game-over card restarts; utility buttons work here too */
    this.offAction = onAction(a => {
      if (a === "start" || a === "restart") this.startFlight();
      else if (a === "mute") SFX.toggleMute();
    });
    this.events.once("shutdown", () => { this.offAction(); SFX.stopLaugh(); });
  }

  startFlight(){ this.scene.start("Flight"); }
  update(_, delta){
    this.t += Math.min(0.033, delta / 1000);
    syncButtons(false);
    const W = this.scale.width, H = this.scale.height;
    this.sky.update(W, H, 400, 0, 0);
    this.gSky.clear();
    drawStars(this.gSky, this.stars, W, H, 1, this.t, 0, 0);
  }
}
