// Ship models, one rig per class so each is known by silhouette: the Magpie's two-masted
// brigantine (three square sails a mast, jibs, a gaff spanker), the Ledger's blunt fluyt with its
// towering stern castle, the Varn frigate's three tall masts and gun deck, and the Raven sloop's
// single shark-fin lateen. Sails brace to the wind, furl when shortened, and the flag streams.
import * as THREE from '../../vendor/three.module.min.js';
import { flatMaterial, merged, painted, placed } from './geometryKit.js';
import { buildHull } from './hullGeometry.js';
import { createFlag, squareSail, triangleSail } from './sailCloth.js';
import { flagTexture, sailTexture } from './emblemTextures.js';

const RIGS = {
  brigantine: {
    hull: { length: 26, beam: 7.6, freeboard: 3.2, draft: 3.2, sheer: 1.6, transom: 0.62, fullness: 1.8, hull: 0x5b3a22, stripe: 0xb8862e, bottom: 0x2b1d14, deck: 0xb08a5a },
    masts: [
      { u: 0.2, h: 31, yards: [[11, 14, 15.5, 8.5], [20, 11.5, 13, 7.5], [27.5, 8, 10.5, 5.5]] },
      { u: -0.13, h: 35, yards: [[12, 15, 17, 9.5, true], [22, 12, 14.5, 8.5], [30, 8.5, 11, 6]] },
    ],
    jibs: [[24, 9], [17, 5]],
    spanker: true,
    castle: { from: -0.5, to: -0.3, h: 2.2 },
    guns: 6,
  },
  fluyt: {
    hull: { length: 25, beam: 9.4, freeboard: 3.8, draft: 3.4, sheer: 2.4, transom: 0.7, fullness: 1.2, hull: 0x8b6a3c, stripe: 0x2f6b4a, bottom: 0x3a2a1a, deck: 0xc4a274 },
    masts: [
      { u: 0.17, h: 26, yards: [[10, 13.5, 15.5, 8.5], [18.5, 10, 12, 6.5]] },
      { u: -0.14, h: 28, yards: [[11, 14.5, 16.5, 9, true], [20, 10.5, 12.5, 7]] },
    ],
    jibs: [[18, 6]],
    castle: { from: -0.5, to: -0.22, h: 5.5 },
    forecastle: { from: 0.3, to: 0.46, h: 2 },
    guns: 2,
  },
  frigate: {
    hull: { length: 36, beam: 9.2, freeboard: 4.2, draft: 3.8, sheer: 1.4, transom: 0.6, fullness: 2.0, hull: 0x1d2a44, stripe: 0xd8b140, bottom: 0x161514, deck: 0xa88458 },
    masts: [
      { u: 0.27, h: 37, yards: [[12.5, 15, 17, 9], [22.5, 12, 14, 8], [31.5, 8.5, 10.5, 6]] },
      { u: 0.0, h: 42, yards: [[13.5, 17, 19.5, 10, true], [24.5, 13.5, 16, 9], [34.5, 9.5, 12, 6.5]] },
      { u: -0.26, h: 33, yards: [[12, 13, 15, 8], [21, 10, 12, 7], [28.5, 7, 9, 5]] },
    ],
    jibs: [[29, 11], [21, 7]],
    castle: { from: -0.5, to: -0.32, h: 2.6 },
    guns: 9,
    gunDeck: true,
  },
  sloop: {
    hull: { length: 20, beam: 6, freeboard: 2.5, draft: 2.6, sheer: 1.2, transom: 0.5, fullness: 2.6, hull: 0x1c1a1b, stripe: 0xa31f1f, bottom: 0x111010, deck: 0x6e5238 },
    masts: [{ u: 0.12, h: 30, rake: 0.12, yards: [] }],
    jibs: [[24, 8]],
    lateen: true,
    castle: { from: -0.5, to: -0.38, h: 1.4 },
    guns: 4,
  },
};

const materialCache = new Map();
function cachedMaterial(key, make) {
  if (!materialCache.has(key)) materialCache.set(key, make());
  return materialCache.get(key);
}

/** The low sun as the canvas sees it: shared by every sail, set once by the world view. */
const SAIL_SUN = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(0xffb46a) } };
export function setSailSun(dir) {
  SAIL_SUN.uSunDir.value.copy(dir).normalize();
}

/** Canvas lets the light through: a sail between the lens and the sun glows warm from behind, and
 * its edges catch a rim of gold when the sun rakes across them. */
function sunThroughCloth(shader) {
  Object.assign(shader.uniforms, SAIL_SUN);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform vec3 uSunDir;\nuniform vec3 uSunCol;')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    {
      vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
      vec3 toFrag = normalize(-vViewPosition);
      float behind = max(-dot(normal, sunV), 0.0);
      float towardSun = max(dot(toFrag, sunV), 0.0);
      float rim = pow(1.0 - abs(dot(normal, -toFrag)), 3.0) * (0.35 + 0.65 * max(dot(normal, sunV), 0.0) + behind);
      float sunLit = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        sunLit = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity,
          directionalLightShadows[0].shadowBias - 0.0015, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
      #endif
      totalEmissiveRadiance += diffuseColor.rgb * uSunCol * sunLit * (behind * (0.3 + 0.9 * towardSun * towardSun) + rim * 0.55);
    }`);
}

function sailMaterial(faction, mark) {
  return cachedMaterial(`sail-${faction}-${mark}`, () => {
    const m = new THREE.MeshStandardMaterial({
      map: sailTexture(faction, mark),
      side: THREE.DoubleSide,
      roughness: 0.95,
      metalness: 0,
      emissive: new THREE.Color(faction === 'pirate' ? 0x000000 : 0x3a2a14),
      emissiveIntensity: 0.25,
    });
    m.onBeforeCompile = sunThroughCloth;
    return m;
  });
}

/** Build a ship's model. Returns { group, body, yards, foreAft, flag, cls } for the view to animate. */
export function buildShipModel(cls, faction) {
  const rig = RIGS[cls];
  const H = rig.hull;
  const L = H.length;
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const { geometry: hullGeo, deckHeight } = buildHull(H);
  body.add(new THREE.Mesh(hullGeo, cachedMaterial('hull', () => flatMaterial({ side: THREE.DoubleSide }))));

  const parts = [];
  const wood = 0x4a321f;
  const spar = 0x6b4a2c;
  const castleBox = (c, color) => {
    const len = (c.to - c.from) * L;
    const zc = -((c.from + c.to) / 2) * L;
    const yb = deckHeight((c.from + c.to) / 2) + 0.6;
    const w = H.beam * (c.from < 0 ? 0.78 : 0.6);
    parts.push(placed(painted(new THREE.BoxGeometry(w, c.h, len), color), 0, yb + c.h / 2, zc));
    parts.push(placed(painted(new THREE.BoxGeometry(w + 0.4, 0.5, len + 0.4), H.stripe), 0, yb + c.h, zc));
    // Stern windows glow warm.
    if (c.from < 0) parts.push(placed(painted(new THREE.BoxGeometry(w * 0.7, c.h * 0.35, 0.2), 0xffd27a), 0, yb + c.h * 0.55, -c.from * L + 0.15));
  };
  castleBox(rig.castle, H.hull);
  if (rig.forecastle) castleBox(rig.forecastle, H.hull);

  // Masts, tops and yards. The foremast (index 0) splits above a deck stump into its own group
  // so combat damage can snap and topple it cleanly with its yards and sails.
  const mastTops = [];
  let foreMast = null;
  let foreBreakH = 0;
  let foreSplinter = null;
  rig.masts.forEach((m, i) => {
    const z = -m.u * L;
    const y0 = deckHeight(m.u);
    const rake = m.rake ?? 0;
    mastTops.push(new THREE.Vector3(0, y0 + m.h, z + rake * m.h));
    if (i === 0) {
      foreBreakH = Math.min(8.5, m.h * 0.25);
      const rBreak = 0.55 + (0.32 - 0.55) * (foreBreakH / m.h);
      const stump = painted(new THREE.CylinderGeometry(rBreak, 0.55, foreBreakH, 6), spar);
      placed(stump, 0, foreBreakH / 2, 0);
      placed(stump, 0, y0, z, rake, 0, 0);
      parts.push(stump);

      foreMast = new THREE.Group();
      foreMast.position.set(0, y0 + Math.cos(rake) * foreBreakH, z + Math.sin(rake) * foreBreakH);
      foreMast.rotation.x = rake;
      foreMast.userData.baseRake = rake;
      body.add(foreMast);

      const foreParts = [];
      const upperH = m.h - foreBreakH;
      const upper = painted(new THREE.CylinderGeometry(0.32, rBreak, upperH, 6), spar);
      placed(upper, 0, upperH / 2, 0);
      foreParts.push(upper);
      if (m.yards.length) {
        foreParts.push(placed(painted(new THREE.CylinderGeometry(1.4, 1.1, 0.8, 8), wood), 0, m.yards[0][0] + 1.2 - foreBreakH, 0));
      }
      foreMast.add(new THREE.Mesh(merged(foreParts), cachedMaterial('detail', () => flatMaterial())));

      const spikes = [];
      for (let s = 0; s < 5; s += 1) {
        const ang = (s / 5) * Math.PI * 2;
        const sh = 1.6 + (s % 2) * 1.3;
        const sp = painted(new THREE.ConeGeometry(0.24, sh, 4), 0xc89b62);
        placed(sp, Math.cos(ang) * 0.24, sh * 0.42, Math.sin(ang) * 0.24, s % 2 ? 0.25 : -0.22, ang, 0.18);
        spikes.push(sp);
      }
      foreSplinter = new THREE.Mesh(merged(spikes), cachedMaterial('detail', () => flatMaterial()));
      foreSplinter.position.copy(foreMast.position);
      foreSplinter.visible = false;
      body.add(foreSplinter);
      return;
    }
    const mast = painted(new THREE.CylinderGeometry(0.32, 0.55, m.h, 6), spar);
    placed(mast, 0, m.h / 2, 0);
    placed(mast, 0, y0, z, rake, 0, 0);
    parts.push(mast);
    if (m.yards.length) parts.push(placed(painted(new THREE.CylinderGeometry(1.4, 1.1, 0.8, 8), wood), 0, y0 + m.yards[0][0] + 1.2, z));
  });
  // Bowsprit.
  const bowY = deckHeight(0.5) + 0.4;
  const sprit = painted(new THREE.CylinderGeometry(0.22, 0.4, 13, 5), spar);
  placed(sprit, 0, 6.5, 0);
  placed(sprit, 0, bowY, -L / 2 + 1, -Math.PI / 2 + 0.28, 0, 0);
  parts.push(sprit);
  const spritTip = new THREE.Vector3(0, bowY + Math.sin(0.28) * 12.5, -L / 2 + 1 - Math.cos(0.28) * 12.5);

  // Guns: barrels run out both sides, and a row of gun ports.
  const nGuns = rig.guns;
  for (let i = 0; i < nGuns; i += 1) {
    const u = nGuns === 1 ? 0 : (i / (nGuns - 1) - 0.5) * 0.6;
    const y = H.freeboard * (rig.gunDeck ? 0.5 : 0.78);
    const half = H.beam * 0.5 * Math.sqrt(Math.max(0.1, 1 - (u / 0.5) ** 2 * 0.6));
    for (const s of [1, -1]) {
      parts.push(placed(painted(new THREE.BoxGeometry(0.3, 1.1, 1.3), 0x111111), s * (half + 0.02), y, -u * L));
      const barrel = painted(new THREE.CylinderGeometry(0.28, 0.34, 2.2, 6), 0x252525);
      parts.push(placed(barrel, s * (half + 0.6), y, -u * L, 0, 0, Math.PI / 2));
    }
  }
  // Stern lantern.
  parts.push(placed(painted(new THREE.BoxGeometry(0.9, 1.2, 0.9), 0xffe08a), 0, deckHeight(-0.5) + rig.castle.h + 1.8, L / 2 - 0.2));

  body.add(new THREE.Mesh(merged(parts), cachedMaterial('detail', () => flatMaterial())));

  // Rigging lines: shrouds to the rails and stays between mastheads, bowsprit and stern.
  // Lines tied to the foremast live in their own mesh so they snap cleanly when it falls.
  const lines = [];
  const foreLines = [];
  rig.masts.forEach((m, i) => {
    const top = mastTops[i];
    const z = -m.u * L;
    const rail = deckHeight(m.u) + 0.6;
    const dst = i === 0 ? foreLines : lines;
    for (const s of [1, -1]) {
      for (const dz of [-2.5, 0, 2.5]) dst.push(top.x, top.y - 1, top.z, s * H.beam * 0.5, rail, z + dz + 2);
    }
    const next = i === 0 ? spritTip : mastTops[i - 1];
    (i <= 1 ? foreLines : lines).push(top.x, top.y - 0.5, top.z, next.x, i === 0 ? next.y : next.y - 8, next.z);
  });
  const last = mastTops[mastTops.length - 1];
  (rig.masts.length === 1 ? foreLines : lines).push(last.x, last.y - 2, last.z, 0, deckHeight(-0.5) + rig.castle.h + 1, L / 2 - 0.5);
  const ropeMat = cachedMaterial('rope', () => new THREE.LineBasicMaterial({ color: 0x2a1c12, transparent: true, opacity: 0.8 }));
  if (lines.length) {
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    body.add(new THREE.LineSegments(lg, ropeMat));
  }
  const flg = new THREE.BufferGeometry();
  flg.setAttribute('position', new THREE.Float32BufferAttribute(foreLines, 3));
  const foreRigging = new THREE.LineSegments(flg, ropeMat);
  body.add(foreRigging);

  // Square sails on yard pivots (brace about the mast, furl toward the yard).
  const yards = [];
  rig.masts.forEach((m, i) => {
    const z = -m.u * L;
    const y0 = deckHeight(m.u);
    for (const [y, top, bottom, h, mark] of m.yards) {
      const pivot = new THREE.Group();
      if (i === 0 && foreMast) {
        pivot.position.set(0, y + h - foreBreakH, -0.5);
      } else {
        pivot.position.set(0, y0 + y + h, z - 0.5);
      }
      const yardGeo = painted(new THREE.CylinderGeometry(0.2, 0.2, top + 1.2, 5), spar);
      placed(yardGeo, 0, 0.1, 0, 0, 0, Math.PI / 2);
      pivot.add(new THREE.Mesh(yardGeo, cachedMaterial('detail', () => flatMaterial())));
      const sail = new THREE.Mesh(squareSail(top, bottom, h, h * 0.22), sailMaterial(faction, !!mark));
      pivot.add(sail);
      (i === 0 && foreMast ? foreMast : body).add(pivot);
      yards.push({ pivot, sail, mast: i });
    }
  });

  // Fore-and-aft sails: jibs to the bowsprit, a spanker or the great lateen.
  const foreAft = [];
  const foreTop = mastTops[0];
  const foreZ = -rig.masts[0].u * L;
  for (const [yTop, belly] of rig.jibs) {
    const yM = deckHeight(rig.masts[0].u) + yTop;
    const geo = triangleSail([0, yM, foreZ - 0.4], [0, spritTip.y - 0.5, spritTip.z + (belly > 7 ? 0 : 4)], [0, deckHeight(0.45) + 1.4, foreZ - 1], belly * 0.25);
    const jib = new THREE.Mesh(geo, sailMaterial(faction, false));
    jib.userData.onFore = true;
    body.add(jib);
    foreAft.push(jib);
  }
  if (rig.spanker) {
    const m = rig.masts[rig.masts.length - 1];
    const z = -m.u * L;
    const y0 = deckHeight(m.u);
    const geo = triangleSail([0, y0 + 4, z + 0.5], [0, y0 + 22, z + 0.5], [0, y0 + 5, L / 2 + 3], 1.6);
    const sp = new THREE.Mesh(geo, sailMaterial(faction, false));
    body.add(sp);
    foreAft.push(sp);
  }
  if (rig.lateen) {
    const y0 = deckHeight(0.1);
    const geo = triangleSail([0, y0 + 2.5, -L * 0.36], [0, y0 + 37, L * 0.42], [0, y0 + 2.5, L * 0.38], 3.2);
    const lat = new THREE.Mesh(geo, sailMaterial(faction, true));
    body.add(lat);
    foreAft.push(lat);
    // The long lateen yard along the sail's leading edge.
    const yard = new THREE.Vector3(0, 34.5, L * 0.78);
    const len = yard.length();
    const yg = painted(new THREE.CylinderGeometry(0.18, 0.3, len, 5), spar);
    placed(yg, 0, len / 2, 0);
    const ym = new THREE.Mesh(yg, cachedMaterial('detail', () => flatMaterial()));
    ym.position.set(0, y0 + 2.5, -L * 0.36);
    ym.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), yard.clone().normalize());
    body.add(ym);
  }

  // Masthead flag (on the tallest mast).
  let tallest = 0;
  mastTops.forEach((t, i) => {
    if (t.y > mastTops[tallest].y) tallest = i;
  });
  const flagMat = cachedMaterial(`flag-${faction}`, () => new THREE.MeshStandardMaterial({ map: flagTexture(faction), side: THREE.DoubleSide, roughness: 1 }));
  const flagSize = cls === 'frigate' ? 1.4 : 1.1;
  const flag = createFlag(7 * flagSize, 4.4 * flagSize, flagMat);
  const flagPivot = new THREE.Group();
  if (tallest === 0 && foreMast) {
    flagPivot.position.set(0, rig.masts[0].h - foreBreakH + 2, 0);
    flagPivot.add(flag);
    foreMast.add(flagPivot);
  } else {
    flagPivot.position.copy(mastTops[tallest]);
    flagPivot.position.y += 2;
    flagPivot.add(flag);
    body.add(flagPivot);
  }

  group.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return { group, body, yards, foreAft, flag, flagPivot, foreMast, foreRigging, foreSplinter, cls, length: L, foreTop };
}
