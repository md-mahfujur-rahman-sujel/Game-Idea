// The town, drawn with Three.js. Each building is one merged, vertex-coloured mesh, so a whole
// town stays at a few dozen draw calls. The scene only reads the state; it never changes it.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BIOMES, CREW, ROWS, SUPPORT } from './data.js';
import { rowInfo, milestonesAt, lotOpen, nextRow, townTarget } from './sim.js';

export const ROW_GAP = 9;
const X = { farm: -9.6, kitchen: 0, shop: 8.2, road: 14.2, lot: -4.6 };
const STAGE_X = [X.farm, X.kitchen, X.shop];
export const rowZ = i => -i * ROW_GAP;

// ---------------------------------------------------------------- geometry kit

const flat = g => { const out = g.index ? g.toNonIndexed() : g; out.deleteAttribute('uv'); return out; };
const BOX = flat(new RoundedBoxGeometry(1, 1, 1, 1, 0.07));
const BALL = flat(new THREE.IcosahedronGeometry(0.5, 2));
const LOW = flat(new THREE.IcosahedronGeometry(0.5, 1));
const CYL = flat(new THREE.CylinderGeometry(0.5, 0.5, 1, 14));
const CONE = flat(new THREE.ConeGeometry(0.5, 1, 14));
const PRISM = (() => {
  const shape = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false });
  g.translate(0, 0, -0.5);
  return flat(g);
})();
const MATERIAL = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });

class Kit {
  constructor() { this.parts = []; }
  add(base, x, y, z, sx, sy, sz, color, rot = null) {
    const g = base.clone();
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(rot ? new THREE.Euler(...rot) : new THREE.Euler()),
      new THREE.Vector3(sx, sy, sz),
    );
    g.applyMatrix4(m);
    const c = new THREE.Color(color);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(g);
    return this;
  }
  box(...a) { return this.add(BOX, ...a); }
  ball(x, y, z, r, color, sy = 1) { return this.add(BALL, x, y, z, r * 2, r * 2 * sy, r * 2, color); }
  low(x, y, z, r, color) { return this.add(LOW, x, y, z, r * 2, r * 2, r * 2, color); }
  cyl(x, y, z, r, h, color, rot) { return this.add(CYL, x, y, z, r * 2, h, r * 2, color, rot); }
  cone(x, y, z, r, h, color, rot) { return this.add(CONE, x, y, z, r * 2, h, r * 2, color, rot); }
  prism(...a) { return this.add(PRISM, ...a); }
  geometry() {
    const g = mergeGeometries(this.parts, false);
    this.parts.forEach(p => p.dispose());
    return g;
  }
  mesh(shadow = true) {
    const m = new THREE.Mesh(this.geometry(), MATERIAL);
    m.castShadow = shadow;
    m.receiveShadow = true;
    return m;
  }
}

const shade = (color, k) => new THREE.Color(color).multiplyScalar(k).getHex();
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
const CREAM = 0xfff3dc;
const WOOD = 0xb98556;
const WOOD_DARK = 0x7f5636;
const GLASS = 0xbfe4ea;

// A tiny fixed-seed generator keeps scenery identical between visits.
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
}

// ---------------------------------------------------------------- models

function addItem(k, look, x, y, z, s, color, dark) {
  if (look === 'cup') { k.cyl(x, y + 0.3 * s, z, 0.3 * s, 0.55 * s, CREAM); k.ball(x, y + 0.62 * s, z, 0.29 * s, color); k.ball(x + 0.1 * s, y + 0.86 * s, z, 0.09 * s, dark); }
  else if (look === 'jar') { k.cyl(x, y + 0.36 * s, z, 0.28 * s, 0.66 * s, color); k.cyl(x, y + 0.74 * s, z, 0.24 * s, 0.14 * s, dark); }
  else if (look === 'cone') { k.cone(x, y + 0.28 * s, z, 0.22 * s, 0.56 * s, 0xd9a35c, [Math.PI, 0, 0]); k.ball(x, y + 0.66 * s, z, 0.3 * s, color); k.ball(x, y + 0.98 * s, z, 0.1 * s, dark); }
  else if (look === 'bun') { k.cyl(x, y + 0.14 * s, z, 0.38 * s, 0.22 * s, mix(color, 0x8b5f27, 0.35)); k.ball(x, y + 0.3 * s, z, 0.36 * s, color, 0.72); k.ball(x, y + 0.55 * s, z, 0.09 * s, dark); }
  else { k.box(x, y + 0.24 * s, z, 0.66 * s, 0.44 * s, 0.56 * s, color); k.box(x, y + 0.49 * s, z, 0.7 * s, 0.1 * s, 0.6 * s, CREAM); k.ball(x, y + 0.62 * s, z, 0.1 * s, dark); }
}

function farmModel(p, tier, biome) {
  const k = new Kit();
  const w = 5.6; const d = 5;
  k.box(0, 0.08, 0, w, 0.2, d, biome.soil);
  for (let i = -2; i <= 2; i++) k.box(0, 0.2, i * 0.95, w - 0.5, 0.12, 0.5, shade(biome.soil, 0.82));
  for (const z of [-d / 2, d / 2]) {
    for (let x = -w / 2; x <= w / 2 + 0.01; x += 1.4) k.box(x, 0.4, z, 0.14, 0.7, 0.14, CREAM);
    k.box(0, 0.55, z, w, 0.1, 0.08, CREAM);
    k.box(0, 0.32, z, w, 0.1, 0.08, CREAM);
  }
  const cols = 3 + Math.min(2, Math.floor(tier / 2));
  const rows = 3 + (tier >= 3 ? 1 : 0);
  const grow = 0.8 + Math.min(5, tier) * 0.07;
  if (p.crop === 'barn') {
    k.box(-0.9, 1.1, -0.6, 3, 2, 2.6, 0xc9675a);
    k.prism(-0.9, 2.05, -0.6, 3.5, 1.25, 3, 0x7a3d3a);
    k.box(-0.9, 0.85, 0.74, 1.2, 1.5, 0.1, CREAM);
    const cows = 1 + Math.min(4, tier);
    for (let i = 0; i < cows; i++) {
      const x = 1.7 - (i % 2) * 1.5; const z = 1.6 - Math.floor(i / 2) * 1.5 + (i % 2) * 0.3;
      k.box(x, 0.72, z, 0.95, 0.55, 0.55, CREAM); k.box(x + 0.12, 0.8, z, 0.35, 0.48, 0.57, 0x5b4a40);
      k.box(x + 0.6, 0.95, z, 0.36, 0.36, 0.4, CREAM); k.box(x + 0.78, 0.87, z, 0.12, 0.18, 0.32, 0xf0b3a5);
      for (const lx of [-0.32, 0.32]) for (const lz of [-0.17, 0.17]) k.box(x + lx, 0.35, z + lz, 0.13, 0.4, 0.13, 0x5b4a40);
    }
  } else if (p.crop === 'hive') {
    for (let i = 0; i < 4 + Math.min(4, tier); i++) {
      const x = -1.9 + (i % 4) * 1.25; const z = i < 4 ? -1.1 : 1.1;
      for (let j = 0; j < 3; j++) k.cyl(x, 0.42 + j * 0.3, z, 0.42 - j * 0.09, 0.3, j % 2 ? 0xe8a93a : 0xf4c766);
      k.box(x, 0.4, z + 0.4, 0.2, 0.18, 0.08, 0x5b4326);
    }
    for (let i = 0; i < 12; i++) k.ball(-2.4 + (i % 6) * 0.95, 0.4, (i < 6 ? -0.1 : 2) + (i % 2) * 0.2, 0.15, [0xf3a9cf, 0xfff1a8, 0xb49be0][i % 3]);
  } else if (p.crop === 'spring') {
    k.cyl(0, 0.3, 0, 2, 0.35, 0xaeb8bd); k.cyl(0, 0.42, 0, 1.7, 0.3, p.color);
    k.ball(-1, 0.75, -1, 0.8, 0x9aa5ab); k.ball(-0.2, 1, -1.4, 0.95, 0xb9c4c9); k.box(0, 0.9, -0.5, 0.6, 1, 0.2, 0xd5f0fa);
    for (let i = 0; i < Math.min(5, tier); i++) k.cyl(1.9, 0.55, -1.5 + i * 0.8, 0.25, 0.6, WOOD);
  } else {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const x = -w / 2 + 0.9 + i * ((w - 1.8) / (cols - 1)); const z = -d / 2 + 0.9 + j * ((d - 1.8) / (rows - 1));
      if (p.crop === 'tree') {
        k.cyl(x, 0.6, z, 0.12, 0.8, biome.trunk);
        k.ball(x, 1.35 * grow + 0.15, z, 0.62 * grow, (i + j) % 2 ? biome.tree : biome.tree2);
        for (const [dx, dy, dz] of [[0.4, 0, 0.28], [-0.32, 0.18, 0.4], [0.12, 0.38, 0.38]]) k.ball(x + dx * grow, 1.4 * grow + dy + 0.1, z + dz * grow, 0.14, p.color);
      } else if (p.crop === 'bush') {
        k.ball(x, 0.5, z, 0.45 * grow, 0x6da24d, 0.8); k.ball(x + 0.2, 0.62, z + 0.2, 0.2, p.color); k.ball(x - 0.2, 0.68, z + 0.1, 0.17, p.color);
      } else if (p.crop === 'grain') {
        for (const [dx, dz] of [[-0.25, 0], [0.05, 0.22], [0.25, -0.12]]) { k.box(x + dx, 0.6, z + dz, 0.09, 0.9 * grow, 0.09, 0xc9a24a); k.ball(x + dx, 1.1 * grow, z + dz, 0.14, p.color, 1.8); }
      } else {
        k.ball(x, 0.42, z, 0.3 * grow, p.color, 0.85); k.cone(x, 0.72, z, 0.2, 0.35, 0x5d9440); k.ball(x + 0.24, 0.36, z - 0.16, 0.16, 0x7fb554);
      }
    }
  }
  if (tier >= 2) { k.cyl(-w / 2 - 0.1, 0.7, -d / 2 + 0.4, 0.5, 1.3, 0x7ea9b8); k.cone(-w / 2 - 0.1, 1.6, -d / 2 + 0.4, 0.62, 0.5, 0x4f7f90); }
  if (tier >= 4) { k.cyl(-w / 2 + 0.1, 1.7, d / 2 - 0.4, 0.12, 3.2, CREAM); for (let i = 0; i < 4; i++) k.box(-w / 2 + 0.24, 3.3, d / 2 - 0.4, 0.08, 2, 0.3, 0xd9705f, [i * Math.PI / 4, 0, 0]); }
  return k.mesh();
}

function kitchenModel(p, tier) {
  const k = new Kit();
  const wall = mix(CREAM, p.color, 0.18);
  const floors = 1 + (tier >= 2 ? 1 : 0) + (tier >= 5 ? 1 : 0);
  const w = 3.7 + Math.min(tier, 3) * 0.16;
  const d = 3.6;
  k.box(0, 0.1, 0, w + 0.5, 0.22, d + 0.5, 0xcfc3ae);
  let y = 0.2;
  for (let f = 0; f < floors; f++) {
    const fw = w - f * 0.35; const fd = d - f * 0.3; const h = f ? 1.35 : 1.75;
    k.box(0, y + h / 2, 0, fw, h, fd, f % 2 ? mix(wall, p.color, 0.28) : wall);
    k.box(0, y + h, 0, fw + 0.2, 0.14, fd + 0.2, p.dark);
    for (const x of f ? [-0.85, 0, 0.85] : [-1.15, 1.15]) {
      k.box(x, y + h * 0.58, fd / 2 + 0.02, 0.62, 0.68, 0.1, CREAM); k.box(x, y + h * 0.58, fd / 2 + 0.06, 0.46, 0.52, 0.08, GLASS);
    }
    for (const z of [-0.8, 0.8]) { k.box(fw / 2 + 0.02, y + h * 0.58, z, 0.1, 0.66, 0.6, CREAM); k.box(fw / 2 + 0.06, y + h * 0.58, z, 0.08, 0.5, 0.45, GLASS); }
    if (!f) { k.box(0, y + 0.55, fd / 2 + 0.04, 0.72, 1.1, 0.1, p.dark); k.ball(0.22, y + 0.55, fd / 2 + 0.12, 0.05, 0xf2c14e); }
    y += h;
  }
  const rw = w - (floors - 1) * 0.35; const rd = d - (floors - 1) * 0.3;
  k.prism(0, y + 0.04, 0, rw + 0.55, 1.15, rd + 0.55, p.color);
  k.box(0, y + 1.14, 0, 0.24, 0.14, rd + 0.65, p.dark);
  k.box(1.05, y + 0.85, -0.8, 0.5, 1.5, 0.5, 0xb5695a); k.box(1.05, y + 1.62, -0.8, 0.64, 0.16, 0.64, p.dark);
  k.box(0, y + 0.42, rd / 2 + 0.34, 0.9, 0.62, 0.1, CREAM);
  addItem(k, p.look, 0, y + 0.18, rd / 2 + 0.5, 0.5, p.color, p.dark);
  if (tier >= 1) for (const x of [-1.6, 1.6]) { k.box(x, 0.4, d / 2 + 0.45, 0.6, 0.35, 0.4, WOOD); k.ball(x, 0.72, d / 2 + 0.45, 0.24, 0x6da24d); k.ball(x + 0.12, 0.88, d / 2 + 0.5, 0.1, p.color); }
  if (tier >= 3) { k.cyl(-w / 2 - 0.6, 1.1, -0.5, 0.55, 2, 0xc6d2d6); k.ball(-w / 2 - 0.6, 2.1, -0.5, 0.55, 0xdbe5e8); k.box(-w / 2 - 0.2, 1.3, -0.5, 0.7, 0.16, 0.16, 0x8ea3aa); }
  if (tier >= 6) { k.ball(0, y + 1.45, 0, 0.3, 0xf2c14e); k.cone(0, y + 1.85, 0, 0.14, 0.6, 0xf2c14e); }
  const m = k.mesh();
  m.userData.chimney = new THREE.Vector3(1.05, y + 1.8, -0.8);
  m.userData.height = y + 1.2;
  return m;
}

function shopModel(p, tier) {
  const k = new Kit();
  const d = 3.4 + Math.min(tier, 4) * 0.25;
  k.box(0, 0.08, 0, 3.4, 0.18, d + 0.5, 0xd8cbb4);
  k.box(-0.55, 1.15, 0, 2, 2, d, mix(CREAM, p.color, 0.1));
  k.box(0.75, 0.55, 0, 0.75, 0.9, d - 0.2, WOOD); k.box(0.78, 1.03, 0, 0.95, 0.1, d, CREAM);
  const stripes = 7;
  for (let i = 0; i < stripes; i++) k.box(1.0, 2.02, -d / 2 + (i + 0.5) * (d / stripes), 1.5, 0.12, d / stripes, i % 2 ? CREAM : p.color, [0, 0, -0.32]);
  for (const z of [-d / 2 + 0.1, d / 2 - 0.1]) k.cyl(1.62, 1, z, 0.06, 1.75, CREAM);
  k.box(-0.55, 2.25, 0, 2.3, 0.22, d + 0.25, p.dark);
  addItem(k, p.look, -0.45, 2.36, 0, 1.25 + Math.min(tier, 5) * 0.12, p.color, p.dark);
  for (let i = 0; i < 3 + Math.min(2, tier); i++) addItem(k, p.look, 0.8, 1.07, -d / 2 + 0.55 + i * ((d - 1.1) / (2 + Math.min(2, tier))), 0.42, p.color, p.dark);
  if (tier >= 1) { k.box(2.1, 0.45, d / 2 + 0.1, 0.12, 0.8, 0.6, WOOD_DARK); k.box(2.18, 0.5, d / 2 + 0.1, 0.05, 0.6, 0.45, 0x43524a); }
  if (tier >= 2) for (const z of [-d / 2 - 0.9, d / 2 + 1]) { k.cyl(0.6, 0.45, z, 0.08, 0.8, CREAM); k.cyl(0.6, 0.86, z, 0.5, 0.1, CREAM); k.cyl(0.6, 1.4, z, 0.04, 1.2, WOOD_DARK); k.cone(0.6, 2.05, z, 0.85, 0.45, p.color); }
  if (tier >= 3) for (let i = 0; i < 6; i++) k.cone(1.75, 2.3 + Math.abs(i - 2.5) * 0.07, -d / 2 + 0.3 + i * ((d - 0.6) / 5), 0.13, 0.28, [0xf2c14e, 0xd9705f, 0x6fb0b8][i % 3], [Math.PI, 0, 0]);
  if (tier >= 5) { k.cyl(-0.55, 3.9, 0, 0.05, 1.5, CREAM); k.box(-0.2, 4.45, 0, 0.7, 0.42, 0.06, 0xf2c14e); }
  const m = k.mesh();
  m.userData.height = 3.7;
  return m;
}

function lotModel(type, lv) {
  const k = new Kit();
  k.box(0, 0.08, 0, 3.4, 0.18, 3.2, 0xd8cbb4);
  const s = 1 + Math.min(lv, 6) * 0.04;
  if (type === 'greenhouse') {
    k.box(0, 0.85 * s, 0, 2.6 * s, 1.4 * s, 2 * s, 0xc9ecd9); k.prism(0, 1.5 * s, 0, 2.8 * s, 0.8 * s, 2.1 * s, 0xa8dcc4);
    for (const x of [-0.9, 0, 0.9]) { k.box(x * s, 0.85 * s, 1.02 * s, 0.08, 1.4 * s, 0.06, CREAM); k.ball(x * s, 0.45, 1.3 * s, 0.24, 0x5f9f4a); }
  } else if (type === 'toolshed') {
    k.box(0, 0.8 * s, 0, 2.3 * s, 1.4 * s, 1.9 * s, 0x7ea9b8); k.prism(0, 1.45 * s, 0, 2.7 * s, 0.7 * s, 2.2 * s, 0x47707f);
    k.box(0, 0.6 * s, 0.98 * s, 1, 1.05 * s, 0.08, CREAM); k.cyl(1.2 * s, 2 * s, 0, 0.42, 0.18, 0xf2c14e, [Math.PI / 2, 0, 0]); k.cyl(1.2 * s, 2 * s, 0, 0.16, 0.24, 0x8a6a24, [Math.PI / 2, 0, 0]);
  } else if (type === 'plaza') {
    k.cyl(0, 0.3, 0, 1.3 * s, 0.35, 0xcfd8da); k.cyl(0, 0.42, 0, 1.1 * s, 0.25, 0x8fd0e0); k.cyl(0, 0.9, 0, 0.18, 1.1, 0xcfd8da); k.cyl(0, 1.4, 0, 0.55, 0.14, 0xcfd8da); k.ball(0, 1.65, 0, 0.25, 0xd5f0fa);
    for (const [x, z] of [[-1.3, 1.2], [1.3, 1.2], [-1.3, -1.2], [1.3, -1.2]]) { k.ball(x, 0.45, z, 0.32, 0x6da24d); k.ball(x, 0.75, z, 0.14, 0xf3a9cf); }
  } else {
    for (const x of [-0.9, 0.9]) k.cyl(x, 1, 0, 0.1, 1.9, WOOD_DARK);
    k.box(0, 2.3 * s, 0, 2.7 * s, 1.5 * s, 0.2, CREAM); k.box(0, 2.3 * s, 0.1, 2.45 * s, 1.25 * s, 0.1, 0xd9705f);
    k.ball(-0.6, 2.3 * s, 0.22, 0.36, 0xf2c14e); k.box(0.45, 2.5 * s, 0.2, 0.9, 0.16, 0.06, CREAM); k.box(0.45, 2.15 * s, 0.2, 0.9, 0.16, 0.06, CREAM);
  }
  for (let i = 0; i < Math.min(5, lv - 1); i++) k.ball(-1.4 + i * 0.36, 0.3, 1.45, 0.12, 0xf2c14e);
  return k.mesh();
}

function plotModel(next) {
  const k = new Kit();
  for (const x of STAGE_X) {
    k.box(x, 0.05, 0, 4.4, 0.1, 4, next ? 0xd9c9a4 : 0xc9c3a6);
    if (next) for (const [dx, dz] of [[-2, -1.8], [2, -1.8], [-2, 1.8], [2, 1.8]]) { k.cyl(x + dx, 0.45, dz, 0.07, 0.8, CREAM); k.ball(x + dx, 0.9, dz, 0.11, 0xd9705f); }
  }
  if (next) { k.box(X.kitchen, 0.9, 0.6, 0.14, 1.6, 0.14, WOOD_DARK); k.box(X.kitchen, 1.5, 0.7, 1.9, 0.9, 0.12, WOOD); }
  return k.mesh();
}

export const COATS = { mole: 0x6c5a63, rabbit: 0xf1e5d8, bear: 0x9a6b45, fox: 0xe08643, cat: 0x9aa3ad, dog: 0xcfa36c, bird: 0x6fa8d6, frog: 0x7fb554, mouse: 0xb9aeb4 };
function animalModel(animal, shirt, chef = false) {
  const k = new Kit();
  const coat = COATS[animal]; const light = mix(coat, 0xffffff, 0.45);
  k.box(0, 0.42, 0, 0.5, 0.5, 0.4, shirt); k.box(-0.13, 0.12, 0, 0.16, 0.24, 0.2, coat); k.box(0.13, 0.12, 0, 0.16, 0.24, 0.2, coat);
  k.box(-0.31, 0.46, 0, 0.13, 0.34, 0.16, coat); k.box(0.31, 0.46, 0, 0.13, 0.34, 0.16, coat);
  k.box(0, 0.92, 0, 0.56, 0.5, 0.48, coat); k.box(0, 0.83, 0.25, 0.28, 0.2, 0.12, animal === 'bird' ? 0xf2a33a : light); k.ball(0, 0.91, 0.33, 0.045, 0x33282a);
  k.ball(-0.14, 0.99, 0.24, 0.045, 0x33282a); k.ball(0.14, 0.99, 0.24, 0.045, 0x33282a);
  if (animal === 'rabbit') for (const x of [-0.13, 0.13]) { k.box(x, 1.4, 0, 0.13, 0.5, 0.1, coat); k.box(x, 1.4, 0.045, 0.06, 0.36, 0.04, 0xf0b3a5); }
  else if (animal === 'fox' || animal === 'cat') for (const x of [-0.18, 0.18]) k.cone(x, 1.27, 0, 0.12, 0.26, coat);
  else if (animal === 'dog') for (const x of [-0.31, 0.31]) k.box(x, 0.95, 0, 0.1, 0.36, 0.2, shade(coat, 0.7));
  else if (animal === 'frog') for (const x of [-0.16, 0.16]) { k.ball(x, 1.2, 0.08, 0.12, coat); k.ball(x, 1.22, 0.17, 0.05, 0x33282a); }
  else if (animal === 'bird') k.cone(0, 1.27, 0, 0.1, 0.25, shade(coat, 0.8));
  else for (const x of [-0.22, 0.22]) k.ball(x, 1.18, 0, animal === 'mouse' ? 0.16 : 0.11, coat);
  if (chef) { k.cyl(0, 1.27, 0, 0.22, 0.2, 0xffffff); k.ball(0, 1.46, 0, 0.27, 0xffffff, 0.75); k.box(0, 0.4, 0.21, 0.36, 0.4, 0.04, 0xffffff); }
  return k;
}

// ---------------------------------------------------------------- scene

export class TownScene {
  constructor(host, hooks) {
    this.host = host;
    this.hooks = hooks;
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.canvas = this.renderer.domElement;
    this.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(this.canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 260);
    this.focus = { x: 1.6, z: -4.5, zoom: 1 };
    this.goal = { ...this.focus };
    this.inset = { right: 0, bottom: 0 };
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xb7a98a, 1.55));
    this.sun = new THREE.DirectionalLight(0xfff0d2, 2.3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -32, right: 32, top: 32, bottom: -32, near: 1, far: 110 });
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);
    this.town = new THREE.Group();
    this.scene.add(this.town);
    this.rows = [];
    this.lots = [];
    this.people = [];
    this.time = 0;
    this.quiet = false;
    this.dummy = new THREE.Object3D();
    this.ray = new THREE.Raycaster();
    this.buildShared();
    this.installPointer();
    this.resizer = new ResizeObserver(() => this.resize());
    this.resizer.observe(host);
    this.resize();
    this.last = performance.now();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  destroy() {
    this.renderer.setAnimationLoop(null);
    this.resizer.disconnect();
    this.clearTown();
    this.scene.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); });
    this.renderer.dispose();
    this.canvas.remove();
  }

  // Meshes that are reused for every town.
  buildShared() {
    const slats = new Kit().box(0, 0, 0, 0.12, 0.05, 0.95, 0xe7f1f2).geometry();
    this.slats = new THREE.InstancedMesh(slats, MATERIAL, ROWS * 20);
    this.slats.frustumCulled = false;
    const puff = new Kit().ball(0, 0, 0, 0.5, 0xffffff).geometry();
    this.puffs = new THREE.InstancedMesh(puff, new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 1 }), ROWS * 4);
    this.puffs.frustumCulled = false;
    const chip = new Kit().box(0, 0, 0, 0.24, 0.24, 0.06, 0xffffff).geometry();
    this.chips = new THREE.InstancedMesh(chip, new THREE.MeshStandardMaterial({ roughness: 0.6 }), 160);
    this.chips.frustumCulled = false;
    this.chips.setColorAt(0, new THREE.Color(0xffffff));
    this.chipData = Array.from({ length: 160 }, () => ({ life: 0 }));
    this.chipNext = 0;
    this.scene.add(this.slats, this.puffs, this.chips);
    const arrow = new Kit().cone(0, 0, 0, 0.42, 0.75, 0xe2574c, [Math.PI, 0, 0]).box(0, 0.62, 0, 0.3, 0.55, 0.3, 0xe2574c).mesh(false);
    arrow.receiveShadow = false;
    this.arrow = arrow;
    this.arrows = Array.from({ length: ROWS }, () => { const a = arrow.clone(); a.visible = false; this.scene.add(a); return a; });
    this.customerGeo = Object.keys(COATS).map((a, i) => animalModel(a, [0xd9705f, 0x6fb0b8, 0xf2c14e, 0x8fb55a, 0xb08ac2][i % 5]).geometry());
    this.goldGuest = animalModel('cat', 0xf2c14e, false).cyl(0, 1.25, 0, 0.34, 0.06, 0xf2c14e).cyl(0, 1.42, 0, 0.21, 0.32, 0xf2c14e).mesh();
    this.goldGuest.scale.setScalar(1.7);
    this.goldGuest.visible = false;
    this.scene.add(this.goldGuest);
    this.crewMeshes = {};
  }

  clearTown() {
    for (const group of [...this.town.children]) {
      group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !this.customerGeo.includes(o.geometry)) o.geometry.dispose(); });
      this.town.remove(group);
    }
    for (const m of Object.values(this.crewMeshes)) { this.scene.remove(m); m.geometry.dispose(); }
    this.crewMeshes = {};
    this.rows = [];
    this.lots = [];
    this.people = [];
    this.monument = null;
  }

  setTown(s) {
    this.s = s;
    this.clearTown();
    const biome = BIOMES[s.town.biome];
    this.biome = biome;
    this.scene.background = new THREE.Color(biome.sky);
    this.scene.fog = new THREE.Fog(biome.sky, 75, 170);
    this.buildLand(biome, s.town.n + 3);
    this.rows = Array.from({ length: ROWS }, () => ({ key: '', group: null, stages: [] }));
    this.lots = Array.from({ length: ROWS - 1 }, () => ({ key: '', mesh: null }));
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Mesh(this.customerGeo[i % this.customerGeo.length], MATERIAL);
      m.castShadow = true;
      m.visible = false;
      this.town.add(m);
      this.people.push({ mesh: m, state: 'idle', wait: i * 0.7, phase: i });
    }
    this.focus.z = this.goal.z = rowZ(0) - 4.5;
    this.monumentKey = '';
    this.sync(s);
  }

  buildLand(biome, seed) {
    const r = seeded(seed * 977 + 13);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.MeshStandardMaterial({ color: biome.ground, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.02, -40);
    ground.receiveShadow = true;
    this.town.add(ground);
    const length = ROW_GAP * ROWS + 60;
    const mid = -ROW_GAP * (ROWS - 1) / 2;
    const k = new Kit();
    k.box(X.road, 0.03, mid, 5.4, 0.08, length, 0xcabfa9);
    k.box(X.road, 0.05, mid, 4.2, 0.08, length, 0xe6dcc6);
    for (let z = mid - length / 2; z < mid + length / 2; z += 2.6) k.box(X.road + (r() - 0.5) * 3, 0.1, z, 0.9, 0.03, 0.6, 0xd8ccb3);
    for (let z = 10; z > -ROW_GAP * ROWS; z -= 11) { k.cyl(X.road + 2.9, 1.2, z, 0.07, 2.4, 0x5c5a55); k.ball(X.road + 2.9, 2.5, z, 0.24, 0xffe9a8); }
    // Neighbours across the street.
    for (let i = 0; i < 9; i++) {
      const z = 4 - i * 9.2 - r() * 2; const x = X.road + 9.5 + r() * 4;
      if (i === 1) continue;
      const tint = [0xf0d9b5, 0xe3c3b2, 0xc9d8cf, 0xd9cfe3][i % 4];
      k.box(x, 1.2, z, 3.6, 2.3, 3.4, tint); k.prism(x, 2.35, z, 4.2, 1.5, 4, [0xb5695a, 0x5f8a96, 0x8a7a55][i % 3]); k.box(x - 1.82, 0.8, z, 0.1, 1.4, 0.8, WOOD_DARK); k.box(x - 1.82, 1.4, z + 1.1, 0.1, 0.7, 0.6, GLASS);
    }
    const base = k.mesh();
    this.town.add(base);
    // Trees and tufts are instanced: one draw call each.
    const tree = new Kit().cyl(0, 0.7, 0, 0.18, 1.5, biome.trunk).low(0, 2, 0, 1, biome.tree).low(0.45, 1.65, 0.35, 0.62, biome.tree2).low(-0.4, 2.5, -0.1, 0.6, biome.tree2).geometry();
    const pine = new Kit().cyl(0, 0.5, 0, 0.18, 1, biome.trunk).cone(0, 1.5, 0, 1.05, 1.6, biome.tree).cone(0, 2.4, 0, 0.8, 1.4, biome.tree2).cone(0, 3.2, 0, 0.5, 1.1, biome.tree).geometry();
    const spots = [];
    for (let i = 0; i < 420; i++) {
      const x = -75 + r() * 160; const z = 26 - r() * 170;
      const inTown = x > -15 && x < X.road + 6 && z > -ROW_GAP * ROWS - 2 && z < 6;
      const near = z >= 6 && x > -22 && x < 28;
      const houses = x >= X.road + 6 && x < X.road + 17 && z > -86 && z < 9;
      if (!inTown && !near && !houses) spots.push([x, z]);
    }
    for (const [geo, part] of [[tree, 0], [pine, 1]]) {
      const mine = spots.filter((_, i) => i % 2 === part);
      const mesh = new THREE.InstancedMesh(geo, MATERIAL, mine.length);
      mine.forEach(([x, z], i) => {
        this.dummy.position.set(x, 0, z); this.dummy.rotation.set(0, r() * 6, 0); this.dummy.scale.setScalar(0.9 + r() * 1.1); this.dummy.updateMatrix();
        mesh.setMatrixAt(i, this.dummy.matrix);
      });
      mesh.castShadow = true; mesh.frustumCulled = false;
      this.town.add(mesh);
    }
    const flowers = new Kit().low(0, 0.3, 0, 0.13, 0xfff1a8).low(0.3, 0.25, 0.2, 0.11, 0xf3a9cf).low(-0.25, 0.22, 0.15, 0.1, 0xffffff).geometry();
    const bloom = new THREE.InstancedMesh(flowers, MATERIAL, 90);
    for (let i = 0; i < 90; i++) {
      this.dummy.position.set(-34 + r() * 70, 0, 16 - r() * 100); this.dummy.rotation.set(0, r() * 6, 0); this.dummy.scale.setScalar(1 + r() * 0.6); this.dummy.updateMatrix();
      bloom.setMatrixAt(i, this.dummy.matrix);
    }
    bloom.frustumCulled = false;
    this.town.add(bloom);
    const tuft = new Kit().cone(0, 0.18, 0, 0.09, 0.4, biome.grass).cone(0.14, 0.14, 0.05, 0.07, 0.3, shade(biome.grass, 0.92)).cone(-0.12, 0.13, 0.08, 0.07, 0.28, shade(biome.grass, 1.08)).geometry();
    const tufts = new THREE.InstancedMesh(tuft, MATERIAL, 380);
    for (let i = 0; i < 380; i++) {
      this.dummy.position.set(-32 + r() * 62, 0, 14 - r() * 100); this.dummy.rotation.set(0, r() * 6, 0); this.dummy.scale.setScalar(1 + r()); this.dummy.updateMatrix();
      tufts.setMatrixAt(i, this.dummy.matrix);
    }
    tufts.frustumCulled = false;
    this.town.add(tufts);
  }

  // Rebuilds only what changed since the last call.
  sync(s) {
    this.s = s;
    const next = nextRow(s);
    s.rows.forEach((row, i) => {
      const view = this.rows[i];
      const tiers = row.lv.map(lv => Math.min(7, milestonesAt(lv)));
      const key = row.open ? `open-${tiers.join('-')}` : i === next ? 'next' : 'later';
      if (view.key === key) return;
      const opened = view.key && row.open && !view.key.startsWith('open');
      const old = view.key.startsWith('open') ? view.key.split('-').slice(1).map(Number) : null;
      view.key = key;
      if (view.group) { view.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.geometry) o.geometry.dispose(); }); this.town.remove(view.group); }
      view.group = new THREE.Group();
      view.group.position.z = rowZ(i);
      view.stages = [];
      this.town.add(view.group);
      if (!row.open) { view.group.add(plotModel(i === next)); return; }
      const { product } = rowInfo(s, i);
      const models = [farmModel(product, tiers[0], this.biome), kitchenModel(product, tiers[1]), shopModel(product, tiers[2])];
      models.forEach((m, j) => { m.position.x = STAGE_X[j]; m.userData.stage = j; m.userData.row = i; view.stages.push(m); view.group.add(m); if (opened || (old && old[j] !== tiers[j])) m.userData.pop = 1; });
      const belts = new Kit();
      for (const [a, b] of BELTS) {
        belts.box((a + b) / 2, 0.32, 0, b - a, 0.24, 1.1, 0x5f93a3); belts.box((a + b) / 2, 0.45, 0, b - a, 0.08, 0.92, 0x40626e);
        for (let x = a + 0.4; x < b; x += 1.1) belts.box(x, 0.14, 0, 0.16, 0.3, 0.9, 0x4d5b60);
      }
      belts.box((X.kitchen + X.shop) / 2, 0.015, 0, 22, 0.05, 5.6, mix(this.biome.ground, 0xf4e6c4, 0.45));
      view.group.add(belts.mesh());
      view.items = [0, 1].map(b => {
        const k = new Kit();
        if (b) addItem(k, product.look, 0, 0, 0, 0.95, product.color, product.dark);
        else k.ball(-0.16, 0.2, 0.1, 0.2, product.color).ball(0.16, 0.2, 0.08, 0.2, product.color).ball(0, 0.22, -0.16, 0.2, shade(product.color, 0.88));
        const m = new THREE.InstancedMesh(k.geometry(), MATERIAL, 7);
        m.castShadow = true; m.frustumCulled = false;
        view.group.add(m);
        return m;
      });
    });
    s.lots.forEach((lot, k) => {
      const view = this.lots[k];
      const key = lot ? `${lot.type}-${Math.min(7, lot.lv)}` : lotOpen(s, k) ? 'free' : '';
      if (view.key === key) return;
      view.key = key;
      if (view.mesh) { this.town.remove(view.mesh); view.mesh.geometry.dispose(); view.mesh = null; }
      if (!key) return;
      view.mesh = lot ? lotModel(lot.type, lot.lv) : new Kit().box(0, 0.05, 0, 3.2, 0.1, 3, 0xd9c9a4).box(0, 0.1, 0, 1.2, 0.06, 0.22, CREAM).box(0, 0.1, 0, 0.22, 0.06, 1.2, CREAM).mesh();
      view.mesh.position.set(X.lot, 0, rowZ(k) - ROW_GAP / 2);
      view.mesh.userData.lot = k;
      if (lot) view.mesh.userData.pop = 1;
      this.town.add(view.mesh);
    });
    for (const id of Object.keys(CREW)) {
      const i = s.rows.findIndex(r => r.crew === id);
      let mesh = this.crewMeshes[id];
      if (i < 0) { if (mesh) mesh.visible = false; continue; }
      if (!mesh) { mesh = this.crewMeshes[id] = animalModel(CREW[id].animal, 0x6fb0b8, true).mesh(); mesh.scale.setScalar(1.35); this.scene.add(mesh); }
      mesh.visible = true;
      mesh.position.set(X.kitchen + 2.9, 0, rowZ(i) + 1.9);
      mesh.userData.row = i;
    }
    this.syncMonument(s);
  }

  // The landmark across the street grows with the town goal, so progress is visible in the world.
  syncMonument(s) {
    const progress = Math.min(1, Math.log10(1 + s.townEarned) / Math.log10(1 + townTarget(s)));
    const done = s.townEarned >= townTarget(s);
    const tier = done ? 9 : Math.floor(progress * 9);
    const key = `${tier}`;
    if (this.monumentKey === key) return;
    const grew = this.monumentKey !== '';
    this.monumentKey = key;
    if (this.monument) { this.town.remove(this.monument); this.monument.geometry.dispose(); }
    const k = new Kit();
    k.cyl(0, 0.15, 0, 3.1, 0.3, 0xcfd8da); k.cyl(0, 0.4, 0, 2.7, 0.3, 0xe6ddc8);
    let y = 0.55;
    const colors = [0xf4c6d4, CREAM, 0xe8bd74, 0xfff3dc, 0xf2a07b, 0xf4c6d4, CREAM, 0xe8bd74];
    for (let i = 0; i < Math.min(8, tier); i++) {
      const rad = 2.3 - i * 0.24; const h = 0.95;
      k.cyl(0, y + h / 2, 0, rad, h, colors[i]);
      for (let a = 0; a < 8; a++) k.ball(Math.cos(a * Math.PI / 4) * rad, y + h, Math.sin(a * Math.PI / 4) * rad, 0.24, i % 2 ? 0xf4c6d4 : 0xffffff);
      y += h;
    }
    if (tier === 9) { k.ball(0, y + 0.45, 0, 0.55, 0xd9564c); k.cone(0, y + 1.4, 0, 0.2, 1, 0xf2c14e); k.ball(0, y + 2, 0, 0.26, 0xfff0a0); }
    this.monument = k.mesh();
    this.monument.position.set(3.6, 0, 9.4);
    this.monument.scale.setScalar(0.72);
    this.monument.userData.monument = true;
    if (grew) this.monument.userData.pop = 1;
    this.town.add(this.monument);
  }

  // ---- camera and input

  setInset(right, bottom) { this.inset = { right, bottom }; this.resize(); }

  resize() {
    const w = Math.max(1, this.host.clientWidth); const h = Math.max(1, this.host.clientHeight);
    this.renderer.setSize(w, h);
    this.size = { w, h };
    const { right, bottom } = this.inset;
    this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, right / 2, bottom / 2, w, h);
    this.camera.updateProjectionMatrix();
    const seen = Math.max(0.45, (w - right) / Math.max(1, h));
    // Distance that keeps farm, kitchen, shop and street inside the uncovered part of the screen.
    const byWidth = 34 / (2 * Math.tan(THREE.MathUtils.degToRad(17)) * seen);
    this.fit = THREE.MathUtils.clamp(byWidth, 36, 105);
    if (bottom) this.fit = THREE.MathUtils.clamp(31 / (2 * Math.tan(THREE.MathUtils.degToRad(17)) * (w / h)), 36, 120);
  }

  focusRow(i) { this.goal.z = rowZ(i) - 1; }
  zoomBy(f) { this.goal.zoom = THREE.MathUtils.clamp(this.goal.zoom * f, 0.5, 1.5); }

  installPointer() {
    const c = this.canvas;
    const pointers = new Map();
    let moved = 0; let pinch = 0;
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) moved = 0;
      if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); moved = 99; }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pointers.get(e.pointerId);
      if (!p) { if (e.pointerType === 'mouse') c.style.cursor = this.pick(e.clientX, e.clientY) ? 'pointer' : 'grab'; return; }
      const dx = e.clientX - p.x; const dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch > 0 && d > 0) this.zoomBy(pinch / d);
        pinch = d;
        return;
      }
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved < 7) return;
      const unit = this.fit * this.focus.zoom * 0.62 / this.size.h;
      this.goal.z = THREE.MathUtils.clamp(this.goal.z - dy * unit * 1.35 , rowZ(ROWS - 1) - 2, 5);
      this.goal.x = THREE.MathUtils.clamp(this.goal.x - dx * unit, -9, 14);
    });
    const end = (e) => {
      const had = pointers.delete(e.pointerId);
      if (!had || e.type !== 'pointerup' || moved >= 7 || pointers.size) return;
      const hit = this.pick(e.clientX, e.clientY);
      if (hit) this.hooks.onPick(hit, e.clientX, e.clientY);
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) this.zoomBy(e.deltaY > 0 ? 1.08 : 1 / 1.08);
      else this.goal.z = THREE.MathUtils.clamp(this.goal.z + Math.sign(e.deltaY) * Math.min(120, Math.abs(e.deltaY)) * 0.05, rowZ(ROWS - 1) - 2, 5);
    }, { passive: false });
  }

  pick(px, py) {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2((px - r.left) / r.width * 2 - 1, 1 - (py - r.top) / r.height * 2), this.camera);
    if (this.goldGuest.visible && this.ray.intersectObject(this.goldGuest).length) return { golden: true };
    const targets = [];
    for (const v of this.rows) targets.push(...v.stages);
    for (const l of this.lots) if (l.mesh) targets.push(l.mesh);
    if (this.monument) targets.push(this.monument);
    const hit = this.ray.intersectObjects(targets, false)[0]?.object.userData;
    if (hit?.monument) return { monument: true };
    if (hit?.lot != null) return { lot: hit.lot };
    if (hit?.row != null) return { row: hit.row, stage: hit.stage };
    const spot = this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3());
    if (!spot) return null;
    const row = Math.round(-spot.z / ROW_GAP);
    return row === nextRow(this.s) && Math.abs(spot.z - rowZ(row)) < 2.6 && spot.x > -12 && spot.x < 11 ? { open: row } : null;
  }

  // Screen position of a world point, or null when it is outside the uncovered view.
  project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    if (v.z > 1) return null;
    return { x: (v.x + 1) / 2 * this.size.w, y: (1 - v.y) / 2 * this.size.h };
  }
  rowAnchor(i, where = 'shop') {
    const y = where === 'plot' ? 2.3 : (this.rows[i]?.stages[2]?.userData.height || 3) + 1.4;
    return this.project(where === 'plot' ? X.kitchen : X.shop, y, rowZ(i));
  }
  lotAnchor(k) { return this.project(X.lot, 1.1, rowZ(k) - ROW_GAP / 2); }
  goldenAnchor() { return this.goldGuest.visible ? this.project(this.goldGuest.position.x, 3.4, this.goldGuest.position.z) : null; }

  burst(x, y, z, count = 20, colors = [0xf2c14e, 0xd9705f, 0x6fb0b8, 0xfff3dc]) {
    if (this.quiet) return;
    for (let i = 0; i < count; i++) {
      const c = this.chipData[this.chipNext];
      const a = Math.random() * Math.PI * 2; const v = 2 + Math.random() * 3.5;
      Object.assign(c, { life: 1.2 + Math.random() * 0.5, x, y, z, vx: Math.cos(a) * v, vy: 5 + Math.random() * 4, vz: Math.sin(a) * v, spin: Math.random() * 6 });
      this.chips.setColorAt(this.chipNext, new THREE.Color(colors[i % colors.length]));
      this.chipNext = (this.chipNext + 1) % this.chipData.length;
    }
    this.chips.instanceColor.needsUpdate = true;
  }
  celebrateStage(i, j) { this.burst(STAGE_X[j], 3, rowZ(i), 26); const m = this.rows[i]?.stages[j]; if (m) m.userData.pop = 1; }
  celebrateTown() { for (let i = 0; i < 5; i++) setTimeout(() => this.burst(X.shop + 5, 5, this.focus.z - 6 + i * 3, 30), i * 160); }
  bump(i) { for (const m of this.rows[i]?.stages || []) m.userData.pop = Math.max(m.userData.pop || 0, 0.45); }

  // ---- animation

  frame() {
    const now = performance.now();
    const real = Math.max(0, (now - this.last) / 1000);
    const dt = Math.min(0.1, real);
    this.last = now;
    // Earnings follow the clock even when a slow device drops frames; animation does not need to.
    this.hooks.onFrame(Math.min(2, real));
    this.watchSpeed(real);
    if (!this.s) return;
    this.time += dt;
    const k = this.quiet ? 1 : 1 - Math.exp(-dt * 9);
    for (const key of ['x', 'z', 'zoom']) this.focus[key] += (this.goal[key] - this.focus[key]) * k;
    const d = this.fit * this.focus.zoom;
    this.camera.position.set(this.focus.x + d * 0.2, d * 0.7, this.focus.z + d * 0.68);
    this.camera.lookAt(this.focus.x, 0.8, this.focus.z);
    this.camera.updateMatrixWorld();
    this.sun.position.set(this.focus.x - 22, 42, this.focus.z + 16);
    this.sun.target.position.set(this.focus.x, 0, this.focus.z - 4);
    this.animateLines(dt);
    this.animatePeople(dt);
    this.animateChips(dt);
    // Shadows every other frame: hard to notice, and it saves about a tenth of the GPU work.
    this.renderer.shadowMap.needsUpdate = (this.frames = (this.frames || 0) + 1) % 2 === 1;
    this.renderer.render(this.scene, this.camera);
    this.hooks.onRendered();
  }

  // Dense screens drop to one pixel per CSS pixel if frames stay slow. It never goes below that,
  // so a browser that merely throttles the page costs no visible quality on normal screens.
  watchSpeed(dt) {
    if (dt > 0.5) return;
    this.pace = (this.pace ?? 0.016) * 0.99 + dt * 0.01;
    const ratio = this.renderer.getPixelRatio();
    if (this.pace < 0.03 || ratio <= 1) return;
    this.renderer.setPixelRatio(Math.max(1, ratio - 0.5));
    this.resize();
    this.pace = 0.016;
  }

  animateLines(dt) {
    const s = this.s;
    let slat = 0; let puff = 0;
    const hide = (mesh, i) => { this.dummy.scale.setScalar(0); this.dummy.updateMatrix(); mesh.setMatrixAt(i, this.dummy.matrix); };
    s.rows.forEach((row, i) => {
      const view = this.rows[i];
      this.arrows[i].visible = false;
      for (const m of view.stages) {
        if (!m.userData.pop) continue;
        m.userData.pop = Math.max(0, m.userData.pop - dt * 2.2);
        const p = m.userData.pop;
        const q = this.quiet ? 0 : Math.sin(p * Math.PI * 2.5) * p * 0.16;
        m.scale.set(1 + q, 1 - q, 1 + q);
      }
      if (!row.open || !view.items) return;
      const info = rowInfo(s, i);
      // Belts show relative pace; the numbers in the panel carry the exact values.
      const speed = 0.55 + Math.min(2.2, Math.log10(1 + info.flow) * 0.55) * (s.crew[row.crew]?.active > 0 ? 1.6 : 1);
      view.belt = (view.belt || 0) + dt * speed;
      BELTS.forEach(([a, b], n) => {
        const len = b - a;
        const count = Math.min(7, 2 + Math.floor(Math.log2(1 + info.caps[n === 0 ? 0 : 1]) * 0.9));
        for (let c = 0; c < 7; c++) {
          if (c >= count) { hide(view.items[n], c); continue; }
          const t = ((view.belt / len + c / count) % 1);
          this.dummy.position.set(a + t * len, 0.5, 0); this.dummy.rotation.set(0, t * 2 + c, 0);
          this.dummy.scale.setScalar(Math.min(1, t * 8, (1 - t) * 8)); this.dummy.updateMatrix();
          view.items[n].setMatrixAt(c, this.dummy.matrix);
        }
        view.items[n].instanceMatrix.needsUpdate = true;
        for (let c = 0; c < 8; c++) {
          const x = a + ((view.belt + c * len / 8) % len);
          this.dummy.position.set(x, 0.49, rowZ(i)); this.dummy.rotation.set(0, 0, 0); this.dummy.scale.setScalar(1); this.dummy.updateMatrix();
          this.slats.setMatrixAt(slat++, this.dummy.matrix);
        }
      });
      const chimney = view.stages[1].userData.chimney;
      for (let c = 0; c < 4; c++) {
        const t = (this.time * 0.35 + c / 4 + i * 0.13) % 1;
        this.dummy.position.set(X.kitchen + chimney.x + t * 0.6, chimney.y + t * 2.4, rowZ(i) + chimney.z); this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(this.quiet ? 0 : (0.25 + t * 0.65) * Math.min(1, (1 - t) * 3)); this.dummy.updateMatrix();
        this.puffs.setMatrixAt(puff++, this.dummy.matrix);
      }
      const arrow = this.arrows[i];
      const slow = view.stages[info.slow];
      arrow.visible = this.showArrows !== false;
      arrow.position.set(STAGE_X[info.slow], (slow.userData.height || 2.3) + 1.3 + (this.quiet ? 0 : Math.sin(this.time * 4 + i) * 0.18), rowZ(i));
    });
    while (slat < this.slats.count) hide(this.slats, slat++);
    while (puff < this.puffs.count) hide(this.puffs, puff++);
    this.slats.instanceMatrix.needsUpdate = true;
    this.puffs.instanceMatrix.needsUpdate = true;
    for (const m of [this.monument, ...this.lots.map(l => l.mesh)]) {
      if (!m?.userData.pop) continue;
      m.userData.pop = Math.max(0, m.userData.pop - dt * 2);
      const q = this.quiet ? 0 : Math.sin(m.userData.pop * Math.PI * 2.5) * m.userData.pop * 0.14;
      const b = m === this.monument ? 0.72 : 1;
      m.scale.set(b * (1 + q), b * (1 - q), b * (1 + q));
    }
    for (const [id, m] of Object.entries(this.crewMeshes)) {
      if (!m.visible) continue;
      const busy = s.crew[id]?.active > 0;
      m.position.y = this.quiet ? 0 : Math.abs(Math.sin(this.time * (busy ? 11 : 3))) * (busy ? 0.6 : 0.07);
      m.rotation.y = 0.5 + (this.quiet ? 0 : Math.sin(this.time * 1.3 + m.userData.row) * 0.4);
    }
  }

  animatePeople(dt) {
    const s = this.s;
    const open = s.rows.map((r, i) => i).filter(i => s.rows[i].open);
    const wanted = Math.min(this.people.length, 5 + open.length * 3);
    this.people.forEach((p, n) => {
      const m = p.mesh;
      if (p.state === 'idle') {
        m.visible = false;
        p.wait -= dt;
        if (p.wait > 0 || n >= wanted) return;
        p.row = open[Math.floor(Math.random() * open.length)];
        p.side = Math.random() < 0.5 ? 1 : -1;
        p.lane = X.road + p.side * (0.5 + Math.random());
        m.position.set(p.lane, 0.05, rowZ(p.row) + p.side * (14 + Math.random() * 10));
        p.slot = (Math.random() - 0.5) * 2.4;
        p.state = 'come';
        m.visible = true;
      }
      const walk = (x, z) => {
        const dx = x - m.position.x; const dz = z - m.position.z; const dist = Math.hypot(dx, dz);
        const stepLen = dt * 3.1;
        m.position.y = 0.05 + (this.quiet ? 0 : Math.abs(Math.sin(this.time * 9 + p.phase)) * 0.12);
        if (dist <= stepLen) return true;
        m.position.x += dx / dist * stepLen; m.position.z += dz / dist * stepLen;
        m.rotation.y = Math.atan2(dx, dz);
        return false;
      };
      const z = rowZ(p.row) + p.slot;
      if (p.state === 'come') { if (walk(p.lane, z)) p.state = 'queue'; }
      else if (p.state === 'queue') { if (walk(X.shop + 3, z)) { p.state = 'buy'; p.wait = 0.8 + Math.random(); m.rotation.y = -Math.PI / 2; } }
      else if (p.state === 'buy') { p.wait -= dt; if (p.wait <= 0) { p.state = 'back'; this.hooks.onSale(p.row, m.position); } }
      else if (p.state === 'back') { if (walk(p.lane, z)) p.state = 'leave'; }
      else if (p.state === 'leave' && walk(p.lane, z - p.side * 18)) { p.state = 'idle'; p.wait = Math.random() * 1.5; }
    });
    const g = this.goldGuest;
    if (s.golden) {
      if (!g.visible) { g.visible = true; g.position.set(X.road, 0.05, this.focus.z - 9); }
      g.position.z += dt * 0.9;
      g.position.y = 0.05 + (this.quiet ? 0 : Math.abs(Math.sin(this.time * 6)) * 0.35);
      g.rotation.y = this.quiet ? 0.5 : Math.sin(this.time * 2) * 0.7;
    } else g.visible = false;
  }

  animateChips(dt) {
    this.chipData.forEach((c, i) => {
      if (c.life > 0) {
        c.life -= dt; c.vy -= 13 * dt; c.x += c.vx * dt; c.y = Math.max(0.1, c.y + c.vy * dt); c.z += c.vz * dt;
        this.dummy.position.set(c.x, c.y, c.z); this.dummy.rotation.set(c.life * c.spin, c.life * 4, 0); this.dummy.scale.setScalar(Math.min(1, Math.max(0, c.life) * 2));
      } else this.dummy.scale.setScalar(0);
      this.dummy.updateMatrix();
      this.chips.setMatrixAt(i, this.dummy.matrix);
    });
    this.chips.instanceMatrix.needsUpdate = true;
  }
}
const BELTS = [[-6.7, -2.3], [2.3, 6.2]];
export const SUPPORT_NAMES = Object.fromEntries(Object.entries(SUPPORT).map(([k, v]) => [k, v.name]));
