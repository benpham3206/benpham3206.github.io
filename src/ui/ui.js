// Page chrome: clock, reveal-on-scroll, cursor-tracked specular sheen and tilt,
// dock magnification, nav highlighting and Dew's speech bubble.

import { calm } from "../calm.js";

export function initClock() {
  const clock = document.getElementById("clock");
  const daypart = document.getElementById("daypart");
  const fmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit", timeZone: "America/Los_Angeles" });
  const hourFmt = new Intl.DateTimeFormat("en-US", { hour: "numeric", hourCycle: "h23", timeZone: "America/Los_Angeles" });
  function tick() {
    const now = new Date();
    clock.textContent = `San Jose ${fmt.format(now)}`;
    const h = Number(hourFmt.format(now));
    daypart.textContent = h < 5 ? "late night" : h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
  }
  tick();
  setInterval(tick, 10000);
}

export function initReveal() {
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        e.target.classList.remove("wait");
        io.unobserve(e.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );
  const groups = new Map();
  for (const el of document.querySelectorAll(".reveal")) {
    const parent = el.parentElement;
    const i = groups.get(parent) || 0;
    groups.set(parent, i + 1);
    el.style.setProperty("--d", `${Math.min(i, 8) * 0.08}s`);
    // What a visitor may already be reading stays where it is.
    if (el.getBoundingClientRect().top < innerHeight) continue;
    el.classList.add("wait");
    io.observe(el);
  }
}

// Dew's hint shows once it is clear of the dock. On a short phone it would lie half under it.
export function initHint() {
  const hint = document.querySelector(".stage-hint");
  const dock = document.querySelector(".dock");
  hint.classList.add("wait");
  const io = new IntersectionObserver(
    ([e]) => {
      if (!e.isIntersecting) return;
      hint.classList.remove("wait");
      io.disconnect();
    },
    { rootMargin: `0px 0px -${dock.offsetHeight + 18}px 0px`, threshold: 1 }
  );
  io.observe(hint);
}

export function initSheenAndTilt() {
  for (const el of document.querySelectorAll(".glass, .liquid")) {
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
      const ang = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
      el.style.setProperty("--rim-angle", `${(ang * 180) / Math.PI + 90}deg`);
    });
  }
  for (const el of document.querySelectorAll(".tile")) {
    const glow = document.createElement("div");
    glow.className = "tile__glow";
    el.prepend(glow);
    el.style.setProperty("--hue", el.dataset.hue || 18);
  }
  for (const el of document.querySelectorAll(".tilt")) {
    let raf = 0;
    el.addEventListener("pointermove", (e) => {
      if (calm.matches) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        const k = el.classList.contains("tile--wide") ? 2 : 5;
        el.style.transform = `perspective(1200px) rotateX(${-py * k}deg) rotateY(${px * k}deg) translateY(-3px)`;
      });
    });
    el.addEventListener("pointerleave", () => {
      cancelAnimationFrame(raf);
      el.style.transform = "";
    });
  }
}

export function initDock() {
  const dock = document.querySelector(".dock");
  const items = [...dock.querySelectorAll(".dock__item")];
  dock.addEventListener("pointermove", (e) => {
    for (const it of items) {
      const r = it.getBoundingClientRect();
      const d = Math.abs(e.clientX - (r.left + r.width / 2));
      const s = 1 + 0.55 * Math.pow(Math.max(0, 1 - d / 150), 2);
      it.style.setProperty("--s", s.toFixed(3));
    }
  });
  dock.addEventListener("pointerleave", () => items.forEach((it) => it.style.setProperty("--s", 1)));
}

export function initNav() {
  const links = [...document.querySelectorAll(".menubar__nav a")];
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const id = e.target.id;
        for (const a of links) a.classList.toggle("on", a.getAttribute("href") === `#${id}`);
      }
    },
    { rootMargin: "-45% 0px -45% 0px" }
  );
  for (const id of ["work", "chasm", "lab", "about"]) {
    const el = document.getElementById(id);
    if (el) io.observe(el);
  }
}

// Dew's speech bubble follows the orb.
export function createBubble(getAnchor) {
  const el = document.getElementById("bubble");
  const text = el.querySelector(".bubble__text");
  let hideAt = 0;

  let shown = false;
  let w = 0, h = 0;

  function say(msg, ms = 1800) {
    text.textContent = msg;
    // Measured once for each sentence. Asking on every picture made the browser lay the page out again each time.
    w = el.offsetWidth;
    h = el.offsetHeight;
    shown = true;
    el.classList.add("show");
    hideAt = performance.now() + ms;
  }

  function update() {
    if (!shown) return;
    const a = getAnchor();
    const x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, a.x));
    const y = Math.max(h + 76, a.y);
    el.style.translate = `${x}px ${y}px`; // unlike left and top, this moves it without laying out the page
    if (performance.now() < hideAt && a.visible) return;
    el.classList.remove("show");
    // It follows Dew until it has faded.
    if (performance.now() > hideAt + 500) shown = false;
  }

  return { say, update };
}

export function spawnZ(x, y, size) {
  const host = document.getElementById("zzz");
  const z = document.createElement("span");
  z.textContent = "z";
  z.style.left = `${x}px`;
  z.style.top = `${y}px`;
  z.style.fontSize = `${Math.max(12, size * 0.28)}px`;
  host.appendChild(z);
  setTimeout(() => z.remove(), 2700);
}
