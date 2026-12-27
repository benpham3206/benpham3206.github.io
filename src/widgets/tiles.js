import { calm } from "../calm.js";

const ANSWER = 2; // seconds that a still tile moves after a visitor touched it

// Draws a tile only while it is on the screen or about to be. With reduced motion it draws one finished picture when it comes
// into view, and moves only after the visitor touched it, or while `playing` says that they started something in it.
export function whileSeen(id, draw, playing = () => false) {
  const el = document.getElementById(id);
  if (!el || !draw) return () => {};
  let seen = false;
  let due = true; // a still tile owes one picture
  let touched = -ANSWER;
  new IntersectionObserver((entries) => {
    seen = entries.at(-1).isIntersecting;
    due = true;
  }, { rootMargin: "25% 0px" }).observe(el);
  new ResizeObserver(() => (due = true)).observe(el);
  calm.addEventListener("change", () => (due = true));
  const area = el.closest(".lab") ?? el;
  for (const what of ["pointermove", "pointerdown", "click", "submit"]) area.addEventListener(what, () => (touched = performance.now() / 1000), { passive: true });
  return (t, dt) => {
    if (!seen || (calm.matches && !due && t - touched > ANSWER && !playing())) return;
    due = false;
    draw(t, dt);
  };
}

// Small living illustrations for the project tiles: Touch Bar buddies, the
// tides beach, the Agent-37 terminal and the PAC-MAN LIDAR scanner.

// ---------------------------------------------------------------- Touch Bar
const CRAB = [
  "..XXXXXXXX..",
  "..XEXXXXEX..",
  "XXXEXXXXEXXX",
  "..XXXXXXXX..",
  "..XXXXXXXX..",
  "..X.X..X.X..",
];
const CLOUD = [
  "....XXXX....",
  "..XXXXXXXX..",
  ".XXEXXXXEXX.",
  "XXXEXXXXEXXX",
  "XXXXXXXXXXXX",
  ".XXX.XX.XXX.",
];

export function initTouchbar() {
  const c = document.getElementById("touchbar");
  if (!c) return () => {};
  const g = c.getContext("2d");
  const S = 3; // logical pixel size
  const LW = c.width / S, LH = c.height / S;
  const buddies = [
    { art: CLOUD, color: "#8fb8ff", eye: "#0b1630", x: 40, jump: 0, jv: 0, blink: 0 },
    { art: CRAB, color: "#e8795a", eye: "#1a0c06", x: LW - 70, jump: 0, jv: 0, blink: 0 },
  ];
  let ball = { t: 0, from: 0, dur: 1.2 };
  let last = 0;

  c.addEventListener("pointerdown", (e) => {
    const r = c.getBoundingClientRect();
    const lx = ((e.clientX - r.left) / r.width) * LW;
    for (const b of buddies) if (Math.abs(lx - (b.x + 6)) < 14) b.jv = 2.6;
  });

  function sprite(b, oy) {
    b.art.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch === ".") continue;
        g.fillStyle = ch === "E" ? (b.blink > 0 ? b.color : b.eye) : b.color;
        g.fillRect((b.x + x) * S, (LH - 7 - b.art.length + y - oy) * S, S, S);
      }
    });
  }

  return function draw(t) {
    const dt = Math.min(0.05, t - last || 0.016);
    last = t;
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, c.height);
    // control-strip glyphs on the right
    g.fillStyle = "#3a3a40";
    for (let i = 0; i < 4; i++) g.fillRect((LW - 6 - i * 9) * S, 8 * S, 5 * S, 5 * S);
    g.fillStyle = "#18181c";
    g.fillRect(0, (LH - 3) * S, c.width - 40 * S, S);

    // ball arcs between them
    ball.t += dt / ball.dur;
    if (ball.t >= 1) {
      ball.t = 0;
      ball.from = 1 - ball.from;
      const catcher = buddies[ball.from];
      catcher.jv = 1.4;
    }
    const a = buddies[ball.from], b = buddies[1 - ball.from];
    const bx = a.x + 6 + (b.x - a.x) * ball.t;
    const by = LH - 14 - Math.sin(ball.t * Math.PI) * 9;
    g.fillStyle = "#ffd36b";
    g.fillRect(Math.round(bx) * S, Math.round(by) * S, S * 2, S * 2);

    for (const bd of buddies) {
      bd.jv -= 9 * dt;
      bd.jump = Math.max(0, bd.jump + bd.jv * dt * 10);
      if (bd.jump === 0) bd.jv = Math.max(0, bd.jv);
      if (Math.random() < dt * 0.4) bd.blink = 0.12;
      bd.blink -= dt;
      sprite(bd, Math.round(bd.jump));
    }
  };
}

// ---------------------------------------------------------------- tides beach
export function initBeach() {
  const pre = document.getElementById("beach");
  if (!pre) return () => {};
  const COLS = 46, ROWS = 9;
  const stars = Array.from({ length: 14 }, () => [Math.floor(Math.random() * COLS), Math.floor(Math.random() * 3)]);
  let lastDraw = -1;
  draw(0); // the text gives the tile its height

  return draw;

  function draw(t) {
    if (t - lastDraw < 0.12) return;
    lastDraw = t;
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const day = hour > 6.5 && hour < 19.5;
    // semi-diurnal tide, ~12.4 h period
    const tide = Math.sin(((now.getTime() / 3.6e6) / 12.42) * Math.PI * 2);
    const out = [];
    const skyX = Math.floor(((day ? hour - 6.5 : (hour + 24 - 19.5) % 24) / (day ? 13 : 11)) * (COLS - 4)) + 2;
    for (let y = 0; y < ROWS; y++) {
      let line = "";
      for (let x = 0; x < COLS; x++) {
        if (y < 4) {
          if (y === 1 && x === skyX) line += `<span class="o">${day ? "☼" : "☾"}</span>`;
          else if (!day && stars.some(([sx, sy]) => sx === x && sy === y)) line += (Math.sin(t * 3 + x) > 0.6 ? "·" : " ");
          else if (y === 3 && (x + Math.floor(t * 2)) % 23 === 0) line += `<span class="f">~</span>`;
          else line += " ";
          continue;
        }
        const shore = 16 + (y - 4) * 3 + Math.round(tide * 4) + Math.round(Math.sin(t * 1.3 + y) * 1.2);
        if (x < shore - 1) {
          const n = Math.sin(x * 0.7 + t * 2.4 - y * 1.7) + Math.sin(x * 0.23 - t * 1.1);
          line += `<span class="w">${n > 1 ? "≈" : n > 0.2 ? "~" : n > -0.8 ? "-" : " "}</span>`;
        } else if (x <= shore) line += `<span class="f">°</span>`;
        else if (y === 6 && x === shore + 8) line += `<span class="c">◖◗</span>`, (x += 1);
        else line += `<span class="s">${(x * 7 + y * 13) % 11 === 0 ? ":" : "."}</span>`;
      }
      out.push(line);
    }
    out.push(`<span class="s">monterey · ${tide > 0 ? "tide coming in" : "tide going out"} · ${now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>`);
    pre.innerHTML = out.join("\n");
  }
}

// ---------------------------------------------------------------- Agent-37 terminal
const LOG = [
  ["$ ", "agent37 arena --policy combat.engage@candidate", ""],
  ["", "[arbiter] camera · move · use · attack → one owner", "ok"],
  ["", "[policy]  mlp 10 Hz · onnx · frozen", ""],
  ["", "[motor]   hitbox aim 20 Hz", ""],
  ["", "[enc 01]  zombie ×1 → strafe → hit ×3 → kill", "ok"],
  ["", "[enc 02]  skeleton ×2 → shield up → disengage @ 6hp", "warn"],
  ["", "[enc 03]  creeper ×1 → back off → bow → kill", "ok"],
  ["", "[eval]    37/40 wins · 0 safety violations", "ok"],
  ["", "[promote] combat.engage ← candidate", "ok"],
];

export function initTerm() {
  const el = document.getElementById("term");
  if (!el) return () => {};
  let line = 0, ch = 0, wait = 0, last = 0;
  const done = [];
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const MARKS = { ok: ' <span class="ok">✓</span>', warn: ' <span class="warn">⚠</span>', "": "" };
  const finished = ([prompt, text, tag]) => `<span class="dim">${prompt}</span>${esc(text)}${MARKS[tag]}`;
  return function draw(t) {
    const dt = t - last;
    last = t;
    // Nothing is typed letter by letter with reduced motion: the last lines are there.
    if (calm.matches) {
      el.innerHTML = `<div>${LOG.slice(-7).map(finished).join("<br>")}</div>`;
      return;
    }
    if ((wait -= dt) > 0) return;
    const [prompt, text] = LOG[line];
    ch += (prompt ? 120 : 240) * Math.min(0.05, dt); // letters each second, whatever the picture rate
    if (ch >= text.length) {
      done.push(finished(LOG[line]));
      line++;
      ch = 0;
      wait = 0.35;
      if (line >= LOG.length) { line = 0; wait = 2.5; done.push(""); }
      while (done.length > 7) done.shift();
    }
    const cur = line < LOG.length ? `<span class="dim">${LOG[line][0]}</span>${esc(LOG[line][1].slice(0, ch))}<span class="caret"></span>` : "";
    el.innerHTML = `<div>${[...done, cur].join("<br>")}</div>`;
  };
}

// ---------------------------------------------------------------- PAC-MAN LIDAR
const MAZE = [
  "#####################",
  "#.........#.........#",
  "#.###.###.#.###.###.#",
  "#...................#",
  "#.###.#.#####.#.###.#",
  "#.....#...#...#.....#",
  "#####.### # ###.#####",
  "#.........P.........#",
  "#.###.#.#####.#.###.#",
  "#...#...........#...#",
  "#####################",
];

const LIFE = 9; // seconds until a dot is gone
const HUES = 80;
const AGES = 48;

// One color for each distance and age, worked out once. A picture holds 5000 dots, and writing a color for each cost 4 ms.
function dotColors() {
  const table = new Uint32Array(HUES * AGES);
  const channel = (n, h, s, l) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  const pack = (r, g, b, a) => ((255 << 24) | ((b * a) << 16) | ((g * a) << 8) | (r * a)) >>> 0;
  for (let i = 0; i < AGES; i++) {
    const age = (i / AGES) * LIFE;
    const alpha = 1 - age / LIFE;
    const light = 0.6 + Math.max(0, 1 - age) * 0.3;
    for (let h = 0; h < HUES; h++) {
      // the last row is a pellet
      if (h === HUES - 1) table[h * AGES + i] = pack(255, 220, 120, alpha);
      else table[h * AGES + i] = pack(...[0, 8, 4].map((n) => 255 * channel(n, (h * 6) % 360, 1, light)), alpha);
    }
  }
  return table;
}

export function initScanner() {
  const c = document.getElementById("scanner");
  if (!c) return () => {};
  const g = c.getContext("2d");
  const cols = MAZE[0].length, rows = MAZE.length;
  const cell = (x, y) => MAZE[y]?.[x] ?? "#";
  const wall = (x, y) => cell(Math.floor(x), Math.floor(y)) === "#";
  const colors = dotColors();
  const dots = []; // [x, y, hue, born]
  const MAX = 5000;
  const pac = { x: 10.5, y: 7.5, tx: 10.5, ty: 7.5, dir: 0 };
  let hover = false, lastT = -9, dpr = 1, owed = 0;
  let img, px;

  // Setting the size empties the canvas, so it happens in the same step as the next drawing.
  let stale = true;
  function size() {
    stale = false;
    dpr = Math.min(2, devicePixelRatio);
    c.width = Math.max(1, Math.round(c.clientWidth * dpr));
    c.height = Math.max(1, Math.round(c.clientHeight * dpr));
    img = g.createImageData(c.width, c.height);
    px = new Uint32Array(img.data.buffer);
  }
  new ResizeObserver(() => (stale = true)).observe(c);
  c.addEventListener("pointermove", (e) => {
    const r = c.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * cols, y = ((e.clientY - r.top) / r.height) * rows;
    if (!wall(x, y)) { pac.tx = x; pac.ty = y; }
    hover = true;
  });
  c.addEventListener("pointerleave", () => (hover = false));

  // Goes from one square of the maze to the next until it meets a wall, and leaves a dot there.
  function ray(a, t) {
    const ca = Math.cos(a), sa = Math.sin(a);
    const stepX = Math.sign(ca) || 1, stepY = Math.sign(sa) || 1;
    let cx = Math.floor(pac.x), cy = Math.floor(pac.y), d = 0;
    let nextX = ca ? (cx + (ca > 0) - pac.x) / ca : Infinity;
    let nextY = sa ? (cy + (sa > 0) - pac.y) / sa : Infinity;
    while (d < 22) {
      const to = Math.min(nextX, nextY);
      if (cell(cx, cy) === "." && Math.random() < 0.05 * (to - d)) dots.push([cx + 0.5, cy + 0.5, HUES - 1, t]);
      d = to;
      if (nextX < nextY) { cx += stepX; nextX += Math.abs(1 / ca); } else { cy += stepY; nextY += Math.abs(1 / sa); }
      if (cell(cx, cy) !== "#") continue;
      const hit = d + Math.random() * 0.04;
      dots.push([pac.x + ca * hit, pac.y + sa * hit, Math.min(HUES - 2, Math.round(((d / 14) * 300) / 6)), t]);
      return;
    }
  }

  // One step along the maze, with the rays that belong to it.
  function scan(t, dt) {
    if (!hover) {
      // wander along the corridors
      pac.tx = 10.5 + Math.sin(t * 0.37) * 8.5;
      pac.ty = 7.5 + (Math.sin(t * 0.21) > 0 ? -4 : 0);
      if (wall(pac.tx, pac.ty)) pac.ty = 7.5;
    }
    const dx = pac.tx - pac.x, dy = pac.ty - pac.y;
    const nx = pac.x + dx * Math.min(1, dt * 6), ny = pac.y + dy * Math.min(1, dt * 6);
    if (!wall(nx, pac.y)) pac.x = nx;
    if (!wall(pac.x, ny)) pac.y = ny;
    if (Math.hypot(dx, dy) > 0.05) pac.dir = Math.atan2(dy, dx);

    // cast rays in a cone ahead plus a few all around, as many each second whatever the picture rate
    owed += dt * (hover ? 2400 : 1200);
    const n = Math.floor(owed);
    owed -= n;
    for (let i = 0; i < n; i++) ray(i < n * 0.7 ? pac.dir + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2, t);
  }

  return function draw(t) {
    if (stale) size();
    // It did not run while nobody saw it, so it catches up on what would still glow. Nobody meets an empty maze.
    if (t - lastT > 1) for (let ago = 5; ago > 0; ago -= 0.05) scan(t - ago, 0.05);
    scan(t, Math.min(0.05, t - lastT));
    lastT = t;
    let from = Math.max(0, dots.length - MAX);
    while (from < dots.length && t - dots[from][3] >= LIFE) from++;
    if (from) dots.splice(0, from);

    const W = c.width, H = c.height, sx = W / cols, sy = H / rows;
    px.fill(0xff000000);
    const small = Math.max(1, Math.round(1.6 * dpr)), big = 4 * dpr;
    for (const [x, y, hue, born] of dots) {
      const pellet = hue === HUES - 1;
      const side = pellet ? big : small;
      const color = colors[hue * AGES + Math.floor(((t - born) / LIFE) * AGES)];
      const x0 = Math.max(0, Math.round(x * sx - (pellet ? side / 2 : 0))), x1 = Math.min(W, x0 + side);
      const y0 = Math.max(0, Math.round(y * sy - (pellet ? side / 2 : 0))), y1 = Math.min(H, y0 + side);
      for (let yy = y0; yy < y1; yy++) px.fill(color, yy * W + x0, yy * W + x1);
    }
    g.putImageData(img, 0, 0);
    // pac-man
    const mouth = 0.25 + Math.abs(Math.sin(t * 10)) * 0.35;
    g.fillStyle = "#ffd23f";
    g.shadowColor = "#ffd23f";
    g.shadowBlur = 16 * dpr;
    g.beginPath();
    g.moveTo(pac.x * sx, pac.y * sy);
    g.arc(pac.x * sx, pac.y * sy, Math.min(sx, sy) * 0.42, pac.dir + mouth, pac.dir - mouth + Math.PI * 2);
    g.fill();
    g.shadowBlur = 0;
  };
}
