/*
 * 시즌 로드맵 샘플 전용 "예시 계획" 데이터 (합성, 실제 계획 아님)
 *
 * - 기간 구분과 주간 계획 볼륨은 화면 표현을 보기 위한 예시다. 실제 계획 확정은 기록 쪽(운동 기록 시트)에서 한다.
 * - 대회 목록 자체는 공통 데이터 window.SAMPLE.events를 쓰고, 여기서는 표시용 보조 정보만 시작일로 연결한다.
 * - 주 단위는 월요일 시작(Asia/Seoul). 블록은 firstWeek부터 끊김 없이 이어진다.
 */
window.SEASON_PLAN = {
  isExample: true,
  baseDate: '2026-11-30',                       // 현재 위치(기준 주 시작일). D-day 기준
  range: { start: '2026-11-30', end: '2027-07-01' }, // 타임라인 표시 범위(끝은 포함하지 않음)
  firstWeek: '2026-10-12',                      // 볼륨 그래프 시작 주(history 첫 주와 같음)

  // 기간 구분 표시 정보와 예시 종목 비율(합 1)
  phaseMeta: {
    pre:     { label: '준비기', color: '#E3EEEA', ink: '#5F7A72', mix: { swim: .26, bike: .42, run: .26, other: .06 } },
    // base 비율은 season.js에서 SAMPLE.plan 기본 일정(후보 제외)으로 다시 계산한다
    base:    { label: '기초',   color: '#BFE9D9', ink: '#12302A', mix: { swim: .28, bike: .19, run: .22, other: .31 } },
    build:   { label: '강화',   color: '#7FD6B9', ink: '#12302A', mix: { swim: .24, bike: .34, run: .26, other: .16 } },
    peak:    { label: '특화',   color: '#2FBF97', ink: '#0B2A22', mix: { swim: .22, bike: .42, run: .27, other: .09 } },
    taper:   { label: '테이퍼', color: '#178066', ink: '#FFFFFF', mix: { swim: .20, bike: .45, run: .30, other: .05 } },
    race:    { label: '대회',   color: '#0F3D33', ink: '#FFFFFF', mix: { swim: .20, bike: .45, run: .30, other: .05 } },
    recover: { label: '회복',   color: '#D7E2DE', ink: '#12302A', mix: { swim: .30, bike: .35, run: .20, other: .15 } }
  },

  // 예시 계획 블록: hours = 주별 계획 시간(h). 11-30 주 9h는 SAMPLE.plan 기본 일정 합계(540분, 후보 제외)와 맞춤
  blocks: [
    { phase: 'pre',     hours: [7, 7.5, 8, 6.5, 8.5, 9, 9.5] },          // 10-12 ~ 11-29 (지난 7주)
    { phase: 'base',    hours: [9, 10, 10.5, 7.5, 10.5, 11, 11.5, 8] }, // 11-30 ~ 01-24
    { phase: 'build',   hours: [11.5, 12, 12.5, 9, 13] },                 // 01-25 ~ 02-28
    { phase: 'peak',    hours: [13.5, 12.5] },                             // 03-01 ~ 03-14
    { phase: 'taper',   hours: [9] },                                      // 03-15 ~ 03-21
    { phase: 'race',    hours: [6], race: '2027-03-28' },                  // 03-22 ~ 03-28
    { phase: 'recover', hours: [5.5] },                                    // 03-29 ~ 04-04
    { phase: 'peak',    hours: [12, 13] },                                 // 04-05 ~ 04-18
    { phase: 'taper',   hours: [9] },                                      // 04-19 ~ 04-25
    { phase: 'race',    hours: [6.5], race: '2027-05-02' },                // 04-26 ~ 05-02
    { phase: 'recover', hours: [6] },                                      // 05-03 ~ 05-09
    { phase: 'peak',    hours: [11.5] },                                   // 05-10 ~ 05-16
    { phase: 'taper',   hours: [8.5] },                                    // 05-17 ~ 05-23
    { phase: 'race',    hours: [6.5], race: '2027-05-30' },                // 05-24 ~ 05-30
    { phase: 'recover', hours: [5] },                                      // 05-31 ~ 06-06
    { phase: 'race',    hours: [6], race: '2027-06-11', alt: true },       // 06-07 ~ 06-13 (대체 후보)
    { phase: 'recover', hours: [5, 4.5, 4.5] }                             // 06-14 ~ 07-04 회복·전환
  ],

  /*
   * 대회 표시 보조 정보 (키 = SAMPLE.events 시작일)
   * - legs: 진행 순서대로의 구간 거리(㎞). 113·T100·70.3은 공식 포맷 거리, 하프 듀애슬론은 예시값
   * - status: 기존 dist/index.html 프로토타입 표기를 옮긴 예시 상태. 확정은 운동 / 일정 기록을 따른다
   */
  raceInfo: {
    '2027-03-28': { short: '나주 하프 듀애슬론', kind: '하프 듀애슬론', status: '신청 완료', tone: 'ok',
      legs: [{ sport: 'run', km: 5 }, { sport: 'bike', km: 20 }, { sport: 'run', km: 2.5 }], distNote: '거리 예시 · 요강 확인 필요' },
    '2027-05-02': { short: '나주 113 미들', kind: '미들(113㎞)', status: '신청 완료', tone: 'ok',
      legs: [{ sport: 'swim', km: 1.9 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }], distNote: null },
    '2027-05-30': { short: '새만금 T100', kind: 'T100', status: '접수 완료', tone: 'ok',
      legs: [{ sport: 'swim', km: 2 }, { sport: 'bike', km: 80 }, { sport: 'run', km: 18 }], distNote: null },
    '2027-06-11': { short: '고성 70.3', kind: '70.3 (하프 아이언맨)', status: '대체 후보', tone: 'alt',
      legs: [{ sport: 'swim', km: 1.9 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }], distNote: null }
  },

  // 누적 거리 비유 기준(근사값)
  metaphors: {
    swim: { label: '한강 횡단', unitKm: 1.0, note: '한강 폭 약 1㎞로 계산' },
    bike: { label: '서울 → 부산', unitKm: 400, note: '도로 기준 약 400㎞로 계산' },
    run:  { label: '마라톤 풀코스', unitKm: 42.195, note: '42.195㎞' }
  }
};
