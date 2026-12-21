// 섬 전투 이펙트: 검기 초승달 · 찌르기 · 광선 · 회전 · 대지 · 회복 · 폭발 + 스파크
import * as THREE from 'three';

const ADD = THREE.AdditiveBlending, TAU = Math.PI * 2;
const DEF = { swing: { r: 2.6 }, slash: { r: 3 }, crescent: { r: 4 }, thrust: { r: 5 }, wave: { r: 12 }, beam: { r: 14 }, spin: { a: 4.5 }, quake: { a: 6 }, heal: { a: 2 }, burst: { a: 5 } };

export function createFx(scene, blobTex) {
  const live = [], cres = new Map();
  const bm = (color, op = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false });
  const track = (o, life, fn) => { scene.add(o); live.push({ o, life, t: 0, fn }); };
  const crescent = (span, d) => {
    const key = span + ':' + d; if (cres.has(key)) return cres.get(key);
    const R = 1, hx = Math.sin(span / 2), hy = Math.cos(span / 2), r2 = Math.hypot(hx, hy + d), a0 = Math.atan2(hy + d, hx), a1 = Math.atan2(hy + d, -hx);
    const s = new THREE.Shape(); s.absarc(0, 0, R, Math.PI / 2 - span / 2, Math.PI / 2 + span / 2, false); s.absarc(0, -d, r2, a1, a0, true);
    const g = new THREE.ShapeGeometry(s, 28); cres.set(key, g); return g;
  };
  // 스파크(점 입자)
  function sparks(x, y, z, n, color, { speed = 4, up = 1, grav = 6, life = 0.6, size = 0.28, dirX = 0, dirZ = 0, spread = 1 } = {}) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      const a = Math.random() * TAU, sp = speed * (0.3 + Math.random() * 0.7) * spread;
      vel[i * 3] = Math.cos(a) * sp + dirX * speed; vel[i * 3 + 1] = (Math.random() * up + 0.2) * speed * 0.6; vel[i * 3 + 2] = Math.sin(a) * sp + dirZ * speed;
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ map: blobTex, color, size, transparent: true, depthWrite: false, blending: ADD, fog: false }));
    p.frustumCulled = false;
    track(p, life, (k, dt) => { for (let i = 0; i < n; i++) { vel[i * 3 + 1] -= grav * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; } geo.attributes.position.needsUpdate = true; p.material.opacity = 1 - k * k; });
  }
  const ring = (g, r0, r1, color, life, y = 0, thick = 0.18, op = 0.9, flat = true) => {
    const m = new THREE.Mesh(new THREE.RingGeometry(1 - thick, 1, 56), bm(color, op)); if (flat) m.rotation.x = -Math.PI / 2; m.position.y = y; g.add(m);
    return (k) => { const s = r0 + (r1 - r0) * (1 - (1 - k) * (1 - k)); m.scale.setScalar(s); m.material.opacity = op * (1 - k); };
  };
  const core = new THREE.Color(0xffffff);

  function play(vfx, o) {
    const { x, y, z, yaw, tier = 0, grand = false } = o, col = new THREE.Color(o.color ?? 0xcfd6e6), big = 1 + tier * 0.3 + (grand ? 0.5 : 0), hot = col.clone().lerp(core, 0.25);
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = yaw;
    const fw = { x: -Math.sin(yaw), z: -Math.cos(yaw) }, fns = [];
    const D = DEF[vfx] || {}, range = o.range ?? D.r ?? 3, aoe = o.aoe ?? D.a ?? 4;

    if (vfx === 'swing' || vfx === 'slash' || vfx === 'crescent' || vfx === 'wave') {
      const proj = vfx === 'wave' || vfx === 'crescent', span = vfx === 'swing' ? 1.6 : 2.0 + tier * 0.15, R = (vfx === 'swing' ? 1.2 : 1.6) * big * (vfx === 'wave' ? 1.3 : 1);
      const grp = new THREE.Group(); grp.position.set(0, 1.35, -1.2); g.add(grp);
      const tilt = vfx === 'slash' && o.alt ? 0.7 : -0.7;
      const a = new THREE.Mesh(crescent(span, 0.22), bm(hot, 1)), b = new THREE.Mesh(crescent(span, 0.45), bm(col, 0.8)); b.scale.setScalar(1.12);
      grp.add(a, b); grp.scale.setScalar(R); grp.rotation.z = tilt + 0.3;
      if (grand) { const c = new THREE.Mesh(crescent(span + 0.5, 0.9), bm(0xffd070, 0.5)); c.scale.setScalar(1.3); grp.add(c); }
      const travel = proj ? Math.min(range, 14) : 0.8;
      fns.push((k) => { grp.position.z = -1.2 - travel * k; grp.rotation.z = tilt + 0.3 - 1.1 * Math.min(1, k * 3) * Math.sign(tilt); grp.scale.set(R * (0.7 + k * 0.5), R * (0.8 + k * 0.3), R); a.material.opacity = 0.95 * (1 - k * k); b.material.opacity = 0.55 * (1 - k); });
      sparks(x + fw.x * 2, y + 1.3, z + fw.z * 2, 10 + tier * 5, col, { speed: 3, life: 0.5, size: 0.2, dirX: fw.x * 0.8, dirZ: fw.z * 0.8 });
      track(g, proj ? 0.55 : 0.32, (k, dt) => fns.forEach((f) => f(k)));
    } else if (vfx === 'thrust') {
      const L = Math.min(range, 7), cone = new THREE.Mesh(new THREE.ConeGeometry(0.28 * big, L, 12, 1, true), bm(hot, 0.9)), outer = new THREE.Mesh(new THREE.ConeGeometry(0.55 * big, L * 0.9, 12, 1, true), bm(col, 0.45));
      for (const c of [cone, outer]) { c.rotation.x = -Math.PI / 2; c.position.set(0, 1.3, -L / 2 - 0.6); g.add(c); }
      const tip = ring(g, 0.2, 1.6 * big, hot, 0.4, 1.3, 0.25, 0.9, false); g.children[g.children.length - 1].position.z = -L - 0.4;
      track(g, 0.4, (k) => { cone.scale.set(1 - k * 0.6, 1 + k * 0.1, 1 - k * 0.6); outer.scale.set(1 - k * 0.4, 1, 1 - k * 0.4); cone.material.opacity = 0.9 * (1 - k); outer.material.opacity = 0.45 * (1 - k); tip(k); });
      sparks(x + fw.x * L, y + 1.3, z + fw.z * L, 14 + tier * 6, col, { speed: 4, life: 0.5, dirX: fw.x, dirZ: fw.z });
    } else if (vfx === 'beam') {
      const L = Math.min(range, 18), a = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * big, 0.12 * big, L, 10, 1, true), bm(0xffffff, 1)), b = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * big, 0.3 * big, L, 12, 1, true), bm(col, 0.5));
      for (const c of [a, b]) { c.rotation.x = Math.PI / 2; c.position.set(0, 1.3, -L / 2 - 0.5); g.add(c); }
      const flash = new THREE.Mesh(new THREE.SphereGeometry(0.5 * big, 14, 10), bm(hot, 0.9)); flash.position.set(0, 1.3, -0.8); g.add(flash);
      track(g, 0.5, (k) => { const w = 1 - k * k; a.scale.set(w, 1, w); b.scale.set(1 + k * 1.2, 1, 1 + k * 1.2); a.material.opacity = 1 - k; b.material.opacity = 0.5 * (1 - k); flash.scale.setScalar(1 + k * 2); flash.material.opacity = 0.9 * (1 - k); });
      sparks(x + fw.x * L, y + 1.3, z + fw.z * L, 24, col, { speed: 5, life: 0.7, dirX: fw.x * 0.3, dirZ: fw.z * 0.3 });
    } else if (vfx === 'spin') {
      const arcs = [0, 1, 2].map((i) => { const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40, 1, 0, 2.2), bm(i ? col : hot, 0.85)); m.rotation.x = -Math.PI / 2; m.position.y = 0.9 + i * 0.35; g.add(m); return m; });
      const base = ring(g, 0.3, aoe, col, 0.6, 0.08, 0.1, 0.7);
      track(g, 0.6, (k) => { arcs.forEach((m, i) => { m.rotation.z = -k * TAU * (2 + i * 0.5) + i * 2; m.scale.setScalar(aoe * (0.25 + 0.75 * Math.min(1, k * 2.5))); m.material.opacity = 0.85 * (1 - k * k); }); base(k); });
      sparks(x, y + 1, z, 22 + tier * 6, col, { speed: aoe * 1.6, life: 0.6, grav: 2, up: 0.3 });
    } else if (vfx === 'quake') {
      const r1 = ring(g, 0.5, aoe * big * 0.9, hot, 0.7, 0.1, 0.22, 0.95), r2 = ring(g, 0.3, aoe, col, 0.9, 0.09, 0.5, 0.5);
      const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), bm(col, 0.3)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.07; g.add(disc);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.6, 2.4, 12, 1, true), bm(hot, 0.5)); pillar.position.set(0, 1.2, -2.6); g.add(pillar);
      track(g, 0.9, (k) => { r1(k); r2(k); disc.scale.setScalar(aoe * 0.9 * (1 - (1 - k) * (1 - k))); disc.material.opacity = 0.3 * (1 - k); pillar.scale.set(1 + k, 1 + k, 1 + k); pillar.material.opacity = 0.5 * (1 - k); });
      sparks(x, y + 0.3, z, 40 + tier * 10, col, { speed: aoe * 1.2, life: 0.9, grav: 12, up: 2.2, size: 0.34 });
    } else if (vfx === 'heal') {
      const r = ring(g, 1.6, 0.4, 0x7dffa0, 0.9, 0.1, 0.18, 0.9), col2 = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 3, 16, 1, true), bm(0x7dffa0, 0.35)); col2.position.y = 1.5; g.add(col2);
      track(g, 0.9, (k) => { r(k); col2.scale.set(1 - k * 0.4, 1, 1 - k * 0.4); col2.material.opacity = 0.35 * (1 - k); });
      sparks(x, y + 0.2, z, 26, 0x9dffb4, { speed: 1.8, life: 1.1, grav: -2.5, up: 0.6, size: 0.24, spread: 0.5 });
    } else if (vfx === 'burst') {
      const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), bm(hot, 0.8)); orb.position.y = 1.2; g.add(orb);
      const r1 = ring(g, 0.4, aoe, col, 0.6, 0.12, 0.2, 0.9), r2 = ring(g, 0.4, aoe * 0.8, 0xffd070, 0.7, 1.2, 0.12, 0.8, false);
      track(g, 0.7, (k) => { orb.scale.setScalar(0.5 + k * aoe * 0.5); orb.material.opacity = 0.8 * (1 - k); r1(k); r2(k); });
      sparks(x, y + 1.2, z, 50, col, { speed: aoe * 1.4, life: 0.9, grav: 3, size: 0.3 });
    } else { scene.remove(g); }
  }
  // 타격: 불꽃 + 충격 링
  function hit(x, y, z, crit, color = 0xffe9b0) {
    sparks(x, y, z, crit ? 26 : 12, crit ? 0xffd040 : color, { speed: crit ? 6 : 4, life: 0.45, grav: 8, size: crit ? 0.34 : 0.22 });
    const g = new THREE.Group(); g.position.set(x, y, z);
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), bm(crit ? 0xffd040 : 0xffffff, 0.8)); g.add(m);
    track(g, 0.2, (k) => { m.scale.setScalar((crit ? 0.9 : 0.55) * (0.4 + k)); m.material.opacity = 0.8 * (1 - k); });
  }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const e = live[i]; e.t += dt; const k = Math.min(1, e.t / e.life);
      e.fn(k, dt);
      if (k >= 1) { scene.remove(e.o); e.o.traverse((c) => { c.geometry?.dispose?.(); if (c.geometry && !cres.size) {} c.material?.dispose?.(); }); live.splice(i, 1); }
    }
  }
  return { play, hit, update };
}
