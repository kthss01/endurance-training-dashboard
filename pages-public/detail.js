import { renderLoginScene, renderPublicSummary, renderRaceCard, renderRaceStrip, renderSideRace, stopScenes } from './views.js';
import { initShell } from './shell.js';
import { renderReport } from './report.js';

const login = document.querySelector('#login');
const logout = document.querySelector('#logout');
const status = document.querySelector('#status');
const report = document.querySelector('#report');
const dashboardStatus = document.querySelector('#dashboard-status');
const dashboardSub = document.querySelector('#dashboard-sub');
const { showDashboard, updateNav } = initShell();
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
renderRaceStrip(document.querySelector('#dash-race'));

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
  stopScenes(report);
  report.textContent = '';
  report.hidden = true;
  dashboardSub.textContent = '';
  dashboardSub.hidden = true;
}

// 상세 기록 body(문자열)를 섹션 컴포넌트로 그린다. body 구조는 바꾸지 않고 report.js에서 읽어 변환한다.
function showReport(body) {
  // 여러 주가 담긴 body면 주차를 바꿀 때마다 다시 불린다
  renderReport(report, body, {
    onRender({ period }) {
      dashboardSub.textContent = period ? `기록 범위 · ${period}` : '';
      dashboardSub.hidden = !period;
      updateNav();
    },
  });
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
        showReport(body);
      } else {
        updateNav();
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
