/* battleship combat state: one shared power pool for guns and shields.
   Plain object + pure steps, like the rocket — the scene owns it on run.c
   and the headless suite drives it directly */
import { POWER_MAX, LASER_COST, FIRE_CD, SHIELD_LEVELS,
         SHIELD_DRAIN, SHIELD_HIT_COST, POWER_REFILL } from "../config.js";

export const makeCombat = () => ({ battleship: false, power: 0, shieldLvl: 0,
                                   shieldOn: false, fireCd: 0 });

export function upgradeShip(c){
  c.battleship = true;
  c.power = POWER_MAX;
  c.shieldLvl = SHIELD_LEVELS;
  c.shieldOn = true;
  c.fireCd = 0;
}

/* the pilot switches the shields on and off — off is free but unprotected,
   on drains the pool per level. Returns true when the state flipped */
export function toggleShield(c){
  if (!c.battleship || c.shieldLvl <= 0) return false;
  c.shieldOn = !c.shieldOn;
  return true;
}

/* one frame of the combat systems: shield drain while raised and airborne,
   plus hold-to-fire gating. Returns bit flags: 1 = a shot fires this frame,
   2 = the pool ran dry and the shields collapsed */
export function stepCombat(c, dt, fire, airborne){
  let out = 0;
  c.fireCd = Math.max(0, c.fireCd - dt);
  if (!c.battleship) return 0;
  if (airborne && c.shieldOn && c.shieldLvl > 0){
    c.power -= SHIELD_DRAIN * c.shieldLvl * dt;
    if (c.power <= 0){ c.power = 0; c.shieldLvl = 0; out |= 2; }
  }
  if (fire && airborne && c.fireCd <= 0 && c.power >= LASER_COST){
    c.power -= LASER_COST;
    c.fireCd = FIRE_CD;
    out |= 1;
    if (c.power <= 0){ c.power = 0; c.shieldLvl = 0; out |= 2; }
  }
  return out;
}

/* a hit on the battleship's raised shields: one level and a chunk of power.
   Returns true when absorbed; the last sliver of power collapses the rest */
export function absorbHit(c){
  if (!c.battleship || !c.shieldOn || c.shieldLvl <= 0 || c.power <= 0) return false;
  c.shieldLvl--;
  c.power = Math.max(0, c.power - SHIELD_HIT_COST);
  if (c.power <= 0) c.shieldLvl = 0;
  return true;
}

/* a power drop: refill the pool and raise one shield level */
export function refillPower(c){
  c.power = Math.min(POWER_MAX, c.power + POWER_REFILL);
  c.shieldLvl = Math.min(SHIELD_LEVELS, c.shieldLvl + 1);
}