import { slice } from './slicer.js';

export const BEAD = 0.95;
export const LAYER = 0.62;
const PX = 9;
const FONT = '"Anybody"';

function layerCanvas(wMm, hMm) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(wMm * PX);
  c.height = Math.ceil(hMm * PX);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.scale(PX, PX);
  return g;
}

function setFont(g, size, narrow) {
  g.font = `800 ${size}px ${FONT}`;
  g.fontStretch = narrow ? 'normal' : 'expanded';
  g.letterSpacing = `${size * 0.05}px`;
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
}

// Chaveiro: base arredondada em volta do nome, argola à esquerda e letras em relevo.
export function keychain(text, { maxWidth = 74 } = {}) {
  // Nome longo usa a letra mais estreita, que fica mais alta e legível na mesma largura.
  const narrow = text.length > 7;
  const probe = layerCanvas(1, 1);
  setFont(probe, 15, narrow);
  const size = Math.min(15, (15 * maxWidth) / probe.measureText(text).width);
  setFont(probe, size, narrow);
  const m = probe.measureText(text);
  const tw = m.width, up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
  const rim = 2.6, ring = 4.6;
  const W = tw + rim * 2 + ring * 2 + 4, H = up + down + rim * 2 + 4;
  const tx = ring * 2 + rim + 1.2, ty = 2 + rim + up;

  const base = layerCanvas(W, H);
  setFont(base, size, narrow);
  base.lineWidth = rim * 2;
  base.strokeText(text, tx, ty);
  base.fillText(text, tx, ty);
  const midY = ty - Math.min(up, size * 0.72) / 2;
  base.fillRect(ring + 2, midY - 2.6, tw + ring + rim, 5.2);
  base.beginPath();
  base.arc(ring + 2, midY, ring, 0, Math.PI * 2);
  base.fill();
  base.globalCompositeOperation = 'destination-out';
  base.beginPath();
  base.arc(ring + 2, midY, ring - 2.3, 0, Math.PI * 2);
  base.fill();

  const letters = layerCanvas(W, H);
  setFont(letters, size, narrow);
  letters.fillText(text, tx, ty);

  const layers = [
    { mask: base, spacing: 1, tone: 0 },
    { mask: base, spacing: 3, tone: 0 },
    { mask: base, spacing: 3, tone: 0 },
    { mask: base, spacing: 0.95, tone: 0 },
    { mask: letters, spacing: 1, tone: 1 },
    { mask: letters, spacing: 1, tone: 1 },
    { mask: letters, spacing: 0.95, tone: 1 },
  ];
  return { segs: slice(layers, { pxPerMm: PX, bead: BEAD }), width: W, depth: H, layers: layers.length };
}
