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
  let session=0, stale, frame, hold, target=null, shown=null, heading=null;
  let settle;
  function gate(required) {
    board.classList.toggle('needs-direction',required);
    for (const cell of document.querySelectorAll('#palaceGrid .palace-cell')) cell.inert=required;
    $('#question h2').textContent=required?'点指南针放大':'点方位加人';
    start.querySelector('b').textContent=required?'指南针':'已定向';
    $('[data-action="autofill"]').disabled=required;
    start.setAttribute('aria-label',required?'点击放大指南针，对准正南':'已定向，点此重新测量');
  }
  gate(true);
  function message(mode,title,details) {
    if (guide.dataset.mode!==mode) guide.dataset.mode=mode;
    if (status.textContent!==title) status.textContent=title;
    if (help.textContent!==details) help.textContent=details;
    $('#palaceGrid').classList.toggle('turning',['waiting','moving','holding','tilted'].includes(mode));
    if (mode!=='aligned') clearTimeout(settle);
  }
  // A passive reading can move the small needle, but cannot select a room,
  // request permission, or confirm the orientation before a tap.
  function watchSmall() {
    if (!window.isSecureContext || document.hidden || !window.DeviceOrientationEvent ||
        !board.classList.contains('needs-direction') || board.classList.contains('guiding') ||
        board.classList.contains('reading')) return;
    for (const type of events) window.addEventListener(type,read,true);
  }
  function finishDirection() {
    stop();
    gate(false);
  }
  function resetMeasurement() {
    cancelAnimationFrame(frame);
    clearTimeout(hold);
    frame=hold=0;
    target=shown=heading=null;
    board.classList.remove('aligned','measuring');
    start.classList.remove('live');
    start.style.removeProperty('--north');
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
    gate(board.classList.contains('needs-direction'));
  }
  function unavailable(details) {
    stop();
    guide.hidden=false;
    retry.hidden=false;
    message('error',details.includes('授权')?'未授权':'无信号',details+' 可选择手动定向。');
  }
  function align() {
    hold=0;
    if (heading===null || Math.abs(arc(heading,180))>tolerance) return;
    board.classList.add('aligned');
    message('aligned','保持','已朝南，保持手机方向，点选房间方位。');
    gate(false);
    settle=setTimeout(finishDirection,900);
  }
  function paint() {
    frame=0;
    if (target===null) return;
    const delta=target-shown;
    shown+=Math.abs(delta)<.25 ? delta : delta*(Math.abs(delta)>14 ? .46 : .23);
    // Keep the long south arrow continuous when heading crosses 359° / 0°.
    if (board.classList.contains('guiding')) sight.style.setProperty('--turn',(180-shown)+'deg');
    else start.style.setProperty('--north',(-shown)+'deg');
    if (shown!==target) frame=requestAnimationFrame(paint);
  }
  function read(event) {
    const enlarged=board.classList.contains('guiding');
    const ios=Number.isFinite(event.webkitCompassHeading);
    const absolute=event.absolute===true || event.type==='deviceorientationabsolute';
    if (!ios && (!absolute || !Number.isFinite(event.alpha))) return;
    const raw=ios ? event.webkitCompassHeading : 360-event.alpha;
    const accuracy=event.webkitCompassAccuracy;
    const poor=ios && (raw<0 || (Number.isFinite(accuracy) && (accuracy<0 || accuracy>25)));
    const tilted=Math.abs(event.beta||0)>30 || Math.abs(event.gamma||0)>30;
    clearTimeout(stale);
    stale=setTimeout(enlarged ? ()=>unavailable('方向数据已中断，请重新测量。') : resetMeasurement,8000);
    if (poor || tilted) {
      if (!enlarged) return resetMeasurement();
      if (board.classList.contains('aligned')) gate(true);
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
      if (enlarged) board.classList.add('measuring');
      else start.classList.add('live');
    } else {
      const diff=arc(target,heading);
      if (Math.abs(diff)>.35) target+=diff;
    }
    if (!frame) frame=requestAnimationFrame(paint);
    const degrees=Math.round(heading)%360+'°';
    if (bearing.textContent!==degrees) bearing.textContent=degrees;
    if (!enlarged) return;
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
    if (board.classList.contains('aligned')) gate(true);
    board.classList.remove('aligned');
    const turn=error>0 || offset===180 ? '右转' : '左转';
    $('#turnIcon').classList.toggle('left',turn==='左转');
    message('moving',turn,'还差 '+Math.round(offset)+'°，让长箭头指向屏幕正上方。');
  }
  async function measure() {
    stop();
    gate(true);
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
  $('#manualDirection').addEventListener('click',()=>{
    stop();
    $('#manualConfirm').showModal();
  });
  $('#confirmSouth').addEventListener('click',()=>{
    $('#manualConfirm').close();
    finishDirection();
  });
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
    if (palace && board.classList.contains('aligned')) finishDirection();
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
  // A tap on the fixed controls can otherwise just stop the page's momentum.
  // Ignore drags, multi-touch and cancelled gestures. Suppress the synthetic
  // click only when we handle the tap ourselves.
  const paging=$('#results .paging');
  let tapOrigin;
  paging.addEventListener('touchstart',e=>{
    const button=e.target.closest('button');
    tapOrigin=button && e.touches.length===1 ? {button,point:e.touches[0]} : null;
  },{passive:true});
  function trackTap(e) {
    if (!tapOrigin) return;
    const {point}=tapOrigin;
    const end=e.changedTouches[0];
    if (e.touches.length>1 || Math.hypot(end.clientX-point.clientX,end.clientY-point.clientY)>10) tapOrigin=null;
  }
  paging.addEventListener('touchmove',trackTap,{passive:true});
  paging.addEventListener('touchcancel',()=>{tapOrigin=null});
  paging.addEventListener('touchend',e=>{
    trackTap(e);
    const button=tapOrigin?.button;
    tapOrigin=null;
    if (!button || !e.cancelable || e.touches.length) return;
    const {clientX,clientY}=e.changedTouches[0];
    if (!button.contains(document.elementFromPoint(clientX,clientY))) return;
    e.preventDefault();
    button.click();
  },{passive:false});
  const choices=$('#readingChoices');
  function keepSelectedInView() {
    const selected=choices.querySelector('[aria-pressed="true"]');
    if (selected && choices.clientWidth) choices.scrollLeft=selected.offsetLeft-Math.floor((choices.clientWidth/selected.offsetWidth-1)/2+.01)*selected.offsetWidth;
  }
  window.addEventListener('resize',keepSelectedInView);
  start.addEventListener('click',()=>{
    if (board.classList.contains('guiding')) return closeDial();
    measure();
  });
  function closeDial() {
    stop();
    watchSmall();
  }
  $('#stopCompass').addEventListener('click',closeDial);
  $('[data-action="edit"]').addEventListener('click',()=>queueMicrotask(watchSmall));
  $('#manualConfirm').addEventListener('close',watchSmall);
  window.addEventListener('pageshow',watchSmall);
  watchSmall();
  retry.addEventListener('click',measure);
  $('[data-action="analyze"]').addEventListener('click',stop);
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden) {
      if (board.classList.contains('guiding')) unavailable('已暂停测量，请重新对准正南。');
      else stop();
    } else if (guide.hidden) watchSmall();
  });
  window.addEventListener('pagehide',()=>{
    stop();
    gate(true);
    board.classList.remove('picking');
  });
})();
