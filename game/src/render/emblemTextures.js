// Canvas-painted sail cloth and flags, one look per flag so a ship is known by its canvas: cream
// sailcloth with the crimson Magpie roundel, patched ochre Ledger canvas with its coin-and-scales,
// steel-white Varn sails with a navy band and gold anchor-cross, and ragged black Raven sails.
import * as THREE from '../../vendor/three.module.min.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function texture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Vertical cloth seams and a darker edge, the base of every sail. */
function cloth(g, w, h, base, seam) {
  g.fillStyle = base;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = seam;
  g.lineWidth = 2;
  for (let x = w / 8; x < w; x += w / 8) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, h);
    g.stroke();
  }
  g.lineWidth = 8;
  g.strokeRect(0, 0, w, h);
}

function magpie(g, cx, cy, r) {
  g.fillStyle = '#a3221b';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#3a120e';
  g.lineWidth = r * 0.08;
  g.stroke();
  // The bird: long wedge tail, round body, head and beak, white wing patch.
  g.fillStyle = '#17110f';
  g.beginPath();
  g.moveTo(cx - r * 0.75, cy + r * 0.45);
  g.lineTo(cx - r * 0.1, cy + r * 0.05);
  g.lineTo(cx - r * 0.05, cy + r * 0.25);
  g.closePath();
  g.fill();
  g.beginPath();
  g.ellipse(cx + r * 0.05, cy, r * 0.36, r * 0.24, -0.35, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(cx + r * 0.38, cy - r * 0.24, r * 0.15, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(cx + r * 0.5, cy - r * 0.28);
  g.lineTo(cx + r * 0.72, cy - r * 0.2);
  g.lineTo(cx + r * 0.5, cy - r * 0.17);
  g.fill();
  g.fillStyle = '#f4ead4';
  g.beginPath();
  g.ellipse(cx + r * 0.02, cy + r * 0.04, r * 0.2, r * 0.1, -0.35, 0, Math.PI * 2);
  g.fill();
  // A gold key in its claws.
  g.strokeStyle = '#e7b947';
  g.lineWidth = r * 0.07;
  g.beginPath();
  g.moveTo(cx - r * 0.25, cy + r * 0.45);
  g.lineTo(cx + r * 0.3, cy + r * 0.45);
  g.stroke();
  g.beginPath();
  g.arc(cx - r * 0.33, cy + r * 0.45, r * 0.09, 0, Math.PI * 2);
  g.stroke();
}

function anchorCross(g, cx, cy, r, color) {
  g.strokeStyle = color;
  g.lineWidth = r * 0.16;
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.lineTo(cx, cy + r);
  g.moveTo(cx - r * 0.6, cy - r * 0.35);
  g.lineTo(cx + r * 0.6, cy - r * 0.35);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy + r * 0.2, r * 0.75, 0.2, Math.PI - 0.2);
  g.stroke();
  g.beginPath();
  g.arc(cx, cy - r * 1.05, r * 0.2, 0, Math.PI * 2);
  g.stroke();
}

function scales(g, cx, cy, r) {
  g.fillStyle = '#7a4e1e';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#f6d27a';
  g.lineWidth = r * 0.09;
  g.beginPath();
  g.moveTo(cx, cy - r * 0.6);
  g.lineTo(cx, cy + r * 0.55);
  g.moveTo(cx - r * 0.55, cy - r * 0.35);
  g.lineTo(cx + r * 0.55, cy - r * 0.35);
  g.moveTo(cx - r * 0.35, cy + r * 0.55);
  g.lineTo(cx + r * 0.35, cy + r * 0.55);
  g.stroke();
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(cx + s * r * 0.55, cy - r * 0.05, r * 0.22, 0, Math.PI);
    g.stroke();
  }
}

function raven(g, cx, cy, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(cx, cy + r * 0.15);
  g.quadraticCurveTo(cx - r * 0.5, cy - r * 0.7, cx - r * 1.1, cy - r * 0.35);
  g.quadraticCurveTo(cx - r * 0.6, cy - r * 0.25, cx - r * 0.45, cy + r * 0.2);
  g.lineTo(cx - r * 0.12, cy + r * 0.55);
  g.lineTo(cx, cy + r * 0.85);
  g.lineTo(cx + r * 0.12, cy + r * 0.55);
  g.lineTo(cx + r * 0.45, cy + r * 0.2);
  g.quadraticCurveTo(cx + r * 0.6, cy - r * 0.25, cx + r * 1.1, cy - r * 0.35);
  g.quadraticCurveTo(cx + r * 0.5, cy - r * 0.7, cx, cy + r * 0.15);
  g.fill();
  g.beginPath();
  g.arc(cx, cy - r * 0.05, r * 0.16, 0, Math.PI * 2);
  g.fill();
}

const SAIL_LOOKS = {
  player: { base: '#f3e7cc', seam: '#cdbb98' },
  merchant: { base: '#d9a441', seam: '#9c7228' },
  navy: { base: '#e6edf4', seam: '#a9b7c8' },
  pirate: { base: '#1f1d22', seam: '#3c3740' },
};

/** Sail cloth for a flag; `mark` puts the flag's emblem on this sail. */
export function sailTexture(faction, mark = false, seed = 0) {
  const [c, g] = canvas(256, 256);
  const look = SAIL_LOOKS[faction];
  cloth(g, 256, 256, look.base, look.seam);
  if (faction === 'merchant') {
    // Patches of darker and lighter canvas, the mark of a working ship.
    const patches = [[40, 50, 50, 40, '#b88531'], [160, 150, 60, 46, '#e7bd62'], [30, 170, 44, 50, '#c49235']];
    for (const [x, y, w, h, col] of patches) {
      g.fillStyle = col;
      g.fillRect((x + seed * 37) % 200, y, w, h);
    }
    if (mark) scales(g, 128, 120, 56);
  } else if (faction === 'navy') {
    g.fillStyle = '#2c4f8a';
    g.fillRect(0, 186, 256, 34);
    if (mark) anchorCross(g, 128, 110, 52, '#d6a93a');
  } else if (faction === 'pirate') {
    g.fillStyle = '#8f1b1b';
    g.fillRect(0, 238, 256, 18);
    if (mark) raven(g, 128, 120, 80, '#c62a22');
  } else if (mark) {
    magpie(g, 128, 124, 78);
  }
  return texture(c);
}

/** The masthead flag. */
export function flagTexture(faction) {
  const [c, g] = canvas(128, 80);
  const looks = {
    player: () => {
      g.fillStyle = '#a3221b';
      g.fillRect(0, 0, 128, 80);
      magpie(g, 50, 40, 30);
    },
    merchant: () => {
      g.fillStyle = '#2f6b4a';
      g.fillRect(0, 0, 128, 80);
      g.fillStyle = '#e8c15a';
      g.fillRect(0, 30, 128, 20);
    },
    navy: () => {
      g.fillStyle = '#21407a';
      g.fillRect(0, 0, 128, 80);
      anchorCross(g, 50, 44, 22, '#e3b84a');
    },
    pirate: () => {
      g.fillStyle = '#111014';
      g.fillRect(0, 0, 128, 80);
      raven(g, 56, 38, 32, '#d8302a');
    },
  };
  looks[faction]();
  return texture(c);
}
