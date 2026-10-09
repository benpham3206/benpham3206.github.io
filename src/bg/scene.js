// Background world: a domain-warped aurora shader, real refractive glass objects
// floating in front of it (keycaps, a halo ring, pills), bloom, and a final
// lens pass with chromatic aberration, vignette and film grain.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import auroraFrag from "./aurora.frag.glsl?raw";
import lensFrag from "./lens.frag.glsl?raw";

const FOV = 35;
const CAM_Z = 10;
const PARALLAX = 0.55; // world scroll speed relative to the page

export function createWorld(canvas, palette) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
  camera.position.set(0, 0, CAM_Z);

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;

  // ---- aurora backdrop: a clip-space quad, so it never moves with the camera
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
  const aurora = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: auroraUniforms,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }
      `,
      fragmentShader: auroraFrag,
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
  add(new THREE.Mesh(keycapGeo, tintedGlass), 0.8, -2.3, 0.4, [0.3, -0.2, 0.15]).anchor = { sx: 0.6, sy: 0.82 };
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

  // ---- post processing
  const msaa = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, msaa);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.6, 0.72);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  const lens = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uAberration: { value: 1 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: lensFrag,
  });
  composer.addPass(lens);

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

  function resize() {
    viewW = window.innerWidth;
    viewH = window.innerHeight;
    renderer.setSize(viewW, viewH, false);
    composer.setSize(viewW, viewH);
    camera.aspect = viewW / viewH;
    camera.updateProjectionMatrix();
    worldH = 2 * CAM_Z * Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    worldW = worldH * camera.aspect;
    auroraUniforms.uRes.value.set(viewW, viewH);
    lens.uniforms.uRes.value.set(viewW, viewH);
    bloom.resolution.set(viewW, viewH);

    const narrow = viewW < 960;
    for (const it of items) {
      if (!it.anchor) continue;
      // place anchored items at a screen fraction, corrected for their depth
      const depthScale = (CAM_Z - it.base.z) / CAM_Z;
      it.base.x = (it.anchor.sx - 0.5) * worldW * depthScale;
      it.base.y = -(it.anchor.sy - 0.5) * worldH * depthScale;
    }
    // side pieces hug the edges
    for (const it of items) {
      if (it.anchor) continue;
      const side = Math.sign(it.base.x);
      const depthScale = (CAM_Z - it.base.z) / CAM_Z;
      it.base.x = side * (worldW / 2) * depthScale * (narrow ? 0.85 : 0.82);
    }
  }

  function update(t, dt, beforeRender) {
    mouseSmooth.lerp(mouse, 1 - Math.pow(0.001, dt));
    party += (partyTarget - party) * (1 - Math.pow(0.02, dt));
    boop *= Math.pow(0.08, dt);
    // party spins the palette; afterwards it eases back to the nearest full turn
    if (partyTarget) hue += dt * 1.6;
    else hue += (Math.round(hue / (Math.PI * 2)) * Math.PI * 2 - hue) * (1 - Math.pow(0.05, dt));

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
      const k = 1 + party * 3;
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
    lens.uniforms.uTime.value = t;
    lens.uniforms.uAberration.value = 1 + boop * 4 + party * 2;
    bloom.strength = 0.55 + boop * 0.6 + party * 0.4;

    camera.updateMatrixWorld();
    beforeRender?.(t, dt);
    composer.render(dt);
  }

  window.addEventListener("resize", resize);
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

  return {
    scene,
    camera,
    renderer,
    glass,
    screenToWorld,
    worldPerPx,
    get viewW() { return viewW; },
    get viewH() { return viewH; },
    update,
    pulse: (v = 1) => (boop = Math.min(1.5, boop + v)),
    setParty: (on) => (partyTarget = on ? 1 : 0),
  };
}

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
