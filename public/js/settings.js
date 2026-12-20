// 설정 (브라우저에 저장). 밸런스 모드 기본값: CPU 4코어 이하 또는 메모리 4GB 이하(N100 크롬북 등)면 켬
const KEY = 'smo_settings';
export const autoBalance = () => (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 8) <= 4;
export function loadSettings() {
  let s = {};
  try { s = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  return { balance: s.balance ?? autoBalance(), sens: s.sens ?? 1, showFps: s.showFps ?? false };
}
export const saveSettings = (s) => localStorage.setItem(KEY, JSON.stringify(s));
