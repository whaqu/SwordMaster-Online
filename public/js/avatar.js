// 다른 대장장이: 사람 모양 아바타 (머리·머리카락·몸통·팔·다리·망토) + 걷기/휘두르기 애니메이션
import * as THREE from 'three';

const G = {
  head: new THREE.SphereGeometry(0.2, 18, 14), hair: new THREE.SphereGeometry(0.215, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
  neck: new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), torso: new THREE.CylinderGeometry(0.27, 0.22, 0.62, 10), belt: new THREE.CylinderGeometry(0.235, 0.235, 0.07, 10),
  skirt: new THREE.CylinderGeometry(0.23, 0.31, 0.34, 10, 1, true), shoulder: new THREE.SphereGeometry(0.11, 10, 8),
  upper: new THREE.CylinderGeometry(0.075, 0.065, 0.32, 8), fore: new THREE.CylinderGeometry(0.065, 0.055, 0.3, 8), hand: new THREE.SphereGeometry(0.06, 8, 6),
  thigh: new THREE.CylinderGeometry(0.11, 0.09, 0.46, 8), shin: new THREE.CylinderGeometry(0.085, 0.07, 0.44, 8), boot: new THREE.BoxGeometry(0.15, 0.12, 0.28),
  cape: new THREE.PlaneGeometry(0.5, 0.95, 1, 4), eye: new THREE.BoxGeometry(0.045, 0.05, 0.02),
};

export function buildHuman(slot, balance) {
  const hue = (slot * 0.137) % 1, cloth = new THREE.Color().setHSL(hue, 0.5, 0.42), dark = cloth.clone().multiplyScalar(0.55);
  const skin = new THREE.Color().setHSL(0.07, 0.45, 0.62 - (slot % 3) * 0.08), hairC = new THREE.Color().setHSL((slot * 0.31) % 0.12, 0.5, 0.16 + (slot % 4) * 0.05);
  const m = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, ...o });
  const cl = m(cloth), dk = m(dark), sk = m(skin), hr = m(hairC), leather = m(0x4a3524), steel = m(0x9aa0aa, { metalness: 0.7, roughness: 0.4 });
  const g = new THREE.Group(), add = (geo, mat, p, parent = g) => { const o = new THREE.Mesh(geo, mat); o.position.set(...p); o.castShadow = !balance; parent.add(o); return o; };

  const body = new THREE.Group(); g.add(body);
  add(G.torso, cl, [0, 1.3, 0], body).scale.z = 0.62;
  add(G.belt, leather, [0, 0.98, 0], body).scale.z = 0.7;
  const sk2 = add(G.skirt, dk, [0, 0.82, 0], body); sk2.scale.z = 0.7; sk2.material.side = THREE.DoubleSide;
  add(G.neck, sk, [0, 1.65, 0], body);
  const head = new THREE.Group(); head.position.y = 1.8; body.add(head);
  add(G.head, sk, [0, 0, 0], head).scale.set(0.95, 1.08, 1);
  add(G.hair, hr, [0, 0.015, 0.015], head).rotation.x = -0.15;
  add(G.eye, m(0x15110e), [-0.075, 0.02, -0.19], head); add(G.eye, m(0x15110e), [0.075, 0.02, -0.19], head);
  const cape = add(G.cape, dk, [0, 1.2, 0.18], body); cape.rotation.x = 0.12; cape.material = m(dark, { side: THREE.DoubleSide });
  add(G.shoulder, steel, [-0.3, 1.54, 0], body); add(G.shoulder, steel, [0.3, 1.54, 0], body);

  const limb = (x, y, upG, foreG, handed) => {
    const piv = new THREE.Group(); piv.position.set(x, y, 0); g.add(piv);
    add(upG, handed === 'leg' ? dk : cl, [0, -upG.parameters.height / 2, 0], piv);
    const knee = new THREE.Group(); knee.position.y = -upG.parameters.height; piv.add(knee);
    add(foreG, handed === 'leg' ? dk : sk, [0, -foreG.parameters.height / 2, 0], knee);
    return { piv, knee };
  };
  const armL = limb(-0.33, 1.52, G.upper, G.fore, 'arm'), armR = limb(0.33, 1.52, G.upper, G.fore, 'arm');
  add(G.hand, sk, [0, -0.32, 0], armL.knee); add(G.hand, sk, [0, -0.3, 0], armR.knee);
  const legL = limb(-0.12, 0.96, G.thigh, G.shin, 'leg'), legR = limb(0.12, 0.96, G.thigh, G.shin, 'leg');
  add(G.boot, leather, [0, -0.46, -0.05], legL.knee); add(G.boot, leather, [0, -0.46, -0.05], legR.knee);
  return { g, body, head, armL, armR, legL, legR, holdR: armR.knee };
}

// 걷기·휘두르기·호흡 애니메이션 (spd: 이동 속도, swing: 0~1 휘두르는 진행도)
export function animateHuman(h, t, spd, swing, phase) {
  const w = Math.min(1, spd / 4), s = Math.sin(phase) * 0.75 * w;
  h.legL.piv.rotation.x = s; h.legR.piv.rotation.x = -s;
  h.legL.knee.rotation.x = Math.max(0, -Math.sin(phase)) * 0.8 * w; h.legR.knee.rotation.x = Math.max(0, Math.sin(phase)) * 0.8 * w;
  h.armL.piv.rotation.x = -s * 0.8; h.armL.knee.rotation.x = -0.25;
  const sw = swing > 0 ? Math.sin(swing * Math.PI) : 0;
  h.armR.piv.rotation.x = -1.05 + s * 0.25 - sw * 1.35; h.armR.piv.rotation.z = -0.12 - sw * 0.2; h.armR.knee.rotation.x = -0.5 - sw * 0.3;
  h.body.position.y = Math.abs(Math.sin(phase)) * 0.04 * w + Math.sin(t * 1.8) * 0.006;
  h.body.rotation.y = -sw * 0.5; h.head.rotation.y = sw * 0.3;
}
