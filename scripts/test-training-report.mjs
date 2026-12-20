// 실행: node scripts/test-training-report.mjs
// 실제 개인 기록을 사용하지 않고 훈련 집계와 SVG 요일별 표시를 점검한다.
import assert from 'node:assert/strict';

globalThis.window = { matchMedia: () => ({ matches: true }) };
globalThis.addEventListener = () => {};
await import('../pages-public/components.js');
const { parseBody, publicPeriods } = await import('../pages-public/report.js');
const sample = `## 2월 3일 (화)
• 자전거 계획 · 수행 여부 확인 전
• 지상훈련 완료 · 시간 미확인
• 전기자전거 이동 20분
## 2월 4일 (수)
• 러닝 실행 기록 없음 · 본인 확인 전
• 13:00 수영 완료 · 900m · 0:25:00
• 14:00 수영 완료 · 500m · 0:15:00
• 기구 필라테스 완료 · 30분
## 2월 5일 (목)
• 라이딩 예정
• 러닝 미실시`;
const workouts = parseBody(sample).days.flatMap(d => d.items).filter(i => i.kind === 'workout');
assert.deepEqual(workouts.map(w => w.status), ['missed', 'done', 'missed', 'done', 'done', 'done', 'planned', 'missed']);
assert.equal(workouts[1].minutes, null);
assert.deepEqual(publicPeriods(sample).total, {
  days: 3, sessions: 4, swimKm: 1.4, bikeKm: 0, runKm: 0, minutes: 70,
});

const chart = {};
window.Cmp.stackedBars(chart, [
  { label: '화', untimed: 'other', detail: '지상훈련 완료 · 시간 미기록' },
  { label: '수', swim: 40, other: 30, detail: '수영과 필라테스' },
], { animate: false });
assert.match(chart.innerHTML, /<circle [^>]*fill="var\(--other\)"/);
assert.equal(chart.innerHTML.match(/class="tr-hit"/g).length, 2);
assert.match(chart.innerHTML, /aria-label="지상훈련 완료 · 시간 미기록"/);
assert.doesNotMatch(chart.innerHTML, /NaN|undefined/);
console.log('운동 상태·집계·요일 표시 검사 통과');
