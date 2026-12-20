// 작업실 소품: 상점·사신 상인 물건 모델, 사신 상인(반투명 유령), 불꽃 스프라이트
import * as THREE from 'three';
import { buildSword } from './sword.js';

const TAU = Math.PI * 2;

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 부드러운 불꽃 텍스처 (가운데 밝고 위로 가늘어지는 방울)
let flameTex = null;
export function flameTexture() {
  return (flameTex ||= canvasTex(64, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h * 0.72, 2, w / 2, h * 0.62, w * 0.55);
    gr.addColorStop(0, 'rgba(255,250,220,1)');
    gr.addColorStop(0.25, 'rgba(255,200,90,0.95)');
    gr.addColorStop(0.6, 'rgba(255,110,20,0.55)');
    gr.addColorStop(1, 'rgba(255,60,0,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(w / 2, 2);
    g.bezierCurveTo(w * 0.95, h * 0.45, w * 0.95, h * 0.98, w / 2, h * 0.98);
    g.bezierCurveTo(w * 0.05, h * 0.98, w * 0.05, h * 0.45, w / 2, 2);
    g.fill();
  }));
}
export function flameSprite(scale = 0.2) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  s.scale.set(scale * 0.55, scale, 1);
  s.center.set(0.5, 0.05);
  return s;
}

// 부적 텍스처
const charmTex = (bg, ink) => canvasTex(64, 128, (g, w, h) => {
  g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.strokeStyle = ink; g.lineWidth = 4; g.strokeRect(5, 5, w - 10, h - 10);
  g.fillStyle = ink; g.font = 'bold 34px serif'; g.textAlign = 'center';
  g.fillText('護', w / 2, 52); g.font = 'bold 26px serif'; g.fillText('符', w / 2, 96);
});

// 상점·사신 상인이 파는 물건의 모델
export function itemMesh(it) {
  const g = new THREE.Group();
  const glass = (c) => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.05, transmission: 0, metalness: 0, clearcoat: 1, emissive: c, emissiveIntensity: 0.35 });
  const flask = (c, x = 0, z = 0) => {
    const f = new THREE.Group();
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), glass(c));
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.06, 12), glass(c));
    neck.position.y = 0.07;
    const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.018, 0.025, 10), new THREE.MeshStandardMaterial({ color: 0x8a6a44, roughness: 0.9 }));
    cork.position.y = 0.11;
    f.add(body, neck, cork);
    f.position.set(x, 0, z);
    return f;
  };
  const charm = (bg, ink) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.18), new THREE.MeshStandardMaterial({ map: charmTex(bg, ink), side: THREE.DoubleSide, roughness: 0.9 })); return m; };
  switch (it.k) {
    case 'orb': {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 32, 24), new THREE.MeshPhysicalMaterial({ color: 0x9fdcff, roughness: 0.02, clearcoat: 1, emissive: 0x2a8cff, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 })));
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.04, 16), new THREE.MeshStandardMaterial({ color: 0xc89b3c, metalness: 1, roughness: 0.3 }));
      base.position.y = -0.11;
      g.add(base);
      break;
    }
    case 'potion3': [-0.13, 0, 0.13].forEach((z) => g.add(flask(0xd8282e, 0, z))); break;
    case 'potion10': [-0.14, -0.05, 0.04, 0.13].forEach((z, i) => g.add(flask(0xd8282e, (i % 2) * 0.05, z))); break;
    case 'potion20': for (let i = 0; i < 6; i++) g.add(flask(0xd8282e, (i % 2) * 0.07 - 0.03, (Math.floor(i / 2) - 1) * 0.12)); break;
    case 'guard': g.add(charm('#e8d27a', '#a01818')); break;
    case 'guard3': [-0.06, 0, 0.06].forEach((z, i) => { const c = charm('#e8d27a', '#a01818'); c.position.set(0, 0, z); c.rotation.y = (i - 1) * 0.3; g.add(c); }); break;
    case 'luck': g.add(charm('#9be0a0', '#1a5a2a')); break;
    case 'whet': {
      const geo = new THREE.BoxGeometry(0.22, 0.05, 0.08, 4, 1, 2);
      g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x7a7f88, roughness: 0.95 })));
      break;
    }
    case 'divine': {
      const scroll = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.22, 16), new THREE.MeshStandardMaterial({ color: 0xf0e2b8, roughness: 0.8 }));
      scroll.rotation.z = Math.PI / 2;
      const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.006, 6, 20), new THREE.MeshStandardMaterial({ color: 0xc8202a, emissive: 0x500000 }));
      ribbon.rotation.y = Math.PI / 2;
      for (const x of [-0.12, 0.12]) { const cap = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc89b3c, metalness: 1, roughness: 0.3 })); cap.position.x = x; g.add(cap); }
      g.add(scroll, ribbon);
      break;
    }
    case 'base': case 'base3': case 'premium': {
      const n = it.k === 'base3' ? 3 : 1;
      for (let i = 0; i < n; i++) {
        const s = buildSword({ id: it.k === 'premium' ? it.id : 'base', lv: 0 });
        s.scale.setScalar(0.32);
        s.position.set(0, -0.12, (i - (n - 1) / 2) * 0.07);
        s.rotation.z = (i - (n - 1) / 2) * 0.12;
        g.add(s);
      }
      break;
    }
  }
  return g;
}

// ── 사신 상인: 반투명 유령 · 해진 로브 · 두건 속 빛나는 눈 · 낫 · 뼈 손 위에 물건 ──
export function buildReaper(balance) {
  const g = new THREE.Group(), updates = [];
  const robeM = new THREE.MeshStandardMaterial({ color: 0x1c2532, emissive: 0x2c6a78, emissiveIntensity: 0.4, roughness: 0.75, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  // 로브: 회전체 + 밑단을 들쭉날쭉하게 찢음
  const prof = [[0.0, 0.0], [0.56, 0.0], [0.5, 0.35], [0.44, 0.9], [0.4, 1.3], [0.36, 1.55], [0.3, 1.72], [0.2, 1.82], [0.0, 1.84]].map(([x, y]) => new THREE.Vector2(x, y));
  const robeG = new THREE.LatheGeometry(prof, balance ? 32 : 64);
  const rp = robeG.attributes.position;
  for (let i = 0; i < rp.count; i++) {
    const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), a = Math.atan2(z, x);
    if (y < 0.4) rp.setY(i, y + (0.4 - y) * (0.35 + 0.35 * Math.sin(a * 7) * Math.sin(a * 3 + 1)));
    const k = 1 + 0.06 * Math.sin(a * 5 + y * 4);
    rp.setX(i, x * k); rp.setZ(i, z * k);
  }
  robeG.computeVertexNormals();
  const robe = new THREE.Mesh(robeG, robeM);
  g.add(robe);
  // 두건 + 얼굴 속 어둠 + 눈
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.27, 32, 20, 0, TAU, 0, Math.PI * 0.68), robeM);
  hood.position.y = 1.98;
  hood.rotation.x = -0.25;
  hood.scale.set(1, 1.15, 1.1);
  g.add(hood);
  const voidM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.92 });
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.19, 24, 16), voidM);
  face.position.set(0, 1.93, 0.08);
  face.scale.set(1, 1.1, 0.7);
  g.add(face);
  const eyeM = new THREE.MeshBasicMaterial({ color: 0x7ff6ff });
  for (const x of [-0.065, 0.065]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), eyeM); e.position.set(x, 1.96, 0.2); e.scale.set(1, 0.6, 1); g.add(e); }
  // 소매 + 뼈 손
  const boneM = new THREE.MeshStandardMaterial({ color: 0xd8d2c0, roughness: 0.6, transparent: true, opacity: 0.85 });
  const hands = [];
  for (const sx of [-1, 1]) {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 0.62, 20, 1, true), robeM);
    sleeve.position.set(sx * 0.34, 1.32, 0.2);
    sleeve.rotation.set(-1.15, 0, sx * 0.25);
    g.add(sleeve);
    const hand = new THREE.Group();
    hand.position.set(sx * 0.42, 1.22, 0.47);
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 0.08), boneM);
    hand.add(palm);
    for (let f = 0; f < 4; f++) {
      const fin = new THREE.Mesh(new THREE.CapsuleGeometry(0.008, 0.06, 4, 8), boneM);
      fin.position.set((f - 1.5) * 0.022, 0.012, 0.06);
      fin.rotation.x = Math.PI / 2 - 0.5;
      hand.add(fin);
    }
    g.add(hand);
    hands.push(hand);
  }
  // 낫
  const scythe = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.3, 12), new THREE.MeshStandardMaterial({ color: 0x2a1c14, roughness: 0.8 }));
  shaft.position.y = 1.15;
  scythe.add(shaft);
  const bs = new THREE.Shape();
  bs.moveTo(0, 0); bs.quadraticCurveTo(0.55, 0.22, 0.95, -0.25); bs.quadraticCurveTo(0.5, 0.05, 0.02, -0.1); bs.closePath();
  const bladeG = new THREE.ExtrudeGeometry(bs, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.008, bevelSegments: 3, curveSegments: 24 });
  const blade = new THREE.Mesh(bladeG, new THREE.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 1, roughness: 0.2, emissive: 0x3a8a9a, emissiveIntensity: 0.4 }));
  blade.position.set(0, 2.25, -0.006);
  blade.rotation.y = Math.PI;
  scythe.add(blade);
  scythe.position.set(-0.62, 0, -0.1);
  scythe.rotation.z = 0.12;
  g.add(scythe);
  // 영혼 입자
  const n = balance ? 14 : 40, pos = new Float32Array(n * 3), seeds = Array.from({ length: n }, Math.random);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const wisps = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0x8ff0ff, size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
  wisps.frustumCulled = false;
  g.add(wisps);
  const light = new THREE.PointLight(0x6fe8ff, 2.2, 4, 1.6);
  light.position.set(0, 1.6, 0.6);
  g.add(light);
  updates.push((t) => {
    g.position.y = 0.12 + Math.sin(t * 1.3) * 0.06;
    robeM.opacity = 0.55 + Math.sin(t * 2.1) * 0.06;
    eyeM.color.setHSL(0.52, 1, 0.65 + Math.sin(t * 3) * 0.1);
    for (let i = 0; i < n; i++) {
      const s = seeds[i], ph = (t * 0.2 + s) % 1, a = s * TAU + t * 0.6;
      pos[i * 3] = Math.cos(a) * (0.5 + ph * 0.3); pos[i * 3 + 1] = ph * 1.6; pos[i * 3 + 2] = Math.sin(a) * (0.5 + ph * 0.3);
    }
    pg.attributes.position.needsUpdate = true;
  });
  g.userData = { hands, update: (t) => updates.forEach((f) => f(t)) };
  return g;
}
