import { renderLoginScene, renderPublicSummary, renderRaceCard, renderRaceStrip, renderSideRace, stopScenes } from './views.js';
import { initShell } from './shell.js';
import { renderReport, publicPeriods, PUBLIC_KEYS } from './report.js?v=2';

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
// 공개 항목: 키 · 이름 · 단위 · 값 표시
const metrics = [
  ['sessions', '운동 횟수', '회', v => `${v}회`],
  ['swimKm', '수영 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['bikeKm', '자전거 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['runKm', '러닝 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['minutes', '총 운동 시간', '분', v => `${Math.floor(v / 60)}h ${String(Math.round(v % 60)).padStart(2, '0')}m`],
];
const PERIOD_FIELDS = ['kind', 'start', 'days'];
const pick = (data, keys) => Object.fromEntries(keys.filter(k => Number.isFinite(data?.[k])).map(k => [k, data[k]]));

// 공개 문서 상태: 누적(summary 문서)과 주·월(publicPeriods 컬렉션)
let publicTotal = {};
let publicList = [];
let currentBody = '';

function renderPublic() {
  // 공개 문서에서 정해진 키만 넘긴다(다른 값은 화면에 쓰지 않음)
  const clean = p => ({ id: p.id, start: p.start, days: p.days, ...pick(p, PUBLIC_KEYS) });
  const byStart = (a, b) => String(a.start).localeCompare(String(b.start));
  const valid = p => typeof p.start === 'string';
  const data = {
    total: pick(publicTotal, PUBLIC_KEYS),
    weeks: publicList.filter(p => p.kind === 'week' && valid(p)).map(clean).sort(byStart),
    months: publicList.filter(p => p.kind === 'month' && valid(p)).map(clean).sort(byStart),
  };
  const visible = publicSummaries.map(el => renderPublicSummary(el, data)).some(Boolean);
  publicStatuses.forEach(node => { node.hidden = visible; });
  setPublicStatus('공개 승인된 훈련 요약이 아직 없습니다.');
}

/* 고른 항목으로 공개할 문서를 만든다(상세 기록에서 자동 계산)
 * - 기록에 있는 주·월은 새로 계산한 값으로 바꾼다. 단, 이미 공개된 같은 기간이 더 많은 날을 담고 있으면(오래된 주가 기록에서 빠진 경우) 그대로 둔다.
 * - 기록에서 빠진 예전 기간은 남기되, 선택을 해제한 항목은 지운다.
 * - 누적은 공개되는 주간 값을 모두 더한다. */
function buildPublish(keys) {
  const calc = publicPeriods(currentBody);
  const existing = new Map(publicList.map(p => [p.id, p]));
  const periods = new Map();
  for (const p of [...calc.weeks, ...calc.months]) {
    const old = existing.get(p.id);
    periods.set(p.id, old && Number(old.days) > p.days ? old : p);
  }
  for (const [id, old] of existing) if (!periods.has(id)) periods.set(id, old);
  const docs = [...periods.values()].map(p => ({ id: p.id, kind: p.kind, start: p.start, days: Math.round(Number(p.days) || 0), ...pick(p, keys) }));
  const weeks = docs.filter(d => d.kind === 'week');
  const total = {};
  keys.forEach(k => {
    const v = weeks.length ? weeks.reduce((t, d) => t + (Number.isFinite(d[k]) ? d[k] : 0), 0) : calc.total[k];
    total[k] = k === 'sessions' || k === 'minutes' ? Math.round(v) : Math.round(v * 1000) / 1000;
  });
  const lastOf = kind => calc[kind].at(-1);
  return { keys, total, docs, week: lastOf('weeks'), month: lastOf('months') };
}

function selectedKeys() {
  return metrics.map(([key]) => key).filter(key => fields.querySelector(`input[name="${key}-selected"]`)?.checked);
}

// 로그인 전 첫인상: 장식용 철인3종 장면, 다음 대회 D-day(공개 일정만)
renderLoginScene(document.querySelector('.login-scene'));
renderRaceCard(document.querySelector('#login-race'));
renderSideRace(document.querySelector('#side-race'));
renderRaceStrip(document.querySelector('#dash-race'));

// 항목마다 체크박스 + 자동 계산값(이번 주 · 이번 달 · 누적)을 카드로 보여 준다
function populateFields(data) {
  fields.replaceChildren();
  const all = buildPublish(metrics.map(([key]) => key));
  for (const [key, name, , fmt] of metrics) {
    const label = document.createElement('label');
    label.className = 'share-opt';
    const selected = document.createElement('input');
    selected.type = 'checkbox';
    selected.name = key + '-selected';
    selected.checked = Number.isFinite(data[key]);
    const title = document.createElement('strong');
    title.textContent = name;
    const vals = document.createElement('span');
    vals.className = 'share-vals tnum';
    const show = v => (Number.isFinite(v) ? fmt(v) : '–');
    [['이번 주', all.week?.[key]], ['이번 달', all.month?.[key]], ['누적', all.total[key]]].forEach(([k, v]) => {
      const cell = document.createElement('span');
      const small = document.createElement('small');
      small.textContent = k;
      const b = document.createElement('b');
      b.textContent = show(v);
      cell.append(small, b);
      vals.append(cell);
    });
    label.append(selected, title, vals);
    fields.append(label);
  }
}

function clearReport() {
  currentBody = '';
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
    publicTotal = snapshot.data() ?? {};
    renderPublic();
  }, () => {
    setPublicStatus('공개 운동 요약을 불러오지 못했습니다.');
  });
  // 주간·월간 공개 기간(규칙이 아직 없으면 누적만 보여 준다)
  const periodsQuery = dbSdk.query(dbSdk.collection(db, 'publicPeriods'), dbSdk.limit(400));
  dbSdk.onSnapshot(periodsQuery, snapshot => {
    publicList = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderPublic();
  }, () => {
    publicList = [];
  });

  form.addEventListener('change', () => {
    pending = null;
    preview.hidden = true;
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (saving || !owner || auth.currentUser !== owner) return;
    pending = buildPublish(selectedKeys());
    const lines = metrics.filter(([key]) => pending.keys.includes(key)).map(([key, name, , fmt]) => `${name} 누적 ${fmt(pending.total[key])}`);
    const nW = pending.docs.filter(d => d.kind === 'week').length, nM = pending.docs.filter(d => d.kind === 'month').length;
    previewText.textContent = lines.length
      ? `${lines.join(' · ')} — 주간 ${nW}개 · 월간 ${nM}개 기간이 함께 공개됩니다.`
      : '공개 항목을 모두 내립니다(주간·월간 기간도 함께 지웁니다).';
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
      // 누적 문서와 주·월 문서를 한 번에 저장한다(일부만 저장되지 않게)
      const batch = dbSdk.writeBatch(db);
      batch.set(publicRef, data.total);
      data.docs.forEach(d => {
        const ref = dbSdk.doc(db, 'publicPeriods', d.id);
        if (!data.keys.length) batch.delete(ref);
        else batch.set(ref, Object.fromEntries(Object.entries(d).filter(([k]) => k !== 'id' && (PERIOD_FIELDS.includes(k) || data.keys.includes(k)))));
      });
      await batch.commit();
      if (auth.currentUser !== user) return;
      publicTotal = data.total;
      publicList = data.keys.length ? data.docs : [];
      renderPublic();
      pending = null;
      preview.hidden = true;
      sharingStatus.textContent = '공개 설정을 저장했습니다.';
    } catch (error) {
      if (auth.currentUser === user) {
        sharingStatus.textContent = error?.code === 'permission-denied'
          ? '공개 설정을 저장하지 못했습니다. Firestore 보안 규칙(firestore.rules)의 주간·월간 공개 항목이 아직 적용되지 않았을 수 있습니다.'
          : '공개 설정을 저장하지 못했습니다.';
      }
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
      currentBody = typeof body === 'string' ? body : '';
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
