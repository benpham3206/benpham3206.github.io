import "./style.css";
import { calm } from "./calm.js";
import { createPace, stepFor, STEPS } from "./pace.js";
import { initLiquidGlass } from "./ui/liquid.js";
import { initClock, initReveal, initHint, initSheenAndTilt, initDock, initNav, createBubble, spawnZ } from "./ui/ui.js";
import { initKeyboard } from "./widgets/keyboard.js";
import { initStems } from "./widgets/stems.js";
import { initTouchbar, initBeach, initTerm, initScanner, whileSeen } from "./widgets/tiles.js";
import { initCoral } from "./widgets/coral.js";
import { initPseudo } from "./pseudo/pseudo.js";

// The palette follows the visitor's local time of day; ?at=HH overrides it.
const PALETTES = {
  night: { a: "#ff5a3c", b: "#5b3dff", c: "#1fa8ff" },
  dawn: { a: "#ff9466", b: "#ff4f9a", c: "#4fc2ff" },
  day: { a: "#ff7a59", b: "#7a5cff", c: "#22d3c5" },
  dusk: { a: "#ff6a2e", b: "#b03dff", c: "#2f6bff" },
};
const params = new URLSearchParams(location.search);
const hour = params.has("at") ? parseFloat(params.get("at")) : new Date().getHours();
const palette = hour < 5 || hour >= 21 ? PALETTES.night : hour < 9 ? PALETTES.dawn : hour < 17 ? PALETTES.day : PALETTES.dusk;

// The page works before Dew is here. While Dew is "coming" a press is kept, "here" it is done at once, and when Dew is
// "missing" the page says why nothing moves.
let state3D = "coming";
let world, dew;
let frosted = false;
const kept = [];
const sorry = () => bubble.say("dew needs 3D, and this browser can't show it right now", 3200);
const withDew = (act) => {
  if (state3D === "here") act();
  else if (state3D === "coming") kept.push(act);
  else sorry();
};
const centre = () => ({ x: innerWidth / 2, y: innerHeight * 0.6, visible: true });
const bubble = createBubble(() => dew?.bubbleAnchor() ?? centre());

requestAnimationFrame(() => setTimeout(initLiquidGlass)); // the glass bends once the page is there; until then it only blurs
initClock();
initReveal();
initHint();
initSheenAndTilt();
initDock();
initNav();
initKeyboard({ onKey: () => dew?.nudge(0.1) });
const stems = initStems();
const tiles = [
  whileSeen("stems", stems?.draw, stems?.playing),
  whileSeen("touchbar", initTouchbar()),
  whileSeen("beach", initBeach()),
  whileSeen("term", initTerm()),
  whileSeen("scanner", initScanner()),
  whileSeen("coral", initCoral()),
];

let party = false;
let partyEnd;
// `seconds` ends it by itself. Every new word on the party forgets the end of the one before, so none cuts a later one short.
function setParty(on, seconds) {
  clearTimeout(partyEnd);
  if (on && state3D === "missing") return sorry(); // the party is Dew's and the world's, so without them there is none to light a button for
  if (seconds) partyEnd = setTimeout(() => setParty(false), seconds * 1000);
  if (on === party) return;
  party = on;
  document.body.classList.toggle("party", on);
  document.getElementById("party").classList.toggle("active", on);
  withDew(() => { world.setParty(on); dew.setParty(on); });
}

// What the dock and the menu can do. src/pseudo/site.txt says which button does what, in plain words.
initPseudo({
  go: (id) => document.getElementById(id).scrollIntoView({ behavior: calm.matches ? "auto" : "smooth" }),
  open: (address) => window.open(address, "_blank", "noopener"),
  call: () => withDew(() => dew.summon()),
  boop: () => withDew(() => dew.nudge(1.2)),
  say: (words, ms = 2600) => (dew ?? bubble).say(words, ms),
  frost: (on) => withDew(() => { if (on !== frosted) dew.togglePhase(); }),
  isFrosted: () => frosted,
  party: setParty,
  isParty: () => party,
});

// konami code
const KONAMI = ["ArrowUp", "ArrowUp", "ArrowDown", "ArrowDown", "ArrowLeft", "ArrowRight", "ArrowLeft", "ArrowRight", "KeyB", "KeyA"];
let kIdx = 0;
window.addEventListener("keydown", (e) => {
  kIdx = e.code === KONAMI[kIdx] ? kIdx + 1 : e.code === KONAMI[0] ? 1 : 0;
  if (kIdx === KONAMI.length) { kIdx = 0; setParty(!party); }
});

// Dew comments on each section the first time it scrolls into view
const LINES = {
  work: "these are ben's builds. poke them, they're alive",
  chasm: "that's chasm! type on your keyboard",
  stems: "press play, then solo the bass",
  pacman: "hover the dark to scan the maze",
  lab: "3n+1. everything goes home to 1… probably",
  about: "ben made me, too",
  footer: "type h-i and i'll wave",
};
const seen = new Set();
const sayIO = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const key = e.target.dataset.say;
      if (!e.isIntersecting || seen.has(key) || !LINES[key]) continue;
      seen.add(key);
      setTimeout(() => dew?.say(LINES[key], 2600), 500);
    }
  },
  { threshold: 0.45 }
);
document.querySelectorAll("[data-say]").forEach((el) => sayIO.observe(el));

// `?look=full` always draws the finest pictures, however long they take.
const full = params.get("look") === "full";
let pace = { due: () => true, rest() {} };
function setStep(step) {
  world.setStep(step);
  document.documentElement.classList.toggle("light-glass", step.even);
}
// Time away from the page and a new size say nothing about how fast it is. A phone's address bar is not a new size.
const bg = document.getElementById("bg");
let box = "";
let scrolled = -1e9;
let fresh = true; // the page changed, so a still world owes one picture
window.addEventListener("scroll", () => { scrolled = performance.now(); fresh = true; }, { passive: true });
const forget = () => { pace.rest(performance.now()); fresh = true; };
calm.addEventListener("change", forget);
bg.addEventListener("webglcontextrestored", forget);
document.addEventListener("visibilitychange", forget);
window.addEventListener("pageshow", forget);
window.addEventListener("resize", () => {
  const now = `${bg.clientWidth}x${bg.clientHeight}`;
  if (now !== box) forget();
  box = now;
});

// one loop for everything
let last = performance.now();
let reported = false;
function frame(now) {
  requestAnimationFrame(frame);
  bubble.update();
  const still = calm.matches && !fresh && !dew?.busy && !world?.busy;
  if (still) pace.rest(now); // nothing is drawn, which says nothing about how fast it is
  else if (!pace.due(now, now - scrolled < 200 || dew?.moving)) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  try {
    for (const draw of tiles) draw(t, dt);
    if (!dew || still) return;
    fresh = false;
    world.update(t, dt, (tt, ddt) => dew.update(tt, ddt));
  } catch (err) {
    // keep animating; report the first failure only
    if (!reported) { reported = true; console.error(err); window.__frameError = String(err?.stack || err); }
  }
}
requestAnimationFrame(frame);

// Brings the 3D world after the page has been drawn, because it is by far the largest part of the site.
let made;
async function buildDew() {
  const [{ createWorld }, { createDew }] = await Promise.all([import("./bg/scene.js"), import("./mascot/dew.js")]);
  world = createWorld(bg, palette);
  await world.nextTask();
  made = createDew(world, {
    onSay: (text, ms) => bubble.say(text, ms),
    onPulse: (v) => world.pulse(v),
    onZ: spawnZ,
    onPhase: (on) => {
      frosted = on;
      document.getElementById("frost")?.classList.toggle("active", on);
    },
  });
  await world.nextTask();
}

function show3D(there) {
  document.documentElement.classList.toggle("has-world", there);
  document.documentElement.classList.toggle("no-world", !there);
}

async function wakeDew() {
  try {
    if (!made) await buildDew();
    const ms = await world.warmUp((t, dt) => made.update(t, dt));
    // Even the lightest pictures would come too late to touch, so the painted sky is the better page.
    if (!full && ms > 250) throw new Error(`one picture takes ${Math.round(ms)} ms`);
    const first = full ? 0 : stepFor(ms);
    setStep(STEPS[first]);
    pace = createPace({ first, hold: full, onStep: setStep });
    forget();
    dew = made;
    if (import.meta.env.DEV) window.__dew = dew;
    state3D = "here";
    show3D(true);
    kept.splice(0).forEach((act) => act());
  } catch (err) {
    // No WebGL, or the file did not arrive: the page stays whole, and a press on one of Dew's buttons says why nothing moves.
    console.warn("Dew could not start.", err);
    state3D = "missing";
    show3D(false);
    if (kept.splice(0).length) sorry();
    if (party) setParty(false); // an early press is taken back, and the page has said why
    bg.addEventListener("webglcontextrestored", wakeDew, { once: true }); // the graphics memory is back, so Dew comes after all
  }
}
bg.addEventListener("webglcontextlost", (e) => e.preventDefault()); // without this the browser never gives the memory back
requestAnimationFrame(() => setTimeout(wakeDew));
