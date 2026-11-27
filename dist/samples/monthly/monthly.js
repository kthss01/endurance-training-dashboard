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
        <span class="wk-time num">${dur(st.min)}</span>
        <span class="wk-count num">${st.done}/${st.planned}회${st.ended ? '' : ' · 진행 중'}</span>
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
    const cls = ['day', d.isToday && 'is-today', d.isFuture && 'is-future', !d.inMonth && 'is-out',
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

  /* ── 시작 ─────────────────────────────────────────────────── */
  function renderAll() {
    renderCalendar();
  }

  injectPatterns();
  renderAll();

  // 디버그·확인용으로 노출 (화면 동작에는 쓰지 않음)
  window.MONTHLY_VIEW = { DAYS, WEEKS, weekStats, sessionsOf };
})();
