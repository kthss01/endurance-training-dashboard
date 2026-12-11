/* 시즌 로드맵 샘플: 타임라인(가로/모바일 세로)과 대회 카드 */
(() => {
  'use strict';
  const S = window.SAMPLE, P = window.SEASON_PLAN, U = window.SAMPLE_UTIL;
  const NS = 'http://www.w3.org/2000/svg';
  const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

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

    // 12월 기초기 상세 패널로 연결되는 괄호(가로 모드)
    if (!vertical) {
      const a = pos(d0), z = pos(dayNum('2027-01-01'));
      const g = el('g', { class: 'tl-bracket', tabindex: 0, role: 'button', 'aria-label': '12월 기초기 상세 펼치기' }, svg);
      el('path', { d: `M${a + 1},64 V70 H${z - 1} V64`, fill: 'none', stroke: '#178066', 'stroke-width': 1.5 }, g);
      text(g, (a + z) / 2 + 8, 84, '12월 상세 ▾', { 'font-size': 11, 'font-weight': 700, fill: '#178066', 'text-anchor': 'middle' });
      const open = () => {
        const p = document.getElementById('decPanel');
        p.open = true;
        p.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'nearest' });
      };
      g.addEventListener('click', open);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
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

  // ===== 주간 볼륨: 예시 계획 누적 영역 + 실제 막대 =====
  const SPORTS = ['swim', 'bike', 'run', 'other'];
  const COLORS = { swim: '#2D8FD5', bike: '#F2A93B', run: '#EE6C4D', other: '#8C79E0' };
  const fmtH = h => U.dur(Math.round(h * 60));

  // 기초기 비율은 12월 기본 일정(후보 제외)에서 계산
  const basePlan = S.plan.filter(p => p.kind !== 'candidate');
  const baseMin = basePlan.reduce((a, p) => a + p.plannedMin, 0);
  P.phaseMeta.base.mix = Object.fromEntries(SPORTS.map(s =>
    [s, basePlan.filter(p => p.sport === s).reduce((a, p) => a + p.plannedMin, 0) / baseMin]));

  const histMap = new Map(S.history.map(h => [h.weekStart, h]));
  const weeks = [];
  P.blocks.forEach(b => b.hours.forEach((h, k) => {
    const start = b.startN + k * 7, key = iso(start), act = histMap.get(key);
    const mix = P.phaseMeta[b.phase].mix;
    const w = { start, key, phase: b.phase, alt: !!b.alt, plan: h,
      planBy: Object.fromEntries(SPORTS.map(s => [s, h * mix[s]])),
      actual: act ? Object.fromEntries(SPORTS.map(s => [s, (act[s + 'Min'] || 0) / 60])) : null };
    if (w.actual) w.actualTotal = SPORTS.reduce((a, s) => a + w.actual[s], 0);
    weeks.push(w);
  }));
  const tip = document.getElementById('tip');

  function chartFrame(host, H) {
    const W = host.clientWidth, m = { l: 34, r: 8 };
    const band = (W - m.l - m.r) / weeks.length;
    host.innerHTML = '';
    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` }, host);
    return { W, m, band, svg };
  }

  function drawVolume() {
    const host = document.getElementById('volume');
    const H = host.clientWidth < 600 ? 220 : 280;
    const { W, m, band, svg } = chartFrame(host, H);
    const top = 24, bottom = H - 24, ih = bottom - top, maxH = 14;
    const X = i => m.l + band * (i + 0.5);
    const Y = h => bottom - h / maxH * ih;

    // 대회 주 배경
    weeks.forEach((w, i) => {
      if (w.phase === 'race') el('rect', { x: m.l + band * i, y: top, width: band, height: ih, fill: w.alt ? '#F1F5F3' : '#E4F6EF' }, svg);
    });
    // 격자
    [0, 4, 8, 12].forEach(h => {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(h), y2: Y(h), stroke: '#D3E8E0' }, svg);
      text(svg, m.l - 6, Y(h) + 4, h ? `${h}h` : '0', { 'font-size': 10, fill: '#5F7A72', 'text-anchor': 'end' });
    });
    // 월 라벨(좁은 화면에서는 겹치지 않게 간격 확인)
    let lastLabelX = -Infinity;
    weeks.forEach((w, i) => {
      const mo = w.key.slice(5, 7);
      if (i === 0 || weeks[i - 1].key.slice(5, 7) !== mo) {
        const x = m.l + band * i + 2;
        const label = mo === '01' && W >= 600 ? `${w.key.slice(0, 4)}.1` : `${+mo}월`;
        if (x - lastLabelX < label.length * 7 + 4) return;
        text(svg, x, H - 6, label, { 'font-size': 10, fill: '#5F7A72' });
        lastLabelX = x;
      }
    });
    // 계획 누적 영역(예시)
    const areaG = el('g', { class: 'anim-fade' }, svg);
    let lower = weeks.map(() => 0);
    SPORTS.forEach(s => {
      const upper = weeks.map((w, i) => lower[i] + w.planBy[s]);
      const up = upper.map((v, i) => `${X(i)},${Y(v)}`);
      const down = lower.map((v, i) => `${X(i)},${Y(v)}`).reverse();
      el('path', { d: `M${up.join('L')}L${down.join('L')}Z`, fill: COLORS[s], 'fill-opacity': 0.22 }, areaG);
      lower = upper;
    });
    el('path', { d: 'M' + weeks.map((w, i) => `${X(i)},${Y(w.plan)}`).join('L'), fill: 'none', stroke: '#12302A',
      'stroke-width': 1.5, 'stroke-dasharray': '5 4', class: 'anim-fade' }, svg);
    // 실제 막대
    const bw = Math.max(3, band * 0.6);
    weeks.forEach((w, i) => {
      if (!w.actual) return;
      const g = el('g', { class: 'anim-up' }, svg);
      g.style.setProperty('--d', `${i * 0.04}s`);
      let acc = 0;
      SPORTS.forEach(s => {
        const v = w.actual[s];
        if (!v) return;
        el('rect', { x: X(i) - bw / 2, y: Y(acc + v), width: bw, height: Y(acc) - Y(acc + v), fill: COLORS[s] }, g);
        acc += v;
      });
    });
    // 대회 깃발(대회 주 끝 = 일요일)
    weeks.forEach((w, i) => {
      if (w.phase !== 'race') return;
      const x = m.l + band * (i + 1) - 2;
      el('path', { d: `M${x},${top + 6} V${top - 10} l-8,3.5 l8,3.5`, fill: w.alt ? '#fff' : '#0F3D33', stroke: '#0F3D33', 'stroke-width': 1.2 }, svg);
    });
    // 이번 주
    const ci = weeks.findIndex(w => w.start === BASE);
    el('line', { x1: X(ci), x2: X(ci), y1: top - 12, y2: bottom, stroke: '#E5484D', 'stroke-width': 1.2, 'stroke-dasharray': '3 3' }, svg);
    text(svg, X(ci) + 4, top - 4, '이번 주', { 'font-size': 10, 'font-weight': 700, fill: '#B4282D' });

    // 툴팁 영역
    weeks.forEach((w, i) => {
      const r = el('rect', { class: 'hit', x: m.l + band * i, y: top, width: band, height: ih }, svg);
      r.addEventListener('pointerenter', () => showTip(w, X(i), W, r));
      r.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
    });
  }

  let tipRect = null;
  function showTip(w, x, W, rect) {
    if (tipRect) tipRect.classList.remove('on');
    tipRect = rect; rect.classList.add('on');
    const ph = P.phaseMeta[w.phase].label + (w.alt ? '(대체)' : '');
    const rows = w.actual
      ? SPORTS.filter(s => w.actual[s]).map(s => `<div class="row"><span><i class="dot ${s}"></i> ${U.sportLabel[s]}</span><span>${fmtH(w.actual[s])}</span></div>`).join('')
      : '';
    tip.innerHTML = `<b>${md(w.key)} – ${md(iso(w.start + 6))}</b> <span class="dim">${ph}</span>
      <div class="row"><span class="dim">계획(예시)</span><span>${fmtH(w.plan)}</span></div>
      <div class="row"><span class="dim">실제</span><span>${w.actual ? fmtH(w.actualTotal) : '–'}</span></div>${rows}`;
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = `${Math.min(Math.max(x + 12, 0), W - tw)}px`;
    tip.style.top = '8px';
  }
  function hideTip() { tip.hidden = true; if (tipRect) tipRect.classList.remove('on'); tipRect = null; }

  function drawRatio() {
    const host = document.getElementById('ratio');
    const H = 46;
    const { m, band, svg } = chartFrame(host, H);
    const g = el('g', { class: 'anim-x' }, svg);
    weeks.forEach((w, i) => {
      const src = w.actual || w.planBy;
      const tot = SPORTS.reduce((a, s) => a + src[s], 0) || 1;
      let acc = 0;
      SPORTS.forEach(s => {
        const f = src[s] / tot;
        el('rect', { x: m.l + band * i, y: acc * H, width: band + 0.6, height: f * H, fill: COLORS[s] }, g);
        acc += f;
      });
    });
    // 예시 계획 구간은 흰 막을 덮어 옅게(겹침 줄무늬 방지)
    const last = weeks.findIndex(w => !w.actual);
    el('rect', { x: m.l + band * last, y: 0, width: band * (weeks.length - last) + 1, height: H, fill: '#fff', 'fill-opacity': 0.6 }, g);
    el('line', { x1: m.l + band * last, x2: m.l + band * last, y1: -4, y2: H + 4, stroke: '#12302A', 'stroke-width': 1.5 }, svg);
    text(svg, m.l - 6, H / 2 + 4, '비율', { 'font-size': 10, fill: '#5F7A72', 'text-anchor': 'end' });
  }

  // 볼륨 요약 문장
  {
    const past = weeks.filter(w => w.actual);
    const a = past.reduce((s, w) => s + w.actualTotal, 0), p = past.reduce((s, w) => s + w.plan, 0);
    const baseWeeks = weeks.filter(w => w.phase === 'base');
    const bikeFuture = weeks.filter(w => w.phase === 'peak').map(w => w.planBy.bike / w.plan);
    document.getElementById('volSummary').innerHTML =
      `지난 8주 실제 <b>${fmtH(a)}</b>로 계획(예시) 대비 <b>${Math.round(a / p * 100)}%</b>. ` +
      `기초기 계획은 주 ${baseWeeks[0].plan}h에서 ${Math.max(...baseWeeks.map(w => w.plan))}h까지 올리고, 특화기에는 라이딩 비중을 약 ${Math.round(Math.max(...bikeFuture) * 100)}%로 늘립니다.`;
  }

  // ===== 12월 기초기 상세: 주별 계획 + 기본 주간 루틴 =====
  (function buildDecemberPanel() {
    const decEnd = dayNum('2027-01-01');
    const decWeeks = weeks.filter(w => w.phase === 'base' && w.start < decEnd);
    const maxPlan = Math.max(...decWeeks.map(w => w.plan));
    document.getElementById('decWeeks').innerHTML = decWeeks.map((w, i) => {
      const prev = decWeeks[i - 1];
      const tag = w.start === BASE ? '이번 주' : prev && w.plan < prev.plan ? '회복 주' : `${i + 1}주차`;
      return `<div class="dw ${w.start === BASE ? 'now' : ''}" title="${md(w.key)} · ${tag} · ${fmtH(w.plan)}">${md(w.key)}<span class="dw-tag">${tag}</span><b>${w.plan}h</b>
        <div class="track"><i class="anim-x" style="width:${(w.plan / maxPlan * 100).toFixed(0)}%;--d:${(i * 0.06).toFixed(2)}s"></i></div></div>`;
    }).join('');

    // 루틴 이름 → 종목은 같은 이름의 계획 세션에서 찾는다
    const sportOf = name => (S.plan.find(p => p.title === name) || {}).sport || 'other';
    const days = ['월', '화', '수', '목', '금', '토', '일'];
    const byDay = Object.fromEntries(days.map(d => [d, []]));
    S.routine.forEach(r => byDay[r.weekday].push({ time: r.time, name: r.name, sport: sportOf(r.name), cand: false }));
    // 그 주 계획의 선택 후보(하지 않아도 미실행이 아님)
    S.plan.filter(p => p.kind === 'candidate').forEach(p => {
      const d = days[(new Date(dayNum(p.date) * 864e5).getUTCDay() + 6) % 7];
      if (!byDay[d].some(s => s.name === p.title)) byDay[d].push({ time: p.time, name: p.title, sport: p.sport, cand: true });
    });
    const sess = s => `<div class="sess ${s.sport}${s.cand ? ' cand' : ''}" title="${U.sportLabel[s.sport]}${s.cand ? ' · 후보' : ''}"><time>${s.time}</time>${s.name}</div>`;
    const col = (list, label) => `<div class="col"><span class="slot-label">${label}</span>${
      list.length ? list.map(sess).join('') : '<div class="sess empty">–</div>'}</div>`;
    document.getElementById('routine').innerHTML = days.map(d => {
      const list = byDay[d].sort((a, b) => a.time.localeCompare(b.time));
      return `<div class="rday ${d === '토' || d === '일' ? 'weekend' : ''}"><strong>${d}</strong>${
        col(list.filter(s => s.time < '12:00'), '오전')}${col(list.filter(s => s.time >= '12:00'), '오후·저녁')}</div>`;
    }).join('');

    const fixedMin = basePlan.reduce((a, p) => a + p.plannedMin, 0);
    document.getElementById('routineNote').textContent =
      `기본 일정 주 ${S.routine.length}회 · 약 ${fmtH(fixedMin / 60)} (후보 제외). 점선 카드는 선택 후보로, 하지 않아도 미실행으로 세지 않습니다. 주별 시간과 회복 주 배치는 예시 계획입니다.`;
  })();

  // ===== 시즌 누적 거리 비유 =====
  (function buildMetaphors() {
    const km = s => S.history.reduce((a, h) => a + (h[s + 'Km'] || 0), 0);
    const M = P.metaphors;
    const first = S.history[0].weekStart;
    document.getElementById('metaRange').textContent =
      `${first.replace(/-/g, '.')} – ${S.week.end.replace(/-/g, '.')} · 최근 8주 합성 집계(이번 주는 운동 기록에서 계산). 기준 거리는 비유용 근사값입니다.`;
    const fmtKm = v => v.toLocaleString('ko-KR', { maximumFractionDigits: 1 });

    // 수영: 한강 횡단 칸
    const swimKm = km('swim'), swimN = swimKm / M.swim.unitKm;
    const cellCount = Math.min(Math.ceil(swimN), 60);
    const cells = Array.from({ length: cellCount }, (_, i) => {
      const f = Math.min(Math.max(swimN - i, 0), 1);
      return `<span class="cell" title="${i + 1}번째 횡단"><i style="--f:${f.toFixed(3)};--d:${(i * 0.015).toFixed(3)}s"></i></span>`;
    }).join('');

    // 라이딩: 서울 → 부산 추상 경로
    const bikeKm = km('bike'), bikeR = bikeKm / M.bike.unitKm;
    const laps = Math.floor(bikeR), rem = bikeR - laps;
    const route = 'M34 24 C 80 30 70 64 116 70 S 160 78 186 100 S 236 122 266 128';
    const bikeSvg = `<svg viewBox="0 0 300 150" role="img" aria-label="서울에서 부산까지 경로 중 ${Math.round(rem * 100)}% 지점, 완주 ${laps}회">
      <path d="${route}" fill="none" stroke="#FDF0D9" stroke-width="10" stroke-linecap="round"/>
      <path d="${route}" fill="none" stroke="#E8DCC4" stroke-width="1.2" stroke-dasharray="2 5"/>
      <path class="route-progress" d="${route}" pathLength="100" fill="none" stroke="#F2A93B" stroke-width="10" stroke-linecap="round" stroke-dasharray="100" style="--off:${(100 - rem * 100).toFixed(1)}"/>
      <circle cx="34" cy="24" r="6" fill="#12302A"/><text x="44" y="18" font-size="12" font-weight="700" fill="#12302A">서울</text>
      <circle cx="116" cy="70" r="3.5" fill="#fff" stroke="#5F7A72"/><text x="122" y="64" font-size="10" fill="#5F7A72">대전</text>
      <circle cx="186" cy="100" r="3.5" fill="#fff" stroke="#5F7A72"/><text x="192" y="94" font-size="10" fill="#5F7A72">대구</text>
      <circle cx="266" cy="128" r="6" fill="#12302A"/><text x="232" y="148" font-size="12" font-weight="700" fill="#12302A">부산</text>
      ${laps ? `<g><rect x="200" y="10" width="88" height="24" rx="12" fill="#F2A93B"/><text x="244" y="26" font-size="11" font-weight="700" fill="#4A2E00" text-anchor="middle">완주 ×${laps}</text></g>` : ''}
    </svg>`;

    // 러닝: 마라톤 풀코스 링
    const runKm = km('run'), runN = runKm / M.run.unitKm;
    const ringCount = Math.min(Math.ceil(runN), 8);
    const rings = Array.from({ length: ringCount }, (_, i) => {
      const f = Math.min(Math.max(runN - i, 0), 1);
      return `<svg viewBox="0 0 56 56" role="img" aria-label="${i + 1}번째 풀코스 ${Math.round(f * 100)}%">
        <circle cx="28" cy="28" r="22" fill="none" stroke="#FDE4DC" stroke-width="7"/>
        <circle class="ring-progress" cx="28" cy="28" r="22" fill="none" stroke="#EE6C4D" stroke-width="7" stroke-linecap="round"
          pathLength="100" stroke-dasharray="100" transform="rotate(-90 28 28)" style="--off:${(100 - f * 100).toFixed(1)};--d:${(i * 0.12).toFixed(2)}s"/>
        <text x="28" y="32" font-size="11" font-weight="700" fill="#12302A" text-anchor="middle">${f >= 1 ? '✓' : Math.round(f * 100) + '%'}</text>
      </svg>`;
    }).join('');

    document.getElementById('metaGrid').innerHTML = `
      <article class="meta swim">
        <div class="meta-top"><span>수영</span><span class="muted small">${M.swim.note}</span></div>
        <div class="big">${fmtKm(swimKm)}<small>㎞</small></div>
        <p class="claim">${M.swim.label} <b>${swimN.toFixed(1)}회</b></p>
        <div class="meta-vis"><div class="cells" role="img" aria-label="한강 횡단 ${swimN.toFixed(1)}회">${cells}</div></div>
        <p class="foot">한 칸 = 한강 한 번 건너기</p>
      </article>
      <article class="meta bike">
        <div class="meta-top"><span>라이딩</span><span class="muted small">${M.bike.note}</span></div>
        <div class="big">${fmtKm(bikeKm)}<small>㎞</small></div>
        <p class="claim">${M.bike.label} <b>${laps ? `${laps}회 완주 + ${Math.round(rem * 100)}%` : `${Math.round(rem * 100)}%`}</b></p>
        <div class="meta-vis">${bikeSvg}</div>
        <p class="foot">경로는 실제 지도가 아닌 추상 선입니다</p>
      </article>
      <article class="meta run">
        <div class="meta-top"><span>러닝</span><span class="muted small">${M.run.note}</span></div>
        <div class="big">${fmtKm(runKm)}<small>㎞</small></div>
        <p class="claim">${M.run.label} <b>${runN.toFixed(1)}회</b></p>
        <div class="meta-vis"><div class="rings">${rings}</div></div>
        <p class="foot">링 하나 = 풀코스 한 번</p>
      </article>`;
  })();

  function drawAll() { drawTimeline(); drawVolume(); drawRatio(); hideTip(); }
  drawAll();
  let lastW = document.getElementById('timeline').clientWidth;
  window.addEventListener('resize', () => {
    const w = document.getElementById('timeline').clientWidth;
    if (w !== lastW) { lastW = w; drawAll(); }
  });
  document.addEventListener('pointerdown', e => { if (!e.target.classList || !e.target.classList.contains('hit')) hideTip(); });

  // 다음 대회: 카드와 타임라인 마커에 보일 때 빛 줄기 1회(공통 이펙트)
  if (window.FX && next) {
    const ni = races.indexOf(next);
    FX.shine(document.querySelector(`.race-card[data-race="${ni}"]`), { delay: 250 });
    FX.shine(document.querySelector(`.tl-race[data-race="${ni}"] .box`), { delay: 250 });
  }

  // 진입 애니메이션: 화면에 들어올 때 한 번
  const items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.12 });
    items.forEach(n => io.observe(n));
  } else items.forEach(n => n.classList.add('in'));
})();
