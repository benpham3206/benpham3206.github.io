precision highp float;

uniform float uTime;
uniform vec2 uRes;
uniform vec2 uMouse;
uniform float uScroll;
uniform float uParty;
uniform float uHue;
uniform float uBoop;
uniform vec3 uA; // warm
uniform vec3 uB; // violet
uniform vec3 uC; // cool
varying vec2 vUv;

// --- noise -------------------------------------------------------------
vec3 hash3(vec2 p) {
  vec3 q = vec3(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)), dot(p, vec2(419.2, 371.9)));
  return fract(sin(q) * 43758.5453);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash3(i).x, b = hash3(i + vec2(1, 0)).x, c = hash3(i + vec2(0, 1)).x, d = hash3(i + vec2(1, 1)).x;
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  mat2 r = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02 + 7.1; a *= 0.5; }
  return v;
}
vec3 hueShift(vec3 c, float h) {
  const vec3 k = vec3(0.57735);
  float ch = cos(h);
  return c * ch + cross(k, c) * sin(h) + k * dot(k, c) * (1.0 - ch);
}

void main() {
  vec2 uv = vUv;
  float aspect = uRes.x / uRes.y;
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  float t = uTime * 0.06;
  float s = uScroll * 0.35;

  // domain warping: the liquid look
  vec2 q = vec2(fbm(p * 1.3 + vec2(0.0, t)), fbm(p * 1.3 + vec2(5.2, -t * 0.8)));
  vec2 r = vec2(fbm(p * 1.1 + 2.2 * q + vec2(1.7, 9.2) + t * 0.6 + s), fbm(p * 1.1 + 2.2 * q + vec2(8.3, 2.8) - t * 0.4));
  float f = fbm(p * 1.4 + 2.6 * r);

  // three drifting light pools
  vec2 la = vec2(0.55 * aspect * 0.5 + 0.25 * sin(t * 1.7 + s * 2.0), 0.1 + 0.25 * cos(t * 1.3));
  vec2 lb = vec2(-0.45 * aspect * 0.5 + 0.2 * cos(t * 1.1 - s), 0.25 + 0.2 * sin(t * 0.9 + s * 1.5));
  vec2 lc = vec2(-0.1 + 0.4 * sin(t * 0.7 + s * 1.2), -0.35 + 0.15 * sin(t * 1.9));
  float ga = exp(-3.2 * dot(p - la - r * 0.25, p - la - r * 0.25));
  float gb = exp(-3.0 * dot(p - lb - q * 0.3, p - lb - q * 0.3));
  float gc = exp(-3.6 * dot(p - lc + r * 0.2, p - lc + r * 0.2));

  vec3 A = uA, B = uB, C = uC;
  float hue = uHue;
  A = hueShift(A, hue); B = hueShift(B, hue); C = hueShift(C, hue);

  vec3 col = vec3(0.004, 0.004, 0.009);
  col += A * ga * (0.16 + 0.34 * f * f);
  col += B * gb * (0.12 + 0.3 * f * f);
  col += C * gc * (0.1 + 0.32 * f * f);

  // aurora ribbons: thin bright folds where the warped field crosses a level set
  float band = abs(fract(f * 3.0 + r.x * 0.6 - t * 0.5) - 0.5);
  float ribbon = smoothstep(0.08, 0.0, band) * smoothstep(0.25, 0.7, f);
  col += mix(B, C, q.y) * ribbon * 0.08;

  // cursor flashlight
  vec2 m = (uMouse - 0.5) * vec2(aspect, 1.0);
  float md = length(p - m);
  col += mix(A, vec3(1.0), 0.35) * exp(-md * md * 9.0) * (0.05 + uBoop * 0.25);

  // fine caustic sparkle on top
  float caust = pow(1.0 - abs(noise(p * 9.0 + r * 3.0 + t * 2.0) * 2.0 - 1.0), 12.0);
  col += caust * 0.025 * mix(C, vec3(1.0), 0.5) * (0.3 + f);

  col *= 0.7 + 0.45 * f;
  gl_FragColor = vec4(col, 1.0);
}
