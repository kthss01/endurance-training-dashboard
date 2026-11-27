# 시각화 데이터 명세 (화면 ↔ 기록 필드)

> 작성일: 2026-11-28 · 상태: 초안 · 작성: Claude(시각 디자인)
>
> 근거: `docs/OPERATIONS.md`의 "고정 스키마", `dist/samples/shared/sample-data.js`(`window.SAMPLE`, 합성 데이터), 그리고 `dist/samples/` 아래 화면 6개의 js 코드(커밋 `8d72fed` 기준). 아래 내용은 모두 코드에서 확인한 것만 적었고, 판단이 들어간 곳(우선순위)은 그렇다고 표시했다.

## 1. 목적과 역할 분담

기록 구조, 저장(Google Docs/Sheets), 프로젝트 방향은 Codex가 `docs/OPERATIONS.md`와 `AGENTS.md`로 관리하고, Claude는 시각 디자인만 맡는다. 디자인 샘플은 합성 데이터로 만들었는데, 그 데이터에는 운영 기준에 없는 필드("[제안]")가 섞여 있다. 2026-11-30부터 실제 기록이 시작되면 화면을 실제 기록에 연결해야 하므로, 이 문서는 **어떤 화면이 어떤 필드를 어떤 형식으로 읽고, 값이 없으면 어떻게 보이는지**를 Codex에게 넘기기 위한 것이다. 이 문서는 기록 구조를 정하지 않는다. 필드를 시트에 어떻게 둘지는 Codex가 정하고, 화면은 그 결과에 맞춘다.

### 범위와 읽는 법

- 대상 화면(6개): `dashboard`, `daily`, `meal`, `weekly-review`, `season`, `today`. `monthly`, `styleguide`, `sport-scenes`는 이 브랜치에 없어서 포함하지 않았다(별도 작업 중).
- 샘플 키는 영어, 설명은 한국어다. 스키마 열 이름은 `OPERATIONS.md`의 표현을 그대로 썼다.
- "null = 미확인": 샘플 데이터와 화면 모두 값을 알 수 없으면 `null`(또는 필드 생략)로 두고 `미확인` 등으로 표시하며, 예정값으로 대신 채우지 않는다.
- 화면 코드가 값을 계산해 보여 주는 곳은 "계산"으로 표시했다. 숫자 집계는 원본 행에서 코드로 한다는 `OPERATIONS.md`의 효율 원칙과 같은 방향이다.

## 2. 필드 대응표 (운영 기준 스키마 ↔ 샘플 데이터 키)

공통 형식: 날짜 `YYYY-MM-DD`, 일시 ISO 8601 `YYYY-MM-DDTHH:mm+09:00`, 시각만 필요한 곳은 `HH:mm` 문자열, 미확인은 `null`. 화면은 일시와 `HH:mm`을 모두 받아 `HH:mm`으로 줄여 표시한다(`SAMPLE_UTIL.hhmm`, daily의 `toMin`).

### 출퇴근 문서 → `SAMPLE.commute[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 날짜 | `date` | `YYYY-MM-DD` | |
| 집 출발 | `leaveHome` | `HH:mm` / null | 샘플은 시각만 저장(ISO 아님) |
| 회사 도착 | `arriveOffice` | `HH:mm` / null | |
| 회사 출발 | `leaveOffice` | `HH:mm` / null | |
| 집 도착 | `arriveHome` | `HH:mm` / null | 편도(퇴근 후 운동 이동으로 이어지는 날)는 null이어도 "미확인"으로 세지 않음 |
| 수단 | `mode` | 문자열(`지하철` 등) | 값에 따라 색 지정(`지하철`·`버스`·`자전거`·`전기자전거`·`도보`·`자동차`), 그 외는 기본색 |
| 거리 km | `km` | 숫자 / null | |
| 편도/왕복 | `trip` | `편도` \| `왕복` | 화면이 이 문자열 값에 의존 |

### 생활 / 수면 → `SAMPLE.sleep[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 기상일 | `wakeDate` | `YYYY-MM-DD` | 화면은 기상일 기준으로 한 줄(요일)에 배치 |
| 수면 시작 일시 | `start` | ISO / null | 전날 날짜 가능. null이면 "취침 미확인" |
| 기상 일시 | `wake` | ISO / null | |
| 실제 수면 분 | `actualMin` | 숫자(분) / null | 수면 시작~기상 간격과 별개의 값으로 표시 |
| 출처 | `source` | `Garmin` \| `수동` 등 | 표시만 함 |

### 생활 / 식단 → `SAMPLE.meals[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 날짜 | `date` | `YYYY-MM-DD` | |
| 시각 | `time` | `HH:mm` / null | null이면 "시각 미확인"/"시각 없음" 영역에 표시 |
| 끼니 | `meal` | `아침` \| `점심` \| `저녁` \| `간식` \| `보급` | `보급`은 샘플이 추가한 값(→ 7절 질문) |
| 음식명 | `food` | 문자열 | |
| 사진 링크 | `photo` | URL / null | 이미지 주소는 그대로, Google Drive 공유 링크는 썸네일 주소로 바꿔 표시(meal). 못 불러오면 카메라 아이콘 |

### 생활 / 체중 → `SAMPLE.weight[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 날짜 | `date` | `YYYY-MM-DD` | today의 스파크라인은 배열 순서대로 최근 4회를 쓰므로 날짜순 정렬이 필요 |
| 시각 | `time` | `HH:mm` / null | |
| 체중 kg | `kg` | 숫자 | |

### 운동 / 운동 → `SAMPLE.workouts[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 운동 ID | `id` | 문자열(`W-20261130-swim-1`) | 계획과 보급의 연결 키, 집계 중복 제거 키 |
| 날짜 | `date` | `YYYY-MM-DD` | |
| 종목 | `sport` | `swim` \| `bike` \| `run` \| `other` | 영어 코드. 화면 라벨은 `SAMPLE_UTIL.sportLabel`(수영·라이딩·러닝·기타) |
| 강습명 또는 운동명 | `name` | 문자열 | 강습 참석 집계는 `name`에 "강습"이 들어 있는지로 판단(weekly-review) |
| 참석 상태 | `attendance` | `참석` \| `불참` \| `예정` \| `미확인` | 계획 상태 판정의 핵심(4.1) |
| 장소 도착 | `arrive` | ISO / null | |
| 운동 시작 | `start` | ISO / null | |
| 운동 종료 | `end` | ISO / null | |
| 메모 | `memo` | 문자열 | |
| 기기 운동 분 | `deviceMin` | 숫자(분) / null | 운동 시간의 우선값(4.5) |
| 거리 | `distanceKm` | 숫자(km) / null | 수영도 km로 저장하고 화면이 m로 환산(1.8 → 1,800m). 근력·기타는 null |
| 평균 심박 | `avgHr` | 숫자(bpm) / null | |
| 출처 | `source` | `Garmin` \| `Strava` \| `수동` | today는 이 문자열로 배지 색을 정함 |
| 원본 활동 ID 또는 링크 | `sourceId` | 문자열 / null | weekly-review는 이 값이 있으면 "기기 기록 확인", 없으면 "수동 기록"으로 판정. today는 `원본 {sourceId}` 문자열로 그대로 표시 |

### 운동 / 이동 → `SAMPLE.moves[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 날짜 | `date` | `YYYY-MM-DD` | |
| 관련 운동 ID | `workoutId` | 문자열 | |
| 목적 | `purpose` | 문자열 | daily 툴팁만 사용 |
| 수단 | `mode` | 문자열 | |
| 출발 | `from` | **장소명** 문자열 | 샘플은 `출발`을 장소로 해석했다(→ 7절 질문) |
| 도착 | `to` | **장소명** 문자열 | 같은 이유 |
| 거리 km | `km` | 숫자 | |
| 편도/왕복 | `trip` | `편도` \| `왕복` | |

### 운동 / 주간 루틴 → `SAMPLE.routine[]`

| 운영 기준 열 | 샘플 키 | 형식 |
|---|---|---|
| 요일 | `weekday` | `월`~`일` 한 글자 |
| 예정 시각 | `time` | `HH:mm` |
| 강습명 | `name` | 문자열 |

### 운동 / 일정 → `SAMPLE.events[]`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 시작일 | `start` | `YYYY-MM-DD` | |
| 종료일 | `end` | `YYYY-MM-DD` | 하루 일정은 `start`와 같게 |
| 유형 | `type` | 문자열 | season은 `type === '대회'`인 행만 로드맵에 사용 |
| 제목 | `title` | 문자열 | 제목에 "대체"가 들어 있으면 대체 후보 스타일(dashboard) |
| 링크 | `link` | URL / null | **어느 화면도 읽지 않음** |

### 운동 / 주간 점검 → `SAMPLE.weeklyReview`

| 운영 기준 열 | 샘플 키 | 형식 | 비고 |
|---|---|---|---|
| 주 시작일 | `weekStart` | `YYYY-MM-DD` | 화면은 읽지 않음(기준 주는 `week.start`) |
| 확인한 패턴 | `patterns` | 문자열 배열 | 운영 기준은 한 칸의 텍스트이므로 항목을 나누는 규칙이 필요(→ 7절) |
| 다음 주 조정 사항 | `adjustments` | 문자열 배열 | 같은 이유 |

### 운영 기준 표에 없는 보조 값

| 샘플 키 | 내용 | 비고 |
|---|---|---|
| `week.start` / `week.end` | 화면이 보여 줄 주(월~일) | 모든 화면의 기준. 실제 연결 시에는 선택한 주에서 계산 |
| `week.label`, `week.isoWeek` | 표시 문구, ISO 주차 | `label`은 문자열("11월 30일 – 12월 6일") |
| `week.timezone` | `Asia/Seoul` | 어느 화면도 읽지 않음 |

## 3. "[제안]" 필드 목록 (운영 기준에 없는 필드)

우선순위는 **디자인 쪽 판단**이다. 필수 = 없으면 해당 화면의 핵심 영역이 비거나 오류가 난다. 있으면 좋음 = 없으면 그 요소만 생략되거나 대체 표시가 나온다.

### 3.1 테이블 단위

| 필드(테이블) | 의미 | 쓰는 화면 | 없으면 화면이 어떻게 보이는지 | 우선순위 |
|---|---|---|---|---|
| `plan[]` (주간 계획 세션 전체) | 그 주에 하기로 한 세션. 운영 기준의 `주간 루틴`(요일·시각·강습명)과 달리 날짜별이며 종목·분량·변경·후보를 담음 | dashboard, daily, weekly-review, today, season | 계획이 없으면 운동이 모두 "계획 외"로 표시됨(dashboard는 `계획 외`, today는 `계획 외` 태그). dashboard·weekly-review의 계획 대비 링은 0%이고, weekly-review는 완료율 분모가 계획 외 운동 수가 되어 100%로 나옴. 또 코드가 계획 합계 0을 가정하지 않아 weekly-review의 "계획의 N%" 문장이 `Infinity%`로 나옴 | 필수 |
| `history[]` (주간 집계) | 최근 8주의 주별 분·거리·수면·체중·세션 수. 마지막 항목(기준 주)은 샘플이 `workouts`에서 계산해 붙임 | dashboard(추세), weekly-review(지난주 비교·4주 평균), season(실제 볼륨·누적 거리) | 코드가 항상 있다고 가정(`S.history.map`)하여 없으면 오류. 값이 일부만 없으면 해당 비교만 "지난주 자료 없음"/"4주 평균 자료 없음" | 필수(단, 원본 행에서 계산해 만드는 파생값으로 충분 — 7절) |
| `yearHeat[]` (84일 히트맵) | 날짜별 주 종목과 운동 분 | dashboard | 코드가 항상 있다고 가정(`S.yearHeat.map`)하여 없으면 오류. 샘플의 값은 이번 주 이외에는 **합성 채움값**이므로 실제 연결 시 `workouts`에서 계산해야 함 | 있으면 좋음 |

### 3.2 `plan[]` 안의 필드

| 필드 | 의미 | 쓰는 화면 | 없으면 | 우선순위 |
|---|---|---|---|---|
| `date` | 계획 날짜 | dashboard, daily, weekly-review, today | 해당 날짜 칸에 나타나지 않음 | 필수 |
| `time` | 예정 시각 `HH:mm` | dashboard, daily, weekly-review, today | dashboard는 오전/오후 구분을 `12:00`으로 보고 "오후·저녁"에 배치하며 상태 판정 시각을 23:59로 간주. daily는 타임라인에 올리지 않고 "시각 없음" 목록에. today는 `시각 없음` | 필수(타임라인 겹침 비교가 핵심) |
| `sport` | 종목 | 전체 | 색·아이콘 결정 불가 | 필수 |
| `title` | 세션 이름 | 전체 | 카드 제목이 비어 보임. season은 루틴 이름→종목 매칭도 `title`로 함 | 필수 |
| `place` | 예정 장소 | dashboard, daily, weekly-review, today | dashboard·weekly-review는 장소 줄 생략, today는 `장소 미정`. daily 툴팁은 가드가 없어 `undefined`가 찍힘 | 있으면 좋음 |
| `plannedMin` | 계획 분 | 전체 | 계획 합계·완료율·막대 길이 계산 불가. 가드 없는 곳은 `NaN` | 필수 |
| `kind` | `base`(기본) \| `change`(그 주 변경) \| `candidate`(선택 후보) | dashboard, daily, weekly-review, today, season | 없으면 `base`로 취급되어 후보·변경 규칙이 적용되지 않음(후보를 안 해도 "미기록/미실행"으로 셈). daily 툴팁은 `undefined 계획`으로 찍힘 | 필수(완료율 규칙의 전제) |
| `key` | 핵심 세션(★) 여부 | dashboard, weekly-review, today | ★와 "핵심 세션 n/m" 집계가 0 또는 생략 | 있으면 좋음 |
| `workoutId` | 계획을 실제 운동 행(`workouts.id`)에 연결 | dashboard, daily, weekly-review, today | 연결이 없으면 "운동 행 없음"으로 처리. 기본 계획은 "미기록", 후보는 "선택 안 함". **미실행으로 추정하지 않음** | 필수 |
| `note` | 변경 사유(예: "천국의계단으로 변경") | dashboard, daily, weekly-review, today | 변경 카드에서 사유 줄이 `변경`으로 대체되거나 생략 | 있으면 좋음 |

### 3.3 `workouts[]` 안의 필드

| 필드 | 의미 | 쓰는 화면 | 없으면 | 우선순위 |
|---|---|---|---|---|
| `place` | 실제 운동 장소(같은 종목도 장소로 구별) | dashboard(종목 상세), daily(도착 라벨·장소 흐름·완전성), today | dashboard는 빈 문자열, today는 `장소 미확인`. daily는 `장소 도착 미확인` 검사를 건너뛰고, 운동 이동 도착지와 이름이 같을 때만 "장소 흐름"에 운동이 붙으므로 연결이 빠짐. 장소가 `집`이면 도착 시각 미확인 검사 제외 | 있으면 좋음 |
| `subType` | 기타 종목의 세부 유형(지상훈련·필라테스·계단) | dashboard, today, weekly-review | dashboard는 계획 제목에서 정규식으로 유추해 아이콘을 고르고 없으면 일반 아이콘. today는 종목 라벨만. weekly-review는 `name`으로 대체 집계 | 있으면 좋음 |
| `zones` | 심박 존별 분 `[Z1,Z2,Z3,Z4,Z5]` | dashboard(강도 분포), weekly-review(강도·일별 부하) | 존 없는 세션은 합계에서 제외하고 "존 기록 없음: …" 문구로 알림. 전부 없으면 dashboard는 "아직 심박 존 기록이 없어요" | 있으면 좋음 |
| `poolLengthM` | 풀 길이 m | dashboard(수영 상세) | 생략 | 있으면 좋음 |
| `pacePer100m` | 수영 100m 페이스 `m:ss` 문자열 | dashboard, today, weekly-review | today는 세 번째 지표를 "기기 시간"으로 대체. weekly-review는 페이스 카드가 `–` | 있으면 좋음 |
| `pacePerKm` | 러닝 km 페이스 `m:ss` 문자열 | dashboard, today, weekly-review | 위와 같음 | 있으면 좋음 |
| `avgSpeedKmh` | 라이딩 평균 속도 | dashboard, today, weekly-review | 위와 같음 | 있으면 좋음 |
| `avgPowerW` | 평균 파워 W | dashboard(종목 상세) | 생략 | 있으면 좋음 |
| `elevationM` | 상승 고도 m | dashboard(라이딩·러닝 상세) | 생략(0이어도 생략) | 있으면 좋음 |
| `indoor` | 실내 여부 | dashboard(종목 상세 `실내` 표기) | 생략 | 있으면 좋음 |
| `fins` | 오리발 착용 | dashboard, weekly-review | weekly-review는 오리발 세션을 대표 수영 페이스에서 제외하는데, 값이 없으면 제외되지 않아 평균이 달라짐 | 있으면 좋음 |
| `sets` | 근력·기타 세트 수 | dashboard, today | 생략(today는 세 번째 지표를 "기기 시간"으로 대체) | 있으면 좋음 |
| `powerSeries` | 4분 간격 평균 파워 배열 | **현재 어느 화면도 읽지 않음** | 해당 없음 | 있으면 좋음 |
| `elevationProfile` | 고도(m) 샘플 배열 | **현재 어느 화면도 읽지 않음** | 해당 없음 | 있으면 좋음 |

> `powerSeries`·`elevationProfile`은 이 브랜치의 6개 화면이 읽지 않는다. `sport-scenes` 샘플(다른 브랜치)이 쓰는지는 이번에 확인하지 않았다.
>
> 운영 기준은 "기기 세부 데이터는 같은 운동 행에 기록한다"고 했지만 열 이름은 정하지 않았다. 위 필드는 그 세부 데이터를 화면이 읽는 키 이름으로 제안한 것이다.

### 3.4 `meals[]` 안의 필드

| 필드 | 의미 | 쓰는 화면 | 없으면 | 우선순위 |
|---|---|---|---|---|
| `rating` | 끼니 평가 `great`\|`good`\|`okay`\|`meh`\|`bad` | meal, dashboard, weekly-review, today | 행은 있는데 평가가 없으면 "미평가"(회색 얼굴), 행 자체가 없으면 "미기록"으로 구분. weekly-review의 "식단 좋음 비율"은 평가가 있는 끼니만 분모에 넣고, 하나도 없으면 `–` | 있으면 좋음(식단 화면의 핵심 표현이므로 meal에서는 사실상 필수) |
| `preset` | 반복 식단 이름(예: `아침 기본`) | meal, weekly-review, daily | 뱃지 생략. weekly-review는 "반복 식단(preset) 기록 없음". 단 meal 화면의 `아침 기본` 이름은 코드에 고정되어 있음(6절) | 있으면 좋음 |
| `with` | 식사 맥락(`동료`\|`집`\|`외식`\|`회사` 등) | meal, weekly-review, daily | 태그 생략. 아이콘은 `동료`·`집`·`외식`·`회사` 네 값만 있음(그 외 값은 글자만) | 있으면 좋음 |
| `carbsG` | 보급의 탄수화물 g | meal, dashboard, weekly-review, today, daily | 시간당 탄수화물 계산에서 처리가 화면마다 다름(4.6) | `보급` 행에서는 필수 |
| `workoutId` (식단) | 보급을 훈련에 연결 | meal, dashboard, weekly-review, today, daily | meal은 `미연결`/`workoutId 없음` 그룹에 따로 표시. dashboard·weekly-review는 보급 게이지에서 빠짐 | `보급` 행에서는 필수 |
| `gut` | 속 상태 자유 문구(샘플은 `편안`) | meal, dashboard, weekly-review, today | meal은 `미기록`, 나머지는 생략. weekly-review는 `편안`이 **아닌** 값이 하나라도 있으면 경고색으로 표시하므로 문구가 정해지면 코드도 맞춰야 함 | 있으면 좋음 |

### 3.5 그 밖의 [제안]

| 필드 | 의미 | 쓰는 화면 | 없으면 | 우선순위 |
|---|---|---|---|---|
| `moves[].depart` / `moves[].arrive` | 이동 출발·도착 시각 `HH:mm` (`from`/`to` 장소와 별개) | daily, dashboard, weekly-review, today | daily는 이동 레인에 올리지 않고 "시각 없음" 목록에 `시각 미확인`으로 표시. dashboard·weekly-review는 이동 시간 합계에서 그 행을 빼고 `일부 미확인`. dashboard는 도착 시각이 없으면 `23:59`로 간주하여 그날이 끝날 때까지 합계에 넣지 않음 | 있으면 좋음 |
| `weeklyReview.confirmedAt` | 주간 점검 확정 시각 | weekly-review | 없으면 "임시 · 일요일 리뷰 전" 배지로 표시, 확정 상태 화면은 토글로만 미리보기 | 있으면 좋음 |
| 주간 점검의 "유지할 점" | 다음 주에도 유지할 항목 | weekly-review | "주간 점검에 유지 항목 없음 — 기록 쪽에 추가 필요"라는 자리표시 문구 | 있으면 좋음 |
| 체감 피로 1~5 | 하루/세션 체감 피로 | weekly-review | 자리표시 문구("기록 항목 없음")만 있음 | 있으면 좋음 |
| 4주 존 분포 | 과거 주의 존별 분 | weekly-review | "지난 4주 · 비교 불가 / 존별 기록 없음" 칸 | 있으면 좋음 |
| 보급 종류(`supplyType`) | 젤·음료·바·음식 구분 | meal, today | 지금은 음식명에서 `젤`, `음료`, `물`, `ml` 글자로 소품(젤·물병)을 추정하여 표시 | 있으면 좋음 |
| 대회 부가 정보(구간 거리·상태·짧은 이름) | 대회 카드의 철인 구간, 신청 상태 | season | 샘플은 `season-plan.js`의 `raceInfo`(시작일을 키로 연결)에 둔 합성값. 없으면 구간·상태 영역이 비거나 오류 가능(코드가 `raceInfo[start]`를 가정) | 있으면 좋음 |

## 4. 계산 규칙 (샘플 코드가 실제로 쓰는 규칙)

### 4.1 계획 상태와 완료율

**후보 세션 규칙**: 완료율의 분모(계획 수)는 `kind`가 `base`·`change`인 세션 전부와 **실제로 한 `candidate`**만 센다. 안 한 후보는 분모에서 빠지고 "선택 안 함"으로 표시하며, 미실행으로 세지 않는다.

- 공통 데이터(`sample-data.js`): `planned = plan.filter(p => p.kind !== 'candidate' || doneIds.has(p.workoutId)).length`, `doneIds`는 `attendance === '참석'`인 운동 id. `sessions = 참석한 운동 수`.
- dashboard: `counted(s) = s.kind !== 'candidate' || s.actualMin > 0`. 완료 수 = `actualMin > 0`인 세션, 계획 수 = `counted`인 세션.
- weekly-review: `counted = plan.filter(p => p.kind !== 'candidate' || p.status === 'cand')`, 계획 수 = `counted.length + 계획 외 참석 운동 수`, 완료 수 = 참석한 운동 수(계획 외 포함). 완료율 = 완료 수 ÷ 계획 수. 샘플 기준 주는 12/15 = 80%.
- 계획 시간(링·막대·계획선)도 같은 `counted` 세션의 `plannedMin`만 합한다.

**세션별 상태 판정**(화면마다 입력이 조금 달라 표로 정리):

| 조건 | dashboard | daily | weekly-review |
|---|---|---|---|
| `kind = change` | `변경`(예정 시각이 지난 뒤) | `변경` | `변경` |
| 후보 + 운동 행 없음 | `선택 안 함`(날이 지난 뒤) | `후보 · 선택 안 함` | `후보 선택 안 함` |
| 후보 + 참석 | `완료` | `후보 · 선택함` | `후보 수행` |
| 후보 + 참석 미확인 | 상태 `미기록`(`미확인` 라벨) | `미확인 · 확인 전` | `미확인`(집계 제외) |
| 기본 + 운동 행 없음 | 날이 지나면 `미기록`. 주말 점검 완료 시점에 생략 확정 목록(`CONFIRMED_SKIPS`)에 있는 세션만 `미실행` | `미기록` | `미기록` |
| 기본 + `불참` | `미실행`(라벨 `불참`) | `미실행` | `미실행` |
| 기본 + `참석 미확인` | `미기록`(라벨 `미확인`) | `미확인 · 확인 전` | `미확인` |
| 참석 | `완료`(운동 종료 시각이 보기 시점 이전일 때) | `완료` | `완료` |

- 운동 행이 없는 기본 계획을 "미실행"으로 추정하는 화면은 없다. 샘플은 "생략 확정" 목록(`CONFIRMED_SKIPS`)을 화면 안에 두었는데, 실제로는 기록 쪽에서 `불참`을 남겨야 한다(weekly-review의 "생략이면 '불참'으로 기록" 안내와 같은 뜻).
- dashboard만 시점(`asOf`)을 두고 "아직 안 한 것(예정)"과 "지난 것(미기록·미실행)"을 구분한다. 나머지 화면은 시점을 보지 않는다.
- dashboard는 `w.sport !== p.sport`이면 `변경`으로 보고, 계획에 연결되지 않은 참석 운동은 `계획 외`(`변경`)로 추가한다. weekly-review도 계획 외 참석 운동을 `후보 수행` 카드로 추가한다.
- 계획 연결 완전성(weekly-review): 운동 행이 있어야 하는 계획 = `변경`·`선택 안 함`을 뺀 나머지. 그중 운동 행이 있는 비율.

### 4.2 주간 합계 중복 제거 (운동 ID / 원본 ID)

- weekly-review: 기준 주 범위의 운동을 `id`로 한 번만 집계한다(`seen` 집합). 이후 모든 합계(시간·거리·횟수)는 이 중복 제거된 목록에서 계산한다.
- **샘플 코드는 `sourceId`(원본 활동 ID)로는 중복을 제거하지 않는다.** 같은 활동이 Garmin과 Strava에서 서로 다른 `id`로 들어오는 경우를 처리하는 코드는 없다. 샘플 데이터에는 그런 사례가 없다. 원본 ID 보존과 합계 한 번 계산(`OPERATIONS.md`)은 기록 쪽에서 한 행으로 합쳐 주는 것을 전제로 한다(→ 7절 질문).
- 집계에 들어가는 운동은 `attendance === '참석'`인 행만이다. `불참`, `예정`, `미확인`은 시간·거리·횟수에서 제외하고, weekly-review는 `미확인`을 종목 표에 `+확인 전 n`으로 따로 보여 준다.

### 4.3 수면 (기상일 기준)

- 수면 한 건은 **기상일**(`wakeDate`)에 붙는다. 취침(`start`)은 전날 밤이어도 기상일 행의 값이다.
- 평균 실제 수면 = `actualMin`이 있는 날의 평균(null은 분모에서 제외, "n일 기준" 표기). 평균 기상 시각 = `wake`가 있는 날의 `HH:mm` 평균. 평균 취침 = `start`가 있는 날의 평균이며, 정오 이전 시각은 +24시간으로 보정(자정 넘김).
- 수면 시작~기상 간격과 실제 수면 분은 별개로 표시한다(막대 = 간격, 숫자 = 실제). 샘플 코드가 6시간(360분) 미만을 "짧은 수면"으로 강조하는 기준이 있다(dashboard).
- 하루의 "취침"은 **다음 날** 수면 행의 `start`에서 가져온다(daily). 다음 날 행이 없거나 `start`가 null이면 "취침 미확인".
- 한 주 7일 중 수면 자료가 있는 날 수는 `actualMin != null` 기준이다(dashboard 완전성 `n/7일`, weekly-review `n/7일`). `actualMin`이 null이고 기상만 있는 날은 "기상만"으로 따로 센다.
- 주간 합계에서 수면은 기기 값(`actualMin`)만 쓴다. 코드에는 실시간 기상 로그와 기기값을 둘 다 갖는 구조가 없다(→ 7절 질문).

### 4.4 출퇴근과 운동 이동의 중복 구간

- 샘플의 약속: 화·목처럼 퇴근 후 회사에서 바로 운동 장소로 가는 날은 출퇴근 문서에 `편도`만 적고, 퇴근 구간(회사→운동 장소)은 `moves`가 맡는다. 이때 출퇴근의 `arriveHome`은 비어 있어도 "미확인"으로 세지 않는다.
  - daily: `moves`에 `from === '회사'`인 행이 있고 출퇴근 `trip === '편도'`이면 그날의 퇴근을 "운동 이동으로 이어짐"으로 표시한다. `trip === '왕복'`인데 `from === '회사'` 이동도 있으면 "퇴근 구간 중복 가능" 확인 알림을 띄운다(값은 바꾸지 않는다). → **`from` 값이 `회사`라는 문자열에 의존한다.**
  - weekly-review·today: `편도`이면 집 도착을 기대하지 않는다.
- 이동 거리 합계의 중복 제거(daily의 `moveSegments`): 출퇴근과 운동 이동을 한 목록으로 합친 뒤, 키 `날짜|수단|구간`이 같으면 첫 항목만 합계에 넣고 나머지는 `dup`으로 표시한다(원본 행은 보존). 키에서 구간은 출퇴근이면 `집↔회사`, 이동이면 `[from, to]`를 정렬해 `A↔B`로 만든다.
  - 즉 중복 제거는 같은 날 **같은 수단**으로 **집↔회사** 구간을 운동 이동에도 넣은 경우에만 작동한다. 화·목의 `회사→지상훈련장`처럼 구간이 다르면 중복으로 보지 않는다.
- dashboard·weekly-review의 "운동 이동" 합계는 출퇴근을 넣지 않고 `moves`만 집계하며(수단별 km·횟수·분), 이동 시간은 훈련 시간 합계에 넣지 않는다. dashboard는 도착 시각이 보기 시점 이전인 이동만 센다.
- weekly-review의 출퇴근 완전성은 개인 출퇴근 항목(시각 3~4개)만 본다. 화면 어디에도 업무 내용 필드는 없다.

### 4.5 운동 시간 기준

운동 시간을 "어느 필드로" 계산하는지는 화면마다 다르다.

| 화면 | 기준 |
|---|---|
| dashboard, today | `deviceMin`만 사용 (없으면 계산하지 않고 `–`) |
| weekly-review | `deviceMin ?? (end − start)` |
| meal | `deviceMin`, 없으면 `end − start`(시간당 탄수화물 분모에 사용, 어느 기준을 썼는지 화면에 표시) |
| daily | `end − start`(하루 요약의 운동 시간). `deviceMin`은 읽지 않음 |

### 4.6 시간당 탄수화물과 평가 요약

- 시간당 탄수화물 = 같은 `workoutId`를 가진 `보급` 행의 `carbsG` 합 ÷ 운동 시간(h). 운동 시간 기준은 위 4.5와 같다.
  - `carbsG`가 null인 행: meal은 합계에서 빼고 "탄수화물 미확인 n건 제외"라고 표시한다. dashboard·weekly-review·today는 null을 0으로 더한다(미확인이 0g으로 반영됨).
  - 목표선 60 g/h는 meal에 상수로, dashboard에 `{ bike: 60 }`로 고정되어 있다. weekly-review의 게이지는 0~90 g/h 눈금만 있고 목표선이 없다.
  - 보급 기록이 없는 60분 이상 참석 세션을 따로 알린다(meal·weekly-review).
- meal의 하루·보급 대표 표정: 기록된 `rating`을 5~1점으로 바꿔 산술 평균을 낸 뒤 반올림(화면에 계산값이라고 표시). 평가 판정은 화면이 하지 않는다.
- weekly-review의 "식단 좋음 비율" = (`great` + `good`) ÷ 평가가 있는 끼니(보급 제외). "좋았던/아쉬웠던 끼니"는 가장 높은/낮은 점수 중 가장 최근 끼니.
- "빈 기본 끼니" = 아침·점심·저녁 중 그날 행이 없는 칸(`간식`·`보급`은 세지 않음). `time`이 null인 끼니는 "시각 미확인"으로 센다.

### 4.7 주간 합계 요약

- 종목별 시간·거리·횟수 = 참석한 운동의 `deviceMin`(또는 4.5 기준)·`distanceKm` 합과 개수. 계획 시간은 4.1의 `counted` 세션 `plannedMin` 합.
- 기준 주의 `history` 항목은 샘플이 위 합계로 계산해 붙인다(`sleepAvgMin`은 `actualMin` 평균, `weightAvg`는 `weight` 평균).
- 체중 평균 = 그 주 측정값의 평균(측정 횟수 별도 표시). 측정 계획 요일은 월·수·금이며, 측정 계획일에 값이 없으면 "측정일 · 미확인", 그 외 요일은 "측정일 아님"(daily, today).
- 히트맵(dashboard): 이번 주는 그날 참석한 운동 중 `actualMin`이 가장 긴 종목을 주 종목, 분 합계를 시간으로 쓴다. 진하기는 45분 미만/45~74/75~109/110분 이상 4단계.

## 5. 화면별 필요 데이터

`●` = 읽는다(없으면 3절의 대체 표시), `○` = 선택. `✕` = 읽지 않는다.

| 데이터 | dashboard | daily | meal | weekly-review | season | today |
|---|---|---|---|---|---|---|
| `week` (`start`, `label`, `isoWeek`) | ● | ● (`start`) | ● (`start`, `label`) | ● | ● (`end`) | ● |
| `routine[]` | ✕ | ✕ | ✕ | ● | ● | ✕ |
| `plan[]` (3.2의 모든 필드) | ● | ● | ✕ | ● | ● (`kind`, `plannedMin`, `sport`, `title`, `date`, `time`) | ● |
| `workouts[]` 기본 열 | ● (`id`, `date`, `sport`, `name`, `attendance`, `start`, `end`, `deviceMin`, `distanceKm`, `avgHr`, `memo`) | ● (`id`, `date`, `sport`, `name`, `attendance`, `arrive`, `start`, `end`, `distanceKm`, `memo`, `source`) | ● (`id`, `date`, `sport`, `name`, `attendance`, `start`, `end`, `deviceMin`, `distanceKm`) | ● (`id`, `date`, `sport`, `name`, `attendance`, `arrive`, `start`, `end`, `deviceMin`, `distanceKm`, `memo`, `source`, `sourceId`) | ✕ | ● (`id`, `date`, `sport`, `name`, `attendance`, `arrive`, `start`, `end`, `deviceMin`, `distanceKm`, `avgHr`, `memo`, `source`, `sourceId`) |
| `workouts[]` [제안] 열 | `place`, `subType`, `zones`, `poolLengthM`, `pacePer100m`, `pacePerKm`, `avgSpeedKmh`, `avgPowerW`, `elevationM`, `indoor`, `fins`, `sets` | `place` | ✕ | `subType`, `zones`, `pacePer100m`, `pacePerKm`, `avgSpeedKmh`, `fins` | ✕ | `place`, `subType`, `pacePer100m`, `pacePerKm`, `avgSpeedKmh`, `sets` |
| `sleep[]` | ● (`wakeDate`, `start`, `wake`, `actualMin`) | ● (+ `source`) | ✕ | ● (+ `source`) | ✕ | ● (+ `source`) |
| `weight[]` | ● (`date`, `kg`) | ● (`date`, `time`, `kg`) | ✕ | ● (`date`, `time`, `kg`) | ✕ | ● (`date`, `time`, `kg`) |
| `meals[]` 기본 열 | ● (`date`, `time`, `meal`, `food`, `photo`) | ● (`date`, `time`, `meal`, `food`) | ● (`date`, `time`, `meal`, `food`, `photo`) | ● (`date`, `time`, `meal`, `food`, `photo`) | ✕ | ● (`date`, `time`, `meal`, `food`) |
| `meals[]` [제안] 열 | `rating`, `carbsG`, `workoutId`, `gut` | `preset`, `with`, `carbsG`, `workoutId` | `rating`, `preset`, `with`, `carbsG`, `workoutId`, `gut` | `rating`, `preset`, `with`, `carbsG`, `workoutId`, `gut` | ✕ | `rating`, `carbsG`, `workoutId`, `gut` |
| `commute[]` | ✕ | ● (전체) | ✕ | ● (전체) | ✕ | ● (전체) |
| `moves[]` | ● (`date`, `mode`, `km`, `arrive`, `depart`) | ● (전체) | ✕ | ● (전체) | ✕ | ● (`date`, `from`, `to`, `mode`, `km`, `trip`, `depart`, `arrive`) |
| `events[]` | ● (`type`, `start`, `end`, `title`) | ✕ | ✕ | ● (`start`, `end`, `title`, `type`) | ● (`type`, `start`, `end`, `title`) | ✕ |
| `weeklyReview` | ● (`patterns`, `adjustments`) | ✕ | ✕ | ● (`patterns`, `adjustments`, `confirmedAt`) | ✕ | ✕ |
| `history[]` | ● | ✕ | ✕ | ● | ● | ✕ |
| `yearHeat[]` | ● | ✕ | ✕ | ✕ | ✕ | ✕ |

화면 안에만 있는 합성 값은 다음 절에 따로 적었다. 이 값들은 실제 연결 전에 어디서 읽을지 정해야 한다.

## 6. 화면 코드에 고정된 값 (실제 연결 시 출처가 필요한 것)

샘플 화면이 공통 데이터가 아니라 **자기 파일 안에 상수로** 갖고 있는 값이다. 실제 연결 때 기록에서 읽도록 바꾸거나, 설정값으로 둘지 정해야 한다.

| 위치 | 값 | 내용 | 비고 |
|---|---|---|---|
| dashboard `PAST_PLAN_MIN` | 지난 7주 계획 총량(분) | 추세 차트의 점선 | 합성값. 기준 주는 `plan` 합계로 계산. 과거 주 계획 시간은 현재 어느 기록에도 없음 |
| dashboard `CONFIRMED_SKIPS` | `날짜|세션 제목` 집합 | 주말 점검에서 "생략"으로 확인된 계획 | 기록에서는 `불참` 행으로 대체되어야 함(4.1) |
| dashboard `CARB_TARGET_GPH` | `{ bike: 60 }` | 시간당 탄수화물 목표 | 설정값 필요 |
| dashboard `VIEWS` | 보기 시점 2개 | 주중/주 마감 미리보기용 | 실제에서는 "지금 시각"으로 대체 |
| meal `TARGET_CARBS_PER_H` | 60 | 목표 시간당 탄수화물 | 주석에 "기록 쪽 설정값으로 대체 예정" |
| meal `PRESET` | `아침 기본` | 고구마 1개·달걀 2개·사과 1개의 이름과 구성 | `preset` 값과 문자열이 같아야 일치 판정 |
| meal `planFor()` | 평일 점심=동료, 저녁=월·수·금 집 / 화·목 외식(수영장 전) | 식사 계획 | `docs/DESIGN.md` 12월 절에서 옮김 |
| daily/today `WEIGH_DAYS`, 월·수·금 | 체중 측정 계획 요일 | "측정일 · 미확인" 판정 | 설정값 또는 루틴에서 읽어야 함 |
| daily `NOON` / dashboard | 12:00 | 오전·저녁 세션 구분 | |
| today `DEFAULT_DATE` | `2026-12-05` | 처음 보여 줄 날짜 | 실제에서는 오늘 날짜 |
| season `season-plan.js` | 기간 구분·주별 계획 시간·`raceInfo`(구간 거리, 상태, 짧은 이름)·누적 거리 비유 | 로드맵 | 파일 첫머리에 `isExample: true`. 실제 계획은 기록 쪽에서 정함 |
| weekly-review | 오전 첫 루틴 시각 | 기상 시각과 비교 | `routine`에서 계산(정오 이전 중 가장 이른 것) |

## 7. Codex에 확인할 질문

1. **`rating` 판정 주체**: 끼니 평가(`great`~`bad`)를 사용자가 직접 입력하나, AI가 메모를 보고 정하나? 판정 주체를 구분해 표시할 열이 필요한가? 화면은 "기록에 적힌 값을 그대로 보여 주고 판정하지 않는다"는 전제로 만들었다. 판정 주체를 표시하는 열, 평가 기준 예시(기록 쪽에서 확정), 하이라이트에 이유를 보여 줄 식단 `메모`(`note`) 열을 함께 제안한다.
2. **`plan.kind`(base·change·candidate)를 시트에 어떻게 둘지**: `주간 루틴`(요일·예정 시각·강습명)에는 날짜별 계획·변경·후보·분량이 없다. 별도 탭(예: `주간 계획`)을 둘지, 기존 탭에 열을 더할지 정해야 한다. 완료율 규칙이 `kind`에 의존하므로 `kind`가 비면 후보를 안 해도 "미기록"으로 센다.
3. **계획 ↔ 운동 연결**: `plan.workoutId`로 계획과 운동 행을 어떻게 잇나? 계획 행에 운동 ID 열을 둘지, 운동 행에 계획 ID를 둘지. 후보를 안 한 경우 연결이 비는 것이 정상인데, 이를 "기록 누락"과 구별할 방법이 필요하다.
4. **`불참`과 "행 없음"의 구분**: 기본 계획을 안 했을 때 `참석 상태 = 불참` 행을 남기는지, 행을 만들지 않는지. 화면은 행이 없으면 "미기록"(확인 필요)으로 보고 미실행으로 추정하지 않는다.
5. **참석 상태 값 목록**: 샘플은 `참석`·`불참`·`예정`·`미확인` 네 가지를 쓴다. 운영 기준에는 값 목록이 없다.
6. **`종목` 값**: 시트에는 한글(수영·라이딩·러닝·기타)로 적을지, 화면이 쓰는 영어 코드(`swim`·`bike`·`run`·`other`)를 쓸지. 연결 층에서 변환하면 되지만 어느 쪽이 원본인지 필요하다.
7. **`운동 / 이동`의 `출발`·`도착`이 장소인지 시각인지**: 샘플은 장소(`from`/`to`)로 읽고 시각은 `depart`/`arrive`로 따로 두었다. 운영 기준의 두 열이 어느 쪽인가? 시각도 기록한다면 열이 더 필요하다. 또 퇴근 구간 판정이 `from === '회사'` 문자열에 의존하므로 장소 이름 규칙이 필요하다.
8. **출퇴근·이동 중복 규칙**: 화·목처럼 퇴근 구간을 운동 이동으로 넣고 출퇴근에는 `편도`만 적는 방식이 맞나? 맞다면 `편도` 표기와 `집 도착` 공란이 "미확인"이 아니라 정상임을 시트에 남길 방법이 있나? 샘플의 중복 제거 키는 `날짜|수단|구간`(구간은 집↔회사 등)이다. 기록 쪽의 "같은 구간" 정의와 같은지 확인이 필요하다.
9. **원본 ID 중복 처리**: 같은 운동이 Garmin과 Strava에 모두 있을 때 `운동 ID`를 하나로 합친 한 행으로 올 것인가, 행이 둘이고 화면이 합쳐야 하나? 샘플은 `id`로만 중복을 제거한다.
10. **수면 관측값 두 개**: 실시간 기상 로그와 기기값이 다를 때 둘을 보존한다고 했다. 화면은 한 건(`wake`, `start`, `actualMin`, `source`)만 읽는다. 주간 통계는 기기값을 우선한다고 했으므로, 두 값을 어느 열에 둘지, 화면에 둘 다 보여야 하는지 알려 주길 바란다.
11. **시각 형식**: 출퇴근 문서는 샘플에서 `HH:mm`으로 두었다. 운영 기준은 "날짜와 시간대가 보존되는 값"이다. 출퇴근 문서의 시각도 ISO로 받을 수 있나? 해외 일정의 현지 시각·시간대 표시는 화면이 아직 다루지 않는다(`week.timezone`도 읽지 않음).
12. **`식단`의 `보급` 끼니**: 샘플은 `끼니 = 보급`과 `carbsG`·`workoutId`·`gut`를 쓴다. 보급을 식단 탭의 끼니로 둘지, 운동 행에 붙일지, 별도 탭으로 둘지. `supplyType`(젤·음료·바·음식)과 속 상태 값 목록(편안·약간 불편·불편 등)도 정해야 한다.
13. **`한 주 집계`(`history`)와 히트맵의 원본**: 지난 주 집계(분·거리·수면 평균·체중 평균·세션 수/계획 수)와 84일 히트맵은 운영 기준 탭에 없다. 숫자는 코드나 시트 수식으로 집계한다고 했으므로, 화면이 원본 행(운동·수면·체중)에서 계산해도 되는지, 집계 탭을 따로 둘지 알려 주길 바란다. 과거 주의 계획 시간(`plan`)은 기록이 있어야 계획 대비 추세를 그릴 수 있다.
14. **`주간 점검`의 항목 나누기**: 운영 기준은 한 행에 "확인한 패턴"과 "다음 주 조정 사항"이다. 화면은 문장 배열로 읽는다. 구분 문자(줄바꿈 등)를 정해야 한다. 또 `confirmedAt`(확정 시각)과 "유지할 점" 열을 추가할지.
15. **`events`의 `유형`과 대회 부가 정보**: season은 `유형 = 대회`인 행만 사용한다. 대회 카드의 구간 거리·신청 상태·짧은 이름은 지금 화면 안의 합성 값이다. 운동 시트에서 읽을지, 링크한 대회 문서에서 읽을지, 화면에서 빼도 되는지.
16. **설정값 위치**: 6절의 값(시간당 탄수화물 목표, 체중 측정 요일, `아침 기본` 구성 등)을 어디에 둘지. 시트의 설정 탭, 문서, 코드 상수 중 정해 주길 바란다.
17. **`kg`·`km` 등의 단위와 정렬**: 화면은 거리를 km로, 수영도 km로 받아 m로 환산한다. 체중 스파크라인은 날짜순 정렬을 가정한다. 시트에서 이 가정이 깨질 수 있는지.

## 8. 연결 전 체크리스트 (디자인 쪽 요청)

- 실제 연결 어댑터는 시트 행을 이 문서의 샘플 키 형태(`window.SAMPLE`과 같은 모양)로 바꿔 주면 화면 코드를 거의 건드리지 않는다. 그 층을 어디에 둘지는 Codex가 정한다.
- 값을 알 수 없으면 반드시 `null`(또는 생략)로 두고 예정값·추정값으로 대신 채우지 않는다. 화면은 이를 `미확인`으로 보여 주도록 만들어져 있다.
- 3절에서 "코드가 항상 있다고 가정"한 `history`, `yearHeat`는 빈 배열이라도 넘겨야 오류가 나지 않는다.
- 3절에 적은 가드 부족(계획 합계 0 나눗셈, 툴팁의 `undefined`)은 디자인 쪽에서 고칠 항목이며, 기록 쪽 작업이 아니다.
