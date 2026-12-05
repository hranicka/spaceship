/* synthesized Web Audio: engine rumble + sub + wind mixed against
   atmospheric density, plus one-shot events. Created on first gesture. */
let ctxA = null, master, rumbleG, rumbleF, subG, windG, noiseBuf, brownBuf;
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
  const sub = ctxA.createOscillator(); sub.type = "sine"; sub.frequency.value = 44;
  subG = ctxA.createGain(); subG.gain.value = 0;
  sub.connect(subG); subG.connect(master); sub.start();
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
  toggleMute(){
    muted = !muted;
    if (ctxA) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctxA.currentTime, 0.05);
    return muted;
  },
  beep(hi){ blip(hi ? 990 : 660, 0.07, "square", 0.18); },
  ignition(){ burst(0.5, 0.6, 250); blip(65, 0.7, "sine", 0.5); },
  hit(){ burst(0.45, 0.3, 500); blip(110, 0.3, "sawtooth", 0.4); },
  poof(){ burst(0.25, 0.25, 900); },
  thunder(){ burst(0.6, 0.7, 120); blip(55, 0.6, "sawtooth", 0.45); },
  bless(){ blip(880, 0.15, "sine", 0.2); blip(1320, 0.3, "sine", 0.16); },
  over(){ blip(220, 0.4, "sawtooth", 0.3); blip(160, 0.6, "sawtooth", 0.3); },
  /* thrust 0..1.6, wind level px/s — both attenuated by density */
  update(thrust, density, wind, airborne){
    if (!ctxA) return;
    const denR = Math.max(0.10, density);
    const t = ctxA.currentTime;
    rumbleG.gain.setTargetAtTime(thrust * (0.25 + 0.75 * denR) * 0.5, t, 0.1);
    rumbleF.frequency.setTargetAtTime(140 + 700 * denR + 250 * thrust, t, 0.1);
    subG.gain.setTargetAtTime(thrust * denR * 0.35, t, 0.1);
    windG.gain.setTargetAtTime(Math.min(0.35, wind / 4000) * density * (airborne ? 1 : 0), t, 0.15);
  },
};