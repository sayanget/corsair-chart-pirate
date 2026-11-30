// Headless rules test (no browser): a battle against each enemy class with a simple gunnery
// autopilot, then boarding, docking and trade. Prints what happened; exits 1 on a broken rule.
import { createGame } from '../game/src/game/gameState.js';
import { attachReputation } from '../game/src/game/reputation.js';
import { stepWorld } from '../game/src/game/simulation.js';
import { spawnShip } from '../game/src/ai/encounterSpawner.js';
import { giveOrder, contextOrder } from '../game/src/game/playerOrders.js';
import { aimSolution } from '../game/src/combat/aiming.js';
import { targetSpeed } from '../game/src/sailing/shipMotion.js';
import { buyGood, sellGood } from '../game/src/economy/market.js';
import { headingTo, angleDiff, clamp } from '../game/src/core/mathUtil.js';
import { windFrom } from '../game/src/sailing/wind.js';

let failed = false;
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) failed = true; };

// Points of sail: speed across the wind beats speed into it.
{
  const w = createGame(5);
  const p = w.player; p.sail = 2;
  p.heading = windFrom(w.wind); const irons = targetSpeed(p, w.wind);
  p.heading = windFrom(w.wind) + Math.PI / 2; const beam = targetSpeed(p, w.wind);
  p.cargo = { timber: 20 }; const loaded = targetSpeed(p, w.wind);
  check(irons < beam * 0.15, `in irons ${irons.toFixed(1)} << beam reach ${beam.toFixed(1)}`);
  check(loaded < beam * 0.85, `full hold of timber slows her: ${loaded.toFixed(1)} < ${beam.toFixed(1)}`);
}

for (const faction of ['pirate', 'navy', 'merchant']) {
  const w = createGame(11);
  attachReputation(w);
  const p = w.player;
  p.x = 0; p.z = -1000; p.sail = 2; p.speed = 15; p.heading = windFrom(w.wind) + Math.PI / 2; p.crew = 48; p.guns = 8;
  const e = spawnShip(w, faction, p.x + 300, p.z - 200, 0, w.rng);
  if (faction === 'navy') w.infamy = 2;
  let fired = 0, enemyFired = 0, hits = 0;
  w.events.on('broadside', ({ ship }) => { if (ship === p) fired++; else enemyFired++; });
  w.events.on('hit', ({ owner }) => { if (owner === p.id) hits++; });
  let t = 0;
  for (; t < 240 && e.alive && !e.struck && p.hull > 0; t += 1 / 60) {
    // Autopilot: keep the enemy on the beam at ~120 yd, fire whichever battery bears.
    const toE = headingTo(p.x, p.z, e.x, e.z);
    const d = Math.hypot(e.x - p.x, e.z - p.z);
    const side = angleDiff(p.heading, toE) > 0 ? 1 : -1;
    let want = d > 150 ? toE - side * 0.6 : toE - side * Math.PI / 2;
    if (Math.abs(angleDiff(want, windFrom(w.wind))) < 1) want = windFrom(w.wind) + Math.sign(angleDiff(windFrom(w.wind), want) || 1) * 1.05;
    const helm = clamp(angleDiff(p.heading, want) * 2, -1, 1);
    stepWorld(w, helm, 1 / 60, { noSpawn: true });
    const sol = aimSolution(w, p, { x: e.x, z: e.z }, 'starboard');
    if (p.reload[sol.side] <= 0 && Math.abs(angleDiff(p.heading, toE)) > 1.1 && Math.abs(angleDiff(p.heading, toE)) < 2.0 && d < 185) {
      giveOrder(w, sol.side === 'port' ? 'firePort' : 'fireStarboard', sol.point);
    }
  }
  console.log(`${faction}: ${t.toFixed(0)}s, player fired ${fired} (hits ${hits}), enemy fired ${enemyFired}, enemy hull ${e.hull.toFixed(0)}/${e.hullMax} struck=${e.struck} sinking=${e.sinking > 0}, player hull ${p.hull.toFixed(0)}, infamy ${w.infamy}`);
  check(fired > 0 && hits > 0, `${faction}: player broadsides land`);
  if (faction !== 'merchant') check(enemyFired > 0, `${faction}: enemy AI fires back`);
  check(e.struck || e.sinking > 0, `${faction}: enemy beaten within 4 min`);
  if (e.struck && e.sinking === 0) {
    // Close in and board.
    p.x = e.x - 30; p.z = e.z; p.speed = 2;
    const order = contextOrder(w);
    check(order && order.kind === 'board', `${faction}: board order offered (${order?.label})`);
    const gold0 = p.gold;
    const out = giveOrder(w, 'interact');
    console.log('   boarding:', out.boarding.won ? 'won' : 'lost', 'gold', gold0, '->', p.gold, 'goods', JSON.stringify(out.boarding.goods), 'lost hands', out.boarding.lost);
    check(out.boarding.won ? p.gold > gold0 : true, `${faction}: boarding pays`);
  }
}

// Docking and trade.
{
  const w = createGame(7);
  const p = w.player;
  const isle = w.isles.find((i) => i.port && i.id !== 0);
  p.x = isle.port.x; p.z = isle.port.z; p.speed = 0; p.sail = 0;
  stepWorld(w, 0, 1 / 60, { noSpawn: true });
  const order = contextOrder(w);
  check(order?.kind === 'dock', `dock offered at ${isle.name}: ${order?.label}`);
  const out = giveOrder(w, 'interact');
  check(out?.dock === isle, 'docked');
  const m = w.markets.get(isle.id);
  const g0 = p.gold;
  const id = isle.makes[0];
  for (let i = 0; i < 5; i++) buyGood(m, p, id);
  check(p.cargo[id] >= 5 && p.gold < g0, `bought 5 ${id}: gold ${g0} -> ${p.gold}`);
  for (let i = 0; i < 5; i++) sellGood(m, p, id);
  check(p.gold < g0, `selling back where it is made loses money (${p.gold} < ${g0})`);
}

// Long unattended run: the spawner keeps the sea busy and nothing throws.
{
  const w = createGame(21);
  attachReputation(w);
  w.player.sail = 2;
  const seen = new Set();
  for (let i = 0; i < 60 * 600; i++) {
    stepWorld(w, Math.sin(i / 900) * 0.4, 1 / 60);
    for (const s of w.ships) seen.add(s.cls);
  }
  check(seen.size >= 3, `10 minutes at sea: met ${[...seen].join(', ')}; player hull ${w.player.hull.toFixed(0)}, alive ${w.player.alive}, charted ${(w.fog.revealed / 4096 * 100).toFixed(0)}%`);
}
process.exit(failed ? 1 : 0);
