// 1인칭 조작 (작업실·섬 공용). 입력에 따라 자동 전환:
//  터치가 들어오면 → 모바일 UI(조이스틱 · E 버튼) 표시
//  키보드/마우스가 들어오면 → 모바일 UI 숨기고 PC 조작
// PC: 화면 클릭 → 마우스 잠금, WASD 이동, Shift 달리기, 클릭 = 주 행동(망치/공격), E·1·2·3·Q = 키 행동
// 터치: 왼쪽 드래그 = 이동, 오른쪽 드래그 = 시점, 오른쪽 짧게 탭 = 주 행동, [E] 버튼 = 상호작용
export function createControls(el, settings, blocked) {
  const $ = (s) => document.querySelector(s);
  const c = {
    yaw: 0, pitch: 0, keys: new Set(), joy: { x: 0, y: 0 }, locked: false,
    mode: matchMedia('(pointer: coarse)').matches ? 'touch' : 'kbm', onPrimary: null, onKey: null, onMode: null,
    get isTouch() { return c.mode === 'touch'; },
  };
  let ls = [], active = false;
  const on = (t, ev, fn, o) => { t.addEventListener(ev, fn, o); ls.push([t, ev, fn, o]); };
  const look = (dx, dy, k) => {
    c.yaw -= dx * k * settings.sens;
    c.pitch = Math.max(-1.35, Math.min(1.35, c.pitch - dy * k * settings.sens));
  };

  // 조작 안내는 처음 한 번만 (이후엔 설정 > 조작법)
  const seen = () => localStorage.getItem('smo_help') === '1';
  const markSeen = () => { localStorage.setItem('smo_help', '1'); lockHint(); };
  function lockHint() {
    $('#lockHint').textContent = c.isTouch
      ? '왼쪽 드래그 이동 · 오른쪽 드래그 시점 · 짧게 탭 망치질/공격 · E 버튼 상호작용'
      : '화면을 클릭하면 시작 · WASD 이동 · 마우스 시점 · 클릭 망치질/공격 · E 상호작용';
    $('#lockHint').classList.toggle('hidden', seen() || !active || c.locked);
  }
  function setMode(m) {
    if (c.mode === m) return;
    c.mode = m;
    if (m === 'touch' && document.pointerLockElement) document.exitPointerLock();
    if (m === 'kbm') { c.joy.x = c.joy.y = 0; $('#joy').style.display = 'none'; }
    $('#touch').classList.toggle('hidden', !active || m !== 'touch');
    document.body.classList.toggle('touch', m === 'touch');
    lockHint();
    c.onMode?.(m);
  }

  c.enable = () => {
    if (active) return;
    active = true;
    on(document, 'pointerlockchange', () => { c.locked = document.pointerLockElement === el; if (c.locked) markSeen(); lockHint(); });
    // 마우스 (터치 뒤에 따라오는 가짜 마우스 이벤트는 pointerType으로 걸러냄)
    on(el, 'pointerdown', (e) => {
      if (e.pointerType !== 'mouse' || blocked()) return;
      setMode('kbm');
      if (!c.locked) el.requestPointerLock?.();
      else if (e.button === 0) c.onPrimary?.();
    });
    on(document, 'mousemove', (e) => { if (c.locked && !blocked()) look(e.movementX, e.movementY, 0.0022); });
    on(window, 'keydown', (e) => {
      if (e.target.tagName === 'INPUT' || blocked()) return;
      setMode('kbm');
      c.keys.add(e.code);
      if (!e.repeat) c.onKey?.(e.code);
    });
    on(window, 'keyup', (e) => c.keys.delete(e.code));
    on(window, 'blur', () => c.keys.clear());
    // 터치
    let joyId = null, lookId = null, jx = 0, jy = 0, lx = 0, ly = 0, t0 = 0, moved = 0;
    on(el, 'touchstart', (e) => {
      setMode('touch');
      for (const t of e.changedTouches) {
        if (t.clientX < innerWidth * 0.4 && joyId === null) {
          joyId = t.identifier; jx = t.clientX; jy = t.clientY;
          $('#joy').style.cssText = `display:block;left:${jx - 50}px;top:${jy - 50}px`;
        } else if (lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; t0 = performance.now(); moved = 0; }
      }
      if (!seen()) setTimeout(markSeen, 4000);
      e.preventDefault();
    }, { passive: false });
    on(el, 'touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) {
          c.joy.x = Math.max(-1, Math.min(1, (t.clientX - jx) / 50));
          c.joy.y = Math.max(-1, Math.min(1, (t.clientY - jy) / 50));
          $('#joyKnob').style.transform = `translate(${c.joy.x * 30}px,${c.joy.y * 30}px)`;
        }
        if (t.identifier === lookId && !blocked()) {
          moved += Math.abs(t.clientX - lx) + Math.abs(t.clientY - ly);
          look(t.clientX - lx, t.clientY - ly, 0.005);
          lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === joyId) { joyId = null; c.joy.x = c.joy.y = 0; $('#joy').style.display = 'none'; $('#joyKnob').style.transform = ''; }
        if (t.identifier === lookId) {
          lookId = null;
          if (moved < 10 && performance.now() - t0 < 300 && !blocked()) c.onPrimary?.(); // 짧은 탭 = 주 행동
        }
      }
    };
    on(el, 'touchend', end);
    on(el, 'touchcancel', end);
    on($('#btnE'), 'pointerdown', (e) => { e.stopPropagation(); if (!blocked()) c.onKey?.('KeyE'); });
    $('#touch').classList.toggle('hidden', !c.isTouch);
    document.body.classList.toggle('touch', c.isTouch);
    lockHint();
  };

  c.disable = () => {
    active = false;
    ls.forEach(([t, ev, fn, o]) => t.removeEventListener(ev, fn, o));
    ls = [];
    c.keys.clear();
    c.joy.x = c.joy.y = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    $('#touch').classList.add('hidden');
    lockHint();
  };

  // 이동량(월드 좌표). 앞(-Z)이 yaw 기준
  c.moveVec = (speed, dt) => {
    const k = c.keys;
    let mx = c.joy.x, mz = c.joy.y;
    if (k.has('KeyW') || k.has('ArrowUp')) mz -= 1;
    if (k.has('KeyS') || k.has('ArrowDown')) mz += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
    const len = Math.hypot(mx, mz);
    if (len < 0.05 || blocked()) return null;
    const sp = (k.has('ShiftLeft') || k.has('ShiftRight') ? speed * 1.5 : speed) * dt / Math.max(1, len);
    const cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
    return { dx: (mx * cs + mz * sn) * sp, dz: (-mx * sn + mz * cs) * sp };
  };
  return c;
}
