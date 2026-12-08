/* synthesized Web Audio: engine rumble + sub + jet crackle + wind + RCS hiss
   mixed against atmospheric density, plus one-shot events, a cathedral
   reverb bus and the 80s/90s synth & organ music engine (src/audio/music.js).
   Created on first gesture. The finished run is answered by a synthesized
   laugh on its own bus, so the card can cut it. */
import { createMusic } from "./music.js";

let ctxA = null, master, rumbleG, rumbleF, subG, subO, crackleG, crackleF, windG, rcsG, noiseBuf, brownBuf;
let revIn, music = null;
let laughG = null, laughGen = 0;
let muted = false;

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
  master = ctxA.createGain(); master.gain.value = muted ? 0 : 0.5;
  const comp = ctxA.createDynamicsCompressor();
  comp.threshold.value = -12; comp.knee.value = 18; comp.ratio.value = 6;
  comp.attack.value = 0.005; comp.release.value = 0.15;
  master.connect(comp); comp.connect(ctxA.destination);
  noiseBuf = makeNoise(false); brownBuf = makeNoise(true);
  const rs = ctxA.createBufferSource(); rs.buffer = brownBuf; rs.loop = true;
  rumbleF = ctxA.createBiquadFilter(); rumbleF.type = "lowpass"; rumbleF.frequency.value = 200;
  rumbleG = ctxA.createGain(); rumbleG.gain.value = 0;
  rs.connect(rumbleF); rumbleF.connect(rumbleG); rumbleG.connect(master); rs.start();
  subO = ctxA.createOscillator(); subO.type = "sine"; subO.frequency.value = 44;
  subG = ctxA.createGain(); subG.gain.value = 0;
  subO.connect(subG); subG.connect(master); subO.start();
  /* jet crackle: band-passed white noise that opens up with thrust, the
     "flame licks" layer on top of the brown-noise rumble */
  const cs = ctxA.createBufferSource(); cs.buffer = noiseBuf; cs.loop = true;
  crackleF = ctxA.createBiquadFilter(); crackleF.type = "bandpass";
  crackleF.frequency.value = 1400; crackleF.Q.value = 0.7;
  crackleG = ctxA.createGain(); crackleG.gain.value = 0;
  cs.connect(crackleF); crackleF.connect(crackleG); crackleG.connect(master); cs.start();
  const ws = ctxA.createBufferSource(); ws.buffer = noiseBuf; ws.loop = true;
  const wf = ctxA.createBiquadFilter(); wf.type = "bandpass"; wf.frequency.value = 600; wf.Q.value = 0.8;
  windG = ctxA.createGain(); windG.gain.value = 0;
  ws.connect(wf); wf.connect(windG); windG.connect(master); ws.start();
  const rcsS = ctxA.createBufferSource(); rcsS.buffer = noiseBuf; rcsS.loop = true;
  const rcsF = ctxA.createBiquadFilter(); rcsF.type = "highpass"; rcsF.frequency.value = 2800;
  rcsG = ctxA.createGain(); rcsG.gain.value = 0;
  rcsS.connect(rcsF); rcsF.connect(rcsG); rcsG.connect(master); rcsS.start();
  /* the cathedral: one reverb bus the big blasts echo into and the god's
     church organ is sung through */
  revIn = ctxA.createGain();
  const conv = ctxA.createConvolver(); conv.buffer = makeImpulse(2.6, 2.4);
  const revOut = ctxA.createGain(); revOut.gain.value = 0.55;
  revIn.connect(conv); conv.connect(revOut); revOut.connect(master);
  music = createMusic(ctxA, master, revIn, noiseBuf);
  /* the laugh bus: the falling growl that answers the wreck, echoed into
     the same cathedral and cuttable as one */
  laughG = ctxA.createGain(); laughG.gain.value = 0;
  const laughWet = ctxA.createGain(); laughWet.gain.value = 0.45;
  laughG.connect(master); laughG.connect(laughWet); laughWet.connect(revIn);
  return true;
}
function blip(freq, dur, type, vol){
  if (!ctxA) return;
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = type; o.frequency.value = freq; o.connect(g); g.connect(master);
  const t = ctxA.currentTime;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
function burst(vol, dur, hp, wet){
  if (!ctxA) return;
  const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
  const f = ctxA.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
  const g = ctxA.createGain(); s.connect(f); f.connect(g); g.connect(master);
  if (wet) g.connect(revIn);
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
  s.connect(f); f.connect(g); g.connect(master);
  if (wet) g.connect(revIn);
  s.start(t); s.stop(t + dur + 0.05);
}
/* an oscillator falling from f0 to f1 — the sub thump under a blast */
function drop(f0, f1, dur, type, vol, wet){
  if (!ctxA) return;
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = type; o.connect(g); g.connect(master);
  if (wet) g.connect(revIn);
  const t = ctxA.currentTime;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.start(t); o.stop(t + dur + 0.02);
}
/* one ambient bird call at time t0: a rising-falling sine chirp */
function chirpAt(t0, f0, vol){
  const o = ctxA.createOscillator(), g = ctxA.createGain();
  o.type = "sine"; o.connect(g); g.connect(master);
  o.frequency.setValueAtTime(f0, t0);
  o.frequency.exponentialRampToValueAtTime(f0 * 1.45, t0 + 0.05);
  o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t0 + 0.13);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
  o.start(t0); o.stop(t0 + 0.18);
}

/* one "ha" of the laugh: a growling voice syllable — a detuned saw pair
   shaped by two formant bands, with the same fall an octave down kept low
   underneath as the growl. `hold` sustains the groan before it falls and puts
   a throaty quiver under it. */
function laughHa(t0, f, dur, vol, hold){
  const g = ctxA.createGain();
  g.connect(laughG);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.02);
  if (hold) g.gain.setValueAtTime(vol, t0 + hold);
  g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
  /* the vowel: two formant bands the voice is shaped by */
  const band = (hz, q, amp) => {
    const bp = ctxA.createBiquadFilter();
    bp.type = "bandpass"; bp.frequency.value = hz; bp.Q.value = q;
    const bg = ctxA.createGain(); bg.gain.value = amp;
    bp.connect(bg); bg.connect(g);
    return bp;
  };
  const f1 = band(650, 2.5, 1), f2 = band(1100, 4, 0.5);
  const fall = (o, from, to) => {
    o.frequency.setValueAtTime(from, t0);
    o.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    o.start(t0); o.stop(t0 + dur + 0.05);
  };
  const voice = (freq, amp) => {
    const o = ctxA.createOscillator();
    o.type = "sawtooth";
    const og = ctxA.createGain(); og.gain.value = amp;
    o.connect(og); og.connect(f1); og.connect(f2);
    fall(o, freq, freq * 0.86);
  };
  voice(f, 0.8);                     // the voice, falling
  voice(f * 1.008, 0.5);             // detuned: the growl beats
  /* the growl underneath: the same fall an octave down, kept under 260 Hz */
  const lp = ctxA.createBiquadFilter();
  lp.type = "lowpass"; lp.frequency.value = 260;
  const sub = ctxA.createOscillator();
  sub.type = "sawtooth";
  const sg = ctxA.createGain(); sg.gain.value = 0.38;
  sub.connect(lp); lp.connect(sg); sg.connect(g);
  fall(sub, f * 0.5, f * 0.43);
  if (hold){
    const lfo = ctxA.createOscillator();
    lfo.type = "sine"; lfo.frequency.value = 6.2;
    const lg = ctxA.createGain(); lg.gain.value = vol * 0.3;
    lfo.connect(lg); lg.connect(g.gain);
    lfo.start(t0); lfo.stop(t0 + dur + 0.05);
  }
}

export const SFX = {
  ensure,
  get muted(){ return muted; },
  get state(){ return ctxA ? ctxA.state : "none"; },
  get church(){ return !!(music && music.isGod); },
  get music(){ return !!(music && music.active); },
  get musicMode(){ return music ? music.mode : "none"; },
  toggleMute(){
    muted = !muted;
    if (ctxA) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctxA.currentTime, 0.05);
    return muted;
  },
  beep(hi){
    if (hi === 2) blip(1320, 0.16, "square", 0.22);
    else blip(hi ? 990 : 660, 0.07, "square", 0.18);
  },
  ignition(){
    burst(0.5, 0.6, 250); blip(65, 0.7, "sine", 0.5);
    music && music.duck(0.55, 0.5);
  },
  /* a collision reads as a bomb going off: the crack, the sweeping blast
     front and the sub thump, all echoing in the cathedral */
  hit(){
    burst(0.5, 0.16, 1500, 1); sweep(0.65, 0.5, 2200, 110, 1); drop(130, 38, 0.45, "sine", 0.55, 1);
    music && music.duck(0.42, 0.5);
  },
  thud(){
    if (!ctxA) return;
    const s = ctxA.createBufferSource(); s.buffer = brownBuf;
    const f = ctxA.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 220;
    const g = ctxA.createGain(); s.connect(f); f.connect(g); g.connect(master);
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
  /* the ship coming apart: the biggest bomb there is — a bright crack, the
     blast front rolling down through the sub thump, a debris rumble and a
     low whump, every layer thrown into the cathedral reverb so the blast
     echoes and rolls long after the flash */
  boom(){
    music && music.duck(0.25, 0.8);
    burst(0.6, 0.16, 3000, 1);                 // the crack
    sweep(1.0, 1.4, 3000, 40, 1);              // the blast front, rolling down
    drop(120, 25, 1.2, "sine", 0.8, 1);        // the deep sub thump
    sweep(0.5, 1.9, 500, 50, 1);               // the debris rumble
    drop(60, 30, 0.9, "triangle", 0.5, 1);     // the low whump
  },
  /* the god's bolt: a bright crack over a diving sawtooth zap */
  bolt(){
    if (!ctxA) return;
    const o = ctxA.createOscillator(), g = ctxA.createGain();
    o.type = "sawtooth"; o.connect(g); g.connect(master);
    const t = ctxA.currentTime;
    o.frequency.setValueAtTime(1800, t);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.35);
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.start(t); o.stop(t + 0.45);
    burst(0.3, 0.3, 2500);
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
  /* the laugh that answers the wreck: five falling "ha"s and one long groan,
     each step lower than the last, in the room the blast echoed in */
  laugh(){
    if (!ctxA) return;
    const gen = ++laughGen;
    const playLaugh = () => {
      if (gen !== laughGen) return;
      const t0 = ctxA.currentTime;
      laughG.gain.cancelScheduledValues(t0);
      laughG.gain.setValueAtTime(1, t0);
      let t = t0 + 0.05;
      let f = 190;
      for (let i = 0; i < 5; i++){
        const dur = 0.12 + Math.random() * 0.05;
        laughHa(t, f * (0.96 + Math.random() * 0.08), dur, 0.6);
        t += dur + 0.045 + Math.random() * 0.035;
        f *= 0.9;
      }
      laughHa(t, f * 0.92, 1.1, 0.55, 0.5);   // the long falling groan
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
    if (music) music.kill();
    if (ctxA){
      const t = ctxA.currentTime;
      for (const g of [rumbleG, subG, crackleG, windG, rcsG, laughG]){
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
