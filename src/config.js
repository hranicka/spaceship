/* shared tuning + palette */
export const INK = 0x2b1d0e;
export const YELLOW = 0xffd23f;
export const RED = 0xe63329;
export const WHITE = 0xffffff;

/* one km of altitude = this many world pixels */
export const KM_PX = 60;
/* the god judges you at this altitude (km) */
export const GOD_ALT = 100;
/* central play box, fractions of the viewport */
export const BOX = { x0: 0.3, x1: 0.7, y0: 0.22, y1: 0.78 };

/* atmosphere density drives every physical constant (1 = ground, 0 = space) */
export const densityAt = alt => Math.max(0, Math.min(1, 1 - alt / GOD_ALT));
export const constsAt = alt => {
  const d = densityAt(alt);
  return {
    d,
    ACC: 300 + 850 * d,     // main engine px/s^2
    RCS: 110 + 130 * d,     // side thrusters
    MAXV: 300 + 320 * d,    // speed cap px/s
    G: 380 * d,             // gravity px/s^2
    ROT: 6 + 9 * d,         // rotation accel rad/s^2
  };
};

/* sky gradient stops by altitude: [alt, topRGB, bottomRGB] */
export const SKY = [
  [0,   [120, 180, 235], [190, 225, 250]],
  [25,  [ 70, 130, 205], [140, 190, 235]],
  [50,  [ 35,  70, 150], [ 90, 130, 200]],
  [80,  [ 12,  22,  70], [ 40,  60, 120]],
  [110, [  4,   6,  22], [ 10,  12,  34]],
  [400, [  2,   3,  12], [  6,   8,  20]],
];

export const GOD_LINES = [
  "MORTAL CHILD…", "THIS SKY IS MINE.", "BEHOLD:",
  "DODGE MY BOLTS!", "BE BLESSED, SMALL ONE.",
];

export const MON_HUES = [280, 120, 20, 340];

export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const fmtTime = s => "T+" + s.toFixed(1) + "s";