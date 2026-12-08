/* UI language: the browser's locale picks it — any cs* tag gets Czech,
   everything else English. Pure strings and lookups with no DOM or
   navigator access at import time, so the headless suite can hold both
   dictionaries to key parity. */

const en = {
  "doc.title": "NAŠA — HOOMAN-1: Survive & Fly",

  "phase.hold": "SYSTEMS HOLD — PRESS SPACE",
  "phase.holdTouch": "SYSTEMS HOLD — TAP TO FLY",
  "phase.ignite": "IGNITION — HOLD ↑/W",
  "phase.igniteTouch": "IGNITION — HOLD ▲",
  "phase.god": "THE GOD SPEAKS",
  "phase.over": "GAME OVER",
  "phase.countdown": "LAUNCH IN T-{n}",
  "phase.deep": "DEEP SPACE — SURVIVE!",
  "phase.battle": "BATTLESHIP — FIGHT BACK!",
  "phase.ascent": "ASCENT — {n} KM",
  "phase.paused": "PAUSED",
  "pause.banner": "PAUSED — press P to resume",
  "pause.bannerTouch": "PAUSED — tap to resume",

  "hud.score": "SCORE",
  "hud.best0": "BEST 0",
  "hud.bestN": "BEST {n}",
  "hud.shield": "SHIELD",
  "hud.power": "weapon & shield power",
  "hud.dmg": "⚠ LOSING CONTROL",
  "toast.dmg": "HULL CRUSHED — LOSING CONTROL!",
  "pop.dmg": "LOSING CONTROL!",
  "toast.upgrade": "BATTLESHIP ONLINE — HOLD SPACE TO FIRE!",
  "toast.upgradeTouch": "BATTLESHIP ONLINE — HOLD THE FIRE BUTTON!",
  "pop.upgrade": "BATTLESHIP!",
  "toast.gyro": "TIP FORWARD TO FLY · TURN TO STEER",
  "toast.gyroNo": "GYRO UNAVAILABLE ON THIS DEVICE",
  "gyro.cal": "HOLD STILL…",
  "gyro.stale": "NO SIGNAL",
  "pop.shieldOn": "SHIELDS UP!",
  "pop.shieldOff": "SHIELDS DOWN!",

  "tele.alt": "ALT",
  "tele.spd": "SPD",
  "tele.vs": "V/S",
  "tele.hs": "H/S",
  "tele.g": "G",

  "hint.strafe": "rotate",
  "hint.thrust": "thrust",
  "hint.retro": "retro",
  "hint.boost": "boost",
  "hint.shield": "shields",
  "hint.pause": "pause",
  "hint.sound": "sound",
  "hint.music": "music",
  "hint.help": "help",
  "hint.restart": "restart",

  "util.pause": "pause (P)",
  "util.sound": "sound effects (M)",
  "util.music": "music (N)",
  "util.gyro": "gyro steering (tilt stick)",
  "util.help": "help (H)",
  "util.restart": "restart (R)",

  "ctl.left": "rotate left",
  "ctl.right": "rotate right",
  "ctl.boost": "boost",
  "ctl.rev": "reverse thrust",
  "ctl.burn": "main engine",
  "ctl.fire": "fire lasers",

  "help.title": "How to fly",
  "help.strafe": "rotate freely 360° (even upside down)",
  "help.thrust": "main engine (nose direction)",
  "help.retro": "retro brake (kills drift, even in vacuum)",
  "help.boost": "boost (higher speed cap)",
  "help.start": "start / restart",
  "help.fire": "· fire lasers once upgraded",
  "help.shield": "toggle battleship shields (or tap the power meter)",
  "help.gravity1": "Earth has gravity & air drag —",
  "help.gravity2": "space has neither. Survive for time!",
  "help.touch": "touch: hold the sky — ship turns and burns toward it · " +
                "↺↻ rotate · ▲ thrust · ▼ reverse · BST boost · FIRE lasers",
  "help.gyro": "G: turn the phone like a wheel to steer · tip it forward to thrust, " +
               "back to brake · shake toggles shields",

  "start.tag": "launch · survive · race for time",
  "start.sub": "rotate & thrust 360° · UFOs & orbit debris · monsters in deep space",
  "start.hint": "press SPACE to launch",
  "start.hintTouch": "tap anywhere to launch",

  "title.over": "GAME OVER",
  "title.newBest": "NEW BEST!",
  "title.crash": "CRASH LANDING",

  "over.km": "you flew {km} km in {t}",
  "over.score": "score {n}  (km + s + ★)",
  "over.best": "best: {t} · {km} km · score {s}",

  "pop.graze": "CLOSE CALL! +{n}",
  "pop.shield": "SHIELD!",
  "pop.repair": "HULL REPAIRED!",
  "pop.heart": "EXTRA HEART! +1 ♥",
  "pop.comet": "COMET! +{n} & SHIELD!",
  "pop.balloon": "POP! +{n}",
  "pop.streak": "+{n} ×{x}",
  "pop.power": "POWER +40!",
  "pop.kill": "SPLAT! +{n}",
  "pop.powerLost": "POWER LOST!",

  "event.comet": "GOLDEN COMET!",
  "event.shower": "METEOR SHOWER!",

  "medal.space": "SPACE",
  "medal.god": "GOD SURVIVOR",
  "medal.orbs": "ORB HUNTER",
  "medal.graze": "ACE DODGER",
  "medal.comet": "COMET CATCHER",
  "medal.battleship": "BATTLESHIP",
  "medal.hunter": "MONSTER HUNTER",

  "target.new1": "NEW #1 RECORD!",
  "target.log1": "Log your name to set #1!",
  "target.beat": "+{n} pts to beat #{r} ({name})",
  "target.best": "+{n} pts to beat personal best",

  "mile.strato": "15 KM — STRATOSPHERE!",
  "mile.edge": "50 KM — EDGE OF SPACE!",
  "mile.karman": "100 KM — KÁRMÁN LINE!",
  "mile.debris": "ORBITAL BELT — SPACE DEBRIS!",
  "mile.s1": "DEEP SPACE — MONSTERS AWAKE!",
  "mile.s2": "SECTOR 2 — HUNTERS AWAKE!",
  "mile.s3": "SECTOR 3 — SWARM RISING!",
  "mile.s4": "SECTOR 4 — OVERDRIVE!",

  "board.empty": "no flights logged yet",
  "board.ph": "your name",
  "board.save": "log name",
  "board.default": "ACE",
  "over.hint": "press SPACE or R to fly again",
  "over.hintTouch": "tap to fly again",

  "god.0": "MORTAL CHILD…",
  "god.1": "THIS SKY IS MINE.",
  "god.2": "BEHOLD:",
  "god.3": "DODGE MY BOLTS!",
  "god.4": "BE BLESSED, SMALL ONE.",
};

const cs = {
  "doc.title": "NAŠA — HOOMAN-1: Přežij a leť",

  "phase.hold": "POHOTOVOST — STISKNI SPACE",
  "phase.holdTouch": "POHOTOVOST — KLEPNI",
  "phase.ignite": "ZÁŽEH — DRŽ ↑/W",
  "phase.igniteTouch": "ZÁŽEH — DRŽ ▲",
  "phase.god": "BŮH MLUVÍ",
  "phase.over": "KONEC HRY",
  "phase.countdown": "START ZA T-{n}",
  "phase.deep": "HLUBOKÝ VESMÍR — PŘEŽIJ!",
  "phase.battle": "BOJOVÁ LOĎ — PAL!",
  "phase.ascent": "STOUPÁNÍ — {n} KM",
  "phase.paused": "PAUZA",
  "pause.banner": "PAUZA — pokračuj klávesou P",
  "pause.bannerTouch": "PAUZA — klepni pro pokračování",

  "hud.score": "SKÓRE",
  "hud.best0": "REKORD 0",
  "hud.bestN": "REKORD {n}",
  "hud.shield": "ŠTÍT",
  "hud.power": "energie zbraní a štítů",
  "hud.dmg": "⚠ ZTRÁTA KONTROLY",
  "toast.dmg": "POŠKOZENÝ TRUP — LOĎ ZTRÁCÍ KONTROLU!",
  "pop.dmg": "ZTRÁTA KONTROLY!",
  "toast.upgrade": "BOJOVÁ LOĎ ONLINE — DRŽ SPACE A PAL!",
  "toast.upgradeTouch": "BOJOVÁ LOĎ ONLINE — DRŽ TLAČÍTKO PAL!",
  "pop.upgrade": "BOJOVÁ LOĎ!",
  "toast.gyro": "NAKLOŇ DOPŘEDU PRO LET · OTÁČEJ JAKO VOLANTEM",
  "toast.gyroNo": "GYRO NA TOMTO ZAŘÍZENÍ NENÍ DOSTUPNÉ",
  "gyro.cal": "NEPOHYBUJ…",
  "gyro.stale": "ŽÁDNÝ SIGNÁL",
  "pop.shieldOn": "ŠTÍTY ZAPNUTY!",
  "pop.shieldOff": "ŠTÍTY VYPNUTY!",

  "tele.alt": "VÝŠ",
  "tele.spd": "RYCH",
  "tele.vs": "SVIS",
  "tele.hs": "VODO",
  "tele.g": "G",

  "hint.strafe": "otočit",
  "hint.thrust": "tah",
  "hint.retro": "retro",
  "hint.boost": "boost",
  "hint.shield": "štíty",
  "hint.pause": "pauza",
  "hint.sound": "zvuk",
  "hint.music": "hudba",
  "hint.help": "nápověda",
  "hint.restart": "restart",

  "util.pause": "pauza (P)",
  "util.sound": "zvukové efekty (M)",
  "util.music": "hudba (N)",
  "util.gyro": "řízení náklonem (nakláněj pro let)",
  "util.help": "nápověda (H)",
  "util.restart": "restart (R)",

  "ctl.left": "otočit doleva",
  "ctl.right": "otočit doprava",
  "ctl.boost": "boost",
  "ctl.rev": "zpětný tah",
  "ctl.burn": "hlavní motor",
  "ctl.fire": "palba laserem",

  "help.title": "Jak létat",
  "help.strafe": "otočení o 360° (klidně i hlavou dolů)",
  "help.thrust": "hlavní motor (ve směru nosu)",
  "help.retro": "retro brzda (brzdí drift i ve vakuu)",
  "help.boost": "boost (vyšší strop rychlosti)",
  "help.start": "start / restart",
  "help.fire": "· pal lasers (po přestavbě lodi)",
  "help.shield": "přepíná štíty bojové lodi (nebo klepni na ukazatel energie)",
  "help.gravity1": "Země má gravitaci i odpor vzduchu —",
  "help.gravity2": "vesmír nic z toho. Přežij co nejdéle!",
  "help.touch": "dotyk: drž prst na obloze — loď se otočí a letí k němu · " +
                "↺↻ otočení · ▲ tah · ▼ retro · BST boost · FIRE lasers",
  "help.gyro": "G: otáčej telefonem jako volantem · nakloň dopředu pro tah, " +
               "zpět pro brzdu · trhnutí přepíná štíty",

  "start.tag": "vzlétni · přežij · závoď s časem",
  "start.sub": "otoč se o 360° a leť · balónky i UFO · trosky na oběžné dráze · monstra",
  "start.hint": "stiskni SPACE a vzlétni",
  "start.hintTouch": "klepni kdekoli ke startu",

  "title.over": "KONEC HRY",
  "title.newBest": "NOVÝ REKORD!",
  "title.crash": "TVRDÉ PŘISTÁNÍ",

  "over.km": "{km} km za {t}",
  "over.score": "skóre {n}  (km + s + ★)",
  "over.best": "rekord: {t} · {km} km · skóre {s}",

  "pop.graze": "TĚSNĚ! +{n}",
  "pop.shield": "ŠTÍT!",
  "pop.repair": "TRUP OPRAVEN!",
  "pop.heart": "SRDCE NAVÍC! +1 ♥",
  "pop.comet": "KOMETA! +{n} A ŠTÍT!",
  "pop.balloon": "PRÁSK! +{n}",
  "pop.streak": "+{n} ×{x}",
  "pop.power": "ENERGIE +40!",
  "pop.kill": "SESTŘEL! +{n}",
  "pop.powerLost": "ENERGIE VYČERPÁNA!",

  "event.comet": "ZLATÁ KOMETA!",
  "event.shower": "METEORICKÝ ROJ!",

  "medal.space": "VESMÍR",
  "medal.god": "PŘEŽIL BOHA",
  "medal.orbs": "LOVEC ORBŮ",
  "medal.graze": "MISTR ÚHYBŮ",
  "medal.comet": "LOVEC KOMET",
  "medal.battleship": "BOJOVÁ LOĎ",
  "medal.hunter": "LOVEC MONSTER",

  "target.new1": "NOVÉ 1. MÍSTO!",
  "target.log1": "Zapiš jméno a nastav #1!",
  "target.beat": "chybí {n} b. na #{r} ({name})",
  "target.best": "chybí {n} b. na rekord",

  "mile.strato": "15 KM — STRATOSFÉRA!",
  "mile.edge": "50 KM — HRANICE VESMÍRU!",
  "mile.karman": "100 KM — KÁRMÁNOVA HRANICE!",
  "mile.debris": "OBĚŽNÁ DRÁHA — VESMÍRNÉ SMETÍ!",
  "mile.s1": "HLUBOKÝ VESMÍR — MONSTRA SE BUDÍ!",
  "mile.s2": "SEKTOR 2 — LOVCI SE BUDÍ!",
  "mile.s3": "SEKTOR 3 — ROJ SÍLÍ!",
  "mile.s4": "SEKTOR 4 — MAXIMÁLNÍ POPLACH!",

  "board.empty": "zatím žádné lety v žebříčku",
  "board.ph": "tvé jméno",
  "board.save": "zapsat jméno",
  "board.default": "ESO",
  "over.hint": "stiskni SPACE nebo R pro nový let",
  "over.hintTouch": "klepni pro nový let",

  "god.0": "SMRTELNÉ DÍTĚ…",
  "god.1": "TATO OBLOHA JE MOJE.",
  "god.2": "HLE:",
  "god.3": "UHNI MÝM BLESKŮM!",
  "god.4": "BUĎ POŽEHNÁNO, DÍTĚ.",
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
