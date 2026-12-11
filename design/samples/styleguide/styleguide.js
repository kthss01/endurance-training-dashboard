/* 스타일가이드 페이지 렌더링 — 모든 데모는 ../shared/components.js 의 함수를 그대로 호출한다 (합성 데이터) */
(function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const { esc } = window.Cmp;
  const css = getComputedStyle(document.documentElement);
  const tok = (name) => css.getPropertyValue(name).trim();

  /* ---------- 대비비 (WCAG 2.x 상대 휘도) ---------- */
  function toRgb(v) {
    const probe = document.createElement('span');
    probe.style.color = v; document.body.appendChild(probe);
    const m = getComputedStyle(probe).color.match(/[\d.]+/g).map(Number); probe.remove();
    return m.slice(0, 3);
  }
  const lum = (rgb) => { const c = rgb.map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const hex = (rgb) => '#' + rgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  const grade = (r) => (r >= 4.5 ? '<span class="sg-pill aa">AA</span>' : r >= 3 ? '<span class="sg-pill lg">큰 글자</span>' : '<span class="sg-pill fill">채움 전용</span>');

  /* ---------- 1. 색 토큰 ---------- */
  const GROUPS = [
    { t: '기본', items: [['--bg', '페이지 배경'], ['--bg-deep', '띠·빈 트랙'], ['--surface', '카드'], ['--ink', '본문 글자'], ['--muted', '보조 글자'], ['--line', '구분선'], ['--mint', '주 강조'], ['--mint-strong', '강조 글자'], ['--sidebar', '사이드바']] },
    { t: '종목 (원색 · 연한 배경 · 글자용)', items: [['--swim', '수영'], ['--swim-soft', '수영 배경'], ['--swim-strong', '수영 글자'], ['--bike', '라이딩'], ['--bike-soft', '라이딩 배경'], ['--bike-strong', '라이딩 글자'], ['--run', '러닝'], ['--run-soft', '러닝 배경'], ['--run-strong', '러닝 글자'], ['--other', '기타'], ['--other-soft', '기타 배경'], ['--other-strong', '기타 글자'], ['--rest', '휴식'], ['--rest-soft', '휴식 배경'], ['--rest-strong', '휴식 글자']] },
    { t: '생활 기록', items: [['--sleep', '수면'], ['--sleep-soft', '수면 배경'], ['--meal', '식사·보급'], ['--meal-soft', '식사 배경'], ['--weight', '체중'], ['--weight-soft', '체중 배경'], ['--commute', '이동']] },
    { t: '이동 수단 (components.css에서 추가)', items: [['--mode-ebike', '전기자전거'], ['--mode-subway', '지하철'], ['--mode-walk', '도보'], ['--mode-car', '자동차'], ['--mode-bus', '버스']] },
    { t: '상태', items: [['--warn', '경고·미실행 ✕'], ['--warn-strong', '경고 글자'], ['--unknown', '미기록 점선']] }
  ];
  function renderColors() {
    const white = [255, 255, 255], ink = toRgb(tok('--ink'));
    $('#colorGroups').innerHTML = GROUPS.map((g) => `<div class="sg-cgroup"><h3>${g.t}</h3><div class="sg-swatches">${g.items.map(([name, use]) => {
      const rgb = toRgb(`var(${name})`), rw = ratio(rgb, white), ri = ratio(rgb, ink);
      const fg = ri >= rw ? 'var(--ink)' : '#fff';
      return `<div class="sg-sw"><div class="sg-sw__chip" style="background:var(${name});color:${fg}"><span>${use}</span><span>Aa</span></div>
        <div class="sg-sw__meta"><code>${name}</code> <span class="sg-sw__hex">${hex(rgb)}</span>
          <div class="sg-cr"><span>흰 배경</span><span><em>${rw.toFixed(2)}</em> ${grade(rw)}</span></div>
          <div class="sg-cr"><span>ink 글자</span><span><em>${ri.toFixed(2)}</em> ${grade(ri)}</span></div></div></div>`;
    }).join('')}</div></div>`).join('');
  }

  /* ---------- 2. 타이포 ---------- */
  const TYPE = [
    ['--fs-display', 700, '큰 숫자 · 히어로', '7h 24m 이번 주'],
    ['--fs-h1', 700, '페이지·섹션 제목', '주간 계획 vs 실제'],
    ['--fs-h2', 700, '카드 제목', '수면 밴드 · 최근 7일'],
    ['--fs-body', 400, '본문', '라이딩이 지난주보다 40분 늘었어요. 차트 아래 한 줄 요약에 씁니다.'],
    ['--fs-small', 500, '칩·표·보조 설명', '화 07:00 수영 · 50m 풀 · 2,000m'],
    ['--fs-caption', 500, '축 라벨·출처', '출처 Garmin · 기상일 기준']
  ];
  function renderType() {
    $('#typeRows').innerHTML = TYPE.map(([v, w, use, sample]) => {
      const px = parseFloat(tok(v)) * 16;
      return `<div class="sg-type__row"><div class="sg-type__meta"><code>${v}</code><br>${tok(v)} · ${Math.round(px * 10) / 10}px · ${w}<br>${use}</div>
        <div class="sg-type__sample" style="font-size:var(${v});font-weight:${w}">${esc(sample)}</div></div>`;
    }).join('');
  }

  /* ---------- 3. 아이콘 ---------- */
  const q = (v) => (v == null ? '' : `, '${v}'`);
  const tile = (sport, sub, name) => `<div class="sg-icon">${sportBadge(sport, sub, { size: 'lg' })}<div><b>${name}</b></div><code>sportBadge('${sport}'${q(sub)})</code></div>`;
  function renderIcons() {
    $('#iconSports').innerHTML = [['swim', null, '수영'], ['bike', null, '라이딩'], ['run', null, '러닝'], ['other', null, '기타 (근력)'], ['rest', null, '휴식']].map((a) => tile(...a)).join('');
    $('#iconOther').innerHTML = [['other', '지상훈련', '지상훈련'], ['other', '필라테스', '필라테스'], ['other', '천국의계단', '계단'], ['other', '근력', '근력']].map((a) => tile(...a)).join('');
    $('#iconCommute').innerHTML = [['commute', '전기자전거', '전기자전거'], ['commute', '지하철', '지하철'], ['commute', '도보', '도보'], ['commute', '자동차', '자동차'], ['commute', null, '이동 (기타 수단)']].map((a) => tile(...a)).join('');
    $('#iconSizes').innerHTML = [
      [sportBadge('swim', null, { size: 'sm' }), 'sm 24'], [sportBadge('swim'), '기본 32'], [sportBadge('swim', null, { size: 'lg' }), 'lg 44'],
      [sportBadge('bike', null, { solid: true }), 'solid'],
      [`<span style="color:var(--run-strong);font-weight:700;font-size:var(--fs-small)">${sportIcon('run', null, { label: false })} 러닝 5.2km</span>`, '글자 옆 아이콘']
    ].map(([h, c]) => `<figure>${h}<figcaption>${c}</figcaption></figure>`).join('');
    const G = [['check', '완료'], ['swap', '변경'], ['clock', '예정'], ['hourglass', '미확인'], ['x', '미실행'], ['q', '미기록'], ['dash', '선택 안 함'], ['rest', '휴식']];
    $('#iconGlyphs').innerHTML = G.map(([k, t]) => `<div class="sg-glyph">${Cmp.icon(k)}<span>${t}<br><code>${k}</code></span></div>`).join('');
  }

  /* ---------- 4. 상태 칩 ---------- */
  // 예시 문구는 합성 데이터. 실제 화면에서는 기록 값만 넣는다
  const ST_EX = [
    ['done', { sport: 'swim', title: '수영 50m 풀 2,000m' }],
    ['cand-done', { sport: 'other', title: '천국의계단 30분' }],
    ['changed', { sport: 'run', title: '천국의계단 40분', orig: '트레드밀 러닝 40분' }],
    ['planned', { sport: 'bike', title: '실내 라이딩 60분' }],
    ['unconfirmed', { sport: 'other', title: '필라테스 19:30', note: '확인 전' }],
    ['missed', { sport: 'run', title: '이지런 30분' }],
    ['unrecorded', { sport: 'swim', title: '수영 강습' }],
    ['cand-skip', { sport: 'run', title: '짐박스 러닝' }],
    ['rest', { title: '완전 휴식' }]
  ];
  function renderStatus() {
    const head = '<div class="sg-st sg-st__head"><span>예시</span><span>규칙</span><span>사용 코드</span></div>';
    $('#statusRows').innerHTML = head + ST_EX.map(([k, o]) => {
      const st = Cmp.STATUS[k];
      const args = JSON.stringify(o).replace(/"(\w+)":/g, '$1: ').replace(/"/g, "'").replace(/,(?=[a-z]+: )/g, ', ').replace(/^\{/, '{ ').replace(/\}$/, ' }');
      return `<div class="sg-st"><div class="sg-st__ex">${statusChip(k, o)}</div>
        <div class="sg-st__rule"><b>${st.label}</b> — ${st.desc}<small>키 <code>${k}</code> · 완료율 분모 ${st.counted ? '포함' : '제외'}</small></div>
        <code>statusChip('${k}', ${args})</code></div>`;
    }).join('');
    const sports = ['swim', 'bike', 'run', 'other'];
    $('#statusMatrix').innerHTML = '<span></span>' + sports.map((s) => `<span class="h">${sportBadge(s, null, { size: 'sm' })}${Cmp.SPORT_LABEL[s]}</span>`).join('') +
      Object.keys(Cmp.STATUS).filter((k) => k !== 'rest').map((k) => `<span class="h">${Cmp.STATUS[k].label}</span>` + sports.map((s) => statusChip(k, { sport: s })).join('')).join('');
  }

  /* ---------- 5. 차트 부품 (합성 데이터) ---------- */
  const RING = [{ sport: 'swim', plan: 90, actual: 75 }, { sport: 'bike', plan: 180, actual: 200 }, { sport: 'run', plan: 120, actual: 80 }, { sport: 'other', plan: 60, actual: 30 }];
  const WEEKS = [
    ['10/6', 90, 150, 120, 40, 420], ['10/13', 100, 180, 110, 30, 420], ['10/20', 60, 120, 90, 60, 360], ['10/27', 110, 200, 130, 40, 450],
    ['11/3', 95, 210, 140, 45, 480], ['11/10', 60, 90, 60, 30, 300], ['11/17', 120, 190, 135, 50, 480], ['11/24', 75, 200, 80, 30, 420]
  ].map(([label, swim, bike, run, other, plan], i, a) => ({ label, swim, bike, run, other, plan, current: i === a.length - 1 }));
  const SLEEP = [
    { day: '월', start: '23:40', wake: '06:50', actualMin: 400 },
    { day: '화', start: '00:30', wake: '06:20', actualMin: 330 },
    { day: '수', start: null, wake: '06:40', actualMin: null },
    { day: '목', start: '23:10', wake: '07:00', actualMin: 440 },
    { day: '금', start: null, wake: null, actualMin: null },
    { day: '토', start: '01:00', wake: '08:30', actualMin: 420 },
    { day: '일', start: '23:50', wake: '07:10', actualMin: null }
  ];
  function renderCharts() {
    ringChart($('#demoRing'), RING);
    $('#ringLegend').innerHTML = RING.map((d) => `<li>${sportBadge(d.sport, null, { size: 'sm' })}<span>${Cmp.SPORT_LABEL[d.sport]}<br><small class="sg-note">${Cmp.dur(d.actual)} / 계획 ${Cmp.dur(d.plan)}</small></span><span class="v">${Math.round(d.actual / d.plan * 100)}%</span></li>`).join('');
    const PB = [['swim', 90, 75], ['bike', 180, 200], ['run', 60, null], ['other', 60, 30]];
    $('#demoPbars').innerHTML = PB.map(([s, p, a]) => `<div class="sg-pbar">${sportBadge(s, null, { size: 'sm' })}<div class="sg-pbar__top"><span>${Cmp.SPORT_LABEL[s]}</span><span>${a == null ? '미실행' : Cmp.dur(a)} / ${Cmp.dur(p)}</span></div>${planBar(p, a, { sport: s })}</div>`).join('');
    Cmp.reveal($('#demoPbars'));
    stackedBars($('#demoStack'), WEEKS, { width: 640, height: 200 });
    sparkline($('#demoSpark'), [{ label: '11/16', value: 72.4 }, { label: '11/18', value: 72.1 }, { label: '11/20', value: null }, { label: '11/23', value: 71.8 }, { label: '11/25', value: 71.9 }, { label: '11/27', value: null }], { unit: 'kg', color: 'var(--weight)', label: '체중 최근 측정' });
    // 히트맵 범례: 종목 × 4단계
    const lv = [30, 60, 90, 120];
    $('#demoHeatLegend').innerHTML = ['swim', 'bike', 'run', 'other'].map((s) => `<span>${Cmp.SPORT_LABEL[s]}</span>${lv.map((m) => heatCell({ sport: s, minutes: m })).join('')}`).join('') +
      `<div class="x"><span>${heatCell({})} 운동 없음</span><span>${heatCell({ unknown: true })} 미확인</span><span>${heatCell({ future: true })} 예정</span></div>`;
    // 4주 미니 그리드 (열 = 주, 행 = 요일)
    const pat = ['run:50', 'swim:60', '', 'bike:120', 'other:40', 'bike:150', '-',
      'run:40', 'swim:70', 'other:30', '?', 'run:45', 'bike:180', '',
      'swim:60', 'run:90', '', 'bike:90', 'other:50', 'bike:130', 'run:35',
      'swim:65', 'run:80', 'other:60', 'bike:100', '+', '+', '+'];
    const cellOf = (t, dateLbl) => t === '' || t === '-' ? heatCell({ title: `${dateLbl} 운동 없음` }) : t === '?' ? heatCell({ unknown: true, title: `${dateLbl} 기록 미확인` }) : t === '+' ? heatCell({ future: true, title: `${dateLbl} 예정` }) : heatCell({ sport: t.split(':')[0], minutes: +t.split(':')[1] });
    const days = ['월', '화', '수', '목', '금', '토', '일'];
    let g = '';
    days.forEach((d, r) => { g += `<span>${d}</span>`; for (let c = 0; c < 4; c++) g += cellOf(pat[c * 7 + r], `${c + 1}주 ${d}`); });
    $('#demoHeatGrid').innerHTML = g;
    sleepBand($('#demoSleep'), SLEEP);
  }

  /* ---------- 6. 식단 캐릭터 (meal/meal-buddy.js 그대로 사용) ---------- */
  const FACES = [
    ['great', '별 눈, 만세, 반짝이', '탄수·단백질 타이밍이 계획대로'],
    ['good', '웃는 얼굴, 엄지 척', '균형 잡힌 끼니'],
    ['okay', '무표정, 고개 갸웃', '양 부족·기록이 애매'],
    ['meh', '땀방울, 배 움켜쥠', '속 불편·보급 누락'],
    ['bad', '축 처짐, 회색', '결식·늦은 야식'],
    [null, '반투명 + 물음표', '기록 없음 (나쁨과 다름)']
  ];
  function renderBuddies() {
    const MB = window.MealBuddy;
    if (!MB) { $('#buddyFaces').innerHTML = '<p class="sg-note">meal/meal-buddy.js를 불러오지 못했습니다.</p>'; return; }
    $('#buddyFaces').innerHTML = FACES.map(([r, look, when]) => `<figure class="sg-buddy"><div class="sg-buddy__art" data-r="${r || ''}"></div>
      <b>${MB.STATE_LABEL[MB.normalize(r)]}</b><small>${look}</small><small>${when}</small><code>'${r || 'none'}'</code></figure>`).join('');
    document.querySelectorAll('#buddyFaces .sg-buddy__art').forEach((n) => window.renderMealBuddy(n, n.dataset.r || undefined));
    const P = [[['gel'], 'good', 64, '젤'], [['bottle'], 'great', 64, '물병'], [['gel', 'bottle'], 'okay', 64, '젤 + 물병'], [null, 'good', 24, '24px'], [null, 'good', 40, '40px']];
    $('#buddyProps').innerHTML = P.map(([props, r, px, cap], i) => `<figure><span class="sg-bsize" id="bp${i}" style="width:${px}px;height:${px}px"></span><figcaption>${cap}</figcaption></figure>`).join('');
    P.forEach(([props, r], i) => window.renderMealBuddy($(`#bp${i}`), r, props ? { props } : undefined));
  }

  /* ---------- 7. 모션 데모 ---------- */
  const CYCLE = ['planned', 'unconfirmed', 'done', 'changed', 'missed'];
  let cyc = 0;
  const chipOf = (i) => statusChip(CYCLE[i], { sport: 'bike', title: '실내 라이딩 60분', orig: CYCLE[i] === 'changed' ? '야외 라이딩 90분' : null });
  function renderMotion() {
    const stage = $('#motionStage');
    ringChart($('#motionRing'), RING, { animate: false, centerLabel: '이번 주' });
    $('#motionBars').innerHTML = [['run', 120, 80], ['bike', 180, 200]].map(([s, p, a]) => planBar(p, a, { sport: s })).join('');
    $('#motionChip').innerHTML = chipOf(cyc);
    if (window.renderMealBuddy) window.renderMealBuddy($('#motionBuddy'), 'great');
    Cmp.reveal(stage);
    $('#replayBtn').addEventListener('click', () => Cmp.replay(stage));
    $('#cycleBtn').addEventListener('click', () => {
      const box = $('#motionChip');
      cyc = (cyc + 1) % CYCLE.length;
      if (Cmp.reducedMotion()) { box.innerHTML = chipOf(cyc); return; }
      box.classList.add('is-out');
      setTimeout(() => { box.innerHTML = chipOf(cyc); box.classList.remove('is-out'); }, 240);
    });
  }

  /* ---------- 8. 샘플 간 불일치 목록 (후속 통일 작업용) ---------- */
  const ORIGIN = [['종목 아이콘·링·히트맵', 'dashboard'], ['완료 칩 ink 글자', 'weekly-review'], ['상태 키 이름', 'daily'], ['수면 밴드 두 겹', 'daily'],
    ['스파크라인', 'today'], ['식단 캐릭터', 'meal'], ['이동 수단 색', 'daily']];
  // [샘플, 요소, 지금 구현, 기준, 우선]
  const DIFF = [
    ['dashboard', '완료 카드 글자', '종목 색 위 흰 글자(<code>.s-done</code>) — 라이딩 2.0:1, 러닝 3.0:1', 'ink 글자 + 기호 칸 반투명 흰색 (<code>cmp-st-done</code>)', '높음'],
    ['dashboard', '미확인', '미기록(<code>.s-unknown</code>)과 같은 회색 점선·?에 글자만 "미확인"', '종목 색 점선 + 모래시계 (<code>cmp-st-unconfirmed</code>)', '높음'],
    ['weekly-review', '예정·미확인·선택 안 함 기호', '셋 다 <code>i-q</code>(?) — 미기록과 같은 기호', '<code>clock</code> · <code>hourglass</code> · <code>dash</code>', '높음'],
    ['weekly-review', '상태 도넛 색', '상태마다 별도 색(완료 mint, 미확인 meal 주황, 미실행 rest)', '도넛을 유지하면 범례에 상태 기호를 함께 두고, 미확인은 주황 대신 점선 패턴', '중간'],
    ['weekly-review', '아이콘 스프라이트', '채움형 머리·덤벨·달, 선 두께 1.8~2.6 혼재', '선 1.9 통일 아이콘 (<code>sportIcon</code>)', '중간'],
    ['weekly-review', '링', '반지름 64/50/36/22, 트랙 = 연한 배경색, 100% 초과 표시 없음', '<code>ringChart</code>: 트랙 = 종목 색 16%, 초과분은 진한 두 번째 바퀴', '중간'],
    ['weekly-review · dashboard', '상태 키', '<code>unknown</code>(미기록) · <code>cand</code> · <code>skipped</code>', '<code>unrecorded</code> · <code>cand-done</code> · <code>cand-skip</code> (<code>Cmp.normalizeStatus</code>가 별칭 처리)', '중간'],
    ['weekly-review', '변경 기호', '연필(<code>i-pencil</code>)', '교체 화살표(<code>swap</code>)', '낮음'],
    ['weekly-review', '후보 태그', '사이드바색 채움 + 흰 글자(<code>.tag-cand</code>)', '테두리형 태그(<code>.cmp-tag</code>)', '낮음'],
    ['today', '종목 아이콘', '독자 경로(수영 물결 1줄, 러닝 자세·덤벨 크기 다름)', '<code>sportIcon</code> · <code>sportBadge</code>', '중간'],
    ['today', '이동 아이콘', '기차 모양 1종(<code>i-commute</code>)으로 모든 수단 표시', '수단별 4종(전기자전거·지하철·도보·자동차)', '중간'],
    ['today', '식단 캐릭터 CSS', '<code>today.css</code>에 <code>.mb-*</code> 규칙 복사본', '<code>../meal/meal-buddy.css</code> 링크(이미 분리됨)', '중간'],
    ['today', '체중 스파크라인', '전용 인라인 SVG, 중간 결측 처리 없음', '<code>sparkline()</code> — 중간 결측은 점선, 오늘 미측정은 세로 점선', '낮음'],
    ['today', '체크리스트 칩 이름', '<code>.chip.done/partial/unknown/na</code> — 운동 상태와 같은 이름, 다른 의미', '기록 완결성 칩은 별도 이름으로 분리, 운동 상태는 <code>cmp-chip</code>', '낮음'],
    ['daily', '종목 표시', '타임라인 막대가 색과 글자만, 아이콘 없음', '레인·범례에 <code>sportIcon</code> 병기(색각 대응)', '중간'],
    ['daily', '미확인 계획', '종목 연한 채움 + ? 글리프', '채움 없음 + 종목 색 점선 + 모래시계', '중간'],
    ['daily', '이동 수단 색', '<code>--mode-*</code>가 <code>daily.css</code> 안에만 있음', '<code>components.css</code>로 승격(값 유지)', '낮음'],
    ['dashboard', '수면 밴드', '취침~기상 구간 한 겹, 6시간 미만은 보라 그라데이션', '구간(연한) + 실제 수면(진한) 두 겹, 짧은 수면은 빨간 외곽선', '중간'],
    ['dashboard', '미실행 카드', '별도 회색 <code>#E9EFED</code>, 기호 칸도 회색', '<code>--rest-soft</code> 채움 + 빨간 ✕ (<code>--warn-strong</code>)', '낮음'],
    ['meal', '종목 표시', '글자 칩 + 왼쪽 색 띠, 아이콘 없음', '<code>sportBadge(…, { size: \'sm\' })</code> + 글자', '낮음'],
    ['season', '후보 태그', '<code>::after</code> 라벤더 채움 — 기타 운동 색과 겹침', '테두리형 태그(<code>.cmp-tag</code>)', '중간'],
    ['season', '세션 표시', '글자 + 왼쪽 색 띠, 아이콘 없음', '<code>sportBadge</code> sm + 글자', '낮음'],
    ['season', '빗금 의미', '대체 대회는 45° 진녹 빗금, 변경은 135° 줄무늬 — 빗금이 두 가지 뜻', '대체 대회는 점선 외곽 등 다른 패턴 검토', '낮음'],
    ['sport-scenes', '전체', '아직 main에 없음(별도 브랜치)', '병합 후 아이콘·색·모션 규칙 점검', '보류']
  ];
  function renderDiff() {
    $('#diffOrigin').innerHTML = '<li>기준 출처</li>' + ORIGIN.map(([what, from]) => `<li>${what} ← <b>${from}</b></li>`).join('');
    const L = ['샘플', '요소', '지금', '기준', '우선'];
    $('#diffRows').innerHTML = DIFF.map((r) => `<tr data-p="${r[4]}">${r.map((c, i) => `<td data-l="${L[i]}"><div>${i === 4 ? `<span class="sg-pri p-${c}">${c}</span>` : c}</div></td>`).join('')}</tr>`).join('');
    const count = (f) => {
      const n = DIFF.filter((r) => f === 'all' || r[4] === f).length;
      const by = ['높음', '중간', '낮음'].map((p) => `${p} ${DIFF.filter((r) => r[4] === p).length}`).join(' · ');
      $('#diffCount').textContent = f === 'all' ? `전체 ${DIFF.length}건 (${by})` : `${f} ${n}건 표시 중`;
    };
    count('all');
    document.querySelectorAll('.sg-filter .sg-btn').forEach((b) => b.addEventListener('click', () => {
      const f = b.dataset.f;
      document.querySelectorAll('.sg-filter .sg-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      document.querySelectorAll('#diffRows tr').forEach((tr) => { tr.hidden = f !== 'all' && tr.dataset.p !== f; });
      count(f);
    }));
  }

  /* ---------- 움직임 줄이기 토글 (머리글·모션 절 두 버튼이 같은 상태) ---------- */
  const reduceBtns = [$('#reduceBtn'), $('#reduceBtn2')];
  const sysMq = matchMedia('(prefers-reduced-motion: reduce)');
  function syncMotion() {
    const on = document.documentElement.classList.contains('cmp-reduce');
    reduceBtns.forEach((b) => { b.setAttribute('aria-pressed', String(on)); b.querySelector('b').textContent = on ? '켜짐' : '꺼짐'; });
    $('#sysMotion').textContent = `시스템 설정(prefers-reduced-motion): ${sysMq.matches ? '줄이기 켜짐 — 모든 움직임이 최종 상태로 멈춤' : '기본'}`;
  }
  reduceBtns.forEach((b) => b.addEventListener('click', () => {
    document.documentElement.classList.toggle('cmp-reduce');
    syncMotion();
    // 켜는 순간 진행 중인 채움·카운트를 최종 상태로 맞춘다
    if (Cmp.reducedMotion()) document.querySelectorAll('#charts, #motionStage').forEach((r) => Cmp.replay(r));
  }));
  sysMq.addEventListener?.('change', syncMotion);

  renderColors();
  renderType();
  renderIcons();
  renderStatus();
  renderCharts();
  renderBuddies();
  renderMotion();
  renderDiff();
  syncMotion();
  window.SG = { $, esc };
})();
