import { calm } from "../calm.js";

// 3n + 1 coral. Every number's path home to 1 is drawn starting from 1: turn
// one way on an even step and the other way on an odd one. Shared paths
// overlap into a bright trunk. The cursor bends the turning angles; a number
// in the form is traced home with a glowing head.

export function initCoral() {
  const c = document.getElementById("coral");
  const form = document.getElementById("collatz-form");
  const input = document.getElementById("collatz-n");
  const out = document.getElementById("collatz-out");
  if (!c) return () => {};
  const g = c.getContext("2d");
  const base = document.createElement("canvas");
  const bg = base.getContext("2d");

  let W = 0, H = 0, dpr = 1;
  let evenA = 0.15, oddA = 0.28;
  let targetEven = evenA, targetOdd = oddA;
  let queue = [];
  let dirty = true;
  let lastBend = 0;
  let still = false; // the picture on the screen is finished
  let trace = { path: [], t: 0 };

  const paths = new Map();
  function pathOf(n) {
    if (paths.has(n)) return paths.get(n);
    const seq = [];
    let x = n;
    while (x !== 1 && seq.length < 2000) { seq.push(x); x = x % 2 ? 3 * x + 1 : x / 2; }
    seq.push(1);
    seq.reverse();
    if (n < 30000) paths.set(n, seq);
    return seq;
  }

  function size() {
    dpr = Math.min(2, devicePixelRatio);
    W = c.width = base.width = Math.round(c.clientWidth * dpr);
    H = c.height = base.height = Math.round(c.clientHeight * dpr);
    dirty = true;
  }
  let stale = true;
  new ResizeObserver(() => (stale = true)).observe(c);

  c.parentElement.addEventListener("pointermove", (e) => {
    const r = c.getBoundingClientRect();
    const mx = (e.clientX - r.left) / r.width, my = (e.clientY - r.top) / r.height;
    targetEven = 0.08 + mx * 0.16;
    targetOdd = 0.18 + (1 - my) * 0.2;
    lastBend = performance.now();
  });

  // where the root sits, which way it grows and how long a step is; set by fit()
  const geo = { x: 0, y: 0, a: -Math.PI / 2, L: 1 };

  function walk(seq, fn, g = geo) {
    let x = g.x, y = g.y, a = g.a;
    for (let i = 1; i < seq.length; i++) {
      a += seq[i] % 2 ? -oddA : evenA;
      const nx = x + Math.cos(a) * g.L, ny = y + Math.sin(a) * g.L;
      fn(x, y, nx, ny, i, seq.length);
      x = nx; y = ny;
    }
  }

  // On a phone the link and the form fill the whole width, so the reef grows above them.
  const link = c.parentElement.querySelector(".lab__link");
  const foot = () => (c.clientWidth < 560 ? (c.clientHeight - link.offsetTop + 8) * dpr : 0);

  // measure the reef with unit steps, then scale and place it to fill the panel
  function fit(sample) {
    let minX = 0, maxX = 0, minY = 0, maxY = 0;
    const unit = { x: 0, y: 0, a: -Math.PI / 2, L: 1 };
    for (const n of sample) {
      walk(pathOf(n), (x, y, nx, ny) => {
        if (nx < minX) minX = nx; if (nx > maxX) maxX = nx;
        if (ny < minY) minY = ny; if (ny > maxY) maxY = ny;
      }, unit);
    }
    const room = H - foot();
    const L = Math.min((W * 0.9) / (maxX - minX || 1), (room * 0.86) / (maxY - minY || 1));
    geo.L = L;
    geo.a = -Math.PI / 2;
    geo.x = W / 2 - ((minX + maxX) / 2) * L;
    geo.y = room * (foot() ? 0.98 : 0.94) - maxY * L;
  }

  function restart() {
    bg.globalCompositeOperation = "source-over";
    bg.fillStyle = "#04040a";
    bg.fillRect(0, 0, W, H);
    queue = [];
    for (let n = 2; n < 4200; n++) queue.push(n);
    for (let k = 0; k < 2200; k++) queue.push(4200 + Math.floor(Math.random() * 25000));
    fit(queue.filter((_, i) => i % 3 === 0));
    // the root glow follows the fitted root
    const grd = bg.createRadialGradient(geo.x, geo.y, 0, geo.x, geo.y, H * 0.7);
    grd.addColorStop(0, "rgba(255,120,90,0.16)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    bg.fillStyle = grd;
    bg.fillRect(0, 0, W, H);
    dirty = false;
  }

  function drawBatch(count) {
    bg.globalCompositeOperation = "lighter";
    bg.lineCap = "round";
    for (let k = 0; k < count && queue.length; k++) {
      const n = queue.shift();
      const seq = pathOf(n);
      const hue = 12 + (seq.length / 180) * 230;
      bg.strokeStyle = `hsla(${hue % 360}, 90%, 62%, 0.05)`;
      bg.lineWidth = dpr * 1.1;
      bg.beginPath();
      let first = true;
      walk(seq, (x, y, nx, ny) => {
        if (first) { bg.moveTo(x, y); first = false; }
        bg.lineTo(nx, ny);
      });
      bg.stroke();
    }
  }

  function setTrace(n) {
    const seq = pathOf(n);
    let peak = 0;
    for (const v of seq) peak = Math.max(peak, v);
    out.textContent = `${(seq.length - 1).toLocaleString()} steps · peak ${peak.toLocaleString()}`;
    trace = { path: seq, t: 0, n };
    still = false;
  }
  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    const n = Math.max(1, Math.min(999999999, parseInt(input.value.replace(/\D/g, ""), 10) || 27));
    input.value = n;
    setTrace(n);
  });
  setTrace(27);

  return function draw(t, dt) {
    // Setting the size empties the canvas, so it happens in the same step as the next drawing.
    if (stale) { size(); stale = false; }
    if (!W) return;
    // bend toward the cursor, then redraw once it settles
    const de = targetEven - evenA, dd = targetOdd - oddA;
    if (Math.abs(de) + Math.abs(dd) > 0.002 && performance.now() - lastBend > 120) {
      evenA += de;
      oddA += dd;
      dirty = true;
    }
    if (dirty) restart();
    else if (still && !queue.length) return;
    drawBatch(calm.matches ? queue.length : 140); // with reduced motion the reef is there at once
    if (calm.matches) trace.t = 1;
    still = trace.t >= 1;

    g.globalCompositeOperation = "source-over";
    g.drawImage(base, 0, 0);

    // traced path with a glowing head
    if (trace.path.length > 1) {
      trace.t = Math.min(1, trace.t + dt / Math.max(1.5, trace.path.length / 60));
      const upto = Math.floor(trace.t * (trace.path.length - 1));
      g.globalCompositeOperation = "lighter";
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = "rgba(255,190,150,0.9)";
      g.shadowColor = "#ff7a59";
      g.shadowBlur = 14 * dpr;
      g.lineWidth = 2.2 * dpr;
      g.beginPath();
      let head = null;
      walk(trace.path, (x, y, nx, ny, i) => {
        if (i > upto) return;
        if (i === 1) g.moveTo(x, y);
        g.lineTo(nx, ny);
        head = [nx, ny];
      });
      g.stroke();
      if (head) {
        g.fillStyle = "#fff";
        g.shadowBlur = 24 * dpr;
        g.beginPath();
        g.arc(head[0], head[1], 4 * dpr, 0, Math.PI * 2);
        g.fill();
        g.font = `${12 * dpr}px "JetBrains Mono", monospace`;
        g.fillStyle = "rgba(255,255,255,.85)";
        g.shadowBlur = 0;
        g.fillText(trace.path[upto + 1 < trace.path.length ? upto + 1 : upto].toLocaleString(), head[0] + 10 * dpr, head[1] - 8 * dpr);
      }
      g.shadowBlur = 0;
    }
  };
}
