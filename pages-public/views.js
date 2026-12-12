// 로그인 전 화면(철인3종 장면·대회 D-day·공개 요약)과 공통 모션 도우미.
// 전역 부품 Cmp(components.js)·FX(effects.js)·SportScenes(scenes.js)를 쓴다. 개인 기록은 여기서 다루지 않는다.

const Cmp = () => window.Cmp;

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const dur = min => (min == null ? '–' : Cmp()?.dur(min) ?? `${Math.round(min)}분`);
export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── 대회 일정: 접수·신청이 확인된 대회만(후보 제외) ──
 * 공개 화면에도 나가므로 대회명·날짜·종류·종목 구성만 둔다. 장소 세부·목표 기록·참가비·접수번호는 넣지 않는다.
 * type: trail | swim | duathlon | granfondo | triathlon — 대회 장면과 포인트 색을 고른다. */
export const RACES = [
  { date: '2026-12-13', title: '하남 국제 트레일런 페스티벌 10km', type: 'trail', legs: [{ sport: 'run', km: 10 }] },
  { date: '2027-02-21', title: '안양 전국장거리수영대회 1.5km', type: 'swim', legs: [{ sport: 'swim', km: 1.5 }] },
  { date: '2027-03-28', title: '나주 SUB10 하프 듀애슬론', type: 'duathlon', legs: [{ sport: 'run', km: 5 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }] },
  { date: '2027-04-10', title: '스캇 백두대간챌린지 그란폰도 A', type: 'granfondo', legs: [{ sport: 'bike', km: 99.9 }], climbM: 2174 },
  { date: '2027-05-02', title: '나주 SUB10 113', type: 'triathlon', legs: [{ sport: 'swim', km: 2 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }] },
  { date: '2027-05-30', title: '군산–새만금 T100', type: 'triathlon', legs: [{ sport: 'swim', km: 2 }, { sport: 'bike', km: 80 }, { sport: 'run', km: 18 }] },
];
// 종류별 이름·포인트 색(DESIGN.md 종목 색)·장면 캡션
export const RACE_TYPE = {
  trail: { label: '트레일런', color: 'run' },
  swim: { label: '수영', color: 'swim' },
  duathlon: { label: '듀애슬론', color: 'bike' },
  granfondo: { label: '그란폰도', color: 'bike' },
  triathlon: { label: '철인3종', color: 'swim' },
};
const LEG_NAME = { swim: '수영', bike: '바이크', run: '런' };
const fmtKm = km => `${String(km).replace(/\.0$/, '')}km`;
// 종목 구성 한 줄: "런 5km · 바이크 90km · 런 21.1km", 그란폰도는 상승 고도까지
export function raceLegs(r) {
  if (r.type === 'trail') return `트레일 ${fmtKm(r.legs[0].km)}`;
  const legs = r.legs.map(l => `${LEG_NAME[l.sport]} ${fmtKm(l.km)}`).join(' · ');
  return r.climbM ? `${fmtKm(r.legs[0].km)} · 상승 ${r.climbM.toLocaleString('ko-KR')}m` : legs;
}
const legBadges = r => r.legs.map(l => Cmp()?.sportBadge(l.sport, null, { size: 'sm' }) ?? '').join('');

// 오늘 날짜(Asia/Seoul)를 YYYY-MM-DD로
export function todayKst(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}
const dayNum = date => Date.UTC(...date.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) / 864e5;
// 지난 대회는 빼고(당일은 남김) 남은 일수를 붙인다
export function upcomingRaces(today = todayKst()) {
  return RACES.filter(r => r.date >= today).map(r => ({ ...r, days: Math.round(dayNum(r.date) - dayNum(today)) }));
}
// D-day 문구: 당일 D-DAY, 7일 이내면 "D-2 · 이번 주 일요일"(월~일 주 기준, 넘어가면 다음 주)
const WD = '일월화수목금토';
export function ddayText(r, today = todayKst()) {
  if (r.days === 0) return { tag: 'D-DAY', soon: true, when: '오늘' };
  const tag = `D-${r.days}`;
  if (r.days > 7) return { tag, soon: false, when: '' };
  const wd = new Date(`${r.date}T12:00:00Z`).getUTCDay();
  const todayWd = (new Date(`${today}T12:00:00Z`).getUTCDay() + 6) % 7; // 월=0
  const sameWeek = r.days <= 6 - todayWd;
  return { tag, soon: true, when: `${sameWeek ? '이번 주' : '다음 주'} ${WD[wd]}요일` };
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
    // 숨은 상태(폭 0)에서 그린 장면은 처음 보일 때 실제 폭으로 다시 그린다
    let builtW = card.querySelector('.scene').clientWidth;
    const io = new IntersectionObserver(entries => entries.forEach(e => {
      const w = card.querySelector('.scene')?.clientWidth || 0;
      if (e.isIntersecting && w && Math.abs(w - builtW) > 16) { builtW = w; player.rebuild?.(); }
      player.setVisible(e.isIntersecting);
    }), { threshold: 0.2 });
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

// 예전 scenes.js가 캐시에 남아 대회 장면 함수가 없으면 철인3종 장식 장면으로 대신한다
const raceScene = (el, race) => (window.SportScenes.renderRaceScene
  ? window.SportScenes.renderRaceScene(el, race)
  : window.SportScenes.renderTriathlonScene(el, { decorative: true, minutes: { swim: 2, bike: 5, run: 3 } }));

/* ── 로그인 화면: 다음 대회 종류의 코스 장면(장식). 다음 대회가 없으면 철인3종 ── */
const SCENE_CAP = {
  trail: '<span class="cmp-sp-run">TRAIL RUN</span>',
  swim: '<span class="cmp-sp-swim">OPEN WATER SWIM</span>',
  duathlon: '<span class="cmp-sp-run">RUN</span> → <span class="cmp-sp-bike">BIKE</span> → <span class="cmp-sp-run">RUN</span>',
  granfondo: '<span class="cmp-sp-bike">GRAN FONDO · CLIMB</span>',
  triathlon: '<span class="cmp-sp-swim">SWIM</span> → <span class="cmp-sp-bike">BIKE</span> → <span class="cmp-sp-run">RUN</span>',
};
export function renderLoginScene(card, today = todayKst()) {
  stopScenes(card);
  const [next] = upcomingRaces(today);
  const race = next || { type: 'triathlon', title: '철인3종', legs: [] };
  const scene = card.querySelector('.scene');
  card.dataset.race = race.type;
  card.setAttribute('aria-label', `${race.title} 코스 장식 그림${next ? ` · ${raceLegs(race)}` : ''}`);
  const cap = card.querySelector('.scene-cap');
  if (cap) cap.innerHTML = SCENE_CAP[race.type] || SCENE_CAP.triathlon;
  // 장면은 대회 코스의 종목 구성만 흉내 낸 장식이다(실제 기록 아님)
  mountScene(card, el => raceScene(el, race));
  scene.setAttribute('aria-hidden', 'true');
}

/* ── 대회 D-day ── */
function ddayRing(days, size = 58) {
  const r = size / 2 - 4, c = 2 * Math.PI * r;
  const off = c * Math.min(days / 180, 1); // 180일을 한 바퀴로 보고 남은 만큼 비움
  return `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="t" cx="${size / 2}" cy="${size / 2}" r="${r}"/><circle class="f" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg>`;
}
const ringCenter = r => (r.days === 0 ? '<span class="dday-now"><b>D-DAY</b></span>' : `<span><b data-countup="${r.days}">${r.days}</b><small>DAYS</small></span>`);
const ringLabel = r => (r.days === 0 ? `오늘 ${r.title}` : `${r.title}까지 ${r.days}일`);
const metaLine = (r, today) => { const t = ddayText(r, today); return `${dotDate(r.date)} · <b class="dd-tag${t.soon ? ' is-soon' : ''}">${t.tag}${t.when ? ` · ${t.when}` : ''}</b>`; };
const typeChip = r => `<span class="race-type rt-${RACE_TYPE[r.type]?.color || 'mint'}">${esc(RACE_TYPE[r.type]?.label || '')}</span>`;

export function renderRaceCard(el, today = todayKst()) {
  stopScenes(el);
  const list = upcomingRaces(today);
  if (!list.length) { el.hidden = true; return; }
  const [next, ...rest] = list;
  el.hidden = false;
  el.dataset.race = next.type;
  el.innerHTML = `
    <div class="card-head"><div><p class="eyebrow">NEXT RACE</p><h2>다음 대회까지</h2></div><svg class="ico race-flag" aria-hidden="true"><use href="#i-flag"/></svg></div>
    <div class="race-next${next.days <= 7 ? ' is-soon' : ''}">
      <div class="dday-ring race-ring" role="img" aria-label="${esc(ringLabel(next))}">${ddayRing(next.days, 88)}${ringCenter(next)}</div>
      <div>${typeChip(next)}<strong>${esc(next.title)}</strong><span class="race-legs">${legBadges(next)}<small>${esc(raceLegs(next))}</small></span><span class="meta">${metaLine(next, today)}</span></div>
    </div>
    ${rest.length ? `<ul class="race-more" aria-label="이후 대회(누르면 코스 장면)">${rest.map((r, i) => `<li class="rt-${RACE_TYPE[r.type]?.color}">
      <button type="button" class="rm-btn" aria-expanded="false" aria-controls="rm-scene-${i}"><span class="tnum">D-${r.days}</span><span class="rm-name">${esc(r.title)}</span><small>${dotDate(r.date)} · ${esc(raceLegs(r))}</small></button>
      <div class="rm-scene scene-card" id="rm-scene-${i}" role="img" aria-label="${esc(r.title)} 코스 장식 그림 · ${esc(raceLegs(r))}" hidden><div class="scene" aria-hidden="true"></div></div></li>`).join('')}</ul>` : ''}`;
  countIn(el);
  // 한 번에 한 행만 펼치고, 펼친 행을 다시 누르면 닫는다
  const close = btn => {
    const panel = el.querySelector(`#${btn.getAttribute('aria-controls')}`);
    btn.setAttribute('aria-expanded', 'false');
    btn.parentElement.classList.remove('is-open');
    stopScenes(panel);
    panel.hidden = true;
    panel.querySelector('.scene').innerHTML = '';
  };
  el.querySelectorAll('.rm-btn').forEach((btn, i) => btn.addEventListener('click', () => {
    const wasOpen = btn.getAttribute('aria-expanded') === 'true';
    el.querySelectorAll('.rm-btn[aria-expanded="true"]').forEach(close);
    if (wasOpen) return;
    const panel = el.querySelector(`#${btn.getAttribute('aria-controls')}`);
    btn.setAttribute('aria-expanded', 'true');
    btn.parentElement.classList.add('is-open');
    panel.hidden = false;
    mountScene(panel, sceneEl => raceScene(sceneEl, rest[i]));
  }));
}
export function renderSideRace(el, today = todayKst()) {
  const [next] = upcomingRaces(today);
  if (!next) { el.hidden = true; return; }
  el.hidden = false;
  const t = ddayText(next, today);
  el.innerHTML = `<div class="dday-ring" role="img" aria-label="${esc(ringLabel(next))}">${ddayRing(next.days)}${next.days === 0 ? '<span class="dday-now">D-DAY</span>' : `<span>${next.days}<small>DAYS</small></span>`}</div>
    <div><strong>${esc(next.title)}</strong><span class="meta">${dotDate(next.date)} · ${t.tag}${t.when ? ` · ${t.when}` : ''}</span></div>`;
}

/* 로그인 후 상세 화면: 다음 대회 링 + 이후 대회 목록(로그인 전과 같은 RACES를 쓴다) */
export function renderRaceStrip(el, today = todayKst()) {
  stopScenes(el);
  const list = upcomingRaces(today);
  if (!list.length) { el.hidden = true; return; }
  el.hidden = false;
  el.innerHTML = `
    <div class="card-head"><div><p class="eyebrow">RACES</p><h2 id="race-strip-title">대회 일정</h2></div><svg class="ico race-flag" aria-hidden="true"><use href="#i-flag"/></svg></div>
    <ol class="race-strip">${list.map((r, i) => i === 0
      ? `<li class="race next${r.days <= 7 ? ' is-soon' : ''}" data-race="${r.type}">
          <div class="race-next-head"><div class="dday-ring" role="img" aria-label="${esc(ringLabel(r))}">${ddayRing(r.days)}${ringCenter(r)}</div>
          <div><p class="race-label">다음 대회 · ${esc(RACE_TYPE[r.type]?.label || '')}</p><strong>${esc(r.title)}</strong><small>${metaLine(r, today)}</small></div></div>
          <div class="race-scene scene-card" id="race-strip-scene" role="img" aria-label="${esc(r.title)} 코스 장식 그림"><div class="scene" aria-hidden="true"></div>
            <p class="race-pick-tag" hidden><span></span><button type="button" class="race-pick-back">다음 대회로</button></p></div>
          <p class="race-legs on-dark">${legBadges(r)}<small>${esc(raceLegs(r))}</small></p></li>`
      : `<li class="race rt-${RACE_TYPE[r.type]?.color}"><button type="button" class="race-pick" data-i="${i}" aria-pressed="false" aria-controls="race-strip-scene" title="누르면 위 장면이 이 대회 코스로 바뀝니다"><span class="rs-top"><span class="dd tnum">D-${r.days}</span><span class="race-legs">${legBadges(r)}</span></span>${typeChip(r)}<strong>${esc(r.title)}</strong><small>${dotDate(r.date)} · ${esc(raceLegs(r))}</small></button></li>`).join('')}</ol>`;
  countIn(el);
  const card = el.querySelector('.race.next .race-scene');
  if (!card) return;
  const tag = card.querySelector('.race-pick-tag');
  const show = i => {
    const race = list[i];
    stopScenes(card);
    card.querySelector('.scene').innerHTML = '';
    card.dataset.race = race.type;
    card.setAttribute('aria-label', `${race.title} 코스 장식 그림${i ? ' (선택한 대회)' : ''}`);
    card.classList.toggle('is-picked', i > 0);
    tag.hidden = !i;
    if (i) tag.firstElementChild.textContent = `D-${race.days} · ${race.title}`;
    el.querySelectorAll('.race-pick').forEach(b => {
      const on = Number(b.dataset.i) === i;
      b.setAttribute('aria-pressed', String(on));
      b.parentElement.classList.toggle('is-picked', on);
    });
    mountScene(card, sceneEl => raceScene(sceneEl, race));
    // 고른 카드에서 장면이 화면 밖이면 보이는 곳까지만 움직인다
    const rc = card.getBoundingClientRect();
    if (i && (rc.top < 0 || rc.bottom > innerHeight)) card.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  };
  el.querySelectorAll('.race-pick').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.i);
    show(b.getAttribute('aria-pressed') === 'true' ? 0 : i);
  }));
  tag.querySelector('.race-pick-back').addEventListener('click', () => show(0));
  show(0);
}

/* ── 공개 요약: 주간·월간·누적 + 종목 링 ──
 * 공개 문서(publicDashboard/summary = 누적, publicPeriods/* = 주·월)의 숫자 키(sessions·swimKm·bikeKm·runKm·minutes)만 쓴다.
 * 링은 하프 철인 코스 거리(1.9·90·21.1km) 대비 비율이다. 계획값이 아니므로 "목표 달성"처럼 쓰지 않는다. */
const COURSE = [
  { key: 'swimKm', sport: 'swim', label: '수영', km: 1.9, dec: 2 },
  { key: 'bikeKm', sport: 'bike', label: '자전거', km: 90, dec: 1 },
  { key: 'runKm', sport: 'run', label: '러닝', km: 21.1, dec: 1 },
];
const PUB_KEYS = ['sessions', 'swimKm', 'bikeKm', 'runKm', 'minutes'];
const has = (data, key) => Number.isFinite(data?.[key]);
const anyShown = data => PUB_KEYS.some(k => has(data, k));
const kmSum = data => COURSE.reduce((t, c) => t + (has(data, c.key) ? data[c.key] : 0), 0);

// 앞 기간과 비교한 증감(둘 다 공개된 값일 때만)
function delta(data, prev, key, fmt) {
  if (!prev || !has(data, key) || !has(prev, key)) return '';
  const d = data[key] - prev[key];
  if (Math.abs(d) < 1e-9) return '<small class="pub-delta same">같음</small>';
  return `<small class="pub-delta ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d))}</small>`;
}
const ratioText = r => (r >= 2 ? `×${r.toFixed(1)}` : `${Math.round(r * 100)}<small>%</small>`);

export function publicSummaryHTML(data, opts = {}) {
  const C = Cmp();
  const { prev = null, prevName = '' } = opts;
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
  const fmtKm = (v, dec) => (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('ko-KR');
  const list = COURSE.map(c => {
    const shown = has(data, c.key);
    const ratio = shown ? data[c.key] / c.km : 0;
    return `<li class="cmp-sp-${c.sport}">${C ? C.sportBadge(c.sport) : ''}
      <div><span class="name">${c.label}</span><span class="vals tnum">${shown ? `<b data-countup="${data[c.key]}" data-dec="${c.dec}">${fmtKm(data[c.key], c.dec)}</b>km` : '공개 안 함'}${delta(data, prev, c.key, v => `${fmtKm(v, c.dec)}km`)}</span>
      <div class="mini"><i style="--p:${shown ? Math.min(ratio, 1) : 0}"></i></div></div>
      <span class="pct tnum">${shown ? ratioText(ratio) : '–'}</span></li>`;
  }).join('');
  const km = kmSum(data);
  return `
    <div class="ring-wrap pub-wrap">
      <svg class="cmp-rings pub-rings" viewBox="0 0 ${S} ${S}" role="img" aria-label="공개 운동 요약: ${esc(aria)}">${rings}${center}</svg>
      <ul class="ring-list pub-list">${list}</ul>
    </div>
    <div class="metrics pub-metrics">
      <div class="metric"><span>운동 횟수</span><strong class="tnum">${sessions == null ? '–' : `<b data-countup="${sessions}">${sessions}</b><small class="u">회</small>`}</strong>${delta(data, prev, 'sessions', v => `${v}회`)}</div>
      <div class="metric"><span>총 운동 시간</span><strong class="tnum">${has(data, 'minutes') ? `<b data-countup="${data.minutes}" data-fmt="dur">${dur(data.minutes)}</b>` : '–'}</strong>${delta(data, prev, 'minutes', v => dur(v))}</div>
      <div class="metric"><span>세 종목 거리</span><strong class="tnum">${COURSE.some(c => has(data, c.key)) ? `<b data-countup="${km}" data-dec="1">${km.toFixed(1)}</b><small class="u">km</small>` : '–'}</strong></div>
    </div>
    <p class="summary">${prev && prevName ? `▲▼는 ${prevName} 비교한 값입니다. ` : ''}링은 하프 철인 코스 거리(수영 1.9 · 자전거 90 · 러닝 21.1km) 대비 비율이고, 두 배를 넘으면 몇 배인지 적습니다. 공개하지 않은 항목은 비워 둡니다.</p>`;
}

// 기간 이름: 주는 월요일 날짜, 달은 연·월
const WK_FMT = start => { const [, m, d] = start.split('-').map(Number); return { short: `${m}.${d}`, long: `${m}월 ${d}일 주` }; };
const MO_FMT = start => { const [y, m] = start.split('-').map(Number); return { short: `${m}월`, long: `${y}년 ${m}월` }; };
const TABS = [
  { key: 'weeks', label: '주간', name: WK_FMT, prevName: '지난주와' },
  { key: 'months', label: '월간', name: MO_FMT, prevName: '지난달과' },
  { key: 'total', label: '누적' },
];
// 막대 높이에 쓸 값: 총 시간 → 횟수 → 세 종목 거리 순으로 공개된 것
function barMetric(list) {
  if (list.some(p => has(p, 'minutes'))) return { get: p => p.minutes ?? 0, fmt: v => dur(v), name: '운동 시간' };
  if (list.some(p => has(p, 'sessions'))) return { get: p => p.sessions ?? 0, fmt: v => `${v}회`, name: '운동 횟수' };
  return { get: kmSum, fmt: v => `${v.toFixed(1)}km`, name: '세 종목 거리' };
}

function boardHTML(pub, tab, idx) {
  const tabs = TABS.filter(t => t.key === 'total' ? anyShown(pub.total) : pub[t.key]?.length);
  const head = tabs.length > 1 ? `<div class="pub-tabs" role="tablist" aria-label="공개 요약 기간">${tabs.map(t => `<button type="button" role="tab" class="pub-tab" data-tab="${t.key}" aria-selected="${t.key === tab}">${t.label}</button>`).join('')}</div>` : '';
  if (tab === 'total') {
    const first = pub.weeks?.[0]?.start;
    const since = first ? `${first.replace(/-/g, '. ')}부터 공개된 기록 전체` : '공개된 기록 전체';
    return `${head}<div class="pub-cap"><b>누적</b><span>${since}</span></div>${publicSummaryHTML(pub.total)}`;
  }
  const T = TABS.find(t => t.key === tab);
  const list = pub[tab].slice(-8);
  const i = Math.min(Math.max(idx ?? list.length - 1, 0), list.length - 1);
  const m = barMetric(list);
  const max = Math.max(...list.map(m.get), 1);
  const bars = list.map((p, k) => {
    const v = m.get(p), n = T.name(p.start);
    return `<button type="button" class="pub-bar${k === i ? ' on' : ''}" data-i="${k}" aria-pressed="${k === i}" aria-label="${n.long} ${m.name} ${m.fmt(v)}" style="--h:${(v / max).toFixed(3)};--k:${k}">
      <span class="pub-bar-v tnum">${m.fmt(v)}</span><span class="pub-bar-col"><i></i></span><span class="pub-bar-x">${n.short}</span></button>`;
  }).join('');
  const cur = list[i], prev = list[i - 1] ?? pub[tab][pub[tab].length - list.length + i - 1] ?? null;
  const nm = T.name(cur.start);
  const live = i === list.length - 1 ? '<span class="chip chip-soft">진행 중일 수 있음</span>' : '';
  return `${head}
    <div class="pub-trend" role="group" aria-label="${T.label} ${m.name} 막대">${bars}</div>
    <div class="pub-cap"><b>${nm.long}</b><span>${cur.days ? `기록된 ${cur.days}일` : ''}</span>${live}</div>
    ${publicSummaryHTML(cur, { prev, prevName: T.prevName })}`;
}

// pub: { total, weeks, months } — 예전 형태(숫자 키만 있는 객체)도 누적으로 받는다
export function normalizePublic(data) {
  if (data && (data.total || data.weeks || data.months)) return { total: data.total ?? {}, weeks: data.weeks ?? [], months: data.months ?? [] };
  return { total: data ?? {}, weeks: [], months: [] };
}

export function renderPublicSummary(el, data) {
  const pub = normalizePublic(data);
  pub.weeks = pub.weeks.filter(anyShown);
  pub.months = pub.months.filter(anyShown);
  if (!anyShown(pub.total) && !pub.weeks.length && !pub.months.length) {
    el.innerHTML = '';
    el.hidden = true;
    return false;
  }
  el.hidden = false;
  // 사용자가 고른 탭만 기억한다(데이터가 나눠 도착해도 기본은 주간 → 월간 → 누적 순)
  const state = { tab: el.dataset.tab, idx: null };
  if (!state.tab || (state.tab !== 'total' && !pub[state.tab]?.length)) state.tab = pub.weeks.length ? 'weeks' : pub.months.length ? 'months' : 'total';
  const draw = focusSel => {
    el.classList.remove('in');
    el.innerHTML = boardHTML(pub, state.tab, state.idx);
    el.classList.add('anim');
    const C = Cmp();
    if (C) C.reveal(el);
    countIn(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('in')));
    el.querySelectorAll('.pub-tab').forEach(b => b.addEventListener('click', () => { state.tab = b.dataset.tab; el.dataset.tab = state.tab; state.idx = null; draw(`.pub-tab[data-tab="${state.tab}"]`); }));
    el.querySelectorAll('.pub-bar').forEach(b => b.addEventListener('click', () => { state.idx = Number(b.dataset.i); draw(`.pub-bar[data-i="${state.idx}"]`); }));
    if (focusSel) el.querySelector(focusSel)?.focus({ preventScroll: true });
  };
  draw();
  return true;
}
