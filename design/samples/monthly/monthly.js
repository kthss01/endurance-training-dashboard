/*
 * 12월 월간 캘린더 샘플 — 인라인 SVG + 바닐라 JS (외부 라이브러리 없음)
 *
 * 데이터는 monthly-data.js의 window.MONTH(5주)를 읽기만 한다. 화면이 계산하는 값(완료율·출석률·완전성·스트릭)은
 * 모두 "계산값"이며 기록 쪽 판정을 대신하지 않는다. 확인되지 않은 값은 '미확인'으로 그대로 보여 준다.
 */
(function () {
  'use strict';

  const M = window.MONTH;
  const U = window.SAMPLE_UTIL;
  const NOW_MS = new Date(M.now).getTime();
  const TODAY = M.today;
  const SPORTS = ['swim', 'bike', 'run', 'other'];
  const SPORT_LABEL = U.sportLabel;
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];

  // 상태 → 한글 라벨 (DESIGN 3.3 + 후보 규칙)
  const STATUS_LABEL = {
    done: '완료', change: '변경', planned: '예정', candidate: '후보', skipped: '선택 안 함',
    missed: '미실행', unknown: '미확인', unlogged: '미기록'
  };

  /* ── 작은 도우미 ─────────────────────────────────────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (name, cls = 'ic') => `<svg class="${cls}" aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;
  const dur = min => U.dur(min);
  const md = iso => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;
  const longDate = iso => `${Number(iso.slice(5, 7))}월 ${Number(iso.slice(8))}일 ${DOW[M.weekday(iso)]}요일`;
  const groupBy = (arr, key) => arr.reduce((m, x) => ((m[x[key]] ||= []).push(x), m), {});
  const round1 = n => Math.round(n * 10) / 10;
  const durWords = min => { const h = Math.floor(min / 60), m = min % 60; return `${h ? h + '시간 ' : ''}${m}분`; };

  const planByDate = groupBy(M.plan, 'date');
  const mealsByDate = groupBy(M.meals, 'date');
  const movesByDate = groupBy(M.moves, 'date');
  const workoutById = new Map(M.workouts.map(w => [w.id, w]));
  const sleepByDate = new Map(M.sleep.map(s => [s.wakeDate, s]));
  const weightByDate = new Map(M.weight.map(w => [w.date, w]));
  const linkedIds = new Set(M.plan.map(p => p.workoutId).filter(Boolean));

  // 계획 세션이 지금 기준으로 끝났어야 하는가(시작 + 계획 분)
  const isDue = p => new Date(`${p.date}T${p.time}:00+09:00`).getTime() + p.plannedMin * 60000 <= NOW_MS;

  /* ── 세션 상태 판정 (표시 규칙일 뿐 기록 판정이 아님) ─────────
   * change              → 변경(원래 계획, 줄무늬)
   * 운동 행 참석        → 완료,  불참 → 미실행(후보면 선택 안 함),  미확인 → 미확인
   * 운동 행 없음, 아직  → 예정(후보면 후보)
   * 운동 행 없음, 지남  → 미기록(후보면 선택 안 함 = 집계 제외)
   */
  function statusOf(p, w) {
    if (p.kind === 'change') return 'change';
    if (w) {
      if (w.attendance === '참석') return 'done';
      if (w.attendance === '불참') return p.kind === 'candidate' ? 'skipped' : 'missed';
      if (w.attendance === '미확인') return 'unknown';
    }
    if (!isDue(p)) return p.kind === 'candidate' ? 'candidate' : 'planned';
    return p.kind === 'candidate' ? 'skipped' : 'unlogged';
  }

  // 하루 세션 목록: 계획 + (계획과 연결되지 않은) 운동 행
  function sessionsOf(date) {
    const list = (planByDate[date] || []).map(p => {
      const w = p.workoutId ? workoutById.get(p.workoutId) : null;
      return { p, w, sport: p.sport, time: p.time, title: p.title, status: statusOf(p, w) };
    });
    M.workouts.filter(w => w.date === date && !linkedIds.has(w.id)).forEach(w => {
      list.push({ p: null, w, sport: w.sport, time: U.hhmm(w.start), title: w.name,
        status: w.attendance === '참석' ? 'done' : w.attendance === '미확인' ? 'unknown' : 'missed' });
    });
    return list.sort((a, b) => String(a.time).localeCompare(String(b.time)));
  }

  // 계획 수에 넣을지: 후보는 실제로 한 것만, 아직 끝나지 않은 세션은 제외 (공통 데이터 규칙과 같음)
  const countsAsPlanned = s => (s.p ? (s.p.kind !== 'candidate' || s.status === 'done') && (isDue(s.p) || s.status === 'done') : true);

  // 식단 대표 평가: 기록된 평가를 5~1점으로 바꿔 평균 → 반올림 (화면 계산값)
  const SCORE = { great: 5, good: 4, okay: 3, meh: 2, bad: 1 };
  const FROM_SCORE = ['', 'bad', 'meh', 'okay', 'good', 'great'];
  function dayRating(date) {
    const rated = (mealsByDate[date] || []).filter(m => SCORE[m.rating]);
    if (!rated.length) return null;
    return FROM_SCORE[Math.round(rated.reduce((a, m) => a + SCORE[m.rating], 0) / rated.length)];
  }

  /* ── 하루 모델 ───────────────────────────────────────────── */
  function dayModel(date) {
    const sessions = sessionsOf(date);
    const isFuture = date > TODAY;
    return {
      date, dow: M.weekday(date), isToday: date === TODAY, isFuture,
      inMonth: date.slice(0, 7) === '2026-12',
      holiday: M.holidays[date] || null,
      sessions,
      sleep: sleepByDate.get(date) || null,
      meals: mealsByDate[date] || [],
      rating: dayRating(date),
      weight: weightByDate.get(date) || null,
      moves: movesByDate[date] || []
    };
  }
  const DAYS = M.dates.map(dayModel);
  const dayOf = new Map(DAYS.map(d => [d.date, d]));
  const WEEKS = Array.from({ length: DAYS.length / 7 }, (_, i) => DAYS.slice(i * 7, i * 7 + 7));

  /* ── 상태 ─────────────────────────────────────────────────── */
  const state = { filter: 'all', selected: TODAY };
  const passFilter = s => state.filter === 'all' || s.sport === state.filter;

  /* ── 세션 점 SVG ─────────────────────────────────────────────
   * viewBox 24. 완료=채움+흰 아이콘, 예정=점선 테두리, 후보=옅은 채움, 선택 안 함=더 옅게(✕ 없음),
   * 변경=줄무늬, 미실행=회색+✕, 미확인=종목색 점선+?, 미기록=회색 점선+?
   */
  function dotSVG(s, cls = 'dot') {
    const sport = s.sport;
    let inner;
    switch (s.status) {
      case 'missed':
        inner = `<circle class="d-bg" cx="12" cy="12" r="10.5"/><path class="d-x" d="M8 8l8 8M16 8l-8 8"/>`;
        break;
      case 'unknown': case 'unlogged':
        inner = `<circle class="d-bg" cx="12" cy="12" r="10"/><text class="d-q" x="12" y="16.4" text-anchor="middle">?</text>`;
        break;
      case 'change':
        inner = `<circle class="d-bg" cx="12" cy="12" r="10" fill="url(#stripe-${sport})"/><svg class="d-ic" x="6" y="6" width="12" height="12" viewBox="0 0 24 24"><use href="#i-${sport}"/></svg>`;
        break;
      default:
        inner = `<circle class="d-bg" cx="12" cy="12" r="10.5"/><svg class="d-ic" x="5.5" y="5.5" width="13" height="13" viewBox="0 0 24 24"><use href="#i-${sport}"/></svg>`;
    }
    return `<svg class="${cls} s-${sport} st-${s.status}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;
  }

  // 종목별 줄무늬 패턴 (변경 상태용) — 스프라이트에 한 번만 추가
  function injectPatterns() {
    const defs = $('svg defs');
    const colors = { swim: '#2D8FD5', bike: '#F2A93B', run: '#EE6C4D', other: '#8C79E0' };
    defs.insertAdjacentHTML('beforeend', SPORTS.map(sp =>
      `<pattern id="stripe-${sp}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
      `<rect width="5" height="5" fill="#fff"/><rect width="2.2" height="5" fill="${colors[sp]}" opacity=".45"/></pattern>`).join(''));
  }

  /* ── 식단 얼굴 (민트밥 캐릭터, 없으면 단순 원) ──────────────── */
  function faceSVG(rating, cls) {
    const mb = window.MealBuddy;
    if (mb && typeof mb.mealBuddySVG === 'function') {
      try {
        const label = rating ? `식단 ${U.ratingLabel[rating]}` : '식단 미기록';
        return mb.mealBuddySVG(rating || 'none', { label }).replace('<svg class="', `<svg class="${cls} `);
      } catch (e) { /* 단순 얼굴로 대체 */ }
    }
    const fill = { great: '#CFF2E5', good: '#FCEFD9', okay: '#FCEFD9', meh: '#FDE4DC', bad: '#E4EAE8' }[rating] || '#fff';
    return `<svg class="${cls}" viewBox="0 0 24 24" role="img" aria-label="식단 ${rating ? U.ratingLabel[rating] : '미기록'}"><circle cx="12" cy="12" r="10" fill="${fill}" stroke="#B8C7C1" ${rating ? '' : 'stroke-dasharray="3 2"'}/></svg>`;
  }

  /* ── 주간 집계 (필터 반영) ───────────────────────────────── */
  function weekStats(days) {
    let planned = 0, done = 0, min = 0, futurePlanned = 0, futureMin = 0;
    days.forEach(d => d.sessions.filter(passFilter).forEach(s => {
      if (s.status === 'done') { done++; min += s.w?.deviceMin || 0; }
      if (countsAsPlanned(s)) planned++;
      else if (s.p && s.p.kind !== 'candidate' && s.p.kind !== 'change' && !isDue(s.p)) { futurePlanned++; futureMin += s.p.plannedMin; }
    }));
    const started = days[0].date <= TODAY;
    const ended = days[6].date < TODAY;
    return { planned, done, min, futurePlanned, futureMin, started, ended, rate: planned ? done / planned : null };
  }

  // 완료율 링
  function ringSVG(rate, { size = 44, stroke = 5, dashed = false, color = 'var(--mint)', label = '' } = {}) {
    const r = (size - stroke) / 2, c = 2 * Math.PI * r, v = rate == null ? 0 : Math.max(0, Math.min(1, rate));
    return `<svg class="ring${dashed ? ' is-dashed' : ''}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${esc(label)}">
      <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/>
      <circle class="ring-val" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" style="stroke:${color}"
        stroke-dasharray="${(c * v).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    </svg>`;
  }

  function weekSummaryHTML(days) {
    const st = weekStats(days);
    const range = `${md(days[0].date)}–${md(days[6].date)}`;
    if (!st.started) {
      return `<div class="wk-sum is-future" aria-label="${range} 주 계획 ${st.futurePlanned}회, ${dur(st.futureMin)} 예정">
        ${ringSVG(0, { dashed: true, label: '' })}
        <div class="wk-text"><b class="wk-rate">계획</b><span class="wk-time num">${dur(st.futureMin)}</span><span class="wk-count num">${st.futurePlanned}회 예정</span></div>
      </div>`;
    }
    const pct = st.rate == null ? '–' : Math.round(st.rate * 100) + '%';
    const label = `${range} 주 완료율 ${pct}, 완료 ${st.done}회 / 계획 ${st.planned}회, 운동 ${durWords(st.min)}${st.ended ? '' : ', 진행 중'}`;
    return `<div class="wk-sum${st.ended ? '' : ' is-current'}" aria-label="${label}">
      <div class="wk-ring">${ringSVG(st.rate, { label })}<span class="wk-pct num">${pct}</span></div>
      <div class="wk-text">
        ${st.ended ? '' : '<b class="wk-rate is-live">진행 중</b>'}
        <span class="wk-time num">${dur(st.min)}</span>
        <span class="wk-count num">${st.done}/${st.planned}회 완료</span>
      </div>
    </div>`;
  }

  /* ── 날짜 칸 ─────────────────────────────────────────────── */
  const SLEEP_MAX = 540; // 9시간을 막대 끝으로
  function dayAria(d) {
    const parts = [longDate(d.date)];
    if (d.isToday) parts.push('오늘');
    if (d.holiday) parts.push(d.holiday);
    const ss = d.sessions.filter(passFilter);
    parts.push(ss.length ? ss.map(s => `${s.title} ${STATUS_LABEL[s.status]}`).join(', ') : '세션 없음');
    if (!d.isFuture) {
      parts.push(d.sleep?.actualMin != null ? `수면 ${durWords(d.sleep.actualMin)}` : '수면 미기록');
      parts.push(d.rating ? `식단 ${U.ratingLabel[d.rating]}` : '식단 미기록');
      if (d.weight) parts.push('체중 측정');
    }
    return parts.join('. ');
  }

  function dayCellHTML(d) {
    const ss = d.sessions.filter(passFilter);
    const am = ss.filter(s => s.time < '12:00'), pm = ss.filter(s => s.time >= '12:00');
    const cls = ['day', d.isToday && 'is-today fx-now', d.isFuture && 'is-future', !d.inMonth && 'is-out',
      d.holiday && 'is-holiday', d.dow === 6 && 'is-sat', d.dow === 0 && 'is-sun',
      state.selected === d.date && 'is-selected', d.streak && 'in-streak'].filter(Boolean).join(' ');
    const num = Number(d.date.slice(8));
    const monthPrefix = d.date.slice(8) === '01' || d.date === M.dates[0] ? `${Number(d.date.slice(5, 7))}/` : '';
    // 쉬는 날: 기본 일정이 없고 후보만 있었는데 아무것도 안 한 지난 날
    const rest = !d.isFuture && d.sessions.length && d.sessions.every(s => s.status === 'skipped');

    let foot = '';
    if (!d.isFuture) {
      const sl = d.sleep?.actualMin;
      const sleepBar = sl != null
        ? `<span class="sleepbar" title="수면 ${dur(sl)}"><i style="--w:${Math.min(1, sl / SLEEP_MAX).toFixed(3)}"></i></span><span class="sleep-num num">${round1(sl / 60)}h</span>`
        : `<span class="sleepbar is-missing" title="수면 미기록"></span><span class="sleep-num is-missing">?</span>`;
      foot = `<span class="day-foot">${icon('sleep', 'ic ic-sleep')}${sleepBar}<span class="face">${faceSVG(d.rating, 'face-svg')}</span></span>`;
    }

    return `<button type="button" class="${cls}" data-date="${d.date}" aria-label="${esc(dayAria(d))}" aria-pressed="${state.selected === d.date}" tabindex="${state.selected === d.date ? 0 : -1}">
      <span class="day-head">
        <span class="day-num num">${monthPrefix}${num}</span>
        ${d.isToday ? '<span class="today-tag">오늘</span>' : ''}
        ${d.holiday ? `<span class="holiday-tag">${esc(d.holiday)}</span>` : ''}
        ${d.weight ? `<span class="weight-mark" title="체중 측정">${icon('weight')}</span>` : ''}
      </span>
      <span class="slots">
        <span class="slot slot-am">${am.map(s => dotSVG(s)).join('')}</span>
        <span class="slot slot-pm">${pm.map(s => dotSVG(s)).join('')}${rest ? `<span class="rest-mark" title="쉬는 날(후보 선택 안 함)">${icon('sleep')}</span>` : ''}</span>
      </span>
      ${foot}
    </button>`;
  }

  function renderCalendar() {
    $('#calBody').innerHTML = WEEKS.map((w, i) =>
      `<div class="week${w.some(d => d.isToday) ? ' is-this-week' : ''}" data-week="${i}">${w.map(dayCellHTML).join('')}${weekSummaryHTML(w)}</div>`
    ).join('');
  }

  /* ── 기록 완전성 (하루 단위, 지금까지 기록돼 있어야 할 것만 센다) ──
   * 수면: 실제 수면 분 / 식단: 아침·점심·저녁 행(10·14·21시 이후부터 기대) / 체중: 월·수·금(09시 이후)
   * 운동: 끝났어야 할 기본 일정에 참석·불참이 적힌 운동 행 (변경된 원래 계획·후보는 제외)
   */
  const MEAL_DUE = { 아침: '10:00', 점심: '14:00', 저녁: '21:00' };
  const passed = (date, hhmm) => new Date(`${date}T${hhmm}:00+09:00`).getTime() <= NOW_MS;
  function completenessOf(d) {
    const c = { sleep: [0, 0], meal: [0, 0], weight: [0, 0], workout: [0, 0] };
    if (d.isFuture) return c;
    c.sleep = [d.sleep?.actualMin != null ? 1 : 0, 1];
    Object.entries(MEAL_DUE).forEach(([meal, due]) => {
      if (!passed(d.date, due)) return;
      c.meal[1]++;
      if (d.meals.some(m => m.meal === meal)) c.meal[0]++;
    });
    if ([1, 3, 5].includes(d.dow) && passed(d.date, '09:00')) c.weight = [d.weight ? 1 : 0, 1];
    d.sessions.forEach(s => {
      if (!s.p || s.p.kind !== 'base' || !isDue(s.p)) return;
      c.workout[1]++;
      if (s.w && (s.w.attendance === '참석' || s.w.attendance === '불참')) c.workout[0]++;
    });
    return c;
  }
  DAYS.forEach(d => {
    d.comp = completenessOf(d);
    const got = Object.values(d.comp).reduce((a, v) => a + v[0], 0), exp = Object.values(d.comp).reduce((a, v) => a + v[1], 0);
    d.compGot = got; d.compExp = exp;
    d.active = d.sessions.some(s => s.status === 'done');
  });
  const ELAPSED = DAYS.filter(d => !d.isFuture);

  /* ── 연속 기록 (스트릭) ──────────────────────────────────────
   * 운동 연속: 완료 세션이 하루 1개 이상인 날이 이어진 수. 오늘 아직 완료가 없으면 어제부터 센다.
   * 기록 연속: 그날 기대한 기록(수면·식단·체중·운동 출석)이 모두 채워진 날이 이어진 수.
   */
  function streak(test) {
    let i = ELAPSED.length - 1;
    if (!test(ELAPSED[i])) i--; // 오늘은 아직 진행 중일 수 있음
    const days = [];
    for (; i >= 0 && test(ELAPSED[i]); i--) days.push(ELAPSED[i]);
    let best = 0, run = 0;
    ELAPSED.forEach(d => { run = test(d) ? run + 1 : 0; best = Math.max(best, run); });
    return { current: days.length, best, days };
  }
  const STREAK_WORK = streak(d => d.active);
  const STREAK_LOG = streak(d => d.compExp > 0 && d.compGot === d.compExp);
  STREAK_WORK.days.forEach(d => { d.streak = true; });

  function renderStreaks() {
    const item = (cls, ic, label, s, unit, hint) => `<div class="streak ${cls}" title="${esc(hint)}">
      ${icon(ic, 'ic streak-ic')}
      <div><span class="streak-label">${label}</span><b class="num">${s.current}<span class="unit">${unit}</span></b><span class="streak-best num">최장 ${s.best}${unit}</span></div>
    </div>`;
    $('#streaks').innerHTML =
      item('is-work', 'flame', '운동 연속', STREAK_WORK, '일', '완료 세션이 있는 날이 이어진 수(달력 칸 아래 초록 띠)') +
      item('is-log', 'book', '기록 연속', STREAK_LOG, '일', '수면·식단·체중·운동 출석 기록이 모두 채워진 날이 이어진 수');
  }

  /* ── 월 요약 ─────────────────────────────────────────────── */
  function monthStats() {
    const sessions = ELAPSED.flatMap(d => d.sessions);
    const done = sessions.filter(s => s.status === 'done');
    const sports = SPORTS.map(sp => {
      const ds = done.filter(s => s.sport === sp);
      return { sport: sp, count: ds.length, min: ds.reduce((a, s) => a + (s.w?.deviceMin || 0), 0),
        km: round1(ds.reduce((a, s) => a + (s.w?.distanceKm || 0), 0)), hasKm: sp !== 'other' };
    });
    const planned = sessions.filter(countsAsPlanned).length;
    const attend = group => {
      const g = sessions.filter(s => s.p?.group === group && isDue(s.p));
      return { total: g.length, done: g.filter(s => s.status === 'done').length,
        missed: g.filter(s => s.status === 'missed').length,
        open: g.filter(s => s.status === 'unknown' || s.status === 'unlogged').length };
    };
    const sleeps = ELAPSED.map(d => d.sleep?.actualMin).filter(v => v != null);
    const weights = ELAPSED.filter(d => d.weight).map(d => ({ date: d.date, kg: d.weight.kg }));
    const weightExp = ELAPSED.reduce((a, d) => a + d.comp.weight[1], 0);
    const comp = {};
    ['sleep', 'meal', 'weight', 'workout'].forEach(k => {
      comp[k] = ELAPSED.reduce((a, d) => [a[0] + d.comp[k][0], a[1] + d.comp[k][1]], [0, 0]);
    });
    const got = Object.values(comp).reduce((a, v) => a + v[0], 0), exp = Object.values(comp).reduce((a, v) => a + v[1], 0);
    return {
      sports, done: done.length, planned, rate: planned ? done.length / planned : null,
      lesson: attend('lesson'), ground: attend('ground'),
      sleepAvg: sleeps.length ? Math.round(sleeps.reduce((a, v) => a + v, 0) / sleeps.length) : null,
      sleepDays: sleeps.length, days: ELAPSED.length,
      weights, weightExp, comp, compRate: exp ? got / exp : null, compGot: got, compExp: exp
    };
  }
  const MS = monthStats();

  function attendHTML(title, days, a, color) {
    const rate = a.total ? a.done / a.total : null;
    const notes = [a.missed && `미실행 ${a.missed}`, a.open && `미확인·미기록 ${a.open}`].filter(Boolean).join(' · ');
    return `<div class="att">
      <div class="att-ring">${ringSVG(rate, { size: 64, stroke: 7, color, label: `${title} 출석 ${a.done}/${a.total}회` })}<span class="att-pct num">${rate == null ? '–' : Math.round(rate * 100) + '%'}</span></div>
      <div class="att-text"><b>${title}</b><span class="muted">${days}</span><span class="num att-n">${a.done}<span class="unit">/${a.total}회 참석</span></span>${notes ? `<span class="att-note">${notes}</span>` : ''}</div>
    </div>`;
  }

  function weightSpark(ws) {
    if (ws.length < 2) return '';
    const W = 160, H = 44, P = 5;
    const idx = d => M.dates.indexOf(d);
    const x0 = idx(ws[0].date), x1 = idx(ws.at(-1).date);
    const kgs = ws.map(w => w.kg), lo = Math.min(...kgs) - 0.15, hi = Math.max(...kgs) + 0.15;
    const px = d => P + (idx(d) - x0) / Math.max(1, x1 - x0) * (W - 2 * P);
    const py = kg => P + (hi - kg) / (hi - lo) * (H - 2 * P);
    const pts = ws.map(w => `${px(w.date).toFixed(1)},${py(w.kg).toFixed(1)}`);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="체중 측정 ${ws.length}회 추이">
      <polyline points="${pts.join(' ')}"/>
      ${ws.map(w => `<circle cx="${px(w.date).toFixed(1)}" cy="${py(w.kg).toFixed(1)}" r="2.6"><title>${md(w.date)} ${w.kg}kg</title></circle>`).join('')}
    </svg>`;
  }

  function renderMonthSummary() {
    const s = MS;
    const maxMin = Math.max(...s.sports.map(x => x.min), 1);
    const sportRows = s.sports.map(x => `
      <div class="sp-row s-${x.sport}${state.filter !== 'all' && state.filter !== x.sport ? ' is-dim' : ''}">
        <span class="sp-name"><span class="sp-ic">${icon(x.sport)}</span>${SPORT_LABEL[x.sport]}</span>
        <span class="sp-count num">${x.count}<span class="unit">회</span></span>
        <span class="sp-bar" aria-hidden="true"><i style="--w:${(x.min / maxMin).toFixed(3)}"></i></span>
        <span class="sp-time num">${dur(x.min)}</span>
        <span class="sp-km num">${x.hasKm ? `${x.km}<span class="unit">km</span>` : '<span class="muted">–</span>'}</span>
      </div>`).join('');

    const ws = s.weights;
    const delta = ws.length >= 2 ? round1(ws.at(-1).kg - ws[0].kg) : null;
    const compRows = [['sleep', '수면'], ['meal', '식단'], ['weight', '체중'], ['workout', '운동 출석']].map(([k, label]) => {
      const [g, e] = s.comp[k];
      return `<div class="cp-row"><span>${label}</span><span class="cp-bar" aria-hidden="true"><i style="--w:${e ? (g / e).toFixed(3) : 0}"></i></span><span class="num">${g}/${e}</span></div>`;
    }).join('');

    $('#monthSummary').innerHTML = `
      <article class="ms-card ms-sports">
        <header class="ms-head"><h2>종목별 기록</h2><span class="ms-meta num">완료 ${s.done}/${s.planned}회 · ${s.rate == null ? '–' : Math.round(s.rate * 100) + '%'}</span></header>
        <div class="sp-table">${sportRows}</div>
        <p class="ms-foot">이동(전기자전거·자동차)은 운동 시간에서 뺐어요. 후보는 실제로 한 것만 계획 수에 넣었어요.</p>
      </article>
      <article class="ms-card ms-attend">
        <header class="ms-head"><h2>출석률</h2></header>
        ${attendHTML('수영 강습', '월·수·금 07:00', s.lesson, 'var(--swim)')}
        ${attendHTML('지상훈련', '화·목 20:00', s.ground, 'var(--other)')}
      </article>
      <article class="ms-card ms-body">
        <header class="ms-head"><h2>수면 · 체중</h2></header>
        <div class="kv">
          <span class="kv-ic s-sleep">${icon('sleep')}</span>
          <div><span class="kv-label">평균 수면</span><b class="kv-val num">${s.sleepAvg == null ? '미확인' : dur(s.sleepAvg)}</b><span class="kv-sub num">기록 ${s.sleepDays}/${s.days}일</span></div>
        </div>
        <div class="kv">
          <span class="kv-ic s-weight">${icon('weight')}</span>
          <div><span class="kv-label">체중 변화</span>
            <b class="kv-val num">${delta == null ? '–' : (delta > 0 ? '+' : delta < 0 ? '−' : '±') + Math.abs(delta).toFixed(1)}<span class="unit">kg</span></b>
            <span class="kv-sub num">${ws.length ? `${ws[0].kg} → ${ws.at(-1).kg}kg · 측정 ${ws.length}/${s.weightExp}회` : '측정 없음'}</span></div>
          ${weightSpark(ws)}
        </div>
      </article>
      <article class="ms-card ms-complete">
        <header class="ms-head"><h2>기록 완전성</h2></header>
        <div class="cp-big"><b class="num">${s.compRate == null ? '–' : Math.round(s.compRate * 100)}</b><span class="unit">%</span><span class="kv-sub num">${s.compGot}/${s.compExp}칸</span></div>
        <div class="cp-rows">${compRows}</div>
        <p class="ms-foot">지금까지 기록돼 있어야 할 칸만 셌어요(계산값).</p>
      </article>`;
    $('#scopeLine').textContent = `11/30(월) – 1/3(일) · 5주 · 오늘(12/16 14:30)까지 ${s.days}일 기준`;
  }

  /* ── 종목 필터 칩 ─────────────────────────────────────────── */
  function renderChips() {
    const opts = [['all', '전체', MS.done]].concat(MS.sports.map(x => [x.sport, SPORT_LABEL[x.sport], x.count]));
    $('#chips').innerHTML = opts.map(([key, label, n]) => `
      <button type="button" class="chip${key === 'all' ? '' : ' s-' + key}" data-filter="${key}" aria-pressed="${state.filter === key}">
        ${key === 'all' ? '' : `<span class="chip-dot" aria-hidden="true"></span>`}${label}<span class="chip-n num">${n}</span>
      </button>`).join('');
  }

  // 표시 규칙(범례) — 점 모양은 달력과 같은 함수로 그린다
  function renderLegend() {
    const st = ['done', 'change', 'planned', 'candidate', 'skipped', 'missed', 'unknown', 'unlogged'];
    const desc = {
      done: '완료(후보 수행 포함)', change: '변경된 원래 계획', planned: '예정(점선)', candidate: '선택 후보',
      skipped: '후보 선택 안 함(집계 제외)', missed: '미실행(불참)', unknown: '미확인(했다고 했지만 확인 전)', unlogged: '미기록(운동 행 없음)'
    };
    $('#legend').innerHTML = `<ul class="lg-list">${st.map(k => `<li>${dotSVG({ sport: k === 'missed' || k === 'unlogged' ? 'swim' : 'run', status: k })}<span>${desc[k]}</span></li>`).join('')}
      <li><span class="sleepbar lg-sleep"><i style="--w:.75"></i></span><span>실제 수면(9시간 = 끝)</span></li>
      <li><span class="weight-mark lg-mark">${icon('weight')}</span><span>체중 측정일</span></li>
      <li><span class="rest-mark">${icon('sleep')}</span><span>쉬는 날(후보만 있던 날)</span></li>
      <li><span class="lg-streak"></span><span>운동 연속 중인 날</span></li></ul>`;
  }

  /* ── 하루 상세 패널 ─────────────────────────────────────────── */
  const hhmm = v => (v ? U.hhmm(v) : null);
  const timeOr = v => hhmm(v) || '<span class="muted">미확인</span>';

  function sessionDetailHTML(s) {
    const w = s.w, p = s.p;
    const facts = [];
    if (s.status === 'done' && w) {
      facts.push(`<span>${icon('clock', 'ic ic-xs')}${timeOr(w.start)}–${timeOr(w.end)}</span>`);
      if (w.deviceMin != null) facts.push(`<span class="num"><b>${dur(w.deviceMin)}</b></span>`);
      if (w.distanceKm != null) facts.push(`<span class="num"><b>${w.distanceKm}</b><span class="unit">km</span></span>`);
      if (w.avgHr != null) facts.push(`<span class="num">평균 ${w.avgHr}<span class="unit">bpm</span></span>`);
    } else if (p && (s.status === 'planned' || s.status === 'candidate')) {
      facts.push(`<span class="num">${p.plannedMin}분 계획</span>`);
    }
    const memo = s.status === 'change' ? (p.note || '이 주에 변경됨') : (w?.memo || '');
    const src = s.status === 'done' && w ? `<span class="src">출처 ${esc(w.source)}${w.sourceId ? '' : ' · 원본 ID 없음'}</span>` : '';
    const kindTag = p?.kind === 'candidate' ? '<span class="kind-tag">후보</span>' : p?.kind === 'change' ? '<span class="kind-tag is-change">변경</span>' : '';
    const keyTag = p?.key ? '<span class="kind-tag is-key">핵심</span>' : '';
    return `<li class="ses s-${s.sport} st-${s.status}${passFilter(s) ? '' : ' is-dim'}">
      ${dotSVG(s, 'dot dot-lg')}
      <div class="ses-main">
        <div class="ses-top">
          <span class="ses-time num">${esc(s.time)}</span>
          <b class="ses-title">${esc(s.title)}</b>${kindTag}${keyTag}
          <span class="pill pill-${s.status}">${STATUS_LABEL[s.status]}</span>
        </div>
        <div class="ses-place muted">${esc(p?.place || w?.place || '')}</div>
        ${facts.length ? `<div class="ses-facts">${facts.join('')}</div>` : ''}
        ${memo ? `<p class="ses-memo">${esc(memo)}</p>` : ''}
        ${src}
      </div>
    </li>`;
  }

  function daySummaryLine(d) {
    const by = st => d.sessions.filter(s => s.status === st).length;
    if (!d.sessions.length) return '계획된 세션이 없는 날이에요.';
    if (d.isFuture) {
      const base = d.sessions.filter(s => s.p?.kind === 'base').length, cand = by('candidate');
      return `계획만 있는 날 · 기본 ${base}개${cand ? ` · 후보 ${cand}개` : ''}`;
    }
    const parts = [];
    [['done', '완료'], ['planned', '예정'], ['missed', '미실행'], ['unknown', '미확인'], ['unlogged', '미기록'], ['change', '변경'], ['skipped', '후보 선택 안 함']]
      .forEach(([k, label]) => { const n = by(k); if (n) parts.push(`${label} ${n}`); });
    return parts.join(' · ');
  }

  function renderDetail() {
    const d = dayOf.get(state.selected);
    const i = M.dates.indexOf(d.date);
    const prev = M.dates[i - 1], next = M.dates[i + 1];

    // 식사: 기록된 행 + 시간이 지났는데 없는 기본 끼니(미기록)
    const missingMeals = d.isFuture ? [] : Object.entries(MEAL_DUE)
      .filter(([meal, due]) => passed(d.date, due) && !d.meals.some(m => m.meal === meal)).map(([meal]) => meal);
    const order = { 아침: 1, 점심: 2, 간식: 3, 보급: 3, 저녁: 4 };
    const mealRows = d.meals.slice().sort((a, b) => (a.time || '').localeCompare(b.time || '') || order[a.meal] - order[b.meal]).map(m => `
      <li class="meal">
        <span class="meal-face">${faceSVG(m.rating, 'face-svg')}</span>
        <div><div class="meal-top"><b>${esc(m.meal)}</b><span class="num muted">${m.time || '시각 없음'}</span>${m.rating ? `<span class="rate rate-${m.rating}">${U.ratingLabel[m.rating]}</span>` : '<span class="rate">미평가</span>'}</div>
        <span class="meal-food">${esc(m.food)}${m.carbsG ? ` · 탄수화물 ${m.carbsG}g` : ''}</span></div>
      </li>`).join('') + missingMeals.map(meal => `
      <li class="meal is-missing">
        <span class="meal-face">${faceSVG(null, 'face-svg')}</span>
        <div><div class="meal-top"><b>${meal}</b><span class="rate">미기록</span></div><span class="meal-food muted">기록 없음</span></div>
      </li>`).join('');

    const moveRows = d.moves.map(mv => `
      <li class="move">${icon('commute', 'ic ic-move')}
        <span><b>${esc(mv.from)} → ${esc(mv.to)}</b><span class="muted"> · ${esc(mv.mode)} · ${esc(mv.purpose)}</span></span>
        <span class="num move-km">${mv.km}<span class="unit">km</span></span>
        <span class="num muted move-time">${mv.depart || '미확인'}–${mv.arrive || '미확인'}</span>
      </li>`).join('');

    const sl = d.sleep;
    const sleepHTML = d.isFuture ? '' : `
      <div class="life">
        <div class="life-item">${icon('sleep', 'ic life-ic is-sleep')}<div><span class="kv-label">수면 (기상일 기준)</span>
          ${sl ? `<b class="num">${sl.actualMin != null ? dur(sl.actualMin) : '<span class="muted">미확인</span>'}</b><span class="kv-sub num">${hhmm(sl.start) || '미확인'} → ${hhmm(sl.wake) || '미확인'} · ${esc(sl.source)}</span>`
                : '<b class="muted">미기록</b>'}</div></div>
        <div class="life-item">${icon('weight', 'ic life-ic is-weight')}<div><span class="kv-label">체중</span>
          ${d.weight ? `<b class="num">${d.weight.kg}<span class="unit">kg</span></b><span class="kv-sub num">${d.weight.time} 측정</span>`
                     : `<b class="muted">${[1, 3, 5].includes(d.dow) ? '미측정' : '측정일 아님'}</b>`}</div></div>
      </div>`;

    const comp = d.compExp ? `<span class="dt-comp num" title="그날 기대한 기록 칸 중 채워진 칸">기록 ${d.compGot}/${d.compExp}</span>` : '';

    $('#detail').innerHTML = `
      <div class="dt-head">
        <button type="button" class="icon-btn" data-go="${prev || ''}" ${prev ? '' : 'disabled'} aria-label="전날">${icon('chev-l')}</button>
        <div class="dt-title">
          <h2 id="detailTitle">${longDate(d.date)}</h2>
          <div class="dt-tags">${d.isToday ? '<span class="today-tag">오늘</span>' : ''}${d.isFuture ? '<span class="future-tag">계획</span>' : ''}${d.holiday ? `<span class="holiday-tag">${esc(d.holiday)}</span>` : ''}${comp}</div>
        </div>
        <button type="button" class="icon-btn" data-go="${next || ''}" ${next ? '' : 'disabled'} aria-label="다음 날">${icon('chev-r')}</button>
        <button type="button" class="icon-btn dt-close" data-close aria-label="상세 닫기">${icon('close')}</button>
      </div>
      <p class="dt-sum">${esc(daySummaryLine(d))}</p>
      <section class="dt-sec"><h3>세션</h3>
        ${d.sessions.length ? `<ul class="ses-list">${d.sessions.map(sessionDetailHTML).join('')}</ul>` : '<p class="muted empty">세션 없음</p>'}
      </section>
      ${moveRows ? `<section class="dt-sec"><h3>운동 이동 <span class="muted h3-note">훈련 시간과 별도</span></h3><ul class="move-list">${moveRows}</ul></section>` : ''}
      ${d.isFuture ? '' : `<section class="dt-sec"><h3>식사</h3>${mealRows ? `<ul class="meal-list">${mealRows}</ul>` : '<p class="muted empty">식사 기록 없음</p>'}</section>`}
      ${sleepHTML ? `<section class="dt-sec"><h3>수면 · 체중</h3>${sleepHTML}</section>` : ''}
      <a class="day-link" href="../daily/#${d.date}">${icon('clock')}<span>이 날 일간 타임라인 보기</span>${icon('chev-r')}</a>`;
  }

  /* ── 선택·시트 ─────────────────────────────────────────────── */
  const sheetMQ = window.matchMedia('(max-width: 1099px)');
  let lastFocus = null;

  function openSheet() {
    if (!sheetMQ.matches) return;
    lastFocus = document.activeElement;
    $('#backdrop').hidden = false;
    $('#detail').classList.add('is-open');
    $('#detail').setAttribute('role', 'dialog');
    $('#detail').setAttribute('aria-modal', 'true');
    $('#detail').setAttribute('aria-labelledby', 'detailTitle');
    document.body.classList.add('sheet-open');
    requestAnimationFrame(() => $('#detail [data-close]')?.focus());
  }
  function closeSheet() {
    if (!$('#detail').classList.contains('is-open')) return;
    $('#detail').classList.remove('is-open');
    $('#detail').removeAttribute('role');
    $('#detail').removeAttribute('aria-modal');
    $('#backdrop').hidden = true;
    document.body.classList.remove('sheet-open');
    const cell = $(`.day[data-date="${state.selected}"]`);
    (cell || lastFocus)?.focus();
  }

  function select(date, { focusCell = false, open = false } = {}) {
    if (!dayOf.has(date)) return;
    state.selected = date;
    renderCalendar();
    if (window.FX) FX.watch($('#calBody'));
    renderDetail();
    if (focusCell) $(`.day[data-date="${date}"]`)?.focus();
    if (open) openSheet();
    else if ($('#detail').classList.contains('is-open')) requestAnimationFrame(() => $('#detail [data-close]')?.focus());
  }

  /* ── 시작 ─────────────────────────────────────────────────── */
  function renderAll() {
    renderCalendar();
    if (window.FX) FX.watch($('#calBody')); // 오늘 칸 펄스: 화면 밖이면 멈춤
    renderMonthSummary();
    renderChips();
    renderDetail();
  }

  $('#chips').addEventListener('click', e => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    state.filter = b.dataset.filter;
    renderAll();
    $(`#chips [data-filter="${state.filter}"]`).focus();
  });

  $('#calBody').addEventListener('click', e => {
    const cell = e.target.closest('.day');
    if (cell) select(cell.dataset.date, { focusCell: true, open: true });
  });

  // 방향키로 날짜 이동(←→ 하루, ↑↓ 한 주), Home/End = 주 처음·끝
  $('#calBody').addEventListener('keydown', e => {
    const cell = e.target.closest('.day');
    if (!cell) return;
    const i = M.dates.indexOf(cell.dataset.date);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    let j = null;
    if (step) j = i + step;
    if (e.key === 'Home') j = i - (i % 7);
    if (e.key === 'End') j = i - (i % 7) + 6;
    if (j == null || j < 0 || j >= M.dates.length) return;
    e.preventDefault();
    select(M.dates[j], { focusCell: true });
  });

  $('#detail').addEventListener('click', e => {
    const go = e.target.closest('[data-go]');
    if (go && go.dataset.go) {
      // 패널을 다시 그려도 같은 방향 버튼에 초점을 남긴다
      const label = go.getAttribute('aria-label');
      select(go.dataset.go);
      const again = $(`#detail [aria-label="${label}"]`);
      (again && !again.disabled ? again : $('#detail [data-close]'))?.focus();
      return;
    }
    if (e.target.closest('[data-close]')) closeSheet();
  });
  $('#backdrop').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });
  sheetMQ.addEventListener('change', () => { if (!sheetMQ.matches) closeSheet(); });

  renderStreaks();
  // 이어지고 있는 연속 기록 카드에 빛 줄기 1회(공통 이펙트)
  if (window.FX) {
    if (STREAK_WORK.current > 0) FX.shine('.streak.is-work', { delay: 300 });
    if (STREAK_LOG.current > 0) FX.shine('.streak.is-log', { delay: 520 });
  }
  renderLegend();

  injectPatterns();
  renderAll();

  // 디버그·확인용으로 노출 (화면 동작에는 쓰지 않음)
  window.MONTHLY_VIEW = { DAYS, WEEKS, weekStats, sessionsOf };
})();
