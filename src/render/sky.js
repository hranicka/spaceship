import { skyColors } from "./art.js";

/* the vertical sky gradient as one cached, screen-fixed canvas texture,
   blitted per frame instead of redrawing stacked bands every frame. The
   gradient is vertical-only, so it is cached as a two-pixel-wide strip
   stretched to the viewport: a repaint fills thousands of pixels instead of
   millions, which keeps even the 0.5 km colour steps free. 0.5 km colour
   quantisation keeps repaints rare — the step is far below what the eye sees
   — while hover, coast and pad cost nothing at all.
   The strip is filled per row in JS, not with a canvas gradient: each row
   compares the true float colour against a bit-reversed 16-step threshold
   (ordered dither), so the 8-bit steps become an interleaved one-to-three
   row pattern — bands stay invisible on engines that do not dither
   gradients themselves, and at any slope the minority level never clumps. */
const q255 = v => v < 0 ? 0 : v > 255 ? 255 : Math.floor(v);
/* bit-reversal of 0..15: the emission order that keeps runs short at every
   duty cycle — plain ascending thresholds would clump the minority level */
const THR = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15]
  .map(i => (i + 0.5) / 16);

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
      const im = ctx.createImageData(2, ch);
      const d = im.data;
      const tr = top >> 16 & 255, tg = top >> 8 & 255, tb = top & 255;
      const br = bot >> 16 & 255, bg = bot >> 8 & 255, bb = bot & 255;
      for (let y = 0; y < ch; y++){
        const t = y / (ch - 1);
        const th = THR[y & 15];
        const i = y * 8;                           // two pixels, RGBA each
        d[i] = d[i + 4] = q255(tr + (br - tr) * t + th);
        d[i + 1] = d[i + 5] = q255(tg + (bg - tg) * t + th);
        d[i + 2] = d[i + 6] = q255(tb + (bb - tb) * t + th);
        d[i + 3] = d[i + 7] = 255;
      }
      ctx.putImageData(im, 0, 0);
      this.tex.refresh();
      this.col = col;
    }
    this.img.setPosition(sc - 320, scy - 320);
  }
}
