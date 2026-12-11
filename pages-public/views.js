// 로그인 전 화면(철인3종 장면·대회 D-day·공개 요약)과 공통 모션 도우미.
// 전역 부품 Cmp(components.js)·FX(effects.js)·SportScenes(scenes.js)를 쓴다. 개인 기록은 여기서 다루지 않는다.

const Cmp = () => window.Cmp;

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dur = min => (min == null ? '–' : Cmp()?.dur(min) ?? `${Math.round(min)}분`);
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── 대회 일정: 이미 공개 문서(docs/RACE_INTEGRATION.md)에 있는 확정 대회의 날짜·이름만 ──
 * 신청 상태·구간 거리 같은 부가 정보는 코드에 복제하지 않는다(RACE_INTEGRATION.md 2장). */
export const RACES = [
  { date: '2027-03-28', title: '나주 SUB10 하프 듀애슬론' },
  { date: '2027-05-02', title: '나주 SUB10 113' },
  { date: '2027-05-30', title: '군산–새만금 T100' },
];

// 오늘 날짜(Asia/Seoul)를 YYYY-MM-DD로
export function todayKst(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const dayNum = date => Date.UTC(...date.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) / 864e5;
export function upcomingRaces(today = todayKst()) {
  return RACES.filter(r => r.date >= today).map(r => ({ ...r, days: Math.round(dayNum(r.date) - dayNum(today)) }));
}
const dotDate = date => date.replace(/-/g, '. ');

/* ── 화면에 들어올 때 한 번: 숫자 카운트업 ── */
export function countIn(root) {
  const els = [...root.querySelectorAll('[data-countup]')];
  if (!els.length) return;
  const run = () => els.forEach(el => {
    const to = Number(el.dataset.countup);
    const dec = Number(el.dataset.dec || 0);
    const fmt = el.dataset.fmt === 'dur' ? v => dur(Math.round(v)) : undefined;
    if (window.FX) window.FX.countUp(el, to, { decimals: dec, duration: 850, format: fmt });
    else el.textContent = fmt ? fmt(to) : to.toFixed(dec);
  });
  if (reducedMotion() || !('IntersectionObserver' in window)) { run(); return; }
  const io = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    io.disconnect();
    run();
  }, { threshold: 0.3 });
  io.observe(root);
}

/* ── 종목 장면: 보일 때만 재생, 움직임 줄이기면 정지 화면 ── */
const players = new Set();
export function mountScene(card, build) {
  const SS = window.SportScenes;
  if (!SS || !card.querySelector('.scene')) return null;
  const player = SS.createScenePlayer(card, build);
  player.card = card;
  if (reducedMotion()) player.setStatic(true);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => entries.forEach(e => player.setVisible(e.isIntersecting)), { threshold: 0.2 });
    io.observe(card);
    player.disconnect = () => { io.disconnect(); player.setVisible(false); };
  } else {
    player.setVisible(true);
    player.disconnect = () => player.setVisible(false);
  }
  players.add(player);
  return player;
}
export function stopScenes(scope) {
  players.forEach(p => {
    if (scope && p.card && !scope.contains(p.card)) return;
    p.disconnect?.();
    players.delete(p);
  });
}
// 너비에 맞춰 그리는 장면(철인3종)은 크기가 바뀌면 다시 그린다
// 화면을 연 채로 OS의 '동작 줄이기'를 바꿔도 재생 중인 장면이 바로 따라가게 한다
const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
motionQuery.addEventListener?.('change', e => players.forEach(p => p.setStatic(e.matches)));
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => players.forEach(p => p.rebuild?.()), 200);
});

/* ── 로그인 화면: 철인3종 통합 장면(장식) ── */
export function renderLoginScene(card) {
  const scene = card.querySelector('.scene');
  // 구간 길이는 하프 철인 코스의 예상 소요 비율을 흉내 낸 장식값이다(실제 기록 아님)
  mountScene(card, el => window.SportScenes.renderTriathlonScene(el, {
    decorative: true, minutes: { swim: 2, bike: 5, run: 3 },
  }));
  scene.setAttribute('aria-hidden', 'true');
}

/* ── 대회 D-day ── */
function ddayRing(days, size = 58) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  const off = c * Math.min(days / 180, 1); // 180일을 한 바퀴로 보고 남은 만큼 비움
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="t" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="f" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>`;
}
export function renderRaceCard(el, today = todayKst()) {
  const list = upcomingRaces(today);
  if (!list.length) { el.hidden = true; return; }
  const [next, ...rest] = list;
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head"><div><p class="eyebrow">NEXT RACE</p><h2>다음 대회까지</h2></div><svg class="ico race-flag" aria-hidden="true"><use href="#i-flag"/></svg></div>
    <div class="race-next">
      <div class="dday-ring race-ring" role="img" aria-label="${esc(next.title)}까지 ${next.days}일">${ddayRing(next.days, 88)}<span><b data-countup="${next.days}">${next.days}</b><small>DAYS</small></span></div>
      <div><strong>${esc(next.title)}</strong><span class="meta">${dotDate(next.date)} · D-${next.days}</span></div>
    </div>
    ${rest.length ? `<ul class="race-more">${rest.map(r => `<li><span class="tnum">D-${r.days}</span>${esc(r.title)}<small>${dotDate(r.date)}</small></li>`).join('')}</ul>` : ''}`;
  countIn(el);
}
export function renderSideRace(el, today = todayKst()) {
  const [next] = upcomingRaces(today);
  if (!next) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `<div class="dday-ring" role="img" aria-label="${esc(next.title)}까지 ${next.days}일">${ddayRing(next.days)}<span>${next.days}<small>DAYS</small></span></div>
    <div><strong>${esc(next.title)}</strong><span class="meta">${dotDate(next.date)} · D-${next.days}</span></div>`;
}

/* 로그인 후 상세 화면: 다음 대회 링 + 이후 대회 목록(로그인 전과 같은 RACES를 쓴다) */
export function renderRaceStrip(el, today = todayKst()) {
  const list = upcomingRaces(today);
  if (!list.length) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head"><div><p class="eyebrow">RACES</p><h2 id="race-strip-title">대회 일정</h2></div><svg class="ico race-flag" aria-hidden="true"><use href="#i-flag"/></svg></div>
    <ol class="race-strip">${list.map((r, i) => i === 0
      ? `<li class="race next"><div class="dday-ring" role="img" aria-label="${esc(r.title)}까지 ${r.days}일">${ddayRing(r.days)}<span><b data-countup="${r.days}">${r.days}</b><small>DAYS</small></span></div><div><p class="race-label">다음 대회</p><strong>${esc(r.title)}</strong><small>${dotDate(r.date)} · D-${r.days}</small></div></li>`
      : `<li class="race"><span class="dd tnum">D-${r.days}</span><strong>${esc(r.title)}</strong><small>${dotDate(r.date)}</small></li>`).join('')}</ol>`;
  countIn(el);
}

/* ── 공개 요약: 종목 아이콘·카드·링 ──
 * 공개 문서 publicDashboard/summary의 값(sessions·swimKm·bikeKm·runKm·minutes)만 쓴다.
 * 링은 하프 철인 코스 거리(1.9·90·21.1km) 대비 비율이다. 계획값이 아니므로 "목표 달성"처럼 쓰지 않는다. */
const COURSE = [
  { key: 'swimKm', sport: 'swim', label: '수영', km: 1.9, dec: 2 },
  { key: 'bikeKm', sport: 'bike', label: '자전거', km: 90, dec: 1 },
  { key: 'runKm', sport: 'run', label: '러닝', km: 21.1, dec: 1 },
];
const has = (data, key) => Number.isFinite(data?.[key]);

export function publicSummaryHTML(data) {
  const C = Cmp();
  const S = 220, cx = S / 2, W = 18, gap = 6;
  const rings = COURSE.map((c, i) => {
    const r = cx - W / 2 - 2 - i * (W + gap), circ = 2 * Math.PI * r;
    const ratio = has(data, c.key) ? data[c.key] / c.km : 0;
    const main = Math.min(ratio, 1), over = Math.min(Math.max(ratio - 1, 0), 1);
    const arc = (cls, f) => `<circle class="${cls}" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}" stroke-dasharray="${circ.toFixed(1)}" data-prop="strokeDashoffset" data-from="${circ.toFixed(1)}" data-to="${(circ * (1 - f)).toFixed(1)}" style="stroke-dashoffset:${(circ * (1 - f)).toFixed(1)}"/>`;
    return `<g class="cmp-sp-${c.sport}" transform="rotate(-90 ${cx} ${cx})"><circle class="cmp-ring-track" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}"/>${main > 0 ? arc('cmp-ring-fill', main) : ''}${over > 0 ? arc('cmp-ring-over', over) : ''}</g>`;
  }).join('');
  const sessions = has(data, 'sessions') ? data.sessions : null;
  const center = sessions == null
    ? `<text class="cmp-ring-big" x="${cx}" y="${cx + 6}">–</text><text class="cmp-ring-lbl" x="${cx}" y="${cx + 26}">운동 횟수 비공개</text>`
    : `<text class="cmp-ring-big" x="${cx}" y="${cx + 6}" data-count="${sessions}" data-suffix="회">${sessions}회</text><text class="cmp-ring-lbl" x="${cx}" y="${cx + 26}">운동 횟수</text>`;
  const aria = COURSE.map(c => `${c.label} ${has(data, c.key) ? `${data[c.key]}km, 하프 코스 ${c.km}km의 ${Math.round(data[c.key] / c.km * 100)}%` : '공개 안 함'}`).join(', ');
  const list = COURSE.map(c => {
    const shown = has(data, c.key);
    const pct = shown ? Math.round(data[c.key] / c.km * 100) : null;
    return `<li class="cmp-sp-${c.sport}">${C ? C.sportBadge(c.sport) : ''}
      <div><span class="name">${c.label}</span><span class="vals tnum">${shown ? `<b data-countup="${data[c.key]}" data-dec="${c.dec}">${data[c.key]}</b>km` : '공개 안 함'}</span>
      <div class="mini"><i style="--p:${shown ? Math.min(pct / 100, 1) : 0}"></i></div></div>
      <span class="pct tnum">${shown ? `${pct}<small>%</small>` : '–'}</span></li>`;
  }).join('');
  return `
    <div class="ring-wrap pub-wrap">
      <svg class="cmp-rings pub-rings" viewBox="0 0 ${S} ${S}" role="img" aria-label="공개 운동 요약: ${esc(aria)}">${rings}${center}</svg>
      <ul class="ring-list pub-list">${list}</ul>
    </div>
    <div class="metrics pub-metrics">
      <div class="metric"><span>운동 횟수</span><strong class="tnum">${sessions == null ? '–' : `<b data-countup="${sessions}">${sessions}</b><small class="u">회</small>`}</strong></div>
      <div class="metric"><span>총 운동 시간</span><strong class="tnum">${has(data, 'minutes') ? `<b data-countup="${data.minutes}" data-fmt="dur">${dur(data.minutes)}</b>` : '–'}</strong></div>
      <div class="metric"><span>세 종목 거리</span><strong class="tnum">${COURSE.some(c => has(data, c.key)) ? `<b data-countup="${COURSE.reduce((t, c) => t + (has(data, c.key) ? data[c.key] : 0), 0)}" data-dec="1">–</b><small class="u">km</small>` : '–'}</strong></div>
    </div>
    <p class="summary">링은 하프 철인 코스 거리(수영 1.9 · 자전거 90 · 러닝 21.1km) 대비 비율입니다. 공개하지 않은 항목은 비워 둡니다.</p>`;
}

export function renderPublicSummary(el, data) {
  const shown = ['sessions', 'minutes', ...COURSE.map(c => c.key)].some(k => has(data, k));
  if (!shown) {
    el.innerHTML = '';
    el.hidden = true;
    return false;
  }
  el.hidden = false;
  el.innerHTML = publicSummaryHTML(data);
  el.classList.add('anim');
  const C = Cmp();
  if (C) C.reveal(el);
  countIn(el);
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
  return true;
}
