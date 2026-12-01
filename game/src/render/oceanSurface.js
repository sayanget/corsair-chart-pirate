// The sea's look: a moving grid displaced by the swell near the camera and a flat skirt out to the
// horizon. Deep teal in the troughs, turquoise on the crests and in the shallows around every
// island, rolling foam on wave tops and in a ring of surf on each shore, warm sun glitter and the
// sky reflected at grazing angles, all fading into the golden haze of the horizon.
import * as THREE from '../../vendor/three.module.min.js';
import { PALETTE } from '../core/config.js';
import { NOISE_GLSL, SWELL_GLSL } from './waveShaderChunk.js';

const MAX_ISLES = 12;

const VERT = `
uniform float uTime;
uniform float uWaveScale;
uniform vec3 uCenter;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vHeight;
${SWELL_GLSL}
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  float fade = uWaveScale * (1.0 - smoothstep(650.0, 1100.0, length(wp.xz - uCenter.xz)));
  vec3 n;
  vec3 disp = swellDisplace(wp.xz, uTime, fade, n);
  wp.xyz += disp;
  vWorld = wp.xyz;
  vNormal = n;
  vHeight = disp.y;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const FRAG = `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uDeep;
uniform vec3 uMid;
uniform vec3 uShallow;
uniform vec3 uFoam;
uniform vec3 uSkyZenith;
uniform vec3 uSkyHorizon;
uniform vec3 uSun;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform float uWhitecaps;
uniform vec4 uIsles[${MAX_ISLES}];
uniform sampler2DShadow uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
varying vec3 vWorld;
varying vec3 vNormal;
varying float vHeight;
${NOISE_GLSL}
void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  // Ripples: two scrolling noise layers bend the normal.
  float e = 1.5;
  float r1 = fbm(p * 0.045 + vec2(t * 0.03, t * 0.02));
  float r1x = fbm((p + vec2(e, 0.0)) * 0.045 + vec2(t * 0.03, t * 0.02));
  float r1z = fbm((p + vec2(0.0, e)) * 0.045 + vec2(t * 0.03, t * 0.02));
  vec3 n = normalize(vNormal + vec3(r1 - r1x, 0.0, r1 - r1z) * (0.7 + uWhitecaps * 0.55));
  vec3 toCam = cameraPosition - vWorld;
  float dist = length(toCam);
  vec3 v = toCam / dist;

  // Body colour: troughs deep, crests lit through.
  float crest = smoothstep(-1.3, 1.6, vHeight + (r1 - 0.5) * 0.8);
  vec3 col = mix(uDeep, uMid, crest);
  float sss = pow(max(dot(-v, uSunDir) * 0.5 + 0.5, 0.0), 3.0) * crest;
  col += uShallow * sss * 0.35;

  // Shallows and surf around every island.
  float shallow = 0.0;
  float surf = 0.0;
  for (int i = 0; i < ${MAX_ISLES}; i++) {
    vec4 isle = uIsles[i];
    if (isle.z <= 0.0) continue;
    float d = length(p - isle.xy) - isle.z;
    shallow = max(shallow, 1.0 - smoothstep(-20.0, 170.0, d));
    float band = 1.0 - smoothstep(0.0, 26.0, abs(d - 6.0 - sin(t * 0.8 + d * 0.15) * 4.0));
    surf = max(surf, band);
  }
  col = mix(col, uShallow, shallow * 0.8);
  col = mix(col, uShallow * 1.25, shallow * shallow * 0.35);

  // Foam: lace on the crests (ridged noise), solid white on the highest, and the surf ring.
  float fn = fbm(p * 0.09 + vec2(-t * 0.05, t * 0.04));
  float lace = 1.0 - smoothstep(0.0, 0.022, abs(fbm(p * 0.06 + vec2(t * 0.015, -t * 0.01)) - 0.5));
  float foam = lace * smoothstep(-0.2, 1.4, vHeight) * 0.55;
  foam = max(foam, smoothstep(2.0, 2.4, vHeight + fn * 0.6) * smoothstep(0.45, 0.6, fbm(p * 0.25)));
  if (uWhitecaps > 0.001) {
    // Wind-whipped whitecaps along high swell crests and broken foam streaks in squalls/storms.
    float chop = fbm(p * 0.13 + vec2(-t * 0.16, t * 0.12));
    float cap = smoothstep(mix(1.75, 0.3, uWhitecaps), mix(2.25, 1.35, uWhitecaps), vHeight + chop * 1.15)
      * smoothstep(0.32, 0.62, fbm(p * 0.28 + vec2(t * 0.09, -t * 0.07)));
    float streak = smoothstep(0.56, 0.80, fbm(vec2(p.x * 0.055 + p.y * 0.025, p.y * 0.15 - t * 0.11)))
      * smoothstep(-0.4, 1.2, vHeight) * 0.6;
    foam = max(foam, max(cap * 0.96, streak) * uWhitecaps);
  }
  foam = max(foam, surf * smoothstep(0.35, 0.65, fn + 0.15));
  // Sky reflection at grazing angles.
  vec3 refl = reflect(-v, n);
  vec3 sky = mix(uSkyHorizon, uSkyZenith, pow(clamp(refl.y, 0.0, 1.0), 0.6));
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 5.0);
  col = mix(col, sky, clamp(fres, 0.0, 0.5));

  // Shadows of hulls, sails and hills laid on the water (the sun's own shadow map, a few taps).
  float lit = 1.0;
  if (uShadowOn > 0.5) {
    vec4 sc = uShadowMatrix * vec4(vWorld.x, 0.0, vWorld.z, 1.0);
    sc.xyz /= sc.w;
    if (sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0) {
      float z = sc.z - 0.0012;
      vec2 o = vec2(1.6 / 2048.0, 0.0);
      lit = (texture(uShadowMap, vec3(sc.xy, z)) + texture(uShadowMap, vec3(sc.xy + o.xy, z)) + texture(uShadowMap, vec3(sc.xy - o.xy, z))
        + texture(uShadowMap, vec3(sc.xy + o.yx, z)) + texture(uShadowMap, vec3(sc.xy - o.yx, z))) * 0.2;
      // Fade out toward the edges of the shadow box so no straight border ever shows on the sea.
      vec2 edge = min(sc.xy, 1.0 - sc.xy);
      lit = mix(1.0, lit, smoothstep(0.0, 0.14, min(edge.x, edge.y)));
    }
  }
  col *= mix(0.58, 1.0, lit);

  // Sun glitter: a tight hot core, a broad warm sheen, and the glitter road, a long column of
  // sparkles under the low sun (the wave slopes exaggerated so the road stretches to the lens,
  // a fine moving dazzle of facets catching the light inside it).
  float sd = max(dot(refl, uSunDir), 0.0);
  vec3 nr = normalize(vec3(n.x * 2.0, n.y, n.z * 2.0) + vec3(vNormal.x, 0.0, vNormal.z) * 1.2);
  float road = pow(max(dot(reflect(-v, nr), uSunDir), 0.0), 10.0);
  vec2 q = p * 1.1;
  float facet = vnoise(q + vec2(t * 1.3, -t * 0.8)) * vnoise(q * 1.9 - vec2(t * 0.9, t * 1.2));
  float dazzle = smoothstep(0.5, 0.8, facet);
  float near = 1.0 - smoothstep(600.0, 3800.0, dist);
  vec3 glint = uSun * (pow(sd, 500.0) * 9.0 + pow(sd, 36.0) * 0.55 + road * (0.22 + dazzle * 4.5 * near))
    + vec3(1.0, 0.95, 0.85) * road * dazzle * dazzle * 2.5 * near;
  col += glint * mix(0.15, 1.0, lit);
  col = mix(col, uFoam * mix(0.7, 1.0, lit), foam * 0.92);

  // Haze toward the horizon.
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFog, fog);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createOcean(scene, isles, sunDir) {
  const islesU = [];
  for (let i = 0; i < MAX_ISLES; i += 1) {
    const isle = isles[i];
    islesU.push(isle ? new THREE.Vector4(isle.x, isle.z, isle.r * 1.02, 0) : new THREE.Vector4(0, 0, 0, 0));
  }
  const uniforms = {
    uTime: { value: 0 },
    uWaveScale: { value: 1 },
    uCenter: { value: new THREE.Vector3() },
    uSunDir: { value: sunDir.clone() },
    uDeep: { value: new THREE.Color(PALETTE.seaDeep) },
    uMid: { value: new THREE.Color(PALETTE.seaMid) },
    uShallow: { value: new THREE.Color(PALETTE.seaShallow) },
    uFoam: { value: new THREE.Color(PALETTE.foam) },
    uSkyZenith: { value: new THREE.Color(PALETTE.skyZenith) },
    uSkyHorizon: { value: new THREE.Color(PALETTE.skyHorizon) },
    uSun: { value: new THREE.Color(PALETTE.sunGlow) },
    uFog: { value: new THREE.Color(PALETTE.fog) },
    uFogNear: { value: 900 },
    uFogFar: { value: 5200 },
    uWhitecaps: { value: 0 },
    uIsles: { value: islesU },
    uShadowMap: { value: null },
    uShadowMatrix: { value: new THREE.Matrix4() },
    uShadowOn: { value: 0 },
  };
  const near = new THREE.Mesh(
    new THREE.PlaneGeometry(2400, 2400, 260, 260).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG }),
  );
  near.frustumCulled = false;
  const farUniforms = { ...uniforms, uWaveScale: { value: 0 } };
  const far = new THREE.Mesh(
    new THREE.RingGeometry(1080, 14000, 96, 4).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({ uniforms: farUniforms, vertexShader: VERT, fragmentShader: FRAG }),
  );
  far.position.y = -0.4;
  far.frustumCulled = false;
  scene.add(near, far);
  return {
    uniforms,
    /** Follow the camera (snapped to the grid so the waves never swim) and advance time. */
    /** Take the sun's latest shadow map (rendered last frame, at the same light pose). */
    useShadow(light) {
      const tex = light.shadow.map?.depthTexture ?? null;
      uniforms.uShadowMap.value = tex;
      uniforms.uShadowOn.value = tex ? 1 : 0;
      uniforms.uShadowMatrix.value = light.shadow.matrix; // the live matrix, updated as the map renders
    },
    update(time, cx, cz) {
      const snap = 2400 / 260;
      const sx = Math.round(cx / snap) * snap;
      const sz = Math.round(cz / snap) * snap;
      near.position.set(sx, 0, sz);
      far.position.set(cx, -0.4, cz);
      uniforms.uTime.value = time;
      uniforms.uCenter.value.set(cx, 0, cz);
    },
  };
}
