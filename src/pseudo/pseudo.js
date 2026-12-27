// Pseudocode mode: every dock button and menu link shows the sentence it runs on, and a visitor can change it.
import text from "./site.txt?raw";
import { sentences, understand } from "./words.js";

const wait = (seconds) => new Promise((done) => setTimeout(done, seconds * 1000));

/** `can` holds what the site knows how to do: go, open, call, boop, say, frost, isFrosted, party, isParty. */
export function initPseudo(can) {
  const written = sentences(text);
  const now = new Map(written);
  const buttons = new Map();
  for (const el of document.querySelectorAll(".dock__item[data-label], .menubar__nav a")) {
    const name = el.dataset.label ?? el.textContent.trim();
    if (written.has(name)) buttons.set(name, el);
  }
  let turn = 0;

  async function run(name) {
    const mine = ++turn; // A second press takes over from the first.
    for (const { step, other, unknown } of understand(now.get(name))) {
      if (mine !== turn) return;
      if (unknown) { can.say("i don't know how to do that yet", 2400); return; }
      const on = step[0] === "party" ? can.isParty() : step[0] === "frost" ? can.isFrosted() : false;
      const [what, detail, seconds] = other && on === step[1] ? other : step;
      if (what === "wait") await wait(detail);
      else can[what](detail, seconds);
      // The party ends by itself, even when another button was pressed meanwhile. The next step comes after it.
      if (seconds) await wait(seconds);
    }
  }

  for (const [name, el] of buttons) {
    el.addEventListener("click", (event) => {
      // A link nobody changed stays a plain link, so it opens in a new tab and works as a visitor expects.
      if (el.matches("a") && now.get(name) === written.get(name)) return;
      event.preventDefault();
      run(name);
    });
  }

  const panel = document.getElementById("pseudo");
  const toggle = document.getElementById("pseudo-toggle");
  const list = panel.querySelector(".pseudo__list");
  const reset = panel.querySelector(".pseudo__reset");

  function row(name) {
    const li = document.createElement("li");
    const id = `say-${[...written.keys()].indexOf(name)}`;
    li.innerHTML = `<button type="button" class="pseudo__name"></button><textarea id="${id}" rows="1" maxlength="240" spellcheck="false"></textarea><p class="pseudo__gap" aria-live="polite"></p>`;
    const [press, field, gap] = li.children;
    press.textContent = name;
    press.setAttribute("aria-label", `Press ${name}`);
    field.setAttribute("aria-label", `What ${name} does`);
    const fit = () => { field.style.height = "auto"; field.style.height = `${field.scrollHeight}px`; };
    const read = () => {
      now.set(name, field.value);
      const missing = understand(field.value).filter((part) => part.unknown).map((part) => part.unknown);
      gap.textContent = missing.length ? `Not built yet: ${missing.join(", ")}` : "";
      const el = buttons.get(name);
      if (el.dataset.label) el.dataset.says = field.value;
      reset.hidden = [...written].every(([key, value]) => now.get(key) === value);
      fit();
    };
    field.addEventListener("input", read);
    field.addEventListener("keydown", (event) => {
      event.stopPropagation(); // Dew listens to the page's keys.
      if (event.key === "Enter") { event.preventDefault(); run(name); }
      if (event.key === "Escape") show(false);
    });
    press.addEventListener("click", () => run(name));
    const point = (on) => buttons.get(name).classList.toggle("pointed", on);
    li.addEventListener("pointerenter", () => point(true));
    li.addEventListener("pointerleave", () => point(false));
    li.addEventListener("focusin", () => point(true));
    li.addEventListener("focusout", () => point(false));
    li.put = () => { field.value = written.get(name); read(); };
    li.fit = fit;
    return li;
  }

  const rows = [...written.keys()].filter((name) => buttons.has(name)).map(row);
  list.append(...rows);
  rows.forEach((li) => li.put());
  reset.addEventListener("click", () => { turn++; rows.forEach((li) => li.put()); list.querySelector("textarea").focus({ preventScroll: true }); });

  function show(on) {
    document.body.classList.toggle("pseudo-on", on);
    panel.hidden = !on;
    toggle.setAttribute("aria-expanded", on);
    toggle.classList.toggle("active", on);
    if (on) rows.forEach((li) => li.fit());
    else if (panel.contains(document.activeElement) || document.activeElement === document.body) toggle.focus();
  }
  toggle.addEventListener("click", () => show(panel.hidden));
  window.addEventListener("keydown", (event) => { if (event.key === "Escape" && !panel.hidden) show(false); });
}
