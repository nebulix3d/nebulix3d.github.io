import * as THREE from 'three';

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Z = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// Cada segmento da trajetória vira um cordão de filamento (instância de cilindro achatado).
export class Beads {
  constructor(segs, { bead, layerHeight, colors }) {
    const geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1).rotateZ(Math.PI / 2);
    this.segs = segs;
    this.bead = bead;
    this.lh = layerHeight;
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.48 }), segs.length);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    segs.forEach((_, i) => this.place(i, 1));
    this.paint(colors);
    this.done = segs.length;
  }

  place(i, t) {
    const s = this.segs[i];
    const dx = (s.x1 - s.x0) * t, dz = (s.z1 - s.z0) * t;
    P.set(s.x0 + dx / 2, (s.layer + 0.5) * this.lh, s.z0 + dz / 2);
    Q.setFromAxisAngle(UP, -Math.atan2(dz, dx));
    Z.set(Math.hypot(dx, dz) + this.bead * 0.35, this.lh * 1.18, this.bead * 1.08);
    this.mesh.setMatrixAt(i, M.compose(P, Q, Z));
  }

  paint(colors) {
    const c = colors.map((x) => new THREE.Color(x));
    this.segs.forEach((s, i) => this.mesh.setColorAt(i, c[s.tone]));
    this.mesh.instanceColor.needsUpdate = true;
  }

  // Mostra tudo até o segmento i, com o segmento i preenchido até t.
  show(i, t) {
    for (let k = Math.min(this.done, i); k < i; k++) this.place(k, 1);
    if (i < this.segs.length) this.place(i, Math.max(t, 0.02));
    this.mesh.count = Math.min(i + 1, this.segs.length);
    this.mesh.instanceMatrix.needsUpdate = true;
    this.done = i;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}
