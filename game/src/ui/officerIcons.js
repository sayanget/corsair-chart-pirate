// Small inked badges for the officers: a cannon for the master gunner, a bosun's call (whistle)
// for the bosun and a star-and-sextant mark for the navigator. Inline SVG, no image files.
const S = (body) => `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${body}</svg>`;

export const OFFICER_ICONS = {
  gun: S('<circle cx="12" cy="12" r="11" fill="#7a2a18"/><rect x="5" y="9" width="13" height="5" rx="2" fill="#f3e2b8"/><rect x="17" y="8.5" width="2.5" height="6" fill="#f3e2b8"/><circle cx="8.5" cy="16" r="2.6" fill="#f3e2b8"/><circle cx="8.5" cy="16" r="1" fill="#7a2a18"/>'),
  knot: S('<circle cx="12" cy="12" r="11" fill="#2c5f86"/><path d="M5 9 h9 a3.5 3.5 0 1 1 0 7 h-3" fill="none" stroke="#f3e2b8" stroke-width="2.4" stroke-linecap="round"/><circle cx="7" cy="9" r="2.6" fill="#f3e2b8"/>'),
  star: S('<circle cx="12" cy="12" r="11" fill="#2f6b3a"/><path d="M12 3.5 L14 10 L20.5 12 L14 14 L12 20.5 L10 14 L3.5 12 L10 10 Z" fill="#f3e2b8"/><circle cx="12" cy="12" r="1.6" fill="#2f6b3a"/>'),
};
