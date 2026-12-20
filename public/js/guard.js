// 개발자 도구 차단/감지
// 1) F12, Ctrl+Shift+I/J/C, Ctrl+U, 우클릭 메뉴를 막는다
// 2) 개발자 도구가 열려 있으면 debugger 문에서 실행이 멈춘다 → 멈춘 시간을 재서 감지
// 감지되면 onDetect 호출 → 서버에 저장 요청 후 게임 중지
// ※ 브라우저 특성상 100% 차단은 불가능. 진짜 보호는 "확률·골드·전투를 서버가 판정"하는 구조다.
export function startGuard(onDetect) {
  let fired = false;
  const fire = (why) => { if (!fired) { fired = true; onDetect(why); } };

  addEventListener('keydown', (e) => {
    const k = e.key.toUpperCase(), mod = e.ctrlKey || e.metaKey;
    if (k === 'F12' || (mod && e.shiftKey && 'IJC'.includes(k) && k.length === 1) || (mod && k === 'U') || (e.metaKey && e.altKey && 'IJC'.includes(k) && k.length === 1)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  addEventListener('contextmenu', (e) => e.preventDefault());

  setInterval(() => {
    const t = performance.now();
    // eslint-disable-next-line no-debugger
    debugger;
    if (performance.now() - t > 150) fire('debugger');
  }, 1000);
}
