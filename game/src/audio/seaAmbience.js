// The sea's constant voice: a slow surge of waves (low-passed noise breathing on a long LFO) and
// the wind in the rigging (band-passed noise whose loudness and pitch follow the wind's strength
// and how much canvas is set).

export function createSeaAmbience(engine) {
  let waveGain = null;
  let windGain = null;
  let windFilter = null;
  engine.onStart.push(() => {
    const ctx = engine.ctx;
    const waves = engine.noiseSource(true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 520;
    waveGain = ctx.createGain();
    waveGain.gain.value = 0.25;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.11;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 0.17;
    lfo.connect(lfoAmt).connect(waveGain.gain);
    waves.connect(lp).connect(waveGain).connect(engine.buses.amb);
    waves.start();
    lfo.start();

    const wind = engine.noiseSource(true);
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.value = 6;
    windFilter.frequency.value = 700;
    windGain = ctx.createGain();
    windGain.gain.value = 0.05;
    wind.connect(windFilter).connect(windGain).connect(engine.buses.amb);
    wind.start(0, 0.7);
  });
  return {
    update(world) {
      if (!windGain) return;
      const t = engine.ctx.currentTime;
      const w = world.wind.speed + world.wind.gust;
      windGain.gain.setTargetAtTime(0.02 + w * 0.004 * (0.5 + world.player.sailSet * 0.25), t, 0.3);
      windFilter.frequency.setTargetAtTime(380 + w * 32, t, 0.5);
    },
  };
}
