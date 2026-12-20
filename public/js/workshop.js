// 작업실 — 1인칭으로 걸어 다니며 직접 조작 (보내준 영상 구조 참고)
//  북쪽: 작업대(검) + 뒤에 세운 확률판 + 벽의 달력(START, 지난 날 X)
//  서쪽: 쇠창살 상납 창문(안쪽 붉은 눈) + 상납대 + 실패 문양 3개(X)
//  동쪽: 금테 초록 진열장(상인) + 종
//  남쪽: 섬으로 나가는 문
// 조작: 클릭 = 망치질(강화) · E = 검 들기/내려놓기, 상납, 종, 상인 물건, 수정구슬, 도감, 문
import * as THREE from 'three';
import * as D from './data.js';
import { buildSword, disposeObject } from './sword.js';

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
    g.fillStyle = 'rgba(0,0,0,.18)';
    for (let k = 0; k < 6; k++) g.fillRect(x + 3 + rnd() * (bw - 12), r * bh + 3 + rnd() * (bh - 10), 6, 3);
  }
};
const planks = (seed) => (g, w, h) => {
  const rnd = D.mulberry32(seed), rows = 6, ph = h / rows;
  for (let i = 0; i < rows; i++) {
    g.fillStyle = `hsl(24, 30%, ${11 + rnd() * 7}%)`; g.fillRect(0, i * ph, w, ph);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, i * ph, w, 3); g.fillRect(rnd() * w, i * ph, 3, ph);
  }
};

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

  // ── 방 (8 x 7, 높이 3.6) ──
  const W = 4, Dz = 3.5, H = 3.6;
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
  for (const [x, z] of [[-W + 0.12, -Dz + 0.12], [W - 0.12, -Dz + 0.12], [-W + 0.12, Dz - 0.12], [W - 0.12, Dz - 0.12]]) add(new THREE.BoxGeometry(0.25, H, 0.25), darkWood, x, H / 2, z);
  for (const z of [-2.2, 0, 2.2]) add(new THREE.BoxGeometry(W * 2, 0.2, 0.25), darkWood, 0, H - 0.1, z);

  // ── 조명 ──
  scene.add(new THREE.AmbientLight(0x4a3624, 0.95));
  const spot = new THREE.SpotLight(0xffc27a, 30, 7, 0.7, 0.55, 1.6); // 샹들리에에서 강화대로
  spot.position.set(0, 2.8, -1.9);
  spot.target.position.set(0, 0.9, -1.9);
  scene.add(spot, spot.target);
  if (!B) { spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0006; }
  const wl = new THREE.PointLight(0xff9a50, 6, 6, 1.6); wl.position.set(-2.8, 2.6, 0); scene.add(wl); // 상납 창문 쪽
  const el2 = new THREE.PointLight(0x9fd8a8, 6, 6, 1.4); el2.position.set(2.8, 2.6, 0); scene.add(el2); // 진열장 쪽
  const dl = new THREE.PointLight(0xffb070, 6, 6, 1.4); dl.position.set(0, 2.6, 2.0); scene.add(dl); // 문 쪽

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
  add(new THREE.PlaneGeometry(3.2, 2.4), std({ map: rug.t, roughness: 1 }), 0, 0.005, -1.4, 0, -Math.PI / 2).receiveShadow = true;

  // ── 강화대: 룬이 새겨진 석조 받침 + 모루 ──
  const AZ = -1.9;
  const stoneDark = std({ color: 0x3a3836, roughness: 0.9, flatShading: true });
  add(new THREE.CylinderGeometry(0.6, 0.72, 0.5, 8), stoneDark, 0, 0.25, AZ);
  add(new THREE.TorusGeometry(0.61, 0.025, 6, 8), goldM, 0, 0.5, AZ, 0, Math.PI / 2);
  add(new THREE.TorusGeometry(0.72, 0.025, 6, 8), goldM, 0, 0.02, AZ, 0, Math.PI / 2);
  const runeT = board(512, 64, (g, w, h) => {
    g.fillStyle = '#120804'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffb347'; g.font = '40px serif'; g.textAlign = 'center';
    const r = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';
    for (let i = 0; i < 16; i++) g.fillText(r[(i * 7) % r.length], (i + 0.5) * (w / 16), 48);
  });
  runeT.redraw();
  runeT.t.wrapS = THREE.RepeatWrapping;
  const runeBand = new THREE.Mesh(new THREE.CylinderGeometry(0.665, 0.665, 0.09, 8, 1, true), new THREE.MeshStandardMaterial({ map: runeT.t, emissive: 0xff8a2a, emissiveMap: runeT.t, emissiveIntensity: 1.6, roughness: 0.8 }));
  runeBand.position.set(0, 0.22, AZ);
  scene.add(runeBand);
  const anvilM = new (B ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial)({ color: 0x3a3c42, metalness: 1, roughness: 0.38, ...(B ? {} : { clearcoat: 0.3 }) });
  add(new THREE.BoxGeometry(0.56, 0.12, 0.42), anvilM, 0, 0.56, AZ);
  add(new THREE.BoxGeometry(0.32, 0.22, 0.26), anvilM, 0, 0.73, AZ);
  add(new THREE.BoxGeometry(1.0, 0.14, 0.34), anvilM, 0, 0.9, AZ);
  const horn = add(new THREE.ConeGeometry(0.17, 0.46, 20), anvilM, 0.72, 0.9, AZ);
  horn.rotation.z = -Math.PI / 2;
  horn.scale.set(1, 1, 0.8);
  add(new THREE.BoxGeometry(0.16, 0.1, 0.26), anvilM, -0.58, 0.92, AZ);
  add(new THREE.BoxGeometry(0.98, 0.005, 0.3), std({ color: 0x8a8e98, metalness: 1, roughness: 0.15 }), 0, 0.972, AZ);
  const holder = new THREE.Group();
  holder.position.set(0, 0.99, AZ);
  scene.add(holder);

  // ── 샹들리에 (촛불) ──
  const chand = new THREE.Group();
  chand.position.set(0, 2.85, AZ);
  scene.add(chand);
  add(new THREE.TorusGeometry(0.55, 0.025, 6, 24), iron, 0, 0, 0, 0, Math.PI / 2, chand);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = add(new THREE.CylinderGeometry(0.008, 0.008, 0.85, 4), iron, Math.cos(a) * 0.27, 0.4, Math.sin(a) * 0.27, 0, 0, chand); c.rotation.z = Math.cos(a) * 0.55; c.rotation.x = -Math.sin(a) * 0.55; }
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffc46a });
  const flames = [];
  const candle = (parent, x, y, z, hgt) => {
    add(new THREE.CylinderGeometry(0.025, 0.028, hgt, 8), std({ color: 0xeadfc8, roughness: 0.6 }), x, y + hgt / 2, z, 0, 0, parent);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.07, 8), flameM);
    f.position.set(x, y + hgt + 0.035, z);
    parent.add(f);
    flames.push(f);
  };
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; candle(chand, Math.cos(a) * 0.55, 0.02, Math.sin(a) * 0.55, 0.12); }

  // ── 북쪽 벽: 작업대 · 공구 · 촛대 · 화로 · 담금질 통 ──
  const tableZ = -3.05;
  const benchT = tex(TS / 2, planks(3));
  add(new THREE.BoxGeometry(3.6, 0.12, 0.75), std({ map: benchT, roughness: 0.7 }), 0.7, 0.95, tableZ);
  for (const x of [-0.95, 2.35]) for (const z of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.14, 0.9, 0.14), darkWood, x, 0.45, tableZ + z);
  for (const x of [-1.0, 2.4]) add(new THREE.BoxGeometry(0.08, 0.13, 0.78), iron, x, 0.95, tableZ); // 쇠 모서리
  add(new THREE.BoxGeometry(3.4, 0.06, 0.06), darkWood, 0.7, 2.05, -Dz + 0.06); // 공구 걸이
  const toolM = std({ color: 0x4a4c52, metalness: 0.9, roughness: 0.4 }), handleM = std({ color: 0x6a4626 });
  [-0.4, 0.1, 0.6].forEach((x, i) => { // 걸린 망치들
    add(new THREE.CylinderGeometry(0.015, 0.018, 0.42 - i * 0.05, 6), handleM, x, 1.82 + i * 0.02, -Dz + 0.1);
    add(new THREE.BoxGeometry(0.14 - i * 0.02, 0.07, 0.07), toolM, x, 1.6 + i * 0.045, -Dz + 0.1);
  });
  for (const x of [1.15, 1.35]) { const t = add(new THREE.BoxGeometry(0.02, 0.55, 0.02), toolM, x, 1.75, -Dz + 0.1); t.rotation.z = x < 1.2 ? 0.08 : -0.08; } // 집게
  add(new THREE.BoxGeometry(0.5, 0.03, 0.12), toolM, 0.3, 1.02, tableZ + 0.1, 0.3); // 줄
  add(new THREE.BoxGeometry(0.3, 0.06, 0.14), std({ color: 0x6b6f78, roughness: 0.9 }), 0.9, 1.04, tableZ + 0.05, -0.2); // 숫돌
  for (const [x, h] of [[1.85, 0.22], [1.97, 0.14], [2.08, 0.3]]) candle(scene, x, 1.01, tableZ + 0.15, h);
  for (let i = 0; i < 5; i++) add(new THREE.CylinderGeometry(0.06, 0.07, 0.2 + (i % 2) * 0.08, 10), std({ color: [0x5b3a1e, 0x2d4a3a, 0x4a2a2a, 0x3a3a52, 0x6a5a2a][i], roughness: 0.5 }), 0.2 + i * 0.35, 2.55, -Dz + 0.15);
  add(new THREE.BoxGeometry(2.0, 0.05, 0.3), darkWood, 0.9, 2.42, -Dz + 0.15);
  // 화로 (북서쪽 모서리)
  const forge = new THREE.Group();
  forge.position.set(-2.95, 0, -2.75);
  scene.add(forge);
  const brickF = std({ map: tex(TS / 2, brick(12, 10, 16), 1, 1), roughness: 0.95 });
  add(new THREE.BoxGeometry(1.5, 0.9, 1.3), brickF, 0, 0.45, 0, 0, 0, forge);
  const coalT = board(128, 128, (g, w, h) => { g.fillStyle = '#300800'; g.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { g.fillStyle = `hsl(${15 + Math.random() * 25},100%,${30 + Math.random() * 40}%)`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 6, 0, TAU); g.fill(); } });
  coalT.redraw();
  const coalM = new THREE.MeshStandardMaterial({ map: coalT.t, emissive: 0xff6a1a, emissiveMap: coalT.t, emissiveIntensity: 2.2 });
  add(new THREE.BoxGeometry(1.1, 0.05, 0.9), coalM, 0.05, 0.92, 0.05, 0, 0, forge);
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
  add(new THREE.BoxGeometry(0.5, 0.25, 0.8), std({ color: 0x4a2a1a }), -2.05, 0.6, -2.55, 0, 0.3); // 풀무
  // 담금질 통
  add(new THREE.CylinderGeometry(0.33, 0.3, 0.75, 16), std({ map: tex(128, planks(4)), roughness: 0.8 }), -1.65, 0.375, -3.05);
  for (const y of [0.15, 0.6]) add(new THREE.TorusGeometry(0.325, 0.015, 6, 20), iron, -1.65, y, -3.05, 0, Math.PI / 2);
  add(new THREE.CircleGeometry(0.3, 20), std({ color: 0x0b1d2a, metalness: 0.3, roughness: 0.05 }), -1.65, 0.7, -3.05, 0, -Math.PI / 2);

  // ── 깃발 ──
  const bannerT = board(256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, '#4a0a0e'); gr.addColorStop(0.5, '#7a141a'); gr.addColorStop(1, '#4a0a0e');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h * 0.85); g.lineTo(w / 2, h); g.lineTo(0, h * 0.85); g.fill();
    g.strokeStyle = '#d4a347'; g.lineWidth = 8; g.beginPath(); g.moveTo(12, 0); g.lineTo(12, h * 0.84); g.lineTo(w / 2, h * 0.97); g.lineTo(w - 12, h * 0.84); g.lineTo(w - 12, 0); g.stroke();
    g.fillStyle = '#e0b04f'; g.save(); g.translate(w / 2, h * 0.45); // 검 문양
    g.fillRect(-6, -150, 12, 200); g.beginPath(); g.moveTo(-6, -150); g.lineTo(0, -175); g.lineTo(6, -150); g.fill();
    g.fillRect(-45, 45, 90, 12); g.fillRect(-5, 57, 10, 45); g.beginPath(); g.arc(0, 108, 10, 0, TAU); g.fill();
    g.strokeStyle = '#e0b04f'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 80, 0, TAU); g.stroke(); g.restore();
  });
  bannerT.redraw();
  const bannerM = new THREE.MeshStandardMaterial({ map: bannerT.t, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide, roughness: 0.9 });
  const banners = [];
  for (const [x, z, ry] of [[-1.8, Dz - 0.04, Math.PI], [1.8, Dz - 0.04, Math.PI], [2.9, -Dz + 0.04, 0]]) {
    const bm = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.6), bannerM);
    bm.position.set(x, 2.35, z);
    bm.rotation.y = ry;
    scene.add(bm);
    add(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), goldM, x, 3.16, z + (ry ? -0.05 : 0.05), 0, 0).rotation.z = Math.PI / 2;
    banners.push(bm);
  }

  const lastRes = { text: '', color: '#e8dcc4', sub: '', destroyed: false };
  const OC = { destroy: '#ff6b6b', damage: '#ffb066', keep: '#9be8a8', success: '#cfe6ff', great: '#ff9cc8' };
  const oddsB = board(1024, 576, (g, w, h, me) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#8a6c4c'); grd.addColorStop(1, '#5e4630');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(30,18,8,.8)'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10);
    if (!me) return;
    const s = me.sword, def = D.SWORD_BY_ID[s.id], destroyed = lastRes.destroyed;
    g.fillStyle = destroyed ? '#ff7b7b' : '#f6ecda';
    g.font = 'bold 64px sans-serif'; g.textAlign = 'left'; g.fillText(destroyed ? '파괴' : def.name, 50, 100);
    g.textAlign = 'right'; g.fillText(destroyed ? '' : '+' + s.level, w - 50, 100);
    g.font = '26px sans-serif'; g.textAlign = 'left'; g.fillStyle = '#e8dcc4'; g.fillText('상납 가치', 52, 160);
    g.font = 'bold 76px sans-serif'; g.textAlign = 'right'; g.fillStyle = '#f6ecda';
    g.fillText(destroyed ? '0 G' : fmt(D.swordValue(s)) + ' G', w - 50, 200);
    if (lastRes.text) {
      g.font = 'bold 34px sans-serif'; g.textAlign = 'left'; g.fillStyle = lastRes.color; g.fillText(lastRes.text, 52, 210);
      g.font = '24px sans-serif'; g.fillStyle = '#e8dcc4'; g.fillText(lastRes.sub, 52, 250);
    }
    const o = D.odds(s.level), cols = [['파괴', 'destroy', '#ff7b7b'], ['손상', 'damage', '#ffb066'], ['유지', 'keep', '#9be8a8'], ['성공', 'success', '#e6f2ff'], ['대성공', 'great', '#ff9cc8']];
    const cw = (w - 100) / 5;
    cols.forEach(([l, k, c], i) => {
      const x = 50 + i * cw;
      g.fillStyle = c; g.fillRect(x + 10, 290, cw - 20, 4);
      g.textAlign = 'center'; g.font = '28px sans-serif'; g.fillText(l, x + cw / 2, 335);
      g.font = 'bold 40px sans-serif'; g.fillText(o[k].toFixed(1) + '%', x + cw / 2, 385);
    });
    let x = 60;
    cols.forEach(([, k, c]) => { const ww = ((w - 120) * o[k]) / 100; g.fillStyle = c; g.fillRect(x, 420, ww, 8); x += ww; });
    g.textAlign = 'center'; g.font = '26px sans-serif'; g.fillStyle = '#f6ecda';
    const max = s.level >= D.MAX_LEVEL;
    g.fillText(max ? '최대 강화에 도달했습니다' : `망치로 내려치기 (클릭) · 비용 ${fmt(D.enhanceCost(s.level, me.debt))}G${me.debt ? ' (빚 +20%)' : ''}`, w / 2, 485);
    if (oracle) { g.fillStyle = OC[oracle]; g.font = 'bold 28px sans-serif'; g.fillText(`🔮 수정구슬의 예언: 다음 망치질은 「${D.OUTCOME_NAME[oracle]}」`, w / 2, 532); }
    else { g.fillStyle = '#cdbfa6'; g.font = '24px sans-serif'; g.fillText(`${D.ELEMENTS[def.el].name} 속성 · 공격력 ${fmt(D.attackPower(s))}`, w / 2, 530); }
  });
  const oddsMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.07), new THREE.MeshBasicMaterial({ map: oddsB.t, toneMapped: false }));
  oddsMesh.position.set(0, 1.78, AZ - 0.68);
  oddsMesh.rotation.x = -0.1;
  scene.add(oddsMesh);
  for (const x of [-1.0, 1.0]) { add(new THREE.CylinderGeometry(0.03, 0.04, 2.3, 8), iron, x, 1.15, AZ - 0.72); add(new THREE.ConeGeometry(0.05, 0.14, 8), goldM, x, 2.36, AZ - 0.72); }
  add(new THREE.BoxGeometry(2.06, 0.05, 0.05), iron, 0, 2.32, AZ - 0.72);
  add(new THREE.BoxGeometry(2.0, 1.15, 0.03), darkWood, 0, 1.78, AZ - 0.71).rotation.x = -0.1;

  const calB = board(TS, Math.round(TS * 1.15), (g, w, h, round) => {
    g.fillStyle = '#d6c7a4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#4a3826'; g.textAlign = 'center'; g.font = `${w * 0.12}px serif`;
    g.fillText(`${new Date().getMonth() + 1}월`, w / 2, h * 0.12);
    g.fillRect(w * 0.08, h * 0.15, w * 0.84, 2);
    const cw = (w * 0.84) / 7, ch = (h * 0.78) / 5;
    for (let d = 1; d <= 31; d++) {
      const cx = w * 0.08 + ((d - 1) % 7) * cw + cw / 2, cy = h * 0.2 + Math.floor((d - 1) / 7) * ch + ch / 2;
      g.fillStyle = '#4a3826'; g.font = `${w * 0.065}px serif`; g.fillText(d === 1 ? '' : String(d), cx, cy + w * 0.02);
      if (d % 7 === 0) { g.font = `${w * 0.045}px serif`; g.fillStyle = '#3a6a7a'; g.fillText('⚖', cx, cy + w * 0.07); }
      if (d === 1) { g.strokeStyle = '#b8321f'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, cw * 0.38, 0, TAU); g.stroke(); g.fillStyle = '#b8321f'; g.font = `bold ${w * 0.035}px sans-serif`; g.fillText('START', cx, cy + 4); }
      if (d < round && d > 1) { g.strokeStyle = '#a81e1e'; g.lineWidth = 4; const r = cw * 0.28; g.beginPath(); g.moveTo(cx - r, cy - r); g.lineTo(cx + r, cy + r); g.moveTo(cx + r, cy - r); g.lineTo(cx - r, cy + r); g.stroke(); }
      if (d === round && d > 1) { g.strokeStyle = '#b8321f'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, cw * 0.38, 0, TAU); g.stroke(); }
    }
  });
  add(new THREE.PlaneGeometry(0.8, 0.92), std({ map: calB.t, roughness: 1 }), -0.95, 2.0, -Dz + 0.02);

  // 손에 든 망치
  const hammer = new THREE.Group();
  const hHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.55, 8), std({ color: 0x6a4626 }));
  hHandle.position.y = 0.2;
  const hHead = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.15), std({ color: 0x5a4632, roughness: 0.7 }));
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
  let carry = null, swingT = 0;

  // ── 서쪽: 상납 창문 · 상납대 · 실패 문양 ──
  const WX = -W + 0.02;
  add(new THREE.BoxGeometry(0.4, 1.6, 2.0), std({ color: 0x050303 }), WX - 0.1, 1.85, 0);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.35, 20, 12), new THREE.MeshBasicMaterial({ color: 0xff3a1a }));
  eye.scale.set(0.15, 0.35, 1.3);
  eye.position.set(WX + 0.02, 1.9, 0);
  scene.add(eye);
  const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.05), new THREE.MeshBasicMaterial({ color: 0x110000 }));
  pupil.position.set(WX + 0.08, 1.9, 0);
  scene.add(pupil);
  const eyeLight = new THREE.PointLight(0xff3010, 3, 3, 1.6);
  eyeLight.position.set(WX + 0.5, 1.9, 0);
  scene.add(eyeLight);
  for (let i = 0; i < 9; i++) add(new THREE.CylinderGeometry(0.025, 0.025, 1.6, 6), iron, WX + 0.12, 1.85, -0.9 + i * 0.225);
  for (const y of [1.25, 2.45]) add(new THREE.BoxGeometry(0.1, 0.12, 2.1), iron, WX + 0.12, y, 0);
  add(new THREE.BoxGeometry(0.15, 0.25, 2.3), iron, WX + 0.12, 2.75, 0);
  // 상납대
  add(new THREE.BoxGeometry(0.8, 1.0, 1.6), std({ color: 0x3b2c22 }), WX + 0.45, 0.5, 0);
  add(new THREE.BoxGeometry(0.9, 0.06, 1.7), darkWood, WX + 0.45, 1.03, 0);
  const altarSpot = new THREE.Group();
  altarSpot.position.set(WX + 0.5, 1.08, 0);
  scene.add(altarSpot);
  const quotaB = board(512, 256, (g, w, h, me) => {
    g.fillStyle = '#20150d'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#6b4a2b'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#e8dcc4'; g.font = '26px sans-serif'; g.textAlign = 'left';
    g.fillText('검 요구가치', 24, 60); g.fillText('올려놓은 가치', 24, 120); g.fillText('남은 검', 24, 180);
    g.textAlign = 'right'; g.font = 'bold 32px sans-serif';
    g.fillText(fmt(me.quota), w - 24, 60);
    g.fillStyle = me.submitted >= me.quota ? '#9be8a8' : '#ffd98a'; g.fillText(fmt(me.submitted), w - 24, 120);
    g.fillStyle = '#e8dcc4'; g.fillText(me.swordsLeft + '자루', w - 24, 180);
    g.font = '20px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#cdbfa6'; g.fillText('검을 들고 와서 [E] 상납', w / 2, 232);
  });
  const quotaMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.375), new THREE.MeshBasicMaterial({ map: quotaB.t, toneMapped: false }));
  quotaMesh.position.set(WX + 0.86, 0.72, 0);
  quotaMesh.rotation.y = Math.PI / 2;
  scene.add(quotaMesh);
  // 실패 문양 3개 (붉은 발톱 문양 → 실패하면 X)
  const strikeB = [];
  for (let i = 0; i < D.MAX_STRIKES; i++) {
    const b = board(128, 128, (g, w, h, on) => {
      g.fillStyle = '#2a1c14'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#b3201a';
      for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(w * (0.3 + k * 0.13), h * 0.5, 7, 40, -0.4 + k * 0.25, 0, TAU); g.fill(); }
      if (on) { g.strokeStyle = '#f2e6d0'; g.lineWidth = 12; g.beginPath(); g.moveTo(14, 14); g.lineTo(w - 14, h - 14); g.moveTo(w - 14, 14); g.lineTo(14, h - 14); g.stroke(); }
    });
    b.redraw(false);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), std({ map: b.t }));
    m.position.set(WX + 0.03, 2.6 - i * 0.55, 1.45);
    m.rotation.y = Math.PI / 2;
    scene.add(m);
    strikeB.push(b);
  }

  // ── 동쪽: 상인 진열장 + 종 ──
  const EX = W - 0.02, cab = new THREE.Group();
  cab.position.set(EX - 0.35, 0, 0);
  scene.add(cab);
  add(new THREE.BoxGeometry(0.7, 0.9, 2.6), std({ color: 0x1d2a22 }), 0, 0.45, 0, 0, 0, cab);
  add(new THREE.BoxGeometry(0.75, 0.3, 2.7), std({ color: 0x1d2a22 }), 0, 2.25, 0, 0, 0, cab);
  add(new THREE.BoxGeometry(0.05, 1.2, 2.6), std({ color: 0x2c4a36, emissive: 0x1c3a26, emissiveIntensity: 0.4 }), 0.32, 1.5, 0, 0, 0, cab);
  for (const z of [-1.3, -0.43, 0.43, 1.3]) add(new THREE.BoxGeometry(0.06, 1.2, 0.05), goldM, -0.33, 1.5, z, 0, 0, cab);
  for (const y of [0.9, 2.1]) add(new THREE.BoxGeometry(0.06, 0.05, 2.65), goldM, -0.33, y, 0, 0, 0, cab);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.2), new THREE.MeshStandardMaterial({ color: 0x9fd8c0, transparent: true, opacity: 0.12, roughness: 0.05, metalness: 0.2 }));
  glass.position.set(-0.34, 1.5, 0);
  glass.rotation.y = -Math.PI / 2;
  cab.add(glass);
  const rays = board(256, 256, (g, w, h) => {
    g.fillStyle = '#d8c49a'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#7a5a34';
    for (let i = 0; i < 16; i += 2) { g.beginPath(); g.moveTo(w / 2, h * 0.7); g.arc(w / 2, h * 0.7, w, (i / 16) * TAU, ((i + 1) / 16) * TAU); g.fill(); }
  });
  rays.redraw();
  const SHOP = [
    { name: '수정구슬', price: D.ORB_PRICE, item: 'orb', n: 1 },
    { name: '체력 물약 3개', price: D.POTION_PRICE * 3, item: 'potion', n: 3 },
    { name: '빚 장부', price: 0, repay: true },
  ];
  const shopSlots = SHOP.map((it, i) => {
    const z = (i - 1) * 0.87, g = new THREE.Group();
    g.position.set(0, 1.5, z);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.15), new THREE.MeshBasicMaterial({ map: rays.t }));
    bg.position.x = 0.29; bg.rotation.y = -Math.PI / 2; g.add(bg);
    let item;
    if (it.repay) item = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.3, 0.24), std({ color: 0x6b2b22 }));
    else if (it.item === 'orb') item = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), std({ color: 0x6fc8ff, emissive: 0x2a8cff, emissiveIntensity: 1, roughness: 0.05 }));
    else {
      item = new THREE.Group();
      const potM = std({ color: 0xd8282e, emissive: 0x801010, emissiveIntensity: 0.6, roughness: 0.15 });
      for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), potM); o.position.set(0, -0.05, (k - 1) * 0.14); item.add(o); const nk = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.07, 6), goldM); nk.position.set(0, 0.03, (k - 1) * 0.14); item.add(nk); }
    }
    item.position.x = 0.05;
    g.add(item);
    const tag = board(256, 64, (c, w) => { c.fillStyle = '#1a120b'; c.fillRect(0, 0, w, 64); c.fillStyle = '#ffd98a'; c.font = 'bold 22px sans-serif'; c.textAlign = 'center'; c.fillText(it.name, w / 2, 26); c.fillStyle = '#e8dcc4'; c.font = '20px sans-serif'; c.fillText(it.repay ? '빚 갚기' : fmt(it.price) + 'G', w / 2, 52); });
    tag.redraw();
    const tm = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.125), new THREE.MeshBasicMaterial({ map: tag.t, toneMapped: false }));
    tm.position.set(-0.36, -0.75, 0); tm.rotation.y = -Math.PI / 2; g.add(tm);
    g.visible = false;
    cab.add(g);
    return { g, item, it, pos: new THREE.Vector3(cab.position.x - 0.3, 1.5, z) };
  });
  const cabLight = new THREE.PointLight(0xfff0c0, 0, 3, 1.5);
  cabLight.position.set(EX - 1, 1.9, 0);
  scene.add(cabLight);
  // 종 (받침대 위)
  const bell = new THREE.Group();
  bell.position.set(EX - 1.0, 0, 1.75);
  add(new THREE.CylinderGeometry(0.12, 0.16, 1.0, 10), darkWood, 0, 0.5, 0, 0, 0, bell);
  const dome = shadow(new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 10, 0, TAU, 0, Math.PI / 2), std({ color: 0x3f6b3a, metalness: 0.7, roughness: 0.35 })));
  dome.position.y = 1.02;
  bell.add(dome);
  add(new THREE.SphereGeometry(0.02, 8, 6), goldM, 0, 1.14, 0, 0, 0, bell);
  scene.add(bell);
  let merchantT = 0, bellT = 0;

  // ── 강화대 오른쪽: 수정구슬 받침대 (다음 강화 결과를 보여 줌) ──
  const orbStand = new THREE.Group();
  orbStand.position.set(1.15, 0, AZ + 0.15);
  scene.add(orbStand);
  add(new THREE.CylinderGeometry(0.16, 0.22, 0.08, 8), stoneDark, 0, 0.04, 0, 0, 0, orbStand);
  add(new THREE.CylinderGeometry(0.04, 0.06, 0.9, 8), goldM, 0, 0.5, 0, 0, 0, orbStand);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU, c = add(new THREE.ConeGeometry(0.02, 0.18, 6), goldM, Math.cos(a) * 0.09, 1.0, Math.sin(a) * 0.09, 0, 0, orbStand); c.rotation.set(Math.sin(a) * 0.6, 0, -Math.cos(a) * 0.6); }
  const orbShell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 32, 20), new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.35, depthWrite: false }));
  const orbCore = new THREE.Mesh(new THREE.IcosahedronGeometry(0.075, 2), new THREE.MeshBasicMaterial({ color: 0x5ab8ff, transparent: true, opacity: 0.9 }));
  orbShell.position.y = orbCore.position.y = 1.12;
  orbStand.add(orbShell, orbCore);
  const orbLight = new THREE.PointLight(0x5ab8ff, 0, 2, 1.5);
  orbLight.position.y = 1.12;
  orbStand.add(orbLight);
  let oracle = null;
  // ── 강화대 왼쪽: 도감 독서대 ──
  const lect = new THREE.Group();
  lect.position.set(-1.2, 0, AZ + 0.25);
  scene.add(lect);
  add(new THREE.CylinderGeometry(0.05, 0.12, 1.0, 8), darkWood, 0, 0.5, 0, 0, 0, lect);
  add(new THREE.BoxGeometry(0.5, 0.04, 0.38), darkWood, 0, 1.03, 0, 0, -0.45, lect);
  const book = add(new THREE.BoxGeometry(0.4, 0.05, 0.3), std({ color: 0x5a1e14 }), 0, 1.08, 0.01, 0, -0.45, lect);
  add(new THREE.BoxGeometry(0.37, 0.06, 0.28), std({ color: 0xe8dcc0 }), 0, 1.09, 0.02, 0, -0.45, lect);
  const bookPos = new THREE.Vector3(-1.2, 1.08, AZ + 0.25);

  // ── 남쪽: 문 ──
  const door = new THREE.Group();
  door.position.set(0, 0, Dz - 0.05);
  door.rotation.y = Math.PI;
  add(new THREE.BoxGeometry(1.6, 2.6, 0.15), darkWood, 0, 1.3, 0, 0, 0, door);
  add(new THREE.BoxGeometry(1.3, 2.35, 0.08), std({ map: tex(TS / 2, planks(9)) }), 0, 1.18, 0.06, 0, 0, door);
  for (const y of [0.5, 1.9]) add(new THREE.BoxGeometry(1.32, 0.08, 0.1), iron, 0, y, 0.08, 0, 0, door);
  add(new THREE.SphereGeometry(0.045, 8, 6), goldM, 0.5, 1.15, 0.14, 0, 0, door);
  const gap = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.025, 0.02), new THREE.MeshBasicMaterial({ color: 0x9fd2ff }));
  gap.position.set(0, 0.015, 0.1);
  door.add(gap);
  scene.add(door);

  // 장식: 벽에 건 검 (일반 모드만)
  if (!B) [[{ id: 's03', level: 3 }, 1.4], [{ id: 's09', level: 8 }, 2.0]].forEach(([s, z]) => { const d = buildSword(s); d.rotation.set(0, -Math.PI / 2, Math.PI); d.position.set(W - 0.05, 3.0, z); scene.add(d); });

  // ── 검 ──
  let sword = null, swordKey = '', meCache = null;
  function layOnTable() {
    sword.removeFromParent();
    sword.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
    sword.position.set(-(sword.userData.len - 0.3) / 2, 0, 0);
    sword.scale.setScalar(1);
    holder.add(sword);
    dirty = true;
  }
  function placeOnTable(s) {
    const key = s ? s.id + ':' + s.level : '';
    if (key === swordKey && sword) return;
    swordKey = key;
    if (sword) { sword.removeFromParent(); disposeObject(sword); sword = null; }
    if (!s) return;
    sword = buildSword(s, { balance: B });
    layOnTable();
  }
  function holdSword() {
    if (!sword || anim) return;
    sword.removeFromParent();
    sword.rotation.set(-0.5, 0.15, 0.4);
    sword.position.set(0.35, -0.42, -0.55);
    sword.scale.setScalar(0.7);
    camera.add(sword);
    carry = true;
    hammer.visible = false;
  }
  function dropSword() { if (!carry) return; carry = null; hammer.visible = true; if (sword) layOnTable(); }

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
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(new THREE.TetrahedronGeometry(0.04 + Math.random() * 0.04), iron);
      m.position.set(at.x + (Math.random() - 0.5) * 0.8, at.y, at.z);
      m.userData.v = new THREE.Vector3((Math.random() - 0.5) * 3, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2);
      m.userData.life = 1;
      scene.add(m);
      shards.push(m);
    }
  }

  // ── 상호작용 대상 (바라보는 방향 + 거리로 선택) ──
  const P = (x, y, z) => new THREE.Vector3(x, y, z);
  let anim = null;
  const swordItem = { pos: holder.position, r: 2.6, label: () => (carry ? '[E] 검 내려놓기' : sword ? '클릭: 망치질(강화) · [E] 검 들기' : null), use: () => (carry ? dropSword() : holdSword()) };
  const items = [
    swordItem,
    { pos: P(WX + 0.5, 1.1, 0), r: 2.4, label: () => (carry ? `[E] 상납대에 검 올리기 (${fmt(D.swordValue(meCache.sword))}G)` : '상납대 · 작업대의 검을 [E]로 들고 오세요'), use: () => { if (carry) hooks.onSubmit(); } },
    { pos: P(EX - 1.0, 1.05, 1.75), r: 2.0, label: () => (merchantT > 0 ? '상인이 와 있습니다 · 진열장을 보세요' : '[E] 종 울리기 (상인 부르기)'), use: ringBell },
    ...shopSlots.map((s) => ({ pos: s.pos, r: 2.2, label: () => (merchantT > 0 ? (s.it.repay ? `[E] 빚 갚기 (남은 빚 ${fmt(meCache.debt)}G)` : `[E] ${s.it.name} 사기 · ${fmt(s.it.price)}G`) : null), use: () => hooks.onShop(s.it) })),
    { pos: P(1.15, 1.12, AZ + 0.15), r: 2.2, label: orbLabel, use: () => { if (meCache?.orb?.charges > 0) hooks.onGaze(); } },
    { pos: bookPos, r: 2.0, label: () => '[E] 도감 보기', use: hooks.onDex },
    { pos: P(0, 1.2, Dz - 0.2), r: 2.2, label: () => (carry ? '[E] 섬으로 나가기 (검은 작업대에 둡니다)' : '[E] 섬으로 나가기'), use: () => { dropSword(); hooks.onDoor(); } },
  ];
  const camDir = new THREE.Vector3(), tmp = new THREE.Vector3();
  let focus = null;
  function findFocus() {
    camera.getWorldDirection(camDir);
    let best = null, bs = 0.82;
    for (const it of items) {
      tmp.copy(it.pos).sub(camera.position);
      const d = tmp.length();
      if (d > it.r) continue;
      const dot = tmp.dot(camDir) / d;
      if (dot > bs && it.label()) { bs = dot; best = it; }
    }
    return best;
  }
  function orbLabel() {
    const o = meCache?.orb;
    if (!o) return '빈 받침대 · 상인에게서 수정구슬을 사 오세요';
    if (o.charges <= 0) return '구슬이 탁해졌습니다 · 월요일에 다시 맑아집니다';
    if (oracle) return `예언: 다음 강화는 「${D.OUTCOME_NAME[oracle]}」 · 남은 ${o.charges}/${D.ORB_CHARGES}`;
    return `[E] 수정구슬 들여다보기 (다음 강화 결과 · 남은 ${o.charges}/${D.ORB_CHARGES})`;
  }
  function ringBell() {
    if (merchantT > 0) return;
    bellT = 0.6;
    merchantT = 60;
    hooks.toast('딸랑— 상인이 진열장에 물건을 꺼냈습니다 (60초)');
  }

  // ── 강화 / 상납 연출 ──
  const OUT = { destroy: ['파괴 · 검 소실', '#ff6b6b'], damage: ['손상 -1', '#ffb066'], keep: ['유지', '#9be8a8'], success: ['성공 +1', '#cfe6ff'], great: ['대성공 +2', '#ff9cc8'] };
  const OUT_COL = { destroy: 0xff4433, damage: 0xff9a3a, keep: 0xffc070, success: 0xbfe3ff, great: 0xff8ad0 };
  function playEnhance(res) {
    return new Promise((resolve) => { anim = { t: 0, res, resolve, hit: false, end: res.outcome === 'destroy' ? 1.1 : 0.6 }; dirty = true; });
  }
  function impact(res) {
    const o = res.outcome, at = holder.getWorldPosition(new THREE.Vector3());
    burst(at, o === 'great' ? 1 : o === 'keep' ? 0.35 : 0.6, OUT_COL[o], o === 'great');
    shake = o === 'destroy' || o === 'great' ? 0.05 : 0.015;
    flash = o === 'great' ? 40 : o === 'destroy' ? 25 : 10;
    const dv = o === 'destroy' ? 0 : D.swordValue(res.after) - D.swordValue(res.before);
    Object.assign(lastRes, { text: OUT[o][0], color: OUT[o][1], destroyed: o === 'destroy', sub: dv ? `${dv > 0 ? '+' : ''}${fmt(dv)} G` : '' });
    if (o === 'destroy') { placeOnTable(null); shatter(at); } else placeOnTable(res.after);
    oracle = null;
    if (meCache) oddsB.redraw({ ...meCache, sword: o === 'destroy' ? res.before : res.after });
  }
  function playSubmit(res) {
    const s = sword;
    if (s) {
      s.removeFromParent();
      s.rotation.set(-Math.PI / 2, 0, 0);
      s.position.set(0, 0, (s.userData.len - 0.3) / 2);
      s.scale.setScalar(1);
      altarSpot.add(s);
    }
    carry = null;
    hammer.visible = true;
    swordKey = '';
    sword = null;
    burst(altarSpot.getWorldPosition(new THREE.Vector3()), res.clear ? 1 : 0.4, res.clear ? 0xffe08a : 0xff5a3a, false);
    Object.assign(lastRes, { text: '', destroyed: false });
    let k = 0;
    const sink = setInterval(() => { k += 0.05; if (s) s.position.y = -k * 0.4; dirty = true; if (k >= 1) { clearInterval(sink); if (s) { s.removeFromParent(); disposeObject(s); } } }, 30);
  }

  function setPlayer(me) {
    const prev = meCache;
    meCache = me;
    if (carry && swordKey !== me.sword.id + ':' + me.sword.level) dropSword();
    if (!carry) placeOnTable(me.sword);
    if (!prev || prev.sword.id !== me.sword.id || prev.sword.level !== me.sword.level) { if (prev && !anim) Object.assign(lastRes, { text: '', destroyed: false }); }
    calB.redraw(me.round);
    quotaB.redraw(me);
    strikeB.forEach((b, i) => b.redraw(i < me.strikes));
    oracle = me.oracle || null;
    paintOrb();
    oddsB.redraw(me);
    dirty = true;
  }
  function paintOrb() {
    const o = meCache?.orb, has = !!o, clear = has && o.charges > 0;
    orbShell.visible = orbCore.visible = has;
    orbShell.material.color.set(clear ? 0xbfe6ff : 0x8a8a8a);
    orbShell.material.opacity = clear ? 0.35 : 0.85; // 탁해짐
    orbCore.material.color.set(oracle ? OC[oracle] : clear ? '#5ab8ff' : '#555');
    orbCore.material.opacity = clear ? 0.9 : 0.3;
    orbLight.color.set(orbCore.material.color);
    orbLight.intensity = clear ? (oracle ? 3 : 1.5) : 0;
    dirty = true;
  }
  function setOracle(outcome) { oracle = outcome; paintOrb(); if (meCache) oddsB.redraw(meCache); }

  // ── 이동 · 충돌 ──
  const me = { x: 0, z: 1.2 };
  const boxes = [
    [-W, W, -Dz, -2.6], // 북쪽 작업대·화로·확률판
    [-0.75, 0.95, AZ - 0.45, AZ + 0.45], // 강화대
    [0.95, 1.35, AZ - 0.05, AZ + 0.35], // 수정구슬 받침대
    [-1.4, -1.0, AZ + 0.05, AZ + 0.45], // 독서대
    [-W, -2.15, -Dz, -2.0], // 화로
    [-W, WX + 0.9, -0.9, 0.9], // 상납대
    [EX - 0.7, W, -1.35, 1.35], // 진열장
    [EX - 1.2, EX - 0.8, 1.55, 1.95], // 종
  ];
  const free = (x, z) => Math.abs(x) < W - 0.35 && Math.abs(z) < Dz - 0.35 && !boxes.some(([x0, x1, z0, z1]) => x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3);

  const onPrimary = () => {
    if (carry) return;
    swingT = 0.32;
    if (focus === swordItem && sword && !anim) hooks.onHammer();
  };
  const onKey = (code) => { if (code === 'KeyE' && focus) focus.use(); };

  function resize() { camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? 80 : 68; camera.updateProjectionMatrix(); dirty = true; }
  resize();

  let flip = false, hintText;
  function update(dt, t) {
    let need = dirty;
    dirty = false;
    const mv = controls.moveVec(2.6, dt);
    if (mv) {
      if (free(me.x + mv.dx, me.z + mv.dz)) { me.x += mv.dx; me.z += mv.dz; }
      else if (free(me.x + mv.dx, me.z)) me.x += mv.dx;
      else if (free(me.x, me.z + mv.dz)) me.z += mv.dz;
      need = true;
    }
    const bob = mv ? Math.sin(t * 9) * 0.025 : 0, sh = shake ? (Math.random() - 0.5) * shake : 0;
    camera.position.set(me.x + sh, 1.62 + bob + sh, me.z);
    if (camera.rotation.x !== controls.pitch || camera.rotation.y !== controls.yaw) need = true;
    camera.rotation.set(controls.pitch, controls.yaw, 0);

    // 망치 휘두르기
    if (swingT > 0) {
      need = true;
      swingT = Math.max(0, swingT - dt);
      const k = Math.sin((1 - swingT / 0.32) * Math.PI);
      hammer.rotation.set(-k * 1.4, 0, -0.2);
    } else hammer.rotation.set(0.15, 0, -0.2);
    hammer.position.y = -0.52 + bob;

    if (anim) {
      need = true;
      anim.t += dt;
      if (anim.t >= 0.05 && !anim.hit) { anim.hit = true; impact(anim.res); }
      if (anim.t >= anim.end) { const r = anim.resolve; anim = null; r(); }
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

    // 촛불 · 화로 · 구슬
    if (!B || flip) {
      flames.forEach((f, i) => { const k = 0.85 + Math.sin(t * 17 + i * 3) * 0.1 + Math.sin(t * 7 + i) * 0.06; f.scale.set(1, k, 1); });
      forgeLight.intensity = 9 + Math.sin(t * 11) * 1.2 + Math.sin(t * 5.3) * 0.8;
      for (let i = 0; i < NE; i++) { const sd = eSeed[i], ph = (t * (0.25 + sd * 0.2) + sd) % 1; ePos[i * 3] = -2.95 + Math.sin(sd * 40 + t) * 0.35 * (1 - ph); ePos[i * 3 + 1] = 0.95 + ph * 1.6; ePos[i * 3 + 2] = -2.7 + Math.cos(sd * 30 + t) * 0.3 * (1 - ph); }
      eGeo.attributes.position.needsUpdate = true;
      if (orbCore.visible) { orbCore.rotation.y = t * 0.8; orbCore.rotation.x = t * 0.5; orbCore.scale.setScalar(1 + Math.sin(t * 2) * 0.06); }
      if (!B) banners.forEach((bm, i) => (bm.rotation.x = Math.sin(t * 0.7 + i) * 0.03));
      need = true;
    }
    // 종 · 상인
    if (bellT > 0) { need = true; bellT -= dt; dome.rotation.z = Math.sin(bellT * 40) * bellT * 0.5; }
    const shopOn = merchantT > 0;
    if (shopOn) { merchantT -= dt; if (merchantT <= 0) hooks.toast('상인이 물건을 거둬 갔습니다'); }
    if (shopSlots[0].g.visible !== shopOn) { shopSlots.forEach((s) => (s.g.visible = shopOn)); cabLight.intensity = shopOn ? 5 : 0; need = true; }
    if (shopOn && !B) { shopSlots.forEach((s, i) => { s.item.rotation.x = t + i; }); need = true; }

    // 창문 속 붉은 눈 (가끔 깜빡임)
    const blink = t % 5 < 0.15 ? 0.1 : 1;
    if (eye.scale.y !== 0.35 * blink) { eye.scale.y = 0.35 * blink; pupil.visible = blink > 0.5; need = true; }

    // 높은 강화 검 애니메이션 — 밸런스 모드는 30fps
    if (sword?.userData.animated) { flip = !flip; if (!B || flip) { sword.userData.update(t); need = true; } }
    if (!carry && meCache?.sword.level >= 20) { holder.position.y = 1.06 + Math.sin(t * 1.6) * 0.02; need = true; } else holder.position.y = 1.0;

    // 바라보는 대상 안내
    focus = findFocus();
    const h = focus ? focus.label() : null;
    if (h !== hintText) { hintText = h; hooks.hint(h); }
    return need;
  }

  // 시작 화면용: 카메라가 강화대 주위를 천천히 돈다
  let shown = false;
  function showcase(s) { if (!meCache) placeOnTable(s); shown = true; }
  function attract(t) {
    const a = -0.6 + Math.sin(t * 0.08) * 0.7;
    camera.position.set(Math.sin(a) * 2.3, 1.55 + Math.sin(t * 0.13) * 0.1, AZ + Math.cos(a) * 2.3);
    camera.lookAt(0, 1.05, AZ);
    hammer.visible = false;
  }
  return {
    scene, camera, update, resize, setPlayer, playEnhance, playSubmit, setOracle, onPrimary, onKey, attract, showcase,
    enter(fromDoor) {
      hammer.visible = !carry;
      controls.yaw = 0;
      controls.pitch = fromDoor ? 0 : -0.12;
      Object.assign(me, fromDoor ? { x: 0, z: Dz - 1.0 } : { x: 0, z: -0.4 });
      hintText = undefined;
      dirty = true;
    },
    invalidate: () => { dirty = true; },
    debugMe: me,
    isCarrying: () => !!carry,
  };
}
