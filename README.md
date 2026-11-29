# Endurance Training Dashboard

운동·식사·수면 기록을 한곳에서 보고, 매주 실제 기록을 바탕으로 다음 주 계획을 조정하는 개인 운동 대시보드입니다.

[![Deploy to GitHub Pages](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml)

## 바로 보기

**[Endurance Training Dashboard 열기](https://kthss01.github.io/endurance-training-dashboard/)**

> GitHub 저장소의 Settings → Pages에서 Source를 **GitHub Actions**로 선택하면 위 주소에 배포됩니다.

현재 버전은 개인 기록을 포함하지 않는 합성 데이터 기반의 정적 프로토타입입니다. 월요일부터 일요일까지를 한 주로 보고 기본 시간대는 `Asia/Seoul`입니다. 실제 기록 연결 전까지 화면의 수치와 저장 버튼은 예시이며 외부 문서에 기록하지 않습니다.

## 실행

별도 설치나 빌드 없이 `dist/index.html`을 브라우저에서 열 수 있습니다. 로컬 서버로 확인하려면 다음처럼 실행합니다.

```powershell
npx serve dist
```

## GitHub Pages 배포

`main` 브랜치에 푸시하면 [`.github/workflows/pages.yml`](.github/workflows/pages.yml)이 `dist/` 폴더를 GitHub Pages에 배포합니다. Actions 실행이 끝난 뒤 위의 **바로 보기** 링크에서 확인할 수 있습니다.

## 포함된 화면

- 이번 주 계획과 실제 운동 비교
- 수영·자전거·러닝의 시간, 횟수, 최근 4주 추세
- 수면과 식사·훈련 보급 메모
- 주말 리뷰와 다음 주 조정안
- 2027년 목표 대회 일정

앞으로의 기록 저장 위치, 고정 스키마, 자연어 입력·정정 및 주말 점검 방식은 [docs/OPERATIONS.md](docs/OPERATIONS.md)를 기준으로 관리합니다. 대시보드 관점의 간단한 흐름은 [docs/WORKFLOW.md](docs/WORKFLOW.md)를 참고하세요.

## 문서

- [docs/OPERATIONS.md](docs/OPERATIONS.md) — 기록 저장 위치, 고정 스키마, 정정 및 주말 점검의 기준
- [docs/WORKFLOW.md](docs/WORKFLOW.md) — 기록 원칙과 주말 리뷰 절차
- [docs/DESIGN.md](docs/DESIGN.md) — 민트 테마, 기록 시각화, 종목별 애니메이션, 식단 캐릭터 디자인 방향(초안)
- [docs/WEEKLY_REVIEW.md](docs/WEEKLY_REVIEW.md) — 주간 분석 화면 기획(초안, 구현 예정)
- [docs/RACE_INTEGRATION.md](docs/RACE_INTEGRATION.md) — 대회 문서와 통합 운동 계획·회복·대시보드 연결 검토안
- [docs/STRAVA_REVIEW.md](docs/STRAVA_REVIEW.md) — Strava 주간 검토 자동화 설정과 운영 방법
