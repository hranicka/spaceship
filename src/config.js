/* shared tuning + palette */
export const INK = 0x2b1d0e;
export const YELLOW = 0xffd23f;
export const RED = 0xe63329;
export const WHITE = 0xffffff;
/* star tints: most stars white, a warm and a cool minority */
export const STAR_WARM = 0xffd9a0;
export const STAR_COOL = 0xbfe0ff;

/* one km of altitude = this many world pixels */
export const KM_PX = 60;
/* the god judges you at this altitude (km) */
export const GOD_ALT = 100;
/* boost lifts the per-axis speed ceiling by this factor: a boosted climb
   out-runs a plain one even after the plain ceiling is reached */
export const BOOST_CAP = 1.35;
/* camera dead zone, fractions of the viewport: the ship roams freely inside
   it while the camera holds still; outside it the camera glides after the
   ship (platformer-style), so there are no walls anywhere. The vertical band
   sits below the middle of the view everywhere — clear of the top edge — and
   much lower on phone-class views (short side under 620 px), so the sky that
   falls, drifts and hunts from above gets a long runway over the ship's head */
export const camZone = (W, H) => {
  const y0 = Math.min(W, H) < 620 ? 0.44 : 0.36;
  return { x0: 0.3, x1: 0.7, y0, y1: y0 + 0.36 };
};

/* the climb lag budget: the camera ease grows with the ship's speed, but a
   sustained climb frames the ship at most this far above the zone's top
   edge — the live sky above the ship never collapses onto the HUD band */
export const CAM_LAG = 40;

/* view scale: small viewports draw and collide the ship and the sky entities
   smaller, so a phone screen stays readable — 1 on desktop-class views,
   floored so nothing ever turns into a speck */
export const VIEW_MIN = 0.62;
export const viewScale = (W, H) => Math.max(VIEW_MIN, Math.min(1, Math.min(W, H) / 780));

/* ship silhouette extents in local px (fin tips, nose tip, tail): the camera
   framing margins and the pad gap key off them, so a scaled ship still sits
   flush on the launch table and never touches a border */
export const SHIP_EXT = { x: 44, top: 62, bottom: 51 };

/* the pad framing shared by title and flight: the docked rocket (centre
   196 px above the viewport bottom) rests exactly on the dead zone's bottom
   edge — wherever the band sits — so both scenes frame the launch site
   identically and liftoff never pans the camera */
export const padCamY = (W, H) => H - 196 - H * camZone(W, H).y1;

/* the ground line under a docked rocket: the launch table meets the ship's
   tail at any view scale (s = 1 is the classic 76 px centre-to-ground gap) */
export const padGroundY = (H, s) => H - 170 + 50 * s;

/* atmosphere density drives every physical constant (1 = ground, 0 = space):
   an exponential thin shell (scale height 20 km) times a Kármán fade that
   forces exactly 0 at the space boundary — the air is thickest where the
   clouds are and nearly gone by the stars fade in */
export const densityAt = alt => Math.max(0, Math.exp(-alt / 20) * (1 - alt / GOD_ALT));
export const constsAt = alt => {
  const d = densityAt(alt);
  return {
    d,
    ACC: 420 + 880 * d,     // main engine px/s^2: fast liftoff, strong mid-atmosphere
    MAXV: 420 + 380 * d,    // speed cap px/s
    G: G_UNIT * d,          // gravity px/s^2
  };
};

/* free 360-degree attitude control (rad/s^2, rad/s, 1/s). TURN_RATE_EASE is
   the rad/s of turn-rate error over which an analog stick's torque fades
   out as the hull settles on the commanded rate */
export const TURN_ACC = 19;
export const TURN_MAX = 3.5;
export const TURN_DAMP = 11;
export const TURN_RATE_EASE = 0.6;

/* engines have weight: thrust eases from SPOOL_START to 1 while firing
   (time constant SPOOL_TAU) and spins back down when cut — the spool gates
   the main engine and the retro shove, never the retro bleed */
export const SPOOL_START = 0.55;
export const SPOOL_TAU = 0.25;

/* 1 g on the game scale, px/s^2 — the G telemetry divides the proper
   acceleration (every force but gravity) by this */
export const G_UNIT = 380;

/* real vertical motion: the world scroll rate equals the ship's vertical
   speed (climb streams the world down, fall streams it up, hover is still),
   and altitude integrates it — V/S, ALT and the background always agree */

/* the sky floor: how far above the ground line the blue sky starts — clear
   of the launch complex, so birds and clouds never sit on the ground strip */
export const SKY_CLEAR = 400;

/* real-world ceilings: birds live in the lower kilometres (typical flocks
   below ~2 km, records around 10), clouds top out at the high cloud deck —
   but the launch sky below CLOUD_LOW_ALT carries a denser deck */
export const BIRD_ALT = 4;
export const CLOUD_ALT = 12;
export const CLOUD_LOW_ALT = 8;
export const BALLOON_MIN_ALT = 14;
export const BALLOON_MAX_ALT = 48;
export const UFO_MIN_ALT = 24;
export const ORBIT_DEBRIS_DUR = 15; // s of post-God satellite & debris belt before monsters wake
export const MAX_HEARTS = 4;        // default 3, max +1 boost via heart drop

/* countdown sky: clouds own the sky during the whole count; birds arrive
   from BIRD_AT seconds before T-0 */
export const BIRD_AT = 1;

/* hull damage at the last heart: the crushed side's thruster leaks — the
   escaping gas acts like a small thruster firing on that side, pushing the
   ship away from the damage — and its strafe reacts weak and jittery */
export const DMG_LEAK = 20;          // px/s^2, subtle pull away from the damaged side
export const DMG_SIDE_POWER = 0.72;  // turn authority left on the damaged side
export const DMG_SIDE_JITTER = 2.8;  // rad/s^2 of mild rotational flicker on that side
export const DMG_TORQUE = 0.45;      // rad/s^2 gentle drift torque toward/away from damage

/* one comic face everywhere: HUD, canvas text and overlays share it */
export const FONT = '"Balsamiq Sans","Comic Sans MS","Comic Neue","Chalkboard SE","Segoe Print",system-ui,sans-serif';

/* touch-to-fly: holding the sky steers the ship toward the finger — burn
   while it is above the ship, strafe while it is to a side; FLY_ZONE is the
   dead band around the held point, so small jitters never steer */
export const FLY_ZONE = 22;   // px

/* sky gradient stops by altitude: [alt, topRGB, bottomRGB] */
export const SKY = [
  [0,   [120, 180, 235], [190, 225, 250]],
  [25,  [ 70, 130, 205], [140, 190, 235]],
  [50,  [ 35,  70, 150], [ 90, 130, 200]],
  [80,  [ 12,  22,  70], [ 40,  60, 120]],
  [110, [  4,   6,  22], [ 10,  12,  34]],
  [400, [  2,   3,  12], [  6,   8,  20]],
];

export const MON_HUES = [280, 120, 20, 340];

/* deep-space pressure: the field heats up the longer the run goes on —
   after PRESSURE_T0 s of flight the hunt speed, spawn rate, flanking and
   the big share all scale with it, so free travel through the field
   becomes impossible the longer you survive (linear, unbounded) */
export const PRESSURE_T0 = 40;    // s of flight before the field heats up
export const PRESSURE_TAU = 70;   // s per pressure unit
export const MON_CAP = 24;        // population cap: density stays bounded
export const ORB_LOW_ALT = 18;    // stratosphere altitude where orbs begin
export const ORB_CAP = 5;         // max concurrent energy orbs in view
export const ORB_MAGNET_R = 175;  // px (at full scale): orbs curve toward boosting ship
export const ORB_MAGNET_ACC = 460; // px/s^2 pull acceleration while boosting
export const pressureAt = t => Math.max(0, (t - PRESSURE_T0) / PRESSURE_TAU);

/* battleship upgrade: after BSHIP_AT s of post-god space flight an upgrade
   token waits on screen — flying into it transforms the ship. Gunfire and
   shields share one power pool: shots cost power, raised shields drain it
   per level (the pilot toggles them), absorbed hits cost a chunk and a
   level. At 0 power the shields collapse and the guns go silent; power
   drops refill the pool and raise a level */
export const BSHIP_AT = 30;        // s after the god departs before the upgrade token arrives
export const POWER_MAX = 100;      // shared weapon/shield pool
export const LASER_COST = 3;       // power per shot
export const FIRE_CD = 0.22;       // s between shots while holding fire
export const LASER_SPEED = 900;    // px/s at full view scale
export const LASER_LIFE = 0.9;     // s before a bolt fizzes out
export const SHIELD_LEVELS = 3;    // battleship shield levels on upgrade
export const SHIELD_DRAIN = 1.5;   // power/s per raised shield level (toggleable)
export const SHIELD_HIT_COST = 12; // power per absorbed hit (also one level)
export const POWER_REFILL = 40;    // power per power drop (also +1 shield level)
export const KILL_BONUS = 20;      // score per laser kill

export const rnd = (a, b) => a + Math.random() * (b - a);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
