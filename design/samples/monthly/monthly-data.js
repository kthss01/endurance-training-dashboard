/*
 * 12월 월간 캘린더용 5주 데이터 (합성 데이터, 실제 개인 기록 아님)
 *
 * 범위: 2026-11-30(월) ~ 2027-01-03(일), 시간대 Asia/Seoul. "오늘"은 2026-12-16(수) 14:30으로 가정한다.
 *  - 11/30 ~ 12/06 : 공통 데이터(window.SAMPLE)를 그대로 쓴다.
 *  - 12/07 ~ 12/16 : 이 파일에서 만든 합성 실적(불참·후보 선택·미확인·기록 누락 일부 포함).
 *  - 12/17 이후    : 12월 기본 일정으로 만든 계획만 있다(실적 없음).
 *
 * 구조는 공통 데이터와 같다(plan / workouts / sleep / meals / weight / moves). 공통 파일은 수정하지 않고
 * 복사본을 합쳐 window.MONTH로 내보낸다. 확인되지 않은 값은 null(= 미확인)로 둔다.
 */
(function (S) {
  'use strict';

  const RANGE = { start: '2026-11-30', end: '2027-01-03' };
  const TODAY = '2026-12-16';
  const NOW = '2026-12-16T14:30+09:00';
  const SAMPLE_END = S.week.end; // 공통 데이터가 끝나는 날

  // KST 날짜 문자열 더하기 (UTC로 바뀌어 하루 밀리지 않게 정오 기준)
  const addDays = (iso, n) => {
    const d = new Date(iso + 'T12:00:00+09:00');
    return new Date(d.getTime() + n * 86400000 + 9 * 3600000).toISOString().slice(0, 10);
  };
  // 0=일 … 6=토
  const weekday = iso => new Date(iso + 'T12:00:00+09:00').getUTCDay();
  const compact = iso => iso.replace(/-/g, '');
  const at = (date, hhmm) => (hhmm ? `${date}T${hhmm}+09:00` : null);

  const dates = [];
  for (let d = RANGE.start; d <= RANGE.end; d = addDays(d, 1)) dates.push(d);

  /* ── 12월 기본 일정 (운동 / 주간 루틴) ─────────────────────────────
   * 월·수·금 07:00 수영 강습 + 19:30 짐박스 러닝, 화·목 06:00 Zwift + 20:00 지상훈련(전기자전거 이동),
   * 토 08:00 기구 필라테스(+ 자유수영·롱라이드 후보), 일 자유수영·롱런 후보.
   * group [제안]: 출석률 집계용 묶음(lesson = 수영 강습, ground = 지상훈련)
   */
  const MWF = [
    { time: '07:00', sport: 'swim', title: '수영 강습', place: '강습 수영장', plannedMin: 50, kind: 'base', key: false, group: 'lesson' },
    { time: '19:30', sport: 'run', title: '짐박스 러닝', place: '짐박스', plannedMin: 40, kind: 'base', key: false }
  ];
  const TT = [
    { time: '06:00', sport: 'bike', title: 'Zwift', place: '집', plannedMin: 50, kind: 'base', key: false },
    { time: '20:00', sport: 'other', title: '지상훈련', place: '지상훈련장', plannedMin: 60, kind: 'base', key: true, group: 'ground' }
  ];
  const ROUTINE = {
    1: MWF, 3: MWF, 5: MWF, 2: TT, 4: TT,
    6: [
      { time: '08:00', sport: 'other', title: '기구 필라테스', place: '필라테스 센터', plannedMin: 50, kind: 'base', key: false },
      { time: '09:00', sport: 'swim', title: '자유수영', place: '강습 수영장', plannedMin: 110, kind: 'candidate', key: false },
      { time: '16:00', sport: 'bike', title: 'Zwift 롱라이드', place: '집', plannedMin: 90, kind: 'candidate', key: true }
    ],
    0: [
      { time: '09:00', sport: 'swim', title: '자유수영', place: '강습 수영장', plannedMin: 60, kind: 'candidate', key: false },
      { time: '15:00', sport: 'run', title: '롱런', place: '야외', plannedMin: 70, kind: 'candidate', key: true }
    ]
  };

  /* ── 12/07 ~ 12/16 합성 실적 ─────────────────────────────────────
   * 날짜 → { 계획 제목: 실적 }. 항목이 없는 후보는 "선택 안 함", 항목이 없는 기본 일정은 "미기록"이 된다.
   * a: 참석 상태, arrive/start/end: HH:mm, min: 기기 운동 분, km: 거리, hr: 평균 심박
   */
  const ACT = {
    '2026-12-07': {
      '수영 강습': { a: '참석', arrive: '06:53', start: '07:00', end: '07:50', min: 49, km: 1.9, hr: 130, src: 'Garmin', memo: '풀부이 200m × 4' },
      '짐박스 러닝': { a: '참석', arrive: '19:28', start: '19:35', end: '20:17', min: 42, km: 6.4, hr: 145, src: 'Garmin', memo: '이지런 + 스트라이드 4회' }
    },
    '2026-12-08': {
      'Zwift': { a: '참석', start: '06:04', end: '06:54', min: 50, km: 26.1, hr: 133, src: 'Strava', memo: '스윗스팟 3 × 8분' },
      '지상훈련': { a: '참석', arrive: '19:54', start: '20:00', end: '20:53', min: 53, hr: 127, src: 'Garmin', memo: '서킷 4라운드, 상체 위주' }
    },
    '2026-12-09': {
      '수영 강습': { a: '참석', arrive: '06:56', start: '07:00', end: '07:50', min: 48, km: 2.0, hr: 131, src: 'Garmin', memo: '접영 드릴 추가' },
      '짐박스 러닝': { a: '불참', memo: '컨디션 저하로 쉼', src: '수동' }
    },
    '2026-12-10': {
      'Zwift': { a: '미확인', memo: '했다고 했지만 Strava 기록 확인 전', src: '수동' },
      '지상훈련': { a: '참석', arrive: '19:57', start: '20:00', end: '20:51', min: 51, hr: 125, src: 'Garmin', memo: '코어·밸런스' }
    },
    '2026-12-11': {
      '수영 강습': { a: '참석', arrive: '06:54', start: '07:00', end: '07:50', min: 49, km: 2.05, hr: 129, src: 'Garmin', memo: '자유형 50m × 12' },
      '짐박스 러닝': { a: '참석', arrive: null, start: '19:38', end: '20:22', min: 44, km: 7.0, hr: 151, src: 'Garmin', memo: '템포 3km 포함' }
    },
    '2026-12-12': {
      '기구 필라테스': { a: '참석', arrive: '07:55', start: '08:00', end: '08:50', min: 50, src: '수동', memo: '리포머, 흉추 회전' },
      'Zwift 롱라이드': { a: '참석', start: '15:50', end: '17:32', min: 100, km: 47.3, hr: 137, src: 'Strava', memo: '그룹 라이드, 40분마다 보급' }
      // 자유수영 후보는 선택 안 함
    },
    // 12/13(일): 후보 둘 다 선택 안 함 → 쉬는 날
    '2026-12-14': {
      '수영 강습': { a: '불참', memo: '늦잠으로 불참', src: '수동' },
      '짐박스 러닝': { a: '참석', arrive: '19:25', start: '19:32', end: '20:15', min: 43, km: 6.8, hr: 144, src: 'Garmin', memo: '이지런' }
    },
    '2026-12-15': {
      'Zwift': { a: '참석', start: '06:03', end: '06:53', min: 50, km: 25.6, hr: 130, src: 'Strava', memo: '엔듀런스 Z2' },
      '지상훈련': { a: '참석', arrive: '19:56', start: '20:00', end: '20:55', min: 55, hr: 128, src: 'Garmin', memo: '하체 서킷, 런지 추가' }
    },
    '2026-12-16': {
      '수영 강습': { a: '참석', arrive: '06:55', start: '07:00', end: '07:50', min: 48, km: 1.95, hr: 132, src: 'Garmin', memo: '킥 100m × 6' }
      // 19:30 짐박스 러닝은 아직(14:30 기준) 예정
    }
  };

  // 생활 / 수면: [수면 시작 HH:mm(전날 밤이면 그 날짜), 기상 HH:mm, 실제 수면 분]. 12/13은 기록 없음
  const SLEEP = {
    '2026-12-07': ['23:10', '06:05', 392], '2026-12-08': ['23:35', '05:40', 345],
    '2026-12-09': ['22:55', '06:10', 418], '2026-12-10': ['00:20', '05:45', 310],
    '2026-12-11': ['23:05', '06:15', 410], '2026-12-12': ['23:50', '07:40', 452],
    '2026-12-14': ['00:40', '06:50', 350], '2026-12-15': ['23:20', '05:40', 368],
    '2026-12-16': ['22:45', '06:05', 418]
  };

  // 생활 / 식단: [끼니, 시각, 음식명, 평가]. 아침 기본 = 고구마·달걀·사과
  const B = '고구마 1개, 달걀 2개, 사과 1개';
  const MEALS = {
    '2026-12-07': [['아침', '07:05', B, 'great'], ['점심', '12:10', '된장찌개, 공깃밥', 'good'], ['저녁', '20:40', '닭가슴살 볶음밥', 'good']],
    '2026-12-08': [['아침', '07:15', B, 'great'], ['점심', '12:20', '제육볶음', 'okay'], ['간식', '16:00', '고구마 1개(회사)', 'good'], ['저녁', '18:35', '김밥 두 줄', 'okay']],
    '2026-12-09': [['아침', null, B, 'great'], ['점심', '12:05', '샐러드 파스타', 'good'], ['저녁', '19:30', '배달 피자', 'bad']],
    '2026-12-10': [['점심', '12:15', '순두부찌개', 'good'], ['간식', '16:10', '고구마 1개(회사)', 'good'], ['저녁', '18:40', '편의점 도시락', 'meh']],
    '2026-12-11': [['아침', '07:10', B, 'great'], ['점심', '12:00', '비빔국수', 'okay'], ['저녁', '20:35', '연어 포케', 'great']],
    '2026-12-12': [['아침', '07:20', B, 'great'], ['점심', '12:30', '쌀국수', 'good'], ['보급', '16:30', '에너지 젤 1개(25g 탄수화물)', 'good'], ['보급', '17:00', '스포츠음료 500ml(30g)', 'good'], ['저녁', '19:00', '소고기 샤브샤브', 'great']],
    '2026-12-13': [['점심', '13:10', '브런치 샌드위치', 'okay'], ['저녁', '19:20', '떡볶이, 튀김', 'meh']],
    '2026-12-14': [['아침', '08:00', '토스트, 우유', 'okay'], ['점심', '12:10', '김치볶음밥', 'okay'], ['저녁', '20:30', '현미밥, 고등어구이', 'great']],
    '2026-12-15': [['아침', '07:05', B, 'great'], ['점심', '12:20', '설렁탕', 'good'], ['간식', '16:00', '고구마 1개(회사)', 'good'], ['저녁', '18:45', '닭가슴살 샌드위치', 'good']],
    '2026-12-16': [['아침', '08:05', B, 'great'], ['점심', '12:15', '육개장', 'good']]
  };

  // 생활 / 체중 (월·수·금 기상 후 측정 계획). 12/11은 측정 안 함
  const WEIGHT = { '2026-12-07': ['06:20', 72.2], '2026-12-09': ['06:25', 72.0], '2026-12-14': ['07:05', 72.1], '2026-12-16': ['06:20', 71.8] };

  const HOLIDAYS = { '2026-12-25': '성탄절', '2027-01-01': '신정' };

  /* ── 합치기 ──────────────────────────────────────────────────── */
  const clone = o => JSON.parse(JSON.stringify(o));
  const plan = [], workouts = [], sleep = [], meals = [], weight = [], moves = [];

  // 공통 데이터 1주는 그대로 + 출석률 묶음만 덧붙인다
  S.plan.forEach(p => {
    const q = clone(p);
    if (p.title === '수영 강습') q.group = 'lesson';
    if (p.title === '지상훈련') q.group = 'ground';
    plan.push(q);
  });
  workouts.push(...clone(S.workouts));
  sleep.push(...clone(S.sleep));
  meals.push(...clone(S.meals));
  weight.push(...clone(S.weight));
  moves.push(...clone(S.moves));

  dates.filter(d => d > SAMPLE_END).forEach(date => {
    const acts = ACT[date] || {};
    const counter = {};
    ROUTINE[weekday(date)].forEach(r => {
      const p = Object.assign({ date }, r, { workoutId: null });
      const act = acts[r.title];
      if (act) {
        counter[r.sport] = (counter[r.sport] || 0) + 1;
        const id = `W-${compact(date)}-${r.sport}-${counter[r.sport]}`;
        p.workoutId = id;
        const done = act.a === '참석';
        workouts.push({
          id, date, sport: r.sport, name: r.title, place: r.place, attendance: act.a,
          arrive: done ? at(date, act.arrive) : null, start: done ? at(date, act.start) : null, end: done ? at(date, act.end) : null,
          memo: act.memo || '', deviceMin: act.min ?? null, distanceKm: act.km ?? null, avgHr: act.hr ?? null,
          source: act.src || '수동', sourceId: done && act.src !== '수동' ? `${act.src.toLowerCase()}-m${compact(date).slice(4)}${r.sport[0]}` : null
        });
        // 화·목 지상훈련은 전기자전거로 이동 (출퇴근 문서와 겹치지 않는 구간만)
        if (done && r.group === 'ground') {
          moves.push(
            { date, workoutId: id, purpose: '지상훈련', mode: '전기자전거', from: '회사', to: '지상훈련장', km: 14.0, trip: '편도', depart: '18:45', arrive: act.arrive },
            { date, workoutId: id, purpose: '귀가', mode: '전기자전거', from: '지상훈련장', to: '집', km: 13.5, trip: '편도', depart: '21:00', arrive: '21:55' }
          );
        }
      }
      plan.push(p);
    });

    const sl = SLEEP[date];
    if (sl) {
      const startDate = sl[0] >= '12:00' ? addDays(date, -1) : date;
      sleep.push({ wakeDate: date, start: at(startDate, sl[0]), wake: at(date, sl[1]), actualMin: sl[2], source: 'Garmin' });
    }
    (MEALS[date] || []).forEach(([meal, time, food, rating]) => {
      const row = { date, time, meal, food, photo: null, rating };
      if (food === B) row.preset = '아침 기본';
      if (meal === '보급') { row.carbsG = /25g/.test(food) ? 25 : 30; row.workoutId = plan.find(p => p.date === date && p.title === 'Zwift 롱라이드')?.workoutId || null; }
      meals.push(row);
    });
    if (WEIGHT[date]) weight.push({ date, time: WEIGHT[date][0], kg: WEIGHT[date][1] });
  });

  window.MONTH = {
    range: RANGE, today: TODAY, now: NOW, monthLabel: '2026년 12월', timezone: 'Asia/Seoul',
    dates, holidays: HOLIDAYS, addDays, weekday,
    plan, workouts, sleep, meals, weight, moves
  };
})(window.SAMPLE);
