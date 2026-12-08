/* UI language: the browser's locale picks it — any cs* tag gets Czech,
   everything else English. Pure strings and lookups with no DOM or
   navigator access at import time, so the headless suite can hold both
   dictionaries to key parity. */

const en = {
  "doc.title": "NAŠE — HOOMAN-1: Survive & Fly",

  "phase.hold": "SYSTEMS HOLD — PRESS SPACE",
  "phase.god": "THE GOD SPEAKS",
  "phase.over": "GAME OVER",
  "phase.countdown": "LAUNCH IN T-{n}",
  "phase.deep": "DEEP SPACE — SURVIVE!",
  "phase.ascent": "ASCENT — {n} KM",
  "phase.paused": "PAUSED",

  "hud.score": "SCORE",
  "hud.best0": "BEST 0",
  "hud.bestN": "BEST {n}",
  "hud.shield": "SHIELD",

  "tele.alt": "ALT",
  "tele.spd": "SPD",
  "tele.vs": "V/S",
  "tele.hs": "H/S",
  "tele.g": "G",

  "hint.strafe": "strafe",
  "hint.thrust": "thrust",
  "hint.retro": "retro",
  "hint.boost": "boost",
  "hint.pause": "pause",
  "hint.sound": "sound",
  "hint.help": "help",
  "hint.restart": "restart",

  "util.pause": "pause (P)",
  "util.sound": "sound (M)",
  "util.help": "help (H)",
  "util.restart": "restart (R)",

  "ctl.left": "rotate left",
  "ctl.right": "rotate right",
  "ctl.boost": "boost",
  "ctl.rev": "reverse thrust",
  "ctl.burn": "main engine",

  "help.title": "How to fly",
  "help.strafe": "strafe sideways (hull banks into it)",
  "help.thrust": "main engine (nose direction)",
  "help.retro": "retro brake (kills drift, even in vacuum)",
  "help.boost": "boost (higher speed cap)",
  "help.start": "start / restart",
  "help.gravity1": "Earth has gravity & air drag —",
  "help.gravity2": "space has neither. Survive for time!",
  "help.touch": "touch: hold the sky — the ship flies toward it · " +
                "◀▶ rotate · ▲ thrust · ▼ reverse · BST boost",

  "start.tag": "launch · survive · race for time",
  "start.sub": "rotate & thrust · birds below · a god above · monsters in space",
  "start.hint": "press SPACE to launch",
  "start.hintTouch": "tap anywhere to launch",

  "title.over": "GAME OVER",
  "title.newBest": "NEW BEST!",
  "title.crash": "CRASH LANDING",

  "over.km": "you flew {km} km in {t}",
  "over.score": "score {n}  (km + s)",
  "over.best": "best: {t} · {km} km · score {s}",

  "board.empty": "no flights logged yet",
  "board.ph": "your name",
  "board.save": "log name",
  "over.hint": "press SPACE or R to fly again",
  "over.hintTouch": "tap to fly again",

  "god.0": "MORTAL CHILD…",
  "god.1": "THIS SKY IS MINE.",
  "god.2": "BEHOLD:",
  "god.3": "DODGE MY BOLTS!",
  "god.4": "BE BLESSED, SMALL ONE.",
};

const cs = {
  "doc.title": "NAŠE — HOOMAN-1: přežij a let",

  "phase.hold": "POHOTOVOST — STISKNI SPACE",
  "phase.god": "BŮH MLUVÍ",
  "phase.over": "KONEC HRY",
  "phase.countdown": "START ZA T-{n}",
  "phase.deep": "HLUBOKÝ VESMÍR — PŘEŽIJ!",
  "phase.ascent": "STOUPÁNÍ — {n} KM",
  "phase.paused": "PAUZA",

  "hud.score": "SKÓRE",
  "hud.best0": "REKORD 0",
  "hud.bestN": "REKORD {n}",
  "hud.shield": "ŠTÍT",

  "tele.alt": "VÝŠ",
  "tele.spd": "RYCH",
  "tele.vs": "SVIS",
  "tele.hs": "VODO",
  "tele.g": "G",

  "hint.strafe": "do stran",
  "hint.thrust": "tlak",
  "hint.retro": "retro",
  "hint.boost": "zrychli",
  "hint.pause": "pauza",
  "hint.sound": "zvuk",
  "hint.help": "nápověda",
  "hint.restart": "restart",

  "util.pause": "pauza (P)",
  "util.sound": "zvuk (M)",
  "util.help": "nápověda (H)",
  "util.restart": "restart (R)",

  "ctl.left": "otočit doleva",
  "ctl.right": "otočit doprava",
  "ctl.boost": "zrychlit",
  "ctl.rev": "zpětný tah",
  "ctl.burn": "hlavní motor",

  "help.title": "Jak létat",
  "help.strafe": "boční smyk (trup se do něj naklání)",
  "help.thrust": "hlavní motor (ve směru nosu)",
  "help.retro": "retro brzda (zniží drift i ve vakuu)",
  "help.boost": "zrychlení (vyšší strop rychlosti)",
  "help.start": "start / restart",
  "help.gravity1": "Země má gravitaci i odpor vzduchu —",
  "help.gravity2": "vesmír nic z toho — přežij, co nejdéle!",
  "help.touch": "dotyk: drž prst na obloze — loď letí k němu · " +
                "◀▶ otáčení · ▲ tlak · ▼ retro · BST zrychli",

  "start.tag": "vzlét · přežij · závod s časem",
  "start.sub": "otáčení a tlak · ptáci dole · bůh nahoře · monstra ve vesmíru",
  "start.hint": "stiskni SPACE a vzlétni",
  "start.hintTouch": "klepni kdekoli ke startu",

  "title.over": "KONEC HRY",
  "title.newBest": "NOVÝ REKORD!",
  "title.crash": "TVRDÉ PŘISTÁNÍ",

  "over.km": "{km} km za {t}",
  "over.score": "skóre {n}  (km + s)",
  "over.best": "rekord: {t} · {km} km · skóre {s}",

  "board.empty": "zatím žádné lety v žebříčku",
  "board.ph": "tvé jméno",
  "board.save": "zapsat jméno",
  "over.hint": "stiskni SPACE nebo R pro nový let",
  "over.hintTouch": "klepni pro nový let",

  "god.0": "SMRTELNÉ DÍTĚ…",
  "god.1": "TATO OBLOHA JE MOJE.",
  "god.2": "HLE:",
  "god.3": "VYHÝBEJ MÉ BLESKY!",
  "god.4": "BUĎ POŽEHNÁN, MALÝ.",
};

export const LOCALES = { en, cs };

let lang = "en";

export function setLang(l){ lang = LOCALES[l] ? l : "en"; }

/* the first browser tag that is Czech wins; the rest of the world English */
export function detectLang(tags){
  return (tags || []).some(tag => /^cs(-|$)/i.test(tag)) ? "cs" : "en";
}

export function initLang(nav){
  const n = nav || (typeof navigator !== "undefined" ? navigator : null);
  setLang(detectLang([...((n && n.languages) || []), n && n.language]));
  return lang;
}

/* {name} placeholders take the params object; unknown keys render as-is */
export function t(key, params){
  const s = LOCALES[lang][key] || LOCALES.en[key] || key;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? params[k] : m));
}

/* locale decimal comma: Czech writes 7,3 where English writes 7.3 */
const dec = s => (lang === "cs" ? s.replace(".", ",") : s);
export const num = (v, d = 1) => dec(v.toFixed(d));
export const fmtTime = s =>
  lang === "cs" ? "T+" + dec(s.toFixed(1)) + " s" : "T+" + s.toFixed(1) + "s";

/* fills the static DOM once at boot: text, button titles, aria labels,
   placeholders and the document title; dynamic strings go through t()
   where they are made */
export function applyLang(root){
  const doc = root || document;
  for (const el of doc.querySelectorAll("[data-i18n]"))
    el.textContent = t(el.getAttribute("data-i18n"));
  for (const el of doc.querySelectorAll("[data-i18n-title]"))
    el.title = t(el.getAttribute("data-i18n-title"));
  for (const el of doc.querySelectorAll("[data-i18n-aria]"))
    el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
  for (const el of doc.querySelectorAll("[data-i18n-ph]"))
    el.placeholder = t(el.getAttribute("data-i18n-ph"));
  document.title = t("doc.title");
  document.documentElement.lang = lang;
}
