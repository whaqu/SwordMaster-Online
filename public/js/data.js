// 서버(Worker)와 클라이언트가 함께 쓰는 게임 데이터.
// 이 파일 하나만 고치면 확률/검/스킬/몬스터/상점이 양쪽에 같이 반영된다.

export const MAX_LEVEL = 30;
export const MAX_STRIKES = 3; // 상납 실패 3회 → 빚
export const START_QUOTA = 3000;
export const ORB_PRICE = 8000; // 수정구슬: 한 번 사면 계속 보유
export const ORB_CHARGES = 6; // 매주 6회 충전 (월요일 0시, 한국시간). 다 쓰면 탁해짐
export const POTION_PRICE = 300; // 체력 물약 (섬에서 Q)
export const DAILY_SWORDS = 3; // 게임 하루마다 창문에서 던져 주는 기본검 수
export const ROOM_CAP = 12; // 방 안에 둘 수 있는 검 최대 수
export const RACK_SLOTS = 3; // 벽 진열대 칸 수
export const ALTAR_CAP = 6; // 상납대에 올릴 수 있는 검 수
export const DIVINE_EVERY = 10; // 망치질 10번마다 신내림
export const DIVINE_MS = 10000; // 신내림 10초
export const REAPER_EVERY = 3; // 사신 상인은 게임 시간 3일마다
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
  return `${g.y}년 ${g.m}월 ${g.d}일 · ${part}${isReaperDay(gameDay(now)) ? ' · 사신 상인 방문' : ''}`;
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
export const GRADES = {
  common: { name: '일반', color: '#d8d8d8', w: 10 },
  uncommon: { name: '고급', color: '#8fe08f', w: 5 },
  rare: { name: '희귀', color: '#7fb8ff', w: 2 },
  epic: { name: '영웅', color: '#c38bff', w: 0.8 },
  legend: { name: '전설', color: '#ffb84a', w: 0.25 },
  mythic: { name: '신화', color: '#ff6a8a', w: 0 }, // 사신 상인 전용
};

// ── 검 ──
// 기본검: 매일 창문에서 던져 주는 종류 없는 검. 첫 망치질에 30종 중 하나의 +0 검으로 각성(실패 없음)
export const BASE_SWORD = { id: 'base', name: '기본검', shape: 'straight', el: 'none', base: 150, grade: 'common' };
// [id, 이름, 모양, 속성, 기본가치, 등급] — 30종은 각자 독립된 검. 강화해도 종류는 그대로 +0 → +30
const RAW = [
  ['s01', '낡은 검', 'straight', 'none', 400, 'common'],
  ['s02', '녹슨 단검', 'dagger', 'none', 320, 'common'],
  ['s03', '다듬은 검', 'straight', 'none', 550, 'common'],
  ['s04', '사냥꾼의 마체테', 'machete', 'wind', 600, 'common'],
  ['s05', '쓸 만한 철검', 'straight', 'none', 700, 'common'],
  ['s06', '무덤지기의 삽', 'shovel', 'dark', 650, 'common'],
  ['s07', '기사의 장검', 'long', 'light', 900, 'uncommon'],
  ['s08', '불씨 세이버', 'curved', 'fire', 950, 'uncommon'],
  ['s09', '서리 레이피어', 'rapier', 'ice', 950, 'uncommon'],
  ['s10', '벼락 환도', 'katana', 'bolt', 1000, 'uncommon'],
  ['s11', '늑대이빨 시미터', 'curved', 'wind', 1050, 'uncommon'],
  ['s12', '흑철 대검', 'great', 'dark', 1150, 'uncommon'],
  ['s13', '성기사의 검', 'long', 'light', 1600, 'rare'],
  ['s14', '화염 집행자', 'great', 'fire', 1750, 'rare'],
  ['s15', '빙하의 송곳', 'rapier', 'ice', 1700, 'rare'],
  ['s16', '뇌신의 칼날', 'katana', 'bolt', 1850, 'rare'],
  ['s17', '폭풍 가르개', 'machete', 'wind', 1800, 'rare'],
  ['s18', '그림자 송곳니', 'fang', 'dark', 1900, 'rare'],
  ['s19', '무지개 철검', 'straight', 'light', 2100, 'rare'],
  ['s20', '용왕의 송곳니', 'fang', 'ice', 2900, 'epic'],
  ['s21', '태양의 검', 'long', 'light', 3000, 'epic'],
  ['s22', '지옥불 대검', 'great', 'fire', 3100, 'epic'],
  ['s23', '영원의 서리', 'rapier', 'ice', 3200, 'epic'],
  ['s24', '천둥군주의 도', 'katana', 'bolt', 3300, 'epic'],
  ['s25', '하늘 베는 검', 'long', 'wind', 3400, 'epic'],
  ['s26', '공허의 송곳니', 'fang', 'dark', 4600, 'legend'],
  ['s27', '대천사의 대검', 'great', 'light', 4800, 'legend'],
  ['s28', '검성의 유산', 'long', 'none', 5000, 'legend'],
  ['s29', '종말의 대검', 'great', 'dark', 5400, 'legend'],
  ['s30', '창세의 검', 'long', 'light', 6000, 'legend'],
];
export const SWORDS = RAW.map(([id, name, shape, el, base, grade]) => ({ id, name, shape, el, base, grade }));
// 고급 검 5종 (신화 등급): 사신 상인 전용. 0강부터 일반 검 최상급의 약 1.5배, 웅장한 이펙트와 고유 스킬
export const PREMIUM = [
  { id: 'x01', name: '새벽왕의 성검', shape: 'long', el: 'light', base: 9000, grade: 'mythic', premium: true, skills: ['여명참', '성광 관통', '태양륜', '새벽왕 강림'] },
  { id: 'x02', name: '흑룡 참마도', shape: 'great', el: 'dark', base: 9500, grade: 'mythic', premium: true, skills: ['흑룡조', '용린 관통', '흑염 회오리', '흑룡 현신'] },
  { id: 'x03', name: '천뢰 신도', shape: 'katana', el: 'bolt', base: 9200, grade: 'mythic', premium: true, skills: ['뇌광참', '천뢰 일섬', '뇌신 강림진', '만뢰 심판'] },
  { id: 'x04', name: '홍련 업화검', shape: 'curved', el: 'fire', base: 9300, grade: 'mythic', premium: true, skills: ['홍련참', '업화 관통', '화염 연옥', '홍련 개화'] },
  { id: 'x05', name: '빙결 여제의 세검', shape: 'rapier', el: 'ice', base: 9100, grade: 'mythic', premium: true, skills: ['빙화참', '서릿발 관통', '빙결 결계', '여제의 겨울'] },
];
// 이름 성장: 종류(무기)는 그대로, 강화 단계(+0 / +5 / +10 / +15 / +20 / +25)마다 이름이 바뀐다
const NAME_STAGES = {
  s01: ['낡은 검', '다시 벼린 검', '단단한 강철검', '명장의 장검', '이름난 명검', '전설의 명검'],
  s02: ['녹슨 단검', '녹을 벗긴 단검', '날 선 단검', '은빛 단검', '명장의 단검', '전설의 단검'],
  s03: ['다듬은 검', '잘 벼린 검', '푸른 강철검', '명장의 검', '이름난 보검', '전설의 보검'],
  s05: ['쓸 만한 철검', '튼튼한 철검', '정련된 강철검', '명장의 철검', '이름난 철검', '전설의 철검'],
  s06: ['무덤지기의 삽', '날 세운 삽', '망자의 삽', '묘지기의 낫삽', '저승의 삽', '전설의 망자 삽'],
};
const TITLE = ['', '', ' · 명품', ' · 명검', ' · 보검', ' · 신검'];
export function swordName(s) {
  const def = SWORD_BY_ID[s.id] || BASE_SWORD, st = Math.min(5, Math.floor((s.lv || 0) / 5));
  if (def.id === 'base') return def.name;
  return NAME_STAGES[def.id] ? NAME_STAGES[def.id][st] : def.name + TITLE[st];
}
export const SWORD_BY_ID = Object.fromEntries([BASE_SWORD, ...SWORDS, ...PREMIUM].map((s) => [s.id, s]));
// 각성: 등급 가중치로 30종 중 하나
export function awaken(rnd) {
  const sum = SWORDS.reduce((a, s) => a + GRADES[s.grade].w, 0);
  let r = rnd() * sum;
  for (const s of SWORDS) if ((r -= GRADES[s.grade].w) <= 0) return s.id;
  return SWORDS[0].id;
}

// 강화 확률(%). +0 기준 영상 수치(손상 12.5 / 유지 20.8 / 성공 58.4 / 대성공 8.3)에서 시작
// 신내림 중에는 파괴가 유지로 바뀐다
export function odds(level, divine = false) {
  // 난이도 상향: 강화가 오를수록 파괴·손상이 가파르게 늘고, 대성공은 드물어진다
  let destroy = level < 2 ? 0 : Math.min(45, Math.pow(level - 1, 1.35) * 1.1);
  const damage = level < 1 ? 12.5 : Math.min(24, 12.5 + level * 0.4);
  const great = Math.max(1, 8.3 - level * 0.35);
  let keep = Math.max(8, 20.8 - level * 0.5);
  if (divine) { keep += destroy; destroy = 0; }
  const success = 100 - destroy - damage - keep - great;
  const r = (v) => Math.round(v * 10) / 10;
  return { destroy: r(destroy), damage: r(damage), keep: r(keep), success: r(success), great: r(great) };
}
// 0~100 사이 주사위 값 → 결과
export function outcomeOf(r, level, divine = false) {
  const o = odds(level, divine);
  if (r < o.destroy) return 'destroy';
  if (r < o.destroy + o.damage) return 'damage';
  if (r < o.destroy + o.damage + o.keep) return 'keep';
  if (r < o.destroy + o.damage + o.keep + o.success) return 'success';
  return 'great';
}
// 단계 변화. 신내림 중: 성공 +2~4, 대성공 +4~5
export function levelGain(outcome, divine, rnd) {
  if (outcome === 'damage') return -1;
  if (outcome === 'success') return divine ? 2 + Math.floor(rnd() * 3) : 1;
  if (outcome === 'great') return divine ? 4 + Math.floor(rnd() * 2) : 2;
  return 0;
}
export const OUTCOME_NAME = { destroy: '파괴', damage: '손상', keep: '유지', success: '성공', great: '대성공', awaken: '각성' };

export const swordValue = (s) => Math.round(SWORD_BY_ID[s.id].base * 1.25 ** s.lv); // 고강화 가치 폭증 완화
export const attackPower = (s) => Math.round((8 + SWORD_BY_ID[s.id].base / 100) * 1.18 ** s.lv);
export const maxHp = (s) => 100 + s.lv * 20 + (SWORD_BY_ID[s.id].premium ? 150 : 0);

// ── 스킬: 검마다 4개, 처음부터 전부 열림. 강화 구간을 넘을 때마다 같은 스킬이 리워크(더 강하고 화려하게) ──
export const TIERS = [
  { min: 0, max: 3, name: '견습' },
  { min: 4, max: 5, name: '숙련' },
  { min: 6, max: 10, name: '달인' },
  { min: 11, max: 30, name: '검성' },
];
export const tierOf = (lv) => Math.max(0, TIERS.findIndex((t) => lv >= t.min && lv <= t.max));
export const BASIC = { key: 'basic', name: '기본 공격', mult: 1, cd: 0.6, range: 3, vfx: 'swing' };
// SKILLS[칸][구간]
export const SKILLS = [
  [ // 1: 단일 근접
    { name: '베기', mult: 1.6, cd: 2, range: 3, vfx: 'slash' },
    { name: '쌍월 베기', mult: 2.3, cd: 2, range: 3.2, vfx: 'slash' },
    { name: '초승달 참격', mult: 3.2, cd: 2, range: 3.6, vfx: 'crescent' },
    { name: '천월참', mult: 4.6, cd: 2, range: 4.2, vfx: 'crescent' },
  ],
  [ // 2: 원거리 직선
    { name: '찌르기', mult: 2.0, cd: 4, range: 4.5, vfx: 'thrust' },
    { name: '관통 찌르기', mult: 2.8, cd: 4, range: 7, vfx: 'thrust' },
    { name: '검기 발사', mult: 3.6, cd: 5, range: 12, vfx: 'wave' },
    { name: '섬광일섬', mult: 6.5, cd: 6, range: 16, vfx: 'beam' },
  ],
  [ // 3: 광역
    { name: '회전베기', mult: 1.3, cd: 6, range: 3, aoe: 3.5, vfx: 'spin' },
    { name: '회오리 베기', mult: 1.8, cd: 6, range: 3, aoe: 4.5, vfx: 'spin' },
    { name: '대지 가르기', mult: 2.6, cd: 7, range: 3, aoe: 6, vfx: 'quake' },
    { name: '천붕지열', mult: 3.8, cd: 8, range: 3, aoe: 8, vfx: 'quake' },
  ],
  [ // 4: 회복 → 각성
    { name: '숨 고르기', heal: 0.25, cd: 12, vfx: 'heal' },
    { name: '수호의 맹세', heal: 0.4, cd: 14, vfx: 'heal' },
    { name: '검혼 해방', mult: 4, heal: 0.2, cd: 18, range: 3, aoe: 5, vfx: 'burst' },
    { name: '검성 각성', scale: true, heal: 0.3, cd: 24, range: 3, aoe: 7, vfx: 'burst' },
  ],
];
const PREMIUM_TIER = ['', '진 ', '극 ', '신 '];
export function skillsFor(s) {
  const def = SWORD_BY_ID[s.id] || BASE_SWORD, t = tierOf(s.lv), el = ELEMENTS[def.el];
  return SKILLS.map((tiers, i) => {
    const k = { ...tiers[t], slot: i + 1, tier: t, el: def.el };
    if (def.premium) { // 고급 검: 고유 이름 + 40% 더 강하고 연출이 웅장
      k.name = PREMIUM_TIER[t] + def.skills[i];
      if (k.mult) k.mult *= 1.4;
      if (k.aoe) k.aoe *= 1.2;
      k.grand = true;
    } else if (el.prefix && def.id !== 'base') k.name = `${el.prefix} ${k.name}`;
    return k;
  });
}

// ── 상점(진열장): 게임 하루마다 바뀌는 무작위 3품목 (모두 같음) ──
export const SHOP_POOL = [
  { k: 'orb', name: '수정구슬', price: ORB_PRICE, desc: '다음 강화 결과를 봄 · 주 6회' },
  { k: 'potion3', name: '체력 물약 3개', price: POTION_PRICE * 3 },
  { k: 'potion10', name: '체력 물약 10개', price: POTION_PRICE * 9 },
  { k: 'base', name: '기본검', price: 2500, desc: '바닥에 놓아 드림' },
  { k: 'guard', name: '수호 부적', price: 6000, desc: '파괴 1회를 막음' },
  { k: 'whet', name: '숫돌', price: 1500, desc: '손상 1회를 막음' },
  { k: 'luck', name: '행운 부적', price: 3000, desc: '신내림 눈금 +5' },
];
// ── 사신 상인: 게임 시간 3일마다 방문. 고급 검은 여기서만, 낮은 확률 ──
export const REAPER_POOL = [
  { k: 'guard3', name: '수호 부적 3장', price: 15000 },
  { k: 'divine', name: '신내림 두루마리', price: 12000, desc: '즉시 신내림' },
  { k: 'potion20', name: '체력 물약 20개', price: 5000 },
  { k: 'base3', name: '기본검 3자루', price: 6000 },
];
export const isReaperDay = (day) => day % REAPER_EVERY === 0;
function pickN(pool, n, rnd) {
  const a = [...pool];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, n);
}
export const shopFor = (day) => pickN(SHOP_POOL, 3, mulberry32(day * 7919 + 13));
export function reaperFor(day) {
  if (!isReaperDay(day)) return [];
  const rnd = mulberry32(day * 104729 + 7), items = pickN(REAPER_POOL, 3, rnd);
  if (rnd() < 0.25) { // 25% 확률로 고급 검 하나가 진열됨
    const p = PREMIUM[Math.floor(rnd() * PREMIUM.length)];
    items[1] = { k: 'premium', id: p.id, name: p.name, price: 180000, desc: '신화 등급 · 고급 검' };
  }
  return items;
}

// ── 섬 몬스터: 바깥(초원) → 안쪽(보스)으로 갈수록 강해짐 ──
export const MONSTERS = {
  skel: { name: '해골 병사', hp: 70, atk: 5, gold: 10, drop: 0.02, rMin: 68, rMax: 82, count: 14, respawn: 15, radius: 0.8 },
  wolf: { name: '회색 늑대', hp: 260, atk: 14, gold: 50, drop: 0.05, rMin: 51, rMax: 64, count: 10, respawn: 25, radius: 0.9 },
  golem: { name: '바위 골렘', hp: 1600, atk: 45, gold: 300, drop: 0.12, rMin: 33, rMax: 46, count: 6, respawn: 45, radius: 1.4 },
  boss: { name: '심연의 대장장이', hp: 60000, atk: 160, gold: 15000, drop: 1, rMin: 0, rMax: 0, count: 1, respawn: 600, radius: 3 },
};
export const ZONES = [
  { r: 29, name: '콜로세움 · 결투장 · 보스' },
  { r: 49, name: '바위 언덕 · 골렘' },
  { r: 66, name: '늑대 숲 · 늑대' },
  { r: 89, name: '바깥 초원 · 슬라임' },
  { r: 999, name: '다리 · 안전 구역' },
];
export const ARENA = { inner: 20, outer: 28, gates: 4, gateHalf: 0.17 };

// ── 작업실 안 위치 (서버가 바닥 검 위치를 검사할 때도 씀) ──
export const ROOM = { w: 4, d: 3.5, throwFrom: { x: -3.6, z: 0 } };

export function newPlayer(id, name) {
  return {
    id, name, gold: 500, debt: 0, strikes: 0, quota: START_QUOTA, round: 1,
    swords: [], su: 0, equip: null, lastDay: 0, hits: 0, divineUntil: 0,
    orb: null, potions: 3, guard: 0, whet: 0, bought: { day: 0, shop: [], reaper: [] },
    dex: {}, kills: 0, deaths: 0, slot: -1, pvp: { points: 0, kills: 0, deaths: 0 },
  };
}
// 예전 저장 데이터를 새 형식으로
export function upgradePlayer(p) {
  if ('orbs' in p) { p.orb = p.orbs > 0 ? { charges: ORB_CHARGES, week: weekId() } : null; delete p.orbs; }
  if (!Array.isArray(p.swords)) {
    p.swords = [];
    p.su = 0;
    if (p.sword && p.sword.id !== 's01' && p.sword.id !== 's02') p.swords.push({ u: ++p.su, id: p.sword.id, lv: p.sword.level || 0, loc: 'anvil' });
    delete p.sword; delete p.sn; delete p.swordsLeft; delete p.submitted; delete p.next; delete p.best;
    p.quota = Math.min(p.quota || START_QUOTA, START_QUOTA * 4);
  }
  if (Array.isArray(p.dex)) p.dex = Object.fromEntries(p.dex.filter((id) => SWORD_BY_ID[id]).map((id) => [id, 0]));
  p.lastDay ??= 0; p.hits ??= 0; p.divineUntil ??= 0; p.equip ??= null; p.guard ??= 0; p.whet ??= 0;
  p.bought ??= { day: 0, shop: [], reaper: [] };
  p.potions ??= 3; p.pvp ??= { points: 0, kills: 0, deaths: 0 };
  return p;
}
// 이번 주 충전 반영
export function refreshOrb(p, now = Date.now()) {
  if (p.orb && p.orb.week !== weekId(now)) { p.orb.week = weekId(now); p.orb.charges = ORB_CHARGES; return true; }
  return false;
}
// 섬에 들고 나가는 검: 장착한 검 → 없으면 방 안에서 가장 센 검 → 없으면 맨손 대신 기본검
export function equippedOf(p) {
  const eq = p.swords.find((s) => s.u === p.equip);
  if (eq) return eq;
  const best = [...p.swords].sort((a, b) => attackPower(b) - attackPower(a))[0];
  return best || { u: 0, id: 'base', lv: 0 };
}

export function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
