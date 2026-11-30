// GLSL for the swell, written out from the same WAVES the ships ride (sailing/swell.js), so the
// ocean surface and the cannon arc drawn on it move exactly as the hulls do.
import { WAVES } from '../sailing/swell.js';

const f = (v) => (Number.isInteger(v) ? `${v}.0` : `${v}`);

function waveTerm(w, n) {
  const k = (Math.PI * 2) / w.len;
  const q = w.steep / (k * w.amp * n);
  return `
  {
    vec2 dir = vec2(${f(+Math.sin(w.dir).toFixed(5))}, ${f(+(-Math.cos(w.dir)).toFixed(5))});
    float k = ${f(+k.toFixed(6))};
    float ph = k * (dot(dir, p) - ${f(w.speed)} * t);
    float A = ${f(w.amp)} * scale;
    float Q = ${f(+q.toFixed(5))};
    float c = cos(ph);
    float s = sin(ph);
    d.x += Q * A * dir.x * c;
    d.z += Q * A * dir.y * c;
    d.y += A * s;
    nrm.x -= dir.x * k * A * c;
    nrm.z -= dir.y * k * A * c;
    nrm.y -= Q * k * A * s;
  }`;
}

/** `vec3 swellDisplace(vec2 p, float t, float scale, out vec3 n)`: displacement and normal. */
export const SWELL_GLSL = `
vec3 swellDisplace(vec2 p, float t, float scale, out vec3 n) {
  vec3 d = vec3(0.0);
  vec3 nrm = vec3(0.0, 1.0, 0.0);
  ${WAVES.map((w) => waveTerm(w, WAVES.length)).join('\n')}
  n = normalize(nrm);
  return d;
}
`;

/** Value noise used for ripples and foam. */
export const NOISE_GLSL = `
float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float e = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, e, u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return v;
}
`;
