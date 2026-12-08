import { SFX } from "../audio/sfx.js";
import { emitAction } from "./actions.js";
import { t } from "./i18n.js";
import { gyro, enableGyro, disableGyro, recalibrateGyro } from "./gyro.js";

/* on-screen flight controls + utility buttons. Keyboard stays the primary
   scheme; these DOM buttons carry touch devices and give mouse users
   pause / mute / help / restart. FlightScene reads `touch` each frame and
   merges it with the keyboard state. `touch.fly` carries the held point in
   the sky (touch-to-fly): the flight scene turns it into burn and strafe
   toward the finger; the pad buttons keep their own pointers and the title
   / game-over cards keep tap-to-start. */
export const touch = { left: false, right: false, burn: false, reverse: false, boost: false,
                       fire: false, fly: null };

const FLIGHT = [["ctlLeft", "left"], ["ctlRight", "right"], ["ctlBurn", "burn"],
                ["ctlRev", "reverse"], ["ctlBoost", "boost"], ["ctlFire", "fire"]];
const UTILS = [["btnPause", "pause"], ["btnMute", "mute"], ["btnMusic", "music"],
               ["btnHelp", "help"], ["btnRestart", "restart"]];
let flyId = null;

export function haptic(pattern){
  if (typeof navigator !== "undefined" && navigator.vibrate &&
      document.body.classList.contains("touch")){
    try { navigator.vibrate(pattern); } catch (e){}
  }
}

export function resetTouch(){
  flyId = null;
  touch.left = touch.right = touch.burn = touch.reverse = touch.boost = touch.fire = false;
  touch.fly = null;
  for (const [id] of FLIGHT){
    const el = document.getElementById(id);
    if (el) el.classList.remove("on");
  }
}

export function initControls(){
  const coarse = matchMedia("(pointer: coarse)").matches || navigator.maxTouchPoints > 0;
  const setTouch = on => {
    document.body.classList.toggle("touch", on);
    const sh = document.querySelector("#start .hint");
    const oh = document.querySelector("#over .hint");
    const pb = document.getElementById("pauseBanner");
    if (sh) sh.textContent = t(on ? "start.hintTouch" : "start.hint");
    if (oh) oh.textContent = t(on ? "over.hintTouch" : "over.hint");
    if (pb) pb.textContent = t(on ? "pause.bannerTouch" : "pause.banner");
  };
  setTouch(coarse);
  /* hybrid devices: switch to touch layout on the first real touch */
  addEventListener("touchstart", () => setTouch(true), { once: true, passive: true });

  for (const [id, name] of FLIGHT){
    const el = document.getElementById(id);
    if (!el) continue;
    const set = v => { touch[name] = v; el.classList.toggle("on", v); };
    el.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (el.setPointerCapture) el.setPointerCapture(e.pointerId);
      set(true);
      SFX.ensure();
    });
    /* release on up, cancel, or capture loss (finger slid off the button) */
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"])
      el.addEventListener(ev, () => set(false));
    el.addEventListener("contextmenu", e => e.preventDefault());
  }

  for (const [id, action] of UTILS){
    const el = document.getElementById(id);
    if (!el) continue;
    /* keep keyboard focus off the buttons so SPACE never re-triggers them */
    el.addEventListener("pointerdown", e => e.preventDefault());
    el.addEventListener("click", () => { el.blur(); SFX.ensure(); emitAction(action); });
  }

  /* gyro steering toggle (touch devices): enabling calibrates the neutral
     pose from the first sample; disabling brings the regular pad back */
  const btnGyro = document.getElementById("btnGyro");
  let gyroTouched = false, gyroToasted = false;
  if (btnGyro){
    btnGyro.addEventListener("pointerdown", e => e.preventDefault());
    btnGyro.addEventListener("click", async () => {
      btnGyro.blur(); SFX.ensure(); gyroTouched = true;
      if (gyro.enabled){
        disableGyro();
        btnGyro.classList.remove("on");
        emitAction("gyroOff");
      } else {
        const on = await enableGyro();
        btnGyro.classList.toggle("on", on);
        emitAction(on ? "gyroOn" : "gyroNo");
      }
    });
  }
  /* phones self-serve tilt flight: the first run start enables the gyro
     with the neutral pose calibrated from how the pilot holds the device
     at the tap. An explicit GYR tap wins for the session, and hybrids
     with a mouse are left to the pad + touch-to-fly. Reports itself once. */
  const autoGyro = async () => {
    if (gyroTouched || !document.body.classList.contains("touch") ||
        !matchMedia("(pointer: coarse)").matches ||
        matchMedia("(any-pointer: fine)").matches) return;
    if (gyro.enabled){ recalibrateGyro(); return; }   // re-hold → re-neutral
    const on = await enableGyro();
    if (btnGyro) btnGyro.classList.toggle("on", on);
    if (!gyroToasted){ gyroToasted = true; emitAction(on ? "gyroOn" : "gyroNo"); }
  };
  /* the power meter doubles as the shield switch for mouse and touch */
  const powerTag = document.getElementById("powerTag");
  if (powerTag){
    powerTag.addEventListener("pointerdown", e => e.preventDefault());
    powerTag.addEventListener("click", () => { SFX.ensure(); emitAction("shield"); });
  }

  const pauseBanner = document.getElementById("pauseBanner");
  if (pauseBanner){
    pauseBanner.addEventListener("pointerdown", e => {
      e.preventDefault(); SFX.ensure(); emitAction("pause");
    });
  }

  /* tap / click on the title or game-over card starts (or restarts) a run;
     the leaderboard block on the over card belongs to the name form, not
     to tap-to-restart */
  for (const id of ["start", "over"]){
    const el = document.getElementById(id);
    if (!el) continue;
    el.addEventListener("pointerdown", e => {
      if (e.target.closest("#board")) return;
      e.preventDefault(); SFX.ensure(); emitAction("start"); autoGyro();
    });
  }

  /* hold the sky: one touch / pen pointer at a time steers the ship
     (FlightScene reads touch.fly); mouse is left to the keyboard, and the
     buttons and menu cards keep their own pointers */
  const stage = document.getElementById("stage");
  const flyDown = e => {
    if (e.pointerType === "mouse") return;        // keyboard flies on desktop
    if (e.button > 0) return;                     // the primary pointer only
    if (e.target.closest("button")) return;      // the pad and utilities own theirs
    if (document.body.classList.contains("menu")) return;   // cards take the tap
    if (flyId !== null) return;                  // one sky finger at a time
    flyId = e.pointerId;
    touch.fly = { x: e.clientX, y: e.clientY };
  };
  const flyUp = e => {
    if (e.pointerId === flyId){ flyId = null; touch.fly = null; }
  };
  stage.addEventListener("pointerdown", flyDown);
  stage.addEventListener("pointermove", e => {
    if (touch.fly && e.pointerId === flyId){ touch.fly.x = e.clientX; touch.fly.y = e.clientY; }
  });
  for (const ev of ["pointerup", "pointercancel"])
    stage.addEventListener(ev, flyUp);
  addEventListener("blur", resetTouch);
  document.addEventListener("visibilitychange", () => { if (document.hidden) resetTouch(); });

  /* unlock Web Audio on the first pointer gesture too */
  addEventListener("pointerdown", () => SFX.ensure(), { once: true });

  /* small / touch screens: help card starts closed */
  if (coarse || innerWidth < 700) document.getElementById("help").classList.add("hidden");
}
