// 검 3D 모델을 코드로 생성 (외부 모델 파일 없음 → 로딩 0, 용량 0)
// 부위: 칼날(가운데 두꺼운 심 + 밝게 연마된 날) · 홈(풀러) · 리카소 · 가드(퀼런·끝장식·보석) · 가죽 감은 손잡이 · 폼멜
// 강화가 오를수록: 길이/폭 ↑ → 광택 → 속성 발광(+8) → 빛 껍질·금실 손잡이(+10) → 날개 가드(+12)
// → 룬·가드 보석(+15) → 금 장식·발톱 폼멜·오라(+20) → 회전 고리·맥동(+25) → 이중 고리(+30)
import * as THREE from 'three';
import { SWORD_BY_ID, ELEMENTS } from './data.js';

const GRADE_RANK = { common: 0, uncommon: 1, rare: 2, epic: 3, legend: 4, mythic: 5 };

const TAU = Math.PI * 2;

// 모양별 윤곽 + 등(spine) 위치. 칼날은 y=0(가드)에서 y=L(끝)으로
function curved(L, w, k, wf) {
  const n = 12, front = [], back = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, y = t * L * 0.94, off = k * L * t * t, ww = w * wf(t);
    front.push([off + ww, y]);
    back.push([off - ww * 0.9, y]);
  }
  return { pts: [...back, [k * L + w * 0.3, L], ...front.reverse()], spine: (y) => k * L * (y / L) ** 2, fuller: false };
}
const straightish = (pts) => ({ pts, spine: () => 0, fuller: true });
const SHAPES = {
  straight: (L, w) => straightish([[-w, 0], [-w * 0.92, L * 0.84], [0, L], [w * 0.92, L * 0.84], [w, 0]]),
  dagger: (L, w) => straightish([[-w * 1.1, 0], [-w * 0.8, L * 0.78], [0, L], [w * 0.8, L * 0.78], [w * 1.1, 0]]),
  long: (L, w) => straightish([[-w * 0.82, 0], [-w * 0.7, L * 0.9], [0, L], [w * 0.7, L * 0.9], [w * 0.82, 0]]),
  great: (L, w) => straightish([[-w * 1.7, 0], [-w * 1.55, L * 0.1], [-w * 1.62, L * 0.16], [-w * 1.4, L * 0.86], [0, L], [w * 1.4, L * 0.86], [w * 1.62, L * 0.16], [w * 1.55, L * 0.1], [w * 1.7, 0]]),
  rapier: (L, w) => straightish([[-w * 0.4, 0], [-w * 0.3, L * 0.95], [0, L], [w * 0.3, L * 0.95], [w * 0.4, 0]]),
  curved: (L, w) => curved(L, w, 0.16, (t) => 1 + 0.25 * t),
  katana: (L, w) => curved(L, w, 0.07, () => 0.75),
  machete: (L, w) => curved(L, w, 0.04, (t) => 1.1 + 0.6 * t),
  fang: (L, w) => curved(L, w, 0.2, (t) => 1.9 * (1 - t * 0.85)),
  shovel: (L, w) => ({ pts: [[-w * 2.2, 0], [-w * 2.5, L * 0.22], [0, L * 0.36], [w * 2.5, L * 0.22], [w * 2.2, 0]], spine: () => 0, fuller: false }),
};

function extrude(points, depth, bevel) {
  const s = new THREE.Shape();
  points.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.7, bevelSegments: 2, curveSegments: 4 });
  g.translate(0, 0, -depth / 2);
  g.computeVertexNormals();
  return g;
}

export function buildSword(state, opts = {}) {
  const def = SWORD_BY_ID[state?.id] || SWORD_BY_ID.base;
  // lv = 실제 강화 단계(크기에 씀), L = 겉모습 단계 (등급이 높을수록 +0부터 화려함, 고급 검은 훨씬 더)
  const lv = state?.lv ?? state?.level ?? 0, G = GRADE_RANK[def.grade] || 0;
  const L = def.id === 'base' ? 0 : Math.min(30, lv + G * 2 + (def.premium ? 10 : 0));
  const el = ELEMENTS[def.el], elCol = new THREE.Color(el.color);
  const balance = !!opts.balance, g = new THREE.Group(), updates = [];
  const seed = [...def.id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0, variant = def.shape === 'katana' ? 2 : seed % 4;
  const len = (0.95 + lv * 0.012 + G * 0.02) * (def.shape === 'dagger' ? 0.7 : def.shape === 'great' ? 1.08 : 1);
  const w = 0.055 + lv * 0.0012 + G * 0.003;
  const Mat = balance ? THREE.MeshStandardMaterial : THREE.MeshPhysicalMaterial;
  const phys = (o) => new Mat(balance ? o : { clearcoat: 0.5, clearcoatRoughness: 0.2, ...o });

  // ── 재질 ──
  const base = def.id === 'base' ? new THREE.Color(0x9a9a9e) : L < 5 ? new THREE.Color(0x8b8378) : L < 15 ? new THREE.Color(0xb9bec8) : new THREE.Color(0xd2d7e2).lerp(elCol, Math.min(0.4, (L - 15) * 0.03));
  const rough = Math.max(0.12, 0.6 - L * 0.016);
  const glow = L < 8 ? 0 : (L - 7) * 0.035;
  const coreMat = phys({ color: base.clone().multiplyScalar(0.82), metalness: 1, roughness: rough + 0.08, emissive: elCol, emissiveIntensity: glow * 0.6 });
  const edgeMat = phys({ color: base.clone().lerp(new THREE.Color(0xffffff), 0.35), metalness: 1, roughness: Math.max(0.06, rough - 0.12), emissive: elCol, emissiveIntensity: glow });
  const gold = L >= 20;
  const guardMat = new THREE.MeshStandardMaterial({ color: gold ? 0xd9ac45 : L >= 10 ? 0x70747e : 0x4a4038, metalness: gold ? 1 : 0.75, roughness: gold ? 0.22 : 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x2a2b30, metalness: 0.9, roughness: 0.5 });
  const gemMat = new THREE.MeshStandardMaterial({ color: elCol, emissive: elCol, emissiveIntensity: 1.4, metalness: 0.2, roughness: 0.1 });

  // ── 칼날 ──
  let bladeY = 0;
  if (def.shape === 'shovel') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, len * 0.64, 10), new THREE.MeshStandardMaterial({ color: 0x5a3b22, roughness: 0.85 }));
    shaft.position.y = len * 0.32;
    g.add(shaft);
    bladeY = len * 0.62;
    edgeMat.color.set(L < 8 ? 0x6a665e : 0x9aa0aa);
    coreMat.color.set(L < 8 ? 0x4a463e : 0x7a808a);
  }
  const shp = SHAPES[def.shape](len, w);
  // 날(얇고 밝음) + 심(좁고 두꺼움) → 연마된 날 경계가 생긴다
  const edgeGeo = extrude(shp.pts, 0.006, 0.003);
  const corePts = shp.pts.map(([x, y]) => { const sx = shp.spine(y); return [sx + (x - sx) * 0.72, Math.min(y, len * 0.97)]; });
  const coreGeo = extrude(corePts, 0.012, 0.005);
  for (const [geo, mat] of [[edgeGeo, edgeMat], [coreGeo, coreMat]]) {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = bladeY;
    m.castShadow = !balance;
    g.add(m);
  }
  if (shp.fuller && def.shape !== 'rapier') { // 홈(풀러)
    const fl = new THREE.Mesh(new THREE.BoxGeometry(w * 0.22, len * 0.55, 0.0215), darkMat);
    fl.position.y = len * 0.12 + len * 0.275;
    g.add(fl);
  }
  if (def.shape !== 'shovel') { // 리카소
    const ric = new THREE.Mesh(new THREE.BoxGeometry(w * 1.5, 0.05, 0.02), coreMat);
    ric.position.y = 0.025;
    g.add(ric);
  }
  if (L >= 10) { // 빛 껍질
    const shell = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ color: elCol, transparent: true, opacity: Math.min(0.32, 0.08 + (L - 10) * 0.012), blending: THREE.AdditiveBlending, depthWrite: false }));
    shell.scale.set(1.1, 1.02, 3);
    shell.position.y = bladeY;
    g.add(shell);
  }
  if (L >= 15 && def.shape !== 'shovel') { // 룬 문양
    const runeMat = new THREE.MeshBasicMaterial({ color: elCol });
    const n = 3 + Math.floor((L - 15) / 3);
    for (let i = 0; i < n; i++) {
      const y = len * (0.16 + (i / n) * 0.6), r = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, len * 0.035, 0.024), runeMat);
      r.position.set(shp.spine(y), y, 0);
      r.rotation.z = (i % 2 ? 1 : -1) * 0.55;
      g.add(r);
    }
  }

  // ── 가드 ──
  const gw = def.shape === 'shovel' ? w * 2.6 : w * 4.6 + L * 0.004;
  const center = new THREE.Mesh(new THREE.BoxGeometry(w * 1.9, 0.055, 0.075), guardMat);
  g.add(center);
  if (variant === 2 && def.shape !== 'shovel') { // 원반 가드 (도·카타나 계열)
    const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(w * 2.1, w * 2.1, 0.02, 32), guardMat);
    tsuba.rotation.x = Math.PI / 2;
    tsuba.scale.set(1, 1, 1);
    g.add(tsuba);
  } else if (variant === 3 && def.shape !== 'shovel') { // 고리 가드
    const ring = new THREE.Mesh(new THREE.TorusGeometry(w * 1.5, 0.009, 10, 32), guardMat);
    ring.position.y = 0.01;
    g.add(ring);
  }
  if (def.shape !== 'shovel' && variant !== 2) {
    for (const sgn of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.02, gw * 0.42, 10), guardMat);
      arm.rotation.z = sgn * Math.PI / 2;
      arm.position.x = sgn * (w * 0.95 + gw * 0.21);
      if (variant === 1) { arm.rotation.z -= sgn * 0.35; arm.position.y = -0.02; } // 아래로 휜 퀼런
      else if (L >= 8) { arm.rotation.z += sgn * 0.25; arm.position.y = 0.012; } // 살짝 위로 휜 퀼런
      g.add(arm);
      const fin = new THREE.Mesh(L >= 15 ? new THREE.OctahedronGeometry(0.022) : new THREE.SphereGeometry(0.02, 10, 8), L >= 15 ? gemMat : guardMat);
      fin.position.set(sgn * (w * 0.95 + gw * 0.42), variant === 1 ? -0.07 : L >= 8 ? 0.04 : 0, 0);
      g.add(fin);
      if (L >= 12) { // 날개
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.1 + L * 0.002, 6), guardMat);
        wing.position.set(sgn * w * 1.2, 0.06, 0);
        wing.rotation.z = -sgn * 0.35;
        g.add(wing);
      }
    }
    if (L >= 15) for (const z of [-0.04, 0.04]) { // 가드 중앙 보석
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.022), gemMat);
      gem.position.z = z;
      gem.scale.set(1, 1.3, 0.6);
      g.add(gem);
    }
  }

  // ── 손잡이 (가죽 감기) ──
  const gripLen = def.shape === 'great' ? 0.32 : 0.24;
  const leather = new THREE.MeshStandardMaterial({ color: L >= 20 ? 0x3a1414 : 0x3a2416, roughness: 0.9 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, gripLen, 12), leather);
  grip.position.y = -gripLen / 2 - 0.028;
  g.add(grip);
  const wraps = balance ? 3 : 7;
  for (let i = 0; i < wraps; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.004, 5, 14), i % 3 === 0 && L >= 10 ? guardMat : leather);
    t.rotation.x = Math.PI / 2;
    t.position.y = -0.04 - (i / (wraps - 1)) * (gripLen - 0.03);
    g.add(t);
  }

  // ── 폼멜 ──
  const py = -gripLen - 0.06;
  if (L >= 20) {
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 10), guardMat);
    core.position.y = py;
    g.add(core);
    for (let i = 0; i < 4; i++) { // 발톱
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.05, 6), guardMat);
      const a = (i / 4) * TAU;
      c.position.set(Math.cos(a) * 0.028, py + 0.012, Math.sin(a) * 0.028);
      c.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
      g.add(c);
    }
    const gem = new THREE.Mesh(new THREE.IcosahedronGeometry(0.026, 0), gemMat);
    gem.position.y = py - 0.01;
    g.add(gem);
  } else {
    const pom = new THREE.Mesh(L >= 10 ? new THREE.DodecahedronGeometry(0.036) : new THREE.SphereGeometry(0.034, 12, 8), guardMat);
    pom.position.y = py;
    g.add(pom);
  }

  // ── 고강화 효과 ──
  if (L >= 20) { // 오라 입자
    const n = balance ? 18 : 56, pos = new Float32Array(n * 3), seeds = Array.from({ length: n }, Math.random);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: elCol, size: 0.028, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    pts.frustumCulled = false;
    g.add(pts);
    updates.push((t) => {
      for (let i = 0; i < n; i++) {
        const s = seeds[i], ph = (t * 0.25 + s) % 1, ang = s * TAU + t * 1.5, r = w * 2.2 + Math.sin(t * 2 + s * 20) * 0.02;
        pos[i * 3] = Math.cos(ang) * r + shp.spine(ph * len);
        pos[i * 3 + 1] = ph * len;
        pos[i * 3 + 2] = Math.sin(ang) * r;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }
  if (L >= 25) { // 회전 고리 + 맥동
    const rings = [];
    for (let i = 0; i < (L >= 30 ? 2 : 1); i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11 + i * 0.03, 0.005, 6, balance ? 24 : 48), new THREE.MeshBasicMaterial({ color: elCol }));
      g.add(ring);
      rings.push(ring);
    }
    const bi = edgeMat.emissiveIntensity;
    updates.push((t) => {
      rings.forEach((ring, i) => {
        ring.position.y = len * (0.5 + Math.sin(t * 0.8 + i * 2) * 0.3);
        ring.rotation.set(Math.PI / 2 + Math.sin(t + i) * 0.4, t * (i ? -1.3 : 1), 0);
      });
      edgeMat.emissiveIntensity = bi + Math.sin(t * 3) * 0.18;
    });
  }
  if (def.premium) { // 고급 검: 뒤에서 은은히 도는 후광 + 금빛 테
    const halo = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.17, 64), new THREE.MeshBasicMaterial({ color: elCol, transparent: true, opacity: 0.55, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    halo.position.y = len * 0.82;
    g.add(halo);
    updates.push((t) => { halo.rotation.z = t * 0.6; halo.scale.setScalar(1 + Math.sin(t * 2.2) * 0.08); });
  }
  if (def.id === 's19') { // 무지개 철검
    edgeMat.color.set(0xffffff);
    edgeMat.emissiveIntensity = 0.7;
    updates.push((t) => edgeMat.emissive.setHSL((t * 0.15) % 1, 1, 0.5));
  }

  g.userData = { len, animated: updates.length > 0, update: (t) => updates.forEach((f) => f(t)) };
  return g;
}

export function disposeObject(o) {
  o.traverse((c) => {
    c.geometry?.dispose();
    if (c.material) [].concat(c.material).forEach((m) => { m.map?.dispose(); m.dispose(); });
  });
}
