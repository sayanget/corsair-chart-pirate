// What the captain remembers of the markets: for each good, the best price a charted port will pay
// for it (from the market sheets you have seen), so the hold panel can say where a crate is worth
// carrying. Ports not yet charted are not known.
import { sellPrice } from './market.js';

/** A port's short name for tight HUD rows ("Port Gannet" -> "Gannet"). */
export const shortPort = (isle) => isle.name.replace(/^Port /, '').split(' ')[0];

/** Best known sale for a good: { isle, price } or null. `except` skips the port you are in. */
export function bestSale(world, goodId, except = null) {
  let best = null;
  for (const isle of world.isles) {
    if (!isle.port || !isle.discovered || isle === except) continue;
    const price = sellPrice(world.markets.get(isle.id), goodId);
    if (!best || price > best.price) best = { isle, price };
  }
  return best;
}
