import { renderLoginScene, renderPublicSummary, renderRaceCard, stopScenes } from './views.js';
import { createRaceBoard, stripRaces } from './race.js';
import { initShell } from './shell.js';
import { renderReport, publicPeriods, PUBLIC_KEYS } from './report.js?v=5';

const login = document.querySelector('#login');
const logout = document.querySelector('#logout');
const status = document.querySelector('#status');
const report = document.querySelector('#report');
const dashboardSub = document.querySelector('#dashboard-sub');
const { showDashboard, updateNav } = initShell();
// 공개 요약은 로그인 화면과 대시보드 두 곳에 같은 모양으로 그린다
const publicSummaries = [...document.querySelectorAll('.public-summary')];
const publicStatuses = [...document.querySelectorAll('.public-status')];
function setPublicStatus(text) {
  publicStatuses.forEach(node => { node.textContent = text; });
}
const sharing = document.querySelector('#sharing');
const fields = document.querySelector('#sharing-fields');
const retry = document.querySelector('#sharing-retry');
const sharingStatus = document.querySelector('#sharing-status');
// 공개 항목: 키 · 이름 · 단위 · 값 표시
const metrics = [
  ['sessions', '운동 횟수', '회', v => `${v}회`],
  ['swimKm', '수영 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['bikeKm', '자전거 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['runKm', '러닝 거리', 'km', v => `${v.toLocaleString('ko-KR')}km`],
  ['minutes', '총 운동 시간', '분', v => `${Math.floor(v / 60)}h ${String(Math.round(v % 60)).padStart(2, '0')}m`],
];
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
function buildPublish(keys, body = currentBody, list = publicList) {
  const calc = publicPeriods(body);
  const existing = new Map(list.map(p => [p.id, p]));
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

// 로그인 전 첫인상: 다음 대회 D-day(공개 일정만)와 그 대회의 장식 장면. 장면은 옆 카드 높이에 맞추므로 카드를 먼저 그린다
renderRaceCard(document.querySelector('#login-race'));
renderLoginScene(document.querySelector('.login-scene'));
// 로그인 후 대회 화면. 처음에는 공개 일정만 그리고, 기록을 받으면 준비 내용을 더한다(로그아웃하면 다시 지운다)
const raceBoard = createRaceBoard(document.querySelector('#dash-race'), { side: document.querySelector('#side-race') });
raceBoard.reset();

// 항목마다 체크박스 + 자동 계산값(이번 주 · 이번 달 · 누적)을 카드로 보여 준다
function populateFields(data) {
  fields.replaceChildren();
  const all = buildPublish(metrics.map(([key]) => key));
  for (const [key, name, , fmt] of metrics) {
    const label = document.createElement('label');
    label.className = 'share-opt';
    const selected = document.createElement('input');
    selected.type = 'checkbox';
    selected.dataset.key = key;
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
  // 공개된 누적 문서의 숫자 키가 마지막으로 승인된 항목이다.
  // 설정을 바꾼 항목만 덮어써서 다른 탭에서 해제한 항목을 다시 공개하지 않는다.
  const privateRef = dbSdk.doc(db, 'privateDashboard', 'latest');
  const periods = dbSdk.collection(db, 'publicPeriods');
  const same = (a, b) => Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every(k => a[k] === b[k]);
  let session = null;
  const live = s => s && s === session && auth.currentUser === s.user;

  dbSdk.onSnapshot(publicRef, snapshot => {
    publicTotal = snapshot.data() ?? {};
    renderPublic();
    if (live(session) && !session.busy) reflectSelection(publicTotal);
  }, () => {
    setPublicStatus('공개 운동 요약을 불러오지 못했습니다.');
  });
  dbSdk.onSnapshot(periods, snapshot => {
    publicList = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    if (live(session) && session.loaded && !session.busy) populateFields(publicTotal);
    renderPublic();
  }, () => { publicList = []; });

  function reflectSelection(data) {
    for (const input of fields.querySelectorAll('input')) {
      input.checked = Number.isFinite(data[input.dataset.key]);
    }
  }

  async function sync(s, edits) {
    return dbSdk.runTransaction(db, async tx => {
      const previous = (await tx.get(publicRef)).data() ?? {};
      const keys = PUBLIC_KEYS.filter(k => edits.has(k) ? edits.get(k) : Number.isFinite(previous[k]));
      if (!keys.length && !edits.size) return { total: previous, changed: false };
      const body = (await tx.get(privateRef)).data()?.body;
      if (!live(s)) throw new Error('로그인 변경');
      // 서버에 있는 모든 기간을 기준으로 계산한다. 초기 캐시나 일부 기간만으로 누적을 덮어쓰지 않는다.
      const snapshot = await dbSdk.getDocsFromServer(periods);
      const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      const data = buildPublish(keys, typeof body === 'string' ? body : '', list);
      if (!live(s)) throw new Error('로그인 변경');
      if (keys.length && !data.week && edits.size === 0) return { total: previous, changed: false };
      const existing = new Map(snapshot.docs.map(d => [d.id, d.data()]));
      let changed = !same(previous, data.total);
      if (!keys.length) {
        snapshot.docs.forEach(d => tx.delete(d.ref));
        changed ||= snapshot.size > 0;
      } else {
        for (const { id, ...values } of data.docs) {
          if (same(existing.get(id) ?? {}, values)) continue;
          tx.set(dbSdk.doc(periods, id), values);
          changed = true;
        }
      }
      if (changed) tx.set(publicRef, data.total);
      return { total: data.total, changed };
    });
  }

  // 빠른 연속 선택은 마지막 상태까지 순서대로 처리한다. 저장 실패 시 서버의 선택으로 복원한다.
  async function schedule(s) {
    if (!live(s)) return;
    s.dirty = true;
    if (s.busy) return;
    s.busy = true;
    sharing.setAttribute('aria-busy', 'true');
    sharingStatus.textContent = '공개 설정 동기화 중…';
    retry.hidden = true;
    try {
      while (live(s) && s.dirty) {
        s.dirty = false;
        const edits = s.edits;
        s.edits = new Map();
        const result = await sync(s, edits);
        if (!live(s)) return;
        if (!s.dirty) {
          reflectSelection(result.total);
          sharingStatus.textContent = result.changed ? '저장 완료 · 공개 요약에 반영했습니다.' : '최신 상태입니다.';
        }
      }
    } catch {
      if (!live(s)) return;
      s.edits.clear();
      reflectSelection(publicTotal);
      sharingStatus.textContent = '저장하지 못했습니다. 공개 상태를 확인하고 변경할 항목을 다시 선택하세요.';
      retry.hidden = false;
    } finally {
      s.busy = false;
      if (live(s)) sharing.removeAttribute('aria-busy');
    }
  }
  fields.addEventListener('change', event => {
    const input = event.target;
    if (!live(session) || !PUBLIC_KEYS.includes(input.dataset.key)) return;
    session.edits.set(input.dataset.key, input.checked);
    schedule(session);
  });
  retry.addEventListener('click', () => schedule(session));
  function disconnect() {
    session?.unsubscribe?.();
    session = null;
    clearReport();
    raceBoard.reset();
    showDashboard(false);
    sharing.hidden = true;
    sharing.open = false;
    sharing.removeAttribute('aria-busy');
    fields.replaceChildren();
    sharingStatus.textContent = '';
    retry.hidden = true;
  }
  authSdk.onAuthStateChanged(auth, user => {
    disconnect();
    login.disabled = Boolean(user);
    if (!user) {
      status.textContent = '상세 기록을 보려면 로그인하세요.';
      return;
    }
    status.textContent = '상세 기록을 불러오는 중입니다.';
    const s = session = { user, edits: new Map(), busy: false, dirty: false, loaded: false };
    s.unsubscribe = dbSdk.onSnapshot(privateRef, { includeMetadataChanges: true }, snapshot => {
      if (!live(s) || snapshot.metadata.fromCache) return;
      const raw = snapshot.data()?.body;
      const body = typeof raw === 'string' ? raw : '';
      if (s.loaded && body === currentBody) return;
      const initial = !s.loaded;
      s.loaded = true;
      clearReport();
      currentBody = body;
      const hasReport = Boolean(stripRaces(body).trim());
      showDashboard(true, hasReport ? '' : '등록된 상세 기록이 없습니다.');
      raceBoard.render(body);
      if (initial) document.querySelector('#dashboard-title').focus();
      if (hasReport) showReport(body);
      else updateNav();
      const selected = s.busy ? Object.fromEntries(selectedKeys().map(k => [k, 0])) : publicTotal;
      populateFields(selected);
      sharing.hidden = false;
      schedule(s);
    }, async error => {
      if (!live(s)) return;
      disconnect();
      const message = error.code === 'permission-denied'
        ? '이 계정에는 상세 기록 열람 권한이 없습니다.'
        : '상세 기록을 불러오지 못했습니다.';
      await authSdk.signOut(auth).catch(() => {});
      if (!auth.currentUser || auth.currentUser === user) {
        login.disabled = false;
        status.textContent = message;
      }
    });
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
    disconnect();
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
