import { fmtTime, GOD_ALT } from "../config.js";
import { meta } from "../state.js";

const $ = id => document.getElementById(id);
const el = {
  phase: $("phase"), time: $("time"), best: $("best"), hearts: $("hearts"),
  shield: $("shieldTag"), start: $("start"), over: $("over"), help: $("help"),
  overTitle: $("overTitle"), overKm: $("overKm"), overBest: $("overBest"),
  tAlt: $("tAlt"), tSpd: $("tSpd"), tVs: $("tVs"), tHs: $("tHs"),
  tVsBar: $("tVsBar"), tHsBar: $("tHsBar"),
};

export function showOverlay(which){
  el.start.classList.toggle("show", which === "start");
  el.over.classList.toggle("show", which === "over");
}
export function toggleHelp(){ el.help.classList.toggle("hidden"); }

export function setOverCard(title, time){
  el.overTitle.textContent = title;
  el.overKm.textContent = "you flew for " + fmtTime(time);
  el.overBest.textContent = "best: " + fmtTime(meta.best);
}

/* signed center-origin bar: positive fills right, negative left */
function bar(i, v, max){
  const w = Math.min(50, Math.abs(v) / max * 50);
  i.style.width = w + "%";
  i.style.left = v >= 0 ? "50%" : (50 - w) + "%";
}

export function updateHud(run){
  el.time.textContent = fmtTime(run.time);
  el.best.textContent = "BEST " + fmtTime(meta.best);
  const hs = el.hearts.children;
  for (let i = 0; i < 3; i++) hs[i].className = "h" + (i < run.hearts ? "" : " off");
  el.shield.style.display = run.shield > 0 ? "block" : "none";
  el.phase.textContent = run.paused ? "PAUSED" : phaseLabel(run);
  /* telemetry: speed in km/s on the game scale (1 km = 60 px) */
  const nz = v => (Math.abs(v) < 0.05 ? 0 : v);   // never print -0.0
  const spd = Math.hypot(run.R.vx, run.R.vy) / 60;
  const vs = nz(-run.R.vy / 60);     // positive = climbing
  const hsV = nz(run.R.vx / 60);
  el.tAlt.textContent = run.alt.toFixed(1);
  el.tSpd.textContent = spd.toFixed(1);
  el.tVs.textContent = (vs >= 0 ? "+" : "") + vs.toFixed(1);
  el.tHs.textContent = hsV.toFixed(1);
  bar(el.tVsBar, vs, 8);
  bar(el.tHsBar, hsV, 6);
}

function phaseLabel(run){
  if (run.phase === "title") return "SYSTEMS HOLD — PRESS SPACE";
  if (run.god) return "THE GOD SPEAKS";
  if (run.phase === "over") return "GAME OVER";
  if (run.countdown > 0) return "LAUNCH IN T-" + Math.ceil(run.countdown);
  if (run.alt >= GOD_ALT) return "DEEP SPACE — SURVIVE!";
  return "ASCENT — " + Math.round(run.alt) + " KM";
}