import { calm } from "../calm.js";

// Plays the robot's film only while it is on the screen. Its first picture is there before, and stays with reduced motion.
export function initFilm() {
  const film = document.getElementById("film");
  let seen = false;
  const follow = () => {
    // A phone that saves power refuses to play. The first picture is then the whole tile, as with reduced motion.
    if (seen && !calm.matches) film.play().catch(() => {});
    else film.pause();
  };
  new IntersectionObserver((entries) => {
    seen = entries.at(-1).isIntersecting;
    follow();
  }).observe(film);
  calm.addEventListener("change", follow);
}
