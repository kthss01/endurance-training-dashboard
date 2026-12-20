# Endurance Training Dashboard

운동·식사·수면 기록을 한곳에서 보고, 매주 실제 기록을 바탕으로 다음 주 계획을 조정하는 개인 운동 대시보드입니다.

[![Deploy to GitHub Pages](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml)

## 바로 보기

**[Endurance Training Dashboard 열기](https://kthss01.github.io/endurance-training-dashboard/)**

> GitHub 저장소의 Settings → Pages에서 Source를 **GitHub Actions**로 선택하면 위 주소에 배포됩니다.

공개 승인된 운동 요약이 있으면 첫 화면에 표시합니다. 상세 기록은 같은 주소에서 소유자 Google 계정으로 로그인해 조회합니다. Firebase 설정 전에는 상세 로그인이 비활성화됩니다.

## 실행

공개 화면을 로컬 서버로 확인하려면 다음처럼 실행합니다.

```powershell
node scripts/build-public.mjs
npx serve .pages-output
```

## GitHub Pages 배포

`main` 브랜치에 푸시하면 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)이 공개 전용 폴더에서 허용 목록의 파일만 골라 배포합니다. 운동 요약은 공개 승인을 받은 값만 `pages-public/index.html`에 반영합니다.

## 상세 기록 연결

1. 전용 Firebase 프로젝트에서 웹 앱을 등록하고 Authentication의 Google 로그인을 켭니다. 승인된 도메인에 `kthss01.github.io`를 추가합니다.
2. Cloud Firestore를 프로덕션 모드로 만들고 [firestore.rules](firestore.rules)의 규칙을 게시합니다.
3. Firebase 웹 설정의 `apiKey`, `authDomain`, `projectId`, `appId`만 JSON으로 GitHub Actions 저장소 변수 `FIREBASE_WEB_CONFIG`에 등록하고 Pages 워크플로를 다시 실행합니다.
4. 배포 화면에서 소유자 Google 계정으로 로그인한 뒤 Firebase Authentication에서 해당 계정의 UID를 확인합니다. Firestore 콘솔에서 `access/dashboard` 문서의 문자열 `ownerUid`에 그 UID를 입력합니다.
5. `privateDashboard/latest` 문서의 문자열 `body`에 테스트 문구를 넣고 소유자만 볼 수 있는지 확인합니다. 로그아웃 상태 및 다른 Google 계정에서 조회가 거부되는지 확인한 후 실제 상세 기록을 입력합니다.

### 공개 운동 요약

로그인 후 "공개 설정"에서 공개할 항목(운동 횟수, 수영·자전거·러닝 거리, 총 운동 시간)만 고르면 값은 상세 기록의 완료 운동에서 자동으로 계산됩니다. 이동은 빼고, 적힌 시간과 거리만 더합니다. 체크와 해제는 즉시 저장되며, 해제한 항목은 과거 기간에서도 지웁니다. 마지막으로 공개한 항목만 소유자 로그인 시와 로그인 중 상세 기록 변경 시 자동 갱신됩니다. 소유자 화면이 닫힌 동안의 변경은 다음 로그인 때 반영됩니다. 공개 문서에는 선택된 숫자와 기간 정보만 저장됩니다.

- `publicDashboard/summary`: 누적 합계. 공개된 주간 값을 모두 더한 값입니다.
- `publicPeriods/{id}`: 주간(`w-월요일날짜`)과 월간(`m-연-월`) 값입니다. 기록에서 빠진 예전 기간도 그대로 남깁니다. 이미 공개된 기간이 더 많은 날을 담고 있으면 덮어쓰지 않습니다.

로그인 전 화면에서는 주간·월간·누적 탭과 기간별 막대로 이 값을 보여 줍니다. 주간·월간 공개를 쓰려면 `publicPeriods` 규칙이 들어간 [firestore.rules](firestore.rules)를 다시 게시해야 합니다.

상세 기록은 콘솔에서 관리하며 외부 기록 원본과 자동 동기화하지 않습니다. 과거 공개 파일은 현재 배포에서 제외해도 Git 이력, 외부 포크나 캐시에 남을 수 있습니다.

앞으로의 기록 저장 위치, 고정 스키마, 자연어 입력·정정 및 주말 점검 방식은 [docs/OPERATIONS.md](docs/OPERATIONS.md)를 기준으로 관리합니다. 대시보드 관점의 간단한 흐름은 [docs/WORKFLOW.md](docs/WORKFLOW.md)를 참고하세요.

## 문서

- [docs/OPERATIONS.md](docs/OPERATIONS.md) — 기록 저장 위치, 고정 스키마, 정정 및 주말 점검의 기준
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — 기록 원칙과 주말 리뷰 절차
- [docs/DESIGN.md](docs/DESIGN.md) — 민트 테마, 기록 시각화, 종목별 애니메이션, 식단 캐릭터 디자인 방향(초안)
- [docs/WEEKLY_REVIEW.md](docs/WEEKLY_REVIEW.md) — 주간 분석 화면 기획(초안, 구현 예정)
- [docs/RACE_INTEGRATION.md](docs/RACE_INTEGRATION.md) — 대회 문서와 통합 운동 계획·회복·대시보드 연결 검토안
- [docs/STRAVA_REVIEW.md](docs/STRAVA_REVIEW.md) — Strava 주간 검토 자동화 설정과 운영 방법
