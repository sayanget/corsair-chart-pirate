// Boot: read the URL (?seed=N fixes the archipelago and the dice; ?start=1 skips the title;
// ?shot=<name> stages a screenshot scene from the real game code instead of playing), build the
// voyage, the 3D view, the HUD and the sound, and hand them to the voyage controller.
import { createGame } from './game/gameState.js';
import { attachReputation } from './game/reputation.js';
import { createWorldView } from './render/worldView.js';
import { createHud } from './ui/hud.js';
import { createSoundBoard } from './audio/soundBoard.js';
import { runVoyage } from './game/voyageController.js';
import { stageShot } from './shots/stageShots.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 1 + Math.floor(Math.random() * 99999);
const shot = params.get('shot');

const world = createGame(seed);
attachReputation(world);
const view = createWorldView(document.getElementById('sea'), world);
const hud = createHud(world);

if (shot) {
  stageShot(shot, { world, view, hud });
} else {
  const sound = createSoundBoard();
  sound.attach(world);
  runVoyage({ world, view, hud, sound, startAtSea: params.get('start') === '1' });
}
window.__corsair = { world, view }; // read-only handle for automated play-tests
