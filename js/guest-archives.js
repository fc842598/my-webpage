// Same browser only. Never transfer sessions, AI transcripts, or account archives.
(() => {
  const hosts = ['https://yuetianai.com', 'https://www.yuetianai.com'];
  if (!hosts.includes(location.origin)) return;
  const peer = hosts.find(origin => origin !== location.origin);
  const keys = { mobile:'wentian-app-archives-v1:local-only', desktop:'ziwei_local_chart_history_v1' };
  function isGuest() {
    try {
      return !['wentian-app-auth-session-v1','yt_mingbook_auth_session_v1']
        .some(key => JSON.parse(localStorage.getItem(key) || 'null')?.user);
    } catch { return false; }
  }
  function ids(item) {
    return [item?.chartRecordId, item?.id, item?.chartData?.chartRecordId, item?.form?.archiveId]
      .filter(id => typeof id === 'string' && id && id.length < 160);
  }
  function rows(kind) {
    const raw = localStorage.getItem(keys[kind]) ??
      (kind === 'mobile' ? localStorage.getItem('wentian-app-archives-v1') : null);
    const value = JSON.parse(raw || '[]');
    if (!Array.isArray(value)) throw Error('invalid archive');
    return value;
  }
  const channel = 'yuetian-guest-import-v1';
  if (location.pathname === '/pages/guest-archives.html') {
    if (parent === window || parent !== top) return;
    window.addEventListener('message', e => {
      const {kind, action, type, selected} = e.data || {};
      if (e.source !== parent || e.origin !== peer || type !== channel ||
          !Object.hasOwn(keys,kind) || !isGuest()) return;
      const records = rows(kind).filter(r => ids(r).length && !r?.form?.remoteRaw &&
        !['default-xie','default-mingzhu'].includes(r.id));
      if (action === 'list') parent.postMessage({type,kind,action,list:records.map(ids)},peer);
      if (action === 'copy' && Array.isArray(selected)) {
        parent.postMessage({type,kind,action,list:records.filter(r => selected.includes(ids(r)[0]))},peer);
      }
    });
    return;
  }
  if (window !== top) return;
  let pending = false;
  const declined = new Set();
  window.offerGuestArchives = (kind, adapter) => {
    if (pending || !Object.hasOwn(keys, kind) || !isGuest() || !adapter.active()) return;
    pending = true;
    const frame = document.createElement('iframe');
    frame.hidden = true;
    frame.referrerPolicy = 'no-referrer';
    frame.src = peer + '/pages/guest-archives.html';
    const send = (action, selected) => frame.contentWindow.postMessage({type:channel,kind,action,selected},peer);
    let approved;
    const stop = () => {
      window.removeEventListener('message', receive);
      clearTimeout(timer);
      frame.remove();
      pending = false;
    };
    const en = document.documentElement.lang.startsWith('en');
    function receive(e) {
      const {type,kind:mode,action,list} = e.data || {};
      if (e.source !== frame.contentWindow || e.origin !== peer || type !== channel ||
          mode !== kind || !Array.isArray(list)) return;
      try {
        if (!isGuest() || !adapter.active()) return stop();
        const local = rows(kind);
        const known = new Set([...local,...adapter.deleted()].flatMap(ids));
        const missing = keys => keys.length && keys.every(id => !known.has(id));
        if (action === 'list' && !approved) {
          const wanted = list.filter(missing).map(keys => keys[0]);
          if (!wanted.length || declined.has(kind)) return stop();
          const host = new URL(peer).hostname;
          const accept = confirm(en
            ? 'Copy '+wanted.length+' missing guest chart(s) from '+host+' in this browser? Originals will stay there.'
            : '本机在 '+host+' 另有 '+wanted.length+' 份访客档案。导入到这里吗？原档案会保留。');
          if (!accept) { declined.add(kind); return stop(); }
          clearTimeout(timer);
          timer = setTimeout(stop,12000);
          approved = wanted;
          return send('copy',approved);
        }
        if (action !== 'copy' || !approved) return;
        const added = [];
        for (const r of list) {
          const names = ids(r);
          if (!approved.includes(names[0]) || !missing(names) || !adapter.valid(r,[...local,...added])) continue;
          added.push(r);
          names.forEach(id => known.add(id));
        }
        if (local.length + added.length > 50) {
          alert(en ? 'Not enough room. Original charts are unchanged.' : '合并后超过 50 份，已保留两边的原档案。');
        } else if (added.length) {
          localStorage.setItem(keys[kind],JSON.stringify([...local,...added]));
          adapter.refresh();
        }
      } catch {
        if (approved) alert(en ? 'Could not import. Check local storage.' : '导入未完成，请检查本机存储空间。');
      }
      stop();
    }
    let timer = setTimeout(stop,12000);
    window.addEventListener('message',receive);
    frame.onload = () => send('list');
    frame.onerror = stop;
    document.body.append(frame);
  };
})();