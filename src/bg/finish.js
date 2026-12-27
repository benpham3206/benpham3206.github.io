// Turns the drawn scene into the picture on the screen: bloom, film tone, color fringes, dark corners and grain.
// Three passes did this before, each writing the whole picture four times over for smooth edges that were already smooth.
import * as THREE from "three";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import lensFrag from "./lens.frag.glsl?raw";

export function createFinish(renderer) {
  const bloom = new UnrealBloomPass(new THREE.Vector2(2, 2), 0.55, 0.6, 0.72);
  const quad = new FullScreenQuad();
  const lens = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: null },
      tBloom: { value: bloom.renderTargetsHorizontal[0].texture },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
      uAberration: { value: 1 },
    },
    vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: lensFrag,
    depthTest: false,
    depthWrite: false,
  });

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    quad.render(renderer);
  }

  return {
    lens,
    materials: [bloom.materialHighPassFilter, ...bloom.separableBlurMaterials, bloom.compositeMaterial],
    bloom,
    // `glow` stays the same size on the screen however sharp the scene is drawn, so the light looks the same.
    setSize(viewW, viewH, glow) {
      bloom.setSize(viewW * glow, viewH * glow);
      lens.uniforms.uRes.value.set(viewW, viewH);
    },
    render(scene) {
      bloom.highPassUniforms.tDiffuse.value = scene.texture;
      pass(bloom.materialHighPassFilter, bloom.renderTargetBright);
      let from = bloom.renderTargetBright;
      for (let i = 0; i < bloom.nMips; i++) {
        const blur = bloom.separableBlurMaterials[i];
        const across = bloom.renderTargetsHorizontal[i];
        const down = bloom.renderTargetsVertical[i];
        blur.uniforms.colorTexture.value = from.texture;
        blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionX;
        pass(blur, across);
        blur.uniforms.colorTexture.value = across.texture;
        blur.uniforms.direction.value = UnrealBloomPass.BlurDirectionY;
        pass(blur, down);
        from = down;
      }
      bloom.compositeMaterial.uniforms.bloomStrength.value = bloom.strength;
      bloom.compositeMaterial.uniforms.bloomRadius.value = bloom.radius;
      pass(bloom.compositeMaterial, bloom.renderTargetsHorizontal[0]);

      lens.uniforms.tScene.value = scene.texture;
      pass(lens, null);
    },
  };
}
