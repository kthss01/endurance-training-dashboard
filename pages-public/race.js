// 로그인 후 대회 일정·준비 화면: 시즌 길 → 대회 칸 → 고른 대회의 코스 장면과 준비 판.
//
// ■ 자료 두 가지
//   - 공개 일정: views.js의 RACES(확정 대회)와 아래 FACTS(공식 페이지에 공개된 코스·일정·규정). 소스에 들어가므로 개인 정보를 적지 않는다.
//   - 개인 준비 내용: 로그인 후 privateDashboard/latest.body의 "## 대회 …" 구획에서만 읽는다(접수·숙소·교통·장비·훈련·마감·후보 등).
// ■ 구획 형식(자세한 설명은 docs/RACE_INTEGRATION.md 8절)
//   ## 대회 2027-02-21 대회 이름      한 대회. "• 상태: 확정"처럼 "이름: 값" 줄을 쓴다
//   ## 대회 예정 / ## 대회 후보        한 줄에 하나: "• 2027-02-06 이름 · 메모"(날짜를 모르면 "미정")
//   ## 대회 문서                       문서 주소가 있는 줄
// ■ 원칙
//   - 확정만 D-day와 깃발에 쓴다. 예정·후보·상태 미확인은 따로 모아 다른 모양으로 보여 준다.
//   - 적혀 있지 않은 값은 만들지 않고 "미확인"으로 둔다. 지난 대회는 결과가 적혀 있을 때만 결과를 보여 준다.
//   - 이 파일은 불러올 때 화면을 만지지 않는다(검사 스크립트에서 해석기만 쓸 수 있게).

import { RACES, RACE_TYPE, esc, mountScene, reducedMotion, renderSideRace, stopScenes, todayKst } from './views.js';
import { renderPanorama, renderStage } from './race-scenes.js';
import { brevetHTML, buildBrevets, renderBrevetRoad, titleKm } from './brevet.js';
import { snapsHTML } from './race-snaps.js';

const Cmp = () => window.Cmp;

/* ═════════════════════ 1. 공식 페이지에서 확인한 사실 ═════════════════════
 * 확인일은 CHECKED. 공개된 값을 찾지 못한 항목은 '미확인'으로 둔다. */
const CHECKED = '2026-12-23';
const FACTS = [
  { date: '2026-12-13', match: /하남/, short: '하남 트레일런', landmark: 'forest' },
  {
    date: '2027-02-21', match: /안양/, short: '안양 장거리수영', landmark: 'pool', snaps: 'anyang',
    place: '안양종합운동장 실내수영장',
    nums: [['40분', '제한 시간'], ['50m', '실내 레인'], ['15바퀴', '왕복']],
    clock: [['06:00', '선수 등록'], ['06:10', '워밍업'], ['07:00', '1부 시작', 'go'], ['15:00', '종료 예정']],
    rules: [[1, '자유형'], [1, '오픈턴'], [1, '수모 준비'], [0, '플립턴'], [0, '시계'], [0, '오리발·부이'], [0, '스노클'], [0, '전신 슈트']],
    note: '기록 그룹마다 컷오프가 따로 있고, 제출 기록보다 5분 넘게 늦으면 실격',
    cap: '실내 50m 레인을 왕복하는 대회 방식을 옮긴 장식 그림',
    links: [['대회 요강', 'https://cafe.daum.net/AITA/knsz/3'], ['대회 안내', 'https://www.swimrecords.info/events/10/']],
  },
  { date: '2027-02-28', match: /정읍/, short: '정읍동학마라톤', landmark: 'city', snaps: 'jeongeup' }, // 2027년 공식 페이지를 확인하지 못해 코스·시간은 적지 않는다
  {
    date: '2027-03-28', match: /나주/, short: '나주 듀애슬론', landmark: 'river', snaps: 'naju-du', scene: 'river',
    place: '나주 영산강 둔치체육공원', nums: [['평지', '강변 노면'], ['루프', '같은 길 반복'], ['미확인', '컷오프']],
    clock: [['07:00', '시작(접수처 표기)', 'go']],
    rules: [[1, '헬멧'], [1, '앞·뒤 번호표']],
    cap: '영산강변 평지 도로를 떠올린 장식 그림 · 실제 코스 모양 아님',
    links: [['대회 안내', 'https://www.cuk-sports.com/'], ['접수처', 'https://mypb.info/competition/701']],
  },
  {
    date: '2027-04-10', match: /백두대간/, short: '백두대간 그란폰도', landmark: 'mountain', snaps: 'baekdu', scene: 'passes',
    place: '예천 한천체육공원', nums: [['2,174m', '누적 상승'], ['6시간 30분', '완주 제한'], ['4개', '고개']],
    clock: [['06:30', '행사장 오픈'], ['07:50', '개막식'], ['08:00', 'A코스 출발', 'go'], ['13:00', '저수령 컷오프', 'cut'], ['13:30', '대제사거리 컷오프', 'cut']],
    rules: [[1, '헬멧'], [1, '신분증'], [1, '내리막 40km/h 이하'], [0, '에어로바'], [0, '에어로 헬멧']],
    cap: '공식 코스도를 보고 단순하게 옮긴 고도 흐름 · 실측 아님',
    links: [['대회 안내·코스도', 'https://xcworks.com/sub/race.html?type=view&wrNo=20']],
    climbs: [['옥녀봉', 3.2, 9.9], ['죽령', 5.8, 5.5], ['저수령', 8.1, 6.7]],
    profile: {
      km: 99.9,
      points: [[0, 32], [10, 90], [12, 115], [19, 225], [21, 305], [22, 380], [24.6, 674], [27, 315], [29, 290], [29.8, 218], [35, 505], [38.5, 701], [42, 440], [44, 375], [47, 170], [48.5, 115], [52, 180], [57, 255], [59, 460], [60.5, 560], [62, 585], [65.5, 840], [69, 475], [71, 330], [73.5, 220], [76, 210], [77.5, 140], [80, 90], [83.5, 70], [85, 105], [86.5, 220], [87.3, 347], [88.8, 243], [90, 120], [99.9, 30]],
      climbs: [{ name: '옥녀봉', from: 21.4, at: 24.6, alt: 674, aid: 1 }, { name: '죽령', from: 32.7, at: 38.5, alt: 701, aid: 1 }, { name: '저수령', from: 57.4, at: 65.5, alt: 840, aid: 1 }, { name: '문치고개', from: 85, at: 87.3, alt: 347 }],
    },
  },
  {
    date: '2027-05-02', match: /나주/, short: '나주 113', landmark: 'river', snaps: 'naju-tri', scene: 'river',
    place: '나주 영산강 둔치체육공원', nums: [['평지', '강변 노면'], ['루프', '같은 길 반복'], ['미확인', '컷오프']],
    clock: [['07:00', '시작(접수처 표기)', 'go']],
    rules: [[1, '헬멧'], [1, '앞·뒤 번호표']],
    cap: '영산강과 강변 평지 도로를 떠올린 장식 그림 · 실제 코스 모양 아님',
    links: [['대회 안내', 'https://www.cuk-sports.com/'], ['접수처', 'https://mypb.info/competition/703']],
  },
  {
    date: '2027-05-30', match: /군산/, short: '군산 T100', landmark: 'sea', snaps: 'gunsan', scene: 'sea', laps: [2, 4, 4],
    place: '군산 비응해변 · 새만금방조제', nums: [['8시간', '전체 제한'], ['22°C', '평균 수온'], ['15km/h', '평균 바람']],
    clock: [['14:00', '선수 등록', '', '금'], ['14:00', '바이크·백 체크인', '', '토'], ['17:00', '경기 설명회', '', '토'], ['04:30', '바꿈터 입장', '', '일'], ['05:50', '워밍업'], ['07:30', '출발', 'go'], ['08:30', '수영 컷오프', 'cut'], ['12:30', '바이크 컷오프', 'cut'], ['15:30', '대회 컷오프', 'cut']],
    cap: '비응해변과 새만금방조제를 떠올린 장식 그림 · 실제 코스 모양 아님',
    links: [['대회 안내', 'https://challengefamily.com/races/challenge-gunsan-saemangeum/'], ['코스', 'https://www.challenge-family.com/korea/race-information/courses/'], ['일정표', 'https://www.challenge-family.com/korea/event-schedule/']],
  },
];

const TYPES = { ...RACE_TYPE, brevet: { label: '브레베', color: 'bike' }, aquathlon: { label: '아쿠아슬론', color: 'swim' } };
const LANDMARK_OF = { trail: 'forest', swim: 'sea', aquathlon: 'sea', duathlon: 'river', granfondo: 'mountain', brevet: 'mountain', triathlon: 'sea', marathon: 'city' };
const LEG_NAME = { swim: '수영', bike: '바이크', run: '런' };

/* ═════════════════════ 2. 대회 구획 해석 ═════════════════════ */

const RE_DATE = /^(\d{4})-(\d{2})(?:-(\d{2}))?(?:\s*[~–]\s*(?:(\d{4})-)?(?:(\d{2})-)?(\d{2}))?(?=\s|$)/;
const RE_HEAD = /^##\s+대회\s+(예정|후보|문서|\d{4}-\d{2}(?:-\d{2})?\S*)(?:\s+(.*))?$/;
const RE_URL = /https?:\/\/[^\s)）]+/;
const TYPE_WORDS = [
  ['aquathlon', /아쿠아슬론/], ['duathlon', /듀애슬론/], ['triathlon', /철인|트라이애슬론|70\.3|\bT100\b|\b113\b|\b226\b/i],
  ['brevet', /브레베|[란랜]도너|\bPBP\b|\b(?:PT|SR)-\d|\b(?:200|300|400|600|1000|1200)K\b/i], ['granfondo', /그란폰도|폰도/],
  ['trail', /트레일/], ['marathon', /마라톤|하프|풀코스|러닝/], ['swim', /수영|스위밍|오픈워터/],
];
const typeOf = t => TYPE_WORDS.find(([, re]) => re.test(t || ''))?.[0] ?? null;
const safeUrl = u => (/^https?:\/\//i.test(u || '') ? u : null);

function parseDate(token) {
  const m = RE_DATE.exec(token || '');
  if (!m) return null;
  const [all, y, mo, d, y2, mo2, d2] = m;
  const ok = (yy, mm, dd) => { const t = new Date(Date.UTC(+yy, mm - 1, +(dd || 1))); return t.getUTCMonth() === mm - 1; };
  if (!ok(y, +mo, d)) return null;
  const date = d ? `${y}-${mo}-${d}` : null;
  const end = d && d2 ? `${y2 || y}-${mo2 || mo}-${d2}` : date;
  return { len: all.length, month: `${y}-${mo}`, date, end: end && end >= date ? end : date };
}
function parseLegs(t) {
  const legs = [];
  for (const m of String(t).matchAll(/(수영|바이크|자전거|라이딩|런|러닝|달리기|트레일)\s*([\d,]+(?:\.\d+)?)\s*(km|m)(?![a-z])/gi)) {
    const v = Number(m[2].replace(/,/g, ''));
    legs.push({ sport: m[1] === '수영' ? 'swim' : /바이크|자전거|라이딩/.test(m[1]) ? 'bike' : 'run', km: m[3].toLowerCase() === 'm' ? v / 1000 : v });
  }
  const up = /상승\s*([\d,]+)\s*m/.exec(t);
  return { legs, climbM: up ? Number(up[1].replace(/,/g, '')) : null };
}
// "완료 · 예시 메모" → 첫 마디로 상태를 정하고 나머지는 덧붙임으로 둔다
function prepState(value) {
  const bits = String(value || '').split(/\s+·\s+/).map(s => s.trim()).filter(Boolean);
  const head = bits[0] || '';
  let state = 'note';
  if (!head || /^(?:미확인|모름|확인\s*전|\?|-|–)|미확인$/.test(head)) state = 'unknown';
  else if (/필요\s*없|해당\s*없|불필요/.test(head)) state = 'none';
  // "완료 예정", "예약 확보 필요"를 끝난 일로 읽지 않도록 할 일을 먼저 본다
  else if (/필요|예정|미정|대기|알아보|해야|안\s*함|미완료|전$|할\s*일/.test(head)) state = 'todo';
  else if (/완료|예약함|확보|끝냄|챙김/.test(head)) state = 'done';
  return { state, head: state === 'unknown' ? '' : head, more: bits.slice(1) };
}
const splitItems = t => String(t).split(/\s*[,，;]\s*(?![^(（]*[)）])/).map(s => s.trim()).filter(Boolean);
function gearItem(t) {
  const m = /^\[( |x|X|v|V|✓)?\]\s*(.+)$/.exec(t);
  return m ? { text: m[2], done: Boolean(m[1] && m[1] !== ' ') } : { text: t, done: null };
}

const KEYS = {
  상태: (r, v) => { r.status = /확정|후보|예정|취소|완료/.exec(v)?.[0] ?? null; },
  종류: (r, v) => { r.type = typeOf(v) ?? r.type; },
  종목: (r, v) => { const p = parseLegs(v); if (p.legs.length) r.legs = p.legs; if (p.climbM) r.climbM = p.climbM; if (!p.legs.length) r.memo.push(v); },
  '짧은 이름': (r, v) => { r.short = v; },
  장소: (r, v) => { r.place = v; },
  시작: (r, v) => { r.clock.push(clockItem(v, '시작', 'go')); },
  집결: (r, v) => { r.clock.push(clockItem(v, '집결', 'mine')); },
  일정: (r, v) => { r.clock.push(clockItem(v, '', 'mine')); },
  제한: (r, v) => { r.limit = v; },
  접수: (r, v) => { r.prep.reg = prepState(v); },
  숙소: (r, v) => { r.prep.stay = prepState(v); },
  교통: (r, v) => { r.prep.move = prepState(v); },
  장비: (r, v) => { r.gear.push(...splitItems(v).map(gearItem)); },
  훈련: (r, v) => { r.train.push(...splitItems(v)); },
  마감: (r, v) => { r.dues.push(dueItem(v)); },
  목표: (r, v) => { r.goal = v; },
  결과: (r, v) => { r.result = /^(?:미확인|없음|-|–)?$/.test(v) ? null : v; },
  메모: (r, v) => { r.memo.push(v); },
  링크: (r, v) => { const url = RE_URL.exec(v)?.[0]; if (url) r.links.push([v.replace(url, '').replace(/[\s·:：-]+$/, '').trim() || '관련 페이지', url]); else r.memo.push(v); },
  문서: (r, v) => { const url = RE_URL.exec(v)?.[0]; if (url) r.docs.push([v.replace(url, '').trim() || '준비 문서', url]); },
};
const KEY_ALIAS = { 이름: '짧은 이름', 출발: '시작', 준비물: '장비' };
function clockItem(v, fallback, kind) {
  const m = /^(?:([월화수목금토일])(?:요일)?\s+)?((?:[01]?\d|2[0-4]):[0-5]\d)\s*(.*)$/.exec(v);
  if (!m) return { time: null, label: v || fallback, kind };
  const label = m[3].replace(/^[·\s]+/, '');
  return { time: m[2].padStart(5, '0'), label: label || fallback, kind: /컷오프|제한|마감/.test(label) ? 'cut' : kind, day: m[1] || null };
}
function dueItem(v) {
  const done = /^\[(?:x|X|v|V|✓)\]\s*/.exec(v), t = v.replace(/^\[.?\]\s*/, '');
  const d = parseDate(t);
  const rest = d ? t.slice(d.len).trim() : t;
  const time = /^((?:[01]?\d|2[0-4]):[0-5]\d)\s*/.exec(rest);
  return { date: d?.date ?? null, time: time?.[1] ?? null, text: (time ? rest.slice(time[0].length) : rest) || '마감', done: Boolean(done) };
}
const blank = () => ({ status: null, type: null, legs: null, climbM: null, short: null, place: null, clock: [], limit: null, prep: {}, gear: [], train: [], dues: [], goal: null, result: null, memo: [], links: [], docs: [] });
const RE_KEYED = /^[•\-*]\s*([가-힣]{2,3}(?:\s이름)?)\s*[:：]\s*(.*)$/;

// 구획을 떼어 낸 나머지 글과 구획 목록. 제목 줄(#·##·###)이 나오면 구획이 끝나므로 하루 기록을 삼키지 않는다
function cut(body) {
  const rest = [], sections = [];
  let cur = null;
  for (const line of String(body ?? '').split(/\r?\n/)) {
    if (/^#{1,3}\s/.test(line)) {
      const h = RE_HEAD.exec(line.trim());
      const day = h && /^\d/.test(h[1]) ? parseDate(h[1]) : null;
      cur = h && (day || !/^\d/.test(h[1])) ? { head: h[1], title: (h[2] || '').trim(), day, raw: line, lines: [] } : null;
      if (cur) { sections.push(cur); continue; }
    }
    if (cur) cur.lines.push(line); else rest.push(line);
  }
  return { rest, sections };
}

/** 대회 구획을 뺀 나머지 기록 글. 대회 구획이 없으면 받은 글을 그대로 돌려준다. */
export function stripRaces(body) {
  const { rest, sections } = cut(body);
  return sections.length ? rest.join('\n') : String(body ?? '');
}

/** 기록 글에서 대회 구획만 읽는다: { races, docs } */
export function parseRaces(body) {
  const races = [], docs = [];
  for (const s of cut(body).sections) {
    const lines = s.lines.map(l => l.trim()).filter(Boolean);
    if (s.head === '문서') {
      lines.forEach(l => { const url = RE_URL.exec(l)?.[0]; if (url) docs.push([l.replace(/^[•\-*]\s*/, '').replace(url, '').replace(/[\s:：·-]+$/, '').trim() || '대회 문서', url]); });
    } else if (s.head === '예정' || s.head === '후보') {
      lines.filter(l => /^[•\-*]\s/.test(l)).forEach(l => {
        const t = l.replace(/^[•\-*]\s*/, ''), d = parseDate(t);
        const [name, ...more] = (d ? t.slice(d.len) : t.replace(/^(?:날짜\s*)?미정\s+/, '')).split(/\s+·\s+/).map(x => x.trim());
        if (name) races.push({ ...blank(), date: d?.date ?? null, end: d?.end ?? null, month: d?.month ?? null, title: name, status: s.head, type: typeOf(name) ?? typeOf(more.join(' ').replace(/PBP/gi, '')), legs: parseLegs(more.join(' ')).legs.length ? parseLegs(more.join(' ')).legs : null, memo: more, brief: true });
      });
    } else {
      const r = { ...blank(), date: s.day.date, end: s.day.end, month: s.day.month, title: s.title || '이름 미확인' };
      r.type = typeOf(s.title);
      lines.forEach(l => {
        const k = RE_KEYED.exec(l), key = k && (KEY_ALIAS[k[1]] ?? k[1]);
        if (key && KEYS[key]) KEYS[key](r, k[2].trim()); else r.memo.push(l.replace(/^[•\-*]\s*/, ''));
      });
      races.push(r);
    }
  }
  return { races, docs };
}

/* ═════════════════════ 3. 공개 일정과 합치기 ═════════════════════ */

const dayNum = date => Date.UTC(...date.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) / 864e5;
const diff = (a, b) => Math.round(dayNum(b) - dayNum(a));
const tokens = t => t.split(/[\s·–\-()（）]+/).filter(w => w.length >= 2 && !/\d/.test(w) && !/^(?:대회|마라톤|풀코스|하프|수영|그란폰도|듀애슬론|챌린지|전국\S*)$/.test(w));
const sameRace = (a, b) => tokens(a).some(x => b.includes(x)) || tokens(b).some(x => a.includes(x));

/** 화면에 쓸 대회 목록. 확정 대회(공개 일정 + body의 확정)와 그 밖(예정·후보·취소·상태 미확인)을 나눈다. */
export function buildSeason(body, today = todayKst()) {
  const { races, docs } = parseRaces(body);
  const all = RACES.map(r => ({ ...blank(), ...r, end: r.date, month: r.date.slice(0, 7), status: '확정', source: 'public', facts: FACTS.find(f => f.date === r.date && f.match.test(r.title)) }));
  for (const r of races) {
    const pub = r.date && !['후보', '예정'].includes(r.status) && all.find(p => p.source === 'public' && p.date === r.date && sameRace(p.title, r.title));
    // 같은 대회면 이름·종목은 공개 일정을 쓰고 준비 내용만 더한다
    if (pub) Object.assign(pub, { ...r, title: pub.title, type: pub.type, legs: pub.legs, climbM: pub.climbM ?? r.climbM, status: r.status ?? '확정', source: 'public', prepared: true });
    else all.push({ ...r, source: 'private', prepared: !r.brief });
  }
  all.forEach((r, i) => {
    r.id = `r${i}`;
    // 브레베는 자전거 한 종목이므로 이름의 거리를 그대로 쓴다
    if (r.type === 'brevet' && !r.legs && titleKm(r.title)) r.legs = [{ sport: 'bike', km: titleKm(r.title) }];
    r.name = r.short || r.facts?.short || r.title;
    r.place = r.place || r.facts?.place || null;
    if (r.facts?.laps && r.legs) r.legs = r.legs.map((l, k) => ({ ...l, laps: r.facts.laps[k] }));
    if (r.date) r.days = diff(today, r.date);
    r.over = r.date ? r.end < today : r.month ? r.month < today.slice(0, 7) : false;
  });
  const byDate = (a, b) => (a.date ?? `${a.month ?? '9999'}-99`).localeCompare(b.date ?? `${b.month ?? '9999'}-99`);
  const fixed = all.filter(r => r.date && (r.status === '확정' || r.status === '완료')).sort(byDate);
  const upcoming = fixed.filter(r => !r.over);
  const others = all.filter(r => !fixed.includes(r) && !r.over).sort(byDate);
  // 지난 대회는 2주 동안만 남겨 결과를 적었는지 보여 준다
  const past = fixed.filter(r => r.over && diff(r.end, today) <= 14).slice(-1);
  const dues = [...fixed, ...others].filter(r => r.status !== '취소').flatMap(r => r.dues.filter(d => !d.done && d.date && d.date >= today).map(d => ({ ...d, race: r, days: diff(today, d.date) })))
    .sort((a, b) => (a.date + (a.time ?? '99')).localeCompare(b.date + (b.time ?? '99')));
  return { today, all, fixed, upcoming, next: upcoming[0] ?? null, past, others, dues, docs };
}

/* ═════════════════════ 4. 그리기 ═════════════════════ */

const WD = '일월화수목금토';
const wdOf = date => WD[new Date(`${date}T12:00:00Z`).getUTCDay()];
const md = date => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
const colorOf = r => TYPES[r.type]?.color ?? 'mint';
const km = v => `${String(v).replace(/\.0$/, '')}km`;
const dTag = days => (days === 0 ? 'D-DAY' : days > 0 ? `D-${days}` : `${-days}일 전`);
const badges = (r, size = 'sm') => (r.legs?.length ? r.legs.map(l => Cmp()?.sportBadge(l.sport, null, { size }) ?? '').join('') : '');
const ico = (d, cls = '') => `<svg class="rx-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const I = {
  reg: '<path d="M4 7.5h16v3a1.8 1.8 0 0 0 0 3.5v3H4v-3a1.8 1.8 0 0 0 0-3.5z"/><path d="M14 8v9" stroke-dasharray="1.6 2.2"/>',
  stay: '<path d="M4 19V6M4 15.5h16V19M20 15.5v-2.2a3 3 0 0 0-3-3h-6v5"/><circle cx="7.6" cy="11.8" r="1.7"/>',
  move: '<rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8.5 20l1-3M15.5 20l-1-3"/><path d="M8.6 14h.1M15.3 14h.1" stroke-width="2.6"/>',
  gear: '<path d="M6 9.5h12l1 10.5H5z"/><path d="M8.8 9.5V7.4a3.2 3.2 0 0 1 6.4 0v2.1M9 14h6"/>',
  train: '<circle cx="12" cy="13.5" r="6.8"/><path d="M12 13.5V9.8M9.8 3.8h4.4M12 3.8v2.9M17.4 7.6l1.4-1.4"/>',
  due: '<rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10.5h16M8.5 3.5v4M15.5 3.5v4M12 13v3l1.8 1"/>',
  open: '<path d="M13.5 5H19v5.5M19 5l-8 8M16.5 13.5V18a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.500 18V9A1.500 1.500 0 0 1 6 7.500h4.500"/>',
  pin: '<path d="M12 20.500s-6.500-5.700-6.500-10.500a6.500 6.500 0 0 1 13 0c0 4.800-6.500 10.500-6.500 10.500z"/><circle cx="12" cy="10" r="2.300"/>',
  ok: '<path d="m6 12.500 4 4 8-9"/>',
  no: '<path d="m7 7 10 10M17 7 7 17"/>',
  q: '<path d="M9 9.300a3 3 0 1 1 4.400 2.700c-1 .5-1.400 1-1.400 2"/><path d="M12 17.500v.1" stroke-width="2.600"/>',
  flag: '<path d="M6 21V4M6 4.500h11l-2 4 2 4H6"/>',
};
const PREP = [['reg', '접수'], ['stay', '숙소'], ['move', '교통'], ['gear', '장비'], ['train', '훈련']];
const STATE_TEXT = { done: '완료', none: '필요 없음', todo: '할 일', note: '기록 있음', unknown: '미확인' };
function prepOf(r) {
  const gear = !r.gear.length ? 'unknown' : r.gear.every(g => g.done) ? 'done' : r.gear.some(g => g.done === false) ? 'todo' : 'note';
  return { reg: r.prep.reg?.state ?? 'unknown', stay: r.prep.stay?.state ?? 'unknown', move: r.prep.move?.state ?? 'unknown', gear, train: r.train.length ? 'note' : 'unknown' };
}
const RING = { swim: '#2D8FD5', bike: '#F2A93B', run: '#EE6C4D', mint: '#2FBF97' };

// 칸 하나: 남은 날 · 종목 · 이름 · 날짜와 거리 · 준비 다섯 가지
function tabHTML(r, i, season) {
  const isPast = r.over, next = r === season.next;
  const p = prepOf(r), label = isPast ? `${-r.days}일 전, ${r.result ? `결과 ${r.result}` : '결과 기록 없음'}` : r.days === 0 ? '오늘' : r.days < 0 ? '진행 중' : `${r.days}일 남음`;
  const aria = `${r.title}, ${md(r.date)} ${wdOf(r.date)}요일, ${label}${isPast ? '' : `. 준비: ${PREP.map(([k, n]) => `${n} ${STATE_TEXT[p[k]]}`).join(', ')}`}`;
  return `<li class="rx-tab-li rt-${colorOf(r)}${next ? ' is-next' : ''}${isPast ? ' is-past' : ''}${!isPast && r.days <= 7 ? ' is-soon' : ''}" style="--i:${i}">
    <button type="button" class="rx-tab" data-open="${r.id}" aria-expanded="false" aria-controls="rx-stage" aria-label="${esc(aria)}">
      <span class="rx-tab-top"><b class="rx-dd tnum">${isPast ? `${-r.days}<small>일 전</small>` : r.days <= 0 ? 'D-DAY' : `<small>D-</small>${r.days}`}</b><span class="rx-legs">${badges(r)}</span></span>
      <strong>${esc(r.name)}</strong>
      <span class="rx-tab-meta tnum">${Number(r.date.slice(5, 7))}.${Number(r.date.slice(8))} ${wdOf(r.date)}${r.legs?.length === 1 ? ` · ${km(Math.round(r.legs[0].km * 10) / 10)}` : ''}</span>
      ${isPast ? `<span class="rx-res${r.result ? ' has' : ''}">${r.result ? esc(r.result) : '결과 기록 없음'}</span>`
      : `<span class="rx-mini" aria-hidden="true">${PREP.map(([k]) => `<i class="st-${p[k]}">${ico(I[k])}</i>`).join('')}</span>`}
    </button></li>`;
}

const tearOff = (d, showRace) => `<span class="rx-cal" aria-hidden="true"><b>${Number(d.date.slice(5, 7))}월</b><i class="tnum">${Number(d.date.slice(8))}</i></span><span class="rx-due-t"><b>${esc(d.text)}</b><small>${showRace ? `${esc(d.race.name)} · ` : ''}<em class="tnum${d.days <= 7 ? ' hot' : ''}">${d.days === 0 ? '오늘' : `${d.days}일 남음`}</em>${d.time ? ` · ${d.time}` : ''}</small></span>`;

function duesHTML(season) {
  if (!season.dues.length) return '';
  const list = season.dues.slice(0, 3);
  return `<div class="rx-dues"><h3>${ico(I.due)}다음 마감</h3><ol>${list.map(d => `<li><button type="button" class="rx-due" data-open="${d.race.id}" aria-label="${esc(`${md(d.date)} ${d.text}, ${d.race.name}, ${d.days === 0 ? '오늘' : `${d.days}일 남음`}`)}">${tearOff(d, true)}</button></li>`).join('')}</ol></div>`;
}

// 예정·후보: 달마다 묶는다. 점선 칸이고 남은 날을 세지 않는다
function othersHTML(season) {
  const groups = new Map();
  season.others.forEach(r => { const k = r.month ?? ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); });
  const item = r => {
    const clash = r.date && season.fixed.find(f => f.date === r.date);
    const st = r.status ?? '상태 미확인';
    const inner = `<span class="rx-ot-ic">${r.legs?.length ? badges(r) : r.type ? Cmp()?.sportBadge(colorOf(r), null, { size: 'sm' }) ?? '' : ''}</span>
      <span class="rx-ot-t"><b>${esc(r.name)}</b><small class="tnum">${r.date ? `${md(r.date)}${r.end !== r.date ? `~${Number(r.end.slice(8))}일` : ` ${wdOf(r.date)}`}` : r.month ? '날짜 미확인' : '달 미확인'}${r.type ? ` · ${TYPES[r.type].label}` : ''}</small>${r.brief && r.memo.length ? `<small class="rx-ot-m">${r.memo.map(esc).join(' · ')}</small>` : ''}</span>
      <span class="rx-st s-${{ 예정: 'plan', 후보: 'cand', 취소: 'off' }[r.status] ?? 'q'}">${st}</span>${clash ? `<span class="rx-clash">${ico(I.flag)}${esc(clash.name)}과 같은 날</span>` : ''}`;
    return `<li class="rx-ot rt-${colorOf(r)} o-${{ 예정: 'plan', 취소: 'off' }[r.status] ?? 'cand'}" data-ot="${r.id}">${r.brief ? `<div class="rx-ot-in">${inner}</div>` : `<button type="button" class="rx-ot-in" data-open="${r.id}" aria-controls="rx-stage">${inner}</button>`}</li>`;
  };
  const season4 = m => (m === 12 || m <= 2 ? 'win' : m <= 5 ? 'spr' : m <= 8 ? 'sum' : 'aut');
  return `<div class="rx-more-head"><h3>예정·후보</h3><p><span class="rx-key plan"></span>예정 <span class="rx-key cand"></span>후보 · 접수가 확인되지 않아 남은 날을 세지 않아요</p></div>
    <div class="rx-months">${[...groups].map(([k, list]) => `<section class="rx-mo ${k ? season4(Number(k.slice(5))) : ''}"><h4 class="tnum">${k ? `${Number(k.slice(5))}월<small>${k.slice(0, 4)}</small>` : '날짜 미확인'}</h4><ul>${list.map(item).join('')}</ul></section>`).join('')}</div>`;
}

// 대회 날 시간표: 공식 일정과 내 일정(민트)을 한 줄로
function clockHTML(r) {
  const base = (r.facts?.clock || []).map(([time, label, kind, day]) => ({ time, label, kind: kind || '', day }));
  let list = base;
  if (r.clock.length) {
    // 요일 표시가 없는 내 일정은 대회 날 구간에 시각 순서로 넣는다
    const own = r.clock.filter(c => c.time), dayStart = base.map(b => b.day).lastIndexOf(wdOf(r.date));
    const pre = dayStart > 0 ? base.slice(0, dayStart) : [], day = dayStart > 0 ? base.slice(dayStart) : base;
    const main = [...day, ...own.filter(c => !c.day || c.day === wdOf(r.date))].sort((a, b) => a.time.localeCompare(b.time));
    const early = own.filter(c => c.day && c.day !== wdOf(r.date));
    if (main.length && pre.length) { main.forEach(m => { m.day = null; }); main[0] = { ...main[0], day: wdOf(r.date) }; }
    list = [...pre, ...early, ...main];
  }
  if (!list.length) return '';
  return `<section class="rx-sec"><h4>${ico(I.train)}대회 날 흐름</h4><ol class="rx-clock">${list.map((c, i) => `<li class="k-${c.kind || 'info'}" style="--i:${i}">${c.day && c.day !== list[i - 1]?.day ? `<em>${c.day}</em>` : ''}<b class="tnum">${c.time}</b><span>${esc(c.label)}</span></li>`).join('')}</ol></section>`;
}

function prepHTML(r) {
  const p = prepOf(r);
  if (PREP.every(([k]) => p[k] === 'unknown') && !r.dues.length && !r.goal) {
    return `<section class="rx-sec"><h4>${ico(I.gear)}준비</h4><div class="rx-none">${PREP.map(([k, n]) => `<span><i>${ico(I[k])}</i>${n}</span>`).join('')}<b>아직 적어 둔 준비 내용이 없어요</b></div></section>`;
  }
  const chips = more => (more.length ? `<ul class="rx-chips">${more.map(t => `<li class="${/미확인|확인\s*필요/.test(t) ? 'q' : ''}">${esc(t)}</li>`).join('')}</ul>` : '');
  const markOf = { done: 'ok', none: 'ok', unknown: 'q', todo: 'due' };
  const tile = (k, n, inner, extra = '') => `<li class="rx-tile st-${p[k]} t-${k}"><span class="rx-disc">${ico(I[k])}${markOf[p[k]] ? `<i class="rx-mark">${ico(I[markOf[p[k]]])}</i>` : ''}</span><div><h5>${n}<small>${p[k] === 'note' ? '' : STATE_TEXT[p[k]]}${extra}</small></h5>${inner}</div></li>`;
  const simple = (k, n) => { const v = r.prep[k]; return tile(k, n, v && v.head && !(v.state === 'done' && v.head === '완료') && v.head !== STATE_TEXT[v.state] ? `<p>${esc(v.head)}</p>${chips(v.more)}` : chips(v?.more ?? [])); };
  const got = r.gear.filter(g => g.done).length, box = r.gear.some(g => g.done !== null);
  const gear = tile('gear', '장비', `<ul class="rx-gear">${r.gear.map(g => `<li class="${g.done ? 'on' : g.done === false ? 'off' : ''}">${ico(I[g.done ? 'ok' : 'gear'])}${esc(g.text)}</li>`).join('')}</ul>`, box ? ` ${got}/${r.gear.length}` : '');
  const train = tile('train', '훈련', `<ul class="rx-train">${r.train.map(t => `<li>${esc(t)}</li>`).join('')}</ul>`);
  const today = r.today;
  const due = r.dues.filter(d => !d.date || d.done || d.date >= today).map(d => (d.date ? `<li class="${d.done ? 'is-done' : ''}">${tearOff({ ...d, race: r, days: diff(today, d.date) }, false)}</li>` : `<li><span class="rx-cal q" aria-hidden="true"><b>날짜</b><i>?</i></span><span class="rx-due-t"><b>${esc(d.text)}</b><small>날짜 미확인</small></span></li>`)).join('');
  return `<section class="rx-sec"><h4>${ico(I.gear)}준비${r.goal ? `<span class="rx-goal">목표 ${esc(r.goal)}</span>` : ''}</h4>
    ${due ? `<ol class="rx-duelist">${due}</ol>` : ''}
    <ul class="rx-tiles">${simple('reg', '접수')}${simple('stay', '숙소')}${simple('move', '교통')}${gear}${train}</ul></section>`;
}

function stageHTML(r, season) {
  const f = r.facts, C = Cmp(), i = season.fixed.indexOf(r), prev = season.fixed[i - 1], next = i >= 0 ? season.fixed[i + 1] : null;
  const fixed = i >= 0, t = TYPES[r.type];
  const nums = [...(f?.nums || [])];
  if (r.limit) nums.unshift([r.limit, '제한']);
  if (r.climbM && !f) nums.push([`${r.climbM.toLocaleString('ko-KR')}m`, '누적 상승']);
  const legs = r.legs?.length ? `<ul class="rx-legrow">${r.legs.map(l => `<li class="cmp-sp-${l.sport}">${C?.sportBadge(l.sport) ?? ''}<b class="tnum">${String(l.km).replace(/\.0$/, '')}<small>km</small></b><span>${LEG_NAME[l.sport]}${l.laps ? `<i class="rx-laps" role="img" aria-label="${l.laps}바퀴">${'<u></u>'.repeat(l.laps)}</i>` : ''}</span></li>`).join('')}</ul>` : '<p class="rx-q">종목·거리 미확인</p>';
  const gapBar = fixed && (prev || next) ? `<div class="rx-gapbar" role="img" aria-label="${esc([prev && `${prev.name}에서 ${diff(prev.date, r.date)}일 뒤`, next && `${next.name}까지 ${diff(r.date, next.date)}일`].filter(Boolean).join(', '))}">
    ${prev ? `<span class="a"><small>${esc(prev.name)}</small></span><b class="tnum" style="--g:${diff(prev.date, r.date)}">${diff(prev.date, r.date)}일</b>` : ''}<i></i>${next ? `<b class="tnum" style="--g:${diff(r.date, next.date)}">${diff(r.date, next.date)}일</b><span class="b"><small>${esc(next.name)}</small></span>` : ''}</div>` : '';
  const climbs = f?.climbs ? `<ul class="rx-climbs" aria-label="고개별 길이와 평균 경사">${f.climbs.map(([n, len, g]) => { const w = 14 + len * 7, h = len * g * 0.62; return `<li><svg viewBox="0 0 72 36" aria-hidden="true"><path d="M${(36 - w / 2).toFixed(1)} 35L${(36 + w / 2).toFixed(1)} ${(35 - h).toFixed(1)}V35Z"/></svg><b>${n}</b><small class="tnum">${len}km · ${g}%</small></li>`; }).join('')}</ul>` : '';
  const rules = f?.rules ? `<ul class="rx-rules">${f.rules.map(([ok, n]) => `<li class="${ok ? 'ok' : 'no'}">${ico(I[ok ? 'ok' : 'no'])}<span class="sr">${ok ? '필요·가능' : '금지'}</span>${esc(n)}</li>`).join('')}</ul>${f.note ? `<p class="rx-note">${esc(f.note)}</p>` : ''}` : '';
  const links = [...(f?.links || []).map(l => [...l, 'pub']), ...r.links.map(l => [...l, 'own']), ...r.docs.map(l => [...l, 'doc'])].filter(l => safeUrl(l[1]));
  const prep = prepHTML({ ...r, today: season.today }); // 대회 주에는 시간표를, 그 전에는 준비를 먼저 보여 준다
  const status = fixed ? (r.over ? (r.result ? '완료' : '지난 대회') : '확정') : r.status ?? '상태 미확인';
  return `
    <div class="rx-top">
      <figure class="rx-view scene-card" data-race="${r.type ?? ''}"><div class="scene" role="img" aria-label="${esc(`${r.title} 코스를 떠올린 장식 그림`)}"></div><figcaption>${esc(f?.cap || '종목을 떠올린 장식 그림 · 실제 코스 모양 아님')}</figcaption>${snapsHTML(f?.snaps)}</figure>
      <div class="rx-info">
        <p class="rx-tags"><span class="rx-st s-${fixed ? 'on' : { 예정: 'plan', 후보: 'cand', 취소: 'off' }[r.status] ?? 'q'}">${status}</span>${t ? `<span class="race-type">${t.label}</span>` : ''}${fixed ? `<b class="rx-dtag tnum${!r.over && r.days <= 7 ? ' hot' : ''}">${dTag(r.days)}</b>` : ''}</p>
        <h3 id="rx-stage-title" tabindex="-1">${esc(r.title)}</h3>
        <p class="rx-where tnum">${r.date ? `${r.date.replace(/-/g, '. ')} ${wdOf(r.date)}` : r.month ? `${r.month.replace('-', '. ')} · 날짜 미확인` : '날짜 미확인'}<span>${ico(I.pin)}${r.place ? esc(r.place) : '장소 미확인'}</span></p>
        ${r.over ? `<p class="rx-result${r.result ? ' has' : ''}">${ico(I[r.result ? 'flag' : 'q'])}<span><small>결과</small><b>${r.result ? esc(r.result) : '결과 기록 없음'}</b></span></p>` : ''}
        ${legs}
        ${nums.length ? `<ul class="rx-nums">${nums.map(([v, n]) => `<li class="${v === '미확인' ? 'q' : ''}"><b class="tnum">${esc(v)}</b><small>${esc(n)}</small></li>`).join('')}</ul>` : ''}
        ${climbs}${gapBar}
      </div>
    </div>
    ${fixed && r.days >= 0 && r.days <= 7 ? clockHTML(r) + prep : prep + clockHTML(r)}
    ${rules ? `<section class="rx-sec"><h4>${ico(I.flag)}규정 한눈에</h4>${rules}</section>` : ''}
    ${r.memo.length && !r.brief ? `<section class="rx-sec"><h4>${ico(I.reg)}메모</h4><ul class="rx-memo">${r.memo.map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}
    <footer class="rx-foot">${links.map(([n, u, k]) => `<a class="rx-link ${k}" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${ico(I.open)}${esc(n)}</a>`).join('')}${f?.links ? `<small>공식 페이지 ${CHECKED.replace(/-/g, '. ')} 확인</small>` : ''}<button type="button" class="rx-close" data-close>접기</button></footer>`;
}

/**
 * 대회 화면을 만든다. render(body)는 기록 글이 올 때마다, reset()은 로그아웃할 때 부른다.
 * reset 뒤에는 공개 일정만 남고 개인 준비 내용은 화면에서 사라진다.
 */
export function createRaceBoard(card, { side = null, today: fixedToday } = {}) {
  let season = null, open = null, more = false, lastBody = '';
  const $ = s => card.querySelector(s);
  const find = id => [...season.fixed, ...season.others].find(r => r.id === id);
  const keyOf = r => `${r.date ?? r.month}|${r.title}`;

  // 길 위 날짜와 아래 칸을 잇는 선. 칸이 넘쳐 옆으로 밀리는 좁은 화면에서는 그리지 않는다
  function drawLeads() {
    const svg = $('.rx-leads'), tabs = $('.rx-tabs');
    if (!svg || !tabs) return;
    const W = card.clientWidth, over = tabs.scrollWidth > tabs.clientWidth + 2;
    svg.style.display = over || !W ? 'none' : '';
    if (over || !W) return;
    const H = 22, box = card.getBoundingClientRect();
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = [...tabs.querySelectorAll('.rx-tab')].map(b => {
      const pin = $(`.rx-pano [data-pin="${b.dataset.open}"]`);
      if (!pin) return '';
      const rc = b.getBoundingClientRect(), x1 = Number(pin.dataset.x), x2 = rc.left - box.left + rc.width / 2;
      return `<path d="M${x1.toFixed(1)} 0C${x1.toFixed(1)} ${H * 0.7} ${x2.toFixed(1)} ${H * 0.3} ${x2.toFixed(1)} ${H}" data-lead="${b.dataset.open}" class="${b.parentElement.className.match(/rt-\w+/)?.[0] ?? ''}"/>`;
    }).join('');
  }

  function mark() {
    card.querySelectorAll('.rx-tab, .rx-ot-in[data-open]').forEach(b => { const on = b.dataset.open === open; b.setAttribute('aria-expanded', String(on)); b.parentElement.classList.toggle('is-open', on); });
    card.querySelectorAll('[data-pin]').forEach(g => g.classList.toggle('is-open', g.dataset.pin === open));
    card.querySelectorAll('[data-lead]').forEach(g => g.classList.toggle('is-open', g.dataset.lead === open));
    $('.rx-more-btn')?.setAttribute('aria-expanded', String(more));
  }

  function panorama() {
    const last = [...season.upcoming, ...season.past].reduce((m, r) => (r.end > m ? r.end : m), season.today);
    const shift = (date, n) => new Date((dayNum(date) + n) * 864e5).toISOString().slice(0, 10);
    const min = shift(season.today, season.upcoming.length ? 14 : 120);
    const pins = [...season.past, ...season.upcoming].map(r => ({
      id: r.id, date: r.date, kind: r.over ? 'past' : 'race', title: esc(`${r.name} · ${md(r.date)}`),
      colors: r.over ? ['#9FB3AC'] : r.legs?.length ? r.legs.map(l => RING[l.sport]) : [RING[colorOf(r)]],
      mark: r.over ? (r.result ? '✓' : '?') : r.days <= 0 ? '오늘' : String(r.days), place: r.facts?.landmark ?? LANDMARK_OF[r.type] ?? 'city', swim: r.legs?.[0]?.sport === 'swim',
    }));
    season.others.forEach(r => {
      if (!r.date || r.date < season.today || r.status === '취소') return;
      if (r.status !== '예정' && !more) return; // 후보는 목록을 펼쳤을 때만 길에 올린다
      pins.push({ id: r.id, date: r.date, kind: r.status === '예정' ? 'plan' : 'cand', title: esc(`${r.status ?? '상태 미확인'} · ${r.name} · ${md(r.date)}`), colors: [RING[colorOf(r)]], mark: '' });
    });
    return { today: season.today, start: season.past[0]?.date ?? shift(season.today, -2), end: last > min ? last : min, pins, dues: season.dues.map(d => d.date) };
  }

  let pano = null;
  function drawPano() {
    const box = $('.rx-pano');
    stopScenes(box);
    pano = mountScene(box, el => { const scene = renderPanorama(el, panorama()); drawLeads(); queueMicrotask(mark); return scene; });
  }

  function showStage(id, { focus = false } = {}) {
    const box = $('#rx-stage');
    stopScenes(box);
    open = id;
    const r = id && find(id);
    if (!r) { open = null; box.hidden = true; box.innerHTML = ''; mark(); return; }
    box.hidden = false;
    box.className = `rx-stage rt-${colorOf(r)}`;
    box.innerHTML = stageHTML(r, season);
    mountScene(box.querySelector('.rx-view'), el => renderStage(el, r));
    mark();
    if (!focus) return;
    box.classList.add('enter');
    // 장면이 화면 아래쪽에 걸리면 대회 칸이 맨 위에 오도록 옮겨 칸과 장면을 함께 보여 준다
    const top = box.getBoundingClientRect().top;
    if (top < 0 || top > innerHeight * 0.4) (top < 0 ? box : $('.rx-tabs') ?? box).scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }

  function showMore(on) {
    more = on;
    const box = $('#rx-more');
    if (!box) return;
    box.hidden = !on;
    box.innerHTML = on ? othersHTML(season) : '';
    drawPano();
    mark();
  }

  function toggle(id) {
    const r = find(id);
    if (!r) return;
    if (r.brief) { if (!more) showMore(true); flash(id); return; }
    showStage(open === id ? null : id, { focus: true });
  }
  function flash(id) {
    const li = $(`[data-ot="${id}"]`);
    if (!li) return;
    li.scrollIntoView({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
    li.classList.remove('is-flash'); void li.offsetWidth; li.classList.add('is-flash');
  }

  card.addEventListener('click', e => {
    const pin = e.target.closest('[data-pin]'), b = e.target.closest('[data-open]');
    if (b) toggle(b.dataset.open);
    else if (pin) toggle(pin.dataset.pin);
    else if (e.target.closest('[data-close]')) closeStage();
    else if (e.target.closest('.rx-more-btn')) showMore(!more);
  });
  card.addEventListener('keydown', e => { if (e.key === 'Escape' && open && !$('#rx-stage').hidden) { e.stopPropagation(); closeStage(); } });
  function closeStage() {
    const back = $(`.rx-tab[data-open="${open}"], .rx-ot-in[data-open="${open}"]`);
    showStage(null);
    back?.focus({ preventScroll: true });
    const top = card.getBoundingClientRect().top;
    if (top < 0) card.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  let timer = 0;
  globalThis.addEventListener?.('resize', () => { clearTimeout(timer); timer = setTimeout(drawLeads, 260); });

  function render(body = '') {
    lastBody = body;
    const keep = season && open ? keyOf(find(open)) : null;
    stopScenes(card);
    season = buildSeason(body, fixedToday ?? todayKst());
    if (side) renderSideRace(side, season.today, season.next ? { ...season.next, title: season.next.source === 'public' ? season.next.title : season.next.name } : null);
    const tabs = [...season.past, ...season.upcoming];
    if (!tabs.length && !season.others.length) { card.hidden = true; card.innerHTML = ''; open = null; more = false; return; }
    card.hidden = false;
    const n = season.others.filter(r => r.status !== '취소').length;
    // 월~일 기준으로 다음 확정 대회가 이번 주에 있으면 '대회 주'
    const week = season.next && season.next.days <= 6 - ((new Date(`${season.today}T12:00:00Z`).getUTCDay() + 6) % 7);
    const brevets = buildBrevets(season);
    card.innerHTML = `
      <div class="rx-pano scene-card"><div class="scene" aria-hidden="true"></div>
        <header class="rx-head"><div><p class="eyebrow">RACES</p><h2 id="race-strip-title">대회 일정${week ? '<span class="rx-week">대회 주</span>' : ''}</h2></div>
          <div class="rx-tools">${season.docs.filter(d => safeUrl(d[1])).slice(0, 1).map(([t, u]) => `<a class="rx-btn rx-doc" href="${esc(u)}" target="_blank" rel="noopener noreferrer" title="${esc(t)}">${ico(I.open)}<span>대회 문서 열기</span></a>`).join('')}${n ? `<button type="button" class="rx-btn rx-more-btn" aria-expanded="false" aria-controls="rx-more"><i class="rx-key cand"></i>예정·후보 <b class="tnum">${n}</b></button>` : ''}</div></header></div>
      ${season.upcoming.length ? '<svg class="rx-leads" aria-hidden="true"></svg>' : '<p class="rx-empty">예정된 대회 없음</p>'}
      ${tabs.length ? `<ol class="rx-tabs" aria-label="확정 대회. 누르면 코스와 준비 내용이 열립니다">${tabs.map((r, i) => tabHTML(r, i, season)).join('')}</ol>` : ''}
      ${duesHTML(season)}
      <div class="rx-stage" id="rx-stage" role="region" aria-labelledby="rx-stage-title" hidden></div>
      <div class="rx-more" id="rx-more" hidden></div>
      ${brevets ? `<section class="rb" aria-labelledby="rb-title">${brevetHTML(brevets)}</section>` : ''}`;
    if (brevets) mountScene($('.rb-road'), el => renderBrevetRoad(el, brevets));
    open = keep ? [...season.fixed, ...season.others].find(r => keyOf(r) === keep)?.id ?? null : null;
    if (more && n) showMore(true); else { more = false; drawPano(); }
    if (open) showStage(open);
    mark();
    // 칸이 옆으로 밀리는 좁은 화면에서는 다음 대회 칸이 먼저 보이게 한다(막 끝난 대회가 있으면 그 칸부터)
    const row = $('.rx-tabs'), first = $('.rx-tab-li.is-next');
    if (row && first && (season.past[0]?.days ?? -9) < -3) row.scrollLeft = first.offsetLeft - row.offsetLeft - 12;
  }

  return {
    render,
    reset() { open = null; more = false; if (season === null || lastBody) render(''); },
  };
}
