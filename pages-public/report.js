// 상세 기록(privateDashboard/latest의 문자열 body)을 섹션 컴포넌트로 그린다.
//
// ■ body 구조(Codex 쪽 기준, 바꾸지 않음)
//   - "## 제목" 줄로 구획을 나눈다. 제목이 "12월 6일 (토)"처럼 날짜로 시작하면 하루 기록이다.
//   - "• " 줄은 항목, 그 밖의 줄은 문단이다. 하루 기록 안의 "• 식사: …"는 식단이다.
//   - "주말 검토"·"점검"이 들어간 제목은 주말 검토 구획이다.
// ■ 원칙
//   - 화면 쪽에서 글자를 읽어 변환만 한다. 적혀 있지 않은 값은 만들지 않는다(미확인·– 로 표시).
//   - 상태(완료·변경·미실시·미확인·후보…)는 줄에 적힌 낱말로만 정한다. 실측값(시간·거리)이 있으면 "완료"로 본다.
//   - 해석·평가 낱말이 없으면 판정하지 않는다(식단 평가가 없으면 민트밥은 "평가 없음" 표정).
//   - 모든 본문 글자는 esc()로 이스케이프해 넣는다.

import { esc, dur, countIn, mountScene, stopScenes, reducedMotion, todayKst } from './views.js';

const Cmp = () => window.Cmp;
const SPORTS = ['swim', 'bike', 'run', 'other'];
const LABEL = { swim: '수영', bike: '라이딩', run: '러닝', other: '기타', rest: '휴식', commute: '이동' };

/* ═════════════════════ 1. 해석(파서) ═════════════════════ */

const RE_DAY = /^(\d{1,2})월\s*(\d{1,2})일/;
const RE_WEEKDAY = /[(（]\s*([월화수목금토일])\s*[)）]|\b([월화수목금토일])요일/;
const RE_REVIEW = /검토|점검|리뷰|회고/;
// 시:분:초 기기 시간(0:42:30)과 시각(07:00)을 구분한다
const RE_HMS = /(?<![\d:])(\d{1,2}):(\d{2}):(\d{2})(?![\d:])/;
const RE_CLOCK = /(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?!\s*\/)/g;
const RE_RANGE = /(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)\s*[–~\-—]\s*([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/;

const SPORT_RULES = [
  ['other', /지상훈련|필라테스|요가|근력|웨이트|헬스|계단|스트레칭|코어|서킷|짐\b/],
  ['run', /러닝|런닝|달리기|조깅|트레드밀|\brun\b/i],
  ['bike', /라이딩|사이클|로라|즈위프트|zwift|\bbike\b|\bride\b|(?<!전기)자전거/i],
  ['swim', /수영|강습|오리발|\bswim\b/i],
];
const RE_MOVE = /전기자전거|지하철|버스|도보|택시|자동차|출근|퇴근|귀가|이동/;
const RE_SLEEP = /수면|취침|기상|잠\b|잠듦|잠자리/;
const RE_WEIGHT = /체중|몸무게/;

const toMin = (h, m) => Number(h) * 60 + Number(m);
const hhmm = min => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
const num = s => Number(String(s).replace(/,/g, ''));

// 줄에서 실측값 읽기: 시간(분), 거리(km)
function measures(text) {
  let minutes = null;
  const hms = RE_HMS.exec(text);
  if (hms) minutes = toMin(hms[1], hms[2]) + Number(hms[3]) / 60;
  else {
    const hm = /(\d+)\s*시간(?:\s*(\d+)\s*분)?/.exec(text);
    const m = /(?<![\d.])(\d+)\s*분(?!기)/.exec(text);
    if (hm) minutes = toMin(hm[1], hm[2] || 0);
    else if (m) minutes = Number(m[1]);
  }
  let km = null;
  const k = /([\d,]+(?:\.\d+)?)\s*km/i.exec(text);
  const mm = /(?<![\d.])([\d,]{3,})\s*m(?![a-z/²])/i.exec(text);
  if (k) km = num(k[1]);
  else if (mm) km = num(mm[1]) / 1000;
  // 실제로 움직인 시간(예: "0:45:02 (기기 경과, 수영 13:48)"): 페이스는 경과가 아니라 이 값으로 계산한다
  // 괄호 안의 "수영 13:48" 또는 "움직인 시간 9:39"만 읽는다(시각 "수영 07:00" 같은 것과 헷갈리지 않게)
  const mv = /\([^)]*?수영\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?!\d)[^)]*\)/.exec(text) || /움직인\s*시간\s+(\d{1,2}):(\d{2})(?::(\d{2}))?(?!\d)/.exec(text);
  const moving = mv ? (mv[3] != null ? toMin(mv[1], mv[2]) + Number(mv[3]) / 60 : Number(mv[1]) + Number(mv[2]) / 60) : null;
  return { minutes, km, moving, elapsedOnly: /경과/.test(text) };
}

// 줄에 적힌 상태 낱말 → 상태 키(components.js STATUS). 낱말이 없으면 실측값 유무로만 판단
function statusOf(text, measured) {
  if (/선택\s*안\s*함|미선택/.test(text) && /후보/.test(text)) return 'cand-skip';
  if (/미실행|미실시|불참|결석|취소|못\s*함|건너뜀/.test(text)) return 'missed';
  // 수행 자체가 미확인인 계획과 완료했지만 일부 수치만 빠진 운동을 구분한다.
  if (/미확인|확인\s*전|확인\s*필요/.test(text)) {
    if (/후보/.test(text)) return 'cand-skip';
    if (/(?:수행|실행|참석|출석|완료)\s*(?:여부|기록)?\s*(?:미확인|확인\s*전|확인\s*필요|없음)/.test(text)) return 'missed';
    if (/완료|참석|출석/.test(text)) return 'done';
    if (/(시간|시각|거리|심박|오리발|페이스|파워)\s*(?:미확인|확인\s*전|확인\s*필요)/.test(text)) return 'unconfirmed';
    return 'missed';
  }
  if (/계획.*미기록|(?:수행|실행|출석|참석)\s*미기록/.test(text)) return 'missed';
  if (/미기록/.test(text)) return 'unrecorded';
  if (/후보/.test(text)) return measured ? 'cand-done' : 'cand-skip';
  if (/변경|대체/.test(text)) return 'changed';
  if (/휴식/.test(text) && !measured) return 'rest';
  if (measured) return 'done';
  if (/예정|계획/.test(text)) return 'planned';
  if (/완료|참석|출석/.test(text)) return 'done';
  return null;
}

function clockOf(text) {
  const range = RE_RANGE.exec(text);
  if (range) return { start: toMin(range[1], range[2]), end: toMin(range[3], range[4]) };
  const masked = text.replace(RE_HMS, ' ');
  const first = [...masked.matchAll(RE_CLOCK)][0];
  return first ? { start: toMin(first[1], first[2]), end: null } : { start: null, end: null };
}

/* ── 식단 줄 해석 ──
 * 받는 꼴(구조는 그대로): "식사: 아침 07:10 아침 기본 (좋음), 점심 12:20 동료들과 제육 덮밥, 보급 젤 2개 · 시간당 50g"
 * 또는 끼니별 줄 "점심: …", "점심 12:30 …". 쉼표·세미콜론·" · "로 끼니를 나누되 괄호 안은 나누지 않는다.
 * 끼니 낱말로 시작하지 않는 조각은 앞 끼니의 음식으로 이어 붙인다. 적힌 낱말만 읽고 빈 값은 만들지 않는다. */
const SLOT_WORDS = '아침|점심|저녁|간식|야식|보급';
export const MEAL_SLOTS = ['아침', '점심', '저녁', '간식', '야식', '보급', '식사'];
const RE_MEAL_COLON = new RegExp(`^(?:식사|식단|(?:${SLOT_WORDS})(?:\\s*식사)?)\\s*[:：]`);
const RE_MEAL_TIMED = new RegExp(`^(?:${SLOT_WORDS})(?:\\s*식사)?\\s*[(（]?\\s*([01]?\\d|2[0-3]):[0-5]\\d`);
const RE_SLOT_START = new RegExp(`^(${SLOT_WORDS})(?=$|[\\s(（:：\\d])`);
const RATING = [['아주 좋음', 'great'], ['좋음', 'good'], ['보통', 'okay'], ['아쉬움', 'meh'], ['나쁨', 'bad']];
const RE_RATING = /(?:평가\s*[:：]?\s*)?[(（]?\s*(아주\s*좋음|좋음|보통|아쉬움|나쁨)\s*[)）]?/;
// 식사 맥락: 화면 아이콘은 동료·집·외식·회사 네 가지(design/samples/meal과 같음)
const CONTEXT_RULES = [
  ['동료', /동료(?:들)?(?:과|와|랑|하고)?(?:\s*함께)?/],
  ['외식', /외식(?:으로)?/],
  ['회사', /구내\s*식당(?:에서)?|사내\s*식당(?:에서)?|회사(?:에서)?/],
  ['집', /(?<![가-힣])집(?:에서)?(?![가-힣])|(?<![가-힣])(?=집밥)/],
];

function isMealLine(text, sportMatched) {
  if (RE_MEAL_COLON.test(text)) return true;
  // "점심 12:30 …"처럼 콜론 없이 시각이 붙은 줄: 체중·수면·운동·이동 줄은 제외
  return RE_MEAL_TIMED.test(text) && !RE_WEIGHT.test(text) && !RE_SLEEP.test(text) && !RE_MOVE.test(text) && !sportMatched;
}

// 괄호 깊이 0에서만 나눈다
function splitTop(text) {
  const out = [];
  let depth = 0, cur = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('(（['.includes(ch)) depth++;
    if (')）]'.includes(ch)) depth = Math.max(0, depth - 1);
    const spacedDot = ch === '·' && text[i - 1] === ' ' && text[i + 1] === ' ';
    if (!depth && (',，;；'.includes(ch) || spacedDot || (ch === '/' && text[i - 1] === ' '))) { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(p => p.trim()).filter(Boolean);
}

const tidy = t => t
  .replace(/[(（]\s*[)）]/g, ' ')
  .replace(/\s{2,}/g, ' ')
  .replace(/^[\s·:：\-–,]+|[\s·:：\-–,]+$/g, '')
  .trim();

function parseMeal(slot, part) {
  let t = ` ${part} `;
  const take = (re, fn) => { const m = re.exec(t); if (!m) return null; t = t.replace(m[0], ' '); return fn ? fn(m) : m; };
  const m = { slot, text: part.trim() };
  // 미기록 표시는 빈 칸으로 다룬다(값을 만들지 않음)
  m.missing = /미기록|기록\s*없음/.test(part);
  m.skipped = !m.missing && /건너뜀|안\s*먹음|굶음|거름/.test(part);
  m.photo = take(/https?:\/\/[^\s,)）]+/, x => x[0]);
  m.photoNote = !m.photo && /사진/.test(t);
  if (m.photoNote) take(/사진(?:\s*(?:있음|첨부|1장|\d+장))?/);
  const range = RE_RANGE.exec(t);
  if (range) { m.time = toMin(range[1], range[2]); m.timeEnd = toMin(range[3], range[4]); t = t.replace(range[0], ' '); }
  else {
    const c = take(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?:\s*(?:에|쯤|경))?/);
    m.time = c ? toMin(c[1], c[2]) : null; m.timeEnd = null;
  }
  m.rating = take(RE_RATING, x => RATING.find(([w]) => x[1].replace(/\s+/g, ' ') === w)?.[1] ?? null);
  m.preset = !!take(/아침\s*기본|기본\s*아침/);
  if (slot === '아침' && !m.preset && /^\s*기본(?![가-힣])/.test(t)) { m.preset = true; take(/기본/); }
  m.gut = take(/속\s*(?:상태\s*)?[:：]?\s*(편안|괜찮음|약간\s*불편|불편|더부룩)/, x => x[1]);
  m.carbsPerHour = take(/시간당\s*(?:탄수화물\s*)?(\d+)\s*g|(\d+)\s*g\s*\/\s*h/i, x => Number(x[1] || x[2]));
  // 탄수화물 g은 보급이거나 "탄수화물"이 적힌 경우만 읽는다(음식 무게와 구분)
  const fuelLike = slot === '보급' || /(?<![가-힣])젤|이온\s*음료|스포츠\s*음료|보급|탄수화물/.test(part);
  m.carbsG = fuelLike ? take(/(?:탄수화물\s*)?(\d+)\s*g(?![a-z/])/i, x => Number(x[1])) : null;
  m.ctx = null;
  for (const [name, re] of CONTEXT_RULES) {
    const hit = re.exec(t);
    if (hit) { m.ctx = name; t = t.replace(new RegExp(re.source, 'g'), ' '); break; }
  }
  t = t.replace(/미기록|기록\s*없음|평가\s*[:：]?\s*(?=$|\s)/g, ' ');
  t = tidy(t);
  // 괄호로 감싼 구성(예: "(고구마·달걀·사과)")은 벗겨서 음식 목록으로
  const inner = /^[(（](.*)[)）]$/.exec(t);
  if (inner) t = inner[1];
  m.foods = t ? t.split(/\s*(?:[·+&,，]|\s및\s)\s*/).map(tidy).filter(Boolean) : [];
  // 아침에 고구마와 달걀(계란)을 함께 먹었다고 적힌 경우도 '아침 기본'으로 본다(기록에서 쓰는 표현)
  if (slot === '아침' && !m.preset && m.foods.some(f => /고구마/.test(f)) && m.foods.some(f => /달걀|계란/.test(f))) m.preset = true;
  m.supply = slot === '보급' || /(?<![가-힣])젤|이온\s*음료|스포츠\s*음료|보급/.test(part);
  m.props = m.supply ? [/젤/.test(part) && 'gel', /음료|물(?![가-힣])|ml/i.test(part) && 'bottle'].filter(Boolean) : [];
  if (m.supply && !m.props.length) m.props = ['bottle'];
  return m;
}

function mealsOf(text) {
  let body = text.replace(/^(?:식사|식단)\s*[:：]\s*/, '');
  body = body.replace(new RegExp(`^(${SLOT_WORDS})(?:\\s*식사)?\\s*[:：]\\s*`), '$1 ');
  const slots = [];
  for (const part of splitTop(body)) {
    const slot = RE_SLOT_START.exec(part)?.[1];
    if (slot) slots.push({ slot, text: part.replace(RE_SLOT_START, '').trim(), raw: part });
    else if (!slots.length) slots.push({ slot: '식사', text: part, raw: part });
    else { slots[slots.length - 1].text += `, ${part}`; slots[slots.length - 1].raw += `, ${part}`; }
  }
  return slots.map(s => ({ ...parseMeal(s.slot, s.text), text: s.raw }));
}

function sleepOf(text) {
  const pick = re => { const m = re.exec(text); return m ? toMin(m[1], m[2]) : null; };
  const bed = pick(/(?:취침|잠듦|잠자리)\D{0,6}?([01]?\d|2[0-3]):([0-5]\d)/);
  const wake = pick(/기상\D{0,6}?([01]?\d|2[0-3]):([0-5]\d)/);
  let actualMin = null;
  const hm = /(?:수면|실제\s*수면)[^\d]{0,8}(\d+)\s*시간(?:\s*(\d+)\s*분)?/.exec(text);
  const hmsMatch = /(?:수면|실제\s*수면)[^\d]{0,8}(\d{1,2}):(\d{2})(?!:?\d)/.exec(text);
  if (hm) actualMin = toMin(hm[1], hm[2] || 0);
  else if (hmsMatch && !/취침|기상/.test(text.slice(hmsMatch.index - 4, hmsMatch.index + 2))) actualMin = toMin(hmsMatch[1], hmsMatch[2]);
  return { bed, wake, actualMin };
}

function classify(text) {
  const m = measures(text);
  const measured = m.minutes != null || m.km != null;
  const clock = clockOf(text);
  const base = { text, ...clock, minutes: m.minutes, km: m.km, moving: m.moving, elapsedOnly: m.elapsedOnly };
  if (isMealLine(text, SPORT_RULES.some(([, re]) => re.test(text)))) return { ...base, kind: 'meal', meals: mealsOf(text) };
  if (RE_WEIGHT.test(text)) {
    const kg = /([\d.]+)\s*kg/i.exec(text);
    return { ...base, kind: 'weight', kg: kg ? Number(kg[1]) : null };
  }
  const sport = SPORT_RULES.find(([, re]) => re.test(text))?.[0] ?? null;
  if (RE_SLEEP.test(text) && !(sport && measured)) return { ...base, kind: 'sleep', sleep: sleepOf(text) };
  if (RE_MOVE.test(text) && !(sport && measured && !/전기자전거/.test(text))) return { ...base, kind: 'move', minutes: null };
  if (sport) {
    if (/도착|출발/.test(text) && !measured) return { ...base, kind: 'event', sport };
    const sub = sport === 'other' ? /지상훈련|필라테스|요가|근력|계단|스트레칭/.exec(text)?.[0] : null;
    return { ...base, kind: 'workout', sport, sub, status: statusOf(text, measured), pool: /(25|50)\s*m\s*(?:레인|풀|수영장)/.exec(text)?.[1] ?? null };
  }
  if (/휴식/.test(text)) return { ...base, kind: 'workout', sport: 'rest', status: 'rest' };
  return { ...base, kind: 'note' };
}

export function parseBody(body) {
  const model = { intro: [], days: [], review: null, others: [] };
  let section = null;
  const lines = String(body).trim().split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^#{1,3}\s/.test(line)) {
      const label = line.replace(/^#{1,3}\s+/, '').trim();
      if (/^#\s/.test(line) && !model.days.length && !model.others.length && !model.review) { model.intro.push(label); section = null; continue; }
      const d = RE_DAY.exec(label);
      if (d) {
        const wd = RE_WEEKDAY.exec(label);
        section = { type: 'day', label, month: +d[1], date: +d[2], weekday: wd ? wd[1] || wd[2] : null, items: [], notes: [] };
        model.days.push(section);
      } else if (RE_REVIEW.test(label)) {
        section = { type: 'review', label, items: [], notes: [] };
        model.review = section;
      } else {
        section = { type: 'other', label, items: [], notes: [] };
        model.others.push(section);
      }
      continue;
    }
    if (!line.trim()) continue;
    const bullet = /^\s*[•\-*·]\s+/.test(line);
    const text = line.replace(/^\s*[•\-*·]\s+/, '').trim();
    if (!section) { model.intro.push(text); continue; }
    if (!bullet) { section.notes.push(text); continue; }
    section.items.push(section.type === 'day' ? classify(text) : { text });
  }
  return model;
}

/* ═════════════════════ 2. 집계(적힌 값만 더함) ═════════════════════ */

const COUNTED = new Set(['done', 'cand-done', 'changed', 'planned', 'unconfirmed', 'missed', 'unrecorded']);
const DONE = new Set(['done', 'cand-done', 'changed']);

function summarize(model) {
  // pace*: 페이스용 합계(거리와 실제 움직인 시간이 함께 있는 세션만. 기기 경과만 있는 세션은 뺀다)
  const bySport = Object.fromEntries(SPORTS.map(s => [s, { minutes: 0, km: 0, count: 0, kmCount: 0, timed: 0, paceMin: 0, paceKm: 0, paceCount: 0 }]));
  const perDay = model.days.map(day => {
    const row = { label: dayShort(day), swim: 0, bike: 0, run: 0, other: 0 };
    day.items.forEach(it => {
      if (it.kind !== 'workout' || !SPORTS.includes(it.sport) || !DONE.has(it.status)) return;
      const b = bySport[it.sport];
      b.count += 1;
      if (it.minutes != null) { b.minutes += it.minutes; b.timed += 1; row[it.sport] += it.minutes; }
      if (it.km != null) {
        b.km += it.km; b.kmCount += 1;
        const t = it.moving ?? (it.elapsedOnly ? null : it.minutes);
        if (t) { b.paceMin += t; b.paceKm += it.km; b.paceCount += 1; }
      }
    });
    return row;
  });
  const workouts = model.days.flatMap(d => d.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport)));
  const counted = workouts.filter(w => COUNTED.has(w.status));
  const statusCount = {};
  workouts.forEach(w => { const k = w.status || 'none'; statusCount[k] = (statusCount[k] || 0) + 1; });
  const totalMin = SPORTS.reduce((t, s) => t + bySport[s].minutes, 0);
  const totalKm = SPORTS.reduce((t, s) => t + bySport[s].km, 0);
  return {
    bySport, perDay, totalMin, totalKm, statusCount,
    sessions: workouts.filter(w => DONE.has(w.status)).length,
    planned: counted.length,
    done: counted.filter(w => DONE.has(w.status)).length,
    hasPlanStates: workouts.some(w => ['planned', 'missed', 'unconfirmed', 'unrecorded', 'changed', 'cand-done', 'cand-skip'].includes(w.status)),
    unconfirmed: workouts.filter(w => ['unconfirmed', 'unrecorded'].includes(w.status)),
  };
}

function dayShort(day) { return day.weekday || `${day.date}일`; }
function dayLong(day) { return `${day.month}월 ${day.date}일${day.weekday ? ` (${day.weekday})` : ''}`; }
function periodLabel(model) {
  if (!model.days.length) return null;
  const a = model.days[0], b = model.days[model.days.length - 1];
  return a === b ? dayLong(a) : `${dayLong(a)} – ${dayLong(b)}`;
}

/* ═════════════════════ 3. 섹션 컴포넌트 ═════════════════════ */

function head(eyebrow, title, id, extra = '') {
  return `<div class="card-head"><div><p class="eyebrow">${eyebrow}</p><h2 id="${id}-title">${title}</h2></div>${extra}</div>`;
}
function section(id, cls, inner, labelId = `${id}-title`) {
  return `<section id="${id}" class="card rp-section ${cls}" aria-labelledby="${labelId}">${inner}</section>`;
}
// 데이터 없는 섹션: 민트밥 "미기록" 표정 + 어떤 기록이 들어오면 채워지는지 한 줄
function emptyState(what) {
  const buddy = window.MealBuddy ? window.MealBuddy.mealBuddySVG('none', { size: 'mini', label: '기록 대기' }) : '';
  return `<div class="rp-empty"><span class="rp-empty__buddy" aria-hidden="true">${buddy}</span><div><strong>기록 대기</strong><p>${what}</p></div></div>`;
}
const badge = (sport, sub, size) => Cmp()?.sportBadge(sport, sub, size ? { size } : {}) ?? '';
const fmtKm = (km, sport) => (km == null ? '–' : sport === 'swim' && km < 10 ? `${Math.round(km * 1000).toLocaleString('ko-KR')}m` : `${km.toFixed(1)}km`);

/* ① 주간 헤드라인: 종목 링(시간 비중) + 핵심 숫자 카운트업 + 철인3종 장면 */
function headline(model, st, latest = true) {
  const S = 220, cx = S / 2, W = 15, gap = 5;
  const active = SPORTS.filter(s => st.bySport[s].minutes > 0);
  const rings = SPORTS.map((s, i) => {
    const r = cx - W / 2 - 2 - i * (W + gap), c = 2 * Math.PI * r;
    const f = st.totalMin ? st.bySport[s].minutes / st.totalMin : 0;
    const arc = f > 0 ? `<circle class="cmp-ring-fill" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}" stroke-dasharray="${c.toFixed(1)}" data-prop="strokeDashoffset" data-from="${c.toFixed(1)}" data-to="${(c * (1 - f)).toFixed(1)}" style="stroke-dashoffset:${(c * (1 - f)).toFixed(1)}"/>` : '';
    return `<g class="cmp-sp-${s}" transform="rotate(-90 ${cx} ${cx})"><circle class="cmp-ring-track" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}"/>${arc}</g>`;
  }).join('');
  const aria = SPORTS.map(s => `${LABEL[s]} ${st.bySport[s].minutes ? dur(st.bySport[s].minutes) : '기록 없음'}`).join(', ');
  const list = SPORTS.map(s => {
    const b = st.bySport[s];
    const share = st.totalMin ? b.minutes / st.totalMin : 0;
    return `<li class="cmp-sp-${s}${b.count ? ' sp-row' : ''}">${badge(s)}<div>${b.count ? spButton(s, 'hl-sport-scene', 'name') : `<span class="name">${LABEL[s]}</span>`}
      <span class="vals tnum">${b.count ? `${b.count}회 · ${b.timed ? dur(b.minutes) : '시간 미확인'}${b.kmCount ? ` · ${fmtKm(b.km, s)}` : ''}` : '기록 없음'}</span>
      <div class="mini"><i style="--p:${share.toFixed(3)}"></i></div></div>
      <span class="pct tnum">${b.minutes ? `${Math.round(share * 100)}<small>%</small>` : '–'}</span></li>`;
  }).join('');
  const ringBox = st.totalMin
    ? `<svg class="cmp-rings hl-rings" viewBox="0 0 ${S} ${S}" role="img" aria-label="종목별 운동 시간 비중: ${esc(aria)}">${rings}
        <text class="cmp-ring-big" x="${cx}" y="${cx + 4}" data-countup="${Math.round(st.totalMin)}" data-fmt="dur">${dur(st.totalMin)}</text>
        <text class="cmp-ring-lbl" x="${cx}" y="${cx + 24}">총 운동 시간</text></svg>`
    : `<div class="hl-noring">${emptyState('운동 시간이 적힌 기록이 들어오면 종목별 링이 채워집니다.')}</div>`;
  const tiles = [
    ['운동 세션', st.sessions ? `<b data-countup="${st.sessions}">${st.sessions}</b><small class="u">회</small>` : '–', st.hasPlanStates ? `계획 ${st.planned}개 중 ${st.done}개 수행` : '기록된 운동만 셈'],
    ['총 운동 시간', st.totalMin ? `<b data-countup="${Math.round(st.totalMin)}" data-fmt="dur">${dur(st.totalMin)}</b>` : '–', '시간이 기록된 운동만'],
    ['총 거리', st.totalKm ? `<b data-countup="${st.totalKm.toFixed(1)}" data-dec="1">${st.totalKm.toFixed(1)}</b><small class="u">km</small>` : '–', '거리가 적힌 운동만'],
    ['기록한 날', `<b data-countup="${model.days.length}">${model.days.length}</b><small class="u">일</small>`, st.unconfirmed.length ? `확인 필요 ${st.unconfirmed.length}건` : '확인 필요 없음'],
  ].map(([k, v, note]) => `<div class="metric"><span>${k}</span><strong class="tnum">${v}</strong><small>${note}</small></div>`).join('');
  const tri = st.bySport.swim.minutes + st.bySport.bike.minutes + st.bySport.run.minutes > 0;
  const intro = model.intro.length ? `<p class="hl-intro">${model.intro.map(esc).join('<br>')}</p>` : '';
  return section('overview', 'hl-card', `
    ${head(latest ? 'THIS WEEK' : 'WEEK', '주간 헤드라인', 'overview', `<span class="chip">${esc(periodLabel(model) || '기간 미확인')}</span>`)}
    ${intro}
    <div class="hl-grid">
      <div class="ring-wrap hl-ring">${ringBox}<ul class="ring-list">${list}</ul></div>
      <div class="metrics hl-metrics">${tiles}</div>
    </div>
    ${active.length ? spPanel('hl-sport-scene') : ''}
    ${tri ? `<figure class="scene-card hl-scene" data-tri="1"><div class="scene" aria-hidden="true"></div>
      <figcaption>${st.hasPlanStates ? '바다→도로→길 구간 길이는 종목별 운동 시간 비율, 캐릭터 위치는 계획 세션 수행률입니다.' : '바다→도로→길 구간 길이는 이번 기록의 종목별 운동 시간 비율입니다(계획 세션 정보가 없어 진행률은 표시하지 않음).'}</figcaption></figure>` : ''}`);
}

// 칩 제목: 시각·기기 시간·거리·레인 조각을 빼고 운동 이름만(그 값들은 칩 아래 보조 줄에 따로 표시)
function chipTitle(text) {
  const segs = text.replace(RE_RANGE, '').replace(/^\s*([01]?\d|2[0-3]):[0-5]\d(?!:)\s*/, '').split(/\s+·\s+/);
  const keep = segs.filter((seg, i) => i === 0 || !(RE_HMS.test(seg) || /^[\d,.]+\s*(km|m|분)$/i.test(seg.trim()) || /^(25|50)\s*m\s*(레인|풀)/.test(seg.trim())));
  return keep.join(' · ').trim().slice(0, 60) || text.slice(0, 60);
}

/* ② 계획 vs 실제: 위쪽 요약(상태 비율 스택 막대 · 종목별 계획 대비 실행), 아래 요일 × 세션 격자
 * 상태는 줄에 적힌 낱말로만 정한다(statusOf). 오늘 열은 강조, 아직 안 온 날은 흐리게. */
const PA_GROUPS = [
  ['done', '완료', ['done', 'cand-done', 'changed']],
  ['missed', '미실시', ['missed']],
  ['unconfirmed', '미확인', ['unconfirmed', 'unrecorded']],
  ['planned', '예정', ['planned']],
];
const PA_LABEL = { done: '완료', 'cand-done': '후보 수행', changed: '변경', planned: '예정', unconfirmed: '미확인', missed: '미실시', unrecorded: '미기록', 'cand-skip': '선택 안 함', rest: '휴식' };
let reportToday = null; // renderReport가 정함(미리보기에서 바꿀 수 있음)
// 하루 기록의 월·일을 오늘과 비교: -1 지난날, 0 오늘, 1 아직 안 온 날(연도 없이 12월↔1월 넘어감만 보정)
function dayWhen(day) {
  if (!reportToday) return -1;
  const [, tm, td] = reportToday.split('-').map(Number);
  let diff = (day.month - tm) * 31 + (day.date - td);
  if (day.month - tm > 6) diff -= 12 * 31;
  if (tm - day.month > 6) diff += 12 * 31;
  return Math.sign(diff);
}

function planActual(model, st) {
  const days = model.days.filter(d => d.items.some(i => i.kind === 'workout'));
  if (!days.length) return section('plan-actual', '', head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual') + emptyState('하루 기록에 운동 항목이 들어오면 요일별 상태(완료·변경·미실시·미확인·후보)를 보여 줍니다.'));
  const C = Cmp();
  const workouts = days.flatMap(d => d.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport)));
  const counted = workouts.filter(w => COUNTED.has(w.status));

  // 요약 ①: 상태 비율 스택 막대(계획으로 센 세션만)
  const groups = PA_GROUPS.map(([key, label, keys]) => ({ key, label, n: counted.filter(w => keys.includes(w.status)).length })).filter(g => g.n);
  const bar = st.hasPlanStates && counted.length
    ? `<div class="pa-stack" role="img" aria-label="계획 ${counted.length}개: ${groups.map(g => `${g.label} ${g.n}개`).join(', ')}">${groups.map((g, k) => `<i class="pa-seg pa-seg--${g.key}" style="flex:${g.n};--k:${k}"></i>`).join('')}</div>
       <ul class="pa-legend">${groups.map(g => `<li class="pa-lg--${g.key}"><i></i>${g.label} <b class="tnum">${g.n}</b></li>`).join('')}<li class="pa-lg-total">계획 <b class="tnum">${counted.length}</b>개</li></ul>`
    : '';
  // 요약 ②: 종목별 계획 대비 실행(큰 숫자). 계획 상태가 없으면 기록된 횟수만
  const bySport = SPORTS.map(s => {
    const all = workouts.filter(w => w.sport === s);
    const plan = all.filter(w => COUNTED.has(w.status)).length;
    const done = all.filter(w => DONE.has(w.status)).length;
    const missed = all.filter(w => w.status === 'missed').length;
    return { s, plan, done, missed, any: all.length };
  }).filter(x => x.any);
  const sportNums = `<ul class="pa-sports">${bySport.map(x => `<li class="cmp-sp-${x.s}">${badge(x.s)}<span class="pa-sp-name">${LABEL[x.s]}</span>
      <strong class="tnum">${x.done}${st.hasPlanStates && x.plan ? `<small>/${x.plan}</small>` : ''}</strong><span class="pa-sp-note">${st.hasPlanStates && x.plan ? '실행 / 계획' : '기록'}</span>${x.missed ? `<span class="pa-sp-miss">✕ 미실시 ${x.missed}</span>` : ''}</li>`).join('')}</ul>`;

  // 히어로 ①: 실행률 게이지(계획 상태가 적힌 주만)
  const rate = st.hasPlanStates && st.planned ? st.done / st.planned : null;
  const GR = 50, circ = 2 * Math.PI * GR;
  const tone = rate == null ? '' : rate >= 0.85 ? 'great' : rate >= 0.6 ? 'ok' : 'low';
  const gauge = rate == null ? '' : `<div class="pa-gauge pa-gauge--${tone}" role="img" aria-label="계획 ${st.planned}개 중 ${st.done}개 수행, ${Math.round(rate * 100)}%">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="pa-g-track" cx="60" cy="60" r="${GR}"/>
        <circle class="pa-g-fill" cx="60" cy="60" r="${GR}" transform="rotate(-90 60 60)" style="--circ:${circ.toFixed(1)};--off:${(circ * (1 - rate)).toFixed(1)}"/></svg>
      <div class="pa-g-num"><span class="pa-g-pct"><b class="tnum" data-countup="${Math.round(rate * 100)}">${Math.round(rate * 100)}</b><small>%</small></span><span class="pa-g-sub tnum">${st.done}/${st.planned} 수행</span></div></div>`;
  // 히어로 ②: 요일마다 세션 토큰(완료=종목 색 채움 ✓, 미실시=빨간 ✕, 예정=점선 빈칸, 미확인=?)
  const TOK = {
    done: '<path d="M7 12.5l3.2 3.2L17 9"/>', 'cand-done': '<path d="M7 12.5l3.2 3.2L17 9"/>', changed: '<path d="M7 12h10M13 8l4 4-4 4"/>',
    missed: '<path d="M8 8l8 8M16 8l-8 8"/>', unconfirmed: '<path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4"/><circle cx="12" cy="16.8" r=".6"/>',
    unrecorded: '<path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4"/><circle cx="12" cy="16.8" r=".6"/>',
  };
  let seq = 0;
  const strip = model.days.length ? `<ol class="pa-week" style="--wd:${model.days.length}" aria-label="요일별 세션 상태">${model.days.map(d => {
    const when = dayWhen(d);
    const list = d.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport)).slice().sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4));
    const toks = list.map(it => {
      const stt = it.status || 'none';
      return `<i class="pa-tok st-${stt} cmp-sp-${it.sport}" style="--d:${seq++}" title="${esc(`${chipTitle(it.text)} · ${PA_LABEL[stt] || '상태 미표기'}`)}"><svg viewBox="0 0 24 24" aria-hidden="true">${TOK[stt] || ''}</svg></i>`;
    }).join('');
    const doneN = list.filter(i => DONE.has(i.status)).length, missN = list.filter(i => i.status === 'missed').length;
    return `<li class="pa-wd${when === 0 ? ' is-today' : when > 0 ? ' is-future' : ''}${missN ? ' has-missed' : ''}${list.length && doneN === list.length ? ' all-done' : ''}" aria-label="${esc(dayLong(d))}: ${list.length ? `세션 ${list.length}개, 완료 ${doneN}${missN ? `, 미실시 ${missN}` : ''}` : '운동 없음'}">
      <span class="pa-wd-name">${esc(dayShort(d))}</span><span class="pa-toks">${toks || '<i class="pa-tok pa-tok--rest" aria-hidden="true"></i>'}</span></li>`;
  }).join('')}</ol>` : '';

  // 격자: 요일 열(시간순 세션)
  let ci = 0;
  const cell = it => {
    const status = it.status || 'none';
    const title = chipTitle(it.text);
    const time = it.start != null ? `${hhmm(it.start)}${it.end != null ? `–${hhmm(it.end)}` : ''}` : status === 'rest' ? '' : '시각 미확인';
    const facts = [it.minutes != null ? dur(it.minutes) : null, it.km != null ? fmtKm(it.km, it.sport) : null].filter(Boolean).join(' · ');
    const ico = C ? C.icon(C.iconKey(it.sport, it.sub)) : '';
    const stLabel = status === 'none' ? '상태 미표기' : PA_LABEL[status] || status;
    // 미실시는 종목 아이콘 위에 ✕ 도장을 겹쳐, 색을 못 구분해도 모양으로 알아보게 한다
    const stamp = status === 'missed' ? '<span class="pa-x" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></span>' : '';
    return `<li class="pa-cell st-${status} cmp-sp-${it.sport}" style="--i:${ci++}" title="${esc(it.text)}">${stamp}
      <span class="pa-ico" aria-hidden="true">${ico}</span>
      <span class="pa-time tnum${it.start == null ? ' unknown' : ''}">${time}</span>
      <span class="pa-title">${esc(title)}</span>${facts ? `<span class="pa-facts tnum">${facts}</span>` : ''}
      <span class="pa-st">${stLabel}</span></li>`;
  };
  const cols = days.map(d => {
    const when = dayWhen(d);
    const list = d.items.filter(i => i.kind === 'workout').slice().sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4));
    const missedN = list.filter(i => i.status === 'missed').length;
    return `<section class="pa-col${when === 0 ? ' is-today' : when > 0 ? ' is-future' : ''}${missedN ? ' has-missed' : ''}" aria-label="${esc(dayLong(d))}${when === 0 ? ' (오늘)' : when > 0 ? ' (아직 안 온 날)' : ''}${missedN ? `, 미실시 ${missedN}개` : ''}">
      <header class="pa-colhead"><strong>${esc(dayShort(d))}</strong><span class="tnum">${d.month}.${d.date}</span>${when === 0 ? '<em>오늘</em>' : ''}${missedN ? `<b class="pa-miss-n" title="미실시 ${missedN}개">✕${missedN}</b>` : ''}</header>
      <ol class="pa-cells">${list.map(cell).join('')}</ol></section>`;
  }).join('');

  const note = st.hasPlanStates
    ? `계획 ${st.planned}개 중 <b>${st.done}개</b> 수행${st.unconfirmed.length ? ` · 확인 필요 ${st.unconfirmed.length}개` : ''}. 수행 여부가 미확인인 계획은 미실시로 표시합니다. 선택하지 않은 후보는 계획 수에서 뺍니다.`
    : '이 기록에는 예정·미실시 같은 계획 상태가 적혀 있지 않아, 실측값이 있는 운동만 완료로 표시했습니다.';
  return section('plan-actual', 'pa-section', `${head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual', st.hasPlanStates ? `<span class="chip">${st.done}/${st.planned} 수행</span>` : '')}
    ${gauge || strip ? `<div class="pa-hero${gauge ? '' : ' no-gauge'}">${gauge}<div class="pa-hero-main">${strip}${bar ? `<div class="pa-bar">${bar}</div>` : ''}</div></div>` : ''}
    <div class="pa-summary">${!(gauge || strip) && bar ? `<div class="pa-bar">${bar}</div>` : ''}${sportNums}</div>
    <div class="pa-board" style="--n:${days.length}">${cols}</div>
    <p class="summary">${note}</p>`);
}

/* ③ 훈련 분석: 날짜별 종목 누적 막대(SVG) + 종목 카드 + 강도 */
// 같은 날의 여러 구간을 합치지 않고 시간순으로 보여 준다. 예정·미실시와 이동은 제외한다.
function mountTrainingChart(stack, model, st) {
  const rows = model.days.map((day, i) => {
    const sessions = dayDone(day).sort((a, b) => (a.start ?? Infinity) - (b.start ?? Infinity));
    const untimed = sessions.find(w => w.minutes == null)?.sport;
    const items = sessions.map(w => {
      let name = SUB_NAME[w.sub] || LABEL[w.sport];
      if (w.sport === 'bike' && /zwift|즈위프트/i.test(w.text)) name = 'Zwift 라이딩';
      if (w.sport === 'swim') {
        if (/소그룹/.test(w.text)) name = '소그룹 수영';
        else if (/강습/.test(w.text)) name = '수영 강습';
        else if (/자유수영/.test(w.text)) name = '자유수영';
      }
      const when = w.start == null || /정규 반|실제 시작.*기록 없음/.test(w.text) ? '' : hhmm(w.start);
      const distance = w.km == null ? '' : w.sport === 'swim' ? fmtKm(w.km, w.sport) : `${round(w.km, 2)}km`;
      const duration = w.minutes == null ? '완료 · 시간 미기록' : dur(Math.round(w.minutes));
      return { sport: w.sport, name: [when, name].filter(Boolean).join(' '), value: [distance, duration].filter(Boolean).join(' · ') };
    });
    const minutes = SPORTS.reduce((sum, s) => sum + st.perDay[i][s], 0);
    const total = minutes ? `${untimed ? '기록된 시간 ' : ''}${dur(Math.round(minutes))}` : items.length ? `완료 ${items.length}건` : '완료 운동 없음';
    const title = dayLong(day);
    const detail = [title, total, ...items.map(t => t.name + ' ' + t.value)].join(', ');
    return { ...st.perDay[i], untimed, title, total, detail, items };
  });
  Cmp().stackedBars(stack, rows, { label: '날짜별 종목 운동 시간', width: 380, height: 190 });
  const tip = document.createElement('div');
  tip.className = 'tr-tip tnum';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  stack.append(tip);
  let active;
  function hide() {
    active?.classList.remove('is-active');
    active = null;
    tip.hidden = true;
  }
  function show(target) {
    if (target === active) return;
    hide();
    active = target;
    active.classList.add('is-active');
    const row = rows[target.dataset.index];
    tip.innerHTML = `<strong>${esc(row.title)}<span>${esc(row.total)}</span></strong>` +
      row.items.map(t => `<div><i style="background:var(--${t.sport})"></i>${esc(t.name)}<span>${esc(t.value)}</span></div>`).join('');
    tip.hidden = false;
    const box = stack.getBoundingClientRect(), hit = target.getBoundingClientRect();
    const x = hit.left - box.left + hit.width / 2;
    // 좌우 끝 요일에서도 툴팁이 카드 밖으로 잘리지 않도록 위치를 제한한다.
    const left = x < box.width / 2 ? x + 12 : x - tip.offsetWidth - 12;
    tip.style.left = Math.max(0, Math.min(left, box.width - tip.offsetWidth)) + 'px';
  }
  stack.querySelectorAll('.tr-hit').forEach(target => {
    target.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') show(target); });
    target.addEventListener('focus', () => show(target));
    target.addEventListener('click', () => { target.focus({ preventScroll: true }); show(target); });
    target.addEventListener('blur', () => { if (active === target) hide(); });
    target.addEventListener('keydown', e => {
      if (e.key === 'Escape') hide();
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(target); }
    });
  });
  stack.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') hide(); });
}

function training(model, st) {
  if (!st.sessions) return section('workout-charts', '', head('TRAINING', '훈련 분석', 'workout-charts') + emptyState('완료한 운동이 들어오면 날짜별 누적 막대와 종목 카드가 그려집니다.'));
  const cards = SPORTS.filter(s => st.bySport[s].count).map(s => {
    const b = st.bySport[s];
    let pace = '–';
    // 페이스는 실제 움직인 시간 기준(강습처럼 기기 경과만 있으면 빼고, 일부만 있으면 몇 회 기준인지 붙임)
    const mmss = sec => `${Math.floor(sec / 60)}'${String(Math.round(sec % 60)).padStart(2, '0')}"`;
    const part = b.paceCount && b.paceCount < b.kmCount ? ` <small>(${b.paceCount}/${b.kmCount}회 기준)</small>` : '';
    if (b.paceCount && b.paceMin) {
      if (s === 'run') pace = `${mmss(b.paceMin * 60 / b.paceKm)}/km${part}`;
      if (s === 'swim') pace = `${mmss(b.paceMin * 60 / (b.paceKm * 10))}/100m${part}`;
      if (s === 'bike') pace = `${(b.paceKm / (b.paceMin / 60)).toFixed(1)}km/h${part}`;
    }
    return `<article class="tr-sport sp-row cmp-sp-${s}">
      <div class="tr-body"><div class="tr-top">${badge(s, null, 'lg')}${spButton(s, 'tr-sport-scene', 'tr-name')}</div>
      <dl><div><dt>횟수</dt><dd class="tnum">${b.count}회</dd></div><div><dt>시간</dt><dd class="tnum">${b.timed ? dur(b.minutes) : '미기록'}${b.timed && b.timed < b.count ? ` <small>(${b.timed}회 기준)</small>` : ''}</dd></div>
      <div><dt>거리</dt><dd class="tnum">${b.kmCount ? fmtKm(b.km, s) : '–'}</dd></div><div><dt>${s === 'bike' ? '평균 속도' : '평균 페이스'}</dt><dd class="tnum">${s === 'other' ? '–' : pace}</dd></div></dl>
      ${s === 'other' ? spSubButtons(model, 'tr-sport-scene') : ''}</div></article>`;
  }).join('');
  const top = SPORTS.filter(s => st.bySport[s].minutes).sort((a, b) => st.bySport[b].minutes - st.bySport[a].minutes)[0];
  const legend = SPORTS.map(s => `<span><i style="background:var(--${s})"></i>${LABEL[s]}</span>`).join('');
  return section('workout-charts', '', `${head('TRAINING', '훈련 분석', 'workout-charts', `<div class="legend">${legend}</div>`)}
    <div class="tr-grid">
      <div class="tr-chart"><div class="tr-stack" data-stack="1"></div>
        <p class="tr-help">요일에 마우스를 올리거나 탭하면 운동 내역을 볼 수 있어요.${st.sessions > SPORTS.reduce((n, s) => n + st.bySport[s].timed, 0) ? ' <b>✓ 완료 · 시간 미기록</b>' : ''}</p>
        <p class="summary">${top ? `가장 오래 한 종목은 <b>${LABEL[top]}</b>(${dur(st.bySport[top].minutes)})이에요.` : '완료한 운동의 시간이 기록되지 않았어요.'} 확인 범위는 기록된 ${model.days.length}일이며, 이동 시간은 포함하지 않습니다.</p></div>
      <div class="tr-sports">${cards}</div>
    </div>
    ${cards ? spPanel('tr-sport-scene') : ''}
    <div class="tr-zone"><span class="eyebrow">INTENSITY</span><p>강도 분포(Z1~Z5)는 존별 시간이 기록되면 표시합니다. <span class="rp-wait">기록 대기</span></p></div>`);
}

/* 기타 종목의 하위 운동: 각각 따로 장면을 연다(수영 지상훈련 = 드라이랜드, 기구 필라테스 = 리포머) */
const SUB_NAME = { 지상훈련: '수영 지상훈련', 필라테스: '기구 필라테스', 계단: '천국의 계단', 요가: '요가', 근력: '근력', 스트레칭: '스트레칭' };
const SUB_SCENE = new Set(['지상훈련', '필라테스', '계단']);
function spSubButtons(model, panelId) {
  const n = {};
  model.days.forEach(d => d.items.forEach(i => { if (i.kind === 'workout' && i.sport === 'other' && i.sub && DONE.has(i.status)) n[i.sub] = (n[i.sub] || 0) + 1; }));
  const subs = Object.keys(n).filter(k => SUB_SCENE.has(k));
  if (!subs.length) return '';
  return `<div class="sp-subs" role="group" aria-label="기타 운동별 장면">${subs.map(k => `<button type="button" class="sp-sub" data-sp-open="other" data-sp-sub="${k}" aria-expanded="false" aria-controls="${panelId}" title="누르면 ${SUB_NAME[k]} 장면을 펼칩니다">${SUB_NAME[k]} <b class="tnum">${n[k]}회</b><span class="sp-tri" aria-hidden="true"></span></button>`).join('')}</div>`;
}

/* 종목을 누르면 펼치는 장면: 버튼(aria-expanded)과 펼침 칸. 한 화면에서 한 번에 하나만 연다 */
function spButton(sport, panelId, cls) {
  return `<button type="button" class="sp-open ${cls}" data-sp-open="${sport}" aria-expanded="false" aria-controls="${panelId}" title="누르면 ${LABEL[sport]} 장면을 펼칩니다">${LABEL[sport]}<span class="sp-tri" aria-hidden="true"></span></button>`;
}
function spPanel(id) {
  return `<div class="sp-panel" id="${id}" hidden><div class="scene-card sp-scene"><div class="scene" aria-hidden="true"></div></div><p class="sp-cap"></p></div>`;
}
// 장면에 넣을 그 주 그 종목의 합계: 완료로 센 세션에 적힌 값만(없으면 회수)
function sportSceneData(sport, model, st, latest, forceSub = null) {
  if (forceSub) return subSceneData(forceSub, model, latest);
  const b = st.bySport[sport];
  const done = model.days.flatMap(d => d.items.filter(i => i.kind === 'workout' && i.sport === sport && DONE.has(i.status)).map(i => ({ ...i, day: dayShort(d) })));
  const note = [
    `${b.count}회`,
    b.timed ? `${dur(b.minutes)}${b.timed < b.count ? ` (시간 적힌 ${b.timed}회)` : ''}` : '시간 미확인',
    b.kmCount ? `${fmtKm(b.km, sport)}${b.kmCount < b.count ? ` (거리 적힌 ${b.kmCount}회)` : ''}` : null,
  ].filter(Boolean).join(' · ');
  let value = b.count, unit = '회', dec = 0;
  if (b.kmCount) { if (sport === 'swim') { value = Math.round(b.km * 1000); unit = 'm'; } else { value = b.km; unit = 'km'; dec = 1; } }
  else if (b.timed) { value = Math.round(b.minutes); unit = '분'; }
  const subW = {};
  done.filter(i => i.sub).forEach(i => { subW[i.sub] = (subW[i.sub] || 0) + 1 + (i.minutes || 0); });
  const sub = Object.keys(subW).sort((x, y) => subW[y] - subW[x])[0] || null;
  const sc = sceneFor(sport, model, b) || {};
  return {
    sport, sub, value, unit, dec, note,
    label: `${latest ? '이번 주' : '이 주'} ${LABEL[sport]}`,
    minutes: sub ? done.filter(i => i.sub === sub).reduce((t, i) => t + (i.minutes || 0), 0) : b.minutes,
    poolM: sc.poolM, totalM: sc.totalM, km: b.kmCount ? b.km : null, paceSec: sc.paceSec,
    sessions: done.filter(i => !sub || i.sub === sub).slice(0, 6).map(i => ({ day: i.day, deviceMin: i.minutes != null ? Math.round(i.minutes) : null })),
  };
}
// 하위 운동 하나(예: 지상훈련)만: 완료로 적힌 것의 횟수·시간
function subSceneData(sub, model, latest) {
  const done = model.days.flatMap(d => d.items.filter(i => i.kind === 'workout' && i.sport === 'other' && i.sub === sub && DONE.has(i.status)).map(i => ({ ...i, day: dayShort(d) })));
  const timed = done.filter(i => i.minutes != null), minutes = timed.reduce((t, i) => t + i.minutes, 0);
  const note = [`${done.length}회`, timed.length ? `${dur(minutes)}${timed.length < done.length ? ` (시간 적힌 ${timed.length}회)` : ''}` : '시간 미확인'].join(' · ');
  return {
    sport: 'other', sub, forced: true, note, minutes,
    label: `${latest ? '이번 주' : '이 주'} ${SUB_NAME[sub] || sub}`,
    sessions: done.slice(0, 6).map(i => ({ day: i.day, deviceMin: i.minutes != null ? Math.round(i.minutes) : null })),
  };
}
function sceneNote(d) {
  if (d.sport === 'swim' && d.poolM) return `레인 길이(${d.poolM}m)와 거리는 기록에 적힌 값, 움직임은 장식입니다.`;
  if (d.sport === 'run' && d.km) return `바퀴 수는 적힌 거리 ÷ 400m${d.paceSec ? ', 달리는 빠르기는 평균 페이스' : ''}. 트랙은 장식입니다.`;
  if (d.forced) return `${SUB_NAME[d.sub] || d.sub} 동작(${d.sub === '지상훈련' ? '튜빙 풀·스트림라인 점프·엎드려 발차기' : d.sub === '필라테스' ? '풋워크·브릿지·스트랩 암 풀' : '계단 오르기'})은 장식이고, 숫자는 완료로 적힌 시간 합계(없으면 횟수)입니다.`;
  if (d.sport === 'other' && d.sub) return `장면: ${SUB_NAME[d.sub] || d.sub}(이 주 기타 중 가장 많이 한 것). 숫자는 적힌 시간 합계, 없으면 횟수입니다.`;
  return '숫자는 이 주에 적힌 합계, 배경과 움직임은 장식입니다.';
}
function bindSportScenes(root, model, st, latest) {
  const SS = window.SportScenes;
  if (!SS?.renderWeekSportScene) return;
  const close = btn => {
    const panel = root.querySelector(`#${btn.getAttribute('aria-controls')}`);
    btn.setAttribute('aria-expanded', 'false');
    btn.closest('.sp-row')?.classList.remove('is-open');
    if (!panel) return;
    stopScenes(panel);
    panel.hidden = true;
    panel.querySelector('.scene').innerHTML = '';
  };
  root.querySelectorAll('[data-sp-open]').forEach(btn => btn.addEventListener('click', () => {
    const was = btn.getAttribute('aria-expanded') === 'true';
    root.querySelectorAll('[data-sp-open][aria-expanded="true"]').forEach(close);
    if (was) return;
    const panel = root.querySelector(`#${btn.getAttribute('aria-controls')}`);
    if (!panel) return;
    const d = sportSceneData(btn.dataset.spOpen, model, st, latest, btn.dataset.spSub || null);
    btn.setAttribute('aria-expanded', 'true');
    btn.closest('.sp-row')?.classList.add('is-open');
    panel.hidden = false;
    panel.dataset.sport = d.sport;
    panel.className = `sp-panel cmp-sp-${d.sport}`;
    panel.querySelector('.sp-scene').setAttribute('aria-label', `${d.label} 장면: ${d.note}`);
    panel.querySelector('.sp-cap').innerHTML = `<b>${esc(d.label)}</b> ${esc(d.note)}<small>${esc(sceneNote(d))}</small>`;
    mountScene(panel.querySelector('.sp-scene'), el => SS.renderWeekSportScene(el, d));
    const r = panel.getBoundingClientRect();
    if (r.bottom > innerHeight) panel.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
  }));
}

// 종목 장면은 장면에 필요한 실제 값이 모두 적혀 있을 때만(추정해 채우지 않음)
function sceneFor(sport, model, b) {
  if (sport === 'swim') {
    const pools = model.days.flatMap(d => d.items).filter(i => i.kind === 'workout' && i.sport === 'swim' && i.pool).map(i => +i.pool);
    if (!b.kmCount || !pools.length || new Set(pools).size > 1) return null;
    return { poolM: pools[0], totalM: Math.round(b.km * 1000) };
  }
  if (sport === 'run') {
    if (!b.kmCount || b.paceCount !== b.kmCount || !b.paceMin) return null;
    return { totalKm: b.km, paceSec: b.paceMin * 60 / b.paceKm };
  }
  return null;
}

// 목록에서는 시각을 왼쪽 칸에 따로 보여 주므로 문장 앞의 시각·시간대는 뺀다
function stripClock(text) {
  return text.replace(RE_RANGE, '').replace(/^\s*([01]?\d|2[0-3]):[0-5]\d(?!:)\s*/, '').replace(/^\s*·\s*/, '').trim() || text;
}

/* ④ 일간 타임라인: 평일(월–금)과 주말(토·일)을 따로 묶는다. 묶음마다 시각 축을 따로 잡고(주말은 활동 시간대가 달라서),
 * 주말 묶음 위에는 날마다 완료 운동·기록상 첫/마지막 시각을 카드로 보여 준다(적힌 값만 계산). */
const isWeekend = d => d.weekday === '토' || d.weekday === '일';
const SUN_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const WEEK_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const fmtMin = v => { const m = Math.round(v); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const dayDone = day => day.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport) && DONE.has(i.status));
// 기록상 첫·마지막 시각(자정 넘긴 새벽 기록은 그날 밤으로 본다)
function daySpan(day) {
  const t = day.items.filter(i => i.start != null);
  if (!t.length) return null;
  const late = m => (m < 4 * 60 ? m + 24 * 60 : m);
  return { first: Math.min(...t.map(i => i.start)), last: Math.max(...t.map(i => late(i.end != null && i.end > i.start ? i.end : i.start))) };
}
function tlGroupStats(days) {
  const ws = days.flatMap(dayDone);
  return { n: ws.length, min: ws.reduce((t, w) => t + (w.minutes || 0), 0), moves: days.reduce((t, d) => t + d.items.filter(i => i.kind === 'move').length, 0) };
}
function weekendCards(days) {
  return `<ul class="tl-we-cards">${days.map((d, k) => {
    const ws = dayDone(d), min = ws.reduce((t, w) => t + (w.minutes || 0), 0);
    const span = daySpan(d);
    const sports = [...new Set(ws.map(w => `${w.sport}|${w.sub || ''}`))].map(x => { const [sp, sub] = x.split('|'); return badge(sp, sub || null, 'sm'); }).join('');
    const pend = d.items.filter(i => i.kind === 'workout' && ['planned', 'unconfirmed', 'unrecorded'].includes(i.status)).length;
    const rest = !ws.length && d.items.some(i => i.status === 'rest');
    return `<li class="tl-we-card" style="--k:${k}"><p class="tl-we-day"><b>${esc(d.weekday || '')}</b><span>${d.month}.${d.date}</span></p>
      <p class="tl-we-sports">${sports || `<span class="tl-we-rest">${rest ? '쉬는 날' : '완료 운동 없음'}</span>`}</p>
      <p class="tl-we-min">${ws.length ? `<b class="tnum">${fmtMin(min)}</b><small>운동 ${ws.length}건</small>` : pend ? `<small>예정·미확인 ${pend}건</small>` : rest ? '<b class="tl-we-zz" aria-hidden="true">z<sup>z</sup></b><small>휴식</small>' : '<small>–</small>'}</p>
      ${span ? `<p class="tl-we-span tnum" title="기록에 적힌 첫 시각과 마지막 시각"><span>${hhmm(span.first)}</span><i aria-hidden="true"></i><span>${hhmm(span.last)}</span></p>` : '<p class="tl-we-span is-none">시각 기록 없음</p>'}</li>`;
  }).join('')}</ul>`;
}
function tlRows(days) {
  const timed = days.flatMap(d => d.items.filter(i => i.start != null));
  let from = 5 * 60, to = 24 * 60;
  timed.forEach(i => { from = Math.min(from, Math.floor(i.start / 60) * 60); if (i.end != null && i.end > i.start) to = Math.max(to, Math.ceil(i.end / 60) * 60); });
  const span = to - from;
  const pct = m => ((m - from) / span * 100).toFixed(2);
  const ticks = [];
  for (let t = from; t <= to; t += 180) ticks.push(`<span style="left:${pct(t)}%">${hhmm(t)}</span>`);
  const kindLabel = { workout: '운동', meal: '식사', sleep: '수면', move: '이동', event: '도착·출발', weight: '체중', note: '메모' };
  const rows = days.map(day => {
    const items = day.items.filter(i => i.kind !== 'note' || i.start != null);
    const marks = items.filter(i => i.start != null).map(i => {
      const cls = i.kind === 'workout' ? `cmp-sp-${i.sport}` : `tl-${i.kind}`;
      const planned = i.kind === 'workout' && ['planned', 'cand-skip', 'unconfirmed', 'unrecorded', 'missed'].includes(i.status);
      const tip = `${hhmm(i.start)}${i.end != null ? `–${hhmm(i.end)}` : ''} ${i.text}`;
      if (i.end != null && i.end > i.start) {
        return `<span class="tl-bar ${cls}${planned ? ' is-plan' : ''}${i.kind === 'move' ? ' is-move' : ''}" style="left:${pct(i.start)}%;width:${(Number(pct(i.end)) - Number(pct(i.start))).toFixed(2)}%" title="${esc(tip)}"></span>`;
      }
      return `<span class="tl-dot ${cls}${planned ? ' is-plan' : ''}" style="left:${pct(i.start)}%" title="${esc(tip)}"></span>`;
    }).join('');
    const ordered = items.filter(i => i.start != null).sort((a, b) => a.start - b.start);
    const untimed = day.items.filter(i => i.start == null && i.kind !== 'meal');
    const C = Cmp();
    const li = i => {
      const ico = i.kind === 'workout' ? badge(i.sport, i.sub, 'sm') : `<span class="tl-k tl-${i.kind}" aria-hidden="true"></span>`;
      return `<li class="tl-item k-${i.kind}">${ico}<span class="tl-time tnum">${i.start != null ? `${hhmm(i.start)}${i.end != null ? `–${hhmm(i.end)}` : ''}` : '시각 없음'}</span><span class="tl-text">${esc(stripClock(i.text))}</span>${i.kind !== 'workout' ? `<span class="tl-kind">${kindLabel[i.kind] || ''}</span>` : i.status && i.status !== 'done' && C ? `<span class="tl-kind">${C.STATUS[C.normalizeStatus(i.status)].label}</span>` : ''}</li>`;
    };
    const mealCount = day.items.filter(i => i.kind === 'meal').length;
    return `<article class="tl-day"><header class="tl-head"><strong>${esc(dayLong(day))}</strong>${day.label !== dayLong(day) ? `<span>${esc(day.label.replace(RE_DAY, '').replace(/^\s*[(（][^)）]*[)）]\s*/, '').trim())}</span>` : ''}</header>
      <div class="tl-track" role="img" aria-label="${esc(dayLong(day))} 시각 기록 ${ordered.length}건${ordered.length ? `: ${ordered.map(i => `${hhmm(i.start)} ${i.text}`).join(', ')}` : ''}">${marks || '<span class="tl-none">시각이 적힌 기록 없음</span>'}</div>
      <ol class="tl-list">${ordered.map(li).join('')}</ol>
      ${untimed.length ? `<div class="tl-untimed"><p class="tl-sub">시각 없는 기록</p><ul class="tl-list">${untimed.map(li).join('')}</ul></div>` : ''}
      ${mealCount ? `<p class="tl-meal-link">식사 ${mealCount}건은 <a href="#meal-records">식단</a>에서 볼 수 있어요.</p>` : ''}
      ${day.notes.length ? `<p class="tl-notes">${day.notes.map(esc).join('<br>')}</p>` : ''}</article>`;
  }).join('');
  return `<div class="tl-axis" aria-hidden="true">${ticks.join('')}</div>${rows}`;
}
function timeline(model) {
  if (!model.days.length) return section('daily-records', '', head('DAILY', '일간 타임라인', 'daily-records') + emptyState('날짜(예: 12월 6일)로 시작하는 기록이 들어오면 하루 흐름을 시각 순서로 보여 줍니다.'));
  const wk = model.days.filter(d => !isWeekend(d)), we = model.days.filter(isWeekend);
  const statLine = st => `<span class="tl-grp-stat">${st.n ? `운동 <b class="tnum">${st.n}</b>건 · <b class="tnum">${fmtMin(st.min)}</b>` : '완료 운동 없음'}${st.moves ? ` · 이동 <b class="tnum">${st.moves}</b>건` : ''}</span>`;
  const group = (key, label, range, days, extra = '') => `<div class="tl-group tl-group--${key}" id="tl-${key}">
    <header class="tl-grp-head"><span class="tl-grp-tag">${key === 'weekend' ? SUN_ICO : WEEK_ICO}${label}<small>${range}</small></span>${statLine(tlGroupStats(days))}</header>
    ${extra}${tlRows(days)}</div>`;
  const parts = [];
  if (wk.length) parts.push(group('weekday', '평일', `월–금 · ${wk.length}일`, wk));
  if (we.length) parts.push(group('weekend', '주말', `토·일 · ${we.length}일`, we, weekendCards(we)));
  else parts.push(`<div class="tl-group tl-group--weekend is-waiting" id="tl-weekend"><header class="tl-grp-head"><span class="tl-grp-tag">${SUN_ICO}주말<small>토·일</small></span></header><p class="tl-we-wait">토·일 기록이 들어오면 주말 타임라인을 여기에 따로 모아 보여 줘요.</p></div>`);
  const jump = `<nav class="tl-jump" aria-label="평일·주말로 이동">${wk.length ? `<a href="#tl-weekday">${WEEK_ICO}평일 ${wk.length}일</a>` : ''}<a href="#tl-weekend" class="is-we">${SUN_ICO}주말 ${we.length ? `${we.length}일` : '대기'}</a></nav>`;
  return section('daily-records', '', `${head('DAILY', '일간 타임라인', 'daily-records', '<div class="legend tl-legend"><span><i class="lg-bar"></i>실제</span><span><i class="lg-plan"></i>계획·미실시</span><span><i class="lg-move"></i>이동</span><span><i class="lg-dot"></i>시각 기록</span></div>')}
    ${jump}${parts.join('')}`);
}

/* ⑤ 식단: 요일 캐릭터(민트밥) 줄 → 하루 식탁 시계판(접시·간식·달 영역·운동 링) + 메뉴판 → 주간 패턴 히트맵·자주 먹은 것 TOP
 * - 반응 연출(접시 수·볼 빵빵·달)은 끼니·간식 횟수와 시각 같은 적힌 사실만 쓴다. 좋고 나쁨 판정 문구는 없다.
 * - 표정은 기록에 적힌 평가만 쓴다. 평가가 없으면 "평가 전"(회색·반투명 중립 얼굴), 끼니 자체가 없으면 "미기록"(점선 유령).
 * - 시각이 없으면 "시각 미확인". 보급 게이지는 시간당 g이 적혔거나, 탄수화물 g과 연결된 운동 시간이 모두 있을 때만(계산값 표시). */
const PRESET_NAME = '아침 기본';
const PRESET_ITEMS = '고구마 1개·달걀 2개·사과 1개'; // docs/DESIGN.md 식사 절
const MAIN_SLOTS = ['아침', '점심', '저녁'];
const RATE_SCORE = { great: 5, good: 4, okay: 3, meh: 2, bad: 1 };
const BY_SCORE = { 5: 'great', 4: 'good', 3: 'okay', 2: 'meh', 1: 'bad' };
const RATE_LABEL = { great: '아주 좋음', good: '좋음', okay: '보통', meh: '아쉬움', bad: '나쁨', pending: '평가 전', none: '미기록', skipped: '먹지 않음' };
const CTX_ICON = {
  동료: '<circle cx="5.5" cy="5" r="2.3"/><circle cx="10.5" cy="5" r="2.3"/><path d="M1.5 13c0-2.5 1.8-4 4-4s4 1.5 4 4M8 9.3c.7-.2 1.5-.3 2.5-.3 2.2 0 4 1.5 4 4"/>',
  집: '<path d="M2 7.5L8 2.5l6 5M3.8 6.2V13.5h8.4V6.2M6.6 13.5v-3.6h2.8v3.6"/>',
  외식: '<path d="M4.5 1.8v12.4M2.6 1.8v3.6a1.9 1.9 0 0 0 3.8 0V1.8M11.5 14.2V1.8c-1.8.8-2.6 2.8-2.6 5.4h2.6"/>',
  회사: '<path d="M3 14.2V2.2h7v12M10 6.2h3v8M1.8 14.2h12.4M5.2 4.8h2.6M5.2 7.6h2.6M5.2 10.4h2.6"/>',
};
const SWEET_POTATO = '<svg class="ml-sp" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10.5C1.6 8.4 3.4 4.6 7 3.4s6.4.2 6.6 2.4c.2 2.6-2.6 5.6-6.2 6.6-1.9.5-3.4.1-4.4-1.9Z" fill="#B0577E"/><path d="M13.2 4.6l1.6-1.6" stroke="#5C8A3C" stroke-width="1.6" stroke-linecap="round"/></svg>';
const CAMERA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="13.2" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

const ctxTag = c => (c ? `<span class="ml-ctx" title="식사 맥락: ${esc(c)}"><svg viewBox="0 0 16 16" aria-hidden="true">${CTX_ICON[c] || ''}</svg>${esc(c)}</span>` : '');
const presetTag = (big) => `<span class="ml-preset${big ? ' ml-preset--lg' : ''}" title="${PRESET_NAME}: ${PRESET_ITEMS}">${SWEET_POTATO}${PRESET_NAME}</span>`;
const mealState = m => (m.missing ? 'none' : m.skipped ? 'skipped' : m.rating || 'pending');

// 사진 링크 → 썸네일. 이미지 주소는 그대로, Google Drive 공유 링크는 썸네일 주소로. 그 밖의 링크는 카메라 아이콘만.
function photoThumb(url) {
  if (/^https:\/\/[^\s]+\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(url)) return url;
  const m = /drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/.exec(url);
  return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w160` : null;
}
function photoFrame(m) {
  if (!m.photo || !/^https?:\/\//.test(m.photo)) return '';
  const thumb = photoThumb(m.photo);
  return `<a class="ml-photo${thumb ? ' has-thumb' : ''}" href="${esc(m.photo)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(m.slot)} 사진 열기(새 창)">${CAMERA}${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</a>`;
}

function buddyHTML(m, state, opts = {}) {
  const MB = window.MealBuddy;
  if (!MB) return '';
  const face = state === 'pending' ? 'okay' : state === 'skipped' ? 'none' : state; // 평가 전은 중립 얼굴을 회색·반투명으로 그린다
  return MB.mealBuddySVG(face, {
    size: opts.mini ? 'mini' : undefined,
    topping: m?.preset && !opts.mini ? 'breakfast' : undefined,
    props: m?.supply && !opts.mini && state !== 'none' ? m.props : undefined,
    label: opts.label || `민트밥 ${RATE_LABEL[state]}${m ? ` · ${m.slot}` : ''}`,
  });
}

// 보급 ↔ 운동 연결: 보급 시각이 운동 시간(앞뒤 30분) 안이면 그 운동, 아니면 그날 완료 운동이 하나뿐일 때만
function linkWorkout(m, day) {
  const ws = day.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport) && DONE.has(i.status));
  if (m.time != null) {
    const hit = ws.find(w => w.start != null && m.time >= w.start - 30 && m.time <= (w.end ?? w.start + (w.minutes || 0)) + 30);
    if (hit) return hit;
  }
  return ws.length === 1 ? ws[0] : null;
}
function fuelRate(m, w) {
  if (m.carbsPerHour != null) return { v: m.carbsPerHour, calc: false };
  if (m.carbsG != null && w?.minutes) return { v: Math.round(m.carbsG / (w.minutes / 60)), calc: true };
  return null;
}
function fuelBlock(m, day) {
  const w = linkWorkout(m, day);
  const rate = fuelRate(m, w);
  const wHTML = w
    ? `<span class="ml-link">${badge(w.sport, w.sub, 'sm')}<span>${esc(chipTitle(w.text))}${w.minutes ? ` · ${dur(Math.round(w.minutes))}` : ''}</span></span>`
    : '<span class="ml-link is-unknown">연결 운동 미확인</span>';
  const gauge = rate ? `<div class="ml-gauge"><div class="ml-bar" role="img" aria-label="시간당 탄수화물 ${rate.v}g${rate.calc ? '(계산값)' : ''}"><i style="--p:${Math.min(rate.v / 120, 1).toFixed(3)}"></i></div><b class="tnum">${rate.v}g/h</b>${rate.calc ? '<small>계산값</small>' : ''}</div>` : '';
  const facts = [m.carbsG != null ? `탄수화물 ${m.carbsG}g` : (m.carbsPerHour == null ? '탄수화물 미확인' : ''), m.gut ? `속 상태 “${esc(m.gut)}”` : ''].filter(Boolean).join(' · ');
  return `<div class="ml-fuel">${wHTML}${gauge}${facts ? `<p class="ml-meta">${facts}</p>` : ''}</div>`;
}


function dayMeals(day) {
  const list = day.items.filter(i => i.kind === 'meal').flatMap(i => i.meals);
  const order = s => MEAL_SLOTS.indexOf(s);
  return list.slice().sort((a, b) => order(a.slot) - order(b.slot) || (a.time ?? 1e4) - (b.time ?? 1e4));
}
function dayRep(ms) {
  const real = ms.filter(m => !m.missing);
  const rated = real.filter(m => m.rating);
  if (!real.length) return { state: 'none', n: 0, avg: null };
  if (!rated.length) return { state: 'pending', n: 0, avg: null };
  const avg = rated.reduce((t, m) => t + RATE_SCORE[m.rating], 0) / rated.length;
  return { state: BY_SCORE[Math.round(avg)], n: rated.length, avg };
}

/* 음식 스티커: 자주 나오는 음식은 간단한 SVG 스티커(24×24), 나머지는 첫 글자 배지.
 * 이름에서 낱말만 맞춰 고른다(양·열량·영양은 판단하지 않음). 앞에 있을수록 우선. */
const FOOD_STICKERS = [
  ['gel', /(?<![가-힣])젤/, '#F2A93B', '<path d="M8 3h8l-1 3v13a3 3 0 0 1-6 0V6z" fill="#F2A93B"/><path d="M9 9h6" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>'],
  ['drink', /이온\s*음료|스포츠\s*음료|(?<![가-힣])물(?![가-힣])/, '#5BB6E8', '<path d="M10 2h4v3l2 2v13a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2V7l2-2z" fill="#9AD3F2"/><path d="M8 12h8" stroke="#fff" stroke-width="2"/>'],
  ['cola', /콜라|사이다|탄산/, '#3A3A3A', '<rect x="7" y="3" width="10" height="18" rx="2.5" fill="#2F2F2F"/><path d="M7 11c3-2 7 2 10 0" stroke="#E5484D" stroke-width="2.4" fill="none"/><path d="M9 3.6h6" stroke="#bbb" stroke-width="1.2"/>'],
  ['icecream', /아이스크림|빙수|하겐|싸만코|(?<![가-힣])아이스(?![가-힣])/, '#F28FB0', '<path d="M8 11l4 11 4-11z" fill="#E7B56B"/><circle cx="12" cy="8.5" r="5" fill="#F7A8C4"/><circle cx="10" cy="7" r="1" fill="#fff"/>'],
  ['cookie', /몽쉘|빈츠|초코\s*파이|과자|쿠키|비스킷|초콜릿|초코/, '#9A6A3F', '<circle cx="12" cy="12" r="8.5" fill="#B5814E"/><circle cx="9" cy="9.5" r="1.4" fill="#5A3A22"/><circle cx="14.5" cy="11" r="1.4" fill="#5A3A22"/><circle cx="11" cy="15" r="1.4" fill="#5A3A22"/>'],
  ['ramen', /라면|컵라면/, '#E77E3A', '<path d="M3.5 11h17a8.5 8.5 0 0 1-17 0z" fill="#F08A3E"/><path d="M6 11c1-3 2 0 3-3s2 0 3-3 2 0 3-3 2 0 3 1" stroke="#F6D36B" stroke-width="1.6" fill="none" stroke-linecap="round"/>'],
  ['gimbap', /김밥/, '#2F3B32', '<circle cx="12" cy="12" r="8.5" fill="#26302A"/><circle cx="12" cy="12" r="6" fill="#fff"/><circle cx="12" cy="10" r="1.6" fill="#F2C94C"/><circle cx="10" cy="13.4" r="1.4" fill="#E36C5A"/><circle cx="14" cy="13.4" r="1.4" fill="#6BBF59"/>'],
  ['noodle', /국수|쌀국수|파스타|우동|냉면|짜장|짬뽕|스파게티/, '#E0A23E', '<path d="M3.5 12h17a8.5 7 0 0 1-17 0z" fill="#E9E1D2"/><path d="M6 12c2-3 3 1 5-2s3 1 5-2 2 1 3 4" stroke="#E0A23E" stroke-width="1.6" fill="none" stroke-linecap="round"/><path d="M15 3l-4 8M18 4l-5 7" stroke="#8B6A4A" stroke-width="1.2"/>'],
  ['soup', /국밥|찌개|된장국|순두부|(?<![가-힣])국(?![가-힣])|(?<![가-힣])탕(?![가-힣])|해장국|설렁탕|곰탕/, '#D2603A', '<path d="M3.5 12h17a8.5 8 0 0 1-17 0z" fill="#E36C4A"/><path d="M5 12h14" stroke="#F7C59F" stroke-width="2"/><path d="M9 3c-1 2 1 3 0 5M13 3c-1 2 1 3 0 5" stroke="#B9C4C0" stroke-width="1.3" fill="none" stroke-linecap="round"/>'],
  ['salad', /샐러드/, '#5BAE5B', '<path d="M3.5 12h17a8.5 8 0 0 1-17 0z" fill="#EAF6E4"/><circle cx="8" cy="11" r="3" fill="#6BBF59"/><circle cx="12.5" cy="10" r="3.3" fill="#4FA54A"/><circle cx="16.5" cy="11.2" r="2.6" fill="#8CD07A"/><circle cx="11" cy="12" r="1.3" fill="#E5484D"/>'],
  ['sweetpotato', /고구마/, '#B0577E', '<path d="M4.5 15.5C2.4 12.6 5 6.9 10.5 5.1s9.6.3 9.9 3.6c.3 3.9-3.9 8.4-9.3 9.9-2.9.7-5.1.1-6.6-3.1z" fill="#B0577E"/><path d="M19.8 6.9l2.4-2.4" stroke="#5C8A3C" stroke-width="2" stroke-linecap="round"/><path d="M8 12l2 1M12 9.5l2 1" stroke="#8E3F62" stroke-width="1.2" stroke-linecap="round"/>'],
  ['egg', /달걀|계란|(?<![가-힣])에그|삶은\s*알/, '#F2C94C', '<ellipse cx="12" cy="12.5" rx="8" ry="7.5" fill="#fff" stroke="#E4DCCB"/><circle cx="12" cy="12.5" r="3.6" fill="#F2C94C"/>'],
  ['apple', /사과/, '#E5484D', '<path d="M12 7c-2-2-7-1.5-7 4s3.5 9 5 9c1 0 1.3-.6 2-.6s1 .6 2 .6c1.5 0 5-3.5 5-9s-5-6-7-4z" fill="#E5484D"/><path d="M12 7c0-2 1-3.5 3-4" stroke="#5C8A3C" stroke-width="1.6" fill="none" stroke-linecap="round"/>'],
  ['banana', /바나나/, '#E9B93A', '<path d="M4 8c2 8 9 11 16 7-1 4-8 7-13 3S3 9 4 8z" fill="#F2CF4A"/><path d="M4 8l-.6-2" stroke="#7A5A2A" stroke-width="1.6" stroke-linecap="round"/>'],
  ['milk', /우유|라떼|두유/, '#7DA7D9', '<path d="M7 8l2-4h6l2 4v13H7z" fill="#fff" stroke="#C9D6E3"/><path d="M7 12h10v5H7z" fill="#8DB6E6"/>'],
  ['yogurt', /요거트|요구르트/, '#C59BE0', '<path d="M6 9h12l-1.6 11H7.6z" fill="#fff" stroke="#E0D2EC"/><path d="M5.5 7.5h13v2h-13z" fill="#C59BE0"/><circle cx="12" cy="14" r="2" fill="#E7C8F2"/>'],
  ['coffee', /커피|아메리카노|에스프레소/, '#8B5E3C', '<path d="M5 8h11v7a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z" fill="#8B5E3C"/><path d="M16 10h2a2 2 0 0 1 0 4h-2" stroke="#8B5E3C" stroke-width="1.8" fill="none"/><path d="M9 3c-1 1.5 1 2.5 0 4M12 3c-1 1.5 1 2.5 0 4" stroke="#B9C4C0" stroke-width="1.2" fill="none"/>'],
  ['bread', /(?<![가-힣])빵|토스트|샌드위치|브런치|베이글|크루아상/, '#D99A4E', '<path d="M5 10a5 4 0 0 1 5-5h4a5 4 0 0 1 5 5c0 1-1 1.5-1.5 1.5V19H6.5v-7.5C6 11.5 5 11 5 10z" fill="#E6B571"/><path d="M8 11.5h8V17H8z" fill="#F6E1B6"/>'],
  ['oatmeal', /오트밀|그래놀라|시리얼/, '#C9A46A', '<path d="M3.5 12h17a8.5 8 0 0 1-17 0z" fill="#F3E6CC"/><circle cx="8" cy="11" r="1" fill="#C9A46A"/><circle cx="12" cy="10.5" r="1" fill="#C9A46A"/><circle cx="15.5" cy="11.2" r="1" fill="#C9A46A"/><circle cx="10" cy="12" r="1.3" fill="#4A63C9"/>'],
  ['tofu', /두부/, '#C8B88A', '<path d="M5 9l7-4 7 4v8l-7 4-7-4z" fill="#FBF7EC" stroke="#DCCFAE"/><path d="M5 9l7 4 7-4M12 13v8" stroke="#DCCFAE" fill="none"/>'],
  ['fish', /연어|생선|고등어|참치|회(?![가-힣])/, '#F08A6A', '<path d="M3 12c3-5 10-6 14-2l4-3v10l-4-3c-4 4-11 3-14-2z" fill="#F4A07E"/><circle cx="8" cy="11" r="1.1" fill="#3A2A22"/>'],
  ['chicken', /닭|치킨/, '#D98B3A', '<path d="M14 4a6 6 0 0 1 2 10l-3 3-4-4 3-3A6 6 0 0 1 14 4z" fill="#D98B3A"/><path d="M9 13l-4 4" stroke="#EFE6D6" stroke-width="2.6" stroke-linecap="round"/><circle cx="4.5" cy="18" r="1.6" fill="#EFE6D6"/>'],
  ['rice', /(?<![가-힣])밥|덮밥|비빔밥|볶음밥|오므라이스|카레|도시락|정식|백반/, '#9DB8A8', '<path d="M3.5 12h17a8.5 8 0 0 1-17 0z" fill="#7FB3D5"/><path d="M5.5 12a6.5 5 0 0 1 13 0z" fill="#fff"/><circle cx="10" cy="9.5" r=".7" fill="#E6E2D6"/><circle cx="13.5" cy="10" r=".7" fill="#E6E2D6"/>'],
];
const LETTER_TONES = ['#E8F4EE', '#FDF1DE', '#FCE8E3', '#E6EEFB', '#EFEAFB', '#F4F1E6'];
function stickerOf(food) {
  const hit = FOOD_STICKERS.find(([, re]) => re.test(food));
  return hit ? { key: hit[0], inner: hit[3] } : null;
}
// 스티커(흰 테두리 원) 또는 첫 글자 배지
function stickerHTML(food, cls = '') {
  const s = stickerOf(food);
  if (s) return `<span class="ml-stk ${cls}" aria-hidden="true"><svg viewBox="0 0 24 24">${s.inner}</svg></span>`;
  const ch = [...food.replace(/[\s\d·().,]/g, '')][0] || '?';
  const tone = LETTER_TONES[[...food].reduce((t, c) => t + c.charCodeAt(0), 0) % LETTER_TONES.length];
  return `<span class="ml-stk is-letter ${cls}" style="--tone:${tone}" aria-hidden="true">${esc(ch)}</span>`;
}
const foodChips = foods => `<ul class="ml-chips">${foods.map((f, k) => `<li style="--r:${((k % 3) - 1) * 3}deg">${stickerHTML(f)}<span>${esc(f)}</span></li>`).join('')}</ul>`;
const foodsOfMeal = m => (m.foods?.length ? m.foods : m.preset ? PRESET_ITEMS.split('·').map(s => s.trim()) : []);

/* 하루 식탁 시계판: 0시가 위, 시계 방향. 끼니=접시, 간식=과자 접시, 21시 이후 간식·야식=달 영역, 보급=작은 병.
 * 바깥 링은 같은 날 완료 운동의 시작~끝(둘 다 적힌 경우만 호, 시작만 있으면 점). */
const DIAL = { S: 320, C: 160, FACE: 122, MAIN: 74, SNACK: 100, RING: 138 };
const NIGHT_FROM = 21 * 60, NIGHT_TO = 5 * 60;
const angOf = min => (min / 1440) * 360 - 90;
const polar = (r, deg) => [DIAL.C + r * Math.cos((deg * Math.PI) / 180), DIAL.C + r * Math.sin((deg * Math.PI) / 180)];
function arcPath(r, fromMin, toMin) {
  const a0 = angOf(fromMin), a1 = angOf(toMin < fromMin ? toMin + 1440 : toMin);
  const [x0, y0] = polar(r, a0), [x1, y1] = polar(r, a1);
  return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`;
}
function sectorPath(r0, r1, fromMin, toMin) {
  const a0 = angOf(fromMin), a1 = angOf(toMin < fromMin ? toMin + 1440 : toMin), big = a1 - a0 > 180 ? 1 : 0;
  const p = (r, a) => polar(r, a).map(v => v.toFixed(1)).join(' ');
  return `M${p(r1, a0)}A${r1} ${r1} 0 ${big} 1 ${p(r1, a1)}L${p(r0, a1)}A${r0} ${r0} 0 ${big} 0 ${p(r0, a0)}Z`;
}
const isNightSnack = m => m.slot === '야식' || (m.slot === '간식' && m.time != null && (m.time >= NIGHT_FROM || m.time < NIGHT_TO));
const doneWorkouts = day => day.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport) && DONE.has(i.status) && i.start != null);
// 운동 전후 간격(계산값): 끝난 시각이 적힌 운동 뒤, 또는 시작 전
function gapNote(m, day) {
  if (m.time == null) return '';
  const ws = doneWorkouts(day);
  const after = ws.filter(w => w.end != null && w.end <= m.time).sort((a, b) => b.end - a.end)[0];
  const before = ws.filter(w => w.start >= (m.timeEnd ?? m.time)).sort((a, b) => a.start - b.start)[0];
  const gap = v => (v >= 60 ? dur(v) : `${v}분`);
  const out = [];
  if (after && m.time - after.end <= 240) out.push(`${LABEL[after.sport]} 끝나고 ${gap(m.time - after.end)} 뒤`);
  if (before && before.start - (m.timeEnd ?? m.time) <= 240) out.push(`${LABEL[before.sport]} ${gap(before.start - (m.timeEnd ?? m.time))} 전`);
  return out.join(' · ');
}
function bubbleText(m, day) {
  const foods = foodsOfMeal(m);
  const time = m.time != null ? `${hhmm(m.time)}${m.timeEnd != null ? `–${hhmm(m.timeEnd)}` : ''}` : '시각 미확인';
  const parts = [`${m.slot === '식사' ? '끼니 미확인' : m.slot} ${time}`, foods.length ? foods.join('·') : (m.missing ? '기록 없음' : '메뉴 미기록'),
    m.preset ? PRESET_NAME : '', m.ctx || '', m.rating ? `평가 ${RATE_LABEL[m.rating]}` : '평가 전'];
  const gap = gapNote(m, day);
  return { head: parts[0], body: parts.slice(1).filter(Boolean).join(' · '), gap: gap ? `${gap}(계산)` : '' };
}
function dishSVG(m, x, y, k, day) {
  const kind = m.supply ? 'fuel' : isNightSnack(m) ? 'night' : m.slot === '간식' ? 'snack' : 'main';
  const r = kind === 'main' ? 19 : 12;
  const food = foodsOfMeal(m)[0];
  const s = food ? stickerOf(food) : null;
  const sc = (r * 1.3) / 24;
  const icon = s ? `<g transform="translate(${(-12 * sc).toFixed(2)} ${(-12 * sc).toFixed(2)}) scale(${sc.toFixed(3)})">${s.inner}</g>`
    : `<text class="ml-dish-ch" y="${(r * 0.36).toFixed(1)}" style="font-size:${(r * 0.95).toFixed(1)}px">${esc([...(food || m.slot)][0])}</text>`;
  const b = bubbleText(m, day);
  return `<g class="ml-dish is-${kind}${m.rating ? ` rt-${m.rating}` : ''}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})" tabindex="0" role="button"
    data-x="${x.toFixed(1)}" data-y="${y.toFixed(1)}" data-head="${esc(b.head)}" data-body="${esc(b.body)}" data-gap="${esc(b.gap)}" aria-label="${esc(`${b.head} · ${b.body}${b.gap ? ` · ${b.gap}` : ''}`)}">
    <g class="ml-dish-in" style="--i:${k}"><circle r="${r + 3}" class="ml-dish-shadow"/><circle r="${r}" class="ml-dish-rim"/><circle r="${(r * 0.74).toFixed(1)}" class="ml-dish-well"/>${icon}</g></g>`;
}
function dialSVG(day, ms) {
  const { S, C, FACE, MAIN, SNACK, RING } = DIAL;
  let ticks = '';
  for (let h = 0; h < 24; h++) {
    const a = angOf(h * 60), big = h % 6 === 0;
    const [x0, y0] = polar(FACE - (big ? 10 : 5), a), [x1, y1] = polar(FACE - 1, a);
    ticks += `<path d="M${x0.toFixed(1)} ${y0.toFixed(1)}L${x1.toFixed(1)} ${y1.toFixed(1)}" class="ml-tick${big ? ' big' : ''}"/>`;
    if (big) { const [tx, ty] = polar(FACE - 22, a); ticks += `<text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" class="ml-hour">${h}시</text>`; }
  }
  const ws = doneWorkouts(day);
  const ring = `<circle cx="${C}" cy="${C}" r="${RING}" class="ml-ring-track"/>` + ws.map(w => (w.end != null
    ? `<path d="${arcPath(RING, w.start, w.end)}" class="ml-ring-arc cmp-sp-${w.sport}"><title>${esc(`${LABEL[w.sport]} ${hhmm(w.start)}–${hhmm(w.end)}`)}</title></path>`
    : (() => { const [x, y] = polar(RING, angOf(w.start)); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5" class="ml-ring-dot cmp-sp-${w.sport}"><title>${esc(`${LABEL[w.sport]} ${hhmm(w.start)} 시작 · 끝 시각 미확인`)}</title></circle>`; })())).join('');
  // 접시 배치: 시각 순, 같은 고리에서 너무 가까우면 안쪽으로 비켜 놓는다
  const real = ms.filter(m => !m.missing);
  const timed = real.filter(m => m.time != null).sort((a, b) => a.time - b.time);
  const nightUntimed = real.filter(m => m.time == null && m.slot === '야식');
  const placed = [];
  let dishes = '';
  [...timed, ...nightUntimed].forEach((m, k) => {
    const main = !m.supply && !isNightSnack(m) && m.slot !== '간식';
    const t = m.time ?? (24 * 60 - 20 + k * 12) % 1440; // 시각 없는 야식은 달 영역(0시 앞)에 모아 둔다
    const a = angOf(t), minD = main ? 38 : 26;
    const tries = main ? [MAIN, MAIN + 24, MAIN - 16] : [SNACK, SNACK - 22, SNACK + 4, MAIN - 6];
    const r = tries.find(rr => !placed.some(p => Math.hypot(p[0] - polar(rr, a)[0], p[1] - polar(rr, a)[1]) < minD)) ?? tries[0];
    const [x, y] = polar(r, a);
    placed.push([x, y]);
    dishes += dishSVG(m, x, y, k, day);
  });
  const [mx, my] = polar(SNACK + 4, angOf(1 * 60));
  return `<svg viewBox="0 0 ${S} ${S}" class="ml-dial-svg" role="img" aria-label="${esc(dayLong(day))} 하루 식탁: 0시가 위, 시계 방향. 바깥 링은 운동 시간">
    <circle cx="${C}" cy="${C}" r="${FACE}" class="ml-face"/>
    <path d="${sectorPath(36, FACE, NIGHT_FROM, NIGHT_TO)}" class="ml-night"/>
    <path transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})" class="ml-moon" d="M1 -9a9 9 0 1 0 8 13.5A7.5 7.5 0 1 1 1 -9z"/>
    <circle cx="${C}" cy="${C}" r="${FACE}" class="ml-face-rim"/>${ticks}${ring}${dishes}</svg>`;
}
// 요일 캐릭터 반응: 끼니 수만큼 접시, 간식 3번 이상이면 볼 빵빵, 야식이 있으면 달(적힌 사실만, 좋고 나쁨 판정 없음)
function dayFacts(ms) {
  const real = ms.filter(m => !m.missing);
  return {
    n: real.length,
    mains: real.filter(m => MAIN_SLOTS.includes(m.slot) || m.slot === '식사').length,
    snacks: real.filter(m => m.slot === '간식' || m.slot === '야식').length,
    night: real.some(isNightSnack),
    preset: ms.some(m => m.slot === '아침' && m.preset),
  };
}
function buddyStage(ms, rep, opts = {}) {
  const f = dayFacts(ms);
  const plates = Array.from({ length: Math.min(f.mains, 4) }, (_, k) => `<i style="--k:${k}"></i>`).join('');
  const crumbs = f.snacks >= 3 ? '<b class="ml-crumb c1"></b><b class="ml-crumb c2"></b><b class="ml-crumb c3"></b>' : '';
  return `<span class="ml-stage${f.snacks >= 3 ? ' is-puffed' : ''}${rep.state === 'pending' ? ' is-pending' : ''}${opts.big ? ' is-big' : ''}">
    <span class="ml-stage-buddy">${buddyHTML(null, rep.state, { mini: !opts.big, label: opts.label })}</span>${crumbs}
    ${f.night ? '<span class="ml-stage-moon" title="야식·밤 간식 있음"></span>' : ''}${f.preset ? `<i class="ml-stage-sp">${SWEET_POTATO}</i>` : ''}
    ${plates ? `<span class="ml-plates" aria-hidden="true">${plates}</span>` : ''}</span>`;
}

function menuRow(m, day) {
  const state = mealState(m);
  const time = m.time != null ? `${hhmm(m.time)}${m.timeEnd != null ? `–${hhmm(m.timeEnd)}` : ''}` : null;
  const foods = foodsOfMeal(m);
  const gap = gapNote(m, day);
  return `<li class="ml-menu-row is-${state}${m.supply ? ' is-supply' : ''}${isNightSnack(m) ? ' is-night' : ''}">
    <p class="ml-menu-top"><b class="ml-name">${esc(m.slot === '식사' ? '끼니 미확인' : m.slot)}</b><span class="ml-leader" aria-hidden="true"></span>${m.missing ? '' : `<span class="ml-time tnum${time ? '' : ' unknown'}">${time || '시각 미확인'}</span>`}</p>
    ${foods.length ? foodChips(foods) : `<p class="ml-none">${m.missing ? '기록 없음' : '메뉴 미기록'}</p>`}
    <p class="ml-tags">${state === 'pending' ? '' : `<span class="ml-rate ml-rate--${state}">${RATE_LABEL[state]}</span>`}${ctxTag(m.ctx)}${m.preset ? presetTag() : ''}${m.photoNote ? '<span class="ml-ctx">사진 언급 · 링크 없음</span>' : ''}${gap ? `<span class="ml-gap" title="운동 시각과 식사 시각의 차이(계산값)">${esc(gap)}</span>` : ''}</p>
    ${m.supply && !m.missing ? fuelBlock(m, day) : (m.gut ? `<p class="ml-meta">속 상태 “${esc(m.gut)}”</p>` : '')}
    ${photoFrame(m)}</li>`;
}
function dayPanel(d, i, ms, selected) {
  const rep = dayRep(ms);
  const f = dayFacts(ms);
  const rows = [];
  MEAL_SLOTS.forEach(s => {
    const list = ms.filter(m => m.slot === s);
    if (list.length) rows.push(...list.map(m => menuRow(m, d)));
    else if (MAIN_SLOTS.includes(s)) rows.push(`<li class="ml-menu-row is-none is-empty"><p class="ml-menu-top"><b class="ml-name">${s}</b><span class="ml-leader" aria-hidden="true"></span><span class="ml-rate ml-rate--none">미기록</span></p></li>`);
  });
  const untimed = ms.filter(m => !m.missing && m.time == null && m.slot !== '야식');
  const quip = [f.snacks >= 3 ? `간식·야식 ${f.snacks}번 — 볼이 빵빵!` : '', f.night ? '밤 간식은 달 아래에 모았어요' : ''].filter(Boolean).join(' · ');
  return `<div class="ml-panel${selected ? ' is-in' : ''}${isWeekend(d) ? ' is-we' : ''}" id="meal-day-${i}" role="tabpanel" aria-label="${esc(dayLong(d))} 식탁"${selected ? '' : ' hidden'}>
    <div class="ml-table">
      <figure class="ml-dial">
        ${dialSVG(d, ms)}
        <div class="ml-dial-center">${buddyStage(ms, rep, { big: true, label: `민트밥 ${RATE_LABEL[rep.state]} · ${dayLong(d)}` })}<b>${esc(dayShort(d))}</b><small>${f.n}끼${f.snacks ? ` · 간식 ${f.snacks}` : ''}</small></div>
        <div class="ml-bubble" role="status" hidden></div>
        ${untimed.length ? `<figcaption class="ml-tray"><span>시각 미확인</span>${untimed.map(m => `<span class="ml-tray-dish" title="${esc(bubbleText(m, d).body)}">${stickerHTML(foodsOfMeal(m)[0] || m.slot)}${esc(m.slot)}</span>`).join('')}</figcaption>` : ''}
      </figure>
      <div class="ml-menu">
        <header class="ml-menu-head"><b>${esc(dayLong(d))}${isWeekend(d) ? `<span class="ml-we-tag">${SUN_ICO}주말</span>` : ''}</b><span>${f.n}끼 · ${rep.n ? `평가 ${rep.n}건 평균 ${RATE_LABEL[rep.state]}(계산값)` : '평가 전'}</span>${quip ? `<em>${esc(quip)}</em>` : ''}</header>
        <ol class="ml-menu-list">${rows.join('')}</ol>
      </div>
    </div></div>`;
}

// 평일 vs 주말: 식사가 적힌 날만 평균한 계산값. 하루 평균 끼니·간식, 식사 시간대(첫 끼~마지막 끼 평균), 아침 기본 비율
function mealStats(list) {
  const days = list.filter(x => x.ms.some(m => !m.missing));
  if (!days.length) return null;
  const late = m => (m < NIGHT_TO ? m + 24 * 60 : m);
  const timed = days.map(x => x.ms.filter(m => !m.missing && m.time != null && !m.supply).map(m => late(m.time))).filter(t => t.length);
  const avg = a => a.reduce((t, v) => t + v, 0) / a.length;
  return {
    days: days.length,
    meals: avg(days.map(x => x.ms.filter(m => !m.missing).length)),
    snacks: avg(days.map(x => x.ms.filter(m => !m.missing && (m.slot === '간식' || m.slot === '야식')).length)),
    first: timed.length ? Math.round(avg(timed.map(t => Math.min(...t)))) : null,
    last: timed.length ? Math.round(avg(timed.map(t => Math.max(...t)))) : null,
    timedDays: timed.length,
    preset: days.filter(x => x.ms.some(m => m.slot === '아침' && m.preset)).length,
  };
}
function mealCompare(wkDays, weDays) {
  const a = mealStats(wkDays), b = mealStats(weDays);
  if (!a && !b) return '';
  const one = v => (Math.round(v * 10) / 10).toString();
  const bar = (key, label, va, vb, max, fmt) => `<li class="ml-cmp-row"><span class="ml-cmp-k">${label}</span>
    <span class="ml-cmp-bars">${[['wd', va], ['we', vb]].map(([g, v]) => `<span class="ml-cmp-bar is-${g}${v == null ? ' is-none' : ''}"><i style="--p:${v == null ? 0 : Math.min(v / max, 1).toFixed(3)}"></i><b class="tnum">${v == null ? '기록 대기' : fmt(v)}</b></span>`).join('')}</span></li>`;
  const maxMeals = Math.max(a?.meals || 0, b?.meals || 0, 3), maxSnacks = Math.max(a?.snacks || 0, b?.snacks || 0, 2);
  // 식사 시간대: 05시~다음 날 02시 축 위에 첫 끼→마지막 끼 평균 막대
  const F = 5 * 60, T = 26 * 60, pos = m => ((m - F) / (T - F) * 100).toFixed(1);
  const lane = (g, st, label) => `<div class="ml-cmp-lane is-${g}"><span class="ml-cmp-lab">${label}</span><span class="ml-cmp-track">${st && st.first != null
    ? `<i class="ml-cmp-span" style="left:${pos(st.first)}%;width:${Math.max(Number(pos(st.last)) - Number(pos(st.first)), 1.5)}%"></i><b class="ml-cmp-t is-a tnum" style="left:${pos(st.first)}%">${hhmm(st.first)}</b><b class="ml-cmp-t is-b tnum" style="left:${pos(st.last)}%">${hhmm(st.last)}</b>`
    : '<span class="ml-cmp-wait">시각 기록 대기</span>'}</span></div>`;
  const ticks = [6, 12, 18, 24].map(h => `<span style="left:${pos(h * 60)}%">${String(h % 24).padStart(2, '0')}시</span>`).join('');
  const pct = st => (st ? `${st.preset}/${st.days}일` : '기록 대기');
  return `<div class="ml-cmp"><p class="tl-sub">평일 vs 주말</p>
    <div class="ml-cmp-grid">
      <div class="ml-cmp-when"><p class="ml-cmp-cap">식사 시간대 <small>시각이 적힌 첫 끼 → 마지막 끼, 평균</small></p>
        ${lane('wd', a, `${WEEK_ICO}평일`)}${lane('we', b, `${SUN_ICO}주말`)}
        <div class="ml-cmp-axis" aria-hidden="true">${ticks}</div></div>
      <ul class="ml-cmp-list">
        ${bar('meals', '하루 끼니', a?.meals ?? null, b?.meals ?? null, maxMeals, v => `${one(v)}끼`)}
        ${bar('snacks', '간식·야식', a?.snacks ?? null, b?.snacks ?? null, maxSnacks, v => `${one(v)}번`)}
        <li class="ml-cmp-row is-preset"><span class="ml-cmp-k">${SWEET_POTATO}${PRESET_NAME}</span><span class="ml-cmp-pair"><span class="is-wd">평일 <b class="tnum">${pct(a)}</b></span><span class="is-we">주말 <b class="tnum">${pct(b)}</b></span></span></li>
      </ul>
    </div>
    <p class="ml-hm-legend ml-cmp-legend"><span><i class="ml-cmp-dot is-wd"></i>평일</span><span><i class="ml-cmp-dot is-we"></i>주말</span><span class="ml-cmp-note">식사가 적힌 날만 평균한 계산값(평일 ${a ? a.days : 0}일 · 주말 ${b ? b.days : 0}일). 시각이 없는 끼니와 보급은 시간대에서 뺐습니다.</span></p></div>`;
}

// 주간 패턴: 요일 × 끼니 칸. 적힌 끼니 수만큼 진하게, '미기록'이라 적힌 칸은 빗금, 아침 기본은 고구마 스티커
function heatmap(perDay) {
  const cols = ['아침', '점심', '저녁', '간식', '야식'];
  if (perDay.some(x => x.ms.some(m => m.slot === '보급'))) cols.push('보급');
  const head = `<span></span>${cols.map(c => `<b>${c}</b>`).join('')}`;
  const firstWe = perDay.findIndex(x => isWeekend(x.d));
  const rows = perDay.map(({ d, ms }, k) => `${k === firstWe && k > 0 ? `<span class="ml-hm-sep" style="grid-column:1/-1">${SUN_ICO}주말</span>` : ''}<b class="ml-hm-day${isWeekend(d) ? ' is-we' : ''}">${esc(dayShort(d))}</b>${cols.map(c => {
    const list = ms.filter(m => m.slot === c);
    const n = list.filter(m => !m.missing).length;
    const miss = !n && list.some(m => m.missing);
    const preset = c === '아침' && list.some(m => m.preset);
    const tip = `${dayLong(d)} ${c}: ${n ? `${n}번` : miss ? '미기록' : '없음'}${preset ? ` · ${PRESET_NAME}` : ''}`;
    return `<span class="ml-hm-cell lv${Math.min(n, 3)}${miss ? ' is-missing' : ''}" title="${esc(tip)}" aria-label="${esc(tip)}">${preset ? SWEET_POTATO : n > 1 ? `<i class="tnum">${n}</i>` : ''}</span>`;
  }).join('')}`).join('');
  return `<div class="ml-heat"><p class="tl-sub">주간 패턴</p><div class="ml-hm" style="--cols:${cols.length}" role="group" aria-label="요일별 끼니 기록">${head}${rows}</div>
    <p class="ml-hm-legend"><i class="lv1"></i>1번 <i class="lv2"></i>2번 <i class="lv3"></i>3번+ <i class="is-missing"></i>미기록 ${SWEET_POTATO}${PRESET_NAME}</p></div>`;
}
// 자주 먹은 것 TOP: 적힌 음식 이름에서 수량(2개·500ml 등)만 떼고 같은 이름끼리 센다(같은 끼니 안 중복 제외)
const foodKey = f => f.replace(/\s*\d+(?:\.\d+)?\s*(?:개|잔|컵|병|캔|봉지?|장|조각|그릇|ml|mL|g|kg|인분)?$/, '').trim() || f;
function topBoard(all) {
  const box = new Map();
  all.forEach(m => {
    if (m.preset && !m.foods?.length) { const e = box.get('preset') || { label: PRESET_NAME, food: '고구마', n: 0 }; e.n++; box.set('preset', e); return; }
    new Set((m.foods || []).map(foodKey)).forEach(k => {
      const e = box.get(`t:${k}`) || { label: k, food: k, n: 0 };
      e.n++;
      box.set(`t:${k}`, e);
    });
  });
  const top = [...box.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  if (!top.length) return '';
  return `<div class="ml-topboard"><p class="tl-sub">자주 먹은 것 TOP</p><ol class="ml-board">${top.map((e, k) => `<li style="--r:${[-6, 4, -2, 7, -4, 2, -7, 5][k]}deg;--s:${(1 + Math.min(e.n - 1, 4) * 0.08).toFixed(2)}">
    ${stickerHTML(e.food, 'is-big')}<span class="ml-board-name">${esc(e.label)}</span><b class="tnum">×${e.n}</b></li>`).join('')}</ol>
    <p class="ml-hm-legend">적힌 음식 이름을 센 것(같은 끼니 안 중복 제외). 양·열량은 보지 않습니다.</p></div>`;
}

function meals(model) {
  const perDay = model.days.map((d, i) => ({ d, i, ms: dayMeals(d) }));
  const withMeals = perDay.filter(x => x.ms.length);
  if (!withMeals.length) return section('meal-records', 'ml-section', head('FUEL', '식단', 'meal-records') + emptyState('하루 기록에 "• 식사: 아침 07:10 아침 기본, 점심 …" 줄이 들어오면 하루 식탁(시계판)과 주간 패턴을 보여 줍니다.'));
  const all = withMeals.flatMap(x => x.ms).filter(m => !m.missing);
  const rated = all.filter(m => m.rating);
  const snacks = all.filter(m => m.slot === '간식' || m.slot === '야식');
  const photos = all.filter(m => m.photo);
  const presetDays = perDay.filter(x => x.ms.some(m => m.slot === '아침' && m.preset));
  const sel = withMeals[withMeals.length - 1].i; // 기본은 기록이 있는 마지막 날

  // 요일 캐릭터 줄 = 날짜 고르기
  const castBtn = ({ d, i, ms }) => {
    const rep = dayRep(ms);
    const f = dayFacts(ms);
    const tip = `${dayLong(d)} · ${f.n}끼${f.snacks ? ` · 간식·야식 ${f.snacks}` : ''} · ${rep.n ? `평가 평균 ${RATE_LABEL[rep.state]}(계산값)` : RATE_LABEL[rep.state]}`;
    return `<button type="button" role="tab" class="ml-cast-btn" aria-selected="${i === sel}" aria-controls="meal-day-${i}" data-day="${i}" title="${esc(tip)}"${f.n ? '' : ' disabled'}>
      ${buddyStage(ms, rep, { label: tip })}<b>${esc(dayShort(d))}</b><small>${f.n ? `${f.n}끼` : '–'}</small></button>`;
  };
  const wkDays = perDay.filter(x => !isWeekend(x.d)), weDays = perDay.filter(x => isWeekend(x.d));
  const castGroup = (key, label, list) => `<div class="ml-cast-grp ml-cast-grp--${key}" role="none" style="flex:${Math.max(list.length, 1.6)} 1 0">
    <span class="ml-cast-lab" aria-hidden="true">${key === 'weekend' ? SUN_ICO : WEEK_ICO}${label}</span>
    <div class="ml-cast-row" role="none">${list.length ? list.map(castBtn).join('') : '<span class="ml-cast-wait">토·일 기록 대기</span>'}</div></div>`;
  const tabs = `<div class="ml-cast" role="tablist" aria-label="요일별 식탁 고르기">${wkDays.length ? castGroup('weekday', '평일', wkDays) : ''}${castGroup('weekend', '주말', weDays)}</div>`;

  const facts = `<ul class="ml-facts">
    <li><b class="tnum">${all.length}</b>끼 기록</li><li><b class="tnum">${rated.length}</b>/${all.length} 평가 적힘</li>
    <li><b class="tnum">${snacks.length}</b>간식·야식</li><li>${SWEET_POTATO}<b class="tnum">${presetDays.length}</b>/${model.days.length}일 ${PRESET_NAME}</li>
    ${photos.length ? `<li><b class="tnum">${photos.length}</b>사진 링크</li>` : ''}</ul>`;

  const note = rated.length
    ? '표정은 기록에 적힌 평가 그대로, 하루 대표 표정은 평가가 적힌 끼니만 평균한 계산값입니다.'
    : '평가 단계가 적혀 있지 않아 민트밥은 "평가 전"(회색·반투명) 표정으로 둡니다.';
  return section('meal-records', 'ml-section', `${head('FUEL', '식단', 'meal-records', `<span class="chip">${all.length}끼 · 평가 ${rated.length}</span>`)}
    ${tabs}${facts}
    <div class="ml-panels">${withMeals.map(({ d, i, ms }) => dayPanel(d, i, ms, i === sel)).join('')}</div>
    ${mealCompare(wkDays, weDays)}
    <div class="ml-week-grid">${heatmap(perDay)}${topBoard(all)}</div>
    <p class="summary">${note} 시계판은 0시가 위이고, 바깥 링은 같은 날 완료 운동(시작·끝 시각이 적힌 것만 호)입니다. 운동 전후 간격은 적힌 시각으로 계산했습니다. 보급 게이지는 시간당 탄수화물이 적혔거나 연결된 운동 시간으로 나눌 수 있을 때만 그립니다.</p>`);
}

// 식단: 요일 고르기(접시가 차례로 놓임), 접시 말풍선(마우스 올림·포커스·탭)
function bindMeals(root) {
  const sec = root.querySelector('.ml-section');
  if (!sec) return;
  sec.querySelectorAll('.ml-cast-btn').forEach(btn => btn.addEventListener('click', () => {
    const panel = sec.querySelector(`#${btn.getAttribute('aria-controls')}`);
    if (!panel || btn.getAttribute('aria-selected') === 'true') return;
    sec.querySelectorAll('.ml-cast-btn').forEach(b => b.setAttribute('aria-selected', String(b === btn)));
    sec.querySelectorAll('.ml-panel').forEach(p => { p.hidden = p !== panel; p.classList.remove('is-in'); });
    void panel.offsetWidth; // 접시 놓이는 효과를 다시 시작
    panel.classList.add('is-in');
  }));
  const show = dish => {
    const dial = dish.closest('.ml-dial'), bub = dial.querySelector('.ml-bubble');
    bub.innerHTML = `<b>${esc(dish.dataset.head)}</b><span>${esc(dish.dataset.body)}</span>${dish.dataset.gap ? `<small>${esc(dish.dataset.gap)}</small>` : ''}`;
    bub.style.left = `${(dish.dataset.x / DIAL.S) * 100}%`;
    bub.style.top = `${(dish.dataset.y / DIAL.S) * 100}%`;
    bub.classList.toggle('is-below', dish.dataset.y < DIAL.C - 30);
    bub.hidden = false;
    dial.querySelectorAll('.ml-dish.is-active').forEach(x => x.classList.remove('is-active'));
    dish.classList.add('is-active');
  };
  const hide = dial => { const bub = dial.querySelector('.ml-bubble'); if (bub) bub.hidden = true; dial.querySelectorAll('.ml-dish.is-active').forEach(x => x.classList.remove('is-active')); };
  sec.querySelectorAll('.ml-dial').forEach(dial => {
    dial.addEventListener('pointerover', e => { const d = e.target.closest('.ml-dish'); if (d && e.pointerType === 'mouse') show(d); });
    dial.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hide(dial); });
    dial.addEventListener('click', e => { const d = e.target.closest('.ml-dish'); if (d) show(d); else hide(dial); });
    dial.addEventListener('focusin', e => { const d = e.target.closest('.ml-dish'); if (d) show(d); });
    dial.addEventListener('focusout', () => hide(dial));
    dial.addEventListener('keydown', e => { if (e.key === 'Escape') hide(dial); });
  });
}

/* ⑥ 수면 밴드·체중 */
function recoveryData(model) {
  const sleepRows = model.days.map(d => {
    const s = d.items.filter(i => i.kind === 'sleep').reduce((acc, i) => ({
      bed: acc.bed ?? i.sleep.bed, wake: acc.wake ?? i.sleep.wake, actualMin: acc.actualMin ?? i.sleep.actualMin,
    }), { bed: null, wake: null, actualMin: null });
    return { day: dayShort(d), start: s.bed != null ? hhmm(s.bed) : null, wake: s.wake != null ? hhmm(s.wake) : null, actualMin: s.actualMin, any: s.bed != null || s.wake != null || s.actualMin != null };
  });
  const weights = model.days.map(d => ({ label: dayShort(d), value: d.items.find(i => i.kind === 'weight' && i.kg != null)?.kg ?? null }));
  return { sleepRows, weights };
}
function recovery(model) {
  const { sleepRows, weights } = recoveryData(model);
  const hasSleep = sleepRows.some(r => r.any);
  const hasWeight = weights.some(w => w.value != null);
  if (!hasSleep && !hasWeight) return section('recovery-records', '', head('RECOVERY', '수면·체중', 'recovery-records') + emptyState('취침·기상 시각, 실제 수면 시간, 체중(kg)이 적히면 수면 밴드와 체중 추세를 그립니다.'));
  const actual = sleepRows.filter(r => r.actualMin != null);
  const wakes = sleepRows.filter(r => r.wake);
  const avgWake = wakes.length ? hhmm(Math.round(wakes.reduce((t, r) => t + toMin(...r.wake.split(':')), 0) / wakes.length)) : null;
  const ws = weights.filter(w => w.value != null);
  return section('recovery-records', '', `${head('RECOVERY', '수면·체중', 'recovery-records', '<span class="chip chip-sleep">기상일 기준</span>')}
    <div class="rc-grid">
      <div class="rc-sleep"><p class="tl-sub">수면 밴드</p>${hasSleep ? '<div data-sleep="1"></div>' : emptyState('취침·기상 시각이 적히면 수면 밴드를 그립니다.')}
        <div class="metrics rc-metrics"><div class="metric"><span>평균 실제 수면</span><strong class="tnum">${actual.length ? dur(Math.round(actual.reduce((t, r) => t + r.actualMin, 0) / actual.length)) : '–'}</strong><small>${actual.length}일 자료</small></div>
        <div class="metric"><span>평균 기상</span><strong class="tnum">${avgWake ?? '미확인'}</strong><small>${wakes.length}일 자료</small></div></div></div>
      <div class="rc-weight"><p class="tl-sub">체중</p>${hasWeight ? `<div data-spark="1"></div><div class="metrics rc-metrics"><div class="metric"><span>평균 체중</span><strong class="tnum">${(ws.reduce((t, w) => t + w.value, 0) / ws.length).toFixed(1)}<small class="u">kg</small></strong><small>측정 ${ws.length}회</small></div></div>` : emptyState('체중(kg)이 적히면 측정한 날만 점으로 잇습니다.')}</div>
    </div>`);
}

/* ⑦-1 이번 주 한눈에: 기록 숫자로만 자동 판정한 칸을 '잘했어요 · 무난해요 · 개선해요' 세 줄로 나눈다.
 * 판정 기준(고정): 비율 90%↑ 아주 좋음, 75%↑ 좋음, 60%↑ 보통, 40%↑ 아쉬움, 그 아래 나쁨. 적힌 값이 없는 항목은 칸을 만들지 않는다. */
const toneOf = r => (r >= 0.9 ? 'great' : r >= 0.75 ? 'good' : r >= 0.6 ? 'okay' : r >= 0.4 ? 'meh' : 'bad');
const LANE = { great: 'good', good: 'good', okay: 'mid', meh: 'bad', bad: 'bad' };
const WK_ICON = {
  plan: '<path d="M5 12.5l4 4 10-10"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M9 9.5a4 4 0 0 1 6 0l-3 3"/>',
  cookie: '<circle cx="12" cy="12" r="8"/><circle cx="9.5" cy="10" r=".9"/><circle cx="14" cy="11.5" r=".9"/><circle cx="11" cy="15" r=".9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>',
  ask: '<circle cx="12" cy="12" r="8.5"/><path d="M9.8 9.8a2.3 2.3 0 1 1 3.2 2.1c-.6.3-1 .8-1 1.4v.3"/><circle cx="12" cy="16.6" r=".5"/>',
};
const wkIco = k => `<svg class="wk-ico-svg" viewBox="0 0 24 24" aria-hidden="true">${WK_ICON[k]}</svg>`;
function dots(list) {
  return `<span class="wk-dots">${list.map((d, i) => `<i class="wk-dot wk-dot--${d.k}" style="--j:${i}" title="${esc(d.t)}">${d.html ?? ''}</i>`).join('')}</span>`;
}
function weekTiles(model, st) {
  const tiles = [];
  // 계획 실행률
  if (st.hasPlanStates && st.planned) {
    const r = st.done / st.planned, C = 2 * Math.PI * 16;
    tiles.push({ tone: toneOf(r), icon: wkIco('plan'), name: '계획 실행', big: `${st.done}<small>/${st.planned}</small>`,
      vis: `<svg class="wk-ring" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16"/><circle class="on" cx="20" cy="20" r="16" transform="rotate(-90 20 20)" style="--c:${C.toFixed(1)};--o:${(C * (1 - r)).toFixed(1)}"/></svg><span class="wk-pct tnum">${Math.round(r * 100)}%</span>`,
      say: `계획 ${st.planned}개 중 ${st.done}개` });
  }
  // 종목별: 계획이 적힌 종목만(예정·미실시·완료)
  SPORTS.forEach(sp => {
    const all = model.days.flatMap(d => d.items.filter(i => i.kind === 'workout' && i.sport === sp));
    const plan = all.filter(w => COUNTED.has(w.status));
    if (!st.hasPlanStates || !plan.length) return;
    const done = plan.filter(w => DONE.has(w.status)).length;
    const subNames = sp === 'other' ? [...new Set(all.map(w => w.sub).filter(Boolean))].map(k => SUB_NAME[k] || k).slice(0, 2).join('·') : '';
    tiles.push({ tone: toneOf(done / plan.length), icon: badge(sp), name: `${LABEL[sp]}${subNames ? ` <small>${esc(subNames)}</small>` : ''}`, big: `${done}<small>/${plan.length}</small>`,
      vis: dots(plan.map(w => ({ k: DONE.has(w.status) ? 'done' : w.status === 'missed' ? 'miss' : w.status === 'planned' ? 'plan' : 'ask', t: `${chipTitle(w.text)} · ${PA_LABEL[w.status] || ''}` }))),
      say: `${LABEL[sp]} ${done}/${plan.length}`, sport: sp });
  });
  // 취침: 자정 전(18~24시)에 잔 밤의 비율
  const beds = model.days.flatMap(d => d.items.filter(i => i.kind === 'sleep' && i.sleep.bed != null).slice(0, 1).map(i => ({ d, bed: i.sleep.bed })));
  if (beds.length) {
    const early = beds.filter(b => b.bed >= 18 * 60);
    tiles.push({ tone: toneOf(early.length / beds.length), icon: wkIco('moon'), name: '자정 전 취침', big: `${early.length}<small>/${beds.length}밤</small>`,
      vis: dots(beds.map(b => ({ k: b.bed >= 18 * 60 ? 'moon' : 'late', t: `${dayLong(b.d)} 취침 ${hhmm(b.bed)}` }))), say: `자정 전 취침 ${early.length}/${beds.length}밤` });
  }
  // 식사: 아침 기본, 밤 간식 없는 날
  const mealDays = model.days.map(d => ({ d, ms: dayMeals(d).filter(m => !m.missing) })).filter(x => x.ms.length);
  if (mealDays.length) {
    const pre = mealDays.filter(x => x.ms.some(m => m.slot === '아침' && m.preset));
    tiles.push({ tone: toneOf(pre.length / mealDays.length), icon: wkIco('sun'), name: '아침 기본', big: `${pre.length}<small>/${mealDays.length}일</small>`,
      vis: dots(mealDays.map(x => { const ok = x.ms.some(m => m.slot === '아침' && m.preset); return { k: ok ? 'sp' : 'empty', t: `${dayLong(x.d)} ${ok ? PRESET_NAME : '아침 기본 없음'}`, html: ok ? SWEET_POTATO : '' }; })),
      say: `아침 기본 ${pre.length}/${mealDays.length}일` });
    const night = mealDays.filter(x => x.ms.some(isNightSnack));
    tiles.push({ tone: toneOf(1 - night.length / mealDays.length), icon: wkIco('cookie'), name: '밤 간식 없는 날', big: `${mealDays.length - night.length}<small>/${mealDays.length}일</small>`,
      vis: dots(mealDays.map(x => { const n = x.ms.some(isNightSnack); return { k: n ? 'snack' : 'clean', t: `${dayLong(x.d)} ${n ? '밤 간식 있음' : '밤 간식 없음'}` }; })),
      say: `밤 간식 ${night.length}일` });
  }
  // 체중 측정 횟수(주 3회를 기준으로 비율)
  const ws = model.days.filter(d => d.items.some(i => i.kind === 'weight' && i.kg != null));
  if (model.days.length >= 3) {
    tiles.push({ tone: toneOf(Math.min(ws.length / 3, 1)), icon: wkIco('scale'), name: '체중 측정', big: `${ws.length}<small>회</small>`,
      vis: dots([0, 1, 2].map(k => ({ k: k < ws.length ? 'done' : 'empty', t: k < ws.length ? `${dayLong(ws[k])} 측정` : '측정 없음' }))), say: `체중 측정 ${ws.length}회(주 3회 기준)` });
  }
  // 확인 필요(미확인·미기록)
  const un = st.unconfirmed.length;
  tiles.push({ tone: un === 0 ? 'great' : un <= 1 ? 'good' : un <= 2 ? 'okay' : un <= 4 ? 'meh' : 'bad', icon: wkIco('ask'), name: '확인 필요', big: `${un}<small>건</small>`,
    vis: un ? dots(st.unconfirmed.slice(0, 6).map(w => ({ k: 'ask', t: chipTitle(w.text), html: '?' }))) : '<span class="wk-clear">모두 확인됨</span>', say: un ? `확인 필요 ${un}건` : '확인 필요 없음' });
  return tiles;
}
function weekGlance(model, st) {
  const tiles = weekTiles(model, st);
  if (tiles.length < 2) return '';
  const avg = tiles.reduce((t, x) => t + RATE_SCORE[x.tone], 0) / tiles.length;
  const mood = BY_SCORE[Math.round(avg)];
  const MB = window.MealBuddy;
  const lanes = [
    ['good', '잘했어요', 'great'],
    ['mid', '무난해요', 'okay'],
    ['bad', '개선해요', 'meh'],
  ].map(([key, title, face]) => ({ key, title, face, list: tiles.filter(t => LANE[t.tone] === key) })).filter(l => l.list.length);
  let k = 0;
  const tile = t => `<li class="wk-tile wk-tile--${t.tone}${t.sport ? ` cmp-sp-${t.sport}` : ''}" style="--t:${k++}" aria-label="${esc(`${t.say}, ${RATE_LABEL[t.tone]}`)}">
      <span class="wk-ico">${t.icon}</span><span class="wk-name">${t.name}</span><span class="wk-tone">${RATE_LABEL[t.tone]}</span>
      <strong class="wk-big tnum">${t.big}</strong><span class="wk-vis">${t.vis}</span></li>`;
  const counts = lanes.map(l => `<span class="wk-cnt wk-cnt--${l.key}">${l.title} <b class="tnum">${l.list.length}</b></span>`).join('');
  return `<div class="wk-glance">
    <div class="wk-hero wk-hero--${mood}">
      <span class="wk-buddy" aria-hidden="true">${MB ? MB.mealBuddySVG(mood, { label: RATE_LABEL[mood] }) : ''}</span>
      <div><p class="eyebrow">이번 주 한눈에</p><strong class="wk-mood">${RATE_LABEL[mood]}</strong><div class="wk-cnts">${counts}</div></div>
    </div>
    <div class="wk-lanes" style="--lanes:${lanes.length}">${lanes.map(l => `<section class="wk-lane wk-lane--${l.key}" aria-label="${l.title}">
      <h3><span class="wk-lane-face" aria-hidden="true">${MB ? MB.mealBuddySVG(l.face, { size: 'mini' }) : ''}</span>${l.title}</h3>
      <ol>${l.list.map(tile).join('')}</ol></section>`).join('')}</div>
    <p class="wk-rule">기록에 적힌 숫자로만 자동 판정했어요(90%↑ 아주 좋음 · 75%↑ 좋음 · 60%↑ 보통 · 40%↑ 아쉬움). 체중은 주 3회, 취침은 자정 전을 기준으로 봅니다.</p>
  </div>`;
}
// 다음 주 할 일 카드: 문장 속 낱말로 아이콘만 고른다(문장은 그대로)
function nextIcon(t) {
  if (/zwift|라이딩|자전거/i.test(t)) return badge('bike');
  if (/러닝|달리|런/.test(t)) return badge('run');
  if (/수영|강습/.test(t)) return badge('swim');
  if (/취침|수면|잠/.test(t)) return `<span class="wk-ico">${wkIco('moon')}</span>`;
  if (/체중/.test(t)) return `<span class="wk-ico">${wkIco('scale')}</span>`;
  if (/식사|간식|아침|보급/.test(t)) return `<span class="wk-ico">${wkIco('cookie')}</span>`;
  return `<span class="wk-ico">${wkIco('plan')}</span>`;
}

/* ⑦ 주말 검토: 한눈에(자동 판정) → 다음 주 할 일 카드 → 원문 메모(접힘), 확인 필요 */
function review(model, st) {
  const r = model.review;
  const C = Cmp();
  const pending = st.unconfirmed.length ? `<div class="rv-pending"><p class="tl-sub">확인 필요</p><ul class="pa-list">${st.unconfirmed.map(w => `<li>${C ? C.statusChip(w.status, { sport: w.sport, title: w.text.slice(0, 50) }) : esc(w.text)}</li>`).join('')}</ul></div>` : '';
  const glance = weekGlance(model, st);
  if (!r || (!r.items.length && !r.notes.length)) return section('weekend-review', glance ? 'rv-card' : '', head('WEEKEND REVIEW', '주간 점검', 'weekend-review') + (glance || emptyState('"## 주말 검토" 구획에 관찰·해석·다음 주 조정이 적히면 이곳에 정리합니다.')) + pending);
  const kindOf = t => (/^(해석|판단|원인)\s*[:：]/.test(t) || /해석|때문|원인|으로 보임|것 같/.test(t) ? 'interp'
    : /^(다음\s*주|조정|유지|바꿀|변경할)\s*[:：]?/.test(t) || /다음\s*주|조정|유지할|바꿀/.test(t) ? 'next' : 'obs');
  const groups = { obs: [], interp: [], next: [] };
  r.items.forEach(i => groups[kindOf(i.text)].push(i.text.replace(/^(관찰|해석|판단|원인|다음\s*주|조정)\s*[:：]\s*/, '')));
  const list = (arr, cls) => `<ol class="${cls}">${arr.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
  const nextCards = groups.next.length ? `<div class="wk-next"><h3>다음 주 할 일</h3><ol>${groups.next.map((t, i) => `<li style="--t:${i}">${nextIcon(t)}<span>${esc(t.replace(/^(다음\s*주\s*)?(확인|할\s*일|조정)?\s*[:：]\s*/, ''))}</span></li>`).join('')}</ol></div>` : '';
  const raw = `<div class="rv-cols">
      <div><h3><span class="rv-k rv-obs">관찰</span>기록된 사실</h3>${groups.obs.length ? list(groups.obs, 'rv-obs-list') : '<p class="rv-none">관찰 항목 없음</p>'}</div>
      <div><h3><span class="rv-k rv-int">해석</span>연결해 본 의미</h3>${groups.interp.length ? list(groups.interp, 'rv-int-list') : '<p class="rv-none">해석 문장이 적혀 있지 않아요. 화면은 해석을 만들지 않습니다.</p>'}</div>
    </div>`;
  // 한눈에 칸이 있으면 원문 메모는 접어 두고, 없으면 예전처럼 펼친다
  return section('weekend-review', 'rv-card', `${head('WEEKEND REVIEW', esc(r.label), 'weekend-review')}
    ${glance}
    ${nextCards}
    ${glance ? `<details class="wk-raw"><summary>기록 메모 원문 보기 <small>관찰 ${groups.obs.length} · 해석 ${groups.interp.length}</small></summary>${r.notes.length ? `<p class="hl-intro">${r.notes.map(esc).join('<br>')}</p>` : ''}${raw}</details>` : `${r.notes.length ? `<p class="hl-intro">${r.notes.map(esc).join('<br>')}</p>` : ''}${raw}`}
    ${pending}`);
}

/* 그 밖의 구획: 내용을 잃지 않도록 그대로 */
function others(model) {
  return model.others.map((o, i) => section(`rp-other-${i}`, 'rp-other', `${head('NOTE', esc(o.label), `rp-other-${i}`)}
    ${o.notes.length ? `<p>${o.notes.map(esc).join('<br>')}</p>` : ''}${o.items.length ? `<ul class="rp-list">${o.items.map(it => `<li>${esc(it.text)}</li>`).join('')}</ul>` : ''}`)).join('');
}

/* ═════════════════════ 4. 그리기·움직임 ═════════════════════ */

/* ── 여러 주 body: "# " 줄(H1)마다 한 주. 맨 앞이 최신 주. H1이 하나 이하면 지금처럼 한 주로 그린다 ── */
export function splitWeeks(body) {
  const lines = String(body ?? '').split(/\r?\n/);
  const heads = lines.map((l, i) => (/^#\s/.test(l) ? i : -1)).filter(i => i >= 0);
  if (heads.length < 2) return [{ title: null, body: String(body ?? ''), latest: true }];
  const pre = lines.slice(0, heads[0]).join('\n').trim();
  return heads.map((h, k) => {
    const title = lines[h].replace(/^#\s+/, '').trim();
    let text = lines.slice(h + 1, k + 1 < heads.length ? heads[k + 1] : lines.length).join('\n');
    if (k === 0 && pre) text = `${pre}\n${text}`;
    const no = /(\d+)\s*주차/.exec(title);
    const period = /[·•]\s*([^()]+?)\s*(?:[(（]|$)/.exec(title)?.[1]?.trim() ?? null;
    return { title, body: text, latest: k === 0, weekNo: no ? Number(no[1]) : null, period, live: /진행\s*중/.test(title) };
  });
}

/* ── 공개용 집계: 상세 기록 body → 주간·월간·누적 숫자 ──
 * 완료(수행) 운동만 센다. 이동(전기자전거 출퇴근 등)은 빼고, 적힌 시간·거리만 더한다.
 * 공개 문서에는 이 숫자만 올라가고 문장·장소·시각은 올라가지 않는다. */
export const PUBLIC_KEYS = ['sessions', 'swimKm', 'bikeKm', 'runKm', 'minutes'];
const pad2 = n => String(n).padStart(2, '0');
const ymd = d => `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
const round = (v, k) => Math.round(v * 10 ** k) / 10 ** k;
function emptyTotals() { return { days: 0, sessions: 0, swimKm: 0, bikeKm: 0, runKm: 0, minutes: 0 }; }
function addDay(t, day) {
  t.days += 1;
  day.items.forEach(it => {
    if (it.kind !== 'workout' || !SPORTS.includes(it.sport) || !DONE.has(it.status)) return;
    t.sessions += 1;
    if (it.minutes != null) t.minutes += it.minutes;
    if (it.km != null && it.sport !== 'other') t[`${it.sport}Km`] += it.km;
  });
}
function pubTotals(t) {
  return { days: t.days, sessions: t.sessions, swimKm: round(t.swimKm, 3), bikeKm: round(t.bikeKm, 2), runKm: round(t.runKm, 2), minutes: Math.round(t.minutes) };
}
export function publicPeriods(body) {
  const weeks = new Map(), months = new Map(), total = emptyTotals();
  const fallbackYear = Number(todayKst().slice(0, 4));
  splitWeeks(body).forEach(w => {
    const year = Number(/(\d{4})\s*년/.exec(w.title ?? '')?.[1]) || fallbackYear;
    const model = parseBody(w.body);
    const firstMonth = model.days[0]?.month;
    model.days.forEach(day => {
      // 연말 주(12월 → 1월)는 1월 날짜를 다음 해로 본다
      const y = firstMonth === 12 && day.month === 1 ? year + 1 : year;
      const date = new Date(Date.UTC(y, day.month - 1, day.date));
      const monday = new Date(date); monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
      const wid = `w-${ymd(monday)}`, mid = `m-${y}-${pad2(day.month)}`;
      if (!weeks.has(wid)) weeks.set(wid, { id: wid, kind: 'week', start: ymd(monday), t: emptyTotals() });
      if (!months.has(mid)) months.set(mid, { id: mid, kind: 'month', start: `${y}-${pad2(day.month)}-01`, t: emptyTotals() });
      addDay(weeks.get(wid).t, day); addDay(months.get(mid).t, day); addDay(total, day);
    });
  });
  const out = m => [...m.values()].map(p => ({ id: p.id, kind: p.kind, start: p.start, ...pubTotals(p.t) })).sort((a, b) => a.start.localeCompare(b.start));
  return { weeks: out(weeks), months: out(months), total: pubTotals(total) };
}

const WEEK_KEY = 'report-week';
function pickWeek(weeks) {
  const fromHash = /(?:^|[#&])week=(\d+)/.exec(location.hash)?.[1];
  if (fromHash) {
    const i = weeks.findIndex(w => String(w.weekNo) === fromHash);
    if (i >= 0) return i;
  }
  let saved = null;
  try { saved = sessionStorage.getItem(WEEK_KEY); } catch { /* 저장소를 못 쓰면 최신 주 */ }
  const i = weeks.findIndex(w => w.title === saved);
  return i >= 0 ? i : 0;
}

// 주차 선택: 주차명·기간·진행 중 + 적힌 운동 시간만 더한 미니 막대
function weekPicker(weeks, current) {
  const totals = weeks.map(w => summarize(parseBody(w.body)).totalMin);
  const max = Math.max(...totals, 1);
  return `<nav class="wk-picker" aria-label="주차 선택"><p class="wk-label">주차</p><div class="wk-list">${weeks.map((w, i) => {
    const name = w.weekNo != null ? `${w.weekNo}주차` : w.title;
    const total = totals[i];
    return `<button type="button" class="wk-chip${i === current ? ' is-on' : ''}" data-week="${i}" aria-pressed="${i === current}" title="${esc(w.title)}">
      <span class="wk-top"><b>${esc(name)}</b>${w.live ? '<span class="wk-live">진행 중</span>' : w.latest ? '<span class="wk-live is-latest">최신</span>' : ''}</span>
      ${w.period ? `<small class="wk-period">${esc(w.period)}</small>` : ''}
      <span class="wk-meter"><span class="wk-bar" aria-hidden="true"><i style="--p:${(total / max).toFixed(3)}"></i></span><small class="tnum">${total ? dur(Math.round(total)) : '–'}</small></span>
    </button>`;
  }).join('')}</div></nav>`;
}

function renderWeek(container, week, picker) {
  stopScenes(container);
  const model = parseBody(week.body);
  const st = summarize(model);
  container.innerHTML = [
    picker,
    headline(model, st, week.latest),
    planActual(model, st),
    training(model, st),
    timeline(model),
    meals(model),
    recovery(model),
    review(model, st),
    others(model),
  ].join('');
  container.hidden = false;
  hydrate(container, model, st, week.latest);
  return { model, summary: st, period: periodLabel(model), week };
}

/**
 * 상세 기록을 그린다. 여러 주가 담긴 body면 주차 선택 칩을 헤드라인 위에 두고, 고르면 그 주로 다시 그린다.
 * opts.onRender(result): 처음 그릴 때와 주를 바꿀 때마다 불린다(부제·탐색 갱신용).
 */
export function renderReport(container, body, opts = {}) {
  // opts.today(YYYY-MM-DD): 오늘 열 강조·아직 안 온 날 판정 기준(미리보기에서 바꿀 수 있음)
  reportToday = /^\d{4}-\d{2}-\d{2}$/.test(opts.today || '') ? opts.today : todayKst();
  const weeks = splitWeeks(body);
  const multi = weeks.length > 1;
  let current = multi ? pickWeek(weeks) : 0;
  const draw = () => {
    const result = renderWeek(container, weeks[current], multi ? weekPicker(weeks, current) : '');
    result.weeks = weeks;
    // 좁은 화면에서 칩 줄이 가로로 넘치면 고른 칩이 보이도록 옮긴다
    const list = container.querySelector('.wk-list');
    const on = list?.querySelector('.wk-chip.is-on');
    if (list && on && list.scrollWidth > list.clientWidth) list.scrollLeft = Math.max(0, on.offsetLeft - 8);
    opts.onRender?.(result);
    return result;
  };
  if (multi && !container.dataset.weekBound) {
    container.dataset.weekBound = '1';
    container.addEventListener('click', e => {
      const btn = e.target.closest('.wk-chip');
      if (!btn || !container.contains(btn)) return;
      container.__weekSelect?.(Number(btn.dataset.week));
    });
  }
  // 같은 컨테이너에 다시 그릴 때(로그인 재확인 등) 최신 body의 선택 함수로 바꿔 끼운다
  container.__weekSelect = multi ? (i => {
    if (i === current || !weeks[i]) return;
    current = i;
    try { sessionStorage.setItem(WEEK_KEY, weeks[i].title); } catch { /* 무시 */ }
    // #week=N 으로 들어왔다면 주소도 고른 주로 맞춘다(새로 고침 시 해시가 우선하므로)
    if (/(?:^|[#&])week=\d+/.test(location.hash) && weeks[i].weekNo != null) history.replaceState(null, '', `#week=${weeks[i].weekNo}`);
    draw();
    container.querySelector(`.wk-chip[data-week="${i}"]`)?.focus({ preventScroll: true });
  }) : null;
  return draw();
}

function hydrate(root, model, st, latestWeek = true) {
  const C = Cmp();
  // 식단 사진 썸네일을 못 불러오면(권한·삭제 등) 카메라 아이콘 틀로 되돌린다
  root.querySelectorAll('.ml-photo img').forEach(img => img.addEventListener('error', () => { img.closest('.ml-photo')?.classList.remove('has-thumb'); img.remove(); }, { once: true }));
  // 누적 막대(SVG)
  const stack = root.querySelector('[data-stack]');
  if (stack && C) mountTrainingChart(stack, model, st);
  // 수면 밴드·체중 스파크라인
  if (C) {
    const { sleepRows, weights } = recoveryData(model);
    const band = root.querySelector('[data-sleep]');
    if (band) C.sleepBand(band, sleepRows);
    const spark = root.querySelector('[data-spark]');
    if (spark) C.sparkline(spark, weights, { unit: 'kg', label: '체중', color: 'var(--weight)', width: 240, height: 64 });
  }
  // 링 채움·카운트업
  root.querySelectorAll('.hl-rings').forEach(el => C?.reveal(el.parentElement));
  root.querySelectorAll('.rp-section').forEach(el => countIn(el));
  // 종목을 누르면 펼치는 장면 + 헤드라인 철인3종 장면
  const SS = window.SportScenes;
  const tri = root.querySelector('.hl-scene');
  if (tri && SS) {
    const m = { swim: st.bySport.swim.minutes, bike: st.bySport.bike.minutes, run: st.bySport.run.minutes };
    mountScene(tri, el => SS.renderTriathlonScene(el, st.hasPlanStates && st.planned
      ? { minutes: m, planned: st.planned, done: st.done }
      : { minutes: m, decorative: true }));
  }
  bindSportScenes(root, model, st, latestWeek);
  bindMeals(root);
  // 섹션 등장 순서 + dashboard.css의 .anim.in 진입 효과(링 목록 막대 등)
  const sections = root.querySelectorAll('.rp-section');
  sections.forEach(el => el.classList.add('anim'));
  requestAnimationFrame(() => requestAnimationFrame(() => sections.forEach(el => el.classList.add('in'))));
  if (window.FX) window.FX.reveal(sections, { stagger: 60, y: 12 });
  // 모든 계획 세션을 수행했을 때만 1회 축하(계획 상태가 적힌 경우에 한함)
  const ring = root.querySelector('.hl-rings');
  if (ring && st.hasPlanStates && st.planned && st.done === st.planned && !reducedMotion() && window.FX && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver(entries => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      setTimeout(() => { window.FX.glowRing(ring.parentElement, { color: 'mint' }); window.FX.celebrate(ring, { size: 'small' }); }, 1100);
    }, { threshold: 0.6 });
    io.observe(ring);
  }
}
