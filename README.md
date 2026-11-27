# Endurance Training Dashboard

운동·식사·수면 기록을 한곳에서 보고, 매주 실제 기록을 바탕으로 다음 주 계획을 조정하는 개인 운동 대시보드입니다.

[![Deploy to GitHub Pages](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml/badge.svg)](https://github.com/kthss01/endurance-training-dashboard/actions/workflows/pages.yml)

## 바로 보기

**[Endurance Training Dashboard 열기](https://kthss01.github.io/endurance-training-dashboard/)**

> GitHub 저장소의 Settings → Pages에서 Source를 **GitHub Actions**로 선택하면 위 주소에 배포됩니다.

현재 버전은 개인 기록을 포함하지 않는 합성 데이터 기반의 정적 프로토타입입니다. 월요일부터 일요일까지를 한 주로 보고 모든 날짜와 시간은 한국시간(KST)을 기준으로 표시합니다.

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

자세한 데이터 원칙과 주간 점검 흐름은 [docs/WORKFLOW.md](docs/WORKFLOW.md)를 참고하세요.
