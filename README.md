# SwordMaster Online

웹(three.js) 3D 온라인 검 강화 게임. 서버는 Cloudflare Workers + Durable Objects.

## 구조
- `public/` 클라이언트 (빌드 없음, three.js는 CDN)
  - `js/data.js` 서버·클라이언트 공용 데이터 (확률, 검 30종, 스킬, 몬스터)
  - `js/workshop.js` 작업실 1인칭 (망치질, E 상호작용)
  - `js/island.js` 섬 1인칭 (문을 열 때 지연 로딩)
  - `js/controls.js` 1인칭 조작 공용 (PC + 터치)
  - `js/sword.js` 검 3D 모델 코드 생성
  - `js/guard.js` 개발자 도구 차단·감지
- `src/worker.js` 서버 (강화 판정, 상납/빚, 전투, 저장)

## 실행
```
npm install
npx wrangler dev      # http://localhost:8787
npx wrangler deploy   # 수동 배포
```

## 배포 (푸시하면 자동)
Cloudflare 대시보드 → Workers & Pages → `swordmaster-online` → Settings → Build → **Connect** →
GitHub `whaqu/SwordMaster-Online`, 브랜치 `main` 선택. 빌드 명령은 비워 두고, 배포 명령은 `npx wrangler deploy`.
이후 main에 푸시할 때마다 자동으로 배포되고, `https://swordmaster-online.<계정>.workers.dev`에서 플레이할 수 있습니다.

## 조작
화면 클릭(마우스 잠금) · WASD 이동 · Shift 달리기 · 클릭 망치질/공격 · E 상호작용 · 1/2/3 스킬 · Esc 마우스 풀기

작업실: 작업대 검을 클릭으로 망치질(강화) · E로 검 들기 → 상납대에서 E로 상납 · 종 E → 상인 진열장 E로 구매 · 접시 E로 수정구슬 올리기 · 책 E로 도감 · 문 E로 섬
