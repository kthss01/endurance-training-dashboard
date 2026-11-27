/* 샘플 페이지: 주간 집계 → 카드 생성 → 재생기 연결 */
(function () {
  'use strict';
  const S = window.SAMPLE, U = window.SAMPLE_UTIL, SC = window.SportScenes;
  const sum = SC.summarizeWeek(S);
  const num = (v, d = 0) => v.toLocaleString('ko-KR', { maximumFractionDigits: d });
  const pace = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const dateLabel = d => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일 (${sum.dayOf(d)})`;
  const stat = (label, value, unit = '') => `<div><dt>${label}</dt><dd>${value}${unit ? `<span class="unit">${unit}</span>` : ''}</dd></div>`;

  document.getElementById('week-label').textContent = `${S.week.label} · 기록 숫자를 장면으로 한 번 더 보여 주는 샘플입니다.`;

  const sw = sum.swim, lengths = Math.round(sw.totalM / sw.poolM);
  const attended = sw.sessions.filter(s => s.attendance === '참석');
  const missed = sw.sessions.filter(s => s.attendance === '불참');
  const bo = sum.bikeOutdoor, bi = sum.bikeIndoor, rn = sum.run, st = sum.strength, tri = sum.tri;
  const triPct = Math.round((tri.done / tri.planned) * 100);

  const cards = [];
  cards.push({
    sport: 'mint', wide: true, title: '철인3종 통합 장면', tag: '이번 주',
    aria: `철인3종 통합 장면: 바다·도로·길 구간 길이는 이번 주 종목별 시간 비율(수영 ${U.dur(tri.minutes.swim)}, 라이딩 ${U.dur(tri.minutes.bike)}, 러닝 ${U.dur(tri.minutes.run)}). 캐릭터는 계획 ${tri.planned}개 중 ${tri.done}개 완료, 진행률 ${triPct}% 위치에 있습니다.`,
    build: el => SC.renderTriathlonScene(el, tri),
    stats: [stat('완료 세션', `${tri.done}/${tri.planned}`, `${triPct}%`), stat('수영', U.dur(tri.minutes.swim)), stat('라이딩', U.dur(tri.minutes.bike)), stat('러닝', U.dur(tri.minutes.run))],
    note: `구간 길이 = 종목별 시간 비율(근력 ${tri.otherMin}분은 제외). 캐릭터 위치 = 완료 세션 ÷ 계획 세션.`
  });
  cards.push({
    sport: 'swim', title: '수영 · 25m 레인', tag: '이번 주',
    aria: `수영 장면: 이번 주 ${num(sw.totalM / 1000, 2)}km, ${sw.poolM}m 레인 ${lengths}번(왕복 ${Math.floor(lengths / 2)}회). 강습은 ${attended.map(s => s.day).join('·')} 참석${missed.length ? `, ${missed.map(s => s.day).join('·')} 불참` : ''}.`,
    build: el => SC.renderSwimScene(el, sw),
    stats: [stat('이번 주 거리', num(sw.totalM / 1000, 2), 'km'), stat(`${sw.poolM}m 레인`, lengths, '번'), stat('강습 참석', `${attended.length}/${sw.sessions.length}`, '회'), stat('평균 페이스', pace(sw.paceSec), '/100m')],
    note: `바닥 표시 1칸 = 왕복 1회(${sw.poolM * 2}m).${missed.length ? ` ${missed.map(s => s.day).join('·')}요일 강습은 불참으로 기록됐어요.` : ''}`
  });
  if (bo) cards.push({
    sport: 'bike', title: `라이딩 · ${bo.name}`, tag: dateLabel(bo.date),
    aria: `라이딩 장면: 고도 프로필 위를 자전거가 달려 ${num(bo.distanceKm, 1)}km, 획득 고도 ${bo.elevationM}m. 최고 고도 ${Math.max(...bo.elevationProfile)}m.`,
    build: el => SC.renderBikeScene(el, bo),
    stats: [stat('거리', num(bo.distanceKm, 1), 'km'), stat('획득 고도', bo.elevationM, 'm'), stat('시간', U.dur(bo.deviceMin)), stat('평균 속도', num(bo.avgSpeedKmh, 1), 'km/h')],
    note: '지나간 구간이 앰버로 채워져요. 이번 주 라이딩 합계 ' + num(sum.bikeKm, 1) + 'km.'
  });
  if (bi) cards.push({
    sport: 'bike', title: `라이딩 · ${bi.name}`, tag: dateLabel(bi.date),
    aria: `실내 라이딩 장면: 4분 간격 평균 파워 ${bi.powerSeries.length}개 구간을 언덕처럼 표현. ${num(bi.distanceKm, 1)}km, 평균 ${bi.avgPowerW}W, 최고 구간 ${Math.max(...bi.powerSeries)}W.`,
    build: el => SC.renderBikeScene(el, bi),
    stats: [stat('거리', num(bi.distanceKm, 1), 'km'), stat('평균 파워', bi.avgPowerW, 'W'), stat('시간', U.dur(bi.deviceMin)), stat('최고 구간', Math.max(...bi.powerSeries), 'W')],
    note: '막대 = 4분 평균 파워. 진한 막대는 평균의 110% 이상 구간이에요.'
  });
  cards.push({
    sport: 'run', title: '러닝 · 400m 트랙', tag: '이번 주',
    aria: `러닝 장면: 이번 주 ${num(rn.totalKm, 1)}km, 400m 트랙 ${num(rn.totalKm / 0.4, 1)}바퀴. 평균 페이스 km당 ${pace(rn.paceSec)}, 러너 속도에 반영.`,
    build: el => SC.renderRunScene(el, rn),
    stats: [stat('이번 주 거리', num(rn.totalKm, 1), 'km'), stat('400m 트랙', num(rn.totalKm / 0.4, 1), '바퀴'), stat('평균 페이스', pace(rn.paceSec), '/km'), stat('횟수 · 시간', `${rn.count}회`, U.dur(rn.minutes))],
    note: '러너 속도와 잔상 간격은 평균 페이스를 반영해요 — 빨라지면 더 빨리 돕니다.'
  });
  if (st) cards.push({
    sport: 'other', title: `기타 · ${st.name}`, tag: dateLabel(st.date),
    aria: `근력 장면: 캐릭터가 덤벨을 들어 올릴 때마다 원판이 쌓여 ${st.sets}세트. ${st.deviceMin}분.`,
    build: el => SC.renderStrengthScene(el, st),
    stats: [stat('세트', st.sets, '세트'), stat('시간', U.dur(st.deviceMin)), stat('평균 심박', st.avgHr, 'bpm')],
    note: st.memo
  });
  const rest = sum.rest;
  cards.push({
    sport: 'rest', title: '휴식일', tag: '형태 예시',
    aria: `휴식일 장면: 해먹에서 잠든 캐릭터와 Zzz. 이번 주 계획된 휴식일 ${rest.days}일, 평균 수면 ${U.dur(rest.sleepAvg)}(${rest.sleepDays}일 기록).`,
    build: el => SC.renderRestScene(el),
    stats: [stat('계획된 휴식일', rest.days, '일'), stat('평균 수면', U.dur(rest.sleepAvg)), stat('수면 기록', `${rest.sleepDays}/7`, '일')],
    note: rest.days ? '' : '이번 주는 계획된 휴식일이 없어 장면 형태만 보여 줘요. 강습 불참일은 휴식일로 세지 않았어요.'
  });

  const grid = document.getElementById('grid');
  grid.innerHTML = cards.map((c, i) => `
    <article class="scene-card${c.wide ? ' wide' : ''}" data-i="${i}" style="--accent: var(--${c.sport}); --soft: var(--${c.sport === 'mint' ? 'surface' : c.sport + '-soft'})">
      <div class="scene" role="img" aria-label="${c.aria.replace(/"/g, '&quot;')}"></div>
      <div class="card-body">
        <div class="card-head"><span class="dot"></span><h2>${c.title}</h2><span class="tag">${c.tag}</span></div>
        <dl class="stats">${c.stats.join('')}</dl>
        ${c.note ? `<p class="note">${c.note}</p>` : ''}
      </div>
    </article>`).join('');

  const cardEls = [...grid.querySelectorAll('.scene-card')];
  const players = cardEls.map((el, i) => SC.createScenePlayer(el, cards[i].build));

  // 화면에 들어오면 재생, 벗어나면 일시정지
  const io = new IntersectionObserver(entries => entries.forEach(en => {
    players[cardEls.indexOf(en.target)].setVisible(en.isIntersecting);
  }), { threshold: 0.3 });
  cardEls.forEach(el => io.observe(el));

  // 통합 장면은 카드 폭에 맞춰 다시 그림
  const wideIdx = cards.findIndex(c => c.wide);
  if (wideIdx >= 0 && 'ResizeObserver' in window) {
    let lastW = 0;
    new ResizeObserver(([en]) => {
      const w = Math.round(en.contentRect.width);
      if (Math.abs(w - lastW) > 8) { lastW = w; players[wideIdx].rebuild(); }
    }).observe(cardEls[wideIdx].querySelector('.scene'));
  }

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
