import { fmtTime, GOD_ALT } from "../config.js";
import { meta } from "../state.js";
import { SFX } from "../audio/sfx.js";

const $ = id => document.getElementById(id);
const el = {
  phase: $("phase"), time: $("time"), best: $("best"), hearts: $("hearts"),
  shield: $("shieldTag"), start: $("start"), over: $("over"), help: $("help"),
  overTitle: $("overTitle"), overKm: $("overKm"), overScore: $("overScore"),
  overBest: $("overBest"),
  tAlt: $("tAlt"), tSpd: $("tSpd"), tVs: $("tVs"), tHs: $("tHs"),
  tVsBar: $("tVsBar"), tHsBar: $("tHsBar"),
  btnPause: $("btnPause"), btnMute: $("btnMute"),
};

export function showOverlay(which){
  el.start.classList.toggle("show", which === "start");
  el.over.classList.toggle("show", which === "over");
  /* flight controls stay hidden behind title / game-over cards */
  document.body.classList.toggle("menu", which !== null);
}
export function toggleHelp(){ el.help.classList.toggle("hidden"); }

/* utility buttons mirror state set by keyboard or by their own clicks */
export function syncButtons(paused){
  if (el.btnPause) el.btnPause.textContent = paused ? "▷" : "II";
  if (el.btnMute) el.btnMute.classList.toggle("off", SFX.muted);
}

export function setOverCard(title, time, dist, score){
  el.overTitle.textContent = title;
  el.overKm.textContent = "you flew " + (dist || 0).toFixed(1) + " km in " +
                          fmtTime(time || 0);
  el.overScore.textContent = "score " + (score || 0) + "  (km + s)";
  el.overBest.textContent = "best: " + fmtTime(meta.best) + " · " +
    meta.bestDist.toFixed(1) + " km · score " + meta.bestScore;
}

/* restart a CSS pop animation on an element */
function bump(node){
  node.classList.remove("bump");
  void node.offsetWidth;               // reflow so the animation restarts
  node.classList.add("bump");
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
  /* lost hearts bump, shield tag pops in: state changes read as events */
  if (updateHud.prevHearts !== undefined && run.hearts < updateHud.prevHearts) bump(el.hearts);
  if (run.shield > 0 && !updateHud.hadShield) bump(el.shield);
  updateHud.prevHearts = run.hearts;
  updateHud.hadShield = run.shield > 0;
  el.shield.style.display = run.shield > 0 ? "block" : "none";
  el.phase.textContent = run.paused ? "PAUSED" : phaseLabel(run);
  syncButtons(run.paused);
  /* telemetry: speed in km/s on the game scale (1 km = 60 px) */
  const nz = v => (Math.abs(v) < 0.05 ? 0 : v);   // never print -0.0
  const spd = Math.hypot(run.R.vx, run.R.vy) / 60;
  const vs = nz(-run.R.vy / 60);   // the ship's own vertical speed, signed:
                                   // climb positive, freefall negative
  const hsV = nz(run.R.vx / 60);
  el.tAlt.textContent = run.alt.toFixed(1);
  el.tSpd.textContent = spd.toFixed(1);
  el.tVs.textContent = (vs >= 0 ? "+" : "") + vs.toFixed(1);
  el.tHs.textContent = hsV.toFixed(1);
  bar(el.tVsBar, vs, 12);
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