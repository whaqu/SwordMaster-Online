// 섬 (1인칭 결투장). 문을 열 때 처음 불러온다(지연 로딩).
//  하늘: 서버 시계 기준 낮·밤 순환 (일출·노을·별·달) — 모두 같은 시간
//  바다: 물결·반사·해안 포말 셰이더 / 지형: 언덕·흙길·모래사장 / 숲·풀·꽃·바위 / 원경 산맥·구름·바위섬
//  중앙: 콜로세움(결투장 + 보스), 테두리: 작업실 24채가 다리로 연결
// 밸런스 모드: 그림자·풀·꽃·연기·구름 수 축소, 시야 거리 축소, 먼 몬스터/진열 검은 만들지도 그리지도 않음
import * as THREE from 'three';
import * as D from './data.js';
import { buildSword, disposeObject } from './sword.js';
import * as NAT from './nature.js';
import { buildHuman, animateHuman } from './avatar.js';
import { createFx } from './fx.js';

const TAU = Math.PI * 2, N = D.WORLD.slots, R = D.WORLD.islandR, HR = D.WORLD.houseR, AR = D.ARENA;
const v3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
const r2 = (v) => Math.round(v * 100) / 100;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y) => vnoise(x, y) * 0.6 + vnoise(x * 2.1, y * 2.1) * 0.28 + vnoise(x * 4.3, y * 4.3) * 0.12;
const nearestSlot = (a) => ((Math.round((a / TAU) * N) % N) + N) % N;
const laneDist = (x, z) => { const a = Math.atan2(z, x); return Math.abs(Math.hypot(x, z) * Math.sin(angDiff(a, D.slotAngle(nearestSlot(a))))); };
const nearGate = (a) => Math.abs(angDiff(a, Math.round(a / (TAU / AR.gates)) * (TAU / AR.gates))) < AR.gateHalf;

// 지형 높이 (화면·충돌 공용)
export function hAt(x, z) {
  const r = Math.hypot(x, z);
  let h = Math.max(0.25, 0.3 + (fbm(x * 0.025 + 7, z * 0.025 + 3) - 0.38) * 7);
  const lane = (1 - sstep(2.5, 6, laneDist(x, z))) * 0.85;
  h = h * (1 - lane) + 0.3 * lane;
  const ar = 1 - sstep(AR.outer + 1, AR.outer + 6, r);
  h = h * (1 - ar) + 0.3 * ar;
  const sh = sstep(R - 12, R + 2, r);
  h = h * (1 - sh) - 1.8 * sh;
  if (r > R - 14 && laneDist(x, z) < 2.2) h = Math.max(h, 0.3); // 다리 접안부
  return h;
}

function label(text, color = '#fff', w = 3) {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 64;
  const g = c.getContext('2d');
  g.font = 'bold 28px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const tw = Math.min(314, g.measureText(text).width + 24);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.beginPath(); g.roundRect(160 - tw / 2, 12, tw, 40, 10); g.fill();
  g.fillStyle = color; g.fillText(text, 160, 33);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true }));
  s.scale.set(w, w / 5, 1);
  return s;
}
function hpBar(w = 1.4) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 8;
  const t = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
  s.scale.set(w, 0.18, 1);
  s.userData.set = (r) => {
    const g = c.getContext('2d');
    g.fillStyle = '#200'; g.fillRect(0, 0, 64, 8);
    g.fillStyle = r > 0.5 ? '#5c5' : r > 0.25 ? '#ec4' : '#e44'; g.fillRect(1, 1, 62 * Math.max(0, r), 6);
    t.needsUpdate = true;
  };
  return s;
}

const MAT = {};
const mat = (k, o) => (MAT[k] ||= new THREE.MeshStandardMaterial(o));
function monMesh(type) {
  const g = new THREE.Group(), box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); g.add(b); return b; };
  const eye = mat('eye', { color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 2 });
  if (type === 'skel') {
    const bone = mat('bone', { color: 0xd9d2bd, roughness: 0.8 }), dk = mat('boneDk', { color: 0x1a1612, roughness: 1 }), rag = mat('rag', { color: 0x4a3a2c, roughness: 1, side: THREE.DoubleSide });
    const rust = mat('rust', { color: 0x7d6a58, roughness: 0.55, metalness: 0.7 }), wd = mat('skW', { color: 0x5a3d26, roughness: 0.9 });
    const sk = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), bone); sk.position.set(0, 1.78, 0); sk.scale.set(0.95, 1.05, 1.05); g.add(sk);
    box(0.24, 0.12, 0.2, bone, 0, 1.62, -0.04);
    box(0.08, 0.1, 0.05, dk, -0.09, 1.8, -0.2); box(0.08, 0.1, 0.05, dk, 0.09, 1.8, -0.2);
    box(0.045, 0.05, 0.04, eye, -0.09, 1.8, -0.215); box(0.045, 0.05, 0.04, eye, 0.09, 1.8, -0.215);
    box(0.05, 0.08, 0.04, dk, 0, 1.7, -0.22);
    box(0.06, 0.55, 0.06, bone, 0, 1.25, 0.04);
    for (let i = 0; i < 4; i++) { box(0.5 - i * 0.04, 0.045, 0.2, bone, 0, 1.5 - i * 0.12, -0.02); box(0.04, 0.05, 0.22, bone, -0.22 + i * 0.01, 1.5 - i * 0.12, -0.02); box(0.04, 0.05, 0.22, bone, 0.22 - i * 0.01, 1.5 - i * 0.12, -0.02); }
    box(0.34, 0.14, 0.2, bone, 0, 0.88, 0);
    for (const x of [-1, 1]) {
      box(0.07, 0.38, 0.07, bone, x * 0.3, 1.28, -0.04); box(0.065, 0.36, 0.065, bone, x * 0.33, 0.95, -0.1);
      box(0.075, 0.42, 0.075, bone, x * 0.12, 0.62, 0); box(0.07, 0.42, 0.07, bone, x * 0.12, 0.2, 0.02); box(0.1, 0.05, 0.2, bone, x * 0.12, 0.03, -0.05);
      box(0.12, 0.1, 0.12, bone, x * 0.3, 1.5, -0.02);
    }
    const bl = box(0.07, 0.95, 0.025, rust, -0.34, 0.95, -0.42); bl.rotation.x = 0.25; box(0.2, 0.04, 0.05, wd, -0.34, 0.5, -0.36);
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.06, 14), wd); sh.rotation.x = Math.PI / 2; sh.position.set(0.4, 1.0, -0.2); g.add(sh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.025, 6, 16), rust); rim.position.set(0.4, 1.0, -0.24); g.add(rim);
    const cl = box(0.46, 0.5, 0.02, rag, 0, 0.62, 0.12); cl.rotation.x = 0.06;
  } else if (type === 'wolf') {
    const fur = mat('wolf', { color: 0x6d6f74, roughness: 1 });
    box(0.55, 0.6, 1.5, fur, 0, 0.75, 0); box(0.5, 0.45, 0.45, fur, 0, 0.9, -0.9).rotation.x = 0.2;
    box(0.2, 0.18, 0.35, fur, 0, 0.82, -1.2);
    for (const x of [-0.15, 0.15]) box(0.1, 0.18, 0.08, fur, x, 1.2, -0.85);
    for (const [x, z] of [[-0.2, -0.5], [0.2, -0.5], [-0.2, 0.5], [0.2, 0.5]]) box(0.14, 0.5, 0.14, fur, x, 0.25, z);
    box(0.12, 0.12, 0.6, fur, 0, 0.9, 0.95).rotation.x = -0.5;
    box(0.08, 0.08, 0.05, eye, -0.12, 0.98, -1.13); box(0.08, 0.08, 0.05, eye, 0.12, 0.98, -1.13);
  } else if (type === 'golem') {
    const rock = mat('golem', { color: 0x77726a, roughness: 1, flatShading: true });
    const lava = mat('lava', { color: 0xff7a2a, emissive: 0xff5a10, emissiveIntensity: 2 });
    box(1.6, 1.6, 1.1, rock, 0, 2.0, 0); box(0.8, 0.7, 0.7, rock, 0, 3.2, 0);
    box(0.5, 1.5, 0.5, rock, -1.1, 1.8, 0); box(0.5, 1.5, 0.5, rock, 1.1, 1.8, 0);
    box(0.6, 1.2, 0.6, rock, -0.45, 0.6, 0); box(0.6, 1.2, 0.6, rock, 0.45, 0.6, 0);
    box(1.0, 0.08, 1.12, lava, 0, 2.1, 0); box(0.08, 1.0, 1.12, lava, 0.2, 2.0, 0);
    box(0.12, 0.08, 0.05, eye, -0.17, 3.25, -0.36); box(0.12, 0.08, 0.05, eye, 0.17, 3.25, -0.36);
  } else {
    const dark = mat('boss', { color: 0x1d1626, roughness: 0.5, metalness: 0.5 });
    const glow = mat('bossGlow', { color: 0xb070ff, emissive: 0x9a4dff, emissiveIntensity: 3 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.7, 3.4, 10), dark); body.position.y = 2.2; g.add(body);
    const hd = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), dark); hd.position.y = 4.5; g.add(hd);
    for (const x of [-1, 1]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.1, 8), dark); horn.position.set(x * 0.6, 5.3, 0); horn.rotation.z = -x * 0.5; g.add(horn); }
    box(0.25, 0.12, 0.05, glow, -0.32, 4.6, -0.84); box(0.25, 0.12, 0.05, glow, 0.32, 4.6, -0.84);
    box(0.25, 3.6, 0.25, mat('wood', { color: 0x4a2f1c }), 2.1, 2.2, 0); box(1.4, 0.9, 0.9, dark, 2.1, 4.1, 0);
    const ring = new THREE.Mesh(new THREE.RingGeometry(3.2, 3.5, 48), new THREE.MeshBasicMaterial({ color: 0x9a4dff, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
  }
  return g;
}

// ── 하늘 셰이더 (그라데이션 + 해 + 달 + 별) ──
const SKY_VS = `varying vec3 vDir; void main(){ vDir = position; vec4 p = modelViewMatrix * vec4(position,1.); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`;
const SKY_FS = `
uniform vec3 uSun, uZen, uHor, uGnd, uSunCol; uniform float uNight, uTime;
varying vec3 vDir;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  vec3 col = y > 0. ? mix(uHor, uZen, pow(clamp(y, 0., 1.), .5)) : mix(uHor, uGnd, clamp(-y * 5., 0., 1.));
  float sd = max(dot(d, uSun), 0.);
  col += uSunCol * (pow(sd, 900.) * 12. + pow(sd, 12.) * .45 + pow(sd, 3.) * .12) * (1. - uNight * .9);
  float md = max(dot(d, -uSun), 0.);
  col += vec3(.92, .95, 1.) * smoothstep(.9994, .9997, md) * 1.6 * uNight + vec3(.35, .45, .7) * pow(md, 40.) * .25 * uNight;
  if (uNight > .01 && y > 0.) {
    vec3 c = floor(d * 300.); float s = step(.9972, h3(c));
    col += vec3(s) * uNight * smoothstep(0., .25, y) * (.55 + .45 * sin(uTime * 2. + h3(c + 1.) * 60.));
  }
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// ── 바다 셰이더 ──
const SEA_VS = `varying vec3 vW;
#include <fog_pars_vertex>
void main(){ vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`;
const SEA_FS = `
uniform float uTime, uShore, uNight; uniform vec3 uSun, uSunCol, uSky;
varying vec3 vW;
#include <fog_pars_fragment>
void main(){
  vec2 p = vW.xz; float t = uTime;
  vec3 n = normalize(vec3(sin(p.x * .21 + t * 1.1) * .12 + sin(p.y * .37 + t * .8 + p.x * .1) * .08 + sin((p.x + p.y) * .9 + t * 2.) * .03, 1.,
                          cos(p.y * .23 + t * .9) * .12 + cos(p.x * .31 - t * 1.3) * .08 + cos((p.x - p.y) * 1.1 + t * 1.7) * .03));
  vec3 V = normalize(cameraPosition - vW);
  float fres = pow(1. - max(dot(n, V), 0.), 3.), r = length(p);
  vec3 deep = mix(vec3(.02, .14, .26), vec3(.01, .03, .07), uNight), shallow = mix(vec3(.05, .46, .52), vec3(.02, .08, .12), uNight);
  vec3 col = mix(shallow, deep, smoothstep(uShore, uShore + 55., r));
  col = mix(col, uSky, fres * .7);
  vec3 H = normalize(uSun + V);
  col += uSunCol * pow(max(dot(n, H), 0.), 220.) * 2.2 * step(0., uSun.y);
  float foam = smoothstep(uShore + 7., uShore, r) * smoothstep(uShore - 3., uShore, r) * (.55 + .45 * sin(r * 1.8 - t * 2.2 + sin(atan(p.y, p.x) * 14.) * 2.));
  col = mix(col, vec3(.95) * (1. - uNight * .7), clamp(foam, 0., 1.) * .6);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// 시간대별 하늘 색 (해의 높이 e 기준): 밤 → 여명(보라·분홍) → 일출/노을(주황) → 낮
const C = (h) => new THREE.Color(h);
const SKY_STOPS = [
  { e: -0.28, z: C(0x03060f), h: C(0x0d1a3a), g: C(0x02040a), l: C(0x7f9aff), li: 0.32, hemi: 0.22, night: 1 },
  { e: -0.06, z: C(0x1d2457), h: C(0xb4567a), g: C(0x1a1424), l: C(0xff7a50), li: 0.45, hemi: 0.4, night: 0.55 },
  { e: 0.1, z: C(0x426fb8), h: C(0xffa86a), g: C(0x5a4a40), l: C(0xffb070), li: 1.1, hemi: 0.65, night: 0 },
  { e: 0.35, z: C(0x2c6cc6), h: C(0xbcdaf0), g: C(0x8aa0b0), l: C(0xfff2dc), li: 1.7, hemi: 0.9, night: 0 },
];
function skyAt(e) {
  let i = 0;
  while (i < SKY_STOPS.length - 2 && e > SKY_STOPS[i + 1].e) i++;
  const a = SKY_STOPS[i], b = SKY_STOPS[i + 1], k = sstep(a.e, b.e, e);
  return { z: a.z.clone().lerp(b.z, k), h: a.h.clone().lerp(b.h, k), g: a.g.clone().lerp(b.g, k), l: a.l.clone().lerp(b.l, k), li: a.li + (b.li - a.li) * k, hemi: a.hemi + (b.hemi - a.hemi) * k, night: a.night + (b.night - a.night) * k };
}

export function createIsland(renderer, settings, ctx) {
  const B = settings.balance, VIEW = B ? 60 : 120;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xbcdaf0, B ? 90 : 140, B ? 560 : 900);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, B ? 700 : 1100);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const tmp = new THREE.Color();
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
  const all = [];
  const inst = (geo, material, count, shadow = true) => { const m = new THREE.InstancedMesh(geo, material, count); m.castShadow = shadow && !B; m.receiveShadow = !B; scene.add(m); all.push(m); return m; };
  const eul = new THREE.Euler(0, 0, 0, 'YXZ'), sc = new THREE.Vector3();
  const put = (im, i, x, y, z, ry = 0, sx = 1, sy = sx, sz = sx, rx = 0) => { q.setFromEuler(eul.set(rx, ry, 0)); im.setMatrixAt(i, m4.compose(v3.set(x, y, z), q, sc.set(sx, sy, sz))); };

  // ── 빛 ──
  const hemi = new THREE.HemisphereLight(0xdfefff, 0x4a6b3a, 1.1);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  scene.add(hemi, sun, sun.target);
  if (!B) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  }

  // ── 하늘 ──
  const skyU = { uSun: { value: new THREE.Vector3(0, 1, 0) }, uZen: { value: C(0x2c6cc6) }, uHor: { value: C(0xbcdaf0) }, uGnd: { value: C(0x8aa0b0) }, uSunCol: { value: C(0xfff2dc) }, uNight: { value: 0 }, uTime: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  // ── 바다 ──
  const seaU = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uShore: { value: 88.5 }, uNight: { value: 0 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: C(0xffffff) }, uSky: { value: C(0xbcdaf0) } }]);
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.ShaderMaterial({ uniforms: seaU, vertexShader: SEA_VS, fragmentShader: SEA_FS, fog: true }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -1.2;
  scene.add(sea);

  // ── 지형 (언덕 · 흙길 · 모래사장 · 콜로세움 바닥) ──
  const S = B ? 140 : 220, size = (R + 14) * 2;
  const tg = new THREE.PlaneGeometry(size, size, S, S);
  tg.rotateX(-Math.PI / 2);
  const tp = tg.attributes.position, tcol = new Float32Array(tp.count * 3);
  const cG1 = C(0x4a8a36), cG2 = C(0x79b04e), cDry = C(0xa0a85c), cRock = C(0x8b8479), cDirt = C(0x8a6a44), cSand = C(0xc9b27c), cArena = C(0xb39d74);
  for (let i = 0; i < tp.count; i++) {
    const x = tp.getX(i), z = tp.getZ(i), r = Math.hypot(x, z);
    const h = r > R + 14 ? -6 : hAt(x, z);
    tp.setY(i, h);
    tmp.copy(cG1).lerp(cG2, fbm(x * 0.08, z * 0.08));
    tmp.lerp(cDry, sstep(2.2, 3.4, h) * 0.8).lerp(cRock, sstep(3.4, 4.2, h));
    if (r > AR.outer && r < R - 8) tmp.lerp(cDirt, (1 - sstep(1.4, 3.2, laneDist(x, z))) * 0.9);
    if (r < AR.outer + 4) tmp.lerp(cArena, 1 - sstep(AR.outer, AR.outer + 4, r));
    tmp.lerp(cSand, sstep(R - 16, R - 9, r));
    tcol[i * 3] = tmp.r; tcol[i * 3 + 1] = tmp.g; tcol[i * 3 + 2] = tmp.b;
  }
  tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
  tg.computeVertexNormals();
  const gTex = NAT.groundTexture(72, Math.min(8, renderer.capabilities.getMaxAnisotropy())), tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, map: gTex, bumpMap: B ? null : gTex, bumpScale: 1.5 });
  tm.color.setScalar(1.45);
  const terrain = new THREE.Mesh(tg, tm);
  terrain.receiveShadow = !B;
  scene.add(terrain);

  // ── 숲 · 덤불 · 풀 · 꽃 · 바위 (인스턴싱) ──
  const rnd = D.mulberry32(7);
  const spot = (r0, r1) => {
    for (let k = 0; k < 40; k++) {
      const r = r0 + rnd() * (r1 - r0), a = rnd() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (laneDist(x, z) > 3.6 && hAt(x, z) > 0.28) return [x, z];
    }
    return null;
  };
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const leafTex = NAT.leafTexture(aniso), needleTex = NAT.needleTexture(aniso), barkTex = NAT.barkTexture(aniso), blobTex = NAT.blobTexture();
  const pineN = B ? 110 : 260, leafN = B ? 60 : 160;
  const trunks = inst(NAT.trunkGeometry(3.4, 0.26), std(0x7a5636, { map: barkTex, roughness: 1 }), pineN + leafN);
  const cardM = (map) => std(0xffffff, { map, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.85 });
  const pines = inst(NAT.conifer(7.6), cardM(needleTex), pineN);
  const leaf = inst(NAT.broadleafCrown(B ? 14 : 28, 2.4), cardM(leafTex), leafN);
  const shade = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), pineN + leafN + 300);
  scene.add(shade);
  let ti = 0, pi = 0, li = 0, shi = 0;
  for (let i = 0; i < pineN + leafN; i++) {
    const p = spot(AR.outer + 6, R - 10);
    if (!p) continue;
    const [x, z] = p, y = hAt(x, z), s = 0.8 + rnd() * 0.7, ry = rnd() * TAU, isPine = i < pineN;
    put(trunks, ti++, x, y, z, ry, s * (isPine ? 0.8 : 1), s * (isPine ? 1.5 : 1), s * (isPine ? 0.8 : 1));
    put(shade, shi++, x, y + 0.05, z, 0, s * 6.5, 1, s * 6.5);
    if (isPine) { put(pines, pi, x, y, z, ry, s * 1.1, s, s * 1.1); pines.setColorAt(pi++, tmp.setHSL(0.33 + rnd() * 0.06, 0.38, 0.4 + rnd() * 0.16)); }
    else { put(leaf, li, x, y + 3.5 * s, z, ry, s, s * 0.95, s); leaf.setColorAt(li++, rnd() < 0.12 ? tmp.setHSL(0.07 + rnd() * 0.04, 0.75, 0.55) : tmp.setHSL(0.22 + rnd() * 0.1, 0.5, 0.5 + rnd() * 0.14)); }
  }
  trunks.count = ti; pines.count = pi; leaf.count = li;
  const bushN = B ? 100 : 300, bushes = inst(NAT.broadleafCrown(B ? 7 : 11, 0.85), cardM(leafTex), bushN);
  let bi = 0;
  for (let i = 0; i < bushN; i++) { const p = spot(AR.outer + 4, R - 9); if (!p) continue; const s = 0.7 + rnd() * 0.9; put(bushes, bi, p[0], hAt(p[0], p[1]) + 0.55 * s, p[1], rnd() * TAU, s, s * 0.8, s); put(shade, shi++, p[0], hAt(p[0], p[1]) + 0.05, p[1], 0, s * 2.6, 1, s * 2.6); bushes.setColorAt(bi++, tmp.setHSL(0.24 + rnd() * 0.1, 0.5, 0.45 + rnd() * 0.15)); }
  bushes.count = bi; shade.count = shi;
  const rockN = B ? 40 : 90, rocks = inst(NAT.rockGeometry(3), std(0x8a8680, { vertexColors: true, roughness: 1 }), rockN);
  let ri = 0;
  for (let i = 0; i < rockN; i++) { const g = i < rockN / 2, p = spot(g ? 32 : AR.outer + 4, g ? 48 : R - 8); if (!p) continue; const s = 0.5 + rnd() * (g ? 2 : 1); put(rocks, ri++, p[0], hAt(p[0], p[1]) + 0.2 * s, p[1], rnd() * TAU, s * 1.3, s, s * 1.1, rnd() * 0.5); }
  rocks.count = ri;
  // 풀 다발 (바람에 흔들림)
  const grassN = B ? 2500 : 9000, gGeo = NAT.grassTuft(B ? 3 : 6);
  const grassM = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const windU = { value: 0 };
  if (!B) grassM.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = windU;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed.x += sin(uWind * 2.0 + instanceMatrix[3].x * 0.3 + instanceMatrix[3].z * 0.2) * 0.12 * position.y;');
  };
  const grass = inst(gGeo, grassM, grassN, false);
  let gi = 0;
  for (let i = 0; i < grassN; i++) { const p = spot(AR.outer + 3, R - 9); if (!p) continue; const s = 0.8 + rnd() * 1.0; put(grass, gi, p[0], hAt(p[0], p[1]) - 0.02, p[1], rnd() * TAU, s, s * (0.8 + rnd() * 0.7), s); grass.setColorAt(gi++, tmp.setScalar(0.75 + rnd() * 0.5)); }
  grass.count = gi;
  const flowerN = B ? 300 : 900, flowers = inst(new THREE.IcosahedronGeometry(0.13, 0), std(0xffffff, { roughness: 0.6 }), flowerN, false);
  const FC = [0xff6b8a, 0xffe14a, 0xffffff, 0xb48cff, 0xff9a3a];
  let fi = 0;
  for (let i = 0; i < flowerN; i++) { const p = spot(AR.outer + 4, R - 10); if (!p) continue; put(flowers, fi, p[0], hAt(p[0], p[1]) + 0.35, p[1]); flowers.setColorAt(fi++, C(FC[Math.floor(rnd() * FC.length)])); }
  flowers.count = fi;

  // ── 원경: 산맥 · 바위섬 · 구름 ──
  const mtN = B ? 8 : 14;
  for (let i = 0; i < mtN; i++) {
    const a = (i / mtN) * TAU + rnd() * 0.3, r = (B ? 380 : 470) + rnd() * 150, hgt = 70 + rnd() * 120, rad = 70 + rnd() * 70;
    const g = new THREE.ConeGeometry(rad, hgt, 10, 5), p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let k = 0; k < p.count; k++) {
      const f = (p.getY(k) + hgt / 2) / hgt;
      if (f > 0.02 && f < 0.98) { p.setX(k, p.getX(k) * (0.8 + hash(k, i) * 0.45)); p.setZ(k, p.getZ(k) * (0.8 + hash(i, k) * 0.45)); p.setY(k, p.getY(k) + (hash(k + 3, i) - 0.5) * hgt * 0.08); }
      tmp.copy(C(0x4f6070)).lerp(C(0x7d8a8a), hash(k, 2) * 0.5);
      if (f > 0.68) tmp.lerp(C(0xf2f4f8), sstep(0.68, 0.8, f));
      col[k * 3] = tmp.r; col[k * 3 + 1] = tmp.g; col[k * 3 + 2] = tmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    const mt = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
    mt.position.set(Math.cos(a) * r, hgt / 2 - 12, Math.sin(a) * r);
    scene.add(mt);
  }
  const seaRocks = inst(new THREE.DodecahedronGeometry(4, 0), std(0x6f6a62, { flatShading: true }), 18, false);
  for (let i = 0; i < 18; i++) { const a = rnd() * TAU, r = 140 + rnd() * 160; put(seaRocks, i, Math.cos(a) * r, -1, Math.sin(a) * r, rnd() * TAU, 0.6 + rnd() * 1.4, 0.8 + rnd() * 2, 0.6 + rnd()); }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(14, 3.5, 6, 14, Math.PI), std(0x6f6a62, { flatShading: true }));
  arch.position.set(-170, -2, 120); arch.rotation.y = 0.6; scene.add(arch);
  const cloudN = B ? 10 : 24, puffs = B ? 5 : 7, clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa4b4 }), cloudN * puffs);
  for (let i = 0; i < cloudN; i++) {
    const a = rnd() * TAU, r = 120 + rnd() * 380, cx = Math.cos(a) * r, cz = Math.sin(a) * r, cy = 110 + rnd() * 70;
    for (let k = 0; k < puffs; k++) { const s = 10 + rnd() * 14; put(clouds, i * puffs + k, cx + (rnd() - 0.5) * 50, cy + rnd() * 10, cz + (rnd() - 0.5) * 22, 0, s * 1.3, s * 0.85, s); }
  }
  clouds.frustumCulled = false;
  const cloudG = new THREE.Group();
  cloudG.add(clouds);
  scene.add(cloudG);

  // ── 콜로세움 (중앙 결투장) ──
  const stoneM = std(0xb3a690, { flatShading: true, side: THREE.DoubleSide }), darkStone = std(0x5a5550, { flatShading: true });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(AR.inner, 64), std(0xb39d74, { roughness: 1 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = 0.33; floor.receiveShadow = !B; scene.add(floor);
  const prof = [[20, 0], [20, 1.5], [21.5, 1.5], [21.5, 2.5], [23, 2.5], [23, 3.5], [24.5, 3.5], [24.5, 4.5], [26, 4.5], [26, 5.6], [28, 5.6], [28, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const gw = AR.gateHalf + 0.03;
  for (let k = 0; k < AR.gates; k++) {
    const a0 = (k * TAU) / AR.gates + gw, a1 = ((k + 1) * TAU) / AR.gates - gw;
    const st = new THREE.Mesh(new THREE.LatheGeometry(prof, B ? 18 : 36, Math.PI / 2 - a1, a1 - a0), stoneM);
    st.castShadow = st.receiveShadow = !B;
    scene.add(st);
  }
  const colA = [];
  for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU; if (Math.abs(angDiff(a, Math.round(a / (TAU / 4)) * (TAU / 4))) > gw + 0.06) colA.push(a); }
  const cols = inst(new THREE.CylinderGeometry(0.42, 0.52, 4, 10), stoneM, colA.length), lint = inst(new THREE.BoxGeometry(3.8, 0.6, 1), stoneM, colA.length);
  colA.forEach((a, i) => { put(cols, i, Math.cos(a) * 27.2, 7.6, Math.sin(a) * 27.2); const b = a + TAU / 96; put(lint, i, Math.cos(b) * 27.2, 9.9, Math.sin(b) * 27.2, -b + Math.PI / 2); });
  const flameM = new THREE.MeshBasicMaterial({ color: 0xffa040 }), flames = [];
  const bannerC = document.createElement('canvas');
  bannerC.width = 128; bannerC.height = 256;
  { const g = bannerC.getContext('2d'); g.fillStyle = '#7a141a'; g.fillRect(0, 0, 128, 230); g.beginPath(); g.moveTo(0, 230); g.lineTo(64, 256); g.lineTo(128, 230); g.fill(); g.strokeStyle = '#e0b04f'; g.lineWidth = 6; g.strokeRect(8, 8, 112, 214); g.fillStyle = '#e0b04f'; g.fillRect(60, 40, 8, 130); g.fillRect(36, 150, 56, 8); g.beginPath(); g.arc(64, 185, 8, 0, TAU); g.fill(); }
  const bannerT = new THREE.CanvasTexture(bannerC);
  bannerT.colorSpace = THREE.SRGBColorSpace;
  const bannerM = new THREE.MeshStandardMaterial({ map: bannerT, side: THREE.DoubleSide, roughness: 0.9 });
  const ironM = std(0x2b2c30, { metalness: 0.8, roughness: 0.4 }), gateLights = [];
  for (let k = 0; k < AR.gates; k++) {
    const a = (k * TAU) / AR.gates;
    for (const sgn of [-1, 1]) {
      const pa = a + sgn * (gw + 0.06);
      const pil = new THREE.Mesh(new THREE.BoxGeometry(1.8, 11, 1.8), darkStone);
      pil.position.set(Math.cos(pa) * 28.6, 5.5, Math.sin(pa) * 28.6); pil.rotation.y = -pa; pil.castShadow = !B; scene.add(pil);
      const bn = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 3.2), bannerM);
      bn.position.set(Math.cos(pa) * 27.6, 7.2, Math.sin(pa) * 27.6); bn.rotation.y = -pa - Math.PI / 2; scene.add(bn);
      const ba = a + sgn * (gw + 0.02), bx = Math.cos(ba) * 19.4, bz = Math.sin(ba) * 19.4;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.5, 10), ironM);
      bowl.position.set(bx, 1.6, bz); scene.add(bowl);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.4, 6), ironM);
      leg.position.set(bx, 0.7, bz); scene.add(leg);
      for (let f = 0; f < 3; f++) { const fl = new THREE.Mesh(new THREE.ConeGeometry(0.3 - f * 0.07, 0.9 + f * 0.2, 7), flameM); fl.position.set(bx + (f - 1) * 0.12, 2.2 + f * 0.1, bz); scene.add(fl); flames.push(fl); }
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.6, 8), darkStone);
    top.position.set(Math.cos(a) * 28.6, 11.4, Math.sin(a) * 28.6); top.rotation.y = -a; scene.add(top);
    if (!B) { const L = new THREE.PointLight(0xff8a30, 0, 22, 1.6); L.position.set(Math.cos(a) * 19, 3, Math.sin(a) * 19); scene.add(L); gateLights.push(L); }
  }
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(5, 5.6, 0.5, 12), darkStone);
  dais.position.y = 0.55; dais.receiveShadow = !B; scene.add(dais);
  const rune = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.6, 64), new THREE.MeshBasicMaterial({ color: 0xa060ff, side: THREE.DoubleSide }));
  rune.rotation.x = -Math.PI / 2; rune.position.y = 0.82; scene.add(rune);

  // ── 작업실 24채 (돌 기초 · 회벽 · 목재 틀 · 박공지붕 · 굴뚝 · 등불) + 다리 · 앞마당 ──
  const roofG = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-4.7, 0), new THREE.Vector2(4.7, 0), new THREE.Vector2(0, 3.6)]), { depth: 9, bevelEnabled: false });
  roofG.translate(0, 0, -4.5);
  const houses = inst(new THREE.BoxGeometry(8, 5, 8), std(0xffffff), N);
  const found = inst(new THREE.BoxGeometry(8.8, 1.6, 8.8), std(0x77726a, { flatShading: true }), N);
  const bands = inst(new THREE.BoxGeometry(8.2, 0.35, 8.2), std(0x3a2618), N * 2);
  const posts = inst(new THREE.BoxGeometry(0.45, 5.2, 0.45), std(0x3a2618), N * 4);
  const roofs = inst(roofG, std(0xffffff, { flatShading: true }), N);
  const chim = inst(new THREE.BoxGeometry(1, 3, 1), std(0x6a625a, { flatShading: true }), N);
  const doors = inst(new THREE.BoxGeometry(1.6, 2.6, 0.2), std(0x2a180d), N);
  const wins = inst(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial(), N * 2, false);
  const lanterns = inst(new THREE.BoxGeometry(0.3, 0.45, 0.3), new THREE.MeshBasicMaterial({ color: 0xffc46a }), N, false);
  const bridgeLen = D.WORLD.bridgeOut - D.WORLD.bridgeIn, bMid = D.WORLD.bridgeIn + bridgeLen / 2;
  const bridges = inst(new THREE.BoxGeometry(3, 0.3, 1), std(0x7a5634), N);
  const rails = inst(new THREE.BoxGeometry(0.12, 0.12, 1), std(0x5a3c22), N * 2);
  const bposts = inst(new THREE.BoxGeometry(0.22, 1.2, 0.22), std(0x5a3c22), N * 18);
  const decks = inst(new THREE.BoxGeometry(8, 0.3, 3), std(0x7a5634), N);
  const peds = inst(new THREE.CylinderGeometry(0.35, 0.45, 1.2, 8), std(0x77726a), N);
  const ROOF_C = [0x8a2e22, 0x2e4a6a, 0x3e5a32, 0x6a4a2a, 0x5a2a4a];
  // 집 좌표계: 원점 = 슬롯 방향 반지름 r, 로컬 +Z가 섬 중심을 향함
  const hp = (i, r, lx, ly, lz) => {
    const a = D.slotAngle(i), yh = Math.atan2(-Math.cos(a), -Math.sin(a)), c = Math.cos(yh), s = Math.sin(yh);
    return { x: Math.cos(a) * r + lx * c + lz * s, y: ly, z: Math.sin(a) * r - lx * s + lz * c, yh };
  };
  const hput = (im, idx, i, r, lx, ly, lz, ry = 0, sx = 1, sy = sx, sz = sx) => { const p = hp(i, r, lx, ly, lz); put(im, idx, p.x, p.y, p.z, p.yh + ry, sx, sy, sz); };
  const dark = C(0x151a22);
  for (let i = 0; i < N; i++) {
    hput(found, i, i, HR, 0, -0.5, 0);
    hput(houses, i, i, HR, 0, 2.8, 0);
    houses.setColorAt(i, tmp.setHSL(0.1, 0.25, 0.72 + hash(i, 1) * 0.08));
    hput(bands, i * 2, i, HR, 0, 2.9, 0); hput(bands, i * 2 + 1, i, HR, 0, 5.25, 0);
    [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([x, z], k) => hput(posts, i * 4 + k, i, HR, x, 2.9, z));
    hput(roofs, i, i, HR, 0, 5.3, 0, Math.PI / 2);
    roofs.setColorAt(i, C(ROOF_C[i % ROOF_C.length]));
    hput(chim, i, i, HR, 2.4, 7.6, -1.8);
    hput(doors, i, i, HR, 0, 1.6, 4.05);
    hput(wins, i * 2, i, HR, -2.5, 3.0, 4.02); hput(wins, i * 2 + 1, i, HR, 2.5, 3.0, 4.02);
    wins.setColorAt(i * 2, dark); wins.setColorAt(i * 2 + 1, dark);
    hput(lanterns, i, i, HR, 1.4, 2.5, 4.3);
    hput(bridges, i, i, bMid, 0, 0.15, 0, 0, 1, 1, bridgeLen);
    hput(rails, i * 2, i, bMid, -1.45, 1.1, 0, 0, 1, 1, bridgeLen);
    hput(rails, i * 2 + 1, i, bMid, 1.45, 1.1, 0, 0, 1, 1, bridgeLen);
    for (let k = 0; k < 9; k++) for (const sx of [-1, 1]) hput(bposts, i * 18 + k * 2 + (sx > 0 ? 1 : 0), i, D.WORLD.bridgeIn + 1 + k * 4, sx * 1.45, 0.75, 0);
    hput(decks, i, i, HR, 0, 0.15, 5.5);
    hput(peds, i, i, HR, 3.0, 0.9, 5.6);
  }
  all.forEach((m) => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); });
  // 굴뚝 연기 (일반 모드)
  let smoke = null, sPos = null;
  if (!B) {
    sPos = new Float32Array(N * 6 * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    smoke = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdddddd, size: 1.6, transparent: true, opacity: 0.35, depthWrite: false }));
    smoke.frustumCulled = false;
    scene.add(smoke);
  }

  // 접속 중인 작업실: 창문 불빛 + 이름표 + 진열 검(가까이 가면 생성)
  const slotState = Array.from({ length: N }, () => ({ online: false, name: '', uname: '', sword: null, label: null, show: null, showKey: '' }));
  function setSlots(slots) {
    slots.forEach((s, i) => {
      const st = slotState[i], online = !!s;
      wins.setColorAt(i * 2, C(online ? 0xffc36b : 0x151a22)); wins.setColorAt(i * 2 + 1, C(online ? 0xffc36b : 0x151a22));
      const txt = online ? `Lv.${s.lv || 1} ${s.name} · +${s.sword.lv}` : '';
      if (st.label && (!online || st.name !== txt)) { scene.remove(st.label); disposeObject(st.label); st.label = null; }
      if (online && !st.label) { const p = hp(i, HR, 0, 11.2, 0); st.label = label(txt, i === me.slot ? '#ffd76a' : '#fff', 9); st.label.position.set(p.x, p.y, p.z); scene.add(st.label); }
      Object.assign(st, { online, name: txt, uname: online ? s.name : '', sword: online ? s.sword : null });
    });
    wins.instanceColor.needsUpdate = true;
  }

  // ── 나 (1인칭) ──
  const me = { x: 0, z: 0, yaw: 0, pitch: 0, hp: 100, max: 100, slot: 0, sword: null, dead: 0 };
  let vm = null, vmKey = '', swingT = 0;
  function setViewSword(s) {
    const key = s.id + ':' + s.lv;
    if (key === vmKey) return;
    vmKey = key;
    if (vm) { camera.remove(vm); disposeObject(vm); }
    vm = buildSword(s, { balance: B });
    vm.scale.setScalar(0.55);
    vm.position.set(0.42, -0.42, -0.75);
    vm.rotation.set(-1.0, 0, 0.3);
    camera.add(vm);
  }
  const vmLight = new THREE.PointLight(0xffffff, 1.2, 3);
  vmLight.position.set(0.3, 0.2, 0);
  camera.add(vmLight);

  // ── 다른 대장장이 ──
  const others = new Map();
  function addOther(p) {
    removeOther(p.id);
    const h = buildHuman(p.slot || 0, B), g = h.g;
    const lb = label(`Lv.${p.lv || 1} ${p.name} +${p.sword?.lv ?? 0}`, '#fff', 3.4); lb.position.y = 2.55; g.add(lb);
    const bar = hpBar(1.2); bar.position.y = 2.25; bar.userData.set((p.hp || 1) / (p.max || 1)); g.add(bar);
    const sw = buildSword(p.sword, { balance: B }); sw.scale.setScalar(0.55); sw.position.set(0, -0.3, -0.02); sw.rotation.x = -Math.PI / 2; h.holdR.add(sw);
    g.position.set(p.x, hAt(p.x, p.z), p.z); g.rotation.y = p.ry;
    scene.add(g);
    others.set(p.id, { g, h, sw, bar, tx: p.x, tz: p.z, ry: p.ry, swing: 0, spd: 0, ph: 0 });
  }
  function removeOther(id) { const o = others.get(id); if (o) { scene.remove(o.g); disposeObject(o.g); others.delete(id); } }

  // ── 몬스터 ──
  const mons = new Map();
  function setMons(list) {
    for (const d of list) {
      if (d.id.startsWith('p')) { const o = others.get(d.id); if (o && d.max) o.bar.userData.set(d.hp / d.max); continue; }
      let m = mons.get(d.id);
      if (!m) { m = { d: { ...d }, mesh: null, bar: null, ph: Math.random() * TAU, near: false }; mons.set(d.id, m); }
      else Object.assign(m.d, d);
      if (m.bar) { m.bar.visible = !m.d.dead && m.d.hp < m.d.max; m.bar.userData.set(m.d.hp / m.d.max); }
      if (m.mesh) m.mesh.visible = !m.d.dead && m.near;
    }
  }
  // 앞쪽에 있는 가장 가까운 대상 (몬스터 또는 다른 유저)
  function pickTarget(range) {
    const fx = -Math.sin(me.yaw), fz = -Math.cos(me.yaw);
    let best = null, bd = Infinity;
    const consider = (id, x, z, rad) => {
      const dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz);
      if (d > range + rad || d < 0.01 || (dx * fx + dz * fz) / d < 0.5) return;
      if (d < bd) { bd = d; best = { id, x, z }; }
    };
    for (const m of mons.values()) if (!m.d.dead) consider(m.d.id, m.d.x, m.d.z, D.MONSTERS[m.d.type].radius);
    for (const [id, o] of others) consider(id, o.g.position.x, o.g.position.z, 0.5);
    return best;
  }

  // ── HUD ──
  const $ = (s) => document.querySelector(s);
  let skills = [], cdUntil = [0, 0, 0, 0, 0], potions = 0;
  function buildSkillbar() {
    skills = [D.BASIC, ...D.skillsFor(me.sword)];
    const keys = ['클릭', '1', '2', '3', '4'];
    $('#skillbar').innerHTML = '';
    for (let i = 0; i < 6; i++) {
      const sk = i < 5 ? skills[i] : { name: `물약 ${potions}` }, el = document.createElement('div');
      el.className = 'sk' + (sk ? '' : ' locked') + (i === 5 ? ' pot' : '');
      el.innerHTML = `<span class="key">${i < 5 ? keys[i] : 'Q'}</span><span class="nm"></span><i class="cd"></i>`;
      el.querySelector('.nm').textContent = sk ? sk.name : '잠김';
      el.onpointerdown = (e) => { e.stopPropagation(); if (i < 5) useSkill(i); else drink(); };
      $('#skillbar').appendChild(el);
    }
    const ti = D.tierOf(me.sword.lv);
    $('#tierInfo').textContent = `${D.TIERS[ti].name} 스킬 (+${D.TIERS[ti].min}~${D.TIERS[ti].max}) · 구간을 넘으면 스킬이 강해집니다`;
  }
  function setHp(h, max) {
    me.hp = h; me.max = max;
    $('#hpFill').style.width = (100 * h) / max + '%';
    $('#hpText').textContent = `${h} / ${max}`;
  }
  function popup(x, y, z, text, cls) {
    v3.set(x, y, z).project(camera);
    if (v3.z > 1) return;
    const el = document.createElement('div');
    el.className = 'dmg ' + cls;
    el.textContent = text;
    el.style.left = (v3.x * 0.5 + 0.5) * innerWidth + 'px';
    el.style.top = (-v3.y * 0.5 + 0.5) * innerHeight + 'px';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 900);
  }
  const hurtFx = () => { $('#hurtFx').classList.add('on'); setTimeout(() => $('#hurtFx').classList.remove('on'), 180); };

  let fxAlt = false;
  function useSkill(i) {
    if (!active || me.dead > 0) return;
    const sk = skills[i], now = performance.now() / 1000;
    if (!sk || now < cdUntil[i]) return;
    let target = null;
    if (!sk.heal && !sk.aoe) {
      target = pickTarget(sk.range + 0.8);
      if (!target) { swingT = 0.25; if (i) ctx.toast('사거리 안에 대상이 없습니다', '', 'range'); return; }
    }
    cdUntil[i] = now + sk.cd;
    swingT = 0.25;
    fxs.play(sk.vfx, { x: me.x, y: groundY(me.x, me.z), z: me.z, yaw: me.yaw, tier: sk.tier || 0, grand: sk.grand, color: elCol(sk), range: sk.range, aoe: sk.aoe, alt: (fxAlt = !fxAlt) });
    ctx.net.send({ t: 'attack', s: i, target: target?.id, x: r2(me.x), y: 0, z: r2(me.z), ry: r2(me.yaw) });
    last.x = me.x; last.z = me.z; last.ry = me.yaw;
  }
  function drink() { if (active && me.dead <= 0) ctx.net.send({ t: 'potion' }); }

  // ── 입력 (공용 1인칭 조작) ──
  const CT = ctx.controls;
  let active = false, interact = null;
  const onPrimary = () => useSkill(0);
  const onKey = (code) => {
    if (code === 'Digit1') useSkill(1);
    if (code === 'Digit2') useSkill(2);
    if (code === 'Digit3') useSkill(3);
    if (code === 'Digit4') useSkill(4);
    if (code === 'KeyQ') drink();
    if (code === 'KeyE') interact?.();
  };
  const face = (yaw) => { me.yaw = CT.yaw = yaw; me.pitch = CT.pitch = 0; };

  // 걸을 수 있는 곳: 섬(물 위) / 다리 / 작업실 앞마당. 콜로세움 관중석은 출입구로만
  function walkable(x, z) {
    const r = Math.hypot(x, z), a = Math.atan2(z, x), da = angDiff(a, D.slotAngle(nearestSlot(a))), lat = Math.abs(r * Math.sin(da));
    if (r > D.WORLD.bridgeOut + 0.2) return false;
    if (r >= HR - 7.5) return lat < 3.6;
    if (r > R - 14 && lat < 1.3) return true;
    if (r > AR.inner - 0.5 && r < AR.outer + 0.6 && !nearGate(a)) return false;
    return hAt(x, z) > -0.85;
  }
  const groundY = (x, z) => (Math.hypot(x, z) > R - 14 && laneDist(x, z) < 1.6 ? Math.max(hAt(x, z), 0.32) : hAt(x, z));
  const zoneOf = (r) => D.ZONES.find((z) => r < z.r).name;

  // ── 시간 (서버 시계 기준 낮·밤, 모두 같음) ──
  const sunDir = new THREE.Vector3(), moonDir = new THREE.Vector3(), white = C(0xffffff), grassG = C(0x4a6b3a), moonC = C(0x8fa8ff);
  function applyTime(t) {
    const th = (D.dayPhase(ctx.serverNow()) - 0.25) * TAU;
    sunDir.set(Math.cos(th), Math.sin(th), 0.35).normalize();
    const k = skyAt(sunDir.y), moon = sunDir.y < -0.05;
    skyU.uSun.value.copy(sunDir); skyU.uZen.value.copy(k.z); skyU.uHor.value.copy(k.h); skyU.uGnd.value.copy(k.g); skyU.uSunCol.value.copy(k.l); skyU.uNight.value = k.night; skyU.uTime.value = t;
    seaU.uSun.value.copy(sunDir); seaU.uSunCol.value.copy(k.l); seaU.uSky.value.copy(k.h); seaU.uNight.value = k.night; seaU.uTime.value = t;
    scene.fog.color.copy(k.h);
    hemi.color.copy(k.z).lerp(white, 0.5); hemi.groundColor.copy(k.g).lerp(grassG, 0.5); hemi.intensity = k.hemi;
    sun.color.copy(moon ? moonC : k.l); sun.intensity = moon ? 0.35 : k.li;
    const dir = moon ? moonDir.copy(sunDir).negate() : sunDir;
    sun.position.set(me.x + dir.x * 150, Math.max(15, dir.y * 150), me.z + dir.z * 150);
    sun.target.position.set(me.x, 0, me.z);
    clouds.material.color.copy(k.l).lerp(white, 0.5).multiplyScalar(0.25 + (1 - k.night) * 0.55);
    clouds.material.emissive.copy(k.h).multiplyScalar(0.25 + (1 - k.night) * 0.45);
    scene.environmentIntensity = 0.08 + (1 - k.night) * 0.37; // 밤에는 반사광도 어둡게
    gateLights.forEach((L, i) => (L.intensity = (6 + Math.sin(t * 9 + i) * 1.2) * (0.3 + k.night * 0.7)));
  }

  // ── 분위기: 밤엔 반딧불, 낮엔 흩날리는 꽃잎 ──
  const MN = B ? 0 : 130, seeds = Array.from({ length: MN }, () => ({ a: rnd() * TAU, d: 3 + rnd() * 26, y: rnd(), s: rnd() * 6.28, v: 0.3 + rnd() * 0.7 }));
  const mkPts = (col, size, add) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(MN * 3), 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial({ map: blobTex, color: col, size, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
    m.frustumCulled = false; scene.add(m); return m;
  };
  const fire = MN ? mkPts(0xd4ff6a, 0.5, true) : null, petal = MN ? mkPts(0xffd0dc, 0.2, false) : null;
  function mood(t) {
    if (!MN) return;
    const night = skyU.uNight.value, gy = camera.position.y - 1.7;
    fire.visible = night > 0.08; petal.visible = night < 0.9;
    fire.material.opacity = Math.min(1, night * 1.2); petal.material.opacity = (1 - night) * 0.85;
    const fp = fire.geometry.attributes.position, pp = petal.geometry.attributes.position;
    for (let i = 0; i < MN; i++) {
      const o = seeds[i], a = o.a + Math.sin(t * 0.15 * o.v + o.s) * 0.5, x = me.x + Math.cos(a) * o.d, z = me.z + Math.sin(a) * o.d;
      if (fire.visible) fp.setXYZ(i, x + Math.sin(t * o.v + o.s) * 0.6, gy + 0.4 + o.y * 3 + Math.sin(t * 1.3 * o.v + o.s) * 0.4, z + Math.cos(t * o.v * 0.8 + o.s) * 0.6);
      if (petal.visible) pp.setXYZ(i, x + Math.sin(t * 0.7 + o.s) * 1.2, gy + 7 - ((t * 0.5 * o.v + o.s * 3) % 7), z + Math.cos(t * 0.6 + o.s) * 1.2);
    }
    fp.needsUpdate = pp.needsUpdate = true;
  }

  const fxs = createFx(scene, blobTex);
  const elCol = (sk) => D.ELEMENTS[sk?.el || 'none']?.color ?? 0xcfd6e6;

  // ── 메인 업데이트 ──
  let sendT = 0, monT = 0, zone = '', lastHint;
  const last = { x: 0, z: 0, ry: 0 };
  function update(dt, t) {
    if (!active) return false;
    if (me.dead > 0) me.dead -= dt;
    me.yaw = CT.yaw; me.pitch = CT.pitch;
    const mv = me.dead > 0 ? null : CT.moveVec(6, dt);
    if (mv) {
      if (walkable(me.x + mv.dx, me.z + mv.dz)) { me.x += mv.dx; me.z += mv.dz; }
      else if (walkable(me.x + mv.dx, me.z)) me.x += mv.dx;
      else if (walkable(me.x, me.z + mv.dz)) me.z += mv.dz;
    }
    const bob = mv ? Math.sin(t * 10) * 0.04 : 0, r = Math.hypot(me.x, me.z);
    camera.position.set(me.x, groundY(me.x, me.z) + 1.7 + bob, me.z);
    camera.rotation.set(me.pitch, me.yaw, 0);
    sky.position.copy(camera.position);
    mood(t); fxs.update(dt);
    if (vm) {
      swingT = Math.max(0, swingT - dt);
      const k = swingT > 0 ? Math.sin((1 - swingT / 0.25) * Math.PI) : 0;
      vm.rotation.set(-1.0 - k * 1.3, k * 0.4, 0.3 - k * 0.7);
      vm.position.y = -0.42 + bob * 0.5;
      if (vm.userData.animated) vm.userData.update(t);
    }
    applyTime(t);
    windU.value = t;
    cloudG.rotation.y = t * 0.002;
    flames.forEach((f, i) => f.scale.set(1, 0.8 + Math.sin(t * 15 + i * 2) * 0.15 + Math.sin(t * 6 + i) * 0.1, 1));
    rune.material.color.setHSL(0.75, 0.8, 0.5 + Math.sin(t * 2) * 0.12);
    if (smoke) {
      for (let i = 0; i < N; i++) {
        const p = hp(i, HR, 2.4, 9, -1.8);
        for (let k = 0; k < 6; k++) { const ph = (t * 0.12 + k / 6 + hash(i, k)) % 1, j = (i * 6 + k) * 3; sPos[j] = p.x + Math.sin(t * 0.5 + k) * ph * 1.5; sPos[j + 1] = p.y + ph * 9; sPos[j + 2] = p.z + ph * 2; }
      }
      smoke.geometry.attributes.position.needsUpdate = true;
    }

    // 문 상호작용
    interact = null;
    let hint = '';
    if (r > D.WORLD.bridgeOut - 2.5) {
      const a = Math.atan2(me.z, me.x), i = nearestSlot(a);
      if (Math.abs(r * Math.sin(angDiff(a, D.slotAngle(i)))) < 1.6) {
        if (i === me.slot) { hint = '[E] 작업실로 들어가기'; interact = ctx.goWorkshop; }
        else hint = slotState[i].online ? `${slotState[i].uname}의 작업실` : '빈 작업실';
      }
    }
    if (hint !== lastHint) { lastHint = hint; ctx.hint(hint || null); }
    const z = zoneOf(r);
    if (z !== zone) { if (zone) ctx.toast(z); zone = z; }

    // 몬스터: 가까운 것만 생성·표시·애니메이션
    for (const m of mons.values()) {
      const d = Math.hypot(m.d.x - me.x, m.d.z - me.z);
      m.near = d < VIEW;
      if (m.near && !m.mesh && !m.d.dead) {
        m.mesh = monMesh(m.d.type);
        m.baseY = hAt(m.d.x, m.d.z) + (m.d.type === 'boss' ? 0.5 : 0);
        m.mesh.position.set(m.d.x, m.baseY, m.d.z);
        m.mesh.traverse((c) => { c.castShadow = !B; });
        m.bar = hpBar();
        m.bar.position.y = { skel: 2.3, wolf: 1.7, golem: 4.0, boss: 6.6 }[m.d.type];
        m.bar.visible = m.d.hp < m.d.max;
        m.bar.userData.set(m.d.hp / m.d.max);
        m.mesh.add(m.bar);
        scene.add(m.mesh);
      }
      if (!m.mesh) continue;
      m.mesh.visible = m.near && !m.d.dead;
      if (!m.mesh.visible) continue;
      m.mesh.position.y = m.baseY + Math.abs(Math.sin(t * 2 + m.ph)) * 0.03;
      if (d < 20) m.mesh.rotation.y = Math.atan2(-(me.x - m.d.x), -(me.z - m.d.z));
    }

    // 진열 검: 가까운 접속 작업실만 생성 (밸런스 모드는 멀어지면 해제)
    for (let i = 0; i < N; i++) {
      const st = slotState[i], p = hp(i, HR, 3.0, 2.2, 5.6), d = Math.hypot(p.x - me.x, p.z - me.z);
      const key = st.sword ? st.sword.id + ':' + st.sword.lv : '';
      if (st.show && (key !== st.showKey || (B && d > 70))) { scene.remove(st.show); disposeObject(st.show); st.show = null; }
      if (!st.show && key && d < (B ? 45 : 80)) {
        st.show = buildSword(st.sword, { balance: B });
        st.show.scale.setScalar(1.6);
        st.show.position.set(p.x, p.y, p.z);
        st.showKey = key;
        scene.add(st.show);
      }
      if (st.show && d < VIEW) { st.show.rotation.y = t * 0.8; if (st.show.userData.animated) st.show.userData.update(t); }
    }

    // 다른 유저 보간
    for (const o of others.values()) {
      const k = Math.min(1, dt * 8);
      o.g.position.x += (o.tx - o.g.position.x) * k;
      o.g.position.z += (o.tz - o.g.position.z) * k;
      o.g.position.y = groundY(o.g.position.x, o.g.position.z);
      o.g.rotation.y += angDiff(o.ry, o.g.rotation.y) * k;
      const mvd = Math.hypot(o.tx - o.g.position.x, o.tz - o.g.position.z) / Math.max(dt, 0.001);
      o.spd += (Math.min(6, mvd) - o.spd) * Math.min(1, dt * 6); o.ph += o.spd * dt * 1.7;
      o.swing = Math.max(0, o.swing - dt);
      animateHuman(o.h, t, o.spd, o.swing > 0 ? 1 - o.swing / 0.3 : 0, o.ph);
    }

    // 위치 전송: 섬에 3명 이상이면 초당 4회, 2명이면 2회, 혼자면 안 보냄
    const total = others.size + 1, rate = total >= 3 ? 4 : total === 2 ? 2 : 0;
    sendT += dt;
    if (rate && sendT >= 1 / rate) {
      sendT = 0;
      if (Math.abs(me.x - last.x) + Math.abs(me.z - last.z) > 0.05 || Math.abs(me.yaw - last.ry) > 0.05) sendPos();
    }
    monT += dt;
    if (monT > 10) { monT = 0; ctx.net.send({ t: 'mons' }); }

    const now = performance.now() / 1000;
    document.querySelectorAll('#skillbar .sk').forEach((el, i) => {
      if (i > 4) return;
      const sk = skills[i], left = sk ? Math.max(0, cdUntil[i] - now) : 0;
      el.querySelector('.cd').style.height = sk && left > 0 ? (100 * left) / sk.cd + '%' : '0';
    });
    return true;
  }
  function sendPos() {
    ctx.net.send({ t: 'move', x: r2(me.x), y: 0, z: r2(me.z), ry: r2(me.yaw) });
    last.x = me.x; last.z = me.z; last.ry = me.yaw;
  }

  // ── 서버 메시지 ──
  function onMsg(m) {
    switch (m.t) {
      case 'island':
        Object.assign(me, { x: m.you.x, z: m.you.z });
        face(m.you.ry);
        for (const id of [...others.keys()]) removeOther(id);
        m.peers.forEach(addOther);
        setMons(m.monsters);
        setHp(m.hp, m.maxHp);
        break;
      case 'join': addOther(m.p); sendPos(); break;
      case 'leave': removeOther(m.id); break;
      case 'pos': { const o = others.get(m.id); if (o) { o.tx = m.x; o.tz = m.z; o.ry = m.ry; } break; }
      case 'fx': { const o = others.get(m.id); if (o) { o.swing = 0.3; fxs.play(m.vfx, { x: o.g.position.x, y: o.g.position.y, z: o.g.position.z, yaw: o.g.rotation.y, tier: m.tier, grand: m.grand, color: D.ELEMENTS[m.el]?.color }); } break; }
      case 'mons': case 'mon': setMons(m.list); break;
      case 'hit':
        for (const r of m.targets) {
          if (r.drop) { ctx.toast(`${r.drop} 획득!`, 'great'); continue; }
          let x, z;
          if (r.id.startsWith('p')) { const o = others.get(r.id); if (!o) continue; x = o.g.position.x; z = o.g.position.z; if (r.max) o.bar.userData.set(r.hp / r.max); }
          else { const mo = mons.get(r.id); if (!mo) continue; Object.assign(mo.d, { hp: r.hp, dead: r.dead }); setMons([mo.d]); x = mo.d.x; z = mo.d.z; }
          fxs.hit(x, 1.3, z, r.crit);
          popup(x, 2, z, (r.crit ? '치명! ' : '') + r.dmg.toLocaleString('ko-KR'), r.crit ? 'crit' : '');
          if (r.dead) popup(x, 2.6, z, r.pts ? `처치! +${r.pts}점` : '처치', 'kill');
        }
        if (m.taken) { popup(me.x - Math.sin(me.yaw) * 2, 1.2, me.z - Math.cos(me.yaw) * 2, '-' + m.taken, 'hurt'); hurtFx(); }
        if (m.heal) ctx.toast('체력을 회복했습니다');
        if (m.gold) ctx.toast(`+${m.gold.toLocaleString('ko-KR')}G`, '', 'gold');
        setHp(m.hp, m.max);
        break;
      case 'hurt':
        setHp(m.hp, m.max);
        hurtFx();
        ctx.toast(`⚔ ${m.by}의 공격! -${m.dmg}`, 'bad', 'hurt');
        break;
      case 'dead':
        Object.assign(me, { x: m.you.x, z: m.you.z, dead: 1.5 });
        face(m.you.ry);
        ctx.toast(m.by ? `${m.by}에게 쓰러졌습니다… ${m.lost.toLocaleString('ko-KR')}G를 빼앗겼습니다` : `쓰러졌습니다… ${m.lost.toLocaleString('ko-KR')}G를 잃었습니다`, 'bad');
        break;
      case 'correct': me.x = m.x; me.z = m.z; break;
    }
  }

  function setMe(state) {
    me.slot = state.slot;
    const eq = state.eq, changed = !me.sword || me.sword.id !== eq.id || me.sword.lv !== eq.lv || potions !== state.potions;
    me.sword = eq;
    potions = state.potions;
    if (changed) { setViewSword(eq); if (active) buildSkillbar(); }
    setHp(state.hp, state.maxHp);
  }
  function resize() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

  return {
    scene, camera, update, onMsg, setMe, setSlots, resize, onPrimary, onKey,
    enter() {
      active = true;
      const sp = D.spawnPoint(me.slot);
      Object.assign(me, { x: sp.x, z: sp.z });
      face(sp.ry);
      zone = '';
      lastHint = undefined;
      buildSkillbar();
      resize();
    },
    leave() {
      active = false;
      for (const id of [...others.keys()]) removeOther(id);
    },
    dispose() {
      disposeObject(scene);
      Object.values(MAT).forEach((m) => m.dispose());
      for (const k in MAT) delete MAT[k];
    },
    debugMe: me,
    debug: { addOther, fxs, others, me },
  };
}
