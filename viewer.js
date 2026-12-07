import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

// ---------------------------------------------------------------- setup
const PLAN = window.PLAN;
const $ = (id) => document.getElementById(id);

function fatal(msg) {
  $('errorText').textContent = msg;
  $('error').classList.remove('hidden');
  $('start').classList.add('hidden');
  throw new Error(msg);
}
if (!PLAN || !Array.isArray(PLAN.walls)) fatal('Не найден план (plan.js).');

const params = new URLSearchParams(location.search);
const IS_TOUCH = params.has('touch') ||
  (matchMedia('(hover: none) and (pointer: coarse)').matches && 'ontouchstart' in window);
if (IS_TOUCH) document.body.classList.add('touch');

const H = PLAN.wallHeight ?? 4.5;
const T0 = PLAN.wallThickness ?? 0.2;
const EYE = 1.7;
const RADIUS = 0.28;
const WALK = 2.2, RUN = 5.0;
const DEG = Math.PI / 180;
const walls = PLAN.walls || [], openings = PLAN.openings || [], rooms = PLAN.rooms || [], equipment = PLAN.equipment || [];

// bounds
const B = { minX: Infinity, minZ: Infinity, maxX: -Infinity, maxZ: -Infinity };
const grow = (x, z) => { B.minX = Math.min(B.minX, x); B.maxX = Math.max(B.maxX, x); B.minZ = Math.min(B.minZ, z); B.maxZ = Math.max(B.maxZ, z); };
walls.forEach(w => { grow(...w.a); grow(...w.b); });
rooms.forEach(r => r.polygon.forEach(p => grow(...p)));
equipment.forEach(e => grow(e.x, e.z));
if (!isFinite(B.minX)) fatal('План пуст.');
const CX = (B.minX + B.maxX) / 2, CZ = (B.minZ + B.maxZ) / 2;
const SX = B.maxX - B.minX, SZ = B.maxZ - B.minZ;
const SPAN = Math.max(SX, SZ, 5);

$('planInfo').textContent =
  `Габариты ≈ ${SX.toFixed(1)} × ${SZ.toFixed(1)} м · высота стен ${H} м · помещений: ${rooms.length} · оборудование: ${equipment.length}`;

// renderer / scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, IS_TOUCH ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
$('app').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const SKY = 0xdde6ee;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, SPAN * 2.5, SPAN * 7);

const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, SPAN * 12);
camera.rotation.order = 'YXZ';

// lights
scene.add(new THREE.HemisphereLight(0xf4f8ff, 0x8a8478, 1.6));
scene.add(new THREE.AmbientLight(0xffffff, 0.35));
const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.position.set(CX - SPAN * 0.55, SPAN * 1.1, CZ - SPAN * 0.35);
sun.target.position.set(CX, 0, CZ);
sun.castShadow = true;
sun.shadow.mapSize.set(IS_TOUCH ? 2048 : 4096, IS_TOUCH ? 2048 : 4096);
const sc = sun.shadow.camera;
sc.left = -SPAN * 0.85; sc.right = SPAN * 0.85; sc.top = SPAN * 0.85; sc.bottom = -SPAN * 0.85;
sc.near = 1; sc.far = SPAN * 4;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

// ground
{
  const g = new THREE.Mesh(new THREE.PlaneGeometry(SPAN * 14, SPAN * 14),
    new THREE.MeshStandardMaterial({ color: 0xb9bab2, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.set(CX, -0.01, CZ); g.receiveShadow = true; g.name = 'ground';
  scene.add(g);
  const grid = new THREE.GridHelper(Math.ceil(SPAN * 3), Math.ceil(SPAN * 3), 0x888a84, 0x9fa19a);
  grid.material.transparent = true; grid.material.opacity = 0.25; grid.material.depthWrite = false;
  grid.position.set(Math.round(CX), -0.005, Math.round(CZ));
  scene.add(grid);
}

// ---------------------------------------------------------------- helpers
function tileTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 256, 256);
  // subtle concrete noise
  const img = g.getImageData(0, 0, 256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = 242 + Math.random() * 13;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = n;
  }
  g.putImageData(img, 0, 0);
  g.strokeStyle = 'rgba(0,0,0,0.13)'; g.lineWidth = 3; g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const TILE = tileTexture();

function wrapText(text, maxChars) {
  const words = String(text).split(/\s+/); const lines = []; let cur = '';
  for (const w of words) {
    if (cur && (cur + ' ' + w).length > maxChars) { lines.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w;
  }
  if (cur) lines.push(cur);
  return lines;
}

function makeLabel(text, { lineH = 0.5, maxChars = 16, bg = 'rgba(255,255,255,0.88)', color = '#17212b', bold = true } = {}) {
  const lines = wrapText(text, maxChars);
  const fs = 56, pad = 18, lh = fs * 1.18;
  const c = document.createElement('canvas'); const g = c.getContext('2d');
  const font = `${bold ? 600 : 500} ${fs}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
  g.font = font;
  const tw = Math.max(...lines.map(l => g.measureText(l).width));
  c.width = Math.ceil(tw + pad * 2); c.height = Math.ceil(lines.length * lh + pad * 2 - (lh - fs) * 0.5);
  g.font = font;
  const r = 22;
  g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 3; g.stroke();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'top';
  lines.forEach((l, i) => g.fillText(l, c.width / 2, pad + i * lh));
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4; tex.minFilter = THREE.LinearMipmapLinearFilter;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }));
  const h = lineH * (c.height / (lh + pad * 0.8));
  sp.userData.base = new THREE.Vector2(h * c.width / c.height, h);
  sp.scale.set(sp.userData.base.x, sp.userData.base.y, 1);
  sp.renderOrder = 10;
  return sp;
}

const shadowy = (o) => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

// collision rects: {cx, cz, ux, uz, hl, ht} — oriented rectangles in XZ
const colliders = [];
// minimap primitives
const mmWalls = [], mmWindows = [], mmDoors = [];

// ---------------------------------------------------------------- floors & ceilings
const PALETTE = ['#e9dfcc', '#d6e5d8', '#d9e2ef', '#efe0d6', '#e3def0', '#e9e7cf', '#d4e7e6', '#efd9df', '#dfe8cf'];
const floorGroup = new THREE.Group(), ceilGroup = new THREE.Group(), roomLabels = new THREE.Group();
scene.add(floorGroup, ceilGroup, roomLabels);
ceilGroup.visible = false;
const roomColors = [];

rooms.forEach((r, i) => {
  if (!r.polygon || r.polygon.length < 3) return;
  const shape = new THREE.Shape(r.polygon.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  const col = r.floorColor || PALETTE[i % PALETTE.length];
  roomColors.push(col);
  const floor = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: col, map: TILE, roughness: 0.92 }));
  floor.position.y = 0.004 + i * 0.0004; floor.receiveShadow = true; floor.userData.room = r;
  floorGroup.add(floor);

  const ceil = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 1, side: THREE.BackSide }));
  ceil.position.y = H; ceil.castShadow = false; ceil.receiveShadow = false;
  ceilGroup.add(ceil);

  const [lx, lz] = r.label || centroid(r.polygon);
  const lab = makeLabel(r.name || r.id, { lineH: 0.42, maxChars: 14 });
  lab.position.set(lx, 3.2, lz); lab.userData.kind = 'room';
  roomLabels.add(lab);
});

function centroid(poly) {
  let x = 0, z = 0; poly.forEach(p => { x += p[0]; z += p[1]; }); return [x / poly.length, z / poly.length];
}

// ---------------------------------------------------------------- walls
const wallGroup = new THREE.Group(); scene.add(wallGroup);
const MAT = {
  ext: new THREE.MeshStandardMaterial({ color: 0xeeebe4, roughness: 0.88 }),
  int: new THREE.MeshStandardMaterial({ color: 0xf7f5f1, roughness: 0.9 }),
  top: new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.8 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xbfe0f5, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide }),
  frame: new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.5, metalness: 0.4 }),
  door: new THREE.MeshStandardMaterial({ color: 0x7a5a3c, roughness: 0.7 }),
  gate: new THREE.MeshStandardMaterial({ color: 0xd6a21e, roughness: 0.6, metalness: 0.2 }),
};
const DEFAULTS = { door: { width: 1.0, height: 2.1, sill: 0 }, gate: { width: 3.0, height: 3.5, sill: 0 }, window: { width: 1.5, height: 1.2, sill: 0.9 } };

const boxGeo = new THREE.BoxGeometry(1, 1, 1);

function wallBox(w, s0, s1, y0, y1, t, side) {
  const L = s1 - s0, hgt = y1 - y0; if (L <= 0.001 || hgt <= 0.001) return;
  const m = new THREE.Mesh(boxGeo, [side, side, MAT.top, side, side, side]);
  m.scale.set(L, hgt, t);
  const s = (s0 + s1) / 2;
  m.position.set(w._ax + w._ux * s, (y0 + y1) / 2, w._az + w._uz * s);
  m.rotation.y = w._ang; m.castShadow = true; m.receiveShadow = true;
  wallGroup.add(m);
}
function addCollider(w, s0, s1, t) {
  const s = (s0 + s1) / 2;
  colliders.push({ cx: w._ax + w._ux * s, cz: w._az + w._uz * s, ux: w._ux, uz: w._uz, hl: (s1 - s0) / 2, ht: t / 2 });
}
function seg2d(w, s0, s1) { return [w._ax + w._ux * s0, w._az + w._uz * s0, w._ax + w._ux * s1, w._az + w._uz * s1]; }
function trim(w, s, y, len, hgt, t, mat, along = true) {
  // thin frame element: along wall (len along s) or vertical post
  const m = new THREE.Mesh(boxGeo, mat);
  m.scale.set(len, hgt, t);
  m.position.set(w._ax + w._ux * s, y, w._az + w._uz * s);
  m.rotation.y = w._ang; m.castShadow = true;
  wallGroup.add(m);
}

const wallById = {};
walls.forEach(w => {
  const [ax, az] = w.a, [bx, bz] = w.b;
  const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz);
  if (L < 1e-3) return;
  Object.assign(w, { _ax: ax, _az: az, _ux: dx / L, _uz: dz / L, _L: L, _ang: Math.atan2(-dz, dx) });
  wallById[w.id] = w;
  const t = w.thickness ?? T0;
  const side = w.kind === 'exterior' ? MAT.ext : MAT.int;
  const ext = t / 2;

  const ops = openings.filter(o => o.wall === w.id).map(o => {
    const d = DEFAULTS[o.type] || DEFAULTS.door;
    const width = o.width ?? d.width, height = o.height ?? d.height, sill = o.sill ?? d.sill;
    const s0 = Math.max(0, o.offset - width / 2), s1 = Math.min(L, o.offset + width / 2);
    return { type: o.type, s0, s1, sill, top: Math.min(H, sill + height) };
  }).filter(o => o.s1 - o.s0 > 0.05).sort((p, q) => p.s0 - q.s0);

  let cur = -ext;
  const end = L + ext;
  const solid = (s0, s1) => {
    if (s1 - s0 <= 0.001) return;
    wallBox(w, s0, s1, 0, H, t, side); addCollider(w, s0, s1, t);
    mmWalls.push({ seg: seg2d(w, Math.max(0, s0), Math.min(L, s1)), t });
  };
  for (const o of ops) {
    if (o.s0 < cur) o.s0 = cur;            // overlapping openings: merge
    if (o.s1 <= o.s0) continue;
    solid(cur, o.s0);
    wallBox(w, o.s0, o.s1, 0, o.sill, t, side);
    wallBox(w, o.s0, o.s1, o.top, H, t, side);
    const wdt = o.s1 - o.s0, mid = (o.s0 + o.s1) / 2, oh = o.top - o.sill;
    if (o.type === 'window') {
      addCollider(w, o.s0, o.s1, t);
      mmWindows.push({ seg: seg2d(w, o.s0, o.s1), t });
      const g = new THREE.Mesh(boxGeo, MAT.glass);
      g.scale.set(wdt, oh, 0.02); g.position.set(w._ax + w._ux * mid, o.sill + oh / 2, w._az + w._uz * mid);
      g.rotation.y = w._ang; g.renderOrder = 5; wallGroup.add(g);
      const ft = Math.min(t + 0.02, 0.12), fw = 0.05;
      trim(w, mid, o.sill + fw / 2, wdt, fw, ft, MAT.frame);
      trim(w, mid, o.top - fw / 2, wdt, fw, ft, MAT.frame);
      trim(w, o.s0 + fw / 2, o.sill + oh / 2, fw, oh, ft, MAT.frame);
      trim(w, o.s1 - fw / 2, o.sill + oh / 2, fw, oh, ft, MAT.frame);
      if (wdt > 1.2) trim(w, mid, o.sill + oh / 2, fw * 0.8, oh, ft, MAT.frame);
    } else {
      mmDoors.push({ seg: seg2d(w, o.s0, o.s1), type: o.type, t });
      const mat = o.type === 'gate' ? MAT.gate : MAT.door;
      const ft = t + 0.04, fw = o.type === 'gate' ? 0.12 : 0.07;
      trim(w, o.s0 + fw / 2, o.top / 2, fw, o.top, ft, mat);
      trim(w, o.s1 - fw / 2, o.top / 2, fw, o.top, ft, mat);
      trim(w, mid, o.top - fw / 2, wdt, fw, ft, mat);
    }
    cur = o.s1;
  }
  solid(cur, end);
});

// ---------------------------------------------------------------- equipment
const eqGroup = new THREE.Group(), eqLabels = new THREE.Group();
scene.add(eqGroup, eqLabels);
const M = (color, rough = 0.6, metal = 0.1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
const EQM = {
  steel: M(0xbcc3ca, 0.32, 0.75), dark: M(0x4a525c, 0.5, 0.5), oven: M(0x6b7783, 0.45, 0.55),
  orange: M(0xe07b28, 0.55, 0.2), blue: M(0x2f6db5, 0.5, 0.3), booth: M(0x8aa7bf, 0.55, 0.3),
  white: M(0xf1f2f3, 0.35, 0.05), concrete: M(0x8f8e88, 0.95, 0), rack: M(0xd9822b, 0.5, 0.3),
  shelf: M(0x8b9097, 0.6, 0.4), cabinet: M(0xc8ccd2, 0.45, 0.35), green: M(0x4f8f5a, 0.5, 0.2),
  generic: M(0xa3aab3, 0.6, 0.2), glassDark: M(0x2c3e50, 0.15, 0.3),
};
const cyl = (r, h, mat, seg = 32) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat);
const box = (w, h, d, mat) => { const m = new THREE.Mesh(boxGeo, mat); m.scale.set(w, h, d); return m; };
const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

const isMark = (e) => (e.h ?? 1.5) < 0.15;              // painted floor zone, not a solid object
const isRound = (e) => ['tank', 'mixer', 'septic', 'sink'].includes(e.kind) && Math.max(e.w || 1, e.d || 1) / Math.min(e.w || 1, e.d || 1) < 1.35;

function floorMark(e) {
  const w = e.w || 1, d = e.d || 1, ppm = 96;
  const c = document.createElement('canvas');
  c.width = Math.min(2048, Math.ceil(w * ppm)); c.height = Math.min(2048, Math.ceil(d * ppm));
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(240,190,40,0.16)'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(225,165,20,0.95)'; g.lineWidth = 9; g.setLineDash([36, 22]);
  g.strokeRect(6, 6, c.width - 12, c.height - 12);
  if (e.name) { // name painted on the floor, along the longer side
    g.save(); g.translate(c.width / 2, c.height / 2);
    const vertical = c.height > c.width * 1.2; if (vertical) g.rotate(-Math.PI / 2);
    const L = vertical ? c.height : c.width, S = vertical ? c.width : c.height;
    const lines = wrapText(e.name, L / S > 3 ? 40 : 16);
    let fs = Math.min(S * 0.5 / lines.length, 0.45 * ppm);
    g.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`;
    const tw = Math.max(...lines.map(l => g.measureText(l).width));
    if (tw > L * 0.86) { fs *= L * 0.86 / tw; g.font = `600 ${fs}px system-ui, -apple-system, Segoe UI, Roboto, Arial, sans-serif`; }
    g.fillStyle = 'rgba(150,105,0,0.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => g.fillText(l, 0, (i - (lines.length - 1) / 2) * fs * 1.15));
    g.restore();
  }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.receiveShadow = true; m.renderOrder = 2;
  return m;
}

function buildEquipment(e) {
  const g = new THREE.Group();
  const w = e.w || 1, d = e.d || 1, h = e.h || 1.5, r = Math.min(w, d) / 2;
  const elongated = !isRound(e) && ['tank', 'mixer'].includes(e.kind);
  const kind = isMark(e) ? 'mark' : (e.kind === 'tank' && elongated ? (h > 1.5 ? 'tankframe' : 'bath') : e.kind);
  switch (kind) {
    case 'mark': g.add(floorMark(e)); break;
    case 'bath': { // e.g. phosphating line: a row of rectangular baths
      const n = Math.max(1, Math.round(Math.max(w, d) / 1.3)), along = w >= d;
      const L = Math.max(w, d), Wd = Math.min(w, d), seg = L / n;
      for (let i = 0; i < n; i++) {
        const off = -L / 2 + seg * (i + 0.5);
        const bw = along ? seg * 0.94 : Wd, bd = along ? Wd : seg * 0.94;
        const x = along ? off : 0, z = along ? 0 : off;
        g.add(at(box(bw, h * 0.92, bd, EQM.steel), x, h * 0.46, z));
        g.add(at(box(bw * 0.86, 0.02, bd * 0.8, M(0x5f9fb8, 0.1, 0.1)), x, h * 0.92 + 0.005, z));
        g.add(at(box(bw, 0.06, bd, EQM.dark), x, h * 0.95, z));
      }
      break;
    }
    case 'tankframe': { // elongated dissolver: vessel on a frame + drive box
      const along = w >= d, L = Math.max(w, d), vr = Math.min(w, d) * 0.45, vh = h * 0.6;
      g.add(at(box(w, 0.12, d, EQM.dark), 0, 0.06, 0));
      const vx = along ? -L / 2 + vr * 1.1 : 0, vz = along ? 0 : -L / 2 + vr * 1.1;
      g.add(at(cyl(vr, vh, EQM.steel), vx, 0.12 + vh / 2, vz));
      g.add(at(cyl(vr * 1.05, 0.05, EQM.dark), vx, 0.12 + vh, vz));
      const cx2 = along ? L / 2 - 0.3 : 0, cz2 = along ? 0 : L / 2 - 0.3;
      g.add(at(box(along ? 0.4 : Math.min(w, d) * 0.6, h, along ? Math.min(w, d) * 0.6 : 0.4, EQM.blue), cx2, h / 2, cz2));
      const arm = box(along ? Math.abs(cx2 - vx) + 0.2 : 0.25, 0.25, along ? 0.25 : Math.abs(cz2 - vz) + 0.2, EQM.blue);
      g.add(at(arm, (cx2 + vx) / 2, h - 0.12, (cz2 + vz) / 2));
      g.add(at(cyl(0.15, 0.4, EQM.blue, 16), vx, h + 0.08, vz));
      g.add(at(cyl(0.03, h - 0.3, EQM.steel, 8), vx, 0.3 + (h - 0.3) / 2, vz));
      break;
    }
    case 'oven': {
      g.add(at(box(w, h, d, EQM.oven), 0, h / 2, 0));
      g.add(at(box(w * 0.92, h * 0.08, d * 1.02, EQM.dark), 0, h * 0.06, 0));
      g.add(at(box(w * 0.8, h * 0.62, 0.04, EQM.dark), 0, h * 0.5, d / 2 + 0.02));
      g.add(at(box(w * 0.18, h * 0.3, 0.05, EQM.orange), w * 0.38, h * 0.6, d / 2 + 0.03));
      g.add(at(cyl(Math.min(0.18, r * 0.3), 1.2, EQM.steel, 16), -w * 0.3, h + 0.6, -d * 0.25));
      break;
    }
    case 'tank': {
      const legH = h * 0.18, bodyH = h * 0.7;
      for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) g.add(at(cyl(0.04, legH, EQM.dark, 8), sx * r * 0.65, legH / 2, sz * r * 0.65));
      g.add(at(cyl(r, bodyH, EQM.steel), 0, legH + bodyH / 2, 0));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2), EQM.steel);
      dome.scale.y = (h - legH - bodyH) / r; g.add(at(dome, 0, legH + bodyH, 0));
      break;
    }
    case 'mixer': {
      const bodyH = h * 0.55;
      if (elongated) g.add(at(box(w, 0.1, d, EQM.dark), 0, 0.05, 0));
      g.add(at(cyl(r * 0.85, bodyH, EQM.steel), 0, bodyH / 2, 0));
      g.add(at(cyl(r * 0.88, 0.05, EQM.dark), 0, bodyH, 0));
      g.add(at(box(0.18, h, 0.18, EQM.blue), -r * 0.95, h / 2, 0));        // column
      g.add(at(box(r * 1.3, 0.22, 0.32, EQM.blue), -r * 0.35, h - 0.11, 0)); // arm
      g.add(at(cyl(0.16, 0.42, EQM.blue, 16), 0, h + 0.1, 0));               // motor
      g.add(at(cyl(0.03, h - bodyH * 0.4, EQM.steel, 8), 0, bodyH * 0.4 + (h - bodyH * 0.4) / 2, 0)); // shaft
      break;
    }
    case 'booth': {
      g.add(at(box(w, h, d, EQM.booth), 0, h / 2, 0));
      g.add(at(box(w * 0.4, h * 0.25, 0.04, EQM.glassDark), 0, h * 0.62, d / 2 + 0.02));
      g.add(at(box(w * 1.02, 0.1, d * 1.02, EQM.dark), 0, h + 0.05, 0));
      g.add(at(cyl(0.2, 0.8, EQM.steel, 16), w * 0.3, h + 0.4, 0));
      break;
    }
    case 'rack': {
      const levels = Math.max(2, Math.round(h / 0.6));
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.add(at(box(0.06, h, 0.06, EQM.rack), sx * (w / 2 - 0.03), h / 2, sz * (d / 2 - 0.03)));
      for (let i = 0; i <= levels; i++) {
        const y = 0.12 + i * (h - 0.16) / levels;
        g.add(at(box(w, 0.04, d, EQM.shelf), 0, y, 0));
        if (i < levels) for (let k = 0; k < 2; k++) {
          const bw = Math.min(w, d) * 0.7;
          g.add(at(box(bw * 0.8, 0.28, bw * 0.8, M(0xc9a777, 0.9, 0)), (w > d ? (k - 0.5) * w * 0.45 : 0), y + 0.16, (w > d ? 0 : (k - 0.5) * d * 0.45)));
        }
      }
      break;
    }
    case 'cabinet': {
      g.add(at(box(w, h, d, EQM.cabinet), 0, h / 2, 0));
      g.add(at(box(0.01, h * 0.9, d * 0.01 + 0.01, EQM.dark), 0, h / 2, d / 2 + 0.005));
      g.add(at(box(w * 0.2, w * 0.2, 0.02, M(0xf2c200, 0.5, 0)), 0, h * 0.75, d / 2 + 0.012));
      break;
    }
    case 'compressor': {
      const baseH = h * 0.45;
      g.add(at(box(w, baseH, d, EQM.blue), 0, baseH / 2, 0));
      const tr = Math.min(d, h - baseH) * 0.45;
      const tank = cyl(tr, w * 0.9, EQM.green, 24); tank.rotation.z = Math.PI / 2;
      g.add(at(tank, 0, baseH + tr, 0));
      break;
    }
    case 'sink': {
      const ch = Math.min(h, 0.85);
      if (Math.abs(w - d) < 0.15) {
        g.add(at(cyl(r, ch, EQM.white), 0, ch / 2, 0));
        g.add(at(cyl(r * 0.75, 0.04, EQM.steel), 0, ch + 0.005, 0));
      } else {
        g.add(at(box(w, ch, d, EQM.white), 0, ch / 2, 0));
        g.add(at(box(w * 0.7, 0.04, d * 0.6, EQM.steel), 0, ch + 0.005, 0));
      }
      g.add(at(cyl(0.02, 0.3, EQM.steel, 8), 0, ch + 0.15, -r * 0.7));
      break;
    }
    case 'septic': {
      const sh = Math.max(0.2, Math.min(h, 0.6));
      g.add(at(cyl(r, sh, EQM.concrete), 0, sh / 2, 0));
      g.add(at(cyl(Math.min(0.35, r * 0.35), 0.06, EQM.dark, 24), 0, sh + 0.03, 0));
      break;
    }
    default: {
      g.add(at(box(w, h, d, EQM.generic), 0, h / 2, 0));
      g.add(at(box(w * 1.01, 0.06, d * 1.01, EQM.dark), 0, h, 0));
    }
  }
  const rot = (e.rotation || 0) * DEG;
  g.position.set(e.x, 0, e.z); g.rotation.y = rot;
  g.userData.eq = e;
  eqGroup.add(shadowy(g));
  if (kind === 'mark') g.traverse(m => { m.castShadow = false; });

  // collider (local x axis after rotation: (cos, -sin))
  const ux = Math.cos(rot), uz = -Math.sin(rot);
  const eh = e.kind === 'septic' ? 0.6 : h;
  if (kind !== 'mark') colliders.push({ cx: e.x, cz: e.z, ux, uz, hl: w / 2, ht: d / 2, round: isRound(e) ? r : 0 });

  if (e.name && kind !== 'mark') {
    const lab = makeLabel(e.name, { lineH: 0.2, maxChars: 18, bg: 'rgba(30,40,52,0.82)', color: '#ffffff', bold: false });
    lab.position.set(e.x, eh + (e.kind === 'oven' ? 1.6 : 0.5), e.z); lab.userData.kind = 'eq';
    eqLabels.add(lab);
  }
}
equipment.forEach(buildEquipment);

// ---------------------------------------------------------------- player marker (bird's-eye)
const marker = new THREE.Group();
{
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.2, 4, 12), M(0xe5402a, 0.5, 0.1));
  body.position.y = 0.85; marker.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 16), M(0xe5402a, 0.5, 0.1));
  nose.rotation.x = -Math.PI / 2; nose.position.set(0, 1.45, -0.45); marker.add(nose);
  shadowy(marker); marker.visible = false; scene.add(marker);
}

// ---------------------------------------------------------------- collision
function resolve(p) {
  for (let it = 0; it < 4; it++) {
    let moved = false;
    for (const c of colliders) {
      const dx = p.x - c.cx, dz = p.z - c.cz;
      if (c.round) {
        const dist = Math.hypot(dx, dz), min = c.round + RADIUS;
        if (dist < min) {
          const nx = dist > 1e-6 ? dx / dist : 1, nz = dist > 1e-6 ? dz / dist : 0;
          p.x = c.cx + nx * min; p.z = c.cz + nz * min; moved = true;
        }
        continue;
      }
      if (Math.abs(dx) > c.hl + c.ht + RADIUS + 0.1 && Math.abs(dz) > c.hl + c.ht + RADIUS + 0.1) continue;
      const lu = dx * c.ux + dz * c.uz, lv = -dx * c.uz + dz * c.ux;
      const cu = Math.max(-c.hl, Math.min(c.hl, lu)), cv = Math.max(-c.ht, Math.min(c.ht, lv));
      let du = lu - cu, dv = lv - cv; const d2 = du * du + dv * dv;
      if (d2 >= RADIUS * RADIUS) continue;
      let push;
      if (d2 > 1e-10) { const dd = Math.sqrt(d2); du /= dd; dv /= dd; push = RADIUS - dd; }
      else { // centre inside the rectangle: exit along the shallowest axis
        const pu = c.hl - Math.abs(lu), pv = c.ht - Math.abs(lv);
        if (pu < pv) { du = Math.sign(lu) || 1; dv = 0; push = pu + RADIUS; } else { du = 0; dv = Math.sign(lv) || 1; push = pv + RADIUS; }
      }
      p.x += (du * c.ux - dv * c.uz) * push;
      p.z += (du * c.uz + dv * c.ux) * push;
      moved = true;
    }
    if (!moved) break;
  }
}

function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function roomAt(x, z) {
  let best = null, bestA = Infinity;
  for (const r of rooms) if (r.polygon && pointInPoly(x, z, r.polygon)) {
    const a = Math.abs(r.polygon.reduce((s, p, i, arr) => { const q = arr[(i + 1) % arr.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
    if (a < bestA) { bestA = a; best = r; }
  }
  return best;
}

// ---------------------------------------------------------------- controls & state
const plc = new PointerLockControls(camera, renderer.domElement);
const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enabled = false; orbit.enableDamping = true; orbit.dampingFactor = 0.08;
orbit.maxPolarAngle = Math.PI * 0.47; orbit.minDistance = 3; orbit.maxDistance = SPAN * 4;
orbit.target.set(CX, 0, CZ); orbit.screenSpacePanning = false;

const sp = PLAN.spawn || {};
const firstLabel = rooms[0] ? (rooms[0].label || centroid(rooms[0].polygon)) : [CX, CZ];
const player = { x: sp.x ?? firstLabel[0], z: sp.z ?? firstLabel[1], vx: 0, vz: 0 };
let walkQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.05, (sp.yaw || 0) * DEG, 0, 'YXZ'));
resolve(player);

const state = { mode: 'intro', tween: null, labels: true, map: true, lockFailed: false };
const keys = new Set();
const joy = { x: 0, y: 0, id: null };

function orbitPose() {
  const k = camera.aspect < 1.2 ? Math.min(2.2, 1.0 / camera.aspect) : 1; // fit narrow/portrait screens
  const pos = new THREE.Vector3(CX + SPAN * 0.1 * k, SPAN * 0.78 * k, CZ + SPAN * 0.62 * k);
  const tmp = new THREE.PerspectiveCamera(); tmp.position.copy(pos); tmp.lookAt(CX, 0, CZ);
  return { pos, quat: tmp.quaternion.clone() };
}
function tweenTo(pos, quat, dur, done) {
  state.tween = { p0: camera.position.clone(), q0: camera.quaternion.clone(), p1: pos, q1: quat, t: 0, dur, done };
}

function setLabelMode(orbitMode) {
  roomLabels.children.forEach(l => {
    const k = orbitMode ? 2.4 : 1; l.scale.set(l.userData.base.x * k, l.userData.base.y * k, 1);
    l.position.y = orbitMode ? H + 1.2 : 3.2;
  });
  eqLabels.children.forEach(l => { const k = orbitMode ? 2.2 : 1; l.scale.set(l.userData.base.x * k, l.userData.base.y * k, 1); });
}

function enterWalk(lock = true) {
  if (lock && !IS_TOUCH && !state.lockFailed) plc.lock();
  if (state.mode === 'walk') return;
  state.mode = 'walk';
  orbit.enabled = false; orbit.autoRotate = false;
  document.body.classList.remove('orbit');
  $('btnMode').textContent = 'Вид сверху';
  marker.visible = false;
  setLabelMode(false);
  updateUI();
  tweenTo(new THREE.Vector3(player.x, EYE, player.z), walkQuat.clone(), 0.9);
}

function enterOrbit() {
  if (state.mode === 'walk') walkQuat.copy(camera.quaternion);
  const fromWalk = state.mode === 'walk';
  state.mode = 'orbit';
  if (plc.isLocked) plc.unlock();
  document.body.classList.add('orbit');
  $('btnMode').textContent = 'От первого лица';
  marker.visible = true;
  setLabelMode(true);
  updateUI();
  if (fromWalk) {
    const p = orbitPose();
    orbit.target.set(CX, 0, CZ);
    tweenTo(p.pos, p.quat, 0.9, () => { orbit.enabled = true; orbit.update(); });
  } else { orbit.enabled = true; }
}
function toggleMode() { state.mode === 'walk' ? enterOrbit() : enterWalk(); }

function teleport(x, z) {
  const p = { x, z }; resolve(p);
  player.x = p.x; player.z = p.z; player.vx = player.vz = 0;
  if (state.mode === 'walk' && !state.tween) camera.position.set(player.x, EYE, player.z);
}

// intro: orbit pose with slow auto-rotate behind the start card
{
  const p = orbitPose(); camera.position.copy(p.pos); camera.quaternion.copy(p.quat);
  orbit.enabled = true; orbit.autoRotate = true; orbit.autoRotateSpeed = 0.6; orbit.update();
  marker.visible = true; setLabelMode(true); document.body.classList.add('orbit');
}

function closeStart() { $('start').classList.add('hidden'); $('hud').classList.remove('hidden'); }
$('btnEnter').addEventListener('click', () => { closeStart(); orbit.autoRotate = false; state.mode = 'orbit'; enterWalk(true); });
$('btnTop').addEventListener('click', () => { closeStart(); orbit.autoRotate = false; state.mode = 'intro'; enterOrbit(); });

$('btnMode').addEventListener('click', (e) => { e.currentTarget.blur(); toggleMode(); });
$('btnCeil').addEventListener('click', (e) => { e.currentTarget.blur(); toggleCeil(); });
$('btnLabels').addEventListener('click', (e) => { e.currentTarget.blur(); toggleLabels(); });
$('btnMap').addEventListener('click', (e) => { e.currentTarget.blur(); toggleMap(); });
$('btnHelp').addEventListener('click', (e) => { e.currentTarget.blur(); toggleHelp(); });
function toggleCeil() { ceilGroup.visible = !ceilGroup.visible; $('btnCeil').classList.toggle('on', ceilGroup.visible); }
function toggleLabels() { state.labels = !state.labels; roomLabels.visible = eqLabels.visible = state.labels; $('btnLabels').classList.toggle('on', state.labels); }
function toggleMap() { state.map = !state.map; $('minimap').classList.toggle('hidden', !state.map); $('btnMap').classList.toggle('on', state.map); }
function toggleHelp() { $('helpBox').classList.toggle('hidden'); $('btnHelp').classList.toggle('on', !$('helpBox').classList.contains('hidden')); }
if (!IS_TOUCH) toggleHelp(); // help card visible by default on desktop

function updateUI() {
  const walk = state.mode === 'walk';
  $('lockHint').classList.toggle('hidden', !(walk && !IS_TOUCH && !plc.isLocked && !state.lockFailed));
  $('joy').classList.toggle('hidden', !(walk && IS_TOUCH));
}
plc.addEventListener('lock', updateUI);
plc.addEventListener('unlock', updateUI);
document.addEventListener('pointerlockerror', () => { state.lockFailed = true; updateUI(); });

// keyboard (KeyboardEvent.code → independent of RU/EN layout)
addEventListener('keydown', (e) => {
  if ($('hud').classList.contains('hidden')) {
    if (e.code === 'Enter') $('btnEnter').click();
    return;
  }
  switch (e.code) {
    case 'Tab': case 'KeyV': e.preventDefault(); if (!e.repeat) toggleMode(); return;
    case 'KeyC': if (!e.repeat) toggleCeil(); return;
    case 'KeyL': if (!e.repeat) toggleLabels(); return;
    case 'KeyM': if (!e.repeat) toggleMap(); return;
    case 'KeyH': case 'F1': e.preventDefault(); if (!e.repeat) toggleHelp(); return;
  }
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

// mouse / touch on the canvas
const canvas = renderer.domElement;
const look = { id: null, x: 0, y: 0 };
canvas.addEventListener('pointerdown', (e) => {
  if (state.mode !== 'walk') return;
  if (e.pointerType === 'mouse' && !IS_TOUCH && !state.lockFailed) { if (!plc.isLocked) plc.lock(); return; }
  if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerId !== look.id || state.mode !== 'walk' || state.tween) return;
  const k = e.pointerType === 'mouse' ? 0.004 : 0.006;
  rotateView(-(e.clientX - look.x) * k, -(e.clientY - look.y) * k);
  look.x = e.clientX; look.y = e.clientY;
});
const endLook = (e) => { if (e.pointerId === look.id) look.id = null; };
canvas.addEventListener('pointerup', endLook); canvas.addEventListener('pointercancel', endLook);

function rotateView(dyaw, dpitch) {
  const eu = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ');
  eu.y += dyaw; eu.x = Math.max(-1.45, Math.min(1.45, eu.x + dpitch)); eu.z = 0;
  camera.quaternion.setFromEuler(eu);
}

// double click on the floor in bird's-eye → walk there
const ray = new THREE.Raycaster();
canvas.addEventListener('dblclick', (e) => {
  if (state.mode !== 'orbit' || state.tween) return;
  const ndc = new THREE.Vector2(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(floorGroup.children, false)[0];
  if (!hit) return;
  const dir = new THREE.Vector3(); camera.getWorldDirection(dir);
  walkQuat.setFromEuler(new THREE.Euler(-0.05, Math.atan2(-dir.x, -dir.z), 0, 'YXZ'));
  teleport(hit.point.x, hit.point.z);
  enterWalk(true);
});

// joystick
const joyEl = $('joy'), knob = $('joyKnob');
function joyMove(e) {
  const r = joyEl.getBoundingClientRect(), R = r.width / 2;
  let dx = e.clientX - (r.left + R), dy = e.clientY - (r.top + R);
  const l = Math.hypot(dx, dy), max = R * 0.7;
  if (l > max) { dx *= max / l; dy *= max / l; }
  knob.style.transform = `translate(${dx}px, ${dy}px)`;
  joy.x = dx / max; joy.y = -dy / max;
}
joyEl.addEventListener('pointerdown', (e) => { joy.id = e.pointerId; joyEl.setPointerCapture(e.pointerId); joyMove(e); e.preventDefault(); });
joyEl.addEventListener('pointermove', (e) => { if (e.pointerId === joy.id) joyMove(e); });
const joyEnd = (e) => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; };
joyEl.addEventListener('pointerup', joyEnd); joyEl.addEventListener('pointercancel', joyEnd);

// ---------------------------------------------------------------- minimap
const mm = $('minimap'), mmCtx = mm.getContext('2d');
const mmStatic = document.createElement('canvas');
const MMV = { s: 1, pad: 10, w: 0, h: 0 };
function mmXY(x, z) { return [MMV.pad + (x - B.minX) * MMV.s, MMV.pad + (z - B.minZ) * MMV.s]; }
function layoutMinimap() {
  const maxW = innerWidth < 640 ? 140 : 230, maxH = innerWidth < 640 ? 170 : 300;
  MMV.s = Math.min((maxW - 2 * MMV.pad) / Math.max(SX, 1), (maxH - 2 * MMV.pad) / Math.max(SZ, 1));
  MMV.w = Math.round(SX * MMV.s + 2 * MMV.pad); MMV.h = Math.round(SZ * MMV.s + 2 * MMV.pad);
  const dpr = Math.min(devicePixelRatio, 2);
  for (const c of [mm, mmStatic]) { c.width = MMV.w * dpr; c.height = MMV.h * dpr; }
  mm.style.width = MMV.w + 'px'; mm.style.height = MMV.h + 'px';
  const g = mmStatic.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, MMV.w, MMV.h);
  rooms.forEach((r, i) => {
    if (!r.polygon) return;
    g.beginPath(); r.polygon.forEach((p, k) => { const [x, y] = mmXY(...p); k ? g.lineTo(x, y) : g.moveTo(x, y); });
    g.closePath(); g.fillStyle = r.floorColor || PALETTE[i % PALETTE.length]; g.fill();
  });
  g.fillStyle = 'rgba(80,88,98,0.55)';
  equipment.forEach(e => {
    g.save(); const [x, y] = mmXY(e.x, e.z); g.translate(x, y); g.rotate(-(e.rotation || 0) * DEG);
    const w = (e.w || 1) * MMV.s, d = (e.d || 1) * MMV.s;
    if (isMark(e)) { g.setLineDash([3, 2]); g.strokeStyle = 'rgba(225,165,20,0.95)'; g.lineWidth = 1; g.strokeRect(-w / 2, -d / 2, w, d); g.setLineDash([]); }
    else if (isRound(e)) { g.beginPath(); g.arc(0, 0, Math.min(w, d) / 2, 0, Math.PI * 2); g.fill(); }
    else g.fillRect(-w / 2, -d / 2, w, d);
    g.restore();
  });
  g.lineCap = 'butt';
  const line = (seg, color, wdt) => { const [x1, y1] = mmXY(seg[0], seg[1]), [x2, y2] = mmXY(seg[2], seg[3]); g.strokeStyle = color; g.lineWidth = wdt; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  mmWalls.forEach(w => line(w.seg, '#2b323b', Math.max(1.5, w.t * MMV.s)));
  mmWindows.forEach(w => line(w.seg, '#4aa3df', Math.max(1.5, w.t * MMV.s)));
  mmDoors.forEach(w => line(w.seg, w.type === 'gate' ? 'rgba(214,162,30,0.6)' : 'rgba(122,90,60,0.35)', Math.max(1, w.t * MMV.s * 0.6)));
}
layoutMinimap();

function drawMinimap() {
  if (!state.map) return;
  const dpr = mm.width / MMV.w;
  mmCtx.setTransform(1, 0, 0, 1, 0, 0); mmCtx.clearRect(0, 0, mm.width, mm.height);
  mmCtx.drawImage(mmStatic, 0, 0);
  mmCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const [x, y] = mmXY(player.x, player.z);
  const q = state.mode === 'walk' ? camera.quaternion : walkQuat;
  const yaw = new THREE.Euler().setFromQuaternion(q, 'YXZ').y;
  const a = Math.atan2(-Math.cos(yaw), -Math.sin(yaw)); // screen angle of forward vector (-sin, -cos)
  mmCtx.fillStyle = 'rgba(229,64,42,0.22)';
  mmCtx.beginPath(); mmCtx.moveTo(x, y); mmCtx.arc(x, y, 26, a - 0.6, a + 0.6); mmCtx.closePath(); mmCtx.fill();
  mmCtx.fillStyle = '#e5402a'; mmCtx.strokeStyle = '#fff'; mmCtx.lineWidth = 2;
  mmCtx.beginPath(); mmCtx.arc(x, y, 5, 0, Math.PI * 2); mmCtx.fill(); mmCtx.stroke();
}
mm.addEventListener('pointerdown', (e) => {
  e.stopPropagation();
  const r = mm.getBoundingClientRect();
  const x = B.minX + (e.clientX - r.left - MMV.pad) / MMV.s, z = B.minZ + (e.clientY - r.top - MMV.pad) / MMV.s;
  teleport(x, z);
  if (state.mode !== 'walk') enterWalk(!IS_TOUCH);
});

// ---------------------------------------------------------------- loop
const clock = new THREE.Clock();
const fwdV = new THREE.Vector3(), rightV = new THREE.Vector3();
let lastRoom = undefined;

function step(dt) {
  if (state.tween) {
    const tw = state.tween; tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    camera.position.lerpVectors(tw.p0, tw.p1, e);
    camera.quaternion.slerpQuaternions(tw.q0, tw.q1, e);
    if (k >= 1) { state.tween = null; tw.done && tw.done(); }
    return;
  }
  if (state.mode === 'walk') {
    let f = 0, s = 0, turn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) s += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) s -= 1;
    if (keys.has('KeyQ')) turn += 1;
    if (keys.has('KeyE')) turn -= 1;
    f += joy.y; s += joy.x;
    if (turn) rotateView(turn * 1.8 * dt, 0);
    const yaw = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ').y;
    fwdV.set(-Math.sin(yaw), 0, -Math.cos(yaw)); rightV.set(Math.cos(yaw), 0, -Math.sin(yaw));
    let tx = fwdV.x * f + rightV.x * s, tz = fwdV.z * f + rightV.z * s;
    const len = Math.hypot(tx, tz);
    const speed = (keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.95) ? RUN : WALK;
    if (len > 1) { tx /= len; tz /= len; }
    tx *= speed; tz *= speed;
    const a = 1 - Math.exp(-12 * dt);
    player.vx += (tx - player.vx) * a; player.vz += (tz - player.vz) * a;
    const dist = Math.hypot(player.vx, player.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.08));
    for (let i = 0; i < n; i++) { player.x += player.vx * dt / n; player.z += player.vz * dt / n; resolve(player); }
    const bob = Math.hypot(player.vx, player.vz) > 0.3 ? Math.sin(performance.now() / 160) * 0.025 : 0;
    camera.position.set(player.x, EYE + bob, player.z);
  } else {
    orbit.update();
    marker.position.set(player.x, 0, player.z);
    marker.rotation.y = new THREE.Euler().setFromQuaternion(walkQuat, 'YXZ').y;
  }
}

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt);
  // fade room labels that are right overhead in walk mode
  if (state.mode === 'walk') for (const l of roomLabels.children) {
    const dd = Math.hypot(l.position.x - camera.position.x, l.position.z - camera.position.z);
    l.material.opacity = Math.max(0, Math.min(1, (dd - 1.5) / 3));
  } else for (const l of roomLabels.children) l.material.opacity = 1;
  // cap on-screen label size at close range in walk mode (keep angular size constant below dMin)
  if (state.mode === 'walk') {
    for (const [grp, dMin] of [[roomLabels, 7], [eqLabels, 3]]) for (const l of grp.children) {
      const dist = l.position.distanceTo(camera.position), k = Math.min(1, dist / dMin);
      l.scale.set(l.userData.base.x * k, l.userData.base.y * k, 1);
      if (grp === eqLabels) l.material.opacity = Math.max(0, Math.min(1, (dist - 1.2) / 1.5));
    }
  } else for (const l of eqLabels.children) l.material.opacity = 1;
  const r = roomAt(player.x, player.z);
  if (r !== lastRoom) { lastRoom = r; $('room').textContent = r ? (r.name || r.id) : ''; }
  renderer.render(scene, camera);
  drawMinimap();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); layoutMinimap();
});

// debug / test hook
window.__viewer = { THREE, scene, camera, player, state, colliders, enterWalk, enterOrbit, teleport, keys, roomAt };
