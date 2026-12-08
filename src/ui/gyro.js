/* gyroscope flight: tilt steers and throttles the ship, a shake toggles
   the battleship shields. The pure tilt map and shake detector are exported
   for the headless suite; the listeners only attach on enable. Enabling
   calibrates the neutral pose from the first sample, so the player holds
   the device comfortably and then switches gyro on. */
import { clamp } from "../config.js";
import { emitAction } from "./actions.js";
import { haptic } from "./controls.js";

export const gyro = { enabled: false, turn: 0, burn: 0, reverse: 0 };

const DZ = 6;           // dead zone, degrees of tilt from the neutral pose
const TURN_RANGE = 22;  // tilt beyond the dead zone for full turn authority
const PITCH_RANGE = 18; // tilt beyond the dead zone for full throttle / retro

/* pitch (db) and roll (dg) relative to the calibrated neutral: tilting away
   throttles up, tilting back fires the retro, rolling turns the hull */
export function mapTilt(db, dg){
  const turn = Math.abs(dg) <= DZ ? 0
    : clamp((dg - Math.sign(dg) * DZ) / TURN_RANGE, -1, 1);
  const burn = db < -DZ ? clamp((-db - DZ) / PITCH_RANGE, 0, 1) : 0;
  const reverse = db > DZ ? clamp((db - DZ) / PITCH_RANGE, 0, 1) : 0;
  return { turn, burn, reverse };
}

/* a shake is a sharp jolt: a big magnitude jump well above gravity, with a
   cooldown so one shake toggles the shields exactly once */
export function shakeStep(s, mag, now){
  const delta = Math.abs(mag - s.last);
  s.last = mag;
  if (delta > 12 && mag > 18 && now - s.at > 1200){ s.at = now; return true; }
  return false;
}

let base = null;
let seen = false;         // a real orientation sample has landed
const shakeState = { last: 9.8, at: -1200 };
const SAMPLE_WAIT = 1200; // grace window for the first sample, ms

/* device axes follow the screen rotation: landscape holds swap pitch/roll.
   The sign convention here is the portrait one rotated with the screen;
   real-device feel (which way is "forward") is the calibration's job */
function screenAxes(beta, gamma){
  const a = (screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0;
  if (a === 90) return { pitch: -gamma, roll: beta };
  if (a === -90 || a === 270) return { pitch: gamma, roll: -beta };
  if (a === 180) return { pitch: -beta, roll: -gamma };
  return { pitch: beta, roll: gamma };
}

function onOrient(e){
  if (e.beta == null || e.gamma == null) return;
  seen = true;
  const { pitch, roll } = screenAxes(e.beta, e.gamma);
  if (!base){ base = { pitch, roll }; return; }
  const dp = ((pitch - base.pitch + 540) % 360) - 180;
  const m = mapTilt(dp, roll - base.roll);
  gyro.turn = m.turn; gyro.burn = m.burn; gyro.reverse = m.reverse;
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
    base = null; seen = false;
    shakeState.last = 9.8; shakeState.at = -1200;
    window.addEventListener("deviceorientation", onOrient);
    window.addEventListener("devicemotion", onMotion);
    if (!await waitSample(SAMPLE_WAIT)){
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
  document.body.classList.remove("gyro");
}