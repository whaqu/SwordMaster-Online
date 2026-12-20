// 진입점: 시작 화면(로그인) · 렌더러(환경 반사, 블룸) · 서버 연결 · 1인칭 조작 · 작업실 ↔ 섬 · 설정 · 개발자 도구 감지
// 화면 UI는 최소한(골드·설정·안내 문구)만 두고, 나머지는 전부 게임 속 물체로 표현한다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as D from './data.js';
import { loadSettings, saveSettings } from './settings.js';
import { startGuard } from './guard.js';
import { connect } from './net.js';
import { createControls } from './controls.js';
import { createWorkshop } from './workshop.js';

const $ = (s) => document.querySelector(s);
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const settings = loadSettings();
const app = { timeOffset: 0, me: null, pending: null, slots: [], scene: 'title', stopped: false, busy: false, islandMod: null, island: null, net: null, workshop: null };

// ── 렌더러 ──
// 밸런스 모드: 그림자·블룸 끔, 픽셀 비율 최대 1.5 (일반 크롬북 화면에선 해상도 그대로)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = !settings.balance;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
$('#game').appendChild(renderer.domElement);
const envMap = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture; // 금속 반사용
let composer = null, renderPass = null;
if (!settings.balance) {
  composer = new EffectComposer(renderer);
  renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
  composer.addPass(renderPass);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.45, 0.5, 0.93));
  composer.addPass(new OutputPass());
}
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio, settings.balance ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight);
  composer?.setPixelRatio(renderer.getPixelRatio());
  composer?.setSize(innerWidth, innerHeight);
  app.workshop?.resize();
  app.island?.resize();
}
resize();
addEventListener('resize', resize);
function draw(scene, camera) {
  if (composer) { renderPass.scene = scene; renderPass.camera = camera; composer.render(); }
  else renderer.render(scene, camera);
}

const modalOpen = () => $('#modal').classList.contains('show') || app.scene === 'title';
const controls = createControls(renderer.domElement, settings, () => app.stopped || modalOpen() || app.scene === 'loading');
const cur = () => (app.scene === 'island' ? app.island : app.workshop);
controls.onPrimary = () => cur()?.onPrimary();
controls.onKey = (code) => cur()?.onKey(code);

// ── 공용 UI ──
// 같은 종류(key)의 알림은 새 것으로 바꿔치기하고, 화면에는 최대 3개까지만
function toast(msg, cls = '', key = msg) {
  const box = $('#toast');
  for (const old of box.children) if (old.dataset.key === key) old.remove();
  while (box.children.length >= 3) box.firstElementChild.remove();
  const t = document.createElement('div');
  t.className = 'toast ' + cls;
  t.dataset.key = key;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}
function hint(text) {
  if (app.scene === 'title') text = null;
  $('#hint').textContent = text || '';
  $('#hint').classList.toggle('hidden', !text);
  $('#btnE').classList.toggle('hidden', !text || !text.includes('[E]'));
}
function feed(text) {
  const d = document.createElement('div');
  d.textContent = text;
  $('#feed').prepend(d);
  setTimeout(() => d.remove(), 6000);
}
function modal(html) {
  if (document.pointerLockElement) document.exitPointerLock();
  $('#modalBody').innerHTML = html;
  $('#modal').classList.add('show');
  return $('#modalBody');
}
const closeModal = () => $('#modal').classList.remove('show');
$('#modalClose').onclick = closeModal;
$('#btnSettings').onclick = openSettings;

// ── 시작 화면 (작업실을 배경으로 천천히 보여 주고, 로그인 카드) ──
app.workshop = createWorkshop(renderer, settings, controls, {
  onHammer: enhance, onDex: openDex, toast, hint,
  onPlace: (u, to, extra) => app.net.send({ t: 'place', u, to, ...extra }),
  onBell: () => { if (!app.busy) { app.busy = true; app.net.send({ t: 'bell' }); } },
  onBuy: (src, i) => app.net.send({ t: 'buy', src, i }),
  onRepay: () => { const amt = Math.min(app.me.debt, app.me.gold, Math.max(10000, Math.ceil(app.me.debt * 0.1))); if (amt > 0) app.net.send({ t: 'repay', amount: amt }); else toast('골드가 없습니다', 'warn', 'err'); },
  onGaze: () => app.net.send({ t: 'gaze' }),
  onDoor: (u) => { if (u) app.net.send({ t: 'equip', u }); goIsland(); },
});
app.workshop.scene.environment = envMap;
app.workshop.scene.environmentIntensity = 0.35;
app.workshop.showcase({ id: 's28', level: 24 });
startEmbers();
let authMode = 'login';
document.querySelectorAll('#authTabs button').forEach((b) => (b.onclick = () => {
  authMode = b.dataset.m;
  document.querySelectorAll('#authTabs button').forEach((x) => x.classList.toggle('on', x === b));
  $('#authGo').textContent = authMode === 'login' ? '작업실 열기' : '대장장이 등록';
  $('#authMsg').textContent = '';
}));
const sendAuth = () => {
  const user = $('#authId').value.trim(), pass = $('#authPw').value;
  if (!user || !pass) return ($('#authMsg').textContent = '아이디와 비밀번호를 입력해 주세요');
  $('#authMsg').textContent = '확인 중…';
  app.net.send({ t: authMode, user, pass });
};
$('#authGo').onclick = sendAuth;
// 주의: onkeydown이 false를 돌려주면 키 입력이 취소되므로 반드시 중괄호로 감싼다
$('#authPw').onkeydown = (e) => { if (e.key === 'Enter') sendAuth(); };
$('#authId').onkeydown = (e) => { if (e.key === 'Enter') $('#authPw').focus(); };

app.net = connect(onMsg, (st) => {
  if (st === 'open') app.net.send({ t: 'hello' }); // 쿠키가 있으면 서버가 바로 로그인시켜 준다
  else if (!app.stopped && app.scene !== 'title') toast('서버 연결이 끊겼습니다. 다시 연결하는 중…', 'warn');
});
startGuard((why) => {
  app.net.send({ t: 'devtools', why });
  stopGame('개발자 도구가 감지되어 게임을 저장하고 중지했습니다.<br>개발자 도구를 닫고 새로고침해 주세요.');
});
$('#fps').classList.toggle('hidden', !settings.showFps);
requestAnimationFrame(frame);

function showLogin(msg) {
  $('#authWait').classList.add('hidden');
  $('#authCard').classList.remove('hidden');
  $('#authMsg').textContent = msg || '';
  setTimeout(() => $('#authId').focus(), 50);
}
function enterGame() {
  if (app.scene !== 'title') return;
  $('#title').classList.add('leave');
  setTimeout(() => $('#title').classList.add('hidden'), 700);
  app.scene = 'workshop';
  app.workshop.enter(false);
  controls.enable();
  $('#topHud').classList.remove('hidden');
  // 일반 모드: 한가할 때 섬 코드를 미리 받아 둠 / 밸런스 모드: 문을 열 때만 받음
  if (!settings.balance && 'requestIdleCallback' in window) requestIdleCallback(() => import('./island.js').then((m) => (app.islandMod = m)));
}

function stopGame(html) {
  if (app.stopped) return;
  app.stopped = true;
  controls.disable();
  $('#stopMsg').innerHTML = html;
  $('#stop').classList.add('show');
  setTimeout(() => app.net?.stop(), 400);
}

// ── 서버 메시지 ──
const OUT = { destroy: ['파괴!', 'bad'], damage: ['손상… -1', 'warn'], keep: ['유지', ''], success: ['성공! +1', 'good'], great: ['대성공!! +2', 'great'], awaken: ['각성!', 'great'] };
function onMsg(m) {
  switch (m.t) {
    case 'auth_fail': showLogin(m.msg); break;
    case 'auth': fetch('/api/session', { method: 'POST', body: JSON.stringify({ token: m.token }) }); break; // 로그인 유지 쿠키
    case 'state':
      app.timeOffset = m.now - Date.now(); // 서버 시계에 맞춤 (밤·낮 공유)
      if (app.busy) app.pending = m.me; else applyState(m.me);
      enterGame();
      break;
    case 'slots': app.slots = m.slots; app.island?.setSlots(m.slots); break;
    case 'enhance': onEnhance(m); break;
    case 'submit':
      app.workshop.playSubmit(m);
      if (m.clear) toast(`상납 성공! ${m.count}자루 ${fmt(m.value)}G · 넘친 ${fmt(m.reward)}G를 받았습니다`, 'great', 'submit');
      failToast(m);
      app.busy = false;
      flushState();
      break;
    case 'thrown': app.workshop.playThrown(m.us); toast(`창문 너머에서 기본검 ${m.us.length}자루가 던져졌습니다`, '', 'thrown'); break;
    case 'bought': app.workshop.playBought(m.us); break;
    case 'oracle':
      app.workshop.setOracle(m.outcome);
      toast(`🔮 구슬 속에 비친 다음 망치질: 「${D.OUTCOME_NAME[m.outcome]}」`, { destroy: 'bad', damage: 'warn', great: 'great', success: 'good' }[m.outcome] || '');
      break;
    case 'feed': feed(m.text); break;
    case 'toast': toast(m.msg); break;
    case 'err': toast(m.msg, 'warn', 'err'); app.busy = false; flushState(); app.workshop.resync(); break;
    case 'full': stopGame('섬이 가득 찼습니다 (24/24). 잠시 후 다시 접속해 주세요.'); break;
    case 'dup': stopGame('다른 기기에서 같은 아이디로 로그인해서<br>이 기기는 로그아웃되었습니다.'); break;
    case 'stop': stopGame('개발자 도구가 감지되어 게임을 저장하고 중지했습니다.<br>개발자 도구를 닫고 새로고침해 주세요.'); break;
    default: app.island?.onMsg(m);
  }
}
function applyState(me) {
  app.me = me;
  app.workshop.setPlayer(me);
  app.island?.setMe(me);
  $('#gold').textContent = fmt(me.gold);
  $('#potions').textContent = me.potions;
  $('#duel').textContent = `결투 Lv.${me.duelLv} · ${fmt(me.pvp.points)}점`;
  $('#debt').textContent = fmt(me.debt);
  $('#debtBox').classList.toggle('hidden', !me.debt);
}
function flushState() { if (app.pending) { const p = app.pending; app.pending = null; applyState(p); } }
function failToast(m) {
  if (!m.fail) return;
  toast(`상납 실패 ✕ — 요구 가치보다 ${fmt(m.short)}G 모자랍니다`, 'bad');
  if (m.debt) toast(`실패 3회! 빚 ${fmt(m.debt)}G가 생겼습니다`, 'bad');
}
async function onEnhance(m) {
  await app.workshop.playEnhance(m);
  const [txt, cls] = OUT[m.outcome];
  const gain = m.after && m.before.id !== 'base' ? m.after.lv - m.before.lv : 0;
  toast(m.outcome === 'awaken' ? `각성! ${D.SWORD_BY_ID[m.after.id].name} (${D.GRADES[D.SWORD_BY_ID[m.after.id].grade].name})` : gain > 1 ? `${txt.split('!')[0]}! +${gain}` : txt, m.outcome === 'awaken' ? 'great' : cls, 'enhance');
  if (m.saved) toast(`${m.saved}이(가) 막아 냈습니다`, 'good', 'saved');
  if (m.divineStart) toast('🌈 신내림! 10초 동안 파괴 없음 · 성공 시 +2~4단', 'great', 'divine');
  if (m.newDex) toast(`도감 등록: ${D.SWORD_BY_ID[m.newDex].name}`, 'great');
  failToast(m);
  app.busy = false;
  flushState();
}

// ── 작업실 행동 (작업실 물체에서 호출) ──
function enhance() {
  if (app.busy || !app.me || app.stopped) return;
  const s = app.me.swords.find((x) => x.loc === 'anvil');
  if (!s) return toast('강화대에 검이 없습니다', 'warn', 'err');
  if (s.lv >= D.MAX_LEVEL) return toast('이미 최대 강화입니다', '', 'err');
  app.busy = true;
  app.net.send({ t: 'enhance' });
}
function openDex() {
  const dex = app.me?.dex || {}, all = [...D.SWORDS, ...D.PREMIUM], n = all.filter((s) => dex[s.id] !== undefined).length;
  modal(`<h3>도감 ${n} / ${all.length}</h3><div class="dex">${all.map((s) => {
    const g = D.GRADES[s.grade];
    return dex[s.id] !== undefined
      ? `<div class="got" style="border-color:${g.color}"><b style="color:${g.color}">${esc(s.name)}</b><small>${g.name} · ${D.ELEMENTS[s.el].name} · 최고 +${dex[s.id]}</small></div>`
      : `<div><b>???</b><small>${g.name}</small></div>`;
  }).join('')}</div>`);
}
function openSettings() {
  const b = modal(`<h3>설정</h3>
    <label class="opt"><input type="checkbox" id="optBal" ${settings.balance ? 'checked' : ''}> <span><b>밸런스 모드</b><br><small>저사양(N100 크롬북 등)용. 해상도는 유지하고 그림자·빛 번짐·먼 물체·장식을 줄이며, 필요한 것만 그때그때 불러옵니다. 작업실은 화면이 바뀔 때만 그립니다.</small></span></label>
    <label class="opt"><input type="checkbox" id="optFps" ${settings.showFps ? 'checked' : ''}> <span>FPS 표시</span></label>
    <label class="opt"><span>마우스/터치 감도</span> <input type="range" id="optSens" min="0.3" max="2.5" step="0.1" value="${settings.sens}"></label>
    <details class="help"><summary>조작법</summary>
      <p><b>PC</b> · 화면 클릭으로 시작(마우스 잠금) · WASD 이동 · Shift 달리기 · 마우스 시점 · 클릭 망치질/공격 · E 상호작용 · 1/2/3 스킬 · Q 체력 물약 · Esc 마우스 풀기</p>
      <p><b>터치</b> · 왼쪽 드래그 이동 · 오른쪽 드래그 시점 · 짧게 탭 망치질/공격 · E 버튼 상호작용</p>
      <p><b>작업실</b> · 강화대의 검을 클릭으로 망치질 · E로 검을 들어 상납대에 올리기 · 종을 울리면 상인이 진열장에 물건을 꺼냄 · 수정구슬로 다음 강화 결과 보기(매주 6회) · 독서대 책은 도감</p>
      <p><b>섬</b> · 섬 전체가 결투장 · 다른 대장장이를 쓰러뜨리면 결투 포인트 · 다리와 작업실 앞마당은 안전 구역</p>
    </details>
    <div class="row"><button class="save primary">저장</button><button class="logout ghost">로그아웃</button></div><small>밸런스 모드는 새로고침 후 적용됩니다.</small>`);
  b.querySelector('.save').onclick = () => {
    const bal = $('#optBal').checked, changed = bal !== settings.balance;
    Object.assign(settings, { balance: bal, showFps: $('#optFps').checked, sens: +$('#optSens').value });
    saveSettings(settings);
    $('#fps').classList.toggle('hidden', !settings.showFps);
    closeModal();
    if (changed && confirm('밸런스 모드는 새로고침해야 적용됩니다. 지금 새로고침할까요?')) location.reload();
  };
  b.querySelector('.logout').onclick = async () => {
    app.net.send({ t: 'logout' });
    await fetch('/api/session', { method: 'DELETE' });
    location.reload();
  };
}

// ── 섬 ↔ 작업실 ──
async function goIsland() {
  if (app.scene !== 'workshop' || app.busy || app.stopped || !app.me) return;
  app.scene = 'loading';
  hint(null);
  $('#loading').classList.remove('hidden');
  try { app.islandMod ||= await import('./island.js'); }
  catch (e) { console.error(e); toast('섬을 불러오지 못했습니다', 'warn'); app.scene = 'workshop'; $('#loading').classList.add('hidden'); return; }
  if (!app.island) {
    app.island = app.islandMod.createIsland(renderer, settings, { net: app.net, toast, goWorkshop, controls, hint, feed, serverNow: () => Date.now() + app.timeOffset });
    app.island.scene.environment = envMap;
    app.island.scene.environmentIntensity = 0.5;
  }
  app.island.setMe(app.me);
  app.island.setSlots(app.slots);
  app.island.enter();
  app.scene = 'island';
  app.net.send({ t: 'scene', scene: 'island' });
  $('#hud').classList.remove('hidden');
  $('#loading').classList.add('hidden');
}
function goWorkshop() {
  if (app.scene !== 'island') return;
  app.net.send({ t: 'scene', scene: 'workshop' });
  app.island.leave();
  if (settings.balance) { app.island.dispose(); app.island = null; } // 저사양: 섬 메모리 해제
  app.scene = 'workshop';
  hint(null);
  $('#hud').classList.add('hidden');
  app.workshop.enter(true);
}

// ── 루프 ──
let last = performance.now(), fAcc = 0, fN = 0;
function frame(now) {
  if (app.stopped) return;
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (document.hidden) return;
  const t = now / 1000;
  if (app.scene === 'title') {
    app.workshop.update(dt, t);
    app.workshop.attract(t);
    draw(app.workshop.scene, app.workshop.camera);
    return;
  }
  const c = cur();
  if (!c || app.scene === 'loading') return;
  const need = c.update(dt, t);
  if (need || !settings.balance) { draw(c.scene, c.camera); fN++; }
  fAcc += dt;
  if (fAcc >= 0.5) {
    const sn = Date.now() + app.timeOffset, day = D.gameDay(sn);
    $('#clock').textContent = D.dayLabel(sn);
    if (app.me && day !== app.me.day && !app.dayAsked) { app.dayAsked = true; app.net.send({ t: 'day' }); setTimeout(() => (app.dayAsked = false), 3000); } // 날이 바뀜 → 새 기본검·상점·사신
    if (settings.showFps) $('#fps').textContent = `${Math.round(fN / fAcc)} FPS${settings.balance ? ' · 밸런스' : ''}`; fAcc = 0; fN = 0; }
}
document.addEventListener('visibilitychange', () => app.workshop?.invalidate());

// 시작 화면의 불티 (2D 캔버스, 로그인 후 멈춤)
function startEmbers() {
  const c = $('#embers'), g = c.getContext('2d');
  const ps = Array.from({ length: settings.balance ? 40 : 90 }, () => ({ x: Math.random(), y: Math.random(), s: 0.5 + Math.random() * 2, v: 0.02 + Math.random() * 0.06, p: Math.random() * 6 }));
  (function loop(ts) {
    if (app.scene !== 'title') { c.remove(); return; }
    c.width = innerWidth; c.height = innerHeight;
    for (const p of ps) {
      p.y -= p.v * 0.016;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      const x = (p.x + Math.sin(ts / 1000 + p.p) * 0.01) * c.width, y = p.y * c.height, a = Math.min(1, p.y * 1.2);
      g.fillStyle = `rgba(255,${140 + p.s * 30},60,${a * 0.8})`;
      g.beginPath(); g.arc(x, y, p.s, 0, Math.PI * 2); g.fill();
    }
    requestAnimationFrame(loop);
  })(0);
}

// 로컬 개발용 디버그 핸들 (배포 주소에서는 만들지 않음)
if (['localhost', '127.0.0.1'].includes(location.hostname)) window.__smo = { app, controls };
