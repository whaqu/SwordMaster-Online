// 작업실 — 1인칭으로 걸어 다니며 직접 조작 (보내준 영상 구조 참고)
//  북쪽: 룬 받침 위 모루 강화대 + 뒤에 세운 확률판, 작업대·공구, 화로(숯·불꽃), 담금질 통, 달력
//  서쪽: 쇠창살 상납 창문(붉은 눈) — 매일 기본검 3자루를 던져 줌 · 상납대(여러 자루) · 상납의 종 · 빚 장부 · 실패 문양 3개
//  동쪽: 금테 초록 진열장 = 오늘의 상점(매일 3품목) / 3일마다 사신 상인이 물건을 손에 들고 찾아옴
//  남쪽: 섬으로 나가는 문 + 벽 검 진열대(3칸)
// 조작: 클릭 = 망치질 · E = 검 줍기/놓기(강화대·진열대·상납대·바닥), 종, 구매, 수정구슬, 도감, 문
import * as THREE from 'three';
import * as D from './data.js';
import { buildSword, disposeObject } from './sword.js';
import { itemMesh, buildReaper, flameSprite } from './props.js';

const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
const TAU = Math.PI * 2;

function board(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return { t, redraw: (...a) => { draw(c.getContext('2d'), w, h, ...a); t.needsUpdate = true; } };
}
function tex(size, draw, rx = 1, ry = 1) {
  const b = board(size, size, draw);
  b.redraw();
  b.t.wrapS = b.t.wrapT = THREE.RepeatWrapping;
  b.t.repeat.set(rx, ry);
  return b.t;
}
const brick = (seed, hue, light) => (g, w, h) => {
  const rnd = D.mulberry32(seed), rows = 8, bh = h / rows, bw = w / 4;
  g.fillStyle = '#140c07'; g.fillRect(0, 0, w, h);
  for (let r = 0; r < rows; r++) for (let i = -1; i < 5; i++) {
    const x = i * bw + (r % 2 ? bw / 2 : 0);
    g.fillStyle = `hsl(${hue + rnd() * 8}, 32%, ${light + rnd() * 8}%)`;
    g.fillRect(x + 3, r * bh + 3, bw - 6, bh - 6);
    g.fillStyle = 'rgba(255,255,255,.04)'; g.fillRect(x + 3, r * bh + 3, bw - 6, 3);
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let k = 0; k < 6; k++) g.fillRect(x + 3 + rnd() * (bw - 12), r * bh + 3 + rnd() * (bh - 10), 6, 3);
  }
};
const planks = (seed) => (g, w, h) => {
  const rnd = D.mulberry32(seed), rows = 6, ph = h / rows;
  for (let i = 0; i < rows; i++) {
    g.fillStyle = `hsl(24, 30%, ${11 + rnd() * 7}%)`; g.fillRect(0, i * ph, w, ph);
    g.strokeStyle = 'rgba(0,0,0,.25)';
    for (let k = 0; k < 6; k++) { const y = i * ph + rnd() * ph; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + rnd() * 6 - 3, w * 0.7, y + rnd() * 6 - 3, w, y); g.stroke(); }
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, i * ph, w, 3); g.fillRect(rnd() * w, i * ph, 3, ph);
  }
};
// 겹친 면이 깜빡이지 않게 (바닥 위 융단, 벽 위 판 등)
const decal = (m) => Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

export function createWorkshop(renderer, settings, controls, hooks) {
  const B = settings.balance, TS = B ? 256 : 512;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x060403);
  scene.fog = new THREE.Fog(0x060403, 7, 16);
  const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 40);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  let dirty = true, shake = 0, flash = 0;

  const shadow = (m) => { m.castShadow = m.receiveShadow = !B; return m; };
  const add = (geo, mat, x, y, z, ry = 0, rx = 0, parent = scene) => {
    const m = shadow(new THREE.Mesh(geo, mat));
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, 0);
    parent.add(m);
    return m;
  };
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const rbox = (w, h, d, r = 0.02) => { const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2); return g; };

  // ── 방 (8 x 7, 높이 3.6) ──
  const W = D.ROOM.w, Dz = D.ROOM.d, H = 3.6;
  const brickM = std({ map: tex(TS, brick(3, 18, 22), 2.5, 1.2) });
  const stoneM = std({ map: tex(TS, brick(8, 140, 9), 2, 1.2), color: 0x9aa59a });
  const floorM = std({ map: tex(TS, (g, w, h) => { const rnd = D.mulberry32(21), n = 4, c = w / n; g.fillStyle = '#0d0a08'; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { g.fillStyle = `hsl(28, 10%, ${16 + rnd() * 9}%)`; g.fillRect(i * c + 3, j * c + 3, c - 6, c - 6); g.fillStyle = 'rgba(0,0,0,.15)'; for (let k = 0; k < 8; k++) g.fillRect(i * c + rnd() * c, j * c + rnd() * c, 10, 2); } }, 4, 3.5), roughness: 0.8 });
  const darkWood = std({ color: 0x2a1a10, roughness: 0.8 });
  const iron = std({ color: 0x2b2c30, metalness: 0.8, roughness: 0.45 });
  const goldM = std({ color: 0xc89b3c, metalness: 1, roughness: 0.3 });
  add(new THREE.PlaneGeometry(W * 2, Dz * 2), floorM, 0, 0, 0, 0, -Math.PI / 2);
  add(new THREE.PlaneGeometry(W * 2, Dz * 2), std({ color: 0x0e0906 }), 0, H, 0, 0, Math.PI / 2);
  add(new THREE.PlaneGeometry(W * 2, H), brickM, 0, H / 2, -Dz);
  add(new THREE.PlaneGeometry(W * 2, H), brickM, 0, H / 2, Dz, Math.PI);
  add(new THREE.PlaneGeometry(Dz * 2, H), stoneM, -W, H / 2, 0, Math.PI / 2);
  add(new THREE.PlaneGeometry(Dz * 2, H), stoneM, W, H / 2, 0, -Math.PI / 2);
  for (const [x, z] of [[-W + 0.13, -Dz + 0.13], [W - 0.13, -Dz + 0.13], [-W + 0.13, Dz - 0.13], [W - 0.13, Dz - 0.13]]) add(new THREE.BoxGeometry(0.25, H, 0.25), darkWood, x, H / 2, z);
  for (const z of [-2.2, 0, 2.2]) add(new THREE.BoxGeometry(W * 2 - 0.02, 0.2, 0.25), darkWood, 0, H - 0.11, z);
  for (const [x, z, ry] of [[0, -Dz + 0.04, 0], [0, Dz - 0.04, Math.PI]]) add(new THREE.BoxGeometry(W * 2 - 0.3, 0.14, 0.06), darkWood, x, 0.07, z, ry); // 걸레받이

  // ── 조명 ──
  scene.add(new THREE.AmbientLight(0x4a3624, 0.95));
  const AZ = -1.9;
  const spot = new THREE.SpotLight(0xffc27a, 30, 7, 0.7, 0.55, 1.6); // 샹들리에 → 강화대
  spot.position.set(0, 2.8, AZ);
  spot.target.position.set(0, 0.9, AZ);
  scene.add(spot, spot.target);
  if (!B) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0006; }
  const wl = new THREE.PointLight(0xff9a50, 6, 6, 1.6); wl.position.set(-2.8, 2.6, 0); scene.add(wl);
  const el2 = new THREE.PointLight(0x9fd8a8, 6, 6, 1.4); el2.position.set(2.8, 2.6, 0); scene.add(el2);
  const dl = new THREE.PointLight(0xffb070, 6, 6, 1.4); dl.position.set(0, 2.6, 2.0); scene.add(dl);
  const divineLight = new THREE.PointLight(0xffffff, 0, 4, 1.4); divineLight.position.set(0, 1.4, AZ + 0.3); scene.add(divineLight);

  // ── 바닥 융단 ──
  const rug = board(TS, TS, (g, w, h) => {
    g.fillStyle = '#4a0f12'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c8973c'; g.lineWidth = w * 0.03; g.strokeRect(w * 0.05, h * 0.05, w * 0.9, h * 0.9);
    g.lineWidth = w * 0.008; g.strokeRect(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
    g.fillStyle = 'rgba(200,151,60,.5)';
    for (let i = 0; i < 4; i++) { g.save(); g.translate(w / 2, h / 2); g.rotate((i * Math.PI) / 2); g.beginPath(); g.moveTo(0, -h * 0.32); g.lineTo(w * 0.06, 0); g.lineTo(-w * 0.06, 0); g.fill(); g.restore(); }
    g.beginPath(); g.arc(w / 2, h / 2, w * 0.08, 0, TAU); g.fill();
  });
  rug.redraw();
  add(new THREE.PlaneGeometry(3.2, 2.4), decal(std({ map: rug.t, roughness: 1 })), 0, 0.006, -1.4, 0, -Math.PI / 2);

  // ── 강화대: 룬이 새겨진 석조 받침 + 모루 ──
  const stoneDark = std({ color: 0x3a3836, roughness: 0.9 });
  add(new THREE.CylinderGeometry(0.6, 0.72, 0.5, 32), stoneDark, 0, 0.25, AZ);
  add(new THREE.TorusGeometry(0.605, 0.025, 10, 48), goldM, 0, 0.5, AZ, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(0.72, 0.025, 10, 48), goldM, 0, 0.025, AZ, 0, Math.PI / 2);
  const runeT = board(512, 64, (g, w) => {
    g.fillStyle = '#120804'; g.fillRect(0, 0, w, 64);
    g.fillStyle = '#ffb347'; g.font = '40px serif'; g.textAlign = 'center';
    const r = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 16; i++) g.fillText(r[(i * 7) % r.length], (i + 0.5) * (w / 16), 48);
  });
  runeT.redraw();
  const runeM = new THREE.MeshStandardMaterial({ map: runeT.t, emissive: 0xff8a2a, emissiveMap: runeT.t, emissiveIntensity: 1.6, roughness: 0.8 });
  const runeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.672, 0.672, 0.09, 32, 1, true), runeM);
  runeBand.position.set(0, 0.22, AZ);
  scene.add(runeBand);
  const anvilM = new (B ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({ color: 0x3a3c42, metalness: 1, roughness: 0.38, ...(B ? {} : { clearcoat: 0.3 }) });
  add(new THREE.BoxGeometry(0.56, 0.12, 0.42), anvilM, 0, 0.56, AZ);
  add(new THREE.CylinderGeometry(0.12, 0.17, 0.22, 4, 1), anvilM, 0, 0.73, AZ, Math.PI / 4).scale.set(1.4, 1, 1);
  add(new THREE.BoxGeometry(1.0, 0.14, 0.34), anvilM, 0, 0.9, AZ);
  const horn = add(new THREE.ConeGeometry(0.17, 0.46, 32), anvilM, 0.72, 0.9, AZ);
  horn.rotation.z = -Math.PI / 2;
  horn.scale.set(1, 1, 0.8);
  add(new THREE.BoxGeometry(0.16, 0.1, 0.26), anvilM, -0.58, 0.92, AZ);
  add(new THREE.BoxGeometry(0.96, 0.012, 0.3), std({ color: 0x8a8e98, metalness: 1, roughness: 0.15 }), 0, 0.976, AZ); // 연마된 윗면 (모루 위로 살짝 띄움)
  const holderPos = new THREE.Vector3(0, 0.995, AZ);

  // ── 샹들리에 (촛불) ──
  const chand = new THREE.Group();
  chand.position.set(0, 2.85, AZ);
  scene.add(chand);
  add(new THREE.TorusGeometry(0.55, 0.025, 8, 48), iron, 0, 0, 0, 0, Math.PI / 2, chand);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = add(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 6), iron, Math.cos(a) * 0.27, 0.4, Math.sin(a) * 0.27, 0, 0, chand); c.rotation.z = Math.cos(a) * 0.55; c.rotation.x = -Math.sin(a) * 0.55; }
  const flames = [];
  const candle = (parent, x, y, z, hgt) => {
    add(new THREE.CylinderGeometry(0.025, 0.028, hgt, 14), std({ color: 0xeadfc8, roughness: 0.6 }), x, y + hgt / 2, z, 0, 0, parent);
    const f = flameSprite(0.09);
    f.position.set(x, y + hgt + 0.005, z);
    parent.add(f);
    flames.push(f);
  };
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; candle(chand, Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55, 0.12); }

  // ── 북쪽 벽: 작업대 · 공구 · 촛대 · 화로 · 담금질 통 ──
  const benchZ = -3.05;
  add(new THREE.BoxGeometry(3.6, 0.12, 0.75), std({ map: tex(TS / 2, planks(3)), roughness: 0.7 }), 0.7, 0.95, benchZ);
  for (const x of [-0.95, 2.35]) for (const z of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.14, 0.89, 0.14), darkWood, x, 0.445, benchZ + z);
  for (const x of [-1.0, 2.4]) add(new THREE.BoxGeometry(0.08, 0.14, 0.79), iron, x, 0.95, benchZ);
  add(new THREE.BoxGeometry(3.4, 0.06, 0.06), darkWood, 0.7, 2.05, -Dz + 0.06);
  const toolM = std({ color: 0x4a4c52, metalness: 0.9, roughness: 0.4 }), handleM = std({ color: 0x6a4626 });
  [-0.4, 0.1, 0.6].forEach((x, i) => {
    add(new THREE.CylinderGeometry(0.015, 0.018, 0.42 - i * 0.05, 10), handleM, x, 1.82 + i * 0.02, -Dz + 0.1);
    add(new THREE.BoxGeometry(0.14 - i * 0.02, 0.07, 0.07), toolM, x, 1.6 + i * 0.045, -Dz + 0.1);
  });
  for (const x of [1.15, 1.35]) { const t = add(new THREE.BoxGeometry(0.02, 0.55, 0.02), toolM, x, 1.75, -Dz + 0.1); t.rotation.z = x < 1.2 ? 0.08 : -0.08; }
  add(new THREE.BoxGeometry(0.5, 0.03, 0.12), toolM, 0.3, 1.025, benchZ + 0.1, 0.3);
  add(new THREE.BoxGeometry(0.3, 0.06, 0.14), std({ color: 0x6b6f78, roughness: 0.9 }), 0.9, 1.04, benchZ + 0.05, -0.2);
  for (const [x, h] of [[1.85, 0.22], [1.97, 0.14], [2.08, 0.3]]) candle(scene, x, 1.01, benchZ + 0.15, h);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.06, 0.07, 0.2 + (i % 2) * 0.08, 16), std({ color: [0x5b3a1e, 0x2d4a3a, 0x4a2a2a, 0x3a3a52, 0x6a5a2a][i], roughness: 0.5 }), 0.2 + i * 0.35, 2.45 + 0.1 + (i % 2) * 0.04, -Dz + 0.15);
  add(new THREE.BoxGeometry(2.0, 0.05, 0.3), darkWood, 0.9, 2.425, -Dz + 0.15);
  // 화로: 벽돌 몸통 + 울퉁불퉁한 숯 더미(하나하나 다른 밝기) + 일렁이는 불꽃 + 불티
  const forge = new THREE.Group();
  forge.position.set(-2.95, 0, -2.75);
  scene.add(forge);
  const brickF = std({ map: tex(TS / 2, brick(12, 10, 16), 1, 1), roughness: 0.95 });
  add(new THREE.BoxGeometry(1.5, 0.82, 1.3), brickF, 0, 0.41, 0, 0, 0, forge);
  for (const [x, z, w, d] of [[0, -0.6, 1.5, 0.1], [0, 0.6, 1.5, 0.1], [-0.7, 0, 0.1, 1.3], [0.7, 0, 0.1, 1.3]]) add(new THREE.BoxGeometry(w, 0.16, d), brickF, x, 0.9, z, 0, 0, forge); // 화덕 테두리
  const coalN = B ? 70 : 160, coals = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.05, 0), new THREE.MeshBasicMaterial({ color: 0xffffff }), coalN);
  const crnd = D.mulberry32(5), cm = new THREE.Matrix4(), cq = new THREE.Quaternion(), cs = new THREE.Vector3(), cc = new THREE.Color();
  for (let i = 0; i < coalN; i++) {
    const x = (crnd() - 0.5) * 1.15, z = (crnd() - 0.5) * 0.95, hot = 1 - Math.hypot(x / 0.6, z / 0.5) * 0.6 + (crnd() - 0.5) * 0.4;
    cq.setFromEuler(new THREE.Euler(crnd() * 3, crnd() * 3, crnd() * 3));
    const s = 0.6 + crnd() * 1.1;
    coals.setMatrixAt(i, cm.compose(cs.set(x, 0.84 + crnd() * 0.05 + hot * 0.03, z), cq, new THREE.Vector3(s * (0.8 + crnd() * 0.5), s * 0.55, s)));
    // 숯: 가운데만 붉게 달아오르고, 대부분은 검붉거나 재로 덮인 검은 덩어리
    coals.setColorAt(i, hot > 0.78 ? cc.setHSL(0.055 + crnd() * 0.02, 1, 0.42 + crnd() * 0.1) : hot > 0.5 ? cc.setHSL(0.02 + crnd() * 0.02, 0.95, 0.18 + crnd() * 0.1) : cc.setHSL(0.03, 0.15, 0.04 + crnd() * 0.05));
  }
  forge.add(coals);
  const forgeFlames = [];
  for (let i = 0; i < (B ? 5 : 9); i++) { const f = flameSprite(0.3 + crnd() * 0.25); f.position.set((crnd() - 0.5) * 0.8, 0.9, (crnd() - 0.5) * 0.6); forge.add(f); forgeFlames.push({ f, ph: crnd() * 6, base: f.scale.y }); }
  const hood = add(new THREE.CylinderGeometry(0.35, 1.0, 1.0, 4, 1, true), std({ color: 0x2a2624, metalness: 0.6, roughness: 0.6, side: THREE.DoubleSide }), 0, 2.2, 0, Math.PI / 4, 0, forge);
  hood.castShadow = false;
  add(new THREE.BoxGeometry(0.5, 0.95, 0.5), brickF, 0, 3.15, 0, 0, 0, forge);
  const forgeLight = new THREE.PointLight(0xff6a20, 9, 6, 1.4);
  forgeLight.position.set(-2.7, 1.4, -2.3);
  scene.add(forgeLight);
  const NE = B ? 16 : 48, ePos = new Float32Array(NE * 3), eSeed = Array.from({ length: NE }, Math.random);
  const eGeo = new THREE.BufferGeometry();
  eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(eGeo, new THREE.PointsMaterial({ color: 0xffa040, size: 0.03, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false;
  scene.add(embers);
  add(new THREE.BoxGeometry(0.5, 0.25, 0.8), std({ color: 0x4a2a1a }), -2.05, 0.6, -2.55, 0, 0.3);
  add(new THREE.CylinderGeometry(0.33, 0.3, 0.75, 32), std({ map: tex(128, planks(4)), roughness: 0.8 }), -1.65, 0.375, -3.05);
  for (const y of [0.15, 0.6]) add(new THREE.TorusGeometry(0.33, 0.015, 8, 40), iron, -1.65, y, -3.05, 0, Math.PI / 2);
  add(new THREE.CircleGeometry(0.3, 32), std({ color: 0x0b1d2a, metalness: 0.3, roughness: 0.05 }), -1.65, 0.69, -3.05, 0, -Math.PI / 2);

  // ── 확률판 (모루 뒤) ──
  const lastRes = { text: '', color: '#e8dcc4', sub: '' };
  const OC = { destroy: '#ff6b6b', damage: '#ffb066', keep: '#9be8a8', success: '#cfe6ff', great: '#ff9cc8', awaken: '#ffd98a' };
  let oracle = null, divineEnd = 0, me = null;
  const oddsB = board(1024, 576, (g, w, h, s) => {
    const divine = performance.now() / 1000 < divineEnd;
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#8a6c4c'); grd.addColorStop(1, '#5e4630');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    if (divine) { const rg = g.createLinearGradient(0, 0, w, 0); ['#ff5a5a', '#ffb84a', '#fff36a', '#7cf08a', '#6ac8ff', '#a78bff', '#ff7ad9'].forEach((c, i) => rg.addColorStop(i / 6, c)); g.strokeStyle = rg; g.lineWidth = 16; }
    else { g.strokeStyle = 'rgba(30,18,8,.8)'; g.lineWidth = 10; }
    g.strokeRect(6, 6, w - 12, h - 12);
    g.textBaseline = 'alphabetic';
    if (!me) return;
    if (!s) { g.fillStyle = '#f6ecda'; g.font = 'bold 48px sans-serif'; g.textAlign = 'center'; g.fillText('강화대가 비어 있습니다', w / 2, h / 2 - 20); g.font = '28px sans-serif'; g.fillStyle = '#e8dcc4'; g.fillText('바닥의 검을 [E]로 주워 강화대에 올려 두세요', w / 2, h / 2 + 30); return; }
    const def = D.SWORD_BY_ID[s.id], grade = D.GRADES[def.grade];
    g.fillStyle = s.id === 'base' ? '#f6ecda' : grade.color;
    g.font = `bold ${D.swordName(s).length > 9 ? 48 : 60}px sans-serif`; g.textAlign = 'left'; g.fillText(D.swordName(s), 50, 96);
    g.fillStyle = '#f6ecda'; g.textAlign = 'right'; g.fillText(s.id === 'base' ? '' : '+' + s.lv, w - 50, 96);
    g.font = '26px sans-serif'; g.textAlign = 'left'; g.fillStyle = '#e8dcc4'; g.fillText(s.id === 'base' ? '종류 없음' : `${grade.name} · 상납 가치`, 52, 150);
    g.font = 'bold 70px sans-serif'; g.textAlign = 'right'; g.fillStyle = '#f6ecda';
    g.fillText(fmt(D.swordValue(s)) + ' G', w - 50, 186);
    if (lastRes.text) { g.font = 'bold 32px sans-serif'; g.textAlign = 'left'; g.fillStyle = lastRes.color; g.fillText(lastRes.text, 52, 200); g.font = '24px sans-serif'; g.fillStyle = '#e8dcc4'; g.fillText(lastRes.sub, 52, 236); }
    // 신내림 눈금 (영상의 n/10)
    const pips = divine ? 10 : me.hits;
    g.textAlign = 'right'; g.font = '24px sans-serif'; g.fillStyle = divine ? '#fff36a' : '#e8dcc4';
    g.fillText(divine ? `신내림 ${(divineEnd - performance.now() / 1000).toFixed(1)}s` : `${me.hits} / ${D.DIVINE_EVERY}`, w - 50, 226);
    for (let i = 0; i < 10; i++) { g.fillStyle = i < pips ? (divine ? `hsl(${i * 36},90%,65%)` : '#f6ecda') : 'rgba(0,0,0,.35)'; g.fillRect(w - 50 - (10 - i) * 30, 244, 22, 10); }
    if (s.id === 'base') {
      g.textAlign = 'center'; g.fillStyle = '#ffd98a'; g.font = 'bold 40px sans-serif'; g.fillText('첫 망치질에 30종 중 하나로 각성합니다', w / 2, 360);
      g.font = '26px sans-serif'; g.fillStyle = '#e8dcc4'; g.fillText('실패 없음 · 등급이 높을수록 드물게 나옵니다', w / 2, 410);
    } else {
      const o = D.odds(s.lv, divine), cols = [['파괴', 'destroy', '#ff7b7b'], ['손상', 'damage', '#ffb066'], ['유지', 'keep', '#9be8a8'], ['성공', 'success', '#e6f2ff'], ['대성공', 'great', '#ff9cc8']];
      const cw = (w - 100) / 5;
      cols.forEach(([l, k, c], i) => {
        const x = 50 + i * cw;
        g.fillStyle = c; g.fillRect(x + 10, 290, cw - 20, 4);
        g.textAlign = 'center'; g.font = '28px sans-serif'; g.fillText(l, x + cw / 2, 335);
        g.font = 'bold 40px sans-serif'; g.fillText(o[k].toFixed(1) + '%', x + cw / 2, 385);
      });
      let x = 60;
      cols.forEach(([, k, c]) => { const ww = ((w - 120) * o[k]) / 100; g.fillStyle = c; g.fillRect(x, 420, ww, 8); x += ww; });
    }
    g.textAlign = 'center'; g.font = '26px sans-serif'; g.fillStyle = '#f6ecda';
    const extra = [me.guard ? `수호 부적 ${me.guard}` : '', me.whet ? `숫돌 ${me.whet}` : ''].filter(Boolean).join(' · ');
    g.fillText(s.lv >= D.MAX_LEVEL ? '최대 강화에 도달했습니다' : divine ? '신내림! 파괴 없음 · 성공 시 +2~4단' : `망치로 내려치기 (클릭)${extra ? ' · ' + extra : ''}`, w / 2, 485);
    if (oracle) { g.fillStyle = OC[oracle]; g.font = 'bold 28px sans-serif'; g.fillText(`🔮 수정구슬의 예언: 다음 망치질은 「${D.OUTCOME_NAME[oracle]}」`, w / 2, 532); }
    else { g.fillStyle = '#cdbfa6'; g.font = '24px sans-serif'; g.fillText(s.id === 'base' ? '' : `${D.ELEMENTS[def.el].name} 속성 · 공격력 ${fmt(D.attackPower(s))}`, w / 2, 530); }
  });
  const oddsMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.07), new THREE.MeshBasicMaterial({ map: oddsB.t, toneMapped: false }));
  oddsMesh.position.set(0, 1.78, AZ - 0.66);
  oddsMesh.rotation.x = -0.1;
  scene.add(oddsMesh);
  for (const x of [-1.0, 1.0]) { add(new THREE.CylinderGeometry(0.03, 0.04, 2.3, 12), iron, x, 1.15, AZ - 0.72); add(new THREE.ConeGeometry(0.05, 0.14, 12), goldM, x, 2.37, AZ - 0.72); }
  add(new THREE.BoxGeometry(2.06, 0.05, 0.05), iron, 0, 2.32, AZ - 0.72);
  add(new THREE.BoxGeometry(2.0, 1.15, 0.03), darkWood, 0, 1.78, AZ - 0.71).rotation.x = -0.1;

  const calB = board(TS, Math.round(TS * 1.15), (g, w, h, round) => {
    g.fillStyle = '#d6c7a4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a3826'; g.textAlign = 'center'; g.font = `${w * 0.12}px serif`;
    const gd = D.gameDate(Date.now());
    g.fillText(`${gd.m}월`, w / 2, h * 0.12);
    g.fillRect(w * 0.08, h * 0.15, w * 0.84, 2);
    const cw = (w * 0.84) / 7, ch = (h * 0.78) / 5;
    for (let d = 1; d <= 30; d++) {
      const cx = w * 0.08 + ((d - 1) % 7) * cw + cw / 2, cy = h * 0.2 + Math.floor((d - 1) / 7) * ch + ch / 2;
      g.fillStyle = '#4a3826'; g.font = `${w * 0.065}px serif`; g.fillText(String(d), cx, cy + w * 0.02);
      if (d % 3 === 0) { g.font = `${w * 0.04}px serif`; g.fillStyle = '#3a6a7a'; g.fillText('☠', cx, cy + w * 0.07); }
      if (d < gd.d) { g.strokeStyle = '#a81e1e'; g.lineWidth = 4; const r = cw * 0.28; g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke(); }
      if (d === gd.d) { g.strokeStyle = '#b8321f'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, cw * 0.38, 0, TAU); g.stroke(); }
    }
  });
  add(new THREE.PlaneGeometry(0.62, 0.72), decal(std({ map: calB.t, roughness: 1 })), -1.6, 2.45, -Dz + 0.012);

  // 손에 든 망치
  const hammer = new THREE.Group();
  const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 12), std({ color: 0x6a4626 }));
  hHandle.position.y = 0.2;
  const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.15, 2, 2, 2), std({ color: 0x5a4632, roughness: 0.7 }));
  hHead.position.y = 0.5;
  const hBand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.16), iron);
  hBand.position.y = 0.5;
  hammer.add(hHandle, hHead, hBand);
  hammer.position.set(0.45, -0.52, -0.75);
  hammer.scale.setScalar(0.62);
  camera.add(hammer);
  const vmLight = new THREE.PointLight(0xffe0b0, 1, 2.5);
  vmLight.position.set(0.3, 0.2, 0);
  camera.add(vmLight);
  let carry = null, swingT = 0, swingDur = 0.32;

  // ── 서쪽: 상납 창문 · 상납대 · 상납의 종 · 빚 장부 · 실패 문양 ──
  const WX = -W + 0.02;
  add(new THREE.BoxGeometry(0.4, 1.6, 2.0), std({ color: 0x050303 }), WX - 0.1, 1.85, 0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.35, 24, 16), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
  eye.scale.set(0.15, 0.35, 1.3);
  eye.position.set(WX + 0.02, 1.9, 0);
  scene.add(eye);
  const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.05), new THREE.MeshBasicMaterial({ color: 0x110000 }));
  pupil.position.set(WX + 0.08, 1.9, 0);
  scene.add(pupil);
  const eyeLight = new THREE.PointLight(0xff3010, 3, 3, 1.6);
  eyeLight.position.set(WX + 0.5, 1.9, 0);
  scene.add(eyeLight);
  for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 10), iron, WX + 0.12, 1.85, -0.9 + i * 0.225);
  for (const y of [1.25, 2.45]) add(new THREE.BoxGeometry(0.1, 0.12, 2.1), iron, WX + 0.12, y, 0);
  add(new THREE.BoxGeometry(0.15, 0.25, 2.3), iron, WX + 0.12, 2.75, 0);
  add(new THREE.BoxGeometry(0.8, 1.0, 1.6), std({ color: 0x3b2c22 }), WX + 0.45, 0.5, 0);
  add(new THREE.BoxGeometry(0.9, 0.06, 1.7), darkWood, WX + 0.45, 1.03, 0);
  const altarTop = 1.06;
  const quotaB = board(512, 256, (g, w, h, m) => {
    g.fillStyle = '#20150d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#6b4a2b'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    const on = m.swords.filter((x) => x.loc === 'altar'), val = on.reduce((a, x) => a + D.swordValue(x), 0);
    g.fillStyle = '#e8dcc4'; g.font = '26px sans-serif'; g.textAlign = 'left';
    g.fillText('검 요구가치', 24, 60); g.fillText('올려놓은 가치', 24, 120); g.fillText('올린 검', 24, 180);
    g.textAlign = 'right'; g.font = 'bold 32px sans-serif';
    g.fillText(fmt(m.quota), w - 24, 60);
    g.fillStyle = val >= m.quota ? '#9be8a8' : '#ffd98a'; g.fillText(fmt(val), w - 24, 120);
    g.fillStyle = '#e8dcc4'; g.fillText(`${on.length} / ${D.ALTAR_CAP}자루`, w - 24, 180);
    g.font = '20px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#cdbfa6'; g.fillText('검을 올리고 종을 울리면 상납 · 넘친 가치의 30%를 골드로', w / 2, 232);
  });
  const quotaMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.375), new THREE.MeshBasicMaterial({ map: quotaB.t, toneMapped: false }));
  quotaMesh.position.set(WX + 0.865, 0.72, 0);
  quotaMesh.rotation.y = Math.PI / 2;
  scene.add(quotaMesh);
  const strikeB = [];
  for (let i = 0; i < D.MAX_STRIKES; i++) {
    const b = board(128, 128, (g, w, h, on) => {
      g.fillStyle = '#2a1c14'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b3201a';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(w * (0.3 + k * 0.13), h * 0.5, 7, 40, -0.4 + k * 0.25, 0, TAU); g.fill(); }
      if (on) { g.strokeStyle = '#f2e6d0'; g.lineWidth = 12; g.beginPath(); g.moveTo(14, 14); g.lineTo(w - 14, h - 14); g.moveTo(w - 14, 14); g.lineTo(14, h - 14); g.stroke(); }
    });
    b.redraw(false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), decal(std({ map: b.t })));
    m.position.set(WX + 0.012, 2.6 - i * 0.55, 1.45);
    m.rotation.y = Math.PI / 2;
    scene.add(m);
    strikeB.push(b);
  }
  // 상납의 종 (상납대 옆 받침대)
  const bell = new THREE.Group();
  bell.position.set(WX + 0.5, 0, 1.15);
  add(new THREE.CylinderGeometry(0.1, 0.14, 1.0, 16), darkWood, 0, 0.5, 0, 0, 0, bell);
  const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.11, 32, 16, 0, TAU, 0, Math.PI / 2), std({ color: 0x3f6b3a, metalness: 0.7, roughness: 0.35 })));
  dome.position.y = 1.02;
  bell.add(dome);
  add(new THREE.SphereGeometry(0.02, 12, 8), goldM, 0, 1.14, 0, 0, 0, bell);
  scene.add(bell);
  let bellT = 0;
  // 빚 장부 (상납대 반대편 받침대)
  const ledger = new THREE.Group();
  ledger.position.set(WX + 0.5, 0, -1.15);
  add(new THREE.CylinderGeometry(0.1, 0.14, 1.0, 16), darkWood, 0, 0.5, 0, 0, 0, ledger);
  add(new THREE.BoxGeometry(0.26, 0.05, 0.2), std({ color: 0x5a1414 }), 0, 1.03, 0, 0.2, 0, ledger);
  add(new THREE.BoxGeometry(0.24, 0.02, 0.18), std({ color: 0xe8dcc0 }), 0, 1.062, 0, 0.2, 0, ledger);
  scene.add(ledger);

  // ── 동쪽: 오늘의 상점(진열장 3칸) ──
  const EX = W - 0.02, cab = new THREE.Group();
  cab.position.set(EX - 0.35, 0, 0);
  scene.add(cab);
  add(new THREE.BoxGeometry(0.7, 0.9, 2.6), std({ color: 0x1d2a22 }), 0, 0.45, 0, 0, 0, cab);
  add(new THREE.BoxGeometry(0.75, 0.3, 2.7), std({ color: 0x1d2a22 }), 0, 2.25, 0, 0, 0, cab);
  add(new THREE.BoxGeometry(0.05, 1.2, 2.6), std({ color: 0x2c4a36, emissive: 0x1c3a26, emissiveIntensity: 0.4 }), 0.32, 1.5, 0, 0, 0, cab);
  for (const z of [-1.3, -0.43, 0.43, 1.3]) add(new THREE.BoxGeometry(0.06, 1.2, 0.05), goldM, -0.33, 1.5, z, 0, 0, cab);
  for (const y of [0.9, 2.1]) add(new THREE.BoxGeometry(0.06, 0.05, 2.65), goldM, -0.33, y, 0, 0, 0, cab);
  const signB = board(512, 96, (g, w, h) => { g.fillStyle = '#1a120b'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c89b3c'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8); g.fillStyle = '#ffd98a'; g.font = 'bold 40px serif'; g.textAlign = 'center'; g.fillText('오늘의 진열품', w / 2, 62); });
  signB.redraw();
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.225), new THREE.MeshBasicMaterial({ map: signB.t, toneMapped: false }));
  sign.position.set(-0.385, 2.25, 0); sign.rotation.y = -Math.PI / 2; cab.add(sign);
  const rays = board(256, 256, (g, w, h) => { g.fillStyle = '#d8c49a'; g.fillRect(0, 0, w, h); g.fillStyle = '#7a5a34'; for (let i = 0; i < 16; i += 2) { g.beginPath(); g.moveTo(w / 2, h * 0.7); g.arc(w / 2, h * 0.7, w, (i / 16) * TAU, ((i + 1) / 16) * TAU); g.fill(); } });
  rays.redraw();
  const shopSlots = [0, 1, 2].map((i) => {
    const z = (i - 1) * 0.87, g = new THREE.Group();
    g.position.set(0, 1.5, z);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.15), new THREE.MeshBasicMaterial({ map: rays.t }));
    bg.position.x = 0.29; bg.rotation.y = -Math.PI / 2; g.add(bg);
    const tag = board(256, 64, (c, w, h, it, sold) => { c.fillStyle = '#1a120b'; c.fillRect(0, 0, w, h); c.fillStyle = sold ? '#777' : '#ffd98a'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText(it ? it.name : '-', w / 2, 26); c.fillStyle = sold ? '#ff8a7a' : '#e8dcc4'; c.font = '20px sans-serif'; c.fillText(sold ? '매진' : it ? fmt(it.price) + 'G' : '', w / 2, 52); });
    const tm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshBasicMaterial({ map: tag.t, toneMapped: false }));
    tm.position.set(-0.36, -0.75, 0); tm.rotation.y = -Math.PI / 2; g.add(tm);
    cab.add(g);
    return { g, tag, item: null, key: '', pos: new THREE.Vector3(cab.position.x - 0.3, 1.5, z) };
  });
  const cabLight = new THREE.PointLight(0xfff0c0, 4, 3, 1.5);
  cabLight.position.set(EX - 1, 1.9, 0);
  scene.add(cabLight);

  // ── 사신 상인 (3일마다) ──
  let reaper = null, reaperItems = [], reaperKey = '';
  const reaperPos = new THREE.Vector3(2.35, 0, 2.05);
  function syncReaper(m) {
    const list = m.reaper || [], key = m.day + ':' + list.map((x) => x.k + (x.id || '')).join(',');
    if (!list.length) { if (reaper) { scene.remove(reaper); disposeObject(reaper); reaper = null; reaperItems = []; reaperKey = ''; } return; }
    if (!reaper) {
      reaper = buildReaper(B);
      reaper.position.copy(reaperPos);
      reaper.rotation.y = Math.atan2(-reaperPos.x, -reaperPos.z + AZ * 0.3);
      scene.add(reaper);
    }
    if (key !== reaperKey) {
      reaperKey = key;
      reaperItems.forEach((o) => { o.mesh.removeFromParent(); disposeObject(o.mesh); });
      reaperItems = list.map((it, i) => {
        const mesh = itemMesh(it);
        if (i < 2) { mesh.position.set(0, it.k === 'premium' || it.k.startsWith('base') ? 0.16 : 0.08, 0.04); reaper.userData.hands[i].add(mesh); }
        else { mesh.position.set(0, 1.55, 0.55); reaper.add(mesh); }
        return { it, i, mesh };
      });
    }
  }

  // ── 강화대 오른쪽: 수정구슬 받침대 ──
  const orbStand = new THREE.Group();
  orbStand.position.set(1.15, 0, AZ + 0.15);
  scene.add(orbStand);
  add(new THREE.CylinderGeometry(0.16, 0.22, 0.08, 24), stoneDark, 0, 0.04, 0, 0, 0, orbStand);
  add(new THREE.CylinderGeometry(0.04, 0.06, 0.9, 16), goldM, 0, 0.5, 0, 0, 0, orbStand);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = add(new THREE.ConeGeometry(0.02, 0.18, 10), goldM, Math.cos(a) * 0.09, 1.0, Math.sin(a) * 0.09, 0, 0, orbStand); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
  const orbShell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 40, 28), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
  const orbCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 3), new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.9 }));
  orbShell.position.y = orbCore.position.y = 1.12;
  orbStand.add(orbShell, orbCore);
  const orbLight = new THREE.PointLight(0x5ab8ff, 0, 2, 1.5);
  orbLight.position.y = 1.12;
  orbStand.add(orbLight);
  // ── 강화대 왼쪽: 도감 독서대 (펼친 책이 플레이어 쪽을 보게) ──
  const lect = new THREE.Group();
  lect.position.set(-1.2, 0, AZ + 0.25);
  scene.add(lect);
  add(new THREE.CylinderGeometry(0.05, 0.12, 1.0, 16), darkWood, 0, 0.5, 0, 0, 0, lect);
  const slab = new THREE.Group();
  slab.position.set(0, 1.03, 0);
  slab.rotation.x = 0.42; // 윗면이 플레이어(+z) 쪽으로 기울어짐
  lect.add(slab);
  add(new THREE.BoxGeometry(0.52, 0.04, 0.38), darkWood, 0, 0, 0, 0, 0, slab);
  add(new THREE.BoxGeometry(0.5, 0.025, 0.36), std({ color: 0x5a1e14 }), 0, 0.033, 0, 0, 0, slab); // 표지
  const pageT = board(256, 192, (g, w, h) => {
    g.fillStyle = '#efe4c8'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(80,50,20,.18)'; g.fillRect(w / 2 - 3, 0, 6, h);
    g.fillStyle = '#5a3a1a'; g.font = 'bold 26px serif'; g.textAlign = 'center'; g.fillText('검 도감', w * 0.25, 38);
    g.fillStyle = 'rgba(70,45,20,.55)';
    for (let i = 0; i < 6; i++) { g.fillRect(16, 60 + i * 20, w / 2 - 36, 3); g.fillRect(w / 2 + 16, 30 + i * 22, w / 2 - 32, 3); }
  });
  pageT.redraw();
  const pages = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.33, 8, 1), new THREE.MeshStandardMaterial({ map: pageT.t, roughness: 0.95, color: 0xc8bca0 }));
  { const p = pages.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, 0.025 * Math.cos((x / 0.23) * Math.PI * 0.5) ** 2 + 0.006); } pages.geometry.computeVertexNormals(); }
  pages.rotation.x = -Math.PI / 2;
  pages.position.y = 0.046;
  slab.add(pages);
  const bookPos = new THREE.Vector3(-1.2, 1.08, AZ + 0.25);

  // ── 남쪽: 문 + 벽 검 진열대(3칸) ──
  const door = new THREE.Group();
  door.position.set(0, 0, Dz - 0.05);
  door.rotation.y = Math.PI;
  add(new THREE.BoxGeometry(1.6, 2.6, 0.15), darkWood, 0, 1.3, 0, 0, 0, door);
  add(new THREE.BoxGeometry(1.3, 2.35, 0.08), std({ map: tex(TS / 2, planks(9)) }), 0, 1.18, 0.06, 0, 0, door);
  for (const y of [0.5, 1.9]) add(new THREE.BoxGeometry(1.32, 0.08, 0.1), iron, 0, y, 0.09, 0, 0, door);
  add(new THREE.SphereGeometry(0.045, 12, 8), goldM, 0.5, 1.15, 0.15, 0, 0, door);
  const gap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: 0x9fd2ff }));
  gap.position.set(0, 0.0125, 0.11);
  door.add(gap);
  scene.add(door);
  const RACK_X = [2.05, 2.6, 3.15], rackY = 1.05;
  add(new THREE.BoxGeometry(1.75, 1.75, 0.06), std({ map: tex(TS / 2, planks(14)), roughness: 0.8 }), 2.6, 1.75, Dz - 0.035);
  add(new THREE.BoxGeometry(1.85, 0.08, 0.14), darkWood, 2.6, 0.86, Dz - 0.08);
  add(new THREE.BoxGeometry(1.85, 0.08, 0.1), darkWood, 2.6, 2.66, Dz - 0.07);
  for (const x of RACK_X) for (const y of [rackY + 0.05, rackY + 0.75]) { add(new THREE.TorusGeometry(0.035, 0.008, 8, 16, Math.PI), iron, x, y, Dz - 0.1, 0, Math.PI / 2); }
  const bannerT = board(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#4a0a0e'); gr.addColorStop(0.5, '#7a141a'); gr.addColorStop(1, '#4a0a0e');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.85); g.lineTo(w / 2, h); g.lineTo(0, h * 0.85); g.fill();
    g.strokeStyle = '#d4a347'; g.lineWidth = 8; g.beginPath(); g.moveTo(12, 0); g.lineTo(12, h * 0.84); g.lineTo(w / 2, h * 0.97); g.lineTo(w - 12, h * 0.84); g.lineTo(w - 12, 0); g.stroke();
    g.fillStyle = '#e0b04f'; g.save(); g.translate(w / 2, h * 0.45);
    g.fillRect(-6, -150, 12, 200); g.beginPath(); g.moveTo(-6, -150); g.lineTo(0, -175); g.lineTo(6, -150); g.fill();
    g.fillRect(-45, 45, 90, 12); g.fillRect(-5, 57, 10, 45); g.beginPath(); g.arc(0, 108, 10, 0, TAU); g.fill();
    g.strokeStyle = '#e0b04f'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.stroke(); g.restore();
  });
  bannerT.redraw();
  const bannerM = new THREE.MeshStandardMaterial({ map: bannerT.t, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.9 });
  const banners = [];
  for (const [x, z, ry] of [[-1.9, Dz - 0.05, Math.PI], [2.9, -Dz + 0.05, 0]]) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.6), bannerM);
    bm.position.set(x, 2.35, z); bm.rotation.y = ry; scene.add(bm); banners.push(bm);
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 8), goldM, x, 3.16, z + (ry ? -0.03 : 0.03)).rotation.z = Math.PI / 2;
  }

  // ── 검 (서버의 위치 그대로: 바닥 / 진열대 / 강화대 / 상납대) ──
  const objs = new Map(); // u → { s, root, sword, key, anim }
  const pendingThrow = new Set(), pendingPop = new Set();
  const LIE = new THREE.Euler(-Math.PI / 2, 0, -Math.PI / 2); // 칼날이 +x로 눕고 넓은 면이 위
  function makeObj(s) {
    const root = new THREE.Group(), sw = buildSword(s, { balance: B });
    sw.rotation.copy(LIE);
    sw.position.x = -(sw.userData.len - 0.3) / 2;
    root.add(sw);
    scene.add(root);
    return { s, root, sword: sw, key: s.id + ':' + s.lv, anim: null };
  }
  function rebuild(o) {
    o.root.remove(o.sword); disposeObject(o.sword);
    o.sword = buildSword(o.s, { balance: B });
    o.sword.rotation.copy(LIE);
    o.sword.position.x = -(o.sword.userData.len - 0.3) / 2;
    o.root.add(o.sword);
    o.key = o.s.id + ':' + o.s.lv;
  }
  const altarList = () => me ? me.swords.filter((x) => x.loc === 'altar') : [];
  function placeObj(o) {
    const s = o.s, r = o.root;
    if (r.parent !== scene) scene.add(r);
    r.scale.setScalar(1);
    if (s.loc === 'anvil') { r.position.copy(holderPos); r.rotation.set(0, 0, 0); }
    else if (s.loc === 'rack') { r.position.set(RACK_X[s.s] ?? RACK_X[0], rackY + 0.4, Dz - 0.13); r.rotation.set(-Math.PI / 2, 0, Math.PI / 2, 'ZYX'); }
    else if (s.loc === 'altar') { const k = altarList().findIndex((x) => x.u === s.u); r.position.set(WX + 0.2 + Math.max(0, k) * 0.12, altarTop + 0.035, 0); r.rotation.set(0, -Math.PI / 2, 0); }
    else { r.position.set(s.x ?? 0, 0.04, s.z ?? 0); r.rotation.set(0, s.r || 0, 0); }
    dirty = true;
  }
  function holdObj(o) {
    camera.add(o.root);
    o.root.position.set(0.32, -0.36, -0.55);
    o.root.rotation.set(0, Math.PI / 2, 0.45);
    o.root.scale.setScalar(0.75);
  }
  function syncSwords() {
    const seen = new Set();
    for (const s of me.swords) {
      seen.add(s.u);
      let o = objs.get(s.u);
      if (!o) {
        o = makeObj(s);
        objs.set(s.u, o);
        if (pendingThrow.has(s.u)) { pendingThrow.delete(s.u); o.anim = { kind: 'throw', t: -0.35 * throwIdx++, from: new THREE.Vector3(WX + 0.15, 1.9, (Math.random() - 0.5) * 1.2) }; }
        else if (pendingPop.has(s.u)) { pendingPop.delete(s.u); o.anim = { kind: 'pop', t: 0 }; }
      }
      o.s = s;
      if (o.key !== s.id + ':' + s.lv && !(anim && anim.res.before.u === s.u)) rebuild(o);
      if (carry === s.u) continue;
      if (!o.anim) placeObj(o);
    }
    for (const [u, o] of objs) if (!seen.has(u) && !o.anim) { o.root.removeFromParent(); disposeObject(o.root); objs.delete(u); }
    if (carry && !seen.has(carry)) { carry = null; hammer.visible = true; }
    throwIdx = 0;
  }
  let throwIdx = 0;
  const anvilSword = () => me?.swords.find((x) => x.loc === 'anvil');
  function pick(u) {
    const o = objs.get(u);
    if (!o || carry || anim) return;
    carry = u;
    holdObj(o);
    hammer.visible = false;
    dirty = true;
  }
  function put(to, extra = {}) {
    if (!carry) return;
    const o = objs.get(carry), u = carry;
    carry = null;
    hammer.visible = true;
    o.s = { ...o.s, loc: to, ...extra };
    placeObj(o);
    hooks.onPlace(u, to, extra);
  }
  function dropHere() {
    const fx = -Math.sin(controls.yaw), fz = -Math.cos(controls.yaw);
    let x = pl.x + fx * 0.8, z = pl.z + fz * 0.8;
    if (!free(x, z, 0)) { x = pl.x; z = pl.z; }
    put('floor', { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, r: Math.round((controls.yaw + Math.PI / 2) * 100) / 100 });
  }

  // ── 불꽃 · 파편 ──
  const NS = B ? 40 : 120;
  const sPos = new Float32Array(NS * 3).fill(-100), sCol = new Float32Array(NS * 3), sVel = new Float32Array(NS * 3), sLife = new Float32Array(NS);
  const sGeo = new THREE.BufferGeometry();
  sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
  sGeo.setAttribute('color', new THREE.BufferAttribute(sCol, 3));
  const sparks = new THREE.Points(sGeo, new THREE.PointsMaterial({ size: 0.035, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  sparks.frustumCulled = false;
  scene.add(sparks);
  let sparksOn = 0;
  function burst(at, amount, color, rainbow) {
    const c = new THREE.Color(color), n = Math.floor(NS * amount);
    for (let i = 0; i < n; i++) {
      sPos[i * 3] = at.x + (Math.random() - 0.5) * 0.3; sPos[i * 3 + 1] = at.y + 0.05; sPos[i * 3 + 2] = at.z;
      const a = Math.random() * TAU, sp = 1 + Math.random() * 2.5;
      sVel[i * 3] = Math.cos(a) * sp; sVel[i * 3 + 1] = 1.5 + Math.random() * 2.5; sVel[i * 3 + 2] = Math.sin(a) * sp * 0.6;
      if (rainbow) c.setHSL(Math.random(), 1, 0.6);
      sCol[i * 3] = c.r; sCol[i * 3 + 1] = c.g; sCol[i * 3 + 2] = c.b;
      sLife[i] = 0.5 + Math.random() * 0.6;
    }
    sGeo.attributes.color.needsUpdate = true;
    sparksOn = 1.2;
  }
  const shards = [];
  function shatter(at) {
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.03 + Math.random() * 0.04), iron);
      m.position.set(at.x + (Math.random() - 0.5) * 0.8, at.y, at.z);
      m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2);
      m.userData.life = 1;
      scene.add(m);
      shards.push(m);
    }
  }

  // ── 상호작용 대상 (바라보는 방향 + 거리) ──
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  const sv = (s) => `${D.swordName(s)}${s.id === 'base' ? '' : ' +' + s.lv}`;
  const carried = () => carry && objs.get(carry)?.s;
  function itemsNow() {
    const list = [];
    const an = anvilSword();
    list.push({ pos: holderPos, r: 2.6, w: 1.2, label: () => (carry ? (an ? '강화대에 이미 검이 있습니다' : '[E] 강화대에 올리기') : an ? `클릭: 망치질 · [E] ${sv(an)} 들기` : '빈 강화대 · 검을 들고 와서 [E]'), use: () => (carry ? !an && put('anvil') : an && pick(an.u)), anvil: true });
    for (const s of me.swords) {
      if (s.u === carry || s.loc === 'anvil') continue;
      const o = objs.get(s.u);
      if (!o || o.anim) continue;
      const pos = o.root.position.clone();
      if (s.loc === 'rack') pos.y += 0.3;
      list.push({ pos, r: 2.2, w: s.loc === 'floor' ? 1.4 : 1, label: () => (carry ? null : `[E] ${sv(s)} 줍기${s.loc === 'altar' ? ' (상납대에서 내리기)' : ''}`), use: () => pick(s.u) });
    }
    RACK_X.forEach((x, i) => { if (!me.swords.some((s) => s.loc === 'rack' && s.s === i && s.u !== carry)) list.push({ pos: P(x, rackY + 0.7, Dz - 0.15), r: 2.2, w: 0.9, label: () => (carry ? `[E] 진열대 ${i + 1}번 칸에 걸기` : null), use: () => put('rack', { s: i }) }); });
    const on = altarList().filter((s) => s.u !== carry), val = on.reduce((a, s) => a + D.swordValue(s), 0);
    list.push({ pos: P(WX + 0.5, altarTop, 0), r: 2.4, w: 1.2, label: () => (carry ? (carried()?.id === 'base' ? '기본검은 상납할 수 없습니다 · 먼저 각성시키세요' : `[E] 상납대에 올리기 (${fmt(D.swordValue(carried()))}G)`) : on.length ? `상납대 ${on.length}자루 · ${fmt(val)}G / 요구 ${fmt(me.quota)}G` : '상납대 · 검을 들고 와서 [E]'), use: () => { if (carry && carried()?.id !== 'base') put('altar'); } });
    list.push({ pos: P(bell.position.x, 1.05, bell.position.z), r: 2.0, label: () => (on.length ? `[E] 종 울리기 · ${on.length}자루 상납 (${fmt(val)}G / 요구 ${fmt(me.quota)}G)` : '상납의 종 · 상납대에 검을 올린 뒤 울리세요'), use: () => { if (on.length && !carry) { bellT = 0.8; hooks.onBell(); } } });
    list.push({ pos: P(ledger.position.x, 1.05, ledger.position.z), r: 2.0, label: () => (me.debt ? `[E] 빚 갚기 (남은 빚 ${fmt(me.debt)}G)` : '빚 장부 · 갚을 빚이 없습니다'), use: () => me.debt && hooks.onRepay() });
    shopSlots.forEach((sl, i) => { const it = me.shop?.[i]; if (!it) return; const sold = me.bought.day === me.day && me.bought.shop.includes(i); list.push({ pos: sl.pos, r: 2.2, label: () => (sold ? `${it.name} · 오늘은 매진` : `[E] ${it.name} 사기 · ${fmt(it.price)}G${it.desc ? ' · ' + it.desc : ''}`), use: () => !sold && hooks.onBuy('shop', i) }); });
    reaperItems.forEach(({ it, i, mesh }) => { const sold = me.bought.day === me.day && me.bought.reaper.includes(i); list.push({ pos: mesh.getWorldPosition(new THREE.Vector3()), r: 2.4, label: () => (sold ? `사신: "${it.name}은(는) 이미 넘겼다…"` : `[E] 사신에게서 ${it.name} 사기 · ${fmt(it.price)}G${it.desc ? ' · ' + it.desc : ''}`), use: () => !sold && hooks.onBuy('reaper', i) }); });
    list.push({ pos: P(1.15, 1.12, AZ + 0.15), r: 2.2, label: orbLabel, use: () => { if (me.orb?.charges > 0) hooks.onGaze(); } });
    list.push({ pos: bookPos, r: 2.0, label: () => '[E] 도감 보기', use: hooks.onDex });
    list.push({ pos: P(0, 1.2, Dz - 0.2), r: 2.2, label: () => (carry ? `[E] ${sv(carried())} 들고 섬으로 나가기 (장착)` : `[E] 섬으로 나가기 · 장착: ${sv(me.eq)}`), use: () => { const u = carry; if (u) put('floor', { x: 0.6, z: Dz - 0.8, r: 0.3 }); hooks.onDoor(u); } });
    return list;
  }
  const camDir = new THREE.Vector3(), tmp = new THREE.Vector3();
  let focus = null;
  function findFocus() {
    camera.getWorldDirection(camDir);
    let best = null, bs = 0;
    for (const it of itemsNow()) {
      tmp.copy(it.pos).sub(camera.position);
      const d = tmp.length();
      if (d > it.r) continue;
      const dot = tmp.dot(camDir) / d, need = 1 - 0.18 * (it.w || 1) / Math.max(0.6, d);
      if (dot > need && dot > bs && it.label()) { bs = dot; best = it; }
    }
    return best;
  }
  function orbLabel() {
    const o = me?.orb;
    if (!o) return '빈 받침대 · 상점에 수정구슬이 뜨면 사 오세요';
    if (o.charges <= 0) return '구슬이 탁해졌습니다 · 월요일에 다시 맑아집니다';
    if (oracle) return `예언: 다음 망치질은 「${D.OUTCOME_NAME[oracle]}」 · 남은 ${o.charges}/${D.ORB_CHARGES}`;
    return `[E] 수정구슬 들여다보기 (다음 강화 결과 · 남은 ${o.charges}/${D.ORB_CHARGES})`;
  }

  // ── 강화 / 상납 / 투척 연출 ──
  const OUT = { destroy: ['파괴 · 검 소실', '#ff6b6b'], damage: ['손상 -1', '#ffb066'], keep: ['유지', '#9be8a8'], success: ['성공', '#cfe6ff'], great: ['대성공', '#ff9cc8'], awaken: ['각성!', '#ffd98a'] };
  const OUT_COL = { destroy: 0xff4433, damage: 0xff9a3a, keep: 0xffc070, success: 0xbfe3ff, great: 0xff8ad0, awaken: 0xffe08a };
  let anim = null;
  function playEnhance(res) {
    if (res.divineStart || res.divine) divineEnd = Math.max(divineEnd, performance.now() / 1000 + (res.divineStart ? D.DIVINE_MS / 1000 : 0));
    const fast = performance.now() / 1000 < divineEnd;
    return new Promise((resolve) => { anim = { t: 0, res, resolve, hit: false, end: res.outcome === 'destroy' ? 1.0 : fast ? 0.2 : 0.5 }; dirty = true; });
  }
  function impact(res) {
    const o = res.outcome, at = holderPos.clone(), divine = performance.now() / 1000 < divineEnd;
    burst(at, o === 'great' || o === 'awaken' ? 1 : o === 'keep' ? 0.35 : 0.6, OUT_COL[o], o === 'great' || divine);
    shake = o === 'destroy' || o === 'great' || o === 'awaken' ? 0.05 : 0.015;
    flash = o === 'great' || o === 'awaken' ? 40 : o === 'destroy' ? 25 : 10;
    const gain = res.after && res.before.id !== 'base' ? res.after.lv - res.before.lv : 0;
    const name = o === 'awaken' ? `각성! ${D.SWORD_BY_ID[res.after.id].name}` : OUT[o][0] + (gain > 1 ? ` +${gain}` : gain === 1 ? ' +1' : '');
    const dv = o === 'destroy' || o === 'awaken' ? 0 : D.swordValue(res.after) - D.swordValue(res.before);
    Object.assign(lastRes, { text: name, color: OUT[o][1], sub: res.saved ? `${res.saved}이(가) 막아 냈습니다` : dv ? `${dv > 0 ? '+' : ''}${fmt(dv)} G` : '' });
    oracle = null;
    const ob = objs.get(res.before.u);
    if (o === 'destroy' && ob) { ob.root.removeFromParent(); disposeObject(ob.root); objs.delete(res.before.u); shatter(at); }
    else if (ob && res.after) { ob.s = { ...ob.s, ...res.after }; rebuild(ob); placeObj(ob); }
    redrawBoard();
  }
  function playSubmit(res) {
    for (const s of altarList()) {
      const o = objs.get(s.u);
      if (o) o.anim = { kind: 'sink', t: 0 };
    }
    burst(new THREE.Vector3(WX + 0.5, altarTop, 0), res.clear ? 1 : 0.4, res.clear ? 0xffe08a : 0xff5a3a, false);
    eyeFlash = 1.2;
  }
  let eyeFlash = 0;
  function playThrown(us) { us.forEach((u) => pendingThrow.add(u)); eyeFlash = 1.5; }
  function playBought(us) { us.forEach((u) => pendingPop.add(u)); }
  function redrawBoard() { if (me) oddsB.redraw(anvilSword()); }

  function paintOrb() {
    const o = me?.orb, has = !!o, clear = has && o.charges > 0;
    orbShell.visible = orbCore.visible = has;
    orbShell.material.color.set(clear ? 0xbfe6ff : 0x8a8a8a);
    orbShell.material.opacity = clear ? 0.35 : 0.85;
    orbCore.material.color.set(oracle ? OC[oracle] : clear ? '#5ab8ff' : '#555');
    orbCore.material.opacity = clear ? 0.9 : 0.3;
    orbLight.color.set(orbCore.material.color);
    orbLight.intensity = clear ? (oracle ? 3 : 1.5) : 0;
    dirty = true;
  }
  function setOracle(outcome) { oracle = outcome; paintOrb(); redrawBoard(); }

  function syncShop() {
    shopSlots.forEach((sl, i) => {
      const it = me.shop?.[i], sold = me.bought.day === me.day && me.bought.shop.includes(i), key = me.day + ':' + (it?.k || '') + sold;
      if (key === sl.key) return;
      sl.key = key;
      if (sl.item) { sl.item.removeFromParent(); disposeObject(sl.item); sl.item = null; }
      if (it && !sold) { sl.item = itemMesh(it); sl.item.position.x = 0.05; sl.g.add(sl.item); }
      sl.tag.redraw(it, sold);
    });
  }

  function setPlayer(m) {
    me = m;
    if (m.divineLeft > 0) divineEnd = performance.now() / 1000 + m.divineLeft / 1000;
    syncSwords();
    calB.redraw(m.round);
    quotaB.redraw(m);
    strikeB.forEach((b, i) => b.redraw(i < m.strikes));
    oracle = m.oracle || null;
    paintOrb();
    syncShop();
    syncReaper(m);
    redrawBoard();
    dirty = true;
  }
  function resync() { if (me) { if (carry) { const o = objs.get(carry); if (o) placeObj(o); carry = null; hammer.visible = true; } syncSwords(); } }

  // ── 이동 · 충돌 ──
  const pl = { x: 0, z: 1.2 };
  const boxes = () => [
    [-W, W, -Dz, -2.6], [-0.75, 0.95, AZ - 0.45, AZ + 0.45], [0.95, 1.35, AZ - 0.05, AZ + 0.35], [-1.4, -1.0, AZ + 0.05, AZ + 0.45], [-W, -2.15, -Dz, -2.0],
    [-W, WX + 0.9, -0.9, 0.9], [WX + 0.35, WX + 0.65, 1.0, 1.3], [WX + 0.35, WX + 0.65, -1.3, -1.0], [EX - 0.7, W, -1.35, 1.35],
    ...(reaper ? [[reaperPos.x - 0.45, reaperPos.x + 0.45, reaperPos.z - 0.45, reaperPos.z + 0.45]] : []),
  ];
  const free = (x, z, pad = 0.3) => Math.abs(x) < W - 0.35 && Math.abs(z) < Dz - 0.35 && !boxes().some(([x0, x1, z0, z1]) => x > x0 - pad && x < x1 + pad && z > z0 - pad && z < z1 + pad);

  const onPrimary = () => {
    if (carry) return;
    swingT = swingDur = performance.now() / 1000 < divineEnd ? 0.16 : 0.32;
    if (focus?.anvil && anvilSword() && !anim) hooks.onHammer();
  };
  const onKey = (code) => {
    if (code !== 'KeyE') return;
    if (focus) focus.use();
    else if (carry) dropHere();
  };

  function resize() { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 80 : 68; camera.updateProjectionMatrix(); dirty = true; }
  resize();

  let flip = false, hintText, lastDivineDraw = 0;
  const rainbow = new THREE.Color();
  function update(dt, t) {
    let need = dirty;
    dirty = false;
    flip = !flip;
    const mv = controls.moveVec(2.6, dt);
    if (mv) {
      if (free(pl.x + mv.dx, pl.z + mv.dz)) { pl.x += mv.dx; pl.z += mv.dz; }
      else if (free(pl.x + mv.dx, pl.z)) pl.x += mv.dx;
      else if (free(pl.x, pl.z + mv.dz)) pl.z += mv.dz;
      need = true;
    }
    const bob = mv ? Math.sin(t * 9) * 0.025 : 0, sh = shake ? (Math.random() - 0.5) * shake : 0;
    camera.position.set(pl.x + sh, 1.62 + bob + sh, pl.z);
    if (camera.rotation.x !== controls.pitch || camera.rotation.y !== controls.yaw) need = true;
    camera.rotation.set(controls.pitch, controls.yaw, 0);

    if (swingT > 0) {
      need = true;
      swingT = Math.max(0, swingT - dt);
      const k = Math.sin((1 - swingT / swingDur) * Math.PI);
      hammer.rotation.set(-k * 1.4, 0, -0.2);
    } else hammer.rotation.set(0.15, 0, -0.2);
    hammer.position.y = -0.52 + bob;

    if (anim) {
      need = true;
      anim.t += dt;
      if (anim.t >= 0.05 && !anim.hit) { anim.hit = true; impact(anim.res); }
      if (anim.t >= anim.end) { const r = anim.resolve; anim = null; r(); }
    }
    // 검 애니메이션: 창문에서 던짐 / 상점에서 생김 / 상납대로 가라앉음
    for (const [u, o] of objs) {
      const a = o.anim;
      if (!a) continue;
      need = true;
      a.t += dt;
      if (a.kind === 'throw') {
        if (a.t < 0) { o.root.visible = false; continue; }
        o.root.visible = true;
        const k = Math.min(1, a.t / 0.75), to = new THREE.Vector3(o.s.x, 0.04, o.s.z);
        o.root.position.lerpVectors(a.from, to, k);
        o.root.position.y += Math.sin(k * Math.PI) * 0.9;
        o.root.rotation.set(0, (o.s.r || 0) + (1 - k) * 9, (1 - k) * 4);
        if (k >= 1) { o.anim = null; placeObj(o); burst(to, 0.15, 0xffc070, false); }
      } else if (a.kind === 'pop') {
        const k = Math.min(1, a.t / 0.5);
        placeObj(o);
        o.root.scale.setScalar(k);
        if (k >= 1) { o.anim = null; burst(o.root.position, 0.2, 0x9fe8ff, true); }
      } else if (a.kind === 'sink') {
        o.root.position.y -= dt * 0.5;
        if (a.t > 0.9) { o.root.removeFromParent(); disposeObject(o.root); objs.delete(u); }
      }
    }
    if (sparksOn > 0) {
      need = true;
      sparksOn -= dt;
      for (let i = 0; i < NS; i++) {
        if (sLife[i] <= 0) { sPos[i * 3 + 1] = -100; continue; }
        sLife[i] -= dt;
        sVel[i * 3 + 1] -= 9 * dt;
        sPos[i * 3] += sVel[i * 3] * dt; sPos[i * 3 + 1] += sVel[i * 3 + 1] * dt; sPos[i * 3 + 2] += sVel[i * 3 + 2] * dt;
      }
      sGeo.attributes.position.needsUpdate = true;
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      const m = shards[i];
      need = true;
      m.userData.v.y -= 9 * dt;
      m.position.addScaledVector(m.userData.v, dt);
      if (m.position.y < 0.02) { m.position.y = 0.02; m.userData.v.set(0, 0, 0); }
      if ((m.userData.life -= dt * 0.8) <= 0) { scene.remove(m); m.geometry.dispose(); shards.splice(i, 1); }
    }
    if (shake > 0) shake = Math.max(0, shake - dt * 0.15);
    if (flash > 0) { need = true; flash = Math.max(0, flash - dt * 80); }
    spot.intensity = 30 + flash + (B ? 0 : Math.sin(t * 13) * 0.5);

    // 신내림: 강화대 위 검이 무지개빛, 확률판 테두리 무지개, 남은 시간 표시
    const divine = t < divineEnd || performance.now() / 1000 < divineEnd;
    if (divine) {
      need = true;
      rainbow.setHSL((t * 0.6) % 1, 1, 0.6);
      divineLight.color.copy(rainbow); divineLight.intensity = 4;
      const an = anvilSword(), o = an && objs.get(an.u);
      if (o) o.sword.traverse((c) => { if (c.material?.emissive) { c.material.userData.e0 ??= c.material.emissive.getHex(); c.material.emissive.copy(rainbow); c.material.emissiveIntensity = Math.max(c.material.emissiveIntensity, 0.8); } });
      if (t - lastDivineDraw > 0.1) { lastDivineDraw = t; redrawBoard(); }
      if (flip) burst(holderPos, 0.04, rainbow.getHex(), true);
    } else if (divineLight.intensity > 0) {
      divineLight.intensity = 0;
      const an = anvilSword(), o = an && objs.get(an.u);
      if (o) rebuild(o), placeObj(o);
      redrawBoard();
    }

    // 촛불 · 화로 · 구슬 · 깃발 (밸런스 모드는 장식만 30fps)
    if (!B || flip) {
      flames.forEach((f, i) => { const k = 0.85 + Math.sin(t * 17 + i * 3) * 0.1 + Math.sin(t * 7 + i) * 0.06; f.scale.y = 0.09 * k; });
      forgeFlames.forEach(({ f, ph, base }) => { const k = 0.7 + Math.sin(t * 9 + ph) * 0.2 + Math.sin(t * 23 + ph * 2) * 0.1; f.scale.set(base * 0.55 * (0.9 + Math.sin(t * 5 + ph) * 0.1), base * k, 1); });
      coals.material.color.setScalar(0.88 + Math.sin(t * 3.1) * 0.08 + Math.sin(t * 7.7) * 0.04);
      forgeLight.intensity = 9 + Math.sin(t * 11) * 1.2 + Math.sin(t * 5.3) * 0.8;
      for (let i = 0; i < NE; i++) { const sd = eSeed[i], ph = (t * (0.25 + sd * 0.2) + sd) % 1; ePos[i * 3] = -2.95 + Math.sin(sd * 40 + t) * 0.35 * (1 - ph); ePos[i * 3 + 1] = 0.95 + ph * 1.6; ePos[i * 3 + 2] = -2.7 + Math.cos(sd * 30 + t) * 0.3 * (1 - ph); }
      eGeo.attributes.position.needsUpdate = true;
      if (orbCore.visible) { orbCore.rotation.y = t * 0.8; orbCore.rotation.x = t * 0.5; orbCore.scale.setScalar(1 + Math.sin(t * 2) * 0.06); }
      if (!B) banners.forEach((bm, i) => (bm.rotation.x = Math.sin(t * 0.7 + i) * 0.03));
      if (reaper) reaper.userData.update(t);
      reaperItems.forEach(({ mesh }, i) => { mesh.rotation.y = t * 0.6 + i; });
      shopSlots.forEach((sl, i) => { if (sl.item && !B) sl.item.rotation.y = t * 0.5 + i; });
      need = true;
    }
    if (bellT > 0) { need = true; bellT -= dt; dome.rotation.z = Math.sin(bellT * 40) * bellT * 0.5; }
    const blink = t % 5 < 0.15 ? 0.1 : 1;
    if (eyeFlash > 0) { eyeFlash -= dt; eyeLight.intensity = 3 + eyeFlash * 8; need = true; } else eyeLight.intensity = 3;
    if (eye.scale.y !== 0.35 * blink) { eye.scale.y = 0.35 * blink; pupil.visible = blink > 0.5; need = true; }

    // 높은 강화 검 애니메이션 (강화대·진열대) — 밸런스 모드는 30fps
    if (!B || flip) for (const o of objs.values()) if (o.sword.userData.animated && o.s.loc !== 'floor') { o.sword.userData.update(t); need = true; }
    const an = anvilSword();
    if (an && an.lv >= 20 && carry !== an.u) { const o = objs.get(an.u); if (o && !o.anim) { o.root.position.y = holderPos.y + 0.06 + Math.sin(t * 1.6) * 0.02; need = true; } }

    if (me) {
      focus = findFocus();
      const h = focus ? focus.label() : carry ? '[E] 바닥에 내려놓기' : null;
      if (h !== hintText) { hintText = h; hooks.hint(h); }
    }
    return need;
  }

  // 시작 화면용: 카메라가 강화대 주위를 천천히 돈다
  let shown = null;
  function showcase(s) {
    if (me) return;
    shown = makeObj({ u: -1, loc: 'anvil', ...s });
    placeObj(shown);
  }
  function attract(t) {
    const a = -0.6 + Math.sin(t * 0.08) * 0.7;
    camera.position.set(Math.sin(a) * 2.3, 1.55 + Math.sin(t * 0.13) * 0.1, AZ + Math.cos(a) * 2.3);
    camera.lookAt(0, 1.05, AZ);
    hammer.visible = false;
    shown?.sword.userData.update?.(t);
  }
  return {
    scene, camera, update, resize, setPlayer, playEnhance, playSubmit, playThrown, playBought, setOracle, onPrimary, onKey, attract, showcase, resync,
    enter(fromDoor) {
      if (shown) { shown.root.removeFromParent(); disposeObject(shown.root); shown = null; }
      hammer.visible = !carry;
      controls.yaw = 0;
      controls.pitch = fromDoor ? 0 : -0.12;
      Object.assign(pl, fromDoor ? { x: 0, z: Dz - 1.0 } : { x: 0, z: -0.4 });
      hintText = undefined;
      dirty = true;
    },
    invalidate: () => { dirty = true; },
    debugMe: pl,
    isCarrying: () => !!carry,
  };
}
