// The full-screen moments: the title card, the pause and help sheets, and the end of the voyage
// (the Lantern Charter won, or the Magpie lost) with the tally and a way back to sea.
import { GOAL_GOLD } from '../core/config.js';
import { chartedShare } from '../world/fogOfWar.js';

const $ = (id) => document.getElementById(id);

const HELP = `<div class="panel dialog"><h2>Captain's Notes</h2>
  <div class="stats">
    <span><kbd>A</kbd><kbd>D</kbd> Helm to port / starboard</span><span><kbd>W</kbd><kbd>S</kbd> Set more / less sail</span>
    <span><kbd>Q</kbd> Fire the port battery</span><span><kbd>E</kbd> Fire the starboard battery</span>
    <span><kbd>Mouse</kbd> Aim on the water</span><span><kbd>Click</kbd> Fire the side you aim at</span>
    <span><kbd>1</kbd> Round shot: smashes hulls</span><span><kbd>2</kbd> Chain shot: shreds canvas</span>
    <span><kbd>3</kbd> Grapeshot: clears decks</span><span><kbd>F</kbd> Dock, board a struck ship, dive</span>
    <span><kbd>M</kbd> Captain's chart</span><span><kbd>C</kbd> High tactical camera</span><span><kbd>Tab</kbd> Compact / full HUD</span>
  </div>
  <p>The wind decides everything: inside the red NO-GO wedge she stops, she flies on a beam or broad reach. The Wind &amp; Point of Sail card draws her speed polar; the needle shows the share of the wind's drive she gets now.
  Cargo and guns weigh her down; hands load the guns faster and win boardings. Sign on a master gunner, bosun and navigator in port taverns for their perks.
  Beat a ship until she strikes her colours, then board her (F shows the odds). The Brethren pay 1,500 for the VNS Resolute; every new island earns a cartographer's fee, and an X far to the north marks the Drowned Hoard.</p>
  <button data-act="close">Back to sea</button></div>`;

export function createScreens(handlers) {
  const overlay = $('overlay');
  overlay.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.act === 'close') handlers.onResume();
    if (b.dataset.act === 'restart') handlers.onRestart();
  });
  const show = (html) => {
    overlay.innerHTML = html;
    overlay.classList.remove('hidden');
  };
  return {
    title(on) {
      $('title').classList.toggle('hidden', !on);
    },
    pause() {
      show(`<div class="panel dialog"><h2>Becalmed</h2><p>The game is paused. Press <kbd>P</kbd> or <kbd>Esc</kbd> to return to the helm, <kbd>H</kbd> for help.</p><button data-act="close">Resume</button></div>`);
    },
    help() {
      show(HELP);
    },
    end(world, outcome) {
      const p = world.player;
      const won = outcome.state === 'won';
      show(`<div class="panel dialog"><h2>${won ? 'The Shoals Are Yours' : 'Lost at Sea'}</h2>
        <p>${outcome.reason}</p>
        <div class="stats">
          <span>Doubloons</span><b>${Math.floor(p.gold).toLocaleString('en-US')} / ${GOAL_GOLD.toLocaleString('en-US')}</b>
          <span>Ships sunk</span><b>${world.stats.sunk}</b>
          <span>Prizes boarded</span><b>${world.stats.prizes}</b>
          <span>Islands charted</span><b>${world.stats.charted} of ${world.isles.length}</b>
          <span>Sea charted</span><b>${Math.round(chartedShare(world.fog) * 100)}%</b>
          <span>Days at sea</span><b>${Math.max(1, Math.round(world.time / 120))}</b>
        </div>
        <button data-act="restart">${won ? 'Sail Again' : 'New Voyage'} (R)</button></div>`);
    },
    hide() {
      overlay.classList.add('hidden');
    },
    chart(on) {
      $('fullChart').classList.toggle('hidden', !on);
    },
  };
}
