/* persistent meta state: best flight time */
let BEST = 0;
try { BEST = +localStorage.getItem("hooman-besttime") || 0; } catch (e){}

export const meta = {
  get best(){ return BEST; },
  submit(secs){
    if (secs > BEST){
      BEST = secs;
      try { localStorage.setItem("hooman-besttime", String(BEST)); } catch (e){}
      return true;
    }
    return false;
  },
};