// The heads-up display, put together: captain's plate, crew & cargo, the corner chart, the wind
// rose, the ship bar, the floating ship labels, the context prompt, banners and the log. It also
// turns the simulation's events into shouted banners.
import { GOAL_GOLD } from '../core/config.js';
import { chartedShare } from '../world/fogOfWar.js';
import { createCrewCargoPanel } from './crewCargoPanel.js';
import { createShipStatusBar } from './shipStatusBar.js';
import { createWindRose } from './windRose.js';
import { createShipLabels } from './shipLabels.js';
import { createBanners } from './banners.js';
import { drawChart } from './chartRenderer.js';
import { contextOrder } from '../game/playerOrders.js';

const $ = (id) => document.getElementById(id);

export function createHud(world) {
  const cargo = createCrewCargoPanel($('crewCargo'));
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
  ev.on('windShift', () => banners.shout('WIND SHIFT', 'Trim your course to the new wind'));
  ev.on('sinking', ({ ship }) => {
    if (ship !== world.player) banners.shout('SHE’S GOING DOWN!', ship.name);
  });

  return {
    banners,
    show(on) {
      $('hud').classList.toggle('hidden', !on);
    },
    draw(view, dt) {
      const p = world.player;
      $('capGold').textContent = Math.floor(p.gold).toLocaleString('en-US');
      $('capGoal').textContent = GOAL_GOLD.toLocaleString('en-US');
      $('capGoalBar').style.width = `${Math.min(100, (p.gold / GOAL_GOLD) * 100).toFixed(1)}%`;
      $('capInfamy').textContent = '☠'.repeat(world.infamy) + '·'.repeat(5 - world.infamy);
      $('capCharted').textContent = `· ${Math.round(chartedShare(world.fog) * 100)}% charted`;
      cargo.draw(world);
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
      drawChart(fullChart, world, { cx: 0, cz: 0, radius: 2200, w: 680, h: 680, names: true, detail: true });
    },
  };
}
