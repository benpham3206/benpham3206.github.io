// Background world: a domain-warped aurora shader, real refractive glass objects
// floating in front of it (keycaps, a halo ring, pills), bloom, and a final
// lens pass with chromatic aberration, vignette and film grain.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { createFinish } from "./finish.js";
import { STEPS } from "../pace.js";
import { calm } from "../calm.js";
import auroraFrag from "./aurora.frag.glsl?raw";

const FOV = 35;
const CAM_Z = 10;
const PARALLAX = 0.55; // world scroll speed relative to the page

export function createWorld(canvas, palette) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);

  // The room the glass reflects. The browser may take the graphics memory back, and then the room is drawn again.
  function drawRoom() {
    const painter = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    scene.environment = painter.fromScene(room, 0.04).texture;
    room.dispose();
    painter.dispose();
  }
  canvas.addEventListener("webglcontextrestored", drawRoom);
  scene.environmentIntensity = 0.9;

  // ---- aurora backdrop. It is soft, so it is painted once into a small picture, and the scene and the glass both read that.
  const sky = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  const auroraUniforms = {
    uTime: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
    uMouse: { value: new THREE.Vector2(0.5, 0.5) },
    uScroll: { value: 0 },
    uParty: { value: 0 },
    uHue: { value: 0 },
    uBoop: { value: 0 },
    uA: { value: new THREE.Color(palette.a) },
    uB: { value: new THREE.Color(palette.b) },
    uC: { value: new THREE.Color(palette.c) },
  };
  // clip space, so it never moves with the camera
  const flat = /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }`;
  const skyPainter = new FullScreenQuad(
    new THREE.ShaderMaterial({ uniforms: auroraUniforms, vertexShader: flat, fragmentShader: auroraFrag, depthWrite: false, depthTest: false })
  );
  const whole = new THREE.PlaneGeometry(2, 2).deleteAttribute("normal"); // as three's own full screen passes, so warmUp prepares the same shaders
  const aurora = new THREE.Mesh(
    whole,
    new THREE.ShaderMaterial({
      uniforms: { tSky: { value: sky.texture } },
      vertexShader: flat,
      fragmentShader: /* glsl */ `uniform sampler2D tSky; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSky, vUv); }`,
      depthWrite: false,
      depthTest: false,
    })
  );
  aurora.frustumCulled = false;
  aurora.renderOrder = -1;
  scene.add(aurora);

  // ---- lights for a little color in the glass highlights
  const key = new THREE.DirectionalLight(0xffe2d0, 2.2);
  key.position.set(4, 6, 6);
  scene.add(key);
  const rimC = new THREE.PointLight(palette.c, 40, 30);
  rimC.position.set(-6, -2, 4);
  scene.add(rimC);
  const rimA = new THREE.PointLight(palette.a, 40, 30);
  rimA.position.set(6, 3, 3);
  scene.add(rimA);

  // ---- glass materials
  const glass = (opts = {}) =>
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.08,
      transmission: 1,
      thickness: 1.4,
      ior: 1.45,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
      iridescence: 0.35,
      iridescenceIOR: 1.3,
      envMapIntensity: 1.2,
      specularIntensity: 1,
      dispersion: 2.5,
      ...opts,
    });
  const clearGlass = glass();
  const frostGlass = glass({ roughness: 0.38, iridescence: 0.15, thickness: 2 });
  const tintedGlass = glass({ roughness: 0.18, attenuationColor: new THREE.Color(palette.a), attenuationDistance: 2.2 });
  const coolGlass = glass({ roughness: 0.22, attenuationColor: new THREE.Color(palette.c), attenuationDistance: 2.6 });

  const keycapGeo = makeKeycapGeometry();
  const items = []; // { mesh, base: Vector3, depthFactor, spin: Vector3, phase }

  function add(mesh, x, y, z, spin = [0.1, 0.2, 0.05]) {
    mesh.position.set(x, y, z);
    mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
    scene.add(mesh);
    const it = { mesh, base: new THREE.Vector3(x, y, z), spin: new THREE.Vector3(...spin), phase: Math.random() * 10, anchor: null };
    items.push(it);
    return it;
  }

  // keycaps orbiting the hero
  add(new THREE.Mesh(keycapGeo, frostGlass), 3.9, 1.6, -0.6, [0.25, 0.4, 0.1]).anchor = { sx: 0.9, sy: 0.24 };
  add(new THREE.Mesh(keycapGeo, tintedGlass), 0.8, -2.3, 0.4, [0.3, -0.2, 0.15]).anchor = { sx: 0.6, sy: 0.82, narrow: { sx: 0.97, sy: 0.76 } }; // on a phone it would cover Dew
  add(new THREE.Mesh(keycapGeo, coolGlass), -4.2, 2.6, -2.5, [-0.2, 0.3, 0.1]).anchor = { sx: 0.06, sy: 0.12 };

  // drifting pieces further down the page
  const pill = new THREE.CapsuleGeometry(0.35, 1.3, 12, 32);
  const ball = new THREE.IcosahedronGeometry(0.85, 0); // faceted gems, so nothing gets mistaken for Dew
  const knot = new THREE.TorusKnotGeometry(0.6, 0.2, 200, 32, 2, 3);
  const ring = new THREE.TorusGeometry(0.8, 0.12, 32, 120);
  add(new THREE.Mesh(pill, clearGlass), -4.6, -7, -1, [0.3, 0.1, 0.4]);
  add(new THREE.Mesh(ball, frostGlass), 4.7, -10.5, -2.5, [0.1, 0.1, 0.1]);
  add(new THREE.Mesh(knot, tintedGlass), -4.4, -15, -1.5, [0.2, 0.3, 0.1]);
  add(new THREE.Mesh(keycapGeo, clearGlass), 4.5, -19, -0.8, [0.3, 0.3, 0.2]);
  add(new THREE.Mesh(ring, coolGlass), -4.8, -23, -1.2, [0.4, 0.2, 0.1]);
  add(new THREE.Mesh(pill, tintedGlass), 4.6, -27, -1.6, [0.2, 0.4, 0.3]);
  add(new THREE.Mesh(ball, clearGlass), -4.2, -31, -2.2, [0.1, 0.2, 0.1]);
  add(new THREE.Mesh(knot, frostGlass), 4.4, -35, -1.8, [0.2, 0.1, 0.3]);

  // ---- the picture before its finish, with smooth edges
  // Half the memory of the usual kind, which is what smooth edges cost most of; nothing reads its depth or see-through part.
  const light = renderer.extensions.has("EXT_color_buffer_float")
    ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat }
    : { type: THREE.HalfFloatType };
  const drawn = new THREE.WebGLRenderTarget(1, 1, { ...light, samples: 4, resolveDepthBuffer: false });
  const finish = createFinish(renderer);

  // ---- state
  const mouse = new THREE.Vector2(0.5, 0.5);
  const mouseSmooth = new THREE.Vector2(0.5, 0.5);
  let scrollY = 0;
  let viewH = 1;
  let viewW = 1;
  let worldH = 1;
  let worldW = 1;
  let boop = 0;
  let party = 0;
  let partyTarget = 0;
  let hue = 0;

  // Setting its size empties the canvas, so that only happens at the start of a picture, never after one.
  // A lighter step makes only the scene coarser. The canvas and its grain stay as fine as they were, so the change is hard to see.
  let stale = true;
  let step = STEPS[0];
  function resize() {
    stale = false;
    const fine = Math.min(window.devicePixelRatio, STEPS[0].sharp);
    const sharp = Math.min(fine, step.sharp);
    // The box of the canvas, not the window: a phone's address bar changes the window on every scroll and the box never.
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    drawn.setSize(Math.round(w * sharp), Math.round(h * sharp));
    // What the glass bends is only the soft sky and a few sparkles, so it reads a picture of the sky's size.
    renderer.transmissionResolutionScale = Math.min(1, w / 2 / drawn.width);
    const canvasW = Math.round(w * fine);
    const canvasH = Math.round(h * fine);
    if (w === viewW && h === viewH && canvasW === canvas.width && canvasH === canvas.height) return;
    viewW = w;
    viewH = h;
    renderer.setSize(canvasW, canvasH, false);
    sky.setSize(Math.ceil(viewW / 2), Math.ceil(viewH / 2));
    finish.setSize(viewW, viewH, fine);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
    worldH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    worldW = worldH * camera.aspect;
    auroraUniforms.uRes.value.set(viewW, viewH);

    const narrow = viewW < 960;
    for (const it of items) {
      if (!it.anchor) continue;
      // place anchored items at a screen fraction, corrected for their depth
      const depthScale = (CAM_Z - it.base.z) / CAM_Z;
      const { sx, sy } = (narrow && it.anchor.narrow) || it.anchor;
      it.base.x = (sx - 0.5) * worldW * depthScale;
      it.base.y = -(sy - 0.5) * worldH * depthScale;
    }
    // side pieces hug the edges
    for (const it of items) {
      if (it.anchor) continue;
      const side = Math.sign(it.base.x);
      const depthScale = (CAM_Z - it.base.z) / CAM_Z;
      it.base.x = side * (worldW / 2) * depthScale * (narrow ? 0.85 : 0.82);
    }
  }

  // Where the palette stops: at a full turn, or a quarter turn further while a party stands still.
  const hueAtRest = () => (partyTarget ? Math.PI / 2 : Math.round(hue / (Math.PI * 2)) * Math.PI * 2);

  function update(now, dt, beforeRender) {
    if (stale) resize();
    const still = calm.matches;
    const t = still ? 0 : now;
    if (still) mouse.set(0.5, 0.5);
    mouseSmooth.lerp(mouse, 1 - Math.pow(0.001, dt));
    party += (partyTarget - party) * (1 - Math.pow(0.02, dt));
    boop *= Math.pow(0.08, dt);
    // party spins the palette; afterwards it eases back to the nearest full turn
    if (partyTarget && !still) hue += dt * 1.6;
    else hue += (hueAtRest() - hue) * (1 - Math.pow(0.05, dt));

    const scrollWorld = (scrollY / viewH) * worldH * PARALLAX;
    camera.position.y = -scrollWorld;
    camera.position.x = (mouseSmooth.x - 0.5) * 0.6;
    camera.lookAt(camera.position.x * 0.5, camera.position.y, 0);

    for (const it of items) {
      const m = it.mesh;
      const bob = Math.sin(t * 0.7 + it.phase) * 0.12;
      // anchored hero pieces stay with the hero at page speed, not parallax speed
      const pageY = it.anchor ? camera.position.y + ((scrollY / viewH) * worldH * (CAM_Z - it.base.z)) / CAM_Z : 0;
      m.position.set(
        it.base.x + (mouseSmooth.x - 0.5) * (it.base.z + 3) * 0.12,
        it.base.y + bob + pageY + (mouseSmooth.y - 0.5) * (it.base.z + 3) * 0.08,
        it.base.z
      );
      const k = still ? 0 : 1 + party * 3;
      m.rotation.x += it.spin.x * dt * k;
      m.rotation.y += it.spin.y * dt * k;
      m.rotation.z += it.spin.z * dt * k;
    }

    rimA.intensity = 40 + boop * 120;
    auroraUniforms.uTime.value = t;
    auroraUniforms.uMouse.value.copy(mouseSmooth);
    auroraUniforms.uScroll.value = scrollY / viewH;
    auroraUniforms.uParty.value = party;
    auroraUniforms.uHue.value = hue;
    auroraUniforms.uBoop.value = boop;
    finish.lens.uniforms.uTime.value = t;
    finish.lens.uniforms.uAberration.value = 1 + boop * 4 + party * 2;
    finish.bloom.strength = 0.55 + boop * 0.6 + party * 0.4;

    camera.updateMatrixWorld();
    beforeRender?.(now, dt);
    renderer.setRenderTarget(sky);
    skyPainter.render(renderer);
    renderer.setRenderTarget(drawn);
    renderer.render(scene, camera);
    finish.render(drawn);
  }

  window.addEventListener("resize", () => (stale = true));
  window.addEventListener("pointermove", (e) => mouse.set(e.clientX / viewW, 1 - e.clientY / viewH), { passive: true });
  window.addEventListener("scroll", () => (scrollY = window.scrollY), { passive: true });
  scrollY = window.scrollY;
  resize();

  // screen px (y down) -> world point on the plane z = zPlane
  const ndc = new THREE.Vector3();
  const dir = new THREE.Vector3();
  function screenToWorld(x, y, zPlane = 0, out = new THREE.Vector3()) {
    ndc.set((x / viewW) * 2 - 1, -(y / viewH) * 2 + 1, 0.5).unproject(camera);
    dir.copy(ndc).sub(camera.position).normalize();
    const d = (zPlane - camera.position.z) / dir.z;
    return out.copy(camera.position).addScaledVector(dir, d);
  }
  // world units per CSS px at depth zPlane
  const worldPerPx = (zPlane = 0) => (worldH * (CAM_Z - zPlane)) / CAM_Z / viewH;

  // The browser can take the graphics memory back at any moment. What was prepared is gone then, so it fails at once instead of
  // waiting for an answer that never comes, and main.js begins again when the memory is back.
  function warmUp(beforeRender) {
    const lost = new Promise((_, fail) => canvas.addEventListener("webglcontextlost", () => fail(new Error("the browser took the graphics memory back")), { once: true }));
    return Promise.race([prepareAll(beforeRender), lost]);
  }

  // Prepares everything in short turns, so a tap in between is answered. Then it draws a few pictures nobody sees yet and times the quickest.
  async function prepareAll(beforeRender) {
    resize();
    drawRoom();
    await nextTask();
    const prepare = (target, what) => {
      renderer.setRenderTarget(target);
      return renderer.compileAsync(what, camera);
    };
    const quads = (materials) => new THREE.Scene().add(...materials.map((m) => new THREE.Mesh(whole, m)));
    await Promise.all([
      prepare(drawn, scene),
      prepare(drawn, quads([skyPainter.material, ...finish.glow])),
      prepare(null, quads([finish.lens])),
    ]);
    const gl = renderer.getContext();
    let quickest = Infinity;
    for (let timed = 0, tries = 0; timed < 4 && tries < 40; tries++) {
      const start = performance.now();
      update(start / 1000, 1 / 60, beforeRender);
      const done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!done) { await nextTask(); continue; } // no answer yet, which says nothing about how fast it is
      while (gl.clientWaitSync(done, 0, 0) === gl.TIMEOUT_EXPIRED && performance.now() - start < 400) await nextTask();
      gl.deleteSync(done);
      timed++;
      quickest = Math.min(quickest, performance.now() - start);
    }
    return quickest;
  }

  return {
    warmUp,
    // How finely to draw, from pace.js. It takes effect at the start of the next picture.
    setStep: (s) => { step = s; stale = true; },
    scene,
    camera,
    renderer,
    glass,
    screenToWorld,
    worldPerPx,
    // Has something not come to rest yet that a visitor set going?
    get busy() { return stale || boop > 0.01 || Math.abs(party - partyTarget) > 0.01 || Math.abs(hueAtRest() - hue) > 0.01; },
    get viewW() { return viewW; },
    get viewH() { return viewH; },
    update,
    nextTask,
    pulse: (v = 1) => (boop = Math.min(1.5, boop + v)),
    setParty: (on) => (partyTarget = on ? 1 : 0),
  };
}

// Gives the page a turn, without the 4 ms that a timer waits.
const nextTask = () => new Promise((go) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => { port1.close(); go(); };
  port2.postMessage(0);
});

// A keycap: rounded box, tapered toward the top, with a shallow cylindrical dish.
function makeKeycapGeometry() {
  const geo = new RoundedBoxGeometry(1, 0.62, 1, 5, 0.14);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const h = (v.y + 0.31) / 0.62; // 0 bottom .. 1 top
    const taper = 1 - 0.22 * h;
    v.x *= taper;
    v.z *= taper * (1 - 0.04 * h);
    if (v.y > 0.2) {
      // cylindrical dish across x
      const dx = v.x / 0.39;
      v.y -= 0.06 * Math.max(0, 1 - dx * dx);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}
