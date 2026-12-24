(() => {
  'use strict';
  const readStoredSession = () => {
    const keys = [
      'yt_mingbook_auth_session_v1',
      'wentian-app-auth-session-v1',
    ];
    try {
      for (const key of keys) {
        const raw = localStorage.getItem(key);
        const session = raw ? JSON.parse(raw) : null;
        if (session?.access_token && session?.user) return session;
      }
      return null;
    } catch (_) {
      return null;
    }
  };

  const getUserLabel = (session) => {
    const user = session?.user;
    if (!user) return '';
    const raw = String(
      user.user_metadata?.phone
      || user.user_metadata?.name
      || user.user_metadata?.full_name
      || user.email
      || ''
    ).trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 11) return `${digits.slice(0, 3)}****${digits.slice(-4)}`;
    if (raw.includes('@')) {
      const [name, domain] = raw.split('@');
      if (name && domain) return `${name.slice(0, 3)}***@${domain}`;
    }
    return raw || '已登录';
  };

  const syncHomeAuthNav = () => {
    const link = document.getElementById('homeAuthLink');
    const label = document.getElementById('homeAuthLabel');
    if (!link || !label) return;
    const session = readStoredSession();
    const userLabel = getUserLabel(session);
    const loggedIn = !!userLabel;
    link.classList.toggle('is-logged-in', loggedIn);
    link.href = loggedIn ? '/pages/mingbook-onepage.html?entry=member' : '/pages/mingbook-onepage.html?entry=login';
    link.setAttribute('aria-label', loggedIn ? `当前账号：${userLabel}` : '登录');
    label.textContent = loggedIn ? userLabel : '登录';
  };

  syncHomeAuthNav();
  window.addEventListener('storage', (event) => {
    if (event.key === 'yt_mingbook_auth_session_v1' || event.key === 'wentian-app-auth-session-v1') syncHomeAuthNav();
  });
  const dialog = document.querySelector('dialog');
  const panels = document.querySelector('.panels');
  const tabs = [...document.querySelectorAll('.dialog-nav a')];
  function showSection() {
    const current = tabs.find(tab => tab.hash === location.hash);
    if (!current) {
      dialog.close();
      return;
    }
    for (const tab of tabs) {
      const active = current === tab;
      tab.setAttribute('aria-current', String(active));
      document.querySelector(tab.hash).hidden = !active;
    }
    if (!dialog.open) dialog.showModal();
    panels.scrollTop = 0;
    current.focus({ preventScroll: true });
  }
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
  dialog.addEventListener('close', () => {
    if (tabs.some(tab => tab.hash === location.hash)) history.replaceState(null, '', location.pathname + location.search);
  });
  dialog.addEventListener('click', event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    history.replaceState(null, '', link.hash);
    showSection();
  });
  window.addEventListener('hashchange', showSection);
  showSection();
})();
