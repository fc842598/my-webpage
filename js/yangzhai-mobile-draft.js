'use strict';
// The mobile board always opens with an empty board. A saved layout is
// independent of the current screen, direction sensor and reading index.
window.createYangzhaiDraft = function ({key, parse, restore, confirm}) {
  const $=selector=>document.querySelector(selector);
  const actions=$('#draftActions');
  const notice=$('#draftAlert');
  const status=$('#saveStatus');
  let baseline=null, pending=null, last='', current=null, conflict=false, timer;

  function feedback(text) {
    clearTimeout(timer);
    status.textContent=text;
    timer=setTimeout(()=>status.textContent='',2500);
  }
  function warn(text, changed=false) {
    notice.querySelector('span').textContent=text;
    $('#syncDraft').hidden=$('#useCurrent').hidden=!changed;
    notice.hidden=false;
  }
  function offer(raw) {
    baseline=raw;
    pending=parse(raw);
    actions.hidden=!pending;
    if (pending) {
      const n=Object.keys(pending.placements).length;
      actions.querySelector('#resumeDraft span').textContent=n+' 个方位';
    }
  }
  function read() {
    try {return localStorage.getItem(key)}
    catch {warn('浏览器存储不可用，退出后无法恢复。');return undefined}
  }
  function changed(raw) {
    if (raw===undefined || raw===baseline) return;
    if (!current && !conflict) {
      offer(raw);
      return;
    }
    conflict=true;
    warn(raw?'另一页已更新，本页暂停保存':'另一页已清空，本页暂停保存',true);
  }
  function write(layout,force=false) {
    const found=read();
    if (found===undefined) return false;
    if (!force && (conflict || found!==baseline)) {
      conflict=true;
      warn(found?'另一页已更新，本页暂停保存':'另一页已清空，本页暂停保存',true);
      return false;
    }
    // Keep the existing mobile app's versioned storage format. Preview data stays isolated.
    const record=layout && key==='wentian-yangzhai-state-v1' ? {
      version:3, activePalace:layout.active, placements:layout.placements,
      elderAges:layout.elderAges, expanded:{}, pendingItems:[]
    } : layout;
    const raw=record?JSON.stringify(record):null;
    try {
      if (raw) localStorage.setItem(key,raw);
      else localStorage.removeItem(key);
    } catch {
      warn(raw?'本次未保存，请检查浏览器存储。':'清除未保存，旧记录可能仍在。');
      return false;
    }
    baseline=raw;
    pending=null;
    conflict=false;
    actions.hidden=notice.hidden=true;
    feedback(raw?'已存本机':'已清空');
    return true;
  }
  function signature(data) {
    return data?JSON.stringify([data.placements,data.elderAges]):'';
  }
  function load(raw) {
    if (raw===undefined) return;
    baseline=raw;
    current=parse(raw);
    pending=null;
    last=signature(current);
    conflict=false;
    notice.hidden=actions.hidden=true;
    restore(current);
    feedback(current?'已恢复':'已同步');
  }
  $('#resumeDraft').addEventListener('click',()=>load(read()));
  $('#deleteDraft').addEventListener('click',()=>{
    confirm('删除上次记录？','此浏览器中保存的人员和房间将一并删除。','删除',()=>write(null));
  });
  $('#syncDraft').addEventListener('click',()=>load(read()));
  $('#useCurrent').addEventListener('click',()=>{
    confirm('以本页为准？','这将覆盖另一页保存的安排。','确认覆盖',()=>write(current,true));
  });
  window.addEventListener('storage',event=>{
    if (event.key===key || event.key===null) changed(read());
  });
  window.addEventListener('pageshow',event=>{if (event.persisted) changed(read())});
  offer(read()??null);

  return {
    beforeReplace(proceed) {
      if (!pending) return false;
      confirm('开始新安排？','保存后将替换上次的记录。','开始新的',proceed);
      return true;
    },
    update(state) {
      const data=Object.keys(state.placements).length
        ? {active:state.active,placements:state.placements,elderAges:state.elderAges} : null;
      const next=signature(data);
      if (next===last) return;
      current=data;
      last=next;
      write(data);
    }
  };
};
