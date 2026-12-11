/*
 * 메인 대시보드 디자인 샘플 — 인라인 SVG + 바닐라 JS (외부 라이브러리 없음)
 * 데이터: ../shared/sample-data.js (합성 데이터, 실제 개인 기록 아님)
 */
(() => {
  'use strict';

  const S = window.SAMPLE;
  const U = window.SAMPLE_UTIL;
  const SPORTS = ['swim', 'bike', 'run', 'other'];
  const LABEL = U.sportLabel;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 보기 시점 — 같은 데이터를 "주 중반"과 "주 마감" 시점으로 잘라 상태 규칙(계획·미기록·미실행)을 보여준다
  const VIEWS = {
    mid: { asOf: '2026-12-04T21:00+09:00', sub: '12월 4일(금) 21:00 기준 · 주말 점검 전', reviewDone: false },
    final: { asOf: '2026-12-06T21:00+09:00', sub: '12월 6일(일) 21:00 기준 · 주말 점검 완료', reviewDone: true }
  };

  /* ── 이 화면에서만 쓰는 샘플 보조값 (공통 데이터에 없는 값, 합성) ── */
  // 주말 점검에서 '생략'으로 확인된 계획 — SAMPLE.weeklyReview.patterns 3번 근거. 점검 전에는 '미기록'으로 둔다
  const CONFIRMED_SKIPS = new Set(['2026-12-03|Zwift']);
  // 지난 7주 계획 총량(분) — 추세 차트 점선용 합성값. 기준 주는 SAMPLE.plan 합계로 계산한다
  const PAST_PLAN_MIN = [420, 450, 450, 480, 510, 540, 480];
  // 시간당 탄수화물 목표 — weeklyReview.patterns 2번 '목표(60g)' 근거, 라이딩에만 적용
  const CARB_TARGET_GPH = { bike: 60 };

  /* ── 공통 도우미 ── */
  const $ = (sel) => document.querySelector(sel);
  const ms = (iso) => new Date(iso).getTime();
  const dayStart = (d) => ms(d + 'T00:00+09:00');
  const dayEnd = (d) => ms(d + 'T23:59+09:00');
  const kstDate = (t) => new Date(t + 9 * 3600e3).toISOString().slice(0, 10);
  const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / 864e5);
  const md = (d) => `${+d.slice(5, 7)}.${d.slice(8, 10)}`;
  const mdKo = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
  const dow = (d) => '일월화수목금토'[new Date(d + 'T12:00+09:00').getUTCDay()];
  const sum = (arr, f = (x) => x) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const icon = (name, cls = '') => `<svg class="ico ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const spIcon = (sp) => `<span class="sp sp-${sp}">${icon(sp)}</span>`;
  // 분 → "7h 52m" (단위 작게)
  const durHTML = (min) => {
    if (min == null) return '–';
    const h = Math.floor(min / 60), m = Math.round(min % 60);
    return h ? `${h}<small class="u">h</small> ${String(m).padStart(2, '0')}<small class="u">m</small>` : `${m}<small class="u">m</small>`;
  };
  const minOfDay = (iso) => { const m = String(iso).match(/T(\d{2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
  const clock = (min) => { const v = ((Math.round(min) % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`; };

  const STATE = {
    done: { label: '완료', ico: 'check' },
    changed: { label: '변경', ico: 'swap' },
    planned: { label: '계획', ico: 'clock' },
    missed: { label: '미실행', ico: 'x' },
    unknown: { label: '미기록', ico: 'q' },
    skipped: { label: '선택 안 함', ico: 'dash' },
    rest: { label: '휴식', ico: 'rest' }
  };
  // 상태 라벨: 참석 상태가 '미확인'이면 미기록 대신 '미확인', 불참이면 '불참'
  const stateLabel = (s) => (s.status === 'unknown' && s.w && s.w.attendance === '미확인' ? '미확인'
    : s.status === 'missed' && s.w && s.w.attendance === '불참' ? '불참' : STATE[s.status].label);
  // 기타 운동 하위 아이콘 (지상훈련·필라테스·계단), 없으면 덤벨
  const subIcon = (s) => {
    if (s.sport !== 'other' && !(s.w && s.w.sport === 'other')) return s.w && s.actualMin ? s.w.sport : s.sport;
    const t = (s.w && s.w.subType) || s.title;
    return /지상훈련/.test(t) ? 'ground' : /필라테스/.test(t) ? 'pilates' : /계단/.test(t) ? 'stairs' : 'other';
  };
  // 계획 수에 넣을 세션: 기본·변경 전부 + 실제로 한 후보 (안 한 후보는 미실행이 아님)
  const counted = (s) => s.kind !== 'candidate' || s.actualMin > 0;

  /* ── 시점별 상태 계산 ── */
  function compute(viewKey) {
    const V = VIEWS[viewKey];
    const now = ms(V.asOf);
    const today = kstDate(now);
    const byId = Object.fromEntries(S.workouts.map((w) => [w.id, w]));
    const isDone = (w) => w.attendance === '참석' && w.end && ms(w.end) <= now;

    const sessions = S.plan.map((p) => {
      const w = p.workoutId ? byId[p.workoutId] : null;
      let status;
      const slotStart = ms(`${p.date}T${p.time || '23:59'}+09:00`);
      if (w && isDone(w)) status = w.sport !== p.sport ? 'changed' : 'done';
      else if (p.kind === 'change' && slotStart <= now) status = 'changed'; // 그 주 변경으로 대체된 기본 일정
      else if (w && w.attendance === '불참' && dayStart(p.date) <= now) status = 'missed';
      else if (w && w.attendance === '미확인' && slotStart <= now) status = 'unknown'; // 했다고 했지만 기록 확인 전
      else if (dayEnd(p.date) > now) status = 'planned';
      else if (p.kind === 'candidate') status = 'skipped'; // 후보는 안 해도 미실행이 아님
      else if (V.reviewDone && CONFIRMED_SKIPS.has(`${p.date}|${p.title}`)) status = 'missed';
      else status = 'unknown'; // 지난 날인데 기록도 확인도 없음(또는 참석 미확인) → 추정하지 않음
      const actualMin = w && isDone(w) ? w.deviceMin : 0;
      return { ...p, w, status, actualMin };
    });
    // 계획에 없던 실제 운동(현재 샘플에는 없음)은 '변경'으로 추가
    const linked = new Set(S.plan.map((p) => p.workoutId).filter(Boolean));
    S.workouts.filter((w) => !linked.has(w.id) && isDone(w)).forEach((w) => sessions.push({
      date: w.date, sport: w.sport, title: w.name, plannedMin: 0, key: false, w, status: 'changed', unplanned: true, actualMin: w.deviceMin
    }));

    const bySport = {};
    SPORTS.forEach((sp) => { bySport[sp] = { plan: 0, actual: 0, km: 0, count: 0 }; });
    sessions.filter(counted).forEach((s) => { bySport[s.sport].plan += s.plannedMin; });
    sessions.filter((s) => s.actualMin > 0).forEach((s) => {
      const b = bySport[s.w.sport]; b.actual += s.actualMin; b.km += s.w.distanceKm || 0; b.count += 1;
    });

    const cnt = sessions.filter(counted);
    // 주간 운동 이동(전기자전거 등) — 출퇴근과 별도로 운동 이동만 집계
    const moves = (S.moves || []).filter((m) => ms(`${m.date}T${m.arrive || '23:59'}+09:00`) <= now);
    const moveBy = {};
    moves.forEach((m) => {
      const b = moveBy[m.mode] || (moveBy[m.mode] = { km: 0, n: 0, min: 0 });
      b.km += m.km; b.n += 1;
      if (m.depart && m.arrive) b.min += minOfDay(`T${m.arrive}`) - minOfDay(`T${m.depart}`);
    });
    return {
      V, viewKey, now, today, sessions, bySport, moveBy,
      planTotal: sum(cnt, (s) => s.plannedMin),
      actualTotal: sum(sessions, (s) => s.actualMin),
      kmTotal: sum(SPORTS, (sp) => bySport[sp].km),
      doneCount: sessions.filter((s) => s.actualMin > 0).length,
      plannedCount: cnt.length,
      keyTotal: cnt.filter((s) => s.key).length,
      keyDone: cnt.filter((s) => s.key && s.actualMin > 0).length,
      remainingMin: sum(sessions.filter((s) => s.status === 'planned' && s.kind !== 'candidate'), (s) => s.plannedMin)
    };
  }

  /* ── 사이드바 D-day ── */
  function renderSidebar(st) {
    const next = S.events.find((e) => dayStart(e.start) >= dayStart(st.today));
    if (!next) return;
    const d = daysBetween(st.today, next.start);
    const span = 180; // 링: 180일을 한 바퀴로 보고 남은 일수만큼 비움
    const r = 25, c = 2 * Math.PI * r, off = c * Math.min(d / span, 1);
    $('#sideRace').innerHTML = `
      <div class="dday-ring" role="img" aria-label="${esc(next.title)}까지 ${d}일">
        <svg viewBox="0 0 58 58" aria-hidden="true"><circle class="t" cx="29" cy="29" r="${r}"/><circle class="f" cx="29" cy="29" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>
        <span>${d}<small>DAYS</small></span>
      </div>
      <div><strong>${esc(next.title)}</strong><span class="meta">${next.start.replace(/-/g, '. ')} · D-${d}</span></div>`;
  }

  /* ── 개요: 종목 링 ── */
  function renderRings(st) {
    const R = [96, 76, 56, 36], W = 15;
    const pctAll = st.planTotal ? st.actualTotal / st.planTotal : 0;
    const rings = SPORTS.map((sp, i) => {
      const b = st.bySport[sp], r = R[i], c = 2 * Math.PI * r;
      const p = b.plan ? b.actual / b.plan : 0;
      const main = Math.min(p, 1), over = Math.max(0, Math.min(p - 1, 1));
      return `<g style="--c:var(--${sp})" transform="rotate(-90 110 110)">
        <circle class="ring-track" cx="110" cy="110" r="${r}" stroke-width="${W}"/>
        ${main > 0 ? `<circle class="ring-fill" cx="110" cy="110" r="${r}" stroke-width="${W}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-to="${c * (1 - main)}"${p >= 1 ? ' data-full="1"' : ''}/>` : ''}
        ${over > 0 ? `<circle class="ring-over" cx="110" cy="110" r="${r}" stroke-width="${W}" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-to="${c * (1 - over)}" style="transition-delay:.9s"/>` : ''}
      </g>`;
    }).join('');
    const aria = SPORTS.map((sp) => `${LABEL[sp]} 계획 ${st.bySport[sp].plan}분 중 ${st.bySport[sp].actual}분`).join(', ');
    const list = SPORTS.map((sp) => {
      const b = st.bySport[sp], p = b.plan ? b.actual / b.plan : 0;
      return `<li class="sp-${sp}">${spIcon(sp)}
        <div><span class="name">${LABEL[sp]}</span><span class="vals tnum">${U.dur(b.actual)} / 계획 ${U.dur(b.plan)}${b.km ? ` · ${b.km.toFixed(1)}km` : ''}</span>
        <div class="mini"><i style="--p:${Math.min(p, 1)}"></i></div></div>
        <span class="pct tnum"><span class="count" data-to="${Math.round(p * 100)}">0</span>%</span></li>`;
    }).join('');
    $('#ringWrap').innerHTML = `
      <svg class="rings" viewBox="0 0 220 220" role="img" aria-label="종목별 계획 대비 실제 시간: ${aria}">
        ${rings}
        <text class="ring-center" x="110" y="112"><tspan class="big count" data-to="${Math.round(pctAll * 100)}" data-suffix="%">0%</tspan></text>
        <text class="ring-center" x="110" y="132"><tspan class="lbl">계획 시간 대비</tspan></text>
      </svg>
      <ul class="ring-list">${list}</ul>`;
    $('#ringChip').textContent = `${U.dur(st.actualTotal)} / ${U.dur(st.planTotal)}`;
  }

  /* ── 개요: 세션 진행 ── */
  function renderStats(st) {
    // 계획 수에 들어가는 세션만 칸으로 (안 한 후보는 제외)
    const ordered = st.sessions.filter((s) => counted(s) || s.status === 'planned')
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const pips = ordered.map((s, i) => `<span class="pip s-${s.status} sp-${s.sport}" style="--i:${i}" title="${dow(s.date)} ${s.time || ''} ${esc(s.title)} · ${stateLabel(s)}"></span>`).join('');
    const missed = st.sessions.filter((s) => s.status === 'missed');
    const unknown = st.sessions.filter((s) => s.status === 'unknown');
    const issues = [...missed, ...unknown].map((s) => `${dow(s.date)} ${s.title} ${stateLabel(s)}`);
    const alert = issues.length
      ? `<div class="alert-line">${icon('x')}<span><b>${issues.join(' · ')}</b>${unknown.length ? ' — 미기록·미확인은 주말 점검에서 확인' : ''}</span></div>`
      : `<div class="alert-line ok">${icon('check')}<span>빠진 세션 없이 진행 중이에요.</span></div>`;
    const skipped = st.sessions.filter((s) => s.status === 'skipped').length;
    // 운동 이동 합계 (전기자전거 등)
    const moveHTML = Object.entries(st.moveBy).map(([mode, b]) =>
      `<span class="move"><b>${esc(mode)}</b> ${b.km.toFixed(1)}km · ${b.n}회${b.min ? ` · ${U.dur(b.min)}` : ''}</span>`).join('');

    // 기록 완전성 (OPERATIONS.md 주말 점검 5번)
    const swimLessons = st.sessions.filter((s) => s.title === '수영 강습');
    const lessonDone = swimLessons.filter((s) => s.actualMin > 0).length;
    const sleepRows = S.sleep.filter((r) => ms(r.wake) <= st.now);
    const sleepFull = sleepRows.filter((r) => r.actualMin != null).length;
    const weights = S.weight.filter((r) => dayStart(r.date) <= st.now);
    const meals = S.meals.filter((m) => mealTime(m) <= st.now);
    const photos = meals.filter((m) => m.photo).length;
    const avgW = weights.length ? (sum(weights, (w) => w.kg) / weights.length).toFixed(1) : '–';
    const elapsed = U.weekDates().filter((d) => dayStart(d.date) <= st.now).length;

    $('#statsBody').innerHTML = `
      <div class="big-line"><strong class="tnum"><span class="count" data-to="${st.doneCount}">0</span></strong><span class="of">/ ${st.plannedCount} 세션 완료</span></div>
      <div class="pips" style="--n:${ordered.length}" aria-hidden="true">${pips}</div>
      <div class="pip-key">${['done', 'changed', 'planned', 'missed', 'unknown'].map((k) => `<span><span class="pip s-${k} sp-run"></span>${STATE[k].label}</span>`).join('')}${skipped ? `<span>· 선택 안 한 후보 ${skipped}개 제외</span>` : ''}</div>
      <div class="metrics">
        <div class="metric"><span>훈련 시간</span><strong class="tnum"><span class="count" data-to="${st.actualTotal}" data-fmt="dur">0</span></strong><small>/ ${U.dur(st.planTotal)} 계획</small></div>
        <div class="metric"><span>거리</span><strong class="tnum"><span class="count" data-to="${st.kmTotal.toFixed(1)}" data-dec="1">0</span><small class="u">km</small></strong><small>수영 ${st.bySport.swim.km.toFixed(2)}km 포함</small></div>
        <div class="metric"><span>핵심 세션 ★</span><strong class="tnum"><span class="count" data-to="${st.keyDone}">0</span> / ${st.keyTotal}</strong><small>${st.remainingMin ? `남은 계획 ${U.dur(st.remainingMin)}` : '이번 주 마감'}</small></div>
      </div>
      ${alert}
      <div class="moves" aria-label="주간 운동 이동">${icon('bike')}<span class="ml">운동 이동</span>${moveHTML || '<span class="move">기록 없음</span>'}</div>
      <div class="complete" aria-label="기록 완전성">
        <span>수영 강습 <b>${lessonDone}/${swimLessons.length}</b> 참석</span>
        <span class="${sleepFull < sleepRows.length ? 'part' : ''}">수면 <b>${sleepFull}/${elapsed}</b>일${sleepRows.length > sleepFull ? ` · ${sleepRows.length - sleepFull}일 기상만` : ''}</span>
        <span>체중 <b>${weights.length}</b>회 · 평균 ${avgW}kg</span>
        <span class="${photos ? '' : 'part'}">식단 <b>${meals.length}</b>건 · 사진 ${photos}</span>
      </div>`;
    $('#statsChip').textContent = st.V.reviewDone ? '주간 확정' : '진행 중';
  }

  // 식사 시각(없으면 해당 날짜 시작으로 보고 표시만)
  function mealTime(m) { return m.time ? ms(`${m.date}T${m.time}+09:00`) : dayStart(m.date); }

  /* ── 주간 계획 vs 실제 ── */
  function sessionHTML(s) {
    const meta = (() => {
      const plan = s.plannedMin ? `계획 ${U.dur(s.plannedMin)}` : '계획 외';
      if (s.status === 'done') {
        const w = s.w, bits = [U.dur(s.actualMin)];
        if (w.distanceKm) bits.push(`${w.distanceKm}km`);
        return bits.join(' · ');
      }
      if (s.status === 'changed') return s.actualMin ? `<s>${plan}</s> → ${U.dur(s.actualMin)}` : `<s>${plan}</s> · ${esc(s.note || '변경')}`;
      if (s.status === 'missed') return `${plan} · ${s.w && s.w.memo ? esc(s.w.memo) : '주말 점검에서 생략 확인'}`;
      if (s.status === 'unknown') return `${plan} · ${s.w && s.w.memo ? esc(s.w.memo) : '기록 없음, 확인 필요'}`;
      if (s.status === 'skipped') return `${plan} · 후보, 이번 주는 선택 안 함`;
      return plan;
    })();
    const stt = STATE[s.status];
    const label = stateLabel(s);
    const title = s.status === 'changed' && s.w && !s.unplanned ? s.w.name : s.title;
    const kindTag = s.kind === 'candidate' ? '<span class="kind">후보</span>' : '';
    const where = `${s.time ? `<span class="tnum">${s.time}</span>` : ''}${s.place ? `<span class="place">${esc((s.w && s.w.place) || s.place)}</span>` : ''}`;
    return `<div class="sess s-${s.status} sp-${s.sport} ${s.kind === 'candidate' ? 'cand' : ''}" title="${LABEL[s.sport]} · ${esc(title)} · ${label}${s.kind ? ` · ${U.planKindLabel[s.kind]}` : ''}">
      <span class="sess-ico">${icon(subIcon(s))}</span>
      <div class="sess-body"><span class="where">${where}${kindTag}<span class="st">${icon(stt.ico)}${label}</span></span><strong>${esc(title)}${s.key ? '<span class="key" aria-label="핵심 세션">★</span>' : ''}</strong><span class="sess-meta">${meta}</span></div>
    </div>`;
  }

  function renderLegend() {
    // 3.3 상태 규칙 범례 — 실제 화면과 같은 스타일의 축소판
    const demo = [
      ['done', 'run', '꽉 찬 종목 색'], ['changed', 'bike', '줄무늬 + 취소선'], ['planned', 'swim', '점선 테두리'],
      ['missed', 'run', '회색 + 취소선'], ['unknown', 'swim', '미기록·미확인: 회색 점선 + ?'], ['skipped', 'bike', '안 한 후보: 옅게'], ['rest', 'rest', '달 아이콘']
    ];
    $('#stateLegend').innerHTML = demo.map(([s, sp, desc]) => `<li><span class="sess s-${s} sp-${sp}"><span class="sess-ico">${icon(sp === 'rest' ? 'rest' : sp)}</span><span class="st">${icon(STATE[s].ico)}${STATE[s].label}</span></span>${desc}</li>`).join('');
  }

  function renderWeek(st, filter) {
    const days = U.weekDates();
    const perDay = days.map((d) => st.sessions.filter((s) => s.date === d.date && (filter === 'all' || s.sport === filter)));
    // 계획 막대에는 기본·변경 + 실제로 한 후보만 (안 한 후보·예정 후보는 카드로만 표시)
    const planOf = (ss) => sum(ss.filter(counted), (s) => s.plannedMin);
    const maxMin = Math.max(60, ...perDay.map((ss) => Math.max(planOf(ss), sum(ss, (s) => s.actualMin))));
    // 하루 2세션 배치: 12시 이전은 오전, 이후는 오후·저녁
    const slots = (ss) => [['오전', ss.filter((s) => (s.time || '12:00') < '12:00')], ['오후·저녁', ss.filter((s) => (s.time || '12:00') >= '12:00')]]
      .map(([l, xs]) => `<div class="slot"><span class="slot-l">${l}</span>${xs.length ? xs.map(sessionHTML).join('') : '<span class="slot-empty">일정 없음</span>'}</div>`).join('');
    $('#weekGrid').innerHTML = days.map((d, i) => {
      const ss = perDay[i];
      const isToday = d.date === st.today;
      const future = dayStart(d.date) > st.now;
      const planMin = planOf(ss), actMin = sum(ss, (s) => s.actualMin);
      const body = ss.length
        ? slots(ss)
        : `<div class="sess s-rest sp-rest"><span class="sess-ico">${icon('rest')}</span><div class="sess-body"><strong>${filter === 'all' ? '휴식일' : '해당 종목 없음'}</strong><span class="sess-meta">${filter === 'all' ? '의도한 휴식' : '다른 종목 일정'}</span></div></div>`;
      // 막대 한 층의 폭 = 그날 분 / 주간 최대 분, 층 안의 조각 = 세션 분 / 그날 분
      const seg = (sp, min, total) => `<i class="sp-${sp}" style="width:${(min / total) * 100}%"></i>`;
      const bars = ss.length ? `
        <div class="day-bars" role="img" aria-label="계획 ${planMin}분, 실제 ${actMin}분">
          <div class="dbar">
            <div class="lay plan" style="--w:${(planMin / maxMin) * 100}%">${ss.filter((s) => counted(s) && s.plannedMin).map((s) => seg(s.sport, s.plannedMin, planMin)).join('')}</div>
            <div class="lay act" style="--w:${(actMin / maxMin) * 100}%">${ss.filter((s) => s.actualMin).map((s) => seg(s.w.sport, s.actualMin, actMin)).join('')}</div>
          </div>
          <div class="dbar-label tnum"><span>실제 <b>${U.dur(actMin)}</b></span><span>계획 ${U.dur(planMin)}</span></div>
        </div>` : '';
      return `<article class="day ${isToday ? 'today' : ''} ${future ? 'future' : ''}" aria-label="${d.day}요일 ${d.dayNum}일">
        <div class="day-head"><span>${d.day}${isToday ? '<span class="today-tag">오늘</span>' : ''}</span><strong class="tnum">${d.dayNum}</strong></div>
        <div class="sessions">${body}</div>${bars}
      </article>`;
    }).join('');
  }

  /* ── 8주 추세 차트 ── */
  function weeksData(st) {
    return S.history.map((h, i) => {
      const last = i === S.history.length - 1;
      const w = { weekStart: h.weekStart, swim: h.swimMin, bike: h.bikeMin, run: h.runMin, other: h.otherMin, plan: PAST_PLAN_MIN[i], sessions: h.sessions, plannedSessions: h.plannedSessions, current: last };
      // 기준 주는 보기 시점에 맞춰 실제 기록에서 다시 계산
      if (last) { SPORTS.forEach((sp) => { w[sp] = st.bySport[sp].actual; }); w.plan = st.planTotal; w.sessions = st.doneCount; w.plannedSessions = st.plannedCount; }
      w.total = sum(SPORTS, (sp) => w[sp]);
      return w;
    });
  }

  function renderTrend(st, animate) {
    const box = $('#trendBox'), tip = $('#trendTip');
    const weeks = weeksData(st);
    const W = Math.max(280, box.clientWidth), H = 250;
    const m = { l: 34, r: 6, t: 14, b: 26 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const yMax = Math.ceil(Math.max(...weeks.map((w) => Math.max(w.total, w.plan))) / 120) * 120;
    const y = (v) => m.t + ih - (v / yMax) * ih;
    const band = iw / weeks.length, bw = Math.min(40, band * 0.56);
    let g = '';
    for (let v = 0; v <= yMax; v += 120) g += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v / 60}h</text>`;
    const bars = weeks.map((w, i) => {
      const cx = m.l + band * i + band / 2, x = cx - bw / 2;
      let acc = 0, segs = '';
      SPORTS.forEach((sp, k) => {
        if (!w[sp]) return;
        const y0 = y(acc), y1 = y(acc + w[sp]);
        segs += `<rect class="seg" x="${x}" y="${y1}" width="${bw}" height="${Math.max(0, y0 - y1 - 1)}" rx="3" fill="var(--${sp})" style="transition-delay:${i * 60 + k * 40}ms"/>`;
        acc += w[sp];
      });
      const pl = w.plan ? `<line class="planline" x1="${cx - band * 0.42}" x2="${cx + band * 0.42}" y1="${y(w.plan)}" y2="${y(w.plan)}"/>` : '';
      const cur = w.current ? `<rect class="cur-bg" x="${m.l + band * i + 2}" y="${m.t - 6}" width="${band - 4}" height="${ih + 6}" rx="8"/>` : '';
      return `${cur}${segs}${pl}<text class="xlab ${w.current ? 'cur' : ''}" x="${cx}" y="${H - 6}" text-anchor="middle">${w.current ? '이번 주' : md(w.weekStart)}</text>`;
    }).join('');
    const hits = weeks.map((w, i) => `<rect class="hit" data-i="${i}" x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih}" tabindex="0" role="img" aria-label="${mdKo(w.weekStart)} 주: 총 ${U.dur(w.total)}, 계획 ${U.dur(w.plan)}"/>`).join('');
    box.querySelector('svg')?.remove();
    box.insertAdjacentHTML('afterbegin', `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="group" aria-label="최근 8주 종목별 훈련 시간 누적 막대, 점선은 계획 총량"><g class="axis">${g}</g>${bars}${hits}</svg>`);

    // 툴팁
    const show = (el) => {
      const w = weeks[+el.dataset.i];
      box.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on'));
      el.classList.add('on');
      tip.innerHTML = `<strong>${w.current ? '이번 주 · ' : ''}${mdKo(w.weekStart)} 주</strong>
        ${SPORTS.map((sp) => `<div class="row"><span><i style="background:var(--${sp})"></i>${LABEL[sp]}</span><span class="tnum">${U.dur(w[sp])}</span></div>`).join('')}
        <div class="row tot"><span>합계</span><b class="tnum">${U.dur(w.total)}</b></div>
        <div class="row dim"><span>계획</span><span class="tnum">${U.dur(w.plan)} (${Math.round((w.total / w.plan) * 100)}%)</span></div>
        <div class="row dim"><span>세션</span><span class="tnum">${w.sessions} / ${w.plannedSessions}</span></div>`;
      tip.hidden = false;
      const bx = +el.getAttribute('x') + +el.getAttribute('width') / 2;
      const tw = tip.offsetWidth;
      tip.style.left = `${Math.min(Math.max(0, bx - tw / 2), W - tw)}px`;
      tip.style.top = `${Math.max(0, y(Math.max(w.total, w.plan)) - tip.offsetHeight - 10)}px`;
    };
    const hide = () => { tip.hidden = true; box.querySelectorAll('.hit.on').forEach((h) => h.classList.remove('on')); };
    box.querySelectorAll('.hit').forEach((el) => {
      el.addEventListener('pointerenter', () => show(el));
      el.addEventListener('click', () => show(el));
      el.addEventListener('focus', () => show(el));
      el.addEventListener('blur', hide);
    });
    box.onpointerleave = hide;
    if (!animate) box.closest('.anim').classList.add('in');

    // 한 줄 요약
    const cur = weeks[weeks.length - 1], prev = weeks[weeks.length - 2];
    const diff = cur.total - prev.total;
    const deltas = SPORTS.map((sp) => [sp, cur[sp] - prev[sp]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const [bigSp, bigD] = deltas[0];
    let text;
    if (st.V.reviewDone) {
      text = `이번 주는 <b>${U.dur(cur.total)}</b>로 지난주보다 ${U.dur(Math.abs(diff))} ${diff >= 0 ? '늘었어요' : '줄었어요'}. 가장 큰 변화는 ${LABEL[bigSp]}(${bigD >= 0 ? '+' : '−'}${U.dur(Math.abs(bigD))})`;
      const miss = st.sessions.find((s) => s.status === 'missed' && s.sport === bigSp);
      text += bigD < 0 && miss ? ` — ${dow(miss.date)}요일 ${miss.title} ${miss.w && miss.w.attendance === '불참' ? '불참' : '미실행'} 영향이에요.` : '예요.';
    } else {
      const cands = st.sessions.filter((s) => s.status === 'planned' && s.kind === 'candidate').length;
      text = `지금까지 <b>${U.dur(cur.total)}</b>(지난주 ${U.dur(prev.total)}). 남은 기본 일정은 ${U.dur(st.remainingMin)}${cands ? `이고, 주말 후보 세션 ${cands}개는 상황에 맞게 골라요.` : '이에요.'}`;
    }
    $('#trendSummary').innerHTML = text;
    $('#trendLegend').innerHTML = SPORTS.map((sp) => `<span><i style="background:var(--${sp})"></i>${LABEL[sp]}</span>`).join('') + '<span><i class="plan-dash"></i>계획 총량</span>';
    $('#sportSummary').innerHTML = SPORTS.map((sp) => {
      const b = st.bySport[sp];
      return `<div>${spIcon(sp)}<div><small>${LABEL[sp]} · ${b.count}회</small><strong class="tnum">${durHTML(b.actual)}</strong>${b.km ? `<small>${b.km.toFixed(1)}km</small>` : ''}</div></div>`;
    }).join('');
  }

  /* ── 84일 히트맵 ── */
  function heatData(st) {
    const weekDays = new Set(U.weekDates().map((d) => d.date));
    return S.yearHeat.map((h) => {
      if (dayStart(h.date) > st.now) return { date: h.date, future: true };
      if (!weekDays.has(h.date)) return h;
      // 이번 주는 실제 운동 기록으로 계산 (주 종목 = 가장 오래 한 종목)
      const ss = st.sessions.filter((s) => s.date === h.date && s.actualMin > 0);
      if (!ss.length) return { date: h.date, sport: null, minutes: 0 };
      const top = [...ss].sort((a, b) => b.actualMin - a.actualMin)[0];
      return { date: h.date, sport: top.w.sport, minutes: sum(ss, (s) => s.actualMin) };
    });
  }

  function renderHeat(st) {
    const box = $('#heatBox');
    const data = heatData(st);
    const cols = Math.ceil(data.length / 7);
    const W = Math.max(260, box.clientWidth);
    const lw = 18, th = 16, gap = 4;
    const cell = Math.min(24, Math.floor((W - lw - gap * cols) / cols));
    const sw = lw + cols * (cell + gap), sh = th + 7 * (cell + gap);
    const level = (m) => (m >= 110 ? 1 : m >= 75 ? 0.78 : m >= 45 ? 0.56 : 0.34);
    let cells = '', months = '', lastMonth = '';
    data.forEach((d, i) => {
      const c = Math.floor(i / 7), r = i % 7;
      const x = lw + c * (cell + gap), yy = th + r * (cell + gap);
      if (r === 0) {
        const mo = d.date.slice(5, 7);
        if (mo !== lastMonth) { months += `<text class="xlab" x="${x}" y="11">${+mo}월</text>`; lastMonth = mo; }
      }
      const title = d.future ? `${mdKo(d.date)} · 예정` : d.sport ? `${mdKo(d.date)} · ${LABEL[d.sport]} ${U.dur(d.minutes)}` : `${mdKo(d.date)} · 운동 없음`;
      const fill = d.future ? '' : d.sport ? `fill="var(--${d.sport})" fill-opacity="${level(d.minutes)}"` : 'fill="var(--bg-deep)" fill-opacity=".6"';
      cells += `<rect class="hcell ${d.future ? 'future' : ''}" x="${x}" y="${yy}" width="${cell}" height="${cell}" rx="${Math.max(3, cell * 0.22)}" ${fill}><title>${title}</title></rect>`;
    });
    const dl = ['월', '', '수', '', '금', '', '일'].map((t, r) => t ? `<text class="xlab" x="0" y="${th + r * (cell + gap) + cell * 0.72}">${t}</text>` : '').join('');
    box.innerHTML = `<svg width="${sw}" height="${sh}" viewBox="0 0 ${sw} ${sh}" role="img" aria-label="최근 84일 훈련 히트맵. 색은 주 종목, 진하기는 운동 시간">${months}${dl}${cells}</svg>`;

    $('#heatLegend').innerHTML = SPORTS.map((sp) => `<span><i style="background:var(--${sp})"></i>${LABEL[sp]}</span>`).join('') +
      `<span>진하기 = 시간 <span class="lv">${[0.34, 0.56, 0.78, 1].map((o) => `<i style="opacity:${o}"></i>`).join('')}</span></span>`;
    const past = data.filter((d) => !d.future);
    const active = past.filter((d) => d.sport);
    const tally = {};
    active.forEach((d) => { tally[d.sport] = (tally[d.sport] || 0) + 1; });
    const topSp = Object.entries(tally).sort((a, b) => b[1] - a[1])[0];
    // 최근 연속 운동일
    let streak = 0;
    for (let i = past.length - 1; i >= 0 && past[i].sport; i--) streak++;
    $('#heatSummary').innerHTML = `${past.length}일 중 <b>${active.length}일</b> 운동했어요. 가장 자주 한 종목은 ${LABEL[topSp[0]]}(${topSp[1]}일)${streak > 1 ? `, 현재 ${streak}일 연속이에요.` : '이에요.'}`;
  }

  /* ── 강도 분포 (Z1~Z5, 존별 분) ── */
  function renderZones(st) {
    const done = st.sessions.filter((s) => s.actualMin > 0);
    const withZ = done.filter((s) => Array.isArray(s.w.zones));
    const zsum = (ss) => ss.reduce((a, s) => a.map((v, i) => v + (s.w.zones[i] || 0)), [0, 0, 0, 0, 0]);
    const bar = (z, label) => {
      const t = sum(z);
      if (!t) return '<div class="zbar"></div>';
      return `<div class="zbar" role="img" aria-label="${label} 강도 분포: ${z.map((v, i) => `Z${i + 1} ${v}분`).join(', ')}">${z.map((v, i) => {
        const p = (v / t) * 100;
        return v ? `<i class="z${i + 1}" style="width:${p}%" title="Z${i + 1} · ${v}분 (${Math.round(p)}%)">${p >= 9 ? `${Math.round(p)}%` : ''}</i>` : '';
      }).join('')}</div>`;
    };
    const all = zsum(withZ), total = sum(all);
    const pct = (a) => (total ? Math.round((a / total) * 100) : 0);
    const rows = SPORTS.map((sp) => {
      const ss = withZ.filter((s) => s.w.sport === sp);
      if (!ss.length) return '';
      const z = zsum(ss);
      return `<div class="zrow">${spIcon(sp)}${bar(z, LABEL[sp])}<span class="t tnum">${U.dur(sum(z))}</span></div>`;
    }).join('');
    const noZ = done.filter((s) => !Array.isArray(s.w.zones));
    $('#zoneLegend').innerHTML = [1, 2, 3, 4, 5].map((i) => `<span><i class="z${i}"></i>Z${i}</span>`).join('');
    $('#zoneBody').innerHTML = total ? `
      <div class="zrow all">${bar(all, '이번 주 전체')}</div>
      <div class="zscale"><span>쉬움</span><span>힘듦</span></div>
      <div class="zsplit">
        <div><span><i class="z2"></i>쉬움 Z1–2</span><strong class="tnum"><span class="count" data-to="${pct(all[0] + all[1])}">0</span>%</strong></div>
        <div><span><i class="z3"></i>중간 Z3</span><strong class="tnum"><span class="count" data-to="${pct(all[2])}">0</span>%</strong></div>
        <div><span><i class="z5"></i>강함 Z4–5</span><strong class="tnum"><span class="count" data-to="${pct(all[3] + all[4])}">0</span>%</strong></div>
      </div>
      ${rows}
      <p class="znote">심박 존 기록이 있는 ${withZ.length}개 세션, ${U.dur(total)} 기준${noZ.length ? ` · 존 기록 없음: ${noZ.map((s) => esc(s.w.name)).join(', ')}` : ''}</p>`
      : '<div class="empty">아직 심박 존 기록이 없어요.</div>';
  }

  /* ── 종목별 상세 탭 ── */
  // 종목별 핵심 지표 (기록에 있는 값만, 없으면 생략)
  const keyMetric = (w) => {
    const bits = [];
    if (w.sport === 'swim') { if (w.pacePer100m) bits.push(`${w.pacePer100m}/100m`); if (w.poolLengthM) bits.push(`${w.poolLengthM}m 풀`); if (w.fins) bits.push('오리발'); }
    if (w.sport === 'bike') { if (w.avgSpeedKmh) bits.push(`${w.avgSpeedKmh}km/h`); if (w.avgPowerW) bits.push(`${w.avgPowerW}W`); if (w.elevationM) bits.push(`↑${w.elevationM}m`); }
    if (w.sport === 'run') { if (w.pacePerKm) bits.push(`${w.pacePerKm}/km`); if (w.elevationM) bits.push(`↑${w.elevationM}m`); }
    if (w.sport === 'other') { if (w.subType) bits.push(w.subType); if (w.sets) bits.push(`${w.sets}세트`); }
    if (w.indoor) bits.push('실내');
    if (w.avgHr) bits.push(`♥${w.avgHr}`);
    return bits.join(' · ');
  };
  let sportTab = 'swim';
  function renderSportDetail(st) {
    $('#sportTabs').innerHTML = SPORTS.map((sp) => `<button type="button" role="tab" class="tab sp-${sp}" data-sp="${sp}" aria-selected="${sp === sportTab}" tabindex="${sp === sportTab ? 0 : -1}">${icon(sp)}<span class="lbl">${LABEL[sp]}</span></button>`).join('');
    const sp = sportTab;
    const ss = st.sessions.filter((s) => s.actualMin > 0 && s.w.sport === sp)
      .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const pend = st.sessions.filter((s) => s.sport === sp && (s.status === 'unknown' || (s.status === 'planned' && s.kind !== 'candidate')));
    const hasKm = ss.some((s) => s.w.distanceKm);
    const val = (s) => (hasKm ? s.w.distanceKm || 0 : s.actualMin);
    const max = Math.max(1, ...ss.map(val));
    const hrRows = ss.filter((s) => s.w.avgHr);
    const avgHr = hrRows.length ? Math.round(sum(hrRows, (s) => s.w.avgHr * s.actualMin) / sum(hrRows, (s) => s.actualMin)) : null;
    const b = st.bySport[sp];
    const items = ss.map((s) => `<li>
        <span class="d">${dow(s.date)}<b class="tnum">${+s.date.slice(8)}</b></span>
        <span class="n"><strong>${esc(s.w.name)}</strong><small>${esc(keyMetric(s.w)) || '세부 지표 없음'}</small></span>
        <span class="v tnum">${hasKm ? `${s.w.distanceKm ?? '–'}<small>km · ${U.dur(s.actualMin)}</small>` : `${U.dur(s.actualMin)}<small>${esc(s.w.place || '')}</small>`}</span>
        <span class="bar"><i style="--p:${val(s) / max}"></i></span>
      </li>`).join('');
    const pendItems = pend.map((s) => `<li class="pending"><span class="d">${dow(s.date)}<b class="tnum">${+s.date.slice(8)}</b></span><span class="n"><strong>${esc(s.title)}</strong><small>${stateLabel(s)}${s.w && s.w.memo ? ` · ${esc(s.w.memo)}` : ''}</small></span><span class="v tnum">–<small>계획 ${U.dur(s.plannedMin)}</small></span></li>`).join('');
    $('#sportBody').className = `sp-${sp}`;
    $('#sportBody').setAttribute('aria-label', `${LABEL[sp]} 상세`);
    $('#sportBody').innerHTML = `
      <div class="sd-top">
        <div><span>세션</span><strong class="tnum">${b.count}회</strong></div>
        <div><span>시간</span><strong class="tnum">${durHTML(b.actual)}</strong></div>
        <div><span>거리</span><strong class="tnum">${b.km ? `${b.km.toFixed(1)}<small class="u">km</small>` : '–'}</strong></div>
        <div><span>평균 심박</span><strong class="tnum">${avgHr ?? '–'}</strong></div>
      </div>
      ${ss.length || pend.length ? `<ul class="sd-list">${items}${pendItems}</ul>` : '<div class="empty">이번 주 기록이 없어요.</div>'}
      <p class="sd-note">막대 = ${hasKm ? '거리' : '시간'}(이번 주 최댓값 기준) · 평균 심박은 시간 가중 평균</p>`;
  }

  /* ── 수면 밴드 ── */
  function renderSleep(st) {
    const days = U.weekDates();
    const RANGE = 720; // 21:00 ~ 09:00
    const pos = (iso, wakeDate) => (ms(iso) - (dayStart(wakeDate) - 3 * 3600e3)) / 60000 / RANGE * 100;
    const rows = days.map((d, i) => {
      const r = S.sleep.find((x) => x.wakeDate === d.date);
      const isToday = d.date === st.today;
      if (!r || ms(r.wake) > st.now) {
        return `<div class="band-row future"><span class="d">${d.day}</span><div class="track"></div><span class="v na">${r ? '예정' : '기록 없음'}</span></div>`;
      }
      const wakeP = pos(r.wake, d.date);
      if (!r.start) {
        return `<div class="band-row ${isToday ? 'today' : ''}"><span class="d">${d.day}</span><div class="track" title="기상 ${U.hhmm(r.wake)} · 수면 시작 미확인"><span class="w" style="left:${wakeP}%"></span></div><span class="v na">시작 미확인</span></div>`;
      }
      const s = Math.max(0, pos(r.start, d.date));
      const short = r.actualMin != null && r.actualMin < 360;
      const interval = (ms(r.wake) - ms(r.start)) / 60000;
      return `<div class="band-row ${isToday ? 'today' : ''}"><span class="d">${d.day}</span>
        <div class="track" title="${U.hhmm(r.start)} → ${U.hhmm(r.wake)} · 간격 ${U.dur(interval)} · 실제 ${U.dur(r.actualMin)}"><span class="b ${short ? 'short' : ''}" style="left:${s}%;width:${wakeP - s}%;--i:${i}"></span></div>
        <span class="v tnum" ${short ? 'style="color:var(--warn)"' : ''}>${U.dur(r.actualMin)}</span></div>`;
    }).join('');
    const got = S.sleep.filter((r) => ms(r.wake) <= st.now);
    const full = got.filter((r) => r.actualMin != null);
    const avg = full.length ? sum(full, (r) => r.actualMin) / full.length : null;
    const wakeAvg = got.length ? sum(got, (r) => minOfDay(r.wake)) / got.length : null;
    const bedRows = got.filter((r) => r.start);
    const bedAvg = bedRows.length ? sum(bedRows, (r) => { const v = minOfDay(r.start); return v < 720 ? v + 1440 : v; }) / bedRows.length : null;
    const shortDays = full.filter((r) => r.actualMin < 360);
    $('#sleepBody').innerHTML = `
      <div class="sleep-top">
        <div><span>평균 실제 수면 (${full.length}일)</span><strong class="tnum">${avg != null ? `<span class="count" data-to="${Math.round(avg)}" data-fmt="dur">0</span>` : '–'}</strong></div>
        <div><span>평균 취침</span><strong class="tnum">${bedAvg != null ? clock(bedAvg) : '–'}</strong></div>
        <div><span>평균 기상 (${got.length}일)</span><strong class="tnum">${wakeAvg != null ? clock(wakeAvg) : '–'}</strong></div>
      </div>
      <div class="band-axis" aria-hidden="true"><span></span><div class="ticks"><span style="left:0">21시</span><span style="left:25%">자정</span><span style="left:50%">03시</span><span style="left:75%">06시</span><span style="left:100%">09시</span></div><span></span></div>
      <div role="img" aria-label="요일별 수면 시작부터 기상까지 구간">${rows}</div>
      <p class="band-note">막대 = 수면 시작~기상 간격 · 숫자 = 실제 수면(기기) · 기상일 기준 표시${shortDays.length ? ` · <b style="color:var(--warn)">6시간 미만 ${shortDays.length}일</b>(${shortDays.map((r) => dow(r.wakeDate)).join('·')})` : ''}</p>`;
    $('#sleepChip').textContent = avg != null ? `평균 ${U.dur(Math.round(avg))}` : '기록 없음';
  }

  /* ── 보급·식사 ── */
  function renderFuel(st) {
    const done = st.sessions.filter((s) => s.actualMin > 0);
    const fuelBlocks = done.map((s) => {
      const items = S.meals.filter((m) => m.meal === '보급' && m.workoutId === s.w.id && mealTime(m) <= st.now);
      if (!items.length) return '';
      const g = sum(items, (m) => m.carbsG);
      const gph = g / (s.actualMin / 60);
      const target = CARB_TARGET_GPH[s.w.sport];
      const scale = 90;
      const gut = [...new Set(items.map((m) => m.gut).filter(Boolean))].join(', ');
      return `<div class="fuel-item">
        <div class="fuel-row">${spIcon(s.w.sport)}<div class="t"><strong>${dow(s.date)} · ${esc(s.w.name)}</strong><span>보급 ${items.length}회 · ${g}g · ${U.dur(s.actualMin)}${gut ? ` · 속 ${esc(gut)}` : ''}</span></div>
        <div class="gph"><strong class="tnum"><span class="count" data-to="${Math.round(gph)}">0</span><small class="u">g/h</small></strong><span>${target ? `목표 ${target}g/h` : '목표 미정'}</span></div></div>
        <div class="gauge" role="img" aria-label="시간당 탄수화물 ${Math.round(gph)}g${target ? `, 목표 ${target}g` : ''}"><i style="width:${Math.min(gph / scale, 1) * 100}%"></i>${target ? `<span class="tg" style="left:${(target / scale) * 100}%" data-l="목표"></span>` : ''}</div>
        <div class="gauge-scale"><span>0</span><span>${scale}g/h</span></div>
      </div>`;
    }).join('');
    const days = U.weekDates();
    const strip = days.map((d) => {
      const future = dayStart(d.date) > st.now;
      const ms_ = S.meals.filter((m) => m.date === d.date && mealTime(m) <= st.now);
      const dots = ms_.map((m) => `<i class="${m.rating ? `r-${m.rating}` : ''} ${m.meal === '보급' ? 'fuel' : ''}" title="${m.meal}${m.time ? ` ${m.time}` : ''} · ${esc(m.food)} · ${m.rating ? U.ratingLabel[m.rating] : '미평가'}"></i>`).join('');
      return `<div class="meal-day ${future ? 'future' : ''}"><span>${d.day}</span><div class="dots">${dots}</div></div>`;
    }).join('');
    $('#fuelBody').innerHTML = `
      ${fuelBlocks || '<div class="empty">아직 훈련 중 보급 기록이 없어요.</div>'}
      <div class="meal-strip"><h3>요일별 끼니 기록</h3><div class="meal-days">${strip}</div>
        <div class="rate-key">${Object.entries(U.ratingLabel).map(([k, v]) => `<span><i class="r-${k}"></i>${v}</span>`).join('')}<span>◆ 보급</span></div>
      </div>`;
  }

  /* ── 주말 점검 ── */
  function renderReview(st) {
    const R = S.weeklyReview;
    if (!st.V.reviewDone) {
      const unknown = st.sessions.filter((s) => s.status === 'unknown');
      $('#reviewBody').innerHTML = `<div class="empty">주말 점검 전이에요. 일요일에 Garmin·Strava 기록과 평일 기록을 대조한 뒤 확정합니다.${unknown.length ? `<br>확인 필요: <b>${unknown.map((s) => `${dow(s.date)} ${esc(s.title)}`).join(', ')}</b> (미기록)` : ''}</div>`;
      return;
    }
    $('#reviewBody').innerHTML = `<div class="review-cols">
      <div><h3>${icon('chart')}확인한 패턴</h3><ol>${R.patterns.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
      <div class="adj"><h3>${icon('arrow')}다음 주 조정</h3><ol>${R.adjustments.map((p) => `<li>${esc(p)}</li>`).join('')}</ol></div>
    </div>`;
  }

  /* ── 대회 로드맵 ── */
  function renderRaces(st) {
    const evs = S.events;
    const startD = st.today, endD = evs[evs.length - 1].end;
    const total = daysBetween(startD, endD) + 10;
    const p = (d) => (daysBetween(startD, d) / total) * 100;
    const nextIdx = evs.findIndex((e) => dayStart(e.start) >= dayStart(st.today));
    let ticks = '';
    for (let y = 2026, mo = 12; ; mo++) {
      if (mo > 12) { mo = 1; y++; }
      const d = `${y}-${String(mo).padStart(2, '0')}-01`;
      if (daysBetween(d, endD) < 0) break;
      if (daysBetween(startD, d) > 6) ticks += `<span class="mtick" style="left:${p(d)}%">${mo}월</span>`;
    }
    const marks = evs.map((e, i) => `<span class="ev ${i === nextIdx ? 'next' : ''} ${/대체/.test(e.title) ? 'alt' : ''}" style="left:${p(e.start)}%;--i:${i}" title="${esc(e.title)} · ${e.start}"></span>`).join('');
    const cards = evs.map((e, i) => {
      const d = daysBetween(st.today, e.start);
      const range = e.start === e.end ? md(e.start) : `${md(e.start)}–${e.end.slice(8)}`;
      return `<div class="race ${i === nextIdx ? 'next' : ''}"><div class="dd tnum">D-<span class="count" data-to="${d}">0</span></div><strong>${esc(e.title)}</strong><small>${range} · ${esc(e.type)}${i === nextIdx ? ' · 다음 대회' : ''}</small></div>`;
    }).join('');
    $('#raceBody').innerHTML = `<div class="road" role="img" aria-label="오늘부터 마지막 대회까지 타임라인"><div class="line"></div><span class="now" style="left:0">오늘</span>${ticks}${marks}</div><div class="race-list">${cards}</div>`;
    const next = evs[nextIdx];
    $('#raceChip').textContent = next ? `${next.title.split(' ').slice(0, 2).join(' ')} D-${daysBetween(st.today, next.start)}` : '';
  }

  /* ── 진입 애니메이션 ── */
  function countUp(el, instant) {
    const to = parseFloat(el.dataset.to), dec = +(el.dataset.dec || 0), fmt = el.dataset.fmt, suf = el.dataset.suffix || '';
    const out = (v) => (fmt === 'dur' ? durHTML(Math.round(v)) : v.toFixed(dec) + suf);
    if (instant || reduceMotion.matches || !to) { el.innerHTML = out(to); return; }
    // 공통 이펙트가 있으면 같은 곡선·끝맺음(살짝 튀는 마무리)을 쓴다
    if (window.FX) { FX.countUp(el, to, { duration: 800, html: true, format: out }); return; }
    const dur = 800, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.innerHTML = out(to * e);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function play(card, instant) {
    card.classList.add('in');
    card.querySelectorAll('[data-to]').forEach((el) => {
      if (el.tagName === 'circle') {
        el.style.strokeDashoffset = el.dataset.to;
        // 계획 시간을 다 채운 종목 링은 채워지는 순간 발광 펄스 1회
        if (el.dataset.full && window.FX && !instant) el.addEventListener('transitionend', () => FX.glowRing(el), { once: true });
      } else countUp(el, instant);
    });
  }
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); play(en.target, false); } });
  }, { threshold: 0.2 }) : null;
  function arm(instant) {
    document.querySelectorAll('.anim').forEach((card) => {
      if (instant || !io || reduceMotion.matches) { play(card, true); return; }
      card.classList.remove('in');
      io.observe(card);
    });
  }

  /* ── 전체 그리기와 상호작용 ── */
  let viewKey = 'final', filter = 'all', state;
  function renderAll(mode) {
    state = compute(viewKey);
    $('#weekEyebrow').textContent = `WEEK ${S.week.isoWeek} · ${S.week.label} · KST`;
    $('#weekSub').textContent = state.V.sub;
    renderSidebar(state); renderRings(state); renderStats(state); renderWeek(state, filter);
    renderTrend(state, true); renderHeat(state); renderZones(state); renderSportDetail(state); renderSleep(state); renderFuel(state); renderReview(state); renderRaces(state);
    if (mode === 'observe') { arm(false); return; }
    // 시점 전환: 새로 그린 요소가 처음 상태에서 다시 채워지도록 'in'을 뗐다가 붙인다
    document.querySelectorAll('.anim').forEach((c) => { c.classList.remove('in'); void c.offsetWidth; play(c, false); });
  }

  renderLegend();
  renderAll('observe');
  // 카드 순차 등장(공통 이펙트)
  if (window.FX) FX.reveal('main .card', { stagger: 80, y: 14 });

  document.querySelectorAll('.view-switch button').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.view === viewKey) return;
    viewKey = b.dataset.view;
    document.querySelectorAll('.view-switch button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderAll('replay');
  }));

  // 완료 세션을 누르면 그 종목 색으로 작은 축하 효과
  $('#weekGrid').addEventListener('click', (e) => {
    const s = e.target.closest('.sess.s-done');
    if (!s || !window.FX) return;
    const sp = (s.className.match(/sp-(\w+)/) || [])[1];
    FX.celebrate(s, { colors: [sp || 'mint', 'mint'], size: 'small' });
  });

  document.querySelectorAll('.filter').forEach((b) => b.addEventListener('click', () => {
    filter = b.dataset.filter;
    document.querySelectorAll('.filter').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    renderWeek(state, filter);
  }));

  // 종목 탭: 클릭과 좌우 화살표 키
  const tabsEl = $('#sportTabs');
  const pickTab = (sp, focus) => {
    sportTab = sp;
    renderSportDetail(state);
    play(tabsEl.closest('.anim'), false);
    if (focus) tabsEl.querySelector(`[data-sp="${sp}"]`).focus();
  };
  tabsEl.addEventListener('click', (e) => { const t = e.target.closest('.tab'); if (t) pickTab(t.dataset.sp, false); });
  tabsEl.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    const i = SPORTS.indexOf(sportTab) + (e.key === 'ArrowRight' ? 1 : -1);
    pickTab(SPORTS[(i + SPORTS.length) % SPORTS.length], true);
  });

  // 차트 폭 변화 시 다시 그리기 (애니메이션 없이)
  let rzTimer, lastW = 0;
  const ro = new ResizeObserver(() => {
    const w = $('#trendBox').clientWidth + $('#heatBox').clientWidth;
    if (Math.abs(w - lastW) < 2) return;
    lastW = w;
    clearTimeout(rzTimer);
    rzTimer = setTimeout(() => { renderTrend(state, false); renderHeat(state); }, 120);
  });
  ro.observe($('#trendBox')); ro.observe($('#heatBox'));

  // 모바일 메뉴
  const sidebar = $('#sidebar'), scrim = $('#scrim'), menuBtn = $('#menuButton');
  const setMenu = (open) => { sidebar.classList.toggle('open', open); scrim.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)); };
  menuBtn.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
  scrim.addEventListener('click', () => setMenu(false));
  document.querySelectorAll('.nav-link').forEach((a) => a.addEventListener('click', () => setMenu(false)));

  // 스크롤 위치에 맞춰 메뉴 강조
  const links = [...document.querySelectorAll('.nav-link')];
  const spy = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      links.forEach((l) => l.classList.toggle('active', l.getAttribute('href') === `#${en.target.id}`));
    });
  }, { rootMargin: '-40% 0px -55% 0px' }) : null;
  if (spy) links.forEach((l) => { const sec = document.querySelector(l.getAttribute('href')); if (sec) spy.observe(sec); });
})();
