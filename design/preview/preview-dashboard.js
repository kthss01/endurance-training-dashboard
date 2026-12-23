// 미리보기: 로그인 후 화면을 합성 body로 그린다(Firebase 없음).
import { BODIES } from './preview-data.js';

export async function showPreviewDashboard(which, raceNotes = '') {
  const { initShell } = await import('../../pages-public/shell.js');
  const { renderReport } = await import('../../pages-public/report.js');
  const shell = initShell();
  // 실제 기록처럼 대회 구획이 섞인 글을 넘겨, 주간 화면에서는 빠지는지도 함께 본다
  const body = [raceNotes, BODIES[which] ?? BODIES.week].filter(Boolean).join('\n');
  const report = document.querySelector('#report');
  if (body.trim()) {
    shell.showDashboard(true);
    const sub = document.querySelector('#dashboard-sub');
    renderReport(report, body, {
      today: new URLSearchParams(location.search).get('today') || undefined,
      onRender({ period }) {
        sub.textContent = period ? `${period} · 합성 예시` : '합성 예시';
        sub.hidden = false;
        shell.updateNav();
      },
    });
  } else {
    shell.showDashboard(true, '등록된 상세 기록이 없습니다.');
  }
  shell.updateNav();
  document.querySelector('#sharing').hidden = false;
}
