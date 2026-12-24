(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const board = $('#workbench');
  const guide = $('#southGuide');
  const bearing = $('#bearing');
  const status = $('#compassStatus');
  const help = $('#compassHelp');
  const retry = $('#retryCompass');
  const sight = $('.sight');
  const start = document.createElement('button');
  start.id='startCompass';
  start.className='center';
  start.setAttribute('aria-label','中宫，开启指南针对准正南');
  start.setAttribute('aria-pressed','false');
  start.innerHTML='<span class="compass-icon" aria-hidden="true"><i></i></span><b>指南针</b>';
  $('#palaceGrid .center').replaceWith(start);
  $('.demo-grid .center').innerHTML=start.innerHTML;
  const events=['deviceorientationabsolute','deviceorientation'];
  const wrap = a => (a%360+360)%360;
  const arc = (a,b) => wrap(b-a+180)-180;
  // A little hysteresis prevents normal hand tremor toggling a confirmed heading.
  const tolerance=10;
  const releaseAt=14;
  const holdTime=400;
  let session=0, stale, frame, hold, target, shown, heading;
  let locked=false;
  function message(mode,title,details) {
    if (guide.dataset.mode!==mode) guide.dataset.mode=mode;
    if (status.textContent!==title) status.textContent=title;
    if (help.textContent!==details) help.textContent=details;
    // The sensor is optional. Only block placement during active alignment.
    const block=mode==='moving'||mode==='holding'||mode==='waiting'||mode==='tilted';
    if (locked!==block) {
      locked=block;
      // A turn should only pause picking a new direction, never editing a room.
      $('#palaceGrid').classList.toggle('turning',block);
      for (const cell of document.querySelectorAll('#palaceGrid .palace-cell')) cell.inert=block;
    }
  }
  function resetMeasurement() {
    cancelAnimationFrame(frame);
    clearTimeout(hold);
    frame=hold=0;
    target=shown=heading=null;
    board.classList.remove('aligned','measuring');
    bearing.textContent='—';
  }
  function stop() {
    session++;
    for (const type of events) window.removeEventListener(type,read,true);
    clearTimeout(stale);
    resetMeasurement();
    guide.hidden=true;
    board.classList.remove('guiding');
    message('off','','');
    start.setAttribute('aria-pressed','false');
    start.setAttribute('aria-label','中宫，开启指南针对准正南');
  }
  function unavailable(details) {
    stop();
    guide.hidden=false;
    retry.hidden=false;
    message('error',details.includes('授权')?'未授权':'无信号',details+' 可直接点方位。');
  }
  function align() {
    hold=0;
    if (heading===null || Math.abs(arc(heading,180))>tolerance) return;
    board.classList.add('aligned');
    message('aligned','保持','已朝南，保持手机方向，点选房间方位。');
  }
  function paint() {
    frame=0;
    if (target===null) return;
    const delta=target-shown;
    shown+=Math.abs(delta)<.25 ? delta : delta*(Math.abs(delta)>14 ? .46 : .23);
    // Keep the long south arrow continuous when heading crosses 359° / 0°.
    sight.style.setProperty('--turn',(180-shown)+'deg');
    if (shown!==target) frame=requestAnimationFrame(paint);
  }
  function read(event) {
    const ios=Number.isFinite(event.webkitCompassHeading);
    const absolute=event.absolute===true || event.type==='deviceorientationabsolute';
    if (!ios && (!absolute || !Number.isFinite(event.alpha))) return;
    const raw=ios ? event.webkitCompassHeading : 360-event.alpha;
    const accuracy=event.webkitCompassAccuracy;
    const poor=ios && (raw<0 || (Number.isFinite(accuracy) && (accuracy<0 || accuracy>25)));
    const tilted=Math.abs(event.beta||0)>30 || Math.abs(event.gamma||0)>30;
    clearTimeout(stale);
    stale=setTimeout(()=>unavailable('方向数据已中断，请重新测量。'),8000);
    if (poor || tilted) {
      if (guide.dataset.mode!=='tilted') resetMeasurement();
      message('tilted',tilted?'平放':'校准',
        tilted?'屏幕朝上，保持手机水平。':'远离磁性物品，缓慢转动手机后重试。');
      return;
    }
    const rotation=ios && Number.isFinite(window.orientation)
      ? window.orientation : (screen.orientation?.angle ?? window.orientation ?? 0);
    heading=wrap(raw+rotation);
    const error=arc(heading,180);
    const offset=Math.abs(error);
    if (target===null) {
      shown=target=heading;
      board.classList.add('measuring');
    } else {
      const diff=arc(target,heading);
      if (Math.abs(diff)>.35) target+=diff;
    }
    if (!frame) frame=requestAnimationFrame(paint);
    const degrees=Math.round(heading)%360+'°';
    if (bearing.textContent!==degrees) bearing.textContent=degrees;
    // Check the sensor value, not the animation passing through south.
    if (board.classList.contains('aligned') && offset<=releaseAt) return;
    if (offset<=tolerance) {
      if (!hold && !board.classList.contains('aligned')) {
        message('holding','稍等','正在确认正南方向…');
        hold=setTimeout(align,holdTime);
      }
      return;
    }
    clearTimeout(hold);
    hold=0;
    board.classList.remove('aligned');
    const turn=error>0 || offset===180 ? '右转' : '左转';
    $('#turnIcon').classList.toggle('left',turn==='左转');
    message('moving',turn,'还差 '+Math.round(offset)+'°，让长箭头指向屏幕正上方。');
  }
  async function measure() {
    stop();
    const id=session;
    guide.hidden=false;
    retry.hidden=true;
    board.classList.remove('picking');
    board.classList.add('guiding');
    start.setAttribute('aria-pressed','true');
    start.setAttribute('aria-label','关闭指南针，手动选择方位');
    message('waiting','平放','如有提示，请允许访问方向传感器。');
    window.scrollTo(0,0);
    const api=window.DeviceOrientationEvent;
    if (!window.isSecureContext || !api) return unavailable('当前浏览器不支持指南针。');
    try {
      if (typeof api.requestPermission==='function') {
        const permission=await api.requestPermission();
        if (id!==session) return;
        if (permission!=='granted') return unavailable('未获授权，请在浏览器中允许方向访问。');
      }
      if (document.hidden) return unavailable('回到页面后，请重新测量。');
      message('waiting','平放','正在读取方向，目标正南 180°。');
      for (const type of events) window.addEventListener(type,read,true);
      stale=setTimeout(()=>unavailable('未收到可靠的方向数据，请检查权限。'),8000);
    } catch {
      if (id===session) unavailable('无法开启指南针，请检查浏览器权限。');
    }
  }
  // Keep one task visible at a time without duplicating the board or its state.
  const tools=$('#tools');
  const picker=$('#pickerStage');
  const movement=matchMedia('(prefers-reduced-motion: reduce)');
  const behavior=()=>movement.matches?'instant':'smooth';
  const backToBoard=()=>{
    window.scrollTo({top:0,behavior:behavior()});
    $('#palaceGrid .is-active')?.focus({preventScroll:true});
  };
  $('#moreTools').addEventListener('click',()=>tools.showModal());
  tools.addEventListener('click',e=>{
    if(e.target.closest('button:not([data-close])')) tools.close();
  });
  $('#undoReset').addEventListener('click',()=>$('[data-action="undo"]').click());
  const collapse=()=>{
    board.classList.remove('picking');
    backToBoard();
  };
  $('#collapsePicker').addEventListener('click',collapse);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && board.classList.contains('picking') && !picker.hidden && !document.querySelector('dialog[open]')) collapse();
  });
  // The board handles selections at document level before this listener runs.
  window.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if (!button || picker.hidden || document.querySelector('dialog[open]')) return;
    const {palace,action,option}=button.dataset;
    if (action==='clearAll' || action==='replaceAll' || action==='autofill' || action==='edit') return collapse();
    if (palace && guide.dataset.mode==='error') stop();
    if (option==='清空') board.classList.add('picking');
    if (palace || option) {
      const editor=$('#editor');
      if (editor.getBoundingClientRect().bottom>innerHeight) {
        editor.scrollIntoView({block:'end',behavior:behavior()});
      }
    }
  });
  // Let the browser handle reading, vertical scroll, text selection and zoom.
  const article=$('#resultGrid');
  article.addEventListener('toggle',e=>{
    if (e.target.matches('details[open]')) e.target.scrollIntoView({block:'nearest',behavior:behavior()});
  },true);
  let swipe=null;
  article.addEventListener('touchstart',e=>{
    swipe=e.touches.length===1 && !e.target.closest('details') ? e.touches[0] : null;
  },{passive:true});
  article.addEventListener('touchcancel',()=>{swipe=null});
  article.addEventListener('touchend',e=>{
    if (!swipe) return;
    const dx=e.changedTouches[0].clientX-swipe.clientX;
    const dy=e.changedTouches[0].clientY-swipe.clientY;
    swipe=null;
    if (Math.abs(dx)<55 || Math.abs(dx)<Math.abs(dy)*1.8 || window.getSelection()?.toString() || window.visualViewport?.scale>1.01) return;
    $(dx<0?'[data-step="1"]':'[data-step="-1"]').click();
  },{passive:true});
  const choices=$('#readingChoices');
  function keepSelectedInView() {
    const selected=choices.querySelector('[aria-pressed="true"]');
    if (selected && choices.clientWidth) choices.scrollLeft=selected.offsetLeft+(selected.offsetWidth-choices.clientWidth)/2;
  }
  window.addEventListener('resize',keepSelectedInView);
  start.addEventListener('click',()=>{
    if (board.classList.contains('guiding')) return stop();
    measure();
  });
  $('#stopCompass').addEventListener('click',stop);
  retry.addEventListener('click',measure);
  $('[data-action="analyze"]').addEventListener('click',stop);
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && board.classList.contains('guiding')) unavailable('已暂停测量，请重新对准正南。');
  });
  window.addEventListener('pagehide',stop);
})();
