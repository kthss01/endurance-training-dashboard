/*
 * 디자인 샘플 공통 데이터 (합성 데이터, 실제 개인 기록 아님)
 *
 * - 구조는 docs/OPERATIONS.md "고정 스키마"를 따른다. 키는 영어, 주석에 스키마 열 이름을 적었다.
 * - 기준 주: 2026-11-30(월) ~ 2026-12-06(일), 시간대 Asia/Seoul.
 * - 일시는 ISO 8601(+09:00)로 저장한다. 확인되지 않은 값은 null(= 미확인)이다.
 * - "[제안]" 표시는 운영 기준에 아직 없는 필드로, 시각화를 위해 디자인 쪽에서 제안하는 값이다.
 */
window.SAMPLE = {
  week: { start: '2026-11-30', end: '2026-12-06', label: '11월 30일 – 12월 6일', isoWeek: 49, timezone: 'Asia/Seoul' },

  // 운동 / 주간 루틴: 요일, 예정 시각, 강습명
  routine: [
    { weekday: '월', time: '06:30', name: '수영 강습(중급)' },
    { weekday: '수', time: '06:30', name: '수영 강습(중급)' },
    { weekday: '금', time: '06:30', name: '수영 강습(중급)' }
  ],

  // [제안] 주간 계획 세션 — 계획 vs 실제 비교용. workoutId로 실제 운동과 연결
  plan: [
    { date: '2026-11-30', sport: 'swim', title: '수영 강습', plannedMin: 50, key: false, workoutId: 'W-20261130-swim-1' },
    { date: '2026-12-01', sport: 'run', title: '이지 러닝', plannedMin: 40, key: false, workoutId: 'W-20261201-run-1' },
    { date: '2026-12-02', sport: 'swim', title: '수영 강습', plannedMin: 50, key: false, workoutId: 'W-20261202-swim-1' },
    { date: '2026-12-03', sport: 'bike', title: '스위트스팟(실내)', plannedMin: 60, key: true, workoutId: 'W-20261203-bike-1' },
    { date: '2026-12-03', sport: 'run', title: '템포 러닝', plannedMin: 45, key: true, workoutId: null },
    { date: '2026-12-04', sport: 'swim', title: '수영 강습', plannedMin: 50, key: false, workoutId: 'W-20261204-swim-1' },
    { date: '2026-12-05', sport: 'bike', title: '지구력 라이딩 Z2', plannedMin: 150, key: true, workoutId: 'W-20261205-bike-1' },
    { date: '2026-12-06', sport: 'run', title: '롱런', plannedMin: 80, key: true, workoutId: 'W-20261206-run-1' },
    { date: '2026-12-06', sport: 'other', title: '코어 근력', plannedMin: 30, key: false, workoutId: 'W-20261206-other-1' }
  ],

  /*
   * 운동 / 운동: 운동 ID, 날짜, 종목, 강습명 또는 운동명, 참석 상태, 장소 도착, 운동 시작, 운동 종료,
   *             메모, 기기 운동 분, 거리, 평균 심박, 출처, 원본 활동 ID 또는 링크
   * sport: swim | bike | run | other,  attendance: 참석 | 불참 | 예정 | 미확인
   */
  workouts: [
    { id: 'W-20261130-swim-1', date: '2026-11-30', sport: 'swim', name: '수영 강습(중급)', attendance: '참석',
      arrive: '2026-11-30T06:18+09:00', start: '2026-11-30T06:30+09:00', end: '2026-11-30T07:20+09:00',
      memo: '킥판 드릴 위주, 마지막 200m 연속', deviceMin: 47, distanceKm: 1.8, avgHr: 128, source: 'Garmin', sourceId: 'garmin-a1001',
      poolLengthM: 25, pacePer100m: '2:36', zones: [12, 22, 10, 3, 0] /* [제안] Z1~Z5 분 */ },
    { id: 'W-20261201-run-1', date: '2026-12-01', sport: 'run', name: '이지 러닝', attendance: '참석',
      arrive: null, start: '2026-12-01T19:35+09:00', end: '2026-12-01T20:17+09:00',
      memo: '한강 산책로, 가볍게', deviceMin: 42, distanceKm: 6.4, avgHr: 141, source: 'Strava', sourceId: 'strava-9001',
      pacePerKm: '6:33', elevationM: 18, zones: [8, 30, 4, 0, 0] },
    { id: 'W-20261202-swim-1', date: '2026-12-02', sport: 'swim', name: '수영 강습(중급)', attendance: '참석',
      arrive: '2026-12-02T06:24+09:00', start: '2026-12-02T06:30+09:00', end: '2026-12-02T07:20+09:00',
      memo: '자유형 100m × 8, 호흡 편함', deviceMin: 48, distanceKm: 1.95, avgHr: 132, source: 'Garmin', sourceId: 'garmin-a1002',
      poolLengthM: 25, pacePer100m: '2:28', zones: [10, 20, 14, 4, 0] },
    { id: 'W-20261203-bike-1', date: '2026-12-03', sport: 'bike', name: '스위트스팟(실내)', attendance: '참석',
      arrive: null, start: '2026-12-03T20:00+09:00', end: '2026-12-03T21:02+09:00',
      memo: '3 × 12분 스위트스팟, 마지막 세트 힘듦', deviceMin: 62, distanceKm: 31.5, avgHr: 148, source: 'Strava', sourceId: 'strava-9002',
      indoor: true, avgPowerW: 182, avgSpeedKmh: 30.5, elevationM: 0, zones: [10, 14, 34, 4, 0],
      powerSeries: [120, 140, 205, 210, 208, 150, 212, 215, 210, 150, 214, 218, 205, 130, 110] /* [제안] 4분 간격 평균 파워 */ },
    { id: 'W-20261204-swim-1', date: '2026-12-04', sport: 'swim', name: '수영 강습(중급)', attendance: '불참',
      arrive: null, start: null, end: null,
      memo: '늦잠으로 불참', deviceMin: null, distanceKm: null, avgHr: null, source: '수동', sourceId: null },
    { id: 'W-20261205-bike-1', date: '2026-12-05', sport: 'bike', name: '지구력 라이딩 Z2', attendance: '참석',
      arrive: null, start: '2026-12-05T07:40+09:00', end: '2026-12-05T10:32+09:00',
      memo: '북한강 자전거길 왕복, 1시간마다 젤', deviceMin: 164, distanceKm: 72.4, avgHr: 136, source: 'Garmin', sourceId: 'garmin-a1003',
      indoor: false, avgPowerW: 158, avgSpeedKmh: 26.5, elevationM: 640, zones: [30, 108, 22, 4, 0],
      elevationProfile: [40, 42, 55, 80, 120, 160, 140, 110, 90, 130, 210, 180, 120, 90, 70, 60, 45, 40] /* [제안] 고도(m) 샘플 */ },
    { id: 'W-20261206-run-1', date: '2026-12-06', sport: 'run', name: '롱런', attendance: '참석',
      arrive: null, start: '2026-12-06T08:10+09:00', end: '2026-12-06T09:31+09:00',
      memo: '마지막 3km 빌드업, 종아리 살짝 뻐근', deviceMin: 81, distanceKm: 12.6, avgHr: 149, source: 'Garmin', sourceId: 'garmin-a1004',
      pacePerKm: '6:26', elevationM: 64, zones: [6, 52, 18, 5, 0] },
    { id: 'W-20261206-other-1', date: '2026-12-06', sport: 'other', subType: '근력', name: '코어 근력', attendance: '참석',
      arrive: null, start: '2026-12-06T17:00+09:00', end: '2026-12-06T17:28+09:00',
      memo: '플랭크·데드버그·브릿지 3세트', deviceMin: 28, distanceKm: null, avgHr: 104, source: '수동', sourceId: null, sets: 9 }
  ],

  // 생활 / 수면: 기상일, 수면 시작 일시, 기상 일시, 실제 수면 분, 출처 (기상일 기준으로 표시)
  sleep: [
    { wakeDate: '2026-11-30', start: '2026-11-29T23:05+09:00', wake: '2026-11-30T05:55+09:00', actualMin: 388, source: 'Garmin' },
    { wakeDate: '2026-12-01', start: '2026-11-30T23:40+09:00', wake: '2026-12-01T07:10+09:00', actualMin: 428, source: 'Garmin' },
    { wakeDate: '2026-12-02', start: '2026-12-02T00:35+09:00', wake: '2026-12-02T05:55+09:00', actualMin: 301, source: 'Garmin' },
    { wakeDate: '2026-12-03', start: '2026-12-02T22:50+09:00', wake: '2026-12-03T06:50+09:00', actualMin: 455, source: 'Garmin' },
    { wakeDate: '2026-12-04', start: '2026-12-03T23:55+09:00', wake: '2026-12-04T07:20+09:00', actualMin: 418, source: 'Garmin' },
    { wakeDate: '2026-12-05', start: '2026-12-04T23:30+09:00', wake: '2026-12-05T06:40+09:00', actualMin: 409, source: 'Garmin' },
    { wakeDate: '2026-12-06', start: null, wake: '2026-12-06T07:05+09:00', actualMin: null, source: '수동' } // 기기 미착용: 기상 시각만
  ],

  /*
   * 생활 / 식단: 날짜, 시각, 끼니, 음식명, 사진 링크
   * meal: 아침 | 점심 | 저녁 | 간식 | 보급
   * rating [제안]: great | good | okay | meh | bad  (없으면 미평가) — 판정 주체는 기록 쪽에서 결정
   */
  meals: [
    { date: '2026-11-30', time: null, meal: '아침', food: '바나나, 두유', photo: null, rating: 'good' },
    { date: '2026-11-30', time: '12:10', meal: '점심', food: '제육덮밥, 미역국', photo: null, rating: 'good' },
    { date: '2026-11-30', time: '19:50', meal: '저녁', food: '닭가슴살 샐러드, 고구마', photo: null, rating: 'great' },
    { date: '2026-12-01', time: '07:40', meal: '아침', food: '오트밀, 달걀 2개', photo: null, rating: 'great' },
    { date: '2026-12-01', time: '12:20', meal: '점심', food: '돈가스, 우동', photo: null, rating: 'meh' },
    { date: '2026-12-01', time: '21:00', meal: '저녁', food: '연어 포케', photo: null, rating: 'good' },
    { date: '2026-12-02', time: '12:05', meal: '점심', food: '김치찌개, 공깃밥', photo: null, rating: 'okay' },
    { date: '2026-12-02', time: '23:10', meal: '간식', food: '라면', photo: null, rating: 'bad' },
    { date: '2026-12-03', time: '07:30', meal: '아침', food: '그릭요거트, 그래놀라', photo: null, rating: 'good' },
    { date: '2026-12-03', time: '12:15', meal: '점심', food: '비빔밥', photo: null, rating: 'great' },
    { date: '2026-12-03', time: '18:30', meal: '저녁', food: '파스타(토마토)', photo: null, rating: 'good' },
    { date: '2026-12-04', time: '12:30', meal: '점심', food: '햄버거 세트', photo: null, rating: 'meh' },
    { date: '2026-12-04', time: '19:40', meal: '저녁', food: '삼겹살, 된장찌개', photo: null, rating: 'okay' },
    { date: '2026-12-05', time: '06:50', meal: '아침', food: '식빵 2장, 땅콩버터, 바나나', photo: null, rating: 'great' },
    { date: '2026-12-05', time: '08:40', meal: '보급', food: '에너지 젤 1개(25g 탄수화물)', photo: null, rating: 'good', carbsG: 25, workoutId: 'W-20261205-bike-1', gut: '편안' },
    { date: '2026-12-05', time: '09:40', meal: '보급', food: '에너지 젤 1개 + 스포츠음료 500ml(55g)', photo: null, rating: 'great', carbsG: 55, workoutId: 'W-20261205-bike-1', gut: '편안' },
    { date: '2026-12-05', time: '12:00', meal: '점심', food: '국밥', photo: null, rating: 'good' },
    { date: '2026-12-05', time: '19:00', meal: '저녁', food: '치킨 반 마리', photo: null, rating: 'meh' },
    { date: '2026-12-06', time: '07:20', meal: '아침', food: '베이글, 바나나', photo: null, rating: 'good' },
    { date: '2026-12-06', time: '08:55', meal: '보급', food: '에너지 젤 1개(25g)', photo: null, rating: 'meh', carbsG: 25, workoutId: 'W-20261206-run-1', gut: '약간 더부룩' },
    { date: '2026-12-06', time: '12:40', meal: '점심', food: '냉면, 만두', photo: null, rating: 'okay' }
  ],

  // 생활 / 체중: 날짜, 시각, 체중 kg
  weight: [
    { date: '2026-11-30', time: '06:00', kg: 72.4 },
    { date: '2026-12-02', time: '06:00', kg: 72.1 },
    { date: '2026-12-04', time: '07:25', kg: 72.3 },
    { date: '2026-12-06', time: '07:10', kg: 71.8 }
  ],

  // 출퇴근 문서: 날짜, 집 출발, 회사 도착, 회사 출발, 집 도착, 수단, 거리 km, 편도/왕복 (업무 내용은 포함하지 않음)
  commute: [
    { date: '2026-11-30', leaveHome: '07:45', arriveOffice: '08:40', leaveOffice: '18:40', arriveHome: '19:30', mode: '지하철', km: 25.0, trip: '왕복' },
    { date: '2026-12-01', leaveHome: '08:10', arriveOffice: '09:05', leaveOffice: '18:30', arriveHome: '19:20', mode: '지하철', km: 25.0, trip: '왕복' },
    { date: '2026-12-02', leaveHome: '07:50', arriveOffice: '08:45', leaveOffice: '19:10', arriveHome: '20:05', mode: '지하철', km: 25.0, trip: '왕복' },
    { date: '2026-12-03', leaveHome: '07:30', arriveOffice: '08:20', leaveOffice: '18:00', arriveHome: '18:55', mode: '자전거', km: 26.0, trip: '왕복' },
    { date: '2026-12-04', leaveHome: '08:20', arriveOffice: null, leaveOffice: '18:30', arriveHome: '19:25', mode: '지하철', km: 25.0, trip: '왕복' } // 회사 도착 미확인
  ],

  // 운동 / 이동: 날짜, 관련 운동 ID, 목적, 수단, 출발, 도착, 거리 km, 편도/왕복
  moves: [
    { date: '2026-11-30', workoutId: 'W-20261130-swim-1', purpose: '수영장', mode: '도보', from: '집', to: '수영장', km: 1.2, trip: '왕복' },
    { date: '2026-12-02', workoutId: 'W-20261202-swim-1', purpose: '수영장', mode: '도보', from: '집', to: '수영장', km: 1.2, trip: '왕복' }
  ],

  // 운동 / 일정: 시작일, 종료일, 유형, 제목, 링크
  events: [
    { start: '2027-03-28', end: '2027-03-28', type: '대회', title: '나주 SUB10 하프 듀애슬론', link: null },
    { start: '2027-05-02', end: '2027-05-02', type: '대회', title: '나주 SUB10 113 미들', link: null },
    { start: '2027-05-30', end: '2027-05-30', type: '대회', title: '군산–새만금 T100', link: null },
    { start: '2027-06-11', end: '2027-06-13', type: '대회', title: '고성 70.3 (대체 후보)', link: null }
  ],

  // 운동 / 주간 점검: 주 시작일, 확인한 패턴, 다음 주 조정 사항
  weeklyReview: {
    weekStart: '2026-11-30',
    patterns: [
      '수요일 수면 5시간 미만 → 금요일 강습 불참으로 이어짐',
      '토요일 라이딩 시간당 탄수화물 약 30g으로 목표(60g)보다 낮음',
      '목요일 템포 러닝은 실내 라이딩 후 생략'
    ],
    adjustments: [
      '강습 전날은 23시 30분 이전 취침',
      '장거리 라이딩 보급을 45분 간격으로 앞당김'
    ]
  },

  // [제안] 최근 8주 집계 — 추세 차트용 (주 시작일 기준, 분/㎞). 마지막 항목이 기준 주
  history: [
    { weekStart: '2026-10-12', swimMin: 95,  bikeMin: 150, runMin: 110, otherMin: 30, swimKm: 3.6, bikeKm: 62,  runKm: 16.5, sleepAvgMin: 402, weightAvg: 73.4, sessions: 7, plannedSessions: 8 },
    { weekStart: '2026-10-19', swimMin: 140, bikeMin: 180, runMin: 95,  otherMin: 0,  swimKm: 5.4, bikeKm: 75,  runKm: 14.2, sleepAvgMin: 395, weightAvg: 73.1, sessions: 7, plannedSessions: 8 },
    { weekStart: '2026-10-26', swimMin: 145, bikeMin: 120, runMin: 130, otherMin: 30, swimKm: 5.6, bikeKm: 48,  runKm: 19.8, sleepAvgMin: 410, weightAvg: 73.0, sessions: 8, plannedSessions: 8 },
    { weekStart: '2026-11-02', swimMin: 100, bikeMin: 210, runMin: 130, otherMin: 0,  swimKm: 3.8, bikeKm: 88,  runKm: 19.0, sleepAvgMin: 388, weightAvg: 72.9, sessions: 7, plannedSessions: 9 },
    { weekStart: '2026-11-09', swimMin: 150, bikeMin: 250, runMin: 115, otherMin: 30, swimKm: 5.8, bikeKm: 102, runKm: 17.4, sleepAvgMin: 415, weightAvg: 72.8, sessions: 9, plannedSessions: 9 },
    { weekStart: '2026-11-16', swimMin: 145, bikeMin: 235, runMin: 155, otherMin: 0,  swimKm: 5.7, bikeKm: 95,  runKm: 23.1, sleepAvgMin: 408, weightAvg: 72.6, sessions: 8, plannedSessions: 9 },
    { weekStart: '2026-11-23', swimMin: 125, bikeMin: 220, runMin: 120, otherMin: 30, swimKm: 5.3, bikeKm: 90,  runKm: 18.0, sleepAvgMin: 444, weightAvg: 72.5, sessions: 7, plannedSessions: 8 },
    { weekStart: '2026-11-30', swimMin: 95,  bikeMin: 226, runMin: 123, otherMin: 28, swimKm: 3.75, bikeKm: 103.9, runKm: 19.0, sleepAvgMin: 400, weightAvg: 72.15, sessions: 7, plannedSessions: 9 }
  ],

  // [제안] 연간 히트맵용: 최근 12주 날짜별 주 종목과 분 (생성 함수로 채움)
  get yearHeat() {
    const sports = ['swim', 'bike', 'run', 'other', null];
    const out = [];
    const end = new Date('2026-12-06T00:00:00+09:00');
    for (let i = 83; i >= 0; i--) {
      // KST 날짜 문자열 (UTC 변환으로 하루 밀리지 않게 +9시간)
      const date = new Date(end.getTime() - i * 86400000 + 9 * 3600000).toISOString().slice(0, 10);
      const dd = Number(date.slice(8)), mm = Number(date.slice(5, 7));
      const seed = (dd * 7 + mm * 13) % 10;
      const sport = sports[seed % 5];
      out.push({ date, sport, minutes: sport ? 30 + seed * 12 : 0 });
    }
    return out;
  }
};

/* 공통 유틸 — 샘플 페이지에서 자유롭게 사용 */
window.SAMPLE_UTIL = {
  sportLabel: { swim: '수영', bike: '라이딩', run: '러닝', other: '기타', rest: '휴식' },
  ratingLabel: { great: '아주 좋음', good: '좋음', okay: '보통', meh: '아쉬움', bad: '나쁨' },
  // "HH:mm" 표시 (ISO 일시 또는 HH:mm 모두 허용, null이면 '미확인')
  hhmm(v) { if (!v) return '미확인'; const m = String(v).match(/T?(\d{2}:\d{2})/); return m ? m[1] : v; },
  // 분 → "1h 05m"
  dur(min) { if (min == null) return '–'; const h = Math.floor(min / 60), m = min % 60; return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; },
  weekDates(start = window.SAMPLE.week.start) {
    const base = new Date(start + 'T00:00:00+09:00');
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base.getTime() + i * 86400000);
      const iso = new Date(d.getTime() + 9 * 3600000).toISOString().slice(0, 10);
      return { date: iso, day: '월화수목금토일'[i], dayNum: Number(iso.slice(8)) };
    });
  }
};
