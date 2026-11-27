/* 시즌 로드맵 샘플: 타임라인(가로/모바일 세로)과 대회 카드 */
(() => {
  'use strict';
  const S = window.SAMPLE, P = window.SEASON_PLAN, U = window.SAMPLE_UTIL;
  const NS = 'http://www.w3.org/2000/svg';

  // 'YYYY-MM-DD' → UTC 일 번호(시간대 영향 없음)
  const dayNum = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const iso = n => new Date(n * 864e5).toISOString().slice(0, 10);
  const md = s => s.slice(5).replace('-', '.');
  const wd = s => '일월화수목금토'[new Date(dayNum(s) * 864e5).getUTCDay()];
  const BASE = dayNum(P.baseDate);
  const dday = s => { const d = dayNum(s) - BASE; return d > 0 ? `D-${d}` : d === 0 ? 'D-DAY' : `D+${-d}`; };

  const el = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const text = (parent, x, y, str, attrs = {}) => { const t = el('text', { x, y, ...attrs }, parent); t.textContent = str; return t; };

  // 블록에 시작·끝 일 번호 부여
  let cur = dayNum(P.firstWeek);
  P.blocks.forEach(b => { b.startN = cur; cur += b.hours.length * 7; b.endN = cur; });
  const currentBlock = P.blocks.find(b => BASE >= b.startN && BASE < b.endN);

  // 대회 = 공통 일정 + 표시 보조 정보
  const races = S.events.filter(e => e.type === '대회').map((e, i) => ({ ...e, i, ...P.raceInfo[e.start] }));

  // 상단 요약 칩
  const next = races.find(r => !r.alt && r.tone !== 'alt' && dayNum(r.start) >= BASE);
  const weekNo = Math.floor((BASE - currentBlock.startN) / 7) + 1;
  document.getElementById('chips').innerHTML = `
    <span class="chip dark"><strong>${dday(next.start)}</strong><small>다음 대회 · ${next.short}</small></span>
    <span class="chip"><strong>${P.phaseMeta[currentBlock.phase].label} ${weekNo}주차</strong><small>현재 단계(예시)</small></span>
    <span class="chip"><strong>${races.filter(r => r.tone !== 'alt').length}개</strong><small>목표 대회 + 대체 후보 ${races.filter(r => r.tone === 'alt').length}</small></span>`;

  // 기간 구분 범례
  document.getElementById('phaseLegend').innerHTML = ['base', 'build', 'peak', 'taper', 'race', 'recover']
    .map(k => `<li><i class="sw" style="background:${P.phaseMeta[k].color}"></i>${P.phaseMeta[k].label}</li>`).join('')
    + '<li><i class="sw hatch"></i>대체 후보</li>';

  const d0 = dayNum(P.range.start), d1 = dayNum(P.range.end);
  const visibleBlocks = P.blocks.filter(b => b.endN > d0 && b.startN < d1);

  function drawTimeline() {
    const host = document.getElementById('timeline');
    const W = host.clientWidth;
    const vertical = W < 760;
    host.innerHTML = '';
    const svg = el('svg', { width: W }, host);
    const defs = el('defs', {}, svg);
    const pat = el('pattern', { id: 'hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
    el('rect', { width: 6, height: 6, fill: '#fff' }, pat);
    el('rect', { width: 3, height: 6, fill: '#0F3D33' }, pat);

    let pos, H;
    if (!vertical) {
      // 가로: 시간 → x
      const l = 8, iw = W - 16;
      pos = n => l + (Math.min(Math.max(n, d0), d1) - d0) / (d1 - d0) * iw;
      H = 190;
    } else {
      // 세로(모바일): 시간 → y
      const top = 28, px = 3;
      pos = n => top + (Math.min(Math.max(n, d0), d1) - d0) * px;
      H = top + (d1 - d0) * px + 16;
    }
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    // 월 눈금
    for (let y = 2026, m = 12; y < 2027 || m <= 7; m === 12 ? (y++, m = 1) : m++) {
      const n = dayNum(`${y}-${String(m).padStart(2, '0')}-01`);
      if (n >= d1) break;
      const label = m === 1 ? `${y}.1` : `${m}월`;
      const p = pos(n);
      if (!vertical) {
        el('line', { x1: p, x2: p, y1: 20, y2: 66, stroke: '#D3E8E0' }, svg);
        text(svg, p + 4, 15, label, { 'font-size': 11, fill: '#5F7A72' });
      } else {
        el('line', { x1: 0, x2: 90, y1: p, y2: p, stroke: '#D3E8E0' }, svg);
        text(svg, 0, p + 13, label, { 'font-size': 11, fill: '#5F7A72' });
      }
    }

    // 기간 띠
    visibleBlocks.forEach((b, i) => {
      const meta = P.phaseMeta[b.phase];
      const a = pos(b.startN), z = pos(b.endN), len = z - a;
      const g = el('g', {}, svg);
      const r = vertical
        ? el('rect', { x: 42, y: a, width: 44, height: len, class: 'anim-y' }, g)
        : el('rect', { x: a, y: 24, width: len, height: 36, class: 'anim-x' }, g);
      r.setAttribute('fill', b.alt ? 'url(#hatch)' : meta.color);
      r.setAttribute('stroke', '#fff');
      r.setAttribute('stroke-width', 1.5);
      r.style.setProperty('--d', `${i * 0.03}s`);
      el('title', {}, r).textContent = `${meta.label}${b.alt ? '(대체 후보)' : ''} · ${md(iso(b.startN))}–${md(iso(b.endN - 1))} (예시)`;
      const need = meta.label.length * 11 + 6;
      if (!b.alt && (vertical ? len >= 14 : len >= need)) {
        const cx = vertical ? 64 : a + len / 2, cy = vertical ? a + len / 2 + 4 : 46;
        text(g, cx, cy, meta.label, { 'font-size': 11, 'font-weight': 700, fill: meta.ink, 'text-anchor': 'middle', class: 'anim-fade' });
      }
    });

    // 현재 위치(기준 주)
    const ca = pos(BASE), cz = pos(BASE + 7);
    if (!vertical) {
      el('rect', { x: ca, y: 20, width: cz - ca, height: 44, fill: 'none', stroke: '#E5484D', 'stroke-width': 2, rx: 3 }, svg);
      const g = el('g', {}, svg);
      el('rect', { x: ca, y: 96, width: 118, height: 40, rx: 8, fill: '#FDECEC' }, g);
      el('line', { x1: ca + 6, x2: ca + 6, y1: 64, y2: 96, stroke: '#E5484D', 'stroke-width': 1.5 }, g);
      text(g, ca + 10, 113, '지금 · 이번 주', { 'font-size': 12, 'font-weight': 700, fill: '#B4282D' });
      text(g, ca + 10, 129, '11.30 – 12.06', { 'font-size': 11, fill: '#5F7A72' });
    } else {
      el('rect', { x: 40, y: ca, width: 48, height: cz - ca, fill: 'none', stroke: '#E5484D', 'stroke-width': 2, rx: 3 }, svg);
      el('line', { x1: 88, x2: 116, y1: ca + 10, y2: ca + 10, stroke: '#E5484D', 'stroke-width': 1.5 }, svg);
      el('rect', { x: 116, y: ca - 8, width: W - 118, height: 36, rx: 8, fill: '#FDECEC' }, svg);
      text(svg, 126, ca + 14, '지금 · 이번 주 11.30 – 12.06', { 'font-size': 12, 'font-weight': 700, fill: '#B4282D' });
    }

    // 대회 마커
    let prevBottom = -Infinity;
    races.forEach((r, i) => {
      const p = pos(dayNum(r.start) + 0.5);
      const alt = r.tone === 'alt';
      const g = el('g', { class: 'tl-race', 'data-race': i }, svg);
      const boxW = vertical ? W - 118 : 124, boxH = 40;
      let bx, by;
      if (!vertical) {
        by = i % 2 === 0 ? 96 : 142;
        bx = Math.min(Math.max(p - boxW / 2, 8), W - 8 - boxW);
        el('line', { x1: p, x2: p, y1: 24, y2: by, stroke: '#12302A', 'stroke-width': 1.2, 'stroke-dasharray': alt ? '3 3' : null }, g);
        el('circle', { class: 'pin', cx: p, cy: 60, r: 5, fill: '#fff', stroke: '#12302A', 'stroke-width': 2 }, g);
      } else {
        bx = 116;
        by = Math.max(p - boxH / 2, prevBottom + 6);
        prevBottom = by + boxH;
        el('polyline', { points: `86,${p} 102,${p} 110,${by + boxH / 2} ${bx},${by + boxH / 2}`, fill: 'none', stroke: '#12302A', 'stroke-width': 1.2, 'stroke-dasharray': alt ? '3 3' : null }, g);
        el('circle', { class: 'pin', cx: 86, cy: p, r: 5, fill: '#fff', stroke: '#12302A', 'stroke-width': 2 }, g);
      }
      el('rect', { class: 'box', x: bx, y: by, width: boxW, height: boxH, rx: 8, 'stroke-dasharray': alt ? '4 3' : null }, g);
      const dateLabel = r.end !== r.start ? `${md(r.start)}–${r.end.slice(8)}` : md(r.start);
      text(g, bx + 8, by + 16, `${dateLabel} · ${dday(r.start)}`, { 'font-size': 12, 'font-weight': 700, fill: '#12302A' });
      text(g, bx + 8, by + 32, r.short + (alt ? ' (대체)' : ''), { 'font-size': 11, fill: '#5F7A72' });
      el('title', {}, g).textContent = `${r.title} · ${r.start} · ${dday(r.start)}`;
      // 카드와 서로 강조
      g.addEventListener('pointerenter', () => highlight(i, true));
      g.addEventListener('pointerleave', () => highlight(i, false));
    });
  }

  function highlight(i, on) {
    document.querySelectorAll(`[data-race="${i}"]`).forEach(n => n.classList.toggle('hi', on));
  }

  // 대회 카드
  const label = { swim: '수영', bike: '라이딩', run: '러닝' };
  document.getElementById('raceGrid').innerHTML = races.map((r, i) => {
    const total = r.legs.reduce((s, l) => s + l.km, 0);
    const bikeShare = Math.round(r.legs.filter(l => l.sport === 'bike').reduce((s, l) => s + l.km, 0) / total * 100);
    const aria = r.legs.map(l => `${label[l.sport]} ${l.km}㎞`).join(', ');
    const dateLabel = r.end !== r.start ? `${r.start.replace(/-/g, '.')} – ${r.end.slice(8)}` : `${r.start.replace(/-/g, '.')} (${wd(r.start)})`;
    return `<article class="race-card ${r.tone === 'alt' ? 'alt' : ''}" data-race="${i}" tabindex="0">
      <header><span class="race-date">${dateLabel}</span><span class="badge ${r.tone}">${r.status}</span></header>
      <h3>${r.title}</h3>
      <p class="race-kind">${r.kind}</p>
      <p class="dday">${dday(r.start)}<small>11.30 기준</small></p>
      <div class="legbar" role="img" aria-label="${aria}">${r.legs.map(l =>
        `<span class="${l.sport}" style="flex:${l.km}" title="${label[l.sport]} ${l.km}㎞">${l.km / total > .14 ? l.km + '㎞' : ''}</span>`).join('')}</div>
      <ul class="legs">${r.legs.map(l => `<li><i class="dot ${l.sport}"></i>${label[l.sport]} ${l.km}㎞</li>`).join('')}</ul>
      <p class="race-total">총 ${+total.toFixed(1)}㎞ · 라이딩 비중 ${bikeShare}%</p>
      ${r.distNote ? `<p class="race-note">${r.distNote}</p>` : ''}
    </article>`;
  }).join('');
  document.querySelectorAll('.race-card').forEach(c => {
    const i = c.dataset.race;
    c.addEventListener('pointerenter', () => highlight(i, true));
    c.addEventListener('pointerleave', () => highlight(i, false));
  });

  // 요약 문장
  const firstRace = races[0];
  document.getElementById('tlSummary').innerHTML =
    `첫 대회 <b>${firstRace.short}</b>까지 <b>${dayNum(firstRace.start) - BASE}일</b>. 예시 계획상 기초기 8주 뒤 강화·특화를 거쳐 3월 말부터 4주 간격으로 대회가 이어집니다.`;

  drawTimeline();
  let lastW = document.getElementById('timeline').clientWidth;
  window.addEventListener('resize', () => {
    const w = document.getElementById('timeline').clientWidth;
    if (w !== lastW) { lastW = w; drawTimeline(); }
  });

  // 진입 애니메이션: 화면에 들어올 때 한 번
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    items.forEach(n => io.observe(n));
  } else items.forEach(n => n.classList.add('in'));
})();
