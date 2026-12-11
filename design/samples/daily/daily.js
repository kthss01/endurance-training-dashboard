/* 일간 타임라인 · 생활 기록 샘플 — 인라인 SVG + 바닐라 JS (외부 차트 라이브러리 없음)
 * 데이터: ../shared/sample-data.js (window.SAMPLE). null 값은 '미확인'으로 표시하고 추정하지 않는다.
 * 12월 계획 기준: 하루 오전·저녁 2세션, 화·목 퇴근 → 지상훈련장 → 집 전기자전거 이동, 체중은 월·수·금 측정. */
(() => {
  'use strict';

  const S = window.SAMPLE;
  const U = window.SAMPLE_UTIL;
  const DAYS = U.weekDates();
  const SPORT = U.sportLabel;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');

  // 타임라인 축: 당일 04:00 ~ 다음 날 02:00 (당일 00:00 기준 분)
  const TL_START = 4 * 60, TL_END = 26 * 60;
  // 수면 밴드 축: 전날 21:00 ~ 기상일 09:00 (기상일 00:00 기준 분)
  const SB_START = -3 * 60, SB_END = 9 * 60;
  // 오전·저녁 세션 구분 기준(12:00)
  const NOON = 12 * 60;

  const LANES = [
    { id: 'life', name: '생활' },
    { id: 'workout', name: '운동' },
    { id: 'move', name: '이동' },
    { id: 'meal', name: '식사' }
  ];
  const ITEMS = [
    { id: 'sleep', name: '수면' }, { id: 'meal', name: '식단' }, { id: 'weight', name: '체중' },
    { id: 'workout', name: '운동' }, { id: 'commute', name: '출퇴근' }
  ];
  const STATE_LABEL = { ok: '기록됨', partial: '일부 미확인', missing: '미확인', none: '없음' };
  const STATE_SYMBOL = { ok: '✓', partial: '!', missing: '?', none: '–' };
  // DESIGN.md 3.3 상태 표현 — 계획 세션 상태
  const PLAN_STATUS = {
    done: '완료', 'cand-done': '후보 · 선택함', 'cand-skip': '후보 · 선택 안 함', changed: '변경',
    missed: '미실행', unconfirmed: '미확인 · 확인 전', unrecorded: '미기록', planned: '예정'
  };
  const PLAN_GLYPH = { missed: '✕', unconfirmed: '?', unrecorded: '?' };
  const MODE_COLOR = {
    '지하철': 'var(--mode-subway)', '버스': 'var(--mode-bus)', '자전거': 'var(--mode-bike)', '전기자전거': 'var(--mode-ebike)',
    '도보': 'var(--mode-walk)', '자동차': 'var(--mode-car)'
  };
  const MAIN_MEALS = ['아침', '점심', '저녁'];
  const WEIGH_DAYS = ['월', '수', '금']; // 체중 측정 계획 요일

  const state = { date: DAYS[0].date };
  const $ = sel => document.querySelector(sel);

  // ---------- 유틸 ----------
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const addDays = (date, n) => { const d = new Date(date + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const md = date => `${+date.slice(5, 7)}/${+date.slice(8)}`;
  const dayOf = date => DAYS.find(d => d.date === date);
  const isWeekend = date => ['토', '일'].includes(dayOf(date).day);
  const sum = arr => arr.reduce((a, b) => a + b, 0);
  const fmtKm = v => (Math.round(v * 10) / 10).toFixed(1);
  const modeColor = m => MODE_COLOR[m] || 'var(--commute)';

  // ISO 일시(+09:00) 또는 'HH:mm'을 기준 날짜 00:00(KST)부터의 분으로 변환. 값이 없으면 null
  function toMin(value, baseDate) {
    if (!value) return null;
    const m = String(value).match(/^(?:(\d{4}-\d{2}-\d{2})T)?(\d{2}):(\d{2})/);
    if (!m) return null;
    const dayDiff = m[1] ? Math.round((Date.parse(m[1] + 'T00:00:00Z') - Date.parse(baseDate + 'T00:00:00Z')) / 86400000) : 0;
    return dayDiff * 1440 + Number(m[2]) * 60 + Number(m[3]);
  }
  function clock(min) {
    const m = ((min % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  }
  const clockFull = min => clock(min) + (min >= 1440 ? '(다음 날)' : min < 0 ? '(전날)' : '');
  const clampT = t => Math.max(TL_START, Math.min(TL_END, t));

  // 텍스트 폭 측정(라벨 겹침 계산용)
  const ctx = document.createElement('canvas').getContext('2d');
  function textW(s, size = 11.5) { ctx.font = `600 ${size}px "DM Sans","Noto Sans KR",sans-serif`; return ctx.measureText(s).width; }
  function fit(s, maxW, size) {
    if (textW(s, size) <= maxW) return s;
    let t = s;
    while (t.length > 1 && textW(t + '…', size) > maxW) t = t.slice(0, -1);
    return t + '…';
  }

  // ---------- 계획 상태 (DESIGN.md 3.3) ----------
  function planStatus(p) {
    if (p.kind === 'change') return 'changed';
    const w = p.workoutId ? S.workouts.find(x => x.id === p.workoutId) : null;
    if (!w) return p.kind === 'candidate' ? 'cand-skip' : 'unrecorded';
    if (w.attendance === '참석') return p.kind === 'candidate' ? 'cand-done' : 'done';
    if (w.attendance === '불참') return 'missed';
    if (w.attendance === '미확인') return 'unconfirmed';
    return 'planned';
  }
  // 퇴근 후 회사에서 바로 운동 장소로 이동한 날(화·목): 출퇴근 문서에는 편도만 기록
  const leavesOfficeByMove = date => S.moves.some(m => m.date === date && m.from === '회사');

  // ---------- 하루 데이터 구성 ----------
  function buildDay(date) {
    const info = dayOf(date);
    const events = [];
    const untimed = [];

    // 기상
    const sleepRec = S.sleep.find(s => s.wakeDate === date);
    const wakeT = sleepRec ? toMin(sleepRec.wake, date) : null;
    if (wakeT != null) events.push({ lane: 'life', kind: 'wake', t: wakeT, label: '기상', tip: `기상 ${clock(wakeT)}\n출처 ${sleepRec.source}` });
    else untimed.push({ kind: 'unknown', title: '기상', text: '기상 시각 미확인' });

    // 체중
    S.weight.filter(w => w.date === date).forEach(w => {
      const t = toMin(w.time, date);
      if (t != null) events.push({ lane: 'life', kind: 'weight', t, label: `체중 ${w.kg.toFixed(1)}kg`, tip: `체중 ${w.kg.toFixed(1)} kg\n측정 ${clock(t)}` });
      else untimed.push({ kind: 'record', title: '체중', text: `${w.kg.toFixed(1)} kg · 측정 시각 미확인` });
    });

    // 계획(예정) — 실제와 같은 축에 점선으로 겹친다
    S.plan.filter(p => p.date === date).forEach(p => {
      const st = planStatus(p);
      const t = toMin(p.time, date);
      const w = p.workoutId ? S.workouts.find(x => x.id === p.workoutId) : null;
      const actualTimed = w && w.start && w.end;
      if (t == null) { untimed.push({ kind: 'plan', title: p.title, text: `계획 ${p.plannedMin}분 · 예정 시각 없음 · ${PLAN_STATUS[st]}`, sport: p.sport }); return; }
      const diff = actualTimed ? toMin(w.start, date) - t : null;
      events.push({
        lane: 'workout', kind: 'plan', status: st, t, t2: t + p.plannedMin, sport: p.sport, planKind: p.kind,
        // 실제 기록과 맞물린 계획은 라벨 없이 겹침만 보여 준다
        noLabel: !!actualTimed,
        label: `${p.title} · ${PLAN_STATUS[st]}`, timeText: `예정 ${p.time}`,
        tip: `${U.planKindLabel[p.kind]} 계획 · ${p.title}\n예정 ${p.time}–${clock(t + p.plannedMin)} (${p.plannedMin}분) · ${p.place}\n상태: ${PLAN_STATUS[st]}${p.note ? `\n${p.note}` : ''}` +
          (diff != null ? `\n실제 시작 ${clock(t + diff)} (${diff === 0 ? '예정과 같음' : diff > 0 ? `${diff}분 늦게` : `${-diff}분 일찍`})` : '')
      });
      if (!actualTimed && ['missed', 'unconfirmed', 'unrecorded'].includes(st)) {
        untimed.push({ kind: st === 'missed' ? 'status' : 'unknown', title: p.title, text: `${PLAN_STATUS[st]}${w && w.memo ? ' · ' + w.memo : ''} · 예정 ${p.time} ${p.place}`, sport: p.sport });
      }
    });

    // 실제 운동: 장소 도착, 시작~종료는 서로 다른 실제 시각으로 표시
    S.workouts.filter(w => w.date === date).forEach(w => {
      const a = toMin(w.arrive, date), s = toMin(w.start, date), e = toMin(w.end, date);
      if (a != null) events.push({ lane: 'workout', kind: 'arrive', wid: w.id, t: a, sport: w.sport, label: `${w.place} 도착`, tip: `${w.place} 도착 ${clock(a)}\n${w.name}` });
      if (s != null && e != null) {
        events.push({
          lane: 'workout', kind: 'workout', wid: w.id, t: s, t2: e, sport: w.sport, place: w.place, label: `${w.name} · ${w.place}`,
          tip: `${SPORT[w.sport]} · ${w.name}\n${clock(s)}–${clock(e)} (${U.dur(e - s)}) · ${w.place}${w.distanceKm != null ? `\n${w.distanceKm} km` : ''}\n출처 ${w.source}`
        });
      } else if (w.attendance === '참석') {
        untimed.push({ kind: 'unknown', title: w.name, text: `참석 · ${w.place} · 운동 시작·종료 시각 미확인`, sport: w.sport });
      } else if (!S.plan.some(p => p.workoutId === w.id)) {
        untimed.push({ kind: 'status', title: w.name, text: `${w.attendance} · ${w.place}`, sport: w.sport });
      }
    });

    // 출퇴근 (업무 내용 없이 개인 출퇴근 구간만)
    const c = S.commute.find(x => x.date === date);
    if (c) {
      commuteLeg(events, untimed, toMin(c.leaveHome, date), toMin(c.arriveOffice, date), '출근', '집 출발', '회사 도착', c, false);
      // 화·목처럼 퇴근 후 운동 장소로 바로 가면 집 도착은 출퇴근 문서에 없다(운동 이동이 이어받음)
      commuteLeg(events, untimed, toMin(c.leaveOffice, date), toMin(c.arriveHome, date), '퇴근', '회사 출발', '집 도착', c, c.trip === '편도' && leavesOfficeByMove(date));
    }
    // 운동 이동: 출발·도착 시각이 있으면 이동 레인에, 없으면 시각 없는 기록으로
    S.moves.filter(m => m.date === date).forEach(m => {
      const d = toMin(m.depart, date), a = toMin(m.arrive, date);
      const route = `${m.from}→${m.to}`;
      if (d != null && a != null) {
        events.push({
          lane: 'move', kind: 'move', t: d, t2: a, mode: m.mode, label: `${route} · ${m.mode}`,
          tip: `${m.purpose} 이동 · ${m.mode}\n${m.from} ${clock(d)} → ${m.to} ${clock(a)} (${U.dur(a - d)})\n${m.km} km ${m.trip}${m.trip === '왕복' ? ' · 시각은 가는 길만 기록' : ''}`
        });
      } else untimed.push({ kind: 'record', title: `${route} 이동`, text: `${m.mode} ${m.km} km ${m.trip} · 시각 미확인` });
    });

    // 식사
    S.meals.filter(m => m.date === date).forEach(m => {
      const t = toMin(m.time, date);
      const linked = m.workoutId ? S.workouts.find(w => w.id === m.workoutId) : null;
      const ctxText = m.preset || m.with;
      if (t != null) {
        events.push({
          lane: 'meal', kind: m.meal === '보급' ? 'fuel' : 'meal', t, sport: linked ? linked.sport : null, label: ctxText ? `${m.meal} · ${ctxText}` : m.meal,
          tip: `${m.meal} ${clock(t)}${m.with ? ` · ${m.with}` : ''}\n${m.preset ? `${m.preset}: ` : ''}${m.food}${m.carbsG ? `\n탄수화물 ${m.carbsG} g` : ''}`
        });
      } else untimed.push({ kind: 'unknown', title: m.preset ? `${m.meal} · ${m.preset}` : m.meal, text: `${m.food} · 시각 미확인` });
    });

    // 취침: 다음 날 기상일 수면 기록의 수면 시작
    const next = S.sleep.find(s => s.wakeDate === addDays(date, 1));
    const bedT = next ? toMin(next.start, date) : null;
    if (bedT != null) events.push({ lane: 'life', kind: 'bed', t: bedT, label: '취침', tip: `취침(수면 시작) ${clockFull(bedT)}\n출처 ${next.source} · 다음 날 수면 기록` });
    else untimed.push({ kind: 'unknown', title: '취침', text: next ? '미확인 · 다음 날은 기상 시각만 기록' : `미확인 · ${md(addDays(date, 1))} 수면 기록 없음` });

    // 순서 점검: 값은 바꾸지 않고 어긋난 항목만 알림(계획은 제외)
    const checks = [];
    const actual = events.filter(e => e.kind !== 'plan');
    if (bedT != null) actual.filter(e => e.kind !== 'bed' && e.t > bedT).forEach(e => checks.push(`취침 ${clock(bedT)} 이후 ${e.label} ${clock(e.t)} 기록 — 시각 확인 필요`));
    if (wakeT != null) actual.filter(e => e.kind !== 'wake' && e.t < wakeT).forEach(e => checks.push(`기상 ${clock(wakeT)} 이전 ${e.label} ${clock(e.t)} 기록 — 시각 확인 필요`));
    // 이동·운동 구간 도중에 찍힌 식사(보급 제외)는 시각이 겹치므로 확인 요청
    const spans = actual.filter(e => ['move', 'commute', 'workout'].includes(e.kind));
    actual.filter(e => e.kind === 'meal').forEach(m => {
      const s = spans.find(sp => m.t > sp.t && m.t < sp.t2);
      if (s) checks.push(`${m.label} ${clock(m.t)}이 ${s.label}(${s.timeText}) 도중 — 시각 확인 필요`);
    });
    if (c && c.trip === '왕복' && leavesOfficeByMove(date)) checks.push('출퇴근이 왕복인데 회사 출발 운동 이동도 있음 — 퇴근 구간 중복 가능');

    events.forEach(e => { if (!e.timeText) e.timeText = e.t2 != null ? `${clock(e.t)}–${clock(e.t2)}` : clock(e.t); });
    // 같은 시각이면 계획을 먼저 그려 실제가 위에 오게 한다
    events.sort((a, b) => a.t - b.t || (a.kind === 'plan' ? -1 : b.kind === 'plan' ? 1 : 0));
    events.forEach((e, i) => { e.id = i; });
    return { date, info, events, untimed, checks, sleepRec, wakeT, bedT, commute: c };
  }

  function commuteLeg(events, untimed, from, to, name, fromName, toName, c, continuesByMove) {
    if (from != null && to != null) {
      events.push({ lane: 'move', kind: 'commute', t: from, t2: to, mode: c.mode, label: `${name} · ${c.mode}`, tip: `${name} · ${c.mode}\n${fromName} ${clock(from)} → ${toName} ${clock(to)} (${U.dur(to - from)})` });
      return;
    }
    if (from != null) events.push({ lane: 'move', kind: 'point', t: from, label: continuesByMove ? `${fromName}(퇴근)` : fromName, tip: `${fromName} ${clock(from)}\n${continuesByMove ? '이후 운동 이동으로 이어짐' : `${toName} 미확인`}` });
    if (to != null) events.push({ lane: 'move', kind: 'point', t: to, label: toName, tip: `${toName} ${clock(to)}\n${fromName} 미확인` });
    if (from == null) untimed.push({ kind: 'unknown', title: fromName, text: `${name} · 시각 미확인` });
    if (to == null && !continuesByMove) untimed.push({ kind: 'unknown', title: toName, text: `${name} · 시각 미확인` });
  }

  // 운영 기준 순서 — 12월 계획은 하루 2세션이라 오전·저녁 운동을 나눠 보여 준다
  function orderSteps(day) {
    const { date, events, commute: c } = day;
    const val = t => (t != null ? { st: 'ok', v: clock(t) } : { st: 'unknown', v: '미확인' });
    const session = (am) => {
      const inHalf = e => (am ? e.t < NOON : e.t >= NOON);
      const done = events.filter(e => e.kind === 'workout' && inHalf(e));
      if (done.length) {
        const first = done[0];
        const arr = events.find(e => e.kind === 'arrive' && e.wid === first.wid);
        return { st: 'ok', v: first.timeText + (done.length > 1 ? ` 외 ${done.length - 1}` : ''), sub: `${first.place}${arr ? ` · 도착 ${clock(arr.t)}` : ''}` };
      }
      const plans = events.filter(e => e.kind === 'plan' && inHalf(e) && e.status !== 'cand-skip');
      if (!plans.length) return { st: 'na', v: events.some(e => e.kind === 'plan' && inHalf(e)) ? '후보 선택 안 함' : '계획 없음' };
      const p = plans[0];
      const map = { missed: ['absent', '미실행'], unconfirmed: ['unknown', '확인 전'], unrecorded: ['unknown', '미기록'], changed: ['na', '변경'], planned: ['na', '예정'] };
      const [st, v] = map[p.status] || ['unknown', '미확인'];
      return { st, v, sub: `예정 ${clock(p.t)} ${p.label.split(' · ')[0]}` };
    };
    const office = field => (c ? (c[field] ? { st: 'ok', v: c[field] } : { st: 'unknown', v: '미확인' }) : isWeekend(date) ? { st: 'na', v: '해당 없음' } : { st: 'unknown', v: '미확인' });
    const meals = S.meals.filter(m => m.date === date);
    const untimedMeals = meals.filter(m => !m.time).length;
    const meal = !meals.length ? { st: 'unknown', v: '미기록' } : { st: untimedMeals ? 'partial' : 'ok', v: `${meals.length}건`, sub: untimedMeals ? `${untimedMeals}건 시각 미확인` : '' };
    const leave = office('leaveOffice');
    if (c && leavesOfficeByMove(date)) leave.sub = '→ 운동 장소로 이동';
    return [
      { name: '기상', ...val(day.wakeT) },
      { name: '오전 운동', ...session(true) },
      { name: '회사 도착', ...office('arriveOffice') },
      { name: '식사', ...meal },
      { name: '퇴근', ...leave },
      { name: '저녁 운동', ...session(false) },
      { name: '취침', ...val(day.bedT) }
    ];
  }

  // 장소 흐름: 운동 이동이 있는 날 장소 → 이동 → 장소 → 운동 순서로 잇는다
  function placeFlow(day) {
    const { date, commute: c } = day;
    const moves = S.moves.filter(m => m.date === date && m.depart).sort((a, b) => toMin(a.depart, date) - toMin(b.depart, date));
    if (!moves.length) return [];
    const nodes = [];
    moves.forEach((m, k) => {
      const last = nodes[nodes.length - 1];
      if (!last || last.place !== m.from) {
        const leave = m.from === '회사' && c && c.leaveOffice ? `퇴근 ${c.leaveOffice}` : `출발 ${m.depart}`;
        nodes.push({ type: 'place', place: m.from, text: leave });
      }
      const d = toMin(m.depart, date), a = toMin(m.arrive, date);
      nodes.push({ type: 'move', mode: m.mode, text: `${m.mode} ${a != null && d != null ? U.dur(a - d) : '시각 미확인'} · ${m.km}km${m.trip === '왕복' ? ' 왕복' : ''}` });
      nodes.push({ type: 'place', place: m.to, text: m.arrive ? `도착 ${m.arrive}` : '도착 미확인' });
      const nextDepart = moves[k + 1] ? toMin(moves[k + 1].depart, date) : Infinity;
      S.workouts.filter(w => w.date === date && w.place === m.to && w.start && toMin(w.start, date) >= (a || 0) && toMin(w.start, date) < nextDepart)
        .forEach(w => nodes.push({ type: 'workout', sport: w.sport, text: `${w.name} ${U.hhmm(w.start)}–${U.hhmm(w.end)}` }));
    });
    return nodes;
  }

  // ---------- 데이터 완전성 ----------
  function itemStatus(date, item) {
    const gaps = [];
    const result = (st, info) => ({ st: st || (gaps.length ? 'partial' : 'ok'), gaps, info });
    switch (item) {
      case 'sleep': {
        const r = S.sleep.find(s => s.wakeDate === date);
        if (!r) { gaps.push('수면 기록 없음'); return result('missing', ''); }
        if (!r.start) gaps.push('수면 시작 미확인');
        if (!r.wake) gaps.push('기상 시각 미확인');
        if (r.actualMin == null) gaps.push('실제 수면 미확인');
        return result(null, `${r.actualMin != null ? U.dur(r.actualMin) : '기상만'} · ${r.source}`);
      }
      case 'meal': {
        const ms = S.meals.filter(m => m.date === date);
        if (!ms.length) { gaps.push('식단 기록 없음'); return result('missing', ''); }
        MAIN_MEALS.filter(slot => !ms.some(m => m.meal === slot)).forEach(slot => gaps.push(`${slot} 미기록`));
        ms.filter(m => !m.time).forEach(m => gaps.push(`${m.meal} 시각 미확인`));
        return result(null, `${ms.length}건`);
      }
      case 'weight': {
        const ws = S.weight.filter(w => w.date === date);
        const weighDay = WEIGH_DAYS.includes(dayOf(date).day);
        if (!ws.length) {
          if (!weighDay) return result('none', '측정일 아님(월·수·금 측정)');
          gaps.push('측정일인데 체중 기록 없음');
          return result('missing', '');
        }
        ws.filter(w => !w.time).forEach(() => gaps.push('측정 시각 미확인'));
        return result(null, ws.map(w => `${w.kg.toFixed(1)} kg`).join(', '));
      }
      case 'workout': {
        const plans = S.plan.filter(p => p.date === date);
        const ws = S.workouts.filter(w => w.date === date);
        if (!plans.length && !ws.length) return result('none', '계획·기록 없음');
        // 후보를 안 한 것과 변경된 계획은 빠진 값이 아니다
        plans.forEach(p => {
          const st = planStatus(p);
          if (st === 'unrecorded') gaps.push(`${p.title} 기록 없음(미기록)`);
        });
        ws.forEach(w => {
          if (w.attendance === '미확인') gaps.push(`${w.name} 확인 전`);
          if (w.attendance !== '참석') return;
          if (!w.start || !w.end) gaps.push(`${w.name} 시작·종료 미확인`);
          if (w.place && w.place !== '집' && !w.arrive) gaps.push(`${w.place} 도착 미확인`);
          if (w.sport !== 'other' && w.distanceKm == null) gaps.push(`${w.name} 거리 미확인`);
        });
        return result(null, ws.map(w => `${w.name} ${w.attendance}`).join(', '));
      }
      case 'commute': {
        const c = S.commute.find(x => x.date === date);
        if (!c) {
          if (isWeekend(date)) return result('none', '주말');
          gaps.push('출퇴근 기록 없음');
          return result('missing', '');
        }
        const viaMove = c.trip === '편도' && leavesOfficeByMove(date);
        const fields = { leaveHome: '집 출발', arriveOffice: '회사 도착', leaveOffice: '회사 출발', arriveHome: '집 도착' };
        Object.entries(fields).forEach(([k, name]) => {
          if (k === 'arriveHome' && viaMove) return; // 귀가는 운동 이동에 기록
          if (!c[k]) gaps.push(`${name} 미확인`);
        });
        if (c.km == null) gaps.push('거리 미확인');
        return result(null, `${c.mode} ${c.km} km ${c.trip}${viaMove ? ' · 귀가는 운동 이동' : ''}`);
      }
    }
    return result('none', '');
  }

  // ---------- 이동 구간 (중복 제거) ----------
  function moveSegments() {
    const segs = [];
    S.commute.forEach(c => segs.push({ date: c.date, purpose: '출퇴근', mode: c.mode, km: c.km, trip: c.trip, key: `${c.date}|${c.mode}|집↔회사` }));
    S.moves.forEach(m => {
      const route = [m.from, m.to].sort().join('↔');
      segs.push({ date: m.date, purpose: '운동 이동', mode: m.mode, km: m.km, trip: m.trip, key: `${m.date}|${m.mode}|${route}` });
    });
    // 같은 날짜·수단·구간은 첫 항목만 합계에 포함(원본 행은 보존)
    const seen = new Set();
    segs.forEach(s => { s.dup = seen.has(s.key); seen.add(s.key); });
    return segs;
  }

  // ---------- 렌더: 요일 선택, 요약, 순서 ----------
  function renderPicker() {
    $('#day-picker').innerHTML = DAYS.map(d => {
      const dots = S.plan.filter(p => p.date === d.date).map(p => {
        const st = planStatus(p);
        if (st === 'cand-skip' || st === 'changed') return '';
        const filled = st === 'done' || st === 'cand-done';
        return `<i class="dot${filled ? '' : ' dot-off'}" style="--c: var(--${p.sport})"></i>`;
      }).join('') || '<i class="dot dot-rest"></i>';
      const gaps = sum(ITEMS.map(it => itemStatus(d.date, it.id).gaps.length));
      return `<button type="button" class="day-btn${isWeekend(d.date) ? ' is-weekend' : ''}" data-date="${d.date}" aria-pressed="${d.date === state.date}" aria-label="${d.day}요일 ${md(d.date)}${gaps ? `, 빠진 값 ${gaps}건` : ''}">
        <span class="d-name">${d.day}</span><span class="d-num">${d.dayNum}</span><span class="d-dots">${dots}</span>${gaps ? `<span class="d-gap" aria-hidden="true">${gaps}</span>` : ''}</button>`;
    }).join('');
  }

  function renderDayHead(day) {
    $('#tl-title').textContent = `${md(day.date)} (${day.info.day}) 하루 흐름`;
    const r = day.sleepRec;
    const sessions = day.events.filter(e => e.kind === 'workout');
    const wkMin = sum(sessions.map(e => e.t2 - e.t));
    const km = sum(moveSegments().filter(s => s.date === day.date && !s.dup && s.km != null).map(s => s.km));
    const w = S.weight.find(x => x.date === day.date);
    const meals = S.meals.filter(m => m.date === day.date).length;
    const stat = (dt, dd, unknown) => `<div><dt>${dt}</dt><dd${unknown ? ' class="is-unknown"' : ''}>${dd}</dd></div>`;
    $('#day-stats').innerHTML =
      stat('실제 수면', r && r.actualMin != null ? U.dur(r.actualMin) : '미확인', !(r && r.actualMin != null)) +
      stat('운동', wkMin ? `${U.dur(wkMin)}<small>${sessions.length}세션</small>` : '–') +
      stat('식사', `${meals}<small>건</small>`) +
      stat('이동', km ? `${fmtKm(km)}<small>km</small>` : '–') +
      stat('체중', w ? `${w.kg.toFixed(1)}<small>kg</small>` : WEIGH_DAYS.includes(day.info.day) ? '미확인' : '<small>측정일 아님</small>', !w);

    $('#order-strip').innerHTML = orderSteps(day).map(s =>
      `<li class="st-${s.st}"><span class="s-name">${s.name}</span><span class="s-val" title="${esc(s.v)}">${esc(s.v)}</span>${s.sub ? `<span class="s-sub" title="${esc(s.sub)}">${esc(s.sub)}</span>` : ''}</li>`).join('');

    const flow = placeFlow(day);
    $('#flow').hidden = !flow.length;
    $('#flow-list').innerHTML = flow.map(n => {
      if (n.type === 'move') return `<li class="fl-move" style="--c:${modeColor(n.mode)}"><span>${esc(n.text)}</span></li>`;
      if (n.type === 'workout') return `<li class="fl-workout" style="--c: var(--${n.sport})">${esc(n.text)}</li>`;
      return `<li class="fl-place"><b>${esc(n.place)}</b><span>${esc(n.text)}</span></li>`;
    }).join('');

    const tagName = { unknown: '미확인', status: '참석 상태', plan: '계획', record: '시각 없음' };
    $('#untimed-list').innerHTML = day.untimed.length
      ? day.untimed.map(u => `<li class="chip"><span class="tag k-${u.kind}">${tagName[u.kind]}</span><span>${u.sport ? `<i class="sport-dot" style="--c: var(--${u.sport})"></i>` : ''}<b>${esc(u.title)}</b> · ${esc(u.text)}</span></li>`).join('')
      : '<li class="empty-note">이날은 시각이 빠진 기록이 없습니다.</li>';

    $('#checks').hidden = !day.checks.length;
    $('#check-list').innerHTML = day.checks.map(c => `<li>${esc(c)}</li>`).join('');

    $('#tl-list').innerHTML = day.events.map(e => `<li data-ev="${e.id}"${e.kind === 'plan' ? ' class="is-planned"' : ''}><time>${e.timeText}</time><span>${e.kind === 'plan' ? esc(e.label) : esc(e.label)}</span></li>`).join('') +
      day.untimed.map(u => `<li class="is-untimed"><time>시각 없음</time><span>${esc(u.title)} · ${esc(u.text)}</span></li>`).join('');
  }

  // ---------- 렌더: 타임라인 (가로: 데스크톱, 세로: 모바일) ----------
  function renderTimeline(animate) {
    const box = $('#tl-chart');
    const W = box.clientWidth;
    const day = buildDay(state.date);
    renderDayHead(day);
    box.innerHTML = W < 560 ? tlVertical(day, W) : tlHorizontal(day, W);
    setAnim(box, animate);
    if (window.FX) FX.watch(box); // 현재 시각 후광: 화면 밖이면 멈춤
  }

  function emptyText(laneId, day) {
    if (laneId === 'move') return isWeekend(day.date) ? '이동 기록 없음(주말)' : '이동 시각 미확인';
    if (laneId === 'workout') return '시각 있는 운동 기록 없음';
    if (laneId === 'meal') return '시각 있는 식사 기록 없음';
    return '기록 없음';
  }

  const TL_DEFS = `<defs><pattern id="tl-stripe" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#C9D8D2" stroke-width="2.5"/></pattern></defs>`;

  function nightRects(day, pos, size) {
    let s = '';
    if (day.wakeT != null) s += size(pos(TL_START), pos(clampT(day.wakeT)));
    if (day.bedT != null) s += size(pos(clampT(day.bedT)), pos(TL_END));
    return s;
  }

  // 도착 표식 → 같은 운동의 시작을 점선으로 잇는다
  function arriveLinks(day, H, pos, baseOf) {
    let s = '';
    day.events.filter(e => e.kind === 'arrive').forEach(a => {
      const w = day.events.find(e => e.kind === 'workout' && e.wid === a.wid);
      if (!w || w.t <= a.t) return;
      const b = baseOf(a), p1 = pos(a.t), p2 = pos(w.t);
      s += H
        ? `<line class="m-arrive-link fade" data-ev="${a.id}" x1="${p1}" x2="${p2}" y1="${b}" y2="${b}" style="stroke:var(--${a.sport})"/>`
        : `<line class="m-arrive-link fade" data-ev="${a.id}" x1="${b}" x2="${b}" y1="${p1}" y2="${p2}" style="stroke:var(--${a.sport})"/>`;
    });
    return s;
  }

  // 현재 시각선: 실제 오늘(KST)이 이 주 안이면 실제 시각, 아니면 대시보드 '주 마감' 화면과 같은
  // 샘플 기준 시각(12월 6일 21:00)을 쓴다. 기록 값이 아니라 화면 기준점이며 라벨로 구분한다.
  const NOW_REF = { date: '2026-12-06', t: 21 * 60 };
  function nowInfo() {
    const kst = new Date(Date.now() + 9 * 3600e3).toISOString();
    const date = kst.slice(0, 10);
    if (DAYS.some(d => d.date === date)) return { date, t: +kst.slice(11, 13) * 60 + +kst.slice(14, 16), real: true };
    return { ...NOW_REF, real: false };
  }
  function nowMark(day, pos, horizontal, from, to) {
    const n = nowInfo();
    if (day.date !== n.date || n.t < TL_START || n.t > TL_END) return '';
    const p = pos(n.t), label = `${n.real ? '지금' : '샘플 기준'} ${clock(n.t)}`;
    // 후광 원(.fx-now)은 공통 이펙트가 천천히 퍼지게 한다(줄임 모드면 정지)
    return horizontal
      ? `<g class="tl-now" aria-hidden="true"><line x1="${p}" x2="${p}" y1="${from}" y2="${to}"/><circle class="fx-now" cx="${p}" cy="${from + 5}" r="4.5"/><circle cx="${p}" cy="${from + 5}" r="3.5"/><text x="${p - 7}" y="${from + 9}" text-anchor="end">${label}</text></g>`
      : `<g class="tl-now" aria-hidden="true"><line x1="${from}" x2="${to}" y1="${p}" y2="${p}"/><circle class="fx-now" cx="${from + 4}" cy="${p}" r="4.5"/><circle cx="${from + 4}" cy="${p}" r="3.5"/><text x="${to - 2}" y="${p - 4}" text-anchor="end">${label}</text></g>`;
  }

  function tlHorizontal(day, W) {
    const padL = 56, padR = 10, plotW = W - padL - padR, ROW = 15;
    const x = t => padL + (clampT(t) - TL_START) / (TL_END - TL_START) * plotW;
    let y = 6, body = '';
    const bases = {};
    LANES.forEach((lane, li) => {
      const evs = day.events.filter(e => e.lane === lane.id);
      const labels = evs.filter(e => !e.noLabel).map(e => {
        const text = `${e.timeText} ${e.label}`, w = textW(text);
        return { e, w, lx: Math.max(padL, Math.min(x(e.t), padL + plotW - w)) };
      }).sort((a, b) => a.lx - b.lx);
      // 겹치지 않게 라벨 줄 배정(탐욕 배치)
      const ends = [];
      labels.forEach(l => {
        let r = ends.findIndex(end => end + 8 <= l.lx);
        if (r < 0) { r = ends.length; ends.push(0); }
        ends[r] = l.lx + l.w; l.row = r;
      });
      const rows = Math.max(1, ends.length);
      const base = y + rows * ROW + 14;
      bases[lane.id] = base;
      let g = `<text class="lane-name" x="0" y="${base + 4}">${lane.name}</text>`;
      if (li) g += `<line class="lane-sep" x1="0" x2="${W}" y1="${y - 3}" y2="${y - 3}"/>`;
      if (!evs.length) g += `<text class="lane-empty" x="${padL + 6}" y="${base + 4}">${emptyText(lane.id, day)}</text>`;
      labels.forEach((l, i) => {
        const ly = base - 14 - l.row * ROW, mx = x(l.e.t);
        if (l.row) g += `<line class="leader" data-ev="${l.e.id}" x1="${mx}" x2="${mx}" y1="${ly + 3}" y2="${base - 11}"/>`;
        g += `<text class="mark-label fade${l.e.kind === 'plan' ? ' is-planned' : ''}" data-ev="${l.e.id}" x="${l.lx}" y="${ly}" style="animation-delay:${120 + i * 40}ms"><tspan class="t">${l.e.timeText}</tspan> ${esc(l.e.label)}</text>`;
      });
      evs.forEach((e, i) => { g += mark(e, i, true, x, base); });
      body += g;
      y = base + 22;
    });
    body += arriveLinks(day, true, x, () => bases.workout);
    const axisY = y;
    let grid = TL_DEFS + nightRects(day, x, (a, b) => b - a > 1 ? `<rect class="night" x="${a}" y="0" width="${b - a}" height="${axisY}"/>` : '');
    grid += `<rect class="noon-band" x="${x(NOON)}" y="0" width="1" height="${axisY}"/><text class="axis-label" x="${x(NOON) - 4}" y="10" text-anchor="end">오전</text><text class="axis-label" x="${x(NOON) + 4}" y="10">저녁</text>`;
    for (let t = TL_START; t <= TL_END; t += 60) {
      const major = (t - TL_START) % 120 === 0;
      grid += `<line class="${t === 1440 ? 'midnight' : 'gridline' + (major ? '' : ' minor')}" x1="${x(t)}" x2="${x(t)}" y1="0" y2="${axisY}"/>`;
      if (major) grid += `<text class="${t === 1440 ? 'midnight-label' : 'axis-label'}" x="${x(t)}" y="${axisY + 14}" text-anchor="${t === TL_START ? 'start' : t === TL_END ? 'end' : 'middle'}">${t === 1440 ? '자정' : clock(t)}</text>`;
    }
    return svgWrap(W, axisY + 22, grid + body + nowMark(day, x, true, 0, axisY), `${md(day.date)} 일간 타임라인, 시각 기록 ${day.events.length}건, 시각 없는 기록 ${day.untimed.length}건`);
  }

  function tlVertical(day, W) {
    const padT = 10, ppm = 0.6, axisW = 38;
    const laneX = LANES.map((_, i) => axisW + 13 + i * 19);
    const labelX = laneX[laneX.length - 1] + 17;
    const y = t => padT + (clampT(t) - TL_START) * ppm;
    const laneOf = e => laneX[LANES.findIndex(l => l.id === e.lane)];
    // 라벨은 시간순으로 놓고 겹치면 아래로 민다
    let last = -Infinity;
    const placed = day.events.filter(e => !e.noLabel).map(e => { const ly = Math.max(y(e.t) + 4, last + 15); last = ly; return { e, ly }; });
    const bottom = y(TL_END);
    const H = Math.max(bottom, last) + 12;
    let g = TL_DEFS + nightRects(day, y, (a, b) => b - a > 1 ? `<rect class="night" x="${axisW}" y="${a}" width="${W - axisW}" height="${b - a}"/>` : '');
    for (let t = TL_START; t <= TL_END; t += 60) {
      const major = (t - TL_START) % 120 === 0;
      g += `<line class="${t === 1440 ? 'midnight' : 'gridline' + (major ? '' : ' minor')}" x1="${axisW}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/>`;
      if (major) g += `<text class="${t === 1440 ? 'midnight-label' : 'axis-label'}" x="${axisW - 5}" y="${y(t) + 4}" text-anchor="end">${t === 1440 ? '자정' : clock(t)}</text>`;
    }
    laneX.forEach((lx, i) => {
      g += `<line class="lane-guide" x1="${lx}" x2="${lx}" y1="${padT}" y2="${bottom}"/>`;
      g += `<text class="lane-head" x="${lx}" y="${padT - 1}" text-anchor="middle">${LANES[i].name.slice(0, 2)}</text>`;
    });
    placed.forEach(({ e, ly }, i) => {
      const lx = laneOf(e);
      g += `<path class="leader" data-ev="${e.id}" d="M${lx + 9} ${y(e.t)} L${labelX - 8} ${ly - 4} L${labelX - 3} ${ly - 4}"/>`;
      g += `<text class="mark-label fade${e.kind === 'plan' ? ' is-planned' : ''}" data-ev="${e.id}" x="${labelX}" y="${ly}" style="animation-delay:${120 + i * 30}ms"><tspan class="t">${e.timeText}</tspan> ${esc(fit(e.label, W - labelX - 2 - textW(e.timeText + ' ')))}</text>`;
    });
    day.events.forEach((e, i) => { g += mark(e, i, false, y, laneOf(e)); });
    g += arriveLinks(day, false, y, laneOf);
    g += nowMark(day, y, false, axisW, W);
    return svgWrap(W, H, g, `${md(day.date)} 일간 타임라인(세로), 시각 기록 ${day.events.length}건`);
  }

  // 표식 하나 그리기. H면 가로(시간=x), 아니면 세로(시간=y). pos: 시각→좌표, base: 레인 좌표
  function mark(e, i, H, pos, base) {
    const attrs = `data-ev="${e.id}" data-tip="${esc(e.tip)}" style="animation-delay:${Math.min(i * 40, 400)}ms`;
    const sc = e.sport ? `var(--${e.sport})` : 'var(--meal)';
    const a = pos(e.t), len = e.t2 != null ? Math.max(2, pos(e.t2) - a) : 0;
    const [cx, cy] = H ? [a, base] : [base, a];
    const rect = (cls, thick, style) => (H
      ? `<rect class="${cls}" x="${a}" y="${base - thick / 2}" width="${len}" height="${thick}" rx="${Math.min(thick / 3, 5)}" ${attrs};${style}"/>`
      : `<rect class="${cls}" x="${base - thick / 2}" y="${a}" width="${thick}" height="${len}" rx="${Math.min(thick / 3, 5)}" ${attrs};${style}"/>`);
    switch (e.kind) {
      case 'wake': return `<circle class="m-wake pop" cx="${cx}" cy="${cy}" r="6" ${attrs}"/>`;
      case 'bed': return `<circle class="m-bed pop" cx="${cx}" cy="${cy}" r="5.5" ${attrs}"/>`;
      case 'weight': return `<polygon class="m-weight pop" points="${cx},${cy - 6} ${cx + 6},${cy} ${cx},${cy + 6} ${cx - 6},${cy}" ${attrs}"/>`;
      case 'arrive': return `<polygon class="m-arrive pop" points="${H ? `${cx - 5},${cy - 6} ${cx + 5},${cy - 6} ${cx},${cy + 3}` : `${cx - 6},${cy - 5} ${cx - 6},${cy + 5} ${cx + 3},${cy}`}" ${attrs};stroke:${sc}"/>`;
      case 'plan': {
        // 예정은 점선 테두리(DESIGN 3.3). 실제 막대보다 두껍게 깔아 겹쳐 보이게 한다
        const fill = { changed: 'url(#tl-stripe)', unconfirmed: `var(--${e.sport}-soft)`, missed: 'var(--rest-soft)' }[e.status] || 'none';
        const stroke = ['missed', 'unrecorded'].includes(e.status) ? 'var(--unknown)' : sc;
        let s = rect(`m-plan ps-${e.status} fade`, H ? 22 : 18, `stroke:${stroke};fill:${fill}`);
        const glyph = PLAN_GLYPH[e.status];
        if (glyph && len > 12) s += `<text class="plan-glyph fade" data-ev="${e.id}" x="${H ? a + len / 2 : base}" y="${H ? base + 4 : a + len / 2 + 4}" text-anchor="middle">${glyph}</text>`;
        if (e.planKind === 'candidate' && H && len > 34) s += `<text class="plan-badge fade" data-ev="${e.id}" x="${a + len - 3}" y="${base + 3.5}" text-anchor="end">후보</text>`;
        return s;
      }
      case 'workout': return rect(`m-work grow-${H ? 'x' : 'y'}`, 12, `fill:${sc}`);
      case 'commute': return rect(`m-commute grow-${H ? 'x' : 'y'}`, 9, `fill:${modeColor(e.mode)}`);
      case 'move': return rect(`m-move grow-${H ? 'x' : 'y'}`, 9, `fill:${modeColor(e.mode)}`);
      case 'point': return `<circle class="m-point pop" cx="${cx}" cy="${cy}" r="4.5" ${attrs}"/>`;
      case 'meal': return `<circle class="m-meal pop" cx="${cx}" cy="${cy}" r="6" ${attrs}"/>`;
      case 'fuel': return `<circle class="m-fuel pop" cx="${cx}" cy="${cy}" r="5.5" ${attrs};stroke:${sc}"/>`;
    }
    return '';
  }

  function svgWrap(W, H, inner, label) {
    return `<svg width="${W}" height="${Math.ceil(H)}" viewBox="0 0 ${W} ${Math.ceil(H)}" role="img" aria-label="${esc(label)}">${inner}</svg>`;
  }
  function setAnim(box, animate) {
    box.querySelectorAll('svg').forEach(s => s.classList.toggle('anim', !!animate && !motion.matches));
  }

  // ---------- 렌더: 수면 밴드 ----------
  function renderSleep(animate) {
    const box = $('#sleep-chart');
    const W = box.clientWidth;
    const mobile = W < 560;
    const padL = 58, padR = mobile ? 6 : 170, top = 22, rowH = mobile ? 48 : 34;
    const plotW = W - padL - padR;
    const ppm = plotW / (SB_END - SB_START);
    const x = m => padL + (Math.max(SB_START, Math.min(SB_END, m)) - SB_START) * ppm;
    const H = top + DAYS.length * rowH + 4;

    let g = `<defs><pattern id="sb-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="#fff"/><line x1="0" y1="0" x2="0" y2="6" stroke="#D3E8E0" stroke-width="2.5"/></pattern></defs>`;
    for (let m = SB_START; m <= SB_END; m += 60) {
      const major = (m - SB_START) % 180 === 0;
      g += `<line class="${m === 0 ? 'midnight' : 'gridline' + (major ? '' : ' minor')}" x1="${x(m)}" x2="${x(m)}" y1="${top - 4}" y2="${H}"/>`;
      if (major) g += `<text class="${m === 0 ? 'midnight-label' : 'axis-label'}" x="${x(m)}" y="${top - 9}" text-anchor="middle">${m === 0 ? '자정' : clock(m)}</text>`;
    }
    DAYS.forEach((d, i) => {
      const y0 = top + i * rowH, cy = y0 + 14;
      const r = S.sleep.find(s => s.wakeDate === d.date);
      const s = r ? toMin(r.start, d.date) : null, w = r ? toMin(r.wake, d.date) : null;
      let row = `<rect class="row-hit" x="0" y="${y0}" width="${W}" height="${rowH - 2}" rx="8"/>`;
      row += `<text class="row-label" x="6" y="${cy + 4}"><tspan class="b">${d.day}</tspan> ${md(d.date)}</text>`;
      let main, sub;
      if (s != null && w != null) {
        row += `<rect class="sb-span" x="${x(s)}" y="${cy - 9}" width="${x(w) - x(s)}" height="18" rx="9" data-tip="${esc(`수면 구간 ${clockFull(s)} → ${clock(w)}\n${U.dur(w - s)} · 출처 ${r.source}`)}"/>`;
        if (r.actualMin != null) row += `<rect class="sb-actual grow-x" x="${x(s)}" y="${cy - 4}" width="${r.actualMin * ppm}" height="8" rx="4" style="animation-delay:${i * 50}ms" data-tip="${esc(`실제 수면 ${U.dur(r.actualMin)}\n구간 대비 ${Math.round(r.actualMin / (w - s) * 100)}%`)}"/>`;
        main = r.actualMin != null ? U.dur(r.actualMin) : '미확인';
        sub = `구간 ${clock(s)}–${clock(w)} (${U.dur(w - s)})`;
      } else if (w != null) {
        // 기상 시각만 있는 날: 시작 쪽을 빗금 + 점선으로 비워 둔다
        row += `<rect class="sb-unknown" x="${x(SB_START)}" y="${cy - 9}" width="${x(w) - x(SB_START)}" height="18" rx="9" fill="url(#sb-hatch)" data-tip="${esc(`수면 시작·실제 수면 미확인\n기상 ${clock(w)}만 기록 · ${r.source}`)}"/>`;
        row += `<text class="sb-unknown-text" x="${x(SB_START) + 8}" y="${cy + 4}">시작 미확인</text>`;
        main = '미확인';
        sub = `기상 ${clock(w)}만 기록 · ${r.source}`;
      } else {
        row += `<text class="sb-unknown-text" x="${padL + 6}" y="${cy + 4}">수면 기록 없음</text>`;
        main = '미확인'; sub = '기록 없음';
      }
      if (w != null) row += `<circle class="sb-wake" cx="${x(w)}" cy="${cy}" r="5"/>`;
      const unknownCls = main === '미확인' ? ' is-unknown' : '';
      if (mobile) {
        row += `<text class="sb-sub" x="${padL}" y="${cy + 24}"><tspan class="sb-main${unknownCls}" style="font-size:11.5px">실제 ${main}</tspan> · ${esc(sub)}</text>`;
      } else {
        const ix = W - padR + 14;
        row += `<text class="sb-main${unknownCls}" x="${ix}" y="${cy}">${main}<tspan class="sb-sub"> 실제</tspan></text>`;
        row += `<text class="sb-sub" x="${ix}" y="${cy + 13}">${esc(sub)}</text>`;
      }
      g += `<g class="sb-row${d.date === state.date ? ' is-selected' : ''}" data-date="${d.date}" tabindex="0" role="button" aria-label="${d.day}요일 수면: 실제 ${main}, ${esc(sub)}">${row}</g>`;
    });
    box.innerHTML = svgWrap(W, H, g, '7일 수면 밴드');
    setAnim(box, animate);

    // 요약 수치
    const full = S.sleep.filter(r => r.start && r.wake);
    const actual = S.sleep.filter(r => r.actualMin != null);
    const wakes = S.sleep.filter(r => r.wake).map(r => toMin(r.wake, r.wakeDate));
    const starts = full.map(r => toMin(r.start, r.wakeDate));
    const avg = a => Math.round(sum(a) / a.length);
    const stat = (dt, dd, small) => `<div><dt>${dt}</dt><dd>${dd}${small ? `<small>${small}</small>` : ''}</dd></div>`;
    $('#sleep-stats').innerHTML =
      stat('평균 실제 수면', U.dur(avg(actual.map(r => r.actualMin))), `${actual.length}일`) +
      stat('평균 수면 구간', U.dur(avg(full.map(r => toMin(r.wake, r.wakeDate) - toMin(r.start, r.wakeDate)))), `${full.length}일`) +
      stat('평균 수면 시작', clock(avg(starts))) +
      stat('평균 기상', clock(avg(wakes)), `${wakes.length}일`) +
      stat('수면 자료', `${actual.length}/7`, `일 · 기상만 ${S.sleep.filter(r => r.wake && !r.start).length}일`);
  }

  // ---------- 렌더: 체중 ----------
  function renderWeight(animate) {
    const box = $('#weight-chart');
    const W = box.clientWidth, H = 210;
    const padL = 36, padR = 50, padT = 24, padB = 40;
    const plotW = W - padL - padR, plotH = H - padT - padB;
    const vals = S.weight.map(w => w.kg);
    const avgKg = sum(vals) / vals.length;
    const lo = Math.floor((Math.min(...vals) - 0.3) * 2) / 2, hi = Math.ceil((Math.max(...vals) + 0.3) * 2) / 2;
    const colW = plotW / 7;
    const cx = i => padL + (i + 0.5) * colW;
    const cy = v => padT + (hi - v) / (hi - lo) * plotH;

    let g = '';
    DAYS.forEach((d, i) => {
      // 측정일(월·수·금)은 옅은 띠로 표시
      if (WEIGH_DAYS.includes(d.day)) g += `<rect class="col-weigh" x="${padL + i * colW + 4}" y="${padT - 14}" width="${colW - 8}" height="${plotH + 14}" rx="8"/>`;
      if (d.date === state.date) g += `<rect class="col-sel" x="${padL + i * colW + 2}" y="${padT - 14}" width="${colW - 4}" height="${plotH + 14}" rx="8"/>`;
    });
    for (let v = lo; v <= hi + 1e-9; v += 0.5) {
      g += `<line class="gridline" x1="${padL}" x2="${padL + plotW}" y1="${cy(v)}" y2="${cy(v)}"/><text class="axis-label" x="${padL - 6}" y="${cy(v) + 4}" text-anchor="end">${v.toFixed(1)}</text>`;
    }
    const pts = DAYS.map((d, i) => ({ d, i, w: S.weight.find(x => x.date === d.date) })).filter(p => p.w);
    g += `<line class="w-avg" x1="${padL}" x2="${padL + plotW}" y1="${cy(avgKg)}" y2="${cy(avgKg)}"/>`;
    g += `<text class="w-avg-label" x="${padL + plotW + 6}" y="${cy(avgKg) - 2}">평균</text><text class="axis-label" x="${padL + plotW + 6}" y="${cy(avgKg) + 11}">${avgKg.toFixed(2)}</text>`;
    g += `<path class="w-line draw" pathLength="1" d="${pts.map((p, k) => `${k ? 'L' : 'M'}${cx(p.i)} ${cy(p.w.kg)}`).join(' ')}"/>`;
    DAYS.forEach((d, i) => {
      const w = S.weight.find(x => x.date === d.date);
      if (w) {
        g += `<circle class="w-pt pop" cx="${cx(i)}" cy="${cy(w.kg)}" r="5.5" style="animation-delay:${200 + i * 60}ms" data-tip="${esc(`${d.day} ${md(d.date)} · ${w.kg.toFixed(1)} kg\n측정 ${w.time || '시각 미확인'}`)}"/>`;
        g += `<text class="w-val fade" x="${cx(i)}" y="${cy(w.kg) - 10}" text-anchor="middle">${w.kg.toFixed(1)}</text>`;
      } else if (WEIGH_DAYS.includes(d.day)) {
        g += `<text class="w-none is-missing" x="${cx(i)}" y="${padT + plotH - 4}" text-anchor="middle">미측정</text>`;
      } else {
        g += `<text class="w-none" x="${cx(i)}" y="${padT + plotH - 4}" text-anchor="middle">${colW > 44 ? '측정일 아님' : '–'}</text>`;
      }
      g += `<text class="axis-label" x="${cx(i)}" y="${H - 22}" text-anchor="middle" style="font-weight:700;fill:var(--ink)">${d.day}</text>`;
      g += `<text class="axis-label" x="${cx(i)}" y="${H - 8}" text-anchor="middle">${md(d.date)}</text>`;
      g += `<rect class="col-hit" data-date="${d.date}" x="${padL + i * colW}" y="0" width="${colW}" height="${H}"/>`;
    });
    box.innerHTML = svgWrap(W, H, g, `체중: 측정 ${pts.length}회, 평균 ${avgKg.toFixed(2)} kg`);
    setAnim(box, animate);

    const first = pts[0].w, lastW = pts[pts.length - 1].w;
    const diff = lastW.kg - first.kg;
    const weighDates = DAYS.filter(d => WEIGH_DAYS.includes(d.day));
    const times = S.weight.filter(w => w.time).map(w => w.time).sort();
    $('#weight-stats').innerHTML =
      `<div><dt>측정</dt><dd>${pts.length}<small>회 / 측정일 ${weighDates.length}일</small></dd></div>` +
      `<div><dt>주간 평균</dt><dd>${avgKg.toFixed(2)}<small>kg</small></dd></div>` +
      `<div><dt>첫 측정 대비</dt><dd>${diff > 0 ? '+' : diff < 0 ? '−' : ''}${Math.abs(diff).toFixed(1)}<small>kg</small></dd></div>`;
    $('#weight-caption').textContent = `월·수·금 기상 후 측정 계획입니다. 측정일이 아닌 날은 비워 두고, 측정일에 값이 없으면 “미측정”으로 표시합니다. 측정 시각 ${times[0]}~${times[times.length - 1]}.`;
  }

  // ---------- 렌더: 이동 거리 ----------
  function renderDistance(animate) {
    const segs = moveSegments();
    const counted = segs.filter(s => !s.dup && s.km != null);
    const total = sum(counted.map(s => s.km));
    const modes = [...new Set(counted.map(s => s.mode))]
      .map(mode => ({ mode, km: sum(counted.filter(s => s.mode === mode).map(s => s.km)) }))
      .sort((a, b) => b.km - a.km);
    const byPurpose = p => sum(counted.filter(s => s.purpose === p).map(s => s.km));

    $('#dist-stats').innerHTML =
      `<div><dt>주간 합계</dt><dd>${fmtKm(total)}<small>km</small></dd></div>` +
      `<div><dt>출퇴근</dt><dd>${fmtKm(byPurpose('출퇴근'))}<small>km</small></dd></div>` +
      `<div><dt>운동 이동</dt><dd>${fmtKm(byPurpose('운동 이동'))}<small>km</small></dd></div>`;

    // 수단별 누적 막대
    const bar = $('#dist-bar');
    const W = bar.clientWidth, BH = 26;
    let acc = 0, g = `<defs><clipPath id="dist-clip"><rect x="0" y="0" width="${W}" height="${BH}" rx="8"/></clipPath></defs><g clip-path="url(#dist-clip)"><rect width="${W}" height="${BH}" fill="var(--bg-deep)"/>`;
    modes.forEach((m, i) => {
      const w = m.km / total * W;
      g += `<rect class="grow-x" x="${acc}" y="0" width="${w}" height="${BH}" style="fill:${modeColor(m.mode)};animation-delay:${i * 80}ms" data-tip="${esc(`${m.mode} ${fmtKm(m.km)} km\n${Math.round(m.km / total * 100)}%`)}"/>`;
      const label = `${m.mode} ${fmtKm(m.km)}`;
      if (w > textW(label, 11) + 14) g += `<text class="seg-label fade" x="${acc + 8}" y="${BH / 2 + 4}">${label}</text>`;
      acc += w;
    });
    bar.innerHTML = svgWrap(W, BH, g + '</g>', `수단별 이동 거리, 합계 ${fmtKm(total)} km`);
    setAnim(bar, animate);
    $('#dist-modes').innerHTML = modes.map(m => `<li><i class="sw sw-dot" style="--c:${modeColor(m.mode)}"></i>${m.mode} <b>${fmtKm(m.km)} km</b> <span class="pct">${Math.round(m.km / total * 100)}%</span></li>`).join('');

    // 요일별 누적 세로 막대
    const days = $('#dist-days');
    const DW = days.clientWidth, DH = 130, padT = 18, padB = 32;
    const colW = DW / 7, plotH = DH - padT - padB;
    const dayTotals = DAYS.map(d => sum(counted.filter(s => s.date === d.date).map(s => s.km)));
    const maxKm = Math.max(...dayTotals, 1);
    let dg = `<line class="gridline" x1="0" x2="${DW}" y1="${padT + plotH}" y2="${padT + plotH}"/>`;
    DAYS.forEach((d, i) => {
      const bw = Math.min(26, colW * 0.5), bx = i * colW + (colW - bw) / 2;
      if (d.date === state.date) dg += `<rect class="col-sel" x="${i * colW + 2}" y="2" width="${colW - 4}" height="${DH - 4}" rx="8"/>`;
      let yAcc = padT + plotH;
      modes.forEach(m => {
        const km = sum(counted.filter(s => s.date === d.date && s.mode === m.mode).map(s => s.km));
        if (!km) return;
        const h = km / maxKm * plotH;
        yAcc -= h;
        dg += `<rect class="grow-up" x="${bx}" y="${yAcc}" width="${bw}" height="${h}" rx="3" style="fill:${modeColor(m.mode)};animation-delay:${i * 50}ms" data-tip="${esc(`${d.day} ${md(d.date)} · ${m.mode} ${fmtKm(km)} km`)}"/>`;
      });
      dg += `<text class="day-total" x="${i * colW + colW / 2}" y="${dayTotals[i] ? yAcc - 4 : padT + plotH - 4}" text-anchor="middle"${dayTotals[i] ? '' : ' style="fill:var(--unknown)"'}>${dayTotals[i] ? fmtKm(dayTotals[i]) : '–'}</text>`;
      dg += `<text class="axis-label" x="${i * colW + colW / 2}" y="${DH - 16}" text-anchor="middle" style="font-weight:700;fill:var(--ink)">${d.day}</text>`;
      dg += `<text class="axis-label" x="${i * colW + colW / 2}" y="${DH - 3}" text-anchor="middle">${md(d.date)}</text>`;
      dg += `<rect class="col-hit" data-date="${d.date}" x="${i * colW}" y="0" width="${colW}" height="${DH}"/>`;
    });
    days.innerHTML = svgWrap(DW, DH, dg, '요일별 이동 거리');
    setAnim(days, animate);

    const dups = segs.filter(s => s.dup).length;
    const unknownKm = segs.filter(s => s.km == null).length;
    const viaMoveDays = DAYS.filter(d => { const c = S.commute.find(x => x.date === d.date); return c && c.trip === '편도' && leavesOfficeByMove(d.date); }).map(d => d.day);
    $('#dist-rule').innerHTML =
      `<p><b>같은 구간은 한 번만 셉니다.</b> 출퇴근과 운동 이동이 같은 날짜·수단·구간이면 원본 행은 남기고 합계에는 한 번만 넣습니다. 이번 주 중복 제외 <span class="ok">${dups}건</span>${unknownKm ? ` · 거리 미확인 ${unknownKm}건(합계 제외)` : ''}.</p>` +
      (viaMoveDays.length ? `<p>${viaMoveDays.join('·')}요일은 퇴근 후 회사 → 지상훈련장 → 집을 전기자전거로 이동해, 출퇴근은 출근 편도만 세고 나머지는 운동 이동으로 셉니다.</p>` : '') +
      `<p>거리는 기록된 편도/왕복 값 그대로 합산합니다. 운동 자체 거리(수영·라이딩·러닝)는 이동 합계에 넣지 않습니다.</p>`;
  }

  // ---------- 렌더: 데이터 완전성 ----------
  function renderCompleteness() {
    const counts = { ok: 0, partial: 0, missing: 0, none: 0 };
    let head = '<thead><tr><th scope="col"><span class="sr-only">항목</span></th>';
    DAYS.forEach(d => { head += `<th scope="col"${d.date === state.date ? ' class="is-selected"' : ''}>${d.day}<b>${d.dayNum}</b></th>`; });
    head += '</tr></thead>';
    let body = '<tbody>';
    const gapRows = [];
    ITEMS.forEach(it => {
      body += `<tr><th scope="row">${it.name}</th>`;
      DAYS.forEach(d => {
        const r = itemStatus(d.date, it.id);
        counts[r.st]++;
        r.gaps.forEach(gp => gapRows.push({ d, item: it.name, text: gp }));
        const tipText = `${d.day} ${md(d.date)} · ${it.name}: ${STATE_LABEL[r.st]}${r.info ? `\n${r.info}` : ''}${r.gaps.length ? `\n빠진 값: ${r.gaps.join(', ')}` : ''}`;
        body += `<td${d.date === state.date ? ' class="is-selected"' : ''}><button type="button" class="cc cc-${r.st}" data-date="${d.date}" data-tip="${esc(tipText)}" aria-label="${esc(tipText.replace(/\n/g, ', '))}">${STATE_SYMBOL[r.st]}</button></td>`;
      });
      body += '</tr>';
    });
    $('#cc-table').innerHTML = head + body + '</tbody>';
    $('#cc-total').innerHTML = `기록됨 <b>${counts.ok}</b> · 일부 미확인 <b>${counts.partial}</b> · 미확인 <b>${counts.missing}</b> · 없음 <b>${counts.none}</b>`;
    $('#cc-gaps').innerHTML = gapRows.length
      ? gapRows.map(g => `<li><button type="button" data-date="${g.d.date}">${g.d.day} ${md(g.d.date)}</button><span><span class="item">${g.item}</span>${esc(g.text)}</span></li>`).join('')
      : '<li class="empty-note">빠진 값이 없습니다.</li>';
  }

  // ---------- 상호작용 ----------
  function selectDay(date) {
    if (!date || date === state.date) return;
    state.date = date;
    renderPicker();
    renderTimeline(true);
    renderSleep(false);
    renderWeight(false);
    renderDistance(false);
    renderCompleteness();
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-date]');
    if (!t) return;
    const toTimeline = t.closest('.cc-table, .cc-gaps');
    selectDay(t.dataset.date);
    if (toTimeline) $('.timeline-card').scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'start' });
  });
  document.addEventListener('keydown', e => {
    const row = e.target.closest && e.target.closest('.sb-row');
    if (row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); selectDay(row.dataset.date); }
    // 요일 버튼: 좌우 화살표로 이동
    if (e.target.classList && e.target.classList.contains('day-btn') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const i = DAYS.findIndex(d => d.date === state.date);
      const n = DAYS[(i + (e.key === 'ArrowRight' ? 1 : 6)) % 7].date;
      selectDay(n);
      const btn = document.querySelector(`.day-btn[data-date="${n}"]`);
      if (btn) btn.focus();
    }
  });

  // 시간순 목록 ↔ 타임라인 표식 강조
  function highlight(id) {
    const svg = $('#tl-chart svg');
    if (!svg) return;
    svg.classList.toggle('has-hl', id != null);
    document.querySelectorAll('#tl-chart .is-hl, #tl-list .is-hl').forEach(el => el.classList.remove('is-hl'));
    if (id != null) document.querySelectorAll(`#tl-chart [data-ev="${id}"], #tl-list [data-ev="${id}"]`).forEach(el => el.classList.add('is-hl'));
  }

  // 툴팁
  const tip = $('#tip');
  function moveTip(e) {
    const r = tip.getBoundingClientRect();
    let x = e.clientX + 12, y = e.clientY + 14;
    if (x + r.width > window.innerWidth - 8) x = e.clientX - r.width - 12;
    if (y + r.height > window.innerHeight - 8) y = e.clientY - r.height - 12;
    tip.style.transform = `translate(${Math.max(8, x)}px, ${Math.max(8, y)}px)`;
  }
  document.addEventListener('pointerover', e => {
    const ev = e.target.closest && e.target.closest('#tl-chart [data-ev], #tl-list [data-ev]');
    highlight(ev ? ev.getAttribute('data-ev') : null);
    const t = e.target.closest && e.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.replaceChildren(...t.getAttribute('data-tip').split('\n').map((line, i) => {
      const div = document.createElement('div');
      if (!i) div.className = 'tip-title';
      div.textContent = line;
      return div;
    }));
    tip.hidden = false;
    moveTip(e);
  });
  document.addEventListener('pointermove', e => { if (!tip.hidden) moveTip(e); });
  window.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  // ---------- 초기화 ----------
  const RENDER = { 'tl-chart': renderTimeline, 'sleep-chart': renderSleep, 'weight-chart': renderWeight, 'dist-bar': renderDistance };
  const widths = {};
  function init() {
    $('#week-label').textContent = S.week.label;
    renderPicker();
    Object.entries(RENDER).forEach(([id, fn]) => { widths[id] = Math.round($('#' + id).clientWidth); fn(true); });
    renderCompleteness();
    // 폭이 바뀌면 애니메이션 없이 다시 그림
    const ro = new ResizeObserver(entries => {
      entries.forEach(en => {
        const id = en.target.id, w = Math.round(en.contentRect.width);
        if (widths[id] === w) return;
        widths[id] = w;
        RENDER[id](false);
      });
    });
    Object.keys(RENDER).forEach(id => ro.observe($('#' + id)));
  }
  // 카드 순차 등장(공통 이펙트)
  if (window.FX) FX.reveal('main .card', { stagger: 80, y: 14 });
  // 글꼴이 준비된 뒤 그려야 라벨 폭 계산이 맞다(최대 0.8초 대기)
  Promise.race([document.fonts ? document.fonts.ready : Promise.resolve(), new Promise(r => setTimeout(r, 800))]).then(init);
})();
