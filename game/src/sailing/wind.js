// The wind over the Ember Shoals. It has a direction (the way it blows toward, as a heading) and
// a strength in knots, and it shifts: every minute or so it picks a new bearing and strength and
// veers toward them over several seconds, with short gusts on top. Every sail reads it.
import { angleDiff, approach, clamp, wrapAngle } from '../core/mathUtil.js';

export function createWind(rng, startDir = 2.4, startSpeed = 15) {
  return {
    dir: startDir,
    speed: startSpeed,
    gust: 0,
    targetDir: startDir,
    targetSpeed: startSpeed,
    nextShift: rng.range(40, 70),
    gustTimer: rng.range(5, 12),
    rng,
    // Set by the weather each step (world/weather.js); neutral values in clear weather.
    weatherAdd: 0, // knots added to the wind's settled strength
    gustK: 1, // gust strength multiplier
    shiftK: 1, // how often and how far the wind shifts
    swell: 1, // swell height multiplier (sailing/swell.js)
    heavy: 0, // 0..1 how heavy the sea is running
  };
}

/** The heading the wind comes FROM (what sailors name it by). */
export const windFrom = (wind) => wrapAngle(wind.dir + Math.PI);

/** Strength in knots with the current gust. */
export const windStrength = (wind) => wind.speed + wind.gust;

/** Advance the wind; returns true on the step a new shift begins (for the HUD and the crew's shout). */
export function stepWind(wind, dt) {
  const rng = wind.rng;
  let shifted = false;
  wind.nextShift -= dt;
  if (wind.nextShift <= 0) {
    wind.nextShift = rng.range(45, 90) / wind.shiftK;
    wind.targetDir = wrapAngle(wind.dir + rng.range(-1.3, 1.3) * wind.shiftK);
    wind.targetSpeed = clamp(wind.speed + rng.range(-6, 6), 7, 24);
    shifted = true;
  }
  const turn = angleDiff(wind.dir, wind.targetDir);
  wind.dir = wrapAngle(wind.dir + clamp(turn, -0.05 * dt, 0.05 * dt) + turn * 0.02 * dt);
  wind.speed = approach(wind.speed, wind.targetSpeed + wind.weatherAdd, 0.15, dt);

  wind.gustTimer -= dt;
  if (wind.gustTimer <= 0) {
    wind.gustTimer = rng.range(6, 15) / wind.gustK;
    wind.gustTarget = rng.range(2, 5) * wind.gustK;
  }
  wind.gustTarget = (wind.gustTarget ?? 0) * Math.exp(-0.5 * dt);
  wind.gust = approach(wind.gust, wind.gustTarget, 1.5, dt);
  return shifted;
}
