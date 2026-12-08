/* gyroscope flight — a tilt stick, the scheme racing and flight games share.
   Turning the phone like a steering wheel steers the hull; tipping its top
   edge forward opens the throttle and tipping it back fires the retro; a
   sharp shake toggles the battleship shields. Both axes come from world
   gravity in the screen frame and read independently at any hold: steer is
   the gravity component along the screen's right axis (the wheel angle),
   pitch the ratio of the out-of-screen to the up-the-screen component (the
   tip from vertical), so turning never bends the throttle and tipping never
   bends the turn, in portrait and landscape alike. The neutral is the hold
   at the moment the mode engaged — averaged over a window that opens with
   the first sensor sample — and it eases after a grip that drifts inside
   the dead zones. Every filter is time-based, so all sensor rates fly
   alike. The pure helpers are exported for the headless suite; the sensor
   listeners attach only on enable. */
import { clamp } from "../config.js";
import { emitAction } from "./actions.js";
import { haptic } from "./controls.js";

export const gyro = { enabled: false, turn: 0, burn: 0, reverse: 0,
  dbg: { steer: 0, pitch: 0, burnRange: 25, baseSteer: 0, basePitch: 0,
         calibrating: true, lastAt: 0 } };

export const GYRO = {
  DZ_STEER: 3,         // deg of wheel turn that still flies straight
  RANGE_STEER: 30,     // deg of wheel turn for the full turn rate
  DZ_BURN: 5,          // deg tipped forward before the throttle opens
  RANGE_BURN: 25,      // deg past that for full thrust
  DZ_RETRO: 12,        // deg tipped back before the retro fires
  RANGE_RETRO: 20,     // deg past that for the full brake
};
const EXPO_STEER = 1.4;    // a slight turn rotates gentler than proportional
const PAST_VERTICAL = 12;  // deg past upright where full thrust may settle
const SMOOTH = 0.06;       // s, tilt low-pass that absorbs hand tremor
const TRIM = 1.5;          // s, the neutral eases after a drifting grip
const CAL_SKIP = 150;      // ms of samples that let the tapping hand settle
const CAL_SPAN = 350;      // ms of samples the neutral is averaged over
const JOLT = 2.5;          // m/s² off gravity that makes a tilt sample unusable
const JOLT_HOLD = 300;     // ms the axes hold after a shake
const STALE = 600;         // ms of sensor silence that relaxes the axes

const DEG = 180 / Math.PI;
const wrap = a => a - 360 * Math.floor((a + 180) / 360);

/* world gravity in screen coordinates from the W3C orientation angles:
   gx along the screen right, gy up the screen, gz out of it (in g). The
   content frame is the device frame rotated by the screen angle, so the
   readout follows what the pilot sees in every hold */
function gravityScreen(alpha, beta, gamma, angle){
  const b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
  const gdx = Math.sin(g) * Math.cos(b);   // world gravity in device coords
  const gdy = -Math.sin(b);
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { gx: gdx * c - gdy * s, gy: gdx * s + gdy * c,
           gz: -Math.cos(g) * Math.cos(b) };
}

/* the stick's two axes from the orientation angles: steer is the wheel angle
   in degrees — clockwise, the way a wheel turns right — and pitch the
   screen's tip from vertical (0 upright, 90 flat, negative past upright) */
export function tiltScreen(alpha, beta, gamma, angle){
  const g = gravityScreen(alpha, beta, gamma, angle);
  return { steer: Math.asin(clamp(g.gx, -1, 1)) * DEG,
           pitch: Math.atan2(-g.gz, -g.gy) * DEG };
}

/* full thrust sits GYRO.RANGE_BURN past the throttle's dead zone, pulled in
   so it stays reachable when the neutral hold is already near upright */
export const thrustRange = pitch =>
  clamp(pitch + PAST_VERTICAL - GYRO.DZ_BURN, 6, GYRO.RANGE_BURN);

/* the stick map: steer is the wheel angle from the neutral (deg, clockwise
   positive), pitch the tip from it (positive = tipped back). The turn axis
   grows through its small dead zone and an expo curve to the full rate; the
   throttle opens forward of the neutral over burnRange, the retro fires well
   behind it — so a tired grip that sags never brakes by itself */
export function mapTilt(steer, pitch, burnRange = GYRO.RANGE_BURN){
  const x = Math.abs(steer) <= GYRO.DZ_STEER ? 0
    : Math.pow((Math.abs(steer) - GYRO.DZ_STEER) / (GYRO.RANGE_STEER - GYRO.DZ_STEER),
               EXPO_STEER);
  const burn = pitch <= -GYRO.DZ_BURN
    ? clamp((-pitch - GYRO.DZ_BURN) / burnRange, 0, 1) : 0;
  const reverse = pitch >= GYRO.DZ_RETRO
    ? clamp((pitch - GYRO.DZ_RETRO) / GYRO.RANGE_RETRO, 0, 1) : 0;
  return { turn: clamp(Math.sign(steer) * x, -1, 1), burn, reverse };
}

/* the hold as a point in the stick box: x is the wheel (−1..1 = full rate),
   y the tip (−1 = full thrust, +1 = full retro) — the stick indicator draws it */
export function stickPos(steer, pitch, burnRange = GYRO.RANGE_BURN){
  return { x: clamp(steer / GYRO.RANGE_STEER, -1, 1),
           y: pitch < 0 ? clamp(pitch / (GYRO.DZ_BURN + burnRange), -1, 0)
                        : clamp(pitch / (GYRO.DZ_RETRO + GYRO.RANGE_RETRO), 0, 1) };
}

/* a shake is a sharp jolt: a big magnitude jump well above gravity, with a
   cooldown so one shake toggles the shields exactly once */
export function shakeStep(s, mag, now){
  const delta = Math.abs(mag - s.last);
  s.last = mag;
  if (delta > 12 && mag > 18 && now - s.at > 1200){ s.at = now; return true; }
  return false;
}

const screenAngle = () =>
  (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;

let seen = false;
let base = null;    // { steer, pitch, burnRange } once the calibration commits
let cal = null;     // calibration accumulator, timed from its first sample
let lastAt = -1e9;
let fSteer = 0, fPitch = 0;   // the low-passed tilt
let lastMag = 9.81, holdUntil = 0;
const shakeState = { last: 9.8, at: -1200 };

function onOrient(e){
  if (e.beta == null || e.gamma == null) return;
  const now = performance.now();
  seen = true;
  const t = tiltScreen(e.alpha ?? 0, e.beta, e.gamma, screenAngle());
  const dt = clamp(now - lastAt, 0, 100) / 1000;
  lastAt = now;
  gyro.dbg.lastAt = now;
  const k = 1 - Math.exp(-dt / SMOOTH);
  fSteer += (t.steer - fSteer) * k;
  fPitch += (t.pitch - fPitch) * k;
  /* a shake throws the gravity reading off: the axes hold until it passes */
  if (now < holdUntil || Math.abs(lastMag - 9.81) > JOLT) return;
  if (cal){
    if (cal.t0 === null) cal.t0 = now;
    const el = now - cal.t0;
    if (el >= CAL_SKIP){ cal.ss += t.steer; cal.sp += t.pitch; cal.n++; }
    if (el >= CAL_SKIP + CAL_SPAN && cal.n >= 3){
      base = { steer: wrap(cal.ss / cal.n), pitch: cal.sp / cal.n };
      base.burnRange = thrustRange(base.pitch);
      cal = null;
      Object.assign(gyro.dbg, { calibrating: false, burnRange: base.burnRange,
                                baseSteer: base.steer, basePitch: base.pitch });
    }
    return;
  }
  if (!base) return;
  const ds = wrap(fSteer - base.steer), dp = fPitch - base.pitch;
  /* auto-trim: inside the dead zones the neutral eases after the hold, so a
     grip that drifts never accumulates into a veer or a sneak throttle */
  const kt = 1 - Math.exp(-dt / TRIM);
  if (Math.abs(ds) < GYRO.DZ_STEER) base.steer = wrap(base.steer + ds * kt);
  if (dp > -GYRO.DZ_BURN && dp < GYRO.DZ_RETRO) base.pitch += dp * kt;
  base.burnRange = thrustRange(base.pitch);
  const m = mapTilt(ds, dp, base.burnRange);
  gyro.turn = m.turn; gyro.burn = m.burn; gyro.reverse = m.reverse;
  Object.assign(gyro.dbg, { steer: ds, pitch: dp, burnRange: base.burnRange,
                            baseSteer: base.steer, basePitch: base.pitch });
}

function onMotion(e){
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  const now = performance.now(), mag = Math.hypot(a.x, a.y, a.z);
  if (shakeStep(shakeState, mag, now)){
    holdUntil = now + JOLT_HOLD;
    emitAction("shield");
    haptic(30);
  }
  lastMag = mag;
}

/* resolves true once a real orientation sample lands; devices without the
   sensors, or sensors blocked on an insecure origin, never deliver one */
function waitSample(ms){
  return new Promise(res => {
    const t0 = performance.now();
    (function poll(){
      if (seen){ res(true); return; }
      if (performance.now() - t0 >= ms){ res(false); return; }
      setTimeout(poll, 40);
    })();
  });
}

/* recalibrate the neutral pose to how the device is held right now */
export function recalibrateGyro(){
  base = null;
  cal = { t0: null, ss: 0, sp: 0, n: 0 };
  gyro.turn = gyro.burn = gyro.reverse = 0;
  gyro.dbg.steer = gyro.dbg.pitch = 0;
  gyro.dbg.calibrating = true;
}

let pendingEnable = null;

/* iOS gates the sensors behind a per-gesture permission prompt; Android
   serves them on secure origins directly. Only a device that actually
   reports a sample within the grace window enables the mode — anything
   else (no gyro, insecure origin) keeps the touch pad in charge */
export async function enableGyro(){
  if (gyro.enabled) return true;
  if (pendingEnable) return pendingEnable;
  pendingEnable = (async () => {
    if (typeof DeviceOrientationEvent === "undefined") return false;
    try {
      if (typeof DeviceOrientationEvent.requestPermission === "function" &&
          await DeviceOrientationEvent.requestPermission() !== "granted") return false;
      if (typeof DeviceMotionEvent !== "undefined" &&
          typeof DeviceMotionEvent.requestPermission === "function" &&
          await DeviceMotionEvent.requestPermission() !== "granted") return false;
    } catch (e){ return false; }
    seen = false;
    shakeState.last = 9.8; shakeState.at = -1200;
    lastMag = 9.81; holdUntil = 0;
    recalibrateGyro();
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("devicemotion", onMotion);
    if (!await waitSample(1200)){
      disableGyro();
      return false;
    }
    gyro.enabled = true;
    document.body.classList.add("gyro");
    return true;
  })();
  const on = await pendingEnable;
  pendingEnable = null;
  return on;
}

export function disableGyro(){
  window.removeEventListener("deviceorientation", onOrient);
  window.removeEventListener("devicemotion", onMotion);
  gyro.enabled = false;
  gyro.turn = gyro.burn = gyro.reverse = 0;
  base = null; cal = null;
  gyro.dbg.steer = gyro.dbg.pitch = 0;
  gyro.dbg.calibrating = true;
  document.body.classList.remove("gyro");
}

/* sensor silence safety: the axes relax to neutral so a stalled sensor
   never leaves a stuck turn or throttle behind */
export function gyroTick(){
  if (gyro.enabled && performance.now() - lastAt > STALE)
    gyro.turn = gyro.burn = gyro.reverse = 0;
}
