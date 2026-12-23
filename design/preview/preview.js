// 로컬 미리보기: 실제 index.html 본문을 불러와 붙이고, Firebase 대신 합성 데이터로 화면을 그린다.
// detail.js는 불러오지 않는다(불러오는 즉시 Firebase 초기화를 시도하므로).
import { PUBLIC_SAMPLE } from './preview-data.js';

const params = new URLSearchParams(location.search);
const view = params.get('view') || 'login';

// ?still=1: 움직임 줄이기(prefers-reduced-motion: reduce)를 강제해 최종 상태로 그린다(정지 화면·접근성 확인용)
if (params.get('still') === '1') {
  const real = window.matchMedia.bind(window);
  window.matchMedia = q => (/prefers-reduced-motion/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {} } : real(q));
  document.documentElement.classList.add('cmp-reduce');
  window.FX?.setReducedMotion(true);
  // dashboard.css의 prefers-reduced-motion 규칙과 같은 효과(실제 미디어 쿼리는 흉내 낼 수 없어 직접 넣음)
  const still = document.createElement('style');
  still.textContent = '*, *::before, *::after { transition-duration: 0s !important; transition-delay: 0s !important; animation: none !important; }';
  document.head.append(still);
}

const html = await (await fetch('../../pages-public/index.html', { cache: 'no-store' })).text();
const doc = new DOMParser().parseFromString(html, 'text/html');
const bar = document.querySelector('.preview-bar');
document.body.innerHTML = doc.body.innerHTML;
document.body.append(bar);

const views = await import('../../pages-public/views.js');

// 로그인 전 화면
// ?today=YYYY-MM-DD: 기준 날짜를 바꿔 대회 종류마다 '다음 대회'가 되는 경우를 본다
const today = /^\d{4}-\d{2}-\d{2}$/.test(params.get('today') || '') ? params.get('today') : undefined;
views.renderRaceCard(document.querySelector('#login-race'), today);
views.renderLoginScene(document.querySelector('.login-scene'), today);
// ?race=full: 합성 대회 준비 구획(RACE_NOTES)을 기록 앞에 붙여 대회 화면을 그린다. 없으면 공개 일정만 보인다
const { createRaceBoard } = await import('../../pages-public/race.js');
const { RACE_NOTES, BREVET_NOTES, BREVET_EARLY } = await import('./preview-data.js');
const raceNotes = { full: RACE_NOTES, brevet: BREVET_NOTES, 'brevet-early': BREVET_EARLY }[params.get('race')] ?? '';
const raceBoard = createRaceBoard(document.querySelector('#dash-race'), { side: document.querySelector('#side-race'), today });
raceBoard.reset();
document.querySelector('#status').textContent = '미리보기에서는 로그인하지 않습니다.';

// ?public=none 공개 없음 · total 예전 형태(누적 숫자만) · 그 밖에는 합성 기록(multi)에서 주간·월간·누적을 계산해 보여 준다
let publicData = PUBLIC_SAMPLE;
if (params.get('public') === 'none') publicData = {};
else if (params.get('public') !== 'total') {
  const { publicPeriods } = await import('../../pages-public/report.js');
  const { BODIES } = await import('./preview-data.js');
  publicData = publicPeriods(BODIES.multi);
}
const visible = [...document.querySelectorAll('.public-summary')].map(el => views.renderPublicSummary(el, publicData)).some(Boolean);
document.querySelectorAll('.public-status').forEach(node => { node.hidden = visible; });

if (view === 'dashboard') {
  const { showPreviewDashboard } = await import('./preview-dashboard.js');
  await showPreviewDashboard(params.get('body') || 'week', raceNotes);
  raceBoard.render(raceNotes); // 실제 화면처럼 대시보드를 연 뒤에 그린다
}

// ?open=: 눌러서 여는 장면을 바로 펼쳐 본다(rm-N 로그인 전 이후 대회, race-이름 대회 화면의 칸, more-1 예정·후보, hl-종목 헤드라인, tr-종목 종목 카드, sub-지상훈련/필라테스 기타 하위 운동)
const open = params.get('open') || '';
const target = {
  rm: n => document.querySelector(`.rm-btn[aria-controls="rm-scene-${n}"]`),
  race: n => [...document.querySelectorAll('.rx-tab')].find(b => b.getAttribute('aria-label').includes(decodeURIComponent(n))),
  more: () => document.querySelector('.rx-more-btn'),
  hl: s => document.querySelector(`#overview [data-sp-open="${s}"]`),
  tr: s => document.querySelector(`#workout-charts [data-sp-open="${s}"]:not([data-sp-sub])`),
  sub: k => document.querySelector(`#workout-charts [data-sp-sub="${decodeURIComponent(k)}"]`),
}[open.split('-')[0]]?.(open.split('-')[1]);
if (target) setTimeout(() => { target.click(); if (!target.closest('#dash-race')) target.scrollIntoView({ block: 'center' }); }, 300);
