import { GOD_ALT, POWER_MAX, FONT } from "../config.js";
import { meta } from "../state.js";
import { SFX } from "../audio/sfx.js";
import { t, num, fmtTime } from "./i18n.js";
import { resetTouch } from "./controls.js";
import { gyro, GYRO, stickPos } from "./gyro.js";

const $ = id => document.getElementById(id);
const el = {
  phase: $("phase"), time: $("time"), best: $("best"), hearts: $("hearts"),
  vignette: $("vignette"), shield: $("shieldTag"), dmgTag: $("dmgTag"), start: $("start"), over: $("over"), help: $("help"),
  powerTag: $("powerTag"), pwFill: $("pwFill"), pwPips: $("pwPips"),
  pauseBanner: $("pauseBanner"), toast: $("toast"), gyroCv: $("gyroCv"),
  overTitle: $("overTitle"), overKm: $("overKm"), overScore: $("overScore"),
  overBest: $("overBest"), overMedals: $("overMedals"), overTarget: $("overTarget"),
  board: $("board"), boardList: $("boardList"), boardForm: $("boardForm"),
  boardName: $("boardName"),
  tAlt: $("tAlt"), tSpd: $("tSpd"), tVs: $("tVs"), tHs: $("tHs"), tG: $("tG"),
  tVsBar: $("tVsBar"), tHsBar: $("tHsBar"),
  btnPause: $("btnPause"), btnMute: $("btnMute"), btnMusic: $("btnMusic"),
};

export function showOverlay(which){
  el.start.classList.toggle("show", which === "start");
  el.over.classList.toggle("show", which === "over");
  /* flight controls stay hidden behind title / game-over cards */
  document.body.classList.toggle("menu", which !== null);
  if (which !== null){
    el.pauseBanner.classList.remove("show");
    showToast("");
    resetTouch();
  }
}
export function toggleHelp(){ el.help.classList.toggle("hidden"); }

let toastTimer = null;
export function showToast(text, tone = "", ms = 2400){
  if (!el.toast) return;
  if (text && tone !== "danger" && el.toast.classList.contains("danger")) return;
  if (toastTimer){ clearTimeout(toastTimer); toastTimer = null; }
  if (!text){
    el.toast.className = "";
    el.toast.textContent = "";
    return;
  }
  el.toast.textContent = text;
  el.toast.className = "show" + (tone ? " " + tone : "");
  toastTimer = setTimeout(() => { el.toast.className = ""; }, ms);
}

/* the bottom of the top HUD band inside a horizontal span: the camera keeps
   the ship below it, so the ship never hides behind a panel. Hidden elements
   (media queries) contribute nothing. Both columns are scanned — the right
   stack (hearts / shield / utils) can reach into the ship's column on a
   narrow phone */
export function hudTopBottom(x0, x1){
  let b = 0;
  const nodes = [...["mission", "phase", "tele", "timeBox"].map(id => $(id)),
                 ...document.querySelectorAll("#hudRight > *")];
  for (const node of nodes){
    if (!node) continue;
    const r = node.getBoundingClientRect();
    if (!r.width || r.right < x0 || r.left > x1) continue;
    b = Math.max(b, r.bottom);
  }
  return b;
}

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
  if (el.btnMusic && txt.musicOff !== SFX.musicMuted){
    txt.musicOff = SFX.musicMuted;
    el.btnMusic.classList.toggle("off", SFX.musicMuted);
  }
}

/* the finished run's numbers, kept for the name entry on the card */
let overRun = null;

/* leaderboard: top flights under names; the fresh entry reads red */
function renderBoard(fresh){
  el.boardList.textContent = "";
  if (!meta.board.length){
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = t("board.empty");
    el.boardList.appendChild(li);
    return;
  }
  meta.board.forEach(e => {
    const li = document.createElement("li");
    li.textContent = e.name + " — " + e.score + "  (" + num(e.dist) + " km, " +
                     fmtTime(e.time) + ")";
    if (fresh && e === fresh) li.classList.add("new");
    el.boardList.appendChild(li);
  });
}

function renderTarget(score, prevBest){
  if (!el.overTarget) return;
  let txtLine = "";
  const saved = el.board.classList.contains("done");
  if (meta.board.length){
    const targetIdx = meta.board.reduce((acc, e, i) => (e.score > score ? i : acc), -1);
    if (targetIdx >= 0){
      const e = meta.board[targetIdx];
      txtLine = t("target.beat", { n: e.score - score + 1, r: targetIdx + 1, name: e.name });
    } else if (score > meta.board[0].score || (saved && meta.board[0].score === score)){
      txtLine = t("target.new1");
    } else {
      txtLine = t("target.beat", { n: 1, r: 1, name: meta.board[0].name });
    }
  } else {
    txtLine = score > prevBest && prevBest > 0 ? t("target.new1")
      : score > 0 && prevBest === 0 ? t("target.log1")
      : t("target.best", { n: Math.max(1, prevBest - score + 1) });
  }
  el.overTarget.textContent = txtLine;
  el.overTarget.classList.toggle("show", !!txtLine);
}

export function setOverCard(title, time, dist, score, bonus = 0, extras = {}){
  el.overTitle.textContent = title;
  el.overKm.textContent = t("over.km", { km: num(dist || 0), t: fmtTime(time || 0) });
  el.overScore.textContent = t("over.score", { n: score || 0 });
  el.overBest.textContent = t("over.best", { t: fmtTime(meta.best),
                                             km: num(meta.bestDist),
                                             s: meta.bestScore });
  const medals = Array.isArray(extras.medals) ? extras.medals : [];
  if (el.overMedals){
    el.overMedals.textContent = "";
    for (const [icon, key] of medals){
      const span = document.createElement("span");
      span.className = "medal";
      span.textContent = icon + " " + t(key);
      el.overMedals.appendChild(span);
    }
    el.overMedals.classList.toggle("show", medals.length > 0);
  }
  const prevBest = extras.prevBest ?? 0;
  overRun = { time: time || 0, dist: dist || 0, score: score || 0, bonus: bonus || 0, prevBest };
  renderTarget(overRun.score, prevBest);
  el.board.classList.remove("done");
  el.boardName.value = meta.lastName;
  renderBoard();
}

/* logging the name is once per run: the form hides after a save, and the
   field lets go so the card's fly-again keys are back */
el.boardForm.addEventListener("submit", ev => {
  ev.preventDefault();
  if (!overRun || el.board.classList.contains("done")) return;
  const name = el.boardName.value.trim().slice(0, 10) || t("board.default");
  const entry = meta.addBoard(name, overRun.time, overRun.dist, overRun.bonus);
  el.board.classList.add("done");
  renderBoard(entry);
  renderTarget(overRun.score, overRun.prevBest);
  el.boardName.blur();
});

/* the flight keys (W/A/S/D/R/P/M/H…) are captured by Phaser's keyboard
   manager, which preventDefaults them — that would eat letters typed into
   the name field. Stopping propagation at the field keeps typing pure DOM */
for (const ev of ["keydown", "keyup"])
  el.boardName.addEventListener(ev, e => e.stopPropagation());
/* Escape lets go of the field, so the card's fly-again keys come back */
el.boardName.addEventListener("keydown", e => {
  if (e.key === "Escape") el.boardName.blur();
});

/* restart a CSS pop animation on an element */
function bump(node){
  node.classList.remove("bump");
  void node.offsetWidth;               // reflow so the animation restarts
  node.classList.add("bump");
}

/* one soft red edge flash per hurt, restarted the same way */
export function hitFlash(){
  const v = el.vignette;
  v.classList.remove("hit");
  void v.offsetWidth;                  // reflow so the animation restarts
  v.classList.add("hit");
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

/* the tilt stick, bottom-center while the gyro flies the ship: the dot is
   the hold over the dead zones the input ignores — a band either side of
   straight, a slot between the throttle and the retro — beside the turn and
   thrust bars the flight input actually reads. Diagnostic by design: it
   shows exactly what the sensors report, so a bad hold is visible at a glance */
let gctx = null;
function rrect(g, x, y, w, h, r){
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function drawGyro(){
  const cv = el.gyroCv;
  if (!cv) return;
  if (!gctx) gctx = cv.getContext("2d");
  const g = gctx, d = gyro.dbg;
  g.clearRect(0, 0, 280, 112);
  g.lineWidth = 3; g.strokeStyle = "#1a1a1a";
  g.fillStyle = "rgba(18,22,36,.62)";
  rrect(g, 1.5, 1.5, 277, 109, 16); g.fill(); g.stroke();
  const stale = gyro.enabled && performance.now() - d.lastAt > 600;
  /* the stick box: x is the wheel, y the tip (up = thrust, down = retro) */
  const cx = 57, cy = 56, R = 42, at = (x, y) => [cx + x * (R - 6), cy + y * (R - 6)];
  rrect(g, cx - R, cy - R, 2 * R, 2 * R, 12);
  g.fillStyle = "rgba(255,255,255,.08)"; g.fill();
  g.strokeStyle = "rgba(255,255,255,.6)"; g.lineWidth = 2; g.stroke();
  g.strokeStyle = "rgba(255,255,255,.28)"; g.lineWidth = 1.5;
  const vline = x => { g.beginPath(); g.moveTo(x, cy - R + 5); g.lineTo(x, cy + R - 5); g.stroke(); };
  const hline = y => { g.beginPath(); g.moveTo(cx - R + 5, y); g.lineTo(cx + R - 5, y); g.stroke(); };
  vline(at(-GYRO.DZ_STEER / GYRO.RANGE_STEER, 0)[0]);
  vline(at(GYRO.DZ_STEER / GYRO.RANGE_STEER, 0)[0]);
  hline(at(0, stickPos(0, -GYRO.DZ_BURN, d.burnRange).y)[1]);
  hline(at(0, stickPos(0, GYRO.DZ_RETRO, d.burnRange).y)[1]);
  if (stale || d.calibrating){
    g.fillStyle = "#fff"; g.font = "bold 13px " + FONT;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(d.calibrating ? t("gyro.cal") : t("gyro.stale"), cx, cy);
  } else {
    const p = stickPos(d.steer, d.pitch, d.burnRange), [px, py] = at(p.x, p.y);
    g.beginPath(); g.arc(px, py, 8, 0, Math.PI * 2);
    g.fillStyle = "#ffd200"; g.fill();
    g.strokeStyle = "#1a1a1a"; g.lineWidth = 2; g.stroke();
  }
  /* the bars the flight input reads: turn, burn, retro */
  const barRow = (y, label, v, color) => {
    g.font = "bold 17px " + FONT; g.textAlign = "left"; g.textBaseline = "middle";
    g.fillStyle = "#fff"; g.fillText(label, 116, y + 8);
    g.strokeStyle = "rgba(255,255,255,.75)"; g.lineWidth = 2;
    g.strokeRect(142, y, 126, 16);
    g.fillStyle = color;
    if (label === "\u2194"){                      // signed, center-origin
      const w = Math.abs(v) * 61, x0 = v >= 0 ? 203 : 203 - w;
      if (w > 0) g.fillRect(x0, y + 2, w, 12);
    } else if (v > 0) g.fillRect(144, y + 2, Math.min(1, v) * 122, 12);
  };
  barRow(20, "\u2194", gyro.turn, "#ffd200");
  barRow(50, "\u25b2", gyro.burn, "#58e08a");
  barRow(80, "\u25bc", gyro.reverse, "#e63329");
}

export function updateHud(run){
  /* the big number is the score this run is flying right now: km + s + bonus */
  put("time", el.time, String(meta.score(run.time, run.dist, run.bonus || 0)));
  put("best", el.best, t("hud.bestN", { n: meta.bestScore }));
  const hs = el.hearts.children;
  for (let i = 0; i < 3; i++) cls("h" + i, hs[i], "h" + (i < run.hearts ? "" : " off"));
  if (hs[3]) cls("h3", hs[3], "h extra" + (run.hearts >= 4 ? " show" : ""));
  /* heart changes bump the counter so damage and repairs/boosts read clearly */
  if (updateHud.prevHearts !== undefined && run.hearts !== updateHud.prevHearts) bump(el.hearts);
  if (run.shield > 0 && !updateHud.hadShield) bump(el.shield);
  updateHud.prevHearts = run.hearts;
  updateHud.hadShield = run.shield > 0;
  const shielded = run.shield > 0;
  if (txt.shieldDisp !== shielded){
    txt.shieldDisp = shielded;
    el.shield.classList.toggle("show", shielded);
  }
  const damaged = run.phase === "launch" && run.hearts === 1;
  if (txt.dmgDisp !== damaged){
    txt.dmgDisp = damaged;
    el.dmgTag.classList.toggle("show", damaged);
  }
  /* battleship power: the shared pool as a quantized fill bar, one pip per
     shield level; the body class carries the touch fire button */
  const c = run.c;
  const bs = !!(c && c.battleship);
  if (txt.powerDisp !== bs){
    txt.powerDisp = bs;
    el.powerTag.classList.toggle("show", bs);
    document.body.classList.toggle("battleship", bs);
  }
  if (bs){
    const w = Math.round(c.power / POWER_MAX * 20) * 5;
    if (txt.pwW !== w){ txt.pwW = w; el.pwFill.style.width = w + "%"; }
    const low = c.power < 25;
    if (txt.pwLow !== low){ txt.pwLow = low; el.powerTag.classList.toggle("low", low); }
    const off = !c.shieldOn;
    if (txt.pwOff !== off){ txt.pwOff = off; el.powerTag.classList.toggle("shields-off", off); }
    const pips = el.pwPips.children;
    for (let i = 0; i < 3; i++) cls("pip" + i, pips[i], i < c.shieldLvl ? "" : "off");
    if (updateHud.prevLvl !== undefined && c.shieldLvl !== updateHud.prevLvl) bump(el.powerTag);
    updateHud.prevLvl = c.shieldLvl;
  }
  el.pauseBanner.classList.toggle("show", !!run.paused);
  put("phase", el.phase, run.paused ? t("phase.paused") : phaseLabel(run));
  /* the chip dresses for the regime: gold while the god holds the stage,
     navy in deep space, red rim when losing control, neutral on pad/pause */
  const battle = !!(run.c && run.c.battleship);
  const base = run.paused ? "" : run.god ? "god"
    : run.alt >= GOD_ALT ? (battle ? "battle" : "deep") : "";
  const dmgCls = damaged && !run.paused ? "dmg" : "";
  cls("regime", el.phase, base && dmgCls ? base + " " + dmgCls : base || dmgCls);
  syncButtons(run.paused);
  /* telemetry: speed in km/s on the game scale (1 km = 60 px); G is the
     proper acceleration the sim reports (every force but gravity) */
  const nz = v => (Math.abs(v) < 0.05 ? 0 : v);   // never print -0.0
  const spd = Math.hypot(run.R.vx, run.R.vy) / 60;
  const vs = nz(-run.R.vy / 60);   // the ship's own vertical speed, signed:
                                   // climb positive, freefall negative
  const hsV = nz(run.R.vx / 60);
  put("tAlt", el.tAlt, num(run.alt));
  put("tSpd", el.tSpd, num(spd));
  put("tVs", el.tVs, (vs >= 0 ? "+" : "") + num(vs));
  put("tHs", el.tHs, num(hsV));
  put("tG", el.tG, num(run.R.g));
  bar("vs", el.tVsBar, vs, 12);
  bar("hs", el.tHsBar, hsV, 6);
  if (document.body.classList.contains("gyro")) drawGyro();
}

function phaseLabel(run){
  const isTouch = document.body.classList.contains("touch");
  if (run.phase === "title") return t(isTouch ? "phase.holdTouch" : "phase.hold");
  if (run.god) return t("phase.god");
  if (run.phase === "over") return t("phase.over");
  if (run.countdown > 0) return t("phase.countdown", { n: Math.ceil(run.countdown) });
  if (run.onPad && run.phase === "launch")
    return t(isTouch ? "phase.igniteTouch" : "phase.ignite");
  if (run.alt >= GOD_ALT) return t(run.c && run.c.battleship ? "phase.battle" : "phase.deep");
  return t("phase.ascent", { n: Math.round(run.alt) });
}
