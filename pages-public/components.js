/*
 * 디자인 샘플 공통 컴포넌트 (기준 버전) — 외부 라이브러리 없음, 빌드 없음
 *
 * ■ 불러오기 (dist/samples/<화면>/index.html 기준)
 *     <link rel="stylesheet" href="../shared/tokens.css">
 *     <link rel="stylesheet" href="../shared/components.css">
 *     <script src="../shared/components.js"></script>
 *   식단 캐릭터는 ../meal/meal-buddy.css + ../meal/meal-buddy.js 를 그대로 쓴다(여기서 다시 만들지 않음).
 *
 * ■ 전역 함수 (window.Cmp 에도 같은 이름으로 있음)
 *   sportIcon(sport, subType?, opts?)      선 아이콘 SVG 문자열. 색은 currentColor
 *   sportBadge(sport, subType?, opts?)     연한 배경 + 진한 아이콘 배지 HTML (opts.size 'sm'|'lg', opts.solid)
 *   statusChip(status, opts?)              상태 칩 HTML (opts.sport, opts.title, opts.orig, opts.note)
 *   ringChart(el, data, opts?)             종목 링 SVG를 el 안에 그림. data=[{sport, plan, actual}] (분)
 *   planBar(plan, actual, opts?)           계획(옅게) 위에 실제(진하게) 겹침 막대 HTML
 *   stackedBars(el, weeks, opts?)          주간 종목 누적 막대 + 계획 점선 SVG
 *   sparkline(el, points, opts?)           작은 꺾은선. points=[{label, value|null}] (null = 측정 없음)
 *   sleepBand(el, rows, opts?)             수면 밴드. rows=[{day, start:'HH:MM'|null, wake:'HH:MM'|null, actualMin|null}]
 *   heatCell(d)                            히트맵 셀 HTML. d={sport, minutes, future, unknown, title}
 *
 * ■ 원칙 (docs/DESIGN.md 3·5·8장)
 *   - 색만으로 구분하지 않는다: 상태 칩은 아이콘 + 글자, 종목은 아이콘 + 색.
 *   - 값이 없으면 추정하지 않는다: null 은 "미확인"/"기록 없음"으로 그리고 0과 구분한다.
 *   - 움직임은 진입 시 1회. prefers-reduced-motion 또는 html.cmp-reduce 이면 최종 상태로 바로 보인다.
 */
(function () {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dur = (min) => { if (min == null) return '–'; const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ================= 아이콘 ================= */
  // 24×24, 선 1.9, 둥근 끝. 기준은 dashboard 스프라이트, 이동 수단은 새로 그림
  const ICONS = {
    swim: '<circle cx="17" cy="6.2" r="2.1"/><path d="M3.5 13.2 8.6 9.6l3.2 2.6 3.6-1.9M8.6 9.6 12 6.8"/><path d="M2 17.2c1.7 1.2 3.3 1.2 5 0s3.3-1.2 5 0 3.3 1.2 5 0 3.3-1.2 5 0M2 20.8c1.7 1.2 3.3 1.2 5 0s3.3-1.2 5 0 3.3 1.2 5 0 3.3-1.2 5 0"/>',
    bike: '<circle cx="5.6" cy="16.4" r="3.6"/><circle cx="18.4" cy="16.4" r="3.6"/><path d="M5.6 16.4 9.4 9.2h6.4l2.6 7.2M9.4 9.2l2.9 7.2H5.6M12.3 16.4 15.8 9.2M8 6.6h3.2M15.2 6.2h2.6l-1.9 3"/>',
    run: '<circle cx="15.2" cy="4.4" r="2.1"/><path d="M6.4 11.2 9.6 8h4.2l2.2 3.6 3.2 1.2M13.8 8 11.2 15.4l3.6 2.6-.8 4M11.2 15.4 8.8 18.6H4.4"/>',
    other: '<path d="M6.4 6.2v11.6M17.6 6.2v11.6M3.4 9v6M20.6 9v6M6.4 12h11.2"/>',
    ground: '<path d="M9 7.5a3 3 0 0 1 6 0M9 7.5v2M15 7.5v2"/><path d="M8.2 9.5h7.6l1.7 8.2a2 2 0 0 1-2 2.3H8.5a2 2 0 0 1-2-2.3Z"/>',
    pilates: '<circle cx="6.5" cy="9" r="2"/><path d="M8.4 10.6 13 13.5l5.5-5M13 13.5H7M3 16.5h18M5 16.5v3M19 16.5v3"/>',
    stairs: '<path d="M3.5 20h5v-4.5h4.5V11h4.5V6.5h3"/><circle cx="16" cy="3.8" r="1.4"/>',
    rest: '<path d="M19.6 14.6A8.2 8.2 0 1 1 9.4 4.4a6.6 6.6 0 0 0 10.2 10.2Z"/><path d="M16 3.6h3l-3 3.2h3" stroke-width="1.5"/>',
    commute: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16"/>',
    ebike: '<circle cx="5.6" cy="16.6" r="3.4"/><circle cx="18.4" cy="16.6" r="3.4"/><path d="M5.6 16.6 9.2 10h5.6l3.6 6.6M9.2 10l3 6.6H5.6M7.8 7.6h2.6"/><path class="f" d="M16.6 2.8 13.4 7.6h2.4l-1 3.6 3.4-5h-2.5Z"/>',
    subway: '<rect x="6" y="3.5" width="12" height="13" rx="3.2"/><path d="M6 10h12M9 20.5l1.4-4M15 20.5l-1.4-4"/><circle class="f" cx="9.2" cy="13.3" r="1"/><circle class="f" cx="14.8" cy="13.3" r="1"/>',
    walk: '<circle cx="13.2" cy="4.4" r="2"/><path d="M12.4 8 10.8 14l3 3 .6 4M10.8 14l-2.4 3.4-1.2 3.6M12.4 8l-3 2.2-1.2 3M12.4 8l2.4 3 2.8.8"/>',
    car: '<path d="M4 16.4V13l2-4.4a2 2 0 0 1 1.8-1.2h8.4a2 2 0 0 1 1.8 1.2L20 13v3.4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1ZM4 13h16"/><circle cx="7.6" cy="17.4" r="1.7"/><circle cx="16.4" cy="17.4" r="1.7"/>',
    // 상태
    check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    q: '<path d="M9.2 9.2a3 3 0 1 1 4.4 2.6c-1 .6-1.6 1.2-1.6 2.4"/><circle class="f" cx="12" cy="18" r="1.2"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    hourglass: '<path d="M7 3.5h10M7 20.5h10M8 3.5c0 4.2 8 4.6 8 8.5s-8 4.3-8 8.5M16 3.5c0 4.2-8 4.6-8 8.5s8 4.3 8 8.5"/>',
    dash: '<path d="M6.5 12h11"/>'
  };

  const SPORT_LABEL = { swim: '수영', bike: '라이딩', run: '러닝', other: '기타', rest: '휴식', commute: '이동' };
  // 하위 유형: 기록의 한글 값과 영어 키를 모두 받는다
  const SUB = {
    other: { 지상훈련: 'ground', ground: 'ground', 필라테스: 'pilates', pilates: 'pilates', 계단: 'stairs', 천국의계단: 'stairs', stairs: 'stairs', 근력: 'other', strength: 'other' },
    commute: { 전기자전거: 'ebike', ebike: 'ebike', 지하철: 'subway', subway: 'subway', 도보: 'walk', walk: 'walk', 자동차: 'car', car: 'car' }
  };
  const SUB_LABEL = { ground: '지상훈련', pilates: '필라테스', stairs: '계단', ebike: '전기자전거', subway: '지하철', walk: '도보', car: '자동차' };

  function iconKey(sport, subType) {
    const map = SUB[sport];
    if (map && subType) {
      const hit = Object.keys(map).find((k) => String(subType).includes(k));
      if (hit) return map[hit];
    }
    return ICONS[sport] ? sport : 'other';
  }
  const colorClass = (sport, key) => (sport === 'commute' && ['ebike', 'subway', 'walk', 'car'].includes(key) ? `cmp-md-${key}` : `cmp-sp-${SPORT_LABEL[sport] ? sport : 'other'}`);
  const labelOf = (sport, subType) => {
    const key = iconKey(sport, subType);
    const base = SPORT_LABEL[sport] || sport;
    return SUB_LABEL[key] ? `${base} · ${SUB_LABEL[key]}` : subType ? `${base} · ${subType}` : base;
  };

  function icon(name, cls = '') {
    return `<svg class="cmp-ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.other}</svg>`;
  }

  // 아이콘만 (글자 옆에 붙일 때). 장식이 아니면 opts.label 로 이름을 붙인다
  function sportIcon(sport, subType, opts = {}) {
    const key = iconKey(sport, subType);
    const label = opts.label === false ? null : opts.label || labelOf(sport, subType);
    const a11y = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
    return `<svg class="cmp-ico ${opts.cls || ''}" viewBox="0 0 24 24" ${a11y}>${ICONS[key]}</svg>`;
  }

  // 배지: 연한 배경 + 글자용 진한 색 아이콘 (색 대비 확보)
  function sportBadge(sport, subType, opts = {}) {
    const key = iconKey(sport, subType);
    const size = opts.size ? ` cmp-badge--${opts.size}` : '';
    const label = labelOf(sport, subType);
    return `<span class="cmp-badge${size}${opts.solid ? ' cmp-badge--solid' : ''} ${colorClass(sport, key)}" role="img" aria-label="${esc(label)}" title="${esc(label)}">${icon(key)}</span>`;
  }

  /* ================= 상태 ================= */
  // counted: 완료율 분모에 넣는지 (후보는 실제로 했을 때만)
  const STATUS = {
    done:          { label: '완료',         icon: 'check',     counted: true,  desc: '종목 색 꽉 찬 채움 + ✓' },
    'cand-done':   { label: '후보 수행',    icon: 'check',     counted: true,  tag: '후보', desc: '완료와 같은 채움 + "후보" 태그' },
    changed:       { label: '변경',         icon: 'swap',      counted: true,  desc: '종목 색 실선 + 줄무늬, 원래 계획 취소선' },
    planned:       { label: '예정',         icon: 'clock',     counted: true,  desc: '종목 색 점선, 채움 없음' },
    unconfirmed:   { label: '미확인',       icon: 'hourglass', counted: true,  desc: '참석 확인 전. 종목 색 점선 + 모래시계' },
    missed:        { label: '미실시',       icon: 'x',         counted: true,  desc: '연빨강 채움 + 굵은 빨간 띠 + 빨간 ✕, 계획 취소선' },
    unrecorded:    { label: '미기록',       icon: 'q',         counted: true,  desc: '회색 점선 + ? (미실행과 다르게)' },
    'cand-skip':   { label: '선택 안 함',   icon: 'dash',      counted: false, tag: '후보', desc: '흐린 점선, ✕ 없음, 집계 제외' },
    rest:          { label: '휴식',         icon: 'rest',      counted: false, desc: '휴식 색 + 달 (의도한 휴식)' }
  };
  // 샘플마다 달랐던 키를 기준 키로 맞춘다
  const STATUS_ALIAS = { unknown: 'unrecorded', cand: 'cand-done', skipped: 'cand-skip', 'cand-skipped': 'cand-skip', plan: 'planned' };
  const normalizeStatus = (s) => (STATUS[s] ? s : STATUS_ALIAS[s] || 'unrecorded');

  function statusChip(status, opts = {}) {
    const key = normalizeStatus(status);
    const st = STATUS[key];
    const sport = key === 'rest' ? 'rest' : opts.sport;
    const sp = sport ? ` cmp-sp-${sport}` : '';
    const title = opts.title ? `<span class="cmp-chip__title">${esc(opts.title)}</span>` : '';
    const orig = opts.orig ? `<s class="cmp-chip__orig">${esc(opts.orig)}</s>` : '';
    const tag = st.tag ? `<span class="cmp-tag">${st.tag}</span>` : '';
    const note = opts.note ? `<span class="cmp-chip__orig" style="text-decoration:none">${esc(opts.note)}</span>` : '';
    const tip = [sport && SPORT_LABEL[sport], opts.title, st.label].filter(Boolean).join(' · ');
    return `<span class="cmp-chip cmp-st-${key}${sp}" title="${esc(tip)}"><span class="cmp-chip__ico">${icon(st.icon)}</span>` +
      `<span class="cmp-chip__txt"><span class="cmp-chip__lbl">${st.label}</span>${title}${orig}${note}${tag}</span></span>`;
  }

  /* ================= 모션 ================= */
  const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const reducedMotion = () => mq.matches || document.documentElement.classList.contains('cmp-reduce');

  // data-from / data-to 를 가진 요소의 style 속성(prop)을 바꿔 CSS 전환으로 움직인다
  function setAnim(root, which) {
    root.querySelectorAll('[data-prop]').forEach((n) => { n.style[n.dataset.prop] = n.dataset[which]; });
    root.querySelectorAll('[data-count]').forEach((n) => {
      const to = +n.dataset.count, suf = n.dataset.suffix || '';
      if (which === 'from') { n.textContent = `0${suf}`; return; }
      if (reducedMotion()) { n.textContent = `${to}${suf}`; return; }
      const t0 = performance.now(), D = 800;
      const step = (t) => { const p = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - p, 3); n.textContent = `${Math.round(to * e)}${suf}`; if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  // 화면에 들어올 때 1회 재생. 움직임 줄이기면 바로 최종 상태
  function reveal(root) {
    if (reducedMotion() || !('IntersectionObserver' in window)) { setAnim(root, 'to'); return; }
    setAnim(root, 'from');
    const io = new IntersectionObserver((ents) => {
      if (!ents.some((e) => e.isIntersecting)) return;
      io.disconnect();
      requestAnimationFrame(() => requestAnimationFrame(() => setAnim(root, 'to')));
    }, { threshold: 0.25 });
    io.observe(root);
  }
  function replay(root) {
    if (reducedMotion()) { setAnim(root, 'to'); return; }
    root.querySelectorAll('[data-prop]').forEach((n) => { n.style.transition = 'none'; });
    setAnim(root, 'from');
    void root.getBoundingClientRect();
    root.querySelectorAll('[data-prop]').forEach((n) => { n.style.transition = ''; });
    requestAnimationFrame(() => requestAnimationFrame(() => setAnim(root, 'to')));
  }
  // extra: 같은 요소에 함께 넣을 인라인 스타일 (style 속성은 한 번만 쓸 수 있으므로 여기서 합친다)
  const anim = (prop, from, to, extra = '') => `data-prop="${prop}" data-from="${from}" data-to="${to}" style="${extra}${prop === 'strokeDashoffset' ? 'stroke-dashoffset' : prop}:${to}"`;

  /* ================= 링 ================= */
  // 바깥부터 수영·라이딩·러닝·기타. 100% 넘는 몫은 진한 색 두 번째 바퀴(최대 200%)
  function ringChart(el, data, opts = {}) {
    const n = data.length, W = opts.stroke || (n > 3 ? 15 : 18), gap = 5, S = 220, cx = S / 2;
    const R0 = cx - W / 2 - 2;
    let planT = 0, actT = 0;
    const rings = data.map((d, i) => {
      const r = R0 - i * (W + gap), C = 2 * Math.PI * r;
      const p = d.plan ? (d.actual || 0) / d.plan : 0;
      planT += d.plan || 0; actT += d.actual || 0;
      const main = clamp(p, 0, 1), over = clamp(p - 1, 0, 1);
      const arc = (cls, frac) => `<circle class="${cls}" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}" stroke-dasharray="${C.toFixed(1)}" ${anim('strokeDashoffset', C.toFixed(1), (C * (1 - frac)).toFixed(1))}/>`;
      return `<g class="cmp-sp-${d.sport}" transform="rotate(-90 ${cx} ${cx})"><circle class="cmp-ring-track" cx="${cx}" cy="${cx}" r="${r.toFixed(1)}" stroke-width="${W}"/>` +
        (main > 0 ? arc('cmp-ring-fill', main) : '') + (over > 0 ? arc('cmp-ring-over', over) : '') + '</g>';
    }).join('');
    const pct = planT ? Math.round(actT / planT * 100) : 0;
    const aria = data.map((d) => `${SPORT_LABEL[d.sport]} 계획 ${dur(d.plan)} 중 ${dur(d.actual)}`).join(', ');
    const center = opts.center === false ? '' :
      `<text class="cmp-ring-big" x="${cx}" y="${cx + 6}" data-count="${pct}" data-suffix="%">${pct}%</text><text class="cmp-ring-lbl" x="${cx}" y="${cx + 26}">${esc(opts.centerLabel || '계획 시간 대비')}</text>`;
    el.innerHTML = `<svg class="cmp-rings" viewBox="0 0 ${S} ${S}" role="img" aria-label="${esc(opts.label || '종목별 계획 대비 실제 시간')}: ${esc(aria)}">${rings}${center}</svg>`;
    if (opts.animate !== false) reveal(el);
    return el;
  }

  /* ================= 막대 ================= */
  function planBar(plan, actual, opts = {}) {
    const scale = Math.max(plan || 0, actual || 0) || 1;
    const a = (actual || 0) / scale, p = (plan || 0) / scale;
    const over = actual > plan;
    const label = opts.label || `계획 ${dur(plan)} 중 실제 ${actual == null ? '미확인' : dur(actual)}`;
    return `<div class="cmp-pbar cmp-sp-${opts.sport || 'other'}" role="img" aria-label="${esc(label)}" title="${esc(label)}">` +
      `<span class="cmp-pbar__plan" style="width:${(p * 100).toFixed(1)}%"></span>` +
      (actual ? `<span class="cmp-pbar__act${over ? ' is-over' : ''}" ${anim('transform', 'scaleX(0)', `scaleX(${a.toFixed(3)})`, 'width:100%;')}></span>` : '') + '</div>';
  }

  function stackedBars(el, weeks, opts = {}) {
    const sports = opts.sports || ['swim', 'bike', 'run', 'other'];
    const W = opts.width || 360, H = opts.height || 180, m = { l: 30, r: 6, t: 10, b: 22 };
    const tot = (w) => sports.reduce((s, k) => s + (w[k] || 0), 0);
    const top = Math.max(...weeks.map((w) => Math.max(tot(w), w.plan || 0)));
    // 눈금 3칸이 정확히 시간 단위로 떨어지도록 최댓값을 3시간(180분) 배수로 올린다
    const yMax = Math.ceil(top / 180) * 180 || 180;
    const ih = H - m.t - m.b, band = (W - m.l - m.r) / weeks.length, bw = Math.min(28, band * 0.56);
    const y = (v) => m.t + ih - v / yMax * ih;
    let g = '', targets = '';
    for (let v = 0; v <= yMax; v += yMax / 3) g += `<line class="ax" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" ${v ? 'stroke-dasharray="2 4"' : ''}/><text class="yl" x="${m.l - 6}" y="${y(v) + 3.5}" text-anchor="end">${Math.round(v / 60)}h</text>`;
    weeks.forEach((w, i) => {
      const cx = m.l + band * (i + 0.5), x = cx - bw / 2;
      if (w.current) g += `<rect class="cur" x="${m.l + band * i + 2}" y="${m.t - 4}" width="${band - 4}" height="${ih + 4}" rx="6"/>`;
      let acc = 0, segs = '';
      sports.forEach((k, j) => {
        const v = w[k] || 0; if (!v) return;
        const y1 = y(acc + v), h = y(acc) - y(acc + v); acc += v;
        const isTop = sports.slice(j + 1).every((k2) => !(w[k2]));
        segs += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, h - (isTop ? 0 : 1.5)).toFixed(1)}" rx="${isTop ? 4 : 1}" fill="var(--${k})"><title>${SPORT_LABEL[k]} ${dur(v)}</title></rect>`;
      });
      g += `<g class="seg" ${anim('transform', 'scaleY(0)', 'scaleY(1)')}>${segs}</g>`;
      // 시간이 없는 완료 건은 높이 대신 체크로 표시한다. 누적 시간과 눈금에는 영향을 주지 않는다.
      if (sports.includes(w.untimed)) {
        const cy = Math.max(m.t, y(acc) - 11);
        g += `<g transform="translate(${cx} ${cy})" aria-hidden="true"><circle r="7" fill="var(--${w.untimed})" stroke="var(--surface)" stroke-width="1.5"/><path d="M-3 0l2 2.5L3.5-2.5" fill="none" stroke="white" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`;
      }
      if (w.detail) targets += `<rect class="tr-hit" data-index="${i}" x="${m.l + band * i}" width="${band}" y="0" height="${H}" rx="5" fill="transparent" tabindex="0" role="button" aria-label="${esc(w.detail)}"/>`;
      if (w.plan) g += `<line class="planline" x1="${cx - band * 0.42}" x2="${cx + band * 0.42}" y1="${y(w.plan)}" y2="${y(w.plan)}"><title>계획 ${dur(w.plan)}</title></line>`;
      g += `<text class="xl" x="${cx}" y="${H - 6}" text-anchor="middle"${w.current ? ' style="font-weight:700;fill:var(--ink)"' : ''}>${esc(w.label)}</text>`;
    });
    const aria = weeks.map((w) => `${w.label} ${dur(tot(w))}${w.plan ? `(계획 ${dur(w.plan)})` : ''}`).join(', ');
    el.innerHTML = `<svg class="cmp-stack" viewBox="0 0 ${W} ${H}" role="${targets ? 'group' : 'img'}" aria-label="${esc(opts.label || '주간 종목별 훈련 시간')}${targets ? '' : ': ' + esc(aria)}">${g}${targets}</svg>`;
    if (opts.animate !== false) reveal(el);
    return el;
  }

  /* ================= 스파크라인 ================= */
  // null 값은 선을 끊고 점선으로 잇는다(추정하지 않음). 마지막 측정점은 채운 점
  function sparkline(el, points, opts = {}) {
    const W = opts.width || 160, H = opts.height || 48, pad = 6;
    const vals = points.map((p) => p.value).filter((v) => v != null);
    if (!vals.length) { el.innerHTML = '<span class="cmp-unit">측정 없음</span>'; return el; }
    const lo = Math.min(...vals) - (opts.margin ?? 0.2), hi = Math.max(...vals) + (opts.margin ?? 0.2);
    const xOf = (i) => points.length === 1 ? W / 2 : pad + i / (points.length - 1) * (W - pad * 2);
    const yOf = (v) => pad + (1 - (v - lo) / ((hi - lo) || 1)) * (H - pad * 2);
    const known = points.map((p, i) => ({ ...p, i })).filter((p) => p.value != null);
    let line = '', gaps = '';
    known.forEach((p, k) => {
      const prev = known[k - 1];
      const pt = `${xOf(p.i).toFixed(1)} ${yOf(p.value).toFixed(1)}`;
      if (!prev) line += `M${pt}`;
      else if (p.i - prev.i > 1) { gaps += `<line class="gap" x1="${xOf(prev.i)}" y1="${yOf(prev.value)}" x2="${xOf(p.i)}" y2="${yOf(p.value)}"/>`; line += ` M${pt}`; }
      else line += ` L${pt}`;
    });
    const last = known[known.length - 1];
    const dots = known.map((p) => `<circle class="pt${p === last ? ' last' : ''}" cx="${xOf(p.i).toFixed(1)}" cy="${yOf(p.value).toFixed(1)}" r="${p === last ? 4 : 2.8}"><title>${esc(p.label)} ${p.value}${opts.unit || ''}</title></circle>`).join('');
    const tail = points[points.length - 1].value == null ? `<line class="gap" x1="${W - pad}" x2="${W - pad}" y1="${pad}" y2="${H - pad}"/>` : '';
    const aria = points.map((p) => `${p.label} ${p.value == null ? '측정 없음' : p.value + (opts.unit || '')}`).join(', ');
    const color = opts.color ? ` style="--c:${opts.color}"` : opts.sport ? ` style="--c:var(--${opts.sport})"` : '';
    el.innerHTML = `<svg class="cmp-spark" viewBox="0 0 ${W} ${H}"${color} role="img" aria-label="${esc(opts.label || '추세')}: ${esc(aria)}">${gaps}<path class="line" d="${line}"/>${tail}${dots}</svg>`;
    return el;
  }

  /* ================= 수면 밴드 ================= */
  const toMin = (hhmm) => { const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || ''); return m ? +m[1] * 60 + +m[2] : null; };
  const hhmm = (m) => `${String(Math.floor(((m % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
  function sleepBand(el, rows, opts = {}) {
    const from = toMin(opts.from || '21:00'), to = toMin(opts.to || '09:00');
    const range = ((to - from) + 1440) % 1440 || 1440;
    const rel = (t) => ((t - from) + 1440) % 1440;
    const pct = (t) => clamp(rel(t) / range * 100, 0, 100);
    const shortMin = opts.short ?? 360;
    const mid = pct(0);
    const ticks = [];
    for (let t = 0; t <= range; t += 180) { const abs = from + t; ticks.push(`<span class="${abs % 1440 === 0 ? 'mid' : ''}" style="left:${(t / range * 100).toFixed(2)}%">${abs % 1440 === 0 ? '자정' : hhmm(abs)}</span>`); }
    const body = rows.map((r) => {
      const s = toMin(r.start), w = toMin(r.wake);
      let inner = '', v = '', vcls = 'na', aria;
      if (s != null && w != null) {
        const left = pct(s), width = pct(w) - left, interval = ((w - s) + 1440) % 1440;
        const short = r.actualMin != null && r.actualMin < shortMin;
        const actW = r.actualMin != null ? clamp(r.actualMin / interval, 0, 1) * 100 : 0;
        inner = `<span class="cmp-sleep__span${short ? ' is-short' : ''}" ${anim('transform', 'scaleX(0)', 'scaleX(1)', `left:${left.toFixed(2)}%;width:${width.toFixed(2)}%;`)}>` +
          (r.actualMin != null ? `<span class="cmp-sleep__act" style="left:0;width:${actW.toFixed(1)}%"></span>` : '') + '</span>';
        v = r.actualMin != null ? dur(r.actualMin) : '미확인'; vcls = r.actualMin != null ? (short ? 'short' : '') : 'na';
        aria = `${r.day} 취침 ${r.start} 기상 ${r.wake}, 실제 수면 ${r.actualMin != null ? dur(r.actualMin) : '미확인'}`;
      } else if (w != null) {
        inner = `<span class="cmp-sleep__unk" style="width:${pct(w).toFixed(2)}%"></span>`;
        v = '시작 미확인';
        aria = `${r.day} 기상 ${r.wake}만 기록, 수면 시작 미확인`;
      } else {
        v = '기록 없음';
        aria = `${r.day} 수면 기록 없음`;
      }
      if (w != null) inner += `<span class="cmp-sleep__wake" style="left:${pct(w).toFixed(2)}%"></span>`;
      return `<div class="cmp-sleep__row" role="img" aria-label="${esc(aria)}" title="${esc(aria)}"><span class="cmp-sleep__d">${esc(r.day)}</span><div class="cmp-sleep__track" style="--mid:${mid.toFixed(2)}%">${inner}</div><span class="cmp-sleep__v ${vcls}">${v}</span></div>`;
    }).join('');
    el.innerHTML = `<div class="cmp-sleep"><div class="cmp-sleep__axis" aria-hidden="true"><span></span><div class="cmp-sleep__ticks">${ticks.join('')}</div><span></span></div>${body}</div>`;
    if (opts.animate !== false) reveal(el);
    return el;
  }

  /* ================= 히트맵 셀 ================= */
  // 진하기 4단계: 45분 미만 .34 · 45~74분 .56 · 75~109분 .78 · 110분 이상 1 (dashboard 기준)
  const heatLevel = (min) => (min >= 110 ? 1 : min >= 75 ? 0.78 : min >= 45 ? 0.56 : 0.34);
  function heatCell(d = {}) {
    let cls = 'cmp-heat', style = '', title = d.title;
    if (d.future) { cls += ' is-future'; title = title || '예정'; }
    else if (d.unknown) { cls += ' is-unknown'; title = title || '기록 미확인'; }
    else if (!d.sport) { cls += ' is-empty'; title = title || '운동 없음'; }
    else { cls += ` cmp-sp-${d.sport}`; style = `--lv:${heatLevel(d.minutes || 0)}`; title = title || `${SPORT_LABEL[d.sport]} ${dur(d.minutes)}`; }
    if (d.size) style += `;--cell:${d.size}px`;
    return `<span class="${cls}" style="${style}" role="img" aria-label="${esc(title)}" title="${esc(title)}"></span>`;
  }

  const api = { ICONS, SPORT_LABEL, SUB_LABEL, STATUS, STATUS_ALIAS, normalizeStatus, iconKey, icon, sportIcon, sportBadge, statusChip,
    ringChart, planBar, stackedBars, sparkline, sleepBand, heatCell, heatLevel, reducedMotion, reveal, replay, dur, esc };
  window.Cmp = api;
  Object.assign(window, { sportIcon, sportBadge, statusChip, ringChart, planBar, stackedBars, sparkline, sleepBand, heatCell });
})();
