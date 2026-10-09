// chasm, the split Alice keyboard, as a live widget: frosted X-ray caps that
// light up when you type on your real keyboard (or click them), and a hub
// OLED that shows what you typed and a rough WPM.

// [label, width in u, KeyboardEvent.code]
const LEFT = [
  [["Esc", 1, "Escape"], ["1", 1, "Digit1"], ["2", 1, "Digit2"], ["3", 1, "Digit3"], ["4", 1, "Digit4"], ["5", 1, "Digit5"], ["6", 1, "Digit6"]],
  [["Tab", 1.5, "Tab"], ["Q", 1, "KeyQ"], ["W", 1, "KeyW"], ["E", 1, "KeyE"], ["R", 1, "KeyR"], ["T", 1, "KeyT"]],
  [["Caps", 1.75, "CapsLock"], ["A", 1, "KeyA"], ["S", 1, "KeyS"], ["D", 1, "KeyD"], ["F", 1, "KeyF"], ["G", 1, "KeyG"]],
  [["Shift", 2.25, "ShiftLeft"], ["Z", 1, "KeyZ"], ["X", 1, "KeyX"], ["C", 1, "KeyC"], ["V", 1, "KeyV"], ["B", 1, "KeyB"]],
  [["Ctrl", 1.5, "ControlLeft"], ["Alt", 1.25, "AltLeft"], ["", 2.25, "Space"]],
];
const RIGHT = [
  [["7", 1, "Digit7"], ["8", 1, "Digit8"], ["9", 1, "Digit9"], ["0", 1, "Digit0"], ["-", 1, "Minus"], ["=", 1, "Equal"], ["Bksp", 2, "Backspace"]],
  [["Y", 1, "KeyY"], ["U", 1, "KeyU"], ["I", 1, "KeyI"], ["O", 1, "KeyO"], ["P", 1, "KeyP"], ["[", 1, "BracketLeft"], ["]", 1, "BracketRight"], ["\\", 1.5, "Backslash"]],
  [["H", 1, "KeyH"], ["J", 1, "KeyJ"], ["K", 1, "KeyK"], ["L", 1, "KeyL"], [";", 1, "Semicolon"], ["'", 1, "Quote"], ["Enter", 2.25, "Enter"]],
  [["B", 1, "KeyB"], ["N", 1, "KeyN"], ["M", 1, "KeyM"], [",", 1, "Comma"], [".", 1, "Period"], ["/", 1, "Slash"], ["Shift", 1.75, "ShiftRight"], ["↑", 1, "ArrowUp"]],
  [["", 2.75, "Space"], ["Alt", 1, "AltRight"], ["Fn", 1.25, ""], ["←", 1, "ArrowLeft"], ["↓", 1, "ArrowDown"], ["→", 1, "ArrowRight"]],
];
// Alice-style stagger per row (in u)
const LEFT_STAGGER = [0, 0.25, 0.5, 0.25, 0.75];
const RIGHT_STAGGER = [0, 0, 0, 0, 0.75];

export function initKeyboard({ onKey } = {}) {
  const kb = document.getElementById("kb");
  if (!kb) return;
  const halves = [kb.querySelector(".kb__half--l"), kb.querySelector(".kb__half--r")];
  const oled = document.getElementById("oled");
  const knob = kb.querySelector(".knob");
  const byCode = new Map();

  [LEFT, RIGHT].forEach((rows, h) => {
    rows.forEach((row, r) => {
      const rowEl = document.createElement("div");
      rowEl.className = "kb__row";
      let x = (h === 0 ? LEFT_STAGGER : RIGHT_STAGGER)[r];
      for (const [label, w, code] of row) {
        const k = document.createElement("div");
        k.className = "key";
        k.textContent = label;
        k.dataset.x = x;
        k.dataset.w = w;
        if (code) {
          if (!byCode.has(code)) byCode.set(code, []);
          byCode.get(code).push(k);
          k.addEventListener("pointerdown", () => {
            press(code, label.length === 1 ? label.toLowerCase() : code === "Space" ? " " : null);
            setTimeout(() => release(code), 140);
          });
        }
        rowEl.appendChild(k);
        x += w;
      }
      halves[h].appendChild(rowEl);
    });
  });

  function layout() {
    const W = kb.clientWidth;
    const leftU = 7.75, rightU = 9.5;
    const u = (W * 0.93) / (leftU + rightU);
    halves[0].style.width = `${leftU * u + 24}px`;
    halves[1].style.width = `${rightU * u + 24}px`;
    for (const k of kb.querySelectorAll(".key")) {
      k.style.left = `${k.dataset.x * u}px`;
      k.style.width = `${k.dataset.w * u - 4}px`;
    }
  }
  new ResizeObserver(layout).observe(kb);

  let text = "";
  let angle = 0;
  const stamps = [];
  const timers = new Map();

  function press(code, ch) {
    for (const k of byCode.get(code) || []) k.classList.add("on");
    clearTimeout(timers.get(code));
    if (code === "Backspace") text = text.slice(0, -1);
    else if (ch) text += ch;
    text = text.slice(-40);
    const now = performance.now();
    stamps.push(now);
    while (stamps.length && now - stamps[0] > 5000) stamps.shift();
    const wpm = Math.round((stamps.length / 5) * 12);
    angle += 18;
    knob.style.transform = `rotate(${angle}deg)`;
    oled.textContent = stamps.length > 6 ? `${wpm}wpm ${text.slice(-9)}` : text.slice(-15) || "_";
    onKey?.(code);
  }
  function release(code) {
    timers.set(code, setTimeout(() => {
      for (const k of byCode.get(code) || []) k.classList.remove("on");
    }, 90));
  }

  window.addEventListener("keydown", (e) => {
    if (e.target.closest?.("input, textarea")) return;
    if (e.repeat) return;
    press(e.code, e.key.length === 1 ? e.key : null);
  });
  window.addEventListener("keyup", (e) => release(e.code));
}
