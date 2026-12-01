// The whole voyage in one object: the archipelago and its markets, the wind, the charted fog,
// every ship (the player first), the balls in flight, and the captain's purse and infamy.
import { createRandom } from '../core/random.js';
import { createEventBus } from '../core/eventBus.js';
import { createArchipelago } from '../world/archipelago.js';
import { createFog, revealAround } from '../world/fogOfWar.js';
import { createMarket } from '../economy/market.js';
import { createWind } from '../sailing/wind.js';
import { createShip } from '../ships/shipFactory.js';
import { PLAYER_SHIP_NAME } from '../ships/shipNames.js';
import { createBounty } from './bounty.js';
import { createWeather } from '../world/weather.js';

export function createGame(seed) {
  const rng = createRandom(seed);
  const isles = createArchipelago(rng);
  const markets = new Map();
  for (const isle of isles) if (isle.port) markets.set(isle.id, createMarket(isle, rng));
  const home = isles[0];
  const player = createShip('brigantine', {
    name: PLAYER_SHIP_NAME,
    x: home.port.x + 30,
    z: home.port.z + 80,
    heading: 1.4, // a broad reach on the opening wind, clear of the shoals
    crew: 30,
    gold: 600,
    cargo: { rum: 6, sugar: 4 },
    sail: 1,
  });
  const world = {
    seed,
    rng,
    events: createEventBus(),
    isles,
    markets,
    fog: createFog(),
    wind: createWind(rng, 2.3, 15),
    weather: createWeather(seed),
    player,
    ships: [player],
    balls: [],
    time: 0,
    infamy: 0,
    spawnTimer: 6,
    hoardTaken: false,
    bounty: createBounty(),
    dockedAt: null,
    stats: { sunk: 0, prizes: 0, charted: 1, traded: 0 },
    log: [],
    track: [{ x: player.x, z: player.z }], // the Magpie's course, inked on the chart
  };
  revealAround(world.fog, player.x, player.z);
  logLine(world, 'Wind from the north-west. Sail across it, never into it', 'info');
  logLine(world, 'Hold 10,000 doubloons to win the Lantern Charter', 'info');
  return world;
}

/** Push a line to the captain's log (the HUD shows the last few). */
export function logLine(world, text, tone = 'info') {
  world.log.push({ text, tone, t: world.time });
  if (world.log.length > 6) world.log.shift();
}
