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

// 최신 주를 앞에 붙여도 이동과 미확인 계획은 제외하고, 시간 없는 보강은 횟수만 센다.
const weekly = publicPeriods(`# 2026년 10주차 · 3월 2–8일
## 3월 2일 (월)
• 근력 완료 · 플랭크 · 시간 미확인
• 19:00 가상 러닝 완료 · 4.20km · 0:25:36
• 전기자전거 이동 2건 · 18km
## 3월 3일 (화)
• 07:00 Zwift 완료 · 8.50km · 0:20:15
• 지상훈련 참석 미확인
## 3월 4일 (수)
• 07:05 수영 완료 · 800m · 0:16:10 · 25m 풀
기기 경과 35분과 종료 보고는 별도.
## 3월 7일 (토)
• 기구 필라테스 완료 · 40분 기준
# 2026년 9주차 · 2월 23일–3월 1일
## 2월 23일 (월)
• 러닝 완료 · 3km · 20분`);
assert.deepEqual(weekly.weeks.map(w => w.id), ['w-2026-02-23', 'w-2026-03-02']);
assert.deepEqual(weekly.weeks[1], {
  id: 'w-2026-03-02', kind: 'week', start: '2026-03-02',
  days: 4, sessions: 5, swimKm: 0.8, bikeKm: 8.5, runKm: 4.2, minutes: 102,
});
assert.equal(weekly.total.sessions, 6);
assert.equal(weekly.total.minutes, 122);

const chart = {};
window.Cmp.stackedBars(chart, [
  { label: '화', untimed: 'other', detail: '지상훈련 완료 · 시간 미기록' },
  { label: '수', swim: 40, other: 30, detail: '수영과 필라테스' },
], { animate: false });
assert.match(chart.innerHTML, /<circle [^>]*fill="var\(--other\)"/);
assert.equal(chart.innerHTML.match(/class="tr-hit"/g).length, 2);
assert.match(chart.innerHTML, /aria-label="지상훈련 완료 · 시간 미기록"/);
assert.doesNotMatch(chart.innerHTML, /NaN|undefined/);

// 시각이 끼니보다 앞에 오는 식사 줄, 취침~기상 범위, 시각 뒤 '에'로 시작하는 음식 이름
const [, alt] = parseBody(`## 2월 7일 (토)
• 식사: 시각은 적힌 것만 표시 07:10 아침 · 죽, 김 09:30 간식 · 에이드 2개 추가 18:20 저녁 · 국수 (산책 후, 18:40 종료)
• 취침~기상 00:20–07:05, 13:00–14:10.
## 2월 8일 (일)
• 식사: 아침 08:10에 빵, 간식 22:40 에이드·과자
• 취침 23:30 · 기상 06:40`).days.map(d => d.items).reduce((o, items) => [o[0], [...o[1], items]], [0, []]);
const names = items => items.find(i => i.kind === 'meal').meals.map(m => [m.slot, m.time, m.foods.join('+')]);
const sleepAt = items => { const { bed, wake } = items.find(i => i.kind === 'sleep').sleep; return [bed, wake]; };
assert.deepEqual(names(alt[0]), [['아침', 430, '죽+김'], ['간식', 570, '에이드 2개 추가'], ['저녁', 1100, '국수']]);
assert.deepEqual(sleepAt(alt[0]), [20, 425]);
assert.deepEqual(names(alt[1]), [['아침', 490, '빵'], ['간식', 1360, '에이드+과자']]);
assert.deepEqual(sleepAt(alt[1]), [1410, 400]);
console.log('운동 상태·집계·요일 표시 검사 통과');

// ── 대회 구획 ── (합성 예시만 쓴다)
const { stripRaces, parseRaces, buildSeason } = await import('../pages-public/race.js');
const races = `## 대회 문서
• 예시 문서: https://example.com/doc
## 대회 2027-02-21 안양 장거리수영
• 상태: 확정
• 접수: 완료 · 예시 확인
• 숙소: 예약 확보 필요
• 교통: 완료 여부 미확인
• 장비: [x] 수모, [ ] 수건(여분, 큰 것)
• 마감: 2027-01-12 18:00 예시 마감
• 마감: [x] 2027-01-08 끝난 마감
• 모르는 이름: 그대로 남길 줄
## 대회 2027-01-24 가상 마라톤
• 접수: 완료
## 대회 2027-03-07 가상 풀코스
• 상태: 확정
• 종목: 런 42.195km
## 대회 후보
• 2026-12-27 가상 후보 마라톤 · 고민 중
• 2027-07-03~04 가상 브레베 300K
• 미정 가상 오픈워터
`;
// 구획을 어디에 두어도 하루 기록과 공개 합계는 그대로다. 정해 둔 제목이 아니면 일반 메모로 남는다
for (const mixed of [races + sample, `${sample}\n${races}`]) {
  assert.deepEqual(publicPeriods(mixed), publicPeriods(sample));
  assert.deepEqual(parseBody(stripRaces(mixed)).days, parseBody(sample).days);
}
assert.equal(stripRaces(sample), sample);
for (const free of ['## 대회 메모\n• 자유롭게 쓴 글', '## 대회 2027-13-40 틀린 날짜\n• 메모']) assert.equal(stripRaces(free), free);

const parsed = parseRaces(races);
assert.deepEqual(parsed.docs, [['예시 문서', 'https://example.com/doc']]);
const [anyang] = parsed.races;
assert.deepEqual([anyang.prep.reg.state, anyang.prep.stay.state, anyang.prep.move.state], ['done', 'todo', 'unknown']);
assert.deepEqual(anyang.gear, [{ text: '수모', done: true }, { text: '수건(여분, 큰 것)', done: false }]);
assert.deepEqual(anyang.dues.map(d => [d.date, d.time, d.text, d.done]), [['2027-01-12', '18:00', '예시 마감', false], ['2027-01-08', null, '끝난 마감', true]]);
assert.deepEqual(anyang.memo, ['모르는 이름: 그대로 남길 줄']);

const season = buildSeason(races, '2026-12-23');
assert.equal(season.next.date, '2027-02-21'); // 더 이른 후보와 상태 미확인 대회는 다음 대회가 되지 않는다
assert.equal(season.upcoming.filter(r => r.date === '2027-02-21').length, 1); // 공개 일정과 한 대회로 합친다
assert.ok(season.upcoming.some(r => r.title === '가상 풀코스'));
assert.deepEqual(season.others.map(r => r.status), ['후보', null, '후보', '후보']);
assert.deepEqual(season.dues.map(d => d.text), ['예시 마감']);
assert.equal(parseRaces('## 대회 후보\n• 2028-03 가상 트레일런 · 가상 철인3종과 비교').races[0].type, 'trail'); // 종류는 메모보다 이름으로 정한다
assert.equal(buildSeason('', '2027-02-22').past[0].result, null); // 결과를 적지 않은 지난 대회는 비워 둔다
assert.equal(buildSeason(races.replace('확정', '취소'), '2026-12-23').next.date, '2027-02-28');

// ── 브레베 → PBP ── (합성 예시만 쓴다)
const { buildBrevets, brevetHTML } = await import('../pages-public/brevet.js');
const { BREVET_NOTES, BREVET_EARLY } = await import('../design/preview/preview-data.js');
const brevets = (body, today = '2026-12-23') => buildBrevets(buildSeason(body, today));
const view = m => m.slots.map(s => [s.dist, s.main?.state ?? null, s.alts.length]);
assert.equal(brevets(races.replace(/.*브레베.*\n/, '')), null); // 브레베가 없으면 구획을 만들지 않는다
const pbpOnly = BREVET_NOTES.replace(/^.*가상 가을 브레베 1000K.*\n/m, '');
const pbp = brevets(pbpOnly);
assert.deepEqual(view(pbp), [[200, 'done', 1], [300, 'fixed', 0], [400, 'plan', 0], [600, 'cand', 1]]);
assert.deepEqual([pbp.done, pbp.set, pbp.mine, pbp.goal.state], [1, 3, '2027-01-30', 'cand']); // 후보는 일정 잡음으로 세지 않는다
assert.deepEqual(pbp.rest.map(b => [b.kind, b.why]), [['permanent', '퍼머넌트 · 자격에 안 들어감'], ['sr', 'SR-600 · 자격에 안 들어감'], ['brm', '날짜 미확인']]);
assert.equal(brevets(pbpOnly.replace('완주 11:42', '미완주')).done, 0);
assert.equal(brevets(pbpOnly.replace('• 상태: 완료\n• 결과: 완주 11:42', '• 상태: 확정')).done, 0); // 지난 브레베도 결과가 없으면 완주로 세지 않는다
assert.equal(brevets(pbpOnly.replace('같은 날 PBP 사전등록', '메모')).mine, null);
const swap = brevets('## 대회 예정\n• 2027-04-03 가상 A 브레베 400K\n• 2027-04-24 가상 B 브레베 400K\n• 2027-08-22~26 PBP 1200K');
assert.deepEqual(swap.slots.map(s => [s.main?.dist ?? null, s.swap]), [[null, false], [400, true], [400, false], [null, false]]); // 남는 긴 BRM 하나로 빈 칸 하나만 채운다
assert.deepEqual(view(brevets(BREVET_EARLY)), [[200, 'cand', 0], [300, null, 0], [400, 'cand', 0], [600, null, 0]]);
assert.deepEqual(pbp.slots[1].main.race.legs, [{ sport: 'bike', km: 300 }]);
assert.equal(brevets('## 대회 후보\n• 미정 가상 브레베 200K 또는 300K').rest[0].dist, null); // 거리를 정하지 않은 후보
assert.ok(brevetHTML(pbp).includes('내 사전등록') && !/undefined|NaN|null/.test(brevetHTML(pbp) + brevetHTML(brevets(BREVET_EARLY))));
console.log('대회 구획 해석·합계 분리·다음 대회·브레베 자격 검사 통과');


// 국내 1000K·1200K를 PBP 대신 선택할 수 있어도 달력상 SR은 독립적으로 평가한다.
const multi = `${BREVET_NOTES}
## 대회 2027-06-05~09 가상 초장거리 1200K LRM
• 상태: 후보
• 제한: 90시간
• 접수: 미확인
• 목표: 조건부 검토
• 메모: 가상 자격 확인 및 다른 대회 조정 필요
`;
const bm = brevets(multi);
assert.equal(bm.domestic, true);
assert.deepEqual(bm.goals.map(b => [b.dist, b.kind, b.state]), [[1200, 'lrm', 'cand'], [1200, 'pbp', 'cand'], [1000, 'brm', 'cand']]);
assert.equal(bm.done, 0); // 전년도 BRM은 올해 SR에 포함하지 않는다
assert.equal(bm.pbp.done, 1); // PBP는 공식 자격 기간으로 별도 집계
assert.ok(bm.slots.every(s => !s.main || s.main.dist < 1000)); // 초장거리 목표는 사전 SR 준비 칸에 넣지 않는다
const html = brevetHTML(bm);
assert.match(html, /SR · 초장거리 도전/);
assert.match(html, /1200K/);
assert.match(html, /1000K/);
assert.match(html, /90시간/);
assert.match(html, /PBP 등록 순서 \(참가 시\)/);
assert.match(html, /접수 미확인/);
assert.match(html, /조건부 검토/);
assert.doesNotMatch(html, /undefined|NaN|null/);
const domesticOnly = brevets(multi.replace(/^.*PBP 1200K.*\n/m, ''));
assert.equal(domesticOnly.rule, null);
assert.equal(domesticOnly.goals.length, 2);
assert.doesNotMatch(brevetHTML(domesticOnly), /PBP 등록 순서/);
const cancelled = brevets(multi.replace('• 상태: 후보\n• 제한: 90시간','• 상태: 취소\n• 제한: 90시간'));
assert.equal(cancelled.goals.length, 2);
assert.deepEqual(publicPeriods(sample + '\n' + multi), publicPeriods(sample));
console.log('초장거리 목표 분기·후보 상태·별도 PBP 자격·공개 집계 불변 검사 통과');
