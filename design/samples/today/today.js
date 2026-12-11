/*
 * 모바일 '오늘' 기록 확인 화면
 * - 데이터: window.SAMPLE (합성 데이터, null = 미확인)
 * - 원칙: 기록에 없는 값은 추정하지 않고 '미확인'으로 표시한다. 예정값은 실제값으로 쓰지 않는다.
 */
(function () {
  'use strict';

  const S = window.SAMPLE;
  const U = window.SAMPLE_UTIL;
  const DEFAULT_DATE = '2026-12-05'; // 샘플 기준일(토요일)
  const days = U.weekDates();
  const dateList = days.map(d => d.date);
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const SPORT_COLOR = {
    swim: ['var(--swim)', 'var(--swim-soft)'],
    bike: ['var(--bike)', 'var(--bike-soft)'],
    run: ['var(--run)', 'var(--run-soft)'],
    other: ['var(--other)', 'var(--other-soft)']
  };
  const DAY_NAME = { 월: '월요일', 화: '화요일', 수: '수요일', 목: '목요일', 금: '금요일', 토: '토요일', 일: '일요일' };
  const MAIN_MEALS = ['아침', '점심', '저녁'];

  // ── 작은 도우미 ──────────────────────────────────────
  const $ = sel => document.querySelector(sel);
  const esc = v => String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (id, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const hhmm = v => (v ? U.hhmm(v) : null);
  // 문장 속 시간은 '50분'처럼 한글 단위로('50m'가 거리로 읽히지 않게)
  const durKo = min => (min >= 60 ? `${Math.floor(min / 60)}시간${min % 60 ? ' ' + (min % 60) + '분' : ''}` : `${min}분`);
  const unknown = (label = '미확인') => `<span class="unknown-text">${label}</span>`;
  const dayOf = date => (days.find(x => x.date === date) || {}).day;
  const isWeighDay = date => ['월', '수', '금'].includes(dayOf(date));
  const isWeekend = date => { const d = days.find(x => x.date === date); return d && (d.day === '토' || d.day === '일'); };

  // 날짜(YYYY-MM-DD) 사이 일 수
  const dayDiff = (a, b) => (Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 86400000;
  function ymd(s) { const [y, m, d] = s.split('-').map(Number); return [y, m - 1, d]; }

  // ISO 일시를 기준 날짜 자정 대비 분으로 변환 (시간대 문자열은 모두 +09:00 가정)
  function minutesFrom(iso, refDate) {
    const m = String(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    return dayDiff(refDate, m[1]) * 1440 + Number(m[2]) * 60 + Number(m[3]);
  }

  // ── 하루 데이터 모으기 ────────────────────────────────
  function dayData(date) {
    const plans = S.plan.filter(p => p.date === date);
    const workouts = S.workouts.filter(w => w.date === date);
    // 계획과 실제 기록 연결: workoutId가 있고 실제 행이 있으면 기록됨, 아니면 미기록
    const sessions = plans.map(p => ({ plan: p, workout: workouts.find(w => w.id === p.workoutId) || null }));
    workouts.filter(w => !plans.some(p => p.workoutId === w.id)).forEach(w => sessions.push({ plan: null, workout: w }));
    // 예정 시각(없으면 실제 시작) 순으로 위에서 아래로
    const timeKey = s => (s.plan && s.plan.time) || (s.workout && hhmm(s.workout.start)) || '99:99';
    sessions.sort((a, b) => timeKey(a).localeCompare(timeKey(b)));

    return {
      moves: (S.moves || []).filter(m => m.date === date),
      date,
      sleep: S.sleep.find(s => s.wakeDate === date) || null,
      weight: S.weight.find(w => w.date === date) || null,
      meals: S.meals.filter(m => m.date === date),
      sessions,
      commute: S.commute.find(c => c.date === date) || null
    };
  }

  // ── 체크리스트 (기록됨 / 일부 / 미확인 / 해당 없음) ───────
  function checklist(d) {
    const items = [];

    // 기상·수면
    const s = d.sleep;
    if (s && s.wake) {
      items.push({ key: 'sleep', label: '기상·수면', icon: 'sleep', target: 'sec-sleep',
        state: s.start ? 'done' : 'partial',
        note: s.start ? `${hhmm(s.start)} → ${hhmm(s.wake)}` : `기상 ${hhmm(s.wake)} · 취침 미확인`,
        missing: s.start ? null : '취침 시각' });
    } else {
      items.push({ key: 'sleep', label: '기상·수면', icon: 'sleep', target: 'sec-sleep', state: 'unknown', note: '미확인', missing: '기상·수면' });
    }

    // 체중
    // 체중: 월·수·금만 측정 계획. 다른 날은 측정값이 있을 때만 기록됨, 없으면 해당 없음
    if (d.weight) {
      items.push({ key: 'weight', label: '체중', icon: 'weight', target: 'sec-weight', state: 'done', note: `${d.weight.kg}kg · ${d.weight.time || '시각 없음'}` });
    } else if (isWeighDay(d.date)) {
      items.push({ key: 'weight', label: '체중', icon: 'weight', target: 'sec-weight', state: 'unknown', note: '측정일 · 미확인', missing: '체중' });
    } else {
      items.push({ key: 'weight', label: '체중', icon: 'weight', target: 'sec-weight', state: 'na', note: '측정일 아님(월·수·금)' });
    }

    // 아침·점심·저녁 (간식·보급은 체크 대상 아님)
    MAIN_MEALS.forEach(name => {
      const m = d.meals.find(x => x.meal === name);
      items.push(m
        ? { key: 'meal-' + name, label: name, icon: 'meal', target: 'meal-' + name, state: 'done', note: m.time || '시각 없음' }
        : { key: 'meal-' + name, label: name, icon: 'meal', target: 'meal-' + name, state: 'unknown', note: '미확인', missing: name });
    });

    // 운동: 계획이 있는데 실제 행이 없으면 미기록
    // 선택하지 않은 후보·변경으로 대체된 계획은 체크 대상에서 뺀다
    const relevant = d.sessions.filter(x => x.workout || (x.plan && x.plan.kind === 'base'));
    if (!relevant.length) {
      items.push({ key: 'workout', label: '운동', icon: 'run', target: 'sec-workout', state: 'na',
        note: d.sessions.length ? '후보만 있음(선택 안 함)' : '계획 없음' });
    } else {
      const rec = relevant.filter(x => x.workout && x.workout.attendance !== '미확인');
      const pending = relevant.filter(x => x.workout && x.workout.attendance === '미확인');
      const unrec = relevant.filter(x => !x.workout).concat(pending.map(x => ({ plan: { title: `${x.workout.name}(기록 확인 전)` } })));
      const first = (rec[0] || relevant[0]);
      const sport = (first.workout || first.plan).sport;
      const note = rec.map(x => x.workout.attendance === '불참'
        ? `${U.sportLabel[x.workout.sport]} 불참`
        : `${x.workout.subType || U.sportLabel[x.workout.sport]}${x.workout.distanceKm != null ? ' ' + x.workout.distanceKm + 'km'
            : x.workout.deviceMin != null ? ' ' + durKo(x.workout.deviceMin) : ''}`).join(' · ');
      items.push({ key: 'workout', label: '운동', icon: sport, target: 'sec-workout', wide: true,
        state: !rec.length ? 'unknown' : unrec.length ? 'partial' : 'done',
        note: [note, unrec.map(x => /확인 전/.test(x.plan.title) ? x.plan.title : x.plan.title + ' 미기록').join('·')].filter(Boolean).join(' / ') || '미확인',
        missing: unrec.length ? unrec.map(x => x.plan.title).join(', ') : null });
    }

    // 출퇴근: 주말은 해당 없음
    if (isWeekend(d.date)) {
      items.push({ key: 'commute', label: '출퇴근', icon: 'commute', target: 'sec-commute', state: 'na', note: '주말 · 해당 없음' });
    } else if (d.commute) {
      const c = d.commute;
      // 편도(화·목)는 퇴근 후 운동 이동으로 이어지므로 집 도착을 출퇴근에서 묻지 않는다
      const legs = [['집 출발', c.leaveHome], ['회사 도착', c.arriveOffice], ['회사 출발', c.leaveOffice]];
      if (c.trip !== '편도') legs.push(['집 도착', c.arriveHome]);
      const gaps = legs.filter(([, v]) => !v).map(([k]) => k);
      items.push({ key: 'commute', label: '출퇴근', icon: 'commute', target: 'sec-commute',
        state: gaps.length ? 'partial' : 'done',
        note: gaps.length ? `${gaps.join('·')} 미확인` : `${c.mode} ${c.km}km`,
        missing: gaps.length ? `출퇴근 ${gaps.join('·')}` : null });
    } else {
      items.push({ key: 'commute', label: '출퇴근', icon: 'commute', target: 'sec-commute', state: 'unknown', note: '미확인', missing: '출퇴근' });
    }
    // 화면 배치: 수면·체중 / 운동(넓게) / 아침·점심 / 저녁·출퇴근
    const order = ['sleep', 'weight', 'workout', 'meal-아침', 'meal-점심', 'meal-저녁', 'commute'];
    return items.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  }

  function completeness(items) {
    const applicable = items.filter(i => i.state !== 'na');
    const full = applicable.filter(i => i.state === 'done').length;
    const any = applicable.filter(i => i.state === 'done' || i.state === 'partial').length;
    return { full, any, total: applicable.length };
  }

  // ── 식단 캐릭터 연결 지점 ──────────────────────────────
  // 식단 세션의 ../meal/meal-buddy.js(window.MealBuddy)가 있으면 민트밥 캐릭터를 쓰고,
  // 없으면(파일 미병합·로드 실패) 아래 단순 원형 얼굴을 그대로 쓴다.
  let buddy = window.MealBuddy || null;
  function loadMealBuddy() {
    if (buddy) return;
    const s = document.createElement('script');
    s.src = '../meal/meal-buddy.js';
    s.onload = () => {
      if (!window.MealBuddy || typeof window.MealBuddy.mealBuddySVG !== 'function') return;
      buddy = window.MealBuddy;
      document.documentElement.classList.add('has-meal-buddy');
      render(); // 같은 날짜를 캐릭터로 다시 그림(스크롤 위치 유지)
    };
    s.onerror = () => s.remove();
    document.head.appendChild(s);
  }
  // 보급 음식명으로 소품 고르기(젤·음료) — 표시용일 뿐 판정하지 않는다
  const fuelProps = food => [/젤/.test(food) && 'gel', /음료|물/.test(food) && 'bottle'].filter(Boolean);

  function face(rating, cls = 'face', opts) {
    // 캐릭터에는 '기록은 있으나 미평가' 상태가 없으므로 그 경우만 단순 얼굴 유지
    if (buddy && rating !== 'unrated') {
      try {
        return buddy.mealBuddySVG(rating || 'none', opts).replace('<svg class="', `<svg class="${cls} `);
      } catch (e) { /* 캐릭터 오류 시 단순 얼굴로 대체 */ }
    }
    return simpleFace(rating, cls);
  }

  // ── 표정 아이콘 (정식 캐릭터 전 임시 원형 얼굴) ─────────
  function simpleFace(rating, cls = 'face') {
    const base = (fill, stroke, dash = '') => `<circle cx="24" cy="24" r="20" fill="${fill}" stroke="${stroke}" stroke-width="2.2" ${dash}/>`;
    const eyesDot = '<circle cx="18" cy="20" r="2.2" fill="var(--ink)"/><circle cx="30" cy="20" r="2.2" fill="var(--ink)"/>';
    const st = 'fill="none" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"';
    let inner;
    switch (rating) {
      case 'great':
        inner = base('#CFF2E5', 'var(--mint)') +
          `<path d="M14 21q3-4 6 0M28 21q3-4 6 0" ${st}/>` +
          '<path d="M15 27q9 11 18 0z" fill="var(--ink)"/>' +
          '<path d="M39 6l1.2 3 3 1.2-3 1.2-1.2 3-1.2-3-3-1.2 3-1.2z" fill="var(--meal)"/>';
        break;
      case 'good':
        inner = base('var(--meal-soft)', 'var(--meal)') + eyesDot + `<path d="M16 28q8 7 16 0" ${st}/>`;
        break;
      case 'okay':
        inner = base('var(--meal-soft)', 'var(--meal)') + eyesDot + `<path d="M17 30h14" ${st}/>`;
        break;
      case 'meh':
        inner = base('var(--meal-soft)', 'var(--meal)') + eyesDot + `<path d="M17 32q7-5 14 0" ${st}/>` +
          '<path d="M38 12q3 4 0 6q-3-2 0-6z" fill="var(--swim)"/>';
        break;
      case 'bad':
        inner = base('var(--rest-soft)', 'var(--rest)') + `<path d="M15 21h6M27 21h6" ${st}/>` + `<path d="M16 33q8-7 16 0" ${st}/>`;
        break;
      case 'unrated': // 기록은 있으나 평가 없음
        inner = base('#F4F7F6', 'var(--unknown)') + eyesDot.replace(/var\(--ink\)/g, 'var(--muted)');
        break;
      default: // 미기록
        inner = base('#fff', 'var(--unknown)', 'stroke-dasharray="4 3"') +
          '<text x="24" y="31" text-anchor="middle" font-size="20" font-weight="700" fill="var(--muted)" font-family="DM Sans, sans-serif">?</text>';
    }
    return `<svg class="${cls}" viewBox="0 0 48 48" aria-hidden="true">${inner}</svg>`;
  }
  const ratingText = r => (r ? U.ratingLabel[r] : '미평가');

  // ── 알릴 문구: 빠진 항목만 빈칸으로 채운 메시지 틀 ─────────
  // 값을 미리 채우지 않는다(추정 금지). 복사만 할 뿐 어디에도 보내거나 저장하지 않는다.
  function askTemplate(items) {
    const day = days.find(x => x.date === current);
    const lines = items.filter(i => i.missing).map(i => {
      if (i.key === 'sleep') return i.state === 'partial' ? '- 취침 시각: ' : '- 취침 시각 / 기상 시각: ';
      if (i.key === 'weight') return '- 체중(kg) / 측정 시각: ';
      if (i.key.startsWith('meal-')) return `- ${i.label} 시각 / 음식: `;
      if (i.key === 'workout') return `- ${i.missing}: 했는지 / 시작~종료: `;
      return `- ${i.missing}: `;
    });
    return `${Number(current.slice(5, 7))}/${day.dayNum}(${day.day}) 기록\n${lines.join('\n')}`;
  }

  // ── 섹션 렌더링 ──────────────────────────────────────
  function renderChecklist(items) {
    const c = completeness(items);
    const MARK = { done: icon('check'), partial: icon('check'), unknown: '?', na: '–' };
    const STATE_TEXT = { done: '기록됨', partial: '일부 기록', unknown: '미확인', na: '해당 없음' };
    const chips = items.map((it, i) => `
      <button type="button" class="chip ${it.state}${it.wide ? ' wide' : ''}" data-target="${it.target}"
        style="animation-delay:${i * 35}ms" ${it.state === 'na' ? 'aria-disabled="true"' : ''}
        aria-label="${esc(it.label)}: ${STATE_TEXT[it.state]}, ${esc(it.note)}">
        <span class="mark" aria-hidden="true">${MARK[it.state]}</span>
        <span class="txt"><span class="lbl">${esc(it.label)}</span><span class="note">${esc(it.note)}</span></span>
      </button>`).join('');

    const missing = items.filter(i => i.missing).map(i => i.missing);
    const todo = missing.length
      ? `<div class="todo"><p>아직 알리지 않은 항목: <b>${missing.map(esc).join(', ')}</b><br><span style="color:var(--muted)">알려 주면 이 날짜 행에만 기록돼요. 그 전까지는 미확인으로 둡니다.</span></p>
          <button type="button" class="copy-btn" data-copy>${icon('link')}알릴 문구 복사</button>
          <textarea class="copy-text" readonly hidden aria-label="알릴 문구">${esc(askTemplate(items))}</textarea></div>`
      : `<p class="todo ok">이 날 알려야 할 항목이 모두 기록됐어요.</p>`;

    return `
      <section class="card" aria-labelledby="h-check">
        <div class="card-head">
          <h2 id="h-check">오늘 기록 체크리스트</h2>
          <span class="check-count num">${c.full}/${c.total} 기록${c.any > c.full ? ` · 일부 ${c.any - c.full}` : ''}</span>
        </div>
        <div class="checklist">${chips}</div>
        <div class="legend" aria-hidden="true">
          <span><i class="l-done"></i>기록됨 ✓</span><span><i class="l-part"></i>일부 미확인</span>
          <span><i class="l-unk"></i>미확인 ?</span><span><i class="l-na"></i>해당 없음 –</span>
        </div>
        ${todo}
      </section>`;
  }

  function sourceBadge(src) {
    const cls = src === 'Garmin' ? 'garmin' : src === 'Strava' ? 'strava' : 'manual';
    return `<span class="src ${cls}" title="기록에 적힌 출처(연동 아님)">${esc(src || '출처 미확인')}</span>`;
  }

  function workoutCard(sess, d) {
    const w = sess.workout, p = sess.plan;
    const sport = (w || p).sport;
    const [c, soft] = SPORT_COLOR[sport] || SPORT_COLOR.other;
    const label = U.sportLabel[sport] + (w && w.subType ? ` · ${w.subType}` : '');
    const style = `style="--c:${c};--soft:${soft}"`;
    const id = w ? `wk-${w.id}` : `wk-plan-${sport}-${(p.time || '').replace(':', '')}`;

    // 계획 줄: 기본/변경/후보 배지 + 예정 시각·장소 (예정값은 실제값으로 쓰지 않는다)
    const KIND = { base: '기본', change: '변경', candidate: '후보' };
    const planLine = p
      ? `<p class="plan-line"><span class="kind k-${p.kind || 'base'}">${KIND[p.kind] || '계획'}</span>
          <span>예정 <b class="num">${p.time || '시각 없음'}</b> · ${esc(p.place || '장소 미정')} · ${p.plannedMin}분${p.note ? ` · ${esc(p.note)}` : ''}</span></p>`
      : `<p class="plan-line"><span class="kind k-extra">계획 외</span><span>${esc((w && w.place) || '장소 미확인')}</span></p>`;
    const head = (title, pill, sub = label) => `
          <div class="wk-head">
            <div class="wk-icon">${icon(sport)}</div>
            <div class="wk-title"><div class="sport">${sub}</div><h3>${esc(title)}</h3></div>
            <span class="status-pill">${pill}</span>
          </div>`;

    if (!w) {
      // 후보를 고르지 않음: 미실행으로 세지 않는다
      if (p.kind === 'candidate') {
        return `<article class="card wk skipped" id="${id}" ${style}>${head(p.title, '선택 안 함')}
          <div class="wk-body">${planLine}</div></article>`;
      }
      // 그 주 변경으로 대체됨
      if (p.kind === 'change') {
        return `<article class="card wk missed changed" id="${id}" ${style}>${head(p.title, '변경')}
          <div class="wk-body">${planLine}</div></article>`;
      }
      // 미기록: 기본 계획인데 실제 행이 없음 → 결과를 추정하지 않는다
      return `<article class="card wk unrecorded" id="${id}" ${style}>${head(p.title, '? 미기록', `${label} · 계획`)}
          <div class="wk-body">${planLine}<p class="wk-note">실제로 했는지, 하지 않았는지 아직 기록이 없어 미확인으로 둡니다.</p></div></article>`;
    }

    // 했다고 했지만 기기 기록 확인 전
    if (w.attendance === '미확인') {
      return `<article class="card wk pending" id="${id}" ${style}>${head(w.name, '? 확인 전')}
          <div class="wk-body">${planLine}
            ${w.memo ? `<p class="wk-memo">${esc(w.memo)}</p>` : ''}
            <p class="wk-note">시작·종료, 거리, 심박은 기록이 확인되면 채워집니다.</p>
            <div class="wk-meta">${sourceBadge(w.source)}</div></div></article>`;
    }

    // 미실행(불참)
    if (w.attendance === '불참') {
      return `
        <article class="card wk missed" id="${id}" ${style}>
          <div class="wk-head">
            <div class="wk-icon">${icon(sport)}</div>
            <div class="wk-title"><div class="sport">${label}</div><h3>${esc(w.name)}</h3></div>
            <span class="status-pill">${icon('x')}불참</span>
          </div>
          <div class="wk-body">${planLine}
            ${w.memo ? `<p class="wk-memo">${esc(w.memo)}</p>` : ''}
            <div class="wk-meta">${sourceBadge(w.source)}${p ? `<span>계획 ${p.plannedMin}분</span>` : ''}</div>
          </div>
        </article>`;
    }

    const startM = w.start ? minutesFrom(w.start, d.date) : null;
    const endM = w.end ? minutesFrom(w.end, d.date) : null;
    const span = startM != null && endM != null ? endM - startM : null;

    // 종목별 세 번째 지표
    let third = { k: '기기 시간', v: w.deviceMin != null ? U.dur(w.deviceMin) : null };
    if (sport === 'swim' && w.pacePer100m) third = { k: '100m 페이스', v: w.pacePer100m };
    if (sport === 'run' && w.pacePerKm) third = { k: 'km 페이스', v: w.pacePerKm };
    if (sport === 'bike' && w.avgSpeedKmh) third = { k: '평균 속도', v: `${w.avgSpeedKmh}<span class="unit">km/h</span>` };
    if (sport === 'other' && w.sets) third = { k: '세트', v: `${w.sets}<span class="unit">세트</span>` };

    // 보급 기록 연결
    const fuels = d.meals.filter(m => m.workoutId === w.id);
    let fuelHtml = '';
    if (fuels.length) {
      const total = fuels.reduce((a, m) => a + (m.carbsG || 0), 0);
      const perHour = w.deviceMin ? Math.round(total / (w.deviceMin / 60)) : null;
      fuelHtml = `
        <div class="fuel">
          <div class="fuel-head"><span>보급 ${fuels.length}건 · 탄수화물 ${total}g</span>
            <span class="rate">${perHour != null ? `기기 시간 기준 시간당 ${perHour}g` : ''}</span></div>
          ${fuels.map(m => `<a href="#fuel-${esc(m.time || '')}" data-scroll="fuel-${esc(m.time || '')}">
              ${icon('gel')}<span class="t num">${m.time || '시각 없음'}</span>
              <span class="f">${esc(m.food)}</span>${face(m.rating || 'unrated', 'face', { props: fuelProps(m.food) })}</a>`).join('')}
        </div>`;
    }

    return `
      <article class="card wk" id="${id}" ${style}>
        <div class="wk-head">
          <div class="wk-icon">${icon(sport)}</div>
          <div class="wk-title"><div class="sport">${label}${p && p.key ? ' · 핵심 세션' : ''}</div><h3>${esc(w.name)}</h3></div>
          <span class="status-pill">${icon('check')}${esc(w.attendance)}</span>
        </div>
        <div class="wk-body">${planLine}
          <div class="wk-time num">
            ${hhmm(w.start) || unknown()}<span class="sep">~</span>${hhmm(w.end) || unknown()}
            <span class="len">${span != null ? U.dur(span) : ''}</span>
          </div>
          <p class="wk-arrive">실제 장소 ${esc(w.place || '미확인')}${w.arrive ? ` · 도착 ${hhmm(w.arrive)}` : ''}</p>
          <div class="stats">
            <div class="stat"><div class="k">${icon('route')}거리</div>
              <div class="v num">${w.distanceKm != null ? `${w.distanceKm}<span class="unit">km</span>` : unknown(sport === 'other' ? '해당 없음' : '미확인')}</div></div>
            <div class="stat"><div class="k">${icon('heart')}평균 심박</div>
              <div class="v num">${w.avgHr != null ? `${w.avgHr}<span class="unit">bpm</span>` : unknown()}</div></div>
            <div class="stat"><div class="k">${icon('clock')}${third.k}</div>
              <div class="v num">${third.v != null ? third.v : unknown()}</div></div>
          </div>
          <div class="wk-meta">
            ${sourceBadge(w.source)}
            ${w.sourceId ? `<span class="num">원본 ${esc(w.sourceId)}</span>` : '<span>원본 ID 없음</span>'}
            ${w.deviceMin != null && sport !== 'other' ? `<span>· 기기 ${U.dur(w.deviceMin)}</span>` : ''}
          </div>
          ${w.memo ? `<p class="wk-memo">${esc(w.memo)}</p>` : ''}
          ${fuelHtml}
        </div>
      </article>`;
  }

  function renderWorkouts(d) {
    const body = d.sessions.length
      ? d.sessions.map(s => workoutCard(s, d)).join('')
      : `<div class="card empty">이 날은 계획된 운동이 없어요.</div>`;
    return `<h2 class="section-label" id="sec-workout">오늘 운동 · 예정과 실제</h2>${body}${renderMoves(d)}`;
  }

  // 운동 이동(화·목 회사 → 지상훈련장 → 집 등): 출발·도착은 각각의 실제 시각
  function renderMoves(d) {
    if (!d.moves.length) return '';
    const rows = d.moves.map(m => `
      <li class="move">
        ${icon('route')}
        <div class="mv-body"><b>${esc(m.from)} → ${esc(m.to)}</b>
          <span class="mv-sub">${esc(m.mode)} · ${m.km != null ? m.km + 'km' : '거리 미확인'} ${esc(m.trip || '')}</span></div>
        <div class="mv-time num">${m.depart || unknown()}<span class="sep">~</span>${m.arrive || unknown()}</div>
      </li>`).join('');
    const total = d.moves.reduce((a, m) => a + (m.km || 0), 0);
    return `<section class="card moves-card" aria-label="운동 이동">
        <div class="card-head"><h2>운동 이동</h2><span class="meta num">${d.moves.length}구간 · ${Math.round(total * 10) / 10}km</span></div>
        <ul class="moves">${rows}</ul>
      </section>`;
  }

  function renderMeals(d) {
    const slots = MAIN_MEALS.map(name => {
      const m = d.meals.find(x => x.meal === name);
      if (!m) {
        return `<div class="meal-slot unrec" id="meal-${name}">
            <span class="slot">${name}</span>${face(null)}
            <span class="food unknown-text">미확인</span><span class="when">기록 없음</span></div>`;
      }
      const r = m.rating || 'unrated';
      return `<div class="meal-slot" id="meal-${name}">
          <span class="slot">${name}</span>${face(r)}
          <span class="rate r-${r}">${ratingText(m.rating)}</span>
          <span class="food">${esc(m.food)}</span>
          <span class="when num">${m.time || '시각 없음'}</span></div>`;
    }).join('');

    const extras = d.meals.filter(m => !MAIN_MEALS.includes(m.meal)).map(m => {
      const linked = m.workoutId ? S.workouts.find(w => w.id === m.workoutId) : null;
      return `<div class="extra" id="${m.meal === '보급' ? `fuel-${esc(m.time || '')}` : ''}">
          ${face(m.rating || 'unrated', 'face', m.meal === '보급' ? { props: fuelProps(m.food) } : undefined)}
          <div class="body"><b>${esc(m.meal)}</b><span class="num">${m.time || '시각 없음'}</span><br>${esc(m.food)}
            <div class="sub">${ratingText(m.rating)}${m.gut ? ` · 속 ${esc(m.gut)}` : ''}</div></div>
          ${linked ? `<a class="link" href="#wk-${linked.id}" data-scroll="wk-${linked.id}" style="color:${SPORT_COLOR[linked.sport][0]}">${icon('link')}${U.sportLabel[linked.sport]}</a>` : ''}
        </div>`;
    }).join('');

    return `
      <h2 class="section-label">오늘 식사</h2>
      <section class="card" aria-label="오늘 식사">
        <div class="meals">${slots}</div>
        ${extras ? `<div class="extra-meals">${extras}</div>` : ''}
        <p class="mini-sub" style="margin:10px 2px 0">평가는 기록에 적힌 값을 그대로 보여 줍니다. 판정하지 않아요.</p>
      </section>`;
  }

  // 수면 미니 밴드: 전날 20:00 ~ 오늘 11:00
  function renderSleep(d) {
    const s = d.sleep;
    const from = -240, to = 660, W = 320, H = 70, x0 = 8, x1 = W - 8;
    const x = min => x0 + ((min - from) / (to - from)) * (x1 - x0);
    const ticks = [-240, -120, 0, 120, 240, 360, 480, 600].map(t => {
      const h = ((t / 60) + 24) % 24;
      return `<line x1="${x(t)}" x2="${x(t)}" y1="18" y2="46" stroke="var(--line)" ${t === 0 ? 'stroke="var(--ink)" stroke-opacity=".35" stroke-dasharray="3 3"' : ''}/>
        <text x="${x(t)}" y="60" text-anchor="middle" font-size="9.5" fill="var(--muted)">${t === 0 ? '자정' : h}</text>`;
    }).join('');

    let band = '', stats = '', label;
    if (s && s.wake) {
      const wakeM = minutesFrom(s.wake, d.date);
      const startM = s.start ? minutesFrom(s.start, d.date) : null;
      if (startM != null) {
        band = `<rect class="band" x="${x(startM)}" y="22" width="${x(wakeM) - x(startM)}" height="20" rx="10" fill="var(--sleep)"/>
          <text x="${x(startM)}" y="13" font-size="10" font-weight="700" fill="var(--sleep)">${hhmm(s.start)}</text>`;
      } else {
        // 취침 미확인: 밴드를 그리지 않고 기상 지점만 표시
        // 취침 시각을 모르므로 구간을 칠하지 않는다(시작점 추정 금지)
        band = `<text x="${x0 + 10}" y="36" font-size="10" font-weight="700" fill="var(--muted)">취침 미확인</text>`;
      }
      band += `<circle cx="${x(wakeM)}" cy="32" r="6" fill="#fff" stroke="var(--meal)" stroke-width="3"/>
        <text x="${x(wakeM)}" y="13" text-anchor="middle" font-size="10" font-weight="700" fill="var(--meal)">기상 ${hhmm(s.wake)}</text>`;
      const interval = startM != null ? wakeM - startM : null;
      stats = `
        <div><b class="num">${s.actualMin != null ? U.dur(s.actualMin) : '미확인'}</b>실제 수면</div>
        <div><b class="num">${interval != null ? U.dur(interval) : '미확인'}</b>취침~기상 간격</div>
        <div><b>${sourceBadge(s.source)}</b>출처</div>`;
      label = `수면 밴드: 취침 ${hhmm(s.start) || '미확인'}, 기상 ${hhmm(s.wake)}`;
    } else {
      band = `<text x="${W / 2}" y="36" text-anchor="middle" font-size="11" fill="var(--muted)">수면 기록 미확인</text>`;
      stats = `<div><b>미확인</b>아직 기상·수면을 알리지 않았어요</div>`;
      label = '수면 기록 미확인';
    }

    return `
      <h2 class="section-label">생활 기록</h2>
      <section class="card" id="sec-sleep" aria-label="수면">
        <div class="mini-title" style="color:var(--sleep)">${icon('sleep')}<span style="color:var(--ink)">수면 · 전날 밤 ~ 오늘 아침</span></div>
        <svg class="sleep-band" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
          <rect x="${x0}" y="22" width="${x1 - x0}" height="20" rx="10" fill="var(--sleep-soft)"/>
          ${ticks}${band}
        </svg>
        <div class="sleep-stats">${stats}</div>
      </section>`;
  }

  // 체중 스파크라인: 선택한 날짜까지의 최근 측정 4회
  function renderWeight(d) {
    const pts = S.weight.filter(w => w.date <= d.date).slice(-4);
    const today = d.weight;
    let svg = '';
    if (pts.length) {
      const W = 140, H = 52, pad = 6;
      const kgs = pts.map(p => p.kg);
      const lo = Math.min(...kgs) - 0.2, hi = Math.max(...kgs) + 0.2;
      // x축: 첫 측정일 ~ 선택한 날짜 (오늘 미측정이면 오른쪽 끝이 비어 보이게)
      const span = dayDiff(pts[0].date, d.date) || 1;
      const xOf = p => pts.length === 1 && p.date === d.date ? W / 2 : pad + (dayDiff(pts[0].date, p.date) / span) * (W - pad * 2);
      const yOf = kg => pad + (1 - (kg - lo) / (hi - lo)) * (H - pad * 2);
      const path = pts.map((p, i) => `${i ? 'L' : 'M'}${xOf(p).toFixed(1)} ${yOf(p.kg).toFixed(1)}`).join(' ');
      svg = `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 측정 ${pts.length}회: ${pts.map(p => `${p.date.slice(5).replace('-', '/')} ${p.kg}kg`).join(', ')}">
        <path class="line" d="${path}" fill="none" stroke="var(--weight)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        ${pts.map(p => `<circle cx="${xOf(p).toFixed(1)}" cy="${yOf(p.kg).toFixed(1)}" r="${p.date === d.date ? 4.5 : 3}" fill="${p.date === d.date ? 'var(--weight)' : '#fff'}" stroke="var(--weight)" stroke-width="2"/>`).join('')}
        ${!today ? `<line x1="${W - pad}" x2="${W - pad}" y1="${pad}" y2="${H - pad}" stroke="var(--unknown)" stroke-dasharray="3 3"/>` : ''}
      </svg>`;
    }
    const last = pts[pts.length - 1];
    return `
      <section class="card" id="sec-weight" aria-label="체중">
        <div class="mini-title" style="color:var(--weight)">${icon('weight')}<span style="color:var(--ink)">체중</span></div>
        ${today
          ? `<div class="big num">${today.kg}<span class="unit">kg</span></div><div class="mini-sub">오늘 ${today.time || '시각 없음'} 측정</div>`
          : !isWeighDay(d.date)
          ? `<div class="big" style="color:var(--unknown)">–</div><div class="mini-sub">측정일 아님(월·수·금 측정)</div>`
          : `<div class="big unknown-text">미확인</div><div class="mini-sub">${last ?`최근 ${last.date.slice(5).replace('-', '/')} ${last.kg}kg` : '측정 기록 없음'}</div>`}
        ${svg}
        <div class="mini-sub">최근 측정 ${pts.length}회</div>
      </section>`;
  }

  function renderCommute(d) {
    let body;
    if (isWeekend(d.date)) {
      body = `<div class="big" style="color:var(--unknown)">–</div><div class="mini-sub">주말이라 해당 없음</div>`;
    } else if (!d.commute) {
      body = `<div class="big unknown-text">미확인</div><div class="mini-sub">아직 알리지 않았어요</div>`;
    } else {
      const c = d.commute;
      const row = (k, v) => `<dt>${k}</dt><dd class="num">${v || unknown()}</dd>`;
      body = `<div class="mini-sub">${esc(c.mode)} · ${c.km}km ${esc(c.trip)}</div>
        <dl class="commute-grid">${row('집 출발', c.leaveHome)}${row('회사 도착', c.arriveOffice)}${row('회사 출발', c.leaveOffice)}${c.trip === '편도' ? '<dt>이후</dt><dd>운동 이동</dd>' : row('집 도착', c.arriveHome)}</dl>`;
    }
    return `
      <section class="card" id="sec-commute" aria-label="출퇴근">
        <div class="mini-title" style="color:var(--commute)">${icon('commute')}<span style="color:var(--ink)">출퇴근</span></div>
        ${body}
      </section>`;
  }

  // ── 상단 ─────────────────────────────────────────────
  function summaryLine(d, items) {
    const parts = [];
    const done = d.sessions.filter(x => x.workout && x.workout.attendance === '참석');
    if (done.length) {
      parts.push(done.map(x => {
        const w = x.workout;
        return `<strong>${esc(w.name)}</strong>${w.distanceKm != null ? ` ${w.distanceKm}km` : w.deviceMin != null ? ` ${durKo(w.deviceMin)}` : ''}`;
      }).join(', ') + ' 완료');
    } else if (d.sessions.some(x => x.workout && x.workout.attendance === '불참')) {
      parts.push('계획한 운동은 불참으로 기록됨');
    } else if (!d.sessions.length) {
      parts.push('운동 계획이 없는 날');
    }
    if (d.sleep && d.sleep.actualMin != null) parts.push(`수면 ${U.dur(d.sleep.actualMin)}`);
    const missing = items.filter(i => i.state === 'unknown').map(i => i.label);
    const partial = items.filter(i => i.state === 'partial').map(i => i.label);
    let tail;
    if (missing.length) tail = `<span class="miss">미확인 ${missing.length}개</span>(${missing.join('·')})`;
    else if (partial.length) tail = `<span class="miss">일부 미확인</span>(${partial.join('·')})`;
    else tail = '빠진 기록 없음';
    return `${parts.join(' · ')}${parts.length ? '. ' : ''}${tail}`;
  }

  function renderStrip(current) {
    $('#weekStrip').innerHTML = days.map(day => {
      const items = checklist(dayData(day.date));
      const c = completeness(items);
      const dot = c.full === c.total ? '' : c.any === 0 ? 'none' : 'part';
      const sel = day.date === current;
      return `<button type="button" role="tab" class="day-pill${day.day === '토' || day.day === '일' ? ' is-weekend' : ''}"
          data-date="${day.date}" aria-selected="${sel}" tabindex="${sel ? 0 : -1}"
          aria-label="${Number(day.date.slice(5, 7))}월 ${day.dayNum}일 ${DAY_NAME[day.day]}, ${c.full}/${c.total} 기록">
          <span class="d">${day.day}</span><span class="n num">${day.dayNum}</span><span class="dot ${dot}"></span></button>`;
    }).join('');
  }

  // ── 렌더 & 전환 ──────────────────────────────────────
  let current = dateList.includes(location.hash.slice(1)) ? location.hash.slice(1) : DEFAULT_DATE;

  function render(dir = 0) {
    const d = dayData(current);
    const items = checklist(d);
    const day = days.find(x => x.date === current);
    $('#dateTitle').textContent = `${Number(current.slice(5, 7))}월 ${day.dayNum}일 ${DAY_NAME[day.day]}`;
    $('#dateSub').textContent = `${current.slice(0, 4)} · ${S.week.isoWeek}주차 · ${S.week.label}`;
    $('#summary').innerHTML = summaryLine(d, items);
    $('#prevDay').disabled = current === dateList[0];
    $('#nextDay').disabled = current === dateList[dateList.length - 1];
    renderStrip(current);
    // 일간 타임라인으로 같은 날짜를 넘긴다(받는 쪽이 해시를 읽지 않아도 무해)
    $('#dailyLink').href = `../daily/#${current}`;

    const content = $('#content');
    content.innerHTML =
      renderChecklist(items) +
      renderWorkouts(d) +
      renderMeals(d) +
      renderSleep(d) +
      `<div class="duo">${renderWeight(d)}${renderCommute(d)}</div>`;

    content.classList.remove('slide-l', 'slide-r');
    if (dir && !reduceMotion) { void content.offsetWidth; content.classList.add(dir > 0 ? 'slide-l' : 'slide-r'); }
    document.title = `${Number(current.slice(5, 7))}/${day.dayNum} 오늘 기록 확인`;
    celebrateIfComplete(items);
  }

  // 체크리스트가 모두 기록됨이면 작은 축하 효과 — 날짜를 넘길 때마다 반복되지 않게 페이지당 1회(공통 이펙트)
  let celebrated = false;
  function celebrateIfComplete(items) {
    const c = completeness(items);
    if (!window.FX || celebrated || !c.total || c.full !== c.total) return;
    celebrated = true;
    const target = document.querySelector('#content .check-count');
    setTimeout(() => { if (target && target.isConnected) FX.celebrate(target, { colors: ['mint', 'swim', 'bike', 'run'], size: 'small' }); }, 350);
  }

  function go(date, dir) {
    if (!dateList.includes(date) || date === current) return;
    current = date;
    history.replaceState(null, '', '#' + date);
    render(dir);
    scrollTopOfApp();
  }
  const step = delta => {
    const i = dateList.indexOf(current) + delta;
    if (i >= 0 && i < dateList.length) go(dateList[i], delta);
  };

  // 폰 프레임(데스크톱)이면 프레임 안을, 모바일이면 창을 맨 위로
  function scrollTopOfApp() {
    const app = $('#app');
    const behavior = reduceMotion ? 'auto' : 'smooth';
    if (app.scrollHeight > app.clientHeight + 1 && getComputedStyle(app).overflowY === 'auto') app.scrollTo({ top: 0, behavior });
    else window.scrollTo({ top: 0, behavior });
  }

  function scrollToId(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  // ── 이벤트 ───────────────────────────────────────────
  $('#prevDay').addEventListener('click', () => step(-1));
  $('#nextDay').addEventListener('click', () => step(1));
  $('#weekStrip').addEventListener('click', e => {
    const b = e.target.closest('.day-pill');
    if (b) go(b.dataset.date, dateList.indexOf(b.dataset.date) > dateList.indexOf(current) ? 1 : -1);
  });
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'ArrowLeft') { step(-1); focusSelectedIfInStrip(); }
    if (e.key === 'ArrowRight') { step(1); focusSelectedIfInStrip(); }
  });
  function focusSelectedIfInStrip() {
    if (document.activeElement && document.activeElement.classList.contains('day-pill')) {
      const b = document.querySelector('.day-pill[aria-selected="true"]');
      if (b) b.focus();
    }
  }

  // 체크리스트 칩을 누르면 누른 자리에서 물결(공통 이펙트)
  if (window.FX) FX.bindRipple('#content', '.checklist .chip');

  // 체크리스트 칩 → 해당 섹션, 보급 ↔ 운동 카드 연결
  $('#content').addEventListener('click', e => {
    const copy = e.target.closest('[data-copy]');
    if (copy) { copyAsk(copy); return; }
    const chip = e.target.closest('.chip');
    if (chip && !chip.classList.contains('na')) { scrollToId(chip.dataset.target); return; }
    const link = e.target.closest('[data-scroll]');
    if (link) { e.preventDefault(); scrollToId(link.dataset.scroll); }
  });

  // 클립보드에 복사, 안 되면 문구를 펼쳐 직접 복사할 수 있게
  function copyAsk(btn) {
    const ta = btn.parentElement.querySelector('.copy-text');
    const done = msg => { btn.lastChild.textContent = msg; setTimeout(() => { btn.lastChild.textContent = '알릴 문구 복사'; }, 1800); };
    const reveal = () => { ta.hidden = false; ta.focus(); ta.select(); done('아래 문구를 길게 눌러 복사'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(ta.value).then(() => done('복사했어요'), reveal);
    } else reveal();
  }

  // 좌우 스와이프로 날짜 전환 (세로 스크롤과 구분)
  let sx = null, sy = null;
  const swipeArea = $('#app');
  swipeArea.addEventListener('touchstart', e => {
    if (e.touches.length !== 1) { sx = null; return; }
    sx = e.touches[0].clientX; sy = e.touches[0].clientY;
  }, { passive: true });
  swipeArea.addEventListener('touchend', e => {
    if (sx == null) return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    sx = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) step(dx < 0 ? 1 : -1);
  }, { passive: true });

  render();
  loadMealBuddy();
})();
