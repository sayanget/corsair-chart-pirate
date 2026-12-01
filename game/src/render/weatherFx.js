// The weather's look. For now only the logic hooks: the haze closes in with the visibility and the
// ocean's displacement grows with the swell (the same multiplier ships ride in sailing/swell.js,
// so hulls stay on the water drawn). Rain, cloud cover, whitecaps and lightning are drawn here
// later from the fields of world.weather (see world/weather.js).

/** Called once a frame by the world view before rendering. In clear weather nothing changes. */
export function applyWeatherVisuals(view, weather) {
  if (!weather) return;
  const vis = weather.visibility;
  const fog = view.stage.scene.fog;
  if (fog) {
    fog.near = vis / 2; // 1300 yd in clear weather
    fog.far = vis * 2; // 5200 yd in clear weather
  }
  const u = view.ocean?.uniforms;
  if (u) {
    if (u.uWaveScale) u.uWaveScale.value = weather.swell;
    if (u.uFogNear) u.uFogNear.value = (vis * 900) / 2600;
    if (u.uFogFar) u.uFogFar.value = vis * 2;
  }
}
