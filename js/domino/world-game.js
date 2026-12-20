import { setSound,knock,playTone,cheer } from './sound.js?v=1';
import { Shop, gearInfo } from './shop.js?v=4';
import { LIMIT,TYPES,THEMES,coords,forwardCell,direction,lineCells,blank,starterWorld,templateWorld,challengeWorld,raceWorld,plan,pack,unpack,shareCode,readShare } from './world-model.js?v=2';
import { WorldScene } from './world-scene.js?v=2';

const $=id=>document.getElementById(id);
const all=selector=>[...document.querySelectorAll(selector)];
const key='domino-world-v1';
const directions=['↑','↗','→','↘','↓','↙','←','↖'];
const palette=['#f85b55','#ffa43b','#fadc47','#62cb73','#32cbd4','#54a3ed','#9271ec','#f77dae'];
const tasks=[
  {id:'fallen',name:'推倒 100 块骨牌',target:100,bonus:30},
  {id:'wins',name:'完成 1 次闯关或赢得竞速',target:1,bonus:35},
  {id:'gears',name:'触发 3 次机关',target:3,bonus:40}
];
function loadState(){
  try{
    const s=JSON.parse(localStorage.getItem(key))||{};
    return {auto:s.auto||null,slots:Array.isArray(s.slots)?s.slots.slice(0,12):[],
      finished:Array.isArray(s.finished)?s.finished.filter(n=>Number.isInteger(n)&&n>=1&&n<=100):[],
      stage:Number.isInteger(s.stage)?Math.max(1,Math.min(100,s.stage)):1,
      daily:s.daily||null};
  }catch{return {auto:null,slots:[],finished:[],stage:1,daily:null};}
}
const state=loadState();
function day(){
  const d=new Date();
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
}
function daily(){
  if(state.daily?.day!==day()||!Array.isArray(state.daily.paid)||!tasks.every(t=>Number.isFinite(state.daily[t.id])))state.daily={day:day(),fallen:0,wins:0,gears:0,paid:[]};
  return state.daily;
}
function writeState(){
  try{localStorage.setItem(key,JSON.stringify(state));return true;}catch{return false;}
}
let sandbox;
try{sandbox=state.auto?unpack(state.auto):starterWorld();}catch{sandbox=starterWorld();}
let world=sandbox,mode='build',level=state.stage,tool='tile',brush='normal',dir=2,color=0;
let landShape='block',landLevel=1,gear=null,mark='start',erase='tile',tempo=1,sound=true,history=[],imported=false;
let scene,activeRun=null,frame=0,toastTimer=0,renderFrame=0,celebFrame=0;
const shop=new Shop(id=>{
  if(mode!=='build')switchMode('build');
  if(activeRun)stand();
  gear=id;setTool('gear');notice('点骨牌安装 '+gearInfo(id).name);
});

function notice(text){
  clearTimeout(toastTimer);
  $('toast').textContent=text;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,2300);
}
function saveAuto(){
  if(mode==='build'&&!imported)state.auto=pack(sandbox);
  writeState();
}
function copyBoard(){
  return {tiles:new Map([...world.tiles].map(([i,t])=>[i,{...t}])),land:new Map([...world.land].map(([i,t])=>[i,{...t}])),
    starts:[...world.starts],goals:[...world.goals]};
}
function snapshot(){
  history.push(copyBoard());
  if(history.length>32)history.shift();
}
function scheduleDraw(){
  if(renderFrame)return;
  renderFrame=requestAnimationFrame(()=>{renderFrame=0;scene.rebuild(world);refresh();});
}
function refresh(){
  $('mapName').textContent=world.name;
  $('mapCount').textContent=world.tiles.size+' / '+LIMIT+' 块';
  $('undo').disabled=!!activeRun||!history.length;
  $('stand').disabled=!activeRun;
  $('play').disabled=!world.tiles.size;
  $('play').classList.toggle('paused',!!activeRun?.paused);
  $('play').querySelector('span').textContent=activeRun?(activeRun.done?'再推一次':activeRun.paused?'继续':'暂停'):mode==='race'?'开始竞速':'推一下';
  $('play').firstChild.textContent=activeRun&&!activeRun.paused&&!activeRun.done?'Ⅱ ':'▶ ';
  $('modeExtra').querySelector('small').textContent=mode==='challenge'?'选关':mode==='race'?'重开':'更多';
  $('library').hidden=mode!=='build';
  $('theme').hidden=mode==='challenge';
  all('.toolrow button').forEach(btn=>{
    const name=btn.dataset.tool;
    btn.setAttribute('aria-pressed',String(name===tool));
    btn.disabled=!!activeRun?.running||(mode==='challenge'&&!['tile','move','erase'].includes(name))||
      (mode==='race'&&['land','marker','gear'].includes(name));
  });
  const info=$('modeInfo');
  info.hidden=false;
  if(activeRun){
    const count=activeRun.count||0;
    if(mode==='race'){
      const p=activeRun.plan,ms=activeRun.time;
      const clock=i=>p.times.has(i)&&ms>=p.times.get(i)?(p.times.get(i)/1000).toFixed(1)+'秒':(ms/1000).toFixed(1)+'秒';
      info.textContent='🔴 你 '+clock(world.goals[0])+'　🔵 对手 '+clock(world.goals[1]);
    }else info.textContent='连倒 '+count+' / '+world.tiles.size+' 块'+(activeRun.paused?' · 已暂停':'');
  }else if(mode==='challenge'){
    const missing=[...world.hints.keys()].filter(i=>!world.tiles.has(i)).length;
    info.textContent='第 '+level+' / 100 关 · 剩 '+missing+' 个缺口 · 可摆 '+remainingBudget()+' 块';
  }else if(mode==='race'){
    const missing=[...world.hints.keys()].filter(i=>!world.tiles.has(i)).length;
    info.textContent='红色是你的 · 剩 '+missing+' 个缺口 · 蓝色对手与你同时出发。';
  }
  else if(tool==='move')info.textContent='单指拖动地图 · 双指缩放或旋转';
  else if(tool==='land')info.textContent='点或拖动地格建造 · '+landLevel+' 层 · '+({block:'地块',ramp:'斜坡',stairs:'楼梯',bridge:'桥梁'}[landShape]);
  else if(tool==='gear')info.textContent=gear?'点骨牌安装 '+gearInfo(gear).name:'从商店选择已解锁的机关';
  else if(tool==='marker')info.textContent=mark==='start'?'点骨牌设置起点（绿圈）':'点地格设置终点旗帜';
  else if(tool==='erase')info.textContent='点或拖动擦除'+(erase==='tile'?'骨牌':'地形');
  else info.textContent='点格子摆一块 · 拖动排成路线 · 两指缩放旋转';
  const d=daily();
  $('taskBadge').hidden=!tasks.some(t=>d[t.id]<t.target);
}
function option(text,onClick,selected=false,ariaTitle=''){
  const b=document.createElement('button');b.textContent=text;
  b.setAttribute('aria-pressed',String(selected));
  if(ariaTitle)b.setAttribute('aria-label',ariaTitle);
  b.addEventListener('click',onClick);
  $('options').append(b);return b;
}
function options(){
  const node=$('options');node.replaceChildren();
  if(tool==='tile'){
    if(mode==='challenge'){
      const span=document.createElement('span');span.className='option-note';span.textContent='点金色圆圈自动摆正骨牌，补好后推倒。';node.append(span);return;
    }
    option('方向 '+directions[dir],()=>{dir=(dir+1)%8;options();},false,'旋转骨牌方向');
    for(const type of TYPES)option(type.name,()=>{brush=type.id;options();},brush===type.id);
    const c=option('换色',()=>{color=(color+1)%palette.length;options();},false,'换骨牌颜色');
    c.style.borderLeft='7px solid '+palette[color];
  }else if(tool==='land'){
    option('− 层',()=>{landLevel=Math.max(0,landLevel-1);options();refresh();});
    option(landLevel+' 层',()=>{landLevel=(landLevel+1)%7;options();refresh();},true);
    option('+ 层',()=>{landLevel=Math.min(6,landLevel+1);options();refresh();});
    for(const [id,name] of [['block','地块'],['ramp','斜坡'],['stairs','楼梯'],['bridge','桥梁']])
      option(name,()=>{landShape=id;options();refresh();},landShape===id);
    option(directions[dir],()=>{dir=(dir+1)%8;options();});
  }else if(tool==='gear'){
    option(gear?gearInfo(gear).icon+' '+gearInfo(gear).name:'选择机关',()=>shop.open(),!!gear);
    option('移除机关',()=>{gear=null;options();refresh();});
    option('机关商店',()=>shop.open());
  }else if(tool==='marker'){
    option('绿色起点',()=>{mark='start';options();refresh();},mark==='start');
    option('终点旗帜',()=>{mark='goal';options();refresh();},mark==='goal');
    option('清除标记',()=>{snapshot();world.starts=[];world.goals=[];saveAuto();scheduleDraw();});
  }else if(tool==='erase'){
    option('擦骨牌',()=>{erase='tile';options();refresh();},erase==='tile');
    if(mode==='build'){
      option('擦地形',()=>{erase='land';options();refresh();},erase==='land');
      option('清除全部',clearBoard);
    }
  }else{
    option('居中',()=>scene.fit());
    option('全地图',()=>scene.fit(true));
    option('旋转90°',()=>scene.rotate(Math.PI/2));
  }
}
function setTool(name){
  if(activeRun?.running)return;
  if(mode==='challenge'&&!['tile','move','erase'].includes(name))return;
  if(mode==='race'&&['land','marker','gear'].includes(name))return;
  if(activeRun?.done)stand();
  tool=name;options();refresh();
}
function switchMode(name){
  if(mode===name)return;
  if(mode==='build')saveAuto();
  stopRun();
  mode=name;history=[];
  if(name==='build')world=sandbox;
  if(name==='challenge')world=challengeWorld(level);
  if(name==='race')world=raceWorld();
  tool='tile';dir=2;erase='tile';
  all('.modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  scene.rebuild(world);scene.fit();options();refresh();
}
function remainingBudget(){
  if(mode!=='challenge')return LIMIT-world.tiles.size;
  return Math.max(0,world.budget-[...world.tiles.keys()].filter(id=>!world.fixed.has(id)).length);
}
function editAllowed(id){
  if(id<0||!!activeRun?.running)return false;
  if(mode==='challenge'&&world.fixed.has(id))return false;
  if(mode==='race'&&(coords(id).z>=19||world.fixed.has(id)))return false;
  return true;
}
function applyCell(id,previous,single=false){
  if(!editAllowed(id))return false;
  if(tool==='tile'){
    const existing=world.tiles.get(id);
    if(existing){
      if(single&&mode!=='challenge'){existing.dir=dir;existing.type=brush;existing.color=color;return true;}
      return false;
    }
    if(world.tiles.size>=LIMIT||remainingBudget()<=0){notice(mode==='challenge'?'骨牌用完了，擦掉摆错的再试':'已经摆满 1000 块');return false;}
    const hint=world.hints.get(id);
    if(hint&&(mode==='challenge'||mode==='race'))world.tiles.set(id,{...hint});
    else{
      const d=previous>=0?direction(previous,id):dir;
      world.tiles.set(id,{type:brush,dir:d,color:color,gear:null});
    }
    if(previous>=0&&mode!=='challenge'&&stroke.tail===previous&&!world.fixed.has(previous)){
      const prior=world.tiles.get(previous);
      if(prior)prior.dir=direction(previous,id);
    }
    stroke.following=false;
    stroke.tail=hint?-1:id;
    if(!world.starts.length&&world.tiles.size===1)world.starts=[id];
    if(mode==='build')color=(color+1)%palette.length;
    return true;
  }
  if(tool==='land'&&mode==='build'){
    if(landLevel===0)world.land.delete(id);
    else world.land.set(id,{level:landLevel,shape:landShape,dir});
    return true;
  }
  if(tool==='gear'&&mode==='build'){
    const t=world.tiles.get(id);
    if(!t){notice('先摆好骨牌再安装机关');return false;}
    t.gear=t.gear===gear?null:gear;
    return true;
  }
  if(tool==='erase'){
    if(erase==='land'&&mode==='build')return world.land.delete(id);
    const removed=world.tiles.delete(id);
    if(mode==='build'){
      world.starts=world.starts.filter(x=>x!==id);
      world.goals=world.goals.filter(x=>x!==id);
    }
    return removed||stroke.before.goals.length!==world.goals.length;
  }
  if(tool==='marker'&&mode==='build'){
    const list=mark==='start'?world.starts:world.goals;
    if(mark==='start'&&!world.tiles.has(id)){notice('起点需要有骨牌');return false;}
    const at=list.indexOf(id);
    if(at>=0)list.splice(at,1);else if(list.length<8)list.push(id);else return false;
    return true;
  }
  return false;
}
const fingers=new Map();
let gesture=null,stroke=null,pair=null;
function finishStroke(){
  if(!stroke)return;
  if(stroke.changed){
    history.push(stroke.before);
    if(history.length>32)history.shift();
    saveAuto();options();refresh();
  }
  stroke=null;
}
function startStroke(){
  if(activeRun?.done)stand();
  if(!stroke)stroke={before:copyBoard(),changed:false,last:-1,tail:-1};
}
function recordChange(){
  stroke.changed=true;
  scheduleDraw();
  knock(world.tiles.size,tool==='erase'?'erase':'place');
}
function drawTo(id,single=false){
  if(id<0||(!single&&id===stroke?.last)||tool==='move'||activeRun?.running)return;
  startStroke();
  const last=stroke.last;
  const cells=last>=0&&['tile','land'].includes(tool)?lineCells(last,id):[id];
  let previous=last,updated=false;
  for(const cell of cells){
    if(cell===previous&&!single)continue;
    if(applyCell(cell,previous,single))updated=true;
    else if(tool==='tile'){
      // Only the open end touched at the start may turn. Never redirect a
      // completed route when the finger crosses or retraces it.
      const tile=world.tiles.get(cell);
      const prior=world.tiles.get(previous);
      stroke.following=previous<0||!!(stroke.following&&prior&&forwardCell(previous,prior)===cell);
      stroke.tail=stroke.following&&tile&&!tile.gear&&!world.tiles.has(forwardCell(cell,tile))?cell:-1;
    }
    previous=cell;
  }
  stroke.last=id;
  if(updated)recordChange();
}
function sweep(a,b,single=false){
  startStroke();
  stroke.targets??=scene.brushTargets(erase==='land');
  let hits=stroke.targets(a,b);
  if(single){
    const exact=scene.pick(b.x,b.y,erase==='tile');
    const layer=erase==='land'?world.land:world.tiles;
    hits=layer.has(exact)||world.goals.includes(exact)?[{id:exact}]:hits.slice(0,1);
  }
  let changed=false;
  for(const {id} of hits)if(applyCell(id,-1))changed=true;
  if(changed)recordChange();
}
function pairData(){
  const [a,b]=[...fingers.values()];
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y),angle:Math.atan2(b.y-a.y,b.x-a.x)};
}
function bindCanvas(){
  const cv=scene.canvas;
  cv.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    e.preventDefault();cv.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size===1){gesture={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};}
    if(fingers.size===2){finishStroke();gesture=null;pair=pairData();}
  });
  cv.addEventListener('pointermove',e=>{
    if(!fingers.has(e.pointerId)){
      if(e.pointerType==='mouse'&&!activeRun?.running)scene.point(e.clientX,e.clientY);
      return;
    }
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(fingers.size>1){
      const next=pairData();
      if(pair){
        scene.pan(next.x-pair.x,next.y-pair.y);
        if(next.d>15&&pair.d>15)scene.zoomBy(pair.d/next.d);
        let delta=next.angle-pair.angle;
        if(delta>Math.PI)delta-=2*Math.PI;
        if(delta<-Math.PI)delta+=2*Math.PI;
        scene.rotate(-delta);
      }
      pair=next;return;
    }
    if(!gesture)return;
    if(tool==='tile'||tool==='erase'||tool==='land'){
      for(const sample of e.getCoalescedEvents?.()||[])move(sample);
    }
    move(e);
  });
  function move(e){
    const here={x:e.clientX,y:e.clientY};
    const prev={x:gesture.lastX,y:gesture.lastY};
    if(here.x===prev.x&&here.y===prev.y)return;
    if(!gesture.moved){
      if(Math.hypot(here.x-gesture.x,here.y-gesture.y)<=5)return;
      gesture.moved=true;
      if(tool!=='move'&&tool!=='erase'&&!activeRun?.running){
        let first=scene.pick(gesture.x,gesture.y,false);
        if(tool==='tile'&&mode==='build'){
          const targets=scene.brushTargets();
          const hit=targets(gesture)[0];
          const tile=world.tiles.get(hit?.id);
          if(tile&&!world.tiles.has(forwardCell(hit.id,tile))){
            first=hit.id;
            // On a tilted map the top of a tile projects onto the row behind it.
            // Start at its base, then ease back under the finger over six cells.
            gesture.offset=Math.max(0,hit.baseY-gesture.y);
            gesture.range=6*scene.canvas.clientHeight/scene.zoom;
          }
        }
        drawTo(first);
      }
    }
    if(tool==='move'||activeRun?.running)scene.pan(here.x-prev.x,here.y-prev.y);
    else if(tool==='erase')sweep(prev,here);
    else{
      const travel=Math.hypot(here.x-gesture.x,here.y-gesture.y);
      const shift=gesture.offset?gesture.offset*Math.max(0,1-travel/gesture.range):0;
      drawTo(scene.pick(here.x,here.y+shift,!['tile','land'].includes(tool)));
    }
    gesture.lastX=here.x;gesture.lastY=here.y;
  }
  function release(e){
    if(!fingers.has(e.pointerId))return;
    if(fingers.size===1&&gesture&&e.type==='pointerup'){
      move(e);
      if(!gesture.moved){
        if(tool==='erase'&&!activeRun?.running)sweep(gesture,gesture,true);
        else{
          const hint=tool==='tile'&&mode!=='build'?scene.pickHint(e.clientX,e.clientY):-1;
          const id=hint>=0?hint:scene.pick(e.clientX,e.clientY,true);
          if(tool==='move'){
            if(id>=0&&world.tiles.has(id)&&!activeRun)begin([id]);
          }else drawTo(id,true);
        }
      }
    }
    fingers.delete(e.pointerId);
    if(fingers.size<2){pair=null;gesture=null;finishStroke();}
    scene.cursor.visible=false;
  }
  cv.addEventListener('pointerup',release);cv.addEventListener('pointercancel',release);
  cv.addEventListener('lostpointercapture',release);
  window.addEventListener('blur',()=>{fingers.clear();gesture=pair=null;finishStroke();});
  cv.addEventListener('wheel',e=>{e.preventDefault();scene.zoomBy(Math.exp(e.deltaY*.001));},{passive:false});
  cv.addEventListener('contextmenu',e=>e.preventDefault());
}
function stopRun(){
  stopCelebration();
  cancelAnimationFrame(frame);frame=0;activeRun=null;
  if(renderFrame){cancelAnimationFrame(renderFrame);renderFrame=0;}
}
function stand(){
  stopRun();scene.animate(null,0);refresh();options();
}
function begin(starts=null){
  if(!world.tiles.size){notice('先摆几块骨牌吧');return;}
  if(activeRun?.done)stand();
  if(activeRun?.running){
    activeRun.paused=!activeRun.paused;
    activeRun.last=0;
    refresh();
    if(!activeRun.paused){cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);}
    return;
  }
  const selected=starts?.length?starts:world.starts.length?world.starts:[world.tiles.keys().next().value];
  const p=plan(world,selected);
  if(!p.ordered.length){notice('请在骨牌上设置绿色起点');return;}
  activeRun={plan:p,time:0,last:0,count:0,paused:false,running:true,done:false};
  playTone(660,.12);refresh();frame=requestAnimationFrame(tick);
}
function tick(now){
  frame=0;
  if(!activeRun?.running||activeRun.paused)return;
  const r=activeRun;
  const delta=r.last?Math.min(1000,now-r.last):0;
  r.last=now;r.time+=delta*tempo;
  const events=r.plan.ordered;
  const before=r.count;
  while(r.count<events.length&&events[r.count][1]<=r.time)r.count++;
  if(r.count>before){
    const tile=world.tiles.get(events[r.count-1][0]);
    knock(r.count,tile.gear?'gear':tile.type);
  }
  scene.animate(r.plan,r.time);
  if(r.count!==r.lastCount||mode==='race'){r.lastCount=r.count;refresh();}
  if(r.time>=r.plan.duration){finishRun(r);return;}
  frame=requestAnimationFrame(tick);
}
function finishRun(r){
  r.running=false;r.done=true;
  const allFell=r.count===world.tiles.size;
  const goals=world.goals.map(id=>r.plan.times.get(id)??Infinity);
  const cleared=mode==='challenge'&&goals.every(Number.isFinite);
  const wonRace=mode==='race'&&Number.isFinite(goals[0])&&goals[0]<goals[1];
  const playerCount=mode==='race'?r.plan.ordered.filter(([id])=>coords(id).z<19).length:r.count;
  const combo=Math.floor(playerCount/20)*3;
  let bonus=combo;
  if(cleared){
    const first=!state.finished.includes(level);
    if(first){state.finished.push(level);bonus+=15+Math.floor(level/5);}
    state.stage=Math.max(state.stage,Math.min(100,level+1));
  }
  if(wonRace)bonus+=20;
  const d=daily();
  d.fallen+=playerCount;d.gears+=r.plan.links.length;
  if(cleared||wonRace)d.wins++;
  const earnedTasks=[];
  for(const t of tasks){
    if(d[t.id]>=t.target&&!d.paid.includes(t.id)){
      d.paid.push(t.id);bonus+=t.bonus;earnedTasks.push(t.name);
    }
  }
  shop.reward(playerCount+bonus);writeState();refresh();
  const victory=mode==='challenge'?cleared:mode==='race'?wonRace:allFell||world.goals.length&&goals.every(Number.isFinite);
  if(victory){celebrate();cheer();[659,784,1047,1319].forEach((hz,i)=>setTimeout(()=>playTone(hz,.24),i*110));}
  const title=mode==='challenge'?(cleared?'闯关成功！':'再接通最后的路线'):mode==='race'?(wonRace?'你赢啦！':'对手获胜'):allFell?'全部倒下啦！':'连锁完成！';
  $('resultTitle').textContent=title;
  const body=$('resultBody');body.replaceChildren();
  const large=document.createElement('div');large.className='result-big';large.textContent='🪙 +'+(playerCount+bonus)+' 金币';
  const details=document.createElement('p');details.className='result-detail';
  details.textContent=(mode==='race'?'你推倒 '+playerCount+' 块':'倒下 '+r.count+' / '+world.tiles.size+' 块')+' · 连击奖励 '+combo+' 金币';
  body.append(large,details);
  if(mode==='race'){
    const text=document.createElement('p');text.className='result-detail';
    text.textContent='你的成绩 '+(Number.isFinite(goals[0])?(goals[0]/1000).toFixed(2)+' 秒':'未到终点')+' · 对手 '+(Number.isFinite(goals[1])?(goals[1]/1000).toFixed(2)+' 秒':'未到终点');body.append(text);
  }
  if(earnedTasks.length){
    const text=document.createElement('p');text.className='result-detail';text.textContent='🎁 已完成每日任务：'+earnedTasks.join('、');body.append(text);
  }
  $('resultNext').hidden=!(cleared&&level<100);
  $('resultReset').textContent=mode==='challenge'&&!cleared?'继续搭建':'再玩一次';
  const reveal=()=>{
    if(activeRun!==r)return;
    if(!$('panel').open&&!$('shop').open)$('result').showModal();
    else notice(title+' +' +(playerCount+bonus)+' 金币');
  };
  if(victory)setTimeout(reveal,480);else reveal();
}
function stopCelebration(){
  cancelAnimationFrame(celebFrame);celebFrame=0;
  const cv=$('celebration'),ctx=cv.getContext('2d');
  if(ctx){ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);}
}
function celebrate(){
  stopCelebration();
  const cv=$('celebration'),rect=cv.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  cv.width=rect.width*dpr;cv.height=rect.height*dpr;
  const c=cv.getContext('2d');c.scale(dpr,dpr);
  const colors=['#ff675a','#ffd557','#52e58a','#66c9ff','#b589f4'];
  const pieces=Array.from({length:110},(_,i)=>({
    x:rect.width*(.22+.56*Math.random()),y:rect.height*(.3+.25*Math.random()),
    dx:(Math.random()-.5)*rect.width*.8,dy:-rect.height*(.3+Math.random()*.6),
    angle:Math.random()*8,c:colors[i%colors.length],coin:i%5===0
  }));
  const start=performance.now();
  function render(now){
    const t=(now-start)/1300;c.clearRect(0,0,rect.width,rect.height);
    if(t>=1){celebFrame=0;return;}
    for(const p of pieces){
      c.save();c.translate(p.x+p.dx*t,p.y+p.dy*t+rect.height*.9*t*t);c.rotate(p.angle+t*10);
      c.fillStyle=p.c;c.globalAlpha=1-t*.55;
      if(p.coin){
        c.fillStyle='#ffd34f';c.beginPath();c.ellipse(0,0,6,5,0,0,Math.PI*2);c.fill();
        c.strokeStyle='#d38c25';c.lineWidth=1;c.stroke();c.fillStyle='#fff1a5';c.fillRect(-1,-3,2,6);
      }else c.fillRect(-4,-3,8,6);
      c.restore();
    }
    for(let i=0;i<3;i++){
      const u=Math.max(0,(t-i*.11)*1.2);
      if(u<1){
        c.globalAlpha=(1-u)*.8;
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6,xx=rect.width*(.22+i*.28),yy=rect.height*(.25+(i%2)*.12);
          c.strokeStyle=colors[(j+i)%colors.length];c.lineWidth=2;
          c.beginPath();c.moveTo(xx+Math.cos(a)*u*42,yy+Math.sin(a)*u*42);
          c.lineTo(xx+Math.cos(a)*u*64,yy+Math.sin(a)*u*64);c.stroke();
        }
        c.globalAlpha=1;
      }
    }
    celebFrame=requestAnimationFrame(render);
  }
  celebFrame=requestAnimationFrame(render);
}
function panel(title){
  $('panelTitle').textContent=title;
  const node=$('panelBody');node.replaceChildren();
  if(!$('panel').open)$('panel').showModal();
  return node;
}
function button(label,handler,cls='panel-button'){
  const b=document.createElement('button');b.textContent=label;b.className=cls;b.addEventListener('click',handler);return b;
}
function para(body,text,cls='help'){
  const p=document.createElement('p');p.className=cls;p.textContent=text;body.append(p);return p;
}
function closePanel(){if($('panel').open)$('panel').close();}
function themePanel(){
  const body=panel('地图主题');const grid=document.createElement('div');grid.className='panel-grid';
  for(const theme of THEMES){
    const b=button(theme.name,()=>{
      world.theme=theme.id;saveAuto();scene.setTheme(theme.id);scene.rebuild(world);closePanel();
    },'panel-card');
    b.setAttribute('aria-pressed',String(world.theme===theme.id));
    const swatch=document.createElement('div');swatch.className='theme-swatch';
    const hex=x=>'#'+x.toString(16).padStart(6,'0');
    swatch.style.background=hex(theme.sky);swatch.style.setProperty('--swatch-top',hex(theme.top));swatch.style.setProperty('--swatch-side',hex(theme.slab));b.prepend(swatch);
    grid.append(b);
  }
  body.append(grid);
}
function loadLevel(n){
  stopRun();level=n;mode='challenge';world=challengeWorld(n);history=[];tool='tile';
  all('.modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  scene.rebuild(world);scene.fit();options();refresh();
}
function levelsPanel(){
  const body=panel('挑战关卡');para(body,'共 100 关，完成上一关后解锁下一关。已完成 '+state.finished.length+' 关。');
  const grid=document.createElement('div');grid.className='level-grid';
  for(let n=1;n<=100;n++){
    const b=button(String(n)+(state.finished.includes(n)?' ★':''),()=>{closePanel();loadLevel(n);},'');
    b.disabled=n>state.stage;
    b.classList.toggle('done',state.finished.includes(n));
    b.classList.toggle('current',n===level);
    grid.append(b);
  }
  body.append(grid);
}
function taskPanel(){
  const body=panel('每日任务');const d=daily();para(body,'任务奖励自动发放，每天都可以重新完成。');
  for(const t of tasks){
    const row=document.createElement('div');row.className='panel-row';
    const a=document.createElement('span');a.textContent=t.name+' '+Math.min(d[t.id],t.target)+' / '+t.target;
    const b=document.createElement('strong');b.textContent=d.paid.includes(t.id)?'✓ 已领取':'🪙 '+t.bonus;
    row.append(a,b);body.append(row);
  }
}
function replaceSandbox(next,temporary=false){
  stopRun();sandbox=next;world=next;mode='build';imported=temporary;history=[];tool='tile';
  all('.modes button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode==='build')));
  scene.rebuild(world);scene.fit();options();refresh();saveAuto();
}
function libraryPanel(){
  const body=panel('我的作品');
  para(body,imported?'你正在玩分享来的地图。保存为作品后可以随时打开。':'当前地图会自动保存在本机。最多保存 12 份命名作品。');
  const wrap=document.createElement('form');wrap.className='panel-form';
  const input=document.createElement('input');input.maxLength=40;input.value=sandbox.name;input.placeholder='给作品起名字';input.setAttribute('aria-label','作品名称');
  const save=button('保存作品',()=>{});save.type='submit';
  wrap.append(input,save);
  wrap.addEventListener('submit',e=>{
    e.preventDefault();const name=input.value.trim().slice(0,40)||'我的作品';
    const existing=state.slots.find(s=>s.name===name);
    if(!existing&&state.slots.length>=12){notice('作品已满，请先删除旧作品');return;}
    if(existing&&!window.confirm('覆盖同名作品“'+name+'”？'))return;
    sandbox.name=name;
    const entry={name,data:pack(sandbox)};
    if(existing)state.slots[state.slots.indexOf(existing)]=entry;else state.slots.unshift(entry);
    imported=false;state.auto=pack(sandbox);
    if(!writeState())notice('浏览器存储空间不足');
    else notice('已保存 '+name);
    refresh();libraryPanel();
  });
  body.append(wrap);
  for(const entry of state.slots){
    const row=document.createElement('div');row.className='panel-row';
    const title=document.createElement('span');title.textContent=entry.name;
    row.append(title,button('打开',()=>{try{replaceSandbox(unpack(entry.data));closePanel();}catch{notice('作品无法读取');}},''),
      button('删除',()=>{if(!window.confirm('删除作品“'+entry.name+'”？'))return;state.slots=state.slots.filter(x=>x!==entry);writeState();libraryPanel();},''));
    body.append(row);
  }
  const actions=document.createElement('div');actions.className='panel-grid';
  actions.append(button('新建空地图',()=>{if(sandbox.tiles.size&&!window.confirm('新建地图会清空当前搭建区，请先保存想保留的作品。'))return;replaceSandbox(blank());closePanel();},'panel-button secondary'),
    button('分享当前作品',()=>sharePanel()),button('快速摆牌',templatesPanel),button('恢复示例地图',()=>{if(!window.confirm('恢复示例会替换当前地图，确定吗？'))return;replaceSandbox(starterWorld());closePanel();},'panel-button secondary'));
  body.append(actions);
}
function templatesPanel(){
  const body=panel('快速摆牌');
  para(body,'选择一张路线，立刻搭好一整套骨牌。你可以继续改造并保存。');
  const grid=document.createElement('div');grid.className='panel-grid';
  for(const [id,label] of [['wave','彩虹波浪'],['spiral','旋转螺旋'],['big','千牌大阵']]){
    const w=templateWorld(id);
    const b=button(label+' · '+w.tiles.size+' 块',()=>{
      if(sandbox.tiles.size&&!window.confirm('替换当前建造区？可以先到作品中保存。'))return;
      replaceSandbox(w);closePanel();
      if(id==='big')notice('1000 块已摆好，可用 4× 加速播放');
    },'panel-card');
    grid.append(b);
  }
  body.append(grid);
}
async function sharePanel(){
  const body=panel('分享作品');para(body,'把链接发给朋友，打开后就可以玩你设计的地图。');
  try{
    const code=await shareCode(sandbox);
    const url=new URL('domino-world.html',location.href);url.hash='map='+code;
    const field=document.createElement('input');field.className='share-input';field.value=url.href;field.readOnly=true;field.setAttribute('aria-label','分享链接');
    const copy=button('复制分享链接',async()=>{
      try{await navigator.clipboard.writeText(url.href);notice('已复制分享链接');}
      catch{field.select();if(document.execCommand('copy'))notice('已复制分享链接');else notice('请长按文本复制链接');}
    });
    body.append(field,copy);
  }catch{para(body,'无法生成分享链接，请尝试较小的地图。');}
}
function clearBoard(){
  if(mode!=='build'||!window.confirm('清除全部骨牌、地形和标记？可以撤销。'))return;
  stand();snapshot();world.tiles.clear();world.land.clear();world.starts=[];world.goals=[];
  saveAuto();scene.rebuild(world);refresh();
  if($('panel').open)closePanel();
}
function extra(){
  if(mode==='challenge')return levelsPanel();
  if(mode==='race'){
    const body=panel('竞速场');para(body,'补齐红色路线并把它摆得更快。两条路线同时开跑，先到终点的人获胜。');
    body.append(button('重新开始竞速场',()=>{stopRun();world=raceWorld();history=[];scene.rebuild(world);scene.fit();refresh();closePanel();}));
    return;
  }
  const body=panel('创造世界');
  para(body,'点骨牌摆放、拖动排成路线，分叉牌可以同时触发周围的骨牌。地形相邻高度差太大时需要斜坡或机关。');
  const grid=document.createElement('div');grid.className='panel-grid';
  grid.append(button('我的作品',libraryPanel),button('分享作品',sharePanel),button('地图主题',themePanel),button('每日任务',taskPanel),button('快速摆牌',templatesPanel),
    button('清空建造区',clearBoard,'panel-button secondary'));
  body.append(grid);
}
function bind(){
  all('.modes button').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
  all('.toolrow button').forEach(b=>b.addEventListener('click',()=>setTool(b.dataset.tool)));
  $('undo').addEventListener('click',()=>{
    if(activeRun||!history.length)return;
    const saved=history.pop();Object.assign(world,saved);saveAuto();scene.rebuild(world);refresh();
  });
  $('stand').addEventListener('click',stand);
  $('play').addEventListener('click',()=>begin());
  $('speed').addEventListener('click',()=>{
    tempo=tempo===1?.4:tempo===.4?4:1;
    $('speed').querySelector('b').textContent=tempo+'×';
    $('speed').setAttribute('aria-pressed',String(tempo!==1));
    $('speed').setAttribute('aria-label','播放速度 '+tempo+' 倍');
  });
  $('sound').addEventListener('click',()=>{sound=!sound;setSound(sound);$('sound').textContent=sound?'🔊':'🔇';$('sound').setAttribute('aria-pressed',String(sound));if(sound)playTone(500);});
  $('zoomIn').addEventListener('click',()=>scene.zoomBy(.78));$('zoomOut').addEventListener('click',()=>scene.zoomBy(1.28));
  $('rotateView').addEventListener('click',()=>scene.rotate(Math.PI/4));
  $('topView').addEventListener('click',()=>scene.rotate(0,scene.incline>1.1?.76-scene.incline:1.39-scene.incline));
  $('fit').addEventListener('click',()=>scene.fit(true));
  $('theme').addEventListener('click',themePanel);$('library').addEventListener('click',libraryPanel);$('tasks').addEventListener('click',taskPanel);
  $('modeExtra').addEventListener('click',extra);$('panelClose').addEventListener('click',closePanel);
  $('resultClose').addEventListener('click',()=>$('result').close());
  $('resultReset').addEventListener('click',()=>{$('result').close();stand();});
  $('resultNext').addEventListener('click',()=>{$('result').close();loadLevel(Math.min(100,level+1));});
  window.addEventListener('storage',e=>{
    if(e.key==='domino-playground-player-v1'){
      try{const newValue=JSON.parse(e.newValue);if(newValue){shop.data=newValue;shop.render();}}catch{}
    }
  });
  document.addEventListener('visibilitychange',()=>{if(activeRun)activeRun.last=0;});
  new ResizeObserver(()=>scene.resize()).observe($('viewport'));
}
async function init(){
  try{
    const code=new URLSearchParams(location.hash.slice(1)).get('map');
    if(code){
      try{sandbox=await readShare(code);world=sandbox;imported=true;}
      catch{notice('分享地图无法打开，已打开自己的地图');}
    }
    scene=new WorldScene($('viewport'));scene.rebuild(world);scene.fit();
    bind();bindCanvas();options();refresh();$('loading').hidden=true;
    if(imported)notice('分享地图已打开，可在作品中保存');
  }catch(error){
    console.error(error);
    $('loading').replaceChildren(document.createTextNode('这台设备暂时无法运行 3D 乐园。'));
    const link=document.createElement('a');link.href='domino.html?classic=1';link.textContent='打开经典版';$('loading').append(link);
  }
}
init();
