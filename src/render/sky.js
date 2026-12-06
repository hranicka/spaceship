import { skyColors } from "./art.js";

/* the vertical sky gradient as one cached, screen-fixed canvas texture:
   a native linear gradient painted once per (quantized colour pair, viewport)
   and blitted per frame, instead of redrawing stacked bands every frame.
   The gradient is vertical-only, so it is cached as a two-pixel-wide strip
   stretched to the viewport: a repaint fills thousands of pixels instead of
   millions, which keeps even the 0.5 km colour steps free. 0.5 km colour
   quantisation keeps repaints rare — the step is far below what the eye sees
   — while hover, coast and pad cost nothing at all. */
const cssC = c => "#" + c.toString(16).padStart(6, "0");

export class Sky {
  constructor(scene){
    const key = "sky" + scene.scene.key;
    this.tex = scene.textures.exists(key)
      ? scene.textures.get(key) : scene.textures.createCanvas(key, 2, 2);
    this.img = scene.add.image(0, 0, key).setOrigin(0).setDepth(0);
    this.cw = 0; this.ch = 0; this.col = -1;
  }
  update(W, H, alt, sc, scy){
    const cw = W + 640, ch = H + 640;
    if (cw !== this.cw || ch !== this.ch){
      this.tex.setSize(2, ch);            // the strip: two pixels wide, full height
      this.img.setDisplaySize(cw, ch);   // stretched over the view, 1:1 vertically
      this.cw = cw; this.ch = ch; this.col = -1;
    }
    const altQ = Math.round(alt * 2) / 2;
    const [top, bot] = skyColors(altQ);
    const col = top * 16777216 + bot;
    if (col !== this.col){
      const ctx = this.tex.context;
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, cssC(top));
      g.addColorStop(1, cssC(bot));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 2, ch);
      this.tex.refresh();
      this.col = col;
    }
    this.img.setPosition(sc - 320, scy - 320);
  }
}