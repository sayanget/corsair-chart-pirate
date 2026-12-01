// The heads-up display, put together: voyage goals, crew & cargo, the corner chart, the wind and
// point-of-sail card, the ship bar, the floating ship labels, the cannon arc's words on the water,
// damage numbers, the context prompt, banners, the log and the controls strip. It also turns the
// simulation's events into shouted banners.
import { createVoyageGoals } from './voyageGoals.js';
import { createArcLabels } from './arcLabels.js';
import { createDamageNumbers } from './damageNumbers.js';
import { createCrewCargoPanel } from './crewCargoPanel.js';
import { createShipStatusBar } from './shipStatusBar.js';
import { createWindRose } from './windRose.js';
import { createShipLabels } from './shipLabels.js';
import { createBanners } from './banners.js';
import { drawChart } from './chartRenderer.js';
import { contextOrder } from '../game/playerOrders.js';
import { WEATHER_WORDS } from '../world/weather.js';

const $ = (id) => document.getElementById(id);

export function createHud(world) {
  const goals = createVoyageGoals($('goals'));
  const cargo = createCrewCargoPanel($('crewCargo'));
  const arcLabels = createArcLabels($('arcLabels'));
  const damage = createDamageNumbers($('floaters'), world);
  const bar = createShipStatusBar($('shipBars'));
  const rose = createWindRose($('roseCanvas'), $('roseText'));
  const labels = createShipLabels($('labels'));
  const banners = createBanners($('banner'), $('log'));
  const chart = $('chartCanvas').getContext('2d');
  const fullChart = $('fullChartCanvas').getContext('2d');
  let chartClock = 0;

  const ev = world.events;
  ev.on('broadside', ({ ship, side }) => {
    if (ship === world.player) banners.shout('BROADSIDE!', `${side === 'port' ? 'Port' : 'Starboard'} guns — ${ship.guns} balls away`);
  });
  ev.on('sailHo', ({ ship }) => {
    if (ship.hostile || ship.faction !== 'merchant') banners.shout('SAIL HO!', `${ship.name} — ${ship.klass.label}`);
  });
  ev.on('struck', ({ ship }) => banners.shout('COLOURS STRUCK!', `${ship.name} yields — close and board (F)`));
  ev.on('prize', (r) => banners.shout('PRIZE TAKEN!', `${r.target.name}: ${r.gold} doubloons, ${r.goods.reduce((a, g) => a + g.n, 0)} crates, ${r.recruits} recruits`));
  ev.on('repelled', () => banners.shout('REPELLED!', 'The boarders are thrown back'));
  ev.on('discovered', ({ isle }) => banners.shout('LAND HO!', `${isle.name} added to the chart`));
  ev.on('hoard', ({ gold }) => banners.shout('THE DROWNED HOARD!', `${gold} doubloons hauled up from the deep`));
  ev.on('weather', ({ state }) => banners.shout(WEATHER_WORDS[state].title, WEATHER_WORDS[state].text));
  ev.on('windShift', () => banners.shout('WIND SHIFT', 'Trim your course to the new wind'));
  ev.on('bounty', ({ ship, reward }) => banners.shout('BOUNTY PAID!', `${ship.name} — the Brethren pay ${reward} doubloons`));
  ev.on('bountySighted', ({ ship }) => banners.shout('THE MARKED FRIGATE!', `${ship.name} — ${world.bounty.reward} doubloons on her`));
  ev.on('sinking', ({ ship }) => {
    if (ship !== world.player) banners.shout('SHE’S GOING DOWN!', ship.name);
  });
  ev.on('mastDown', ({ ship }) => {
    if (ship !== world.player) banners.shout('MAST AWAY!', `${ship.name}’s foremast goes by the board`);
  });

  return {
    banners,
    /** The compact HUD: slim cards for crew & cargo, goals, chart, wind and ship bars. */
    compact(on) {
      $('hud').classList.toggle('compact', on);
    },
    toggleCompact() {
      $('hud').classList.toggle('compact');
    },
    show(on) {
      $('hud').classList.toggle('hidden', !on);
    },
    /** In port only the goals and the crew & cargo panels stay up, beside the market sheet. */
    portMode(on) {
      $('hud').classList.toggle('in-port', on);
      if (on) $('hud').classList.remove('hidden');
    },
    /** `aim` is this frame's aim solution (for the arc's labels), or null. */
    draw(view, dt, aim = null) {
      const p = world.player;
      goals.draw(world);
      cargo.draw(world);
      if ($('hud').classList.contains('in-port')) return;
      arcLabels.draw(world, view, aim);
      damage.draw(view);
      bar.draw(world);
      rose.draw(world);
      labels.draw(world, view);
      banners.drawLog(world);
      chartClock -= dt;
      if (chartClock <= 0) {
        chartClock = 0.12;
        drawChart(chart, world, { cx: p.x, cz: p.z, radius: 1150, w: 232, h: 232, names: true });
      }
      const order = contextOrder(world);
      const promptText = order ? order.label : '';
      if ($('prompt').textContent !== promptText) $('prompt').textContent = promptText;
    },
    drawFullChart() {
      drawChart(fullChart, world, { cx: 0, cz: 0, radius: 2200, w: 640, h: 640, names: true, detail: true });
    },
  };
}
