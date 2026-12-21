// 섬 자연물: 절차 텍스처 + 잎 카드 나무 + 풀 다발 + 바위 (모델링 모듈)
import * as THREE from 'three';

const TAU = Math.PI * 2;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const rr = (rnd, a, b) => a + rnd() * (b - a);

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c, { repeat, srgb = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  return t;
}

// 땅 디테일 (밝기만: 정점 색에 곱해짐) — 얼룩 + 짧은 풀결 + 자갈
export function groundTexture(repeat, aniso) {
  const [c, g] = canvas(512), rnd = mulberry(5);
  g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 700; i++) { // 큰 얼룩 (끝이 이어지도록 가장자리 복제)
    const x = rnd() * 512, y = rnd() * 512, r = 10 + rnd() * 46, v = 150 + rnd() * 80 | 0;
    for (const [ox, oy] of [[0, 0], [512, 0], [-512, 0], [0, 512], [0, -512]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
      gr.addColorStop(0, `rgba(${v},${v},${v},0.22)`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
    }
  }
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) { // 풀결
    const x = rnd() * 512, y = rnd() * 512, l = 3 + rnd() * 7, a = -Math.PI / 2 + (rnd() - 0.5) * 1.2, v = rnd() < 0.5 ? 235 : 110;
    g.strokeStyle = `rgba(${v},${v},${v},${0.12 + rnd() * 0.22})`; g.lineWidth = 0.7 + rnd();
    for (const oy of [0, 512, -512]) { g.beginPath(); g.moveTo(x, y + oy); g.lineTo(x + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
  }
  for (let i = 0; i < 260; i++) { // 자갈
    const x = rnd() * 512, y = rnd() * 512, r = 1 + rnd() * 2.2;
    g.fillStyle = `rgba(${rnd() < 0.5 ? 245 : 90},${rnd() < 0.5 ? 240 : 90},${rnd() < 0.5 ? 235 : 90},0.35)`;
    g.beginPath(); g.ellipse(x, y, r * 1.4, r, rnd() * 3, 0, TAU); g.fill();
  }
  return tex(c, { repeat, aniso });
}

// 활엽수 잎 뭉치 카드 (알파)
export function leafTexture(aniso) {
  const [c, g] = canvas(256), rnd = mulberry(11);
  g.clearRect(0, 0, 256, 256);
  const draw = (n, r0, r1, light) => {
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * 112, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, l = rr(rnd, r0, r1), rot = rnd() * TAU;
      const v = light + (rnd() - 0.5) * 50 | 0;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = `rgb(${v * 0.82 | 0},${v},${v * 0.6 | 0})`;
      g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill();
      g.strokeStyle = `rgba(0,0,0,0.22)`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(-l * 0.8, 0); g.lineTo(l * 0.8, 0); g.stroke();
      g.restore();
    }
  };
  draw(150, 13, 20, 105); draw(170, 11, 17, 160); draw(110, 9, 14, 215);
  return tex(c, { aniso });
}

// 침엽수 가지 카드 (알파)
export function needleTexture(aniso) {
  const [c, g] = canvas(256), rnd = mulberry(23);
  g.clearRect(0, 0, 256, 256); g.lineCap = 'round';
  g.strokeStyle = '#4a3220'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 6); g.lineTo(128, 250); g.stroke();
  for (let y = 12; y < 248; y += 4) {
    const span = 28 + 98 * Math.sin(Math.min(1, (y + 10) / 120) * Math.PI / 2) * (1 - Math.max(0, (y - 150) / 130));
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) {
      const l = span * (0.55 + rnd() * 0.45), v = 70 + rnd() * 120 | 0;
      g.strokeStyle = `rgb(${v * 0.7 | 0},${v},${v * 0.6 | 0})`; g.lineWidth = 1.6 + rnd();
      g.beginPath(); g.moveTo(128, y); g.lineTo(128 + s * l, y + l * 0.32 + rnd() * 6); g.stroke();
    }
  }
  return tex(c, { aniso });
}

export function barkTexture(aniso) {
  const [c, g] = canvas(128, 256), rnd = mulberry(31);
  g.fillStyle = '#a8a8a8'; g.fillRect(0, 0, 128, 256);
  for (let i = 0; i < 260; i++) {
    const x = rnd() * 128, w = 1 + rnd() * 3, v = rnd() < 0.5 ? 40 : 230;
    g.fillStyle = `rgba(${v},${v},${v},${0.18 + rnd() * 0.3})`; g.fillRect(x, rnd() * 256, w, 20 + rnd() * 90);
    g.fillRect(x - 128, rnd() * 256, w, 20 + rnd() * 90); g.fillRect(x + 128, rnd() * 256, w, 20 + rnd() * 90);
  }
  const t = tex(c, { aniso }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// 부드러운 원형 그림자/반딧불 스프라이트
export function blobTexture(soft = 0.0) {
  const [c, g] = canvas(64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35 + soft, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return tex(c, { aniso: 1 });
}

function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 카드 모으기 (정점 법선은 수관 중심에서 바깥쪽 → 둥글고 부드러운 음영)
function cardsGeometry(cards) {
  const pos = [], nor = [], uv = [], idx = [];
  cards.forEach((cd, i) => {
    const { c, right, up, w, h, n } = cd, b = i * 4;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pos.push(c.x + right.x * w * sx + up.x * h * sy, c.y + right.y * w * sx + up.y * h * sy, c.z + right.z * w * sx + up.z * h * sy);
      nor.push(n.x, n.y, n.z); uv.push((sx + 1) / 2, (sy + 1) / 2);
    }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// 활엽수 수관: 타원체 안에 잎 카드 여러 장
export function broadleafCrown(count, rad = 2.3, rnd = mulberry(3)) {
  const cards = [];
  for (let i = 0; i < count; i++) {
    const d = V(rnd() - 0.5, (rnd() - 0.35) * 0.9, rnd() - 0.5).normalize(), r = rad * (0.35 + 0.65 * Math.cbrt(rnd()));
    const c = d.clone().multiplyScalar(r); c.y *= 0.85;
    const n = d.clone().multiplyScalar(0.8).add(V(0, 0.35, 0)).normalize();
    // 카드는 법선 방향에 거의 수직인 평면 + 무작위 비틀림
    const t = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize(), u = n.clone().cross(t).normalize();
    const s = rr(rnd, 1.1, 1.7);
    cards.push({ c, right: t, up: u, w: s, h: s, n });
  }
  return cardsGeometry(cards);
}

// 침엽수: 줄기 따라 층층이 아래로 처진 가지 카드
export function conifer(height, rnd = mulberry(4)) {
  const cards = [], tiers = 7;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = 1.3 + f * (height - 1.8), reach = 2.2 * (1 - f * 0.86) + 0.3, per = 7 - Math.floor(f * 3);
    for (let k = 0; k < per; k++) {
      const a = (k / per) * TAU + t * 0.7 + rnd() * 0.3, dir = V(Math.cos(a), 0, Math.sin(a));
      const droop = 0.55 - f * 0.2, c = dir.clone().multiplyScalar(reach * 0.5).add(V(0, y - reach * droop * 0.5, 0));
      const right = V(-dir.z, 0, dir.x), up = dir.clone().multiplyScalar(Math.cos(droop)).add(V(0, -Math.sin(droop), 0)).normalize();
      const n = V(dir.x * 0.5, 0.85, dir.z * 0.5).normalize();
      cards.push({ c, right, up: up.multiplyScalar(-1), w: reach * 0.6, h: reach * 0.5, n });
    }
  }
  cards.push({ c: V(0, height - 0.5, 0), right: V(0.35, 0, 0), up: V(0, 0.9, 0), w: 0.35, h: 0.9, n: V(0, 1, 0) });
  return cardsGeometry(cards);
}

// 줄기: 뿌리 퍼짐 + 약간 휘어짐
export function trunkGeometry(height = 3.4, rad = 0.26) {
  const g = new THREE.CylinderGeometry(rad * 0.62, rad, height, 9, 6, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), f = (y + height / 2) / height, ang = Math.atan2(p.getZ(i), p.getX(i));
    const flare = 1 + Math.max(0, 0.22 - f) * 5 * (0.6 + 0.4 * Math.sin(ang * 5)); // 뿌리
    p.setX(i, p.getX(i) * flare + Math.sin(f * 3) * 0.08); p.setZ(i, p.getZ(i) * flare);
  }
  g.computeVertexNormals();
  g.translate(0, height / 2, 0);
  return g;
}

// 풀 다발: 휘어진 잎 여러 장 (아래 어둡고 위 밝은 정점색)
export function grassTuft(blades = 6) {
  const rnd = mulberry(9), pos = [], col = [], idx = [], rows = 4;
  for (let b = 0; b < blades; b++) {
    const a = rnd() * TAU, ox = Math.cos(a) * rnd() * 0.12, oz = Math.sin(a) * rnd() * 0.12, h = 0.45 + rnd() * 0.5, w = 0.045 + rnd() * 0.03, lean = 0.12 + rnd() * 0.3;
    const dx = Math.cos(a + 1.1), dz = Math.sin(a + 1.1), px = -dz, pz = dx, hue = rnd(), base = pos.length / 3;
    for (let r = 0; r < rows; r++) {
      const f = r / (rows - 1), ww = r === rows - 1 ? 0 : w * (1 - f * 0.8), bend = lean * f * f * h;
      for (const s of [-1, 1]) {
        pos.push(ox + dx * bend + px * ww * s, f * h, oz + dz * bend + pz * ww * s);
        const k = 0.62 + f * 0.5;
        col.push((0.12 + hue * 0.12) * k * 1.4, (0.28 + hue * 0.14) * k * 1.5, 0.07 * k);
      }
    }
    for (let r = 0; r < rows - 1; r++) { const i = base + r * 2; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 1, 0); // 풀은 위쪽으로 밝게
  return g;
}

// 바위: 아이코스피어 변형 + 위쪽은 이끼색
export function rockGeometry(seed = 1) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, col = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    const n1 = hash(v.x * 3.1 + seed, v.z * 3.7 + v.y * 2.3), n2 = hash(v.x * 9 + 1, v.y * 9 + v.z * 7);
    const f = 0.82 + n1 * 0.3 + n2 * 0.08, flat = Math.abs(v.y) > 0.8 ? 0.8 : 1; // 위아래는 눌림
    p.setXYZ(i, v.x * f, v.y * f * flat, v.z * f);
    const strata = 0.5 + 0.5 * Math.sin(v.y * 14 + n1 * 3), moss = Math.max(0, v.y - 0.35) * 1.4;
    const lum = 0.55 + strata * 0.2 + n2 * 0.25;
    col[i * 3] = lum * (1 - moss * 0.55); col[i * 3 + 1] = lum * (1 - moss * 0.1); col[i * 3 + 2] = lum * (1 - moss * 0.65);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
