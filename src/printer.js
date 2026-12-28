import * as THREE from 'three';
import { Beads } from './beads.js';
import { keychain, BEAD, LAYER } from './keychain.js';

const PRINT_SECONDS = 12;
const TRAVEL_SPEEDUP = 3.5;
const SETTLE_SECONDS = 4;
const HEAD_LIFT = 12;

const lerp = THREE.MathUtils.lerp;
const ease = (t) => 1 - (1 - t) ** 4;

function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

function buildBed(scene) {
  const plate = box(132, 3, 96, new THREE.MeshStandardMaterial({ color: '#150d2c', roughness: 0.85 }), 0, -1.5, 0);
  scene.add(plate);
  const pts = [];
  for (let x = -60; x <= 60; x += 10) pts.push(x, 0.03, -42, x, 0.03, 42);
  for (let z = -40; z <= 40; z += 10) pts.push(-62, 0.03, z, 62, 0.03, z);
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#3f3170' })));
}

function buildGantry(scene) {
  const dark = new THREE.MeshStandardMaterial({ color: '#1a1233', roughness: 0.6 });
  const shell = new THREE.MeshStandardMaterial({ color: '#dcd9ea', roughness: 0.45 });
  const brass = new THREE.MeshStandardMaterial({ color: '#d9a441', roughness: 0.35, metalness: 0.3 });
  const steel = new THREE.MeshStandardMaterial({ color: '#a7a2c4', roughness: 0.3, metalness: 0.25 });

  // Trilho que acompanha o bico em Z e no eixo da profundidade.
  const beam = new THREE.Group();
  for (const y of [22, 29]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 128, 16).rotateZ(Math.PI / 2), steel);
    rod.position.set(0, y, -7);
    rod.castShadow = true;
    beam.add(rod);
  }
  beam.add(box(7, 15, 9, dark, -64, 25.5, -7), box(7, 15, 9, dark, 64, 25.5, -7));

  const head = new THREE.Group();
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 0.5, 3.2, 20), brass);
  nozzle.position.y = 1.6;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 1.6, 6), brass);
  collar.position.y = 4;
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.8, 32).rotateX(Math.PI / 2), dark);
  fan.position.set(0, 22, 5.7);
  const blades = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, 3.4, 0.4), steel);
    b.position.y = 2.7;
    const arm = new THREE.Group();
    arm.rotation.z = (i / 7) * Math.PI * 2;
    arm.add(b);
    blades.add(arm);
  }
  blades.position.set(0, 22, 6.3);
  head.add(nozzle, collar, fan, blades, box(9, 6, 7, dark, 0, 7.6, 0), box(16, 22, 11, shell, 0, 21.4, 0), box(8, 3, 6, dark, 0, 33.8, 0));
  [nozzle, collar].forEach((m) => { m.castShadow = true; });
  scene.add(beam, head);

  const tubeMat = new THREE.MeshStandardMaterial({ roughness: 0.4 });
  const tube = new THREE.Mesh(new THREE.BufferGeometry(), tubeMat);
  tube.frustumCulled = false;
  scene.add(tube);

  const anchor = new THREE.Vector3(26, 125, -60);
  return {
    head, tubeMat,
    move(x, y, z) {
      head.position.set(x, y, z);
      beam.position.set(0, y, z);
      const a = new THREE.Vector3(x, y + 35, z);
      const curve = new THREE.CatmullRomCurve3([a, new THREE.Vector3(x + 2, y + 52, z - 3), new THREE.Vector3(lerp(x, anchor.x, 0.55), y + 76, lerp(z, anchor.z, 0.5)), anchor]);
      tube.geometry.dispose();
      tube.geometry = new THREE.TubeGeometry(curve, 28, 0.85, 8);
    },
    spin(a) { blades.rotation.z = a; },
  };
}

export function createPrinter(stage, { text, colors, onProgress, onLost, reduced }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  stage.append(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(26, 1, 10, 900);
  scene.add(new THREE.HemisphereLight('#ffffff', '#5a35c8', 1.7));
  const key = new THREE.DirectionalLight('#ffffff', 2.25);
  key.position.set(-60, 120, 70);
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -85, right: 85, top: 75, bottom: -75, near: 20, far: 300 });
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.25;
  key.shadow.radius = 3;
  scene.add(key);
  buildBed(scene);
  const gantry = buildGantry(scene);

  let piece, beads, ends, total, elapsed, finishedAt, at, layerShown;
  // O CSS decide o arranjo: palco absoluto = impressora ao lado do texto.
  let wide = false;
  let drag = 0, dragTarget = 0, clock = 0, playing = !reduced, visible = true, raf = 0, last = 0;

  function load(name, startAt = 0) {
    if (beads) { scene.remove(beads.mesh); beads.dispose(); }
    piece = keychain(name);
    beads = new Beads(piece.segs, { bead: BEAD, layerHeight: LAYER, colors });
    scene.add(beads.mesh);
    const { segs } = piece;
    ends = new Float32Array(segs.length * 2);
    let t = 0;
    segs.forEach((s, i) => {
      const p = segs[i - 1];
      t += p ? Math.hypot(s.x0 - p.x1, s.z0 - p.z1) / TRAVEL_SPEEDUP : 0;
      ends[i * 2] = t;
      t += Math.hypot(s.x1 - s.x0, s.z1 - s.z0);
      ends[i * 2 + 1] = t;
    });
    total = t;
    at = 0;
    layerShown = -1;
    finishedAt = null;
    elapsed = (reduced ? 1 : startAt) * PRINT_SECONDS;
    update(0);
  }

  function update(dt) {
    const { segs } = piece;
    elapsed += dt;
    const d = (elapsed / PRINT_SECONDS) * total;
    if (d >= total) {
      if (finishedAt === null) {
        finishedAt = elapsed;
        beads.show(segs.length, 1);
        onProgress({ layer: piece.layers, layers: piece.layers, done: true });
      }
      const s = segs[segs.length - 1];
      const k = reduced ? 1 : ease(Math.min(1, (elapsed - finishedAt) / 1.6));
      gantry.move(lerp(s.x1, 50, k), piece.layers * LAYER + k * HEAD_LIFT, lerp(s.z1, -34, k));
      return;
    }
    while (at < segs.length - 1 && ends[at * 2 + 1] < d) at++;
    const s = segs[at], start = ends[at * 2], y = (s.layer + 1) * LAYER + 0.05;
    if (d < start) {
      const p = segs[at - 1], from = ends[at * 2 - 1];
      const t = (d - from) / (start - from || 1);
      beads.show(at, 0);
      gantry.move(lerp(p.x1, s.x0, t), y + 0.4, lerp(p.z1, s.z0, t));
    } else {
      const t = (d - start) / (ends[at * 2 + 1] - start || 1);
      beads.show(at, t);
      gantry.move(lerp(s.x0, s.x1, t), y, lerp(s.z0, s.z1, t));
    }
    gantry.tubeMat.color.set(colors[s.tone]);
    if (s.layer !== layerShown) {
      layerShown = s.layer;
      onProgress({ layer: s.layer + 1, layers: piece.layers, done: false });
    }
  }

  function draw() {
    drag += (dragTarget - drag) * 0.12;
    const az = 0.36 + drag + (reduced ? 0 : Math.sin(clock * 0.22) * 0.16);
    const dist = wide ? 285 * Math.max(1, 1.55 / camera.aspect) : Math.max(215, 250 - stage.clientWidth * 0.05);
    camera.position.set(Math.sin(az) * dist * 0.8, dist * 0.6, Math.cos(az) * dist * 0.8);
    camera.lookAt(0, wide ? 10 : 9, 0);
    renderer.render(scene, camera);
  }

  function frame(now) {
    raf = 0;
    // O carimbo do quadro pode ser anterior ao performance.now() gravado em last.
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000 || 0));
    last = now;
    if (playing) {
      // Depois de pronta, a câmera desacelera até parar e a cena deixa de gastar bateria.
      const rest = finishedAt === null ? 1 : Math.max(0, 1 - (elapsed - finishedAt) / SETTLE_SECONDS);
      clock += dt * rest;
      update(dt);
      if (finishedAt === null) gantry.spin(clock * 16);
    }
    draw();
    wake();
  }
  const settled = () => finishedAt !== null && elapsed - finishedAt > SETTLE_SECONDS;
  // Só há quadros enquanto algo se move e o palco está na tela.
  function wake() {
    if (!raf && visible && !document.hidden && ((playing && !settled()) || Math.abs(dragTarget - drag) > 0.001)) raf = requestAnimationFrame(frame);
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Em telas largas a mesa vai para a direita e o texto ocupa a esquerda.
    wide = getComputedStyle(stage).position === 'absolute';
    if (wide) camera.setViewOffset(w, h, -w * 0.2, -h * 0.05, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(stage);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = performance.now(); wake(); }).observe(stage);
  document.addEventListener('visibilitychange', () => { last = performance.now(); wake(); });

  let px = null;
  const canvas = renderer.domElement;
  canvas.addEventListener('webglcontextlost', () => {
    visible = false;
    cancelAnimationFrame(raf);
    canvas.remove();
    onLost();
  });
  canvas.addEventListener('pointerdown', (e) => { px = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (px === null) return;
    dragTarget = THREE.MathUtils.clamp(dragTarget - (e.clientX - px) * 0.006, -1.3, 0.9);
    px = e.clientX;
    wake();
  });
  for (const ev of ['pointerup', 'pointercancel']) canvas.addEventListener(ev, () => { px = null; });

  load(text, 0.3);
  resize();
  wake();

  return {
    print(name) { load(name); draw(); last = performance.now(); wake(); },
    paint(c) {
      colors = c;
      beads.paint(c);
      gantry.tubeMat.color.set(c[finishedAt === null ? piece.segs[at].tone : 1]);
      draw();
    },
    setPlaying(p) { playing = p; last = performance.now(); wake(); },
  };
}
