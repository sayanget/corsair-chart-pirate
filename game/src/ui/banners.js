// Big shouted banners across the top of the screen (BROADSIDE!, SAIL HO!, PRIZE TAKEN!) and the
// captain's log in the corner. Banners queue so two shouts never overlap.
export function createBanners(bannerEl, logEl) {
  let until = 0;
  let lastLog = '';
  return {
    shout(text, sub = '', now = performance.now(), hold = false) {
      if (!hold && now < until - 900) return;
      bannerEl.innerHTML = `${text}${sub ? `<small>${sub}</small>` : ''}`;
      bannerEl.className = '';
      if (hold) {
        bannerEl.className = 'hold';
        return;
      }
      void bannerEl.offsetWidth; // restart the animation
      bannerEl.className = 'show';
      until = now + 1800;
    },
    drawLog(world) {
      const html = world.log.slice(-5).map((l) => `<div class="${l.tone}">${l.text}</div>`).join('');
      if (html !== lastLog) {
        logEl.innerHTML = html;
        lastLog = html;
      }
    },
  };
}
