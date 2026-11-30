// Runs a voyage: the screens (title, at sea, in port, chart, paused, help, the end), the input
// each one listens to, fixed-step simulation at sea, aiming and firing, and drawing every frame.
import { STEP } from '../core/config.js';
import { createInput } from '../core/input.js';
import { stepWorld } from './simulation.js';
import { giveOrder } from './playerOrders.js';
import { voyageOutcome } from './objectives.js';
import { aimSolution } from '../combat/aiming.js';
import { payWages } from '../economy/portServices.js';
import { driftMarket } from '../economy/market.js';
import { logLine } from './gameState.js';
import { createPortScreen } from '../ui/portScreen.js';
import { createScreens } from '../ui/screens.js';

const MAX_FRAME = 0.1;

export function runVoyage({ world, view, hud, sound, startAtSea }) {
  const canvas = view.stage.renderer.domElement;
  const input = createInput(canvas);
  let mode = startAtSea ? 'sea' : 'title';
  let preferredSide = 'starboard';
  let last = performance.now();
  let acc = 0;
  let endShown = false;
  let titleAngle = 0;
  const status = document.getElementById('status');

  const restart = () => {
    window.location.search = `?start=1&seed=${(world.seed * 7 + 13) % 100000}`;
  };
  const screens = createScreens({
    onResume: () => setMode('sea'),
    onRestart: restart,
  });
  const port = createPortScreen(document.getElementById('port'), world, () => {
    port.close();
    world.player.sail = 1;
    logLine(world, 'Cast off! Sail set', 'info');
    setMode('sea');
  });

  function setMode(m) {
    mode = m;
    screens.title(m === 'title');
    hud.show(m === 'sea' || m === 'paused' || m === 'help' || m === 'over' || m === 'chart' || m === 'port');
    hud.portMode(m === 'port');
    world.dockedAt = m === 'port' ? world.dockedAt : null;
    screens.chart(m === 'chart');
    if (m === 'sea' || m === 'title' || m === 'port' || m === 'chart') screens.hide();
    if (m === 'paused') screens.pause();
    if (m === 'help') screens.help();
    if (m === 'chart') hud.drawFullChart();
    status.textContent = `Mode: ${m}`;
  }
  setMode(mode);

  // A hidden tab pauses the voyage rather than letting a fight run on unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && mode === 'sea') setMode('paused');
  });

  const firstGesture = () => sound.start();
  window.addEventListener('keydown', firstGesture);
  window.addEventListener('mousedown', firstGesture);

  /** The nearest ship close enough to fight (hostile ones first), for the combat camera. */
  function combatFocus() {
    const p = world.player;
    let best = null;
    let bestD = 330;
    for (const s of world.ships) {
      if (s === p || !s.alive || s.sinking > 0) continue;
      // Fighting ships draw the eye from farther than peaceful ones.
      const d = Math.hypot(s.x - p.x, s.z - p.z) * (s.hostile || s.struck ? 1 : 1.4);
      if (d < bestD) {
        best = s;
        bestD = d;
      }
    }
    return best;
  }

  function aimPoint() {
    if (!input.mouse.moved) return null;
    return view.pickSea(input.mouse.nx, input.mouse.ny);
  }

  function handleActions() {
    const actions = input.takeActions();
    for (const a of actions) {
      // Tab folds the HUD down to slim cards (or opens it out) wherever the HUD is up.
      if (a === 'hud') {
        hud.toggleCompact();
        continue;
      }
      if (mode === 'title') {
        if (a === 'confirm' || a === 'click') setMode('sea');
        continue;
      }
      if (mode === 'over') {
        if (a === 'restart' || a === 'confirm') restart();
        continue;
      }
      if (mode === 'port') {
        if (a === 'pause' || a === 'confirm') port.close(), (world.player.sail = 1), setMode('sea');
        continue;
      }
      if (mode === 'chart') {
        if (a === 'chart' || a === 'pause' || a === 'confirm') setMode('sea');
        else if (a === 'help') setMode('help');
        continue;
      }
      if (mode === 'paused' || mode === 'help') {
        if (a === 'pause' || a === 'confirm' || (a === 'help' && mode === 'help')) setMode('sea');
        else if (a === 'help') setMode('help');
        continue;
      }
      // At sea.
      if (a === 'pause') setMode('paused');
      else if (a === 'help') setMode('help');
      else if (a === 'chart') setMode('chart');
      else if (a === 'camera') view.rig.tactical = !view.rig.tactical;
      else if (a === 'click') {
        const aim = aimPoint();
        const sol = aimSolution(world, world.player, aim, preferredSide);
        preferredSide = sol.side;
        giveOrder(world, sol.side === 'port' ? 'firePort' : 'fireStarboard', sol.point);
      } else if (a === 'firePort' || a === 'fireStarboard') {
        preferredSide = a === 'firePort' ? 'port' : 'starboard';
        const sol = aimSolution(world, world.player, aimPoint(), preferredSide);
        giveOrder(world, a, sol.side === preferredSide ? sol.point : undefined);
      } else {
        const out = giveOrder(world, a);
        if (out?.dock) {
          const paid = payWages(world.player);
          driftMarket(world.markets.get(out.dock.id), world.rng);
          logLine(world, `Paid the crew ${paid} doubloons in wages`, 'info');
          world.events.emit('docked', { isle: out.dock });
          world.dockedAt = out.dock;
          port.open(out.dock);
          setMode('port');
        }
      }
    }
  }

  function frame(nowMs) {
    requestAnimationFrame(frame);
    const dt = Math.min((nowMs - last) / 1000, MAX_FRAME);
    last = nowMs;
    handleActions();
    const cam = input.takeCamera();
    const running = mode === 'sea' || mode === 'title' || mode === 'over';
    if (mode === 'title') {
      // Behind the title the sea rolls on but the Magpie waits at her mooring.
      world.time += dt;
    } else if (running) {
      acc += dt;
      while (acc >= STEP) {
        const helm = mode === 'sea' ? input.helm() : 0;
        stepWorld(world, helm, STEP, { frozenAI: mode === 'title', noSpawn: mode === 'title' });
        acc -= STEP;
      }
    } else acc = 0;
    view.sync(world.time, running ? dt : 0);

    const p = world.player;
    if (mode === 'title') {
      titleAngle += dt * 0.06;
      const a = p.heading + 2.2 + Math.sin(titleAngle) * 0.5;
      view.rig.place(p.x + Math.sin(a) * 95, 26, p.z - Math.cos(a) * 95, p.x, 22, p.z);
    } else {
      view.rig.update(dt, p, cam, mode === 'sea' ? combatFocus() : null);
    }
    let sol = null;
    if (mode === 'sea') {
      sol = aimSolution(world, p, aimPoint(), preferredSide);
      view.arcs.update(world.time, sol.arcs, p.reload[sol.side] <= 0 ? sol.trajectories : null);
      const out = voyageOutcome(world);
      if (out.state !== 'play' && !endShown) {
        endShown = true;
        setMode('over');
        screens.end(world, out);
      }
    } else {
      view.arcs.update(world.time, {}, null);
    }
    if (mode !== 'title') hud.draw(view, dt, sol);
    view.render(world.time);
    sound.update();
  }
  requestAnimationFrame(frame);
}
