precision highp float;

uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float uTime;
uniform vec2 uRes;
uniform float uAberration;
varying vec2 vUv;

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void main() {
  vec2 uv = vUv;
  vec2 d = uv - 0.5;
  float r2 = dot(d, d);

  // radial chromatic aberration, strongest at the corners
  vec2 off = d * r2 * 0.012 * uAberration;
  vec3 light = vec3(texture2D(tScene, uv + off).r, texture2D(tScene, uv).g, texture2D(tScene, uv - off).b);
  gl_FragColor = vec4(light + texture2D(tBloom, uv).rgb, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 col = gl_FragColor.rgb;

  // vignette
  col *= mix(1.0, 0.55, smoothstep(0.15, 0.75, r2 * 1.6));

  // animated film grain, luminance-weighted so blacks stay inky
  float g = hash(uv * uRes + fract(uTime * 7.13) * 100.0) - 0.5;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col += g * 0.045 * (0.35 + lum);

  gl_FragColor = vec4(col, 1.0);
}
