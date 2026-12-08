/* synthesized Web Audio: engine rumble + sub + jet crackle + wind + RCS hiss
   mixed against atmospheric density, plus one-shot events, a cathedral
   reverb bus and the 80s/90s synth & organ music engine (src/audio/music.js).
   Created on first gesture. The finished run is answered by a synthesized
   laugh on its own bus, so the card can cut it. */
import { createMusic } from "./music.js";

let ctxA = null, master, sfxG, sfxRevG, rumbleG, rumbleF, subG, subO, crackleG, crackleF, windG, rcsG, noiseBuf, brownBuf;
let revIn, music = null, driveCurve = null;
let laughG = null, laughGen = 0;
let ambG = null, ambMode = null, ambNodes = [], ambTimer = null, ambDelay = null;
let muted = false, musicMuted = false;

function makeDriveCurve(amount = 24){
  const n = 256, c = new Float32Array(n);
  for (let i = 0; i < n; i++){
    const x = i * 2 / n - 1;
    c[i] = ((3 + amount) * x * 20 * (Math.PI / 180)) / (Math.PI + amount * Math.abs(x));
  }
  return c;
}

function makeNoise(brown){
  const len = ctxA.sampleRate * 2, b = ctxA.createBuffer(1, len, ctxA.sampleRate);
  const d = b.getChannelData(0); let last = 0;
  for (let i = 0; i < len; i++){
    const w = Math.random() * 2 - 1;
    if (brown){ last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  return b;
}
/* a synthesized impulse response: decaying noise — the cathedral the
   blasts echo in and the church the god's chorale is sung in */
function makeImpulse(dur, decay){
  const len = Math.floor(ctxA.sampleRate * dur);
  const b = ctxA.createBuffer(2, len, ctxA.sampleRate);
  for (let ch = 0; ch < 2; ch++){
    const d = b.getChannelData(ch);
    for (let i = 0; i < len; i++)
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return b;
}
function ensure(){
  if (ctxA){ if (ctxA.state === "suspended") ctxA.resume(); return true; }
  try { ctxA = new (window.AudioContext || window.webkitAudioContext)(); }
  catch (e){ return false; }
  master = ctxA.createGain(); master.gain.value = 0.5;
  /* the effects bus: the sound toggle gates only these — the music keeps
     its own path to the master, gated by the music toggle */
  sfxG = ctxA.createGain(); sfxG.gain.value = muted ? 0 : 1; sfxG.connect(master);
  const comp = ctxA.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 18; comp.ratio.value = 6;
  comp.attack.value = 0.005; comp.release.value = 0.15;
  master.connect(comp); comp.connect(ctxA.destination);
  noiseBuf = makeNoise(false); brownBuf = makeNoise(true);
  driveCurve = makeDriveCurve(24);
  const rs = ctxA.createBufferSource(); rs.buffer = brownBuf; rs.loop = true;
  rumbleF = ctxA.createBiquadFilter(); rumbleF.type = "lowpass"; rumbleF.frequency.value = 200;
  rumbleG = ctxA.createGain(); rumbleG.gain.value = 0;
  rs.connect(rumbleF); rumbleF.connect(rumbleG); rumbleG.connect(sfxG); rs.start();
  subO = ctxA.createOscillator(); subO.type = "sine"; subO.frequency.value = 44;
  subG = ctxA.createGain(); subG.gain.value = 0;
  subO.connect(subG); subG.connect(sfxG); subO.start();
  /* jet crackle: band-passed white noise that opens up with thrust, the
     "flame licks" layer on top of the brown-noise rumble */
  const cs = ctxA.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true;
  crackleF = ctxA.createBiquadFilter(); crackleF.type = "bandpass";
  crackleF.frequency.value = 1400; crackleF.Q.value = 0.7;
  crackleG = ctxA.createGain(); crackleG.gain.value = 0;
  cs.connect(crackleF); crackleF.connect(crackleG); crackleG.connect(sfxG); cs.start();
  const ws = ctxA.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
  const wf = ctxA.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 600; wf.Q.value = 0.8;
  windG = ctxA.createGain(); windG.gain.value = 0;
  ws.connect(wf); wf.connect(windG); windG.connect(sfxG); ws.start();
  const rcsS = ctxA.createBufferSource(); rcsS.buffer = noiseBuf; rcsS.loop = true;
  const rcsF = ctxA.createBiquadFilter(); rcsF.type = "highpass"; rcsF.frequency.value = 2800;
  rcsG = ctxA.createGain(); rcsG.gain.value = 0;
  rcsS.connect(rcsF); rcsF.connect(rcsG); rcsG.connect(sfxG); rcsS.start();
  /* the cathedral: one reverb bus the big blasts echo into and the god's
     church organ is sung through */
  revIn = ctxA.createGain();
  const conv = ctxA.createConvolver(); conv.buffer = makeImpulse(2.6, 2.4);
  const revOut = ctxA.createGain(); revOut.gain.value = 0.55;
  revIn.connect(conv); conv.connect(revOut); revOut.connect(master);
  /* the effects' reverb send rides the same sound toggle */
  sfxRevG = ctxA.createGain(); sfxRevG.gain.value = muted ? 0 : 1; sfxRevG.connect(revIn);
  music = createMusic(ctxA, master, revIn, noiseBuf);
  music.setMuted(musicMuted);
  /* the laugh bus: the falling growl that answers the wreck, echoed into
     the same cathedral and cuttable as one */
  laughG = ctxA.createGain(); laughG.gain.value = 0;
  const laughWet = ctxA.createGain(); laughWet.gain.value = 0.45;
  laughG.connect(sfxG); laughG.connect(laughWet); laughWet.connect(sfxRevG);
  ambG = ctxA.createGain(); ambG.gain.value = 0;
  const ambWet = ctxA.createGain(); ambWet.gain.value = 0.35;
  ambG.connect(master); ambG.connect(ambWet); ambWet.connect(revIn);
  return true;
}
function blip(freq, dur, type, vol){
  if (!ctxA) return;
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = type; o.frequency.value = freq; o.connect(g); g.connect(sfxG);
  const t = ctxA.currentTime;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
function burst(vol, dur, hp, wet){
  if (!ctxA) return;
  const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
  const f = ctxA.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
  const g = ctxA.createGain(); s.connect(f); f.connect(g); g.connect(sfxG);
  if (wet) g.connect(sfxRevG);
  const t = ctxA.currentTime;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.start(t); s.stop(t + dur);
}
/* a noise body sweeping down in brightness — the bomb's blast front rolling
   out from the crack */
function sweep(vol, dur, f0, f1, wet){
  if (!ctxA) return;
  const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
  const f = ctxA.createBiquadFilter(); f.type = "lowpass";
  const t = ctxA.currentTime;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = ctxA.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(sfxG);
  if (wet) g.connect(sfxRevG);
  s.start(t); s.stop(t + dur + 0.05);
}
/* an oscillator falling from f0 to f1 — the sub thump under a blast */
function drop(f0, f1, dur, type, vol, wet){
  if (!ctxA) return;
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = type; o.connect(g); g.connect(sfxG);
  if (wet) g.connect(sfxRevG);
  const t = ctxA.currentTime;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
/* saturated noise body sweeping down for heavy comic explosions */
function boomBody(buf, vol, dur, f0, f1, wet, delay = 0){
  if (!ctxA) return;
  const t = ctxA.currentTime + delay;
  const s = ctxA.createBufferSource(); s.buffer = buf; s.loop = true;
  const f = ctxA.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 1.6;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  const sh = ctxA.createWaveShaper(); sh.curve = driveCurve; sh.oversample = "2x";
  const g = ctxA.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(f); f.connect(sh); sh.connect(g); g.connect(sfxG);
  if (wet) g.connect(sfxRevG);
  s.start(t); s.stop(t + dur + 0.05);
}
/* chest-thumping saturated transient pitch drop for blast impact */
function punch(f0, f1, dur, vol, wet, delay = 0){
  if (!ctxA) return;
  const t = ctxA.currentTime + delay;
  const sh = ctxA.createWaveShaper(); sh.curve = driveCurve;
  const g = ctxA.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  sh.connect(g); g.connect(sfxG);
  if (wet) g.connect(sfxRevG);
  for (const type of ["sine", "triangle"]){
    const o = ctxA.createOscillator(), og = ctxA.createGain();
    o.type = type; og.gain.value = type === "sine" ? 0.8 : 0.4;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(og); og.connect(sh);
    o.start(t); o.stop(t + dur + 0.03);
  }
}
/* one ambient bird call at time t0: a rising-falling sine chirp */
function chirpAt(t0, f0, vol){
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = "sine"; o.connect(g); g.connect(sfxG);
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t0 + 0.05);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t0 + 0.13);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
  o.start(t0); o.stop(t0 + 0.18);
}

/* one syllable of the comical sad-laugh (tu-du-du-tuuu): muted-brass
   detuned saw pair + sub octave through a vocal wah filter; the final note
   sags downward with a mocking vibrato/wah wobble */
function sadNote(t0, f0, f1, dur, vol, wobble){
  const g = ctxA.createGain();
  g.connect(laughG);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.025);
  g.gain.setValueAtTime(vol * 0.88, t0 + Math.max(0.03, dur * (wobble ? 0.45 : 0.72)));
  g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
  const lp = ctxA.createBiquadFilter(); lp.type = "lowpass"; lp.Q.value = 2.4;
  lp.frequency.setValueAtTime(380, t0);
  lp.frequency.exponentialRampToValueAtTime(1550, t0 + Math.min(0.07, dur * 0.35));
  lp.frequency.exponentialRampToValueAtTime(wobble ? 520 : 680, t0 + dur);
  const bp = ctxA.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 780; bp.Q.value = 1.6;
  const bg = ctxA.createGain(); bg.gain.value = 0.55;
  lp.connect(g);
  lp.connect(bp); bp.connect(bg); bg.connect(g);
  const oscs = [];
  const addOsc = (type, from, to, amp) => {
    const o = ctxA.createOscillator(), og = ctxA.createGain();
    o.type = type; og.gain.value = amp;
    o.frequency.setValueAtTime(from, t0);
    o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    o.connect(og); og.connect(lp);
    o.start(t0); o.stop(t0 + dur + 0.05);
    oscs.push(o);
  };
  addOsc("sawtooth", f0, f1, 0.72);
  addOsc("sawtooth", f0 * 1.007, f1 * 1.007, 0.48);
  addOsc("triangle", f0 * 0.5, f1 * 0.5, 0.42);
  if (wobble){
    const lfo = ctxA.createOscillator(), plg = ctxA.createGain(), flg = ctxA.createGain();
    lfo.type = "sine"; lfo.frequency.value = 5.8;
    plg.gain.value = 6.0; flg.gain.value = 260;
    lfo.connect(plg); lfo.connect(flg);
    for (const o of oscs) plg.connect(o.frequency);
    flg.connect(lp.frequency);
    lfo.start(t0 + 0.12); lfo.stop(t0 + dur + 0.05);
  }
}

export const SFX = {
  ensure,
  get muted(){ return muted; },
  get musicMuted(){ return musicMuted; },
  get state(){ return ctxA ? ctxA.state : "none"; },
  get church(){ return !!(music && music.isGod); },
  get music(){ return !!(music && music.active); },
  get musicMode(){ return music ? music.mode : "none"; },
  /* debug: the live bus gains (window.__sfx in the console) */
  get buses(){
    return {
      master: master ? master.gain.value : null,
      sfx: sfxG ? sfxG.gain.value : null,
      amb: ambG ? ambG.gain.value : null,
      musicBus: music ? music.busLevels.music : null,
      godBus: music ? music.busLevels.god : null,
    };
  },
  toggleMute(){
    muted = !muted;
    if (ctxA){
      const t = ctxA.currentTime;
      sfxG.gain.setTargetAtTime(muted ? 0 : 1, t, 0.05);
      sfxRevG.gain.setTargetAtTime(muted ? 0 : 1, t, 0.05);
    }
    return muted;
  },
  toggleMusic(){
    musicMuted = !musicMuted;
    if (music) music.setMuted(musicMuted);
    if (ctxA && ambG){
      const target = !musicMuted && ambMode ? (ambMode === "over" ? 0.09 : 0.055) : 0;
      ambG.gain.setTargetAtTime(target, ctxA.currentTime, 0.15);
    }
    return musicMuted;
  },
  beep(hi){
    if (hi === 2) blip(1320, 0.16, "square", 0.22);
    else blip(hi ? 990 : 660, 0.07, "square", 0.18);
  },
  ignition(){
    burst(0.5, 0.6, 250); blip(65, 0.7, "sine", 0.5);
    music && music.duck(0.55, 0.5);
  },
  /* a collision reads as a punchy saturated blast echoing in the cathedral */
  hit(){
    music && music.duck(0.42, 0.5);
    punch(155, 36, 0.34, 0.55, 1);
    burst(0.45, 0.12, 1600, 1);
    boomBody(brownBuf, 0.72, 0.48, 1400, 85, 1);
  },
  thud(){
    if (!ctxA) return;
    const s = ctxA.createBufferSource(); s.buffer = brownBuf;
    const f = ctxA.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220;
    const g = ctxA.createGain(); s.connect(f); f.connect(g); g.connect(sfxG);
    const t = ctxA.currentTime;
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    s.start(t); s.stop(t + 0.3);
  },
  poof(){ burst(0.25, 0.25, 900); },
  /* ambient birdsong: while birds are on screen the sky answers itself —
     one or two chirps at randomised pitch, the second an answer */
  chirp(vol){
    if (!ctxA) return;
    const t = ctxA.currentTime;
    chirpAt(t, 1800 + Math.random() * 900, vol);
    if (Math.random() < 0.45)
      chirpAt(t + 0.16 + Math.random() * 0.1, 2200 + Math.random() * 900, vol * 0.7);
  },
  /* a struck bird's squawk: two falling chirps over a flutter */
  cheep(){ blip(1250, 0.06, "square", 0.16); blip(830, 0.09, "square", 0.13); burst(0.12, 0.08, 1500); },
  /* a struck monster's squeal: a falling groan over a burst */
  squeal(){ blip(340, 0.2, "sawtooth", 0.26); blip(170, 0.28, "sawtooth", 0.2); burst(0.18, 0.16, 500); },
  /* the monster voice: a dry 80s-console square pulse over its octave —
     the pitch belongs to the creature (bigs low, zigs high, hunters mid),
     the rhythm to its movement (the caller sets the rate) */
  monPulse(type, big, vol){
    const f = big ? 76 : type === "hunter" ? 116 : type === "zig" ? 152 : 94;
    const j = 0.96 + Math.random() * 0.08;
    blip(f * j, 0.07, "square", vol);
    blip(f / 2 * j, 0.1, "square", vol * 0.55);
  },
  /* the ship coming apart: saturated shockwave punch, roaring fireball,
     seismic sub-boom and three staggered secondary pops echoing out */
  boom(){
    music && music.duck(0.22, 0.9);
    punch(185, 28, 0.42, 0.75, 1);              // shockwave impact
    burst(0.65, 0.11, 2400, 1);                 // crisp snap
    boomBody(brownBuf, 0.95, 1.5, 1800, 62, 1, 0.01); // roaring fireball
    drop(95, 22, 1.35, "sine", 0.78, 1);        // seismic sub-boom
    boomBody(brownBuf, 0.42, 0.38, 1200, 110, 1, 0.12); // secondary pop 1
    boomBody(noiseBuf, 0.32, 0.32, 1800, 140, 1, 0.28); // secondary pop 2
    boomBody(brownBuf, 0.36, 0.45, 950, 95, 1, 0.44);   // secondary pop 3
    sweep(0.42, 1.6, 1400, 140, 1);             // debris rattle tail
  },
  /* the god's bolt warning: distant thunder rumble rolling through the sky */
  thunder(){
    if (!ctxA) return;
    boomBody(brownBuf, 0.28, 0.72, 240, 55, 1);
    drop(68, 40, 0.65, "sine", 0.22, 1);
  },
  /* the god's bolt strike: a bright crack over a diving sawtooth zap */
  bolt(){
    if (!ctxA) return;
    const o = ctxA.createOscillator(), g = ctxA.createGain();
    o.type = "sawtooth"; o.connect(g); g.connect(sfxG);
    const t = ctxA.currentTime;
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.35);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.start(t); o.stop(t + 0.45);
    burst(0.3, 0.3, 2500);
  },
  boostDash(){
    if (!ctxA) return;
    drop(150, 320, 0.14, "triangle", 0.18, 0);
    burst(0.16, 0.16, 1200, 0);
  },
  pop(){
    if (!ctxA) return;
    drop(520, 140, 0.08, "sine", 0.26, 0);
    burst(0.18, 0.06, 1800, 0);
  },
  ufo(){
    if (!ctxA) return;
    const t = ctxA.currentTime;
    const o = ctxA.createOscillator(), g = ctxA.createGain();
    o.type = "sine"; o.connect(g); g.connect(sfxG);
    const lfo = ctxA.createOscillator(), lg = ctxA.createGain();
    lfo.type = "sine"; lfo.frequency.value = 9.5; lg.gain.value = 48;
    lfo.connect(lg); lg.connect(o.frequency);
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(740, t + 0.18);
    o.frequency.exponentialRampToValueAtTime(460, t + 0.36);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
    lfo.start(t); lfo.stop(t + 0.4);
    o.start(t); o.stop(t + 0.4);
  },
  bless(){
    blip(880, 0.15, "sine", 0.2); blip(1320, 0.3, "sine", 0.16);
    music && music.blessAccent();
  },
  /* shield deflection: crystalline downward shimmer distinct from blessing */
  shieldBreak(){
    drop(1200, 520, 0.22, "triangle", 0.22, 1);
    drop(1680, 740, 0.18, "sine", 0.16, 1);
    burst(0.16, 0.14, 2400, 1);
  },
  /* the battleship's laser: a bright sawtooth pew diving through a thin
     snap — every shot a slightly different pitch, so held fire never drones */
  laser(){
    if (!ctxA) return;
    const j = 0.92 + Math.random() * 0.16;
    drop(1560 * j, 240 * j, 0.12, "sawtooth", 0.13, 0);
    blip(2350 * j, 0.05, "square", 0.05);
    burst(0.07, 0.05, 3200, 0);
  },
  /* the upgrade token: the ship re-forms as a battleship — a rising power
     arpeggio over a saturated punch, ringing out into the cathedral */
  transform(){
    if (!ctxA) return;
    music && music.duck(0.18, 0.7);
    punch(120, 240, 0.3, 0.4, 1);
    [392, 523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => blip(f, i === 4 ? 0.4 : 0.1, i === 4 ? "square" : "triangle", 0.17), i * 70));
    drop(300, 1200, 0.5, "sawtooth", 0.08, 1);
    burst(0.2, 0.35, 1800, 1);
  },
  /* a battleship shield level eats a hit: a short crystalline ping, higher
     and tighter than the bubble's full break */
  shieldHit(){
    drop(1500, 900, 0.1, "triangle", 0.18, 1);
    blip(2100, 0.06, "sine", 0.1);
    burst(0.1, 0.07, 3000, 1);
  },
  /* the power pool runs dry: guns and shields die together — a sagging
     two-tone descent into a dead hum */
  powerDown(){
    drop(420, 70, 0.55, "sawtooth", 0.16, 0);
    drop(300, 52, 0.6, "triangle", 0.14, 1);
    sweep(0.12, 0.5, 900, 90, 0);
  },
  /* 80s arcade pickup, powerup, near-miss graze, milestone and hunter lunge */
  pickup(streak = 0){
    const k = 1 + 0.06 * Math.min(5, streak);
    blip(587 * k, 0.06, "triangle", 0.16);
    setTimeout(() => blip(880 * k, 0.07, "square", 0.12), 45);
    setTimeout(() => blip(1175 * k, 0.1, "triangle", 0.13), 90);
  },
  powerup(){
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => blip(f, i === 3 ? 0.22 : 0.08, i === 3 ? "square" : "triangle", 0.16), i * 60));
  },
  graze(){ drop(1480, 1975, 0.09, "triangle", 0.11, 0); },
  milestone(){
    [523, 659, 784].forEach((f, i) =>
      setTimeout(() => blip(f, 0.14, "square", 0.13), i * 95));
  },
  lunge(){ drop(240, 460, 0.09, "sawtooth", 0.11, 0); setTimeout(() => drop(460, 180, 0.1, "sawtooth", 0.1, 0), 80); },
  alarm(){
    blip(740, 0.09, "square", 0.14);
    setTimeout(() => blip(554, 0.11, "triangle", 0.15), 110);
  },
  /* the comical sad-laugh finish (tu-du-du-tuuu): four descending brassy
     notes ending in a sagging wobble through the cathedral reverb */
  laugh(){
    if (!ctxA) return;
    const gen = ++laughGen;
    const playLaugh = () => {
      if (gen !== laughGen) return;
      const t0 = ctxA.currentTime;
      laughG.gain.cancelScheduledValues(t0);
      laughG.gain.setValueAtTime(1, t0);
      sadNote(t0 + 0.05, 293.66, 289.0, 0.24, 0.48, false);  // tu (D4)
      sadNote(t0 + 0.34, 277.18, 273.0, 0.24, 0.48, false);  // du (C#4)
      sadNote(t0 + 0.63, 261.63, 258.0, 0.24, 0.48, false);  // du (C4)
      sadNote(t0 + 0.92, 246.94, 218.0, 1.22, 0.54, true);   // tuuuuuuh
    };
    if (ctxA.state === "suspended") ctxA.resume().then(playLaugh);
    else playLaugh();
  },
  /* the laugh leaves with the card: a short fade, no click */
  stopLaugh(){
    laughGen++;
    if (!ctxA || !laughG) return;
    const t = ctxA.currentTime;
    laughG.gain.cancelScheduledValues(t);
    laughG.gain.setValueAtTime(laughG.gain.value, t);
    laughG.gain.linearRampToValueAtTime(0, t + 0.08);
  },
  startAmbience(mode = "title"){
    if (!ctxA || !ambG || ambMode === mode) return;
    this.stopAmbience();
    ambMode = mode;
    const t = ctxA.currentTime;
    if (mode === "title"){
      const s = ctxA.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
      const f = ctxA.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 420; f.Q.value = 0.6;
      s.connect(f); f.connect(ambG); s.start(t);
      ambNodes.push(s);
      ambG.gain.cancelScheduledValues(t);
      ambG.gain.setValueAtTime(0.0001, t);
      ambG.gain.linearRampToValueAtTime(musicMuted ? 0 : 0.055, t + 0.8);
      const nextChirp = () => {
        if (ambMode !== "title") return;
        if (ctxA.state === "running" && !musicMuted) this.chirp(0.032);
        ambTimer = setTimeout(nextChirp, 2600 + Math.random() * 2400);
      };
      ambTimer = setTimeout(nextChirp, 1400);
    } else if (mode === "over"){
      ambDelay = setTimeout(() => {
        if (ambMode !== "over" || !ctxA) return;
        const t0 = ctxA.currentTime;
        const f = ctxA.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 420;
        f.connect(ambG);
        for (const [hz, type, amp] of [[110, "triangle", 0.35], [164.81, "sine", 0.3], [261.63, "sine", 0.22]]){
          const o = ctxA.createOscillator(), og = ctxA.createGain();
          o.type = type; o.frequency.value = hz; og.gain.value = amp;
          o.connect(og); og.connect(f); o.start(t0);
          ambNodes.push(o);
        }
        ambG.gain.cancelScheduledValues(t0);
        ambG.gain.setValueAtTime(0.0001, t0);
        ambG.gain.linearRampToValueAtTime(musicMuted ? 0 : 0.09, t0 + 1.4);
      }, 2000);
    }
  },
  stopAmbience(){
    ambMode = null;
    if (ambTimer){ clearTimeout(ambTimer); ambTimer = null; }
    if (ambDelay){ clearTimeout(ambDelay); ambDelay = null; }
    for (const n of ambNodes){ try { n.stop(); n.disconnect(); } catch (e){} }
    ambNodes = [];
    if (ctxA && ambG){
      const t = ctxA.currentTime;
      ambG.gain.cancelScheduledValues(t);
      ambG.gain.setValueAtTime(ambG.gain.value, t);
      ambG.gain.linearRampToValueAtTime(0, t + 0.12);
    }
  },
  startMusic(mode = "earth"){ if (music) music.start(mode); },
  setMusicMode(mode, param = 0){ if (music) music.setMode(mode, param); },
  stopMusic(){ if (music) music.stop(); },
  /* the god's cathedral organ theme */
  startChurch(){ if (music) music.start("god"); },
  stopChurch(){ if (music && music.isGod) music.stop(); },
  setPaused(paused){
    if (music) music.setPaused(paused);
    if (!ctxA) return;
    if (paused && ctxA.state === "running") ctxA.suspend();
    else if (!paused && ctxA.state === "suspended") ctxA.resume();
  },
  /* hard stop: suspend the whole graph so failure goes fully silent —
     loops, tails of one-shots, everything. The next gesture's ensure()
     resumes it, so a fresh run starts from silence. */
  kill(){
    laughGen++;
    this.stopAmbience();
    if (music) music.kill();
    if (ctxA){
      const t = ctxA.currentTime;
      for (const g of [rumbleG, subG, crackleG, windG, rcsG, laughG, ambG]){
        if (!g) continue;
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(0, t);
      }
      if (ctxA.state === "running") ctxA.suspend();
    }
  },
  /* thrust 0..1.6, wind level px/s — both attenuated by density; rcs adds cold-gas hiss */
  update(thrust, density, wind, airborne, rcs = false){
    if (!ctxA) return;
    const denR = Math.max(0.10, density);
    const t = ctxA.currentTime;
    rumbleG.gain.setTargetAtTime(thrust * (0.25 + 0.75 * denR) * 0.5, t, 0.1);
    rumbleF.frequency.setTargetAtTime(140 + 700 * denR + 250 * thrust, t, 0.1);
    /* sub follows throttle: the pad shakes low, the climb lifts it */
    subO.frequency.setTargetAtTime(44 + 16 * thrust, t, 0.15);
    subG.gain.setTargetAtTime(thrust * denR * 0.35, t, 0.1);
    crackleG.gain.setTargetAtTime(thrust * (0.04 + 0.10 * denR), t, 0.08);
    crackleF.frequency.setTargetAtTime(900 + 900 * denR + 400 * thrust, t, 0.1);
    windG.gain.setTargetAtTime(Math.min(0.35, wind / 4000) * density * (airborne ? 1 : 0), t, 0.15);
    rcsG.gain.setTargetAtTime(rcs ? 0.09 : 0, t, 0.04);
  },
};
