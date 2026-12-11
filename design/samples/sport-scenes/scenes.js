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
      const bars = cls => series.map((v, i) => `<rect x="${(left + i * slot + 1.5).toFixed(1)}" y="${(base - hOf(v)).toFixed(1)}" width="${(slot - 3).toFixed(1)}" height="${(hOf(v) + 10).toFixed(1)}" rx="5" class="${cls}${cls === 'bar' && v >= avg * 1.1 ? ' hot' : ''}"/>`).join('');
      back = bars('bar-base'); front = bars('bar');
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
      ${st(66)} class="track"/>${st(57)} class="lane-line"/>${st(48)} class="lane-line"/>${st(38)} class="infield"/>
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
  // d: { subType, sessions:[workout] } — 지상훈련(서킷)·필라테스(리포머)·계단·근력
  function renderOtherScene(el, d) {
    if (d.subType === '지상훈련') return renderCircuitScene(el, d);
    if (d.subType === '필라테스') return renderReformerScene(el, d);
    if (d.subType === '계단') return renderStairScene(el, d);
    return renderStrengthScene(el, { sets: d.sessions.reduce((t, w) => t + (w.sets || 0), 0) || 1 });
  }

  // 지상훈련: 스테이션 4곳을 오가며 세트 점이 채워짐(세션별 줄)
  function renderCircuitScene(el, d) {
    const STATION_MS = 1000, floorY = 142, xs = [34, 88, 142, 196];
    const total = d.sessions.reduce((t, w) => t + (w.sets || 0), 0);
    const icons = [
      '<rect x="-13" y="-16" width="26" height="16" rx="3" class="st-box"/>',
      '<rect x="-17" y="-3" width="34" height="3" rx="1.5" class="st-mat"/>',
      '<path d="M-12 0l4-12 4 12zM4 0l4-12 4 12z" class="st-cone"/>',
      '<circle cy="-6" r="6" class="st-kb"/><path d="M-4 -11a4 4 0 0 1 8 0" class="st-kb-h"/>'
    ].map((ic, i) => `<g transform="translate(${xs[i]} ${floorY})">${ic}</g>`).join('');
    let dots = '', y = 22;
    d.sessions.forEach(w => {
      dots += `<text x="252" y="${y}" class="cap">${dayOfDate(w.date)} · ${w.sets || 0}세트</text>`;
      for (let k = 0; k < (w.sets || 0); k++) dots += `<circle cx="${256 + (k % 6) * 9}" cy="${y + 8 + Math.floor(k / 6) * 9}" r="3.2" class="set-dot"/>`;
      y += 12 + Math.ceil((w.sets || 0) / 6) * 9 + 6;
    });
    const svg = mount(el, 320, 170, `
      <path d="M8 ${floorY}H244" class="floor"/>${icons}
      ${xs.map((x, i) => `<text x="${x}" y="${floorY + 18}" text-anchor="middle" class="cap">${i + 1}</text>`).join('')}
      ${dots}
      <text x="252" y="${Math.min(y + 16, 156)}" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u">/${total} 세트</tspan></text>
      <g class="jumper"><g class="jump-body">${runnerSide('other-c', 'none')}${[[7, 6, 0], [-6, 7, -0.3], [9, 2, -0.6]].map(([dx, dy, dl]) => particle(`<circle cx="3" cy="-39" r="1.1"/>`, dx, dy, dl, 'sweat')).join('')}</g></g>`);
    const jumper = svg.querySelector('.jumper'), body = svg.querySelector('.jump-body');
    const dotEls = [...svg.querySelectorAll('.set-dot')], nEl = svg.querySelector('.n');
    let lastShown = -1;
    return {
      duration: 3600, loop: true, staticMs: STATION_MS * 0.3,
      frame(p, ms) {
        const shown = p >= 1 ? total : Math.floor(easeOut(p) * total);
        if (shown !== lastShown) { dotEls.forEach((el2, i) => el2.classList.toggle('on', i < shown)); nEl.textContent = shown; lastShown = shown; }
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

  // 필라테스: 리포머 캐리지가 스프링을 늘리며 밀려났다 돌아옴, 호흡 원
  function renderReformerScene(el, d) {
    const w = d.sessions[0], CYCLE = 2600, footX = 262, footY = 96, carY = 104;
    const svg = mount(el, 320, 170, `
      <path d="M8 156H312" class="floor"/>
      <path d="M36 128V154M276 128V154" class="ref-leg"/>
      <rect x="28" y="118" width="256" height="10" rx="5" class="ref-rail"/>
      <path d="M${footX} 118V${footY - 4}" class="ref-post"/><circle cx="${footX}" cy="${footY - 4}" r="4" class="ref-knob"/>
      <g transform="translate(34 ${carY + 6})"><g class="ref-spring"><path d="M0 0l.08 -4l.12 8l.12 -8l.12 8l.12 -8l.12 8l.12 -8l.12 8l.08 -4" class="spring" vector-effect="non-scaling-stroke"/></g></g>
      <g class="carriage">
        <rect x="0" y="${carY}" width="100" height="13" rx="4" class="ref-car"/>
        <rect x="2" y="${carY - 6}" width="22" height="7" rx="3.5" class="ref-pad"/>
        <circle cx="16" cy="${carY - 12}" r="9" class="skin"/><path d="M7 ${carY - 12}A9 9 0 0 1 25 ${carY - 12}Q16 ${carY - 18} 7 ${carY - 12}Z" class="hair"/>
        <path d="M13 ${carY - 9}q3 2 6 0" class="mouth"/>
        <path d="M26 ${carY - 6}H80" class="torso other-c"/>
        <path d="M34 ${carY - 8}L48 ${carY - 3}" class="arm"/>
      </g>
      <path class="ref-legs leg" d="M0 0"/>
      <g transform="translate(160 40)"><circle r="18" class="fx breath-ring"/><circle r="18" class="fx breath-ring r2"/><g class="breath"><circle r="18" class="breath-c"/></g></g>
      <text x="160" y="44" text-anchor="middle" class="cap strong">호흡</text>
      <text x="16" y="28" class="count other-c-text"><tspan class="n">0</tspan><tspan class="u"> 분</tspan></text>
      <text x="16" y="44" class="cap">리포머 · 평균 심박 ${w.avgHr || '–'}</text>`);
    const car = svg.querySelector('.carriage'), spring = svg.querySelector('.ref-spring'), legs = svg.querySelector('.ref-legs');
    const nEl = svg.querySelector('.n'), baseX = 141, L1 = 32, L2 = 32;
    return {
      duration: 3000, loop: true, staticMs: CYCLE * 0.5,
      frame(p, ms) {
        nEl.textContent = Math.round((p >= 1 ? 1 : easeOut(p)) * (w.deviceMin || 0));
        const ext = 0.5 - 0.5 * Math.cos((ms / CYCLE) * Math.PI * 2); // 0 → 1 → 0
        const cx = baseX - 26 * ext;
        car.setAttribute('transform', `translate(${cx.toFixed(1)} 0)`);
        spring.setAttribute('transform', `scale(${(cx - 34).toFixed(1)} 1)`);
        // 엉덩이 → 무릎 → 발(풋바 고정): 두 관절 다리 길이로 무릎 위치 계산
        const hx = cx + 80, hy = carY - 6, dx = footX - 3 - hx, dy = footY - hy;
        const D = Math.min(L1 + L2 - 0.5, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
        const b = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
        const kx = hx + L1 * Math.cos(a - b), ky = hy + L1 * Math.sin(a - b);
        legs.setAttribute('d', `M${hx.toFixed(1)} ${hy.toFixed(1)}L${kx.toFixed(1)} ${ky.toFixed(1)}L${footX - 3} ${footY}`);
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
    const prog = d.planned ? d.done / d.planned : 0;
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
      const cx = ((xa + xb) / 2).toFixed(1), t = global.SAMPLE_UTIL.dur(min);
      return xb - xa >= 96
        ? `<text x="${cx}" y="160" text-anchor="middle" class="seg-name ${cls}">${name} <tspan class="seg-time">${t}</tspan></text>`
        : `<text x="${cx}" y="156" text-anchor="middle" class="seg-name ${cls}">${name}</text><text x="${cx}" y="168" text-anchor="middle" class="cap">${t}</text>`;
    };
    // 진행 막대 위 세션 구분 눈금
    let sticks = '';
    for (let i = 1; i < d.planned; i++) sticks += `<path d="M${(pad + ((W - 2 * pad) * i) / d.planned).toFixed(1)} 28v6" class="prog-tick"/>`;
    const svg = mount(el, W, H, `
      <defs><clipPath id="${id}"><rect x="${x0}" y="${top - 6}" width="${(x1 - x0).toFixed(1)}" height="${bot - top + 6}"/></clipPath></defs>
      <text x="${pad}" y="20" class="cap strong">주간 진행률</text>
      <text x="${W - pad}" y="20" text-anchor="end" class="cap strong"><tspan class="n">0</tspan>/${d.planned} 세션 · <tspan class="pct">0</tspan>%</text>
      <rect x="${pad}" y="28" width="${W - 2 * pad}" height="6" rx="3" class="prog-track"/>
      <g transform="translate(${pad} 28)"><rect width="${W - 2 * pad}" height="6" rx="3" class="prog-fill"/></g>${sticks}
      <rect x="${x0}" y="${top}" width="${(x1 - x0).toFixed(1)}" height="${bot - top}" class="sea"/>
      <g clip-path="url(#${id})"><path d="${waves}" class="wave"/></g>
      <rect x="${x1.toFixed(1)}" y="${top}" width="${(x2 - x1).toFixed(1)}" height="${bot - top}" class="road"/>
      <path d="M${(x1 + 6).toFixed(1)} ${(top + bot) / 2}H${(x2 - 6).toFixed(1)}" class="road-dash"/>
      <rect x="${x2.toFixed(1)}" y="${top}" width="${(x3 - x2).toFixed(1)}" height="${bot - top}" class="trail"/>${dots}
      <text x="${x1.toFixed(1)}" y="${top - 30}" text-anchor="middle" class="cap">T1</text><path d="M${x1.toFixed(1)} ${top - 26}V${top}" class="post"/>
      <text x="${x2.toFixed(1)}" y="${top - 30}" text-anchor="middle" class="cap">T2</text><path d="M${x2.toFixed(1)} ${top - 26}V${top}" class="post"/>
      <path d="M${x3 - 3} ${top}V${top - 40}" class="pole"/><path d="M${x3 - 3} ${top - 40}h-12v9h12" class="finish"/>
      <g transform="translate(${x3 - 22} ${top - 20})"><path d="M0 0H9" class="tape tape-l"/></g><g transform="translate(${x3 - 3} ${top - 20})"><path d="M0 0H-10" class="tape tape-r"/></g>
      ${[x1, x2].map((tx, k) => `<g class="confetti cf-${k}" transform="translate(${tx.toFixed(1)} ${top - 8})">${confetti}</g>`).join('')}
      ${label(x0, x1, '수영', swim, 'swim-t')}${label(x1, x2, '라이딩', bike, 'bike-t')}${label(x2, x3, '러닝', run, 'run-t')}
      <g class="tri-pos"><g transform="scale(1.2)"><g class="sp sp-swim">${swimmerSide()}</g><g class="sp sp-bike"><g transform="scale(.8)"><g class="bike">${bikeRider()}</g></g></g><g class="sp sp-run">${runnerSide()}</g></g></g>`);
    const pos = svg.querySelector('.tri-pos'), fill = svg.querySelector('.prog-fill');
    const sp = { swim: svg.querySelector('.sp-swim'), bike: svg.querySelector('.sp-bike'), run: svg.querySelector('.sp-run') };
    const bikeEl = svg.querySelector('.sp-bike .bike'), nEl = svg.querySelector('.n'), pctEl = svg.querySelector('.pct');
    const cf = [svg.querySelector('.cf-0'), svg.querySelector('.cf-1')], tapes = svg.querySelectorAll('.tape');
    let lastWhich = null;
    return {
      duration: 3600, loop: false,
      frame(p) {
        const e = easeInOut(p) * prog, x = x0 + 8 + e * (x3 - x0 - 16);
        const which = x < x1 ? 'swim' : x < x2 ? 'bike' : 'run';
        Object.keys(sp).forEach(k => sp[k].classList.toggle('on', k === which));
        pos.setAttribute('transform', `translate(${x.toFixed(1)} ${which === 'swim' ? top + 3 : top})`);
        fill.setAttribute('transform', `scale(${e.toFixed(4)} 1)`);
        bikeEl.classList.toggle('moving', p > 0 && p < 1);
        nEl.textContent = p >= 1 ? d.done : Math.round(e * d.planned);
        pctEl.textContent = Math.round(e * 100);
        // 이펙트: 구간이 바뀌는 순간 컨페티, 결승선(진행률 100%)에 닿으면 테이프가 끊어짐
        if (lastWhich && which !== lastWhich && p < 1) cf[which === 'bike' ? 0 : 1].querySelectorAll('.confetto').forEach(el2 => burst(el2));
        lastWhich = p === 0 ? null : which;
        tapes.forEach(t => t.classList.toggle('broken', x >= x3 - 24));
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

  /* ---------- 재생기: IntersectionObserver·일시정지·정지 화면 ---------- */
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

  /* ---------- 주간 집계 (원본 ID 기준 중복 제거 후 참석 기록만 합산) ---------- */
  function summarizeWeek(S) {
    const days = global.SAMPLE_UTIL.weekDates(S.week.start);
    const dayOf = date => (days.find(x => x.date === date) || {}).day;
    const seen = new Set();
    const all = S.workouts.filter(w => { const k = w.sourceId || w.id; if (seen.has(k)) return false; seen.add(k); return true; });
    const done = all.filter(w => w.attendance === '참석');
    const doneIds = new Set(done.map(w => w.id));
    const kindOf = id => (S.plan.find(p => p.workoutId === id) || {}).kind || null;
    const of = s => done.filter(w => w.sport === s);
    const sum = (arr, f) => arr.reduce((t, w) => t + (f(w) || 0), 0);
    const sec = str => { const [m, s] = String(str).split(':').map(Number); return m * 60 + s; };
    const swimsAll = all.filter(w => w.sport === 'swim'), runs = of('run');
    const runKm = sum(runs, w => w.distanceKm);
    // 수영: 레인 길이별로 묶음 (불참 세션도 출석 표시용으로 포함, 거리 합계는 참석만)
    const pools = {};
    swimsAll.forEach(w => {
      const len = w.poolLengthM || (pools[25] ? 25 : (all.find(x => x.sport === 'swim' && x.poolLengthM) || {}).poolLengthM) || 25;
      const g = pools[len] || (pools[len] = { poolM: len, totalM: 0, paceNum: 0, km: 0, fins: false, finsKm: 0, minutes: 0, sessions: [] });
      g.sessions.push({ day: dayOf(w.date), date: w.date, attendance: w.attendance, kind: kindOf(w.id), short: /강습/.test(w.name) ? '강습' : '자유', name: w.name });
      if (w.attendance !== '참석' || w.distanceKm == null) return;
      g.totalM += Math.round(w.distanceKm * 1000); g.km += w.distanceKm; g.minutes += w.deviceMin || 0;
      if (w.pacePer100m) g.paceNum += sec(w.pacePer100m) * w.distanceKm;
      if (w.fins) { g.fins = true; g.finsKm += w.distanceKm; }
    });
    Object.values(pools).forEach(g => { g.paceSec = g.km ? g.paceNum / g.km : null; });
    const sleepVals = S.sleep.filter(s => s.actualMin != null && days.some(x => x.date === s.wakeDate));
    const plannedDates = new Set(S.plan.map(p => p.date));
    // 후보(candidate)는 실제로 했을 때만 계획에 포함 — 공통 데이터 history 계산과 같은 규칙
    const counted = S.plan.filter(p => p.kind !== 'candidate' || doneIds.has(p.workoutId));
    const others = {};
    of('other').forEach(w => { (others[w.subType || '기타'] = others[w.subType || '기타'] || []).push(w); });
    const toMin = hhmm => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
    const ebikeMoves = (S.moves || []).filter(m => m.mode === '전기자전거');
    const ebikeDays = [...new Set(ebikeMoves.map(m => m.date))].map(date => {
      const legs = ebikeMoves.filter(m => m.date === date);
      return { date, day: dayOf(date), legs, km: sum(legs, m => m.km), minutes: sum(legs, m => (m.depart && m.arrive ? toMin(m.arrive) - toMin(m.depart) : 0)) };
    });
    return {
      swim: { pools, totalM: sum(Object.values(pools), g => g.totalM) },
      bikes: of('bike'),
      bikeKm: sum(of('bike'), w => w.distanceKm),
      run: {
        totalKm: runKm, paceSec: runKm ? sum(runs, w => sec(w.pacePerKm) * w.distanceKm) / runKm : null,
        count: runs.length, minutes: sum(runs, w => w.deviceMin), indoor: runs.length > 0 && runs.every(w => w.indoor),
        days: runs.map(w => dayOf(w.date)), unconfirmed: all.filter(w => w.sport === 'run' && w.attendance === '미확인').length
      },
      others,
      strength: (others['근력'] || [])[0],
      ebike: { days: ebikeDays, km: sum(ebikeDays, d => d.km), minutes: sum(ebikeDays, d => d.minutes) },
      rest: { days: days.filter(x => !plannedDates.has(x.date)).length, sleepAvg: sleepVals.length ? Math.round(sum(sleepVals, s => s.actualMin) / sleepVals.length) : null, sleepDays: sleepVals.length },
      tri: {
        minutes: { swim: sum(of('swim'), w => w.deviceMin), bike: sum(of('bike'), w => w.deviceMin), run: sum(runs, w => w.deviceMin) },
        otherMin: sum(of('other'), w => w.deviceMin),
        planned: counted.length,
        done: counted.filter(p => p.workoutId && doneIds.has(p.workoutId)).length,
        unconfirmed: S.plan.filter(p => p.workoutId && (all.find(w => w.id === p.workoutId) || {}).attendance === '미확인').length
      },
      dayOf
    };
  }

  global.SportScenes = { summarizeWeek, renderSwimScene, renderBikeScene, renderRunScene, renderTreadmillScene, renderStrengthScene, renderOtherScene, renderEbikeScene, renderRestScene, renderTriathlonScene, createScenePlayer };
})(window);
