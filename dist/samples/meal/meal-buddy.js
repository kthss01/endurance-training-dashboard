/*
 * 민트밥(가칭) — 식단 캐릭터 인라인 SVG 컴포넌트 (외부 라이브러리·이미지 없음)
 *
 * ■ 원칙
 *   - 몸통(밥그릇 + 밥)은 공통이고, 평가(rating)에 따라 얼굴·팔·장식만 바꿔 끼운다.
 *   - rating은 기록 쪽 데이터를 그대로 받는다. 이 파일은 표정을 그릴 뿐 판정하지 않는다.
 *   - 캐릭터는 "에너지 상태"만 표현한다. 체형·체중을 연상시키는 변형은 쓰지 않는다.
 *
 * ■ 다른 화면에 넣는 법 (dist/samples/<화면>/index.html 기준)
 *     <link rel="stylesheet" href="../shared/tokens.css">
 *     <link rel="stylesheet" href="../meal/meal-buddy.css">
 *     <script src="../meal/meal-buddy.js"></script>
 *     <span class="my-buddy" style="display:block;width:48px;height:48px"></span>
 *     <script>renderMealBuddy(document.querySelector('.my-buddy'), 'good');</script>
 *   SVG는 감싸는 요소의 너비·높이를 100% 채우므로 크기는 바깥 요소에서 정한다(24~120px 권장).
 *
 * ■ API (전역 window.MealBuddy, renderMealBuddy는 window에도 있음)
 *   renderMealBuddy(el, rating, opts?)  el 안을 캐릭터 SVG로 교체, el.dataset.rating에 정규화한 상태를 남긴다.
 *                                       같은 el에 다시 부르면 표정만 바뀐 SVG로 바뀐다.
 *   MealBuddy.mealBuddySVG(rating, opts?) SVG 문자열만 반환 (템플릿 문자열 안에 넣을 때)
 *   MealBuddy.normalize(rating)           'great'|'good'|'okay'|'meh'|'bad'|'none'
 *   MealBuddy.RATINGS, MealBuddy.STATE_LABEL  상태 목록과 한글 라벨(아주 좋음 … 미기록)
 *
 *   rating  'great' 아주 좋음 · 'good' 좋음 · 'okay' 보통 · 'meh' 아쉬움 · 'bad' 나쁨
 *           그 밖의 값(undefined·null·오타)은 모두 'none' = 미기록 표정(나쁨과 다르게 반투명 + 물음표).
 *   opts.props  ['gel'] | ['bottle'] | ['gel','bottle']  보급 소품을 든 자세(얼굴은 rating 그대로)
 *   opts.label  aria-label 문구. 생략하면 "민트밥 좋음"처럼 자동으로 붙는다.
 *
 * ■ 움직임
 *   상태별 대기 애니메이션은 meal-buddy.css에 있다(transform·opacity만 사용).
 *   - prefers-reduced-motion: reduce 이면 자동으로 멈추고 대표 자세만 보인다.
 *   - 조상 요소에 .motion-paused 또는 .offscreen 클래스를 붙이면 일시정지한다
 *     (화면 밖 섹션은 IntersectionObserver로 .offscreen을 붙이는 방식을 권장).
 *
 * ■ 색
 *   상태 색은 .mb 의 CSS 변수(--mb-bowl, --mb-rim, --mb-arm, --mb-rice, --mb-line, --mb-cheek)로 바꿀 수 있다.
 *   평가 칩·점 색(--r-great 등)은 캐릭터가 아니라 meal.css 화면 쪽 규칙이다.
 */
(function () {
  'use strict';

  const RATINGS = ['great', 'good', 'okay', 'meh', 'bad'];
  const STATE_LABEL = { great: '아주 좋음', good: '좋음', okay: '보통', meh: '아쉬움', bad: '나쁨', none: '미기록' };

  // 기록에 없는 값(누락·오타·미평가)은 모두 "미기록" 표정으로 그린다
  const normalize = (rating) => (RATINGS.includes(rating) ? rating : 'none');

  /* ---------- 작은 도형 도우미 ---------- */

  // 별 눈: 꼭짓점 5개 별
  function star(cx, cy, r) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.45 : r;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
    }
    return `<polygon class="mb-star-eye" points="${pts.join(' ')}"/>`;
  }

  // 반짝이: 네 갈래 별
  function sparkle(cx, cy, s, delay) {
    return `<path class="mb-sparkle" style="animation-delay:${delay}s" d="M${cx} ${cy - s} Q${cx} ${cy} ${cx + s} ${cy} Q${cx} ${cy} ${cx} ${cy + s} Q${cx} ${cy} ${cx - s} ${cy} Q${cx} ${cy} ${cx} ${cy - s}Z"/>`;
  }

  const arm = (d, hx, hy) => `<path class="mb-arm" d="${d}"/><circle class="mb-hand" cx="${hx}" cy="${hy}" r="5"/>`;

  // 보급 소품 — 손 좌표를 중심으로 그린다(손이 소품 위에 겹쳐 쥐는 모양)
  const PROPS = {
    gel: (x, y) => `<g class="mb-gel">
        <rect class="mb-gel-tab" x="${x - 3}" y="${y - 17}" width="6" height="5" rx="1"/>
        <path class="mb-gel-body" d="M${x - 7} ${y - 13}h14v19a3 3 0 0 1-3 3h-8a3 3 0 0 1-3-3z"/>
        <path class="mb-gel-band" d="M${x - 7} ${y - 6}h14"/>
      </g>`,
    bottle: (x, y) => `<g class="mb-bottle">
        <rect class="mb-bottle-cap" x="${x - 4}" y="${y - 21}" width="8" height="7" rx="2"/>
        <rect class="mb-bottle-body" x="${x - 7}" y="${y - 15}" width="14" height="27" rx="5"/>
        <rect class="mb-bottle-label" x="${x - 7}" y="${y - 7}" width="14" height="7"/>
      </g>`
  };

  /* ---------- 공통 몸통 ---------- */

  const BODY = `
    <ellipse class="mb-shadow" cx="60" cy="108" rx="28" ry="4"/>
    <g class="mb-body">
      <path class="mb-foot" d="M45 97h30l-3 8h-24z"/>
      <path class="mb-rice" d="M29 51C29 31 43 21 60 21S91 31 91 51Z"/>
      <g class="mb-grains">
        <ellipse cx="48" cy="33" rx="2.4" ry="1.3" transform="rotate(-25 48 33)"/>
        <ellipse cx="62" cy="28" rx="2.4" ry="1.3" transform="rotate(10 62 28)"/>
        <ellipse cx="73" cy="38" rx="2.4" ry="1.3" transform="rotate(30 73 38)"/>
        <ellipse cx="40" cy="44" rx="2.4" ry="1.3" transform="rotate(-10 40 44)"/>
      </g>
      <path class="mb-bowl" d="M20 51H100C100 81 84 100 60 100S20 81 20 51Z"/>
      <rect class="mb-rim" x="17" y="46" width="86" height="9" rx="4.5"/>
      <path class="mb-shine" d="M29 62C30 73 35 83 43 89"/>
    </g>`;

  /* ---------- 상태별 얼굴 ---------- */

  const CHEEKS = `<ellipse class="mb-cheek" cx="38" cy="79" rx="5" ry="3"/><ellipse class="mb-cheek" cx="82" cy="79" rx="5" ry="3"/>`;

  const FACES = {
    great: `${star(47, 70, 6)}${star(73, 70, 6)}${CHEEKS}
      <path class="mb-mouth-fill" d="M51 78Q60 91 69 78Z"/>`,
    good: `<path class="mb-line" d="M42 71Q47 65 52 71"/><path class="mb-line" d="M68 71Q73 65 78 71"/>${CHEEKS}
      <path class="mb-line" d="M52 79Q60 86 68 79"/>`,
    okay: `<circle class="mb-eye" cx="47" cy="70" r="3"/><circle class="mb-eye" cx="73" cy="70" r="3"/>
      <path class="mb-line" d="M54 82H66"/>`,
    meh: `<path class="mb-line mb-brow" d="M41 64L51 60"/><path class="mb-line mb-brow" d="M69 60L79 64"/>
      <circle class="mb-eye" cx="47" cy="70" r="2.7"/><circle class="mb-eye" cx="73" cy="70" r="2.7"/>
      <path class="mb-line" d="M51 83q2.25-3 4.5 0t4.5 0t4.5 0t4.5 0"/>`,
    bad: `<path class="mb-line" d="M42 70Q47 73 52 70"/><path class="mb-line" d="M68 70Q73 73 78 70"/>
      <path class="mb-line" d="M53 84Q60 79 67 84"/>`,
    none: `<circle class="mb-eye" cx="47" cy="70" r="2.5"/><circle class="mb-eye" cx="73" cy="70" r="2.5"/>
      <path class="mb-line" d="M56 81H64"/>`
  };

  /* ---------- 팔 자세 ---------- */

  const ARMS = {
    // 만세
    up: arm('M22 62Q12 50 12 37', 12, 33) + arm('M98 62Q108 50 108 37', 108, 33),
    // 왼팔은 편하게, 오른손 엄지 척
    thumb: arm('M22 64Q12 74 14 85', 14, 87) +
      `<path class="mb-arm" d="M98 62Q108 60 108 53"/>
       <rect class="mb-hand" x="102" y="44" width="12" height="11" rx="4"/>
       <rect class="mb-hand" x="105" y="34" width="5.5" height="13" rx="2.75"/>`,
    // 차렷
    down: arm('M22 64Q14 74 16 86', 16, 88) + arm('M98 64Q106 74 104 86', 104, 88),
    // 배 움켜쥠(속 불편)
    hug: arm('M22 64Q19 87 41 91', 43, 91) + arm('M98 64Q101 87 79 91', 77, 91),
    // 축 처짐
    droop: arm('M22 66Q15 82 19 96', 19, 98) + arm('M98 66Q105 82 101 96', 101, 98),
    // 보급 소품 들기(양손 앞으로)
    hold: (left, right) =>
      `<path class="mb-arm" d="M22 64Q8 66 10 76"/>${left ? PROPS[left](10, 78) : ''}<circle class="mb-hand" cx="10" cy="79" r="5"/>` +
      `<path class="mb-arm" d="M98 64Q112 66 110 76"/>${right ? PROPS[right](110, 78) : ''}<circle class="mb-hand" cx="110" cy="79" r="5"/>`
  };

  const POSE = { great: 'up', good: 'thumb', okay: 'down', meh: 'hug', bad: 'droop', none: 'down' };

  /* ---------- 상태별 장식 ---------- */

  const EXTRAS = {
    great: `<g class="mb-sparkles">${sparkle(30, 12, 5, 0)}${sparkle(92, 9, 4, 0.5)}${sparkle(6, 58, 4, 1)}</g>`,
    good: '',
    okay: '',
    meh: `<path class="mb-sweat" d="M95 30C95 30 89 38 89 41.5a6 6 0 0 0 12 0C101 38 95 30 95 30Z"/>`,
    // 에너지 낮음 = 배터리 한 칸
    bad: `<g class="mb-battery">
        <rect class="mb-battery-case" x="86" y="8" width="22" height="12" rx="3"/>
        <rect class="mb-battery-nub" x="108" y="11.5" width="3" height="5" rx="1"/>
        <rect class="mb-battery-level" x="89" y="11" width="5" height="6" rx="1"/>
      </g>`,
    none: `<g class="mb-bubble">
        <path class="mb-bubble-shape" d="M84 4h24a10 10 0 0 1 0 20h-14l-7 7l1-7.4A10 10 0 0 1 84 4Z"/>
        <text class="mb-bubble-text" x="96" y="20" text-anchor="middle">?</text>
      </g>`
  };

  /**
   * 캐릭터 SVG 문자열을 만든다.
   * @param {string} rating great | good | okay | meh | bad (그 외 값은 미기록)
   * @param {{props?: string[], label?: string}} opts props: 'gel' | 'bottle' (보급용 소품)
   */
  function mealBuddySVG(rating, opts = {}) {
    const state = normalize(rating);
    const props = (opts.props || []).filter((p) => PROPS[p]);

    let arms;
    if (props.length) {
      // 소품이 둘이면 젤은 왼손·물병은 오른손, 하나면 오른손에 든다
      const right = props.includes('bottle') ? 'bottle' : props[0];
      const left = props.length > 1 ? props.find((p) => p !== right) : null;
      arms = ARMS.hold(left, right);
    } else {
      arms = ARMS[POSE[state]];
    }

    const label = opts.label || `민트밥 ${STATE_LABEL[state]}${props.length ? ' · 보급 소품을 든 모습' : ''}`;
    const cls = `mb mb--${state}${props.length ? ' mb--holding' : ''}`;
    return `<svg class="${cls}" viewBox="0 0 120 120" role="img" aria-label="${label}" focusable="false">
      <g class="mb-figure">${BODY}<g class="mb-face">${FACES[state]}</g><g class="mb-arms">${arms}</g></g>${EXTRAS[state]}
    </svg>`;
  }

  /** el 안을 캐릭터로 채운다. 같은 el에 다시 호출하면 표정만 바뀐 SVG로 교체된다. */
  function renderMealBuddy(el, rating, opts) {
    el.innerHTML = mealBuddySVG(rating, opts);
    el.dataset.rating = normalize(rating);
    return el;
  }

  window.MealBuddy = { RATINGS, STATE_LABEL, normalize, mealBuddySVG, renderMealBuddy };
  window.renderMealBuddy = renderMealBuddy;
})();
