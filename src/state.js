/* persistent meta state: best flight time, best distance and best score */
let BEST = 0, BEST_DIST = 0, BEST_SCORE = 0;
try {
  BEST = +localStorage.getItem("hooman-besttime") || 0;
  BEST_DIST = +localStorage.getItem("hooman-bestdist") || 0;
  BEST_SCORE = +localStorage.getItem("hooman-bestscore") || 0;
} catch (e){}
const save = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e){} };

export const meta = {
  get best(){ return BEST; },
  get bestDist(){ return BEST_DIST; },
  get bestScore(){ return BEST_SCORE; },
  /* the score weighs both: flown kilometres plus flown seconds */
  score(secs, dist){ return Math.round(dist + secs); },
  submit(secs, dist){
    const sc = this.score(secs, dist);
    let nb = false;
    if (secs > BEST){ BEST = secs; save("hooman-besttime", BEST); nb = true; }
    if (dist > BEST_DIST){ BEST_DIST = dist; save("hooman-bestdist", BEST_DIST); nb = true; }
    if (sc > BEST_SCORE){ BEST_SCORE = sc; save("hooman-bestscore", BEST_SCORE); nb = true; }
    return nb;
  },
};
