/* 샘플 페이지: 주간 집계 → 카드 생성 → 재생기 연결 */
(function () {
  'use strict';
  const S = window.SAMPLE, U = window.SAMPLE_UTIL, SC = window.SportScenes;
  const sum = SC.summarizeWeek(S);
  const num = (v, d = 0) => v.toLocaleString('ko-KR', { maximumFractionDigits: d });
  const pace = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const dateLabel = d => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 (${sum.dayOf(d)})`;
  const stat = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? `<span class="unit">${unit}</span>` : ''}</dd></div>`;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

  document.getElementById('week-label').textContent = `${S.week.label} · 기록 숫자를 장면으로 한 번 더 보여 주는 샘플입니다(12월 운동 계획 기준).`;

  const cards = [];

  /* 철인3종 통합 */
  const tri = sum.tri, triPct = tri.planned ? Math.round((tri.done / tri.planned) * 100) : 0;
  cards.push({
    sport: 'mint', wide: true, title: '철인3종 통합 장면', tag: '이번 주',
    aria: `철인3종 통합 장면: 바다·도로·길 구간 길이는 이번 주 종목별 시간 비율(수영 ${U.dur(tri.minutes.swim)}, 라이딩 ${U.dur(tri.minutes.bike)}, 러닝 ${U.dur(tri.minutes.run)}). 캐릭터는 계획 ${tri.planned}개 중 ${tri.done}개 완료, 진행률 ${triPct}% 위치에 있습니다.`,
    build: el => SC.renderTriathlonScene(el, tri),
    stats: [stat('완료 세션', `${tri.done}/${tri.planned}`, `${triPct}%`), stat('수영', U.dur(tri.minutes.swim)), stat('라이딩', U.dur(tri.minutes.bike)), stat('러닝', U.dur(tri.minutes.run))],
    note: `구간 길이 = 종목별 시간 비율(기타 ${U.dur(tri.otherMin)}은 제외). 진행률 = 완료 세션 ÷ 계획 세션 — 하지 않은 후보 세션은 계획에서 빼고, 한 후보는 포함해요.${tri.unconfirmed ? ` 미확인 ${tri.unconfirmed}건은 완료로 세지 않았어요.` : ''}`
  });

  /* 수영: 레인 길이별 변형(탭으로 전환) */
  const pools = Object.values(sum.swim.pools).sort((a, b) => a.poolM - b.poolM);
  if (pools.length) cards.push({
    sport: 'swim', title: '수영 · 레인', tag: `이번 주 ${num(sum.swim.totalM / 1000, 2)}km`,
    variants: pools.map(g => {
      const lengths = Math.round(g.totalM / g.poolM), ok = g.sessions.filter(s => s.attendance === '참석');
      const miss = g.sessions.filter(s => s.attendance === '불참');
      const list = g.sessions.map(s => `${s.day} ${s.name} ${s.attendance}`).join(', ');
      return {
        tab: `${g.poolM}m${g.fins ? ' · 오리발' : ''}`,
        aria: `수영 장면(${g.poolM}m 레인${g.fins ? ', 오리발 착용' : ''}): ${num(g.totalM / 1000, 2)}km, ${g.poolM}m 레인 ${lengths}번(왕복 ${Math.floor(lengths / 2)}회). 세션: ${list}.`,
        build: el => SC.renderSwimScene(el, g),
        stats: [stat('거리', num(g.totalM / 1000, 2), 'km'), stat(`${g.poolM}m 레인`, lengths, '번'), stat('참석', `${ok.length}/${g.sessions.length}`, '회'), stat('평균 페이스', g.paceSec ? pace(g.paceSec) : '–', '/100m')],
        note: `바닥 표시 1칸 = 100m. 점선 배지는 후보 세션.${miss.length ? ` ${miss.map(s => s.day).join('·')} ${miss[0].short}은 불참.` : ''}${g.fins ? ` 오리발 착용 ${num(g.finsKm, 1)}km(세션 단위 기록).` : ''}`
      };
    })
  });

  /* 라이딩 */
  sum.bikes.forEach(b => cards.push({
    sport: 'bike', title: `라이딩 · ${b.name}`, tag: dateLabel(b.date),
    aria: b.elevationProfile
      ? `라이딩 장면: 고도 프로필 위를 자전거가 달려 ${num(b.distanceKm, 1)}km, 획득 고도 ${b.elevationM}m.`
      : `라이딩 장면: 4분 간격 평균 파워를 언덕처럼 표현. ${num(b.distanceKm, 1)}km, 평균 ${b.avgPowerW}W.`,
    build: el => SC.renderBikeScene(el, b),
    stats: [stat('거리', num(b.distanceKm, 1), 'km'), b.elevationProfile ? stat('획득 고도', b.elevationM, 'm') : stat('평균 파워', b.avgPowerW, 'W'), stat('시간', U.dur(b.deviceMin)), stat('평균 속도', num(b.avgSpeedKmh, 1), 'km/h')],
    note: b.memo
  }));

  /* 러닝: 실내(트레드밀) 기록이면 트레드밀을 기본으로, 트랙 환산을 변형으로 */
  const rn = sum.run;
  const runStats = [stat('이번 주 거리', num(rn.totalKm, 1), 'km'), stat('평균 페이스', pace(rn.paceSec), '/km'), stat('횟수 · 시간', `${rn.count}회`, U.dur(rn.minutes)), stat('요일', rn.days.join('·'))];
  const runNote = `벨트·다리 속도와 잔상 간격은 평균 페이스를 반영해요.${rn.unconfirmed ? ` 기기 기록 확인 전인 러닝 ${rn.unconfirmed}건(미확인)은 합계에서 뺐어요.` : ''}`;
  const runTread = {
    tab: '트레드밀',
    aria: `러닝 장면(실내 트레드밀): 이번 주 ${num(rn.totalKm, 1)}km, ${rn.count}회, 평균 페이스 km당 ${pace(rn.paceSec)}. 벨트 속도에 페이스를 반영.`,
    build: el => SC.renderTreadmillScene(el, rn), stats: runStats, note: runNote
  };
  const runTrack = {
    tab: '400m 트랙 환산',
    aria: `러닝 장면: 이번 주 ${num(rn.totalKm, 1)}km를 400m 트랙 ${num(rn.totalKm / 0.4, 1)}바퀴로 환산. 평균 페이스 km당 ${pace(rn.paceSec)}.`,
    build: el => SC.renderRunScene(el, rn),
    stats: [stat('이번 주 거리', num(rn.totalKm, 1), 'km'), stat('400m 트랙', num(rn.totalKm / 0.4, 1), '바퀴'), stat('평균 페이스', pace(rn.paceSec), '/km'), stat('횟수 · 시간', `${rn.count}회`, U.dur(rn.minutes))],
    note: runNote
  };
  if (rn.count) cards.push({
    sport: 'run', title: rn.indoor ? '러닝 · 짐박스 트레드밀' : '러닝', tag: '이번 주',
    variants: rn.indoor ? [runTread, runTrack] : [runTrack, runTread]
  });

  /* 기타: 하위 유형별 변형(지상훈련·필라테스·계단 등) */
  const otherDefs = {
    '지상훈련': { tab: '지상훈련', aria: (ws, m) => `지상훈련 장면: 캐릭터가 스테이션 4곳을 오가며 서킷을 돌고 세트 점이 채워짐. ${ws.map(w => `${sum.dayOf(w.date)} ${w.sets || 0}세트`).join(', ')}, 합계 ${U.dur(m)}.` },
    '필라테스': { tab: '필라테스', aria: (ws, m) => `기구 필라테스 장면: 리포머 캐리지를 밀었다 돌아오고 호흡 원이 커졌다 작아짐. ${U.dur(m)}, 평균 심박 ${ws[0].avgHr || '미확인'}.` },
    '계단': { tab: '천국의계단', aria: (ws, m) => `천국의계단 장면: 계단이 흘러내리고 캐릭터가 제자리에서 오름. ${U.dur(m)}, 평균 심박 ${ws[0].avgHr || '미확인'}.` }
  };
  const otherVariants = Object.keys(sum.others).map(sub => {
    const ws = sum.others[sub], mins = ws.reduce((t, w) => t + (w.deviceMin || 0), 0);
    const def = otherDefs[sub] || { tab: sub, aria: () => `${sub} 장면: ${U.dur(mins)}.` };
    const sets = ws.reduce((t, w) => t + (w.sets || 0), 0);
    return {
      tab: def.tab, aria: def.aria(ws, mins),
      build: el => SC.renderOtherScene(el, { subType: sub, sessions: ws }),
      stats: [stat('횟수', ws.length, '회'), stat('시간', U.dur(mins)), sets ? stat('세트', sets, '세트') : stat('평균 심박', ws[0].avgHr || '–', 'bpm'), stat('요일', ws.map(w => sum.dayOf(w.date)).join('·'))],
      note: ws.map(w => `${sum.dayOf(w.date)}: ${w.memo}`).join(' / ')
    };
  });
  if (otherVariants.length) cards.push({ sport: 'other', title: '기타 운동', tag: `${otherVariants.length}종`, variants: otherVariants });

  /* 전기자전거 이동(미니) */
  const eb = sum.ebike;
  if (eb.days.length) cards.push({
    sport: 'commute', soft: 'rest-soft', mini: true, title: '전기자전거 이동', tag: '운동 이동',
    aria: `전기자전거 이동 장면: ${eb.days.map(x => `${x.day} ${x.legs.map(l => `${l.from}→${l.to} ${num(l.km, 1)}km`).join(', ')}`).join(' / ')}. 합계 ${num(eb.km, 1)}km, ${U.dur(eb.minutes)}.`,
    build: el => SC.renderEbikeScene(el, eb),
    stats: [stat('이동 거리', num(eb.km, 1), 'km'), stat('이동 시간', U.dur(eb.minutes)), stat('요일', eb.days.map(x => x.day).join('·')), stat('구간', eb.days.reduce((t, x) => t + x.legs.length, 0), '개')],
    note: '지상훈련 왕복 전기자전거는 운동 이동으로 따로 집계하고 운동 시간에는 넣지 않아요. 시간은 출발·도착 시각 차이예요.'
  });

  /* 휴식일 */
  const rest = sum.rest;
  cards.push({
    sport: 'rest', title: '휴식일', tag: '형태 예시',
    aria: `휴식일 장면: 해먹에서 잠든 캐릭터와 Zzz. 이번 주 계획된 휴식일 ${rest.days}일, 평균 수면 ${U.dur(rest.sleepAvg)}(${rest.sleepDays}일 기록).`,
    build: el => SC.renderRestScene(el),
    stats: [stat('계획된 휴식일', rest.days, '일'), stat('평균 수면', U.dur(rest.sleepAvg)), stat('수면 기록', `${rest.sleepDays}/7`, '일')],
    note: rest.days ? '' : '이번 주는 매일 일정이 있어 장면 형태만 보여 줘요. 강습 불참일은 휴식일로 세지 않았어요.'
  });

  /* ---------- 카드 렌더 ---------- */
  const grid = document.getElementById('grid');
  const body = v => `<dl class="stats">${v.stats.join('')}</dl>${v.note ? `<p class="note">${v.note}</p>` : ''}`;
  grid.innerHTML = cards.map((c, i) => {
    const v = c.variants ? c.variants[0] : c;
    const tabs = c.variants && c.variants.length > 1
      ? `<div class="tabs" role="group" aria-label="장면 변형">${c.variants.map((x, j) => `<button type="button" data-v="${j}" aria-pressed="${j === 0}">${x.tab}</button>`).join('')}</div>` : '';
    return `
    <article class="scene-card${c.wide ? ' wide' : ''}${c.mini ? ' mini' : ''}" data-i="${i}" style="--accent: var(--${c.sport}); --soft: var(--${c.soft || (c.sport === 'mint' ? 'surface' : c.sport + '-soft')})">
      <div class="scene" role="img" aria-label="${esc(v.aria)}"></div>
      <div class="card-body">
        <div class="card-head"><span class="dot"></span><h2>${c.title}</h2><span class="tag">${c.tag}</span></div>
        ${tabs}<div class="card-detail">${body(v)}</div>
      </div>
    </article>`;
  }).join('');

  const cardEls = [...grid.querySelectorAll('.scene-card')];
  const players = cardEls.map((el, i) => SC.createScenePlayer(el, (cards[i].variants ? cards[i].variants[0] : cards[i]).build));

  // 변형 탭: 장면·숫자·aria-label을 함께 바꾸고 다시 재생
  cardEls.forEach((el, i) => el.querySelectorAll('.tabs button').forEach(btn => btn.addEventListener('click', () => {
    const v = cards[i].variants[Number(btn.dataset.v)];
    el.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    el.querySelector('.scene').setAttribute('aria-label', v.aria);
    el.querySelector('.card-detail').innerHTML = body(v);
    players[i].setBuild(v.build);
  })));

  // 화면에 들어오면 재생, 벗어나면 일시정지
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    players[cardEls.indexOf(en.target)].setVisible(en.isIntersecting);
  }), { threshold: 0.3 });
  cardEls.forEach(el => io.observe(el));

  // 폭에 맞춰 그리는 장면(통합·미니)은 크기가 바뀌면 다시 그림
  cards.forEach((c, i) => {
    if (!(c.wide || c.fluid) || !('ResizeObserver' in window)) return;
    let lastW = 0;
    new ResizeObserver(([en]) => {
      const w = Math.round(en.contentRect.width);
      if (Math.abs(w - lastW) > 8) { lastW = w; players[i].rebuild(); }
    }).observe(cardEls[i].querySelector('.scene'));
  });

  // 동작 줄이기 / 정지 화면
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = document.getElementById('static-toggle');
  const applyStatic = () => {
    const v = mq.matches || toggle.checked;
    document.getElementById('motion-note').hidden = !mq.matches;
    players.forEach(p => p.setStatic(v));
  };
  toggle.addEventListener('change', applyStatic);
  if (mq.addEventListener) mq.addEventListener('change', applyStatic);
  if (mq.matches) applyStatic();

  document.getElementById('replay').addEventListener('click', () => players.forEach(p => p.replay()));
})();
