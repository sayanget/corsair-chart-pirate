// The weather over the Ember Shoals: clear, breezy, squall or storm. Each spell lasts minutes of
// game time and then rolls on to a neighbour (a squall blows through in a minute or so and leaves
// a breeze behind it), fading across a short change-over. Everything comes from the voyage's seed
// through the weather's own dice, so the same seed gives the same skies and the other dice of
// the voyage (wind shifts, gunnery, spawns) are untouched by it.
//
// The sea state it raises is real: the wind blows harder, gustier and shifts more often; the swell
// grows (ships roll and pitch more, answer the helm slower and lose way beam-on under too much
// canvas); rain and spray close the range at which sails are sighted, tagged and charted; guns
// scatter in a heavy sea. In 'clear' every factor is exactly neutral (x1 or +0).
import { clamp } from '../core/mathUtil.js';
import { createRandom } from '../core/random.js';

export const WEATHER_STATES = ['clear', 'breezy', 'squall', 'storm'];

/** What each spell does once fully set in. visibility in yards; windAdd in knots. */
const PROFILE = {
  clear: { rain: 0, cloud: 0.1, swell: 1, whitecaps: 0.05, visibility: 2600, windAdd: 0, gustK: 1, shiftK: 1, lightning: 0 },
  breezy: { rain: 0, cloud: 0.3, swell: 1.25, whitecaps: 0.35, visibility: 2100, windAdd: 4, gustK: 1.4, shiftK: 1.2, lightning: 0 },
  squall: { rain: 0.75, cloud: 0.8, swell: 1.55, whitecaps: 0.7, visibility: 1000, windAdd: 9, gustK: 2.2, shiftK: 1.6, lightning: 0.15 },
  storm: { rain: 1, cloud: 1, swell: 1.95, whitecaps: 1, visibility: 650, windAdd: 13, gustK: 2.6, shiftK: 2, lightning: 1 },
};
const KEYS = ['rain', 'cloud', 'swell', 'whitecaps', 'visibility', 'windAdd', 'gustK', 'shiftK', 'lightning'];

/** How long a spell lasts (seconds of game time) and where it goes next (weighted). */
const SPELL = {
  clear: { len: [150, 300], next: [['breezy', 3], ['squall', 1]] },
  breezy: { len: [120, 240], next: [['clear', 2], ['squall', 2], ['storm', 1]] },
  squall: { len: [40, 80], next: [['breezy', 3], ['clear', 1]] },
  storm: { len: [110, 200], next: [['breezy', 2], ['squall', 1]] },
};
/** Change-over time (seconds): a squall comes on fast. */
const FADE = { clear: 25, breezy: 20, squall: 9, storm: 22 };

/** Banner words when a spell begins. */
export const WEATHER_WORDS = {
  clear: { title: 'FAIR WEATHER', text: 'The sky clears — shake out the reefs', label: 'Fair' },
  breezy: { title: 'FRESHENING', text: 'A stiff breeze and whitecaps on the swell', label: 'Breezy' },
  squall: { title: 'SQUALL!', text: 'Reef your topsails — the wind is rising', label: 'Squall' },
  storm: { title: 'STORM!', text: 'Heavy seas and lightning — reef down and hold her steady', label: 'Storm' },
};

function settle(w, state) {
  const p = PROFILE[state];
  for (const k of KEYS) w[k] = p[k];
  w.heavy = clamp(p.swell - 1, 0, 1);
}

export function createWeather(seed) {
  const rng = createRandom((seed * 7919 + 1301) >>> 0);
  const w = {
    rng,
    state: 'clear', // the spell now in force
    next: 'clear', // the spell coming on (== state when none is)
    blend: 0, // 0..1 progress from `state` toward `next`
    timer: rng.range(...SPELL.clear.len),
    locked: false, // a staged scene or ?weather= holds it still
    flash: 0, // 0..1 lightning level, decays fast
    nextFlash: 0, // game time of the next flash (when lightning is in the air)
    gust: 0, // the wind's current gust (knots), mirrored for the renderer
    time: 0,
  };
  settle(w, 'clear');
  return w;
}

function pickNext(w) {
  const opts = SPELL[w.state].next;
  let total = 0;
  for (const [, n] of opts) total += n;
  let r = w.rng() * total;
  for (const [s, n] of opts) {
    r -= n;
    if (r < 0) return s;
  }
  return opts[0][0];
}

/** Hold the weather in `state` at once (scenes, ?weather=). */
export function setWeather(world, state, locked = true) {
  const w = world.weather;
  if (!w || !PROFILE[state]) return;
  w.state = state;
  w.next = state;
  w.blend = 0;
  w.locked = locked;
  w.timer = w.rng.range(...SPELL[state].len);
  w.flash = 0;
  w.nextFlash = w.time + 3;
  settle(w, state);
  applyToWind(w, world.wind);
}

/** The wind and sea the weather raises: exact identity in clear weather. */
function applyToWind(w, wind) {
  if (!wind) return;
  wind.weatherAdd = w.windAdd;
  wind.gustK = w.gustK;
  wind.shiftK = w.shiftK;
  wind.swell = w.swell;
  wind.heavy = w.heavy;
  w.gust = wind.gust;
}

/** One fixed step of the weather. Emits 'weather' {state, from} as a new spell starts coming on. */
export function stepWeather(world, dt) {
  const w = world.weather;
  if (!w) return;
  w.time += dt;
  if (!w.locked) {
    if (w.next === w.state) {
      w.timer -= dt;
      if (w.timer <= 0) {
        w.next = pickNext(w);
        w.blend = 0;
        world.events.emit('weather', { state: w.next, from: w.state });
      }
    } else {
      w.blend = Math.min(1, w.blend + dt / FADE[w.next]);
      if (w.blend >= 1) {
        w.state = w.next;
        w.blend = 0;
        w.timer = w.rng.range(...SPELL[w.state].len);
      }
    }
    if (w.next === w.state) settle(w, w.state);
    else {
      // Smoothstep across the change-over.
      const a = PROFILE[w.state];
      const b = PROFILE[w.next];
      const s = w.blend * w.blend * (3 - 2 * w.blend);
      for (const k of KEYS) w[k] = a[k] + (b[k] - a[k]) * s;
      w.heavy = clamp(w.swell - 1, 0, 1);
    }
  }
  // Lightning: flashes at random intervals while there is any in the air; the level decays fast.
  w.flash = Math.max(0, w.flash - dt * 3.2);
  if (w.lightning > 0.05) {
    if (w.nextFlash <= 0 || w.nextFlash < w.time - 30) w.nextFlash = w.time + w.rng.range(2, 8);
    if (w.time >= w.nextFlash) {
      w.flash = 1;
      w.nextFlash = w.time + w.rng.range(4, 14) / w.lightning;
      world.events.emit('lightning', {});
    }
  } else w.nextFlash = 0;
  applyToWind(w, world.wind);
}

/** Short words for the HUD line. */
export function weatherLabel(w) {
  if (!w) return 'Fair';
  const now = WEATHER_WORDS[w.state].label;
  return w.next !== w.state ? `${now} → ${WEATHER_WORDS[w.next].label}` : now;
}

/** Sighting, tagging and charting ranges shrink with the visibility (never grow past `base`). */
export function visibleRange(world, base) {
  const vis = world.weather ? world.weather.visibility : 2600;
  return vis >= 2600 ? base : base * Math.max(0.45, vis / 2600);
}
