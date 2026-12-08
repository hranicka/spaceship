/* 80s/90s arcade-synth & cathedral-organ soundtrack engine:
   - "pad":   anticipatory launchpad bass + hat pulse
   - "earth": upbeat 80s cartoon-arcade hero theme in C major
   - "god":   rich multi-rank Baroque cathedral organ + tubular bells + timpani
   - "space": thematic 80s sci-fi synthwave in A minor, intensifying with pressure */

const HZ = {
  A1: 55.00, Bb1: 58.27, B1: 61.74,
  C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, Fs2: 92.50, G2: 98.00, A2: 110.00, Bb2: 116.54, B2: 123.47,
  C3: 130.81, Cs3: 138.59, D3: 146.83, E3: 164.81, F3: 174.61, Fs3: 185.00, G3: 196.00, Gs3: 207.65, A3: 220.00, Bb3: 233.08, B3: 246.94,
  C4: 261.63, Cs4: 277.18, D4: 293.66, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.00, Gs4: 415.30, A4: 440.00, Bb4: 466.16, B4: 493.88,
  C5: 523.25, Cs5: 554.37, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, Gs5: 830.61, A5: 880.00, Bb5: 932.33, B5: 987.77,
  C6: 1046.50,
};

const PAD_CHORDS = [
  [HZ.C3, HZ.E3, HZ.G3],
  [HZ.G2, HZ.B2, HZ.D3],
  [HZ.A2, HZ.C3, HZ.E3],
  [HZ.F2, HZ.A2, HZ.C3],
];

const EARTH_CHORDS = [
  [HZ.C3, HZ.E3, HZ.G3, HZ.C4],  // C
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],  // G
  [HZ.A2, HZ.C3, HZ.E3, HZ.A3],  // Am
  [HZ.F2, HZ.A2, HZ.C3, HZ.F3],  // F
  [HZ.C3, HZ.E3, HZ.G3, HZ.C4],  // C
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],  // G
  [HZ.F2, HZ.A2, HZ.C3, HZ.F3],  // F
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],  // G
];
const EARTH_BASS = [HZ.C2, HZ.G2, HZ.A2, HZ.F2, HZ.C2, HZ.G2, HZ.F2, HZ.G2];
const EARTH_LEAD = [
  HZ.E5, 0, HZ.G5, HZ.A5, HZ.G5, 0, HZ.E5, HZ.D5,
  HZ.D5, 0, HZ.G5, HZ.F5, HZ.D5, 0, HZ.B4, 0,
  HZ.C5, 0, HZ.E5, HZ.G5, HZ.A5, 0, HZ.G5, HZ.E5,
  HZ.F5, 0, HZ.E5, HZ.D5, HZ.C5, 0, HZ.A4, 0,
  HZ.G4, HZ.C5, HZ.E5, 0, HZ.G5, 0, HZ.E5, HZ.G5,
  HZ.A5, 0, HZ.G5, HZ.F5, HZ.D5, 0, HZ.G5, 0,
  HZ.F5, HZ.E5, HZ.D5, HZ.C5, HZ.A4, 0, HZ.C5, HZ.D5,
  HZ.E5, 0, HZ.D5, HZ.B4, HZ.G4, 0, 0, 0,
];

const GOD_DARK = [
  [HZ.D3, HZ.F3, HZ.A3, HZ.D4],   // Dm
  [HZ.Bb2, HZ.D3, HZ.F3, HZ.Bb3], // Bb
  [HZ.C3, HZ.E3, HZ.G3, HZ.C4],   // C
  [HZ.A2, HZ.Cs3, HZ.E3, HZ.G3],  // A7
  [HZ.D3, HZ.F3, HZ.A3, HZ.D4],   // Dm
  [HZ.G2, HZ.Bb2, HZ.D3, HZ.G3],  // Gm
  [HZ.Bb2, HZ.D3, HZ.F3, HZ.Bb3], // Bb
  [HZ.A2, HZ.Cs3, HZ.E3, HZ.A3],  // A
];
const GOD_DARK_LEAD = [
  HZ.D5, 0, HZ.F5, HZ.E5, HZ.D5, 0, HZ.A4, 0,
  HZ.Bb4, 0, HZ.D5, HZ.C5, HZ.Bb4, 0, HZ.F4, 0,
  HZ.G4, 0, HZ.C5, HZ.D5, HZ.E5, 0, HZ.C5, 0,
  HZ.Cs5, 0, HZ.A4, HZ.Cs5, HZ.E5, 0, HZ.G5, 0,
  HZ.F5, 0, HZ.D5, HZ.F5, HZ.A5, 0, HZ.F5, HZ.E5,
  HZ.D5, 0, HZ.Bb4, HZ.D5, HZ.G5, 0, HZ.D5, 0,
  HZ.F5, 0, HZ.D5, HZ.Bb4, HZ.F5, 0, HZ.D5, 0,
  HZ.E5, 0, HZ.Cs5, HZ.A4, HZ.E5, 0, 0, 0,
];
const GOD_BLESS = [
  [HZ.D3, HZ.Fs3, HZ.A3, HZ.D4],  // D
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],   // G
  [HZ.A2, HZ.Cs3, HZ.E3, HZ.A3],  // A
  [HZ.D3, HZ.Fs3, HZ.A3, HZ.D4],  // D
  [HZ.D3, HZ.Fs3, HZ.A3, HZ.D4],  // D
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],   // G
  [HZ.A2, HZ.Cs3, HZ.E3, HZ.A3],  // A
  [HZ.D3, HZ.Fs3, HZ.A3, HZ.D4],  // D
];
const GOD_BLESS_LEAD = [
  HZ.Fs5, 0, HZ.A5, 0, HZ.D5, 0, HZ.Fs5, 0,
  HZ.G5, 0, HZ.B5, 0, HZ.G5, 0, HZ.D5, 0,
  HZ.E5, 0, HZ.A5, 0, HZ.Cs5, 0, HZ.E5, 0,
  HZ.D5, 0, HZ.Fs5, HZ.A5, HZ.D5, 0, 0, 0,
  HZ.Fs5, 0, HZ.A5, 0, HZ.D5, 0, HZ.Fs5, 0,
  HZ.G5, 0, HZ.B5, 0, HZ.G5, 0, HZ.D5, 0,
  HZ.E5, 0, HZ.Cs5, HZ.A4, HZ.E5, 0, HZ.A5, 0,
  HZ.Fs5, 0, 0, 0, HZ.D5, 0, 0, 0,
];

const SPACE_CHORDS = [
  [HZ.A2, HZ.C3, HZ.E3, HZ.G3],   // Am7
  [HZ.F2, HZ.A2, HZ.C3, HZ.E3],   // Fmaj7
  [HZ.C3, HZ.E3, HZ.G3, HZ.B3],   // Cmaj7
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],   // G
  [HZ.A2, HZ.C3, HZ.E3, HZ.G3],   // Am7
  [HZ.F2, HZ.A2, HZ.C3, HZ.E3],   // Fmaj7
  [HZ.D3, HZ.F3, HZ.A3, HZ.C4],   // Dm7
  [HZ.E2, HZ.Gs2, HZ.B2, HZ.D3],  // E7
  [HZ.F2, HZ.A2, HZ.C3, HZ.E3],   // Fmaj7 (Section B)
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],   // G
  [HZ.E2, HZ.G2, HZ.B2, HZ.D3],   // Em7
  [HZ.A2, HZ.C3, HZ.E3, HZ.G3],   // Am7
  [HZ.D3, HZ.F3, HZ.A3, HZ.C4],   // Dm7
  [HZ.F2, HZ.A2, HZ.C3, HZ.E3],   // Fmaj7
  [HZ.G2, HZ.B2, HZ.D3, HZ.G3],   // G
  [HZ.E2, HZ.Gs2, HZ.B2, HZ.D3],  // E7 -> resolves into Am7
];
const SPACE_BASS = [
  HZ.A1, HZ.F2, HZ.C2, HZ.G2, HZ.A1, HZ.F2, HZ.D2, HZ.E2,
  HZ.F2, HZ.G2, HZ.E2, HZ.A1, HZ.D2, HZ.F2, HZ.G2, HZ.E2,
];
const SPACE_LEAD = [
  HZ.E5, 0, 0, HZ.C5, HZ.E5, 0, HZ.G5, 0,
  HZ.A5, 0, 0, HZ.F5, HZ.E5, 0, HZ.C5, 0,
  HZ.G5, 0, 0, HZ.E5, HZ.D5, 0, HZ.C5, 0,
  HZ.D5, 0, HZ.B4, 0, HZ.G4, 0, 0, 0,
  HZ.E5, 0, HZ.A5, 0, HZ.G5, 0, HZ.E5, 0,
  HZ.F5, 0, HZ.A5, 0, HZ.C6, 0, HZ.A5, 0,
  HZ.F5, 0, HZ.D5, 0, HZ.A4, 0, HZ.D5, 0,
  HZ.E5, 0, 0, HZ.B4, HZ.Gs4, 0, HZ.E4, 0,
  HZ.C5, 0, HZ.E5, 0, HZ.A5, 0, HZ.G5, 0,
  HZ.G5, 0, HZ.D5, 0, HZ.B4, 0, HZ.D5, 0,
  HZ.B4, 0, HZ.E5, 0, HZ.G5, 0, HZ.E5, 0,
  HZ.E5, 0, HZ.C5, 0, HZ.A4, 0, 0, 0,
  HZ.D5, 0, HZ.F5, 0, HZ.A5, 0, HZ.F5, 0,
  HZ.E5, 0, HZ.C5, 0, HZ.A4, 0, HZ.C5, 0,
  HZ.D5, 0, HZ.G5, 0, HZ.B4, 0, HZ.D5, 0,
  HZ.E5, 0, HZ.B4, 0, HZ.Gs4, 0, 0, 0,
];
const SPACE_LEAD_B = [
  HZ.A4, 0, HZ.C5, 0, HZ.E5, 0, 0, HZ.C5,
  HZ.C5, 0, HZ.E5, 0, HZ.F5, 0, HZ.E5, 0,
  HZ.E5, 0, HZ.G5, 0, HZ.E5, 0, HZ.C5, 0,
  HZ.B4, 0, HZ.D5, 0, HZ.G4, 0, 0, 0,
  HZ.C5, 0, HZ.E5, 0, HZ.A5, 0, HZ.G5, 0,
  HZ.A5, 0, HZ.F5, 0, HZ.E5, 0, HZ.C5, 0,
  HZ.D5, 0, HZ.F5, 0, HZ.D5, 0, HZ.A4, 0,
  HZ.B4, 0, HZ.Gs4, 0, HZ.E4, 0, 0, 0,
  HZ.A5, 0, HZ.G5, 0, HZ.E5, 0, HZ.C5, 0,
  HZ.B4, 0, HZ.D5, 0, HZ.G5, 0, HZ.D5, 0,
  HZ.G5, 0, HZ.E5, 0, HZ.B4, 0, HZ.E5, 0,
  HZ.C5, 0, HZ.E5, 0, HZ.A5, 0, 0, 0,
  HZ.F5, 0, HZ.D5, 0, HZ.A4, 0, HZ.D5, 0,
  HZ.C5, 0, HZ.A4, 0, HZ.E5, 0, HZ.C5, 0,
  HZ.G5, 0, HZ.D5, 0, HZ.B4, 0, HZ.G4, 0,
  HZ.Gs4, 0, HZ.B4, 0, HZ.E5, 0, 0, 0,
];

export function createMusic(ctxA, master, revIn, noiseBuf){
  const duckG = ctxA.createGain();
  duckG.gain.value = 1;
  duckG.connect(master);

  const musicG = ctxA.createGain();
  musicG.gain.value = 0;
  const musicWet = ctxA.createGain();
  musicWet.gain.value = 0.26;
  musicG.connect(duckG);
  musicG.connect(musicWet);
  musicWet.connect(revIn);

  const godG = ctxA.createGain();
  godG.gain.value = 0;
  const godWet = ctxA.createGain();
  godWet.gain.value = 0.75;
  godG.connect(duckG);
  godG.connect(godWet);
  godWet.connect(revIn);

  let mode = "earth";
  let param = 0;
  let active = false;
  let paused = false;
  let blessed = false;
  let musicMuted = false;
  let timer = null;
  let step = 0;
  let nextT = 0;

  const kick = (t0, vol) => {
    if (vol < 0.0015) return;
    const o = ctxA.createOscillator(), g = ctxA.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(140, t0);
    o.frequency.exponentialRampToValueAtTime(44, t0 + 0.11);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.14);
    o.connect(g); g.connect(musicG);
    o.start(t0); o.stop(t0 + 0.16);
  };

  const snare = (t0, vol, gated) => {
    if (vol < 0.0015) return;
    const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
    const f = ctxA.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 1800; f.Q.value = 0.8;
    const g = ctxA.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + (gated ? 0.16 : 0.11));
    s.connect(f); f.connect(g); g.connect(musicG);
    if (gated && !musicMuted){
      const sg = ctxA.createGain(); sg.gain.value = 0.4;
      g.connect(sg); sg.connect(revIn);
    }
    s.start(t0); s.stop(t0 + 0.18);
    const o = ctxA.createOscillator(), og = ctxA.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(190, t0);
    o.frequency.exponentialRampToValueAtTime(105, t0 + 0.06);
    og.gain.setValueAtTime(vol * 0.55, t0);
    og.gain.exponentialRampToValueAtTime(0.0008, t0 + 0.07);
    o.connect(og); og.connect(musicG);
    o.start(t0); o.stop(t0 + 0.09);
  };

  const hat = (t0, vol, open) => {
    if (vol < 0.0015) return;
    const s = ctxA.createBufferSource(); s.buffer = noiseBuf;
    const f = ctxA.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 7000;
    const g = ctxA.createGain();
    const dur = open ? 0.13 : 0.035;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
    s.connect(f); f.connect(g); g.connect(musicG);
    s.start(t0); s.stop(t0 + dur + 0.02);
  };

  const timpani = (t0, freq, vol) => {
    if (vol < 0.0015) return;
    const o = ctxA.createOscillator(), g = ctxA.createGain();
    o.type = "triangle";
    o.frequency.setValueAtTime(freq * 1.25, t0);
    o.frequency.exponentialRampToValueAtTime(freq, t0 + 0.24);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.42);
    o.connect(g); g.connect(godG);
    o.start(t0); o.stop(t0 + 0.45);
  };

  const bell = (t0, freq, vol) => {
    if (vol < 0.0015) return;
    const g = ctxA.createGain();
    g.connect(godG);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0005, t0 + 1.5);
    for (const [mult, amp] of [[1, 0.9], [2.76, 0.35], [5.4, 0.14]]){
      const o = ctxA.createOscillator(), og = ctxA.createGain();
      o.type = "sine"; o.frequency.value = freq * mult;
      og.gain.value = amp;
      o.connect(og); og.connect(g);
      o.start(t0); o.stop(t0 + 1.55);
    }
  };

  const bass = (bus, freq, t0, dur, type, vol, cutoff) => {
    if (vol < 0.0015) return;
    const o = ctxA.createOscillator(), f = ctxA.createBiquadFilter(), g = ctxA.createGain();
    o.type = type; o.frequency.value = freq;
    f.type = "lowpass"; f.Q.value = 2.4;
    f.frequency.setValueAtTime(cutoff * 2.1, t0);
    f.frequency.exponentialRampToValueAtTime(Math.max(80, cutoff), t0 + Math.min(0.09, dur));
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    o.connect(f); f.connect(g); g.connect(bus);
    o.start(t0); o.stop(t0 + dur + 0.03);
  };

  const lead = (bus, freq, t0, dur, type, vol, cutoff, vib = 0) => {
    if (vol < 0.0015) return;
    const f = ctxA.createBiquadFilter(), g = ctxA.createGain();
    f.type = "lowpass"; f.frequency.value = cutoff;
    f.connect(g); g.connect(bus);
    const atkT = t0 + Math.min(0.015, dur * 0.25);
    const relT = Math.max(atkT + 0.005, t0 + dur * 0.72);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, atkT);
    g.gain.setValueAtTime(vol * 0.82, relT);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    const o1 = ctxA.createOscillator(), o2 = ctxA.createOscillator();
    const g1 = ctxA.createGain(), g2 = ctxA.createGain();
    o1.type = type; o1.frequency.value = freq; g1.gain.value = 0.72;
    o2.type = type; o2.frequency.value = freq * 1.0045; g2.gain.value = 0.42;
    o1.connect(g1); g1.connect(f);
    o2.connect(g2); g2.connect(f);
    if (vib > 0){
      const lfo = ctxA.createOscillator(), lg = ctxA.createGain();
      lfo.type = "sine"; lfo.frequency.value = 5.5; lg.gain.value = vib;
      lfo.connect(lg); lg.connect(o1.frequency); lg.connect(o2.frequency);
      lfo.start(t0); lfo.stop(t0 + dur + 0.03);
    }
    o1.start(t0); o1.stop(t0 + dur + 0.03);
    o2.start(t0); o2.stop(t0 + dur + 0.03);
  };

  const padChord = (bus, freqs, t0, dur, vol, cutoff) => {
    if (vol < 0.0015) return;
    const f = ctxA.createBiquadFilter(), g = ctxA.createGain();
    f.type = "lowpass"; f.frequency.value = cutoff;
    f.connect(g); g.connect(bus);
    const peakT = t0 + Math.min(0.24, dur * 0.35);
    const relT = Math.max(peakT + 0.01, t0 + dur - 0.32);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, peakT);
    g.gain.setValueAtTime(vol, relT);
    g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
    for (const hz of freqs){
      for (const mult of [1, 1.004]){
        const o = ctxA.createOscillator(), og = ctxA.createGain();
        o.type = "sawtooth"; o.frequency.value = hz * mult;
        og.gain.value = 0.22;
        o.connect(og); og.connect(f);
        o.start(t0); o.stop(t0 + dur + 0.04);
      }
    }
  };

  const organVoice = (freq, t0, dur, vol, bright = false) => {
    if (vol < 0.0015) return;
    const g = ctxA.createGain();
    g.connect(godG);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.08, dur * 0.25));
    g.gain.setValueAtTime(vol * 0.9, t0 + Math.max(0.09, dur - 0.35));
    g.gain.exponentialRampToValueAtTime(0.0004, t0 + dur);
    const rank = (hz, amp, type = "sine") => {
      const o = ctxA.createOscillator(), og = ctxA.createGain();
      o.type = type; o.frequency.value = hz; og.gain.value = amp;
      o.connect(og); og.connect(g);
      o.start(t0); o.stop(t0 + dur + 0.05);
    };
    rank(freq, 0.85); rank(freq * 1.004, 0.45);
    rank(freq * 2, 0.38); rank(freq * 3, 0.2);
    if (bright){
      const rf = ctxA.createBiquadFilter(), ro = ctxA.createOscillator(), rg = ctxA.createGain();
      rf.type = "lowpass"; rf.frequency.value = 2200;
      ro.type = "sawtooth"; ro.frequency.value = freq;
      rg.gain.value = 0.24;
      ro.connect(rf); rf.connect(rg); rg.connect(g);
      ro.start(t0); ro.stop(t0 + dur + 0.05);
    }
  };

  function stepPad(t0, s){
    const dt = 0.227;
    const b = Math.floor(s / 8) % PAD_CHORDS.length, bs = s % 8;
    const ch = PAD_CHORDS[b];
    bass(musicG, ch[0] * 0.5, t0, dt * 0.75, "triangle", 0.14, 520);
    hat(t0, bs % 2 === 0 ? 0.032 : 0.018, false);
    if (bs === 0) padChord(musicG, ch, t0, dt * 7.6, 0.075, 950);
    if (bs === 3 || bs === 6) lead(musicG, ch[bs % 3] * 2, t0, dt * 0.65, "triangle", 0.055, 1600);
    return dt;
  }

  function stepEarth(t0, s){
    const dt = 0.220;
    const pass = Math.floor(s / 64) % 2;
    const idx = s % 64, b = Math.floor(idx / 8), bs = idx % 8;
    const ch = EARTH_CHORDS[b], root = EARTH_BASS[b];
    /* bouncy 80s octave bass */
    bass(musicG, bs % 2 === 0 ? root : root * 2, t0, dt * 0.82, "square", 0.09, 900);
    /* off-beat arcade chord stabs */
    if (bs === 2 || bs === 6)
      for (const f of ch) lead(musicG, f, t0, dt * 0.65, "triangle", 0.042, 2200);
    /* joyful 8-bar cartoon hero melody */
    const mel = EARTH_LEAD[idx];
    if (mel){
      const nextRest = EARTH_LEAD[(idx + 1) % 64] === 0;
      lead(musicG, mel, t0, dt * (nextRest ? 1.65 : 0.85), "square", 0.075, 2900, nextRest ? 3.5 : 0);
    }
    /* subtle counter-glint on second pass & upper-atmosphere sparkle chimes */
    if (pass === 1 && bs === 4 && mel)
      lead(musicG, mel * 2, t0, dt * 0.5, "triangle", 0.032, 3400);
    const sparkle = 0.038 * Math.min(1, Math.max(0, (param - 0.35) / 0.5));
    if (sparkle > 0.002 && bs % 2 === 1)
      lead(musicG, ch[bs % ch.length] * 2, t0, dt * 0.55, "triangle", sparkle, 3400);
    /* crisp 80s drums */
    if (bs === 0 || bs === 4 || (b % 2 === 1 && bs === 6)) kick(t0, 0.18);
    if (bs === 2 || bs === 6 || (pass === 1 && b === 7 && bs === 7)) snare(t0, 0.11, false);
    hat(t0, bs % 2 === 0 ? 0.04 : 0.024, b % 2 === 1 && bs === 7);
    return dt;
  }

  function stepGod(t0, s){
    const dt = 0.27;
    const idx = s % 64, b = Math.floor(idx / 8), bs = idx % 8;
    const chords = blessed ? GOD_BLESS : GOD_DARK;
    const melArr = blessed ? GOD_BLESS_LEAD : GOD_DARK_LEAD;
    const ch = chords[b];
    if (bs === 0){
      organVoice(ch[0] * 0.5, t0, dt * 7.8, 0.22, false);
      for (const f of ch) organVoice(f, t0, dt * 7.8, 0.14, false);
      timpani(t0, ch[0] * 0.5, 0.24);
      if (b === 0 || b === 4) bell(t0, ch[3] * 2, 0.14);
    }
    if (bs === 6) timpani(t0, ch[0] * 0.5, 0.14);
    /* running Baroque counter-arpeggio */
    organVoice(ch[bs % 4] * 2, t0, dt * 0.88, 0.065, true);
    /* upper-manual cathedral melody */
    const mel = melArr[idx];
    if (mel){
      const hold = melArr[(idx + 1) % 64] === 0;
      organVoice(mel, t0, dt * (hold ? 1.75 : 0.9), 0.12, true);
    }
    return dt;
  }

  function stepSpace(t0, s){
    const p = Math.max(0, param);
    const dt = 0.246 / (1 + 0.09 * Math.min(2.2, p));
    const pass = Math.floor(s / 128) % 3;
    const idx = s % 128, b = Math.floor(idx / 8), bs = idx % 8;
    const ch = SPACE_CHORDS[b], root = SPACE_BASS[b];
    /* rolling 80s synthwave bass with slowly breathing filter sweep */
    const bCut = 680 + 240 * Math.min(1, p) + 140 * Math.sin(s * 0.09);
    bass(musicG, root, t0, dt * 0.85, "sawtooth", 0.125, bCut);
    /* lush cosmic bar pads */
    if (bs === 0) padChord(musicG, ch, t0, dt * 7.8, pass === 2 ? 0.11 : 0.09, 1300 + 200 * pass);
    /* evolving 16-bar thematic 80s sci-fi lead across 3 rotating passes */
    const arr = pass === 1 ? SPACE_LEAD_B : SPACE_LEAD;
    const mel = (pass === 2 && b % 2 === 1) ? 0 : arr[idx];
    if (mel){
      const hold = arr[(idx + 1) % 128] === 0;
      lead(musicG, mel, t0, dt * (hold ? 1.8 : 0.92), "sawtooth", 0.068, 2200, hold ? 4.2 : 0);
    }
    /* starlight 16th-note arpeggio builds with pressure (and during airy pass 2) */
    const av = Math.max(pass === 2 && b % 2 === 1 ? 0.036 : 0,
                        0.042 * Math.min(1, Math.max(0, (p - 0.35) / 0.8)));
    if (av > 0.002){
      lead(musicG, ch[bs % 4] * 2, t0, dt * 0.45, "triangle", av, 2800);
      if (p >= 0.8 || (pass === 2 && b % 2 === 1))
        lead(musicG, ch[(bs + 2) % 4] * 2, t0 + dt * 0.5, dt * 0.42, "triangle", av * 0.75, 2800);
    }
    /* tight 80s synthwave drums with gated snare */
    if (bs === 0 || bs === 4) kick(t0, 0.21);
    if (bs === 2 || bs === 6) snare(t0, 0.125, true);
    hat(t0, 0.036, bs === 7 && b % 2 === 1);
    if (p >= 0.55) hat(t0 + dt * 0.5, 0.022, false);
    return dt;
  }

  function tick(){
    if (!timer) return;
    const ahead = ctxA.currentTime + 0.42;
    if (nextT < ctxA.currentTime - 0.1) nextT = ctxA.currentTime + 0.04;
    while (nextT < ahead){
      let dt = 0.22;
      try {
        dt = mode === "god" ? stepGod(nextT, step)
          : mode === "space" ? stepSpace(nextT, step)
          : mode === "pad" ? stepPad(nextT, step)
          : stepEarth(nextT, step);
      } catch (e){ /* never allow a single note error to halt the scheduler */ }
      nextT += dt;
      step++;
    }
    timer = setTimeout(tick, 100);
  }

  function syncGains(t){
    const k = musicMuted ? 0 : 1;
    const mVol = (mode === "god" ? 0 : mode === "pad" ? 0.42 : 0.58) * k;
    const gVol = (mode === "god" ? 0.95 : 0) * k;
    musicG.gain.cancelScheduledValues(t);
    musicG.gain.setValueAtTime(musicG.gain.value, t);
    musicG.gain.linearRampToValueAtTime(active ? mVol : 0, t + 0.45);
    godG.gain.cancelScheduledValues(t);
    godG.gain.setValueAtTime(godG.gain.value, t);
    godG.gain.linearRampToValueAtTime(active ? gVol : 0, t + (gVol > 0 ? 1.2 : 0.9));
  }

  return {
    get active(){ return active && !!timer; },
    get mode(){ return mode; },
    get isGod(){ return active && mode === "god"; },
    get muted(){ return musicMuted; },
    /* debug: the live music bus gains */
    get busLevels(){
      return { music: musicG.gain.value, god: godG.gain.value, duck: duckG.gain.value };
    },
    setMuted(m){
      musicMuted = !!m;
      if (ctxA) syncGains(ctxA.currentTime);
    },
    start(m = "earth"){
      if (active && mode === m) return;
      if (mode !== m){
        mode = m;
        step = 0;
        if (m !== "god") blessed = false;
      }
      active = true;
      const t = ctxA.currentTime;
      syncGains(t);
      if (!paused && !timer){
        nextT = t + 0.08;
        timer = setTimeout(tick, 100);
      }
    },
    setMode(m, p = 0){
      param = p;
      if (mode !== m) this.start(m);
    },
    blessAccent(){ blessed = true; },
    duck(amount = 0.45, dur = 0.5){
      const t = ctxA.currentTime;
      duckG.gain.cancelScheduledValues(t);
      duckG.gain.setValueAtTime(duckG.gain.value, t);
      duckG.gain.linearRampToValueAtTime(amount, t + 0.03);
      duckG.gain.linearRampToValueAtTime(1, t + dur);
    },
    stop(){
      active = false;
      blessed = false;
      if (timer){ clearTimeout(timer); timer = null; }
      syncGains(ctxA.currentTime);
    },
    setPaused(p){
      paused = !!p;
      if (paused){
        if (timer){ clearTimeout(timer); timer = null; }
      } else if (active && !timer){
        nextT = ctxA.currentTime + 0.08;
        timer = setTimeout(tick, 100);
      }
    },
    kill(){
      active = false; paused = false; blessed = false;
      if (timer){ clearTimeout(timer); timer = null; }
      const t = ctxA.currentTime;
      for (const g of [musicG, godG, duckG]){
        g.gain.cancelScheduledValues(t);
        g.gain.setValueAtTime(0, t);
      }
      duckG.gain.setValueAtTime(1, t);
    },
  };
}
