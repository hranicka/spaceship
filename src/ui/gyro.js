/* gyroscope flight: tilt steers and throttles the ship, a shake toggles
   the battleship shields. The control reads the world gravity direction
   projected into screen coordinates — the signal racing games use: the
   device held like a steering wheel and the projected gravity acting as
   a self-centering joystick. Rolling the device swings the needle
   sideways (steering), tipping it flatter shortens the needle (throttle).
   The raw Tait-Bryan angles are never used directly — near the upright
   hold their gimbal zone swings gamma wildly and the ship would spin.
   The pure helpers are exported for the headless suite; the listeners
   attach only on enable, and the neutral pose calibrates from an averaged
   window shortly after, so the enabling tap's jolt never calibrates. */
import { clamp } from "../config.js";
import { emitAction } from "./actions.js";
import { haptic } from "./controls.js";

export const gyro = { enabled: false, turn: 0, burn: 0, reverse: 0,
  dbg: { gx: 0, gy: 0, steer: 0, pitch: 0, baseSteer: 0, basePitch: 0,
         calibrating: true, lastAt: 0 } };

const DZ_STEER = 18;    // needle degrees hugging the calibrated neutral
const STEER_RANGE = 62; // needle degrees past the dead zone for a full turn
const STEER_EXPO = 1.6; // center finesse: small rolls turn gentler than big ones
const TRIM = 0.015;     // per-sample neutral chase while the wheel sits near it
const DZ_PITCH = 0.10;  // needle drop from the calibrated length, g
const PITCH_RANGE = 0.35;
const SMOOTH = 0.15;    // per-sample output chase, absorbing hand tremor
const CAL_SKIP = 120;   // ms after enabling that let the tapping hand settle
const CAL_SPAN = 500;   // ms when the averaged calibration commits
const STALE = 600;      // ms of sensor silence that relaxes the axes

/* steering from the needle's angle past the dead zone, expo-shaped so the
   center of the wheel is fine and the ends are strong; throttle from the
   needle shortening — tipping flatter burns, pulling more upright than
   the calibrated hold fires the retro */
export function mapTilt(dw, dp){
  const x = Math.abs(dw) <= DZ_STEER ? 0
    : Math.pow((Math.abs(dw) - DZ_STEER) / STEER_RANGE, STEER_EXPO);
  const turn = clamp(Math.sign(dw) * x, -1, 1);
  const burn = dp < -DZ_PITCH ? clamp((-dp - DZ_PITCH) / PITCH_RANGE, 0, 1) : 0;
  const reverse = dp > DZ_PITCH ? clamp((dp - DZ_PITCH) / PITCH_RANGE, 0, 1) : 0;
  return { turn, burn, reverse };
}

/* world gravity in screen coordinates from the W3C orientation angles:
   gx along the screen right, gy up the screen, gz out of it (in g). The
   content frame is the device frame rotated by the screen angle, so the
   readout follows what the pilot sees in every hold */
export function gravityScreen(alpha, beta, gamma, angle){
  const b = beta * Math.PI / 180, g = gamma * Math.PI / 180;
  const gdx = Math.sin(g) * Math.cos(b);   // world gravity in device coords
  const gdy = -Math.sin(b);
  const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { gx: gdx * c - gdy * s, gy: gdx * s + gdy * c,
           gz: -Math.cos(g) * Math.cos(b) };
}

/* a shake is a sharp jolt: a big magnitude jump well above gravity, with a
   cooldown so one shake toggles the shields exactly once */
export function shakeStep(s, mag, now){
  const delta = Math.abs(mag - s.last);
  s.last = mag;
  if (delta > 12 && mag > 18 && now - s.at > 1200){ s.at = now; return true; }
  return false;
}

const DEG = 180 / Math.PI;
const wrap = a => a - Math.PI * 2 * Math.floor((a + Math.PI) / (Math.PI * 2));

let seen = false;
let base = null;   // { ang: rad, pitch: g } once the calibration commits
let cal = null;    // calibration accumulator
let lastAt = -1e9;
const shakeState = { last: 9.8, at: -1200 };

function onOrient(e){
  if (e.beta == null || e.gamma == null) return;
  seen = true;
  lastAt = performance.now();
  const ang = (screen.orientation && screen.orientation.angle) || 0;
  const g = gravityScreen(e.alpha ?? 0, e.beta, e.gamma, ang);
  const needle = Math.hypot(g.gx, g.gy);
  const d = gyro.dbg;
  d.gx = g.gx; d.gy = g.gy; d.pitch = needle; d.lastAt = lastAt;
  if (cal){
    const t = lastAt - cal.t0;
    if (t >= CAL_SKIP && t < CAL_SPAN){
      cal.sx += g.gx; cal.sy += g.gy; cal.sp += needle; cal.n++;
    }
    if (t >= CAL_SPAN && cal.n >= 3){
      base = { ang: Math.atan2(cal.sx, -cal.sy), pitch: cal.sp / cal.n };
      cal = null;
      d.baseSteer = base.ang; d.basePitch = base.pitch; d.calibrating = false;
    }
  }
  if (base){
    const ang = Math.atan2(g.gx, -g.gy);
    const dw = wrap(ang - base.ang) * DEG;
    /* auto-trim: the neutral eases toward the hold whenever the wheel
       sits near it — full chase inside the dead zone, fading out by twice
       that — so calibration drift and grip shifts never accumulate into
       a veer, while deliberate turns keep their roll */
    base.ang += wrap(ang - base.ang) * TRIM *
      (1 - Math.min(1, Math.abs(dw) / (DZ_STEER * 2)));
    const m = mapTilt(dw, needle - base.pitch);
    gyro.turn += (m.turn - gyro.turn) * SMOOTH;
    gyro.burn += (m.burn - gyro.burn) * SMOOTH;
    gyro.reverse += (m.reverse - gyro.reverse) * SMOOTH;
    d.steer = dw;
  } else d.steer = 0;
}

function onMotion(e){
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null) return;
  if (shakeStep(shakeState, Math.hypot(a.x, a.y, a.z), performance.now())){
    emitAction("shield");
    haptic(30);
  }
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
  cal = { t0: performance.now(), sx: 0, sy: 0, sp: 0, n: 0 };
  gyro.turn = gyro.burn = gyro.reverse = 0;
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
  gyro.dbg.calibrating = true;
  document.body.classList.remove("gyro");
}

/* sensor silence safety: the axes relax to neutral so a stalled sensor
   never leaves a stuck turn or throttle behind */
export function gyroTick(){
  if (gyro.enabled && performance.now() - lastAt > STALE)
    gyro.turn = gyro.burn = gyro.reverse = 0;
}
