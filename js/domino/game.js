import { paintGarden } from './garden.js';
import { buildTrack, routes, drawingArea } from './track.js?v=3';
import { paintTiles, skins, themes } from './pieces.js?v=2';

import { Shop, gearInfo } from './shop.js?v=3';
import { mechanismCanReach, paintMechanisms } from './mechanisms.js?v=3';

const $ = id => document.getElementById(id);
const field = $('field'), action = $('action'), hand = $('hand');
const ctx = $('tiles').getContext('2d');
const garden = $('garden').getContext('2d', {alpha:false});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let COUNT=21;
let w, h, track, route = 0, theme = 0, faces = skins(theme,COUNT);
let mode = 'ready', frame = 0, last = 0, elapsed = 0, paused = false;
let lifted = 0, hits = 0, lifts = [], celebration = [], sound = true, audio;
const step = 93, standTime = 250;
const tabs = [...document.querySelectorAll('nav button')];
let variant=0, points=loadLayout(), history=[], topY, bottomY, activePointer=null;
const missing=new Set();
let level=1, gap=false, noticeTimer;
let selectedGear=null, effect=null, slow=false;
const shop=new Shop(id=>{
  selectedGear=id;
  if(variant!==1) tabs[1].click();
  else if(mode!=='ready') reset();
  controls();
  notice('点骨牌装上'+gearInfo(id).name);
});
points=points.map(([x,y,id])=>[x,y,shop.owns(id)?id:null]);
function loadLayout(){
  try {
    const value=JSON.parse(localStorage.getItem('domino-layout-v1'));
    if(Array.isArray(value)) return value.filter(p=>Array.isArray(p) &&
      Number.isFinite(p[0]) && Number.isFinite(p[1]) && p[0]>=0 && p[0]<=1 && p[1]>=0 && p[1]<=1).slice(0,100);
  } catch {}
  return [];
}
function saveLayout(){
  try {localStorage.setItem('domino-layout-v1',JSON.stringify(points));} catch {}
}
const editing=()=>variant===1 && mode==='ready';
function notice(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent=text;
  $('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,1250);
}
function rebuild(){
  track=buildTrack(w,h,topY,bottomY,route,variant===1 ? points : null);
  COUNT=track.blocks.length;
  faces=skins(theme,COUNT,faces);
}

function unlockSound() {
  if (!sound) return;
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    audio ??= new Audio();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch { audio = null; }
}

// Short decaying resonances for a wooden click. The rising notes are softer.
function clickSound(index, up = false, final = false) {
  if (!sound || audio?.state !== 'running') return;
  const t = audio.currentTime;
  const scale = [0,2,4,7,9,12,14,16];
  const hz = final ? 880 : up ? 392 * 2**(scale[index%scale.length]/12) : 405 + (index*31)%108;
  const duration = final ? .47 : up ? .115 : .062;
  for (const [overtone,level] of [[1,.105],[2.36,.041],[4.12,.022]]) {
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.frequency.setValueAtTime(hz*overtone,t);
    osc.frequency.exponentialRampToValueAtTime(hz*overtone*(up ? 1.02 : .78),t+.054);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(level,t+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);
    osc.stop(t+duration);
  }
}

function resize() {
  w = field.clientWidth;
  h = field.clientHeight;
  const dpr = Math.min(devicePixelRatio || 1, 3, Math.sqrt(3500000 / (w*h)));
  for (const c of [garden,ctx]) {
    c.canvas.width = Math.round(w*dpr);
    c.canvas.height = Math.round(h*dpr);
    c.setTransform(dpr,0,0,dpr,0,0);
  }
  const nav=document.querySelector('nav');
  const header=document.querySelector('header').getBoundingClientRect();
  nav.style.top=(header.bottom+6)+'px';
  const navBottom=nav.getBoundingClientRect().bottom;
  const wide=w>=720 && h<=540;
  const economy=$('economy');
  economy.style.top=(wide?header.bottom+6:navBottom+7)+'px';
  const economyBottom=economy.getBoundingClientRect().bottom;
  const controlsBottom=wide?Math.max(navBottom,economyBottom):economyBottom;
  $('tools').style.top=(wide?header.bottom+6:controlsBottom+6)+'px';
  $('notice').style.top=(controlsBottom+(variant===1 && !wide?49:7))+'px';
  const top = Math.max(h*.204,controlsBottom+8);
  const bottom = document.querySelector('footer').getBoundingClientRect().top;
  paintGarden(garden,w,h,top);
  topY=top; bottomY=bottom;
  if(variant===1 && !wide) topY=Math.max(topY,controlsBottom+48);
  const before=COUNT;
  rebuild();
  if(before!==COUNT && mode!=='ready') { reset(); return; }
  if(variant===2 && mode==='ready' && missing.size && [...missing].some(i=>i>=COUNT)) startChallenge();
  controls();
  draw();
}

function celebrate() {
  if (reduced.matches) return;
  const last = track.blocks[COUNT-1];
  const origin = track.project(last.x,last.z,track.size*.6);
  celebration = Array.from({length:48},(_,i) => ({
    x:origin.x/w, y:origin.y/h, vx:(Math.random()-.5)*.86,
    vy:Math.random()*.44+.14, color:['#ff5243','#ffba10','#38b9ff','#24cd94','#ac67ee'][i%5]
  }));
}

function confetti() {
  const t = (elapsed - step*COUNT)/1000;
  if (t>1.26) { celebration=[]; return; }
  for (const part of celebration) {
    const x = part.x*w + part.vx*t*Math.min(w*1.5,h);
    const y = h*(part.y - part.vy*t + t*t*.78);
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(part.vx*10 + t*6);
    ctx.globalAlpha = Math.min(1,(1.26-t)*2);
    ctx.fillStyle = part.color;
    ctx.fillRect(-4,-3,9,6*Math.cos(t*9+part.vy*4));
    ctx.restore();
  }
}

function controls() {
  const moving = mode==='falling' || mode==='rising';
  const down = mode==='down';
  const up = down || mode==='rising';
  const title = moving ? (paused ? '继续' : '暂停') : down ? '全部立起' : '推一下';
  const label = action.querySelector('span');
  if (label.textContent !== title) label.textContent = title;
  action.classList.toggle('up',up && !moving);
  action.classList.toggle('moving',moving && !paused);
  const challenge=variant===2;
  const custom=variant===1;
  action.disabled=(editing() && !COUNT) || (challenge && missing.size>0);
  if(challenge && missing.size) label.textContent='还差 '+missing.size+' 块';
  if(editing()) label.textContent=COUNT ? '推一下' : '先摆牌';
  if(gap) label.textContent='接着推';
  $('tools').hidden=!editing();
  $('undo').disabled=!history.length;
  $('clear').disabled=!COUNT;
  $('install').textContent=selectedGear ? gearInfo(selectedGear).icon+' '+gearInfo(selectedGear).name : '摆机关';
  $('install').dataset.selected=String(!!selectedGear);
  $('route').hidden=custom;
  $('routeLabel').textContent=challenge ? '下一关' : '换路线';
  action.style.marginLeft=custom ? '23%' : '';
  $('hint').textContent=gap ? '隔得太远啦，点一下继续' : down ? '点一下，立一块' :
    custom ? (selectedGear ? '点木牌安装 · 再点机关按钮退出' : COUNT ? '已摆 '+COUNT+' 块 · 点或拖动继续摆' : '点一下摆一块，拖动画路线') :
    '第 '+level+' 关 · 点亮圆圈补齐木牌';
  $('hint').hidden=!(down || gap || editing() || missing.size);
  hand.toggleAttribute('hidden',mode!=='ready' || variant!==0);
  field.setAttribute('aria-label', editing() ? '点一下摆一块，拖动画路线' : missing.size ? '补上缺口' : down ? '扶起下一块木牌' : moving ? title : '推倒第一块多米诺骨牌');
}

function draw() {
  ctx.clearRect(0,0,w,h);
  let angles = Array(COUNT).fill(0);
  if (mode==='falling') angles = track.falling(elapsed/step);
  if (mode==='down' || mode==='rising') {
    angles = track.resting.map((a,i) => {
      if (i >= lifts.length) return a;
      const t = Math.min(1, Math.max(0, (elapsed-lifts[i])/standTime));
      return a * (1-t)**2 * (1-1.75*t);
    });
  }
  const first = paintTiles(ctx,track,faces,angles,mode==='down',missing);
  if(variant===1) paintMechanisms(ctx,track,effect,mode==='ready'?0:hits);
  if(missing.size) {
    for(const i of missing) {
      const {x,y}=target(i);
      ctx.beginPath();
      ctx.arc(x,y,targetRadius(),0,Math.PI*2);
      ctx.fillStyle='#fffbd9';
      ctx.fill();
      ctx.lineWidth=3;
      ctx.strokeStyle='#ed6b19';
      ctx.stroke();
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      ctx.font='bold 23px sans-serif';
      ctx.fillStyle='#cf5311';
      ctx.fillText('+',x,y);
    }
  }
  if (first && mode==='ready' && variant===0) {
    const x = (first[1].x+first[2].x)*.5, y = (first[1].y+first[2].y)*.5;
    const handWidth = Math.max(44,Math.min(84,w*.155,h*.105));
    const rightEdge = x+handWidth > w;
    const left = rightEdge ? first[3].x-handWidth*.63 : x-handWidth*.22;
    hand.style.left = left+'px';
    hand.style.top = (rightEdge ? first[3].y-handWidth*.58 : y-handWidth*.1)+'px';
  }
  if (celebration.length) confetti();
}

function schedule() {
  if (!frame && !paused) frame = requestAnimationFrame(tick);
}

function tick(now) {
  frame = 0;
  if (paused) return;
  const delta=last ? Math.min(72,now-last)*(slow?.42:1) : 0;
  last=now;
  if(effect) {
    effect.time+=delta;
    if(effect.time<effect.duration){
      draw();
      schedule();
      return;
    }
    const stopped=track.blocks[effect.index].breakAfter && !effect.reaches;
    effect=null;
    if(stopped) {gap=paused=true;controls();draw();return;}
  } else elapsed+=delta;
  if (mode==='falling') {
    const n = Math.floor(elapsed/step);
    if (n > hits) {
      hits=n;
      clickSound(hits);
      const block=track.blocks[n-1];
      if(variant===1 && block?.gear){
        elapsed=n*step;
        effect={index:n-1,id:block.gear,time:0,duration:block.gear==='spring'?740:540,
          reaches:n===COUNT || mechanismCanReach(track,n-1,block.gear)};
        draw();
        schedule();
        return;
      }
      if(block?.breakAfter){
        elapsed=n*step;
        gap=paused=true;
        controls();
      }
    }
    if (elapsed >= step*COUNT) {
      mode='down';
      celebrate();
      const reward=COUNT+(variant===2?10:0);
      shop.reward(reward);
      notice('全倒啦！获得 '+reward+' 金币');
      $('message').textContent = '全倒啦！获得 '+reward+' 金币。点一下，立一块。';
      controls();
    }
  }
  while (lifted < lifts.length && elapsed >= lifts[lifted]) {
    clickSound(lifted++,true);
  }
  const lifting = lifts.length && elapsed < lifts[lifts.length-1]+standTime;
  if (lifted===COUNT && !lifting) {
    clickSound(0,true,true);
    reset();
    return;
  }
  draw();
  if (mode==='falling' || lifting || celebration.length) schedule();
  else last=0;
}

function reset() {
  cancelAnimationFrame(frame);
  mode='ready';
  elapsed=last=hits=frame=lifted=0;
  lifts=[];
  celebration=[];
  gap=paused=false;
  effect=null;
  missing.clear();
  if(variant===2) startChallenge();
  controls();
  draw();
  $('message').textContent = variant===1 ? '自己摆' : routes[route]+'，'+themes[theme]+'，已摆好。';
}

function play(all) {
  if (!COUNT || missing.size) return;
  unlockSound();
  if (mode==='ready') {
    selectedGear=null;
    mode='falling';
    clickSound(0);
  } else if (mode==='down') {
    let start = Math.max(elapsed, (lifts[lifts.length-1] || 0) + 48);
    do {
      lifts.push(start);
      start += 87;
    } while (all && lifts.length < COUNT);
    if (lifts.length===COUNT) mode='rising';
    $('message').textContent = '已扶起'+lifts.length+'块，共'+COUNT+'块';
  } else {
    gap=false;
    paused=!paused;
    last=0;
  }
  controls();
  schedule();
}

field.addEventListener('click', e => {
  if (editing()) return;
  if (missing.size) {
    const nearest=[...missing].map(i=>{
      const p=target(i);
      return {i,d:Math.hypot(e.clientX-p.x,e.clientY-p.y)};
    }).sort((a,b)=>a.d-b.d)[0];
    if(e.detail && nearest.d>targetRadius()+11) return;
    unlockSound();
    missing.delete(nearest.i);
    clickSound(nearest.i,true);
    controls();
    draw();
    if(!missing.size) {
      notice('补齐啦！');
      play(true);
    }
    return;
  }
  play(false);
});
action.addEventListener('click', () => play(true));
$('reset').addEventListener('click', () => {
  unlockSound();
  reset();
  clickSound(0,true);
});
$('route').addEventListener('click', () => {
  unlockSound();
  route=(route+1)%routes.length;
  if(variant===2) level++;
  rebuild();
  reset();
  notice(routes[route]);
  clickSound(route,true);
});
$('color').addEventListener('click', () => {
  unlockSound();
  theme=(theme+1)%themes.length;
  faces=skins(theme,COUNT);
  draw();
  clickSound(theme,true);
  $('message').textContent = themes[theme]+'色';
});
$('sound').addEventListener('click', () => {
  sound=!sound;
  $('sound').setAttribute('aria-pressed',String(sound));
  unlockSound();
  clickSound(0,true);
});
$('speed').addEventListener('click',()=>{
  slow=!slow;
  $('speed').textContent=slow?'0.4×':'1×';
  $('speed').setAttribute('aria-pressed',String(slow));
});
$('install').addEventListener('click',()=>{
  if(selectedGear){selectedGear=null;controls();return;}
  shop.open();
});
document.addEventListener('visibilitychange', () => { last=0; });
// A browser can suppress the first synthetic click following a long drag.
// Handle touch release directly, while keeping native clicks for keyboard and mouse.
for (const button of document.querySelectorAll('button:not(#field):not(#shop button)')) {
  let lastTouch=-Infinity;
  button.addEventListener('pointerup',e=>{
    if(e.pointerType!=='touch' || !e.isPrimary || button.disabled) return;
    const bounds=button.getBoundingClientRect();
    if(e.clientX<bounds.left || e.clientX>bounds.right || e.clientY<bounds.top || e.clientY>bounds.bottom) return;
    lastTouch=performance.now();
    button.click();
  });
  button.addEventListener('click',e=>{
    if(e.detail && performance.now()-lastTouch<500) e.stopImmediatePropagation();
  },true);
}

function target(i) {
  const b=track.blocks[i];
  return track.project(b.x,b.z,track.size*.42);
}
function targetRadius(){ return Math.min(22,Math.max(14,track.size*.29)); }
function startChallenge(){
  missing.clear();
  const candidates=Array.from({length:COUNT-2},(_,i)=>i+1);
  while(candidates.length && missing.size<Math.min(8,level+2)){
    const [i]=candidates.splice(Math.floor(Math.random()*candidates.length),1);
    const p=target(i);
    if([...missing].every(j=>Math.hypot(target(j).x-p.x,target(j).y-p.y)>targetRadius()*2+6)) missing.add(i);
  }
}
tabs.forEach((tab,index)=>tab.addEventListener('click',()=>{
  if(index===variant) return;
  activePointer=null;
  variant=index;
  tabs.forEach((t,i)=>t.setAttribute('aria-pressed',String(i===index)));
  $('notice').hidden=true;
  missing.clear();
  mode="ready";
  resize();
  reset();
}));

function saveUndo(){
  history.push(points.slice());
  if(history.length>100) history.shift();
}
function updateDrawing(){
  saveLayout();
  rebuild();
  controls();
  draw();
}
$('undo').addEventListener('click',()=>{
  if(history.length) points=history.pop();
  updateDrawing();
});
$('clear').addEventListener('click',()=>{
  saveUndo();
  points=[];
  updateDrawing();
});
let strokeStarted=false;
function place(e,first){
  if(!editing() || activePointer!==e.pointerId) return;
  if(first && selectedGear){
    const nearest=track.blocks.map((b,i)=>{
      const p=track.project(b.x,b.z,track.size*.4);
      return {i,d:Math.hypot(e.clientX-p.x,e.clientY-p.y)};
    }).sort((a,b)=>a.d-b.d)[0];
    if(nearest && nearest.d<=Math.max(26,track.size*.7)){
      saveUndo();
      const [x,y,id]=points[nearest.i];
      points[nearest.i]=[x,y,id===selectedGear?null:selectedGear];
      updateDrawing();
      clickSound(nearest.i,true);
      return;
    }
  }
  if(selectedGear && !first) return;
  const a=drawingArea(w,topY,bottomY);
  const x=Math.max(0,Math.min(a.w,e.clientX-a.left));
  const y=Math.max(0,Math.min(a.h,e.clientY-a.y));
  const lastPoint=points.at(-1);
  const dx=lastPoint ? x-lastPoint[0]*a.w : 0;
  const dy=lastPoint ? y-lastPoint[1]*a.h : 0;
  const distance=Math.hypot(dx,dy/.88);
  const spacing=a.size*.72;
  const count=first ? 1 : Math.floor(distance/spacing);
  if(!count || (first && lastPoint && distance<spacing*.48)) return;
  if(points.length>=100){notice('已经摆满 100 块啦');return;}
  if(!strokeStarted){ saveUndo(); strokeStarted=true; }
  for(let i=1;i<=count && points.length<100;i++){
    const u=first ? 1 : i*spacing/distance;
    points.push([(x-dx*(1-u))/a.w,(y-dy*(1-u))/a.h,selectedGear]);
  }
  updateDrawing();
  clickSound(points.length,true);
}
field.addEventListener('pointerdown',e=>{
  if(!editing() || !e.isPrimary || e.button!==0 || e.clientY<topY || e.clientY>bottomY) return;
  activePointer=e.pointerId;
  strokeStarted=false;
  field.setPointerCapture(activePointer);
  unlockSound();
  place(e,true);
});
field.addEventListener('pointermove',e=>place(e,false));
field.addEventListener('lostpointercapture',()=>{activePointer=null;});
new ResizeObserver(resize).observe(field);
resize();
reset();
