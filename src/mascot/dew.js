// Dew: a liquid-glass orb with two glowing eyes floating inside it.
//
// Dew lives in the same WebGL world as the aurora, so its glass really refracts
// what's behind it. It has two phases:
//   liquid  : clear and wobbly; boops ripple out from where you clicked, and a
//             hard throw splashes it into droplets that flow back together.
//   frosted : frost creeps across the surface with a crystalline edge, the eyes
//             go soft behind it, and it bounces like ice instead of splashing.
// Double-click toggles the phase. Left alone, Dew dozes off and frosts over.
//
// All input is read from window events and hit-tested against the orb's screen
// circle, so the page underneath keeps working.
import * as THREE from "three";
import { calm } from "../calm.js";

const MOODS = {
  idle: new THREE.Color("#8fdcff"),
  happy: new THREE.Color("#ffd36b"),
  love: new THREE.Color("#ff7aa8"),
  sleepy: new THREE.Color("#7a7cff"),
  dizzy: new THREE.Color("#5cf2b0"),
  cold: new THREE.Color("#cfe9ff"),
};

const MAX_IMPULSES = 6;
const DROPS = 18;

export function createDew(world, { onSay, onPulse, onZ, onPhase } = {}) {
  const { scene } = world;

  // ------------------------------------------------------------------ orb
  const U = {
    uTime: { value: 0 },
    uLiquid: { value: 1 },
    uFrost: { value: 0 },
    uFrostDir: { value: new THREE.Vector3(0.3, 1, 0.2).normalize() },
    uImp: { value: Array.from({ length: MAX_IMPULSES }, () => new THREE.Vector4(0, 0, 1, 99)) },
    uImpAmp: { value: new Array(MAX_IMPULSES).fill(0) },
  };

  const orbMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.04,
    metalness: 0,
    transmission: 1,
    thickness: 0.6,
    ior: 1.4,
    dispersion: 3,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    iridescence: 0.35,
    iridescenceIOR: 1.25,
    iridescenceThicknessRange: [180, 620],
    attenuationColor: new THREE.Color("#d8f3ff"),
    attenuationDistance: 3,
    envMapIntensity: 0.5,
    specularIntensity: 0.8,
  });
  orbMat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>\n${GLSL_NOISE}\n${GLSL_VERT}`)
      .replace("#include <beginnormal_vertex>", `vec3 dPos; vec3 objectNormal = dewSurface(normalize(position), dPos); vObjN = normalize(position);`)
      .replace("#include <begin_vertex>", `vec3 transformed = dPos;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>\n${GLSL_NOISE}\n${GLSL_FRAG}`)
      .replace(
        "#include <roughnessmap_fragment>",
        `float roughnessFactor = roughness;
         float frostMask = dewFrostMask(vObjN);
         float crystal = vnoise(vObjN * 26.0) * 0.6 + vnoise(vObjN * 61.0) * 0.4;
         roughnessFactor = mix(roughnessFactor, 0.2 + 0.24 * crystal, frostMask);`
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
         vec3 fj = vec3(vnoise(vObjN * 48.0), vnoise(vObjN * 48.0 + 7.1), vnoise(vObjN * 48.0 + 13.7)) - 0.5;
         normal = normalize(normal + frostMask * 0.22 * fj);`
      )
      .replace(
        "#include <transmission_fragment>",
        THREE.ShaderChunk.transmission_fragment.replace(
          "material.transmission = transmission;",
          "material.transmission = transmission * (1.0 - 0.07 * frostMask);"
        )
      );
  };

  // outer: position + squash/stretch + size (matrix composed by hand)
  const outer = new THREE.Group();
  outer.matrixAutoUpdate = false;
  scene.add(outer);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 88), orbMat);
  outer.add(orb);

  // face: rotates to look at the cursor; lives inside the glass
  const face = new THREE.Group();
  outer.add(face);
  // eyes, blush and glow are drawn over the glass (refraction would smear them)
  const overlay = { transparent: true, depthTest: false, depthWrite: false };
  const eyeColor = new THREE.Color("#0b1026");
  const eyeMat = new THREE.MeshBasicMaterial({ color: eyeColor.clone(), opacity: 0.94, ...overlay });
  const glintMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2), ...overlay });
  const eyeGeo = new THREE.CapsuleGeometry(0.088, 0.17, 8, 20);
  const happyGeo = new THREE.TorusGeometry(0.11, 0.042, 10, 28, Math.PI);
  const glintGeo = new THREE.CircleGeometry(0.032, 16);
  const eyes = [-1, 1].map((side) => {
    const g = new THREE.Group();
    g.position.set(side * 0.24, 0.08, 0.6);
    const open = new THREE.Mesh(eyeGeo, eyeMat);
    const happy = new THREE.Mesh(happyGeo, eyeMat);
    happy.visible = false;
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(0.03, 0.07, 0.02);
    open.add(glint);
    open.renderOrder = happy.renderOrder = 12;
    glint.renderOrder = 13;
    g.add(open, happy);
    face.add(g);
    return { g, open, happy };
  });
  const blushMat = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff7aa8").multiplyScalar(1.3), opacity: 0.85, ...overlay });
  const blush = [-1, 1].map((side) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 12), blushMat);
    m.position.set(side * 0.4, -0.1, 0.5);
    m.scale.set(1, 0.45, 0.3);
    m.renderOrder = 11;
    face.add(m);
    return m;
  });
  // the core: a soft inner glow that carries the mood color
  const coreMat = new THREE.MeshBasicMaterial({
    map: radialTex([[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]]),
    color: MOODS.idle.clone(), blending: THREE.AdditiveBlending, opacity: 0.5, ...overlay,
  });
  const core = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), coreMat);
  core.position.set(0, -0.05, 0);
  core.renderOrder = 10;
  outer.add(core);
  const coreLight = new THREE.PointLight(MOODS.idle, 0.4, 4, 1.5);
  scene.add(coreLight); // beside Dew, not in it: a light that comes and goes makes every glass shader start over

  // ------------------------------------------------------------------ halo ring behind Dew in the hero
  const haloMat = world.glass({ roughness: 0.06, iridescence: 0.6, thickness: 0.8 });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1, 0.075, 24, 144), haloMat);
  scene.add(halo);

  // ------------------------------------------------------------------ droplets
  const dropMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.04, transmission: 1, thickness: 0.3, ior: 1.33, dispersion: 4,
    clearcoat: 1, iridescence: 0.5, iridescenceIOR: 1.25, envMapIntensity: 1.5,
  });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 18), dropMat, DROPS);
  drops.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  drops.frustumCulled = false;
  scene.add(drops);
  const drop = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector2(), v: new THREE.Vector2(), r: 0, alive: false, k: 0 }));

  // ------------------------------------------------------------------ sparkles
  const SPARK = 120;
  const sparks = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    SPARK
  );
  sparks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparks.frustumCulled = false;
  const sparkCols = ["#ffffff", "#9ff3ff", "#ffd36b", "#ff9ab8", "#b9a8ff", "#8ff5c4"].map((c) => new THREE.Color(c).multiplyScalar(2.2));
  const spark = Array.from({ length: SPARK }, (_, i) => {
    sparks.setColorAt(i, sparkCols[i % sparkCols.length]);
    return { p: new THREE.Vector2(), v: new THREE.Vector2(), life: 0, s: 1, rot: Math.random() * 6 };
  });
  sparks.instanceColor.needsUpdate = true;
  scene.add(sparks);
  let sparkCursor = 0;

  // ------------------------------------------------------------------ ground shadow + caustic
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ map: radialTex([[0, "rgba(0,0,0,.6)"], [0.55, "rgba(0,0,0,.2)"], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false })
  );
  const caustic = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: radialTex([[0, "rgba(255,255,255,1)"], [0.25, "rgba(255,255,255,.35)"], [1, "rgba(255,255,255,0)"]]),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: MOODS.idle.clone(), toneMapped: false,
    })
  );
  scene.add(shadow, caustic);

  // ------------------------------------------------------------------ state (screen px, y down)
  const S = {
    pos: new THREE.Vector2(innerWidth * 0.7, innerHeight * 0.5),
    vel: new THREE.Vector2(),
    home: new THREE.Vector2(),
    R: 90,
    Rtarget: 90,
    mode: "hero",
    state: "intro", // intro | idle | glide | drag | fall | splash | sleep
    stateT: 0,
    squash: 0,
    squashV: 0,
    yaw: 0,
    pitch: 0,
    spin: 0,
    look: new THREE.Vector2(),
    blink: 0,
    nextBlink: 2.5,
    mood: "idle",
    moodT: 0,
    hover: false,
    frost: 0,
    frostTarget: 0,
    userFrost: false,
    form: 0, // 0..1 how much of Dew is gathered into the orb
    pointer: new THREE.Vector2(-9999, -9999),
    pointerPrev: new THREE.Vector2(),
    pointerVel: new THREE.Vector2(),
    grab: new THREE.Vector2(),
    lastInput: performance.now(),
    boops: 0,
    party: false,
    restT: 0,
    impulseCursor: 0,
  };

  const setState = (s) => { S.state = s; S.stateT = 0; };
  const setMood = (m, secs) => { S.mood = m; S.moodT = secs; };
  const say = (text, ms) => onSay?.(text, ms);

  function computeHome() {
    const W = world.viewW, H = world.viewH;
    const narrow = W < 960;
    const mode = window.scrollY < H * 0.45 ? "hero" : "companion";
    if (mode !== S.mode) {
      S.mode = mode;
      if (!calm.matches && (S.state === "idle" || S.state === "sleep")) setState("glide");
    }
    const stage = document.querySelector(".hero__stage");
    if (S.mode === "hero" && stage) {
      const r = stage.getBoundingClientRect();
      S.home.set(r.left + r.width / 2, r.top + r.height * (narrow ? 0.5 : 0.48));
      S.Rtarget = narrow ? 70 : Math.max(78, Math.min(115, W / 13));
    } else {
      // sit in the page gutter so the content cards don't cover Dew
      const gutter = (W - Math.min(1120, W - 48)) / 2;
      S.Rtarget = narrow ? 30 : Math.max(26, Math.min(46, gutter / 2 - 8));
      // the window, not the world: a phone's address bar covers the lower edge of the world
      S.home.set(narrow ? W - 44 : W - Math.max(gutter / 2, S.Rtarget + 10), window.innerHeight - (narrow ? 130 : 110));
    }
    return stage;
  }

  // ------------------------------------------------------------------ impulses (ripples)
  function impulse(dir, amp) {
    const i = S.impulseCursor++ % MAX_IMPULSES;
    U.uImp.value[i].set(dir.x, dir.y, dir.z, 0);
    U.uImpAmp.value[i] = amp * (1 - S.frost * 0.75);
  }
  // direction on the sphere under a screen point
  function dirAt(x, y) {
    const dx = (x - S.pos.x) / S.R, dy = -(y - S.pos.y) / S.R;
    const l2 = Math.min(0.98, dx * dx + dy * dy);
    return new THREE.Vector3(dx, dy, Math.sqrt(1 - l2)).normalize();
  }

  // ------------------------------------------------------------------ input
  const overDew = (x, y) => S.form > 0.6 && Math.hypot(x - S.pos.x, y - S.pos.y) < S.R * 1.05;
  const blockedByUI = (el) => el?.closest?.("a, button, input, .menubar, .dock, .kb, canvas.scanner, canvas.touchbar, .stems, form");
  let pending = false;
  let downPos = new THREE.Vector2();
  let lastClick = 0;

  window.addEventListener("pointermove", (e) => {
    S.pointer.set(e.clientX, e.clientY);
    wake();
    const over = overDew(e.clientX, e.clientY) && !blockedByUI(e.target);
    if (over && !S.hover && !calm.matches) {
      impulse(dirAt(e.clientX, e.clientY), 0.35);
      if (S.state === "idle" && Math.random() < 0.3) say(pick(HOVER), 1500);
    }
    S.hover = over;
    document.body.classList.toggle("dew-hover", over && S.state !== "drag");
    if (pending && downPos.distanceTo(S.pointer) > 6) {
      pending = false;
      setState("drag");
      S.grab.set(S.pos.x - e.clientX, S.pos.y - e.clientY);
      document.body.classList.add("dew-drag");
      say(pick(DRAG), 1300);
      setMood("happy", 2);
    }
  }, { passive: true });

  window.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !overDew(e.clientX, e.clientY) || blockedByUI(e.target)) return;
    if (S.state === "splash" || S.state === "intro") return;
    e.preventDefault();
    pending = true;
    downPos.set(e.clientX, e.clientY);
  });

  window.addEventListener("pointerup", (e) => {
    if (S.state === "drag") {
      document.body.classList.remove("dew-drag");
      S.vel.copy(S.pointerVel).clampLength(0, 3400);
      S.restT = 1.6;
      setState("fall");
      return;
    }
    if (!pending) return;
    pending = false;
    const now = performance.now();
    if (now - lastClick < 320) {
      lastClick = 0;
      togglePhase(dirAt(e.clientX, e.clientY));
    } else {
      lastClick = now;
      boop(e.clientX, e.clientY);
    }
  });

  let typed = "";
  window.addEventListener("keydown", (e) => {
    wake();
    if (e.target.closest?.("input, textarea")) return;
    if (S.form > 0.9 && !calm.matches) impulse(new THREE.Vector3(Math.random() - 0.5, 0.7, 0.5).normalize(), 0.12);
    if (e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-12);
    if (/(^|\W)(hi|hey|hello|yo)$/.test(typed)) { greet(); typed = ""; }
    else if (typed.endsWith("dew")) { say("that's me!", 1600); setMood("love", 2.4); S.squashV = -9; typed = ""; }
  });

  function wake() {
    S.lastInput = performance.now();
    if (S.state === "sleep") {
      setState("idle");
      S.frostTarget = S.userFrost ? 1 : 0;
      S.squashV = -8;
      say(pick(WAKE), 1500);
      setMood("happy", 1.5);
    }
  }

  // ------------------------------------------------------------------ actions
  function boop(x, y) {
    S.boops++;
    impulse(dirAt(x, y), 1);
    S.squashV = -11;
    S.vel.y = -520 * (S.R / 90);
    if (S.state === "idle") { setState("fall"); S.restT = 0.2; }
    burst(10 + Math.min(30, S.boops * 2));
    setMood(S.boops % 5 === 0 ? "love" : "happy", 1.6);
    const line =
      S.boops === 1 ? "boop received." :
      S.boops === 10 ? "you really like booping, huh" :
      S.boops === 25 ? "i'm filing a boop complaint." :
      S.frost > 0.5 ? pick(BOOP_FROST) : pick(BOOP);
    say(line, 1400);
    onPulse?.(0.8);
  }

  function greet() {
    setMood("love", 2.6);
    S.squashV = -10;
    if (!calm.matches) S.spin = Math.PI * 2;
    burst(14);
    say(pick(["hi!! 👋", "hello hello", "oh hi there", "hey! i'm dew"]), 2000);
  }

  function togglePhase(dir) {
    S.userFrost = !S.userFrost;
    S.frostTarget = S.userFrost ? 1 : 0;
    U.uFrostDir.value.copy(dir || new THREE.Vector3(0, 1, 0));
    impulse(dir || new THREE.Vector3(0, 1, 0), 0.6);
    setMood(S.userFrost ? "cold" : "happy", 2);
    say(S.userFrost ? pick(["frosted mode ❄️", "brr. frosty.", "going matte"]) : pick(["liquid again 💧", "ahh, clear", "melty"]), 1600);
    onPhase?.(S.userFrost);
    onPulse?.(0.5);
  }

  function splash() {
    setState("splash");
    const R = S.R;
    for (let i = 0; i < DROPS; i++) {
      const d = drop[i];
      const a = (i / DROPS) * Math.PI * 2 + Math.random() * 0.4;
      d.alive = true;
      d.k = 0;
      d.r = R * (0.22 + Math.random() * 0.22);
      d.p.set(S.pos.x + Math.cos(a) * R * 0.4, S.pos.y + Math.sin(a) * R * 0.3);
      d.v.set(Math.cos(a) * (500 + Math.random() * 900), -Math.abs(Math.sin(a)) * 600 - 500 - Math.random() * 700);
    }
    S.form = 0;
    burst(30);
    setMood("dizzy", 3.5);
    say(pick(["SPLOOSH", "aaaa—", "i'm everywhere!"]), 1200);
    onPulse?.(1.4);
  }

  function burst(n) {
    for (let k = 0; k < n; k++) {
      const s = spark[sparkCursor];
      sparkCursor = (sparkCursor + 1) % SPARK;
      const a = Math.random() * Math.PI * 2;
      const sp = (260 + Math.random() * 520) * (S.R / 90 + 0.25);
      s.p.set(S.pos.x + Math.cos(a) * S.R * 0.6, S.pos.y + Math.sin(a) * S.R * 0.6);
      s.v.set(Math.cos(a) * sp, Math.sin(a) * sp - 300);
      s.life = 0.9 + Math.random() * 0.7;
      s.s = (2 + Math.random() * 4) * (S.R / 90 + 0.3);
    }
  }

  // intro: Dew condenses from droplets scattered around its home
  function intro() {
    computeHome();
    S.pos.copy(S.home);
    S.R = S.Rtarget;
    if (calm.matches) {
      S.form = 1;
      setState("idle");
      S.greeted = true;
      say("hi, i'm dew. boop me!", 3200);
      return;
    }
    for (let i = 0; i < DROPS; i++) {
      const d = drop[i];
      const a = Math.random() * Math.PI * 2;
      const dist = S.R * (2.5 + Math.random() * 3);
      d.alive = true;
      d.k = 0;
      d.r = S.R * (0.18 + Math.random() * 0.2);
      d.p.set(S.home.x + Math.cos(a) * dist, S.home.y + Math.sin(a) * dist * 0.7);
      d.v.set(-Math.sin(a) * 400, Math.cos(a) * 300);
    }
    S.form = 0;
    setState("splash");
    S.stateT = 0.55;
    S.introPending = true;
  }

  // ------------------------------------------------------------------ frame
  const M = new THREE.Matrix4();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const moodCol = new THREE.Color();

  function update(now, dt) {
    dt = Math.min(dt, 1 / 30);
    const still = calm.matches;
    const t = still ? 0 : now;
    S.stateT += dt;
    const stage = computeHome();
    S.R += (S.Rtarget - S.R) * (1 - Math.pow(0.02, dt));
    U.uTime.value = t;

    S.pointerVel.lerp(S.pointer.clone().sub(S.pointerPrev).divideScalar(dt), 0.5);
    S.pointerPrev.copy(S.pointer);

    if (S.moodT > 0 && (S.moodT -= dt) <= 0) S.mood = "idle";

    const idleFor = (performance.now() - S.lastInput) / 1000;
    if (S.state === "idle" && idleFor > 25 && !S.party && !still) {
      setState("sleep");
      S.frostTarget = 1;
      U.uFrostDir.value.set(0.2, 1, 0.3).normalize();
      setMood("sleepy", 1e9);
      say("zz… frosting over for a nap", 2200);
    }

    const ground = S.home.y;
    const W = world.viewW, H = world.viewH;
    switch (S.state) {
      case "idle":
      case "sleep": {
        const d = S.home.clone().sub(S.pos);
        if (still) { S.pos.copy(S.home); S.R = S.Rtarget; }
        else if (d.length() > 4) setState("glide");
        else S.pos.lerp(S.home, 1 - Math.pow(0.001, dt));
        break;
      }
      case "glide": {
        // critically damped spring toward home with a little arc
        const d = S.home.clone().sub(S.pos);
        const k = 40, c = 2 * Math.sqrt(k);
        S.vel.addScaledVector(d, k * dt).multiplyScalar(1 - Math.min(1, c * dt));
        S.pos.addScaledVector(S.vel, dt);
        if (d.length() < 3 && S.vel.length() < 30) { S.pos.copy(S.home); S.vel.set(0, 0); setState("idle"); S.squashV = -5; }
        break;
      }
      case "drag": {
        const target = S.pointer.clone().add(S.grab);
        const prev = S.pos.clone();
        S.pos.lerp(target, 1 - Math.pow(0.00002, dt));
        S.vel.copy(S.pos.clone().sub(prev).divideScalar(dt));
        break;
      }
      case "fall": {
        S.vel.y += 3000 * dt;
        S.vel.x *= Math.pow(0.7, dt);
        S.pos.addScaledVector(S.vel, dt);
        const R = S.R;
        let hitSpeed = 0;
        let hitDir = null;
        if (S.pos.x < R) { S.pos.x = R; hitSpeed = Math.abs(S.vel.x); hitDir = new THREE.Vector3(-1, 0, 0.3); S.vel.x = Math.abs(S.vel.x) * 0.55; }
        if (S.pos.x > W - R) { S.pos.x = W - R; hitSpeed = Math.abs(S.vel.x); hitDir = new THREE.Vector3(1, 0, 0.3); S.vel.x = -Math.abs(S.vel.x) * 0.55; }
        if (S.pos.y < R + 70) { S.pos.y = R + 70; hitSpeed = Math.abs(S.vel.y); hitDir = new THREE.Vector3(0, 1, 0.3); S.vel.y = Math.abs(S.vel.y) * 0.4; }
        if (S.pos.y >= ground) {
          S.pos.y = ground;
          if (S.vel.y > 220) {
            hitSpeed = S.vel.y;
            hitDir = new THREE.Vector3(0, -1, 0.2);
            S.squashV = -Math.min(26, S.vel.y / 70);
            S.vel.y = -S.vel.y * (S.frost > 0.5 ? 0.55 : 0.38);
            S.vel.x *= 0.85;
          } else {
            S.vel.set(0, 0);
            if ((S.restT -= dt) <= 0) {
              setState("glide");
              if (Math.random() < 0.5) say(pick(LAND), 1400);
            }
          }
        }
        if (hitDir) {
          impulse(hitDir.normalize(), Math.min(1.4, hitSpeed / 1200));
          if (hitSpeed > 1250 && S.frost < 0.5) splash();
          else if (hitSpeed > 1500) { say(pick(["clink!", "ow, frozen", "ice doesn't splash, sorry"]), 1300); burst(12); onPulse?.(0.6); }
        }
        break;
      }
      case "splash": {
        const T = S.stateT;
        let gathered = 0;
        for (const d of drop) {
          if (!d.alive) { gathered++; continue; }
          if (T < 0.9) {
            d.v.y += 2600 * dt;
            d.v.multiplyScalar(Math.pow(0.6, dt));
            d.p.addScaledVector(d.v, dt);
            if (d.p.y > ground + S.R - d.r) { d.p.y = ground + S.R - d.r; d.v.y *= -0.35; d.v.x *= 0.8; }
            if (d.p.x < d.r) { d.p.x = d.r; d.v.x *= -0.6; }
            if (d.p.x > W - d.r) { d.p.x = W - d.r; d.v.x *= -0.6; }
          } else {
            // flow back together
            const target = S.introPending ? S.home : S.pos;
            const to = target.clone().sub(d.p);
            d.k = Math.min(1, d.k + dt * 1.2);
            d.v.addScaledVector(to, (18 + 60 * d.k) * dt).multiplyScalar(1 - Math.min(1, 6 * dt));
            d.p.addScaledVector(d.v, dt);
            if (to.length() < S.R * 0.55) d.alive = false;
          }
        }
        S.form += (gathered / DROPS - S.form) * (1 - Math.pow(0.0005, dt));
        if (gathered === DROPS && S.form > 0.97) {
          S.form = 1;
          S.introPending = false;
          impulse(new THREE.Vector3(0, 1, 0.4).normalize(), 1);
          impulse(new THREE.Vector3(0.6, -0.3, 0.6).normalize(), 0.7);
          S.squashV = -12;
          setState("glide");
          if (S.boops === 0 && !S.greeted) { S.greeted = true; say("hi, i'm dew. boop me!", 3200); setMood("happy", 2.4); }
          else say(pick(["…and we're whole again", "all droplets accounted for", "that was fun"]), 1700);
        }
        break;
      }
    }

    // phase + wobble
    S.frost += (S.frostTarget - S.frost) * (1 - Math.pow(0.25, dt));
    U.uFrost.value = S.frost;
    U.uLiquid.value = (1 - S.frost * 0.8) * (S.hover ? 1.8 : 1) * (S.party ? 2.2 : 1);
    for (let i = 0; i < MAX_IMPULSES; i++) {
      U.uImp.value[i].w += dt;
      if (U.uImp.value[i].w > 4) U.uImpAmp.value[i] = 0;
    }

    // squash spring
    S.squashV += (-220 * S.squash - 9 * S.squashV) * dt;
    S.squash += S.squashV * dt;

    // look at the cursor
    const lookT = new THREE.Vector2(
      THREE.MathUtils.clamp((S.pointer.x - S.pos.x) / 600, -1, 1),
      THREE.MathUtils.clamp((S.pointer.y - S.pos.y) / 450, -1, 1)
    );
    if (S.state === "sleep") lookT.set(0, 0.5);
    if (still) lookT.set(0, 0);
    if (S.state === "drag" || S.state === "fall") lookT.set(THREE.MathUtils.clamp(S.vel.x / 1500, -1, 1), THREE.MathUtils.clamp(S.vel.y / 1500, -1, 1));
    S.look.lerp(lookT, 1 - Math.pow(0.0005, dt));
    S.spin *= Math.pow(0.02, dt);
    face.rotation.set(S.look.y * 0.5, S.look.x * 0.7 + S.spin, -S.look.x * 0.08);

    // blink + expressions
    if (!still && (S.nextBlink -= dt) <= 0) { S.blink = 1; S.nextBlink = Math.random() < 0.2 ? 0.2 : 2 + Math.random() * 4; }
    S.blink = Math.max(0, S.blink - dt * 7);
    const happy = S.mood === "happy" || S.mood === "love" || (S.hover && S.state !== "drag");
    let eyeY = 1 - Math.sin(S.blink * Math.PI) * 0.92;
    if (S.state === "sleep") eyeY = 0.12;
    for (const e of eyes) {
      e.open.visible = !happy || S.state === "sleep";
      e.happy.visible = happy && S.state !== "sleep";
      e.open.scale.set(1, eyeY, 1);
      e.g.scale.setScalar(S.mood === "dizzy" ? 0.8 + Math.sin(t * 20) * 0.1 : 1);
    }
    eyeMat.opacity = THREE.MathUtils.lerp(0.94, 0.55, S.frost);
    glintMat.opacity = 1 - S.frost * 0.6;
    const blushT = S.hover || S.mood === "love" ? 1 : 0;
    for (const b of blush) b.scale.lerp(tmpV.set(blushT, blushT * 0.45, blushT * 0.3), still ? 1 : 1 - Math.pow(0.005, dt));

    // mood color in the core, the caustic and the light
    if (S.party) moodCol.setHSL((t * 0.4) % 1, 0.9, 0.62);
    else moodCol.copy(MOODS[S.mood] || MOODS.idle);
    coreMat.color.lerp(moodCol, 1 - Math.pow(0.02, dt));
    coreMat.opacity = (S.state === "sleep" ? 0.25 + Math.sin(t * 1.5) * 0.1 : 0.42 + Math.sin(t * 2.4) * 0.08) * (1 + S.frost * 0.6);
    coreLight.color.copy(coreMat.color);
    caustic.material.color.copy(coreMat.color).lerp(new THREE.Color(1, 1, 1), 0.35);
    core.scale.setScalar(1 + Math.sin(t * 2.4) * 0.05);
    if (S.party) {
      orbMat.attenuationColor.setHSL((t * 0.15) % 1, 0.7, 0.75);
      orbMat.iridescence = 1;
    } else {
      orbMat.attenuationColor.lerp(new THREE.Color("#d8f3ff"), 0.05);
      orbMat.iridescence = 0.35;
    }

    // ---- compose the orb's matrix: translate * squash * stretch * scale
    const wpp = world.worldPerPx(0);
    const bob = S.state === "idle" ? Math.sin(t * 1.7) * 6 : S.state === "sleep" ? Math.sin(t * 1.1) * 3 : 0;
    const center = world.screenToWorld(S.pos.x, S.pos.y + bob, 0, tmpV);
    const Rw = S.R * wpp * Math.cbrt(Math.max(0.0001, S.form));
    orbMat.thickness = Rw * 1.1;
    const sq = THREE.MathUtils.clamp(S.squash * 0.035, -0.4, 0.4);
    const speed = S.vel.length();
    const st = S.state === "splash" ? 0 : THREE.MathUtils.clamp(speed / 3000, 0, 0.32);
    M.makeScale(Rw, Rw, Rw);
    if (st > 0.001) M.premultiply(stretch(tmpV2.set(S.vel.x, -S.vel.y, 0).normalize(), st));
    M.premultiply(stretch(tmpV2.set(0, 1, 0), sq));
    M.premultiply(new THREE.Matrix4().makeRotationZ(Math.sin(t * 0.9) * 0.04));
    M.setPosition(center);
    outer.matrix.copy(M);
    outer.matrixWorldNeedsUpdate = true;
    outer.visible = S.form > 0.01;
    coreLight.position.copy(center);
    coreLight.intensity = 0.4 * S.form;

    // halo
    if (stage) {
      const r = stage.getBoundingClientRect();
      const hc = world.screenToWorld(r.left + r.width / 2, r.top + r.height * (W < 960 ? 0.5 : 0.48), -1.6, tmpV2);
      halo.position.copy(hc);
      halo.scale.setScalar(S.Rtarget * world.worldPerPx(-1.6) * (S.mode === "hero" ? 1.75 : 1.75));
      const mx = S.pointer.x / W - 0.5, my = S.pointer.y / H - 0.5;
      halo.rotation.set(0.3 + my * 0.5 + Math.sin(t * 0.5) * 0.06, -0.4 + mx * 0.7, 0.2);
      halo.visible = r.bottom > -200;
    }

    // ground shadow + caustic
    const groundW = world.screenToWorld(S.pos.x, ground + S.R * 1.08, -S.R * wpp * 0.3, tmpV2);
    const height = Math.max(0, ground - S.pos.y - bob);
    const near = THREE.MathUtils.clamp(1 - height / (S.R * 5), 0.1, 1);
    shadow.position.copy(groundW);
    shadow.scale.set(S.R * wpp * 2.4 * (0.5 + near * 0.5), S.R * wpp * 0.45 * (0.5 + near * 0.5), 1);
    shadow.material.opacity = near * S.form;
    caustic.position.copy(groundW).add(tmpV.set(0, 0, 0.01));
    caustic.scale.set(S.R * wpp * 0.9 * (0.4 + near * 0.6), S.R * wpp * 0.16, 1);
    caustic.material.opacity = near * S.form * (0.55 + 0.45 * (1 - S.frost));

    // droplets, left out while Dew is whole: they are glass, so they cost as much as Dew itself
    drops.visible = drop.some((d) => d.alive);
    if (drops.visible) for (let i = 0; i < DROPS; i++) {
      const d = drop[i];
      if (d.alive) {
        const p = world.screenToWorld(d.p.x, d.p.y, 0, tmpV);
        const r = d.r * wpp * (1 - d.k * 0.3);
        const sp = d.v.length();
        M.makeScale(r, r, r);
        if (sp > 50) M.premultiply(stretch(tmpV2.set(d.v.x, -d.v.y, 0).normalize(), Math.min(0.5, sp / 2500)));
        M.setPosition(p);
      } else M.makeScale(0, 0, 0);
      drops.setMatrixAt(i, M);
    }
    drops.instanceMatrix.needsUpdate = true;
    dropMat.roughness = 0.04 + S.frost * 0.4;

    // sparkles
    sparks.visible = spark.some((s) => s.life > 0);
    if (sparks.visible) for (let i = 0; i < SPARK; i++) {
      const s = spark[i];
      if (s.life > 0) {
        s.life -= dt;
        s.v.y += 900 * dt;
        s.v.multiplyScalar(Math.pow(0.3, dt));
        s.p.addScaledVector(s.v, dt);
        s.rot += dt * 6;
        const p = world.screenToWorld(s.p.x, s.p.y, 0.2, tmpV);
        const sc = s.s * wpp * Math.min(1, s.life * 2.5);
        tmpQ.setFromEuler(new THREE.Euler(s.rot, s.rot * 0.7, 0));
        M.compose(p, tmpQ, tmpV2.set(sc, sc * 1.6, sc));
      } else M.makeScale(0, 0, 0);
      sparks.setMatrixAt(i, M);
    }
    sparks.instanceMatrix.needsUpdate = true;

    if (S.state === "sleep" && Math.floor(now * 0.8) !== Math.floor((now - dt) * 0.8)) onZ?.(S.pos.x + S.R * 0.6, S.pos.y - S.R * 0.9, S.R);
    if (S.party && !still && S.state === "idle" && Math.random() < dt * 1.2) { S.squashV = -10; burst(6); impulse(new THREE.Vector3(Math.random() - 0.5, 1, 0.5).normalize(), 0.7); }
  }

  intro();

  return {
    update,
    _debug: { orb, orbMat, eyeMat, coreMat, eyes, face, core, halo, U, S },
    bubbleAnchor() {
      return { x: S.pos.x, y: S.pos.y - S.R * 1.12 - 14, visible: S.form > 0.5 };
    },
    summon() {
      if (S.state === "splash") return;
      wake();
      S.pos.set(world.viewW * (0.3 + Math.random() * 0.4), -S.R);
      S.vel.set((Math.random() - 0.5) * 900, 200);
      S.restT = 1.2;
      setState("fall");
      say(pick(["you rang?", "dew, reporting for duty", "incoming!"]), 1600);
    },
    togglePhase: () => togglePhase(new THREE.Vector3(0, 1, 0.3).normalize()),
    get moving() { return S.state !== "idle" && S.state !== "sleep"; },
    // Has something not come to rest yet that a visitor set going?
    get busy() {
      return this.moving || Math.abs(S.squash) > 0.02 || Math.abs(S.squashV) > 0.2 || Math.abs(S.spin) > 0.01 || S.blink > 0 ||
        Math.abs(S.frostTarget - S.frost) > 0.005 || Math.abs(S.Rtarget - S.R) > 0.5 || S.look.length() > 0.01 || S.moodT > 0 ||
        spark.some((s) => s.life > 0) || U.uImp.value.some((v, i) => U.uImpAmp.value[i] > 0 && v.w < 2.5);
    },
    get frosted() { return S.userFrost; },
    setParty(on) {
      S.party = on;
      if (on) { burst(50); S.squashV = -12; if (!calm.matches) S.spin = Math.PI * 4; say("PARTY MODE 🎉", 1800); wake(); }
      else say("ok, back to work.", 1400);
    },
    nudge(amp = 0.15) {
      if (S.form > 0.9 && !(calm.matches && amp < 1)) impulse(new THREE.Vector3(Math.random() - 0.5, 0.6, 0.6).normalize(), amp);
    },
    say,
  };
}

// scale by (1 + k) along unit axis u, preserving volume
function stretch(u, k) {
  const b = 1 + k, a = 1 / Math.sqrt(Math.max(0.2, b));
  const m = new THREE.Matrix4();
  const e = m.elements;
  const d = b - a;
  e[0] = a + d * u.x * u.x; e[4] = d * u.x * u.y; e[8] = d * u.x * u.z;
  e[1] = d * u.y * u.x; e[5] = a + d * u.y * u.y; e[9] = d * u.y * u.z;
  e[2] = d * u.z * u.x; e[6] = d * u.z * u.y; e[10] = a + d * u.z * u.z;
  return m;
}

function radialTex(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [o, col] of stops) grd.addColorStop(o, col);
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  // Safari scatters each color of a faint gradient by itself, which showed as red and green specks on Dew. So only how
  // strong it is comes from the gradient, and its color is the one of the middle.
  const { data } = g.getImageData(0, 0, 128, 128);
  const middle = (64 * 128 + 64) * 4;
  const [red, green, blue] = data.slice(middle, middle + 3);
  for (let i = 0; i < data.length; i += 4) data.set([red, green, blue], i);
  const tex = new THREE.DataTexture(data, 128, 128);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const pick = (a) => a[Math.floor(Math.random() * a.length)];
const HOVER = ["oh, hello", "*jiggles*", "boop? boop.", "careful, i'm mostly water"];
const BOOP = ["boop!", "hehe", "again!", "bloop", "✨", "ripple ripple", "that tickles", "one more"];
const BOOP_FROST = ["tink!", "*frosty boop*", "cold, huh?", "double-click to melt me"];
const DRAG = ["wheee!", "where are we going?", "up up up", "gently, i slosh"];
const LAND = ["stuck the landing", "10/10 throw", "floating home now", "the floor is cold"];
const WAKE = ["i'm up! i'm up.", "was not sleeping. was condensing.", "huh? oh hi"];

const GLSL_NOISE = /* glsl */ `
float h31(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vnoise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
`;

const GLSL_VERT = /* glsl */ `
uniform float uTime;
uniform float uLiquid;
uniform vec4 uImp[${MAX_IMPULSES}];
uniform float uImpAmp[${MAX_IMPULSES}];
varying vec3 vObjN;

float dewDisp(vec3 n) {
  float d = 0.0;
  // slow liquid wobble
  d += uLiquid * (0.016 * sin(3.0 * n.x + uTime * 2.1) * sin(2.0 * n.y + uTime * 1.7)
                + 0.009 * sin(5.0 * n.z - uTime * 2.6 + n.y * 3.0)
                + 0.01 * (vnoise(n * 2.5 + uTime * 0.6) - 0.5));
  // ripples travelling out from each impulse
  for (int i = 0; i < ${MAX_IMPULSES}; i++) {
    float a = uImpAmp[i];
    if (a < 0.0001) continue;
    float age = uImp[i].w;
    float ang = acos(clamp(dot(n, uImp[i].xyz), -1.0, 1.0));
    float front = smoothstep(age * 3.2 + 0.25, age * 3.2 - 0.5, ang);
    d += a * sin(ang * 7.0 - age * 18.0) * exp(-age * 2.2) * front * 0.07;
    d -= a * exp(-age * 9.0) * exp(-ang * ang * 5.0) * 0.16;
  }
  return d;
}

vec3 dewSurface(vec3 n, out vec3 p) {
  p = n * (1.0 + dewDisp(n));
  vec3 t = normalize(cross(n, abs(n.y) < 0.99 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  vec3 b = cross(n, t);
  float e = 0.015;
  vec3 n1 = normalize(n + t * e), n2 = normalize(n + b * e);
  vec3 p1 = n1 * (1.0 + dewDisp(n1));
  vec3 p2 = n2 * (1.0 + dewDisp(n2));
  return normalize(cross(p1 - p, p2 - p));
}
`;

const GLSL_FRAG = /* glsl */ `
uniform float uFrost;
uniform vec3 uFrostDir;
varying vec3 vObjN;

float dewFrostMask(vec3 n) {
  float s = dot(n, uFrostDir) + (vnoise(n * 5.0) - 0.5) * 0.7 + (vnoise(n * 17.0) - 0.5) * 0.25;
  float th = 1.6 - uFrost * 3.4;
  return smoothstep(th - 0.08, th + 0.08, s);
}
`;
