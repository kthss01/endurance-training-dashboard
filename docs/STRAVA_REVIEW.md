# Strava 주간 검토 설정

일상 기록은 기존 [운영 기준](OPERATIONS.md)에 따라 Google Docs와 Google Sheets에 입력한다. 검토할 때만 Strava 활동을 조회해 본인 전용 HTML 표에서 대조한다. 예약 실행은 월요일 07:15(한국 시간)에 지난 월요일부터 일요일까지를 조회한다. 일요일 저녁에 먼저 검토할 때는 수동 실행에서 해당 주의 월요일을 선택한다.

Strava API 정책에 따라 검토표는 본인만 접근하는 GitHub 저장소에 하루 동안 보관한다. 검토표와 API 데이터를 Google 문서·시트, 공개 대시보드, AI 도구에 복사하지 않는다. Google 문서에는 직접 남긴 운동 기록과 회고를 관리한다. Strava 연결을 해제할 때는 예약을 끄고 남은 검토표와 다운로드한 파일을 삭제한다. [Strava API 정책](https://www.strava.com/legal/api_policy)

## 최초 설정

1. [Strava API 설정](https://www.strava.com/settings/api)에서 앱을 만들고 **Authorization Callback Domain**을 `localhost`로 설정한다. 앱의 Client ID와 Client Secret을 준비한다. 신규 앱 생성에는 Strava 구독이 필요하다. [Strava 시작 가이드](https://developers.strava.com/docs/getting-started/)
2. 본인만 접근하는 **개인 비공개 GitHub 저장소**를 만든다. 기본 브랜치에 `.github/workflows/strava-review.yml`과 `scripts/strava-review.mjs`를 같은 경로로 올린다. 저장소에 다른 사용자를 초대하지 않는다. [Actions 결과 다운로드 권한](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/download-workflow-artifacts)
3. Google Cloud 프로젝트에서 **Secret Manager API**를 활성화하고 전역 시크릿 `strava-review-refresh-token`을 만든다. 콘솔에서 초기 값이 필요하면 임시 값 `pending`을 넣는다. 이 작업 전용 서비스 계정을 만들고 해당 시크릿에만 **Secret Manager Secret Accessor**와 **Secret Manager Secret Version Adder** 역할을 부여한다. 서비스 계정 JSON 키는 저장소 밖에 저장한다. [버전 조회 권한](https://docs.cloud.google.com/secret-manager/docs/access-secret-version) · [버전 추가 권한](https://docs.cloud.google.com/secret-manager/docs/add-secret-version)
4. 비공개 저장소의 **Settings → Secrets and variables → Actions**에 아래 값을 등록한다.

   | 종류 | 이름 | 값 |
   |---|---|---|
   | Variable | `STRAVA_CLIENT_ID` | Strava 앱의 Client ID |
   | Variable | `STRAVA_TOKEN_SECRET` | `projects/PROJECT_ID/secrets/strava-review-refresh-token` |
   | Secret | `STRAVA_CLIENT_SECRET` | Strava 앱의 Client Secret |
   | Secret | `STRAVA_GOOGLE_CREDENTIALS` | 서비스 계정 JSON 키 파일의 전체 내용 |

5. PowerShell에서 프로젝트를 열고 아래 명령을 실행한다. 출력된 URL에서 Strava 권한을 직접 승인한 뒤 주소창의 `localhost` URL 전체를 **같은 터미널**에 붙여 넣는다. 로컬 서버를 띄우지 않아 연결 실패 화면이 표시될 수 있으며, 주소창 URL로 승인을 마친다. `나만 보기` 활동도 필요하면 마지막 명령에 `--include-private`를 추가한다. 승인 URL과 Secret은 채팅으로 공유하지 않는다.

   ```powershell
   $env:GOOGLE_APPLICATION_CREDENTIALS = 'C:\경로\strava-review-service-account.json'
   $env:STRAVA_TOKEN_SECRET = 'projects/PROJECT_ID/secrets/strava-review-refresh-token'
   $env:STRAVA_CLIENT_ID = Read-Host 'Strava Client ID'
   $env:STRAVA_CLIENT_SECRET = Read-Host 'Strava Client Secret' -MaskInput
   try {
       node scripts/strava-review.mjs authorize
   } finally {
       Remove-Item Env:STRAVA_CLIENT_SECRET
   }
   ```

## 첫 실행과 예약 켜기

1. **Actions → Strava 주간 검토 → Run workflow**에서 기본 브랜치를 선택한다. 최근 완료된 주는 시작일을 비우고, 다른 주는 월요일 날짜를 `YYYY-MM-DD`로 적는다.
2. 실행 상세의 **Artifacts → strava-weekly-review** ZIP을 풀어 HTML을 연다. Google 운동 기록과 대조해 같은 운동을 한 번만 검토한다. 시작 시각은 한국 시간으로 표시하며, 누락된 값은 공란이다.
3. 같은 주를 한 번 더 실행해 정상적으로 조회되는지 확인한다. 각 실행은 해당 주의 활동 ID 중복을 제거해 새 검토표를 만든다.
4. Actions 변수 `STRAVA_SCHEDULE_ENABLED`를 `true`로 만들면 주 1회 예약이 활성화된다. 예약 실행이 지연되거나 늦게 올라온 기록이 있으면 수동으로 같은 주를 다시 조회한다. [GitHub Actions 실행 방식](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)

Strava가 갱신 토큰을 바꾸면 워크플로가 Secret Manager에 새 버전을 기록한다. 토큰 저장 오류가 계속되면 시크릿 권한을 확인하고 최초 승인 명령을 다시 실행한다. 기존의 수동 운동 기록은 그대로 유지된다.
