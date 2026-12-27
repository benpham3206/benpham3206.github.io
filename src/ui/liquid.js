// Liquid glass for DOM elements. Each `.liquid` element gets an SVG filter whose
// displacement map is generated for its exact size and corner radius: the rim
// bends the backdrop like a convex lens, with a touch of per-channel dispersion.
// Only Chromium can run SVG filters inside backdrop-filter; everywhere else the
// elements keep the plain frosted look from CSS.
const NS = "http://www.w3.org/2000/svg";

const supported = (() => {
  const brands = navigator.userAgentData?.brands;
  if (brands) return brands.some((b) => /Chromium|Google Chrome|Microsoft Edge/.test(b.brand));
  return /Chrome\//.test(navigator.userAgent) && !/Firefox|FxiOS/.test(navigator.userAgent);
})();

let counter = 0;

export function initLiquidGlass(root = document) {
  if (!supported) return;
  const defs = document.getElementById("liquid-defs");
  const ro = new ResizeObserver((entries) => {
    for (const e of entries) build(e.target);
  });
  for (const el of root.querySelectorAll(".liquid")) {
    el._lgId = `lg-${counter++}`;
    ro.observe(el);
  }

  function build(el) {
    const w = Math.round(el.offsetWidth);
    const h = Math.round(el.offsetHeight);
    if (w < 4 || h < 4) return;
    const key = `${w}x${h}`;
    if (el._lgKey === key) return;
    el._lgKey = key;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, h / 2, w / 2);
    const bezel = Math.min(Number(el.dataset.liquid) || 20, h / 2 - 1, w / 2 - 1);
    const url = displacementMap(w, h, r, bezel);
    const scale = Math.min(70, bezel * 2.2);

    el._lgNode?.remove();
    const f = document.createElementNS(NS, "filter");
    f.setAttribute("id", el._lgId);
    f.setAttribute("x", "0");
    f.setAttribute("y", "0");
    f.setAttribute("width", w);
    f.setAttribute("height", h);
    f.setAttribute("filterUnits", "userSpaceOnUse");
    f.setAttribute("primitiveUnits", "userSpaceOnUse");
    f.setAttribute("color-interpolation-filters", "sRGB");
    f.innerHTML = `
      <feImage href="${url}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none" result="map"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${scale}" xChannelSelector="R" yChannelSelector="G" result="dr"/>
      <feColorMatrix in="dr" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${scale * 0.92}" xChannelSelector="R" yChannelSelector="G" result="dg"/>
      <feColorMatrix in="dg" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g"/>
      <feDisplacementMap in="SourceGraphic" in2="map" scale="${scale * 0.84}" xChannelSelector="R" yChannelSelector="G" result="db"/>
      <feColorMatrix in="db" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
      <feBlend in="r" in2="g" mode="screen" result="rg"/>
      <feBlend in="rg" in2="b" mode="screen"/>`;
    defs.appendChild(f);
    el._lgNode = f;
    el.style.setProperty("--liquid-filter", `url(#${el._lgId})`);
    el.classList.add("refract");
  }
}

// Encode, per pixel, how far to bend the backdrop: zero in the flat middle, and
// rising toward the rim along the surface normal (a squircle lens profile).
function displacementMap(w, h, r, bezel) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d", { willReadFrequently: true }); // made and read here, so it never waits for the graphics chip
  const img = g.createImageData(w, h);
  const hw = w / 2, hh = h / 2;
  const sdf = (x, y) => {
    const qx = Math.abs(x - hw) - (hw - r);
    const qy = Math.abs(y - hh) - (hh - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const px = x + 0.5, py = y + 0.5;
      const d = -sdf(px, py); // distance inside the edge
      let dx = 0, dy = 0;
      if (d < bezel && d > -1) {
        const t = 1 - Math.max(0, d) / bezel; // 1 at the rim, 0 at the inner edge of the bezel
        const mag = Math.pow(t, 2.2) * (1 - 0.15 * t);
        // outward normal from the SDF gradient
        const nx = sdf(px + 0.5, py) - sdf(px - 0.5, py);
        const ny = sdf(px, py + 0.5) - sdf(px, py - 0.5);
        const l = Math.hypot(nx, ny) || 1;
        // sample from further inside: content near the rim gets pulled outward and stretched
        dx = (-nx / l) * mag;
        dy = (-ny / l) * mag;
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 + dx * 127;
      img.data[i + 1] = 128 + dy * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}
