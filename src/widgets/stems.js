// A tiny four-stem song made with WebAudio, with Logic-style mute and solo per
// stem and a live waveform for each. A nod to live-stems.
const STEMS = [
  { id: "vocals", color: "#ff9ab8" },
  { id: "drums", color: "#ffd36b" },
  { id: "bass", color: "#6ee7ff" },
  { id: "other", color: "#b9a8ff" },
];
const BPM = 104;
const STEP = 60 / BPM / 2; // eighth notes
const CHORDS = [[57, 60, 64], [53, 57, 60], [55, 60, 64], [55, 59, 62]]; // Am F C G
const ROOTS = [45, 41, 48, 43];
const MELODY = [
  [69, null, 72, 71, 69, null, 67, 69],
  [65, null, 69, 72, 71, null, 69, null],
  [67, null, 64, 67, 72, null, 71, 67],
  [71, null, 74, 72, 71, 69, 67, null],
];
const KICK = [1, 0, 0, 1, 1, 0, 0, 0];
const SNARE = [0, 0, 1, 0, 0, 0, 1, 0];
const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export function initStems() {
  const host = document.getElementById("stems");
  if (!host) return;

  const play = document.createElement("button");
  play.className = "stems__play";
  play.innerHTML = "▶ play";
  host.appendChild(play);

  const rows = STEMS.map((s) => {
    const row = document.createElement("div");
    row.className = "stem";
    row.innerHTML = `<b>${s.id}</b><canvas width="300" height="60"></canvas><button class="m" title="Mute">M</button><button class="s" title="Solo">S</button>`;
    host.appendChild(row);
    const state = { ...s, mute: false, solo: false, canvas: row.querySelector("canvas"), gain: null, analyser: null };
    row.querySelector(".m").addEventListener("click", (e) => { state.mute = !state.mute; e.currentTarget.classList.toggle("on", state.mute); mix(); });
    row.querySelector(".s").addEventListener("click", (e) => { state.solo = !state.solo; e.currentTarget.classList.toggle("on", state.solo); mix(); });
    return state;
  });

  let ctx = null;
  let master = null;
  let noise = null;
  let playing = false;
  let nextTime = 0;
  let step = 0;
  let timer = 0;

  function setup() {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp).connect(ctx.destination);
    for (const r of rows) {
      r.gain = ctx.createGain();
      r.analyser = ctx.createAnalyser();
      r.analyser.fftSize = 512;
      r.gain.connect(r.analyser).connect(master);
    }
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    mix();
  }

  function mix() {
    if (!ctx) return;
    const anySolo = rows.some((r) => r.solo);
    for (const r of rows) {
      const on = !r.mute && (!anySolo || r.solo);
      r.gain.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.02);
    }
  }

  const out = (id) => rows.find((r) => r.id === id).gain;

  function env(node, t, a, peak, dcy, sustain = 0.0001) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + dcy);
  }

  function schedule(t, s) {
    const bar = Math.floor(s / 8) % 4;
    const i = s % 8;
    // drums
    if (KICK[i]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      env(g, t, 0.003, 0.9, 0.28);
      o.connect(g).connect(out("drums"));
      o.start(t); o.stop(t + 0.35);
    }
    const hat = ctx.createBufferSource(), hf = ctx.createBiquadFilter(), hg = ctx.createGain();
    hat.buffer = noise; hf.type = "highpass"; hf.frequency.value = 8000;
    env(hg, t, 0.002, i % 2 ? 0.12 : 0.2, 0.05);
    hat.connect(hf).connect(hg).connect(out("drums"));
    hat.start(t, Math.random()); hat.stop(t + 0.08);
    if (SNARE[i]) {
      const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      n.buffer = noise; f.type = "bandpass"; f.frequency.value = 1900; f.Q.value = 0.7;
      env(g, t, 0.002, 0.5, 0.18);
      n.connect(f).connect(g).connect(out("drums"));
      n.start(t, Math.random()); n.stop(t + 0.25);
    }
    // bass
    {
      const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth";
      o.frequency.value = hz(ROOTS[bar] + (i === 3 || i === 6 ? 12 : 0));
      f.type = "lowpass"; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + STEP);
      env(g, t, 0.005, 0.35, STEP * 0.9);
      o.connect(f).connect(g).connect(out("bass"));
      o.start(t); o.stop(t + STEP);
    }
    // pad, once per bar
    if (i === 0) {
      for (const m of CHORDS[bar]) {
        for (const det of [-7, 7]) {
          const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
          o.type = "sawtooth"; o.frequency.value = hz(m); o.detune.value = det;
          f.type = "lowpass"; f.frequency.value = 1400;
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.045, t + 0.3);
          g.gain.setValueAtTime(0.045, t + STEP * 7);
          g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 8.2);
          o.connect(f).connect(g).connect(out("other"));
          o.start(t); o.stop(t + STEP * 8.3);
        }
      }
    }
    // "vocals": a breathy formant lead
    const note = MELODY[bar][i];
    if (note) {
      const o = ctx.createOscillator(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      const f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), g = ctx.createGain();
      o.type = "sawtooth"; o.frequency.value = hz(note);
      lfo.frequency.value = 5.5; lg.gain.value = 6;
      lfo.connect(lg).connect(o.detune);
      f1.type = "bandpass"; f1.frequency.value = 800; f1.Q.value = 4;
      f2.type = "bandpass"; f2.frequency.value = 1200; f2.Q.value = 6;
      env(g, t, 0.04, 0.5, STEP * 1.6, 0.05);
      o.connect(f1).connect(g);
      o.connect(f2).connect(g);
      g.connect(out("vocals"));
      o.start(t); lfo.start(t); o.stop(t + STEP * 1.9); lfo.stop(t + STEP * 1.9);
    }
  }

  function tick() {
    while (nextTime < ctx.currentTime + 0.12) {
      schedule(nextTime, step++);
      nextTime += STEP;
    }
  }

  play.addEventListener("click", async () => {
    if (!ctx) setup();
    if (ctx.state === "suspended") await ctx.resume();
    playing = !playing;
    play.innerHTML = playing ? "❚❚ pause" : "▶ play";
    if (playing) {
      nextTime = ctx.currentTime + 0.05;
      timer = setInterval(tick, 25);
    } else clearInterval(timer);
  });

  // waveforms
  const buf = new Uint8Array(512);
  function draw(t) {
    for (const r of rows) {
      const c = r.canvas, g = c.getContext("2d");
      g.clearRect(0, 0, c.width, c.height);
      const anySolo = rows.some((x) => x.solo);
      const on = !r.mute && (!anySolo || r.solo);
      g.lineWidth = 2;
      g.strokeStyle = r.color;
      g.globalAlpha = on ? 1 : 0.25;
      g.shadowColor = r.color;
      g.shadowBlur = on ? 10 : 0;
      g.beginPath();
      if (playing && r.analyser) {
        r.analyser.getByteTimeDomainData(buf);
        for (let i = 0; i < c.width; i++) {
          const v = (buf[Math.floor((i / c.width) * buf.length)] - 128) / 128;
          const y = c.height / 2 + v * c.height * 0.9;
          i ? g.lineTo(i, y) : g.moveTo(i, y);
        }
      } else {
        for (let i = 0; i < c.width; i++) {
          const y = c.height / 2 + Math.sin(i * 0.05 + t * 2 + r.id.length) * 2 * Math.sin(i * 0.01 + t);
          i ? g.lineTo(i, y) : g.moveTo(i, y);
        }
      }
      g.stroke();
    }
  }
  return { draw, playing: () => playing };
}
