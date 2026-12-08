import Phaser from "phaser";
import "@fontsource/balsamiq-sans/latin-400.css";
import "@fontsource/balsamiq-sans/latin-700.css";
import "@fontsource/balsamiq-sans/latin-ext-400.css";
import "@fontsource/balsamiq-sans/latin-ext-700.css";
import { TitleScene } from "./scenes/TitleScene.js";
import { FlightScene } from "./scenes/FlightScene.js";
import { OverScene } from "./scenes/OverScene.js";
import { initControls } from "./ui/controls.js";
import { initLang, applyLang } from "./ui/i18n.js";
import { SFX } from "./audio/sfx.js";
import { gyro } from "./ui/gyro.js";

/* the browser's locale picks the UI language before anything draws text */
initLang();
applyLang();

const game = new Phaser.Game({
  /* Canvas renderer: the whole scene is immediate-mode 2D vector art
     redrawn per frame, which the software GL path rasterises at ~half the
     rate; Canvas 2D is GPU-accelerated in real browsers and stays at 60 fps
     even on software renderers. No WebGL-only features are used. */
  type: Phaser.CANVAS,
  parent: "game",
  backgroundColor: "#000",
  scale: {
    mode: Phaser.Scale.RESIZE,
    autoCenter: Phaser.Scale.CENTER_BOTH,
    width: "100%",
    height: "100%",
  },
  scene: [TitleScene, FlightScene, OverScene],
});
initControls();
window.__game = game;   // debug hook
window.__sfx = SFX;     // debug hook
window.__gyro = gyro;   // debug hook
/* surface uncaught errors (they would otherwise kill the rAF loop silently) */
window.__err = [];
window.addEventListener("error", e => window.__err.push(e.message + " @line " + e.lineno));

/* once Balsamiq Sans finishes loading, refresh any live Canvas text objects */
if (document.fonts && document.fonts.ready){
  document.fonts.ready.then(() => {
    for (const sc of game.scene.getScenes(true)){
      for (const obj of [sc.shipLabel, sc.countText, sc.bubble])
        if (obj && obj.updateText) obj.updateText();
      if (sc.popups)
        for (const p of sc.popups) if (p.txt && p.txt.updateText) p.txt.updateText();
    }
  });
}
