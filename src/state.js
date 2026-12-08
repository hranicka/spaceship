/* persistent meta state: best flight time, best distance, best score and
   the leaderboard (top flights with names, kept in localStorage) */
let BEST = 0, BEST_DIST = 0, BEST_SCORE = 0;
let BOARD = [], LAST_NAME = "";
try {
  BEST = +localStorage.getItem("hooman-besttime") || 0;
  BEST_DIST = +localStorage.getItem("hooman-bestdist") || 0;
  BEST_SCORE = +localStorage.getItem("hooman-bestscore") || 0;
  const raw = JSON.parse(localStorage.getItem("hooman-board") || "[]");
  if (Array.isArray(raw))
    BOARD = raw.filter(e => e && typeof e.name === "string" && isFinite(e.score));
  LAST_NAME = localStorage.getItem("hooman-name") || "";
} catch (e){}
const save = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e){} };

export const meta = {
  get best(){ return BEST; },
  get bestDist(){ return BEST_DIST; },
  get bestScore(){ return BEST_SCORE; },
  get board(){ return BOARD; },
  get lastName(){ return LAST_NAME; },
  /* the score weighs flown kilometres, flown seconds and pickup/graze bonuses */
  score(secs, dist, bonus = 0){ return Math.round(dist + secs + (bonus || 0)); },
  submit(secs, dist, bonus = 0){
    const sc = this.score(secs, dist, bonus);
    let nb = false;
    if (secs > BEST){ BEST = secs; save("hooman-besttime", BEST); nb = true; }
    if (dist > BEST_DIST){ BEST_DIST = dist; save("hooman-bestdist", BEST_DIST); nb = true; }
    if (sc > BEST_SCORE){ BEST_SCORE = sc; save("hooman-bestscore", BEST_SCORE); nb = true; }
    return nb;
  },
  /* log one finished flight under a name; the board keeps the top 8 */
  addBoard(name, secs, dist, bonus = 0){
    const entry = { name, score: this.score(secs, dist, bonus),
                    time: +secs.toFixed(1), dist: +dist.toFixed(1) };
    BOARD.push(entry);
    BOARD.sort((a, b) => b.score - a.score);
    BOARD = BOARD.slice(0, 8);
    LAST_NAME = name;
    save("hooman-board", JSON.stringify(BOARD));
    save("hooman-name", LAST_NAME);
    return entry;
  },
};
