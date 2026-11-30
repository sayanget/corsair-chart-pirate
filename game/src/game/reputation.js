// Infamy and spoils. Firing on a Ledger merchant or a Varn frigate marks you (and the navy starts
// hunting); sinking a ship lets you fish a share of its purse from the wreckage; a boarded prize
// pays in full. Raven pirates carry a bounty paid by every port.
import { logLine } from './gameState.js';
import { attachBounty } from './bounty.js';

export const RAVEN_BOUNTY = 350;

export function attachReputation(world) {
  attachBounty(world);
  const ev = world.events;
  const pid = () => world.player.id;
  ev.on('hit', ({ ship, owner }) => {
    if (owner !== pid() || ship.markedBy) return;
    ship.markedBy = true;
    if (ship.faction === 'merchant' || ship.faction === 'navy') {
      world.infamy = Math.min(5, world.infamy + 1);
      logLine(world, `Infamy rises: the ${ship.faction === 'navy' ? 'Admiralty' : 'Ledger'} will remember this`, 'bad');
    }
  });
  ev.on('struck', ({ ship }) => {
    logLine(world, `${ship.name} strikes her colours! Close and press F to board`, 'good');
  });
  ev.on('sinking', ({ ship }) => {
    if (ship === world.player || ship.plundered) return;
    const salvage = Math.round(ship.gold * 0.35) + (ship.faction === 'pirate' ? RAVEN_BOUNTY : 0);
    world.player.gold += salvage;
    ship.gold = 0;
    if (ship.faction === 'navy') world.infamy = Math.min(5, world.infamy + 1);
    logLine(world, `${ship.name} goes down! Salvage${ship.faction === 'pirate' ? ' & bounty' : ''} +${salvage}`, 'good');
  });
  ev.on('prize', (r) => {
    world.stats.prizes += 1;
    if (r.target.faction === 'pirate') world.player.gold += RAVEN_BOUNTY;
    logLine(world, `Prize taken: ${r.target.name}, +${r.gold + (r.target.faction === 'pirate' ? RAVEN_BOUNTY : 0)} doubloons`, 'good');
  });
  ev.on('repelled', (r) => logLine(world, `Boarders repelled from ${r.target.name}: ${r.lost} hands lost`, 'bad'));
}
