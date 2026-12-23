// 대회 화면의 그림: 시즌 길(파노라마)과 대회별 코스 장면.
// - 모두 직접 그린 장식 그림이다. 코스 지도나 실측 고도가 아니며, 공식 사이트의 사진·지도를 옮기지 않는다.
// - 장면 함수는 scenes.js의 createScenePlayer 규격({ duration, loop, staticMs, frame })을 돌려준다.
//   화면 밖 정지와 움직임 줄이기는 views.js의 mountScene이 맡는다.
// - 캐릭터는 scenes.js의 부품(SportScenes.parts)을 쓴다. 옛 scenes.js가 캐시에 남아 부품이 없으면 기존 대회 장면으로 대신한다.

const parts = () => window.SportScenes?.parts;
const f1 = v => v.toFixed(1);
const dayNum = date => Date.UTC(...date.split('-').map((v, i) => (i === 1 ? v - 1 : +v))) / 864e5;
const fromDay = n => new Date(n * 864e5).toISOString().slice(0, 10);
const boxOf = (el, minW, h) => ({ W: Math.max(minW, Math.round(el.clientWidth || minW)), H: Math.round(el.clientHeight || h) });
const text = (x, y, t, cls = '', anchor = 'start') => `<text x="${f1(x)}" y="${f1(y)}" text-anchor="${anchor}" class="rx-t ${cls}">${t}</text>`;
// 결정적 난수(다시 그려도 같은 자리)
const rnd = i => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

/* ═════════════════════ 1. 시즌 길 ═════════════════════
 * 가로축은 실제 날짜 간격에 비례한다. 확정 대회는 남은 날이 적힌 깃발, 예정은 속 빈 원, 후보는 점선 원.
 * m: { today, start, end, pins:[{ id, date, kind:'race'|'past'|'plan'|'cand', label, colors, mark, place, title }], dues:[date] } */

// 달마다 다른 땅·하늘·나무(12월=0번 자리 없이 1~12)
const GROUND = [, '#E3ECF0', '#DFE9E2', '#DDE9C6', '#CCE5B4', '#B7DDA4', '#A5D59E', '#9BD19D', '#A2D197', '#C9D492', '#E4C98C', '#E0C5A0', '#E6ECEF'];
const SKY = [, '#CFE3F1', '#D6E8F1', '#DDF0F2', '#D6EFF5', '#CBECF8', '#C2E8F8', '#BDE6F9', '#C4E8F6', '#DCEBEC', '#F2E6D6', '#E6E2DF', '#CFE1EF'];
const monthOf = n => Number(fromDay(n).slice(5, 7));

function seasonStops(s, e, table) {
  const out = [];
  for (let k = 0; k <= 8; k++) out.push(`<stop offset="${(k / 8 * 100).toFixed(1)}%" stop-color="${table[monthOf(Math.round(s + (e - s) * k / 8))]}"/>`);
  return out.join('');
}
function seasonTree(x, y, month, k) {
  const g = inner => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k.toFixed(2)})">${inner}</g>`;
  if (month === 12 || month <= 2) return g('<path d="M0 0V-5" class="rx-trunk"/><path d="M0 -25L-8 -4H8Z" class="rx-pine"/><path d="M0 -25L-4 -14.5Q0 -11.5 4 -14.5Z" class="rx-snow"/>');
  const cls = month <= 4 ? 'rx-blossom' : month <= 8 ? 'rx-leaf' : 'rx-autumn';
  return g(`<path d="M0 0V-10" class="rx-trunk"/><circle cy="-15" r="7.5" class="${cls}"/><circle cx="-5" cy="-11" r="5" class="${cls}"/><circle cx="5" cy="-11.5" r="5.4" class="${cls} hi"/>`);
}

const turbine = (x, y, k, d = 0) => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${k})"><path d="M-1.2 0L-.6 -40H.6L1.2 0Z" class="rx-tb"/><g transform="translate(0 -40)"><g class="rx-spin" style="animation-delay:${d}s"><path d="M0 0L-1.6 -5L0 -20L1.4 -5Z" class="rx-tb"/><path d="M0 0L-1.6 -5L0 -20L1.4 -5Z" class="rx-tb" transform="rotate(120)"/><path d="M0 0L-1.6 -5L0 -20L1.4 -5Z" class="rx-tb" transform="rotate(240)"/></g><circle r="1.8" class="rx-tb-hub"/></g></g>`;

// 대회 장소를 한눈에 떠올리게 하는 작은 풍경(원점 = 바닥 가운데, 폭 약 84)
const LANDMARK = {
  pool: () => `<path d="M-38 0V-22Q0 -44 38 -22V0Z" class="rx-hall"/><path d="M-38 -22Q0 -44 38 -22" class="rx-hall-roof"/>
    <rect x="-32" y="-19" width="64" height="16" rx="2" class="rx-water"/><path d="M-32 -13.5H32M-32 -8.5H32" class="rx-laneline"/>
    <path d="M-16 -19V-3M0 -19V-3M16 -19V-3" class="rx-mullion"/><circle cx="-7" cy="-11" r="2.2" class="rx-cap"/><path d="M-13 -10.6H-9.5" class="rx-splash"/>`,
  river: swim => `<path d="M-46 0Q-30 -10 -8 -8T46 -6V2H-46Z" class="rx-water"/><path d="M-30 -3h12M-4 -4h14M20 -2h12" class="rx-glint"/>
    <path d="M-40 -20H40" class="rx-deck"/><path d="M-34 -20Q-22 -40 -10 -20M-10 -20Q2 -40 14 -20M14 -20Q26 -40 38 -20" class="rx-arch"/>
    <path d="M-34 -20V-4M-10 -20V-5M14 -20V-5M38 -20V-3" class="rx-pier"/>
    ${swim ? '<circle cx="3" cy="-3" r="2.6" class="rx-cap"/><path d="M-6 -2.4H0" class="rx-splash"/><circle cx="24" cy="-3" r="2.2" class="rx-buoy"/>' : '<path d="M-46 0V-9M-43 0V-12M44 0V-10M47 0V-7" class="rx-reed"/>'}`,
  mountain: () => `<path d="M-52 0L-30 -34L-16 -16L4 -54L22 -22L34 -36L54 0Z" class="rx-mt"/><path d="M4 -54L-5 -37L1 -40L6 -34L12 -40Z" class="rx-mt-cap"/><path d="M-30 -34L-36 -25L-30 -27L-24 -24Z" class="rx-mt-cap"/>
    <path d="M-22 0Q14 -4 6 -13T-6 -24T6 -36T4 -52" class="rx-hairpin"/>`,
  sea: () => `${turbine(-26, -6, 1.05)}${turbine(4, -7, 0.85, -1.3)}<path d="M-50 0V-8Q-38 -12 -26 -8T-2 -8T22 -8T50 -8V0Z" class="rx-sea"/>
    <path d="M10 -9L50 -13V-8L10 -5Z" class="rx-wall"/><path d="M-44 -3h10M-20 -4h12M4 -2h9M28 -3h10" class="rx-glint"/>`,
  city: () => `<path d="M-40 0V-20H-28V0M-24 0V-30H-13V0M22 0V-25H33V0M35 0V-15H44V0" class="rx-bld"/>
    <path d="M-9 0V-30M15 0V-30" class="rx-gate-leg"/><rect x="-12" y="-36" width="30" height="10" rx="2" class="rx-gate"/><path d="M-9 -34h4v3h-4zM-1 -34h4v3h-4zM7 -34h4v3h-4zM-5 -31h4v3h-4zM3 -31h4v3h-4zM11 -31h4v3h-4z" class="rx-check"/>`,
  forest: () => `<path d="M-46 0Q-24 -30 0 -18T46 0Z" class="rx-hillock"/>${[[-28, -8, 1], [-13, -13, 1.2], [16, -10, 1.15], [30, -5, 0.9]].map(([x, y, k]) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M0 -24L-8 0H8Z" class="rx-pine"/></g>`).join('')}<path d="M-8 0Q6 -6 0 -12T4 -18" class="rx-hairpin"/>`,
};

export function renderPanorama(el, m) {
  const P = parts();
  if (!P) return emptyScene(el);
  const { W, H } = boxOf(el, 280, 184), id = P.uid('pano');
  const small = W < 560;
  const s = dayNum(m.start), e = Math.max(dayNum(m.end), s + 1), t0 = dayNum(m.today);
  const padL = small ? 22 : 34, padR = small ? 26 : 56;
  const X = n => padL + ((n - s) / (e - s)) * (W - padL - padR);
  const base = H - (small ? 42 : 44);
  const roadY = x => base + Math.sin(x / (small ? 46 : 92) + 0.6) * 3.2 + Math.sin(x / 31) * 1.1;

  // 하늘·산·땅
  const wave = (y0, amp, k, ph, cls) => {
    let d = `M0 ${H}`;
    for (let x = 0; x <= W + 12; x += 12) d += `L${x} ${f1(y0 - amp * (0.5 + 0.5 * Math.sin(x / k + ph)) - amp * 0.35 * Math.sin(x / (k * 0.41) + ph * 2))}`;
    return `<path d="${d}L${W + 12} ${H}Z" class="${cls}" fill="url(#${id}-g)"/>`;
  };
  let road = '';
  for (let x = -6; x <= W + 6; x += 8) road += `${road ? 'L' : 'M'}${x} ${f1(roadY(x))}`;
  const ground = `${road}L${W + 6} ${H}L-6 ${H}Z`;

  // 깃발 자리: 가까운 대회끼리는 높이를 어긋나게 둔다
  const R = small ? 12 : 15, races = m.pins.filter(p => p.kind === 'race' || p.kind === 'past').map(p => ({ ...p, x: X(dayNum(p.date)) }));
  const levels = [];
  races.forEach(p => { let l = 0; while (l < 2 && levels.some(q => q.l === l && Math.abs(q.x - p.x) < R * 2 + 3)) l++; p.l = l; levels.push(p); });
  const vw = small ? 46 : 84;
  races.forEach((p, i) => {
    const gap = Math.min(i ? p.x - races[i - 1].x : 999, i < races.length - 1 ? races[i + 1].x - p.x : 999);
    p.k = Math.min(small ? 0.62 : 1, Math.max(gap / 78, 0));
  });
  // 바짝 붙은 대회는 풍경이 겹치므로 앞 대회 것만 남긴다
  races.forEach((p, i) => { if (p.k < 0.42) p.k = i && races[i - 1].k >= 0.42 && p.x - races[i - 1].x < 30 ? 0 : 0.5; });
  const busy = x => races.some(p => p.k && Math.abs(x - p.x) < vw * p.k * 0.62) || Math.abs(x - X(t0)) < 16;
  let trees = '';
  for (let x = 10, i = 0; x < W - 6; x += small ? 21 : 30, i++) {
    const tx = x + rnd(i) * 12;
    if (busy(tx)) continue;
    trees += seasonTree(tx, roadY(tx) - 3, monthOf(Math.round(s + ((tx - padL) / (W - padL - padR)) * (e - s))), (small ? 0.62 : 0.82) + rnd(i + 40) * 0.32);
  }
  const marks = races.filter(p => p.k).map(p => `<g transform="translate(${f1(p.x)} ${f1(roadY(p.x) - 1)}) scale(${p.k.toFixed(2)})"><g class="rx-lm${p.kind === 'past' ? ' is-past' : ''}" data-lm="${p.id}">${(LANDMARK[p.place] || LANDMARK.city)(p.swim)}</g></g>`).join('');

  // 달 눈금과 대회 사이 간격
  let months = '', lastTick = -99;
  for (let n = Math.ceil(s); n <= e + 6; n++) {
    if (fromDay(n).slice(8) !== '01') continue;
    const x = X(n);
    if (x > W - 14 || x - lastTick < 26) continue;
    lastTick = x;
    months += `<path d="M${f1(x)} ${H - 15}v4" class="rx-tick"/>${text(x, H - 3.5, `${monthOf(n)}월`, 'rx-month', 'middle')}`;
  }
  const chain = [{ x: X(t0), date: m.today }, ...races.filter(p => p.kind === 'race' && p.date > m.today)];
  const gy = base + (small ? 16 : 17);
  const gaps = chain.slice(1).map((p, i) => {
    const a = chain[i], w = p.x - a.x, days = Math.round(dayNum(p.date) - dayNum(a.date));
    if (w < (small ? 25 : 30)) return '';
    const label = `${days}일`, tw = label.length * 5.2 + 5;
    const line = w > tw + 16 ? `<path d="M${f1(a.x + 5)} ${gy}H${f1((a.x + p.x) / 2 - tw / 2 - 2)}M${f1((a.x + p.x) / 2 + tw / 2 + 2)} ${gy}H${f1(p.x - 5)}" class="rx-gapline"/>` : '';
    return `${line}${text((a.x + p.x) / 2, gy + 3.6, label, 'rx-gap', 'middle')}`;
  }).join('');

  // 마감일: 길 위의 작은 마름모
  const dues = (m.dues || []).filter(d => d >= m.today && dayNum(d) <= e).map(d => { const x = X(dayNum(d)); return `<path d="M${f1(x)} ${f1(roadY(x) - 5)}l4 5-4 5-4-5z" class="rx-duemark"/>`; }).join('');
  // 예정(속 빈 원)·후보(점선 원): 확정 깃발과 헷갈리지 않게 작고 숫자가 없다
  const minor = m.pins.filter(p => (p.kind === 'plan' || p.kind === 'cand') && dayNum(p.date) <= e).map(p => {
    const x = X(dayNum(p.date)), y = roadY(x) - (small ? 17 : 21);
    return `<g transform="translate(${f1(x)} ${f1(y)})" class="rx-hit"><g class="rx-minor ${p.kind}" data-pin="${p.id}" data-x="${f1(x)}"><path d="M0 5V${small ? 16 : 20}" class="rx-pole"/><circle r="5" class="rx-dot" style="--c:${p.colors[0]}"/><title>${p.title}</title></g></g>`;
  }).join('');
  const circ = 2 * Math.PI * (R - 1.6);
  const flags = races.map(p => {
    const y = roadY(p.x), cy = y - (small ? 45 : 62) - p.l * (R * 2 + 2);
    const n = p.colors.length;
    const ring = p.colors.map((c, i) => `<circle r="${R - 1.6}" class="rx-ring" stroke="${c}" stroke-dasharray="${f1(circ / n - (n > 1 ? 2 : 0))} ${f1(circ)}" transform="rotate(${-90 + (360 / n) * i})"/>`).join('');
    return `<g transform="translate(${f1(p.x)} ${f1(cy)})" class="rx-hit">${p.date === m.today ? `<circle r="${R}" class="rx-pulse"/><circle r="${R}" class="rx-pulse b"/>` : ''}<g class="rx-flag ${p.kind}" data-pin="${p.id}" data-x="${f1(p.x)}"><path d="M0 ${R}V${f1(y - cy)}" class="rx-pole"/><circle r="${R}" class="rx-face"/>${ring}<text y="${p.mark.length > 2 ? 3.6 : 4.2}" text-anchor="middle" class="rx-days${p.mark.length > 2 ? ' long' : ''}">${p.mark}</text><title>${p.title}</title></g></g>`;
  }).join('');

  // 눈·꽃잎: 그 달이 놓인 곳에서만 흩날린다
  let bits = '';
  for (let i = 0; i < (small ? 9 : 20); i++) {
    const x = rnd(i + 5) * W, mo = monthOf(Math.round(s + ((x - padL) / (W - padL - padR)) * (e - s)));
    const cls = mo === 12 || mo <= 2 ? 'snow' : mo === 3 || mo === 4 ? 'petal' : mo >= 10 ? 'fall' : '';
    if (cls) bits += `<g transform="translate(${f1(x)} ${f1(rnd(i + 60) * 40)})"><circle r="${f1(1.3 + rnd(i + 9) * 0.9)}" class="rx-bit ${cls}" style="--t:${f1(5 + rnd(i) * 4)}s;--d:${f1(-rnd(i + 3) * 9)}s;--h:${f1(base - 30)}px"/></g>`;
  }
  const tx = X(t0);
  const svg = P.mount(el, W, H, `
    <defs><linearGradient id="${id}-s">${seasonStops(s, e, SKY)}</linearGradient><linearGradient id="${id}-g">${seasonStops(s, e, GROUND)}</linearGradient>
      <linearGradient id="${id}-v" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#fff" stop-opacity=".78"/></linearGradient>
      <clipPath id="${id}-c"><rect x="-6" y="0" width="${f1(tx + 6)}" height="${H}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#${id}-s)"/><rect width="${W}" height="${H}" fill="url(#${id}-v)"/>
    <circle cx="${f1(W * 0.62)}" cy="30" r="13" class="rx-sun"/>
    ${[[0.3, 26, 1], [0.52, 44, 0.75], [0.8, 24, 0.9]].map(([a, y, k], i) => `<g transform="translate(${f1(W * a)} ${y}) scale(${k})"><g class="rx-cloud c${i}"><ellipse rx="22" ry="6"/><ellipse cx="6" cy="-5" rx="11" ry="7"/><ellipse cx="-8" cy="-3" rx="8" ry="5.5"/></g></g>`).join('')}
    ${wave(base - 22, 30, 74, 0.7, 'rx-hill far')}${wave(base - 6, 22, 52, 2.4, 'rx-hill')}
    <path d="${ground}" fill="url(#${id}-g)"/>
    ${trees}${marks}
    <path d="${road}" class="rx-road"/><path d="${road}" class="rx-road-mid"/><path d="${road}" class="rx-road-done" clip-path="url(#${id}-c)"/>
    ${dues}${gaps}${months}${minor}
    <g transform="translate(${f1(tx)} ${f1(roadY(tx) - 1)})"><ellipse rx="9" ry="2" class="rx-shadow"/><g transform="scale(${small ? 0.72 : 0.86})">${P.runnerSide()}</g></g>
    ${text(tx, gy + 3.6, '오늘', 'rx-today', tx < 26 ? 'start' : 'middle')}
    ${flags}<g class="rx-bits">${bits}</g>`);
  const pops = [...svg.querySelectorAll('[data-pin]')].map(node => ({ node, x: Number(node.dataset.x) }));
  return {
    // 처음 한 번 오늘에서 시즌 끝까지 깃발이 차례로 선다. 그 뒤에는 CSS 움직임만 남는다
    duration: 1500, loop: false,
    frame(p) {
      const wavefront = p >= 1 ? W + 99 : padL + (W - padL) * p * 1.05;
      pops.forEach(q => q.node.classList.toggle('in', q.x <= wavefront));
    },
  };
}

function emptyScene(el) { el.innerHTML = ''; return { duration: 1, loop: false, frame() {} }; }

/* ═════════════════════ 2. 대회별 코스 장면 ═════════════════════ */

const LEG = { swim: { name: '수영', px: 44, sec: 5.5, w: 1.5 }, bike: { name: '바이크', px: 230, sec: 8.5, w: 3.4 }, run: { name: '런', px: 92, sec: 6.5, w: 2.4 } };
const kmTxt = km => (km == null ? '' : `${String(km).replace(/\.0$/, '')}km`);

/* ── 실내 풀: 정해진 바퀴 수를 실제로 오가며 센다. 낮은 칸(로그인 전 모바일·대회 목록)에서는 레인을 셋으로 줄인다 ── */
function poolScene(el, race) {
  const P = parts(), { W, H } = boxOf(el, 300, 236), id = P.uid('pool');
  const { lenM = 50, laps = 15, unitM: unit = 100 } = race.pool || {}, low = H < 210;
  const pad = 14, top = low ? 32 : 40, bot = H - (low ? 42 : 56), n = low ? 3 : 5, lane = (bot - top) / n, L = pad + 16, R = W - pad, mid = (n - 1) / 2;
  const yOf = i => top + lane * (i + 0.5);
  const size = Math.min(lane / 21, 2.2), edge = Math.max(25, 24 * size); // 칸이 커도 벽과 레인 번호를 덮지 않게
  let ropes = '', floor = '', blocks = '';
  for (let i = 0; i <= n; i++) if (i && i < n) ropes += `<path d="M${L} ${f1(top + lane * i)}H${R}" class="rx-rope"/><path d="M${L} ${f1(top + lane * i)}H${f1(L + (R - L) * 0.1)}M${f1(R - (R - L) * 0.1)} ${f1(top + lane * i)}H${R}" class="rx-rope end"/>`;
  for (let i = 0; i < n; i++) {
    floor += `<path d="M${f1(L + (R - L) * 0.04)} ${f1(yOf(i))}H${f1(R - (R - L) * 0.04)}M${f1(L + (R - L) * 0.04)} ${f1(yOf(i) - 5)}v10M${f1(R - (R - L) * 0.04)} ${f1(yOf(i) - 5)}v10" class="rx-floor"/>`;
    blocks += `<rect x="${pad}" y="${f1(yOf(i) - 7)}" width="12" height="14" rx="3" class="rx-block${i === mid ? ' on' : ''}"/>${text(pad + 6, yOf(i) + 3.8, i + 1, 'rx-blockno', 'middle')}`;
  }
  const flagX = [L + (R - L) * 0.1, R - (R - L) * 0.1];
  const pennants = flagX.map(x => `<path d="M${f1(x)} ${top - 4}V${bot + 4}" class="rx-pline"/>${Array.from({ length: low ? 5 : 10 }, (_, k) => `<path d="M${f1(x - 3)} ${f1(top + 4 + k * ((bot - top - 10) / (low ? 4 : 9)))}h6l-3 6z" class="rx-pennant${k % 2 ? ' b' : ''}"/>`).join('')}`).join('');
  let sh = '';
  for (let y = top + 8, r = 0; y < bot; y += 15, r++) sh += `M${L - 60 + (r % 2) * 24} ${f1(y)}${' q12 -4 24 0 t24 0'.repeat(Math.ceil(W / 48) + 2)}`;
  const px = i => pad + 12 + (i * (W - 2 * pad - 24)) / (laps - 1), py = H - (low ? 25 : 28);
  const pips = Array.from({ length: laps }, (_, i) => `<circle cx="${f1(px(i))}" cy="${py}" r="${low ? 5 : 6.5}" class="rx-pip"/>${(i + 1) % 5 === 0 ? text(px(i), py + (low ? 18 : 20), (i + 1) * unit >= 1000 ? `${(i + 1) * unit / 1000}km` : `${(i + 1) * unit}m`, 'rx-pipno', i === laps - 1 ? 'middle' : 'middle') : ''}`).join('');
  const others = low ? [[0, 0.9, 0.3], [2, 1.06, 0.15]] : [[0, 0.9, 0.3], [1, 1.14, 0.8], [3, 1.06, 0.15], [4, 0.84, 0.55]];
  const svg = P.mount(el, W, H, `
    <defs><clipPath id="${id}"><rect x="${L}" y="${top}" width="${R - L}" height="${f1(bot - top)}" rx="4"/></clipPath><linearGradient id="${id}-w" x2="0" y2="1"><stop offset="0" stop-color="#8FD0F2"/><stop offset="1" stop-color="#5FB4E6"/></linearGradient></defs>
    <rect width="${W}" height="${H}" class="rx-pooldeck"/>
    <rect x="${L - 4}" y="${top - 4}" width="${R - L + 8}" height="${f1(bot - top + 8)}" rx="7" class="rx-gutter"/>
    <rect x="${L}" y="${top}" width="${R - L}" height="${f1(bot - top)}" rx="4" fill="url(#${id}-w)"/>
    <g clip-path="url(#${id})"><path d="${sh}" class="rx-shimmer"/>${floor}<rect x="${L}" y="${f1(top + lane * mid)}" width="${R - L}" height="${f1(lane)}" class="rx-mylane"/></g>
    ${ropes}${pennants}${blocks}
    <g transform="translate(${L + 5} ${f1(yOf(mid))})"><ellipse rx="7" ry="13" class="fx ripple rx-rl"/></g><g transform="translate(${R - 5} ${f1(yOf(mid))})"><ellipse rx="7" ry="13" class="fx ripple rx-rr"/></g>
    ${others.map(([i]) => `<g class="rx-other" data-i="${i}"><g class="dir"><g transform="scale(${(size * 0.8).toFixed(2)})">${P.swimmerTop()}</g></g></g>`).join('')}
    <g class="rx-me"><g class="dir"><g transform="scale(${size.toFixed(2)})">${P.swimmerTop()}</g></g></g>
    ${text(pad, low ? 20 : 24, `실내 ${lenM}m 레인`, 'b')}${text(W - pad, low ? 20 : 24, `<tspan class="rx-n big">0</tspan> / ${laps}바퀴`, 'b', 'end')}
    <path d="M${f1(px(0))} ${py}H${f1(px(laps - 1))}" class="rx-pipline"/>${pips}`);
  const me = svg.querySelector('.rx-me'), nEl = svg.querySelector('.rx-n'), rl = svg.querySelector('.rx-rl'), rr = svg.querySelector('.rx-rr');
  const pipEls = [...svg.querySelectorAll('.rx-pip')], oth = [...svg.querySelectorAll('.rx-other')];
  const LEN = 1700, xa = L + edge, xb = R - edge;
  const at = (ms, len) => { const ph = ms / len, k = Math.floor(ph), f = ph - k; return { k, right: k % 2 === 0, x: k % 2 === 0 ? P.lerp(xa, xb, f) : P.lerp(xb, xa, f) }; };
  let lastK = null, lastDone = -1;
  return {
    duration: LEN * 2 * laps, loop: true, staticMs: LEN * 2 * 8.35,
    frame(p, ms) {
      const q = at((ms || 0) % (LEN * 2 * laps), LEN);
      me.setAttribute('transform', `translate(${f1(q.x)} ${f1(yOf(mid))})`);
      me.firstElementChild.setAttribute('transform', q.right ? 'scale(1 1)' : 'scale(-1 1)');
      if (lastK !== null && q.k === lastK + 1) P.burst(lastK % 2 === 0 ? rr : rl);
      lastK = q.k;
      const done = Math.floor(q.k / 2);
      if (done !== lastDone) { lastDone = done; nEl.textContent = done; pipEls.forEach((c, i) => c.setAttribute('class', `rx-pip${i < done ? ' on' : i === done ? ' now' : ''}`)); }
      oth.forEach((g, j) => {
        const [i, k, ph] = others[j], o = at((ms || 0) + ph * LEN * 2, LEN * 1.25 / k);
        g.setAttribute('transform', `translate(${f1(o.x)} ${f1(yOf(i))})`);
        g.firstElementChild.setAttribute('transform', o.right ? 'scale(1 1)' : 'scale(-1 1)');
      });
    },
  };
}

/* ── 고개 넘기: 고도 흐름을 따라 오르막은 천천히, 내리막은 빠르게 ── */
function passesScene(el, race) {
  const P = parts(), { W, H } = boxOf(el, 300, 236), id = P.uid('pass');
  const c = race.facts.profile, km = c.km, pad = 16, bot = H - 34, top = 66, maxA = 900;
  const x = k => pad + (k / km) * (W - 2 * pad), y = a => bot - (a / maxA) * (bot - top);
  const pts = c.points.map(([k, a]) => [x(k), y(a)]);
  const line = `M${pts.map(([a, b]) => `${f1(a)} ${f1(b)}`).join('L')}`;
  const altAt = kmNow => { const i = c.points.findIndex(q => q[0] >= kmNow); if (i <= 0) return c.points[0][1]; const [k0, a0] = c.points[i - 1], [k1, a1] = c.points[i]; return a0 + (a1 - a0) * ((kmNow - k0) / (k1 - k0 || 1)); };
  // 속도: 오르막일수록 느리게(보기용 흐름이며 예상 기록이 아니다)
  const N = 240, times = [0];
  for (let i = 1; i <= N; i++) { const g = (altAt((i / N) * km) - altAt(((i - 1) / N) * km)) / (km / N) / 10; times.push(times[i - 1] + 1 / P.clamp(1 - g * 0.11, 0.38, 2)); }
  const kmAt = f => { const t = f * times[N]; let i = times.findIndex(v => v >= t); if (i <= 0) i = 1; return ((i - 1 + (t - times[i - 1]) / (times[i] - times[i - 1])) / N) * km; };
  const climbs = c.climbs.map(q => {
    const seg = [[q.from, altAt(q.from)], ...c.points.filter(v => v[0] > q.from && v[0] < q.at), [q.at, altAt(q.at)]];
    return `<path d="M${seg.map(([k, a]) => `${f1(x(k))} ${f1(y(a))}`).join('L')}L${f1(x(q.at))} ${bot}L${f1(x(q.from))} ${bot}Z" class="rx-climb"/>`;
  }).join('');
  const flags = c.climbs.map(q => {
    const px = x(q.at), py = y(altAt(q.at));
    return `<g transform="translate(${f1(px)} ${f1(py)})"><g class="rx-peak" data-km="${q.at}"><path d="M0 0V-18" class="rx-pole"/><path d="M0 -18h12l-3.5 4 3.5 4H0" class="rx-pflag"/>${text(0, -35, q.name, 'b', 'middle')}${text(0, -23, `${q.alt}m`, 'rx-alt', 'middle')}</g>${q.aid ? `<g transform="translate(0 ${W < 480 ? 13 : 15})"><circle r="7" class="rx-aid"/><path d="M-2.6 -3.4h5.2l-.8 6.8h-3.6z" class="rx-cup"/></g>` : ''}</g>`;
  }).join('');
  const far = (b, amp, k, ph, cls) => { let d = `M0 ${H}`; for (let i = 0; i <= W + 10; i += 10) d += `L${i} ${f1(b - amp * Math.abs(Math.sin(i / k + ph)) - amp * 0.3 * Math.sin(i / (k * 0.3)))}`; return `<path d="${d}L${W + 10} ${H}Z" class="${cls}"/>`; };
  const ticks = [0, 25, 50, 75, km].map((k, i, a) => text(x(k), H - 14, i === a.length - 1 ? `${km}km` : `${k}`, 'rx-pipno', i === 0 ? 'start' : i === a.length - 1 ? 'end' : 'middle')).join('');
  const svg = P.mount(el, W, H, `
    <defs><linearGradient id="${id}" x2="0" y2="1"><stop offset="0" stop-color="#D5ECF6"/><stop offset=".75" stop-color="#FFF7E8"/></linearGradient><linearGradient id="${id}-m" x2="0" y2="1"><stop offset="0" stop-color="#5FA886"/><stop offset="1" stop-color="#BFE0C2"/></linearGradient>
      <clipPath id="${id}-c"><rect class="rx-clip" x="0" y="0" width="0" height="${H}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#${id})"/><circle cx="${f1(W * 0.5)}" cy="44" r="15" class="rx-sun"/>
    ${far(bot - 44, 46, 88, 0.4, 'rx-mist a')}${far(bot - 18, 40, 61, 1.9, 'rx-mist b')}
    ${[[0.15, 54, 1], [0.8, 38, 0.8]].map(([a, b, k], i) => `<g transform="translate(${f1(W * a)} ${b}) scale(${k})"><g class="rx-cloud c${i}"><ellipse rx="22" ry="6"/><ellipse cx="6" cy="-5" rx="11" ry="7"/></g></g>`).join('')}
    <path d="${line}L${f1(x(km))} ${bot}L${pad} ${bot}Z" fill="url(#${id}-m)"/>${climbs}
    <path d="${line}" class="rx-pline2"/><path d="${line}" class="rx-pline2 done" clip-path="url(#${id}-c)"/>
    <path d="M0 ${bot}H${W}V${H}H0Z" class="rx-strip"/>${ticks}${flags}
    ${text(pad, 24, `<tspan class="rx-n big">0</tspan> km`, 'b')}${text(W - pad, 24, `해발 <tspan class="rx-a big">0</tspan> m`, 'b', 'end')}
    <g class="rx-rider"><g transform="scale(.82)"><g class="bike moving">${P.bikeRider()}</g></g></g>`);
  const rider = svg.querySelector('.rx-rider'), clip = svg.querySelector('.rx-clip'), nEl = svg.querySelector('.rx-n'), aEl = svg.querySelector('.rx-a');
  const peaks = [...svg.querySelectorAll('.rx-peak')].map(g => ({ g, km: Number(g.dataset.km) }));
  const LAP = 24000;
  return {
    duration: LAP, loop: true, staticMs: LAP * 0.6,
    frame(p, ms) {
      const k = kmAt(((ms || 0) % LAP) / LAP), px = P.clamp(x(k), pad + 10, W - pad - 10);
      const deg = P.slopeDeg(pts, x(k), 5);
      rider.setAttribute('transform', `translate(${f1(px)} ${f1(y(altAt(k)) - 1)}) rotate(${f1(deg)})`);
      clip.setAttribute('width', f1(x(k)));
      nEl.textContent = k.toFixed(1); aEl.textContent = Math.round(altAt(k) / 5) * 5;
      peaks.forEach(q => q.g.classList.toggle('on', k >= q.km));
    },
  };
}

/* ── 이어 달리는 코스: 배경이 흘러가고 종목이 바뀌면 물 ↔ 길로 장면이 바뀐다 ──
 * theme: river(강변 평지) | sea(바다·방조제) | road(들판 도로) | night(밤낮으로 달리는 장거리) */
function journeyScene(el, race, theme) {
  const P = parts(), { W, H } = boxOf(el, 300, 236), id = P.uid('jr');
  const legs = race.legs?.length ? race.legs : [];
  const solo = legs.length === 1;
  const ph = legs.map(l => ({ ...LEG[l.sport], ...l, sec: solo ? 16 : LEG[l.sport].sec }));
  const total = ph.reduce((t, q) => t + q.sec, 0) || 12;
  const ribbon = legs.length ? 46 : 12, ground = H - ribbon, gy = ground - 20, hz = gy - (theme === 'sea' ? 46 : 34);
  const cx = W < 480 ? W * 0.4 : W * 0.36;
  const T = Math.max(W, 420); // 배경 한 장의 폭(이 폭마다 이어 붙인다)
  const hills = (b, amp, k, cls) => { let d = `M0 ${H}`; for (let i = 0; i <= 2 * T; i += 14) d += `L${i} ${f1(b - amp * (0.5 + 0.5 * Math.sin((2 * Math.PI * k * i) / T)) - amp * 0.3 * Math.sin((2 * Math.PI * (k + 3) * i) / T + 1))}`; return `<path d="${d}L${2 * T} ${H}Z" class="${cls}"/>`; };
  const twice = inner => `${inner}<g transform="translate(${T} 0)">${inner}</g>`;
  const month = Number((race.date || '2027-05-01').slice(5, 7));

  const midItems = {
    river: twice(`<g transform="translate(${f1(T * 0.3)} ${f1(hz + 13)}) scale(1.5)"><path d="M-46 -20H46" class="rx-deck"/><path d="M-34 -20Q-22 -38 -10 -20M-10 -20Q2 -38 14 -20M14 -20Q26 -38 38 -20" class="rx-arch"/><path d="M-34 -20V-2M-10 -20V-2M14 -20V-2M38 -20V-2" class="rx-pier"/></g>${[0.62, 0.7, 0.84, 0.95].map((a, i) => seasonTree(T * a, hz + 3, month, 0.8 + (i % 2) * 0.2)).join('')}`),
    sea: twice(`${turbine(T * 0.16, hz + 2, 1.1)}${turbine(T * 0.29, hz + 2, 0.8, -1)}${turbine(T * 0.4, hz + 2, 0.95, -2)}<g transform="translate(${f1(T * 0.68)} ${f1(hz + 2)})"><path d="M-5 0L-3 -26H3L5 0Z" class="rx-light"/><path d="M-4 -12H4" class="rx-light-band"/><circle cy="-30" r="3.4" class="rx-lamp"/></g><g transform="translate(${f1(T * 0.86)} ${f1(hz + 6)})"><g class="rx-boat"><path d="M-12 0H12L8 5H-8Z" class="rx-hull"/><path d="M0 0V-14L9 -2Z" class="rx-sail"/></g></g>`),
    road: twice(`${[0.08, 0.2, 0.44, 0.58, 0.8, 0.92].map((a, i) => seasonTree(T * a, gy - 9, month, 1 + (i % 3) * 0.18)).join('')}<g transform="translate(${f1(T * 0.32)} ${f1(gy - 8)})"><path d="M-14 0V-12L0 -21L14 -12V0Z" class="rx-house"/><path d="M-17 -11L0 -23L17 -11" class="rx-roof"/></g>`),
    night: twice(`${[0.1, 0.35, 0.6, 0.86].map((a, i) => `<g transform="translate(${f1(T * a)} ${f1(gy - 8)}) scale(${1 + (i % 2) * 0.3})"><path d="M0 -26L-9 0H9Z" class="rx-pine"/></g>`).join('')}`),
  }[theme];
  const reeds = twice(Array.from({ length: 16 }, (_, i) => { const x0 = (i + rnd(i)) * (T / 16), k = 0.8 + rnd(i + 9) * 0.5; return theme === 'sea' ? `<path d="M${f1(x0)} ${ground}l6 -9 9 1 7 8z" class="rx-rock"/>` : `<g transform="translate(${f1(x0)} ${ground + 2}) scale(${k.toFixed(2)})"><path d="M0 0Q-1 -8 -4 -13M0 0Q1 -9 2 -16M0 0Q3 -6 6 -11" class="rx-reed"/>${month >= 3 && month <= 5 ? `<circle cx="-4" cy="-13" r="2.2" class="rx-canola"/><circle cx="2" cy="-16" r="2.4" class="rx-canola"/><circle cx="6" cy="-11" r="2" class="rx-canola"/>` : ''}</g>`; }).join(''));
  const dashW = 46;
  let dash = '', buoys = '', waves = ['', '', ''];
  for (let x = 0; x < W + dashW * 2; x += dashW) dash += `M${x} ${gy + 3}h22`;
  for (let x = 0; x < W + 180; x += 90) buoys += `<g transform="translate(${x} ${f1(gy - 26)})"><g class="rs-bob" style="animation-delay:${f1(-x / 200)}s"><circle r="6" class="rx-buoy"/><path d="M-5 -1h10" class="rx-buoy-b"/></g></g>`;
  waves = waves.map((_, r) => { let d = ''; for (let x = -30; x < W + 30; x += 30) d += `M${x} ${f1(gy - 24 + r * 17)}q7.5 -6 15 0t15 0`; return `<path d="${d}" class="rx-wave w${r}"/>`; }).join('');

  // 아래 띠: 종목 거리와 바퀴 수
  const wsum = ph.reduce((t, q) => t + q.w, 0) || 1, inner = W - 28;
  let acc = 0;
  const segs = ph.map(q => { const a = 14 + (acc / wsum) * inner; acc += q.w; return { a, b: 14 + (acc / wsum) * inner }; });
  const rib = segs.map((g, i) => {
    const q = ph[i], w = g.b - g.a - 3;
    const lapTicks = q.laps > 1 ? Array.from({ length: q.laps - 1 }, (_, k) => `M${f1(g.a + (w * (k + 1)) / q.laps)} ${H - 18}v9`).join('') : '';
    return `<rect x="${f1(g.a)}" y="${H - 18}" width="${f1(w)}" height="9" rx="4.5" class="rx-seg ${q.sport}"/><rect x="${f1(g.a)}" y="${H - 18}" width="${f1(w)}" height="9" rx="4.5" class="rx-seg on ${q.sport}" clip-path="url(#${id}-r)"/>${lapTicks ? `<path d="${lapTicks}" class="rx-lapline"/>` : ''}
      ${text((g.a + g.b) / 2 - 1.5, H - 25, `${q.name} <tspan class="rx-km">${kmTxt(q.km)}</tspan>${q.laps > 1 && w > 92 ? `<tspan class="rx-lapn"> ·${q.laps}바퀴</tspan>` : ''}`, `b leg-${q.sport}`, 'middle')}`;
  }).join('');

  const sky = { river: ['#D3EDF7', '#FFFBEA'], sea: ['#BFE4F6', '#F1FAFF'], road: ['#D8EEF7', '#FDF9EC'], night: ['#CBE6F4', '#FFF3DC'] }[theme];
  const water = theme === 'river' || theme === 'sea' || legs.some(l => l.sport === 'swim');
  const svg = P.mount(el, W, H, `
    <defs><linearGradient id="${id}" x2="0" y2="1"><stop offset="0" stop-color="${sky[0]}"/><stop offset=".8" stop-color="${sky[1]}"/></linearGradient><linearGradient id="${id}-n" x2="0" y2="1"><stop offset="0" stop-color="#15264D"/><stop offset="1" stop-color="#46568F"/></linearGradient>
      <linearGradient id="${id}-w" x2="0" y2="1"><stop offset="0" stop-color="#A8D9F2"/><stop offset="1" stop-color="#4FA9DF"/></linearGradient><linearGradient id="${id}-b"><stop offset="0" stop-color="#FFE9A8" stop-opacity=".9"/><stop offset="1" stop-color="#FFE9A8" stop-opacity="0"/></linearGradient>
      <clipPath id="${id}-r"><rect class="rx-clip" x="0" y="0" width="0" height="${H}"/></clipPath></defs>
    <rect width="${W}" height="${H}" fill="url(#${id})"/>
    ${theme === 'night' ? `<g class="rx-night" opacity="0"><rect width="${W}" height="${H}" fill="url(#${id}-n)"/>${Array.from({ length: 22 }, (_, i) => `<circle cx="${f1(rnd(i) * W)}" cy="${f1(rnd(i + 30) * (hz - 20))}" r="${f1(0.8 + rnd(i + 60))}" class="rx-star"/>`).join('')}</g>` : ''}
    <circle cx="${f1(W * 0.78)}" cy="40" r="16" class="rx-sun rx-orb"/>
    ${[[0.18, 34, 1], [0.55, 24, 0.7]].map(([a, b, k], i) => `<g transform="translate(${f1(W * a)} ${b}) scale(${k})"><g class="rx-cloud c${i}"><ellipse rx="22" ry="6"/><ellipse cx="6" cy="-5" rx="11" ry="7"/></g></g>`).join('')}
    <g class="rx-far">${theme === 'sea' ? hills(hz + 3, 9, 2, 'rx-mist a') : `${hills(hz + 6, 30, 2, 'rx-mist a')}${hills(hz + 10, 18, 3, 'rx-mist b')}`}</g>
    ${water ? `<rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#${id}-w)"/><path d="${Array.from({ length: 14 }, (_, i) => `M${f1(rnd(i) * W)} ${f1(hz + 6 + rnd(i + 20) * 24)}h${f1(8 + rnd(i + 4) * 14)}`).join('')}" class="rx-glint2"/>` : `<rect y="${hz + 8}" width="${W}" height="${H}" class="rx-field"/>`}
    <g class="rx-mid">${midItems}</g>
    <g class="rx-land"><rect y="${gy - 10}" width="${W}" height="${H}" class="rx-bank ${theme}"/><rect y="${gy - 7}" width="${W}" height="20" class="rx-asphalt"/><path d="M0 ${gy - 7}H${W}M0 ${gy + 13}H${W}" class="rx-kerb"/><g class="rx-dash"><path d="${dash}" class="rx-dashline"/></g><g class="rx-front">${reeds}</g></g>
    <g class="rx-swim" opacity="0"><rect y="${gy - 34}" width="${W}" height="${H}" class="rx-open"/>${waves}<g class="rx-buoys">${buoys}</g></g>
    ${legs.length ? `<g transform="translate(${f1(cx)} ${gy + 4})"><g class="rx-act run">${`<ellipse rx="14" ry="3" class="rx-shadow"/>`}<g transform="scale(1.5)">${P.runnerSide()}</g></g><g class="rx-act bike"><ellipse rx="28" ry="3.5" class="rx-shadow"/>${theme === 'night' ? `<path d="M20 -34L118 -10V8H60Z" fill="url(#${id}-b)" class="rx-beam" opacity="0"/>` : ''}<g transform="scale(1.35)"><g class="bike moving">${P.bikeRider()}</g></g></g></g>
    <g class="rx-act swim" transform="translate(${f1(cx)} ${gy})"><g class="rx-swimmer"><g transform="scale(2.1)">${P.swimmerSide()}</g></g></g>`
    : `<g transform="translate(${f1(W / 2)} ${gy})"><path d="M0 4V-48" class="rx-pole"/><path d="M0 -48h26l-7 8 7 8H0" class="rx-pflag"/></g>`}
    <rect y="${ground}" width="${W}" height="${ribbon}" class="rx-strip"/>${rib}`);
  const $ = s => svg.querySelector(s);
  const land = $('.rx-land'), swim = $('.rx-swim'), far = $('.rx-far'), midG = $('.rx-mid'), front = $('.rx-front'), dashG = $('.rx-dash'), buoyG = $('.rx-buoys'), clip = $('.rx-clip'), sw = $('.rx-swimmer');
  const night = $('.rx-night'), beam = $('.rx-beam'), orb = $('.rx-orb');
  const act = Object.fromEntries(['swim', 'bike', 'run'].map(k => [k, $(`.rx-act.${k}`)]));
  const LAP = total * 1000;
  const startSwim = ph[0]?.sport === 'swim';
  // 정지 화면은 가운데 종목(또는 단일 종목의 중간)을 보여 준다
  const still = ph.length > 1 ? (ph[0].sec + ph[1].sec * 0.45) * 1000 : LAP * 0.42;
  return {
    duration: LAP, loop: true, staticMs: still,
    frame(p, ms) {
      const t = ((ms || 0) % LAP) / 1000;
      let i = 0, a = 0, dist = 0;
      while (i < ph.length - 1 && t >= a + ph[i].sec) { dist += ph[i].sec * ph[i].px; a += ph[i].sec; i++; }
      const q = ph[i], f = q ? (t - a) / q.sec : 0;
      if (q) dist += (t - a) * q.px;
      const onSwim = q?.sport === 'swim';
      // 물 ↔ 길 전환은 마지막 0.5초에 겹쳐 바꾼다
      const out = onSwim && ph[i + 1] ? P.clamp((t - a - (q.sec - 0.5)) / 0.5, 0, 1) : 0;
      if (startSwim) { swim.setAttribute('opacity', onSwim ? (1 - out).toFixed(2) : 0); land.setAttribute('opacity', onSwim ? out.toFixed(2) : 1); }
      Object.entries(act).forEach(([k, g]) => g?.classList.toggle('on', k === q?.sport));
      const shift = (g, k, tile) => g.setAttribute('transform', `translate(${f1(-((dist * k) % tile))} 0)`);
      shift(far, 0.05, T); shift(midG, 0.22, T); shift(front, 1, T); shift(dashG, 1, dashW); shift(buoyG, 1.3, 90);
      if (sw) sw.setAttribute('transform', `translate(0 ${f1(Math.sin((ms || 0) / 280) * 2)})`);
      if (segs[i]) clip.setAttribute('width', f1(segs[i].a + (segs[i].b - segs[i].a - 3) * f));
      if (night) { const o = P.clamp(Math.sin(f * Math.PI * 2 - 0.9) * 1.6, 0, 1); night.setAttribute('opacity', o.toFixed(2)); beam?.setAttribute('opacity', o.toFixed(2)); orb.setAttribute('transform', `translate(0 ${f1(o * 46)})`); orb.setAttribute('opacity', (1 - o).toFixed(2)); }
    },
  };
}

/* 대회 하나의 장면 고르기. race.scene이 있으면 그 장면, 없으면 종류에 맞는 기본 장면 */
export function renderStage(el, race) {
  const SS = window.SportScenes;
  if (!parts()) return SS.renderRaceScene ? SS.renderRaceScene(el, race) : SS.renderTriathlonScene(el, { decorative: true, minutes: { swim: 2, bike: 5, run: 3 } });
  const scene = race.facts?.scene;
  if (race.pool) return poolScene(el, race);
  if (scene === 'passes') return passesScene(el, race);
  if (scene === 'river' || scene === 'sea') return journeyScene(el, race, scene);
  if (race.type === 'trail' && race.legs?.length) return SS.renderRaceScene(el, race);
  if (race.type === 'granfondo' && race.legs?.length) return SS.renderRaceScene(el, race);
  if (race.type === 'brevet') return journeyScene(el, race, 'night');
  if (race.type === 'swim' || race.type === 'aquathlon' || race.type === 'triathlon') return journeyScene(el, race, 'sea');
  return journeyScene(el, race, 'road');
}
