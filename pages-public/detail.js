import { renderLoginScene, renderPublicSummary, renderRaceCard, renderSideRace } from './views.js';

const login = document.querySelector('#login');
const logout = document.querySelector('#logout');
const status = document.querySelector('#status');
const report = document.querySelector('#report');
const loginScreen = document.querySelector('#login-screen');
const dashboard = document.querySelector('#dashboard');
const dashboardStatus = document.querySelector('#dashboard-status');
const sidebar = document.querySelector('#dashboard-sidebar');
const menuButton = document.querySelector('#menu-button');
const scrim = document.querySelector('#scrim');
const navLinks = [...sidebar.querySelectorAll('.nav-link')];

function setMenu(open) {
  sidebar.classList.toggle('open', open);
  scrim.hidden = !open;
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
}

menuButton.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
scrim.addEventListener('click', () => setMenu(false));
sidebar.addEventListener('keydown', event => {
  if (event.key === 'Escape') {
    setMenu(false);
    menuButton.focus();
  }
});
navLinks.forEach(link => link.addEventListener('click', () => {
  navLinks.forEach(item => item.classList.toggle('active', item === link));
  setMenu(false);
}));

function showDashboard(show, message = '') {
  loginScreen.hidden = show;
  dashboard.hidden = !show;
  dashboardStatus.textContent = message;
  dashboardStatus.hidden = !message;
  if (!show) {
    setMenu(false);
    navLinks.forEach((link, index) => link.classList.toggle('active', index === 0));
  }
}
// 공개 요약은 로그인 화면과 대시보드 두 곳에 같은 모양으로 그린다
const publicSummaries = [...document.querySelectorAll('.public-summary')];
const publicStatuses = [...document.querySelectorAll('.public-status')];
function setPublicStatus(text) {
  publicStatuses.forEach(node => { node.textContent = text; });
}
const sharing = document.querySelector('#sharing');
const form = document.querySelector('#sharing-form');
const fields = document.querySelector('#sharing-fields');
const preview = document.querySelector('#sharing-preview');
const previewText = document.querySelector('#preview-text');
const publish = document.querySelector('#publish');
const sharingStatus = document.querySelector('#sharing-status');
const metrics = [
  ['sessions', '운동 횟수', '회', 10000, '1'],
  ['swimKm', '수영 거리', 'km', 1000000, 'any'],
  ['bikeKm', '자전거 거리', 'km', 1000000, 'any'],
  ['runKm', '러닝 거리', 'km', 1000000, 'any'],
  ['minutes', '총 운동 시간', '분', 1000000, 'any'],
];

function summaryLines(data) {
  return metrics.flatMap(([key, label, unit]) =>
    Number.isFinite(data[key]) ? [`${label} ${data[key]}${unit}`] : []);
}

function renderPublic(data) {
  // 공개 문서에서 정해진 키만 넘긴다(다른 값은 화면에 쓰지 않음)
  const shown = Object.fromEntries(metrics.filter(([key]) => Number.isFinite(data[key])).map(([key]) => [key, data[key]]));
  const visible = publicSummaries.map(el => renderPublicSummary(el, shown)).some(Boolean);
  publicStatuses.forEach(node => { node.hidden = visible; });
  setPublicStatus('공개 승인된 훈련 요약이 아직 없습니다.');
}

// 로그인 전 첫인상: 장식용 철인3종 장면, 다음 대회 D-day(공개 일정만)
renderLoginScene(document.querySelector('.login-scene'));
renderRaceCard(document.querySelector('#login-race'));
renderSideRace(document.querySelector('#side-race'));

function populateFields(data) {
  fields.replaceChildren();
  for (const [key, name, unit, max, step] of metrics) {
    const row = document.createElement('p');
    const label = document.createElement('label');
    const selected = document.createElement('input');
    selected.type = 'checkbox';
    selected.name = key + '-selected';
    selected.checked = Number.isFinite(data[key]);
    label.append(selected, ' ' + name);
    const value = document.createElement('input');
    value.type = 'number';
    value.name = key;
    value.min = '0';
    value.max = String(max);
    value.step = step;
    value.required = true;
    value.value = selected.checked ? String(data[key]) : '';
    value.disabled = !selected.checked;
    value.setAttribute('aria-label', `${name} (${unit})`);
    selected.addEventListener('change', () => { value.disabled = !selected.checked; });
    row.append(label, ' ', value, ' ' + unit);
    fields.append(row);
  }
}

function clearReport() {
  report.textContent = '';
  report.hidden = true;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function duration(value) {
  return value.split(':').reduce((seconds, part) => seconds * 60 + Number(part), 0);
}

function timeLabel(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map((n, i) =>
    i ? String(n).padStart(2, '0') : n).join(':');
}

function workoutCharts(days) {
  const sports = [
    { label: '러닝', color: 'var(--run, #bc542c)', pattern: /Zwift 러닝 .*? · (\d+:\d+:\d+)/ },
    { label: '수영', color: 'var(--swim, #237bb3)', pattern: /수영 · [\d,]+m · (\d+:\d+:\d+)/ },
    { label: '요가', color: 'var(--other, #80609a)', pattern: /요가 · (\d+)분/, unit: 60 },
  ];
  const daily = days.map(({ label, lines }) => ({
    label,
    values: sports.map(({ pattern, unit }) => lines.reduce((sum, line) => {
      const value = line.match(pattern)?.[1];
      return sum + (value ? duration(value) * (unit ?? 1) : 0);
    }, 0)),
  }));
  const totals = sports.map((_, i) => daily.reduce((sum, day) => sum + day.values[i], 0));
  const total = totals.reduce((sum, value) => sum + value, 0);
  if (!total) return [];

  const overview = element('article', '', 'card ring-card');
  overview.id = 'workout-charts';
  overview.append(element('h3', '종목별 운동 시간'));
  const layout = element('div', '', 'weekend-ring-layout');
  const ring = element('div', '', 'weekend-ring');
  const active = sports.flatMap((sport, i) => totals[i] ? [{ ...sport, seconds: totals[i] }] : []);
  let start = 0;
  ring.style.background = `conic-gradient(${active.map(({ color, seconds }) => {
    const end = start + 100 * seconds / total;
    const stop = `${color} ${start}% ${end}%`;
    start = end;
    return stop;
  }).join(',')})`;
  ring.append(element('strong', timeLabel(total)));
  ring.setAttribute('aria-hidden', 'true');
  const legend = element('ul', '', 'weekend-legend');
  for (const { label, color, seconds } of active) {
    const entry = element('li', `${label} · ${timeLabel(seconds)}`);
    entry.style.setProperty('--sport-color', color);
    legend.append(entry);
  }
  layout.append(ring, legend);
  overview.append(layout);

  const chart = element('article', '', 'card');
  chart.append(element('h3', '날짜별 운동 시간'));
  const max = Math.max(...daily.map(day => day.values.reduce((sum, value) => sum + value, 0)));
  for (const { label, values } of daily) {
    const sum = values.reduce((acc, value) => acc + value, 0);
    chart.append(element('p', `${label} · ${timeLabel(sum)}`));
    const bar = element('div', '', 'dbar');
    const fill = element('div', '', 'lay');
    fill.style.setProperty('--w', '100%');
    bar.setAttribute('aria-hidden', 'true');
    values.forEach((value, i) => {
      if (!value) return;
      const segment = element('i');
      segment.style.width = `${100 * value / max}%`;
      segment.style.background = sports[i].color;
      fill.append(segment);
    });
    bar.append(fill);
    chart.append(bar);
  }
  chart.append(element('p', '확인 범위는 이번 주말 2일입니다. 이동 시간은 별도이며, 4주 추세는 실제 기록이 쌓이면 비교할 수 있습니다.', 'sub'));
  return [overview, chart];
}

function renderReport(body) {
  const cards = [];
  const days = [];
  const meals = element('article', '', 'card report-wide');
  meals.id = 'meal-records';
  meals.append(element('h3', '식단 기록'));
  let card;
  let day;
  let list;
  for (const line of body.trim().split(/\r?\n/)) {
    const heading = line.startsWith('## ');
    if (!card || heading) {
      card = element('article', '', 'card');
      cards.push(card);
      const label = line.slice(3);
      day = /^\d+월 \d+일/.test(label) ? { label, lines: [] } : null;
      if (day) {
        if (days.length === 0) card.id = 'daily-records';
        days.push(day);
      }
      else card.classList.add('report-wide');
      list = null;
    }
    if (!line.trim()) continue;
    if (day && /^• 식사[:：]/.test(line)) {
      meals.append(element('h4', day.label), element('p', line.replace(/^• 식사[:：]\s*/, '')));
      continue;
    }
    if (line.startsWith('• ')) {
      if (!list) {
        list = element('ul', '', day ? 'weekend-timeline' : 'weekend-review-list');
        card.append(list);
      }
      day?.lines.push(line);
      list.append(element('li', line.slice(2)));
    } else {
      list = null;
      card.append(element(heading ? 'h3' : 'p', heading ? line.slice(3) : line));
    }
  }
  const charts = workoutCharts(days);
  const review = cards.findIndex(card => card.firstChild?.textContent.startsWith('주말 검토'));
  if (review >= 0) cards[review].id = 'weekend-review';
  if (meals.children.length > 1) cards.splice(review < 0 ? cards.length : review, 0, meals);
  cards.splice(1, 0, ...charts);
  report.replaceChildren(...cards);
  cards.forEach(card => card.classList.add('anim'));
  navLinks.forEach(link => {
    link.hidden = !document.getElementById(link.hash.slice(1));
  });
  report.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    cards.forEach(card => card.classList.add('in'));
  }));
}

async function initialize() {
  const response = await fetch('./firebase-config.json', { cache: 'no-store' });
  if (!response.ok) throw new Error();
  const config = await response.json();
  if (!config) {
    status.textContent = '상세 기록 로그인이 아직 연결되지 않았습니다.';
    return;
  }

  const sdk = 'https://www.gstatic.com/firebasejs/13.4.0';
  const [{ initializeApp }, authSdk, dbSdk] = await Promise.all([
    import(`${sdk}/firebase-app.js`),
    import(`${sdk}/firebase-auth.js`),
    import(`${sdk}/firebase-firestore.js`),
  ]);
  const app = initializeApp(config);
  const auth = authSdk.initializeAuth(app, {
    persistence: authSdk.inMemoryPersistence,
    popupRedirectResolver: authSdk.browserPopupRedirectResolver,
  });
  const db = dbSdk.getFirestore(app);
  const publicRef = dbSdk.doc(db, 'publicDashboard', 'summary');
  let pending = null;
  let saving = false;
  let owner = null;

  dbSdk.onSnapshot(publicRef, snapshot => {
    renderPublic(snapshot.data() ?? {});
  }, () => {
    setPublicStatus('공개 운동 요약을 불러오지 못했습니다.');
  });

  form.addEventListener('input', () => {
    pending = null;
    preview.hidden = true;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (saving || !owner || auth.currentUser !== owner) return;
    const values = new FormData(form);
    pending = Object.fromEntries(metrics.filter(([key]) => values.has(key + '-selected'))
      .map(([key]) => [key, Number(values.get(key))]));
    const lines = summaryLines(pending);
    previewText.textContent = lines.length ? lines.join(' · ') : '공개 항목을 모두 내립니다.';
    preview.hidden = false;
    sharingStatus.textContent = '';
  });
  publish.addEventListener('click', async () => {
    if (!pending || saving || !owner || auth.currentUser !== owner) return;
    const user = owner;
    const data = pending;
    saving = true;
    publish.disabled = true;
    fields.inert = true;
    try {
      await dbSdk.setDoc(publicRef, data);
      if (auth.currentUser !== user) return;
      renderPublic(data);
      pending = null;
      preview.hidden = true;
      sharingStatus.textContent = '공개 설정을 저장했습니다.';
    } catch {
      if (auth.currentUser === user) sharingStatus.textContent = '공개 설정을 저장하지 못했습니다.';
    } finally {
      saving = false;
      publish.disabled = false;
      fields.inert = false;
    }
  });

  authSdk.onAuthStateChanged(auth, async user => {
    clearReport();
    showDashboard(false);
    sharing.hidden = true;
    sharing.open = false;
    fields.replaceChildren();
    sharingStatus.textContent = '';
    pending = null;
    preview.hidden = true;
    owner = null;
    login.disabled = Boolean(user);
    if (!user) {
      status.textContent = '상세 기록을 보려면 로그인하세요.';
      return;
    }
    status.textContent = '상세 기록을 불러오는 중입니다.';
    try {
      const snapshot = await dbSdk.getDocFromServer(dbSdk.doc(db, 'privateDashboard', 'latest'));
      if (auth.currentUser !== user) return;
      const body = snapshot.data()?.body;
      showDashboard(true, typeof body === 'string' && body.trim() ? '' : '등록된 상세 기록이 없습니다.');
      document.querySelector('#dashboard-title').focus();
      if (typeof body === 'string' && body.trim()) {
        renderReport(body);
      } else {
        navLinks.forEach(link => { link.hidden = !document.getElementById(link.hash.slice(1)); });
      }
      try {
        const publicSnapshot = await dbSdk.getDocFromServer(publicRef);
        if (auth.currentUser !== user) return;
        populateFields(publicSnapshot.data() ?? {});
        owner = user;
        sharing.hidden = false;
      } catch {
        if (auth.currentUser === user) {
          dashboardStatus.textContent = '공개 설정을 불러오지 못했습니다.';
          dashboardStatus.hidden = false;
        }
      }
    } catch (error) {
      if (auth.currentUser !== user) return;
      status.textContent = error.code === 'permission-denied'
        ? '이 계정에는 상세 기록 열람 권한이 없습니다.'
        : '상세 기록을 불러오지 못했습니다.';
      const message = status.textContent;
      await authSdk.signOut(auth).catch(() => {});
      if (!auth.currentUser || auth.currentUser === user) {
        login.disabled = false;
        status.textContent = message;
      }
    }
  });

  login.addEventListener('click', async () => {
    login.disabled = true;
    try {
      await authSdk.signInWithPopup(auth, new authSdk.GoogleAuthProvider());
    } catch {
      login.disabled = false;
      status.textContent = 'Google 로그인을 완료하지 못했습니다. 다시 시도하세요.';
    }
  });
  logout.addEventListener('click', async () => {
    clearReport();
    showDashboard(false);
    try {
      await authSdk.signOut(auth);
    } catch {
      status.textContent = '로그아웃에 실패했습니다. 탭을 닫으면 세션이 종료됩니다.';
    }
  });
}

initialize().catch(() => {
  status.textContent = '로그인을 초기화하지 못했습니다.';
});
