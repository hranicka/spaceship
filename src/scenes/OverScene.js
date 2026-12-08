import Phaser from "phaser";
import { drawStars, drawSpaceBackdrop, makeNebulaBackdrop } from "../render/art.js";
import { Sky } from "../render/sky.js";
import { SFX } from "../audio/sfx.js";
import { WHITE, STAR_WARM, STAR_COOL } from "../config.js";
import { showOverlay, setOverCard, syncButtons, toggleHelp } from "../ui/hud.js";
import { t } from "../ui/i18n.js";
import { onAction } from "../ui/actions.js";

/* game-over card over a quiet star field — the laugh answers the wreck as the
   card lands, and is cut when the card is left */
export class OverScene extends Phaser.Scene {
  constructor(){ super("Over"); }
  init(data){ this.cardData = data || {}; }
  create(){
    showOverlay("over");          // before the card fills: the name input
    setOverCard(t(this.cardData.title || "title.over"), this.cardData.time || 0,
                 this.cardData.dist || 0, this.cardData.score || 0, this.cardData.bonus || 0,
                 { medals: this.cardData.medals, prevBest: this.cardData.prevBest });
    this.sky = new Sky(this);
    this.nebula = makeNebulaBackdrop(this);
    this.gSky = this.add.graphics().setDepth(1);
    this.stars = [];
    for (let i = 0; i < 130; i++){
      const tr = Math.random();          // tint: ~15 % warm, ~10 % cool, rest white
      this.stars.push({ x: Math.random(), y: Math.random(),
                         z: 0.35 + Math.random() * 0.65,
                         s: 1 + Math.random() * 1.6, tw: Math.random() < 0.3,
                         c: tr < 0.15 ? STAR_WARM : tr < 0.25 ? STAR_COOL : WHITE });
    }
    this.t = 0;
    /* the wreck is answered: the laugh rises as the card lands */
    SFX.ensure();
    SFX.laugh();
    SFX.startAmbience("over");
    this.input.keyboard.on("keydown", e => {
      if (e.repeat) return;
      SFX.ensure();
      if (e.code === "KeyM") SFX.toggleMute();
      else if (e.code === "KeyN") SFX.toggleMusic();
      else if (e.code === "KeyH") toggleHelp();
      else if (e.code === "Space" || e.code === "KeyR") this.startFlight();
    });
    /* tap / click on the game-over card restarts; utility buttons work here too */
    this.offAction = onAction(a => {
      if (a === "start" || a === "restart") this.startFlight();
      else if (a === "mute") SFX.toggleMute();
      else if (a === "music") SFX.toggleMusic();
      else if (a === "help") toggleHelp();
    });
    this.events.once("shutdown", () => { this.offAction(); SFX.stopLaugh(); SFX.stopAmbience(); });
  }

  startFlight(){ this.scene.start("Flight"); }
  update(_, delta){
    const dt = Math.min(0.033, delta / 1000);
    this.t += dt;
    /* the card's star field drifts slowly sideways, nearer stars faster,
       wrapping over the [0,1] span */
    for (const s of this.stars){
      s.x += dt * 0.004 * s.z;
      if (s.x > 1) s.x -= 1;
    }
    syncButtons(false);
    const W = this.scale.width, H = this.scale.height;
    this.sky.update(W, H, 400, 0, 0);
    this.nebula.update(W, H, 0.75, 0, 0, this.t * 2);
    this.gSky.clear();
    drawSpaceBackdrop(this.gSky, W, H, 0.75, 0, 0, this.t * 2);
    drawStars(this.gSky, this.stars, W, H, 1, this.t, 0, 0);
  }
}
