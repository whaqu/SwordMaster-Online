// SwordMaster Online 서버
// - 정적 파일(public/)은 Cloudflare Assets가 서빙
// - /ws 는 Durable Object "Island" 하나(섬 1개)로 연결 → 접속, 강화 판정, 전투 판정, 저장을 모두 여기서 처리
// - 원칙: 확률/전투/골드는 전부 서버가 결정한다. 클라이언트는 화면만 그린다.
import { DurableObject } from 'cloudflare:workers';
import * as D from '../public/js/data.js';

const json = (o) => JSON.stringify(o);
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
const r2 = (v) => Math.round(v * 100) / 100;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));
// 비밀번호는 원문을 저장하지 않고 PBKDF2(SHA-256) 해시만 저장
async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 10000 }, key, 256));
}
const sameStr = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
const ID_RE = /^[가-힣A-Za-z0-9_]{2,12}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('WebSocket only', { status: 426 });
      return env.ISLAND.get(env.ISLAND.idFromName('island-1')).fetch(req);
    }
    // 로그인 유지 쿠키: 로그인 성공 후 클라이언트가 세션 토큰을 보내면 HttpOnly 쿠키로 심는다 (30일)
    if (url.pathname === '/api/session') {
      const secure = url.protocol === 'https:' ? '; Secure' : '';
      if (req.method === 'POST') {
        const { token } = await req.json().catch(() => ({}));
        if (!/^[0-9a-f]{48}$/.test(token || '')) return new Response('bad', { status: 400 });
        return new Response('ok', { headers: { 'Set-Cookie': `smo_s=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000${secure}` } });
      }
      if (req.method === 'DELETE') return new Response('ok', { headers: { 'Set-Cookie': `smo_s=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}` } });
      return new Response('method', { status: 405 });
    }
    return env.ASSETS.fetch(req);
  },
};

function spawnMonsters() {
  const rnd = D.mulberry32(1234), list = [];
  let n = 0;
  for (const [type, def] of Object.entries(D.MONSTERS)) {
    for (let i = 0; i < def.count; i++) {
      const r = def.rMax ? def.rMin + rnd() * (def.rMax - def.rMin) : 0, a = rnd() * Math.PI * 2;
      list.push({ id: 'm' + n++, type, x: r2(Math.cos(a) * r), z: r2(Math.sin(a) * r), hp: def.hp, max: def.hp, dead: false, respawnAt: 0 });
    }
  }
  return list;
}

export class Island extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec('CREATE TABLE IF NOT EXISTS players (id TEXT PRIMARY KEY, name TEXT, data TEXT NOT NULL, updated INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS logs (ts INTEGER, pid TEXT, kind TEXT, info TEXT)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS accounts (user TEXT PRIMARY KEY COLLATE NOCASE, salt TEXT, hash TEXT, pid TEXT, created INTEGER)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, pid TEXT, created INTEGER)');
    this.tries = new Map(); // ws → 로그인 시도 횟수
    // 클라이언트의 'ping'은 DO를 깨우지 않고 런타임이 바로 'pong'으로 응답 (비용 절약)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    this.cache = new Map(); // pid → player
    this.hp = new Map(); // pid → {hp, at, hit}  (메모리만, DB 저장 안 함)
    this.cd = new Map(); // pid:slot → 쿨다운 끝 시각
    this.rate = new Map(); // ws → 초당 메시지 수
    this.lastHit = new Map(); // pid → 마지막 망치질 시각
    this.mons = new Map(spawnMonsters().map((m) => [m.id, m]));
  }

  async fetch(req) {
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    const ck = /(?:^|;\s*)smo_s=([0-9a-f]{48})/.exec(req.headers.get('Cookie') || '')?.[1] || null;
    server.serializeAttachment({ pid: null, ck });
    return new Response(null, { status: 101, webSocket: client });
  }

  // ── 공용 헬퍼 ──
  att(ws) { try { return ws.deserializeAttachment() || {}; } catch { return {}; } }
  put(ws, a) { ws.serializeAttachment(a); }
  send(ws, o) { try { ws.send(json(o)); } catch {} }
  sockets(filter) { return this.ctx.getWebSockets().filter((w) => w.readyState === 1 && filter(this.att(w), w)); }
  player(pid) {
    let p = this.cache.get(pid);
    if (!p) {
      const row = this.sql.exec('SELECT data FROM players WHERE id = ?', pid).toArray()[0];
      if (row) { p = D.upgradePlayer(JSON.parse(row.data)); this.cache.set(pid, p); }
    }
    return p || null;
  }
  save(p) {
    this.sql.exec(
      'INSERT INTO players (id, name, data, updated) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, updated = excluded.updated',
      p.id, p.name, json(p), Date.now(),
    );
    this.cache.set(p.id, p);
  }
  log(pid, kind, info) { this.sql.exec('INSERT INTO logs VALUES (?, ?, ?, ?)', Date.now(), pid, kind, json(info ?? null)); }
  // 클라이언트에 보낼 내 정보. 미리 굴려 둔 다음 강화 주사위(next)는 절대 보내지 않는다
  sendState(ws, p) {
    const now = Date.now();
    if (D.refreshOrb(p, now)) this.save(p);
    const { next, ...rest } = p, an = this.anvil(p), day = D.gameDay(now);
    const oracle = an && next && next.key === this.swordKey(an) && next.seen ? D.outcomeOf(next.r, an.lv, now < p.divineUntil) : null;
    const eq = D.equippedOf(p);
    this.send(ws, {
      t: 'state', now, me: {
        ...rest, oracle, eq, divineLeft: Math.max(0, p.divineUntil - now), duelLv: D.duelLevel(p.pvp.points),
        hp: this.getHp(p, now), maxHp: D.maxHp(eq), day, shop: D.shopFor(day), reaper: D.reaperFor(day),
      },
    });
  }
  anvil(p) { return p.swords.find((x) => x.loc === 'anvil'); }
  swordKey(s) { return s.u + ':' + s.id + ':' + s.lv; }
  income(p, amount) {
    if (p.debt > 0) { const pay = Math.min(p.debt, Math.floor(amount * 0.3)); p.debt -= pay; amount -= pay; }
    p.gold += amount;
  }
  // 바닥에 검 하나 놓기 (창문 앞 무작위 위치)
  dropSword(p, id, near = D.ROOM.throwFrom) {
    if (p.swords.length >= D.ROOM_CAP) return null;
    const s = { u: ++p.su, id, lv: 0, loc: 'floor', x: r2(near.x + 0.9 + rand() * 1.6), z: r2(near.z + (rand() - 0.5) * 2.4), r: r2(rand() * Math.PI * 2) };
    p.swords.push(s);
    return s;
  }
  // 게임 하루가 지날 때마다 창문에서 기본검 3자루를 던져 준다 (접속하지 않은 날 몫도 방 수용량까지)
  throwDaily(ws, p) {
    const day = D.gameDay(Date.now());
    if (p.lastDay >= day) return;
    const days = p.lastDay ? day - p.lastDay : 1, n = Math.min(days * D.DAILY_SWORDS, D.ROOM_CAP - p.swords.length);
    p.lastDay = day;
    const us = [];
    for (let i = 0; i < n; i++) { const s = this.dropSword(p, 'base'); if (s) us.push(s.u); }
    this.save(p);
    if (us.length) this.send(ws, { t: 'thrown', us });
  }

  // ── 메시지 처리 ──
  async webSocketMessage(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 600) return;
    const now = Date.now(), r = this.rate.get(ws) || { n: 0, t: now };
    if (now - r.t > 1000) { r.n = 0; r.t = now; }
    this.rate.set(ws, r);
    if (++r.n > 40) return;
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (m.t === 'hello') return this.resume(ws, m);
    if (m.t === 'login' || m.t === 'register') return this.auth(ws, m);
    const a = this.att(ws);
    if (!a.pid || a.gone) return;
    const p = this.player(a.pid);
    if (!p) return;
    switch (m.t) {
      case 'enhance': return this.enhance(ws, p);
      case 'place': return this.place(ws, p, m);
      case 'bell': return this.bell(ws, p);
      case 'equip': return this.equip(ws, p, m);
      case 'day': this.throwDaily(ws, p); return this.sendState(ws, p);
      case 'buy': return this.buy(ws, p, m);
      case 'gaze': return this.gaze(ws, p);
      case 'potion': if (a.scene === 'island') this.potion(ws, a, p); return;
      case 'repay': return this.repay(ws, p, m);
      case 'scene': return this.scene(ws, a, p, m);
      case 'move': if (a.scene === 'island' && this.move(ws, a, m)) this.relay(ws, a); return;
      case 'attack': if (a.scene === 'island') this.attack(ws, a, p, m); return;
      case 'mons': if (a.scene === 'island') this.send(ws, { t: 'mons', list: this.monList() }); return;
      case 'devtools': return this.devtools(ws, p, m);
      case 'logout':
        this.sql.exec('DELETE FROM sessions WHERE pid = ?', p.id);
        this.cleanup(ws);
        return ws.close(4005, 'logout');
    }
  }

  // ── 계정: 아이디 + 비밀번호. 다른 기기에서 로그인하면 기존 기기는 로그아웃 ──
  async auth(ws, m) {
    const n = (this.tries.get(ws) || 0) + 1;
    this.tries.set(ws, n);
    if (n > 8) { this.send(ws, { t: 'auth_fail', msg: '시도가 너무 많습니다. 잠시 후 다시 해 주세요' }); return ws.close(4004, 'too many'); }
    const user = String(m.user || '').trim(), pass = String(m.pass || '');
    if (!ID_RE.test(user)) return this.send(ws, { t: 'auth_fail', msg: '아이디는 한글·영문·숫자 2~12자입니다' });
    if (pass.length < 4 || pass.length > 64) return this.send(ws, { t: 'auth_fail', msg: '비밀번호는 4자 이상입니다' });
    let acc = this.sql.exec('SELECT * FROM accounts WHERE user = ?', user).toArray()[0];
    if (m.t === 'register') {
      if (acc) return this.send(ws, { t: 'auth_fail', msg: '이미 있는 아이디입니다' });
      const salt = randHex(16);
      acc = { user, salt, hash: await hashPw(pass, salt), pid: crypto.randomUUID() };
      this.sql.exec('INSERT INTO accounts VALUES (?, ?, ?, ?, ?)', acc.user, acc.salt, acc.hash, acc.pid, Date.now());
    } else if (!acc || !sameStr(await hashPw(pass, acc.salt), acc.hash)) {
      return this.send(ws, { t: 'auth_fail', msg: '아이디 또는 비밀번호가 틀렸습니다' });
    }
    // 새 세션 발급 + 같은 계정의 기존 세션·접속 모두 끊기
    const token = randHex(24);
    this.sql.exec('DELETE FROM sessions WHERE pid = ?', acc.pid);
    this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', token, acc.pid, Date.now());
    this.send(ws, { t: 'auth', token, user: acc.user });
    this.enter(ws, acc.pid, acc.user);
  }
  resume(ws, m) {
    const token = String(m.token || this.att(ws).ck || '');
    const row = this.sql.exec('SELECT s.pid, a.user FROM sessions s JOIN accounts a ON a.pid = s.pid WHERE s.token = ?', token).toArray()[0];
    if (!row) return this.send(ws, { t: 'auth_fail', msg: '' });
    this.enter(ws, row.pid, row.user);
  }
  enter(ws, pid, name) {
    for (const w of this.sockets((x, w2) => x.pid === pid && w2 !== ws)) { this.send(w, { t: 'dup' }); this.cleanup(w); w.close(4002, 'dup'); }
    const p = this.player(pid) || D.newPlayer(pid, name);
    p.name = name;
    const used = new Set(this.sockets((x, w2) => x.pid && !x.gone && w2 !== ws).map((w2) => this.att(w2).slot));
    let slot = p.slot >= 0 && !used.has(p.slot) ? p.slot : -1;
    if (slot < 0) for (let i = 0; i < D.WORLD.slots; i++) if (!used.has(i)) { slot = i; break; }
    if (slot < 0) { this.send(ws, { t: 'full' }); return ws.close(4003, 'full'); }
    p.slot = slot;
    this.save(p);
    this.put(ws, { pid, slot, scene: 'workshop', x: 0, y: 0, z: 0, ry: 0, t: 0 });
    this.sendState(ws, p);
    this.throwDaily(ws, p);
    this.sendState(ws, p);
    this.broadcastSlots();
  }

  broadcastSlots() {
    const slots = Array(D.WORLD.slots).fill(null);
    const socks = this.sockets((x) => x.pid && !x.gone);
    for (const w of socks) {
      const x = this.att(w), p = this.player(x.pid);
      if (p) slots[x.slot] = { name: p.name, sword: D.equippedOf(p), lv: D.duelLevel(p.pvp.points) };
    }
    const msg = json({ t: 'slots', slots });
    for (const w of socks) try { w.send(msg); } catch {}
  }

  // ── 작업실: 강화 / 검 옮기기 / 상납(종) / 상점 / 빚 ──
  enhance(ws, p) {
    const s = this.anvil(p), now = Date.now();
    if (!s) return this.send(ws, { t: 'err', msg: '강화대에 검이 없습니다' });
    if (s.lv >= D.MAX_LEVEL) return this.send(ws, { t: 'err', msg: '이미 최대 강화입니다' });
    const divine = now < p.divineUntil;
    if (now - (this.lastHit.get(p.id) || 0) < (divine ? 140 : 320)) return; // 망치질 간격 (신내림 중엔 더 빠르게)
    this.lastHit.set(p.id, now);
    const before = { u: s.u, id: s.id, lv: s.lv }, res = { t: 'enhance', before, divine };
    if (s.id === 'base') { // 기본검 첫 망치질 = 각성 (실패 없음)
      s.id = D.awaken(rand);
      s.lv = 0;
      res.outcome = 'awaken';
    } else {
      // 수정구슬로 미리 본 결과가 있으면 그 주사위를 그대로 쓴다 (예언은 반드시 맞는다)
      const r = p.next && p.next.key === this.swordKey(s) ? p.next.r : rand() * 100;
      let outcome = D.outcomeOf(r, s.lv, divine);
      if (outcome === 'destroy' && p.guard > 0) { p.guard--; outcome = 'keep'; res.saved = '수호 부적'; }
      if (outcome === 'damage' && p.whet > 0) { p.whet--; outcome = 'keep'; res.saved = '숫돌'; }
      res.outcome = outcome;
      if (outcome === 'destroy') {
        p.swords = p.swords.filter((x) => x !== s);
        if (p.equip === s.u) p.equip = null;
      } else s.lv = Math.max(0, Math.min(D.MAX_LEVEL, s.lv + D.levelGain(outcome, divine, rand)));
    }
    delete p.next;
    // 신내림 눈금: 신내림 중이 아닐 때 망치질 10번마다
    if (!divine && ++p.hits >= D.DIVINE_EVERY) { p.hits = 0; p.divineUntil = now + D.DIVINE_MS; res.divineStart = true; }
    if (res.outcome !== 'destroy') {
      res.after = { u: s.u, id: s.id, lv: s.lv };
      if ((p.dex[s.id] ?? -1) < s.lv) { if (p.dex[s.id] === undefined) res.newDex = s.id; p.dex[s.id] = s.lv; }
      if (s.lv >= 20 && s.lv > before.lv) this.log(p.id, 'enhance', { before, after: res.after });
    }
    const us = []; // 상납하면 기본검 3자루를 다시 던져 준다
    for (let i = 0; i < D.DAILY_SWORDS; i++) { const s = this.dropSword(p, 'base'); if (s) us.push(s.u); }
    this.save(p);
    this.send(ws, res);
    if (us.length) this.send(ws, { t: 'thrown', us });
    this.sendState(ws, p);
    this.broadcastSlots();
  }

  // 검 옮기기: 바닥 / 벽 진열대(3칸) / 강화대(1) / 상납대(6)
  place(ws, p, m) {
    const s = p.swords.find((x) => x.u === (m.u | 0));
    if (!s) return;
    const to = m.to, ok = () => { this.save(p); this.sendState(ws, p); };
    if (to === 'anvil') {
      const cur = this.anvil(p);
      if (cur && cur !== s) return this.send(ws, { t: 'err', msg: '강화대에 이미 검이 있습니다' });
      Object.assign(s, { loc: 'anvil' });
    } else if (to === 'rack') {
      const slot = m.s | 0;
      if (slot < 0 || slot >= D.RACK_SLOTS) return;
      if (p.swords.some((x) => x !== s && x.loc === 'rack' && x.s === slot)) return this.send(ws, { t: 'err', msg: '그 칸에는 이미 검이 있습니다' });
      Object.assign(s, { loc: 'rack', s: slot });
    } else if (to === 'altar') {
      if (s.id === 'base') return this.send(ws, { t: 'err', msg: '기본검은 상납할 수 없습니다 · 먼저 망치질로 각성시키세요' });
      if (s.loc !== 'altar' && p.swords.filter((x) => x.loc === 'altar').length >= D.ALTAR_CAP) return this.send(ws, { t: 'err', msg: '상납대가 꽉 찼습니다' });
      Object.assign(s, { loc: 'altar' });
    } else if (to === 'floor') {
      const x = Math.max(-D.ROOM.w + 0.4, Math.min(D.ROOM.w - 0.4, +m.x || 0)), z = Math.max(-D.ROOM.d + 0.4, Math.min(D.ROOM.d - 0.4, +m.z || 0));
      Object.assign(s, { loc: 'floor', x: r2(x), z: r2(z), r: r2(+m.r || 0) });
    } else return;
    if (to !== 'anvil' && p.next && p.next.key === this.swordKey(s)) delete p.next;
    ok();
  }

  equip(ws, p, m) {
    const s = p.swords.find((x) => x.u === (m.u | 0));
    p.equip = s ? s.u : null;
    this.save(p);
    this.sendState(ws, p);
    this.broadcastSlots();
  }

  // 종: 상납대 위 검 전부를 한꺼번에 상납. 요구 가치를 넘긴 만큼 골드로 / 모자라면 실패 X (3번이면 모자란 만큼 빚)
  bell(ws, p) {
    const list = p.swords.filter((x) => x.loc === 'altar');
    if (!list.length) return this.send(ws, { t: 'err', msg: '상납대에 올린 검이 없습니다' });
    const value = list.reduce((a, x) => a + D.swordValue(x), 0), res = { t: 'submit', value, count: list.length, quota: p.quota };
    p.swords = p.swords.filter((x) => x.loc !== 'altar');
    if (list.some((x) => x.u === p.equip)) p.equip = null;
    if (value >= p.quota) {
      const reward = Math.floor((value - p.quota) * 0.3); // 넘친 가치의 30%만 골드로
      this.income(p, reward);
      Object.assign(res, { clear: true, reward, round: p.round });
      p.round++;
      p.quota = Math.round(Math.max(p.quota * 1.6, value * 1.2) / 100) * 100; // 다음 요구 가치는 이번 상납보다 커짐 → 큰 차익은 한 번뿐
    } else {
      p.strikes++;
      Object.assign(res, { fail: true, short: p.quota - value });
      if (p.strikes >= D.MAX_STRIKES) { p.debt += res.short; res.debt = res.short; p.strikes = 0; }
    }
    this.save(p);
    this.send(ws, res);
    this.sendState(ws, p);
    this.broadcastSlots();
  }

  // 상점(매일 3품목) / 사신 상인(3일마다). 품목마다 하루 한 번
  buy(ws, p, m) {
    const day = D.gameDay(Date.now()), src = m.src === 'reaper' ? 'reaper' : 'shop', i = m.i | 0;
    const list = src === 'reaper' ? D.reaperFor(day) : D.shopFor(day), it = list[i];
    if (!it) return this.send(ws, { t: 'err', msg: src === 'reaper' ? '사신 상인이 오지 않는 날입니다' : '없는 물건입니다' });
    if (p.bought.day !== day) p.bought = { day, shop: [], reaper: [] };
    if (p.bought[src].includes(i)) return this.send(ws, { t: 'err', msg: '오늘은 이미 산 물건입니다' });
    if (it.k === 'orb' && p.orb) return this.send(ws, { t: 'err', msg: '이미 수정구슬을 가지고 있습니다' });
    const room = { base: 1, base3: 3, premium: 1 }[it.k];
    if (room && p.swords.length + room > D.ROOM_CAP) return this.send(ws, { t: 'err', msg: '방에 검이 너무 많습니다' });
    if (p.gold < it.price) return this.send(ws, { t: 'err', msg: '골드가 부족합니다' });
    p.gold -= it.price;
    p.bought[src].push(i);
    const near = src === 'reaper' ? { x: 1.2, z: 1.6 } : { x: 1.6, z: -0.6 }, us = [];
    switch (it.k) {
      case 'orb': p.orb = { charges: D.ORB_CHARGES, week: D.weekId() }; break;
      case 'potion3': p.potions += 3; break;
      case 'potion10': p.potions += 10; break;
      case 'potion20': p.potions += 20; break;
      case 'guard': p.guard += 1; break;
      case 'guard3': p.guard += 3; break;
      case 'whet': p.whet += 1; break;
      case 'luck': p.hits = Math.min(D.DIVINE_EVERY - 1, p.hits + 5); break;
      case 'divine': p.divineUntil = Date.now() + D.DIVINE_MS; p.hits = 0; break;
      case 'base': case 'base3': for (let k = 0; k < room; k++) us.push(this.dropSword(p, 'base', near)?.u); break;
      case 'premium': us.push(this.dropSword(p, it.id, near)?.u); p.dex[it.id] ??= 0; break;
    }
    this.save(p);
    this.send(ws, { t: 'toast', msg: `${it.name} 구매` });
    if (us.length) this.send(ws, { t: 'bought', us: us.filter(Boolean), src });
    this.sendState(ws, p);
  }

  // 수정구슬 들여다보기: 강화대 위 검의 다음 강화 결과를 미리 굴려서 보여 준다
  gaze(ws, p) {
    D.refreshOrb(p);
    const s = this.anvil(p), divine = Date.now() < p.divineUntil;
    if (!p.orb) return this.send(ws, { t: 'err', msg: '수정구슬이 없습니다' });
    if (p.orb.charges <= 0) return this.send(ws, { t: 'err', msg: '구슬이 탁해졌습니다 · 월요일에 다시 맑아집니다' });
    if (!s) return this.send(ws, { t: 'err', msg: '강화대에 검을 올려 두세요' });
    if (s.id === 'base') return this.send(ws, { t: 'err', msg: '기본검은 첫 망치질에 반드시 각성합니다' });
    if (s.lv >= D.MAX_LEVEL) return this.send(ws, { t: 'err', msg: '최대 강화라 볼 것이 없습니다' });
    const key = this.swordKey(s);
    if (p.next?.key === key && p.next.seen) return this.send(ws, { t: 'oracle', outcome: D.outcomeOf(p.next.r, s.lv, divine), again: true });
    if (p.next?.key !== key) p.next = { key, r: rand() * 100 };
    p.next.seen = true;
    p.orb.charges--;
    this.save(p);
    this.send(ws, { t: 'oracle', outcome: D.outcomeOf(p.next.r, s.lv, divine), charges: p.orb.charges });
    this.sendState(ws, p);
  }

  potion(ws, a, p) {
    const now = Date.now(), key = p.id + ':potion';
    if (p.potions <= 0) return this.send(ws, { t: 'err', msg: '체력 물약이 없습니다' });
    if (now < (this.cd.get(key) || 0)) return;
    this.cd.set(key, now + 8000);
    const max = D.maxHp(D.equippedOf(p)), hp = Math.min(max, this.getHp(p, now) + max * 0.5);
    Object.assign(this.hp.get(p.id), { hp, at: now });
    p.potions--;
    this.save(p);
    this.send(ws, { t: 'hit', s: -1, targets: [], hp: Math.round(hp), max, heal: true });
    this.sendState(ws, p);
  }

  repay(ws, p, m) {
    const amt = Math.min(p.debt, p.gold, Math.max(0, Math.floor(+m.amount || 0)));
    if (!amt) return this.send(ws, { t: 'err', msg: '갚을 수 있는 금액이 없습니다' });
    p.gold -= amt;
    p.debt -= amt;
    this.save(p);
    this.send(ws, { t: 'toast', msg: `빚 ${amt.toLocaleString('ko-KR')}G 상환` });
    this.sendState(ws, p);
  }

  // ── 섬 ──
  scene(ws, a, p, m) {
    if (m.scene === 'island' && a.scene !== 'island') {
      const sp = D.spawnPoint(a.slot);
      Object.assign(a, { scene: 'island', x: sp.x, y: 0, z: sp.z, ry: sp.ry, t: Date.now(), spawn: Date.now() });
      this.put(ws, a);
      const others = this.sockets((x, w) => x.scene === 'island' && !x.gone && w !== ws);
      this.send(ws, { t: 'island', now: Date.now(), you: sp, peers: others.map((w) => this.peer(w)), monsters: this.monList(), hp: this.getHp(p, Date.now()), maxHp: D.maxHp(D.equippedOf(p)) });
      const msg = json({ t: 'join', p: this.peer(ws) });
      for (const w of others) try { w.send(msg); } catch {}
    } else if (m.scene === 'workshop' && a.scene === 'island') {
      a.scene = 'workshop';
      this.put(ws, a);
      this.toIsland({ t: 'leave', id: 'p' + a.slot }, ws);
    }
  }
  // 다른 유저에게는 pid(로그인 키 역할)를 절대 보내지 않고 슬롯 번호로만 식별
  peer(w) {
    const a = this.att(w), p = this.player(a.pid);
    return { id: 'p' + a.slot, name: p?.name, slot: a.slot, x: r2(a.x), y: r2(a.y), z: r2(a.z), ry: r2(a.ry), sword: p && D.equippedOf(p), lv: D.duelLevel(p?.pvp?.points), hp: p ? this.getHp(p, Date.now()) : 0, max: p ? D.maxHp(D.equippedOf(p)) : 1 };
  }
  toIsland(o, except) {
    const s = json(o);
    for (const w of this.sockets((x, w2) => x.scene === 'island' && !x.gone && w2 !== except)) try { w.send(s); } catch {}
  }
  relay(ws, a) { this.toIsland({ t: 'pos', id: 'p' + a.slot, x: r2(a.x), y: r2(a.y), z: r2(a.z), ry: r2(a.ry) }, ws); }

  move(ws, a, m) {
    const x = +m.x, z = +m.z, y = +m.y || 0, ry = +m.ry || 0;
    if (![x, z, y, ry].every(Number.isFinite)) return false;
    if (Math.hypot(x, z) > D.WORLD.bridgeOut + 3) return false;
    const now = Date.now(), dt = Math.max(0.05, (now - (a.t || now)) / 1000);
    if (a.t && Math.hypot(x - a.x, z - a.z) > 12 * dt + 3) { // 속도 핵 방지
      this.send(ws, { t: 'correct', x: a.x, z: a.z });
      return false;
    }
    Object.assign(a, { x, y, z, ry, t: now });
    this.put(ws, a);
    return true;
  }

  revive(m, now) { if (m.dead && now >= m.respawnAt) { m.dead = false; m.hp = m.max; } }
  monList() {
    const now = Date.now();
    return [...this.mons.values()].map((m) => { this.revive(m, now); return { id: m.id, type: m.type, x: m.x, z: m.z, hp: m.hp, max: m.max, dead: m.dead }; });
  }

  getHp(p, now) {
    const max = D.maxHp(D.equippedOf(p));
    let h = this.hp.get(p.id);
    if (!h) { h = { hp: max, at: now, hit: 0 }; this.hp.set(p.id, h); }
    const from = Math.max(h.at, h.hit + 5000); // 5초간 안 맞으면 초당 3% 회복
    if (now > from && h.hp < max) h.hp += ((now - from) / 1000) * max * 0.03;
    h.at = now;
    h.hp = Math.min(h.hp, max);
    return Math.round(h.hp);
  }

  // 섬 전체가 결투장: 몬스터와 다른 유저 모두 공격 가능 (다리·작업실 앞마당은 안전 구역, 부활 직후 3초 무적)
  safe(a, now) { return Math.hypot(a.x, a.z) > D.WORLD.islandR - 1 || now - (a.spawn || 0) < 3000; }
  attack(ws, a, p, m) {
    if (m.x !== undefined && this.move(ws, a, m)) this.relay(ws, a);
    const now = Date.now(), slot = m.s | 0;
    const eq = D.equippedOf(p), sk = slot === 0 ? D.BASIC : D.skillsFor(eq)[slot - 1];
    if (!sk) return;
    const key = p.id + ':' + slot;
    if (now < (this.cd.get(key) || 0) - 150) return; // 쿨다운 (네트워크 지연 150ms 허용)
    this.cd.set(key, now + sk.cd * 1000);
    const max = D.maxHp(eq);
    let hp = this.getHp(p, now);
    const h = this.hp.get(p.id);
    const fx = { t: 'fx', id: 'p' + a.slot, s: slot, vfx: sk.vfx, tier: sk.tier || 0, el: sk.el || 'none', grand: !!sk.grand, ry: a.ry };
    if (sk.heal) {
      hp = Math.min(max, hp + max * sk.heal);
      Object.assign(h, { hp, at: now });
      if (!sk.mult && !sk.scale) { // 회복만 하는 스킬
        this.send(ws, { t: 'hit', s: slot, targets: [], hp: Math.round(hp), max, heal: true });
        return this.toIsland(fx, ws);
      }
    }
    const dist = (o) => Math.hypot(o.x - a.x, o.z - a.z);
    for (const mo of this.mons.values()) this.revive(mo, now);
    const atk = D.attackPower(eq), mult = sk.scale ? (2 + eq.lv / 5) * (sk.grand ? 1.4 : 1) : sk.mult;
    const roll = () => { const crit = rand() < 0.1; return { crit, k: (0.9 + rand() * 0.2) * (crit ? 1.8 : 1) }; };

    // 몬스터
    let mtargets = [];
    if (sk.aoe) mtargets = [...this.mons.values()].filter((mo) => !mo.dead && dist(mo) <= sk.aoe + D.MONSTERS[mo.type].radius);
    else {
      const mo = this.mons.get(m.target);
      if (mo && !mo.dead && dist(mo) <= sk.range + D.MONSTERS[mo.type].radius + 1.5) mtargets = [mo];
    }
    // 유저 (결투)
    let ptargets = [];
    if (!this.safe(a, now)) {
      const cand = this.sockets((x, w) => x.scene === 'island' && !x.gone && w !== ws && !this.safe(x, now));
      if (sk.aoe) ptargets = cand.filter((w) => dist(this.att(w)) <= sk.aoe + 0.6);
      else if (typeof m.target === 'string' && m.target.startsWith('p')) {
        const w = cand.find((w2) => 'p' + this.att(w2).slot === m.target);
        if (w && dist(this.att(w)) <= sk.range + 0.6 + 1.5) ptargets = [w];
      }
    }

    const results = [];
    let gold = 0, taken = 0, changed = false;
    for (const mo of mtargets) {
      const def = D.MONSTERS[mo.type], r = roll(), dmg = Math.round(atk * mult * r.k);
      mo.hp = Math.max(0, mo.hp - dmg);
      if (mo.hp === 0) {
        mo.dead = true;
        mo.respawnAt = now + def.respawn * 1000;
        gold += Math.round(def.gold * (sk.gold || 1));
        if (rand() < def.drop) { p.potions++; results.push({ id: mo.id, drop: '체력 물약' }); }
        p.kills++;
        changed = true;
      } else if (dist(mo) <= 5 + def.radius) taken += Math.round(def.atk * (0.8 + rand() * 0.4)); // 반격
      results.push({ id: mo.id, dmg, crit: r.crit, hp: mo.hp, dead: mo.dead });
    }
    for (const w of ptargets) {
      const x = this.att(w), q = this.player(x.pid);
      if (!q) continue;
      const qmax = D.maxHp(D.equippedOf(q)), r = roll(), dmg = Math.round(atk * mult * r.k * 0.6); // 유저끼리는 60%
      let qhp = this.getHp(q, now) - dmg;
      const qh = this.hp.get(q.id);
      qh.hit = now;
      if (qhp <= 0) { // 처치!
        const lost = Math.floor(q.gold * 0.05), pts = D.KILL_POINTS + Math.max(0, D.equippedOf(q).lv - eq.lv) * 2;
        q.gold -= lost;
        q.pvp.deaths++;
        p.pvp.kills++;
        p.pvp.points += pts;
        gold += lost;
        changed = true;
        qhp = qmax;
        const sp = D.spawnPoint(x.slot);
        Object.assign(x, { x: sp.x, z: sp.z, ry: sp.ry, t: now, spawn: now });
        this.put(w, x);
        this.save(q);
        this.send(w, { t: 'dead', you: sp, lost, by: p.name });
        this.sendState(w, q);
        this.relay(w, x);
        this.toIsland({ t: 'feed', text: `${p.name} ⚔ ${q.name}  (+${pts}점)` });
        results.push({ id: 'p' + x.slot, dmg, crit: r.crit, hp: 0, dead: true, pts });
      } else {
        this.send(w, { t: 'hurt', hp: Math.round(qhp), max: qmax, by: p.name, dmg });
        results.push({ id: 'p' + x.slot, dmg, crit: r.crit, hp: Math.round(qhp), max: qmax });
      }
      Object.assign(qh, { hp: qhp, at: now });
    }

    if (taken) { hp -= taken; h.hit = now; }
    let dead = null;
    if (hp <= 0) {
      const lost = Math.floor(p.gold * 0.1);
      p.gold -= lost;
      p.deaths++;
      hp = max;
      changed = true;
      const sp = D.spawnPoint(a.slot);
      Object.assign(a, { x: sp.x, z: sp.z, ry: sp.ry, t: now, spawn: now });
      this.put(ws, a);
      dead = { you: sp, lost };
    }
    Object.assign(h, { hp, at: now });
    if (gold) this.income(p, gold);
    if (changed) { this.save(p); this.sendState(ws, p); }
    this.send(ws, { t: 'hit', s: slot, targets: results, taken, hp: Math.round(hp), max, gold, heal: !!sk.heal });
    if (dead) { this.send(ws, { t: 'dead', ...dead }); this.relay(ws, a); }
    const upd = results.filter((r) => r.hp !== undefined).map((r) => ({ id: r.id, hp: r.hp, dead: r.dead, max: r.max }));
    if (upd.length) this.toIsland({ t: 'mon', list: upd }, ws);
    this.toIsland(fx, ws);
    if (changed) this.broadcastSlots();
  }

  // ── 개발자 도구 감지: 저장 후 연결 종료 ──
  devtools(ws, p, m) {
    this.log(p.id, 'devtools', { why: String(m.why || '').slice(0, 30) });
    this.save(p);
    this.send(ws, { t: 'stop', reason: 'devtools' });
    this.cleanup(ws);
    ws.close(4001, 'devtools');
  }

  cleanup(ws) {
    const a = this.att(ws);
    if (!a.pid || a.gone) return;
    a.gone = true;
    this.put(ws, a);
    if (a.scene === 'island') this.toIsland({ t: 'leave', id: 'p' + a.slot }, ws);
    this.broadcastSlots();
  }
  async webSocketClose(ws, code) {
    this.cleanup(ws);
    this.rate.delete(ws);
    this.tries.delete(ws);
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch {}
  }
  async webSocketError(ws) { this.cleanup(ws); }
}
