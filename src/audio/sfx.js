/* synthesized Web Audio: engine rumble + sub + jet crackle + wind mixed
   against atmospheric density, plus one-shot events. Created on first
   gesture. The mix follows thrust and density so liftoff sounds like a
   rocket leaving the pad and vacuum burn sounds like a distant thruster. */
let ctxA = null, master, rumbleG, rumbleF, subG, subO, crackleG, crackleF, windG, noiseBuf, brownBuf;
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
function ensure(){
  if (ctxA){ if (ctxA.state === "suspended") ctxA.resume(); return true; }
  try { ctxA = new (window.AudioContext || window.webkitAudioContext)(); }
  catch (e){ return false; }
  master = ctxA.createGain(); master.gain.value = muted ? 0 : 0.5;
  master.connect(ctxA.destination);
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
function burst(vol, dur, hp){
  if (!ctxA) return;
  const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
  const f = ctxA.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp;
  const g = ctxA.createGain(); s.connect(f); f.connect(g); g.connect(master);
  const t = ctxA.currentTime;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.start(t); s.stop(t + dur);
}

export const SFX = {
  ensure,
  get muted(){ return muted; },
  get state(){ return ctxA ? ctxA.state : "none"; },
  toggleMute(){
    muted = !muted;
    if (ctxA) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctxA.currentTime, 0.05);
    return muted;
  },
  beep(hi){ blip(hi ? 990 : 660, 0.07, "square", 0.18); },
  ignition(){ burst(0.5, 0.6, 250); blip(65, 0.7, "sine", 0.5); },
  hit(){ burst(0.45, 0.3, 500); blip(110, 0.3, "sawtooth", 0.4); },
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
  /* a struck bird's squawk: two falling chirps over a flutter */
  cheep(){ blip(1250, 0.06, "square", 0.16); blip(830, 0.09, "square", 0.13); burst(0.12, 0.08, 1500); },
  /* a struck monster's squeal: a falling groan over a burst */
  squeal(){ blip(340, 0.2, "sawtooth", 0.26); blip(170, 0.28, "sawtooth", 0.2); burst(0.18, 0.16, 500); },
  /* the ship coming apart: a bright crack over a wide blast and a deep
     rolling double thump */
  boom(){ burst(0.5, 0.35, 2500); burst(0.9, 0.7, 110); blip(60, 0.7, "sawtooth", 0.5); blip(38, 1.0, "sine", 0.55); },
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
  thunder(){ burst(0.6, 0.7, 120); blip(55, 0.6, "sawtooth", 0.45); },
  bless(){ blip(880, 0.15, "sine", 0.2); blip(1320, 0.3, "sine", 0.16); },
  over(){ blip(220, 0.4, "sawtooth", 0.3); blip(160, 0.6, "sawtooth", 0.3); },
  /* hard stop: suspend the whole graph so failure goes fully silent —
     loops, tails of one-shots, everything. The next gesture's ensure()
     resumes it, so a fresh run starts from silence. */
  kill(){
    if (ctxA && ctxA.state === "running") ctxA.suspend();
  },
  /* thrust 0..1.6, wind level px/s — both attenuated by density */
  update(thrust, density, wind, airborne){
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
  },
};