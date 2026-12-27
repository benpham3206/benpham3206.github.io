// Keeps the pictures coming evenly on any phone. It measures how long pictures really take and draws less when they take too long.
// It never asks which phone it is.

const SMOOTH = 1000 / 60;
const FLOOR = 1000 / 30;

// From the finest to the lightest. No step takes away Dew, the glass or the sky, so none of them looks broken.
//   sharp   dots drawn for each point of the page, at most
//   even    draws at a steady 30, which looks calmer than a rate that jumps between 30 and 60
//   cost    share of the finest step's drawing time, measured
export const STEPS = [
  { sharp: 1.5, even: false, cost: 1 },
  { sharp: 1.25, even: false, cost: 0.83 },
  { sharp: 1, even: false, cost: 0.75 },
  { sharp: 1, even: true, cost: 0.75 },
  { sharp: 0.85, even: true, cost: 0.68 },
  { sharp: 0.7, even: true, cost: 0.62 },
];
const LAST = STEPS.length - 1;

// What one picture may take on a step before it counts as slow.
const goal = (step) => (STEPS[step].even ? FLOOR : SMOOTH);
const slowAfter = (step) => (STEPS[step].even ? FLOOR * 1.25 : SMOOTH * 1.5);

// The finest step that should keep its goal when a picture on the finest step takes `ms`.
export function stepFor(ms) {
  const page = 3; // what the rest of the page needs of each picture
  const fits = STEPS.findIndex((s, i) => ms * s.cost + page < goal(i) * 0.85);
  return fits < 0 ? LAST : fits;
}

const WINDOW = 1500; // ms of pictures that a decision looks at
const SETTLE = 400; // ms after a change that say nothing about the new step
const QUIET = 20000; // ms without trouble before it tries one step finer

export function createPace({ first = 0, hold = false, onStep }) {
  let step = first;
  let last = 0; // when the last picture was drawn
  let from = 0; // pictures before this moment do not count
  let quietSince = 0;
  let times = []; // [when, how long]
  const failed = STEPS.map(() => 0);

  function go(next, now) {
    step = next;
    rest(now);
    onStep(STEPS[step]);
  }

  function rest(now) {
    times = [];
    last = 0;
    from = now + SETTLE;
    quietSince = now;
  }

  // A slow picture alone is no reason, and a quick one does not wipe out the slow ones: a quarter of the time must have been slow.
  function look(now) {
    while (times.length > 8 && now - times[0][0] > WINDOW) times.shift();
    const sum = (list) => list.reduce((a, [, ms]) => a + ms, 0);
    const slow = times.filter(([, ms]) => ms > slowAfter(step));
    if (slow.length < 4) return "fine";
    return times.length >= 8 && now - times[0][0] > WINDOW * 0.6 && sum(slow) > sum(times) / 4 ? "slow" : "uneven";
  }

  const typical = () => times.map(([, ms]) => ms).sort((a, b) => a - b)[times.length >> 1];

  // Straight to the step that should do, so a slow phone does not walk down one stair at a time.
  function lower(now) {
    const ms = typical();
    let next = step + 1;
    while (next < LAST && (ms * STEPS[next].cost) / STEPS[step].cost > goal(next) * 1.1) next++;
    failed[step]++;
    go(next, now);
  }

  return {
    get step() { return step; },
    // Forgets what it measured, because the page was away or its size changed.
    rest,
    // Is it time for the next picture? Called once for every picture the screen could show, before anything is drawn.
    // The step changes only while something moves, because a picture at rest that turns softer catches the eye.
    due(now, moving) {
      if (STEPS[step].even && last && now - last < FLOOR - 8) return false;
      if (last && now >= from) times.push([now, now - last]);
      last = now;
      if (hold) return true;

      const seen = look(now);
      if (seen !== "fine") quietSince = now;
      if (seen === "slow" && step < LAST) {
        if (moving || typical() > 2 * FLOOR) lower(now);
      }
      // A step that failed twice is not tried again on this visit, so the picture never goes back and forth.
      else if (moving && step > 0 && failed[step - 1] < 2 && now - quietSince > QUIET * (1 + 2 * failed[step - 1])) go(step - 1, now);
      return true;
    },
  };
}
