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

import { esc, dur, countIn, mountScene, stopScenes, reducedMotion } from './views.js';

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
function headline(model, st) {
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
    return `<li class="cmp-sp-${s}">${badge(s)}<div><span class="name">${LABEL[s]}</span>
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
    ${head('THIS WEEK', '주간 헤드라인', 'overview', `<span class="chip">${esc(periodLabel(model) || '기간 미확인')}</span>`)}
    ${intro}
    <div class="hl-grid">
      <div class="ring-wrap hl-ring">${ringBox}<ul class="ring-list">${list}</ul></div>
      <div class="metrics hl-metrics">${tiles}</div>
    </div>
    ${tri ? `<figure class="scene-card hl-scene" data-tri="1"><div class="scene" aria-hidden="true"></div>
      <figcaption>${st.hasPlanStates ? '바다→도로→길 구간 길이는 종목별 운동 시간 비율, 캐릭터 위치는 계획 세션 수행률입니다.' : '바다→도로→길 구간 길이는 이번 기록의 종목별 운동 시간 비율입니다(계획 세션 정보가 없어 진행률은 표시하지 않음).'}</figcaption></figure>` : ''}`);
}

// 칩 제목: 시각·기기 시간·거리·레인 조각을 빼고 운동 이름만(그 값들은 칩 아래 보조 줄에 따로 표시)
function chipTitle(text) {
  const segs = text.replace(RE_RANGE, '').replace(/^\s*([01]?\d|2[0-3]):[0-5]\d(?!:)\s*/, '').split(/\s+·\s+/);
  const keep = segs.filter((seg, i) => i === 0 || !(RE_HMS.test(seg) || /^[\d,.]+\s*(km|m|분)$/i.test(seg.trim()) || /^(25|50)\s*m\s*(레인|풀)/.test(seg.trim())));
  return keep.join(' · ').trim().slice(0, 60) || text.slice(0, 60);
}

/* ② 계획 vs 실제: 요일별 상태 칩 + 상태 개수 */
function planActual(model, st) {
  const days = model.days.filter(d => d.items.some(i => i.kind === 'workout'));
  if (!days.length) return section('plan-actual', '', head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual') + emptyState('하루 기록에 운동 항목이 들어오면 요일별 상태(완료·변경·미실행·미확인·후보)를 보여 줍니다.'));
  const C = Cmp();
  const chip = it => {
    const title = chipTitle(it.text);
    const note = [it.start != null ? `${hhmm(it.start)}${it.end != null ? `–${hhmm(it.end)}` : ''}` : null, it.minutes != null ? dur(it.minutes) : null, it.km != null ? fmtKm(it.km, it.sport) : null].filter(Boolean).join(' · ') || null;
    if (it.status && C) return C.statusChip(it.status, { sport: it.sport === 'rest' ? undefined : it.sport, title, note });
    return `<span class="cmp-chip rp-chip-plain cmp-sp-${it.sport}"><span class="cmp-chip__ico">${C ? C.icon(C.iconKey(it.sport, it.sub)) : ''}</span><span class="cmp-chip__txt"><span class="cmp-chip__title">${esc(title)}</span><span class="cmp-tag">상태 미표기</span></span></span>`;
  };
  const cols = days.map(d => `<div class="pa-day"><div class="pa-head"><strong>${esc(dayShort(d))}</strong><span>${d.month}.${d.date}</span></div>
    <ul class="pa-list">${d.items.filter(i => i.kind === 'workout').map(i => `<li>${chip(i)}</li>`).join('')}</ul></div>`).join('');
  const order = ['done', 'cand-done', 'changed', 'planned', 'unconfirmed', 'missed', 'unrecorded', 'cand-skip', 'rest', 'none'];
  const counts = order.filter(k => st.statusCount[k]).map(k => `<li>${k === 'none' ? '<span class="rp-dot"></span>상태 미표기' : (C ? C.statusChip(k) : k)}<b class="tnum">${st.statusCount[k]}</b></li>`).join('');
  const note = st.hasPlanStates
    ? `계획 ${st.planned}개 중 <b>${st.done}개</b> 수행${st.unconfirmed.length ? ` · 확인 필요 ${st.unconfirmed.length}개` : ''}. 선택하지 않은 후보는 계획 수에서 뺍니다.`
    : '이 기록에는 예정·미실행 같은 계획 상태가 적혀 있지 않아, 실측값이 있는 운동만 완료로 표시했습니다.';
  return section('plan-actual', '', `${head('PLAN VS ACTUAL', '계획과 실제', 'plan-actual')}
    <div class="pa-wrap"><div class="pa-grid" style="--n:${days.length}">${cols}</div><ul class="pa-counts" aria-label="상태별 개수">${counts}</ul></div>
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
    const scene = sceneFor(s, model, b);
    return `<article class="tr-sport cmp-sp-${s}${scene ? ' has-scene' : ''}">
      ${scene ? `<div class="scene-card tr-scene" data-scene="${s}"><div class="scene" aria-hidden="true"></div></div>` : ''}
      <div class="tr-body"><div class="tr-top">${badge(s, null, 'lg')}<strong>${LABEL[s]}</strong></div>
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
    <div class="tr-zone"><span class="eyebrow">INTENSITY</span><p>강도 분포(Z1~Z5)는 존별 시간이 기록되면 표시합니다. <span class="rp-wait">기록 대기</span></p></div>`);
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

/* ⑤ 식단: 민트밥 표정(평가가 적힌 경우만), 아침 기본 배지, 보급 게이지 */
function meals(model) {
  const days = model.days.map(d => ({ d, meals: d.items.filter(i => i.kind === 'meal').flatMap(i => i.meals) })).filter(x => x.meals.length);
  if (!days.length) return section('meal-records', '', head('FUEL', '식단', 'meal-records') + emptyState('하루 기록에 "• 식사: 아침 …, 점심 …" 줄이 들어오면 끼니별로 보여 줍니다.'));
  const MB = window.MealBuddy;
  const all = days.flatMap(x => x.meals);
  const rated = all.filter(m => m.rating);
  const supplies = all.filter(m => m.supply);
  const slot = m => {
    const label = m.rating ? `민트밥 ${MB?.STATE_LABEL[m.rating] ?? ''}` : '민트밥 평가 없음';
    const svg = MB ? MB.mealBuddySVG(m.rating || 'none', { label, topping: m.preset ? 'breakfast' : undefined, props: m.supply ? ['gel'] : undefined }) : '';
    return `<li class="ml-slot${m.rating ? '' : ' is-unrated'}"><span class="ml-buddy">${svg}</span><div><p class="ml-slot-head"><b>${esc(m.slot)}</b>${m.time != null ? `<span class="tnum">${hhmm(m.time)}</span>` : ''}${m.preset ? '<span class="cmp-tag ml-tag">아침 기본</span>' : ''}</p>
      <p class="ml-text">${esc(m.text.replace(/^(아침|점심|저녁|간식|야식|보급)\s*/, '').replace(/\s*[(（]\s*(아주 좋음|좋음|보통|아쉬움|나쁨)\s*[)）]/, '').trim() || m.text)}</p><p class="ml-rate">${m.rating ? `평가 · ${MB?.STATE_LABEL[m.rating] ?? ''}` : '평가 없음'}</p></div></li>`;
  };
  const gauge = supplies.length ? `<div class="ml-fuel"><p class="tl-sub">보급</p>${supplies.map(m => {
    const v = m.carbsPerHour;
    return `<div class="ml-gauge"><span>${esc(m.text)}</span><div class="ml-bar" role="img" aria-label="시간당 탄수화물 ${v != null ? `${v}g` : '미확인'}">${v != null ? `<i style="--p:${Math.min(v / 120, 1).toFixed(3)}"></i>` : ''}</div><b class="tnum">${v != null ? `${v}g/h` : '미확인'}</b></div>`;
  }).join('')}<p class="ml-scale">눈금 0~120g/h · 판정 기준은 기록 쪽에서 정합니다.</p></div>` : '';
  return section('meal-records', '', `${head('FUEL', '식단', 'meal-records', `<span class="chip">${all.length}끼 · 평가 ${rated.length}</span>`)}
    ${days.map(({ d, meals: ms }) => `<div class="ml-day"><p class="ml-date">${esc(dayLong(d))}</p><ul class="ml-slots">${ms.map(slot).join('')}</ul></div>`).join('')}
    ${gauge}
    <p class="summary">${rated.length ? '표정은 기록에 적힌 평가를 그대로 보여 줍니다.' : '평가 단계가 적혀 있지 않아 민트밥은 "평가 없음" 표정으로 둡니다. 판정은 기록 쪽에서 정합니다.'}${supplies.length ? '' : ' 보급 기록은 없습니다.'}</p>`);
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

export function renderReport(container, body) {
  stopScenes(container);
  const model = parseBody(body);
  const st = summarize(model);
  container.innerHTML = [
    headline(model, st),
    planActual(model, st),
    training(model, st),
    timeline(model),
    `<div class="grid-2 rp-pair">${meals(model)}${recovery(model)}</div>`,
    review(model, st),
    others(model),
  ].join('');
  container.hidden = false;
  hydrate(container, model, st);
  return { model, summary: st, period: periodLabel(model) };
}

function hydrate(root, model, st) {
  const C = Cmp();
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
  // 종목 장면: 실제 값이 있는 카드에만
  const SS = window.SportScenes;
  const tri = root.querySelector('.hl-scene');
  if (tri && SS) {
    const m = { swim: st.bySport.swim.minutes, bike: st.bySport.bike.minutes, run: st.bySport.run.minutes };
    mountScene(tri, el => SS.renderTriathlonScene(el, st.hasPlanStates && st.planned
      ? { minutes: m, planned: st.planned, done: st.done }
      : { minutes: m, decorative: true }));
  }
  root.querySelectorAll('.tr-scene').forEach(card => {
    const sport = card.dataset.scene;
    const b = st.bySport[sport];
    const data = sceneFor(sport, model, b);
    if (!data || !SS) return;
    if (sport === 'swim') mountScene(card, el => SS.renderSwimScene(el, { ...data, fins: false, sessions: [] }));
    if (sport === 'run') mountScene(card, el => SS.renderRunScene(el, data));
  });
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
