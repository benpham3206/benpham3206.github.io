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

// Small living illustrations for the project tiles: Touch Bar buddies and the
// tides beach.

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
