import Phaser from "phaser";
import { TitleScene } from "./scenes/TitleScene.js";
import { FlightScene } from "./scenes/FlightScene.js";
import { OverScene } from "./scenes/OverScene.js";

const game = new Phaser.Game({
  type: Phaser.AUTO,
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
window.__game = game;   // debug hook
/* surface uncaught errors (they would otherwise kill the rAF loop silently) */
window.__err = [];
window.addEventListener("error", e => window.__err.push(e.message + " @line " + e.lineno));