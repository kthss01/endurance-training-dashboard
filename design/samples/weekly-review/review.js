/* 주간 분석 화면 샘플 — 모든 숫자는 window.SAMPLE에서 계산한다(하드코딩 금지) */
(() => {
  'use strict';
  const S = window.SAMPLE, U = window.SAMPLE_UTIL;
  const SPORTS = ['swim', 'bike', 'run', 'other'];
  const days = U.weekDates(S.week.start);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 유틸 ---------- */
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const sum = (arr, f = x => x) => arr.reduce((a, b) => a + (f(b) || 0), 0);
  const addDays = (iso, n) => new Date(new Date(iso + 'T00:00:00+09:00').getTime() + n * 864e5 + 9 * 36e5).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00+09:00') - new Date(a + 'T00:00:00+09:00')) / 864e5);
  const dow = iso => '일월화수목금토'[new Date(iso + 'T12:00:00+09:00').getUTCDay()];
  const md = iso => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8))}`;
  const icon = (id, cls = 'ic') => `<svg class="${cls}" aria-hidden="true"><use href="#i-${id}"/></svg>`;
  const sportVars = s => `--c:var(--${s});--c-soft:var(--${s}-soft)`;
  const label = s => U.sportLabel[s];
  // 받침 여부로 조사 선택(이/가)
  const josa = (w, a, b) => { const c = w.charCodeAt(w.length - 1) - 0xAC00; return w + (c >= 0 && c % 28 ? a : b); };
  const durHtml = min => {
    if (min == null) return '–';
    const h = Math.floor(Math.abs(min) / 60), m = Math.round(Math.abs(min) % 60);
    return h ? `${h}<small>h</small> ${String(m).padStart(2, '0')}<small>m</small>` : `${m}<small>m</small>`;
  };
  const signDur = d => (d > 0 ? '+' : d < 0 ? '−' : '±') + U.dur(Math.abs(Math.round(d)));
  const toMinOfDay = v => { const m = String(v).match(/(\d{2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
  const paceSec = p => { const [a, b] = p.split(':').map(Number); return a * 60 + b; };
  const paceStr = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const minOf = w => w.deviceMin ?? (w.start && w.end ? (new Date(w.end) - new Date(w.start)) / 6e4 : null);

  /* ---------- 기본 집계 ---------- */
  // 같은 운동 ID는 한 번만 집계 (원본 ID는 보존)
  const seen = new Set();
  const workouts = S.workouts.filter(w => w.date >= S.week.start && w.date <= S.week.end && !seen.has(w.id) && seen.add(w.id));
  const wById = Object.fromEntries(workouts.map(w => [w.id, w]));
  const attended = workouts.filter(w => w.attendance === '참석');

  /*
   * 계획 상태 (DESIGN 3.3)
   * - kind=change: 그 주에 바뀐 원래 계획 → '변경'
   * - kind=candidate: 했으면 '후보 수행', 안 했으면 '선택 안 함'(미실행 아님), 참석 미확인이면 '미확인'
   * - 기본 일정: 운동 행 없음 → '미기록', 참석 미확인 → '미확인'(기록 확인 전), 불참 → '미실행'
   */
  function planStatus(p) {
    const w = p.workoutId ? wById[p.workoutId] : null;
    if (p.kind === 'candidate') return w && w.attendance === '참석' ? 'cand' : w && w.attendance === '미확인' ? 'unconfirmed' : 'skipped';
    if (p.kind === 'change') return 'changed';
    if (!w) return 'unknown';
    if (w.attendance === '미확인') return 'unconfirmed';
    if (w.attendance === '불참') return 'missed';
    if (w.attendance === '예정') return 'planned';
    return 'done';
  }
  const plan = S.plan.filter(p => p.date >= S.week.start && p.date <= S.week.end)
    .map(p => ({ ...p, status: planStatus(p), w: p.workoutId ? wById[p.workoutId] : null }))
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  const planIds = new Set(plan.map(p => p.workoutId).filter(Boolean));
  const extras = attended.filter(w => !planIds.has(w.id)); // 계획 외 운동
  const STATUS = {
    done: { t: '완료', ic: 'check', color: 'var(--mint)' },
    cand: { t: '후보 수행', ic: 'check', color: '#8FDCC4' },
    changed: { t: '변경', ic: 'pencil', color: 'var(--mint-strong)' },
    planned: { t: '예정', ic: 'q', color: 'var(--bg-deep)' },
    missed: { t: '미실행', ic: 'cross', color: 'var(--rest)' },
    unknown: { t: '미기록', ic: 'q', color: 'var(--unknown)' },
    unconfirmed: { t: '미확인', ic: 'q', color: 'var(--meal)' },
    skipped: { t: '후보 선택 안 함', ic: 'q', color: 'var(--line)' },
    rest: { t: '휴식', ic: 'rest', color: 'var(--rest-soft)' }
  };
  const isDone = p => p.status === 'done' || p.status === 'cand';
  // 완료율 규칙(공통 데이터와 동일): 후보는 실제로 했을 때만 계획 수에 포함
  const counted = plan.filter(p => p.kind !== 'candidate' || p.status === 'cand');

  const sportMin = {}, sportKm = {}, sportCnt = {}, planMin = {};
  SPORTS.forEach(s => {
    const ws = attended.filter(w => w.sport === s);
    sportMin[s] = sum(ws, minOf); sportKm[s] = sum(ws, w => w.distanceKm); sportCnt[s] = ws.length;
    planMin[s] = sum(counted.filter(p => p.sport === s), p => p.plannedMin);
  });
  const totalMin = sum(SPORTS, s => sportMin[s]);
  const totalPlan = sum(SPORTS, s => planMin[s]);
  const doneCount = attended.length;       // 실제 수행 세션(계획 외 포함)
  const plannedCount = counted.length + extras.length;
  const sleepRows = S.sleep.filter(s => s.wakeDate >= S.week.start && s.wakeDate <= S.week.end);
  const sleepKnown = sleepRows.filter(s => s.actualMin != null);
  const sleepAvg = sleepKnown.length ? sum(sleepKnown, s => s.actualMin) / sleepKnown.length : null;
  const meals = S.meals.filter(m => m.date >= S.week.start && m.date <= S.week.end);
  const mealsNoFuel = meals.filter(m => m.meal !== '보급');
  const rated = mealsNoFuel.filter(m => m.rating);
  const goodRatio = rated.length ? rated.filter(m => m.rating === 'great' || m.rating === 'good').length / rated.length : null;

  const histMap = Object.fromEntries(S.history.map(h => [h.weekStart, h]));
  const prev = histMap[addDays(S.week.start, -7)];
  const last4 = [1, 2, 3, 4].map(i => histMap[addDays(S.week.start, -7 * i)]).filter(Boolean);
  const avg4 = key => last4.length ? sum(last4, h => h[key]) / last4.length : null;

  /* ---------- 상단: 주차·확정 상태 ---------- */
  $('weekEyebrow').textContent = `${S.week.start.slice(0, 4)}년 ${S.week.isoWeek}주차 · 주간 리뷰`;
  $('weekTitle').textContent = S.week.label;
  $('prevWeek').title = '이전 주 상세 기록 없음(샘플)';
  $('nextWeek').title = '다음 주 기록 없음(샘플)';
  let confirmed = !!S.weeklyReview.confirmedAt; // 확정 필드가 없으면 임시
  function renderState() {
    const b = $('stateBadge');
    b.className = 'badge badge-state ' + (confirmed ? 'final' : 'draft');
    b.innerHTML = confirmed ? `${icon('lock', '')} 확정 · 잠금` : '임시 · 일요일 리뷰 전';
    $('stateToggle').textContent = confirmed ? '임시 상태로 보기' : '확정 상태 미리보기';
    document.body.classList.toggle('locked', confirmed);
    document.querySelectorAll('.dc input').forEach(i => { i.disabled = confirmed; });
  }
  $('stateToggle').addEventListener('click', () => { confirmed = !confirmed; renderState(); });

  /* ---------- ① 헤드라인 ---------- */
  (function headline() {
    const deltas = prev ? SPORTS.map(s => ({ s, d: sportMin[s] - prev[s + 'Min'] })) : [];
    const up = deltas.filter(x => x.d > 0).sort((a, b) => b.d - a.d)[0];
    const down = deltas.filter(x => x.d < 0).sort((a, b) => a.d - b.d)[0];
    const keys = plan.filter(p => p.key);
    const keyDone = keys.filter(isDone).length;
    const candDone = plan.filter(p => p.status === 'cand').length, candAll = plan.filter(p => p.kind === 'candidate').length;
    let tail = up ? `${josa(label(up.s), '이', '가')} 지난주보다 가장 늘었어요(${signDur(up.d)})` : '모든 종목이 지난주보다 줄었어요';
    $('headlineSum').innerHTML = `계획 ${plannedCount}세션 중 ${doneCount}세션 완료, ${esc(tail)}` +
      `<span class="sub">후보 ${candAll}개 중 ${candDone}개 선택 · 핵심 세션 ${keys.length}개 중 ${keyDone}개 수행${down ? ` · ${label(down.s)} ${signDur(down.d)}로 가장 줄었어요` : ''}</span>`;

    // 철인3종 배너: 구간 길이 = 수영·라이딩·러닝 시간 비율, 표시 위치 = 세션 완료율
    const tri = ['swim', 'bike', 'run'];
    const triTot = sum(tri, s => sportMin[s]) || 1;
    const rate = doneCount / plannedCount;
    $('triBanner').innerHTML = tri.map(s => `<div class="tri-seg ${s}" style="flex:${sportMin[s] / triTot}"><span>${label(s)} ${U.dur(sportMin[s])}</span></div>`).join('') +
      `<div class="tri-runner" style="left:${reduceMotion ? rate * 100 : 0}%" data-rate="${rate}" aria-label="세션 완료율 ${Math.round(rate * 100)}%">${icon('run', '')}</div>`;
    $('triBanner').insertAdjacentHTML('afterend', `<p class="tri-cap">구간 길이 = 종목별 시간 비율 · 캐릭터 위치 = 세션 완료율 ${Math.round(rate * 100)}%</p>`);

    const prevRate = prev ? prev.sessions / prev.plannedSessions : null;
    const tiles = [
      { l: '총 훈련 시간', v: durHtml(totalMin), d: prev ? signDur(totalMin - sum(SPORTS, s => prev[s + 'Min'])) : null, raw: prev ? totalMin - sum(SPORTS, s => prev[s + 'Min']) : 0 },
      { l: '세션 완료율', v: `<span data-count="${Math.round(rate * 100)}">${Math.round(rate * 100)}</span><small>%</small>`, d: prevRate != null ? `${Math.round((rate - prevRate) * 100) >= 0 ? '+' : '−'}${Math.abs(Math.round((rate - prevRate) * 100))}%p` : null, raw: prevRate != null ? rate - prevRate : 0, sub: `${doneCount}/${plannedCount} · 안 한 후보 제외` },
      { l: '평균 수면', v: durHtml(sleepAvg && Math.round(sleepAvg)), d: prev && sleepAvg ? signDur(sleepAvg - prev.sleepAvgMin) : null, raw: prev && sleepAvg ? sleepAvg - prev.sleepAvgMin : 0, sub: `${sleepKnown.length}일 기준` },
      { l: '식단 좋음 비율', v: goodRatio == null ? '–' : `<span data-count="${Math.round(goodRatio * 100)}">${Math.round(goodRatio * 100)}</span><small>%</small>`, d: null, sub: `끼니 ${rated.length}개 · 보급 제외`, none: '지난주 식단 자료 없음' }
    ];
    $('tiles').innerHTML = tiles.map(t => `<div class="tile"><span class="tile-label">${t.l}${t.sub ? ` · ${t.sub}` : ''}</span><span class="tile-val">${t.v}</span>` +
      (t.d ? `<span class="tile-delta">지난주 대비 <b>${t.raw > 0 ? '↑' : t.raw < 0 ? '↓' : '→'} ${t.d}</b></span>` : `<span class="tile-delta none">${t.none || '지난주 자료 없음'}</span>`) + '</div>').join('');
  })();

  /* ---------- ① 데이터 완전성 (OPERATIONS 주말 점검 5) ---------- */
  (function completeness() {
    const meter = r => { const c = 2 * Math.PI * 9; return `<svg class="meter" viewBox="0 0 22 22"><circle cx="11" cy="11" r="9" fill="none" stroke="var(--bg-deep)" stroke-width="4"/><circle cx="11" cy="11" r="9" fill="none" stroke="${r >= 1 ? 'var(--mint)' : 'var(--meal)'}" stroke-width="4" stroke-dasharray="${c * r} ${c}" transform="rotate(-90 11 11)"/></svg>`; };
    const classRoutine = days.filter(d => S.routine.some(r => r.weekday === d.day && r.name.includes('강습'))).length;
    const classes = workouts.filter(w => w.name.includes('강습'));
    const devSrc = attended.filter(w => w.sourceId);
    const weights = S.weight.filter(w => w.date >= S.week.start && w.date <= S.week.end);
    const commute = S.commute.filter(c => c.date >= S.week.start && c.date <= S.week.end);
    // 편도(퇴근 후 운동 이동으로 이어지는 날)는 집 도착을 기대하지 않는다
    const commuteMissing = commute.filter(c => [c.leaveHome, c.arriveOffice, c.leaveOffice, c.trip === '왕복' ? c.arriveHome : ''].some(v => v == null)).length;
    // 변경된 원래 계획과 선택하지 않은 후보는 운동 행이 없어도 정상이므로 제외
    const needRow = plan.filter(p => p.status !== 'changed' && p.status !== 'skipped');
    const linked = needRow.filter(p => p.w).length, noRow = needRow.filter(p => !p.w);
    const items = [
      { t: '계획–운동 연결', v: `${linked}/${needRow.length}`, r: linked / needRow.length, s: noRow.length ? noRow.map(p => `${dow(p.date)} ${p.title}`).join(', ') + ' 운동 행 없음' : '모두 연결', tip: '운동 행이 있어야 하는 계획 세션 중 연결된 수\n(변경된 원래 계획·선택 안 한 후보 제외)' },
      { t: '운동 세부 데이터 보완', v: `${devSrc.length}/${attended.length}`, r: devSrc.length / attended.length, s: `Garmin·Strava 원본 ID 연결 · 나머지 수동`, tip: attended.map(w => `${dow(w.date)} ${w.name}: ${w.source}${w.sourceId ? ' ' + w.sourceId : ''}`).join('\n') },
      { t: '수면 자료', v: `${sleepKnown.length}/7일`, r: sleepKnown.length / 7, s: sleepRows.filter(s => s.actualMin == null).map(s => `${dow(s.wakeDate)}: 기상 시각만`).join(', ') || '모든 날 기록', tip: '실제 수면 분이 있는 기상일 수' },
      { t: '체중 측정', v: `${weights.length}회`, r: Math.min(1, weights.length / 7), s: weights.length ? `평균 ${(sum(weights, w => w.kg) / weights.length).toFixed(1)}kg` : '측정 없음', tip: weights.map(w => `${dow(w.date)} ${w.time} ${w.kg}kg`).join('\n') },
      { t: '식단 기록', v: `${mealsNoFuel.length}끼 · 보급 ${meals.length - mealsNoFuel.length}`, r: meals.filter(m => m.photo).length / meals.length, s: `사진 ${meals.filter(m => m.photo).length}/${meals.length} · 시각 미기재 ${meals.filter(m => !m.time).length}`, tip: '식단 행 수, 사진 링크·시각이 있는 비율' },
      { t: '수영 강습', v: `참석 ${classes.filter(w => w.attendance === '참석').length}/${classRoutine}`, r: 1, s: `불참 ${classes.filter(w => w.attendance === '불참').length} · 예정 ${classes.filter(w => w.attendance === '예정').length}`, tip: '주간 루틴의 강습 요일 대비 참석 기록' },
      { t: '출퇴근', v: `${commute.length}일 기록`, r: commute.length ? (commute.length - commuteMissing) / commute.length : 0, s: `시각 미확인 포함 ${commuteMissing}일 · 거리 기록값 합 ${sum(commute, c => c.km)}km`, tip: '개인 출퇴근 항목만 사용(업무 내용 제외)\n화·목 퇴근 구간은 운동 이동(전기자전거)으로 집계' }
    ];
    $('dq').innerHTML = items.map(i => `<li tabindex="0" data-tip="${esc(i.tip)}">${meter(i.r)}<span><b>${i.t} · ${i.v}</b><small>${esc(i.s)}</small></span></li>`).join('');
  })();

  /* ---------- ② 계획 vs 실제 ---------- */
  (function matrix() {
    const card = (p) => {
      const w = p.w, st = STATUS[p.status], act = w && w.attendance === '참석' ? minOf(w) : null;
      const maxM = Math.max(p.plannedMin, act || 0);
      const kindT = U.planKindLabel[p.kind] || '';
      const tip = `${label(p.sport)} · ${p.title}${p.place ? ` @ ${p.place}` : ''}\n${kindT} 계획 ${p.time || ''} ${U.dur(p.plannedMin)} / 실제 ${act != null ? U.dur(act) : '–'}\n상태: ${st.t}` +
        (p.note ? `\n변경: ${p.note}` : '') + (w && w.memo ? `\n메모: ${w.memo}` : '') +
        (p.status === 'unknown' ? '\n운동 기록 행 없음 — 미실행으로 추정하지 않음' : '') +
        (p.status === 'skipped' ? '\n선택하지 않은 후보 — 미실행으로 세지 않음' : '') +
        (p.status === 'unconfirmed' ? '\n했다고 했지만 기기 기록 확인 전' : '');
      const stIcon = p.status === 'skipped' ? '' : `<svg class="sess-st" aria-label="${st.t}"><use href="#i-${st.ic}"/></svg>`;
      const tags = (p.kind === 'candidate' ? '<span class="tag tag-cand">후보</span>' : '') +
        (p.status === 'changed' ? '<span class="tag">변경</span>' : '') + (p.status === 'unconfirmed' ? '<span class="tag tag-wait">확인 전</span>' : '');
      return `<div class="sess st-${p.status}" data-sport="${p.sport}" style="${sportVars(p.sport)}" tabindex="0" data-tip="${esc(tip)}">` +
        (p.key ? `<span class="key" title="핵심 세션">${icon('star', '')}</span>` : '') +
        `<div class="sess-top">${icon(p.sport)}${stIcon}</div>` +
        (tags ? `<span class="tags">${tags}</span>` : '') +
        `<span class="sess-t">${esc(p.title)}</span>` +
        (p.status === 'changed' && p.note ? `<span class="sess-note">→ ${esc(p.note)}</span>` : '') +
        `<span class="sess-place">${p.time || ''}${p.place ? ` · ${esc(p.place)}` : ''}</span>` +
        `<span class="sess-m tnum">${act != null ? U.dur(act) : st.t} <small>/ ${U.dur(p.plannedMin)}</small></span>` +
        `<span class="sess-bars"><i class="p" style="width:${p.plannedMin / maxM * 100}%"></i>${act != null ? `<i class="a" style="width:${act / maxM * 100}%"></i>` : ''}</span></div>`;
    };
    // 이동(전기자전거 등)은 세션 사이 얇은 회색 띠 (DESIGN 3.3 하단)
    const moveStrip = m => {
      const t = m.depart && m.arrive ? toMinOfDay(m.arrive) - toMinOfDay(m.depart) : null;
      return `<div class="move" tabindex="0" data-tip="${esc(`${m.mode} · ${m.from} → ${m.to}\n${m.depart || '?'}–${m.arrive || '?'} · ${m.km}km(${m.trip})`)}"><span>${esc(m.mode)} ${m.km}km${t != null ? ` · ${U.dur(t)}` : ''}</span></div>`;
    };
    $('matrix').innerHTML = days.map(d => {
      const ps = plan.filter(p => p.date === d.date).map(p => ({ k: p.time || '', h: card(p) }));
      const ex = extras.filter(w => w.date === d.date).map(w => ({ k: U.hhmm(w.start), h: card({ date: d.date, sport: w.sport, title: w.name + '(계획 외)', plannedMin: minOf(w), key: false, w, status: 'cand', kind: 'extra' }) }));
      const mv = S.moves.filter(m => m.date === d.date).map(m => ({ k: m.depart || '', h: moveStrip(m) }));
      const list = ps.concat(ex, mv).sort((a, b) => a.k.localeCompare(b.k));
      return `<div class="mday"><div class="mday-h"><b>${d.day}</b>${md(d.date)}</div><div class="mday-list">${list.length ? list.map(x => x.h).join('') : `<div class="sess st-rest">${icon('rest')}<span class="sess-t">계획 없음</span></div>`}</div></div>`;
    }).join('');
    $('statusLegend').innerHTML = ['done', 'cand', 'changed', 'missed', 'unknown', 'unconfirmed', 'skipped'].map(k => `<li><span class="sw st-${k}"></span>${STATUS[k].t}</li>`).join('') +
      `<li><span class="legend-star">${icon('star', '')}</span>핵심 세션</li><li><span class="sw move-sw"></span>이동</li>`;
    const keys = plan.filter(p => p.key);
    $('keyHint').textContent = `기본·변경·후보 · ★ 핵심 ${keys.length}개`;

    // 상태별 도넛: 계획 수에 들어가는 세션만, 집계 제외 항목은 아래에 따로
    const order = ['done', 'cand', 'changed', 'missed', 'unknown'];
    const counts = order.map(k => ({ k, n: counted.filter(p => p.status === k).length }));
    const r = 48, C = 2 * Math.PI * r; let off = 0;
    const segs = counts.filter(c => c.n).map(c => { const len = c.n / counted.length * C; const s = `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${STATUS[c.k].color}" stroke-width="18" stroke-dasharray="${len - 2} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 60 60)"><title>${STATUS[c.k].t} ${c.n}</title></circle>`; off += len; return s; }).join('');
    const outside = ['unconfirmed', 'skipped'].map(k => ({ k, n: plan.filter(p => p.status === k && !counted.includes(p)).length })).filter(c => c.n);
    $('donut').innerHTML = `<svg viewBox="0 0 120 120" role="img" aria-label="상태별 개수"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--bg)" stroke-width="18"/>${segs}<text x="60" y="58" text-anchor="middle" font-size="20" font-weight="700" fill="var(--ink)">${doneCount}/${plannedCount}</text><text x="60" y="75" text-anchor="middle" font-size="10" fill="var(--muted)">수행</text></svg>` +
      `<ul class="donut-legend">${counts.map(c => `<li><span class="dot" style="background:${STATUS[c.k].color}"></span>${STATUS[c.k].t}<b>${c.n}</b></li>`).join('')}` +
      (outside.length ? `<li class="out">집계 제외</li>` + outside.map(c => `<li class="out"><span class="dot dashed" style="border-color:${STATUS[c.k].color}"></span>${STATUS[c.k].t}<b>${c.n}</b></li>`).join('') : '') + '</ul>';
    $('keyList').innerHTML = `<h4>${icon('star', '')}핵심 세션 수행 여부</h4>` + keys.map(p => {
      const ok = isDone(p), q = p.status === 'unknown' || p.status === 'unconfirmed', cls = ok ? 'ok' : q ? 'no' : 'x';
      return `<div class="key-row"><span class="d">${dow(p.date)}</span><span class="st ${cls}">${icon(ok ? 'check' : q ? 'q' : 'cross', '')}</span>${esc(p.title)} <small style="color:var(--muted)">${STATUS[p.status].t}</small></div>`;
    }).join('');
  })();

  /* ---------- ③ 종목별 볼륨 ---------- */
  (function volume() {
    const radii = [64, 50, 36, 22];
    const rings = SPORTS.map((s, i) => {
      const r = radii[i], C = 2 * Math.PI * r, p = planMin[s] ? sportMin[s] / planMin[s] : 0;
      return `<circle cx="75" cy="75" r="${r}" fill="none" stroke="var(--${s}-soft)" stroke-width="11"/>` +
        `<circle class="ring-arc" cx="75" cy="75" r="${r}" fill="none" stroke="var(--${s})" stroke-width="11" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-off="${C * (1 - Math.min(p, 1))}" transform="rotate(-90 75 75)"/>`;
    }).join('');
    $('rings').innerHTML = `<svg viewBox="0 0 150 150" role="img" aria-label="종목별 계획 대비 실제 시간">${rings}</svg><ul class="ring-legend">` +
      SPORTS.map(s => { const p = planMin[s] ? sportMin[s] / planMin[s] : 0; return `<li data-sport="${s}" style="color:var(--${s})">${icon(s, '')}<span style="color:var(--ink)">${label(s)}<small>${U.dur(sportMin[s])} / 계획 ${U.dur(planMin[s])}</small></span><b style="color:var(--ink)">${Math.round(p * 100)}%</b></li>`; }).join('') + '</ul>';

    // 8주 누적 막대: 과거는 history, 이번 주는 workouts 집계
    const weeks = S.history.filter(h => h.weekStart < S.week.start).slice(-7).map(h => ({ ws: h.weekStart, m: Object.fromEntries(SPORTS.map(s => [s, h[s + 'Min']])) }));
    weeks.push({ ws: S.week.start, m: sportMin, cur: true });
    const W = 380, H = 200, L = 30, B = 22, T = 16, top = Math.max(totalPlan, ...weeks.map(w => sum(SPORTS, s => w.m[s])));
    const yMax = Math.ceil(top / 240) * 240, y = v => H - B - v / yMax * (H - B - T);
    const slot = (W - L) / weeks.length, bw = slot * .58;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="최근 8주 종목별 훈련 시간"><g class="axis">`;
    for (let v = 0; v <= yMax; v += 240) svg += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v / 60}h</text>`;
    svg += '</g>';
    weeks.forEach((w, i) => {
      const x = L + i * slot + (slot - bw) / 2; let acc = 0;
      const tot = sum(SPORTS, s => w.m[s]);
      svg += `<g opacity="${w.cur ? 1 : .42}" tabindex="0" data-tip="${esc(`${md(w.ws)} 주 · 합계 ${U.dur(tot)}\n` + SPORTS.map(s => `${label(s)} ${U.dur(w.m[s])}`).join(' · '))}">`;
      SPORTS.forEach(s => { const h = w.m[s] / yMax * (H - B - T); if (h > 0) svg += `<rect class="bar-grow" data-sport="${s}" x="${x}" y="${y(acc + w.m[s])}" width="${bw}" height="${h}" fill="var(--${s})" style="transition-delay:${i * 50}ms"/>`; acc += w.m[s]; });
      svg += `</g><text class="lbl ${w.cur ? 'strong' : ''}" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${w.cur ? '이번 주' : md(w.ws)}</text>`;
      if (w.cur) {
        svg += `<text class="lbl strong" x="${x + bw / 2}" y="${y(tot) - 5}" text-anchor="middle">${U.dur(tot)}</text>`;
        svg += `<line x1="${x - 10}" x2="${x + bw + 10}" y1="${y(totalPlan)}" y2="${y(totalPlan)}" stroke="var(--ink)" stroke-width="2" stroke-dasharray="4 3"/><text class="lbl" x="${x - 14}" y="${y(totalPlan) + 3}" text-anchor="end">계획 ${U.dur(totalPlan)}</text>`;
      }
    });
    $('trend').innerHTML = svg + '</svg>' + `<div class="legend-inline">${SPORTS.map(s => `<span><i style="background:var(--${s})"></i>${label(s)}</span>`).join('')}<span><i class="dash"></i>이번 주 계획 총량(과거 주 계획값 없음)</span></div>`;
    const a4 = sum(last4, h => sum(SPORTS, s => h[s + 'Min'])) / (last4.length || 1);
    $('trendSum').innerHTML = `이번 주 ${U.dur(totalMin)} — 지난 4주 평균(${U.dur(Math.round(a4))}) 대비 <b>${signDur(totalMin - a4)}</b>, 계획의 ${Math.round(totalMin / totalPlan * 100)}%.`;

    // 종목 카드
    const repPace = s => {
      const ws = attended.filter(w => w.sport === s);
      // 오리발 착용 세션은 대표 페이스에서 제외
      if (s === 'swim') { const r = ws.filter(w => w.pacePer100m && w.distanceKm && !w.fins); return r.length ? { k: `평균 페이스${ws.some(w => w.fins) ? '(오리발 제외)' : ''}`, v: paceStr(sum(r, w => paceSec(w.pacePer100m) * w.distanceKm) / sum(r, w => w.distanceKm)), u: '/100m' } : null; }
      if (s === 'run') { const r = ws.filter(w => w.pacePerKm && w.distanceKm); return r.length ? { k: '평균 페이스', v: paceStr(sum(r, w => paceSec(w.pacePerKm) * w.distanceKm) / sum(r, w => w.distanceKm)), u: '/km' } : null; }
      if (s === 'bike') { const r = ws.filter(w => w.avgSpeedKmh); return r.length ? { k: '평균 속도', v: (sum(r, w => w.avgSpeedKmh * minOf(w)) / sum(r, minOf)).toFixed(1), u: 'km/h' } : null; }
      const types = {}; ws.forEach(w => { const t = w.subType || w.name; types[t] = (types[t] || 0) + 1; });
      return { k: '구성', v: Object.entries(types).map(([t, n]) => `${t} ${n}`).join(' · ') || '–', u: '', small: true };
    };
    $('sportCards').innerHTML = SPORTS.map(s => {
      const p = repPace(s), am = avg4(s + 'Min'), ak = s !== 'other' ? avg4(s + 'Km') : null;
      const km = sportKm[s];
      const dist = s === 'other' ? '–' : s === 'swim' ? `${Math.round(km * 1000).toLocaleString('ko-KR')}<small>m</small>` : `${km.toFixed(1)}<small>km</small>`;
      const foot = am != null ? `4주 평균 대비 시간 <b>${signDur(sportMin[s] - am)}</b>${ak != null ? ` · 거리 <b>${(km - ak >= 0 ? '+' : '−') + Math.abs(km - ak).toFixed(1)}km</b>` : ''}` : '4주 평균 자료 없음';
      return `<div class="card sport-card" data-sport="${s}" style="${sportVars(s)}"><div class="sc-head">${icon(s, '')}<h4>${label(s)}</h4><span class="cnt">${sportCnt[s]}회</span></div>` +
        `<div class="sc-body"><div><span class="k">시간</span><span class="big">${durHtml(sportMin[s])}</span></div><div><span class="k">거리</span><span class="big">${dist}</span></div>` +
        `<div><span class="k">${p ? p.k : '대표 값'}</span><span class="big ${p && p.small ? 'small-v' : ''}">${p ? `${esc(p.v)}<small>${p.u}</small>` : '–'}</span></div><div><span class="k">계획(한 후보 포함)</span><span class="big">${durHtml(planMin[s])}</span></div>` +
        `<p class="sc-foot">${foot}</p></div></div>`;
    }).join('');
  })();

  /* ---------- ③ 주간 운동·이동 표 ---------- */
  (function moveTable() {
    const moves = S.moves.filter(m => m.date >= S.week.start && m.date <= S.week.end);
    const mvMin = m => (m.depart && m.arrive ? toMinOfDay(m.arrive) - toMinOfDay(m.depart) : null);
    const modes = [...new Set(moves.map(m => m.mode))];
    const kmFmt = (s, km) => (s === 'other' || !km ? '–' : s === 'swim' ? `${Math.round(km * 1000).toLocaleString('ko-KR')}m` : `${km.toFixed(1)}km`);
    const unconf = workouts.filter(w => w.attendance === '미확인');
    let h = '<table><thead><tr><th>종목</th><th>횟수</th><th>시간</th><th>거리</th></tr></thead><tbody>' +
      SPORTS.map(s => {
        const u = unconf.filter(w => w.sport === s).length;
        return `<tr data-sport="${s}"><td><span class="mv-ic" style="${sportVars(s)}">${icon(s, '')}</span>${label(s)}</td><td>${sportCnt[s]}회${u ? ` <small class="wait">+확인 전 ${u}</small>` : ''}</td><td>${U.dur(sportMin[s])}</td><td>${kmFmt(s, sportKm[s])}</td></tr>`;
      }).join('') +
      `<tr class="sum"><td>훈련 합계</td><td>${doneCount}회</td><td>${U.dur(totalMin)}</td><td></td></tr></tbody>` +
      `<tbody class="mv"><tr class="sub-h"><td colspan="4">운동 이동</td></tr>` +
      modes.map(md2 => {
        const ms = moves.filter(m => m.mode === md2), mins = ms.map(mvMin), known = mins.filter(v => v != null);
        return `<tr><td><span class="mv-ic mv-ic-move">${md2 === '전기자전거' ? icon('bike', '') : '🚗'}</span>${esc(md2)}</td><td>${ms.length}회</td><td>${known.length ? U.dur(sum(known)) : '–'}${known.length < ms.length ? ' <small>일부 미확인</small>' : ''}</td><td>${sum(ms, m => m.km).toFixed(1)}km</td></tr>`;
      }).join('') + '</tbody></table>';
    const eb = moves.filter(m => m.mode === '전기자전거');
    const ebDays = [...new Set(eb.map(m => m.date))];
    h += `<p class="chart-sum">전기자전거 운동 이동 <b>${sum(eb, m => m.km).toFixed(1)}km · ${U.dur(sum(eb.map(mvMin).filter(v => v != null)))}</b>` +
      (ebDays.length ? ` (${ebDays.map(d => dow(d)).join('·')}, 하루 평균 ${U.dur(Math.round(sum(eb.map(mvMin).filter(v => v != null)) / ebDays.length))})` : '') +
      '. 이동 시간은 훈련 시간 합계에 넣지 않았어요.</p>';
    $('moveTable').innerHTML = h;
  })();

  /* ---------- ④ 강도와 부하 ---------- */
  (function intensity() {
    const ZC = ['#CDEFE3', '#7ED6BC', '#F6C66B', '#EE6C4D', '#B3261E'];
    const withZ = attended.filter(w => Array.isArray(w.zones));
    const z = [0, 1, 2, 3, 4].map(i => sum(withZ, w => w.zones[i]));
    const zt = sum(z) || 1;
    $('zones').innerHTML = `<div class="zone-row"><div class="zl"><span>이번 주</span><span>${U.dur(zt)} · ${withZ.length}세션</span></div><div class="zone-bar">` +
      z.map((m, i) => m ? `<div class="zone-seg" style="flex-grow:${m};background:${ZC[i]};${i >= 3 ? 'color:#fff' : ''}" tabindex="0" data-tip="Z${i + 1} · ${U.dur(m)} (${Math.round(m / zt * 100)}%)">${m / zt > .07 ? `Z${i + 1} ${Math.round(m / zt * 100)}%` : ''}</div>` : '').join('') + '</div></div>' +
      `<div class="zone-row"><div class="zl"><span>지난 4주</span><span>비교 불가</span></div><div class="zone-bar empty">존별 기록 없음 — 기록 쪽 확인 필요</div></div>` +
      `<div class="zone-legend">${ZC.map((c, i) => `<span><i style="background:${c}"></i>Z${i + 1}</span>`).join('')}</div>`;
    const easy = (z[0] + z[1]) / zt;
    const excluded = attended.filter(w => !Array.isArray(w.zones));
    $('zoneSum').innerHTML = `Z1–Z2가 <b>${Math.round(easy * 100)}%</b>, Z3 이상 ${Math.round((1 - easy) * 100)}%.${excluded.length ? ` 존 자료 없는 ${excluded.map(w => w.name).join(', ')}는 제외.` : ''}`;

    // 일별 부하 = 존 가중 시간(Z1×1 … Z5×5) — [임시 지표]
    const load = days.map(d => sum(withZ.filter(w => w.date === d.date), w => w.zones.reduce((a, m, i) => a + m * (i + 1), 0)));
    const ma = load.map((_, i) => { const win = load.slice(Math.max(0, i - 2), i + 1); return sum(win) / win.length; });
    const W = 380, H = 190, L = 30, B = 22, T = 14, yMax = Math.ceil(Math.max(...load) / 100) * 100 || 100;
    const y = v => H - B - v / yMax * (H - B - T), slot = (W - L) / 7, bw = slot * .55;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="일별 부하와 3일 이동평균"><g class="axis">`;
    for (let v = 0; v <= yMax; v += yMax / 4) svg += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 6}" y="${y(v) + 3}" text-anchor="end">${v}</text>`;
    svg += '</g>';
    days.forEach((d, i) => {
      const x = L + i * slot + (slot - bw) / 2;
      svg += `<rect class="bar-grow" x="${x}" y="${y(load[i])}" width="${bw}" height="${H - B - y(load[i])}" rx="4" fill="var(--mint)" tabindex="0" data-tip="${d.day} · 부하 ${load[i]}\n3일 평균 ${Math.round(ma[i])}" style="transition-delay:${i * 50}ms"/>`;
      svg += `<text class="lbl" x="${x + bw / 2}" y="${H - 6}" text-anchor="middle">${d.day}</text>`;
      if (load[i]) svg += `<text class="lbl" x="${x + bw / 2}" y="${y(load[i]) - 4}" text-anchor="middle">${load[i]}</text>`;
    });
    svg += `<polyline points="${ma.map((v, i) => `${L + i * slot + slot / 2},${y(v)}`).join(' ')}" fill="none" stroke="var(--sidebar)" stroke-width="2.2" stroke-linejoin="round"/>`;
    $('load').innerHTML = svg + '</svg>' + `<div class="legend-inline"><span><i style="background:var(--mint)"></i>존 가중 시간(Z1×1…Z5×5)</span><span><i class="line"></i>3일 이동평균(이전 주 일별 자료 없음)</span></div>`;
    const mx = load.indexOf(Math.max(...load));
    $('loadSum').innerHTML = `가장 높은 날은 <b>${days[mx].day}요일(${load[mx]})</b>, 부하 0인 날 ${load.filter(v => !v).length}일. 부하 지표 종류(TSS 등)는 미정.`;
  })();

  /* ---------- ⑤ 회복 ---------- */
  // 요일별 첫 오전 루틴(기상 시각과 비교용)
  const morningRoutine = wd => S.routine.filter(r => r.weekday === wd && toMinOfDay(r.time) < 720).sort((a, b) => a.time.localeCompare(b.time))[0];
  const routineTime = Object.fromEntries(days.map(d => [d.day, morningRoutine(d.day)]).filter(x => x[1]).map(([k, r]) => [k, r]));
  (function recovery() {
    const yMaxMin = Math.ceil(Math.max(...sleepKnown.map(s => s.actualMin), 480) / 60) * 60;
    const minDay = sleepKnown.reduce((a, b) => (b.actualMin < a.actualMin ? b : a), sleepKnown[0]);
    const cols = days.map(d => {
      const s = sleepRows.find(r => r.wakeDate === d.date);
      if (!s) return `<div class="sl-col"><div class="sl-bar na" style="height:30%">${icon('q', '')}</div></div>`;
      if (s.actualMin == null) return `<div class="sl-col" data-day="${d.date}"><div class="sl-bar na" style="height:30%" tabindex="0" data-tip="${d.day} 기상 ${U.hhmm(s.wake)} · 실제 수면 미기록(${s.source})">${icon('q', '')}</div></div>`;
      return `<div class="sl-col" data-day="${d.date}"><div class="sl-bar ${s === minDay ? 'min' : ''}" style="height:${s.actualMin / yMaxMin * 100}%" tabindex="0" data-tip="${d.day} 기상일 · ${U.hhmm(s.start)} → ${U.hhmm(s.wake)}\n실제 수면 ${U.dur(s.actualMin)} (${s.source})"><span class="sl-val">${U.dur(s.actualMin)}</span></div></div>`;
    }).join('');
    const wakeRow = days.map(d => {
      const s = sleepRows.find(r => r.wakeDate === d.date), rt = routineTime[d.day];
      const wk = s && s.wake ? U.hhmm(s.wake) : '–';
      const late = s && s.wake && rt && toMinOfDay(s.wake) > toMinOfDay(rt.time);
      return `<div class="sl-cell sl-wake">${wk}${rt ? `<br><small>${esc(rt.name)} ${rt.time}</small>` : ''}${late ? '<span class="late">예정 이후 기상</span>' : ''}</div>`;
    }).join('');
    const sessRow = days.map(d => `<div class="sl-cell sl-sess" data-sess="${d.date}">` + plan.filter(p => p.date === d.date).map(p => `<span class="chip st-${p.status}" data-sport="${p.sport}" style="${sportVars(p.sport)}" tabindex="0" data-tip="${esc(`${p.title} · ${STATUS[p.status].t}`)}">${icon(p.sport, '')}</span>`).join('') + '</div>').join('');
    $('sleep').innerHTML = `<div class="sl-grid"><span class="sl-rowlabel">수면</span><div class="sl-bars">${cols}` +
      (sleepAvg ? `<div class="sl-avg" style="bottom:${sleepAvg / yMaxMin * 100}%"><span>평균 ${U.dur(Math.round(sleepAvg))}</span></div>` : '') + '</div>' +
      `<span></span>${days.map(d => `<div class="sl-cell sl-day"><b>${d.day}</b><small>${md(d.date)}</small></div>`).join('')}` +
      `<span class="sl-rowlabel">기상</span>${wakeRow}<span class="sl-rowlabel">그날 세션</span>${sessRow}</div><svg class="sleep-arc" id="sleepArc" aria-hidden="true"></svg>`;
    const missed = plan.filter(p => p.status === 'missed');
    $('sleepSum').innerHTML = `주 최단 수면은 <b>${dow(minDay.wakeDate)}요일 ${U.dur(minDay.actualMin)}</b>.` +
      (missed.length ? ` 미실행 세션: ${missed.map(p => `${dow(p.date)} ${p.title}`).join(', ')}.` : '') + ' 점선 화살표는 주간 점검의 패턴 연결입니다.' +
      '<p class="placeholder-line fatigue-ph">체감 피로(1~5) · <em>기록 항목 없음 — 추가 여부는 기록 쪽에서 결정</em></p>';

    const wakes = sleepRows.filter(s => s.wake).map(s => toMinOfDay(s.wake));
    const wAvg = sum(wakes) / wakes.length;
    const weights = S.weight.filter(w => w.date >= S.week.start && w.date <= S.week.end);
    const beds = sleepRows.filter(s => s.start);
    const bedRel = s => { const m = toMinOfDay(s.start); return m < 720 ? m + 1440 : m; }; // 자정 넘김 보정
    const latest = beds.reduce((a, b) => (bedRel(b) > bedRel(a) ? b : a), beds[0]);

    // 수면 밴드: 21:00(0%) ~ 다음 날 09:00(100%)
    const B0 = 21 * 60, BW = 12 * 60, pos = rel => Math.max(0, Math.min(100, (rel - B0) / BW * 100));
    const wakeRel = s => toMinOfDay(s.wake) + 1440;
    const avgWakeRel = wakes.length ? sum(sleepRows.filter(s => s.wake), wakeRel) / wakes.length : null;
    $('sleepBand').innerHTML = `<div class="band-axis"><span></span><div>${[21, 0, 3, 6, 9].map((h, i) => `<i style="left:${i * 25}%">${String(h).padStart(2, '0')}:00</i>`).join('')}</div></div>` +
      days.map(d => {
        const s = sleepRows.find(r => r.wakeDate === d.date), rt = routineTime[d.day];
        let seg = '';
        if (s && s.start && s.wake) seg = `<span class="band-seg ${s === latest ? 'late' : ''}" style="left:${pos(bedRel(s))}%;width:${pos(wakeRel(s)) - pos(bedRel(s))}%" tabindex="0" data-tip="${esc(`${d.day} 기상일 · ${U.hhmm(s.start)} → ${U.hhmm(s.wake)}\n간격 ${U.dur(wakeRel(s) - bedRel(s))} · 실제 수면 ${U.dur(s.actualMin)}`)}"><b>${U.hhmm(s.start)}</b><b>${U.hhmm(s.wake)}</b></span>`;
        else if (s && s.wake) seg = `<span class="band-wake" style="left:${pos(wakeRel(s))}%" tabindex="0" data-tip="${d.day} 기상 ${U.hhmm(s.wake)} · 취침·실제 수면 미기록"></span><span class="band-na" style="left:${Math.max(0, pos(wakeRel(s)) - 30)}%">취침 미기록</span>`;
        const rmk = rt ? `<span class="band-rt" style="left:${pos(toMinOfDay(rt.time) + 1440)}%" title="${esc(rt.name)} ${rt.time}"></span>` : '';
        return `<div class="band-row"><span class="band-d"><b>${d.day}</b></span><div class="band-track"><span class="band-mid"></span>${rmk}${seg}</div></div>`;
      }).join('') +
      (avgWakeRel ? `<div class="band-avg"><span></span><div><i style="left:${pos(avgWakeRel)}%"></i></div></div>` : '') +
      `<div class="legend-inline"><span><i style="background:var(--sleep)"></i>취침~기상</span><span><i class="band-rt-key"></i>오전 첫 루틴 시각</span><span><i class="line" style="border-top-style:dashed"></i>평균 기상</span></div>`;
    $('recoveryStats').innerHTML = [
      { k: '평균 실제 수면', v: durHtml(Math.round(sleepAvg)), s: `자료 있는 날 ${sleepKnown.length}/7 · 지난주 ${prev ? U.dur(prev.sleepAvgMin) : '–'}` },
      { k: '평균 기상 시각', v: `${String(Math.floor(wAvg / 60)).padStart(2, '0')}:${String(Math.round(wAvg % 60)).padStart(2, '0')}`, s: `기상 시각 있는 날 ${wakes.length}/7` },
      { k: '평균 체중', v: weights.length ? `${(sum(weights, w => w.kg) / weights.length).toFixed(1)}<small>kg</small>` : '–', s: `측정 ${weights.length}회 (${weights.map(w => dow(w.date)).join('·')})` },
      { k: '가장 늦은 취침', v: latest ? U.hhmm(latest.start) : '–', s: latest ? `${dow(latest.wakeDate)}요일 기상 · 수면 ${U.dur(latest.actualMin)}` : '' }
    ].map(m => `<div class="mini"><span class="k">${m.k}</span><span class="big">${m.v}</span><span class="s">${m.s}</span></div>`).join('');
  })();

  /* ---------- ⑥ 식사와 보급 ---------- */
  const FACE = { great: ['#BDEBD9', 'star'], good: ['#D6F3E6', 'smile'], okay: ['#FCEFD9', 'flat'], meh: ['#FDE4DC', 'sweat'], bad: ['#E3E9E7', 'sad'] };
  function face(rating, cls = 'face', title = '') {
    const t = title ? `<title>${esc(title)}</title>` : '';
    if (!rating) return `<svg class="${cls}" viewBox="0 0 32 32" opacity=".55">${t}<circle cx="16" cy="16" r="13.5" fill="none" stroke="var(--unknown)" stroke-width="2" stroke-dasharray="3 3"/><text x="16" y="21" text-anchor="middle" font-size="14" font-weight="700" fill="var(--muted)">?</text></svg>`;
    const [bg, kind] = FACE[rating];
    const eyes = kind === 'star' ? '<path d="M11 10.5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2L8 12.8l2-.3z M21 10.5l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z" fill="var(--ink)"/>'
      : kind === 'sad' ? '<path d="M9.5 13.5l3-1M22.5 13.5l-3-1" stroke="var(--ink)" stroke-width="1.6" stroke-linecap="round"/>'
      : '<circle cx="11.5" cy="13" r="1.7" fill="var(--ink)"/><circle cx="20.5" cy="13" r="1.7" fill="var(--ink)"/>';
    const mouth = { star: '<path d="M10 18.5q6 6 12 0" fill="var(--ink)"/>', smile: '<path d="M11 19q5 4 10 0" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round"/>', flat: '<path d="M12 20h8" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round"/>', sweat: '<path d="M11 21q2.5-2 5 0t5 0" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linecap="round"/><path d="M25 6q2 3 0 4.5-2-1.5 0-4.5z" fill="var(--swim)"/>', sad: '<path d="M11 22q5-4 10 0" fill="none" stroke="var(--ink)" stroke-width="1.8" stroke-linecap="round"/>' }[kind];
    return `<svg class="${cls}" viewBox="0 0 32 32">${t}<circle cx="16" cy="16" r="14" fill="${bg}" stroke="rgba(18,48,42,.15)"/>${eyes}${mouth}</svg>`;
  }
  (function mealsFuel() {
    const slots = [['아침', m => m.meal === '아침'], ['점심', m => m.meal === '점심'], ['저녁', m => m.meal === '저녁'], ['간식·보급', m => m.meal === '간식' || m.meal === '보급']];
    let sel = null;
    function draw() {
      let h = '<span></span>' + days.map(d => `<button type="button" class="mb-h" aria-pressed="${sel === d.date}" data-d="${d.date}"><b>${d.day}</b>${md(d.date)}</button>`).join('');
      slots.forEach(([name, f]) => {
        h += `<span class="mb-l">${name}</span>` + days.map(d => {
          const ms = meals.filter(m => m.date === d.date && f(m));
          return `<div class="mb-c ${sel === d.date ? 'mb-col-sel' : ''}">${ms.length ? ms.map(m => face(m.rating, 'face' + (ms.length > 1 ? ' multi' : ''), `${m.meal} ${m.food} · ${U.ratingLabel[m.rating] || '미평가'}`)).join('') : (name === '간식·보급' ? '' : face(null, 'face', '기록 없음'))}</div>`;
        }).join('');
      });
      $('mealBand').innerHTML = h;
      const list = meals.filter(m => m.date === sel);
      $('mealDetail').innerHTML = sel ? `<ul class="md-list">${list.map(m => `<li>${face(m.rating)}<span class="t">${m.time || '시각 없음'}</span><span>${esc(m.meal)}${m.preset ? ` <span class="tag tag-cand">${esc(m.preset)}</span>` : ''} · ${esc(m.food)} <small>${U.ratingLabel[m.rating] || '미평가'}${m.with ? ` · ${esc(m.with)}` : ''}</small></span></li>`).join('') || '<li>기록 없음</li>'}</ul>` : '';
    }
    $('mealBand').addEventListener('click', e => { const b = e.target.closest('.mb-h'); if (b) { sel = sel === b.dataset.d ? null : b.dataset.d; draw(); } });
    draw();
    $('faceLegend').innerHTML = Object.keys(FACE).map(k => `<li>${face(k)}${U.ratingLabel[k]}</li>`).join('') + `<li>${face(null)}미기록</li><li style="width:100%">정식 식단 캐릭터는 식단 샘플에서 제작 중 · 평가 단계는 기록 값을 그대로 표시</li>`;

    // '아침 기본' 지킨 날: preset 필드 기준, 아침 기록이 없으면 '기록 없음'(지키지 않음과 구분)
    const presetName = (meals.find(m => m.preset) || {}).preset;
    if (presetName) {
      const st = days.map(d => {
        const b = meals.filter(m => m.date === d.date && m.meal === '아침');
        return { d, b, kind: b.some(m => m.preset === presetName) ? 'ok' : b.length ? 'other' : 'none' };
      });
      const ok = st.filter(x => x.kind === 'ok').length;
      const ex = meals.find(m => m.preset === presetName);
      $('presetBreakfast').innerHTML = `<p class="preset-num"><b>${ok}</b><small>/7일</small> <span>${esc(presetName)} · ${esc(ex.food)}</span></p><div class="preset-days">` +
        st.map(x => `<span class="pd ${x.kind}" tabindex="0" data-tip="${esc(`${x.d.day}요일 아침: ${x.b.map(m => m.food).join(', ') || '기록 없음'}`)}"><b>${x.d.day}</b>${x.kind === 'ok' ? icon('check', '') : x.kind === 'other' ? '<i>다름</i>' : '<i>?</i>'}</span>`).join('') +
        `</div><p class="hint">다른 아침 ${st.filter(x => x.kind === 'other').length}일 · 아침 기록 없음 ${st.filter(x => x.kind === 'none').length}일</p>`;
    } else $('presetBreakfast').innerHTML = '<p class="hint">반복 식단(preset) 기록 없음</p>';

    // 좋았던/아쉬웠던 끼니: 평가가 가장 높은/낮은 끼니 중 가장 최근
    const rank = { great: 5, good: 4, okay: 3, meh: 2, bad: 1 };
    const rr = rated.slice().sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const hi = rr.filter(m => rank[m.rating] === Math.max(...rr.map(x => rank[x.rating]))).pop();
    const lo = rr.filter(m => rank[m.rating] === Math.min(...rr.map(x => rank[x.rating]))).pop();
    $('mealHighlight').innerHTML = [[hi, '좋았던 끼니', ''], [lo, '아쉬웠던 끼니', 'low']].map(([m, k, c]) => m ? `<div class="hl ${c}">${face(m.rating)}<div><span class="k">${k}</span><p>${esc(m.food)}</p><small>${dow(m.date)} ${m.meal} · ${m.time || '시각 없음'} · ${U.ratingLabel[m.rating]}</small></div></div>` : '').join('');

    // 세션-보급 짝
    const fuels = meals.filter(m => m.meal === '보급' && m.workoutId);
    const byW = {}; fuels.forEach(f => (byW[f.workoutId] = byW[f.workoutId] || []).push(f));
    const MAX = 90;
    const rows = Object.entries(byW).map(([id, fs]) => {
      const w = wById[id]; if (!w) return '';
      const g = sum(fs, f => f.carbsG), rate = g / (minOf(w) / 60);
      const guts = [...new Set(fs.map(f => f.gut).filter(Boolean))];
      return `<div class="fuel-row" data-sport="${w.sport}"><div class="fr-sess" style="${sportVars(w.sport)}"><span class="ic-b">${icon(w.sport, '')}</span><div><b>${dow(w.date)} ${esc(w.name)}</b><small>${U.dur(minOf(w))} · 보급 ${fs.length}회 · 탄수화물 ${g}g</small><div class="fr-items">${fs.map(f => `<span>${f.time} ${esc(f.food)}</span>`).join('')}</div></div></div>` +
        `<div><div class="gauge-top"><span>시간당 탄수화물</span><b>${Math.round(rate)}<small> g/h</small></b></div><div class="gauge" role="img" aria-label="시간당 ${Math.round(rate)}g"><i style="width:${Math.min(rate / MAX, 1) * 100}%"></i></div>` +
        `<div class="gauge-ticks"><span style="left:0">0</span><span style="left:33.3%">30</span><span style="left:66.6%">60</span><span style="left:100%">${MAX}</span></div>` +
        `<p class="gut ${guts.some(g2 => g2 !== '편안') ? 'warnish' : ''}">속 상태: ${guts.map(esc).join(', ') || '기록 없음'}</p></div></div>`;
    }).join('');
    const noFuel = attended.filter(w => minOf(w) >= 60 && !byW[w.id]);
    $('fuel').innerHTML = rows + (noFuel.length ? `<p class="fuel-none">보급 기록이 없는 60분 이상 세션: ${noFuel.map(w => `${dow(w.date)} ${esc(w.name)}(${U.dur(minOf(w))})`).join(', ')}</p>` : '');
  })();

  /* ---------- ⑦ 관찰 → 해석 ---------- */
  (function observeInterpret() {
    // 관찰: 기록에서 뽑은 사실. tags는 패턴 문장과 연결할 때 쓰는 낱말
    const obs = [];
    const bedRel = s => { const m = toMinOfDay(s.start); return m < 720 ? m + 1440 : m; };
    // 수면: 가장 늦은 취침, 가장 긴 수면 (기상일 기준)
    const beds = sleepRows.filter(s => s.start);
    if (beds.length) {
      const late = beds.reduce((a, b) => (bedRel(b) > bedRel(a) ? b : a));
      obs.push({ day: late.wakeDate, kind: 'sleep', c: 'sleep', ic: 'rest', text: `${dow(late.wakeDate)}요일 기상 · 취침 ${U.hhmm(late.start)}(주 가장 늦음), 실제 수면 ${U.dur(late.actualMin)}`, src: `수면 · ${late.source}`, tags: ['취침', '수면'] });
    }
    if (sleepKnown.length) {
      const long = sleepKnown.reduce((a, b) => (b.actualMin > a.actualMin ? b : a));
      obs.push({ day: long.wakeDate, kind: 'sleep-long', c: 'sleep', ic: 'rest', text: `${dow(long.wakeDate)}요일 기상 · 실제 수면 ${U.dur(long.actualMin)} (주 최장)`, src: `수면 · ${U.hhmm(long.start)} → ${U.hhmm(long.wake)}`, tags: ['수면'] });
    }
    // 늦은 식사(22시 이후)
    meals.filter(m => m.time && toMinOfDay(m.time) >= 22 * 60).forEach(m =>
      obs.push({ day: m.date, kind: 'meal', c: 'meal', ic: 'q', text: `${dow(m.date)}요일 ${m.time} ${m.meal} · ${m.food}`, src: `식단 · ${U.ratingLabel[m.rating] || '미평가'}`, tags: ['야식', '늦은'] }));
    // 불참 + 그날 기상 시각과 예정 시각
    workouts.filter(w => w.attendance === '불참').forEach(w => {
      obs.push({ day: w.date, kind: 'missed', c: w.sport, ic: w.sport, text: `${dow(w.date)}요일 ${w.name} 불참`, src: `운동 · 메모 "${w.memo}"`, tags: ['강습', '불참', w.name] });
      const s = sleepRows.find(r => r.wakeDate === w.date), rt = S.routine.find(r => r.weekday === dow(w.date) && r.name === w.name);
      if (s && s.wake && rt) obs.push({ day: w.date, kind: 'wake', c: 'sleep', ic: 'rest', text: `${dow(w.date)}요일 기상 ${U.hhmm(s.wake)} · ${rt.name} 예정 ${rt.time}`, src: '수면 · 주간 루틴', tags: ['강습'] });
    });
    // 핵심 세션 수행(참석) 사실
    plan.filter(p => p.key && isDone(p)).forEach(p => {
      const w = p.w;
      obs.push({ day: p.date, kind: 'key', c: p.sport, ic: p.sport, text: `${dow(p.date)}요일 ${w.name} ${U.dur(minOf(w))} · 참석`, src: `운동 · ${w.source}${w.arrive ? ` · 도착 ${U.hhmm(w.arrive)}` : ''}`, tags: [w.name, w.subType, '참석'].filter(Boolean) });
    });
    // 운동 이동: 날짜·수단별 합계
    const moves = S.moves.filter(m => m.date >= S.week.start && m.date <= S.week.end);
    [...new Set(moves.map(m => m.date + '|' + m.mode))].forEach(k => {
      const [d, mode] = k.split('|'), ms = moves.filter(m => m.date === d && m.mode === mode);
      const t = sum(ms, m => (m.depart && m.arrive ? toMinOfDay(m.arrive) - toMinOfDay(m.depart) : 0));
      obs.push({ day: d, kind: 'move', c: 'rest', ic: 'bike', text: `${dow(d)}요일 ${mode} 이동 ${ms.length}회 · ${sum(ms, m => m.km).toFixed(1)}km · ${U.dur(t)}`, src: `이동 · ${ms.map(m => `${m.from}→${m.to}`).join(', ')}`, tags: [mode, '이동'] });
    });
    // 보급
    const fuels = meals.filter(m => m.meal === '보급' && m.workoutId);
    [...new Set(fuels.map(f => f.workoutId))].forEach(id => {
      const w = wById[id], fs = fuels.filter(f => f.workoutId === id), g = sum(fs, f => f.carbsG);
      obs.push({ day: w.date, kind: 'fuel', c: w.sport, ic: w.sport, text: `${dow(w.date)}요일 ${w.name} ${U.dur(minOf(w))} · 보급 ${g}g → 시간당 약 ${Math.round(g / (minOf(w) / 60))}g`, src: `식단(보급) · 속 상태 "${[...new Set(fs.map(f => f.gut))].join(', ')}"`, tags: ['탄수화물', '보급'] });
    });
    // 기록 없음·확인 전
    plan.filter(p => p.status === 'unknown').forEach(p =>
      obs.push({ day: p.date, kind: 'unknown', c: p.sport, ic: p.sport, text: `${dow(p.date)}요일 ${p.time || ''} ${p.title}(계획 ${U.dur(p.plannedMin)}) · 운동 기록 없음`, src: '계획 · 운동 행 미연결', tags: p.title.split(/\s+/) }));
    plan.filter(p => p.status === 'unconfirmed').forEach(p =>
      obs.push({ day: p.date, kind: 'unconfirmed', c: p.sport, ic: p.sport, text: `${dow(p.date)}요일 ${p.title} · 참석 상태 미확인`, src: `운동 · 메모 "${p.w ? p.w.memo : ''}"`, tags: [p.title, '미확인'] }));
    obs.forEach((o, i) => { o.id = 'ob' + i; });

    // 패턴 문장에 언급된 요일: '목요일', '화·목', '토·일' 형태 모두 인식
    const daysIn = t => [...'월화수목금토일'].filter(c => new RegExp(`${c}요일|${c}·|·${c}(?=[\\s요]|$)`).test(t));
    const pats = S.weeklyReview.patterns.map((t, i) => { const ds = daysIn(t); return { t, i, links: obs.filter(o => ds.includes(dow(o.day)) && o.tags.some(tag => t.includes(tag))) }; });
    const used = new Set(pats.flatMap(p => p.links.map(o => o.id)));
    const obsCard = o => `<div class="obs ${used.has(o.id) ? '' : 'orphan'}" id="${o.id}"${SPORTS.includes(o.c) ? ` data-sport="${o.c}"` : ''} style="${sportVars(o.c)}"><span class="oi-ic">${icon(o.ic, '')}</span>${esc(o.text)}<span class="src">${esc(o.src)}</span></div>`;
    const interp = p => { const [a, b] = p.t.split('→').map(s => s.trim()); return `<div class="interp" id="ip${p.i}" tabindex="0" data-links="${p.links.map(o => o.id).join(' ')}"><span class="k">해석 ${p.i + 1} · 주간 점검</span><p>${esc(a)}${b ? `<span class="arrow">→</span>${esc(b)}` : ''}</p><span class="ev">근거 관찰 ${p.links.length}개</span></div>`; };
    const orphans = obs.filter(o => !used.has(o.id));
    let h = pats.map(p => `<div class="oi-row"><div class="oi-obs">${p.links.map(obsCard).join('') || '<div class="obs orphan">연결된 관찰 없음</div>'}</div>${interp(p)}</div>`).join('');
    if (orphans.length) h += `<div class="oi-row"><div class="oi-obs">${orphans.map(obsCard).join('')}</div><div class="interp empty"><p>아직 연결된 해석 없음 — 다음 점검 때 확인</p></div></div>`;
    $('oi').insertAdjacentHTML('beforeend', h);
    window.__patternLinks = pats; // ⑤ 화살표에서 사용
  })();

  // 연결선 그리기 (⑦ 관찰↔해석, ⑤ 수면→불참)
  function drawLines() {
    const box = $('oi'), svg = $('oiLines'), br = box.getBoundingClientRect();
    let p = '';
    if (br.width && getComputedStyle(svg).display !== 'none') {
      box.querySelectorAll('.interp[data-links]').forEach(ip => {
        const r2 = ip.getBoundingClientRect();
        ip.dataset.links.split(' ').filter(Boolean).forEach(id => {
          const r1 = $(id).getBoundingClientRect();
          const x1 = r1.right - br.left, y1 = r1.top + r1.height / 2 - br.top, x2 = r2.left - br.left - 9, y2 = r2.top + r2.height / 2 - br.top, mx = (x1 + x2) / 2;
          p += `<path data-ip="${ip.id}" data-ob="${id}" d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}"/><circle cx="${x1}" cy="${y1}" r="3.5"/>`;
        });
      });
    }
    svg.innerHTML = p;
    // ⑤: 수면 관찰과 불참 관찰을 함께 근거로 가진 패턴이면 화살표
    const sl = $('sleep'), arc = $('sleepArc'), sr = sl.getBoundingClientRect();
    let a = '';
    if (sr.width) (window.__patternLinks || []).forEach(pt => {
      const s = pt.links.find(o => o.kind === 'sleep'), m = pt.links.find(o => o.kind === 'missed');
      const bar = s && sl.querySelector(`.sl-col[data-day="${s.day}"] .sl-bar`), chip = m && sl.querySelector(`[data-sess="${m.day}"] .chip.st-missed`);
      if (!bar || !chip) return;
      const b = bar.getBoundingClientRect(), c = chip.getBoundingClientRect();
      const x1 = b.left + b.width / 2 - sr.left, y1 = b.top - sr.top - 16, x2 = c.left + c.width / 2 - sr.left, y2 = c.top - sr.top - 2;
      if (Math.abs(x2 - x1) < 4) {
        // 같은 요일: 막대 옆으로 휘는 괄호 화살표 (오른쪽 공간이 없으면 왼쪽)
        const dir = x1 + 60 > sr.width ? -1 : 1, bx = x1 + dir * Math.min(34, b.width / 2 + 14), my = (y1 + y2) / 2;
        a += `<path d="M${x1 + dir * 8},${y1 + 14} C${bx},${y1 + 14} ${bx},${y2 - 6} ${x2 + dir * 6},${y2 + 4}" marker-end="url(#arrowHead)"/><rect class="arc-bg" x="${bx - 26}" y="${my - 9}" width="52" height="16" rx="8"/><text x="${bx}" y="${my + 3}" text-anchor="middle">해석 ${pt.i + 1}</text>`;
        return;
      }
      const cy = Math.min(y1, 0) - 10;
      a += `<path d="M${x1},${y1} C${x1},${cy} ${x2},${cy} ${x2},${y2}" marker-end="url(#arrowHead)"/><rect class="arc-bg" x="${(x1 + x2) / 2 - 26}" y="${cy + 2}" width="52" height="16" rx="8"/><text x="${(x1 + x2) / 2}" y="${cy + 14}" text-anchor="middle">해석 ${pt.i + 1}</text>`;
    });
    arc.innerHTML = `<defs><marker id="arrowHead" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L10,5 L0,10z" fill="var(--mint-strong)" stroke="none"/></marker></defs>` + a;
  }
  $('oi').addEventListener('pointerover', e => hotLinks(e.target.closest('.interp[data-links]')));
  $('oi').addEventListener('focusin', e => hotLinks(e.target.closest('.interp[data-links]')));
  $('oi').addEventListener('pointerleave', () => hotLinks(null));
  function hotLinks(ip) {
    document.querySelectorAll('#oi .hot, #oiLines .hot').forEach(n => n.classList.remove('hot'));
    if (!ip) return;
    ip.classList.add('hot');
    ip.dataset.links.split(' ').filter(Boolean).forEach(id => { $(id).classList.add('hot'); });
    document.querySelectorAll(`#oiLines path[data-ip="${ip.id}"]`).forEach(n => n.classList.add('hot'));
  }

  /* ---------- ⑧ 다음 주 결정 ---------- */
  (function decide() {
    $('decisions').innerHTML = `<div class="dc keep-ph"><span class="box"></span><div><span class="k">유지할 점</span><p>주간 점검에 유지 항목 없음 — 기록 쪽에 추가 필요</p></div></div>` +
      S.weeklyReview.adjustments.map((t, i) => `<label class="dc"><input type="checkbox"><span class="box">${icon('check', '')}</span><div><span class="k">바꿀 점 ${i + 1}</span><p>${esc(t)}</p><small>다음 주에 실행하면 체크</small></div></label>`).join('');

    const ref = S.week.end;
    const evs = S.events.filter(e => e.end >= ref).sort((a, b) => a.start.localeCompare(b.start));
    const next = evs[0];
    if (next) {
      const span = dayDiff(S.week.start, evs[evs.length - 1].end) || 1, pos = d => dayDiff(S.week.start, d) / span * 100;
      $('dday').innerHTML = `<div class="dday-top"><span class="dday-num">D-${dayDiff(ref, next.start)}</span><p>${esc(next.title)}<small>${next.start} · ${next.type} · 이번 주 일요일 기준</small></p></div>` +
        `<div class="road" role="img" aria-label="대회 로드맵"><div class="road-line"></div><div class="road-done" style="width:${pos(ref)}%"></div><span class="road-now" style="left:${pos(ref)}%">이번 주</span>` +
        evs.map((e, i) => `<span class="road-ev ${e === next ? 'next' : ''}" style="left:${pos(e.start)}%" tabindex="0" data-tip="${esc(`${e.title}\n${e.start}${e.end !== e.start ? ' ~ ' + e.end : ''}`)}"><i></i><span>${i % 2 ? '' : md(e.start)}</span></span>`).join('') + '</div>' +
        `<ul class="ev-list">${evs.map(e => `<li><span class="dd">D-${dayDiff(ref, e.start)}</span><span class="dt">${md(e.start)}</span><span>${esc(e.title)}</span></li>`).join('')}</ul>`;
    } else $('dday').innerHTML = '<p class="hint">예정된 대회 없음</p>';

    // 다음 주: 그 주 계획이 없으면 주간 루틴(기본 일정)을 예정 카드로. 종목·시간은 이번 주 같은 요일의 기본 계획에서 가져온다
    const nextDays = U.weekDates(addDays(S.week.start, 7));
    const nextPlan = S.plan.filter(p => p.date >= nextDays[0].date && p.date <= nextDays[6].date);
    const baseOf = r => plan.find(p => p.kind !== 'candidate' && dow(p.date) === r.weekday && p.title === r.name) ||
      S.plan.find(p => dow(p.date) === r.weekday && p.title === r.name);
    const routineItems = d => S.routine.filter(r => r.weekday === d.day).map(r => { const b = baseOf(r); return { title: r.name, time: r.time, sport: b ? b.sport : 'other', plannedMin: b ? b.plannedMin : null, place: b && b.place }; });
    $('nextWeekHint').textContent = `${md(nextDays[0].date)} – ${md(nextDays[6].date)} · ${nextPlan.length ? '계획' : '변경·후보 미입력 — 기본 일정만 표시'}`;
    let nextTot = 0, nextUnknownMin = 0;
    $('nextWeekGrid').innerHTML = nextDays.map(d => {
      const items = nextPlan.length ? nextPlan.filter(p => p.date === d.date) : routineItems(d);
      items.forEach(p => { if (p.plannedMin) nextTot += p.plannedMin; else nextUnknownMin++; });
      const cards = items.length ? items.map(p => `<div class="nw-card" data-sport="${p.sport}" style="${sportVars(p.sport)}">${icon(p.sport, '')}<b>${esc(p.title)}</b><span>${p.time || ''}${p.plannedMin ? ` · ${U.dur(p.plannedMin)}` : ''}</span></div>`).join('')
        : '<div class="nw-card tbd">기본 일정 없음 · 후보 미정</div>';
      return `<div class="nw"><div class="nw-h"><b>${d.day}</b>${md(d.date)}</div><div class="nw-list">${cards}</div></div>`;
    }).join('');
    const baseThis = sum(plan.filter(p => p.kind !== 'candidate'), p => p.plannedMin);
    const mx = Math.max(totalPlan, totalMin, nextTot, 1);
    $('volumeCompare').innerHTML = `<div class="vc">` +
      [['이번 주 계획', totalPlan, 'var(--bg-deep)', '기본·변경 + 한 후보'], ['이번 주 실제', totalMin, 'var(--mint)', ''], ['다음 주 기본', nextTot, 'var(--sidebar)', '후보 미포함']].map(([l, v, c, n]) => `<div class="vc-row"><span class="lab">${l}${n ? `<small>${n}</small>` : ''}</span><span class="vc-track"><i style="width:${v / mx * 100}%;background:${c}"></i></span><span class="v">${U.dur(v)}</span></div>`).join('') +
      `</div><p class="chart-sum">다음 주 기본 일정은 이번 주 기본 일정(${U.dur(baseThis)}) 기준 ${U.dur(nextTot)}${nextUnknownMin ? `, 시간 미정 ${nextUnknownMin}건` : ''}. 주말 후보는 정해지면 추가돼요.</p>`;

    // 기록이 확인된 범위: 계획 세션을 기록 상태로 나눠 한 줄 막대 + 확인 필요 목록
    const groups = [
      { k: '기기 기록 확인', c: 'var(--mint)', f: p => isDone(p) && p.w.sourceId },
      { k: '수동 기록', c: '#8FDCC4', f: p => isDone(p) && !p.w.sourceId },
      { k: '확인 전(미확인)', c: 'var(--meal)', f: p => p.status === 'unconfirmed' },
      { k: '불참 기록', c: 'var(--rest)', f: p => p.status === 'missed' },
      { k: '운동 행 없음', c: 'var(--unknown)', f: p => p.status === 'unknown' }
    ];
    const scope = plan.filter(p => p.status !== 'skipped' && p.status !== 'changed');
    const gs = groups.map(g => ({ ...g, items: scope.filter(g.f) })).filter(g => g.items.length);
    const todo = [];
    plan.filter(p => p.status === 'unconfirmed').forEach(p => todo.push(`${dow(p.date)} ${p.title}: 기기(Garmin·Strava) 기록 대조`));
    plan.filter(p => p.status === 'unknown').forEach(p => todo.push(`${dow(p.date)} ${p.title}: 운동 행 없음 — 생략이면 '불참'으로 기록`));
    sleepRows.filter(s => s.actualMin == null).forEach(s => todo.push(`${dow(s.wakeDate)} 수면: 취침·실제 수면 미기록(기상 ${U.hhmm(s.wake)}만)`));
    S.commute.filter(c => c.date >= S.week.start && c.date <= S.week.end).forEach(c => {
      const miss = [['집 출발', c.leaveHome], ['회사 도착', c.arriveOffice], ['회사 출발', c.leaveOffice]].concat(c.trip === '왕복' ? [['집 도착', c.arriveHome]] : []).filter(x => x[1] == null).map(x => x[0]);
      if (miss.length) todo.push(`${dow(c.date)} 출퇴근: ${miss.join('·')} 미확인`);
    });
    const noPhoto = meals.filter(m => !m.photo).length;
    if (noPhoto) todo.push(`식단 사진 ${meals.length - noPhoto}/${meals.length} — 사진 링크는 Drive 연결 후`);
    const weightsN = S.weight.filter(w => w.date >= S.week.start && w.date <= S.week.end).length;
    $('confirmScope').innerHTML = `<p class="confirm-sum">계획 세션 ${scope.length}개 중 <b>${gs.filter(g => g.k.startsWith('기기')).reduce((a, g) => a + g.items.length, 0)}개</b>가 기기 기록으로 확인됐어요. 수면 ${sleepKnown.length}/7일 · 체중 ${weightsN}회 · 식단 ${meals.length}건.</p>` +
      `<div class="confirm-bar">${gs.map(g => `<span style="flex-grow:${g.items.length};background:${g.c}" tabindex="0" data-tip="${esc(`${g.k} ${g.items.length}\n` + g.items.map(p => `${dow(p.date)} ${p.title}`).join('\n'))}">${g.items.length}</span>`).join('')}</div>` +
      `<div class="legend-inline">${gs.map(g => `<span><i style="background:${g.c}"></i>${g.k} ${g.items.length}</span>`).join('')}</div>` +
      (todo.length ? `<h4 class="todo-h">다음 점검 전에 확인할 것</h4><ul class="todo">${todo.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="hint">확인할 항목 없음</p>');
  })();
  renderState();

  /* ---------- 종목 필터 (화면 전체 공통) ---------- */
  $('sportFilter').innerHTML = [['all', '전체']].concat(SPORTS.map(s => [s, label(s)])).map(([k, t]) =>
    `<button type="button" data-f="${k}" aria-pressed="${k === 'all'}">${k === 'all' ? '' : `<span style="color:var(--${k})">${icon(k, '')}</span>`}${t}</button>`).join('');
  $('sportFilter').addEventListener('click', e => {
    const b = e.target.closest('button[data-f]'); if (!b) return;
    $('sportFilter').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b));
    if (b.dataset.f === 'all') delete document.body.dataset.filter; else document.body.dataset.filter = b.dataset.f;
  });

  /* ---------- 주차 이동: 지난 주는 history 집계만 있으므로 요약 카드로 표시 ---------- */
  const weeksAll = S.history.map(h => h.weekStart).filter(ws => ws <= S.week.start);
  if (!weeksAll.includes(S.week.start)) weeksAll.push(S.week.start);
  let wIdx = weeksAll.indexOf(S.week.start);
  const weekLabel = ws => { const e = addDays(ws, 6); return `${Number(ws.slice(5, 7))}월 ${Number(ws.slice(8))}일 – ${Number(e.slice(5, 7)) !== Number(ws.slice(5, 7)) ? Number(e.slice(5, 7)) + '월 ' : ''}${Number(e.slice(8))}일`; };
  function showWeek() {
    const ws = weeksAll[wIdx], isCur = ws === S.week.start;
    $('prevWeek').disabled = wIdx === 0; $('nextWeek').disabled = wIdx === weeksAll.length - 1;
    $('prevWeek').title = wIdx === 0 ? '더 이전 집계 없음' : '이전 주'; $('nextWeek').title = isCur ? '다음 주 기록 없음' : '다음 주';
    $('weekTitle').textContent = isCur ? S.week.label : weekLabel(ws);
    $('weekEyebrow').textContent = isCur ? `${S.week.start.slice(0, 4)}년 ${S.week.isoWeek}주차 · 주간 리뷰` : `${S.week.isoWeek - (weeksAll.length - 1 - wIdx)}주차 · 지난 주 요약`;
    document.body.classList.toggle('past-mode', !isCur);
    $('pastWeek').hidden = isCur;
    $('stateBadge').style.display = $('stateToggle').style.display = isCur ? '' : 'none';
    if (isCur) { requestAnimationFrame(drawLines); return; }
    const h = S.history.find(x => x.weekStart === ws), tot = sum(SPORTS, s => h[s + 'Min']);
    const mx = Math.max(...SPORTS.map(s => h[s + 'Min']), 1);
    $('pastWeek').innerHTML = `<h2>지난 주 요약</h2><span class="hint">이 주는 주간 집계만 남아 있어요 · 세션별 상세·관찰·결정 기록 없음</span>` +
      `<div class="tiles">${[
        ['총 훈련 시간', durHtml(tot)], ['세션 완료율', `${Math.round(h.sessions / h.plannedSessions * 100)}<small>%</small>`, `${h.sessions}/${h.plannedSessions}`],
        ['평균 수면', durHtml(h.sleepAvgMin)], ['평균 체중', `${h.weightAvg}<small>kg</small>`]
      ].map(([l, v, s2]) => `<div class="tile"><span class="tile-label">${l}${s2 ? ` · ${s2}` : ''}</span><span class="tile-val">${v}</span></div>`).join('')}</div>` +
      `<div class="past-bars">${SPORTS.map(s => `<div class="vc-row" data-sport="${s}"><span class="lab">${label(s)}</span><span class="vc-track"><i style="width:${h[s + 'Min'] / mx * 100}%;background:var(--${s})"></i></span><span class="v">${U.dur(h[s + 'Min'])}</span></div>`).join('')}</div>` +
      `<button type="button" class="ghost-btn back-now" id="backNow">이번 주 리뷰로 돌아가기 →</button>`;
    $('backNow').addEventListener('click', () => { wIdx = weeksAll.indexOf(S.week.start); showWeek(); });
  }
  $('prevWeek').addEventListener('click', () => { if (wIdx > 0) { wIdx--; showWeek(); } });
  $('nextWeek').addEventListener('click', () => { if (wIdx < weeksAll.length - 1) { wIdx++; showWeek(); } });

  /* ---------- 툴팁 ---------- */
  const tip = $('tip');
  function showTip(el) {
    if (!el) { tip.hidden = true; return; }
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), tr = tip.getBoundingClientRect();
    let x = r.left + r.width / 2 - tr.width / 2, y = r.top - tr.height - 8;
    if (y < 8) y = r.bottom + 8;
    tip.style.left = Math.max(8, Math.min(x, innerWidth - tr.width - 8)) + 'px';
    tip.style.top = y + 'px';
  }
  document.addEventListener('pointerover', e => { if (e.pointerType !== 'touch') showTip(e.target.closest('[data-tip]')); });
  document.addEventListener('focusin', e => showTip(e.target.closest('[data-tip]')));
  document.addEventListener('focusout', () => showTip(null));
  document.addEventListener('click', e => { const t = e.target.closest('[data-tip]'); if (e.pointerType === 'touch' || !t) showTip(t); });
  addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  /* ---------- 모바일 접이식 (①②⑧만 기본 펼침) ---------- */
  const mq = matchMedia('(max-width: 719px)');
  const secs = [...document.querySelectorAll('.sec')];
  function applyCollapse() {
    secs.forEach(s => {
      const open = !mq.matches || s.hasAttribute('data-open-mobile');
      s.classList.toggle('collapsed', !open);
      s.querySelector('.sec-toggle').setAttribute('aria-expanded', open);
    });
    requestAnimationFrame(drawLines);
  }
  secs.forEach(s => s.querySelector('.sec-toggle').addEventListener('click', () => {
    if (!mq.matches) return;
    const c = s.classList.toggle('collapsed');
    s.querySelector('.sec-toggle').setAttribute('aria-expanded', !c);
    requestAnimationFrame(drawLines);
  }));
  mq.addEventListener('change', applyCollapse);
  applyCollapse();
  showWeek();

  /* ---------- 공통 이펙트: 카드 순차 등장, 헤드라인 숫자 카운트업, 결정 체크 축하 ---------- */
  if (window.FX) {
    FX.reveal('.sec-body > .card', { stagger: 70, y: 12 });
    document.querySelectorAll('#tiles [data-count]').forEach(el => FX.countUp(el, +el.dataset.count, { duration: 800 }));
    $('decisions').addEventListener('change', e => {
      const box = e.target.matches('.dc input') && e.target.checked && e.target.parentElement.querySelector('.box');
      if (box) FX.celebrate(box, { colors: ['mint', 'other', 'swim'], size: 'small', count: 18 });
    });
  }

  /* ---------- 진입 애니메이션 ---------- */
  function enter(sec) {
    sec.classList.add('in');
    sec.querySelectorAll('.ring-arc').forEach(c => { c.style.strokeDashoffset = c.dataset.off; });
    const runner = sec.querySelector('.tri-runner');
    if (runner) runner.style.left = runner.dataset.rate * 100 + '%';
  }
  if (reduceMotion || !('IntersectionObserver' in window)) secs.forEach(enter);
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { enter(e.target); io.unobserve(e.target); } }), { threshold: 0.08 });
    secs.forEach(s => io.observe(s));
  }
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(drawLines, 120); });
  if (document.fonts) document.fonts.ready.then(drawLines);
  setTimeout(drawLines, 400); // 진입 이동이 끝난 뒤 다시 계산
})();
