// 대시보드 셸: 사이드바 열기·닫기, 메뉴 활성 표시, 로그인 화면과 대시보드 전환.
// detail.js(실제)와 design/preview(로컬 미리보기)가 같이 쓴다.

export function initShell() {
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
  function setActive(link) {
    navLinks.forEach(item => {
      item.classList.toggle('active', item === link);
      if (item === link) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    });
  }

  menuButton.addEventListener('click', () => setMenu(!sidebar.classList.contains('open')));
  scrim.addEventListener('click', () => setMenu(false));
  // 메뉴가 열려 있으면 포커스 위치와 관계없이 Esc로 닫는다
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && sidebar.classList.contains('open')) {
      setMenu(false);
      menuButton.focus();
    }
  });
  navLinks.forEach(link => link.addEventListener('click', () => {
    setActive(link);
    setMenu(false);
  }));

  const isHidden = el => el.closest('[hidden]') !== null;

  // 스크롤 위치에 따라 메뉴 활성 표시(보이는 섹션 중 가장 위)
  let spy = null;
  function watchSections() {
    spy?.disconnect();
    if (!('IntersectionObserver' in window)) return;
    const targets = navLinks.map(link => [link, document.getElementById(link.hash.slice(1))]).filter(([, el]) => el && !isHidden(el));
    const seen = new Map();
    spy = new IntersectionObserver(entries => {
      entries.forEach(e => seen.set(e.target, e.isIntersecting));
      // 개요(main 전체)는 늘 걸리므로, 띠에 걸린 것 중 메뉴 순서상 마지막(가장 구체적인 섹션)을 고른다
      const hits = targets.filter(([, el]) => seen.get(el));
      if (hits.length) setActive(hits[hits.length - 1][0]);
    }, { rootMargin: '-10% 0px -70% 0px' });
    targets.forEach(([, el]) => spy.observe(el));
  }
  function updateNav() {
    navLinks.forEach(link => {
      const target = document.getElementById(link.hash.slice(1));
      link.hidden = !target || isHidden(target);
    });
    watchSections();
  }

  function showDashboard(show, message = '') {
    loginScreen.hidden = show;
    dashboard.hidden = !show;
    dashboardStatus.textContent = message;
    dashboardStatus.hidden = !message;
    if (!show) {
      setMenu(false);
      setActive(navLinks[0]);
      spy?.disconnect();
    }
  }

  return { setMenu, showDashboard, updateNav };
}
