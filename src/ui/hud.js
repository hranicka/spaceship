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

/* DOM writes only when the shown value actually changed: while coasting or
   holding on the pad most telemetry is static, so the HUD costs nothing per
   frame instead of re-laying-out ten text nodes sixty times a second */
const txt = {};
function put(key, node, s){
  if (txt[key] !== s){ txt[key] = s; node.textContent = s; }
}
function cls(key, node, c){
  if (txt[key] !== c){ txt[key] = c; node.className = c; }
}

/* utility buttons mirror state set by keyboard or by their own clicks */
export function syncButtons(paused){
  put("btnPause", el.btnPause, paused ? "▷" : "II");
  if (el.btnMute && txt.muteOff !== SFX.muted){
    txt.muteOff = SFX.muted;
    el.btnMute.classList.toggle("off", SFX.muted);
  }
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
function bar(key, i, v, max){
  const w = Math.round(Math.min(50, Math.abs(v) / max * 50) * 20) / 20;
  const l = v >= 0 ? 50 : 50 - w;
  if (txt[key + "w"] !== w || txt[key + "l"] !== l){
    txt[key + "w"] = w; txt[key + "l"] = l;
    i.style.width = w + "%";
    i.style.left = l + "%";
  }
}

export function updateHud(run){
  put("time", el.time, fmtTime(run.time));
  put("best", el.best, "BEST " + fmtTime(meta.best));
  const hs = el.hearts.children;
  for (let i = 0; i < 3; i++) cls("h" + i, hs[i], "h" + (i < run.hearts ? "" : " off"));
  /* lost hearts bump, shield tag pops in: state changes read as events */
  if (updateHud.prevHearts !== undefined && run.hearts < updateHud.prevHearts) bump(el.hearts);
  if (run.shield > 0 && !updateHud.hadShield) bump(el.shield);
  updateHud.prevHearts = run.hearts;
  updateHud.hadShield = run.shield > 0;
  const shielded = run.shield > 0;
  if (txt.shieldDisp !== shielded){
    txt.shieldDisp = shielded;
    el.shield.style.display = shielded ? "block" : "none";
  }
  put("phase", el.phase, run.paused ? "PAUSED" : phaseLabel(run));
  syncButtons(run.paused);
  /* telemetry: speed in km/s on the game scale (1 km = 60 px) */
  const nz = v => (Math.abs(v) < 0.05 ? 0 : v);   // never print -0.0
  const spd = Math.hypot(run.R.vx, run.R.vy) / 60;
  const vs = nz(-run.R.vy / 60);   // the ship's own vertical speed, signed:
                                   // climb positive, freefall negative
  const hsV = nz(run.R.vx / 60);
  put("tAlt", el.tAlt, run.alt.toFixed(1));
  put("tSpd", el.tSpd, spd.toFixed(1));
  put("tVs", el.tVs, (vs >= 0 ? "+" : "") + vs.toFixed(1));
  put("tHs", el.tHs, hsV.toFixed(1));
  bar("vs", el.tVsBar, vs, 12);
  bar("hs", el.tHsBar, hsV, 6);
}

function phaseLabel(run){
  if (run.phase === "title") return "SYSTEMS HOLD — PRESS SPACE";
  if (run.god) return "THE GOD SPEAKS";
  if (run.phase === "over") return "GAME OVER";
  if (run.countdown > 0) return "LAUNCH IN T-" + Math.ceil(run.countdown);
  if (run.alt >= GOD_ALT) return "DEEP SPACE — SURVIVE!";
  return "ASCENT — " + Math.round(run.alt) + " KM";
}