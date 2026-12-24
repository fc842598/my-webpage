(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const bench = $('#workbench');
  const textArea = $('#resultGrid');
  const expand = $('#expandText');
  function updateReading() {
    const full=bench.classList.contains('full-text');
    expand.setAttribute('aria-expanded',String(full));
    expand.textContent=full?'显示九宫格':'展开阅读';
    textArea.classList.toggle('can-scroll',textArea.scrollHeight - textArea.clientHeight - textArea.scrollTop > 3);
  }
  expand.addEventListener('click',()=>{
    bench.classList.toggle('full-text');
    window.scrollTo(0,0);
    updateReading();
  });
  $('[data-action="edit"]').addEventListener('click',()=>bench.classList.remove('full-text'));
  textArea.addEventListener('scroll',updateReading,{passive:true});
  new ResizeObserver(updateReading).observe(textArea);
  new MutationObserver(updateReading).observe(textArea,{childList:true});
  updateReading();
  const dialog = $('#compassHelp');
  const status = $('#compassStatus');
  const value = $('#bearing');
  const use = $('#useBearing');
  const retry = $('#retryCompass');
  const rotor = $('.rotor');
  const resetText = '等待方向数据';
  const sectors = ['kan','gen','zhen','xun','li','kun','dui','qian'];
  const names = ['正北','东北','正东','东南','正南','西南','正西','西北'];
  const wrap = a => (a % 360 + 360) % 360;
  const arc = (a,b) => wrap(b-a+180)-180;
  const center = $('#palaceGrid .center');
  const start = document.createElement('button');
  start.id='startCompass';
  start.className='center';
  start.setAttribute('aria-label','中宫，打开手机指南针');
  start.innerHTML='<span class="compass-icon" aria-hidden="true"><i></i></span><b>指南针</b>';
  center.replaceWith(start);
  $('.demo-grid .center').innerHTML=start.innerHTML;
  names.forEach((label,i)=>{
    const tick = document.createElement('span');
    tick.style.setProperty('--angle',(i*45)+'deg');
    tick.innerHTML='<b>'+label.replace('正','')+'</b>';
    rotor.append(tick);
  });
  let generation=0, timeout, frame, shown, target, selected, lastEvent;
  const orientationEvents=['deviceorientationabsolute','deviceorientation'];
  function stop() {
    generation++;
    for (const name of orientationEvents) window.removeEventListener(name,read,true);
    cancelAnimationFrame(frame);
    clearTimeout(timeout);
    frame=0;
    selected=null;
    shown=target=null;
    use.disabled=true;
    rotor.classList.remove('live');
  }
  function unavailable(message) {
    stop();
    value.textContent='暂时无法测量';
    status.textContent=message;
    use.hidden=true;
    retry.hidden=false;
  }
  function paint() {
    frame=0;
    if (target==null) return;
    const delta=target-shown;
    shown+=Math.abs(delta)<.35 ? delta : delta*(Math.abs(delta)>14 ? .48 : .22);
    // Keep the rotation continuous as magnetic north crosses 359° / 0°.
    rotor.style.setProperty('--heading',shown+'deg');
    const heading=wrap(shown);
    const nearest=Math.round(heading/45)%8;
    const degrees=Math.round(heading)%360;
    const display=names[nearest]+'  '+degrees+'°';
    if (value.textContent!==display) value.textContent=display;
    const steady=Math.abs(target-shown)<5;
    const safe=steady && Math.abs(arc(nearest*45,heading))<21.5;
    selected=safe?nearest:null;
    use.disabled=!safe;
    const label=safe?'选用'+names[nearest]+'方位':steady?'接近两个方位的分界':'请稍停';
    const hint=safe?'确认后选中方位，再点家人或房间。':steady?'请重新对准房间中心，或手动选方位。':'正在转动，请保持手机平稳。';
    if (use.textContent!==label) use.textContent=label;
    if (status.textContent!==hint) status.textContent=hint;
    if (shown!==target) frame=requestAnimationFrame(paint);
  }
  function read(event) {
    const ios=Number.isFinite(event.webkitCompassHeading);
    const absolute=event.absolute===true || event.type==='deviceorientationabsolute';
    if (!ios && (!absolute || !Number.isFinite(event.alpha))) return;
    const raw=ios?event.webkitCompassHeading:360-event.alpha;
    const accuracy=event.webkitCompassAccuracy;
    const poor=ios && (raw<0 || (Number.isFinite(accuracy) && (accuracy<0 || accuracy>45)));
    const tilted=Math.abs(event.beta||0)>35 || Math.abs(event.gamma||0)>35;
    if (poor || tilted) {
      cancelAnimationFrame(frame);
      frame=0;
      selected=null;
      use.disabled=true;
      use.textContent='请调整手机';
      value.textContent=tilted?'请平放手机':'请校准指南针';
      status.textContent=tilted?'屏幕朝上，手机保持水平。':'请远离磁性物品，缓慢转动手机后重试。';
      return;
    }
    // WebKit reports the screen angle relative to the hardware's natural orientation,
    // which may differ from the portrait reference of its compass heading.
    const rotation=ios && Number.isFinite(window.orientation)
      ? window.orientation : (screen.orientation?.angle ?? window.orientation ?? 0);
    const heading=wrap(raw+rotation);
    clearTimeout(timeout);
    timeout=setTimeout(()=>unavailable('方向数据已中断，请重新测量或手动选择。'),8000);
    const now=performance.now();
    if (target==null) {
      shown=target=heading;
      rotor.classList.add('live');
    } else {
      if (now-lastEvent<40 && !use.disabled && Math.abs(arc(target,heading))<2) return;
      const delta=arc(target,heading);
      if (Math.abs(delta)<.8 && !use.disabled) return;
      target+=delta;
    }
    lastEvent=now;
    if (!frame) frame=requestAnimationFrame(paint);
  }
  async function measure() {
    stop();
    const session=generation;
    retry.hidden=true;
    use.hidden=false;
    use.textContent=resetText;
    rotor.style.removeProperty('--heading');
    value.textContent='读取中…';
    status.textContent='如有提示，请允许访问方向传感器。';
    const api=window.DeviceOrientationEvent;
    if (!window.isSecureContext || !api) return unavailable('当前浏览器不支持指南针，请在手机浏览器中打开或手动选方位。');
    try {
      if (typeof api.requestPermission==='function') {
        const result=await api.requestPermission();
        if (session!==generation || !dialog.open) return;
        if (result!=='granted') return unavailable('未获授权。请在浏览器中允许方向访问，或手动选择。');
      }
      if (document.hidden) return unavailable('返回页面后，请重新测量。');
      status.textContent='正在连接方向传感器，请保持手机水平。';
      for (const name of orientationEvents) window.addEventListener(name,read,true);
      timeout=setTimeout(()=>unavailable('没有收到可靠的方向数据。请检查权限，或按户型图手动选择。'),8000);
    } catch {
      if (session===generation) unavailable('未能开启指南针。请检查浏览器权限，或手动选择。');
    }
  }
  start.addEventListener('click',()=>{
    dialog.showModal();
    measure();
  });
  retry.addEventListener('click',measure);
  use.addEventListener('click',()=>{
    if (selected==null || use.disabled) return;
    const cell=$('[data-palace="'+sectors[selected]+'"]');
    dialog.close();
    stop();
    if ($('#workbench').classList.contains('reading')) $('[data-action="edit"]').click();
    cell.click();
    cell.focus({preventScroll:true});
  });
  dialog.addEventListener('close',()=>{if(!dialog.open) stop()});
  document.addEventListener('visibilitychange',()=>{
    if (document.hidden && dialog.open) unavailable('为避免沿用旧读数，已暂停测量。');
  });
  window.addEventListener('pagehide',stop);
})();
