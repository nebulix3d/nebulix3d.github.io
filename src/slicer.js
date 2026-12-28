// Fatiador mínimo: recebe máscaras 2D (canvas) por camada e devolve a trajetória
// do bico em milímetros, com contornos primeiro e preenchimento a 45° depois.

const INF = 1e12;

function edt1d(f, n, out, v, z) {
  let k = 0;
  v[0] = 0; z[0] = -INF; z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s;
    do {
      const r = v[k];
      s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r);
    } while (s <= z[k] && --k > -1);
    k++;
    v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    out[q] = (q - v[k]) ** 2 + f[v[k]];
  }
}

// Distância (em px) de cada pixel interno até a borda da peça.
function distanceField(inside, w, h) {
  const n = Math.max(w, h);
  const f = new Float64Array(n), d = new Float64Array(n), z = new Float64Array(n + 1);
  const v = new Int32Array(n);
  const g = new Float64Array(w * h);
  for (let i = 0; i < g.length; i++) g[i] = inside[i] ? 1e9 : 0;
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = g[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) g[y * w + x] = d[y];
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = g[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) out[y * w + x] = Math.sqrt(d[x]);
  }
  return out;
}

function labelIslands(inside, w, h) {
  const label = new Int32Array(w * h);
  const minX = [0];
  const stack = [];
  let n = 0;
  for (let i = 0; i < label.length; i++) {
    if (!inside[i] || label[i]) continue;
    label[i] = ++n;
    minX[n] = w;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop(), x = p % w;
      if (x < minX[n]) minX[n] = x;
      for (const q of [p - 1, p + 1, p - w, p + w]) {
        if (q >= 0 && q < label.length && inside[q] && !label[q]) { label[q] = n; stack.push(q); }
      }
    }
  }
  const order = [...Array(n).keys()].map((i) => i + 1).sort((a, b) => minX[a] - minX[b]);
  return { label, order };
}

function simplify(pts, tol) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a], dx = pts[b][0] - ax, dy = pts[b][1] - ay;
    const len = Math.hypot(dx, dy);
    let best = 0, at = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - ax, py = pts[i][1] - ay;
      const d = len < 1e-6 ? Math.hypot(px, py) : Math.abs(px * dy - py * dx) / len;
      if (d > best) { best = d; at = i; }
    }
    if (best > tol) { keep[at] = 1; stack.push([a, at], [at, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}

// Marching squares: cada aresta cortada é um nó com até duas ligações.
function contours(field, w, h, level, step) {
  const links = new Map(), pos = new Map();
  const at = (x, y) => field[y * w + x] - level;
  const cut = (x0, y0, x1, y1) => {
    const key = (y0 * w + x0) * 2 + (x1 > x0 ? 0 : 1);
    if (!pos.has(key)) {
      const a = at(x0, y0), b = at(x1, y1), t = a / (a - b);
      pos.set(key, [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
      links.set(key, []);
    }
    return key;
  };
  const join = (a, b) => { links.get(a).push(b); links.get(b).push(a); };
  for (let y = 0; y + step < h; y += step) {
    for (let x = 0; x + step < w; x += step) {
      const X = x + step, Y = y + step;
      const a = at(x, y) > 0, b = at(X, y) > 0, c = at(X, Y) > 0, d = at(x, Y) > 0;
      const e = [];
      if (a !== b) e.push(cut(x, y, X, y));
      if (b !== c) e.push(cut(X, y, X, Y));
      if (d !== c) e.push(cut(x, Y, X, Y));
      if (a !== d) e.push(cut(x, y, x, Y));
      if (e.length === 2) join(e[0], e[1]);
      else if (e.length === 4) {
        if (a) { join(e[0], e[1]); join(e[2], e[3]); } else { join(e[0], e[3]); join(e[1], e[2]); }
      }
    }
  }
  const seen = new Set(), loops = [];
  for (const start of links.keys()) {
    if (seen.has(start)) continue;
    const loop = [];
    let k = start;
    while (k !== undefined && !seen.has(k)) {
      seen.add(k);
      loop.push(pos.get(k));
      k = links.get(k).find((q) => !seen.has(q));
    }
    if (loop.length > 5) { loop.push(loop[0]); loops.push(loop); }
  }
  return loops;
}

/**
 * layers: [{ mask: CanvasRenderingContext2D, spacing: multiplicador do preenchimento, tone }]
 * Devolve segmentos { x0, z0, x1, z1, layer, tone } na ordem em que o bico passa.
 */
export function slice(layers, { pxPerMm, bead }) {
  const cache = new Map();
  const segs = [];
  layers.forEach((L, li) => {
    const { width: w, height: h } = L.mask.canvas;
    if (!cache.has(L.mask)) {
      const rgba = L.mask.getImageData(0, 0, w, h).data;
      const inside = new Uint8Array(w * h);
      for (let i = 0; i < inside.length; i++) inside[i] = rgba[i * 4 + 3] > 127 ? 1 : 0;
      cache.set(L.mask, { dist: distanceField(inside, w, h), ...labelIslands(inside, w, h) });
    }
    const { dist, label, order } = cache.get(L.mask);
    const b = bead * pxPerMm;
    const mm = (p) => [(p[0] - w / 2) / pxPerMm, (p[1] - h / 2) / pxPerMm];
    const islands = new Map(order.map((id) => [id, []]));

    const trace = (level, accept) => {
      for (const loop of contours(dist, w, h, level, 2)) {
        const [x, y] = loop[0];
        let id = 0;
        for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) id ||= label[(Math.floor(y) + oy) * w + Math.floor(x) + ox];
        if (accept(id)) islands.get(id)?.push(simplify(loop, 0.05 * pxPerMm).map(mm));
      }
    };
    trace(b * 0.5, () => true);
    // Acentos e pingos mais finos que o bico ainda recebem uma passada.
    const missed = new Set(order.filter((id) => !islands.get(id).length));
    for (const f of [0.35, 0.2]) {
      if (!missed.size) break;
      trace(b * f, (id) => missed.has(id));
      for (const id of [...missed]) if (islands.get(id).length) missed.delete(id);
    }
    trace(b * 1.45, () => true);

    const dir = li % 2 ? 1 : -1, gap = b * L.spacing * Math.SQRT2, fills = new Map();
    let flip = false;
    for (let c = -h; c < w + h; c += gap, flip = !flip) {
      const runs = [];
      let run = null;
      for (let y = 0; y < h; y++) {
        const x = Math.round(dir > 0 ? c - y : c - h + y);
        const ok = x >= 0 && x < w && dist[y * w + x] > b * 1.9;
        if (ok) { run ? (run.b = [x, y]) : (run = { a: [x, y], b: [x, y], id: label[y * w + x] }); }
        if ((!ok || y === h - 1) && run) { if (run.b[1] - run.a[1] > b * 0.3) runs.push(run); run = null; }
      }
      if (flip) runs.reverse();
      for (const r of runs) {
        if (!fills.has(r.id)) fills.set(r.id, []);
        fills.get(r.id).push(flip ? [mm(r.b), mm(r.a)] : [mm(r.a), mm(r.b)]);
      }
    }
    for (const id of order) {
      for (const path of [...islands.get(id), ...(fills.get(id) ?? [])]) {
        for (let i = 1; i < path.length; i++) {
          segs.push({ x0: path[i - 1][0], z0: path[i - 1][1], x1: path[i][0], z1: path[i][1], layer: li, tone: L.tone });
        }
      }
    }
  });
  return segs;
}
