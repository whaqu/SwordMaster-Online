// 서버(Worker)와 클라이언트가 함께 쓰는 게임 데이터.
// 이 파일 하나만 고치면 확률/검/스킬/몬스터가 양쪽에 같이 반영된다.

export const MAX_LEVEL = 30;
export const MAX_STRIKES = 3; // 납품 실패 3회 → 빚
export const SWORDS_PER_ROUND = 5; // 라운드마다 받는 검 수 (남은 검)
export const START_QUOTA = 5000;
export const ORB_PRICE = 8000; // 수정구슬: 상인에게 한 번 사면 계속 보유
export const ORB_CHARGES = 6; // 매주 6회 충전 (월요일 0시, 한국시간). 다 쓰면 탁해짐
export const POTION_PRICE = 300; // 체력 물약 (섬에서 Q)
// 한국시간 월요일 0시 기준 주 번호
export const weekId = (now = Date.now()) => Math.floor(((now + 9 * 3600e3) / 86400000 + 3) / 7);
// 결투 레벨: 포인트가 쌓일수록 오름 (Lv.2 = 10점, Lv.3 = 40점, Lv.4 = 90점 …)
export const duelLevel = (points = 0) => Math.floor(Math.sqrt(points / 10)) + 1;
export const KILL_POINTS = 10;
// 모두가 같은 시간대를 공유: 서버 시계 기준, 게임 하루 = 실제 40분 (0=자정, 0.25=일출, 0.5=정오, 0.75=일몰)
export const DAY_MS = 40 * 60 * 1000;
export const EPOCH = Date.UTC(2026, 11, 20);
export const dayPhase = (now) => (((now - EPOCH) % DAY_MS) + DAY_MS) % DAY_MS / DAY_MS;
export const gameDay = (now) => Math.floor((now - EPOCH) / DAY_MS) + 1;
// 게임 달력: 한 달 30일, 1년 12달 (모두 같은 날짜)
export function gameDate(now) {
  const d = gameDay(now) - 1;
  return { y: Math.floor(d / 360) + 1, m: Math.floor((d % 360) / 30) + 1, d: (d % 30) + 1 };
}
export function dayLabel(now) {
  const p = dayPhase(now);
  const part = p < 0.2 ? '밤' : p < 0.3 ? '새벽 · 일출' : p < 0.45 ? '아침' : p < 0.6 ? '한낮' : p < 0.7 ? '오후' : p < 0.8 ? '노을' : '밤';
  const g = gameDate(now);
  return `${g.y}년 ${g.m}월 ${g.d}일 · ${part}`;
}

export const WORLD = { islandR: 90, slots: 24, houseR: 124, bridgeIn: 86, bridgeOut: 120 };
export const slotAngle = (i) => (i / WORLD.slots) * Math.PI * 2;
export function spawnPoint(slot) {
  const a = slotAngle(slot), r = WORLD.bridgeOut - 3;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r, ry: Math.atan2(Math.cos(a), Math.sin(a)) };
}

export const ELEMENTS = {
  none: { name: '무', prefix: '', color: 0xcfd6e6 },
  fire: { name: '불', prefix: '화염', color: 0xff6a2a },
  ice: { name: '얼음', prefix: '서리', color: 0x7fd8ff },
  bolt: { name: '번개', prefix: '뇌전', color: 0xffe24a },
  wind: { name: '바람', prefix: '질풍', color: 0x8affc1 },
  dark: { name: '어둠', prefix: '심연', color: 0xa070ff },
  light: { name: '빛', prefix: '성광', color: 0xfff0b0 },
};

// [id, 이름, 최소강, 최대강, 기본가치, 모양, 속성, 등장가중치]
// 강화 단계가 바뀔 때 그 단계에 맞는 검으로 "변이"한다 (영상의 낡은 검 → 다듬은 검 → 쓸 만한 철검 …)
const RAW = [
  ['s01', '낡은 검', 0, 3, 400, 'straight', 'none', 10],
  ['s02', '녹슨 단검', 0, 3, 320, 'dagger', 'none', 6],
  ['s03', '다듬은 검', 2, 6, 550, 'straight', 'none', 10],
  ['s04', '사냥꾼의 마체테', 2, 6, 600, 'machete', 'wind', 6],
  ['s05', '쓸 만한 철검', 4, 9, 800, 'straight', 'none', 10],
  ['s06', '무덤지기의 삽', 5, 9, 700, 'shovel', 'dark', 1.5],
  ['s07', '무지개 철검', 6, 12, 1400, 'straight', 'light', 1],
  ['s08', '기사의 장검', 6, 11, 1000, 'long', 'light', 8],
  ['s09', '불씨 세이버', 6, 11, 1100, 'curved', 'fire', 8],
  ['s10', '서리 레이피어', 7, 12, 1100, 'rapier', 'ice', 8],
  ['s11', '벼락 환도', 8, 13, 1200, 'katana', 'bolt', 8],
  ['s12', '늑대이빨 시미터', 9, 14, 1300, 'curved', 'wind', 8],
  ['s13', '흑철 대검', 10, 15, 1500, 'great', 'dark', 7],
  ['s14', '성기사의 검', 11, 16, 1600, 'long', 'light', 7],
  ['s15', '화염 집행자', 12, 17, 1800, 'great', 'fire', 7],
  ['s16', '빙하의 송곳', 12, 17, 1800, 'rapier', 'ice', 7],
  ['s17', '뇌신의 칼날', 13, 18, 2000, 'katana', 'bolt', 7],
  ['s18', '용왕의 송곳니', 14, 20, 2200, 'fang', 'ice', 3],
  ['s19', '폭풍 가르개', 15, 20, 2300, 'machete', 'wind', 6],
  ['s20', '그림자 송곳니', 15, 21, 2400, 'fang', 'dark', 6],
  ['s21', '태양의 검', 16, 22, 2600, 'long', 'light', 6],
  ['s22', '지옥불 대검', 17, 23, 2800, 'great', 'fire', 6],
  ['s23', '영원의 서리', 18, 24, 3000, 'rapier', 'ice', 6],
  ['s24', '천둥군주의 도', 19, 25, 3200, 'katana', 'bolt', 6],
  ['s25', '하늘 베는 검', 20, 26, 3400, 'long', 'wind', 5],
  ['s26', '공허의 송곳니', 21, 27, 3600, 'fang', 'dark', 5],
  ['s27', '대천사의 대검', 22, 28, 3900, 'great', 'light', 5],
  ['s28', '검성의 유산', 24, 30, 4500, 'long', 'none', 4],
  ['s29', '종말의 대검', 26, 30, 5000, 'great', 'dark', 3],
  ['s30', '창세의 검', 28, 30, 6000, 'long', 'light', 1.5],
];
export const SWORDS = RAW.map(([id, name, min, max, base, shape, el, w]) => ({ id, name, min, max, base, shape, el, w }));
export const SWORD_BY_ID = Object.fromEntries(SWORDS.map((s) => [s.id, s]));

// 강화 확률(%). +0 기준 영상 수치(손상 12.5 / 유지 20.8 / 성공 58.4 / 대성공 8.3)에서 시작
export function odds(level) {
  const destroy = level < 3 ? 0 : Math.min(35, (level - 2) * 1.3);
  const damage = level < 1 ? 12.5 : Math.max(6, 12.5 - level * 0.15);
  const great = Math.max(3, 8.3 - level * 0.17);
  const keep = Math.max(10, 20.8 - level * 0.15);
  const success = 100 - destroy - damage - keep - great;
  const r = (v) => Math.round(v * 10) / 10;
  return { destroy: r(destroy), damage: r(damage), keep: r(keep), success: r(success), great: r(great) };
}

// 0~100 사이 주사위 값 → 결과
export function outcomeOf(r, level) {
  const o = odds(level);
  if (r < o.destroy) return 'destroy';
  if (r < o.destroy + o.damage) return 'damage';
  if (r < o.destroy + o.damage + o.keep) return 'keep';
  if (r < o.destroy + o.damage + o.keep + o.success) return 'success';
  return 'great';
}
export const OUTCOME_NAME = { destroy: '파괴', damage: '손상', keep: '유지', success: '성공', great: '대성공' };

export const swordValue = (s) => Math.round(SWORD_BY_ID[s.id].base * 1.5 ** s.level);
export const enhanceCost = (level, debt = 0) => Math.round(30 * 1.32 ** level * (debt > 0 ? 1.2 : 1));
export const attackPower = (s) => Math.round((8 + SWORD_BY_ID[s.id].base / 100) * 1.18 ** s.level);
export const maxHp = (s) => 100 + s.level * 20;

// 강화 단계가 바뀌면 검 종류가 바뀔 수 있다
export function evolve(id, level, rnd) {
  const cur = SWORD_BY_ID[id];
  const cands = SWORDS.filter((s) => level >= s.min && level <= s.max);
  if (!cands.length) return id;
  if (cur && level >= cur.min && level <= cur.max && rnd() < 0.8) return id;
  let sum = cands.reduce((a, s) => a + s.w, 0), r = rnd() * sum;
  for (const s of cands) if ((r -= s.w) <= 0) return s.id;
  return cands[0].id;
}
export const freshSword = (rnd) => ({ id: rnd() < 0.75 ? 's01' : 's02', level: 0 });

// ── 스킬: 강화 구간마다 3개씩 (+0은 기본 공격만) ──
export const TIERS = [
  { min: 1, max: 3, name: '견습' },
  { min: 4, max: 5, name: '숙련' },
  { min: 6, max: 10, name: '달인' },
  { min: 11, max: 30, name: '검성' },
];
export const tierOf = (level) => TIERS.findIndex((t) => level >= t.min && level <= t.max);
export const BASIC = { key: 'basic', name: '기본 공격', mult: 1, cd: 0.6, range: 3 };
export const SKILLS = [
  [
    { key: 'slash', name: '베기', mult: 1.6, cd: 2, range: 3 },
    { key: 'thrust', name: '찌르기', mult: 2.2, cd: 4, range: 4.5 },
    { key: 'breath', name: '숨 고르기', heal: 0.25, cd: 12 },
  ],
  [
    { key: 'spin', name: '회전베기', mult: 1.5, cd: 6, range: 3, aoe: 4 },
    { key: 'smash', name: '강타', mult: 3.2, cd: 8, range: 3 },
    { key: 'plunder', name: '약탈', mult: 1.3, cd: 10, range: 3, gold: 2 },
  ],
  [
    { key: 'wave', name: '검기 발사', mult: 2.6, cd: 6, range: 12 },
    { key: 'flurry', name: '연속베기', mult: 4.5, cd: 10, range: 3 },
    { key: 'guard', name: '수호의 맹세', heal: 0.45, cd: 18 },
  ],
  [
    { key: 'quake', name: '대지 가르기', mult: 4, cd: 10, range: 3, aoe: 7 },
    { key: 'flash', name: '섬광일섬', mult: 8, cd: 14, range: 10 },
    { key: 'awaken', name: '검성 각성', scale: true, cd: 30, range: 3, aoe: 5 },
  ],
];
export function skillsFor(sword) {
  const t = tierOf(sword.level);
  if (t < 0) return [];
  const el = ELEMENTS[SWORD_BY_ID[sword.id].el];
  return SKILLS[t].map((s) => ({ ...s, name: el.prefix ? `${el.prefix} ${s.name}` : s.name }));
}

// ── 섬 몬스터: 바깥(초원) → 안쪽(보스)으로 갈수록 강해짐 ──
export const MONSTERS = {
  slime: { name: '슬라임', hp: 40, atk: 4, gold: 25, orb: 0.01, rMin: 68, rMax: 82, count: 14, respawn: 15, radius: 0.7 },
  wolf: { name: '회색 늑대', hp: 260, atk: 14, gold: 120, orb: 0.03, rMin: 51, rMax: 64, count: 10, respawn: 25, radius: 0.9 },
  golem: { name: '바위 골렘', hp: 1600, atk: 45, gold: 700, orb: 0.08, rMin: 33, rMax: 46, count: 6, respawn: 45, radius: 1.4 },
  boss: { name: '심연의 대장장이', hp: 60000, atk: 160, gold: 40000, orb: 1, rMin: 0, rMax: 0, count: 1, respawn: 600, radius: 3 },
};
export const ZONES = [
  { r: 29, name: '콜로세움 · 결투장 · 보스' },
  { r: 49, name: '바위 언덕 · 골렘' },
  { r: 66, name: '늑대 숲 · 늑대' },
  { r: 89, name: '바깥 초원 · 슬라임' },
  { r: 999, name: '다리 · 안전 구역' },
];
export const ARENA = { inner: 20, outer: 28, gates: 4, gateHalf: 0.17 };

export function newPlayer(id, name) {
  return {
    id, name, gold: 1000, debt: 0, strikes: 0, quota: START_QUOTA, submitted: 0, swordsLeft: SWORDS_PER_ROUND,
    round: 1, sword: { id: 's01', level: 0 }, sn: 1, orb: null, potions: 3, dex: ['s01'], kills: 0, deaths: 0, slot: -1, best: 0,
    pvp: { points: 0, kills: 0, deaths: 0 },
  };
}
// 예전 저장 데이터를 새 형식으로
export function upgradePlayer(p) {
  if ('orbs' in p) { p.orb = p.orbs > 0 ? { charges: ORB_CHARGES, week: weekId() } : null; delete p.orbs; }
  p.sn ??= 1; p.potions ??= 3; p.pvp ??= { points: 0, kills: 0, deaths: 0 };
  return p;
}
// 이번 주 충전 반영
export function refreshOrb(p, now = Date.now()) {
  if (p.orb && p.orb.week !== weekId(now)) { p.orb.week = weekId(now); p.orb.charges = ORB_CHARGES; return true; }
  return false;
}

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
