/*
 * 종목별 애니메이션 장면 (디자인 샘플)
 * - 장면 함수 renderXScene(el, data)는 el 안에 인라인 SVG를 그리고
 *   { duration, loop, staticMs, frame(p, ms) }를 돌려준다. p는 0~1 진행률, ms는 경과 시간.
 * - 재생·일시정지·정지 화면은 createScenePlayer가 맡는다(다른 화면에서도 재사용 가능).
 */
(function (global) {
  'use strict';

  let seq = 0;
  const uid = p => `${p}-${++seq}`;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const num = (v, d = 0) => v.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  // 1회성 이펙트(물결·반짝·컨페티)를 처음부터 다시 재생: 클래스 제거 → 리플로우 → 다시 추가
  const burst = (el, cls = 'go') => { if (!el) return; el.classList.remove(cls); void el.getBoundingClientRect(); el.classList.add(cls); };
  // 파티클 하나: CSS 변수(--dx, --dy, --d)로 방향·지연을 주고 keyframes가 transform·opacity만 움직임
  const particle = (shape, dx, dy, delay, cls) => shape.replace('/>', ` class="fx ${cls}" style="--dx:${dx}px;--dy:${dy}px;--d:${delay}s"/>`);
  const dur = min => { if (min == null) return '–'; const h = Math.floor(min / 60), m = Math.round(min % 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`; };
  const dayOfDate = date => '일월화수목금토'[new Date(date + 'T12:00:00+09:00').getUTCDay()];
  const mount = (el, w, h, inner) => {
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">${inner}</svg>`;
    return el.firstElementChild;
  };

  // Catmull-Rom 스플라인을 촘촘한 점으로 샘플링
  function spline(pts, per = 10) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      for (let s = 0; s < per; s++) {
        const t = s / per, t2 = t * t, t3 = t2 * t;
        const c = k => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
        out.push([c(0), c(1)]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  function yAt(samples, x) {
    if (x <= samples[0][0]) return samples[0][1];
    for (let i = 1; i < samples.length; i++) {
      const [x1, y1] = samples[i];
      if (x <= x1) { const [x0, y0] = samples[i - 1]; return lerp(y0, y1, (x - x0) / (x1 - x0 || 1)); }
    }
    return samples[samples.length - 1][1];
  }

  /* ---------- 캐릭터 부품 (같은 화풍: 둥근 플랫 SVG) ---------- */
  function headSide(cx, cy, r, gear) {
    const top = `M${cx - r - 0.8} ${cy} A${r + 0.8} ${r + 0.8} 0 0 1 ${cx + r + 0.8} ${cy} Z`;
    const g = gear === 'helmet' ? `<path d="${top}" class="gear-bike"/>`
      : gear === 'cap' ? `<path d="M${cx - r} ${cy + 1} A${r} ${r} 0 0 1 ${cx + r} ${cy + 1} Z" class="gear-swim"/>`
      : `<path d="M${cx - r} ${cy - 0.5} A${r} ${r} 0 0 1 ${cx + r} ${cy - 0.5} Z" class="hair"/>${gear === 'band' ? `<path d="M${cx - r + 0.6} ${cy - r * 0.35}H${cx + r - 0.6}" class="band-run"/>` : ''}`;
    return `<circle cx="${cx}" cy="${cy}" r="${r}" class="skin"/>${g}<circle cx="${cx + r * 0.45}" cy="${cy + r * 0.15}" r="${Math.max(0.9, r * 0.15)}" class="eye"/>`;
  }
  // 자전거 + 라이더(옆모습, 원점 = 바닥 접점 중앙, 오른쪽 방향)
  function bikeRider() {
    const wheel = x => `<g transform="translate(${x} -9)"><g class="wheel"><circle r="8.5" class="tire"/><path d="M-8 0H8M0-8V8M-5.7-5.7L5.7 5.7M-5.7 5.7L5.7-5.7" class="spoke"/></g></g>`;
    const speed = [[-8, 0], [-19, -0.13], [-30, -0.26]].map(([y, d]) => particle(`<path d="M-26 ${y}h-9"/>`, -12, 0, d, 'speed')).join('');
    return `${speed}${wheel(-14)}${wheel(14)}
      <path d="M-14 -9L-2 -9L-6 -22ZM-2 -9L9 -21M-7 -22L9 -21M9 -21L14 -9" class="frame"/>
      <path d="M-9 -23.5h6M9 -21L10 -25L13 -25" class="frame"/>
      <g transform="translate(-6 -25)"><g class="pedal pedal-b"><path d="M0 0L7 7L4 16" class="leg far"/></g></g>
      <path d="M-6 -25L5 -35" class="torso bike-c"/><path d="M5 -35L12 -26" class="arm"/>
      <g transform="translate(-6 -25)"><g class="pedal pedal-a"><path d="M0 0L8 6L5 16" class="leg"/></g></g>
      ${headSide(9, -41, 5.5, 'helmet')}`;
  }
  // 러너 옆모습(원점 = 발바닥)
  function runnerSide(shirt = 'run-c', gear = 'band') {
    const leg = c => `<g transform="translate(0 -15)"><g class="limb ${c}"><path d="M0 0L-3 8L-1 15" class="leg"/></g></g>`;
    const arm = c => `<g transform="translate(1 -27)"><g class="limb ${c}"><path d="M0 0L-3 6L1 10" class="arm"/></g></g>`;
    return `<g class="far">${leg('swing-b')}${arm('swing-a')}</g><path d="M0 -15L2 -28" class="torso ${shirt}"/>${leg('swing-a')}${arm('swing-b')}${headSide(4, -34, 5.5, gear)}`;
  }
  // 수영 옆모습(원점 = 수면)
  function swimmerSide() {
    return `<ellipse cx="-8" cy="3.5" rx="11" ry="3.2" class="under"/>
      <g transform="translate(-2 -1)"><g class="windmill"><path d="M0 0V-11" class="arm"/></g></g>
      ${headSide(4, -2, 5, 'cap')}`;
  }
  // 수영 위에서 본 모습(원점 = 몸 중심, 오른쪽 방향)
  function swimmerTop(fins) {
    const arm = (y, c) => `<g transform="translate(4 ${y})"><g class="stroke ${c}"><rect y="-1.8" width="11" height="3.6" rx="1.8" class="skin"/></g></g>`;
    // 오리발: 발끝에 넓은 삼각 지느러미
    const fin = y => (fins ? `<path d="M-19 ${y - 1.6}L-29 ${y - 4.2}Q-31 ${y} -29 ${y + 4.2}L-19 ${y + 1.6}Z" class="fin"/>` : '');
    return `<ellipse cx="${fins ? -33 : -24}" rx="4" ry="5" class="foam"/>
      <g class="kick kick-a${fins ? ' big' : ''}">${fin(-2.3)}<ellipse cx="-15" cy="-2.3" rx="5" ry="1.8" class="skin"/></g>
      <g class="kick kick-b${fins ? ' big' : ''}">${fin(2.3)}<ellipse cx="-15" cy="2.3" rx="5" ry="1.8" class="skin"/></g>
      <ellipse cx="-9" rx="3.6" ry="4" class="swim-dark"/><ellipse cx="-1" rx="8" ry="5.5" class="skin"/>
      ${arm(-5, 'stroke-a')}${arm(5, 'stroke-b')}<circle cx="9" r="4.6" class="gear-swim"/>
      ${[[-1, 0], [1, -0.55]].map(([side, d]) => [[3, -5], [5, -1], [1, -7]].map(([dx, dy]) =>
        particle(`<circle cx="15" cy="${side * 6}" r="1.3"/>`, dx, dy * side, d, 'splash')).join('')).join('')}
      ${fins ? [0, -0.2, -0.4, -0.6].map((d, i) => particle(`<circle cx="-33" cy="${i % 2 ? 2 : -2}" r="${1.2 + (i % 2) * 0.5}"/>`, -18, i % 2 ? 3 : -3, d, 'bubble')).join('') : ''}`;
  }
  // 러너 위에서 본 모습
  function runnerTop() {
    const limb = (cy, rx, c) => `<g class="limb2 ${c}"><ellipse cy="${cy}" rx="${rx}" ry="2" class="skin"/></g>`;
    return `${limb(-3, 4, 'slide-a')}${limb(3, 4, 'slide-b')}<ellipse rx="4.5" ry="7.5" class="run-c-fill"/>
      ${limb(-8.5, 3, 'slide-b')}${limb(8.5, 3, 'slide-a')}<circle cx="1" r="4.4" class="hair"/><circle cx="1" r="4.4" class="band-ring"/>`;
  }

  /* ---------- 1. 수영: 25m / 50m 레인 (오리발 표현 포함) ---------- */
  // d: { poolM, totalM, fins, sessions:[{ day, attendance, kind }] }
  function renderSwimScene(el, d) {
    const id = uid('swim'), long = d.poolM >= 50, LEN_MS = long ? 3000 : 1600;
    const wallL = 16, wallR = 244, span = wallR - wallL;
    const lengths = Math.round(d.totalM / d.poolM), trips = Math.floor(lengths / 2);
    // 바닥 표시 1칸 = 100m (100칸을 넘으면 칸당 거리를 늘림)
    const perTick = 100 * Math.max(1, Math.ceil(d.totalM / 100 / 100)), tickCount = Math.round(d.totalM / perTick);
    const step = (222 - 30) / 24;
    let ticks = '';
    for (let i = 0; i < tickCount; i++) ticks += `<rect class="tick" x="${(30 + (i % 25) * step - 2.5).toFixed(1)}" y="${98 + Math.floor(i / 25) * 7}" width="5" height="4" rx="1.5"/>`;
    let waves = '';
    for (let y = 22, r = 0; y < 160; y += 18, r++) waves += `M${-40 + (r % 2) * 20} ${y}` + ' q10 -3 20 0 t20 0'.repeat(17);
    // 레인 줄 5m 표시, 배영 깃발(벽에서 5m) — 50m 레인은 같은 폭에 더 촘촘하게
    let marks = '';
    for (let m = 5; m < d.poolM; m += 5) marks += `<circle cx="${(wallL + (m / d.poolM) * span).toFixed(1)}" cy="48" r="${m % 25 === 0 ? 2.6 : 1.5}" class="mark"/>`;
    const fx = [wallL + (5 / d.poolM) * span, wallR - (5 / d.poolM) * span];
    const flags = fx.map(x => `<path d="M${x.toFixed(1)} 12V158" class="flag-line"/>` + [20, 32, 132, 144].map(y => `<path d="M${(x - 3).toFixed(1)} ${y}h6l-3 5z" class="pennant"/>`).join('')).join('');
    const ss = d.sessions.slice(0, 4);
    const badges = ss.map((s, i) => {
      const cls = s.attendance === '참석' ? 'ok' : s.attendance === '불참' ? 'miss' : 'unknown';
      const mark = cls === 'ok' ? '✓' : cls === 'miss' ? '✕' : '?';
      return `<g class="badge ${cls}${s.kind === 'candidate' ? ' cand' : ''}" transform="translate(262 ${(long ? 94 : 80) + i * 20})"><rect width="52" height="17" rx="8.5"/><text x="26" y="12.5" text-anchor="middle">${s.day} ${s.short} ${mark}</text></g>`;
    }).join('');
    const svg = mount(el, 320, 170, `
      <defs><clipPath id="${id}"><rect x="10" y="12" width="240" height="146" rx="8"/></clipPath></defs>
      <rect x="6" y="8" width="248" height="154" rx="11" class="deck"/>
      <rect x="10" y="12" width="240" height="146" rx="8" class="water${long ? ' deep' : ''}"/>
      <g clip-path="url(#${id})"><path d="${waves}" class="shimmer"/>
        <path d="M24 30H236M24 140H236" class="floor-line"/>${flags}${ticks}</g>
      <path d="M10 48H250M10 122H250" class="rope"/><path d="M10 48H250M10 122H250" class="rope rope-b"/>${marks}
      <text x="130" y="34" text-anchor="middle" class="cap on-water">← ${d.poolM}m →</text>
      <g transform="translate(18 72)"><ellipse rx="8" ry="15" class="fx ripple rp-l"/></g><g transform="translate(242 72)"><ellipse rx="8" ry="15" class="fx ripple rp-r"/></g>
      <g class="sw-pos"><g class="sw-dir"><g transform="scale(1.35)">${swimmerTop(d.fins)}</g></g></g>
      <text x="287" y="20" text-anchor="middle" class="cap">${d.poolM}m 레인</text>
      <text x="287" y="44" text-anchor="middle" class="count swim-c"><tspan class="n">0</tspan><tspan class="u">번</tspan></text>
      <text x="287" y="58" text-anchor="middle" class="cap">왕복 ${trips}회</text>
      ${long && d.fins ? '<g transform="translate(262 66)"><rect width="52" height="17" rx="8.5" class="fin-chip"/><text x="26" y="12.5" text-anchor="middle" class="fin-chip-t">오리발</text></g>' : ''}
      ${badges}`);
    const nEl = svg.querySelector('.n'), pos = svg.querySelector('.sw-pos'), dir = svg.querySelector('.sw-dir');
    const tickEls = [...svg.querySelectorAll('.tick')];
    const rpL = svg.querySelector('.rp-l'), rpR = svg.querySelector('.rp-r');
    let lastShown = -1, lastLeg = null;
    return {
      duration: 3200, loop: true, staticMs: LEN_MS * 0.55,
      frame(p, ms) {
        const e = easeOut(p);
        nEl.textContent = Math.round(e * lengths);
        const shown = p >= 1 ? tickCount : Math.floor(e * tickCount);
        if (shown !== lastShown) { tickEls.forEach((t, i) => t.classList.toggle('on', i < shown)); lastShown = shown; }
        const ph = ms / LEN_MS, leg = Math.floor(ph), f = ph - leg, right = leg % 2 === 0;
        const x = right ? lerp(40, 220, f) : lerp(220, 40, f);
        pos.setAttribute('transform', `translate(${x.toFixed(1)} 72)`);
        dir.setAttribute('transform', right ? 'scale(1 1)' : 'scale(-1 1)');
        // 턴: 한 길이가 끝날 때 닿은 벽에서 물결 이펙트
        if (lastLeg !== null && leg === lastLeg + 1) burst(lastLeg % 2 === 0 ? rpR : rpL);
        lastLeg = leg;
      }
    };
  }

  /* ---------- 2. 라이딩: 고도 프로필(야외) / 파워 막대(실내) ---------- */
  function renderBikeScene(el, w) {
    const id = uid('bike'), W = 320, left = 14, right = 306, base = 150, top = 62;
    const indoor = !!w.indoor && Array.isArray(w.powerSeries);
    const series = indoor ? w.powerSeries : w.elevationProfile;
    const n = series.length, max = Math.max(...series), min = indoor ? 0 : Math.min(...series);
    let back, front, samples, extra = '', extra2 = '', peakX = Infinity, cum = [], cumScale = 0;
    if (indoor) {
      const slot = (right - left) / n, avg = w.avgPowerW;
      const hOf = v => (v / max) * (base - top);
      const bars = cls => series.map((v, i) => `<rect x="${(left + i * slot + 1.5).toFixed(1)}" y="${(base - hOf(v)).toFixed(1)}" width="${(slot - 3).toFixed(1)}" height="${(hOf(v) + 10).toFixed(1)}" rx="5" class="${cls}${cls === 'sc-bar' && v >= avg * 1.1 ? ' hot' : ''}"/>`).join('');
      back = bars('bar-base'); front = bars('sc-bar');
      const pts = series.map((v, i) => [left + (i + 0.5) * slot, base - hOf(v)]);
      samples = spline([[left, pts[0][1]], ...pts, [right, pts[n - 1][1]]], 8);
      const ay = (base - hOf(avg)).toFixed(1);
      extra = `<rect x="0" y="${base}" width="${W}" height="20" class="ground"/>
        <path d="M${left} ${ay}H${right}" class="avg-line"/><text x="${left + 4}" y="${Number(ay) - 4}" class="cap on-bar">평균선 ${avg}W</text>`;
    } else {
      const pts = series.map((v, i) => [left + (i * (right - left)) / (n - 1), base - 6 - ((v - min) / (max - min)) * (base - 6 - top)]);
      samples = spline(pts, 10);
      const d = `M${left} 170L` + samples.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + `L${right} 170Z`;
      back = `<path d="${d}" class="hill-base"/>`; front = `<path d="${d}" class="hill-on"/>`;
      // Zwift 가상 코스 느낌: 능선을 따라 도로, 언덕 비탈에 나무
      const ridge = 'M' + samples.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');
      const trees = [0.12, 0.3, 0.47, 0.66, 0.85].map(f => {
        const tx = left + f * (right - left), ty = yAt(samples, tx) + 16;
        return `<path d="M${tx.toFixed(1)} ${(ty - 13).toFixed(1)}l5.5 11h-11z" class="tree"/>`;
      }).join('');
      const pi = series.indexOf(max), [px, py] = pts[pi];
      peakX = px;
      extra = `<g class="cloud c1"><ellipse cx="60" cy="48" rx="14" ry="5"/><ellipse cx="67" cy="44" rx="7" ry="5"/></g>
        <g class="cloud c2"><ellipse cx="236" cy="56" rx="12" ry="4.5"/><ellipse cx="241" cy="52" rx="6" ry="4.5"/></g>
        <circle cx="292" cy="46" r="8" class="sun"/>`;
      front += trees;
      extra2 = `<path d="${ridge}" class="road-ridge"/><path d="${ridge}" class="road-center"/>
        <g class="peak" transform="translate(${px.toFixed(1)} ${(py - 3).toFixed(1)})"><path d="M0 0V-16" class="pole"/><g transform="translate(0 -16)"><path d="M0 0h10l-3 3.5 3 3.5h-10" class="flag"/></g><text y="-20" text-anchor="middle" class="cap">KOM ${max}m</text>
          ${[[-9, -6], [9, -8], [-6, 7], [11, 5], [0, -11]].map(([dx, dy], i) => particle(`<path d="M0 -14.5l1 2 2 1 -2 1 -1 2 -1 -2 -2 -1 2 -1z"/>`, dx, dy, i * 0.04, 'spark')).join('')}</g>`;
      // 누적 오르막(프로필 상승분)을 실제 획득 고도로 환산
      let acc = 0;
      cum = series.map((v, i) => (acc += i ? Math.max(0, v - series[i - 1]) : 0));
      cumScale = acc ? (w.elevationM || 0) / acc : 0;
    }
    const km = w.distanceKm;
    // 게임 HUD 칩(가상 라이딩 화면처럼 상단에 실시간 값)
    const chip = (x, inner) => `<g transform="translate(${x} 6)"><rect width="72" height="19" rx="9.5" class="hud"/><text x="36" y="13.3" text-anchor="middle" class="hud-t">${inner}</text></g>`;
    const hud = indoor
      ? chip(8, `⚡ <tspan class="h-w">0</tspan> W`) + chip(84, `<tspan class="h-km">0</tspan> km`) + chip(160, `<tspan class="h-min">0</tspan> 분`) + chip(236, `평균 ${w.avgPowerW}W`)
      : chip(8, `<tspan class="h-km">0</tspan> km`) + chip(84, `↑ <tspan class="h-up">0</tspan> m`) + chip(160, `평균 ${w.avgPowerW || '–'}W`) + chip(236, `${num(w.avgSpeedKmh, 1)} km/h`);
    const svg = mount(el, W, 170, `
      <defs><pattern id="${id}-g" width="16" height="16" patternUnits="userSpaceOnUse">${w.indoor ? '<path d="M16 0H0V16" class="neon-line"/>' : '<circle cx="2" cy="2" r=".9" class="grid-dot"/>'}</pattern>
        <clipPath id="${id}"><rect class="reveal" width="${W}" height="170"/></clipPath></defs>
      <rect width="${W}" height="170" fill="url(#${id}-g)" class="${w.indoor ? 'neon' : ''}"/>
      ${indoor ? '' : extra}${back}<g clip-path="url(#${id})">${front}</g>${indoor ? extra : extra2}
      <text x="${left}" y="40" class="cap">${indoor ? '가상 코스 · 4분 평균 파워' : '가상 코스 · 고도 프로필'}</text>
      ${hud}
      <g class="bike">${bikeRider()}</g>`);
    const bike = svg.querySelector('.bike'), reveal = svg.querySelector('.reveal');
    const hKm = svg.querySelector('.h-km'), hW = svg.querySelector('.h-w'), hMin = svg.querySelector('.h-min'), hUp = svg.querySelector('.h-up');
    const peak = svg.querySelector('.peak');
    return {
      duration: 3600, loop: false,
      frame(p) {
        const e = easeInOut(p), bx = left + 8 + e * (right - left - 16), by = yAt(samples, bx) - (indoor ? 0 : 2.5);
        const ang = clamp((Math.atan((yAt(samples, bx + 7) - yAt(samples, bx - 7)) / 14) * 180) / Math.PI, -28, 28);
        bike.setAttribute('transform', `translate(${bx.toFixed(1)} ${by.toFixed(1)}) rotate(${ang.toFixed(1)}) scale(.9)`);
        reveal.setAttribute('transform', `scale(${(bx / W).toFixed(4)} 1)`);
        bike.classList.toggle('moving', p > 0 && p < 1);
        hKm.textContent = num(p >= 1 ? km : e * km, 1);
        const f = clamp((bx - left) / (right - left), 0, 1);
        if (hW) hW.textContent = p >= 1 ? w.avgPowerW : series[clamp(Math.floor(f * n), 0, n - 1)];
        if (hMin) hMin.textContent = Math.round((p >= 1 ? 1 : e) * (w.deviceMin || 0));
        if (hUp) {
          const fi = f * (n - 1), i0 = Math.floor(fi), i1 = Math.min(n - 1, i0 + 1);
          hUp.textContent = p >= 1 ? (w.elevationM || 0) : Math.round(lerp(cum[i0], cum[i1], fi - i0) * cumScale);
        }
        if (peak) {
          const reached = bx >= peakX;
          if (reached && !peak.classList.contains('on') && p < 1) peak.querySelectorAll('.spark').forEach(el2 => burst(el2));
          peak.classList.toggle('on', reached);
        }
      }
    };
  }

  /* ---------- 3-1. 러닝(실내): 트레드밀 ---------- */
  // d: { totalKm, paceSec, count, minutes } — 벨트 속도와 다리 속도에 평균 페이스를 반영
  function renderTreadmillScene(el, d) {
    const id = uid('tm');
    const beltMs = Math.round(clamp(d.paceSec * 0.6, 120, 400)), sideMs = Math.round(clamp(d.paceSec * 0.9, 180, 600));
    let stripes = '';
    for (let x = 30; x < 262; x += 14) stripes += `M${x} 137.5V146.5`;
    const svg = mount(el, 320, 170, `
      <defs><clipPath id="${id}"><rect x="44" y="136" width="188" height="12" rx="6"/></clipPath></defs>
      <path d="M8 158H312" class="floor"/>
      <text x="12" y="22" class="cap strong">실내 트레드밀</text>
      <text x="12" y="36" class="cap">400m 트랙 ${num(d.totalKm / 0.4, 1)}바퀴 분량</text>
      <path d="M56 148V157M220 148V157" class="tm-leg"/>
      <path d="M228 138L246 60" class="tm-post"/><path d="M244 76L184 88" class="tm-rail"/>
      <rect x="40" y="134" width="196" height="16" rx="8" class="tm-deck"/>
      <g clip-path="url(#${id})"><rect x="44" y="136" width="188" height="12" class="tm-belt"/><path d="${stripes}" class="tm-stripes" style="--belt:${beltMs}ms"/></g>
      <circle cx="50" cy="142" r="4" class="tm-roller"/><circle cx="226" cy="142" r="4" class="tm-roller"/>
      <rect x="196" y="12" width="112" height="50" rx="9" class="tm-console"/>
      <rect x="202" y="18" width="100" height="38" rx="5" class="tm-screen"/>
      <text x="252" y="40" text-anchor="middle" class="tm-num bump"><tspan class="n">0.0</tspan><tspan class="tm-u"> km</tspan></text>
      <text x="252" y="51" text-anchor="middle" class="tm-sub">${d.paceSec ? `${Math.floor(d.paceSec / 60)}:${String(Math.round(d.paceSec % 60)).padStart(2, '0')}` : '–'} /km · ${d.count}회</text>
      <g style="--puff:${sideMs * 2}ms">${[0, 1, 2, 3].map(i => particle(`<circle cx="${122 + (i % 2) * 6}" cy="133" r="${2 + (i % 2)}"/>`, -26, -5 - (i % 2) * 2, -(i * sideMs) / 2000, 'dust')).join('')}</g>
      <g transform="translate(128 134) scale(2.1)"><g class="bob" style="--side:${sideMs}ms">${runnerSide()}</g></g>`);
    const nEl = svg.querySelector('.n'), bumpEl = svg.querySelector('.bump');
    let lastWhole = null;
    return {
      duration: 2600, loop: false,
      frame(p) {
        const v = p >= 1 ? d.totalKm : easeOut(p) * d.totalKm, whole = Math.floor(v);
        nEl.textContent = num(v, 1);
        if (whole !== lastWhole) { if (lastWhole !== null && whole > lastWhole) burst(bumpEl); lastWhole = whole; }
      }
    };
  }

  /* ---------- 3. 러닝: 400m 트랙 ---------- */
  function renderRunScene(el, d) {
    const cx = 160, cy = 88, a = 70, R = 43, L = 4 * a + 2 * Math.PI * R;
    const lapMs = clamp(d.paceSec * 6, 1200, 3600); // 페이스(초/km)가 빠를수록 한 바퀴가 짧다
    const laps = d.totalKm / 0.4;
    function at(s) { // 트랙 위 위치와 진행 방향(도), 반시계 방향
      s = ((s % L) + L) % L;
      if (s < 2 * a) return [cx - a + s, cy + R, 0];
      s -= 2 * a;
      if (s < Math.PI * R) { const t = s / R, g = Math.PI / 2 - t; return [cx + a + R * Math.cos(g), cy + R * Math.sin(g), (-t * 180) / Math.PI]; }
      s -= Math.PI * R;
      if (s < 2 * a) return [cx + a - s, cy - R, 180];
      s -= 2 * a;
      const t = s / R, g = -Math.PI / 2 - t;
      return [cx - a + R * Math.cos(g), cy + R * Math.sin(g), 180 - (t * 180) / Math.PI];
    }
    const st = r => `<rect x="${cx - a - r}" y="${cy - r}" width="${2 * a + 2 * r}" height="${2 * r}" rx="${r}"`;
    const svg = mount(el, 320, 170, `
      ${st(66)} class="sc-track"/>${st(57)} class="lane-line"/>${st(48)} class="lane-line"/>${st(38)} class="infield"/>
      <path d="M${cx + 30} ${cy + 38}V${cy + 66}" class="start-line"/>
      <text x="${cx}" y="${cy + 4}" text-anchor="middle" class="count run-c-text bump"><tspan class="n">0</tspan><tspan class="u">바퀴</tspan></text>
      <text x="${cx}" y="${cy + 20}" text-anchor="middle" class="cap">400m 트랙 · ${num(d.totalKm, 1)}km</text>
      <circle r="3.6" class="ghost g3"/><circle r="3.8" class="ghost g2"/><circle r="4" class="ghost g1"/>
      <g class="runner" style="--stride:${Math.round(lapMs / 9)}ms;--puff:${Math.round(lapMs / 4.5)}ms">${[0, 1, 2].map(i => particle(`<circle cx="-6" cy="${i % 2 ? 3 : -3}" r="1.6"/>`, -10, i % 2 ? 3 : -3, -(i * lapMs) / 13500, 'dust')).join('')}${runnerTop()}</g>`);
    const runner = svg.querySelector('.runner'), nEl = svg.querySelector('.n');
    const lapBump = svg.querySelector('.bump');
    let lastLap = null;
    const ghosts = [...svg.querySelectorAll('.ghost')].reverse();
    const gap = 6 + (2400 / lapMs) * 4; // 빠를수록 잔상 간격이 넓다
    return {
      duration: 3000, loop: true, staticMs: lapMs * 0.12,
      frame(p, ms) {
        const e = easeOut(p);
        const lap = p >= 1 ? laps : Math.floor(e * laps);
        nEl.textContent = p >= 1 ? num(laps, 1) : lap;
        if (lap !== lastLap) { if (lastLap !== null && lap > lastLap) burst(lapBump); lastLap = lap; }
        const s = a + 30 + (ms / lapMs) * L;
        const [x, y, h] = at(s);
        runner.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${h.toFixed(1)}) scale(1.25)`);
        ghosts.forEach((g, i) => { const [gx, gy] = at(s - (i + 1) * gap); g.setAttribute('transform', `translate(${gx.toFixed(1)} ${gy.toFixed(1)})`); });
      }
    };
  }

  /* ---------- 4. 기타(근력): 덤벨과 쌓이는 원판 ---------- */
  function renderStrengthScene(el, d) {
    const sets = d.sets;
    const plateH = Math.min(8, 72 / sets);
    const plates = Array.from({ length: sets }, (_, i) => `<rect x="226" y="${(150 - (i + 1) * plateH).toFixed(1)}" width="44" height="${(plateH - 1).toFixed(1)}" rx="${((plateH - 1) / 2).toFixed(1)}" class="plate${i % 2 ? ' alt' : ''}"/>`).join('');
    const arm = x => `<g transform="translate(${x} 88)"><g class="arm-s"><rect x="-3.5" y="-34" width="7" height="36" rx="3.5" class="skin"/></g></g>`;
    const db = `<g class="db"><rect x="-9" y="-1.5" width="18" height="3" rx="1.5" class="db-bar"/><rect x="-12" y="-6" width="5" height="12" rx="2" class="db-plate"/><rect x="7" y="-6" width="5" height="12" rx="2" class="db-plate"/><circle r="4" class="skin"/></g>`;
    const svg = mount(el, 320, 170, `
      <rect x="70" y="148" width="120" height="6" rx="3" class="mat"/><path d="M10 154H310" class="floor"/>
      <rect x="119" y="118" width="8" height="30" rx="4" class="skin"/><rect x="133" y="118" width="8" height="30" rx="4" class="skin"/>
      <ellipse cx="122" cy="149" rx="7" ry="3" class="shoe"/><ellipse cx="138" cy="149" rx="7" ry="3" class="shoe"/>
      ${arm(111)}${arm(149)}
      <rect x="115" y="82" width="30" height="38" rx="12" class="other-fill"/><rect x="117" y="110" width="26" height="14" rx="5" class="shorts"/>
      <circle cx="130" cy="64" r="13" class="skin"/><path d="M117 62A13 13 0 0 1 143 62Q130 56 117 62Z" class="hair"/>
      <g class="face-work"><circle cx="125" cy="66" r="1.6" class="eye"/><circle cx="135" cy="66" r="1.6" class="eye"/><path d="M126 71.5Q130 74 134 71.5" class="mouth"/></g>
      <g class="face-done"><path d="M122.5 67Q125 64 127.5 67M132.5 67Q135 64 137.5 67" class="mouth"/><path d="M125 71Q130 77 135 71Z" class="mouth-fill"/></g>
      <g class="db-l">${db}</g><g class="db-r">${db}</g>
      ${plates}
      <text x="248" y="40" text-anchor="middle" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u">/${sets}</tspan></text>
      <text x="248" y="56" text-anchor="middle" class="cap">세트 · 원판 1장 = 1세트</text>`);
    const arms = svg.querySelectorAll('.arm-s'), dbl = svg.querySelector('.db-l'), dbr = svg.querySelector('.db-r');
    const plateEls = [...svg.querySelectorAll('.plate')], nEl = svg.querySelector('.n');
    const REPS_END = 0.82;
    return {
      duration: 5000, loop: false,
      frame(p) {
        let s, shown;
        if (p < REPS_END) {
          const q = (p / REPS_END) * sets, i = Math.floor(q), f = q - i;
          s = 0.35 + 0.65 * Math.sin(Math.PI * f);
          shown = i + (f >= 0.5 ? 1 : 0);
        } else { s = 0.35 + 0.65 * easeOut((p - REPS_END) / (1 - REPS_END)); shown = sets; }
        arms.forEach(a => a.setAttribute('transform', `scale(1 ${s.toFixed(3)})`));
        dbl.setAttribute('transform', `translate(111 ${(88 - 34 * s).toFixed(1)})`);
        dbr.setAttribute('transform', `translate(149 ${(88 - 34 * s).toFixed(1)})`);
        plateEls.forEach((el2, i) => el2.classList.toggle('on', i < shown));
        nEl.textContent = Math.min(shown, sets);
        svg.classList.toggle('done', p >= 1);
      }
    };
  }

  /* ---------- 4-1. 기타: 하위 유형별 변형 ---------- */
  // d: { subType, sessions:[workout] } — 지상훈련(수영 드라이랜드)·필라테스(리포머)·계단·근력(서킷은 그 밖의 기타)
  function renderOtherScene(el, d) {
    if (d.subType === '지상훈련') return renderDrylandScene(el, d);
    if (d.subType === '필라테스') return renderReformerScene(el, d);
    if (d.subType === '계단') return renderStairScene(el, d);
    return renderStrengthScene(el, { sets: d.sessions.reduce((t, w) => t + (w.sets || 0), 0) || 1 });
  }

  // 지상훈련: 스테이션 4곳을 오가며 세트 점이 채워짐(세션별 줄)
  function renderCircuitScene(el, d) {
    const STATION_MS = 1000, floorY = 142, xs = [34, 88, 142, 196];
    const total = d.sessions.reduce((t, w) => t + (w.sets || 0), 0);
    const bySets = total > 0, mins = d.sessions.reduce((t, w) => t + (w.deviceMin || 0), 0);
    const icons = [
      '<rect x="-13" y="-16" width="26" height="16" rx="3" class="st-box"/>',
      '<rect x="-17" y="-3" width="34" height="3" rx="1.5" class="st-mat"/>',
      '<path d="M-12 0l4-12 4 12zM4 0l4-12 4 12z" class="st-cone"/>',
      '<circle cy="-6" r="6" class="st-kb"/><path d="M-4 -11a4 4 0 0 1 8 0" class="st-kb-h"/>'
    ].map((ic, i) => `<g transform="translate(${xs[i]} ${floorY})">${ic}</g>`).join('');
    let dots = '', y = 22;
    d.sessions.forEach(w => {
      if (!bySets) { dots += `<text x="252" y="${y}" class="cap">${w.day || dayOfDate(w.date)} · ${w.deviceMin ? `${num(w.deviceMin)}분` : '시간 미확인'}</text>`; y += 16; return; }
      dots += `<text x="252" y="${y}" class="cap">${w.day || dayOfDate(w.date)} · ${w.sets || 0}세트</text>`;
      for (let k = 0; k < (w.sets || 0); k++) dots += `<circle cx="${256 + (k % 6) * 9}" cy="${y + 8 + Math.floor(k / 6) * 9}" r="3.2" class="set-dot"/>`;
      y += 12 + Math.ceil((w.sets || 0) / 6) * 9 + 6;
    });
    const svg = mount(el, 320, 170, `
      <path d="M8 ${floorY}H244" class="floor"/>${icons}
      ${xs.map((x, i) => `<text x="${x}" y="${floorY + 18}" text-anchor="middle" class="cap">${i + 1}</text>`).join('')}
      ${dots}
      <text x="252" y="${Math.min(y + 16, 156)}" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u">${bySets ? `/${total} 세트` : mins ? ' 분' : ` / ${d.sessions.length}회`}</tspan></text>
      <g class="jumper"><g class="jump-body">${runnerSide('other-c', 'none')}${[[7, 6, 0], [-6, 7, -0.3], [9, 2, -0.6]].map(([dx, dy, dl]) => particle(`<circle cx="3" cy="-39" r="1.1"/>`, dx, dy, dl, 'sweat')).join('')}</g></g>`);
    const jumper = svg.querySelector('.jumper'), body = svg.querySelector('.jump-body');
    const dotEls = [...svg.querySelectorAll('.set-dot')], nEl = svg.querySelector('.n');
    let lastShown = -1;
    return {
      duration: 3600, loop: true, staticMs: STATION_MS * 0.3,
      frame(p, ms) {
        if (!bySets) { nEl.textContent = mins ? Math.round((p >= 1 ? 1 : easeOut(p)) * mins) : d.sessions.length; }
        const shown = !bySets ? 0 : p >= 1 ? total : Math.floor(easeOut(p) * total);
        if (bySets && shown !== lastShown) { dotEls.forEach((el2, i) => el2.classList.toggle('on', i < shown)); nEl.textContent = shown; lastShown = shown; }
        // 스테이션에서 운동(0~0.6) → 다음 스테이션으로 점프(0.6~1), 마지막에서 처음으로 돌아감
        const ph = ms / STATION_MS, k = Math.floor(ph) % 4, f = ph - Math.floor(ph);
        const from = xs[k], to = xs[(k + 1) % 4], back = to < from;
        let x = from, yOff = 0, sq = 1;
        if (f < 0.6) sq = 1 - 0.12 * Math.pow(Math.sin((f / 0.6) * Math.PI * 2), 2);
        else { const t = (f - 0.6) / 0.4; x = lerp(from, to, easeInOut(t)); yOff = -Math.sin(Math.PI * t) * (back ? 26 : 16); }
        const stand = k === 0 || k === 3 ? 16 : 0; // 박스·케틀벨 스테이션은 위/옆에서 서서
        jumper.setAttribute('transform', `translate(${x.toFixed(1)} ${(floorY - (f < 0.6 && k === 0 ? stand : 0) + yOff).toFixed(1)}) scale(${back && f >= 0.6 ? -1.5 : 1.5} 1.5)`);
        body.setAttribute('transform', `scale(1 ${sq.toFixed(3)})`);
      }
    };
  }

  /* ---------- 관절 인형(수영 지상훈련·기구 필라테스 공용) ----------
   * 관절 좌표(j)만 바꿔 여러 동작을 그린다. 팔·다리는 두 마디(IK)로 풀어 자연스럽게 굽힌다. */
  const lerpPt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const P = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  const add = (p, v, k = 1) => [p[0] + v[0] * k, p[1] + v[1] * k];
  const unit = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1; return [dx / L, dy / L]; };
  const PICK_UP = (a, b) => (a[1] < b[1] ? a : b), PICK_LEFT = (a, b) => (a[0] < b[0] ? a : b), PICK_RIGHT = (a, b) => (a[0] > b[0] ? a : b);
  // 뿌리 r에서 끝 t까지 두 마디(L1, L2): 닿지 않으면 끝을 당겨 쭉 편다. pick이 무릎·팔꿈치 방향을 고른다
  function joint2(r, t, L1, L2, pick) {
    let dx = t[0] - r[0], dy = t[1] - r[1], D = Math.hypot(dx, dy) || 0.01;
    const maxD = L1 + L2 - 0.05;
    if (D > maxD) { t = [r[0] + (dx / D) * maxD, r[1] + (dy / D) * maxD]; dx = t[0] - r[0]; dy = t[1] - r[1]; D = maxD; }
    const a = Math.atan2(dy, dx), b = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
    return [pick([r[0] + L1 * Math.cos(a - b), r[1] + L1 * Math.sin(a - b)], [r[0] + L1 * Math.cos(a + b), r[1] + L1 * Math.sin(a + b)]), t];
  }
  const mixPose = (a, b, t) => { const o = {}; for (const k in a) o[k] = lerpPt(a[k], b[k], t); return o; };
  function puppetMarkup(gear, shirt = 'other-c') {
    const top = gear === 'cap' ? '<path d="M-6.3 0.8A6.3 6.3 0 0 1 6.3 0.8Z" class="gear-swim"/>' : '<path d="M-6 -0.4A6 6 0 0 1 6 -0.4Z" class="hair"/><circle cx="0" cy="-6.6" r="2.6" class="hair"/>';
    return `<g class="pup"><path class="leg far pl-b"/><path class="arm far pa-b"/><path class="torso ${shirt} pt"/>
      <path class="leg pl-a"/><path class="arm pa-a"/><g class="ph"><circle r="6" class="skin"/>${top}<circle class="eye pe" r="0.95"/></g></g>`;
  }
  // j: { hd, sh, hp, eA, hA, eB, hB, kA, fA, kB, fB } · face: 머리 기준 눈 쪽(-1 왼쪽, +1 오른쪽)
  function puppet(svg) {
    const q = s => svg.querySelector(s);
    const la = q('.pl-a'), lb = q('.pl-b'), aa = q('.pa-a'), ab = q('.pa-b'), tr = q('.pt'), hd = q('.ph'), eye = q('.pe');
    return (j, face = -1) => {
      la.setAttribute('d', `M${P(j.hp)}L${P(j.kA)}L${P(j.fA)}`);
      lb.setAttribute('d', `M${P(j.hp)}L${P(j.kB)}L${P(j.fB)}`);
      aa.setAttribute('d', `M${P(j.sh)}L${P(j.eA)}L${P(j.hA)}`);
      ab.setAttribute('d', `M${P(j.sh)}L${P(j.eB)}L${P(j.hB)}`);
      tr.setAttribute('d', `M${P(j.hp)}L${P(j.sh)}`);
      const ang = (Math.atan2(j.hd[1] - j.sh[1], j.hd[0] - j.sh[0]) * 180) / Math.PI + 90;
      hd.setAttribute('transform', `translate(${P(j.hd)}) rotate(${ang.toFixed(1)})`);
      eye.setAttribute('cx', (face * 2.7).toFixed(1)); eye.setAttribute('cy', '0.9');
    };
  }
  // 동작 순환기: 동작마다 SEG ms, 앞뒤 BL ms는 선 자세(STAND)와 섞어 이어 붙인다
  // STAND가 없으면 앞 동작의 끝 자세에서 이어 받는다(chain)
  function moveCycle(moves, SEG, BL, STAND) {
    return ms => {
      const k = Math.floor(ms / SEG) % moves.length, t = ms % SEG;
      if (!STAND) {
        const prev = ms >= SEG && t < BL ? moves[(k + moves.length - 1) % moves.length](SEG) : null;
        let j = moves[k](t), w = 1;
        if (prev) { w = easeInOut(t / BL); j = mixPose(prev, j, w); }
        return { k, t, j, w };
      }
      let j = moves[k](t), w = 1;
      if (t < BL) { w = easeInOut(t / BL); j = mixPose(STAND, j, w); }
      else if (t > SEG - BL) { w = easeInOut((SEG - t) / BL); j = mixPose(STAND, j, w); }
      return { k, t, j, w };
    };
  }
  const daysOf = sessions => sessions.map(w => w.day || (w.date ? dayOfDate(w.date) : '')).filter(Boolean);

  /* ---------- 수영 지상훈련(드라이랜드): 튜빙 풀 → 스트림라인 점프 → 엎드려 발차기 ----------
   * 배경은 수영장 벽 타일과 배영 깃발(장식). 숫자는 그 주 적힌 시간 합계, 없으면 횟수. */
  function renderDrylandScene(el, d) {
    const W = 360, H = 170, FL = 146, SEG = 3200, BL = 420;
    const MOVES = ['튜빙 풀 · 하이 엘보', '스트림라인 점프', '엎드려 발차기'];
    const sessions = d.sessions || [];
    const mins = sessions.reduce((t, w) => t + (w.deviceMin || 0), 0);
    const total = mins || sessions.length || 0, unitTxt = mins ? '분' : '회';
    const days = daysOf(sessions), id = uid('dry'), ANCHOR = [74, 100];
    const flags = Array.from({ length: 14 }, (_, i) => `<path d="M${8 + i * 26} 21l6.5 9l6.5 -9Z" class="dl-flag${i % 2 ? ' b' : ''}"/>`).join('');
    const svg = mount(el, W, H, `
      <defs><pattern id="${id}" width="18" height="18" patternUnits="userSpaceOnUse"><path d="M18 0H0V18" class="dl-grout"/></pattern></defs>
      <rect width="${W}" height="${FL}" class="dl-wall"/><rect width="${W}" height="${FL}" fill="url(#${id})"/>
      <path d="M0 21H${W}" class="dl-rope"/>${flags}
      <rect y="${FL}" width="${W}" height="${H - FL}" class="dl-floor"/><path d="M0 ${FL}H${W}" class="floor"/>
      <rect x="296" y="${FL + 2}" width="${W - 296}" height="${H - FL}" class="dl-water"/>
      <g class="dl-wave-g"><path d="M290 ${FL + 9}q6 -3 12 0t12 0t12 0t12 0t12 0t12 0" class="dl-wave"/></g>
      <rect x="66" y="58" width="10" height="${FL - 58}" rx="3" class="dl-post"/><circle cx="${ANCHOR[0]}" cy="${ANCHOR[1]}" r="3.2" class="dl-ring"/>
      <rect x="112" y="${FL - 5}" width="160" height="5" rx="2.5" class="st-mat"/>
      <g class="dl-cords"><path class="dl-cord far cb"/><path class="dl-cord ca"/></g>
      ${puppetMarkup('cap')}
      <g class="dl-air">${[0, 1, 2].map(i => `<path d="M${172 + i * 6} 0v7" class="dl-lift"/>`).join('')}</g>
      <g class="dl-drops">${[0, 1, 2, 3].map(i => `<circle r="${1.6 - i * 0.2}" class="dl-drop"/>`).join('')}</g>
      <rect x="10" y="38" width="122" height="32" rx="9" class="dl-tag"/>
      <text x="18" y="52" class="cap strong dl-move">${MOVES[0]}</text>
      <g transform="translate(18 59)">${MOVES.map((_, i) => `<rect x="${i * 14}" y="0" width="10" height="4" rx="2" class="dl-step"/>`).join('')}</g>
      <text x="${W - 14}" y="54" text-anchor="end" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u"> ${unitTxt}</tspan></text>
      <text x="${W - 14}" y="68" text-anchor="end" class="cap">${days.length ? `${days.join(' · ')} · 지상훈련` : '수영 지상훈련'}</text>`);
    const draw = puppet(svg), nEl = svg.querySelector('.n'), moveEl = svg.querySelector('.dl-move');
    const steps = [...svg.querySelectorAll('.dl-step')], cords = svg.querySelector('.dl-cords');
    const ca = svg.querySelector('.ca'), cb = svg.querySelector('.cb'), air = svg.querySelector('.dl-air');
    const drops = [...svg.querySelectorAll('.dl-drop')], dropsG = svg.querySelector('.dl-drops'), wave = svg.querySelector('.dl-wave-g');
    const legs = (hp, fA, fB, pick) => { const [kA, a] = joint2(hp, fA, 20, 20, pick), [kB, b] = joint2(hp, fB, 20, 20, pick); return { kA, fA: a, kB, fB: b }; };
    const STAND = { hd: [179, 70], sh: [180, 82], hp: [181, 107], eA: [177, 95], hA: [176, 107], eB: [185, 95], hB: [187, 107], kA: [179, 127], fA: [178, FL], kB: [184, 127], fB: [186, FL] };
    const bez = (a, c, b, s) => [lerp(lerp(a[0], c[0], s), lerp(c[0], b[0], s), s), lerp(lerp(a[1], c[1], s), lerp(c[1], b[1], s), s)];
    // ① 튜빙 풀: 상체를 숙이고 기둥에 맨 줄을 번갈아 끌어 당김(캐치 → 밀기)
    const tubing = t => {
      const hp = [204, 108], sh = [176, 96], hd = add(sh, unit(hp, sh), 11.5);
      const s = 0.5 - 0.5 * Math.cos((t / 1350) * Math.PI * 2);
      const C0 = [148, 101], C1 = [166, 121], C2 = [197, 114];
      const [eA, hA] = joint2(sh, bez(C0, C1, C2, s), 13.5, 13.5, PICK_UP), [eB, hB] = joint2(sh, bez(C0, C1, C2, 1 - s), 13.5, 13.5, PICK_UP);
      return { hd, sh, hp, eA, hA, eB, hB, ...legs(hp, [195, FL], [210, FL], PICK_LEFT) };
    };
    // ② 스트림라인 점프: 팔을 머리 위로 모아 쭉 편 채 쪼그렸다 뛰어오름
    let airNow = 0;
    const jump = t => {
      const u = (t % 1500) / 1500;
      let q = 0, a = 0;
      if (u < 0.4) q = easeInOut(u / 0.4);
      else if (u < 0.5) q = 1 - easeOut((u - 0.4) / 0.1);
      else if (u < 0.85) a = 26 * Math.sin((Math.PI * (u - 0.5)) / 0.35);
      else q = 0.35 * Math.sin((Math.PI * (u - 0.85)) / 0.15);
      airNow = a;
      const lean = 0.5 * q, dir = [-Math.sin(lean), -Math.cos(lean)];
      const hp = [182 + 7 * q, 107 + 17 * q - a], sh = add(hp, dir, 25);
      return { hd: add(add(sh, dir, 9), [-2.5 * Math.cos(lean), 0]), sh, hp, eA: add(add(sh, dir, 13), [-1.5, 0]), hA: add(sh, dir, 26), eB: add(add(sh, dir, 13), [1.5, 0]), hB: add(add(sh, dir, 26), [1, 0]),
        ...legs(hp, [178, FL - Math.max(0, a - 1)], [186, FL - Math.max(0, a - 1)], PICK_LEFT) };
    };
    // ③ 엎드려 발차기: 매트에 엎드려 팔은 스트림라인, 다리는 작게 빠르게 위아래
    let kickNow = 0;
    const flutter = t => {
      const k = Math.sin((t / 430) * Math.PI * 2); kickNow = k;
      const sh = [148, 132], hp = [196, 135];
      return { hd: [137, 128.5], sh, hp, eA: [134, 131], hA: [120, 130], eB: [135, 133], hB: [121, 132.5],
        kA: [217, 136 - 2.5 * k], fA: [238, 134 - 7 * k], kB: [217, 136 + 2.5 * k], fB: [238, 134 + 7 * k] };
    };
    const cycle = moveCycle([tubing, jump, flutter], SEG, BL, STAND);
    let lastK = -1;
    return {
      duration: 1800, loop: true, staticMs: 680,
      frame(p, ms) {
        nEl.textContent = Math.round((p >= 1 ? 1 : easeOut(p)) * total);
        airNow = 0; kickNow = 0;
        const { k, t, j, w } = cycle(ms);
        draw(j, -1);
        if (k !== lastK) { moveEl.textContent = MOVES[k]; steps.forEach((s, i) => s.classList.toggle('on', i <= k)); lastK = k; }
        // 줄은 튜빙 동작에서만: 손이 멀어질수록 가늘어짐
        cords.style.opacity = k === 0 ? w.toFixed(2) : '0';
        if (k === 0) [[ca, j.hA], [cb, j.hB]].forEach(([c, h]) => {
          const L = Math.hypot(h[0] - ANCHOR[0], h[1] - ANCHOR[1]);
          c.setAttribute('d', `M${P(ANCHOR)}L${P(h)}`);
          c.style.strokeWidth = clamp(3.4 - (L - 72) / 30, 1.2, 3.4).toFixed(2);
        });
        air.style.opacity = k === 1 ? clamp(airNow / 14, 0, 1).toFixed(2) : '0';
        air.setAttribute('transform', `translate(0 ${(FL + 4 - airNow * 0.55).toFixed(1)})`);
        // 발차기 물방울: 발끝에서 튀어 오름
        dropsG.style.opacity = k === 2 ? w.toFixed(2) : '0';
        if (k === 2) drops.forEach((dr, i) => {
          const f = ((t / 520 + i / drops.length) % 1);
          dr.setAttribute('cx', (243 + i * 3 + f * 8).toFixed(1));
          dr.setAttribute('cy', (128 - Math.sin(f * Math.PI) * 14).toFixed(1));
          dr.style.opacity = (1 - f).toFixed(2);
        });
        wave.setAttribute('transform', `translate(${(-(ms / 90) % 12).toFixed(1)} 0)`);
      }
    };
  }

  /* ---------- 기구 필라테스(리포머): 풋워크 → 브릿지 → 스트랩 암 풀 ----------
   * 캐리지가 스프링을 늘리며 밀려났다 돌아오고, 위쪽 원은 호흡(장식). 숫자는 적힌 시간 합계, 없으면 횟수. */
  function renderReformerScene(el, d) {
    const W = 360, H = 170, carY = 106, footX = 306, footY = 96, SEG = 4800, BL = 600, SPX = 112;
    const MOVES = ['풋워크', '브릿지', '스트랩 암 풀'];
    const sessions = d.sessions || [];
    const mins = sessions.reduce((t, w) => t + (w.deviceMin || 0), 0);
    const total = mins || sessions.length || 0, unitTxt = mins ? '분' : '회';
    const days = daysOf(sessions), hr = sessions.find(w => w.avgHr)?.avgHr;
    const PUL = [44, 66];
    const svg = mount(el, W, H, `
      <rect width="${W}" height="${H}" class="rf-room"/>
      <path d="M0 156H${W}" class="floor"/>
      <path d="M40 130V155M316 130V155M178 130V155" class="ref-leg"/>
      <rect x="30" y="120" width="296" height="10" rx="5" class="ref-rail"/>
      <path d="M${PUL[0]} 120V${PUL[1]}" class="ref-post"/><circle cx="${PUL[0]}" cy="${PUL[1]}" r="4.2" class="ref-pulley"/>
      <path d="M${footX} 120V${footY - 2}" class="ref-post"/><rect x="${footX - 5}" y="${footY - 8}" width="10" height="8" rx="4" class="ref-knob"/>
      <rect x="${SPX - 8}" y="110" width="8" height="12" rx="2" class="ref-knob"/><g transform="translate(${SPX} ${carY + 8})"><g class="ref-spring"><path d="M0 0l.08 -4l.12 8l.12 -8l.12 8l.12 -8l.12 8l.12 -8l.12 8l.08 -4" class="spring" vector-effect="non-scaling-stroke"/></g></g>
      <g class="carriage"><rect x="0" y="${carY}" width="104" height="13" rx="4" class="ref-car"/><rect x="8" y="${carY - 5}" width="20" height="6" rx="3" class="ref-pad"/>
        <rect x="29" y="${carY - 10}" width="5" height="10" rx="2" class="ref-block"/></g>
      <g class="rf-straps"><path class="rf-strap far sb"/><path class="rf-strap sa"/></g>
      ${puppetMarkup('hair')}
      <g transform="translate(186 40)"><circle r="17" class="fx breath-ring"/><circle r="17" class="fx breath-ring r2"/><g class="breath"><circle r="17" class="breath-c"/></g></g>
      <text x="186" y="44" text-anchor="middle" class="cap strong">호흡</text>
      <rect x="10" y="12" width="96" height="32" rx="9" class="dl-tag"/>
      <text x="18" y="26" class="cap strong rf-move">${MOVES[0]}</text>
      <g transform="translate(18 33)">${MOVES.map((_, i) => `<rect x="${i * 14}" y="0" width="10" height="4" rx="2" class="dl-step"/>`).join('')}</g>
      <text x="${W - 14}" y="28" text-anchor="end" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u"> ${unitTxt}</tspan></text>
      <text x="${W - 14}" y="42" text-anchor="end" class="cap">${days.length ? `${days.join(' · ')} · ` : ''}리포머${hr ? ` · 평균 심박 ${hr}` : ''}</text>`);
    const draw = puppet(svg), car = svg.querySelector('.carriage'), spring = svg.querySelector('.ref-spring');
    const nEl = svg.querySelector('.n'), moveEl = svg.querySelector('.rf-move'), steps = [...svg.querySelectorAll('.dl-step')];
    const straps = svg.querySelector('.rf-straps'), sa = svg.querySelector('.sa'), sb = svg.querySelector('.sb');
    const base = 197, wave = t => 0.5 - 0.5 * Math.cos((t / 2400) * Math.PI * 2); // 0 → 1 → 0 (한 번 숨 쉬는 동안)
    let carX = base;
    // 눕힌 몸: 캐리지 위 어깨(어깨 받침 옆)·엉덩이, 머리는 헤드레스트 위
    const body = (cx, lift = 0) => { const sh = [cx + 33, carY - 6], hp = [cx + 68, carY - 6 - lift]; return { sh, hp, hd: [cx + 20, carY - 9] }; };
    const legsTo = (hp, foot, foot2) => { const [kA, fA] = joint2(hp, foot, 28, 28, PICK_UP), [kB, fB] = joint2(hp, foot2 || [foot[0] + 2, foot[1] + 1], 28, 28, PICK_UP); return { kA, fA, kB, fB }; };
    const armsAlong = sh => ({ eA: [sh[0] + 12, sh[1] + 2], hA: [sh[0] + 24, sh[1] + 3], eB: [sh[0] + 12, sh[1] + 1], hB: [sh[0] + 24, sh[1] + 2] });
    // ① 풋워크: 발바닥을 풋바에 대고 무릎을 폈다 굽힘 → 캐리지가 머리 쪽으로 밀림
    const footwork = t => { carX = base - 16 * wave(t); const b = body(carX); return { ...b, ...armsAlong(b.sh), ...legsTo(b.hp, [footX - 3, footY]) }; };
    // ② 브릿지: 캐리지는 거의 그대로, 엉덩이를 들어 어깨~무릎을 한 줄로
    const bridge = t => { carX = base - 4 * wave(t); const b = body(carX, 22 * easeInOut(wave(t))); return { ...b, ...armsAlong(b.sh), ...legsTo(b.hp, [footX - 3, footY]) }; };
    // ③ 스트랩 암 풀: 다리는 테이블톱, 위로 든 팔을 엉덩이 옆까지 끌어내리면 캐리지가 도르래 쪽으로
    const strap = t => {
      const e = wave(t); carX = base - 14 * e; const b = body(carX);
      const ang = lerp(-1.45, -0.05, easeInOut(e)); // 위(-90°) → 몸 옆(0°)
      const hand = [b.sh[0] + 26 * Math.cos(ang), b.sh[1] + 26 * Math.sin(ang)];
      const [eA, hA] = joint2(b.sh, hand, 13, 13, PICK_RIGHT);
      const kA = [b.hp[0] + 4, b.hp[1] - 27];
      return { ...b, eA, hA, eB: add(eA, [0.5, -1]), hB: add(hA, [1, -1]), kA, fA: [kA[0] + 27, kA[1] + 1], kB: add(kA, [2, 1]), fB: [kA[0] + 29, kA[1] + 2] };
    };
    const cycle = moveCycle([footwork, bridge, strap], SEG, BL, null);
    let lastK = -1;
    return {
      duration: 1800, loop: true, staticMs: 1200,
      frame(p, ms) {
        nEl.textContent = Math.round((p >= 1 ? 1 : easeOut(p)) * total);
        const { k, j } = cycle(ms);
        draw(j, 1);
        car.setAttribute('transform', `translate(${(carX).toFixed(1)} 0)`);
        spring.setAttribute('transform', `scale(${Math.max(4, carX - SPX).toFixed(1)} 1)`);
        if (k !== lastK) { moveEl.textContent = MOVES[k]; steps.forEach((s, i) => s.classList.toggle('on', i <= k)); lastK = k; }
        straps.style.opacity = k === 2 ? '1' : '0';
        if (k === 2) { sa.setAttribute('d', `M${P(PUL)}L${P(j.hA)}`); sb.setAttribute('d', `M${P(PUL)}L${P(j.hB)}`); }
      }
    };
  }

  // 천국의계단: 계단이 아래로 흘러내리고 캐릭터는 제자리에서 오름
  function renderStairScene(el, d) {
    const w = d.sessions[0], id = uid('stair'), dx = 18, dy = 11;
    let steps = '';
    for (let i = -1; i < 10; i++) {
      const x = 92 + i * dx, y = 141 - i * dy;
      steps += `<rect x="${x}" y="${y}" width="${dx + 6}" height="${dy + 2}" rx="2" class="step"/><rect x="${x}" y="${y}" width="${dx + 6}" height="3" rx="1.5" class="step-top"/>`;
    }
    const svg = mount(el, 320, 170, `
      <defs><clipPath id="${id}"><path d="M96 152V141L222 64H232V152Z"/></clipPath></defs>
      <path d="M8 156H312" class="floor"/>
      <path d="M90 153H240" class="stair-base"/><path d="M240 153V40" class="tm-post"/><path d="M240 62L196 70" class="tm-rail"/>
      <rect x="226" y="18" width="62" height="30" rx="7" class="tm-console"/>
      <text x="257" y="38" text-anchor="middle" class="tm-num"><tspan class="m">0</tspan><tspan class="tm-u"> 분</tspan></text>
      <g clip-path="url(#${id})"><g class="steps">${steps}</g>
        <rect x="140" y="107" width="24" height="3.5" rx="1.75" class="fx step-lit"/><rect x="158" y="96" width="24" height="3.5" rx="1.75" class="fx step-lit l2"/></g>
      <g transform="translate(150 108) scale(1.7)"><g class="bob" style="--side:520ms">${runnerSide('other-c', 'none')}</g></g>
      <text x="16" y="28" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u"> 분</tspan></text>
      <text x="16" y="44" class="cap">천국의계단 · 평균 심박 ${w.avgHr || '–'}</text>`);
    const nEl = svg.querySelector('.n'), mEl = svg.querySelector('.m');
    return {
      duration: 2600, loop: false,
      frame(p) { const v = Math.round((p >= 1 ? 1 : easeOut(p)) * (w.deviceMin || 0)); nEl.textContent = v; mEl.textContent = v; }
    };
  }

  /* ---------- 5. 휴식일: 해먹과 Zzz ---------- */
  function renderRestScene(el) {
    mount(el, 320, 170, `
      <circle cx="292" cy="30" r="12" class="moon"/><circle cx="298" cy="25" r="11" class="moon-cut"/>
      <circle cx="240" cy="20" r="1.6" class="star"/><circle cx="210" cy="36" r="1.2" class="star s2"/>
      <circle cx="120" cy="18" r="1.1" class="star s3"/><circle cx="168" cy="28" r="1.3" class="star s2"/><circle cx="20" cy="40" r="1" class="star s3"/>
      <g transform="translate(184 14)"><path d="M0 -5l1.2 3.8 3.8 1.2 -3.8 1.2 -1.2 3.8 -1.2 -3.8 -3.8 -1.2 3.8 -1.2z" class="twinkle"/></g>
      <rect x="52" y="60" width="8" height="96" rx="3" class="trunk"/><rect x="260" y="60" width="8" height="96" rx="3" class="trunk"/>
      <circle cx="56" cy="50" r="26" class="leaf"/><circle cx="264" cy="46" r="28" class="leaf"/>
      <path d="M8 156H312" class="floor"/>
      <g transform="translate(160 80)"><g class="sway"><g transform="translate(-160 -80)">
        <path d="M60 80L92 96M260 80L228 96" class="rope-h"/>
        <path d="M92 96Q160 150 228 96Q160 130 92 96Z" class="hammock"/>
        <path d="M120 103Q165 128 214 99Q168 108 120 95Z" class="blanket"/>
        <circle cx="112" cy="95" r="10" class="skin"/><path d="M102 93A10 10 0 0 1 120 89Q110 86 102 93Z" class="hair"/>
        <path d="M108 97q2 2 4 0M114.5 95.5q2 2 4 0" class="mouth"/>
      </g></g></g>
      <g transform="translate(100 130)"><g class="fx firefly" style="--dx:14px;--dy:-10px;--t:4.2s;--d:0s"><circle r="4" class="glow"/><circle r="1.4" class="core"/></g></g><g transform="translate(200 120)"><g class="fx firefly" style="--dx:-12px;--dy:-14px;--t:5.1s;--d:-1.3s"><circle r="4" class="glow"/><circle r="1.4" class="core"/></g></g><g transform="translate(238 132)"><g class="fx firefly" style="--dx:10px;--dy:-8px;--t:4.6s;--d:-2.4s"><circle r="4" class="glow"/><circle r="1.4" class="core"/></g></g><g transform="translate(70 112)"><g class="fx firefly" style="--dx:-8px;--dy:-12px;--t:5.6s;--d:-0.7s"><circle r="4" class="glow"/><circle r="1.4" class="core"/></g></g><g transform="translate(180 140)"><g class="fx firefly" style="--dx:16px;--dy:-6px;--t:4.9s;--d:-3.1s"><circle r="4" class="glow"/><circle r="1.4" class="core"/></g></g><text x="126" y="80" class="zzz z1">z</text><text x="138" y="66" class="zzz z2">z</text><text x="152" y="50" class="zzz z3">Z</text>`);
    return { duration: 600, loop: false, frame() {} };
  }

  /* ---------- 6. 철인3종 통합: 바다 → 도로 → 길 ---------- */
  function renderTriathlonScene(el, d) {
    const W = Math.max(320, Math.round(el.clientWidth || 320)), H = 172, pad = 12, top = 104, bot = 140;
    const { swim, bike, run } = d.minutes, total = swim + bike + run || 1;
    const x0 = pad, x1 = x0 + ((W - 2 * pad) * swim) / total, x2 = x1 + ((W - 2 * pad) * bike) / total, x3 = W - pad;
    // 장식 모드: 진행률·세션 수·구간 시간을 그리지 않고 캐릭터만 코스를 천천히 반복한다
    const deco = !!d.decorative;
    const prog = deco ? 1 : d.planned ? d.done / d.planned : 0;
    const id = uid('tri');
    let waves = '';
    for (let x = x0 - 24; x < x1 + 24; x += 12) waves += `M${x.toFixed(1)} ${top} q3 -4 6 0 t6 0`;
    let dots = '';
    for (let x = x2 + 8, k = 0; x < x3 - 4; x += 11, k++) dots += `<circle cx="${x.toFixed(1)}" cy="${top + 10 + ((k * 7) % 24)}" r="1.4" class="dirt"/>`;
    // 구간 전환(T1·T2) 컨페티: 종목 색 조각 10개가 방사형으로 흩어짐
    const confetti = Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI * (0.1 + 0.8 * (i / 9)), r = 16 + (i % 3) * 6, cls = ['swim', 'bike', 'run', 'mint'][i % 4];
      return particle('<rect x="-1.5" y="-2" width="3" height="4" rx=".6"/>', Math.round(Math.cos(a) * r), Math.round(Math.sin(a) * r), 0, `confetto c-${cls}`);
    }).join('');
    // 구간 이름·시간: 폭이 넉넉하면 한 줄, 좁으면 두 줄
    const label = (xa, xb, name, min, cls) => {
      const cx = ((xa + xb) / 2).toFixed(1), t = dur(min);
      if (deco) return `<text x="${cx}" y="160" text-anchor="middle" class="seg-name ${cls}">${name}</text>`;
      return xb - xa >= 96
        ? `<text x="${cx}" y="160" text-anchor="middle" class="seg-name ${cls}">${name} <tspan class="seg-time">${t}</tspan></text>`
        : `<text x="${cx}" y="156" text-anchor="middle" class="seg-name ${cls}">${name}</text><text x="${cx}" y="168" text-anchor="middle" class="cap">${t}</text>`;
    };
    // 진행 막대 위 세션 구분 눈금
    let sticks = '';
    for (let i = 1; !deco && i < d.planned; i++) sticks += `<path d="M${(pad + ((W - 2 * pad) * i) / d.planned).toFixed(1)} 28v6" class="prog-tick"/>`;
    const svg = mount(el, W, H, `
      <defs><clipPath id="${id}"><rect x="${x0}" y="${top - 6}" width="${(x1 - x0).toFixed(1)}" height="${bot - top + 6}"/></clipPath></defs>
      ${deco ? '' : `<text x="${pad}" y="20" class="cap strong">주간 진행률</text>
      <text x="${W - pad}" y="20" text-anchor="end" class="cap strong"><tspan class="n">0</tspan>/${d.planned} 세션 · <tspan class="pct">0</tspan>%</text>
      <rect x="${pad}" y="28" width="${W - 2 * pad}" height="6" rx="3" class="prog-track"/>
      <g transform="translate(${pad} 28)"><rect width="${W - 2 * pad}" height="6" rx="3" class="prog-fill"/></g>`}${sticks}
      <rect x="${x0}" y="${top}" width="${(x1 - x0).toFixed(1)}" height="${bot - top}" class="sea"/>
      <g clip-path="url(#${id})"><path d="${waves}" class="wave"/></g>
      <rect x="${x1.toFixed(1)}" y="${top}" width="${(x2 - x1).toFixed(1)}" height="${bot - top}" class="sc-road"/>
      <path d="M${(x1 + 6).toFixed(1)} ${(top + bot) / 2}H${(x2 - 6).toFixed(1)}" class="road-dash"/>
      <rect x="${x2.toFixed(1)}" y="${top}" width="${(x3 - x2).toFixed(1)}" height="${bot - top}" class="trail"/>${dots}
      <text x="${x1.toFixed(1)}" y="${top - 30}" text-anchor="middle" class="cap">T1</text><path d="M${x1.toFixed(1)} ${top - 26}V${top}" class="post"/>
      <text x="${x2.toFixed(1)}" y="${top - 30}" text-anchor="middle" class="cap">T2</text><path d="M${x2.toFixed(1)} ${top - 26}V${top}" class="post"/>
      <path d="M${x3 - 3} ${top}V${top - 40}" class="pole"/><path d="M${x3 - 3} ${top - 40}h-12v9h12" class="finish"/>
      <g transform="translate(${x3 - 22} ${top - 20})"><path d="M0 0H9" class="tape tape-l"/></g><g transform="translate(${x3 - 3} ${top - 20})"><path d="M0 0H-10" class="tape tape-r"/></g>
      ${[x1, x2].map((tx, k) => `<g class="confetti cf-${k}" transform="translate(${tx.toFixed(1)} ${top - 8})">${confetti}</g>`).join('')}
      ${label(x0, x1, '수영', swim, 'swim-t')}${label(x1, x2, '라이딩', bike, 'bike-t')}${label(x2, x3, '러닝', run, 'run-t')}
      <g class="tri-pos"><g transform="scale(1.2)"><g class="sc-sp sp-swim">${swimmerSide()}</g><g class="sc-sp sp-bike"><g transform="scale(.8)"><g class="bike">${bikeRider()}</g></g></g><g class="sc-sp sp-run">${runnerSide()}</g></g></g>`);
    const pos = svg.querySelector('.tri-pos'), fill = svg.querySelector('.prog-fill');
    const sp = { swim: svg.querySelector('.sp-swim'), bike: svg.querySelector('.sp-bike'), run: svg.querySelector('.sp-run') };
    const bikeEl = svg.querySelector('.sp-bike .bike'), nEl = svg.querySelector('.n'), pctEl = svg.querySelector('.pct');
    const cf = [svg.querySelector('.cf-0'), svg.querySelector('.cf-1')], tapes = svg.querySelectorAll('.tape');
    let lastWhich = null;
    const LAP_MS = 14000;
    return {
      duration: deco ? LAP_MS : 3600, loop: deco, staticMs: deco ? LAP_MS * 0.45 : undefined,
      frame(p, ms) {
        const e = deco ? ((ms || 0) % LAP_MS) / LAP_MS : easeInOut(p) * prog, x = x0 + 8 + e * (x3 - x0 - 16);
        const which = x < x1 ? 'swim' : x < x2 ? 'bike' : 'run';
        Object.keys(sp).forEach(k => sp[k].classList.toggle('on', k === which));
        pos.setAttribute('transform', `translate(${x.toFixed(1)} ${which === 'swim' ? top + 3 : top})`);
        bikeEl.classList.toggle('moving', deco ? which === 'bike' : p > 0 && p < 1);
        if (!deco) {
          fill.setAttribute('transform', `scale(${e.toFixed(4)} 1)`);
          nEl.textContent = p >= 1 ? d.done : Math.round(e * d.planned);
          pctEl.textContent = Math.round(e * 100);
        }
        // 이펙트: 구간이 바뀌는 순간 컨페티, 결승선(진행률 100%)에 닿으면 테이프가 끊어짐
        if (!deco && lastWhich && which !== lastWhich && p < 1) cf[which === 'bike' ? 0 : 1].querySelectorAll('.confetto').forEach(el2 => burst(el2));
        lastWhich = p === 0 ? null : which;
        tapes.forEach(t => t.classList.toggle('broken', !deco && x >= x3 - 24));
      }
    };
  }

  /* ---------- 7. 전기자전거 이동(미니): 회사 → 지상훈련장 → 집 ---------- */
  // d: { days:[{ day, legs:[{ from, to, km, depart, arrive }] }] } — 요일마다 한 줄, 운동 시간에는 넣지 않는 '운동 이동'
  function renderEbikeScene(el, d) {
    const W = 320, H = 124, x0 = 40, x1 = 304, rowH = 40, top = 50;
    const rows = d.days.slice(0, 2).map((day, r) => {
      const y = top + r * rowH, legs = day.legs;
      const total = legs.reduce((t, l) => t + (l.km || 0), 0) || 1;
      const nodes = [x0];
      legs.forEach(l => nodes.push(nodes[nodes.length - 1] + ((x1 - x0) * (l.km || 0)) / total));
      const segs = legs.map((l, i) => `<path d="M${nodes[i].toFixed(1)} ${y}H${nodes[i + 1].toFixed(1)}" class="eb-route"/>
        <text x="${((nodes[i] + nodes[i + 1]) / 2).toFixed(1)}" y="${y + 14}" text-anchor="middle" class="cap">${num(l.km, 1)}km · ${l.depart || '미확인'}→${l.arrive || '미확인'}</text>`).join('');
      const dots = nodes.map((x, i) => `<circle cx="${x.toFixed(1)}" cy="${y}" r="${i === 1 ? 5 : 3.5}" class="${i === 1 ? 'eb-gym' : 'eb-node'}"/>`).join('');
      return { y, nodes, svg: `<text x="10" y="${y + 4}" class="cap strong">${day.day}</text>${segs}${dots}` };
    });
    const names = d.days[0] ? [d.days[0].legs[0].from, ...d.days[0].legs.map(l => l.to)] : [];
    const head = rows[0] ? names.map((n, i) => `<text x="${rows[0].nodes[i].toFixed(1)}" y="16" text-anchor="${i === 0 ? 'start' : i === names.length - 1 ? 'end' : 'middle'}" class="cap">${n}</text>`).join('') : '';
    const ebike = `<g transform="scale(.62)"><g class="bike ebike">${bikeRider()}<rect x="-7" y="-17" width="8" height="5" rx="1.2" class="battery"/><path d="M-3.5 -16.5l-1.6 2.4h1.6l-1 2.1" class="bolt"/>${[[-9, -6, 0], [-12, -2, -0.12], [-7, -9, -0.24], [-11, -5, -0.36]].map(([dx, dy, dl]) => particle(`<path d="M-22 -4l1.5 -1.5"/>`, dx, dy, dl, 'spark-e')).join('')}</g></g>`;
    const svg = mount(el, W, H, `
      ${head}<g transform="translate(${W - 16} 12)"><circle r="5" class="moon"/><circle cx="2.5" cy="-2" r="4.5" class="moon-cut-eb"/></g>
      ${rows.map(r => r.svg).join('')}
      ${rows.map((r, i) => `<g class="eb-pos eb-${i}">${ebike}</g>`).join('')}`);
    const bikes = rows.map((r, i) => svg.querySelector(`.eb-${i}`));
    const bikeEls = rows.map((r, i) => svg.querySelector(`.eb-${i} .bike`));
    return {
      duration: 3800, loop: false,
      frame(p) {
        rows.forEach((r, i) => {
          // 첫 구간(0~0.45) → 지상훈련장에서 쉬어 감(0.45~0.55) → 귀가(0.55~1)
          const n = r.nodes;
          let x, moving = true;
          if (p < 0.45) x = lerp(n[0], n[1], easeInOut(p / 0.45));
          else if (p < 0.55 || n.length < 3) { x = n[1]; moving = false; }
          else x = lerp(n[1], n[2], easeInOut((p - 0.55) / 0.45));
          if (p >= 1) { x = n[n.length - 1]; moving = false; }
          bikes[i].setAttribute('transform', `translate(${x.toFixed(1)} ${r.y - 3})`);
          bikes[i].style.opacity = !moving && p > 0 && p < 1 ? 0.35 : 1;
          bikeEls[i].classList.toggle('moving', moving && p > 0 && p < 1);
        });
      }
    };
  }

  /* ---------- 9. 주간 종목 장면: 상세 기록의 종목을 누르면 (장식 + 그 주의 실제 합계) ----------
   * d: { sport, label, value, unit, dec, note, sub, poolM, totalM, km, paceSec, minutes, sessions:[{ day, deviceMin }] }
   * value·note는 기록에 적힌 값만(없으면 회수). 장면에 꼭 필요한 값(레인 길이 등)이 없으면 장식 장면에 합계만 표시한다. */
  function renderMoveScene(el, d) {
    const { W, H } = sizeOf(el), id = uid('mv'), pad = 16;
    const swim = d.sport === 'swim', bike = d.sport === 'bike';
    const countTxt = `<text x="${W - pad}" y="30" text-anchor="end" class="count ${d.sport}-c-text"><tspan class="n">0</tspan><tspan class="u"> ${d.unit}</tspan></text>`;
    const head = `<text x="${pad}" y="22" class="cap strong">${d.label}</text>`;
    let body;
    if (swim) {
      const top = 70;
      let waves = '';
      for (let r = 0; r < 4; r++) { let w = ''; for (let x = -28; x < W + 28; x += 14) w += `M${x} ${top + 12 + r * 24} q3.5 -4 7 0 t7 0`; waves += `<path d="${w}" class="wave${r % 2 ? ' w2' : ''}"/>`; }
      const lane = y => `<path d="M0 ${y}H${W}" class="rs-rope"/>` + Array.from({ length: Math.ceil(W / 16) }, (_, i) => `<circle cx="${i * 16 + 8}" cy="${y}" r="2.6" class="rs-buoy"/>`).join('');
      body = `<defs><clipPath id="${id}"><rect x="0" y="${top}" width="${W}" height="${H - top}"/></clipPath></defs>
        <rect x="0" y="${top}" width="${W}" height="${H - top}" class="sea"/><g clip-path="url(#${id})"><g class="mv-drift">${waves}</g></g>
        ${lane(top + 22)}${lane(H - 14)}<g class="mv-actor"><g transform="scale(1.7)">${swimmerSide()}</g></g>`;
    } else {
      const road = H - 30;
      let dashes = '';
      for (let x = 0; x < W + 60; x += 30) dashes += `<path d="M${x} ${road + 10}h14" class="mv-dash"/>`;
      let trees = '';
      for (let x = 10; x < W + 120; x += 64) trees += tree(x, road - 2, 0.8 + ((x / 64) % 3) * 0.12);
      body = `${ridge(W, road - 40, 34, 1.3, 'rs-ridge far-r')}${ridge(W, road - 8, 26, 3.1, 'rs-ridge')}
        <g class="mv-trees">${trees}</g>
        <rect x="0" y="${road}" width="${W}" height="20" class="${bike ? 'mv-road' : 'rs-ground'}"/><g class="mv-dashes">${dashes}</g>
        <g class="mv-actor">${bike ? `<g class="moving" transform="scale(1.6)">${bikeRider()}</g>` : `<g transform="scale(1.7)"><g class="bob" style="--side:380ms">${runnerSide()}</g></g>`}</g>`;
    }
    const svg = mount(el, W, H, `${body}${head}${countTxt}`);
    const actor = svg.querySelector('.mv-actor'), nEl = svg.querySelector('.n');
    const trees = svg.querySelector('.mv-trees'), dashes = svg.querySelector('.mv-dashes'), drift = svg.querySelector('.mv-drift');
    const LAP = swim ? 9000 : 0;
    return {
      duration: 1600, loop: true, staticMs: 1600,
      frame(p, ms) {
        const v = (p >= 1 ? 1 : easeOut(p)) * d.value;
        nEl.textContent = num(d.dec ? Math.round(v * 10 ** d.dec) / 10 ** d.dec : Math.round(v), d.dec || 0);
        const t = ms || 0;
        if (swim) {
          const e = loopE(t, LAP), x = -20 + e * (W + 40);
          actor.setAttribute('transform', `translate(${x.toFixed(1)} ${(H - 36 + Math.sin(t / 260) * 1.2).toFixed(1)})`);
          drift.setAttribute('transform', `translate(${(-(t / 120) % 14).toFixed(1)} 0)`);
        } else {
          const speed = bike ? 0.16 : 0.07;
          dashes.setAttribute('transform', `translate(${(-(t * speed) % 30).toFixed(1)} 0)`);
          trees.setAttribute('transform', `translate(${(-(t * speed * 0.6) % 64).toFixed(1)} 0)`);
          actor.setAttribute('transform', `translate(${(W * 0.42).toFixed(1)} ${H - 30})`);
        }
      }
    };
  }
  function renderWeekSportScene(el, d) {
    if (d.sport === 'swim' && d.poolM && d.totalM) return renderSwimScene(el, { poolM: d.poolM, totalM: d.totalM, fins: false, sessions: [] });
    if (d.sport === 'run' && d.km) return renderRunScene(el, { totalKm: d.km, paceSec: d.paceSec || 360 }); // 페이스가 없으면 재생 속도만 기본값
    if (d.sport === 'other') {
      if (d.sub === '지상훈련') return renderDrylandScene(el, { sessions: d.sessions || [] });
      if (d.sub === '필라테스') return renderReformerScene(el, { sessions: d.sessions || [] });
      if (d.sub === '계단') return renderStairScene(el, { sessions: [{ deviceMin: d.minutes || 0 }] });
      return renderCircuitScene(el, { sessions: d.sessions || [] });
    }
    return renderMoveScene(el, d);
  }

  /* ---------- 재생기: IntersectionObserver·일시정지·정지 화면 ---------- */
  /* ---------- 8. 대회 장면: 대회 종류(type)마다 다른 코스 (장식 · 반복 재생) ----------
   * race: { type: 'trail'|'swim'|'duathlon'|'granfondo'|'triathlon', legs:[{ sport, km }], climbM? }
   * 기록이 아니라 대회 코스(공개 일정의 거리·종목 구성)만 그린다. 움직임 줄이기면 플레이어가 정지 화면으로 둔다. */
  const sizeOf = el => ({ W: Math.max(300, Math.round(el.clientWidth || 320)), H: 172 });
  const loopE = (ms, lap) => ((ms || 0) % lap) / lap;
  const slopeDeg = (samples, x, k = 6) => clamp((Math.atan2(yAt(samples, x + k) - yAt(samples, x - k), 2 * k) * 180) / Math.PI, -28, 28);
  const kmText = km => (km < 10 && km % 1 ? num(km, 1) : num(km, 1));
  const ridge = (W, base, amp, seed, cls) => {
    const pts = Array.from({ length: 9 }, (_, i) => [-20 + (i * (W + 40)) / 8, base - amp * (0.4 + 0.6 * Math.abs(Math.sin(seed + i * 1.7)))]);
    const s = spline(pts, 8);
    return `<path d="M${s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}L${W + 20} 172L-20 172Z" class="${cls}"/>`;
  };
  const tree = (x, y, s = 1) => `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s})"><path d="M0 0V-6" class="rs-trunk"/><path d="M0 -30L-9 -5H9Z" class="rs-tree"/><path d="M0 -36L-6 -18H6Z" class="rs-tree"/></g>`;

  // 트레일런: 능선 실루엣 + 나무 사이로 오르내리는 흙길, 5K·10K 표지
  function renderTrailRaceScene(el, race) {
    const { W, H } = sizeOf(el), pad = 16, km = race.legs?.[0]?.km || 10;
    const id = uid('trl');
    const pts = [[pad, 136], [W * 0.16, 118], [W * 0.3, 130], [W * 0.46, 98], [W * 0.6, 112], [W * 0.76, 86], [W - pad, 104]];
    const s = spline(pts, 14);
    const d = `M${s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
    const xs = [0.08, 0.22, 0.38, 0.53, 0.68, 0.86].map(f => pad + f * (W - 2 * pad));
    const trees = xs.map((x, i) => tree(x + (i % 2 ? 10 : -12), yAt(s, x) - 4, i % 2 ? 0.8 : 1)).join('');
    const mark = (f, t) => { const x = pad + f * (W - 2 * pad), y = yAt(s, x); return `<path d="M${x.toFixed(1)} ${y.toFixed(1)}V${(y - 22).toFixed(1)}" class="pole"/><path d="M${x.toFixed(1)} ${(y - 22).toFixed(1)}h11l-3 4 3 4h-11" class="rs-flag run"/><text x="${(f >= 1 ? x - 2 : x + 2).toFixed(1)}" y="${(y - 25).toFixed(1)}"${f >= 1 ? ' text-anchor="end"' : ''} class="cap strong">${t}</text>`; };
    const svg = mount(el, W, H, `
      <defs><clipPath id="${id}"><rect class="rs-clip" x="0" y="0" width="0" height="${H}"/></clipPath></defs>
      ${ridge(W, 74, 30, 0.4, 'rs-ridge far-r')}${ridge(W, 98, 26, 2.1, 'rs-ridge')}
      <path d="${d}L${W} ${H}L0 ${H}Z" class="rs-ground"/>${trees}
      <path d="${d}" class="rs-path"/><path d="${d}" class="rs-path done" clip-path="url(#${id})"/>
      ${mark(0.5, `${num(km / 2, 1)}K`)}${mark(1, `${num(km, 1)}K`)}
      <text x="${pad}" y="20" class="cap strong">트레일런 ${kmText(km)}km</text>
      <text x="${W - pad}" y="20" text-anchor="end" class="cap"><tspan class="n">0.0</tspan>km 지점</text>
      <g class="rs-runner"><g transform="scale(1.15)">${runnerSide()}</g></g>`);
    const runner = svg.querySelector('.rs-runner'), clip = svg.querySelector('.rs-clip'), n = svg.querySelector('.n');
    const LAP = 12000;
    return {
      duration: LAP, loop: true, staticMs: LAP * 0.62,
      frame(p, ms) {
        const e = loopE(ms, LAP), x = pad + e * (W - 2 * pad), y = yAt(s, x);
        runner.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(slopeDeg(s, x) * 0.6).toFixed(1)})`);
        clip.setAttribute('width', x.toFixed(1));
        n.textContent = num(e * km, 1);
      }
    };
  }

  // 수영 대회: 물결 위 부표 라인과 영자, 0 · 중간 · 결승 거리
  function renderSwimRaceScene(el, race) {
    const { W, H } = sizeOf(el), pad = 18, km = race.legs?.[0]?.km || 1.5, top = 82, rope = 104;
    const id = uid('swr');
    let waves = '';
    for (let r = 0; r < 3; r++) { let w = ''; for (let x = -24; x < W + 24; x += 14) w += `M${x} ${top + 14 + r * 20} q3.5 -4 7 0 t7 0`; waves += `<path d="${w}" class="wave${r ? ' w2' : ''}"/>`; }
    const nB = 7;
    const buoys = Array.from({ length: nB }, (_, i) => { const x = pad + (i * (W - 2 * pad)) / (nB - 1); return `<g transform="translate(${x.toFixed(1)} ${rope})"><g class="rs-bob" style="animation-delay:${(-i * 0.3).toFixed(1)}s"><circle r="${i === 0 || i === nB - 1 ? 6 : 4.5}" class="rs-buoy"/><path d="M-4 -1h8" class="rs-buoy-band"/></g></g>`; }).join('');
    const lbl = (f, t, anchor) => `<text x="${(pad + f * (W - 2 * pad)).toFixed(1)}" y="${rope + 34}" text-anchor="${anchor}" class="cap">${t}</text>`;
    const svg = mount(el, W, H, `
      <defs><clipPath id="${id}"><rect x="0" y="${top}" width="${W}" height="${H - top}"/></clipPath></defs>
      <circle cx="${W - 40}" cy="38" r="14" class="sun"/>
      <rect x="0" y="${top}" width="${W}" height="${H - top}" class="sea"/>
      <g clip-path="url(#${id})">${waves}</g>
      <path d="M${pad} ${rope}H${W - pad}" class="rs-rope"/>${buoys}
      ${lbl(0, '출발', 'start')}${lbl(0.5, `${num((km * 1000) / 2)}m`, 'middle')}${lbl(1, `${kmText(km)}km`, 'end')}
      <text x="${pad}" y="20" class="cap strong">수영 ${kmText(km)}km · 부표 라인</text>
      <text x="${W - pad}" y="20" text-anchor="end" class="cap"><tspan class="n">0</tspan>m 지점</text>
      <g class="rs-swimmer"><g transform="scale(1.7)">${swimmerSide()}</g></g>`);
    const sw = svg.querySelector('.rs-swimmer'), n = svg.querySelector('.n');
    const LAP = 14000;
    return {
      duration: LAP, loop: true, staticMs: LAP * 0.4,
      frame(p, ms) {
        const e = loopE(ms, LAP), x = pad + 10 + e * (W - 2 * pad - 20);
        const bob = Math.sin((ms || 0) / 260) * 1.2;
        sw.setAttribute('transform', `translate(${x.toFixed(1)} ${(rope + 16 + bob).toFixed(1)})`);
        n.textContent = num(Math.round(e * km * 1000 / 10) * 10);
      }
    };
  }

  // 듀애슬론: 런 → 바이크 → 런 세 구간(바다 없음), 전환 지점 T1·T2
  function renderDuathlonRaceScene(el, race) {
    const { W, H } = sizeOf(el), pad = 12, top = 104, bot = 140;
    const legs = race.legs?.length === 3 ? race.legs : [{ sport: 'run', km: 5 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }];
    const wts = [1.6, 5, 3], tot = wts.reduce((a, b) => a + b, 0);
    const x0 = pad, x1 = x0 + ((W - 2 * pad) * wts[0]) / tot, x2 = x1 + ((W - 2 * pad) * wts[1]) / tot, x3 = W - pad;
    let dots = '';
    [[x0, x1], [x2, x3]].forEach(([a, b]) => { for (let x = a + 6, k = 0; x < b - 4; x += 11, k++) dots += `<circle cx="${x.toFixed(1)}" cy="${top + 8 + ((k * 7) % 24)}" r="1.4" class="dirt"/>`; });
    const name = { run: '런', bike: '바이크' };
    const label = (xa, xb, leg, cls) => `<text x="${((xa + xb) / 2).toFixed(1)}" y="160" text-anchor="middle" class="seg-name ${cls}">${name[leg.sport] || ''} <tspan class="seg-time">${kmText(leg.km)}km</tspan></text>`;
    const svg = mount(el, W, H, `
      ${ridge(W, 74, 26, 1.2, 'rs-ridge far-r')}${ridge(W, 96, 18, 3.3, 'rs-ridge')}
      <rect x="${x0}" y="${top}" width="${(x1 - x0).toFixed(1)}" height="${bot - top}" class="trail"/>
      <rect x="${x1.toFixed(1)}" y="${top}" width="${(x2 - x1).toFixed(1)}" height="${bot - top}" class="sc-road"/>
      <path d="M${(x1 + 6).toFixed(1)} ${(top + bot) / 2}H${(x2 - 6).toFixed(1)}" class="road-dash"/>
      <rect x="${x2.toFixed(1)}" y="${top}" width="${(x3 - x2).toFixed(1)}" height="${bot - top}" class="trail"/>${dots}
      ${[[x1, 'T1'], [x2, 'T2']].map(([x, t]) => `<rect x="${(x - 13).toFixed(1)}" y="${top - 40}" width="26" height="13" rx="6.5" class="rs-tz"/><text x="${x.toFixed(1)}" y="${top - 30.5}" text-anchor="middle" class="cap strong rs-tz-t">${t}</text><path d="M${x.toFixed(1)} ${top - 26}V${top}" class="post"/>`).join('')}
      <path d="M${x3 - 3} ${top}V${top - 40}" class="pole"/><path d="M${x3 - 3} ${top - 40}h-12v9h12" class="finish"/>
      ${label(x0, x1, legs[0], 'run-t')}${label(x1, x2, legs[1], 'bike-t')}${label(x2, x3, legs[2], 'run-t')}
      <text x="${pad}" y="20" class="cap strong">듀애슬론 · 런 → 바이크 → 런</text>
      <g class="rs-pos"><g transform="scale(1.2)"><g class="sc-sp sp-run">${runnerSide()}</g><g class="sc-sp sp-bike"><g transform="scale(.8)"><g class="bike">${bikeRider()}</g></g></g></g></g>`);
    const pos = svg.querySelector('.rs-pos'), run = svg.querySelector('.sp-run'), bike = svg.querySelector('.sp-bike'), bikeEl = svg.querySelector('.bike');
    const LAP = 14000;
    return {
      duration: LAP, loop: true, staticMs: LAP * 0.45,
      frame(p, ms) {
        const e = loopE(ms, LAP), x = x0 + 8 + e * (x3 - x0 - 16), onBike = x >= x1 && x < x2;
        run.classList.toggle('on', !onBike); bike.classList.toggle('on', onBike); bikeEl.classList.toggle('moving', onBike);
        pos.setAttribute('transform', `translate(${x.toFixed(1)} ${top})`);
      }
    };
  }

  // 그란폰도: 오르막 많은 산악 도로 고도 프로파일, 오르는 자전거와 누적 상승
  function renderGranfondoRaceScene(el, race) {
    const { W, H } = sizeOf(el), pad = 14, km = race.legs?.[0]?.km || 100, climb = race.climbM || 0;
    const f = [[0, 160], [0.1, 152], [0.2, 134], [0.28, 140], [0.4, 112], [0.48, 120], [0.6, 92], [0.68, 102], [0.8, 74], [0.88, 84], [1, 96]];
    const pts = f.map(([a, y]) => [pad + a * (W - 2 * pad), y]);
    const s = spline(pts, 12);
    const d = `M${s.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
    // 누적 상승: 프로파일에서 오르는 높이만 더해 공개된 총 상승(m)에 비례시킨다
    const rises = [0];
    for (let i = 1; i < s.length; i++) rises.push(rises[i - 1] + Math.max(0, s[i - 1][1] - s[i][1]));
    const totalRise = rises[rises.length - 1] || 1;
    const riseAt = x => { let i = s.findIndex(q => q[0] >= x); if (i < 0) i = s.length - 1; return rises[i] / totalRise; };
    const peak = s.reduce((a, b) => (b[1] < a[1] ? b : a));
    let grid = '';
    for (let y = 70; y <= 160; y += 30) grid += `<path d="M${pad} ${y}H${W - pad}" class="rs-grid"/>`;
    const svg = mount(el, W, H, `
      ${grid}
      <path d="${d}L${W - pad} ${H}L${pad} ${H}Z" class="rs-elev"/><path d="${d}" class="rs-elev-line"/>
      <path d="M${peak[0].toFixed(1)} ${peak[1].toFixed(1)}V${(peak[1] - 24).toFixed(1)}" class="pole"/><path d="M${peak[0].toFixed(1)} ${(peak[1] - 24).toFixed(1)}h11l-3 4 3 4h-11" class="rs-flag bike"/>
      <text x="${pad}" y="20" class="cap strong">그란폰도 ${kmText(km)}km</text>
      ${climb ? `<text x="${W - pad}" y="20" text-anchor="end" class="cap strong bike-c-text">▲ <tspan class="n">0</tspan>m <tspan class="cap">/ ${num(climb)}m 상승</tspan></text>` : ''}
      <g class="rs-rider"><g transform="scale(.95)"><g class="bike moving">${bikeRider()}</g></g></g>`);
    const rider = svg.querySelector('.rs-rider'), n = svg.querySelector('.n');
    const LAP = 15000;
    return {
      duration: LAP, loop: true, staticMs: LAP * 0.78,
      frame(p, ms) {
        const e = loopE(ms, LAP), x = pad + 6 + e * (W - 2 * pad - 12), y = yAt(s, x);
        rider.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${slopeDeg(s, x).toFixed(1)})`);
        if (n) n.textContent = num(Math.round((riseAt(x) * climb) / 10) * 10);
      }
    };
  }

  function renderRaceScene(el, race) {
    switch (race?.type) {
      case 'trail': return renderTrailRaceScene(el, race);
      case 'swim': return renderSwimRaceScene(el, race);
      case 'duathlon': return renderDuathlonRaceScene(el, race);
      case 'granfondo': return renderGranfondoRaceScene(el, race);
      default: return renderTriathlonScene(el, { decorative: true, minutes: { swim: 2, bike: 5, run: 3 } });
    }
  }

  function createScenePlayer(card, initialBuild) {
    let build = initialBuild;
    const el = card.querySelector('.scene');
    let scene = build(el), elapsed = 0, started = false, visible = false, raf = 0, last = 0, isStatic = false;
    const draw = () => { const p = Math.min(1, elapsed / scene.duration); scene.frame(p, elapsed); return p; };
    const drawFinal = () => scene.frame(1, scene.staticMs != null ? scene.staticMs : scene.duration);
    const setPaused = v => card.classList.toggle('is-paused', v);
    function tick(now) {
      elapsed += clamp(now - last, 0, 64); last = now; // rAF 시각이 시작 시각보다 앞설 수 있어 음수 방지
      const p = draw();
      raf = p < 1 || scene.loop ? requestAnimationFrame(tick) : 0;
    }
    function run() {
      if (isStatic || !visible || !started) return;
      setPaused(false);
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; setPaused(true); }
    const api = {
      setVisible(v) {
        visible = v;
        if (!v) return stop();
        if (!started) { started = true; elapsed = 0; }
        run();
      },
      replay() {
        stop(); elapsed = 0; started = visible;
        if (isStatic) return drawFinal();
        draw(); run();
      },
      setStatic(v) {
        isStatic = v; card.classList.toggle('is-static', v);
        if (v) { stop(); card.classList.remove('is-paused'); drawFinal(); } else api.replay();
      },
      rebuild() { scene = build(el); if (isStatic) drawFinal(); else draw(); },
      // 같은 카드에서 변형(예: 25m↔50m)을 바꿔 다시 재생
      setBuild(b) { build = b; scene = build(el); api.replay(); }
    };
    setPaused(true); draw();
    return api;
  }

  global.SportScenes = { renderSwimScene, renderBikeScene, renderRunScene, renderTreadmillScene, renderStrengthScene, renderOtherScene, renderDrylandScene, renderReformerScene, renderEbikeScene, renderRestScene, renderTriathlonScene, renderRaceScene, renderWeekSportScene, createScenePlayer,
    // 다른 파일에서 새 장면을 그릴 때 쓰는 같은 화풍의 캐릭터·도형 부품(race-scenes.js)
    parts: { bikeRider, runnerSide, swimmerSide, swimmerTop, spline, yAt, mount, uid, clamp, lerp, slopeDeg, burst, num } };
})(window);
