// 상세 기록(privateDashboard/latest의 문자열 body)을 섹션 컴포넌트로 그린다.
//
// ■ body 구조(Codex 쪽 기준, 바꾸지 않음)
//   - "## 제목" 줄로 구획을 나눈다. 제목이 "12월 6일 (토)"처럼 날짜로 시작하면 하루 기록이다.
//   - "• " 줄은 항목, 그 밖의 줄은 문단이다. 하루 기록 안의 "• 식사: …"는 식단이다.
//   - "주말 검토"·"점검"이 들어간 제목은 주말 검토 구획이다.
// ■ 원칙
//   - 화면 쪽에서 글자를 읽어 변환만 한다. 적혀 있지 않은 값은 만들지 않는다(미확인·– 로 표시).
//   - 상태(완료·변경·미실행·미확인·후보…)는 줄에 적힌 낱말로만 정한다. 실측값(시간·거리)이 있으면 "완료"로 본다.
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
  ['bike', /라이딩|사이클|로라|zwift|\bbike\b|\bride\b|(?<!전기)자전거/i],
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
  return { minutes, km };
}

// 줄에 적힌 상태 낱말 → 상태 키(components.js STATUS). 낱말이 없으면 실측값 유무로만 판단
function statusOf(text, measured) {
  if (/선택\s*안\s*함|미선택/.test(text) && /후보/.test(text)) return 'cand-skip';
  if (/미확인|확인\s*전|확인\s*필요/.test(text)) return 'unconfirmed';
  if (/미실행|불참|결석|취소|못\s*함|건너뜀/.test(text)) return 'missed';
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
  const base = { text, ...clock, minutes: m.minutes, km: m.km };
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
  const bySport = Object.fromEntries(SPORTS.map(s => [s, { minutes: 0, km: 0, count: 0, kmCount: 0, timed: 0 }]));
  const perDay = model.days.map(day => {
    const row = { label: dayShort(day), swim: 0, bike: 0, run: 0, other: 0 };
    day.items.forEach(it => {
      if (it.kind !== 'workout' || !SPORTS.includes(it.sport) || !DONE.has(it.status)) return;
      const b = bySport[it.sport];
      b.count += 1;
      if (it.minutes != null) { b.minutes += it.minutes; b.timed += 1; row[it.sport] += it.minutes; }
      if (it.km != null) { b.km += it.km; b.kmCount += 1; }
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
    ['총 운동 시간', st.totalMin ? `<b data-countup="${Math.round(st.totalMin)}" data-fmt="dur">${dur(st.totalMin)}</b>` : '–', '기기 운동 시간 합계'],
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
  ['missed', '미실행', ['missed']],
  ['unconfirmed', '미확인', ['unconfirmed', 'unrecorded']],
  ['planned', '예정', ['planned']],
];
const PA_LABEL = { done: '완료', 'cand-done': '후보 수행', changed: '변경', planned: '예정', unconfirmed: '미확인', missed: '미실행', unrecorded: '미기록', 'cand-skip': '선택 안 함', rest: '휴식' };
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
  if (!days.length) return section('plan-actual', '', head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual') + emptyState('하루 기록에 운동 항목이 들어오면 요일별 상태(완료·변경·미실행·미확인·후보)를 보여 줍니다.'));
  const C = Cmp();
  const workouts = days.flatMap(d => d.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport)));
  const counted = workouts.filter(w => COUNTED.has(w.status));

  // 요약 ①: 상태 비율 스택 막대(계획으로 센 세션만)
  const groups = PA_GROUPS.map(([key, label, keys]) => ({ key, label, n: counted.filter(w => keys.includes(w.status)).length })).filter(g => g.n);
  const bar = st.hasPlanStates && counted.length
    ? `<div class="pa-stack" role="img" aria-label="계획 ${counted.length}개: ${groups.map(g => `${g.label} ${g.n}개`).join(', ')}">${groups.map(g => `<i class="pa-seg pa-seg--${g.key}" style="flex:${g.n}"></i>`).join('')}</div>
       <ul class="pa-legend">${groups.map(g => `<li class="pa-lg--${g.key}"><i></i>${g.label} <b class="tnum">${g.n}</b></li>`).join('')}<li class="pa-lg-total">계획 <b class="tnum">${counted.length}</b>개</li></ul>`
    : '';
  // 요약 ②: 종목별 계획 대비 실행(큰 숫자). 계획 상태가 없으면 기록된 횟수만
  const bySport = SPORTS.map(s => {
    const all = workouts.filter(w => w.sport === s);
    const plan = all.filter(w => COUNTED.has(w.status)).length;
    const done = all.filter(w => DONE.has(w.status)).length;
    return { s, plan, done, any: all.length };
  }).filter(x => x.any);
  const sportNums = `<ul class="pa-sports">${bySport.map(x => `<li class="cmp-sp-${x.s}">${badge(x.s)}<span class="pa-sp-name">${LABEL[x.s]}</span>
      <strong class="tnum">${x.done}${st.hasPlanStates && x.plan ? `<small>/${x.plan}</small>` : ''}</strong><span class="pa-sp-note">${st.hasPlanStates && x.plan ? '실행 / 계획' : '기록'}</span></li>`).join('')}</ul>`;

  // 격자: 요일 열(시간순 세션)
  const cell = it => {
    const status = it.status || 'none';
    const title = chipTitle(it.text);
    const time = it.start != null ? `${hhmm(it.start)}${it.end != null ? `–${hhmm(it.end)}` : ''}` : status === 'rest' ? '' : '시각 미확인';
    const facts = [it.minutes != null ? dur(it.minutes) : null, it.km != null ? fmtKm(it.km, it.sport) : null].filter(Boolean).join(' · ');
    const ico = C ? C.icon(C.iconKey(it.sport, it.sub)) : '';
    const stLabel = status === 'none' ? '상태 미표기' : PA_LABEL[status] || status;
    return `<li class="pa-cell st-${status} cmp-sp-${it.sport}" title="${esc(it.text)}">
      <span class="pa-ico" aria-hidden="true">${ico}</span>
      <span class="pa-time tnum${it.start == null ? ' unknown' : ''}">${time}</span>
      <span class="pa-title">${esc(title)}</span>${facts ? `<span class="pa-facts tnum">${facts}</span>` : ''}
      <span class="pa-st">${stLabel}</span></li>`;
  };
  const cols = days.map(d => {
    const when = dayWhen(d);
    const list = d.items.filter(i => i.kind === 'workout').slice().sort((a, b) => (a.start ?? 1e4) - (b.start ?? 1e4));
    return `<section class="pa-col${when === 0 ? ' is-today' : when > 0 ? ' is-future' : ''}" aria-label="${esc(dayLong(d))}${when === 0 ? ' (오늘)' : when > 0 ? ' (아직 안 온 날)' : ''}">
      <header class="pa-colhead"><strong>${esc(dayShort(d))}</strong><span class="tnum">${d.month}.${d.date}</span>${when === 0 ? '<em>오늘</em>' : ''}</header>
      <ol class="pa-cells">${list.map(cell).join('')}</ol></section>`;
  }).join('');

  const note = st.hasPlanStates
    ? `계획 ${st.planned}개 중 <b>${st.done}개</b> 수행${st.unconfirmed.length ? ` · 확인 필요 ${st.unconfirmed.length}개` : ''}. 상태는 기록에 적힌 낱말(예정·미실행·미확인·완료 등)로만 정하고, 선택하지 않은 후보는 계획 수에서 뺍니다.`
    : '이 기록에는 예정·미실행 같은 계획 상태가 적혀 있지 않아, 실측값이 있는 운동만 완료로 표시했습니다.';
  return section('plan-actual', 'pa-section', `${head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual', st.hasPlanStates ? `<span class="chip">${st.done}/${st.planned} 수행</span>` : '')}
    <div class="pa-summary">${bar ? `<div class="pa-bar">${bar}</div>` : ''}${sportNums}</div>
    <div class="pa-board" style="--n:${days.length}">${cols}</div>
    <p class="summary">${note}</p>`);
}

/* ③ 훈련 분석: 날짜별 종목 누적 막대(SVG) + 종목 카드 + 강도 */
function training(model, st) {
  if (!st.totalMin && !st.totalKm) return section('workout-charts', '', head('TRAINING', '훈련 분석', 'workout-charts') + emptyState('운동 시간·거리가 적힌 기록이 들어오면 날짜별 누적 막대와 종목 카드가 그려집니다.'));
  const cards = SPORTS.filter(s => st.bySport[s].count).map(s => {
    const b = st.bySport[s];
    let pace = '–';
    if (s === 'run' && b.km && b.timed === b.kmCount && b.minutes) { const sec = b.minutes * 60 / b.km; pace = `${Math.floor(sec / 60)}'${String(Math.round(sec % 60)).padStart(2, '0')}"/km`; }
    if (s === 'swim' && b.km && b.timed === b.kmCount && b.minutes) { const sec = b.minutes * 60 / (b.km * 10); pace = `${Math.floor(sec / 60)}'${String(Math.round(sec % 60)).padStart(2, '0')}"/100m`; }
    if (s === 'bike' && b.km && b.timed === b.kmCount && b.minutes) pace = `${(b.km / (b.minutes / 60)).toFixed(1)}km/h`;
    return `<article class="tr-sport sp-row cmp-sp-${s}">
      <div class="tr-body"><div class="tr-top">${badge(s, null, 'lg')}${spButton(s, 'tr-sport-scene', 'tr-name')}</div>
      <dl><div><dt>횟수</dt><dd class="tnum">${b.count}회</dd></div><div><dt>시간</dt><dd class="tnum">${b.timed ? dur(b.minutes) : '미확인'}</dd></div>
      <div><dt>거리</dt><dd class="tnum">${b.kmCount ? fmtKm(b.km, s) : '–'}</dd></div><div><dt>${s === 'bike' ? '평균 속도' : '평균 페이스'}</dt><dd class="tnum">${s === 'other' ? '–' : pace}</dd></div></dl></div></article>`;
  }).join('');
  const top = SPORTS.filter(s => st.bySport[s].minutes).sort((a, b) => st.bySport[b].minutes - st.bySport[a].minutes)[0];
  const legend = SPORTS.map(s => `<span><i style="background:var(--${s})"></i>${LABEL[s]}</span>`).join('');
  return section('workout-charts', '', `${head('TRAINING', '훈련 분석', 'workout-charts', `<div class="legend">${legend}</div>`)}
    <div class="tr-grid">
      <div class="tr-chart"><div class="tr-stack" data-stack="1"></div>
        <p class="summary">${top ? `가장 오래 한 종목은 <b>${LABEL[top]}</b>(${dur(st.bySport[top].minutes)})이에요.` : '시간이 적힌 운동이 없어 막대는 비어 있어요.'} 확인 범위는 기록된 ${model.days.length}일이며, 이동 시간은 포함하지 않습니다.</p></div>
      <div class="tr-sports">${cards}</div>
    </div>
    ${cards ? spPanel('tr-sport-scene') : ''}
    <div class="tr-zone"><span class="eyebrow">INTENSITY</span><p>강도 분포(Z1~Z5)는 존별 시간이 기록되면 표시합니다. <span class="rp-wait">기록 대기</span></p></div>`);
}

/* 종목을 누르면 펼치는 장면: 버튼(aria-expanded)과 펼침 칸. 한 화면에서 한 번에 하나만 연다 */
function spButton(sport, panelId, cls) {
  return `<button type="button" class="sp-open ${cls}" data-sp-open="${sport}" aria-expanded="false" aria-controls="${panelId}" title="누르면 ${LABEL[sport]} 장면을 펼칩니다">${LABEL[sport]}<span class="sp-tri" aria-hidden="true"></span></button>`;
}
function spPanel(id) {
  return `<div class="sp-panel" id="${id}" hidden><div class="scene-card sp-scene"><div class="scene" aria-hidden="true"></div></div><p class="sp-cap"></p></div>`;
}
// 장면에 넣을 그 주 그 종목의 합계: 완료로 센 세션에 적힌 값만(없으면 회수)
function sportSceneData(sport, model, st, latest) {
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
    sessions: done.slice(0, 6).map(i => ({ day: i.day, deviceMin: i.minutes != null ? Math.round(i.minutes) : null })),
  };
}
function sceneNote(d) {
  if (d.sport === 'swim' && d.poolM) return `레인 길이(${d.poolM}m)와 거리는 기록에 적힌 값, 움직임은 장식입니다.`;
  if (d.sport === 'run' && d.km) return `바퀴 수는 적힌 거리 ÷ 400m${d.paceSec ? ', 달리는 빠르기는 평균 페이스' : ''}. 트랙은 장식입니다.`;
  if (d.sport === 'other' && d.sub) return `장면: ${d.sub}(이 주 기타 중 가장 많이 한 것). 숫자는 적힌 시간 합계입니다.`;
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
    const d = sportSceneData(btn.dataset.spOpen, model, st, latest);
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
    if (!b.kmCount || b.timed !== b.kmCount || !b.minutes) return null;
    return { totalKm: b.km, paceSec: b.minutes * 60 / b.km };
  }
  return null;
}

// 목록에서는 시각을 왼쪽 칸에 따로 보여 주므로 문장 앞의 시각·시간대는 뺀다
function stripClock(text) {
  return text.replace(RE_RANGE, '').replace(/^\s*([01]?\d|2[0-3]):[0-5]\d(?!:)\s*/, '').replace(/^\s*·\s*/, '').trim() || text;
}

/* ④ 일간 타임라인: 시각 축 위에 실제 막대·예정 점선·이동 띠, 시각 없는 기록은 따로 */
function timeline(model) {
  if (!model.days.length) return section('daily-records', '', head('DAILY', '일간 타임라인', 'daily-records') + emptyState('날짜(예: 12월 6일)로 시작하는 기록이 들어오면 하루 흐름을 시각 순서로 보여 줍니다.'));
  const timed = model.days.flatMap(d => d.items.filter(i => i.start != null));
  let from = 5 * 60, to = 24 * 60;
  timed.forEach(i => { from = Math.min(from, Math.floor(i.start / 60) * 60); if (i.end != null && i.end > i.start) to = Math.max(to, Math.ceil(i.end / 60) * 60); });
  const span = to - from;
  const pct = m => ((m - from) / span * 100).toFixed(2);
  const ticks = [];
  for (let t = from; t <= to; t += 180) ticks.push(`<span style="left:${pct(t)}%">${hhmm(t)}</span>`);
  const kindLabel = { workout: '운동', meal: '식사', sleep: '수면', move: '이동', event: '도착·출발', weight: '체중', note: '메모' };
  const rows = model.days.map(day => {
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
  return section('daily-records', '', `${head('DAILY', '일간 타임라인', 'daily-records', '<div class="legend tl-legend"><span><i class="lg-bar"></i>실제</span><span><i class="lg-plan"></i>예정·미확인</span><span><i class="lg-move"></i>이동</span><span><i class="lg-dot"></i>시각 기록</span></div>')}
    <div class="tl-axis" aria-hidden="true">${ticks.join('')}</div>${rows}`);
}

/* ⑤ 식단: 하루 끼니 타임라인(아침·점심·저녁·간식·보급), 민트밥, 아침 기본, 식사 맥락, 사진, 보급 게이지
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

function slotRow(m, day) {
  const state = mealState(m);
  const time = m.time != null ? `${hhmm(m.time)}${m.timeEnd != null ? `–${hhmm(m.timeEnd)}` : ''}` : null;
  const foods = m.foods?.length
    ? `<ul class="ml-foods">${m.foods.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`
    : `<p class="ml-none">${m.missing ? '기록 없음' : m.preset ? esc(PRESET_ITEMS) : '메뉴 미기록'}</p>`;
  return `<li class="ml-slot is-${state}${m.supply ? ' is-supply' : ''}">
    <span class="ml-buddy${state === 'pending' ? ' is-pending' : ''}">${buddyHTML(m, state)}</span>
    <div class="ml-body">
      <p class="ml-top"><b class="ml-name">${esc(m.slot === '식사' ? '끼니 미확인' : m.slot)}</b>${m.missing ? '' : `<span class="ml-time tnum${time ? '' : ' unknown'}">${time || '시각 미확인'}</span>`}<span class="ml-rate ml-rate--${state}">${RATE_LABEL[state]}</span>${ctxTag(m.ctx)}${m.preset ? presetTag() : ''}${m.photoNote ? '<span class="ml-ctx">사진 언급 · 링크 없음</span>' : ''}</p>
      ${foods}
      ${m.supply && !m.missing ? fuelBlock(m, day) : (m.gut ? `<p class="ml-meta">속 상태 “${esc(m.gut)}”</p>` : '')}
    </div>
    ${photoFrame(m)}
  </li>`;
}

// 빈 칸: 기본 끼니(아침·점심·저녁)는 늘 보이고, 보급은 그날 60분 이상 완료 운동이 있을 때만 "보급 기록 없음"으로
function emptySlot(slot, day) {
  let note = '기록 없음';
  if (slot === '보급') {
    const ws = day.items.filter(i => i.kind === 'workout' && SPORTS.includes(i.sport) && DONE.has(i.status) && i.minutes >= 60);
    note = `보급 기록 없음 · 이날 운동 ${ws.map(w => `${esc(chipTitle(w.text))} ${dur(Math.round(w.minutes))}`).join(', ')}`;
  }
  return `<li class="ml-slot is-none is-empty"><span class="ml-buddy">${buddyHTML(null, 'none', { label: `민트밥 미기록 · ${slot}` })}</span>
    <div class="ml-body"><p class="ml-top"><b class="ml-name">${slot}</b><span class="ml-rate ml-rate--none">미기록</span></p><p class="ml-none">${note}</p></div></li>`;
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

function meals(model) {
  const perDay = model.days.map((d, i) => ({ d, i, ms: dayMeals(d) }));
  const withMeals = perDay.filter(x => x.ms.length);
  if (!withMeals.length) return section('meal-records', 'ml-section', head('FUEL', '식단', 'meal-records') + emptyState('하루 기록에 "• 식사: 아침 07:10 아침 기본, 점심 …" 줄이 들어오면 끼니별로 보여 줍니다.'));
  const all = withMeals.flatMap(x => x.ms).filter(m => !m.missing);
  const rated = all.filter(m => m.rating);
  const untimed = all.filter(m => m.time == null);
  const photos = all.filter(m => m.photo);
  const presetDays = perDay.filter(x => x.ms.some(m => m.slot === '아침' && m.preset));

  // 주간 띠: 날마다 대표 표정(mini). 평가가 있는 끼니만 평균(계산값), 없으면 평가 전, 끼니가 없으면 미기록
  const week = `<ol class="ml-week" aria-label="요일별 식단 대표 표정">${perDay.map(({ d, i, ms }) => {
    const rep = dayRep(ms);
    const n = ms.filter(m => !m.missing).length;
    const preset = ms.some(m => m.slot === '아침' && m.preset);
    const tip = `${dayLong(d)} · ${n}끼 · ${rep.n ? `평가 ${rep.n}건 평균 ${RATE_LABEL[rep.state]}(계산값)` : RATE_LABEL[rep.state]}${preset ? ` · ${PRESET_NAME}` : ''}`;
    const inner = `<span class="ml-week-buddy${rep.state === 'pending' ? ' is-pending' : ''}">${buddyHTML(null, rep.state, { mini: true, label: tip })}${preset ? `<i class="ml-week-sp">${SWEET_POTATO}</i>` : ''}</span><b>${esc(dayShort(d))}</b><small>${n ? `${n}끼` : '–'}</small>`;
    return `<li>${n ? `<a href="#meal-day-${i}" title="${esc(tip)}">${inner}</a>` : `<span class="is-empty" title="${esc(tip)}">${inner}</span>`}</li>`;
  }).join('')}</ol>`;

  const presetBar = `<div class="ml-presetbar">${presetTag(true)}<span>${PRESET_ITEMS}</span><strong class="tnum">${presetDays.length}/${model.days.length}일</strong><span class="ml-presetdots" aria-hidden="true">${perDay.map(({ d, ms }) => `<i class="${ms.some(m => m.slot === '아침' && m.preset) ? 'on' : ''}">${esc(dayShort(d))}</i>`).join('')}</span></div>`;

  const metrics = `<div class="metrics ml-metrics">
    <div class="metric"><span>기록한 끼니</span><strong class="tnum">${all.length}</strong></div>
    <div class="metric"><span>평가 적힘</span><strong class="tnum">${rated.length}<small class="u">/${all.length}</small></strong></div>
    <div class="metric"><span>시각 미확인</span><strong class="tnum">${untimed.length}</strong></div>
    <div class="metric"><span>사진 링크</span><strong class="tnum">${photos.length}</strong></div></div>`;

  const cards = withMeals.map(({ d, i, ms }) => {
    const has = s => ms.some(m => m.slot === s);
    const rows = [];
    MEAL_SLOTS.forEach(s => {
      const list = ms.filter(m => m.slot === s);
      if (list.length) rows.push(...list.map(m => slotRow(m, d)));
      else if (MAIN_SLOTS.includes(s)) rows.push(emptySlot(s, d));
      else if (s === '보급' && !has('보급') && d.items.some(w => w.kind === 'workout' && SPORTS.includes(w.sport) && DONE.has(w.status) && w.minutes >= 60)) rows.push(emptySlot('보급', d));
    });
    const rep = dayRep(ms);
    const n = ms.filter(m => !m.missing).length;
    return `<article class="ml-day" id="meal-day-${i}" aria-label="${esc(dayLong(d))} 식단">
      <header class="ml-day-head"><b>${esc(dayLong(d))}</b><span>${n}끼 · ${rep.n ? `평가 ${rep.n}건 평균 ${RATE_LABEL[rep.state]}(계산값)` : '평가 전'}</span></header>
      <ol class="ml-line">${rows.join('')}</ol></article>`;
  }).join('');

  const note = rated.length
    ? '표정은 기록에 적힌 평가를 그대로 보여 줍니다. 하루 대표 표정은 평가가 적힌 끼니만 평균한 계산값입니다.'
    : '평가 단계가 적혀 있지 않아 민트밥은 "평가 전"(회색·반투명) 표정으로 둡니다. 판정은 기록 쪽에서 정합니다.';
  return section('meal-records', 'ml-section', `${head('FUEL', '식단', 'meal-records', `<span class="chip">${all.length}끼 · 평가 ${rated.length}</span>`)}
    ${week}${presetBar}${metrics}
    <div class="ml-days">${cards}</div>
    <p class="summary">${note} 보급 게이지는 시간당 탄수화물이 적혔거나 연결된 운동 시간으로 나눌 수 있을 때만 그립니다(눈금 0~120g/h).</p>`);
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

/* ⑦ 주말 검토: 관찰(사실) ↔ 해석(민트 말풍선), 다음 주 조정, 확인 필요 */
function review(model, st) {
  const r = model.review;
  const C = Cmp();
  const pending = st.unconfirmed.length ? `<div class="rv-pending"><p class="tl-sub">확인 필요</p><ul class="pa-list">${st.unconfirmed.map(w => `<li>${C ? C.statusChip(w.status, { sport: w.sport, title: w.text.slice(0, 50) }) : esc(w.text)}</li>`).join('')}</ul></div>` : '';
  if (!r || (!r.items.length && !r.notes.length)) return section('weekend-review', '', head('WEEKEND REVIEW', '주말 검토', 'weekend-review') + emptyState('"## 주말 검토" 구획에 관찰·해석·다음 주 조정이 적히면 이곳에 정리합니다.') + pending);
  const kindOf = t => (/^(해석|판단|원인)\s*[:：]/.test(t) || /해석|때문|원인|으로 보임|것 같/.test(t) ? 'interp'
    : /^(다음\s*주|조정|유지|바꿀|변경할)\s*[:：]?/.test(t) || /다음\s*주|조정|유지할|바꿀/.test(t) ? 'next' : 'obs');
  const groups = { obs: [], interp: [], next: [] };
  r.items.forEach(i => groups[kindOf(i.text)].push(i.text.replace(/^(관찰|해석|판단|원인|다음\s*주|조정)\s*[:：]\s*/, '')));
  const list = (arr, cls) => `<ol class="${cls}">${arr.map(t => `<li>${esc(t)}</li>`).join('')}</ol>`;
  return section('weekend-review', 'rv-card', `${head('WEEKEND REVIEW', esc(r.label), 'weekend-review')}
    ${r.notes.length ? `<p class="hl-intro">${r.notes.map(esc).join('<br>')}</p>` : ''}
    <div class="rv-cols">
      <div><h3><span class="rv-k rv-obs">관찰</span>기록된 사실</h3>${groups.obs.length ? list(groups.obs, 'rv-obs-list') : '<p class="rv-none">관찰 항목 없음</p>'}</div>
      <div><h3><span class="rv-k rv-int">해석</span>연결해 본 의미</h3>${groups.interp.length ? list(groups.interp, 'rv-int-list') : '<p class="rv-none">해석 문장이 적혀 있지 않아요. 화면은 해석을 만들지 않습니다.</p>'}</div>
    </div>
    ${groups.next.length ? `<div class="rv-next"><h3>다음 주 조정</h3>${list(groups.next, 'rv-next-list')}</div>` : ''}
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
  if (stack && C) C.stackedBars(stack, st.perDay, { label: '날짜별 종목 운동 시간', width: 380, height: 190 });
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
