// 로그인 후 대회 화면의 란도너스 구획: 200·300·400·600K 브레베와 초장거리 도전 목표.
//
// ■ 자료
//   - 내 브레베: 비공개 기록의 "## 대회 …" 구획(race.js가 읽은 목록). 이 파일에는 개인 일정을 적지 않는다.
//   - PBP·BRM 기준: 공식 페이지에서 확인한 공개 사실만 아래 PBP에 둔다.
// ■ 원칙
//   - 완주는 결과가 적혀 있을 때만 센다. 예정·후보는 다른 모양으로 보여 준다.
//   - 퍼머넌트(PT)와 SR-600은 ACP 승인 브레베가 아니므로 자격 칸에 넣지 않고 따로 모은다.

import { esc } from './views.js';
import { snapsHTML } from './race-snaps.js';

const CHECKED = '2026. 12. 23';
export const SERIES = [200, 300, 400, 600];
const LIMIT = { 200: 13.5, 300: 20, 400: 27, 600: 40, 1000: 75 };
// 대회 해마다 규정이 바뀌므로 해를 키로 둔다. 시각은 모두 한국 시각으로 바꿔 적었다
const PBP = {
  2027: {
    start: '2027-08-22', end: '2027-08-26', from: '2026-11-01', to: '2027-06-30',
    // 직전 시즌(2025-11-01~2026-10-31)에 완주한 가장 긴 BRM에 따라 사전등록이 열리는 날
    tiers: [['1000K 이상', '2027-01-16'], ['600K', '2027-01-30'], ['400K', '2027-02-13'], ['300K', '2027-02-27'], ['200K', '2027-03-13'], ['없음', '2027-03-27']],
    steps: [
      ['2027-05-29', '최종 등록 시작', 'BRM 3개 완주 필요', '19:00'],
      ['2027-06-12', '사전등록 전환 마감', '안 하면 자리가 없어짐'],
      ['2027-06-30', '자격 BRM 마지막 날', '200·300·400·600K 모두'],
      ['2027-07-04', '최종 등록 마감', '네 번째 BRM까지 입력'],
      ['2027-08-22', 'PBP 출발', '랑부예 · 약 1,200km'],
    ],
    links: [['PBP 규정', 'https://www.paris-brest-paris.org/en/?p=923'], ['PBP 참가 준비', 'https://www.paris-brest-paris.org/en/get-ready/'], ['한국 란도너스 2027 일정', 'http://www.korearandonneurs.kr:8080/jsp/brevet/brevet_2027'], ['퍼머넌트 안내', 'http://www.korearandonneurs.kr/about_3.html']],
  },
};

const dayNum = d => Date.UTC(...d.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) / 864e5;
const diff = (a, b) => Math.round(dayNum(b) - dayNum(a));
const f1 = v => v.toFixed(1);

/* ═════════════════════ 1. 브레베 고르기 ═════════════════════ */

const RANK = { done: 4, fixed: 3, plan: 2, cand: 1, unknown: 1, past: 0 };
function stateOf(r) {
  if (/DNF|DNS|미완주|완주\s*(?:실패|못)|실격|포기/i.test(r.result || '')) return 'past';
  if (r.over) return r.result || r.status === '완료' ? 'done' : 'past';
  if (r.status === '완료') return 'done';
  return { 확정: 'fixed', 예정: 'plan', 후보: 'cand' }[r.status] ?? 'unknown';
}
/** 이름에 적힌 브레베 거리(km). 거리가 없거나 둘 이상이면 정하지 않는다. */
export function titleKm(title) {
  const all = [...String(title).matchAll(/(\d{3,4})\s*K(?:M)?(?![a-z])/gi)];
  return all.length === 1 ? Number(all[0][1]) : null;
}
function distOf(r) {
  const named = titleKm(r.title);
  if (named) return named;
  const km = r.legs?.length === 1 ? r.legs[0].km : 0;
  return [1200, 1000, ...SERIES].sort((a, b) => b - a).find(d => km >= d && km < d * 1.1) ?? null;
}
const kindOf = r => (/\bPBP\b|파리.{0,2}브레스트/i.test(r.title) ? 'pbp' : /\bPT-?\s?\d+|퍼머넌트/i.test(r.title) ? 'permanent' : /\bSR-?\s?\d+|슈퍼\s*란도니/i.test(r.title) ? 'sr' : /\bLRM\b/i.test(r.title) || distOf(r) >= 1200 ? 'lrm' : 'brm');

/** 자격 기간을 기준으로 네 개 거리 칸을 배치한다. */
function qualification(list, from, to) {
  const inside = b => b.key && b.key >= from.slice(0, b.key.length) && (b.race.end ?? b.key) <= to.slice(0, (b.race.end ?? b.key).length);

  const order = (a, b) => RANK[b.state] - RANK[a.state] || a.key.localeCompare(b.key);
  const pool = list.filter(b => b.kind === 'brm' && b.dist >= 200 && inside(b)).sort(order);
  const used = new Set();
  const slots = SERIES.map(dist => {
    const own = pool.filter(b => b.dist === dist);
    own.forEach(b => used.add(b));
    const main = own.find(b => RANK[b.state] > 0) ?? null;
    return { dist, main, alts: own.filter(b => b !== main), swap: false };
  });
  // 긴 BRM은 짧은 BRM을 대신할 수 있다. 빈 칸에만, 남는 브레베로만 채운다
  [...slots].reverse().filter(s => !s.main).forEach(s => {
    const spare = [...slots.flatMap(o => (o.dist > s.dist && o.main ? o.alts : [])), ...pool.filter(b => !used.has(b) && b.dist > s.dist)].filter(b => RANK[b.state] >= 2).sort((a, b) => a.dist - b.dist || order(a, b))[0];
    if (!spare) return;
    s.main = spare; s.swap = true; used.add(spare);
    slots.forEach(o => { if (o !== s) o.alts = o.alts.filter(b => b !== spare); });
  });
  return { slots, used, inside, done: slots.filter(s => s.main?.state === 'done').length,
    set: slots.filter(s => s.main && RANK[s.main.state] >= 2).length };
}

/** 대회 목록에서 정규 BRM과 초장거리 목표를 나눈다. PBP와 국내 도전은 별도 자격 기준으로 표시한다. */
export function buildBrevets(season) {
  const list = season.all.filter(r => r.type === 'brevet' && r.status !== '취소').map(r => ({ race: r, kind: kindOf(r), dist: distOf(r), state: stateOf(r), key: r.date ?? r.month ?? '' }));
  if (!list.length) return null;
  const ultra = b => b.kind === 'pbp' || b.kind === 'lrm' || (b.kind === 'brm' && b.dist >= 1000);
  const first = list.filter(b => b.key && !b.race.over).sort((a, b) => a.key.localeCompare(b.key))[0];
  const year = first?.key.slice(0, 4) || season.today.slice(0, 4);
  const goals = list.filter(b => ultra(b) && (!b.race.over || b.key.slice(0, 4) === year))
    .sort((a, b) => (a.key || '9999').localeCompare(b.key || '9999'));
  const goal = goals.find(b => b.kind === 'pbp' && !b.race.over) ?? null;
  const rule = goal ? PBP[goal.key.slice(0, 4)] ?? null : null;
  const domestic = goals.some(b => b.kind !== 'pbp');
  const regular = list.filter(b => !ultra(b));
  const pbp = rule ? qualification([...regular, ...goals.filter(b => b.kind === 'brm' && b.state === 'done')], rule.from, rule.to) : null;
  // 국내 목표가 있으면 그 해의 SR을 공통 준비로 표시하고 PBP 자격 기간은 별도로 계산한다.
  const progress = domestic || !pbp ? qualification(regular, `${year}-01-01`, `${year}-12-31`) : pbp;
  const why = b => (b.kind === 'permanent' ? '퍼머넌트 · 자격에 안 들어감' : b.kind === 'sr' ? 'SR-600 · 자격에 안 들어감' : !b.key ? '날짜 미확인' : !b.dist ? '거리 미확인' : rule && !domestic ? 'PBP 자격 기간 밖' : '다른 해');
  const rest = regular.filter(b => !progress.used.has(b) && !b.race.over).map(b => ({ ...b, why: why(b) })).sort((a, b) => (a.key || '9999').localeCompare(b.key || '9999'));
  const mine = rule?.tiers.find(([, d]) => season.all.some(r => (r.date === d && r.memo.some(m => /PBP\s*사전\s*등록/.test(m))) || r.dues.some(x => x.date === d && /사전\s*등록/.test(x.text))))?.[1] ?? null;
  return { today: season.today, goal, goals, domestic, rule, year, slots: progress.slots, rest, mine, done: progress.done, set: progress.set, pbp, fixed: season.fixed };
}

/* ═════════════════════ 2. 그리기 ═════════════════════ */

const ST = { done: ['완주', 'done'], fixed: ['확정', 'on'], plan: ['예정', 'plan'], cand: ['후보', 'cand'], unknown: ['상태 미확인', 'q'], past: ['결과 미확인', 'q'] };
const pill = s => `<span class="rx-st s-${ST[s][1]}">${ST[s][0]}</span>`;
const md = d => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}`;
const when = r => (r.date ? `${md(r.date)}${r.end !== r.date ? `~${r.end.slice(0, 7) === r.date.slice(0, 7) ? Number(r.end.slice(8)) : md(r.end)}` : ''}` : r.month ? `${Number(r.month.slice(5))}월 중` : '날짜 미확인');
const short = r => r.name.replace(/\s*(?:브레베|BRM)\s*/gi, ' ').replace(/\s*\d{3,4}\s*K(?:M)?(?![a-z])/i, '').trim() || r.name;
const hours = h => `${Math.floor(h)}시간${h % 1 ? ' 30분' : ''}`;
const moon = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M8.5 8A4 4 0 0 1 4.6 2a4.2 4.2 0 1 0 3.9 6z"/></svg>';
// 제한 시간 막대. PBP 90시간을 가득 찬 길이로 본다
const limitBar = (h, label) => `<span class="rb-lim"><i style="--w:${f1((h / 90) * 100)}%"></i><small class="tnum">${moon}제한 ${label}</small></span>`;

// 신청은 브레베 날짜의 한 달 전부터(한국 란도너스 일정 페이지 안내). 접수를 적어 두었으면 그 내용을 우선한다
function regText(b, today) {
  const r = b.race;
  if (!r.date || r.over || b.state === 'done') return '';
  if (r.prep.reg?.state === 'done') return '<li class="ok">접수 완료</li>';
  if (r.prep.reg) return `<li>${esc(r.prep.reg.head || '접수 미확인')}</li>`;
  const [y, m, d] = r.date.split('-').map(Number), last = new Date(Date.UTC(y, m - 1, 0)).getUTCDate();
  const open = new Date(Date.UTC(y, m - 2, Math.min(d, last))).toISOString().slice(0, 10);
  return open > today ? `<li>신청 ${md(open)}부터</li>` : '<li class="hot">신청 기간 · 접수 미확인</li>';
}
function nearText(b, fixed) {
  const r = b.race;
  if (!r.date || r.over) return '';
  return fixed.filter(f => f !== r && f.type !== 'brevet').map(f => ({ f, n: f.date < r.date ? diff(f.end, r.date) : -diff(r.end, f.date) })).filter(x => Math.abs(x.n) <= 10)
    .sort((a, b2) => Math.abs(a.n) - Math.abs(b2.n)).slice(0, 1).map(({ f, n }) => `<li class="near">${n === 0 ? `${esc(f.name)}과 같은 날` : n > 0 ? `${esc(f.name)} ${n}일 뒤` : `${-n}일 뒤 ${esc(f.name)}`}</li>`).join('');
}
const openAttr = r => (r.over ? '' : ` data-open="${r.id}"`);

function slotHTML(s, i, m) {
  const b = s.main, st = b?.state ?? 'none';
  const alts = s.alts.filter(a => !a.race.over);
  return `<li class="rb-slot is-${st}" style="--i:${i}"><div class="rb-no"><b class="tnum">${s.dist}<small>K</small></b>${b ? pill(st) : '<span class="rx-st s-q">비어 있음</span>'}</div>
    ${b ? `<button type="button" class="rb-main"${openAttr(b.race) || ' disabled'}><strong>${esc(short(b.race))}</strong><span class="tnum">${when(b.race)}${s.swap ? ` · ${b.dist}K로 대신` : ''}</span></button>` : '<p class="rb-none">잡아 둔 브레베 없음</p>'}
    ${b ? `<ul class="rb-notes tnum">${regText(b, m.today)}${nearText(b, m.fixed)}</ul>` : ''}
    ${alts.length ? `<p class="rb-alts"><small>${b.state === 'done' ? '같은 거리 남은 일정' : '대신 갈 수 있는 날'}</small>${alts.map(a => `<button type="button" class="tnum"${openAttr(a.race)}>${esc(short(a.race))} ${when(a.race)}</button>`).join('')}</p>` : ''}
    ${limitBar(LIMIT[s.dist], hours(LIMIT[s.dist]))}</li>`;
}
function goalHTML(m) {
  if (m.domestic) return `<li class="rb-slot rb-goal is-none" style="--i:4"><div class="rb-no"><b>목표</b></div><p class="rb-none">공통 SR 준비 후 아래 초장거리 후보 중 결정</p></li>`;
  if (!m.goal) return `<li class="rb-slot rb-goal is-none" style="--i:4"><div class="rb-no"><b>SR</b></div><p class="rb-none">네 거리를 같은 해에 모두 완주하면 슈퍼 란도너</p></li>`;
  const r = m.goal.race, st = m.goal.state;
  return `<li class="rb-slot rb-goal is-${st}" style="--i:4"><div class="rb-no"><b>PBP</b>${pill(st)}</div>
    <button type="button" class="rb-main"${openAttr(r)}><strong>파리–브레스트–파리</strong><span class="tnum">${when(r)} · 1,200km</span></button>
    <ul class="rb-notes tnum">${m.rule && m.today <= m.rule.start ? `<li>출발까지 ${diff(m.today, m.rule.start)}일</li>` : ''}${m.rule ? '' : '<li>이 해의 공식 규정 미확인</li>'}</ul>
    ${limitBar(90, '80 · 84 · 90시간')}</li>`;
}
function stepsHTML(m) {
  if (!m.rule) return '';
  const tiers = m.rule.tiers, first = tiers.find(([, d]) => d >= m.today) ?? tiers.at(-1);
  const pre = m.mine ? [m.mine, '내 사전등록', '예약금 50유로 · 3일 안에 결제', '20:00', 'mine'] : [first[1], '사전등록 시작', '예약금 50유로 · 3일 안에 결제', '20:00'];
  const steps = [pre, ...m.rule.steps], next = steps.findIndex(([d]) => d >= m.today);
  return `<section class="rb-steps"><h4>PBP 등록 순서${m.goal.state === 'cand' || m.goal.state === 'plan' ? ' (참가 시)' : ''}</h4>${m.domestic ? `<p class="rb-pbp-progress">PBP 자격 기간: ${m.rule.from} ~ ${m.rule.to} · 완주 ${m.pbp.done}/4 · 일정 ${m.pbp.set}/4</p>` : ''}<ol>${steps.map(([d, t, sub, time], i) => {
    const n = diff(m.today, d);
    return `<li class="${n < 0 ? 'is-over' : i === next ? 'is-next' : ''}" style="--i:${i}"><i class="rb-node"></i><b class="tnum">${md(d)}${time ? `<small>${time}</small>` : ''}</b><strong>${t}</strong><small>${sub}</small><em class="tnum">${n < 0 ? '지남' : n === 0 ? '오늘' : `${n}일 남음`}</em></li>`;
  }).join('')}</ol>
    <div class="rb-tiers"><small>사전등록이 열리는 날<br>지난 시즌(2025.11~2026.10) 가장 긴 BRM 기준</small><ul>${tiers.map(([k, d]) => `<li class="${d === m.mine ? 'is-mine' : ''}${d < m.today ? ' is-over' : ''}"><b>${k}</b><span class="tnum">${md(d)}</span>${d === m.mine ? '<em>내 기록</em>' : ''}</li>`).join('')}</ul></div></section>`;
}
/** 개인 목표에서 받은 정보만 사용한다. 초장거리 접수·자격은 정규 BRM 신청 규칙으로 추정하지 않는다. */
function goalsHTML(m) {
  if (!m.domestic) return '';
  return `<section class="rb-goals"><h4>초장거리 도전 목표</h4>
    <p class="rb-goal-help">후보와 예정은 참가 확정이 아닙니다. 국내 대회 자격·접수 조건은 별도 확인이 필요합니다.</p>
    <ul>${m.goals.map(b => {
      const r = b.race;
      const label = b.kind === 'pbp' ? 'PBP' : b.dist ? `${b.dist}K` : 'LRM';
      const reg = r.prep.reg?.state === 'done' ? '접수 완료' : r.prep.reg?.head || '접수 미확인';
      const limit = r.limit || (b.kind === 'pbp' ? '80 · 84 · 90시간' : b.dist === 1000 ? '75시간 (BRM 기준)' : '제한 미확인');
      return `<li class="rb-choice is-${b.state}">
        <div class="rb-no"><b>${label}</b>${pill(b.state)}</div>
        <button class="rb-main" type="button"${openAttr(r) || ' disabled'}><strong>${esc(r.name)}</strong><span class="tnum">${when(r)} · ${esc(limit)}</span></button>
        <ul class="rb-notes"><li>${esc(reg)}</li>${nearText(b, m.fixed)}</ul>
        ${r.goal ? `<p class="rb-choice-goal">${esc(r.goal)}</p>` : ''}
        ${r.memo.length ? `<ul class="rb-choice-memo">${r.memo.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
      </li>`;
    }).join('')}</ul></section>`;
}
const LAMP = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6.5" cy="16" r="4"/><circle cx="17.5" cy="16" r="4"/><path d="M6.5 16l4-7h5l2 7M9 9h3M15.5 9l-1-3h2"/></svg>';

/** 란도너스 구획의 HTML. 장면은 .rb-road .scene에 renderBrevetRoad로 그린다. */
export function brevetHTML(m) {
  const aria = `자격 브레베 네 개 중 완주 ${m.done}개, 일정을 잡은 것 ${m.set}개`;
  const dots = m.slots.map(s => `<i class="is-${s.main?.state ?? 'none'}"></i>`).join('');
  return `<header class="rb-head"><div><p class="eyebrow">RANDONNEURS</p><h3 id="rb-title">${m.domestic ? `${m.year} SR · 초장거리 도전` : m.goal ? 'PBP로 가는 길' : `${m.year} 슈퍼 란도너 도전`}</h3></div>
      <p class="rb-sum" role="img" aria-label="${aria}"><span class="rb-dots">${dots}</span><span><b class="tnum">${m.done}<small>/4</small></b>완주</span><span><b class="tnum">${m.set}<small>/4</small></b>일정 잡음</span></p></header>
    <div class="rb-road scene-card"><div class="scene" aria-hidden="true"></div></div>
    <ol class="rb-slots">${m.slots.map((s, i) => slotHTML(s, i, m)).join('')}${goalHTML(m)}</ol>
    ${goalsHTML(m)}
    ${m.goal && !m.domestic ? `<div class="rb-snaps">${snapsHTML('pbp')}</div>` : ''}
    ${stepsHTML(m)}
    ${m.rest.length ? `<section class="rb-rest"><h4>자격과 별개인 장거리</h4><ul>${m.rest.map(b => `<li><button type="button"${openAttr(b.race)}>${LAMP}<span><b>${esc(b.race.name)}</b><small class="tnum">${b.key ? `${when(b.race)} · ` : ''}${b.why}</small></span>${pill(b.state)}</button></li>`).join('')}</ul></section>` : ''}
    <footer class="rb-foot"><p>긴 BRM은 짧은 BRM을 대신할 수 있어요. 퍼머넌트와 SR-600은 ACP 승인 브레베가 아니라 자격에 넣지 않았어요.</p>
      ${m.rule ? `<div>${m.rule.links.map(([n, u]) => `<a class="rx-link" href="${u}" target="_blank" rel="noopener noreferrer">${esc(n)}</a>`).join('')}<small>공식 페이지 ${CHECKED} 확인</small></div>` : ''}</footer>`;
}

/* ═════════════════════ 3. 길 그림 ═════════════════════
 * 낮에 출발해 밤을 넘기는 장식 그림. 거리가 길수록 고개가 높다. 실제 코스나 내 진행 위치가 아니다. */

const SKY = [[0, '#BFE6F6'], [0.24, '#D6EFF5'], [0.36, '#FFCF9A'], [0.46, '#46517F'], [0.56, '#1C2850'], [0.68, '#1C2850'], [0.77, '#E59A86'], [0.86, '#FFE0A8'], [1, '#C6E9F7']];
const isNight = k => k > 0.41 && k < 0.75;

export function renderBrevetRoad(el, m) {
  const P = window.SportScenes?.parts;
  if (!P) { el.innerHTML = ''; return { duration: 1, loop: false, frame() {} }; }
  const W = Math.max(280, Math.round(el.clientWidth || 280)), H = Math.round(el.clientHeight || 170), id = P.uid('brev'), small = W < 560;
  const base = H - 26, at = i => ((i + 0.5) / 5) * W, bump = [16, 26, 38, 54, 34].map(v => v * (small ? 0.72 : 1));
  const roadY = x => base - bump.reduce((s, h, i) => s + h * Math.exp(-(((x - at(i)) / (W * 0.068)) ** 2)), 0) + Math.sin(x / 23) * 0.8;
  const pts = [];
  for (let x = -8; x <= W + 8; x += small ? 5 : 8) pts.push([x, roadY(x)]);
  const road = `M${pts.map(([a, b]) => `${f1(a)} ${f1(b)}`).join('L')}`;
  const hill = (y0, amp, k, ph) => { let d = `M0 ${H}`; for (let x = 0; x <= W + 12; x += 12) d += `L${x} ${f1(y0 - amp * (0.5 + 0.5 * Math.sin(x / k + ph)))}`; return `${d}L${W + 12} ${H}Z`; };
  const rnd = i => { const v = Math.sin(i * 91.7 + 4.1) * 43758.5; return v - Math.floor(v); };
  const stars = Array.from({ length: small ? 14 : 30 }, (_, i) => `<circle cx="${f1((0.43 + rnd(i) * 0.31) * W)}" cy="${f1(6 + rnd(i + 50) * (H * 0.42))}" r="${f1(0.7 + rnd(i + 9))}" class="rb-star" style="--d:${f1(-rnd(i + 20) * 4)}s"/>`).join('');
  const R = small ? 14 : 19;
  const gates = m.slots.map((s, i) => {
    const x = at(i), y = roadY(x), st = s.main?.state ?? 'none';
    return `<g transform="translate(${f1(x)} ${f1(y)})"><g class="rb-gate is-${st}" data-x="${f1(x)}"><path d="M0 0V-${small ? 27 : 36}" class="rb-post"/><g transform="translate(0 ${-(small ? 27 : 36) - R})"><circle r="${R}" class="rb-sign"/><text text-anchor="middle" y="${small ? 3.8 : 5}" class="rb-num">${st === 'done' ? '✓' : s.dist}</text></g></g></g>`;
  }).join('');
  // PBP 문: 삼색 깃발을 단 아치
  const gx = at(4), gy = roadY(gx), aw = small ? 19 : 30, ah = small ? 38 : 54;
  const flags = m.domestic || !m.goal ? '' : Array.from({ length: 6 }, (_, i) => { const k = (i + 0.5) / 6, x = -aw + k * aw * 2, y = -ah + 6 + Math.sin(k * Math.PI) * 5; return `<path d="M${f1(x - 3.4)} ${f1(y)}h6.800l-3.4 6z" fill="${['#2A5DB0', '#fff', '#E0483E'][i % 3]}"/>`; }).join('');
  const arch = `<g transform="translate(${f1(gx)} ${f1(gy)})"><g class="rb-gate rb-pbp is-${m.domestic ? 'none' : m.goal?.state ?? 'none'}" data-x="${f1(gx)}"><path d="M${-aw} 3V${-ah}H${aw}V3" class="rb-arch"/><rect x="${-aw - 3}" y="${-ah - (small ? 13 : 17)}" width="${aw * 2 + 6}" height="${small ? 15 : 19}" rx="5" class="rb-board"/><text text-anchor="middle" y="${-ah - (small ? 2.4 : 3.2)}" class="rb-num">${m.domestic ? '목표' : m.goal ? 'PBP' : 'SR'}</text>${flags}</g></g>`;
  const doneX = (() => { let n = 0; while (n < 4 && m.slots[n].main?.state === 'done') n++; return n ? at(n - 1) : 0; })();
  const svg = P.mount(el, W, H, `
    <defs><linearGradient id="${id}-s">${SKY.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
      <linearGradient id="${id}-g">${[[0, '#A9D9B2'], [0.34, '#C7CE94'], [0.5, '#2F5360'], [0.7, '#2F5360'], [0.84, '#C9CF92'], [1, '#A6DAB0']].map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>
      <linearGradient id="${id}-l"><stop offset="0" stop-color="#FFF3B8" stop-opacity=".95"/><stop offset="1" stop-color="#FFF3B8" stop-opacity="0"/></linearGradient>
      <clipPath id="${id}-c"><rect x="-8" y="0" width="${f1(doneX + 8)}" height="${H}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#${id}-s)"/>${stars}
    <circle cx="${f1(W * 0.2)}" cy="${small ? 20 : 26}" r="${small ? 9 : 13}" class="rb-sun"/><path transform="translate(${f1(W * 0.6)} ${small ? 20 : 26}) scale(${small ? 0.8 : 1.1})" d="M7 8A12 12 0 0 1 -5 -10 12.5 12.5 0 1 0 7 8z" class="rb-moon"/>
    <path d="${hill(base - 18, 34, 58, 0.5)}" fill="url(#${id}-g)" opacity=".5"/>
    <path d="${road}L${W + 8} ${H}L-8 ${H}Z" fill="url(#${id}-g)"/>
    <path d="${road}" class="rb-asphalt"/><path d="${road}" class="rb-line"/>${doneX ? `<path d="${road}" class="rb-asphalt is-done" clip-path="url(#${id}-c)"/>` : ''}
    ${gates}${arch}
    <g class="rb-rider"><path d="M12 -25L${small ? 54 : 70} -38V-3z" fill="url(#${id}-l)" class="rb-beam"/><g transform="scale(${small ? 0.62 : 0.8})"><g class="bike moving">${P.bikeRider()}</g></g></g>`);
  const rider = svg.querySelector('.rb-rider'), beam = svg.querySelector('.rb-beam');
  const nodes = [...svg.querySelectorAll('.rb-gate')].map(node => ({ node, x: Number(node.dataset.x) }));
  const LAP = 19000;
  return {
    duration: LAP, loop: true, staticMs: LAP * 0.54,
    frame(p, ms) {
      const k = ((ms || 0) % LAP) / LAP, x = -24 + k * (W + 48);
      rider.setAttribute('transform', `translate(${f1(x)} ${f1(roadY(x) - 1)}) rotate(${f1(P.slopeDeg(pts, P.clamp(x, 0, W), 6))})`);
      beam.style.opacity = isNight(x / W) ? '1' : '0';
      nodes.forEach(q => q.node.classList.toggle('is-near', Math.abs(q.x - x) < (small ? 20 : 34)));
    },
  };
}

