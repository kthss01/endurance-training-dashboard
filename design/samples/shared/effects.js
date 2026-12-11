/* 디자인 샘플 공통 이펙트 — 전역 FX 객체
 * docs/DESIGN.md 8장 모션 원칙: 의미 있는 움직임만, 짧게, transform/opacity 위주,
 * prefers-reduced-motion이면 모든 효과를 건너뛰고 즉시 최종 상태로 둔다.
 * 사용: <link rel="stylesheet" href="../shared/effects.css"> + <script src="../shared/effects.js">
 */
(function () {
  'use strict';

  const root = document.documentElement;
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let forced = null; // 데모 토글용 강제값(null이면 시스템 설정을 따름)

  const reduced = () => (forced !== null ? forced : mq.matches);
  const syncClass = () => root.classList.toggle('fx-reduced', reduced());
  syncClass();
  mq.addEventListener('change', syncClass);

  // 선택자 문자열·요소·NodeList를 모두 요소 배열로
  function toEls(target, scope) {
    if (!target) return [];
    if (typeof target === 'string') return [...(scope || document).querySelectorAll(target)];
    if (target instanceof Element) return [target];
    return [...target];
  }

  // 화면 안에 일부라도 보이는지
  function inViewport(el) {
    const r = el.getBoundingClientRect();
    return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && (r.width || r.height);
  }

  // CSS 변수 이름('swim')이나 색 문자열을 실제 색으로
  function cssColor(c) {
    if (!c) return null;
    if (/^(#|rgb|hsl|color)/.test(c)) return c;
    const name = c.startsWith('--') ? c : `--${c}`;
    return getComputedStyle(root).getPropertyValue(name).trim() || c;
  }
  const SPORT_COLORS = ['swim', 'bike', 'run', 'mint', 'other'];

  // 효과용 겹 레이어(요소 내용은 자르지 않고 레이어 안에서만 자른다)
  function ensureLayer(el, cls) {
    let layer = el.querySelector(`:scope > .${cls}`);
    if (!layer) {
      if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
      layer = document.createElement('span');
      layer.className = `fx-layer ${cls}`;
      layer.setAttribute('aria-hidden', 'true');
      el.appendChild(layer);
    }
    return layer;
  }

  // 한 번만 재생하는 클래스 애니메이션(다시 부르면 처음부터)
  function replayClass(el, cls, onEnd) {
    el.classList.remove(cls);
    void el.getBoundingClientRect();
    el.classList.add(cls);
    const end = (e) => {
      if (e.target !== el) return;
      el.classList.remove(cls);
      el.removeEventListener('animationend', end);
      if (onEnd) onEnd();
    };
    el.addEventListener('animationend', end);
  }

  // 화면에 들어올 때 한 번 실행
  function onceVisible(el, fn, threshold = 0.3) {
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const io = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting)) { io.disconnect(); fn(); }
    }, { threshold });
    io.observe(el);
  }

  /* ── 1. celebrate: 종목 색 컨페티/반짝이 폭발 ───────────────────────── */
  const confetti = { canvas: null, ctx: null, parts: [], rings: [], raf: 0, last: 0, dpr: 1 };

  function sizeCanvas() {
    const c = confetti.canvas;
    confetti.dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(innerWidth * confetti.dpr);
    c.height = Math.round(innerHeight * confetti.dpr);
  }
  function stopConfetti() {
    cancelAnimationFrame(confetti.raf);
    confetti.raf = 0;
    confetti.parts = [];
    confetti.rings = [];
    if (confetti.canvas) {
      confetti.canvas.remove();
      removeEventListener('resize', sizeCanvas);
    }
    confetti.canvas = confetti.ctx = null;
  }
  function star(ctx, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.32 : r;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
  }
  function tick(now) {
    const ctx = confetti.ctx;
    const dt = Math.min(32, now - confetti.last) / 16.67; // 60fps 기준 배율
    confetti.last = now;
    ctx.setTransform(confetti.dpr, 0, 0, confetti.dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);

    confetti.rings = confetti.rings.filter((g) => {
      const k = (now - g.t0) / 420;
      if (k >= 1) return false;
      ctx.globalAlpha = (1 - k) * 0.55;
      ctx.strokeStyle = g.color;
      ctx.lineWidth = 3 * (1 - k) + 0.5;
      ctx.beginPath();
      ctx.arc(g.x, g.y, 8 + g.r * (1 - Math.pow(1 - k, 3)), 0, Math.PI * 2);
      ctx.stroke();
      return true;
    });

    confetti.parts = confetti.parts.filter((p) => {
      const age = now - p.t0;
      if (age >= p.life) return false;
      p.vx *= Math.pow(0.965, dt);
      p.vy = p.vy * Math.pow(0.965, dt) + p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const k = age / p.life;
      ctx.globalAlpha = k > 0.65 ? (1 - k) / 0.35 : 1;
      ctx.fillStyle = p.color;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      if (p.kind === 'star') {
        star(ctx, p.size * (0.7 + 0.3 * Math.sin(age / 60)));
      } else {
        ctx.scale(1, Math.cos(p.rot * 2.2)); // 종이가 뒤집히는 느낌
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      }
      ctx.restore();
      return true;
    });
    ctx.globalAlpha = 1;

    if (confetti.parts.length || confetti.rings.length) confetti.raf = requestAnimationFrame(tick);
    else stopConfetti();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) stopConfetti(); });

  function celebrate(el, opts = {}) {
    if (reduced() || !el || !inViewport(el)) return;
    const small = opts.size === 'small';
    const colors = (opts.colors || SPORT_COLORS).map(cssColor);
    const r = el.getBoundingClientRect();
    const x = opts.x != null ? opts.x : r.left + r.width / 2;
    const y = opts.y != null ? opts.y : r.top + r.height / 2;
    const count = opts.count || (small ? 26 : 70);
    const power = small ? 0.6 : 1;

    if (!confetti.canvas) {
      const c = document.createElement('canvas');
      c.className = 'fx-canvas';
      c.setAttribute('aria-hidden', 'true');
      document.body.appendChild(c);
      confetti.canvas = c;
      confetti.ctx = c.getContext('2d');
      sizeCanvas();
      addEventListener('resize', sizeCanvas);
    }
    const now = performance.now();
    confetti.rings.push({ x, y, r: (small ? 34 : 64), color: colors[0], t0: now });
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.5;
      const sp = (3 + Math.random() * 8) * power;
      confetti.parts.push({
        kind: Math.random() < 0.28 ? 'star' : 'paper',
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 1.5 * power,
        g: 0.22 + Math.random() * 0.1,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 0.4,
        size: (small ? 5 : 7) + Math.random() * 4,
        color: colors[i % colors.length],
        t0: now,
        life: 800 + Math.random() * 380 // 1.2초 이내
      });
    }
    if (!confetti.raf) {
      confetti.last = now;
      confetti.raf = requestAnimationFrame(tick);
    }
  }

  /* ── 2. countUp: 숫자 카운트업(일반/오도미터) ───────────────────────── */
  const counting = new WeakMap();

  function countUp(el, to, opts = {}) {
    if (!el) return;
    const { duration = 800, from = 0, decimals = 0, html = false, odometer = false } = opts;
    const format = opts.format || ((v) => v.toLocaleString('ko-KR', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }));
    const write = (v) => { if (html) el.innerHTML = format(v); else el.textContent = format(v); };
    cancelAnimationFrame(counting.get(el) || 0);
    el.classList.add('fx-count');

    if (reduced() || duration <= 0) { write(to); return; }
    if (odometer && !html) { odometerRoll(el, format(to), duration); return; }

    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / duration);
      const e = 1 - Math.pow(1 - k, 4);
      write(k < 1 ? from + (to - from) * e : to);
      if (k < 1) counting.set(el, requestAnimationFrame(step));
      else replayClass(el, 'fx-count-pop');
    };
    counting.set(el, requestAnimationFrame(step));
  }

  // 자릿수마다 0~9 띠를 세로로 굴린다(transform만 사용). 끝나면 일반 글자로 되돌린다.
  function odometerRoll(el, text, duration) {
    el.setAttribute('aria-label', text);
    const digits = [...text];
    el.innerHTML = digits.map((ch, i) => {
      if (!/\d/.test(ch)) return `<span class="fx-odo-ch" aria-hidden="true">${ch}</span>`;
      const strip = Array.from({ length: 20 }, (_, n) => `<span>${n % 10}</span>`).join('');
      return `<span class="fx-odo-col" aria-hidden="true"><span class="fx-odo-strip" style="--d:${+ch + 10};transition-duration:${duration * (0.6 + 0.4 * (i + 1) / digits.length)}ms">${strip}</span></span>`;
    }).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('fx-odo-go')));
    setTimeout(() => {
      el.classList.remove('fx-odo-go');
      el.removeAttribute('aria-label');
      el.textContent = text;
      replayClass(el, 'fx-count-pop');
    }, duration + 60);
  }

  /* ── 3. reveal: 스크롤 진입 시 순차 등장 ───────────────────────────── */
  function reveal(target, opts = {}) {
    const els = toEls(target, opts.scope);
    const { stagger = 70, threshold = 0.12, y } = opts;
    els.forEach((el) => {
      el.classList.add('fx-reveal');
      if (y != null) el.style.setProperty('--fx-y', `${y}px`);
    });
    if (reduced() || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('fx-in'));
      return { disconnect() {} };
    }
    const io = new IntersectionObserver((entries) => {
      let i = 0;
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        en.target.style.setProperty('--fx-delay', `${Math.min(i++, 8) * stagger}ms`);
        en.target.classList.add('fx-in');
        io.unobserve(en.target);
      });
    }, { threshold, rootMargin: '0px 0px -6% 0px' });
    els.forEach((el) => io.observe(el));
    return io;
  }

  /* ── 4. shine: 카드/배지 위를 지나가는 빛 줄기 ─────────────────────── */
  function shine(target, opts = {}) {
    toEls(target).forEach((el) => {
      if (reduced()) return;
      const play = () => {
        if (reduced()) return;
        if (el instanceof SVGGraphicsElement && el.ownerSVGElement) { svgShine(el); return; }
        const layer = ensureLayer(el, 'fx-shine-layer');
        replayClass(layer, 'fx-go');
      };
      const start = () => setTimeout(play, opts.delay || 0);
      if (opts.when === 'now') start();
      else onceVisible(el, start, 0.6);
    });
  }

  // SVG 도형용 빛 줄기: 같은 모양으로 자른 그라디언트 막대를 가로로 지나가게 한다
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let svgUid = 0;
  function svgEl(tag, attrs, parent) {
    const n = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
    if (parent) parent.appendChild(n);
    return n;
  }
  function svgShine(el) {
    const bb = el.getBBox();
    if (!bb.width) return;
    const id = `fx-shine-${++svgUid}`;
    const g = svgEl('g', { 'clip-path': `url(#${id}-c)`, 'aria-hidden': 'true', 'pointer-events': 'none' });
    const defs = svgEl('defs', {}, g);
    const grad = svgEl('linearGradient', { id: `${id}-g` }, defs);
    [[0, 0], [0.5, 0.8], [1, 0]].forEach(([o, a]) => svgEl('stop', { offset: o, 'stop-color': '#fff', 'stop-opacity': a }, grad));
    const clip = svgEl('clipPath', { id: `${id}-c` }, defs);
    const shape = el.cloneNode(false);
    shape.removeAttribute('id');
    clip.appendChild(shape);
    const w = bb.width * 0.45;
    const beam = svgEl('rect', { class: 'fx-svg-beam', x: bb.x - w, y: bb.y, width: w, height: bb.height, fill: `url(#${id}-g)` }, g);
    beam.style.setProperty('--fx-dx', `${bb.width + w}px`);
    el.parentNode.insertBefore(g, el.nextSibling);
    beam.addEventListener('animationend', () => g.remove());
    setTimeout(() => g.remove(), 1500);
  }

  /* ── 5. ripple: 클릭 지점 물결(수영은 물방울) ─────────────────────── */
  function ripple(el, event, opts = {}) {
    if (reduced() || !el) return;
    const layer = ensureLayer(el, 'fx-ripple-layer');
    const r = el.getBoundingClientRect();
    const keyboard = !event || (event.detail === 0 && event.clientX === 0);
    const x = keyboard ? r.width / 2 : event.clientX - r.left;
    const y = keyboard ? r.height / 2 : event.clientY - r.top;
    const size = 2 * Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
    const drop = opts.drop != null ? opts.drop : !!el.closest('.sp-swim, [data-sport="swim"], .swim');
    const span = document.createElement('span');
    span.className = `fx-ripple${drop ? ' fx-ripple-drop' : ''}`;
    span.style.cssText = `left:${x}px;top:${y}px;width:${drop ? Math.min(size, 120) : size}px;height:${drop ? Math.min(size, 120) : size}px`;
    if (opts.color) span.style.setProperty('--fx-ripple', cssColor(opts.color));
    if (drop) span.innerHTML = '<i></i><i></i><b></b>';
    layer.appendChild(span);
    setTimeout(() => span.remove(), 900);
  }

  // 위임 방식: 컨테이너 하나에 걸어 두면 다시 그린 요소에도 동작
  function bindRipple(container, selector, opts) {
    const box = typeof container === 'string' ? document.querySelector(container) : container;
    if (!box) return;
    box.addEventListener('click', (e) => {
      const t = e.target.closest(selector);
      if (t && box.contains(t) && !t.matches('[aria-disabled="true"], :disabled')) ripple(t, e, opts);
    });
  }

  /* ── 6. glowRing: 100% 도달 시 발광 펄스 1회 ──────────────────────── */
  function glowRing(el, opts = {}) {
    if (reduced() || !el) return;
    if (el instanceof SVGGeometryElement) {
      // SVG 링: 같은 모양을 굵게 복제해 투명도·크기만 움직인다(필터 미사용)
      const cs = getComputedStyle(el);
      const halo = el.cloneNode(false);
      halo.removeAttribute('id');
      halo.removeAttribute('class');
      halo.classList.add('fx-glow-halo');
      halo.style.stroke = cssColor(opts.color) || cs.stroke;
      halo.style.strokeWidth = (parseFloat(cs.strokeWidth) || 4) * 1.9;
      halo.style.strokeDashoffset = cs.strokeDashoffset;
      halo.style.transition = 'none';
      halo.setAttribute('aria-hidden', 'true');
      el.parentNode.insertBefore(halo, el);
      halo.addEventListener('animationend', () => halo.remove());
      setTimeout(() => halo.remove(), 2000);
      return;
    }
    const layer = ensureLayer(el, 'fx-glow-layer');
    layer.style.setProperty('--fx-glow', cssColor(opts.color) || cssColor('mint'));
    replayClass(layer, 'fx-go');
  }

  /* ── 7. tilt: 데스크톱 hover 시 약한 3D 기울기 ───────────────────── */
  function tilt(target, opts = {}) {
    const max = opts.max || 4;
    const cleanups = toEls(target).map((el) => {
      if (!finePointer.matches) return () => {};
      let raf = 0, px = 0.5, py = 0.5;
      const apply = () => {
        raf = 0;
        if (reduced()) { el.style.transform = ''; return; }
        el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * 2 * max}deg) rotateY(${(px - 0.5) * 2 * max}deg) translateZ(0)`;
        el.style.setProperty('--fx-tx', `${px * 100}%`);
        el.style.setProperty('--fx-ty', `${py * 100}%`);
      };
      const move = (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        px = (e.clientX - r.left) / r.width;
        py = (e.clientY - r.top) / r.height;
        el.classList.add('fx-tilting');
        if (!raf) raf = requestAnimationFrame(apply);
      };
      const leave = () => {
        cancelAnimationFrame(raf); raf = 0;
        el.classList.remove('fx-tilting');
        el.style.transform = '';
      };
      el.classList.add('fx-tilt');
      el.addEventListener('pointermove', move);
      el.addEventListener('pointerleave', leave);
      return () => { leave(); el.classList.remove('fx-tilt'); el.removeEventListener('pointermove', move); el.removeEventListener('pointerleave', leave); };
    });
    return () => cleanups.forEach((f) => f());
  }

  /* ── 8. 상시 장식(.fx-wave-bg, .fx-now) — 화면 밖이면 멈추고, 물결은 스크롤 패럴랙스 ── */
  const watched = new WeakSet();
  const visibleWaves = new Set();
  const pauseIO = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      en.target.classList.toggle('fx-paused', !en.isIntersecting);
      if (en.target.classList.contains('fx-wave-bg')) {
        if (en.isIntersecting) visibleWaves.add(en.target); else visibleWaves.delete(en.target);
      }
    });
    queueParallax();
  }) : null;

  let parRaf = 0;
  function queueParallax() { if (!parRaf) parRaf = requestAnimationFrame(parallax); }
  function parallax() {
    parRaf = 0;
    if (reduced()) return;
    visibleWaves.forEach((el) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--fx-par', `${(r.top + r.height / 2 - innerHeight / 2) * -0.06}px`);
    });
  }
  addEventListener('scroll', () => { if (visibleWaves.size) queueParallax(); }, { passive: true });

  function watch(scope) {
    if (!pauseIO) return;
    (scope || document).querySelectorAll('.fx-wave-bg, .fx-now').forEach((el) => {
      if (watched.has(el)) return;
      watched.add(el);
      pauseIO.observe(el);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => watch());
  else watch();

  /* ── 9. 샘플 간 이동: View Transitions(지원 브라우저만, CSS @view-transition) ── */
  // 데모 토글로 줄임 모드를 강제했을 때도 전환을 건너뛴다
  addEventListener('pageswap', (e) => { if (reduced() && e.viewTransition) e.viewTransition.skipTransition(); });
  addEventListener('pagereveal', (e) => { if (reduced() && e.viewTransition) e.viewTransition.skipTransition(); });

  window.FX = {
    celebrate, countUp, reveal, shine, ripple, bindRipple, glowRing, tilt, watch,
    reduced,
    // 데모용: true/false로 강제, null이면 시스템 설정으로 복귀
    setReducedMotion(v) { forced = v; syncClass(); if (v) stopConfetti(); },
    viewTransitions: 'onpagereveal' in window
  };
})();
