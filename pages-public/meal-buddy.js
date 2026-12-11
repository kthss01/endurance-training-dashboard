/*
 * 민트밥(가칭) — 식단 캐릭터 인라인 SVG 컴포넌트 (외부 라이브러리·이미지·CSS 파일 없음)
 *
 * ■ 원칙
 *   - 평가(rating)에 따라 얼굴·자세(점프/엄지/앉기/배 잡기/녹아내림/유령)·장식만 바꿔 끼운다.
 *   - rating은 기록 쪽 데이터를 그대로 받는다. 이 파일은 표정을 그릴 뿐 판정하지 않는다.
 *   - 캐릭터는 "에너지 상태"만 표현한다. 체형·체중을 연상시키는 변형은 쓰지 않는다.
 *   - 색은 SVG 속성에 직접 넣는다. 이 파일 하나만 불러오면 어느 화면에서든 같은 모습으로 그려진다.
 *     대기 애니메이션 CSS는 처음 그릴 때 <style id="meal-buddy-style">로 한 번만 자동 삽입한다.
 *
 * ■ 다른 화면에 넣는 법 (dist/samples/<화면>/index.html 기준)
 *     <script src="../meal/meal-buddy.js"></script>
 *     <span class="my-buddy" style="display:block;width:48px;height:48px"></span>
 *     <script>renderMealBuddy(document.querySelector('.my-buddy'), 'good');</script>
 *   SVG는 감싸는 요소의 너비·높이를 100% 채운다. 크기는 바깥 요소에서 정한다.
 *   40px 이하로 쓸 때는 { size: 'mini' }를 주면 팔·다리·질감을 뺀 굵은 선 버전이 나온다.
 *
 * ■ API (전역 window.MealBuddy, renderMealBuddy는 window에도 있음)
 *   renderMealBuddy(el, rating, opts?)    el 안을 캐릭터 SVG로 교체, el.dataset.rating에 정규화한 상태를 남긴다.
 *   MealBuddy.mealBuddySVG(rating, opts?) SVG 문자열만 반환 (템플릿 문자열 안에 넣을 때). 결과는 '<svg class="mb ...'로 시작한다.
 *   MealBuddy.normalize(rating)           'great'|'good'|'okay'|'meh'|'bad'|'none'
 *   MealBuddy.RATINGS, STATE_LABEL        상태 목록과 한글 라벨(아주 좋음 … 미기록)
 *   MealBuddy.CONCEPTS, CONCEPT_LABEL     콘셉트 목록('bowl'|'onigiri'|'bento')과 이름
 *   MealBuddy.setDefaultConcept(name)     기본 콘셉트 바꾸기(비교용). 기본값은 DEFAULT_CONCEPT
 *
 *   rating  'great' 아주 좋음 · 'good' 좋음 · 'okay' 보통 · 'meh' 아쉬움 · 'bad' 나쁨
 *           그 밖의 값(undefined·null·오타)은 모두 'none' = 미기록(점선 유령, 나쁨과 다르게 보임).
 *   opts.props    ['gel'] | ['bottle'] | ['gel','bottle']  보급 소품을 든 자세(얼굴은 rating 그대로)
 *   opts.topping  'breakfast'  '아침 기본' 토핑(고구마·달걀·사과)을 밥 위에 올린다
 *   opts.size     'mini'  작은 아이콘용 단순화 버전(24~40px)
 *   opts.concept  'bowl' | 'onigiri' | 'bento'  콘셉트 지정(생략하면 기본 콘셉트)
 *   opts.label    aria-label 문구. 생략하면 "민트밥 좋음"처럼 자동으로 붙는다.
 *
 * ■ 움직임
 *   - prefers-reduced-motion: reduce 이면 애니메이션 없이 대표 자세만 보인다.
 *   - 조상 요소에 .motion-paused 또는 .offscreen 클래스를 붙이면 일시정지한다.
 */
(function () {
  'use strict';

  const RATINGS = ['great', 'good', 'okay', 'meh', 'bad'];
  const STATE_LABEL = { great: '아주 좋음', good: '좋음', okay: '보통', meh: '아쉬움', bad: '나쁨', none: '미기록' };
  const CONCEPTS = ['bowl', 'onigiri', 'bento'];
  const CONCEPT_LABEL = { bowl: '밥공기', onigiri: '주먹밥', bento: '도시락' };
  // 콘셉트 비교(concepts.html) 후 고른 기본 캐릭터
  const DEFAULT_CONCEPT = 'onigiri';
  let defaultConcept = DEFAULT_CONCEPT;

  const normalize = (rating) => (RATINGS.includes(rating) ? rating : 'none');

  /* ---------- 공통 색 ---------- */
  const INK = '#1F3B34';      // 외곽선 — 민트 배경·흰 카드 모두에서 형체가 보이게 진하게
  const GHOST = '#8FA69E';    // 미기록 점선
  const GHOST_INK = '#6B827A';
  const BLUSH = '#FF8FA0';
  const GOLD = '#FFC93C';
  const WATER = '#8FD3F5';

  const f = (n) => Math.round(n * 10) / 10;

  /* ---------- 작은 도형 ---------- */

  function starPoints(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${f(cx + rr * Math.cos(a))},${f(cy + rr * Math.sin(a))}`);
    }
    return pts.join(' ');
  }
  const sparkle = (cx, cy, s, delay, sw = 1.6) =>
    `<path class="mbx-spark" style="animation-delay:${delay}s" d="M${cx} ${cy - s}Q${cx} ${cy} ${cx + s} ${cy}Q${cx} ${cy} ${cx} ${cy + s}Q${cx} ${cy} ${cx - s} ${cy}Q${cx} ${cy} ${cx} ${cy - s}Z" fill="${GOLD}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  const drop = (x, y, s, sw) =>
    `<path class="mbx-sweat" d="M${x} ${y - 9 * s}C${x} ${y - 9 * s} ${x - 6 * s} ${y - 1 * s} ${x - 6 * s} ${y + 2.5 * s}a${6 * s} ${6 * s} 0 0 0 ${12 * s} 0C${x + 6 * s} ${y - 1 * s} ${x} ${y - 9 * s} ${x} ${y - 9 * s}Z" fill="${WATER}" stroke="${INK}" stroke-width="${sw}"/>`;

  // 외곽선 있는 굵은 팔다리: 진한 선 위에 색 선을 겹친다
  const limb = (d, color) =>
    `<path d="${d}" fill="none" stroke="${INK}" stroke-width="9.5" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
  const hand = (x, y, color) => `<circle cx="${f(x)}" cy="${f(y)}" r="5.4" fill="${color}" stroke="${INK}" stroke-width="2.4"/>`;

  /* ---------- '아침 기본' 토핑: 고구마·달걀·사과 ---------- */
  const TOPPING = {
    potato: (x, y, s = 1) => `<g transform="translate(${x} ${y}) rotate(-18) scale(${s})">
        <ellipse rx="9" ry="5" fill="#B0577E" stroke="${INK}" stroke-width="2"/>
        <ellipse cx="6.5" cy="0" rx="2.6" ry="3.4" fill="#F7C873"/></g>`,
    egg: (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
        <ellipse rx="6.5" ry="5.5" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>
        <circle cx="0" cy="0.5" r="2.8" fill="#FFC93C"/></g>`,
    apple: (x, y, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">
        <path d="M0 -4C-3 -6.5 -8 -5 -8 0.5C-8 5 -4 7.5 0 6C4 7.5 8 5 8 0.5C8 -5 3 -6.5 0 -4Z" fill="#E9524A" stroke="${INK}" stroke-width="2"/>
        <path d="M0 -4L1 -8" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M1.5 -7.5C4 -10 7 -9 7 -8C5 -6 3 -6.5 1.5 -7.5Z" fill="#5FB35A"/></g>`
  };
  const breakfastCluster = (x, y) => TOPPING.potato(x - 13, y + 2) + TOPPING.apple(x + 12, y + 1) + TOPPING.egg(x, y - 2);

  /* ---------- 보급 소품 ---------- */
  const PROPS = {
    gel: (x, y) => `<g>
        <rect x="${x - 3}" y="${y - 18}" width="6" height="5" rx="1" fill="#B8741A" stroke="${INK}" stroke-width="1.6"/>
        <path d="M${x - 7.5} ${y - 14}h15v19a3 3 0 0 1-3 3h-9a3 3 0 0 1-3-3z" fill="#F2A93B" stroke="${INK}" stroke-width="2"/>
        <path d="M${x - 7.5} ${y - 6}h15" stroke="#FFFFFF" stroke-width="2.6"/></g>`,
    bottle: (x, y) => `<g>
        <rect x="${x - 4}" y="${y - 23}" width="8" height="7" rx="2" fill="#2D8FD5" stroke="${INK}" stroke-width="1.8"/>
        <rect x="${x - 7.5}" y="${y - 17}" width="15" height="28" rx="5" fill="#CFEAF9" stroke="${INK}" stroke-width="2"/>
        <rect x="${x - 7.5}" y="${y - 8}" width="15" height="7" fill="#2D8FD5"/></g>`
  };

  /* ---------- 얼굴 (상태마다 눈·입이 확실히 다르게) ---------- */
  function face(st, x, y, s, ink) {
    const e = 11 * s, my = y + 9.5 * s, sw = 3.3 * s;
    const line = (d) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const blush = `<ellipse cx="${f(x - e - 6 * s)}" cy="${f(my - 1.5 * s)}" rx="${f(4.6 * s)}" ry="${f(2.8 * s)}" fill="${BLUSH}" opacity=".8"/>` +
      `<ellipse cx="${f(x + e + 6 * s)}" cy="${f(my - 1.5 * s)}" rx="${f(4.6 * s)}" ry="${f(2.8 * s)}" fill="${BLUSH}" opacity=".8"/>`;
    const dotEye = (cx, r) => `<circle cx="${f(cx)}" cy="${f(y)}" r="${f(r * s)}" fill="${ink}"/><circle cx="${f(cx + 1.2 * s)}" cy="${f(y - 1.3 * s)}" r="${f(1.2 * s)}" fill="#FFFFFF"/>`;
    switch (st) {
      case 'great':
        return `<polygon points="${starPoints(x - e, y, 6.4 * s)}" fill="${GOLD}" stroke="${ink}" stroke-width="${f(1.8 * s)}" stroke-linejoin="round"/>` +
          `<polygon points="${starPoints(x + e, y, 6.4 * s)}" fill="${GOLD}" stroke="${ink}" stroke-width="${f(1.8 * s)}" stroke-linejoin="round"/>` +
          `<path d="M${f(x - 7.5 * s)} ${f(my - 2 * s)}Q${x} ${f(my + 12 * s)} ${f(x + 7.5 * s)} ${f(my - 2 * s)}Z" fill="${ink}" stroke="${ink}" stroke-width="${f(1.5 * s)}" stroke-linejoin="round"/>` +
          `<ellipse cx="${x}" cy="${f(my + 4 * s)}" rx="${f(3.4 * s)}" ry="${f(2 * s)}" fill="#FF7F8E"/>` + blush;
      case 'good':
        return line(`M${f(x - e - 5 * s)} ${f(y + 2 * s)}Q${f(x - e)} ${f(y - 5 * s)} ${f(x - e + 5 * s)} ${f(y + 2 * s)}`) +
          line(`M${f(x + e - 5 * s)} ${f(y + 2 * s)}Q${f(x + e)} ${f(y - 5 * s)} ${f(x + e + 5 * s)} ${f(y + 2 * s)}`) +
          line(`M${f(x - 6.5 * s)} ${f(my - 1 * s)}Q${x} ${f(my + 6.5 * s)} ${f(x + 6.5 * s)} ${f(my - 1 * s)}`) + blush;
      case 'okay':
        return dotEye(x - e, 3.8) + dotEye(x + e, 3.8) + line(`M${f(x - 5.5 * s)} ${f(my + 1 * s)}H${f(x + 5.5 * s)}`);
      case 'meh':
        return line(`M${f(x - e - 5 * s)} ${f(y - 5 * s)}L${f(x - e + 4 * s)} ${f(y - 8.5 * s)}`) +
          line(`M${f(x + e - 4 * s)} ${f(y - 8.5 * s)}L${f(x + e + 5 * s)} ${f(y - 5 * s)}`) +
          dotEye(x - e, 3.2) + dotEye(x + e, 3.2) +
          line(`M${f(x - 8 * s)} ${f(my + 2 * s)}q${f(2 * s)} ${f(-3 * s)} ${f(4 * s)} 0t${f(4 * s)} 0t${f(4 * s)} 0t${f(4 * s)} 0`);
      case 'bad':
        return line(`M${f(x - e - 5 * s)} ${f(y - 1 * s)}Q${f(x - e)} ${f(y + 4 * s)} ${f(x - e + 5 * s)} ${f(y - 1 * s)}`) +
          line(`M${f(x + e - 5 * s)} ${f(y - 1 * s)}Q${f(x + e)} ${f(y + 4 * s)} ${f(x + e + 5 * s)} ${f(y - 1 * s)}`) +
          line(`M${f(x - 6.5 * s)} ${f(my + 4 * s)}Q${x} ${f(my - 3 * s)} ${f(x + 6.5 * s)} ${f(my + 4 * s)}`);
      default: // none
        return `<circle cx="${f(x - e)}" cy="${y}" r="${f(3.6 * s)}" fill="none" stroke="${ink}" stroke-width="${f(2.4 * s)}"/>` +
          `<circle cx="${f(x + e)}" cy="${y}" r="${f(3.6 * s)}" fill="none" stroke="${ink}" stroke-width="${f(2.4 * s)}"/>` +
          `<ellipse cx="${x}" cy="${f(my + 1.5 * s)}" rx="${f(2.6 * s)}" ry="${f(3 * s)}" fill="none" stroke="${ink}" stroke-width="${f(2.2 * s)}"/>`;
    }
  }

  /* ---------- 콘셉트별 몸통 ----------
   * body(p, o)  p: 색 팔레트, o: { k: 외곽선 굵기, detail: 질감 여부, dash: 점선(미기록), topping }
   * anchor      얼굴 중심, 어깨, 발, 땀방울·말풍선 위치, 미니 얼굴 위치
   */
  const ROUND = 'stroke-linejoin="round" stroke-linecap="round"';
  const strokeAttr = (o) => `stroke="${o.stroke}" stroke-width="${o.k}" ${o.dash ? `stroke-dasharray="${o.dash}"` : ''} ${ROUND}`;

  // 동그라미를 여러 개 겹친 덩어리(밥)를 하나의 외곽선으로: 진한 원(조금 크게) → 흰 원 순서로 그린다
  const blob = (circles, fill, o) =>
    (o.dash ? '' : circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${f(r + o.k / 2)}" fill="${o.stroke}"/>`).join('')) +
    circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${o.dash ? strokeAttr(o) : ''}/>`).join('');

  const CONCEPT = {
    /* A. 밥공기 — 크림색 그릇 + 아래쪽 민트 띠, 수북한 밥(알갱이 외곽), 김 모락 */
    bowl: {
      palette: {
        normal: { main: '#FFF1D6', accent: '#2FBF97', food: '#FFFFFF', grain: '#E6DDC8', limb: '#2FBF97', foot: '#FFF1D6' },
        grey: { main: '#E4E8E6', accent: '#A9B5B0', food: '#F2F4F3', grain: '#DADFDC', limb: '#A9B5B0', foot: '#E4E8E6' }
      },
      anchor: { face: [60, 75], miniFace: [60, 77], shoulders: [[24, 72], [96, 72]], feet: [14, 106], sweat: [97, 42], bubble: [94, 14], top: [60, 31], steam: true },
      body(p, o) {
        const rice = [[38, 55, 12], [49, 44, 13], [63, 40, 14], [77, 46, 13], [84, 56, 10], [60, 54, 18]];
        const grains = o.detail && !o.topping ? [[47, 42, -25], [62, 36, 10], [75, 44, 30], [40, 52, -10], [55, 49, 15], [68, 51, -20]]
          .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="1.4" transform="rotate(${r} ${x} ${y})" fill="${p.grain}"/>`).join('') : '';
        const bowl = 'M21 60H99C99 87 83 104 60 104S21 87 21 60Z';
        return `<rect x="43" y="98" width="34" height="9" rx="3.5" fill="${p.main}" ${strokeAttr(o)}/>` +
          blob(rice, p.food, o) + grains +
          `<path d="${bowl}" fill="${p.main}"/>` +
          `<path d="M29.5 89H90.5C88.5 92 86.5 94.5 83.5 97.5H36.5C33.5 94.5 31.5 92 29.5 89Z" fill="${p.accent}"/>` +
          (o.detail ? '<path d="M30 67C31 76 35 84 41 89" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".9"/>' : '') +
          `<path d="${bowl}" fill="none" ${strokeAttr(o)}/>` +
          `<rect x="17" y="56" width="86" height="9" rx="4.5" fill="${p.main}" ${strokeAttr(o)}/>`;
      },
      // 김: 밥 위로 올라가는 두 줄기
      steam: () => `<g class="mbx-steam" fill="none" stroke="#9FB3AC" stroke-width="2.6" stroke-linecap="round" opacity=".8">
          <path d="M50 24c-4-4 4-7 0-12"/><path d="M70 22c-4-4 4-7 0-12" style="animation-delay:.9s"/></g>`
    },

    /* B. 주먹밥 — 흰 세모 + 진한 김 띠, 팔은 민트(민트밥의 민트) */
    onigiri: {
      palette: {
        normal: { main: '#FFFFFF', accent: '#24413A', food: '#FFFFFF', grain: '#E8E3D6', limb: '#2FBF97', foot: '#24413A' },
        grey: { main: '#E6E9E7', accent: '#6E7C77', food: '#E6E9E7', grain: '#D6DBD8', limb: '#A9B5B0', foot: '#6E7C77' }
      },
      anchor: { face: [60, 58], miniFace: [60, 58], miniScale: 1.6, shoulders: [[27, 72], [93, 72]], feet: [13, 104], sweat: [90, 38], bubble: [94, 16], top: [60, 25] },
      body(p, o) {
        const tri = 'M60 24C68 24 73 29 77 35L102 79C107 90 100 101 87 101H33C20 101 13 90 18 79L43 35C47 29 52 24 60 24Z';
        const grains = o.detail ? [[53, 40, -30], [67, 38, 20], [42, 60, 10], [78, 56, -15], [60, 47, 0]]
          .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="2.6" ry="1.4" transform="rotate(${r} ${x} ${y})" fill="${p.grain}"/>`).join('') : '';
        return `<path d="${tri}" fill="${p.main}" ${strokeAttr(o)}/>` + grains +
          (o.detail ? `<rect x="37" y="75" width="46" height="27" rx="3.5" fill="${p.accent}" ${strokeAttr(o)}/>`
            : `<rect x="38" y="82" width="44" height="20" rx="3" fill="${p.accent}" ${strokeAttr(o)}/>`) +
          (o.detail ? '<path d="M44 80H52" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity=".35"/>' : '');
      }
    },

    /* C. 도시락 — 주황 도시락통, 위로 밥·달걀말이·브로콜리가 보인다 */
    bento: {
      palette: {
        normal: { main: '#FFAE63', accent: '#E9823F', food: '#FFFFFF', egg: '#FFD34D', green: '#3DBA7E', limb: '#FFAE63', foot: '#E9823F' },
        grey: { main: '#D3D8D6', accent: '#AAB3AF', food: '#F2F4F3', egg: '#E6E2D2', green: '#B4BEBA', limb: '#D3D8D6', foot: '#AAB3AF' }
      },
      anchor: { face: [60, 72], miniFace: [60, 72], miniScale: 1.6, shoulders: [[19, 74], [101, 74]], feet: [17, 106], sweat: [102, 40], bubble: [94, 14], top: [60, 40] },
      body(p, o) {
        const food = o.topping ? '' : blob([[34, 47, 9], [45, 43, 10], [40, 49, 9]], p.food, o) +
          `<rect x="54" y="36" width="17" height="13" rx="3.5" fill="${p.egg}" ${strokeAttr(o)}/>` +
          (o.detail ? `<path d="M58.5 37.5v10M63 37.5v10M67 37.5v10" stroke="#E8B52E" stroke-width="1.6"/>` : '') +
          `<rect x="80" y="44" width="5" height="9" fill="${p.green}" ${strokeAttr(o)}/>` +
          blob([[77, 41, 6.5], [86, 40, 6.5], [82, 35, 6.5]], p.green, o);
        const box = 'M18 62C18 54 24 50 32 50H88C96 50 102 54 102 62V90C102 98 96 104 88 104H32C24 104 18 98 18 90Z';
        return food +
          `<path d="${box}" fill="${p.main}"/>` +
          `<path d="M18 88H102V90C102 98 96 104 88 104H32C24 104 18 98 18 90Z" fill="${p.accent}"/>` +
          `<path d="${box}" fill="none" ${strokeAttr(o)}/>` +
          `<rect x="14" y="47" width="92" height="9" rx="4.5" fill="${p.accent}" ${strokeAttr(o)}/>` +
          (o.detail ? '<path d="M27 63V78" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity=".55"/>' : '');
      }
    }
  };

  /* ---------- 상태별 자세 ----------
   * dy: 몸 전체 이동(점프 -, 앉기 +), squash: 녹아내림 세로 압축, arms·feet: 팔다리 모양
   */
  const POSE = {
    great: { dy: -12, arms: 'up', feet: 'tuck', shadow: 0.55 },
    good: { dy: 0, arms: 'thumb', feet: 'stand', shadow: 1 },
    okay: { dy: 6, arms: 'rest', feet: 'sit', shadow: 1.1 },
    meh: { dy: 1, arms: 'belly', feet: 'knock', shadow: 1 },
    bad: { dy: 0, squash: 0.8, arms: 'droop', feet: 'puddle', shadow: 1.25 },
    none: { dy: -4, arms: 'none', feet: 'ghost', shadow: 0.7 }
  };
  const GROUND = 108;

  function poseTransform(pose) {
    if (pose.squash) return `translate(60 ${GROUND}) scale(1.08 ${pose.squash}) translate(-60 ${-GROUND})`;
    return pose.dy ? `translate(0 ${pose.dy})` : '';
  }
  const mapY = (pose, y) => (pose.squash ? GROUND + (y - GROUND) * pose.squash : y + pose.dy);

  function arms(kind, sh, color, pose, props) {
    if (kind === 'none') return '';
    const [[lx, ly0], [rx, ry0]] = sh;
    const ly = mapY(pose, ly0), ry = mapY(pose, ry0);
    const lxs = pose.squash ? 60 + (lx - 60) * 1.08 : lx, rxs = pose.squash ? 60 + (rx - 60) * 1.08 : rx;
    const arm = (sx, sy, cx, cy, hx, hy) => limb(`M${f(sx)} ${f(sy)}Q${f(cx)} ${f(cy)} ${f(hx)} ${f(hy)}`, color) + hand(hx, hy, color);
    if (props && props.length) {
      // 보급: 양손을 앞으로 내밀어 소품을 든다(젤은 왼손, 물병은 오른손, 하나면 오른손)
      const right = props.includes('bottle') ? 'bottle' : props[0];
      const left = props.length > 1 ? props.find((x) => x !== right) : null;
      const lh = [lxs - 12, ly + 12], rh = [rxs + 12, ry + 12];
      return limb(`M${f(lxs)} ${f(ly)}Q${f(lxs - 14)} ${f(ly)} ${f(lh[0])} ${f(lh[1])}`, color) + (left ? PROPS[left](lh[0], lh[1]) : '') + hand(lh[0], lh[1], color) +
        limb(`M${f(rxs)} ${f(ry)}Q${f(rxs + 14)} ${f(ry)} ${f(rh[0])} ${f(rh[1])}`, color) + (right ? PROPS[right](rh[0], rh[1]) : '') + hand(rh[0], rh[1], color);
    }
    switch (kind) {
      case 'up': // 만세
        return arm(lxs, ly, lxs - 14, ly - 6, lxs - 11, ly - 27) + arm(rxs, ry, rxs + 14, ry - 6, rxs + 11, ry - 27);
      case 'thumb': { // 왼팔 편하게, 오른손 엄지 척
        const hx = rxs + 12, hy = ry - 13;
        return arm(lxs, ly, lxs - 11, ly + 6, lxs - 8, ly + 18) +
          limb(`M${f(rxs)} ${f(ry)}Q${f(rxs + 14)} ${f(ry + 2)} ${f(hx)} ${f(hy)}`, color) +
          `<g class="mbx-thumb"><rect x="${f(hx - 3)}" y="${f(hy - 15)}" width="6" height="13" rx="3" fill="${color}" stroke="${INK}" stroke-width="2.4"/>` +
          `<circle cx="${f(hx)}" cy="${f(hy)}" r="6.4" fill="${color}" stroke="${INK}" stroke-width="2.4"/></g>`;
      }
      case 'rest': // 앉아서 바닥 짚기
        return arm(lxs, ly, lxs - 10, ly + 8, lxs - 8, ly + 22) + arm(rxs, ry, rxs + 10, ry + 8, rxs + 8, ry + 22);
      case 'belly': // 배 움켜쥠
        return arm(lxs, ly, lxs - 4, ly + 20, 50, ly + 19) + arm(rxs, ry, rxs + 4, ry + 20, 70, ry + 19);
      case 'droop': // 축 늘어짐
        return arm(lxs, ly, lxs - 12, ly + 12, lxs - 6, Math.min(GROUND - 3, ly + 26)) + arm(rxs, ry, rxs + 12, ry + 12, rxs + 6, Math.min(GROUND - 3, ry + 26));
      default:
        return '';
    }
  }

  function feet(kind, [dx, fy], p, pose) {
    const foot = (x, y, rx, ry, rot = 0) => `<ellipse cx="${f(x)}" cy="${f(y)}" rx="${rx}" ry="${ry}" transform="rotate(${rot} ${f(x)} ${f(y)})" fill="${p.foot}" stroke="${INK}" stroke-width="2.4"/>`;
    switch (kind) {
      case 'stand': return foot(60 - dx, fy, 8, 4.8) + foot(60 + dx, fy, 8, 4.8);
      case 'tuck': return foot(60 - dx + 3, fy + pose.dy - 1, 7, 4.5, 25) + foot(60 + dx - 3, fy + pose.dy - 1, 7, 4.5, -25);
      case 'sit': return foot(60 - dx - 9, GROUND - 2, 9.5, 5.2, -12) + foot(60 + dx + 9, GROUND - 2, 9.5, 5.2, 12);
      case 'knock': return foot(60 - dx + 4, fy, 7.5, 4.8, 18) + foot(60 + dx - 4, fy, 7.5, 4.8, -18);
      default: return '';
    }
  }

  // 녹아내림: 몸 아래로 퍼진 웅덩이 + 흘러내린 방울
  const puddle = (p) => `<path d="M14 109C14 102 30 100 60 100S106 102 106 109C106 114 86 115 60 115S14 114 14 109Z" fill="${p.main}" stroke="${INK}" stroke-width="2.6"/>` +
    `<path d="M24 108c0-4 3-6 3-10" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round" opacity=".5"/>`;
  // 유령 꼬리(미기록)
  const ghostHem = (o) => `<path d="M34 104q4.3 9 8.6 0t8.6 0t8.6 0t8.6 0t8.6 0t8.6 0" fill="#FFFFFF" ${strokeAttr(o)}/>`;
  const bubble = ([x, y], big) => `<g class="mbx-bubble">
      <path d="M${x - 13} ${y - 10}h${big ? 30 : 26}a10 10 0 0 1 0 ${big ? 22 : 20}h-${big ? 15 : 13}l-7 7l1-7.4a10 10 0 0 1 -9 -${big ? 21.6 : 19.6}Z" fill="#FFFFFF" stroke="${GHOST}" stroke-width="2.2" stroke-dasharray="4 3"/>
      <text x="${x + (big ? 2 : 0)}" y="${y + (big ? 7 : 6)}" text-anchor="middle" font-family="DM Sans, Noto Sans KR, sans-serif" font-weight="700" font-size="${big ? 19 : 16}" fill="${GHOST_INK}">?</text></g>`;
  const battery = () => `<g class="mbx-batt">
      <rect x="84" y="8" width="22" height="12" rx="3" fill="#FFFFFF" stroke="#6E7C77" stroke-width="2"/>
      <rect x="106" y="11.5" width="3" height="5" rx="1" fill="#6E7C77"/>
      <rect class="mbx-batt-level" x="87" y="11" width="5" height="6" rx="1" fill="#E5484D"/></g>`;

  /* ---------- 애니메이션 CSS (한 번만 삽입) ---------- */
  const STYLE = `
.mb{display:block;width:100%;height:100%;overflow:visible}
.mb .mbx-move,.mb .mbx-spark,.mb .mbx-sweat,.mb .mbx-bubble,.mb .mbx-steam path,.mb .mbx-thumb{transform-box:view-box;transform-origin:60px 108px}
.mb--great .mbx-move{animation:mbx-hop 1.6s cubic-bezier(.3,0,.4,1) infinite}
.mb--great .mbx-spark{transform-box:fill-box;transform-origin:center;animation:mbx-twinkle 1.6s ease-in-out infinite}
.mb--good .mbx-move{animation:mbx-sway 3.2s ease-in-out infinite}
.mb--good .mbx-thumb{transform-box:fill-box;transform-origin:50% 80%;animation:mbx-thumb 3.2s ease-in-out infinite}
.mb--okay .mbx-move{animation:mbx-breathe 4s ease-in-out infinite}
.mb--meh .mbx-move{animation:mbx-shiver 2.6s ease-in-out infinite}
.mb--meh .mbx-sweat{animation:mbx-drip 2.6s ease-in infinite}
.mb--bad .mbx-move{animation:mbx-melt 4.8s ease-in-out infinite}
.mb--bad .mbx-batt-level{animation:mbx-blink 2.4s steps(1) infinite}
.mb--none .mbx-move{animation:mbx-float 3.4s ease-in-out infinite}
.mb--none .mbx-bubble{animation:mbx-float 3.4s ease-in-out infinite reverse}
.mb .mbx-steam path{animation:mbx-steam 2.6s ease-in-out infinite}
@keyframes mbx-hop{0%,100%{transform:translateY(0)}45%{transform:translateY(-6px)}85%{transform:translateY(1px) scale(1.03,.97)}}
@keyframes mbx-twinkle{0%,100%{opacity:.35;transform:scale(.6)}50%{opacity:1;transform:scale(1.1)}}
@keyframes mbx-sway{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
@keyframes mbx-thumb{0%,70%,100%{transform:rotate(0)}80%{transform:rotate(-12deg)}90%{transform:rotate(6deg)}}
@keyframes mbx-breathe{0%,100%{transform:scale(1,1)}50%{transform:scale(1.01,1.025)}}
@keyframes mbx-shiver{0%,60%,100%{transform:translateX(0)}65%{transform:translateX(-1.2px)}70%{transform:translateX(1.2px)}75%{transform:translateX(-1px)}80%{transform:translateX(0)}}
@keyframes mbx-drip{0%{transform:translateY(-3px);opacity:0}20%,75%{opacity:1}100%{transform:translateY(9px);opacity:0}}
@keyframes mbx-melt{0%,100%{transform:scale(1,1)}50%{transform:scale(1.02,.96)}}
@keyframes mbx-blink{0%,60%{opacity:1}61%,100%{opacity:.2}}
@keyframes mbx-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes mbx-steam{0%{transform:translateY(4px);opacity:0}40%{opacity:.9}100%{transform:translateY(-6px);opacity:0}}
.motion-paused .mb *,.offscreen .mb *{animation-play-state:paused!important}
@media (prefers-reduced-motion:reduce){.mb *{animation:none!important}.mb .mbx-spark{opacity:1}}`;
  function ensureStyle() {
    if (typeof document === 'undefined' || document.getElementById('meal-buddy-style')) return;
    const st = document.createElement('style');
    st.id = 'meal-buddy-style';
    st.textContent = STYLE;
    (document.head || document.documentElement).appendChild(st);
  }

  /**
   * 캐릭터 SVG 문자열을 만든다.
   * @param {string} rating great | good | okay | meh | bad (그 외 값은 미기록)
   * @param {{props?: string[], topping?: 'breakfast', size?: 'mini', concept?: string, label?: string}} opts
   */
  function mealBuddySVG(rating, opts = {}) {
    ensureStyle();
    const st = normalize(rating);
    const cname = CONCEPTS.includes(opts.concept) ? opts.concept : defaultConcept;
    const C = CONCEPT[cname];
    const mini = opts.size === 'mini';
    const props = (opts.props || []).filter((p) => PROPS[p]);
    const topping = opts.topping === 'breakfast' && st !== 'none';
    const pose = { ...POSE[st] };
    if (mini) { pose.dy = Math.round(pose.dy * 0.6); }

    const ghost = st === 'none';
    const p = st === 'bad' ? C.palette.grey : C.palette.normal;
    const o = ghost
      ? { k: mini ? 5 : 3, stroke: GHOST, dash: mini ? '7 5' : '5 4', detail: false, topping: false }
      : { k: mini ? 5.5 : 3.2, stroke: INK, dash: '', detail: !mini, topping };
    const bodyP = ghost ? { ...p, main: '#FFFFFF', accent: '#FFFFFF', food: '#FFFFFF', egg: '#FFFFFF', green: '#FFFFFF', leaf: '#FFFFFF', foot: '#FFFFFF' } : p;

    const A = C.anchor;
    const [fx, fy] = mini ? A.miniFace : A.face;
    const faceSvg = face(st, fx, fy, mini ? (A.miniScale || 1.45) : 1, ghost ? GHOST_INK : INK);
    const top = topping ? breakfastCluster(A.top[0], A.top[1] + (cname === 'onigiri' ? 2 : 0)) : '';
    const steam = C.steam && !mini && !ghost && st !== 'bad' && st !== 'meh' ? C.steam() : '';

    const shadowRx = f(30 * pose.shadow);
    const shadow = st === 'bad' ? '' : `<ellipse cx="60" cy="${GROUND + 3}" rx="${shadowRx}" ry="${f(4 * Math.min(1, pose.shadow))}" fill="rgba(15,61,51,${ghost ? 0.06 : 0.13})"/>`;

    let fx_ = '';
    if (st === 'great') fx_ = mini ? sparkle(101, 16, 11, 0, 2.6) : sparkle(30, 10, 6.5, 0) + sparkle(92, 8, 5.5, 0.5) + sparkle(112, 84, 5, 1);
    if (st === 'meh') fx_ = mini ? drop(A.sweat[0] + 6, A.sweat[1] + 2, 1.5, 2.6) : drop(A.sweat[0], A.sweat[1] + pose.dy, 1, 2);
    if (st === 'bad' && !mini) fx_ = battery();
    if (ghost) fx_ = bubble(mini ? [92, 16] : A.bubble, mini);

    const body = `<g transform="${poseTransform(pose)}">${C.body(bodyP, o)}${top}<g>${faceSvg}</g></g>`;
    const limbs = mini || ghost ? '' : arms(pose.arms, A.shoulders, p.limb, pose, props);
    const legs = mini ? '' : feet(pose.feet, A.feet, p, pose);
    const under = st === 'bad' ? puddle(p) : ghost ? ghostHem(o) : '';

    const label = opts.label || `민트밥 ${STATE_LABEL[st]}${props.length ? ' · 보급 소품을 든 모습' : ''}${topping ? ' · 아침 기본 토핑' : ''}`;
    const cls = `mb mb--${st} mb--${cname}${mini ? ' mb--mini' : ''}${props.length ? ' mb--holding' : ''}`;
    return `<svg class="${cls}" viewBox="0 0 120 120" role="img" aria-label="${label}" focusable="false">` +
      `${shadow}${steam}<g class="mbx-move"${ghost ? ' opacity=".82"' : ''}>${under}${legs}${body}${limbs}</g>${fx_}</svg>`;
  }

  /** el 안을 캐릭터로 채운다. 같은 el에 다시 호출하면 표정만 바뀐 SVG로 교체된다. */
  function renderMealBuddy(el, rating, opts) {
    el.innerHTML = mealBuddySVG(rating, opts);
    el.dataset.rating = normalize(rating);
    return el;
  }

  function setDefaultConcept(name) {
    if (CONCEPTS.includes(name)) defaultConcept = name;
    return defaultConcept;
  }

  window.MealBuddy = { RATINGS, STATE_LABEL, CONCEPTS, CONCEPT_LABEL, DEFAULT_CONCEPT, normalize, mealBuddySVG, renderMealBuddy, setDefaultConcept };
  window.renderMealBuddy = renderMealBuddy;
})();
