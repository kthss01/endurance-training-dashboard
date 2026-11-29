const login = document.querySelector('#login');
const logout = document.querySelector('#logout');
const status = document.querySelector('#status');
const report = document.querySelector('#report');

function clearReport() {
  report.textContent = '';
  report.hidden = true;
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

  authSdk.onAuthStateChanged(auth, async user => {
    clearReport();
    login.hidden = Boolean(user);
    login.disabled = false;
    logout.hidden = !user;
    if (!user) {
      status.textContent = '상세 기록을 보려면 로그인하세요.';
      return;
    }
    status.textContent = '상세 기록을 불러오는 중입니다.';
    try {
      const snapshot = await dbSdk.getDocFromServer(dbSdk.doc(db, 'privateDashboard', 'latest'));
      if (auth.currentUser !== user) return;
      const body = snapshot.data()?.body;
      if (typeof body === 'string' && body.trim()) {
        report.textContent = body;
        report.hidden = false;
        status.textContent = '';
      } else {
        status.textContent = '등록된 상세 기록이 없습니다.';
      }
    } catch (error) {
      if (auth.currentUser !== user) return;
      status.textContent = error.code === 'permission-denied'
        ? '이 계정에는 상세 기록 열람 권한이 없습니다.'
        : '상세 기록을 불러오지 못했습니다.';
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
