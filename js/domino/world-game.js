import {chapters,gifts,terrainNames,challengeWorld,engineerWorld,trialWorld,familyWorld,stock,used,puzzleEdit,evaluate,hint} from './puzzles.js?v=3';
import { setSound,knock,playTone,cheer } from './sound.js?v=1';
import { Shop, gearInfo } from './shop.js?v=5';
import { LIMIT,HEIGHT,TYPES,THEMES,coords,forwardCell,direction,lineCells,blank,starterWorld,templateWorld,raceWorld,plan,pack,unpack,shareCode,readShare } from './world-model.js?v=3';
import { WorldScene } from './world-scene.js?v=3';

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
      daily:s.daily||null,stars:s.stars||{},stats:s.stats||{},skins:s.skins||[],skin:s.skin||"basic",gifts:s.gifts||[]};
  }catch{return {auto:null,slots:[],finished:[],stage:1,daily:null};}
}
const state={stars:{},stats:{},skins:[],skin:'basic',gifts:[],...loadState()};
const modeNames={build:'创造',challenge:'闯关',engineer:'工程师',race:'竞速',family:'亲子',trial:'试用',author:'出题'};
let follow=false,trialReturn=null,author=null,trialId=null;
const puzzle=()=>mode!=='trial'&&!!world?.answers;
const available=()=>puzzle()?[...world.tools,'erase','move']:mode==='race'?['tile','erase','move']:mode==='trial'?['move']:mode==='author'?['tile','move']:['tile','land','gear','erase','marker','move'];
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
},startTrial);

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
    starts:[...world.starts],goals:[...world.goals],hiddenTiles:new Set(world.hiddenTiles)};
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
  $('modePick').textContent=modeNames[mode]+' ▾';
  $('mapName').textContent=world.name;
  $('mapCount').textContent=mode==='author'?world.hiddenTiles.size+' 处':puzzle()?(world.budget?'余 '+remainingBudget()+' 块':''):world.tiles.size+' 块';
  $('context').textContent=({build:'闯关 ›',challenge:'提示',engineer:'提示',family:'提示',trial:'回商店',race:'重来',author:'交给对方'})[mode];
  $('context').hidden=!!activeRun?.running;
  $('undo').disabled=!!activeRun||!history.length;
  $('stand').disabled=!activeRun;
  $('play').disabled=!world.tiles.size;
  $('play').classList.toggle('paused',!!activeRun?.paused);
  $('play').querySelector('span').textContent=activeRun?(activeRun.done?'再推一次':activeRun.paused?'继续':'暂停'):mode==='race'?'开跑':mode==='author'?'完成出题':'推一下';
  $('play').firstChild.textContent=activeRun&&!activeRun.paused&&!activeRun.done?'Ⅱ ':'▶ ';
  $('modeExtra').querySelector('small').textContent=mode==='challenge'?'选关':mode==='trial'?'返回':'更多';
  const tools=available();
  all('.toolrow button').forEach(btn=>{
    const name=btn.dataset.tool;
    btn.setAttribute('aria-pressed',String(name===tool));
    btn.hidden=!tools.includes(name);
    btn.disabled=!!activeRun?.running;
    const selected=tool===name&&puzzle();
    if(name==='tile')btn.lastChild.textContent=mode==='author'?' 藏牌':world.chapter===2?' 转向':selected&&world.splits?(brush==='split'?' 分叉 ▾':' 普通 ▾'):' 骨牌';
    if(name==='land')btn.lastChild.textContent=selected?' '+terrainNames[landShape]+' ▾':' 地形';
    if(name==='gear'){
      btn.querySelector('b').textContent=selected&&gear?gearInfo(gear).icon:'⚙';
      btn.lastChild.textContent=selected?' 机关 ▾':' 机关';
    }
  });
  const info=$('modeInfo');
  let label='';
  if(activeRun){
    const count=activeRun.count;
    if(mode==='race'){
      const p=activeRun.plan,ms=activeRun.time;
      const clock=i=>(Math.min(p.times.get(i)??Infinity,ms)/1000).toFixed(1)+'秒';
      label='🔴 '+clock(world.goals[0])+'　🔵 '+clock(world.goals[1]);
    }else label=(activeRun.replay?'回放 ':'')+count+' / '+world.tiles.size+(activeRun.paused?' · 暂停':'');
  }else if(puzzle())label=world.task;
  else if(mode==='author')label='点选要藏的骨牌，再交给对方';
  else if(mode==='trial')label=gearInfo(trialId).description;
  else if(mode==='race')label='补红线，跑赢蓝线';
  else if(tool==='gear')label=gear?'安装 '+gearInfo(gear).name:'选择要移除机关的牌';
  else if(tool==='land')label=landLevel+' 层 · '+(terrainNames[landShape]||'地块');
  else if(tool==='marker')label=mark==='start'?'点牌设起点':'点格设终点';
  else if(tool==='erase')label=erase==='land'?'擦地形':'擦骨牌';
  info.textContent=label;info.hidden=!label;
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
  if(puzzle()){
    if(tool==='gear'){
      for(const id of Object.keys(world.kit)){
        const g=gearInfo(id);
        option(g.icon+' '+g.name+' ×'+stock(world,id),()=>{gear=id;options();refresh();$('options').hidden=true;notice('点蓝圈安装'+g.name);},gear===id);
      }
    }else if(tool==='land'){
      for(const [id,name] of Object.entries(terrainNames))option(name,()=>{landShape=id;options();refresh();$('options').hidden=true;notice('点蓝圈建'+name);},landShape===id);
    }else if(tool==='tile'&&world.splits){
      for(const [id,name] of [['normal','普通'],['split','分叉']]){
        const max=id==='split'?world.splits:world.normalLimit;
        option(name+(max?' ×'+(max-used(world,id)):''),()=>{brush=id;options();refresh();$('options').hidden=true;notice('已选'+name+'牌');},brush===id);
      }
    }else if(tool==='tile')option('查看目标',goalPanel);
    else if(tool==='move')option('居中',()=>scene.fit());
    else if(tool==='erase')option('重试本关',restartPuzzle);
    return;
  }
  if(mode==='author'||mode==='trial')return;
  if(tool==='tile'){
    option('方向 '+directions[dir],()=>{dir=(dir+1)%8;options();},false,'旋转骨牌方向');
    for(const type of TYPES)option(type.name,()=>{brush=type.id;options();},brush===type.id);
    const c=option('换色',()=>{color=(color+1)%palette.length;options();},false,'换骨牌颜色');
    c.style.borderLeft='7px solid '+palette[color];
  }else if(tool==='land'){
    option('− 层',()=>{landLevel=Math.max(0,landLevel-1);options();refresh();});
    option(landLevel+' 层',()=>{landLevel=(landLevel+1)%(HEIGHT+1);options();refresh();},true);
    option('+ 层',()=>{landLevel=Math.min(HEIGHT,landLevel+1);options();refresh();});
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
  if(activeRun?.running||!available().includes(name))return;
  if(activeRun?.done)stand();
  const show=name!==tool||$('options').hidden;
  tool=name;options();refresh();
  $('options').hidden=!show;
}
function enter(name,next){
  if(mode==='build')saveAuto();
  closePanel();stopRun();
  mode=name;world=next;history=[];tool=available()[0];dir=2;erase='tile';
  brush=world.splits?'split':'normal';landShape=puzzle()?'stairs':'block';
  gear=puzzle()?Object.keys(world.kit)[0]||null:null;
  $('options').hidden=true;
  scene.skin=state.skin;
  scene.angle=.63;scene.incline=.76;
  scene.rebuild(world);scene.fit();options();refresh();
}
function switchMode(name){
  if(name==='build')enter('build',sandbox);
  if(name==='challenge')loadLevel(level);
  if(name==='race')enter('race',raceWorld());
  if(name==='engineer'){enter(name,engineerWorld());goalPanel();}
  if(name==='family')beginAuthor();
}
function restartPuzzle(){
  if(mode==='family')return handOver();
  switchMode(mode);
}
function remainingBudget(){
  return puzzle()?Math.max(0,world.budget-used(world)):LIMIT-world.tiles.size;
}
function editAllowed(id){
  if(id<0||!!activeRun?.running)return false;

  if(mode==='race'&&(coords(id).z>=19||world.fixed.has(id)))return false;
  return true;
}
function applyCell(id,previous,single=false){
  if(!editAllowed(id))return false;
  if(mode==='author'){
    if(!single||!world.tiles.has(id)||world.starts.includes(id)||world.goals.includes(id))return false;
    if(world.hiddenTiles.has(id))world.hiddenTiles.delete(id);else world.hiddenTiles.add(id);
    return true;
  }
  if(puzzle()){
    const choice=tool==='gear'?gear:tool==='land'?landShape:brush;
    const changed=puzzleEdit(world,id,tool,choice,single,previous);
    if(changed&&tool==='tile'&&brush==='split'&&used(world,'split')>=world.splits)brush='normal';
    if(!changed&&single&&tool!=='erase'){
      if(tool==='gear')notice(stock(world,gear)?'点有蓝圈的牌安装':'已用完，点已装的机关取回');
      else if(tool==='land')notice('点蓝圈修路');
      else if(!remainingBudget()&&!world.tiles.has(id))notice('牌已用完，可撤销或擦除');
      else if(world.splits&&brush==='split'&&used(world,'split')>=world.splits)notice('分叉牌用完了，切换普通牌');
    }
    return changed;
  }
  if(tool==='tile'){
    const existing=world.tiles.get(id);
    if(existing){
      if(single){existing.dir=dir;existing.type=brush;existing.color=color;return true;}
      return false;
    }
    if(world.tiles.size>=LIMIT||remainingBudget()<=0){notice('已经摆满 2000 块');return false;}
    const hint=world.hints.get(id);
    if(hint&&mode==='race')world.tiles.set(id,{...hint});
    else{
      const d=previous>=0?direction(previous,id):dir;
      world.tiles.set(id,{type:brush,dir:d,color:color,gear:null});
    }
    if(previous>=0&&stroke.tail===previous&&!world.fixed.has(previous)){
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
    else if(tool==='tile'&&!puzzle()){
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
    $('options').hidden=true;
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
          let id=scene.pick(e.clientX,e.clientY,true);
          if(puzzle()&&tool!=='move'){
            const site=scene.pickHint(e.clientX,e.clientY,world.sites.keys(),false);
            const gap=world.chapter===6||world.chapter===7?-1:scene.pickHint(e.clientX,e.clientY,world.answers.keys());
            if(['gear','land'].includes(tool)||world.chapter===2)id=site>=0?site:world.sites.has(id)?id:-1;
            else if(tool==='tile'&&gap>=0)id=gap;
            else if(tool==='tile'&&site>=0&&world.sites.get(site)?.kind==='turn')id=site;
            else if(tool==='tile'&&world.fixed.has(id))id=scene.pick(e.clientX,e.clientY,false);
          }else if(tool==='tile'&&mode==='race'){
            const gap=scene.pickHint(e.clientX,e.clientY);
            if(gap>=0)id=gap;
          }
          if(tool==='move'){
            if(mode==='build'&&id>=0&&world.tiles.has(id)&&!activeRun)begin([id]);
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
  stopRun();scene.animate(null,0);if(follow)scene.fit();refresh();options();
}
function begin(starts=null,replay=false){
  if(mode==='author')return handOver();
  $('options').hidden=true;
  scene.focusRing.visible=false;
  if(renderFrame){cancelAnimationFrame(renderFrame);renderFrame=0;scene.rebuild(world);}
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
  activeRun={plan:p,starts:selected,replay,time:0,last:0,count:0,paused:false,running:true,done:false};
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
  if(follow&&r.count)scene.follow(events[r.count-1][0],delta);
  scene.animate(r.plan,r.time);
  if(r.count!==r.lastCount||mode==='race'){r.lastCount=r.count;refresh();}
  if(r.time>=r.plan.duration){finishRun(r);return;}
  frame=requestAnimationFrame(tick);
}
function finishRun(r){
  r.running=false;r.done=true;
  const allFell=r.count===world.tiles.size;
  const goals=world.goals.map(id=>r.plan.times.get(id)??Infinity);
  if(r.replay||mode==='trial'){
    refresh();
    if(mode==='trial')notice('试用结束 · 可再推一次');
    else notice('回放结束');
    return;
  }
  const score=puzzle()?evaluate(world,r.plan):null;
  const cleared=mode==='challenge'&&score?.win;
  let prize='';
  const wonRace=mode==='race'&&Number.isFinite(goals[0])&&goals[0]<goals[1];
  const playerCount=mode==='race'?r.plan.ordered.filter(([id])=>coords(id).z<19).length:r.count;
  const combo=Math.floor(playerCount/20)*3;
  let bonus=combo;
  if(cleared){
    const first=!state.finished.includes(level);
    if(first){state.finished.push(level);bonus+=15+Math.floor(level/5);}
    const old=state.stars[level]||0;
    state.stars[level]=Math.max(old,score.stars);
    if(score.stars===3&&old<3)bonus+=40;
    if(level%10===0&&!state.gifts.includes(level)){
      const item=gearInfo(gifts[level/10-1]);
      if(shop.owns(item.id)){bonus+=100;prize='已有'+item.name+'，补发 100 金币';}
      else{shop.data.owned.push(item.id);prize='解锁 '+item.name;}
      state.gifts.push(level);
    }
    if(level===state.stage)while(state.stage<100&&state.finished.includes(state.stage))state.stage++;
  }
  if(score&&!score.win)world.failed=true;
  if(score?.win&&mode!=='challenge')bonus+=score.stars*10;
  state.stats.best=Math.max(state.stats.best||0,r.count);
  state.stats.gears=(state.stats.gears||0)+r.plan.links.length;
  if(mode==='engineer'&&score.win)state.stats.engineer=true;
  if(mode==='family'&&score.win)state.stats.family=true;
  if(wonRace)bonus+=20;
  const d=daily();
  d.fallen+=playerCount;d.gears+=r.plan.links.length;
  if(score?.win||wonRace)d.wins++;
  const earnedTasks=[];
  for(const t of tasks){
    if(d[t.id]>=t.target&&!d.paid.includes(t.id)){
      d.paid.push(t.id);bonus+=t.bonus;earnedTasks.push(t.name);
    }
  }
  shop.reward(playerCount+bonus);writeState();refresh();
  const victory=score?score.win:mode==='race'?wonRace:world.goals.length?goals.every(Number.isFinite):allFell;
  if(victory){celebrate();cheer();[659,784,1047,1319].forEach((hz,i)=>setTimeout(()=>playTone(hz,.24),i*110));}
  const title=score?(score.win?(world.castles?'三座城堡亮了！':'闯关成功！'):'再试一次'):mode==='race'?(wonRace?'你赢啦！':'对手获胜'):allFell?'全部倒下啦！':'连锁完成！';
  $('resultTitle').textContent=title;
  const body=$('resultBody');body.replaceChildren();
  const large=document.createElement('div');large.className='result-big';large.textContent='🪙 +'+(playerCount+bonus)+' 金币';
  const details=document.createElement('p');details.className='result-detail';
  details.textContent=(mode==='race'?'你推倒 '+playerCount+' 块':'倒下 '+r.count+' / '+world.tiles.size+' 块')+' · 连击奖励 '+combo+' 金币';
  if(score?.win)para(body,'★'.repeat(score.stars)+'☆'.repeat(3-score.stars),'stars');
  if(prize)para(body,prize,'result-detail');
  r.problem=score?.problem;
  if(!victory&&!r.problem&&r.count){
    const last=r.plan.ordered.at(-1)[0];
    r.problem={id:last,text:'检查红圈处的方向、高度和距离'};
  }
  if(r.problem)para(body,r.problem.text,'result-detail');
  if(score?.win&&score.stars<3)para(body,'三星需全倒、省牌、首次无提示过关','result-detail');
  body.append(large,details);
  if(mode==='race'){
    const text=document.createElement('p');text.className='result-detail';
    text.textContent='你的成绩 '+(Number.isFinite(goals[0])?(goals[0]/1000).toFixed(2)+' 秒':'未到终点')+' · 对手 '+(Number.isFinite(goals[1])?(goals[1]/1000).toFixed(2)+' 秒':'未到终点');body.append(text);
  }
  if(earnedTasks.length){
    const text=document.createElement('p');text.className='result-detail';text.textContent='🎁 已完成每日任务：'+earnedTasks.join('、');body.append(text);
  }
  $('resultNext').hidden=!(cleared&&level<100);
  $('resultReset').textContent=!victory?'看断点':'再玩一次';
  const reveal=()=>{
    if(activeRun!==r)return;
    if(!$('panel').open&&!$('shop').open)$('result').showModal();
    else notice(title+' +' +(playerCount+bonus)+' 金币');
  };
  if(victory)setTimeout(reveal,world.castles?1300:480);else reveal();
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
  if(world.castles)scene.fit();
  const fireworks=world.castles?world.goals.map(id=>scene.screenPoint(id,2.3)):null;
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
      const u=Math.max(0,(t-(fireworks?0:i*.11))*1.2);
      if(u<1){
        c.globalAlpha=(1-u)*.8;
        for(let j=0;j<12;j++){
          const a=j*Math.PI/6,xx=fireworks?.[i].x??rect.width*(.22+i*.28),yy=fireworks?.[i].y??rect.height*(.25+(i%2)*.12);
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
  const node=$('panelBody');node.replaceChildren();node.scrollTop=0;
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
  level=n;enter('challenge',challengeWorld(n));
}
function levelsPanel(){
  const body=panel('100 关');
  para(body,'每章首关开放 · 共 '+state.finished.reduce((sum,id)=>sum+(state.stars[id]||1),0)+' ★');
  chapters.forEach((title,k)=>{
    para(body,(k+1)+' · '+title,'chapter');
    const grid=document.createElement('div');grid.className='level-grid';
    for(let n=k*10+1;n<=k*10+10;n++){
      const b=button(String(n),()=>loadLevel(n),'');
      const stars=state.stars[n]||(state.finished.includes(n)?1:0);
      if(stars){const tag=document.createElement('small');tag.textContent='★'.repeat(stars);b.append(tag);}
      b.disabled=n%10!==1&&n>state.stage&&!state.finished.includes(n-1)&&!state.finished.includes(n);
      b.classList.toggle('done',!!stars);b.classList.toggle('current',n===level);
      grid.append(b);
    }
    body.append(grid);
  });
  if(mode==='challenge')body.querySelector('.current')?.scrollIntoView({block:'center'});
}
function cards(title,items){
  const body=panel(title),grid=document.createElement('div');grid.className='panel-grid';
  for(const [icon,name,action] of items){
    const b=button(name,action,'panel-card'),i=document.createElement('i');
    i.textContent=icon;b.prepend(i);grid.append(b);
  }
  body.append(grid);return body;
}
function modesPanel(){
  cards('选玩法',[
    ['🧱','自由创造',()=>switchMode('build')],['🏆','100 关',levelsPanel],
    ['🏰','超级工程师',()=>switchMode('engineer')],['🏁','双线竞速',()=>switchMode('race')],
    ['🧩','亲子出题',beginAuthor],['🎪','经典版',()=>location.assign('domino.html?classic=1')]
  ]);
}
function menuPanel(){
  const items=[['🎮','换玩法',modesPanel],['🏅','成就',awardsPanel],['🎁','每日任务',taskPanel],
    ['🎨','骨牌皮肤',skinsPanel],['🛍️','机关商店',()=>{closePanel();shop.open();}],['💡','怎么玩',goalPanel]];
  if(mode==='build')items.splice(1,0,['💾','作品',libraryPanel],['🏝️','地图',themePanel]);
  if(puzzle())items.splice(1,0,['↻','重新挑战',restartPuzzle]);
  cards('多米诺乐园 3D',items);
}
function goalPanel(){
  const body=panel(world.name);
  if(puzzle()){
    para(body,world.task);
    if(world.castles)para(body,'30 块普通牌、2 块分叉、2 个弹簧、1 座桥和 1 辆火车。修好河道，分别接通三座城堡。');
    if(world.splits)para(body,'点「骨牌」切换分叉和普通牌。分叉牌放在岔路口。');
    if(world.chapter===1)para(body,'不再显示金圈。点空格补牌，方向会自动对齐。');
    if(world.chapter===2)para(body,'每点一次旋转 45°，小箭头指向下一块牌。');
    if(world.tools.includes('land'))para(body,'蓝圈遇水搭桥，上山用楼梯或斜坡。点「地形」选择。');
    if(world.tools.includes('gear'))para(body,'点「机关」选工具，点蓝圈装上，再点可取回。磁铁吸金属，钥匙开门，火车走铁轨。');
    if(world.chapter===6||world.chapter===7)para(body,'从绿圈往黄旗画，可走斜线。点自己的牌能转向。蓝冰加速，木筏靠岸再出发。');
    if(world.sync)para(body,'两面旗相差不超过 0.095 秒。每个延时机关多等 0.46 秒。');
    para(body,'★ 点亮所有旗　★ 全倒且新牌不超过 '+world.par+' 块　★ 本轮首次无提示通过');
    body.append(button('开始搭建',closePanel),button('重新挑战',restartPuzzle,'panel-button secondary'));
  }else if(mode==='race')para(body,'补上红色路线的缺口，先到终点获胜。');
  else if(mode==='trial')para(body,gearInfo(trialId).description);
  else{
    para(body,'拖动排牌，从末端接着画。点下方工具可展开选项，点地图收起。');
    para(body,'双指缩放、旋转和移动。点右下角 ⛶ 展开镜头，◎ 开关自动跟随。');
    para(body,'绿圈是起点，黄旗是终点。分叉牌能推向多路。现在最多 2000 块、10 层地形。');
    para(body,'想出题？摆好能连倒的路线，点上方玩法，选择亲子出题。');
  }
}
function askHint(){
  if(activeRun)stand();
  const tip=hint(world);
  if(tip.id!=null){world.helped=true;scene.focus(tip.id);}
  notice(tip.text);
}
function awardsPanel(){
  const body=panel('我的成就');
  for(const [name,value,goal] of [
    ['连倒新手',state.stats.best,50],['千牌大师',state.stats.best,1000],
    ['机关大师',state.stats.gears,30],['城堡工程师',Number(!!state.stats.engineer),1],
    ['亲子搭档',Number(!!state.stats.family),1],['三星达人',Object.values(state.stars).filter(n=>n===3).length,10],
    ['百关大师',state.finished.length,100]]){
    const row=para(body,(value>=goal?'🏅 ':'○ ')+name,'panel-row');
    const count=document.createElement('strong');count.textContent=Math.min(value||0,goal)+' / '+goal;row.append(count);
  }
}
function skinsPanel(){
  const body=panel('骨牌皮肤');
  para(body,'普通牌换装 · 余额 '+shop.data.coins+' 金币');
  for(const [id,name,price,color] of [['basic','彩虹',0,'#55aaf1'],['crystal','水晶',160,'#6be7ef'],['gold','黄金',340,'#ffbd29'],['space','星空',600,'#6c4ac9']]){
    const owned=!price||state.skins.includes(id);
    const row=para(body,name,'panel-row');
    row.style.borderLeft='8px solid '+color;row.style.paddingLeft='10px';
    const b=button(id===state.skin?'使用中':owned?'使用':price+' 金币',()=>{
      if(!owned){
        if(shop.data.coins<price||!confirm('花 '+price+' 金币解锁'+name+'皮肤？'))return;
        state.skins.push(id);shop.data.coins-=price;shop.update();
      }
      if(activeRun)stand();
      state.skin=id;writeState();scene.skin=id;scene.rebuild(world);skinsPanel();
    },'');
    b.disabled=id===state.skin||!owned&&shop.data.coins<price;row.append(b);
  }
}
function beginAuthor(){
  const test=plan(sandbox,sandbox.starts.length?sandbox.starts:[sandbox.tiles.keys().next().value]);
  if(test.ordered.length<3||test.ordered.length!==sandbox.tiles.size){
    const body=panel('先搭一条能连倒的路线');
    para(body,'请在创造模式摆至少 3 块牌，确保都能倒下。');
    body.append(button('去创造',()=>switchMode('build')));return;
  }
  author={...sandbox,starts:sandbox.starts.length?sandbox.starts:[test.ordered[0][0]],goals:sandbox.goals.length?sandbox.goals:[test.ordered.at(-1)[0]],hiddenTiles:new Set()};
  if(author.goals.some(id=>!test.times.has(id))){notice('请先把路线接到每面旗');closePanel();return;}
  enter('author',author);
}
function handOver(){
  if(!author?.hiddenTiles.size){notice('先点选要藏起来的骨牌');return;}
  const next=familyWorld(author,author.hiddenTiles);
  next.hiddenTiles=new Set();
  enter('family',next);
}
function startTrial(id){
  if(mode!=='trial')trialReturn={mode,world,history};
  trialId=id;
  enter('trial',trialWorld(id));begin();
}
function endTrial(){
  const saved=trialReturn;
  if(saved){enter(saved.mode,saved.world);history=saved.history;refresh();}
  else switchMode('build');
  shop.open();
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
  sandbox=next;imported=temporary;enter('build',next);saveAuto();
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
  for(const [id,label] of [['wave','彩虹波浪'],['spiral','旋转螺旋'],['big','千牌大阵'],['mega','两千牌大阵']]){
    const w=templateWorld(id);
    const b=button(label+' · '+w.tiles.size+' 块',()=>{
      if(sandbox.tiles.size&&!window.confirm('替换当前建造区？可以先到作品中保存。'))return;
      replaceSandbox(w);closePanel();
      if(w.tiles.size>=1000)notice(w.tiles.size+' 块 · 可用 4× 加速');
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
  if(mode==='trial')return endTrial();
  if(mode==='author'||puzzle())return menuPanel();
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
  $('menu').onclick=menuPanel;
  $('modePick').onclick=modesPanel;
  $('mapInfo').onclick=modeInfoPanel;
  $('context').onclick=()=>{
    if(mode==='trial')endTrial();
    else if(mode==='author')handOver();
    else if(mode==='race')switchMode('race');
    else if(puzzle())askHint();
    else levelsPanel();
  };
  $('cameraToggle').onclick=()=>{
    const open=document.querySelector('.camera').classList.toggle('open');
    $('cameraToggle').setAttribute('aria-expanded',String(open));
  };
  $('follow').onclick=()=>{
    follow=!follow;$('follow').setAttribute('aria-pressed',String(follow));
    notice(follow?'跟随镜头已开启':'自由镜头');
  };
  function modeInfoPanel(){if(mode==='build')libraryPanel();else goalPanel();}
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

  $('modeExtra').addEventListener('click',extra);$('panelClose').addEventListener('click',closePanel);
  $('resultClose').addEventListener('click',()=>$('result').close());
  $('resultReset').addEventListener('click',()=>{
    const problem=activeRun?.problem;
    $('result').close();stand();
    if(problem){scene.focus(problem.id);notice(problem.text);}
  });
  $('replay').onclick=()=>{
    const starts=activeRun.starts;
    $('result').close();stand();scene.rotate(Math.PI/5);scene.fit();
    begin(starts,true);
  };
  $('resultNext').addEventListener('click',()=>{$('result').close();loadLevel(Math.min(100,level+1));});
  window.addEventListener('storage',e=>{
    if(e.key==='domino-playground-player-v1'){
      try{const newValue=JSON.parse(e.newValue);if(newValue){shop.data=newValue;shop.render();}}catch{}
    }
  });
  document.addEventListener('visibilitychange',()=>{if(activeRun)activeRun.last=0;});
  new ResizeObserver(()=>scene.resize()).observe($('viewport'));
  setInterval(()=>{
    if(scene.dynamic&&!activeRun&&!gesture&&!pair&&!document.hidden&&!$('panel').open&&!$('shop').open)scene.idle(performance.now());
  },90);
}
async function init(){
  try{
    const code=new URLSearchParams(location.hash.slice(1)).get('map');
    if(code){
      try{sandbox=await readShare(code);world=sandbox;imported=true;}
      catch{notice('分享地图无法打开，已打开自己的地图');}
    }
    scene=new WorldScene($('viewport'));scene.skin=state.skin;scene.rebuild(world);scene.fit();
    bind();bindCanvas();options();refresh();$('loading').hidden=true;
    if(imported)notice('分享地图已打开，可在作品中保存');
  }catch(error){
    console.error(error);
    $('loading').replaceChildren(document.createTextNode('这台设备暂时无法运行 3D 乐园。'));
    const link=document.createElement('a');link.href='domino.html?classic=1';link.textContent='打开经典版';$('loading').append(link);
  }
}
init();
