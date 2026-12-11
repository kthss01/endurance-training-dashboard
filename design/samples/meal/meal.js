/*
 * 식단 캐릭터 샘플 페이지
 * - 데이터: window.SAMPLE (shared/sample-data.js, 합성 데이터)
 * - 캐릭터: window.MealBuddy (meal-buddy.js)
 * - 평가는 meals[].rating 값을 그대로 표시한다. 하루·보급 "평균"만 화면에서 계산하며, 계산임을 표시한다.
 */
(function () {
  'use strict';

  const { meals, workouts, week } = window.SAMPLE;
  const U = window.SAMPLE_UTIL;
  const { RATINGS, STATE_LABEL, normalize, mealBuddySVG } = window.MealBuddy;
  // 콘셉트 비교 페이지(concepts.html)에서 ?concept=bowl|onigiri|bento 로 들어오면 그 안으로 그린다
  const conceptParam = new URLSearchParams(location.search).get('concept');
  if (conceptParam) window.MealBuddy.setDefaultConcept(conceptParam);

  const SCORE = { great: 5, good: 4, okay: 3, meh: 2, bad: 1 };
  const BY_SCORE = { 5: 'great', 4: 'good', 3: 'okay', 2: 'meh', 1: 'bad' };
  // 색만으로 구분하지 않도록 평가마다 기호를 함께 쓴다
  const GLYPH = { great: '★', good: '✓', okay: '–', meh: '~', bad: '↓', none: '?' };
  const STATE_NOTE = {
    great: { look: '점프 · 별 눈 · 만세 · 반짝이', energy: '에너지 가득' },
    good: { look: '웃음 · 엄지 척', energy: '든든함' },
    okay: { look: '앉아서 무표정', energy: '그럭저럭' },
    meh: { look: '배 잡고 땀방울', energy: '속이 불편' },
    bad: { look: '녹아내림 · 회색 · 배터리 한 칸', energy: '에너지 바닥' },
    none: { look: '점선 유령 · 물음표', energy: '기록 없음 — 나쁨과 다름' }
  };
  const SLOTS = ['아침', '점심', '저녁', '간식', '보급'];
  const MAIN_SLOTS = ['아침', '점심', '저녁']; // 빈 칸을 "미기록"으로 세는 기본 끼니
  const TARGET_CARBS_PER_H = 60; // [제안] 목표 시간당 탄수화물 — 기록 쪽 설정값으로 대체 예정
  const GAUGE_MAX = 90;

  const days = U.weekDates();
  const workoutById = Object.fromEntries(workouts.map((w) => [w.id, w]));
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- 공통 계산 ---------- */

  const isRated = (row) => RATINGS.includes(row.rating);
  // 행이 있는데 평가가 없으면 "미평가", 행 자체가 없으면 "미기록"
  const ratingText = (row) => (!row ? '미기록' : isRated(row) ? STATE_LABEL[row.rating] : '미평가');
  const mealsOn = (date) => meals.filter((m) => m.date === date);
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  const dayLabel = (d) => `${Number(d.date.slice(5, 7))}/${d.dayNum}(${d.day})`;
  const sortByTime = (a, b) => (a.time || '99:99').localeCompare(b.time || '99:99');

  // 기록된 평가의 산술 평균을 가장 가까운 단계로 반올림 (표시용 대표 표정)
  function averageRating(rows) {
    const rated = rows.filter(isRated);
    if (!rated.length) return { rating: 'none', n: 0, avg: null };
    const avg = rated.reduce((s, r) => s + SCORE[r.rating], 0) / rated.length;
    return { rating: BY_SCORE[Math.round(avg)], n: rated.length, avg };
  }

  // 보급 소품: 음식명에서 표시용으로만 추정 (기록 쪽에 supplyType 필드 제안)
  function propsFor(rows) {
    const text = rows.map((r) => r.food).join(' ');
    const props = [];
    if (/젤/.test(text)) props.push('gel');
    if (/음료|ml|물/.test(text)) props.push('bottle');
    return props.length ? props : ['bottle'];
  }

  const chip = (rating, text) => {
    const s = normalize(rating);
    return `<span class="chip chip--${s}"><span class="chip-dot" aria-hidden="true">${GLYPH[s]}</span>${esc(text ?? STATE_LABEL[s])}</span>`;
  };

  const sportChip = (sport) => `<span class="sport sport--${sport}">${esc(U.sportLabel[sport] || sport)}</span>`;

  /* ---------- 12월 식사 계획(docs/DESIGN.md 12월 절) 표시 ---------- */
  const PRESET = '아침 기본'; // 고구마 1개·달걀 2개·사과 1개
  const isWeekend = (d) => d.day === '토' || d.day === '일';
  // 평일 계획: 점심은 동료, 저녁은 월·수·금 집 / 화·목 수영장 전 외식(유력). 주말은 자유
  const planFor = (d) => isWeekend(d) ? null
    : { 아침: PRESET, 점심: '동료', 저녁: (d.day === '화' || d.day === '목') ? '외식(수영장 전)' : '집' };
  const ICON_PATH = {
    동료: '<circle cx="5.5" cy="5" r="2.3"/><circle cx="10.5" cy="5" r="2.3"/><path d="M1.5 13c0-2.5 1.8-4 4-4s4 1.5 4 4M8 9.3c.7-.2 1.5-.3 2.5-.3 2.2 0 4 1.5 4 4"/>',
    집: '<path d="M2 7.5L8 2.5l6 5M3.8 6.2V13.5h8.4V6.2M6.6 13.5v-3.6h2.8v3.6"/>',
    외식: '<path d="M4.5 1.8v12.4M2.6 1.8v3.6a1.9 1.9 0 0 0 3.8 0V1.8M11.5 14.2V1.8c-1.8.8-2.6 2.8-2.6 5.4h2.6"/>',
    회사: '<path d="M3 14.2V2.2h7v12M10 6.2h3v8M1.8 14.2h12.4M5.2 4.8h2.6M5.2 7.6h2.6M5.2 10.4h2.6"/>'
  };
  const ctxIcon = (w) => ICON_PATH[w] ? `<svg class="ctx-svg" viewBox="0 0 16 16" aria-hidden="true">${ICON_PATH[w]}</svg>` : '';
  const ctxTag = (w) => w ? `<span class="ctx ctx--${esc(w)}" title="식사 맥락: ${esc(w)}">${ctxIcon(w)}${esc(w)}</span>` : '';
  const SWEET_POTATO = '<svg class="sp-svg" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 10.5C1.6 8.4 3.4 4.6 7 3.4s6.4.2 6.6 2.4c.2 2.6-2.6 5.6-6.2 6.6-1.9.5-3.4.1-4.4-1.9Z" fill="#B0577E"/><path d="M13.2 4.6l1.6-1.6" stroke="#5C8A3C" stroke-width="1.6" stroke-linecap="round"/></svg>';
  const presetBadge = (row) => row && row.preset ? `<span class="preset" title="${esc(row.preset)}: 고구마 1개·달걀 2개·사과 1개">${SWEET_POTATO}${esc(row.preset)}</span>` : '';
  const dayKind = (d) => isWeekend(d) ? '<span class="kind kind--free">주말 · 자유</span>' : '<span class="kind kind--plan">평일 · 계획</span>';

  // 사진 링크 → 썸네일 주소. 이미지 파일 주소는 그대로, Google Drive 공유 링크는 썸네일 주소로 바꾼다.
  // 그 밖의 링크(앨범 등)는 썸네일 없이 링크 아이콘만 보여 준다.
  function photoThumb(url) {
    const s = String(url);
    if (/^data:image\//.test(s) || /\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(s)) return s;
    const m = s.match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:export=\w+&)?id=)([\w-]{10,})/);
    return m ? `https://drive.google.com/thumbnail?id=${m[1]}&sz=w160` : null;
  }
  // 썸네일을 못 불러오면(권한·삭제 등) 카메라 아이콘 틀로 되돌린다
  window.__mealPhotoFallback = (img) => { img.closest('.photo')?.classList.add('photo-broken'); img.remove(); };
  const photoFrame = (row) => {
    if (!row || !row.photo) return `<span class="photo" aria-label="사진 없음" data-tip="사진 링크 없음">${CAMERA}</span>`;
    const thumb = photoThumb(row.photo);
    const tip = `${row.meal} 사진 열기 (새 창)`;
    return `<a class="photo has-photo${thumb ? ' has-thumb' : ''}" href="${esc(row.photo)}" target="_blank" rel="noopener" aria-label="${esc(tip)}" data-tip="${esc(tip)}">${CAMERA}${thumb ? `<img src="${esc(thumb)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="__mealPhotoFallback(this)">` : ''}</a>`;
  };

  const CAMERA = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="13.2" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>`;

  /* ---------- 1. 캐릭터 시트 ---------- */

  function renderSheet() {
    const states = [...RATINGS, 'none'];
    $('sheetGrid').innerHTML = states.map((s) => `
      <figure class="sheet-item sheet-item--${s}">
        <div class="buddy buddy--lg">${mealBuddySVG(s)}</div>
        <div class="sheet-minis" aria-hidden="true"><span class="buddy buddy--xs">${mealBuddySVG(s, { size: 'mini' })}</span><span class="buddy buddy--xs on-white">${mealBuddySVG(s, { size: 'mini' })}</span></div>
        <figcaption>
          <strong>${chip(s)}</strong>
          <span class="look">${STATE_NOTE[s].look}</span>
          <span class="energy">${STATE_NOTE[s].energy}</span>
          <code>${s === 'none' ? 'rating 없음' : `rating: '${s}'`}</code>
        </figcaption>
      </figure>`).join('');

    const poses = [
      { props: ['gel'], rating: 'good', text: '젤' },
      { props: ['bottle'], rating: 'great', text: '물병' },
      { props: ['gel', 'bottle'], rating: 'meh', text: '젤 + 물병' }
    ];
    $('propsRow').innerHTML = poses.map((p) => `
      <figure class="prop-item">
        <div class="buddy buddy--md">${mealBuddySVG(p.rating, { props: p.props })}</div>
        <figcaption><strong>${p.text}</strong>${chip(p.rating)}</figcaption>
      </figure>`).join('');
  }

  /* ---------- 2. 하루 카드 ---------- */

  let selected = '2026-12-05'; // 보급이 있는 토요일을 처음 보여 준다

  function renderDayTabs() {
    $('dayTabs').innerHTML = days.map((d) => {
      const avg = averageRating(mealsOn(d.date));
      return `<button type="button" class="day-tab" data-date="${d.date}" aria-pressed="${d.date === selected}"
          aria-label="${dayLabel(d)} 평균 ${STATE_LABEL[avg.rating]}">
          <span class="buddy buddy--xs">${mealBuddySVG(avg.rating, { size: 'mini' })}</span>
          <span class="dt-day">${d.day}</span><span class="dt-num">${d.dayNum}</span>
        </button>`;
    }).join('');
  }

  function slotRow(slot, row, date) {
    if (!row) {
      // 빈 슬롯: 미기록 표정. 보급 칸이면 그날 훈련을 같이 보여 준다(판정 없이 사실만)
      let note = '기록 없음';
      if (slot === '보급') {
        const ws = workouts.filter((w) => w.date === date && w.attendance === '참석');
        note = ws.length
          ? `보급 기록 없음 · 이날 훈련 ${ws.map((w) => `${esc(w.name)} ${U.dur(w.deviceMin)}`).join(', ')}`
          : '이날 훈련 없음';
      }
      return `<li class="slot slot--empty">
          <div class="buddy buddy--sm">${mealBuddySVG('none', { label: `민트밥 미기록 · ${slot}` })}</div>
          <div class="slot-body">
            <div class="slot-top"><span class="slot-name">${slot}</span>${chip('none')}</div>
            <p class="slot-food muted">${note}</p>
          </div>
          ${photoFrame(null)}
        </li>`;
    }
    const isSupply = row.meal === '보급';
    const w = isSupply && row.workoutId ? workoutById[row.workoutId] : null;
    const extra = isSupply
      ? `<p class="slot-meta">${row.carbsG != null ? `탄수화물 ${row.carbsG}g` : '탄수화물 미확인'}${row.gut ? ` · 속 상태 “${esc(row.gut)}”` : ''}${w ? ` · ${esc(w.name)}` : ''}</p>`
      : '';
    return `<li class="slot${isSupply ? ' slot--supply' : ''}">
        <div class="buddy buddy--sm">${mealBuddySVG(row.rating, { props: isSupply ? propsFor([row]) : [], topping: row.preset === PRESET ? 'breakfast' : null, label: `민트밥 ${ratingText(row)} · ${slot}${row.preset ? ` · ${row.preset}` : ''}` })}</div>
        <div class="slot-body">
          <div class="slot-top"><span class="slot-name">${slot}</span>
            <span class="slot-time${row.time ? '' : ' unknown'}">${row.time || '시각 미확인'}</span>
            ${chip(isRated(row) ? row.rating : 'none', ratingText(row))}${ctxTag(row.with)}${presetBadge(row)}</div>
          <p class="slot-food">${esc(row.food)}</p>
          ${extra}
        </div>
        ${photoFrame(row)}
      </li>`;
  }

  function renderDay() {
    const d = days.find((x) => x.date === selected);
    const rows = mealsOn(selected);
    const avg = averageRating(rows);
    const mainFilled = MAIN_SLOTS.filter((s) => rows.some((r) => r.meal === s)).length;
    const photos = rows.filter((r) => r.photo).length;

    $('daySub').textContent = `${dayLabel(d)} · 끼니 슬롯마다 기록 1건씩, 같은 슬롯에 여러 건이면 시각 순`;
    $('daySummary').innerHTML = `
      <div class="buddy buddy--md">${mealBuddySVG(avg.rating, { label: `민트밥 하루 평균 ${STATE_LABEL[avg.rating]}` })}</div>
      <div>
        <p class="ds-title">${dayLabel(d)} 대표 표정 ${chip(avg.rating)}</p>
        <p class="ds-meta">평가 ${avg.n}건 평균${avg.avg != null ? ` ${avg.avg.toFixed(1)}점(5점 환산, 계산값)` : ''} · 기본 끼니 ${mainFilled}/3 · 사진 ${photos}/${rows.length}</p>
        <p class="ds-plan">${dayKind(d)}${(() => {
          const p = planFor(d);
          if (!p) return '<span class="muted">계획 없음 · 실제 사진이나 메모로 기록</span>';
          return `<span class="muted">${p.아침} · 점심 ${p.점심} · 저녁 ${p.저녁}</span>`;
        })()}</p>
      </div>`;

    renderDayLine(d, rows);
    $('slots').innerHTML = SLOTS.map((slot) => {
      const inSlot = rows.filter((r) => r.meal === slot).sort(sortByTime);
      return inSlot.length ? inSlot.map((r) => slotRow(slot, r, selected)).join('') : slotRow(slot, null, selected);
    }).join('');

    document.querySelectorAll('.day-tab').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.date === selected)));
    document.querySelectorAll('.strip-col').forEach((c) => c.classList.toggle('is-selected', c.dataset.date === selected));
  }

  // 하루 끼니 타임라인: 05~25시 축 위에 끼니(평가 점)와 훈련 구간을 실제 시각 순으로 놓는다.
  // 시각 없는 기록은 축에 올리지 않고 "시각 미확인" 칸에 따로 둔다(운영 기준 4항).
  const LINE_START = 5 * 60, LINE_END = 25 * 60;
  const linePct = (min) => ((Math.min(LINE_END, Math.max(LINE_START, min)) - LINE_START) / (LINE_END - LINE_START)) * 100;
  function renderDayLine(d, rows) {
    const timed = rows.filter((r) => r.time).sort(sortByTime);
    const untimed = rows.filter((r) => !r.time);
    const ws = workouts.filter((w) => w.date === d.date && w.start && w.end);
    const bands = ws.map((w) => {
      const s = toMin(U.hhmm(w.start)), e = toMin(U.hhmm(w.end));
      const tip = `${w.name} ${U.hhmm(w.start)}–${U.hhmm(w.end)}`;
      return `<span class="dl-band dl-band--${w.sport}" style="left:${linePct(s)}%;width:${Math.max(0.8, linePct(e) - linePct(s))}%" data-tip="${esc(tip)}" tabindex="0" aria-label="${esc(tip)}"></span>`;
    }).join('');
    // 가까운 시각끼리 겹치지 않게 라벨 높이를 번갈아 둔다
    let lastPct = -99, lane = 0;
    const marks = timed.map((r) => {
      const p = linePct(toMin(r.time));
      lane = p - lastPct < 7 ? (lane + 1) % 2 : 0;
      lastPct = p;
      const s = isRated(r) ? r.rating : 'none';
      const tip = `${r.time} ${r.meal} · ${r.food}${r.with ? ` · ${r.with}` : ''} · ${ratingText(r)}`;
      return `<span class="dl-mark dl-lane${lane}" style="left:${p}%"><span class="dot dot--${s}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${GLYPH[s]}</span><span class="dl-text">${r.meal}<br>${r.time}</span></span>`;
    }).join('');
    const ticks = [6, 9, 12, 15, 18, 21, 24].map((h) => `<span class="dl-tick" style="left:${linePct(h * 60)}%">${String(h % 24).padStart(2, '0')}</span>`).join('');
    $('dayLine').innerHTML = `
      <div class="dl-axis" role="group" aria-label="${dayLabel(d)} 끼니와 훈련 시각">
        <div class="dl-track">${bands}${marks}</div>
        <div class="dl-ticks" aria-hidden="true">${ticks}</div>
      </div>
      <div class="dl-untimed">${untimed.length
        ? `<span class="dl-un-label">시각 미확인</span>${untimed.map((r) => `${chip(isRated(r) ? r.rating : 'none', `${r.meal} · ${r.food}`)}`).join('')}`
        : ''}${ws.length ? `<span class="dl-legend">${[...new Set(ws.map((w) => w.sport))].map(sportChip).join('')} 훈련 구간</span>` : ''}</div>`;
  }

  function selectDay(date, scroll) {
    selected = date;
    renderDay();
    if (scroll) $('day').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }

  /* ---------- 3. 주간 식단 띠 ---------- */

  function dot(row, slot, d) {
    const s = row ? (isRated(row) ? row.rating : 'none') : 'none';
    const tip = row
      ? `${dayLabel(d)} ${slot} ${row.time || '시각 미확인'} · ${row.food}${row.with ? ` · ${row.with}` : ''}${row.preset ? ` · ${row.preset}` : ''} · ${ratingText(row)}`
      : `${dayLabel(d)} ${slot} · 기록 없음`;
    return `<span class="dot dot--${s}${row ? '' : ' dot--empty'}" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${GLYPH[s]}${row && row.preset ? `<span class="dot-preset">${SWEET_POTATO}</span>` : ''}</span>`;
  }

  // '아침 기본' 지킨 횟수: 평일 계획 대비, 주말은 별도로 센다
  function presetCount() {
    const has = (d) => meals.some((m) => m.date === d.date && m.meal === '아침' && m.preset === PRESET);
    const weekdays = days.filter((d) => !isWeekend(d));
    return { kept: weekdays.filter(has).length, of: weekdays.length, weekend: days.filter((d) => isWeekend(d) && has(d)).length };
  }

  function renderWeek() {
    const cols = days.map((d) => {
      const rows = mealsOn(d.date);
      const avg = averageRating(rows);
      const cells = SLOTS.map((slot) => {
        const inSlot = rows.filter((r) => r.meal === slot).sort(sortByTime);
        if (inSlot.length) return `<div class="cell">${inSlot.map((r) => dot(r, slot, d)).join('')}</div>`;
        // 간식·보급은 선택 끼니라 비어 있으면 점을 찍지 않는다
        return `<div class="cell">${MAIN_SLOTS.includes(slot) ? dot(null, slot, d) : '<span class="dot-none" aria-hidden="true">·</span>'}</div>`;
      }).join('');
      return `<div class="strip-col${d.date === selected ? ' is-selected' : ''}${isWeekend(d) ? ' is-weekend' : ''}" data-date="${d.date}">
          <button type="button" class="strip-head" data-date="${d.date}" aria-label="${dayLabel(d)} 평균 ${STATE_LABEL[avg.rating]}, 하루 카드로 보기">
            <span class="sh-day">${d.day}</span>
            <span class="buddy buddy--strip">${mealBuddySVG(avg.rating, { size: 'mini' })}</span>
            <span class="sh-label">${avg.n ? STATE_LABEL[avg.rating] : '미기록'}</span>
            <span class="sh-kind sh-kind--${isWeekend(d) ? 'free' : 'plan'}">${isWeekend(d) ? '자유' : '계획'}</span>
          </button>
          ${cells}
        </div>`;
    }).join('');
    const labels = `<div class="strip-labels"><div class="strip-head-spacer"></div>${SLOTS.map((s) => `<div class="cell-label">${s}</div>`).join('')}</div>`;
    $('strip').innerHTML = labels + cols;

    $('legend').innerHTML = [...RATINGS, 'none'].map((s) =>
      `<span class="lg"><span class="dot dot--${s}${s === 'none' ? ' dot--empty' : ''}" aria-hidden="true">${GLYPH[s]}</span>${STATE_LABEL[s]}</span>`).join('') +
      '<span class="lg"><span class="dot-none" aria-hidden="true">·</span>간식·보급 없음</span>' +
      `<span class="lg">${SWEET_POTATO}${PRESET}</span><span class="lg"><span class="sh-kind sh-kind--free">자유</span>주말(계획 없음)</span>`;

    // 빈 기본 끼니 목록(사실 그대로)
    const empty = [];
    days.forEach((d) => MAIN_SLOTS.forEach((s) => { if (!meals.some((m) => m.date === d.date && m.meal === s)) empty.push(`${d.day} ${s}`); }));
    const pc = presetCount();
    $('presetBar').innerHTML = `<span class="preset preset--lg">${SWEET_POTATO}${PRESET}</span>
      <span><strong>평일 ${pc.kept}/${pc.of}회</strong>${pc.weekend ? ` · 주말 ${pc.weekend}회` : ''}</span>
      <span class="pc-dots" aria-hidden="true">${days.filter((d) => !isWeekend(d)).map((d) => `<span class="pc-dot${meals.some((m) => m.date === d.date && m.meal === '아침' && m.preset === PRESET) ? ' on' : ''}">${d.day}</span>`).join('')}</span>
      <span class="muted small">고구마 1개 · 달걀 2개 · 사과 1개</span>`;
    $('weekSub').textContent = `${week.label} · 기록 ${meals.length}건 · 빈 기본 끼니 ${empty.length}칸${empty.length ? `(${empty.join(', ')})` : ''}`;

    // 표 보기
    $('weekTable').innerHTML = `<table>
      <thead><tr><th scope="col">요일</th>${SLOTS.map((s) => `<th scope="col">${s}</th>`).join('')}<th scope="col">평균(계산)</th></tr></thead>
      <tbody>${days.map((d) => {
        const rows = mealsOn(d.date);
        return `<tr><th scope="row">${dayLabel(d)}</th>${SLOTS.map((s) => {
          const r = rows.filter((x) => x.meal === s).sort(sortByTime);
          return `<td>${r.length ? r.map((x) => `${esc(x.food)} <small>(${x.time || '시각 미확인'}, ${ratingText(x)})</small>`).join('<br>') : '—'}</td>`;
        }).join('')}<td>${STATE_LABEL[averageRating(rows).rating]}</td></tr>`;
      }).join('')}</tbody></table>`;
  }

  /* ---------- 4. 보급 ---------- */

  function sessionMinutes(w) {
    if (w.deviceMin != null) return { min: w.deviceMin, basis: '기기 운동 시간' };
    if (w.start && w.end) return { min: (new Date(w.end) - new Date(w.start)) / 60000, basis: '시작~종료' };
    return { min: null, basis: '운동 시간 미확인' };
  }

  function renderSupply() {
    const groups = {};
    meals.filter((m) => m.meal === '보급').forEach((m) => { (groups[m.workoutId || '미연결'] ||= []).push(m); });

    const cards = Object.entries(groups).map(([wid, rows]) => {
      rows.sort(sortByTime);
      const w = workoutById[wid];
      const avg = averageRating(rows);
      const carbsKnown = rows.filter((r) => r.carbsG != null);
      const totalCarbs = carbsKnown.reduce((s, r) => s + r.carbsG, 0);
      const t = w ? sessionMinutes(w) : { min: null, basis: '연결된 훈련 없음' };
      const perH = t.min ? (totalCarbs / t.min) * 60 : null;
      const pct = (v) => Math.min(100, (v / GAUGE_MAX) * 100);

      // 훈련 구간 위 보급 시점
      let timeline = '';
      if (w && w.start && w.end) {
        const s = toMin(U.hhmm(w.start)), e = toMin(U.hhmm(w.end));
        const marks = rows.filter((r) => r.time).map((r, i) => {
          const raw = ((toMin(r.time) - s) / (e - s)) * 100;
          const p = Math.max(0, Math.min(100, raw));
          const where = raw < 0 ? ' (시작 전)' : raw > 100 ? ' (종료 후)' : '';
          const tip = `${r.time}${where} · ${r.food} · ${ratingText(r)}`;
          return `<span class="tl-mark${i % 2 ? ' tl-mark--low' : ''}" style="left:${p}%" tabindex="0" data-tip="${esc(tip)}" aria-label="${esc(tip)}">
              <span class="tl-pin" aria-hidden="true"></span><span class="tl-text">${r.time}${r.carbsG != null ? ` · ${r.carbsG}g` : ''}</span></span>`;
        }).join('');
        timeline = `<div class="tl" aria-label="훈련 구간과 보급 시점">
            <div class="tl-track tl-track--${w.sport}">${marks}</div>
            <div class="tl-ends"><span>${U.hhmm(w.start)} 시작</span><span>${U.hhmm(w.end)} 종료</span></div>
          </div>`;
      }

      const gauge = perH != null ? `
        <div class="gauge" role="img" aria-label="시간당 탄수화물 ${perH.toFixed(1)}g, 목표 ${TARGET_CARBS_PER_H}g">
          <div class="gauge-head"><span class="gauge-title">시간당 탄수화물</span>
            <span class="gauge-value"><strong>${perH.toFixed(1)}</strong>g/h</span></div>
          <div class="gauge-track" data-tip="${esc(`총 ${totalCarbs}g ÷ ${U.dur(Math.round(t.min))}(${t.basis}) = ${perH.toFixed(1)}g/h`)}" tabindex="0">
            <div class="gauge-fill" style="--w:${pct(perH)}%"></div>
            <div class="gauge-target" style="left:${pct(TARGET_CARBS_PER_H)}%"><span>목표 ${TARGET_CARBS_PER_H}g/h</span></div>
          </div>
          <div class="gauge-scale" aria-hidden="true"><span>0</span><span style="left:${pct(30)}%">30</span><span style="left:${pct(60)}%">60</span><span style="left:100%">${GAUGE_MAX}</span></div>
          <p class="gauge-note">총 ${totalCarbs}g ÷ ${U.dur(Math.round(t.min))}(${t.basis}) · 목표까지 ${Math.max(0, TARGET_CARBS_PER_H - perH).toFixed(1)}g/h${carbsKnown.length < rows.length ? ` · 탄수화물 미확인 ${rows.length - carbsKnown.length}건 제외` : ''}</p>
        </div>` : `<p class="muted">시간당 탄수화물: ${t.basis}로 계산하지 않음</p>`;

      const list = rows.map((r) => `<li>
          <span class="sl-time${r.time ? '' : ' unknown'}">${r.time || '시각 미확인'}</span>
          <span class="sl-food">${esc(r.food)}</span>
          ${chip(isRated(r) ? r.rating : 'none', ratingText(r))}
          <span class="gut">속 상태 ${r.gut ? `“${esc(r.gut)}”` : '미기록'}</span>
        </li>`).join('');

      return `<article class="supply-card">
          <div class="supply-buddy">
            <div class="buddy buddy--lg">${mealBuddySVG(avg.rating, { props: propsFor(rows), label: `민트밥 보급 평균 ${STATE_LABEL[avg.rating]}, 보급 소품을 든 모습` })}</div>
            <p class="sb-label">보급 평균 ${chip(avg.rating)}</p>
          </div>
          <div class="supply-body">
            <header class="supply-head">
              ${w ? sportChip(w.sport) : ''}
              <h3>${w ? esc(w.name) : '연결된 훈련 없음'}</h3>
              <p class="supply-meta">${w ? `${w.date.slice(5).replace('-', '/')} · ${U.dur(w.deviceMin)}${w.distanceKm != null ? ` · ${w.distanceKm}km` : ''} · <code>${esc(w.id)}</code>` : `<code>workoutId 없음</code>`}</p>
            </header>
            ${timeline}
            ${gauge}
            <ul class="supply-rows">${list}</ul>
          </div>
        </article>`;
    });
    $('supplyList').innerHTML = cards.join('');

    // 60분 이상 참석 세션 중 보급 기록이 없는 것 — 사실만 나열
    const missing = workouts.filter((w) => w.attendance === '참석' && (w.deviceMin || 0) >= 60 && !groups[w.id]);
    $('supplyMissing').innerHTML = missing.length
      ? `<div class="buddy buddy--xs">${mealBuddySVG('none', { size: 'mini' })}</div><p><strong>보급 기록이 없는 60분 이상 세션</strong> · ${missing.map((w) => `${sportChip(w.sport)} ${esc(w.name)} ${U.dur(w.deviceMin)}`).join(', ')}</p>`
      : '';

    const total = Object.keys(groups).length;
    $('supplySub').textContent = `보급 ${meals.filter((m) => m.meal === '보급').length}건을 workoutId로 훈련 ${total}회와 연결 · 목표선 ${TARGET_CARBS_PER_H}g/h`;
  }

  /* ---------- 5. 주간 요약 ---------- */

  function renderSummary() {
    const counts = Object.fromEntries(RATINGS.map((r) => [r, meals.filter((m) => m.rating === r).length]));
    const unrated = meals.filter((m) => !isRated(m)).length;
    let emptyMain = 0;
    days.forEach((d) => MAIN_SLOTS.forEach((s) => { if (!meals.some((m) => m.date === d.date && m.meal === s)) emptyMain++; }));
    const max = Math.max(...Object.values(counts), emptyMain, 1);

    const bar = (s, n, label, note) => `<div class="dist-row" data-tip="${esc(`${label} ${n}건${note || ''}`)}" tabindex="0">
        <span class="dist-label"><span class="dot dot--${s}${s === 'none' ? ' dot--empty' : ''}" aria-hidden="true">${GLYPH[s]}</span>${label}</span>
        <span class="dist-track"><span class="dist-bar dist-bar--${s}" style="--w:${(n / max) * 100}%"></span></span>
        <span class="dist-n">${n}</span>
      </div>`;
    $('dist').innerHTML = RATINGS.map((r) => bar(r, counts[r], STATE_LABEL[r], ` / 기록 ${meals.length}건 중`)).join('') +
      `<div class="dist-sep"></div>` +
      bar('none', emptyMain, '빈 기본 끼니', ' (아침·점심·저녁 기준)') +
      (unrated ? bar('none', unrated, '미평가 기록') : '');

    const rated = meals.filter((m) => m.meal !== '보급' && isRated(m));
    // 같은 평가가 여러 건이면 가장 최근 기록을 고른다
    const latest = (a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''));
    const best = [...rated].sort((a, b) => SCORE[b.rating] - SCORE[a.rating] || latest(a, b))[0];
    const worst = [...rated].sort((a, b) => SCORE[a.rating] - SCORE[b.rating] || latest(a, b))[0];
    const hl = (title, row) => {
      const d = days.find((x) => x.date === row.date);
      return `<button type="button" class="hl hl--${row.rating}" data-date="${row.date}" aria-label="${title}: ${dayLabel(d)} ${row.meal} ${esc(row.food)}, 하루 카드로 보기">
          <div class="buddy buddy--md">${mealBuddySVG(row.rating, { topping: row.preset === PRESET ? 'breakfast' : null })}</div>
          <div><p class="hl-title">${title}</p>
            <p class="hl-food">${esc(row.food)}</p>
            <p class="hl-meta">${dayLabel(d)} ${row.meal} · ${row.time || '시각 미확인'}</p>
            ${chip(row.rating)}</div>
        </button>`;
    };
    $('highlights').innerHTML = `<h3>이번 주 끼니 하이라이트</h3>${best ? hl('좋았던 끼니', best) : ''}${worst ? hl('아쉬웠던 끼니', worst) : ''}
      <p class="muted small">기록된 평가가 가장 높은·낮은 끼니(보급 제외). 같은 평가가 여럿이면 가장 최근 기록.</p>`;

    const good = counts.great + counts.good;
    $('summarySub').textContent = `기록 ${meals.length}건 중 좋음 이상 ${good}건 · 아쉬움 이하 ${counts.meh + counts.bad}건 · 빈 기본 끼니 ${emptyMain}칸`;
  }

  /* ---------- 상호작용 ---------- */

  function setupTooltip() {
    const tip = $('tip');
    const show = (el, x, y) => {
      tip.textContent = el.dataset.tip;
      tip.hidden = false;
      const r = tip.getBoundingClientRect();
      const left = Math.min(window.innerWidth - r.width - 8, Math.max(8, x - r.width / 2));
      const top = y - r.height - 12 < 8 ? y + 16 : y - r.height - 12;
      tip.style.transform = `translate(${left}px, ${top}px)`;
    };
    const hide = () => { tip.hidden = true; };
    document.addEventListener('pointerover', (e) => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); });
    document.addEventListener('pointermove', (e) => { const el = e.target.closest('[data-tip]'); if (el) show(el, e.clientX, e.clientY); else hide(); });
    document.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !e.relatedTarget.closest?.('[data-tip]')) hide(); });
    document.addEventListener('focusin', (e) => {
      const el = e.target.closest('[data-tip]');
      if (!el) return hide();
      const r = el.getBoundingClientRect();
      show(el, r.left + r.width / 2, r.top);
    });
    document.addEventListener('focusout', hide);
    window.addEventListener('scroll', hide, { passive: true });
  }

  function setupInteractions() {
    document.addEventListener('click', (e) => {
      const tab = e.target.closest('.day-tab');
      if (tab) return selectDay(tab.dataset.date, false);
      const jump = e.target.closest('.strip-head, .hl');
      if (jump) selectDay(jump.dataset.date, true);
    });

    // 움직임 멈춤 버튼 (prefers-reduced-motion이면 CSS에서 이미 멈춤)
    const btn = $('motionToggle');
    btn.addEventListener('click', () => {
      const paused = document.body.classList.toggle('motion-paused');
      btn.setAttribute('aria-pressed', String(paused));
      btn.textContent = paused ? '움직임 재생' : '움직임 멈춤';
    });

    // 화면 밖 섹션의 캐릭터 애니메이션은 일시정지
    if ('IntersectionObserver' in window) {
      const io = new IntersectionObserver((entries) => entries.forEach((en) => en.target.classList.toggle('offscreen', !en.isIntersecting)), { rootMargin: '80px' });
      document.querySelectorAll('section.card').forEach((s) => io.observe(s));
    }
  }

  // 화면 진입 연출: 섹션이 처음 보일 때 한 번만 캐릭터가 톡 튀어나오고 막대·게이지가 차오르며 숫자가 올라간다.
  // 움직임 줄이기 설정이면 아무것도 하지 않아 처음부터 최종 상태가 보인다.
  function setupEntrance() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;
    const sections = document.querySelectorAll('section.card');
    sections.forEach((sec) => {
      sec.classList.add('pre-enter');
      sec.querySelectorAll('.buddy').forEach((b, i) => { b.style.transitionDelay = `${Math.min(i, 12) * 35}ms`; });
    });
    const countUp = (el) => {
      const target = Number(el.textContent);
      if (!Number.isFinite(target)) return;
      const digits = (el.textContent.split('.')[1] || '').length;
      const t0 = performance.now(), dur = 800;
      const step = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        el.textContent = (target * (1 - Math.pow(1 - k, 3))).toFixed(digits);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
      // 탭이 숨겨져 rAF가 멈춰도 최종값은 반드시 보이게 한다
      setTimeout(() => { el.textContent = target.toFixed(digits); }, dur + 150);
    };
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (!en.isIntersecting) return;
      io.unobserve(en.target);
      en.target.classList.remove('pre-enter');
      en.target.querySelectorAll('.gauge-value strong, .dist-n').forEach(countUp);
      // 진입이 끝나면 지연값을 지워 요일 전환 등 이후 갱신에 영향이 없게 한다
      setTimeout(() => en.target.querySelectorAll('.buddy').forEach((b) => { b.style.transitionDelay = ''; }), 1200);
    }), { threshold: 0.15 });
    sections.forEach((sec) => io.observe(sec));
  }

  renderSheet();
  renderDayTabs();
  renderWeek();
  renderDay();
  renderSupply();
  renderSummary();
  setupTooltip();
  setupInteractions();
  setupEntrance();
})();
