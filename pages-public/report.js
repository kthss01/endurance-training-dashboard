// 상세 기록(privateDashboard/latest의 문자열 body)을 섹션 컴포넌트로 그린다.
//
// ■ body 구조(Codex 쪽 기준, 바꾸지 않음)
//   - "## 제목" 줄로 구획을 나눈다. 제목이 "12월 6일 (토)"처럼 날짜로 시작하면 하루 기록이다.
//   - "• " 줄은 항목, 그 밖의 줄은 문단이다. 하루 기록 안의 "• 식사: …"는 식단이다.
//   - "주말 검토"·"점검"이 들어간 제목은 주말 검토 구획이다.
// ■ 원칙
//   - 화면 쪽에서 글자를 읽어 변환만 한다. 적혀 있지 않은 값은 만들지 않는다(미확인·– 로 표시).
//   - 상태(완료·변경·미실시·미확인·후보…)는 줄에 적힌 낱말로만 정한다. 실측값(시간·거리)이 있으면 "완료"로 본다.
//   - 해석·평가 낱말이 없으면 판정하지 않는다(평가를 적지 않은 끼니는 좋았던 음식에 넣지 않는다).
//   - 모든 본문 글자는 esc()로 이스케이프해 넣는다.

import { esc, dur, countIn, mountScene, stopScenes, reducedMotion, todayKst } from './views.js';
import { stripRaces } from './race.js';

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
    const c = take(/(?<![\d:])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])(?:\s*(?:(?:쯤|경)에?|에)(?![가-힣]))?/); // 조사만 지운다("22:40 에이드"의 '에'는 음식 이름)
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

// "07:35 아침 · 카레, 어묵국 08:07 간식 · 과자"처럼 시각이 끼니보다 앞에 오는 줄. 첫 끼니 앞의 설명은 음식으로 읽지 않는다
const RE_TIME_SLOT = new RegExp(`(?<![\\d:–~-])((?:[01]?\\d|2[0-3]):[0-5]\\d)\\s+(${SLOT_WORDS})\\s*·\\s*`, 'g');
const RE_REMARK = /\s*[(（](?![^)）]*(?:좋음|보통|아쉬움|나쁨))[^)）]*[)）]/g;

function mealsOf(text) {
  let body = text.replace(/^(?:식사|식단)\s*[:：]\s*/, '');
  const marks = [...body.matchAll(RE_TIME_SLOT)];
  if (marks.length) {
    return marks.map((k, i) => {
      const raw = body.slice(k.index, marks[i + 1]?.index).trim();
      const foods = body.slice(k.index + k[0].length, marks[i + 1]?.index).replace(RE_REMARK, ' ').trim();
      return { ...parseMeal(k[2], `${k[1]} ${foods}`), text: raw };
    });
  }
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
  // "취침~기상 23:40–06:50": 앞이 취침, 뒤가 기상. 이어 적은 낮잠 구간은 원문에만 남긴다
  const span = /(?:취침|잠듦)\s*[~–—-]\s*기상\s*[:：]?\s*/.exec(text);
  const range = span && RE_RANGE.exec(text.slice(span.index + span[0].length));
  const paired = range && range.index === 0;
  const bed = paired ? toMin(range[1], range[2]) : pick(/(?:취침|잠듦|잠자리)\D{0,6}?([01]?\d|2[0-3]):([0-5]\d)/);
  const wake = paired ? toMin(range[3], range[4]) : pick(/기상\D{0,6}?([01]?\d|2[0-3]):([0-5]\d)/);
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

/* ④·⑤·⑥ 공통 뼈대: 요일 일곱 기둥.
 * 시간표·식탁·수면이 모두 같은 자리에 월~일을 세운다(평일 5칸 | 주말 2칸). 스타일은 daily.css.
 * - 아직 안 온 날(아직)과 지났는데 기록이 없는 날(기록 없음)을 구분한다.
 * - 지난 주인데 평일(또는 주말) 기록이 통째로 없으면 그 묶음은 그리지 않는다. */
const SUN_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const RISE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 17a6 6 0 0 1 12 0z" fill="currentColor"/><path d="M2.5 17h19M12 5v3M4.6 9.6l2 2M19.4 9.6l-2 2M7 20.5h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>';
const MOON_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.6A8.4 8.4 0 0 1 9.4 4 8.4 8.4 0 1 0 20 14.6Z" fill="currentColor"/></svg>';
const DUSK_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 14a6 6 0 0 1 12 0z" fill="currentColor"/><path d="M2.5 14h19M5.5 17.5h13M8.5 21h7" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const WEEK_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const PEN_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 19.5l1-4.2L16 4.8a1.8 1.8 0 0 1 2.6 0l.6.6a1.8 1.8 0 0 1 0 2.6L8.7 18.5Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>';
const fmtMin = v => { const m = Math.round(v); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`; };
const dayDone = day => day.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport) && DONE.has(i.status));

const WD = ['월', '화', '수', '목', '금', '토', '일'];
// 날짜 → 일 번호. 기록에는 연도가 없으므로 오늘에서 6개월 안쪽으로 가까운 해로 본다(12월↔1월)
function dayNo(month, date) {
  const [y, m] = (reportToday || todayKst()).split('-').map(Number);
  const year = month - m > 6 ? y - 1 : m - month > 6 ? y + 1 : y;
  return Math.round(Date.UTC(year, month - 1, date) / 864e5);
}
function weekFrames(model) {
  const [ty, tm, td] = (reportToday || todayKst()).split('-').map(Number);
  const now = Math.round(Date.UTC(ty, tm - 1, td) / 864e5);
  const weeks = new Map();
  model.days.forEach(d => {
    const no = dayNo(d.month, d.date);
    const idx = d.weekday ? WD.indexOf(d.weekday) : (new Date(no * 864e5).getUTCDay() + 6) % 7;
    const slots = weeks.get(no - idx) || weeks.set(no - idx, []).get(no - idx);
    // 같은 날짜 구획이 둘이면 한 칸에 합친다
    slots[idx] = slots[idx] ? { ...slots[idx], items: [...slots[idx].items, ...d.items], notes: [...slots[idx].notes, ...d.notes] } : d;
  });
  const frames = [...weeks.entries()].sort((a, b) => a[0] - b[0]).map(([monday, slots]) => {
    const all = WD.map((wd, idx) => {
      const day = new Date((monday + idx) * 864e5);
      return { wd, idx, we: idx > 4, d: slots[idx] ?? null, when: Math.sign(monday + idx - now), month: day.getUTCMonth() + 1, date: day.getUTCDate() };
    });
    const keep = we => all.some(c => c.we === we && (c.d || c.when >= 0));
    const cols = all.filter(c => keep(c.we));
    const wk = cols.filter(c => !c.we).length, we = cols.length - wk;
    // 1번 칸은 이름 자리, 평일과 주말 사이에 좁은 틈 한 칸
    cols.forEach((c, k) => { c.at = k + 2 + (c.we && wk ? 1 : 0); });
    const tpl = ['var(--ax)', wk ? `repeat(${wk},minmax(0,var(--col)))` : '', wk && we ? 'var(--gap)' : '', we ? `repeat(${we},minmax(0,var(--col)))` : ''].filter(Boolean).join(' ');
    return { all, cols, wk, we, tpl };
  });
  // 그날 밤의 취침은 다음 날(기상일) 기록에 적힌다 → 다음 날 칸을 이어 둔다
  const flat = frames.flatMap(f => f.all);
  flat.forEach((c, k) => { c.next = flat[k + 1]?.d && (c.idx < 6 || flat[k + 1].idx === 0) ? flat[k + 1].d : null; });
  return frames;
}
const frameName = f => `${f.cols[0].month}.${f.cols[0].date}–${f.cols.at(-1).month}.${f.cols.at(-1).date}`;
const colCls = c => `${c.we ? ' is-we' : ''}${c.when === 0 ? ' is-today' : ''}${c.when > 0 ? ' is-future' : ''}${c.d ? '' : ' is-none'}`;
// 기록이 없는 칸의 말: 아직 안 온 날 / 오늘 / 지난 날
const noneWord = c => (c.when > 0 ? '아직' : c.when === 0 ? '오늘' : '기록 없음');

// 평일·주말 이름표 + 주말 바탕. stat(cols) → 묶음 옆에 붙일 짧은 값
function groupTags(f, stat) {
  return [[false, f.wk], [true, f.we]].filter(([, n]) => n).map(([we, n]) => {
    const list = f.cols.filter(c => c.we === we);
    const at = `${list[0].at} / span ${n}`;
    return `${we ? `<div class="dg-webox" style="grid-column:${at}" aria-hidden="true"></div>` : ''}<div class="dg-grp${we ? ' is-we' : ''}" style="grid-column:${at}">${we ? SUN_ICO : WEEK_ICO}<b>${we ? '주말' : '평일'}</b>${stat ? `<small class="tnum">${stat(list)}</small>` : ''}</div>`;
  }).join('');
}
// 요일 머리. 기록이 있는 날은 버튼: 누르면 아래에 그날 원문이 펼쳐진다
function dayHead(c, panelId, sub, label) {
  const inner = `<b>${c.wd}</b><small class="tnum">${c.when === 0 ? '오늘' : `${c.month}.${c.date}`}</small>${sub ? `<span class="dg-sub tnum">${sub}</span>` : ''}`;
  if (!c.d || !panelId) return `<div class="dg-day${colCls(c)}" style="--at:${c.at}">${inner}</div>`;
  return `<button type="button" class="dg-day${colCls(c)}" style="--at:${c.at}" aria-expanded="false" aria-controls="${panelId}" aria-label="${esc(`${dayLong(c.d)} ${label}`)}">${inner}<i class="dg-caret" aria-hidden="true"></i></button>`;
}
// 무엇을 적으면 채워지는지 한 줄(빈 곳이 있을 때만)
const hint = (what, example, tail) => `<p class="dg-hint">${PEN_ICO}<span>${what} <code>${esc(example)}</code> ${tail}</span></p>`;

/* ④ 일간 타임라인 = 주간 시간표. 세로가 하루(위 아침 → 아래 밤), 가로가 요일.
 * - 시각이 적힌 것만 시간표에 놓는다. 시각이 없는 기록은 아래 "시각 없음" 줄에 모은다.
 * - 시작 시각과 운동 시간만 적혔으면 길이는 계산값이다: 아래 끝을 흐리게 그려 구분한다.
 * - 새벽 4시 전 기록은 전날 밤으로 본다. 취침은 기상일 기록에 적히므로 전날 칸 아래에 그린다. */
const LATE_TO = 4 * 60;
const lateUp = m => (m < LATE_TO ? m + 1440 : m);
const BANDS = [
  { key: 'am', label: '아침', note: '10시 전', to: 600, ico: RISE_ICO },
  { key: 'noon', label: '낮', note: '10–17시', to: 1020, ico: SUN_ICO },
  { key: 'pm', label: '저녁', note: '17–21시', to: 1260, ico: DUSK_ICO },
  { key: 'night', label: '밤', note: '21시 뒤', to: Infinity, ico: MOON_ICO },
];
const BOWL_ICO = '<svg class="cmp-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 11.5h17a8.5 8.5 0 0 1-17 0Z"/><path d="M8 20.5h8M9 8.5c0-1.5 1-1.5 1-3M13 8.5c0-1.5 1-1.5 1-3"/></svg>';
const workName = i => (i.sport === 'other' && i.sub ? i.sub : LABEL[i.sport]);
const workIcon = (sport, sub) => Cmp()?.sportIcon(sport, sub, { label: false }) ?? '';
const ST_OFF = { planned: '예정', missed: '미실시', unconfirmed: '미확인', unrecorded: '미기록', changed: '변경', 'cand-done': '후보 수행' };

// 하루 기록 → 시간표 조각. s·e는 분(자정 넘김은 1440을 더함), e가 null이면 길이를 모름
function dayPieces(c) {
  const out = [], loose = [];
  c.d?.items.forEach(i => {
    if (i.kind === 'meal') {
      i.meals.filter(m => !m.missing && !m.skipped).forEach(m => (m.time != null ? out.push({ type: 'meal', s: lateUp(m.time), e: null, m }) : loose.push({ type: 'meal', m })));
      return;
    }
    if (['sleep', 'weight'].includes(i.kind) || i.status === 'cand-skip' || i.status === 'rest') return;
    const type = i.kind === 'workout' ? 'work' : i.kind === 'move' ? 'move' : 'pin';
    if (i.start == null) { if (type !== 'pin') loose.push({ type, i }); return; }
    const s = lateUp(i.start);
    let e = null, calc = false;
    if (i.end != null) { const len = (i.end - i.start + 1440) % 1440; if (len && len <= 12 * 60) e = s + len; }
    else if (type === 'work' && i.minutes && DONE.has(i.status)) { e = s + i.minutes; calc = true; }
    out.push({ type, s, e, calc, i });
  });
  return { timed: out.sort((a, b) => a.s - b.s), loose };
}
// 같은 시간대에 겹치는 막대는 나란히 나눈다(달력과 같은 방식). 몇 분 겹치는 것은 그대로 둔다
function layLanes(list) {
  const MIN = 40, SLACK = 8;
  let group = [], end = -1;
  const close = () => { const n = Math.max(0, ...group.map(x => x.lane)) + 1; const g = group; group.forEach(x => { x.of = n; x.group = g; }); group = []; end = -1; };
  list.forEach(x => {
    x.v = Math.max(x.e ?? 0, x.s + MIN);
    if (group.length && x.s >= end - SLACK) close();
    const used = new Set(group.filter(y => y.v - SLACK > x.s).map(y => y.lane));
    x.lane = 0;
    while (used.has(x.lane)) x.lane += 1;
    group.push(x);
    end = Math.max(end, x.v);
  });
  close();
}
const pieceTime = p => (p.s == null ? '시각 안 적힘' : `${hhmm(p.s % 1440)}${p.e != null && !p.calc ? `–${hhmm(p.e % 1440)}` : ''}`);
// 말풍선에 넣을 글: 시각 · 이름(원문) · 덧붙임
function pieceTip(c, p) {
  if (p.type === 'meal') {
    const foods = mealName(p.m);
    return { head: `${pieceTime(p)} ${p.m.slot === '식사' ? '식사' : p.m.slot}`, body: foods, note: p.m.rating ? `평가 ${RATE_LABEL[p.m.rating]}` : '' };
  }
  const st = p.type === 'work' ? ST_OFF[p.i.status] : '';
  return { head: `${pieceTime(p)} ${p.type === 'work' ? workName(p.i) : p.type === 'move' ? '이동' : ''}`.trim(), body: stripClock(p.i.text), note: [st, p.calc ? '끝 시각은 적힌 운동 시간으로 계산' : ''].filter(Boolean).join(' · ') };
}
function pieceHTML(c, p, span) {
  const tip = pieceTip(c, p);
  const attrs = `type="button" tabindex="-1" data-col="${c.idx}" data-head="${esc(tip.head)}" data-body="${esc(tip.body)}" data-note="${esc(tip.note)}" aria-label="${esc([`${c.wd}요일`, tip.head, tip.body, tip.note].filter(Boolean).join(' · '))}"`;
  const t = p.s != null && span ? `--s:${p.s};--t:${((p.s - span.from) / (span.to - span.from)).toFixed(3)};` : '';
  if (p.type === 'meal') return `<button ${attrs} class="tt-it is-meal${isNightSnack(p.m) ? ' is-night' : ''}" style="${t}--dx:${p.dx || 0}">${mealStamp(p.m)}</button>`;
  if (p.type === 'pin') return `<button ${attrs} class="tt-it is-pin" style="${t}"><i></i></button>`;
  const work = p.type === 'work';
  const st = work ? p.i.status || 'none' : 'move';
  const mark = st === 'missed' ? '<i class="tt-x" aria-hidden="true"></i>' : ['unconfirmed', 'unrecorded'].includes(st) ? '<i class="tt-q" aria-hidden="true">?</i>' : '';
  const ico = work ? workIcon(p.i.sport, p.i.sub) : workIcon('commute', p.i.text);
  const len = work && DONE.has(st) && p.i.minutes ? `<small class="tnum">${fmtMin(p.i.minutes)}</small>` : '';
  const shape = `${p.s == null ? 'is-chip' : p.e == null ? 'is-point' : p.calc ? 'is-bar is-calc' : 'is-bar'}${p.wide ? ' is-wide' : ''}${p.of > 1 ? ' is-split' : ''}${p.e - p.s >= 80 ? ' is-tall' : ''}`;
  return `<button ${attrs} class="tt-it ${shape} ${work ? `cmp-sp-${p.i.sport}` : 'is-move'} st-${st}" style="${t}${p.e != null ? `--e:${p.e};` : ''}--l:${p.lane || 0};--n:${p.of || 1}"><span class="tt-in">${ico}<span class="tt-lbl">${esc(work ? workName(p.i) : '이동')}${len}</span></span>${mark}</button>`;
}

// 언제 운동했나: 완료 운동을 시간대별로 모은 배지 줄(시작 시각 기준)
function whenBoard(list) {
  const done = list.flatMap(({ timed, loose }) => [...timed, ...loose]).filter(p => p.type === 'work' && DONE.has(p.i.status));
  if (!done.length) return '';
  const order = p => SPORTS.indexOf(p.i.sport);
  const cell = (key, label, note, ico, ps) => {
    const names = SPORTS.map(s => { const n = ps.filter(p => p.i.sport === s).length; return n ? `${LABEL[s]} ${n}` : ''; }).filter(Boolean).join(', ');
    return `<li class="tt-when is-${key}${ps.length ? '' : ' is-zero'}" aria-label="${esc(`${label}(${note}) 완료 운동 ${ps.length}번${names ? `: ${names}` : ''}`)}">
      <span class="tt-when-ico">${ico}</span><b>${label}</b><strong class="tnum">${ps.length}<small>번</small></strong>
      <span class="tt-when-bs" aria-hidden="true">${ps.sort((a, b) => order(a) - order(b)).map((p, k) => `<i style="--k:${k}">${badge(p.i.sport, p.i.sub, 'sm')}</i>`).join('')}</span></li>`;
  };
  let lo = 0;
  const cells = BANDS.map(b => {
    const ps = done.filter(p => p.s != null && p.s >= lo && p.s < b.to);
    lo = b.to;
    return b.key === 'night' && !ps.length ? '' : cell(b.key, b.label, b.note, b.ico, ps);
  }).filter(Boolean);
  const none = done.filter(p => p.s == null);
  if (none.length) cells.push(cell('none', '시각 없음', '시각이 안 적힘', Cmp()?.icon('q') ?? '?', none));
  return `<ul class="tt-whens is-n${cells.length}" aria-label="시간대별 완료 운동">${cells.join('')}</ul>`;
}

function dayLog(c, id) {
  const kindIco = i => (i.kind === 'workout' ? badge(i.sport, i.sub, 'sm') : i.kind === 'move' ? badge('commute', i.text, 'sm') : `<span class="tt-k is-${i.kind}" aria-hidden="true">${i.kind === 'sleep' ? MOON_ICO : i.kind === 'meal' ? BOWL_ICO : i.kind === 'weight' ? wkIco('scale') : '<i></i>'}</span>`);
  const row = i => {
    const st = i.kind === 'workout' && i.status && i.status !== 'done' ? PA_LABEL[i.status] : '';
    return `<li>${kindIco(i)}<span class="tt-log-t tnum">${i.start != null && i.kind !== 'meal' ? `${hhmm(i.start)}${i.end != null ? `–${hhmm(i.end)}` : ''}` : ''}</span><span>${esc(i.kind === 'sleep' || i.kind === 'meal' ? i.text : stripClock(i.text))}${st ? ` <em class="tt-log-st st-${i.status}">${st}</em>` : ''}</span></li>`;
  };
  const by = c.d.items.slice().sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4));
  return `<div class="dg-panel" id="${id}" hidden><h3>${esc(dayLong(c.d))} 기록</h3><ol class="tt-log">${by.map(row).join('')}</ol>${c.d.notes.length ? `<p class="tt-notes">${c.d.notes.map(esc).join('<br>')}</p>` : ''}</div>`;
}

function timetable(f, no) {
  const days = f.cols.map(c => ({ c, ...dayPieces(c), sleep: sleepOfDay(c.d), bed: sleepOfDay(c.next).bed }));
  const timed = days.flatMap(x => x.timed);
  const bedAt = b => (b == null ? null : b >= 720 ? b : b + 1440);
  const wakes = days.map(x => x.sleep.wake).filter(v => v != null), beds = days.map(x => bedAt(x.bed)).filter(v => v != null);
  const hasGrid = timed.length + wakes.length + beds.length > 0;
  // 세로 축: 적힌 시각이 모두 들어가게 정시로 맞춘다(기상 글자 자리만큼 위를 비움)
  const lo = Math.min(6 * 60, ...timed.map(p => p.s), ...wakes.map(w => w - 45)), hi = Math.max(23 * 60, ...timed.map(p => (p.e ?? p.s + 30)), ...beds.map(b => b + 45));
  const span = { from: Math.max(0, Math.floor(lo / 60) * 60), to: Math.ceil(hi / 60) * 60 };
  const seen = new Set();
  const body = days.map(({ c, timed: ps, sleep, bed }) => {
    layLanes(ps.filter(p => p.type === 'work' || p.type === 'move'));
    let last = -99, dx = 0;
    ps.filter(p => p.type === 'meal').forEach(p => { dx = p.s - last < 45 ? (dx ? 0 : 1) : 0; p.dx = dx; last = p.s; });
    ps.forEach(p => { if (p.type === 'work') { seen.add(p.i.status === 'missed' ? 'missed' : p.i.status === 'planned' ? 'planned' : 'done'); if (p.calc) seen.add('calc'); if (p.e == null && DONE.has(p.i.status)) seen.add('point'); } else seen.add(p.type); });
    // 식사 스티커(지름 약 50분)와 높이가 겹치지 않는 막대는 칸 너비를 다 쓴다
    const ms = ps.filter(p => p.type === 'meal');
    const hit = p => ms.some(m => m.s + 27 > p.s && m.s - 27 < (p.e ?? p.s + 45));
    ps.filter(p => p.group).forEach(p => { p.wide = !p.group.some(hit); });
    const night = bedAt(bed);
    // 좁은 화면에서 기상·취침 글자가 식사 스티커에 가리면 글자를 칸 안쪽으로 민다
    const upWake = ms.some(m => m.s < sleep.wake + 27) ? ' is-away' : '', upBed = night != null && ms.some(m => m.s + 27 > night) ? ' is-away' : '';
    if (sleep.wake != null || night != null) seen.add('sleep');
    const zz = `${sleep.wake != null && sleep.wake > span.from ? `<div class="tt-sleep is-wake${upWake}" style="--s:${span.from};--e:${sleep.wake};--t:0" title="기상 ${hhmm(sleep.wake)}"><span class="tnum">${RISE_ICO}${hhmm(sleep.wake)}</span></div>` : ''}${night != null ? `<div class="tt-sleep is-bed${upBed}" style="--s:${night};--e:${span.to};--t:1" title="취침 ${hhmm(night % 1440)}(다음 날 기록에 적힌 값)"><span class="tnum">${MOON_ICO}${hhmm(night % 1440)}</span></div>` : ''}`;
    return `<div class="tt-col${colCls(c)}" style="--at:${c.at}">${c.d ? zz + ps.map(p => pieceHTML(c, p, span)).join('') : `<span class="dg-none">${noneWord(c)}</span>`}</div>`;
  }).join('');
  const bands = [];
  let at = span.from;
  BANDS.forEach(b => { const to = Math.min(b.to, span.to); if (to > at) { bands.push(`<div class="tt-band is-${b.key}" style="--s:${at};--e:${to}"><span>${b.ico}<b>${b.label}</b></span></div>`); at = to; } });
  const hours = [];
  for (let t = Math.ceil(span.from / 180) * 180; t <= span.to; t += 180) hours.push(`<span style="--s:${t}">${(t / 60) % 24}<small>시</small></span>`);
  const sub = c => {
    if (!c.d) return '';
    const ws = dayDone(c.d), min = ws.reduce((t, w) => t + (w.minutes || 0), 0);
    return ws.length ? (min ? fmtMin(min) : `${ws.length}번`) : c.d.items.some(i => i.status === 'rest') ? '쉼' : '';
  };
  const say = c => { const ws = dayDone(c.d); return `완료 운동 ${ws.length}번, 기록 원문 펼치기`; };
  const stat = list => { const ws = list.filter(c => c.d).flatMap(c => dayDone(c.d)); const min = ws.reduce((t, w) => t + (w.minutes || 0), 0); return ws.length ? `운동 ${ws.length}번${min ? ` · ${fmtMin(min)}` : ''}` : ''; };
  const looseRow = days.some(x => x.loose.length) ? `<div class="tt-loose-name">${Cmp()?.icon('q') ?? ''}<span>시각<br>없음</span></div>${days.map(({ c, loose }) => {
    const meals = loose.filter(p => p.type === 'meal').length;
    return `<div class="tt-loose${colCls(c)}" style="--at:${c.at}">${loose.filter(p => p.type !== 'meal').map(p => pieceHTML(c, p)).join('')}${meals ? `<a class="tt-meals" href="#meal-records" aria-label="${c.wd}요일 시각 없는 식사 ${meals}번, 식단으로 이동" title="시각이 안 적힌 식사 ${meals}번">${BOWL_ICO}<b class="tnum">${meals}</b></a>` : ''}</div>`;
  }).join('')}` : '';
  const pid = c => `tl-day-${no}-${c.idx}`;
  const LEG = [['done', '완료한 운동'], ['calc', '아래가 흐림 = 끝 시각은 계산값'], ['point', '둥근 칸 = 시작만 적힘'], ['planned', '예정'], ['missed', '미실시'], ['move', '이동'], ['meal', '식사'], ['pin', '도착·메모'], ['sleep', '잠']];
  const legend = `<p class="tt-legend">${LEG.filter(([k]) => seen.has(k)).map(([k, l]) => `<span><i class="lg-${k}"></i>${l}</span>`).join('')}</p>`;
  const untimed = days.flatMap(x => x.loose).filter(p => p.type === 'work').length;
  return `${whenBoard(days)}
    <div class="dg-week tt${hasGrid ? '' : ' no-grid'}" data-anim style="--cols:${f.tpl};--from:${span.from};--to:${span.to}" role="group" aria-label="요일별 시간표. 세로는 하루, 가로는 요일. 화살표 키로 칸을 옮길 수 있습니다.">
      ${groupTags(f, stat)}${f.cols.map(c => dayHead(c, pid(c), sub(c), c.d ? say(c) : '')).join('')}
      ${hasGrid ? `<div class="tt-bands" aria-hidden="true">${bands.join('')}</div><div class="tt-hours tnum" aria-hidden="true">${hours.join('')}</div>${body}<div class="tt-sweep" aria-hidden="true"></div>` : ''}
      ${looseRow}
      <div class="dg-tip" role="status" hidden></div>
    </div>
    ${hasGrid ? legend : ''}
    ${untimed ? hint(`시각이 없는 운동 ${untimed}번 →`, '07:00–08:00 수영', '처럼 적으면 시간표에 놓여요.') : ''}
    ${f.cols.filter(c => c.d).map(c => dayLog(c, pid(c))).join('')}`;
}
function timeline(model) {
  if (!model.days.length) return section('daily-records', '', head('DAILY', '일간 타임라인', 'daily-records') + emptyState('날짜(예: 12월 6일)로 시작하는 기록이 들어오면 요일별 시간표를 그립니다.'));
  const frames = weekFrames(model);
  return section('daily-records', 'dg-section', `${head('DAILY', '일간 타임라인', 'daily-records', '<span class="dg-tapnote">요일을 누르면 기록 원문</span>')}
    ${frames.map((f, k) => `${frames.length > 1 ? `<p class="tl-sub">${frameName(f)}</p>` : ''}${timetable(f, k)}`).join('')}`);
}

/* ⑤ 식단: 시각은 시간표가, 무엇을 먹었는지는 요일 식탁이 맡는다.
 * - 좋았던 것·아쉬웠던 것은 기록에 적힌 평가만 쓴다. 평가가 없는 끼니는 어느 쪽에도 넣지 않는다.
 * - 보급 게이지는 시간당 g이 적혔거나, 탄수화물 g과 연결된 운동 시간이 모두 있을 때만(계산값 표시). */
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

const NIGHT_FROM = 21 * 60, NIGHT_TO = 5 * 60;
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
const foodKey = f => f.replace(/^식사\s+/, '').replace(/\s*\d+(?:\.\d+)?\s*(?:개|잔|컵|병|캔|봉지?|장|조각|그릇|ml|mL|g|kg|인분)?(?:\s*추가)?$/, '').trim() || f;
/* ── 식단 화면: 맛 돌아보기(좋았던 것·아쉬웠던 것) → 한 주 식탁(요일 × 끼니) → 요일을 누르면 메뉴판 ── */
const ROW_ETC = '간식·보급';
const MEAL_ROWS = [...MAIN_SLOTS, ROW_ETC];
const RATE_GROUP = { great: 'good', good: 'good', okay: 'okay', meh: 'bad', bad: 'bad' };
// 평가 얼굴: 색과 함께 눈·입 모양으로도 구분한다
const FACE = {
  great: ['#159A6B', '<path d="M5.6 9.4c.5-1.5 2.3-1.5 2.8 0M11.6 9.4c.5-1.5 2.3-1.5 2.8 0"/><path d="M5.8 12c.7 3.6 7.7 3.6 8.4 0z" fill="#fff"/>'],
  good: ['#3BB88A', '<path d="M7.2 8v.8M12.8 8v.8"/><path d="M6.4 12c1.4 2.3 5.8 2.3 7.2 0"/>'],
  okay: ['#C99A1E', '<path d="M7.2 8v.8M12.8 8v.8M7 13h6"/>'],
  meh: ['#E0714C', '<path d="M7.2 8.2v.8M12.8 8.2v.8"/><path d="M6.8 14c1.3-1.9 5.1-1.9 6.4 0"/>'],
  bad: ['#C9372C', '<path d="M5.8 7.2l2.4 2M8.2 7.2l-2.4 2M11.8 7.2l2.4 2M14.2 7.2l-2.4 2M6.6 14.4c1.3-2.3 5.5-2.3 6.8 0"/>'],
};
const faceSVG = rate => `<svg class="mt-face" viewBox="0 0 20 20" role="img" aria-label="평가 ${RATE_LABEL[rate]}"><circle cx="10" cy="10" r="9.2" fill="${FACE[rate][0]}"/><g fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${FACE[rate][1]}</g></svg>`;
const isPresetFood = f => /고구마|달걀|계란|사과/.test(f);
// 끼니 이름: 아침 기본(+더 먹은 것) → 적힌 음식 → 맥락(외식 등) → 메뉴 미기록
function mealName(m) {
  const foods = (m.foods ?? []).map(foodKey);
  if (m.preset) { const more = foods.filter(f => !isPresetFood(f)); return more.length ? `${PRESET_NAME} + ${more.join('·')}` : PRESET_NAME; }
  if (foods.length) return foods.join('·');
  return m.ctx || (m.supply ? '보급' : '메뉴 미기록');
}
// 그림으로 놓을 음식(앞에서부터). 아침 기본은 고구마가 대표
function mealStickers(m) {
  if (m.preset) return ['고구마', ...(m.foods ?? []).filter(f => !isPresetFood(f)), '달걀', '사과'];
  return m.foods?.length ? m.foods : [];
}
const ctxStamp = (m, cls) => `<span class="ml-stk is-ctx ${cls}" aria-hidden="true">${m.ctx && CTX_ICON[m.ctx] ? `<svg viewBox="0 0 16 16">${CTX_ICON[m.ctx]}</svg>` : BOWL_ICO}</span>`;
const mealStamp = (m, cls = '') => { const food = mealStickers(m)[0]; return food ? stickerHTML(food, cls) : ctxStamp(m, cls); };
function plate(m) {
  const foods = mealStickers(m);
  if (foods.length) return `<span class="mt-foods">${foods.slice(0, 2).map((x, k) => stickerHTML(x, k ? 'is-side' : 'is-main')).join('')}</span>`;
  // 음식 이름이 없으면 맥락 아이콘(외식·집 등), 그것도 없으면 빈 그릇
  return `<span class="mt-foods">${ctxStamp(m, 'is-main')}</span>`;
}
const mealTip = m => [`${m.slot === '식사' ? '끼니 미확인' : m.slot}${m.time != null ? ` ${hhmm(m.time)}` : ''}`, mealName(m), m.ctx && m.foods?.length ? m.ctx : '', m.rating ? `평가 ${RATE_LABEL[m.rating]}` : '평가 안 적힘'].filter(Boolean).join(' · ');

function mealCell(c, row, k) {
  const at = `--at:${c.at};--r:${k + 3};--k:${c.idx + k}`;
  const list = dayMeals(c.d).filter(m => (row === ROW_ETC ? !MAIN_SLOTS.includes(m.slot) : m.slot === row));
  const real = list.filter(m => !m.missing);
  const say = `${c.wd}요일 ${row}`;
  if (!real.length) {
    // 간식·보급은 안 적혀 있으면 빈칸, 세 끼는 "기록 없음"(점선 ?). 오늘은 아직 안 먹었을 수 있어 물음표를 붙이지 않는다
    if (row === ROW_ETC) return `<div class="mt-cell is-blank${colCls(c)}" style="${at}"></div>`;
    return `<div class="mt-cell is-missing${colCls(c)}" style="${at}" role="img" aria-label="${say} ${c.when < 0 ? '기록 없음' : '아직 기록 없음'}"><span class="mt-empty">${c.when < 0 ? '?' : ''}</span></div>`;
  }
  if (row === ROW_ETC) {
    return `<div class="mt-cell is-etc${colCls(c)}" style="${at}"><ul>${real.map(m => `<li class="${m.supply ? 'is-supply' : ''}" title="${esc(mealTip(m))}">${mealStamp(m, 'is-mini')}<span>${esc(mealName(m))}${m.slot === '식사' ? '<small>끼니 미확인</small>' : ''}</span>${m.rating ? faceSVG(m.rating) : isNightSnack(m) ? `<i class="mt-night" title="밤에 먹음">${MOON_ICO}</i>` : ''}</li>`).join('')}</ul></div>`;
  }
  // 한 칸에 두 번 먹었으면 평가가 모두 같은 쪽일 때만 칸 색을 칠한다
  const tones = new Set(real.map(m => RATE_GROUP[m.rating])), tone = tones.size === 1 ? [...tones][0] : null;
  const one = m => (m.skipped
    ? `<div class="mt-meal is-skipped" title="${esc(`${m.slot} 안 먹음`)}"><span class="mt-empty is-skip"></span><span class="mt-name">안 먹음</span></div>`
    : `<div class="mt-meal" title="${esc(mealTip(m))}"><span class="mt-plate">${plate(m)}${m.rating ? faceSVG(m.rating) : ''}</span><span class="mt-name">${esc(mealName(m))}</span></div>`);
  return `<div class="mt-cell${tone ? ` is-${tone}` : ''}${colCls(c)}" style="${at}">${real.map(one).join('')}</div>`;
}

// 같은 메뉴끼리 묶어 센다(수량은 떼고 이름으로). 평가는 끼니에 적힌 것이므로 끼니 단위로 묶는다
function mealGroups(list) {
  const box = new Map();
  list.forEach(({ c, m }) => {
    const name = m.preset ? PRESET_NAME : mealName(m);
    const label = !m.preset && !m.foods?.length ? `${m.ctx ? `${m.ctx} ` : ''}${m.slot}` : name;
    const e = box.get(label) || box.set(label, { label, m, days: [], n: 0, great: 0, bad: 0, mark: new Map() }).get(label);
    e.n += 1;
    if (m.rating === 'great' || m.rating === 'bad') { e[m.rating] += 1; e.mark.set(c, m.rating); }
    if (!e.days.includes(c)) e.days.push(c);
  });
  return [...box.values()];
}
// 아주 좋음·나쁨은 그렇게 적은 요일에만 붙인다(다른 날까지 그런 것처럼 보이지 않게)
const dayDots = e => `<span class="mr-days">${e.days.map(c => { const r = e.mark.get(c); return `<i class="${c.we ? 'is-we' : ''}${r ? ` is-${r}` : ''}">${c.wd}${r ? ` ${RATE_LABEL[r]}` : ''}</i>`; }).join('')}</span>`;
function shelf(key, title, face, list, empty) {
  const items = mealGroups(list).sort((a, b) => (key === 'bad' ? b.bad - a.bad : b.great - a.great) || b.n - a.n);
  const MB = window.MealBuddy;
  return `<section class="mr-shelf is-${key}" aria-label="${title}">
    <header><span class="mr-buddy" aria-hidden="true">${MB ? MB.mealBuddySVG(face, { size: 'mini' }) : ''}</span><h3>${title}</h3><strong class="tnum">${list.length}<small>끼</small></strong></header>
    ${items.length ? `<ul>${items.map((e, k) => `<li style="--k:${k}">${plate(e.m)}<span class="mr-name">${esc(e.label)}${e.n > 1 ? ` <b class="tnum">×${e.n}</b>` : ''}</span>
      ${dayDots(e)}</li>`).join('')}</ul>` : `<p class="mr-none">${empty}</p>`}</section>`;
}
// 자주 먹은 것: 적힌 음식 이름을 센 것(같은 끼니 안 중복 제외). 좋았다는 뜻은 아니다
function oftenEaten(all, min) {
  const box = new Map();
  const add = (key, label, food) => { const e = box.get(key) || box.set(key, { label, food, n: 0 }).get(key); e.n += 1; };
  all.forEach(({ m }) => {
    if (m.preset) add('preset', PRESET_NAME, '고구마');
    new Set((m.foods ?? []).filter(f => !(m.preset && isPresetFood(f))).map(foodKey)).forEach(k => add(`t:${k}`, k, k));
  });
  const top = [...box.values()].filter(e => e.n >= min).sort((a, b) => b.n - a.n).slice(0, 8);
  if (!top.length) return '';
  return `<div class="mr-often"><h3>자주 먹은 것</h3><ul>${top.map((e, k) => `<li style="--k:${k}">${stickerHTML(e.food, 'is-main')}<span class="mr-name">${esc(e.label)}</span><b class="tnum">×${e.n}</b></li>`).join('')}</ul></div>`;
}
function tasteBoard(all) {
  const of = g => all.filter(({ m }) => m.rating && RATE_GROUP[m.rating] === g);
  const good = of('good'), okay = of('okay'), bad = of('bad'), rated = good.length + okay.length + bad.length, left = all.length - rated;
  const ask = hint(left === all.length ? '아직 평가가 없어요 →' : `평가가 없는 끼니 ${left}번 →`, '점심 비빔밥 (좋음)', '처럼 괄호로 적으면 여기 모여요. 아주 좋음·좋음·보통·아쉬움·나쁨 중 하나면 됩니다.');
  if (!rated) return `<div class="mr is-unrated" data-anim>${oftenEaten(all, 2)}${ask}</div>`;
  const seg = [['good', '좋았음', good.length, 'good'], ['okay', '보통', okay.length, 'okay'], ['bad', '아쉬움', bad.length, 'meh'], ['none', '평가 안 적음', left, null]].filter(s => s[2]);
  return `<div class="mr" data-anim>
    <div class="mr-meter" role="img" aria-label="${all.length}끼 중 ${seg.map(s => `${s[1]} ${s[2]}`).join(', ')}">${seg.map(([k, l, n, face]) => `<span class="is-${k}" style="flex:${n} 1 0"><i></i><small>${face ? faceSVG(face) : ''}${l} <b class="tnum">${n}</b></small></span>`).join('')}</div>
    <div class="mr-shelves">
      ${shelf('good', '좋았어요', 'great', good, '좋음으로 적은 끼니가 없어요.')}
      ${shelf('bad', '아쉬웠어요', 'meh', bad, '아쉬움·나쁨으로 적은 끼니가 없어요.')}
      ${okay.length ? shelf('okay', '보통이었어요', 'okay', okay, '') : ''}
    </div>
    ${left ? ask : ''}</div>`;
}

function mealPanel(c, id) {
  const ms = dayMeals(c.d);
  const rows = MEAL_SLOTS.flatMap(s => {
    const list = ms.filter(m => m.slot === s);
    if (list.length) return list.map(m => menuRow(m, c.d));
    return MAIN_SLOTS.includes(s) ? [`<li class="ml-menu-row is-none"><p class="ml-menu-top"><b class="ml-name">${s}</b><span class="ml-leader" aria-hidden="true"></span><span class="ml-rate ml-rate--none">${c.when < 0 ? '기록 없음' : '아직'}</span></p></li>`] : [];
  });
  return `<div class="dg-panel is-menu${c.we ? ' is-we' : ''}" id="${id}" hidden><h3>${esc(dayLong(c.d))} 메뉴판</h3><ol class="ml-menu-list">${rows.join('')}</ol></div>`;
}
function mealTable(f, no) {
  const pid = c => `ml-day-${no}-${c.idx}`;
  const count = list => { const n = list.filter(c => c.d).flatMap(c => dayMeals(c.d)).filter(m => !m.missing && !m.skipped).length; return n ? `${n}끼` : ''; };
  const say = c => `${count([c]) || '식사 기록 없음'}, 메뉴판 펼치기`;
  const names = MEAL_ROWS.map((s, k) => `<div class="mt-slot" style="--r:${k + 3}">${[RISE_ICO, SUN_ICO, DUSK_ICO, SWEET_POTATO][k]}<b>${s === ROW_ETC ? '간식<i>보급</i>' : s}</b></div>`).join('');
  return `<div class="dg-week mt${f.wk ? '' : ' no-wk'}" data-anim style="--cols:${f.tpl}" role="group" aria-label="요일별 식탁">
      ${groupTags(f, count)}${f.cols.map(c => dayHead(c, pid(c), '', c.d ? say(c) : '')).join('')}${names}
      ${f.cols.map(c => (c.d ? MEAL_ROWS.map((s, k) => mealCell(c, s, k)).join('') : `<div class="mt-void${colCls(c)}" style="--at:${c.at}"><span class="dg-none">${noneWord(c)}</span></div>`)).join('')}
    </div>
    ${f.cols.filter(c => c.d).map(c => mealPanel(c, pid(c))).join('')}`;
}
function meals(model) {
  const frames = weekFrames(model);
  const all = frames.flatMap(f => f.cols.filter(c => c.d).flatMap(c => dayMeals(c.d).map(m => ({ c, m })))).filter(({ m }) => !m.missing && !m.skipped);
  if (!all.length) return section('meal-records', 'dg-section', head('FUEL', '식단', 'meal-records') + emptyState('하루 기록에 "• 식사: 아침 07:10 아침 기본 (좋음), 점심 …" 줄이 들어오면 요일별 식탁과 좋았던 음식을 보여 줍니다.'));
  const rated = all.filter(({ m }) => m.rating).length;
  const missing = frames.some(f => f.cols.some(c => c.d && c.when < 0 && MAIN_SLOTS.some(s => !dayMeals(c.d).some(m => m.slot === s && !m.missing))));
  return section('meal-records', 'dg-section', `${head('FUEL', '식단', 'meal-records', '<span class="dg-tapnote">요일을 누르면 메뉴판</span>')}
    ${tasteBoard(all)}
    ${frames.map((f, k) => `${frames.length > 1 ? `<p class="tl-sub">${frameName(f)}</p>` : ''}${mealTable(f, k)}`).join('')}
    ${missing ? '<p class="tt-legend"><span><i class="lg-unknown">?</i>끼니 기록 없음</span></p>' : ''}
    ${rated ? oftenEaten(all, 2) : ''}`);
}

/* ⑥ 수면·체중. 수면은 기상일 칸에 그린다(취침은 전날 밤이어도 기상일 기록에 적힌다).
 * - 기둥 높이 = 실제 수면 시간. 없으면 취침~기상 간격(계산값)을 빗금 기둥으로 그려 실제 수면과 구분한다.
 * - 부족 = 6시간 미만(docs/VISUAL_DATA.md 4.3), 제때 = 자정 전 취침(주간 점검과 같은 기준). */
const SLEEP_SHORT = 360, SLEEP_FULL = 600;
const onTime = bed => bed >= 18 * 60;
function sleepOfDay(d) {
  const s = (d?.items ?? []).filter(i => i.kind === 'sleep').reduce((acc, i) => ({
    bed: acc.bed ?? i.sleep.bed, wake: acc.wake ?? i.sleep.wake, actualMin: acc.actualMin ?? i.sleep.actualMin,
  }), { bed: null, wake: null, actualMin: null });
  const gap = s.bed != null && s.wake != null ? (s.wake - s.bed + 1440) % 1440 : 0;
  const span = gap && gap <= 16 * 60 ? gap : null;
  const val = s.actualMin ?? span;
  // 간격이 6시간 미만이면 실제 수면도 6시간 미만이다. 간격이 그보다 길면 실제 수면은 알 수 없다
  return { ...s, span, val, calc: s.actualMin == null && span != null, short: val != null && val < SLEEP_SHORT, any: s.bed != null || s.wake != null || s.actualMin != null };
}
const splitDur = v => { const m = Math.round(v); return `<b>${Math.floor(m / 60)}<small>h</small></b><b>${String(m % 60).padStart(2, '0')}<small>m</small></b>`; };
function sleepTiles(nights) {
  const beds = nights.filter(n => n.s.bed != null), good = beds.filter(n => onTime(n.s.bed));
  const actual = nights.filter(n => n.s.actualMin != null), wakes = nights.filter(n => n.s.wake != null);
  const known = nights.filter(n => n.s.val != null), short = known.filter(n => n.s.short);
  const avg = (list, get) => Math.round(list.reduce((t, n) => t + get(n), 0) / list.length);
  const moons = nights.filter(n => n.c.when <= 0).map((n, k) => { const st = n.s.bed == null ? 'none' : onTime(n.s.bed) ? 'on' : 'late'; return `<i class="is-${st}" style="--k:${k}" title="${n.c.wd} ${st === 'none' ? '취침 시각 안 적힘' : `취침 ${hhmm(n.s.bed)}`}">${st === 'none' ? '' : MOON_ICO}</i>`; }).join('');
  return `<ul class="sl-tiles">
    <li class="sl-tile"><span>제때 잠든 밤 <small>자정 전</small></span><strong class="tnum">${beds.length ? `${good.length}<small>/${beds.length}밤</small>` : '–'}</strong><p class="sl-moons" aria-hidden="true">${moons}</p></li>
    <li class="sl-tile"><span>평균 수면 <small>계산값</small></span><strong class="tnum">${actual.length ? fmtMin(avg(actual, n => n.s.actualMin)) : '–'}</strong><p><span>${actual.length ? `실제 수면 ${actual.length}일` : '실제 수면 시간이 없어요'}</span>${wakes.length ? `<span>평균 기상 ${hhmm(avg(wakes, n => n.s.wake))}</span>` : ''}</p></li>
    <li class="sl-tile${short.length ? ' is-short' : ''}"><span>부족했던 날 <small>6시간 미만</small></span><strong class="tnum">${known.length ? (short.length ? short.map(n => n.c.wd).join('·') : '없음') : '–'}</strong><p>${short.length ? `<span>가장 짧은 날</span><span>${fmtMin(Math.min(...short.map(n => n.s.val)))}</span>` : `수면 시간이 적힌 ${known.length}일 중`}</p></li></ul>`;
}
function sleepChart(f) {
  const nights = f.cols.map(c => ({ c, s: sleepOfDay(c.d) }));
  const line = (h, label, cls = '') => `<div class="sl-line${cls}" style="--h:${h / 10}"><span>${label}</span></div>`;
  const cols = nights.map(({ c, s }) => {
    if (!c.d) return `<div class="sl-col${colCls(c)}" style="--at:${c.at}"><span class="dg-none">${noneWord(c)}</span></div>`;
    const say = `${dayLong(c.d)} ${s.actualMin != null ? `실제 수면 ${fmtMin(s.actualMin)}` : s.span != null ? `취침부터 기상까지 ${fmtMin(s.span)}(계산값)` : '수면 시간 안 적힘'}${s.short ? ', 6시간 미만' : ''}, 취침 ${s.bed != null ? `${hhmm(s.bed)}${onTime(s.bed) ? '' : '(자정 넘김)'}` : '안 적힘'}, 기상 ${s.wake != null ? hhmm(s.wake) : '안 적힘'}`;
    const bar = s.val != null
      ? `<div class="sl-bar${s.short ? ' is-short' : ''}${s.calc ? ' is-calc' : ''}" style="--h:${Math.min(s.val / SLEEP_FULL, 1).toFixed(3)}"><i></i><span class="sl-num tnum">${splitDur(s.val)}</span></div>`
      : `<div class="sl-bar is-unknown" style="--h:.6"><i></i><span class="sl-num">?</span></div>`;
    const bed = s.bed != null ? `<span class="sl-t is-${onTime(s.bed) ? 'on' : 'late'} tnum">${MOON_ICO}${hhmm(s.bed)}</span>` : '<span class="sl-t is-none">–</span>';
    const wake = s.wake != null ? `<span class="sl-t tnum">${hhmm(s.wake)}</span>` : '<span class="sl-t is-none">–</span>';
    return `<div class="sl-col${colCls(c)}" style="--at:${c.at};--k:${c.idx}" role="img" aria-label="${esc(say)}" title="${esc(say)}">${bar}</div><div class="sl-cell" style="--at:${c.at};--r:4" aria-hidden="true">${bed}</div><div class="sl-cell" style="--at:${c.at};--r:5" aria-hidden="true">${wake}</div>`;
  }).join('');
  const past = nights.filter(n => n.c.d && n.c.when <= 0);
  const noBed = past.filter(n => n.s.bed == null).length, noAct = past.filter(n => n.s.actualMin == null).length;
  const calc = nights.some(n => n.s.calc), short = nights.some(n => n.s.short), early = nights.some(n => n.s.bed != null && onTime(n.s.bed)), late = nights.some(n => n.s.bed != null && !onTime(n.s.bed));
  return `<div data-anim class="sl-wrap">${sleepTiles(nights)}
    <div class="sl-night"><div class="sl-stars" aria-hidden="true">${[[2, 5], [15, 2], [28, 5], [41, 2], [54, 5], [66, 2], [88, 1.5], [97.5, 5]].map(([x, y], k) => `<i style="left:${x}%;top:${y}%;--k:${k}"></i>`).join('')}</div>
      <div class="dg-week sl" style="--cols:${f.tpl}">
        ${groupTags(f)}${f.cols.map(c => dayHead(c, null)).join('')}
        <div class="sl-lines" aria-hidden="true">${line(9, '9h')}${line(6, '6h', ' is-goal')}${line(3, '3h')}</div>
        ${cols}
        <div class="sl-name" style="--r:4">취침</div><div class="sl-name" style="--r:5">기상</div>
      </div>
      <p class="sl-legend"><span><i class="lg-sleep"></i>실제 수면</span>${short ? '<span><i class="lg-short"></i>6시간 미만</span>' : ''}${calc ? '<span><i class="lg-calc"></i>취침~기상 간격(계산값)</span>' : ''}${early ? `<span class="is-on">${MOON_ICO}자정 전 취침</span>` : ''}${late ? `<span class="is-late">${MOON_ICO}자정 넘김</span>` : ''}</p>
    </div>
    ${noBed || noAct ? hint([noBed ? `취침 시각이 없는 날 ${noBed}일` : '', noAct ? `실제 수면이 없는 날 ${noAct}일` : ''].filter(Boolean).join(', ') + ' →', [noBed ? '취침 23:20' : '', noAct ? '수면 6시간 40분' : ''].filter(Boolean).join(' · '), '처럼 적으면 채워져요.') : ''}</div>`;
}
// 체중: 측정한 날만 점으로 놓고, 점 사이는 이어 주기만 한다(안 잰 날 값은 만들지 않음)
function weightChart(f) {
  const pts = f.cols.map(c => ({ c, kg: c.d?.items.find(i => i.kind === 'weight' && i.kg != null)?.kg ?? null }));
  const vals = pts.filter(p => p.kg != null).map(p => p.kg);
  if (!vals.length) return `<div class="wt-wait">${wkIco('scale')}<span><b>체중</b> 아직 없음</span><code>체중 70.0kg</code></div>`;
  const mid = (Math.min(...vals) + Math.max(...vals)) / 2, half = Math.max((Math.max(...vals) - Math.min(...vals)) / 2, 0.4);
  const avg = vals.reduce((t, v) => t + v, 0) / vals.length;
  return `<div class="wt" data-anim><header><h3>${wkIco('scale')}체중</h3><p><b class="tnum">${avg.toFixed(1)}</b>kg 평균(계산값) · 측정 ${vals.length}번</p></header>
    <div class="dg-week wt-grid" style="--cols:${f.tpl}">
      <svg class="wt-line" aria-hidden="true"><polyline points=""/></svg>
      ${pts.map(({ c, kg }) => `<div class="wt-col${colCls(c)}" style="--at:${c.at};--k:${c.idx}"${kg != null ? ` role="img" aria-label="${c.wd}요일 체중 ${kg}kg"` : ''}>${kg != null ? `<span class="wt-pt" style="--y:${((kg - mid) / half).toFixed(3)}"><b class="tnum">${kg.toFixed(1)}</b><i></i></span>` : ''}</div>`).join('')}
      ${pts.map(({ c }) => `<span class="wt-day${colCls(c)}" style="--at:${c.at}" aria-hidden="true">${c.wd}</span>`).join('')}
    </div></div>`;
}
function recovery(model) {
  const has = (k, ok) => model.days.some(d => d.items.some(i => i.kind === k && ok(i)));
  const hasSleep = model.days.some(d => sleepOfDay(d).any), hasWeight = has('weight', i => i.kg != null);
  if (!hasSleep && !hasWeight) return section('recovery-records', '', head('RECOVERY', '수면·체중', 'recovery-records') + emptyState('"• 기상 06:10 · 취침 23:20 · 수면 6시간 30분", "• 체중 70.0kg"처럼 적으면 요일별 수면 기둥과 체중을 그립니다.'));
  const frames = weekFrames(model);
  return section('recovery-records', 'dg-section', `${head('RECOVERY', '수면·체중', 'recovery-records', '<span class="chip chip-sleep">일어난 날 기준</span>')}
    ${frames.map(f => `${frames.length > 1 ? `<p class="tl-sub">${frameName(f)}</p>` : ''}${hasSleep ? sleepChart(f) : ''}${weightChart(f)}`).join('')}
    ${hasSleep ? '' : hint('수면 기록이 없어요 →', '기상 06:10 · 취침 23:20 · 수면 6시간 30분', '처럼 적으면 수면 기둥을 그려요.')}`);
}

/* 요일 기둥 공통 동작: 요일 펼침(한 구역에 하나), 시간표 말풍선(마우스·탭·화살표 키), 들어올 때 한 번 재생 */
function bindWeeks(root) {
  root.querySelectorAll('.dg-section').forEach(sec => {
    const heads = [...sec.querySelectorAll('.dg-day[aria-controls]')];
    const panelOf = b => sec.querySelector(`#${b.getAttribute('aria-controls')}`);
    heads.forEach(btn => btn.addEventListener('click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      heads.forEach(b => { b.setAttribute('aria-expanded', String(open && b === btn)); panelOf(b).hidden = !(open && b === btn); });
      if (open && panelOf(btn).getBoundingClientRect().bottom > innerHeight) panelOf(btn).scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' });
    }));
  });
  root.querySelectorAll('.tt').forEach(bindTimetable);
  root.querySelectorAll('.wt-grid').forEach(bindWeightLine);
  // 화면에 들어오면 한 번 재생. 움직임 줄이기면 처음부터 최종 모습
  const anims = root.querySelectorAll('[data-anim]');
  if (reducedMotion() || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(list => list.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); e.target.classList.add('is-play'); } }), { rootMargin: '0px 0px -15% 0px' });
  anims.forEach(el => { el.classList.add('is-armed'); io.observe(el); });
}
function bindTimetable(tt) {
  const tip = tt.querySelector('.dg-tip'), items = [...tt.querySelectorAll('.tt-it')];
  if (!items.length) return;
  const show = it => {
    tip.innerHTML = `<b>${esc(it.dataset.head)}</b>${it.dataset.body ? `<span>${esc(it.dataset.body)}</span>` : ''}${it.dataset.note ? `<small>${esc(it.dataset.note)}</small>` : ''}`;
    tip.hidden = false;
    const box = tt.getBoundingClientRect(), r = it.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
    const mid = r.left - box.left + r.width / 2, left = Math.max(0, Math.min(box.width - w, mid - w / 2));
    const above = r.top - box.top - h - 8, below = r.bottom - box.top + 8;
    tip.classList.toggle('is-below', r.top - h - 8 < 0);
    tip.style.left = `${left}px`;
    tip.style.top = `${r.top - h - 8 < 0 ? below : above}px`;
    tip.style.setProperty('--tail', `${mid - left}px`);
    items.forEach(x => x.classList.toggle('is-active', x === it));
  };
  const hide = () => { tip.hidden = true; items.forEach(x => x.classList.remove('is-active')); };
  const at = e => e.target.closest('.tt-it');
  // 탭 순서에는 칸 하나만 넣고, 그 안에서는 화살표 키로 옮긴다
  items[0].tabIndex = 0;
  const go = it => { if (!it) return; items.forEach(x => { x.tabIndex = x === it ? 0 : -1; }); it.focus(); };
  tt.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && at(e)) show(at(e)); });
  tt.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && at(e) && document.activeElement !== at(e)) hide(); });
  tt.addEventListener('click', e => { if (at(e)) { go(at(e)); show(at(e)); } else hide(); });
  tt.addEventListener('focusin', e => { if (at(e)) show(at(e)); });
  tt.addEventListener('focusout', hide);
  tt.addEventListener('keydown', e => {
    const it = at(e);
    if (e.key === 'Escape') { hide(); return; }
    if (!it || !e.key.startsWith('Arrow')) return;
    e.preventDefault();
    const col = +it.dataset.col, same = items.filter(x => +x.dataset.col === col), k = same.indexOf(it);
    if (e.key === 'ArrowDown') go(same[k + 1]);
    else if (e.key === 'ArrowUp') go(same[k - 1]);
    else {
      // 옆 요일에서 높이가 가장 가까운 칸으로
      const dir = e.key === 'ArrowRight' ? 1 : -1, next = [...new Set(items.map(x => +x.dataset.col))].filter(c => (c - col) * dir > 0).sort((a, b) => (a - b) * dir)[0];
      const y = it.getBoundingClientRect().top;
      go(items.filter(x => +x.dataset.col === next).sort((a, b) => Math.abs(a.getBoundingClientRect().top - y) - Math.abs(b.getBoundingClientRect().top - y))[0]);
    }
  });
}
// 체중 점 사이 선: 칸 너비가 화면마다 달라 놓인 자리를 재서 긋는다
function bindWeightLine(grid) {
  const line = grid.querySelector('polyline'), dots = [...grid.querySelectorAll('.wt-pt i')];
  const draw = () => {
    const box = grid.querySelector('.wt-line').getBoundingClientRect();
    line.setAttribute('points', dots.map(d => { const r = d.getBoundingClientRect(); return `${(r.left + r.width / 2 - box.left).toFixed(1)},${(r.top + r.height / 2 - box.top).toFixed(1)}`; }).join(' '));
  };
  draw();
  if ('ResizeObserver' in window) new ResizeObserver(draw).observe(grid);
}

/* ⑦-1 이번 주 한눈에: 기록 숫자로만 자동 판정한 칸을 '잘했어요 · 무난해요 · 개선해요' 세 줄로 나눈다.
 * 판정 기준(고정): 비율 90%↑ 아주 좋음, 75%↑ 좋음, 60%↑ 보통, 40%↑ 아쉬움, 그 아래 나쁨. 적힌 값이 없는 항목은 칸을 만들지 않는다. */
const toneOf = r => (r >= 0.9 ? 'great' : r >= 0.75 ? 'good' : r >= 0.6 ? 'okay' : r >= 0.4 ? 'meh' : 'bad');
const LANE = { great: 'good', good: 'good', okay: 'mid', meh: 'bad', bad: 'bad' };
const WK_ICON = {
  plan: '<path d="M5 12.5l4 4 10-10"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 11a4.6 4.6 0 0 1 8 0zM12 11l1.4-2.6"/>',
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
  // "## 대회 …" 구획은 대회 화면(race.js)이 따로 그린다. 여기서 빼 두면 주간 기록과 공개 집계에 섞이지 않는다
  body = stripRaces(body);
  const lines = body.split(/\r?\n/);
  const heads = lines.map((l, i) => (/^#\s/.test(l) ? i : -1)).filter(i => i >= 0);
  if (heads.length < 2) return [{ title: null, body, latest: true }];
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
  bindWeeks(root);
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
