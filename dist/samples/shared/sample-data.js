/*
 * 디자인 샘플 공통 데이터 (합성 데이터, 실제 개인 기록 아님)
 *
 * - 구조는 docs/OPERATIONS.md "고정 스키마"를 따른다. 키는 영어, 주석에 스키마 열 이름을 적었다.
 * - 주간 패턴은 docs/DESIGN.md "2026년 12월 운동 계획과 기록 방향"(Codex 작성)의 기본 일정을 본떴다.
 *   장소명은 실제 이름 대신 일반 명칭(강습 수영장, 짐박스 등)으로 바꿨다.
 * - 기준 주: 2026-11-30(월) ~ 2026-12-06(일), 시간대 Asia/Seoul.
 * - 일시는 ISO 8601(+09:00)로 저장한다. 확인되지 않은 값은 null(= 미확인)이다.
 * - "[제안]" 표시는 운영 기준에 아직 없는 필드로, 시각화를 위해 디자인 쪽에서 제안하는 값이다.
 */
window.SAMPLE = {
  week: { start: '2026-11-30', end: '2026-12-06', label: '11월 30일 – 12월 6일', isoWeek: 49, timezone: 'Asia/Seoul' },

  // 운동 / 주간 루틴: 요일, 예정 시각, 강습명 (12월 기본 일정)
  routine: [
    { weekday: '월', time: '07:00', name: '수영 강습' },
    { weekday: '월', time: '19:30', name: '짐박스 러닝' },
    { weekday: '화', time: '06:00', name: 'Zwift' },
    { weekday: '화', time: '20:00', name: '지상훈련' },
    { weekday: '수', time: '07:00', name: '수영 강습' },
    { weekday: '수', time: '19:30', name: '짐박스 러닝' },
    { weekday: '목', time: '06:00', name: 'Zwift' },
    { weekday: '목', time: '20:00', name: '지상훈련' },
    { weekday: '금', time: '07:00', name: '수영 강습' },
    { weekday: '금', time: '19:30', name: '짐박스 러닝' },
    { weekday: '토', time: '08:00', name: '기구 필라테스' }
  ],

  /*
   * [제안] 주간 계획 세션 — 계획 vs 실제 비교용. workoutId로 실제 운동과 연결
   * kind: base(기본 일정) | change(그 주 변경) | candidate(선택 후보)
   * candidate는 하지 않아도 "미실행"이 아니라 "선택 안 함"으로 표시한다.
   */
  plan: [
    { date: '2026-11-30', time: '07:00', sport: 'swim', title: '수영 강습', place: '강습 수영장', plannedMin: 50, kind: 'base', key: false, workoutId: 'W-20261130-swim-1' },
    { date: '2026-11-30', time: '19:30', sport: 'run', title: '짐박스 러닝', place: '짐박스', plannedMin: 40, kind: 'base', key: false, workoutId: 'W-20261130-run-1' },
    { date: '2026-12-01', time: '06:00', sport: 'bike', title: 'Zwift', place: '집', plannedMin: 50, kind: 'base', key: false, workoutId: 'W-20261201-bike-1' },
    { date: '2026-12-01', time: '20:00', sport: 'other', title: '지상훈련', place: '지상훈련장', plannedMin: 60, kind: 'base', key: true, workoutId: 'W-20261201-other-1' },
    { date: '2026-12-02', time: '07:00', sport: 'swim', title: '수영 강습', place: '강습 수영장', plannedMin: 50, kind: 'base', key: false, workoutId: 'W-20261202-swim-1' },
    { date: '2026-12-02', time: '19:30', sport: 'run', title: '짐박스 러닝', place: '짐박스', plannedMin: 40, kind: 'change', key: false, workoutId: null, note: '천국의계단으로 변경' },
    { date: '2026-12-02', time: '19:30', sport: 'other', title: '천국의계단', place: '짐박스', plannedMin: 20, kind: 'candidate', key: false, workoutId: 'W-20261202-other-1' },
    { date: '2026-12-02', time: '20:00', sport: 'bike', title: 'Zwift', place: '집', plannedMin: 40, kind: 'candidate', key: false, workoutId: null },
    { date: '2026-12-03', time: '06:00', sport: 'bike', title: 'Zwift', place: '집', plannedMin: 50, kind: 'base', key: false, workoutId: null },
    { date: '2026-12-03', time: '20:00', sport: 'other', title: '지상훈련', place: '지상훈련장', plannedMin: 60, kind: 'base', key: true, workoutId: 'W-20261203-other-1' },
    { date: '2026-12-04', time: '07:00', sport: 'swim', title: '수영 강습', place: '강습 수영장', plannedMin: 50, kind: 'base', key: false, workoutId: 'W-20261204-swim-1' },
    { date: '2026-12-04', time: '19:30', sport: 'run', title: '짐박스 러닝', place: '짐박스', plannedMin: 40, kind: 'base', key: false, workoutId: 'W-20261204-run-1' },
    { date: '2026-12-05', time: '08:00', sport: 'other', title: '기구 필라테스', place: '필라테스 센터', plannedMin: 50, kind: 'base', key: false, workoutId: 'W-20261205-other-1' },
    { date: '2026-12-05', time: '09:00', sport: 'swim', title: '자유수영', place: '강습 수영장', plannedMin: 110, kind: 'candidate', key: false, workoutId: 'W-20261205-swim-1' },
    { date: '2026-12-05', time: '16:00', sport: 'bike', title: 'Zwift 롱라이드', place: '집', plannedMin: 90, kind: 'candidate', key: true, workoutId: 'W-20261205-bike-1' },
    { date: '2026-12-06', time: '09:00', sport: 'swim', title: '50m 오리발 자유수영', place: '50m 수영장', plannedMin: 60, kind: 'candidate', key: false, workoutId: 'W-20261206-swim-1' },
    { date: '2026-12-06', time: '15:00', sport: 'run', title: '롱런', place: '야외', plannedMin: 70, kind: 'candidate', key: true, workoutId: 'W-20261206-run-1' }
  ],

  /*
   * 운동 / 운동: 운동 ID, 날짜, 종목, 강습명 또는 운동명, 참석 상태, 장소 도착, 운동 시작, 운동 종료,
   *             메모, 기기 운동 분, 거리, 평균 심박, 출처, 원본 활동 ID 또는 링크
   * sport: swim | bike | run | other,  attendance: 참석 | 불참 | 예정 | 미확인
   * place [제안]: 장소명(같은 종목이라도 장소로 구별 — 기존 헬스장 vs 짐박스 등)
   */
  workouts: [
    { id: 'W-20261130-swim-1', date: '2026-11-30', sport: 'swim', name: '수영 강습', place: '강습 수영장', attendance: '참석',
      arrive: '2026-11-30T06:52+09:00', start: '2026-11-30T07:00+09:00', end: '2026-11-30T07:50+09:00',
      memo: '킥판 드릴 위주, 마지막 200m 연속', deviceMin: 47, distanceKm: 1.8, avgHr: 128, source: 'Garmin', sourceId: 'garmin-a1001',
      poolLengthM: 25, pacePer100m: '2:36', zones: [12, 22, 10, 3, 0] /* [제안] Z1~Z5 분 */ },
    { id: 'W-20261130-run-1', date: '2026-11-30', sport: 'run', name: '짐박스 러닝', place: '짐박스', attendance: '참석',
      arrive: '2026-11-30T19:24+09:00', start: '2026-11-30T19:32+09:00', end: '2026-11-30T20:12+09:00',
      memo: '트레드밀 이지런', deviceMin: 40, distanceKm: 6.1, avgHr: 142, source: 'Garmin', sourceId: 'garmin-a1002',
      indoor: true, pacePerKm: '6:33', elevationM: 0, zones: [6, 30, 4, 0, 0] },
    { id: 'W-20261201-bike-1', date: '2026-12-01', sport: 'bike', name: 'Zwift', place: '집', attendance: '참석',
      arrive: null, start: '2026-12-01T06:05+09:00', end: '2026-12-01T06:55+09:00',
      memo: '엔듀런스 Z2', deviceMin: 50, distanceKm: 24.8, avgHr: 131, source: 'Strava', sourceId: 'strava-9001',
      indoor: true, avgPowerW: 150, avgSpeedKmh: 29.8, elevationM: 210, zones: [8, 38, 4, 0, 0],
      powerSeries: [110, 140, 150, 152, 155, 150, 148, 152, 150, 156, 150, 120] /* [제안] 4분 간격 평균 파워 */ },
    { id: 'W-20261201-other-1', date: '2026-12-01', sport: 'other', subType: '지상훈련', name: '지상훈련', place: '지상훈련장', attendance: '참석',
      arrive: '2026-12-01T19:55+09:00', start: '2026-12-01T20:00+09:00', end: '2026-12-01T20:52+09:00',
      memo: '서킷 4라운드, 하체 위주', deviceMin: 52, distanceKm: null, avgHr: 126, source: 'Garmin', sourceId: 'garmin-a1003', sets: 12 },
    { id: 'W-20261202-swim-1', date: '2026-12-02', sport: 'swim', name: '수영 강습', place: '강습 수영장', attendance: '참석',
      arrive: '2026-12-02T06:55+09:00', start: '2026-12-02T07:00+09:00', end: '2026-12-02T07:50+09:00',
      memo: '자유형 100m × 8, 호흡 편함', deviceMin: 48, distanceKm: 1.95, avgHr: 132, source: 'Garmin', sourceId: 'garmin-a1004',
      poolLengthM: 25, pacePer100m: '2:28', zones: [10, 20, 14, 4, 0] },
    { id: 'W-20261202-other-1', date: '2026-12-02', sport: 'other', subType: '계단', name: '천국의계단', place: '짐박스', attendance: '참석',
      arrive: '2026-12-02T19:30+09:00', start: '2026-12-02T19:38+09:00', end: '2026-12-02T19:58+09:00',
      memo: '러닝 대신 계단 20분', deviceMin: 20, distanceKm: null, avgHr: 150, source: 'Garmin', sourceId: 'garmin-a1005', sets: null,
      zones: [2, 6, 10, 2, 0] },
    { id: 'W-20261203-other-1', date: '2026-12-03', sport: 'other', subType: '지상훈련', name: '지상훈련', place: '지상훈련장', attendance: '참석',
      arrive: '2026-12-03T19:58+09:00', start: '2026-12-03T20:00+09:00', end: '2026-12-03T20:50+09:00',
      memo: '코어·밸런스, 마지막 라운드 힘듦', deviceMin: 50, distanceKm: null, avgHr: 124, source: 'Garmin', sourceId: 'garmin-a1006', sets: 12 },
    { id: 'W-20261204-swim-1', date: '2026-12-04', sport: 'swim', name: '수영 강습', place: '강습 수영장', attendance: '불참',
      arrive: null, start: null, end: null,
      memo: '늦잠으로 불참', deviceMin: null, distanceKm: null, avgHr: null, source: '수동', sourceId: null },
    { id: 'W-20261204-run-1', date: '2026-12-04', sport: 'run', name: '짐박스 러닝', place: '짐박스', attendance: '참석',
      arrive: null, start: '2026-12-04T19:40+09:00', end: '2026-12-04T20:25+09:00',
      memo: '템포 2km 포함', deviceMin: 45, distanceKm: 7.2, avgHr: 152, source: 'Garmin', sourceId: 'garmin-a1007',
      indoor: true, pacePerKm: '6:15', elevationM: 0, zones: [4, 22, 14, 5, 0] },
    { id: 'W-20261205-other-1', date: '2026-12-05', sport: 'other', subType: '필라테스', name: '기구 필라테스', place: '필라테스 센터', attendance: '참석',
      arrive: '2026-12-05T07:54+09:00', start: '2026-12-05T08:00+09:00', end: '2026-12-05T08:50+09:00',
      memo: '리포머, 고관절 가동성', deviceMin: 50, distanceKm: null, avgHr: 98, source: '수동', sourceId: null, sets: null },
    { id: 'W-20261205-swim-1', date: '2026-12-05', sport: 'swim', name: '자유수영', place: '강습 수영장', attendance: '참석',
      arrive: '2026-12-05T09:05+09:00', start: '2026-12-05T09:15+09:00', end: '2026-12-05T10:35+09:00',
      memo: '400m × 4 연속 수영 연습', deviceMin: 76, distanceKm: 2.4, avgHr: 130, source: 'Garmin', sourceId: 'garmin-a1008',
      poolLengthM: 25, pacePer100m: '2:31', zones: [14, 40, 18, 4, 0] },
    { id: 'W-20261205-bike-1', date: '2026-12-05', sport: 'bike', name: 'Zwift 롱라이드', place: '집', attendance: '참석',
      arrive: null, start: '2026-12-05T16:00+09:00', end: '2026-12-05T17:35+09:00',
      memo: '언덕 코스, 45분마다 보급', deviceMin: 95, distanceKm: 44.6, avgHr: 138, source: 'Strava', sourceId: 'strava-9002',
      indoor: true, avgPowerW: 162, avgSpeedKmh: 28.2, elevationM: 520, zones: [12, 60, 18, 5, 0],
      elevationProfile: [20, 25, 40, 70, 110, 150, 140, 110, 90, 130, 200, 180, 120, 90, 70, 50, 30, 20] /* [제안] 고도(m) 샘플 */ },
    { id: 'W-20261206-swim-1', date: '2026-12-06', sport: 'swim', name: '50m 오리발 자유수영', place: '50m 수영장', attendance: '참석',
      arrive: '2026-12-06T08:50+09:00', start: '2026-12-06T09:00+09:00', end: '2026-12-06T10:00+09:00',
      memo: '오리발 착용 1km 포함', deviceMin: 58, distanceKm: 2.5, avgHr: 126, source: 'Garmin', sourceId: 'garmin-a1009',
      poolLengthM: 50, pacePer100m: '2:19', fins: true, zones: [16, 34, 8, 0, 0] },
    { id: 'W-20261206-run-1', date: '2026-12-06', sport: 'run', name: '롱런', place: '야외', attendance: '미확인',
      arrive: null, start: null, end: null,
      memo: '했다고 했지만 기기 기록 확인 전', deviceMin: null, distanceKm: null, avgHr: null, source: '수동', sourceId: null }
  ],

  // 생활 / 수면: 기상일, 수면 시작 일시, 기상 일시, 실제 수면 분, 출처 (기상일 기준으로 표시)
  sleep: [
    { wakeDate: '2026-11-30', start: '2026-11-29T23:05+09:00', wake: '2026-11-30T06:15+09:00', actualMin: 405, source: 'Garmin' },
    { wakeDate: '2026-12-01', start: '2026-11-30T23:20+09:00', wake: '2026-12-01T05:40+09:00', actualMin: 362, source: 'Garmin' },
    { wakeDate: '2026-12-02', start: '2026-12-01T23:40+09:00', wake: '2026-12-02T06:15+09:00', actualMin: 371, source: 'Garmin' },
    { wakeDate: '2026-12-03', start: '2026-12-02T22:50+09:00', wake: '2026-12-03T06:50+09:00', actualMin: 455, source: 'Garmin' }, // Zwift 생략하고 더 잠
    { wakeDate: '2026-12-04', start: '2026-12-04T00:55+09:00', wake: '2026-12-04T07:20+09:00', actualMin: 352, source: 'Garmin' }, // 늦게 자서 강습 불참
    { wakeDate: '2026-12-05', start: '2026-12-04T23:30+09:00', wake: '2026-12-05T06:50+09:00', actualMin: 419, source: 'Garmin' },
    { wakeDate: '2026-12-06', start: null, wake: '2026-12-06T07:30+09:00', actualMin: null, source: '수동' } // 기기 미착용: 기상 시각만
  ],

  /*
   * 생활 / 식단: 날짜, 시각, 끼니, 음식명, 사진 링크
   * meal: 아침 | 점심 | 저녁 | 간식 | 보급
   * preset [제안]: '아침 기본'(고구마 1개·달걀 2개·사과 1개)처럼 반복 식단 이름
   * with [제안]: 동료 | 집 | 외식 등 식사 맥락
   * rating [제안]: great | good | okay | meh | bad  (없으면 미평가) — 판정 주체는 기록 쪽에서 결정
   */
  meals: [
    { date: '2026-11-30', time: null, meal: '아침', preset: '아침 기본', food: '고구마 1개, 달걀 2개, 사과 1개', with: '집', photo: null, rating: 'great' },
    { date: '2026-11-30', time: '12:10', meal: '점심', food: '제육덮밥, 미역국', with: '동료', photo: null, rating: 'good' },
    { date: '2026-11-30', time: '20:30', meal: '저녁', food: '닭가슴살 샐러드, 현미밥', with: '집', photo: null, rating: 'great' },
    { date: '2026-12-01', time: '07:10', meal: '아침', preset: '아침 기본', food: '고구마 1개, 달걀 2개, 사과 1개', with: '집', photo: null, rating: 'great' },
    { date: '2026-12-01', time: '12:20', meal: '점심', food: '돈가스, 우동', with: '동료', photo: null, rating: 'meh' },
    { date: '2026-12-01', time: '18:50', meal: '저녁', food: '쌀국수', with: '외식', photo: null, rating: 'good' }, // 수영장 전 외식
    { date: '2026-12-02', time: '08:10', meal: '아침', preset: '아침 기본', food: '고구마 1개, 달걀 2개, 사과 1개', with: '집', photo: null, rating: 'great' },
    { date: '2026-12-02', time: '12:05', meal: '점심', food: '김치찌개, 공깃밥', with: '동료', photo: null, rating: 'okay' },
    { date: '2026-12-02', time: '20:20', meal: '저녁', food: '연어구이, 샐러드', with: '집', photo: null, rating: 'good' },
    { date: '2026-12-03', time: null, meal: '아침', preset: '아침 기본', food: '고구마 1개, 달걀 2개, 사과 1개', with: '집', photo: null, rating: 'great' },
    { date: '2026-12-03', time: '12:15', meal: '점심', food: '비빔밥', with: '동료', photo: null, rating: 'great' },
    { date: '2026-12-03', time: '16:00', meal: '간식', food: '고구마 1개(회사)', with: '회사', photo: null, rating: 'good' },
    { date: '2026-12-03', time: '18:40', meal: '저녁', food: '햄버거 세트', with: '외식', photo: null, rating: 'meh' },
    { date: '2026-12-03', time: '23:30', meal: '간식', food: '라면', with: '집', photo: null, rating: 'bad' },
    { date: '2026-12-04', time: '12:30', meal: '점심', food: '순대국', with: '동료', photo: null, rating: 'okay' },
    { date: '2026-12-04', time: '20:40', meal: '저녁', food: '삼겹살, 된장찌개', with: '집', photo: null, rating: 'okay' },
    { date: '2026-12-05', time: '07:20', meal: '아침', preset: '아침 기본', food: '고구마 1개, 달걀 2개, 사과 1개', with: '집', photo: null, rating: 'great' },
    { date: '2026-12-05', time: '12:00', meal: '점심', food: '국밥', with: '외식', photo: null, rating: 'good' },
    { date: '2026-12-05', time: '16:45', meal: '보급', food: '에너지 젤 1개(25g 탄수화물)', photo: null, rating: 'good', carbsG: 25, workoutId: 'W-20261205-bike-1', gut: '편안' },
    { date: '2026-12-05', time: '17:15', meal: '보급', food: '스포츠음료 500ml(30g)', photo: null, rating: 'good', carbsG: 30, workoutId: 'W-20261205-bike-1', gut: '편안' },
    { date: '2026-12-05', time: '19:00', meal: '저녁', food: '치킨 반 마리', with: '집', photo: null, rating: 'meh' },
    { date: '2026-12-06', time: '08:00', meal: '아침', food: '베이글, 바나나', with: '집', photo: null, rating: 'good' },
    { date: '2026-12-06', time: '12:40', meal: '점심', food: '냉면, 만두', with: '외식', photo: null, rating: 'okay' }
  ],

  // 생활 / 체중: 날짜, 시각, 체중 kg (월·수·금 기상 후 측정 계획)
  weight: [
    { date: '2026-11-30', time: '06:25', kg: 72.4 },
    { date: '2026-12-02', time: '06:25', kg: 72.1 },
    { date: '2026-12-04', time: '07:30', kg: 72.3 }
  ],

  // 출퇴근 문서: 날짜, 집 출발, 회사 도착, 회사 출발, 집 도착, 수단, 거리 km, 편도/왕복 (업무 내용은 포함하지 않음)
  // 화·목은 퇴근 후 지상훈련장으로 바로 가므로 퇴근 구간은 운동 이동(moves)으로 집계하고 여기서는 편도만 센다.
  commute: [
    { date: '2026-11-30', leaveHome: '08:05', arriveOffice: '08:55', leaveOffice: '18:30', arriveHome: '19:15', mode: '지하철', km: 25.0, trip: '왕복' },
    { date: '2026-12-01', leaveHome: '07:50', arriveOffice: '08:40', leaveOffice: '18:40', arriveHome: null, mode: '지하철', km: 12.5, trip: '편도' },
    { date: '2026-12-02', leaveHome: '08:10', arriveOffice: '09:00', leaveOffice: '18:35', arriveHome: '19:20', mode: '지하철', km: 25.0, trip: '왕복' },
    { date: '2026-12-03', leaveHome: '07:55', arriveOffice: '08:45', leaveOffice: '18:30', arriveHome: null, mode: '지하철', km: 12.5, trip: '편도' },
    { date: '2026-12-04', leaveHome: '08:20', arriveOffice: null, leaveOffice: '18:30', arriveHome: '19:25', mode: '지하철', km: 25.0, trip: '왕복' } // 회사 도착 미확인
  ],

  // 운동 / 이동: 날짜, 관련 운동 ID, 목적, 수단, 출발, 도착, 거리 km, 편도/왕복
  moves: [
    { date: '2026-12-01', workoutId: 'W-20261201-other-1', purpose: '지상훈련', mode: '전기자전거', from: '회사', to: '지상훈련장', km: 14.0, trip: '편도', depart: '18:45', arrive: '19:50' },
    { date: '2026-12-01', workoutId: 'W-20261201-other-1', purpose: '귀가', mode: '전기자전거', from: '지상훈련장', to: '집', km: 13.5, trip: '편도', depart: '21:00', arrive: '21:55' },
    { date: '2026-12-03', workoutId: 'W-20261203-other-1', purpose: '지상훈련', mode: '전기자전거', from: '회사', to: '지상훈련장', km: 14.0, trip: '편도', depart: '18:40', arrive: '19:52' },
    { date: '2026-12-03', workoutId: 'W-20261203-other-1', purpose: '귀가', mode: '전기자전거', from: '지상훈련장', to: '집', km: 13.5, trip: '편도', depart: '20:58', arrive: '21:50' },
    { date: '2026-12-06', workoutId: 'W-20261206-swim-1', purpose: '50m 수영장', mode: '자동차', from: '집', to: '50m 수영장', km: 36.0, trip: '왕복', depart: '08:15', arrive: '08:50' }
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
      '목요일 늦은 야식·늦은 취침(00:55) → 금요일 수영 강습 불참',
      '화·목 지상훈련은 모두 참석, 전기자전거 이동이 하루 약 2시간',
      '목요일 아침 Zwift는 생략, 대신 수면 7시간 35분 확보',
      '일요일 롱런은 기기 기록 확인 전(미확인)'
    ],
    adjustments: [
      '강습 전날(일·화·목)은 0시 이전 취침',
      '화·목 회사 간식 고구마를 기본으로 가져가기'
    ]
  },

  // [제안] 최근 8주 집계 — 추세 차트용 (주 시작일 기준, 분/㎞). 마지막 항목(기준 주)은 아래에서 workouts로 계산해 붙인다
  history: [
    { weekStart: '2026-10-12', swimMin: 140, bikeMin: 180, runMin: 95,  otherMin: 0,   swimKm: 5.4, bikeKm: 75,  runKm: 14.2, sleepAvgMin: 395, weightAvg: 73.1, sessions: 7,  plannedSessions: 8 },
    { weekStart: '2026-10-19', swimMin: 145, bikeMin: 120, runMin: 130, otherMin: 30,  swimKm: 5.6, bikeKm: 48,  runKm: 19.8, sleepAvgMin: 410, weightAvg: 73.0, sessions: 8,  plannedSessions: 8 },
    { weekStart: '2026-10-26', swimMin: 100, bikeMin: 210, runMin: 130, otherMin: 0,   swimKm: 3.8, bikeKm: 88,  runKm: 19.0, sleepAvgMin: 388, weightAvg: 72.9, sessions: 7,  plannedSessions: 9 },
    { weekStart: '2026-11-02', swimMin: 150, bikeMin: 250, runMin: 115, otherMin: 30,  swimKm: 5.8, bikeKm: 102, runKm: 17.4, sleepAvgMin: 415, weightAvg: 72.8, sessions: 9,  plannedSessions: 9 },
    { weekStart: '2026-11-09', swimMin: 145, bikeMin: 235, runMin: 155, otherMin: 0,   swimKm: 5.7, bikeKm: 95,  runKm: 23.1, sleepAvgMin: 408, weightAvg: 72.6, sessions: 8,  plannedSessions: 9 },
    { weekStart: '2026-11-16', swimMin: 125, bikeMin: 220, runMin: 120, otherMin: 30,  swimKm: 5.3, bikeKm: 90,  runKm: 18.0, sleepAvgMin: 444, weightAvg: 72.5, sessions: 7,  plannedSessions: 8 },
    { weekStart: '2026-11-23', swimMin: 140, bikeMin: 160, runMin: 100, otherMin: 60,  swimKm: 5.4, bikeKm: 70,  runKm: 15.0, sleepAvgMin: 410, weightAvg: 72.5, sessions: 8,  plannedSessions: 9 }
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

// 기준 주 집계를 실제 workouts·sleep·weight에서 계산해 history 마지막 항목으로 붙인다(하드코딩 불일치 방지)
(function appendCurrentWeek(S) {
  const done = S.workouts.filter(w => w.attendance === '참석');
  const sum = (sport, key) => Math.round(done.filter(w => w.sport === sport).reduce((a, w) => a + (w[key] || 0), 0) * 100) / 100;
  const sleeps = S.sleep.filter(s => s.actualMin != null);
  // 후보(candidate) 세션은 실제로 했을 때만 계획 수에 포함(안 한 후보는 미실행이 아님)
  const doneIds = new Set(done.map(w => w.id));
  const planned = S.plan.filter(p => p.kind !== 'candidate' || doneIds.has(p.workoutId)).length;
  S.history.push({
    weekStart: S.week.start,
    swimMin: sum('swim', 'deviceMin'), bikeMin: sum('bike', 'deviceMin'), runMin: sum('run', 'deviceMin'), otherMin: sum('other', 'deviceMin'),
    swimKm: sum('swim', 'distanceKm'), bikeKm: sum('bike', 'distanceKm'), runKm: sum('run', 'distanceKm'),
    sleepAvgMin: Math.round(sleeps.reduce((a, s) => a + s.actualMin, 0) / sleeps.length),
    weightAvg: Math.round(S.weight.reduce((a, w) => a + w.kg, 0) / S.weight.length * 100) / 100,
    sessions: done.length, plannedSessions: planned
  });
})(window.SAMPLE);

/* 공통 유틸 — 샘플 페이지에서 자유롭게 사용 */
window.SAMPLE_UTIL = {
  sportLabel: { swim: '수영', bike: '라이딩', run: '러닝', other: '기타', rest: '휴식' },
  ratingLabel: { great: '아주 좋음', good: '좋음', okay: '보통', meh: '아쉬움', bad: '나쁨' },
  planKindLabel: { base: '기본', change: '변경', candidate: '후보' },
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
