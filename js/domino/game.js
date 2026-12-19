import { paintGarden } from './garden.js';
import { buildTrack, COUNT } from './track.js';
import { paintTiles, skins, themes } from './pieces.js';

const $ = id => document.getElementById(id);
const field = $('field'), action = $('action'), hand = $('hand');
const ctx = $('tiles').getContext('2d');
const garden = $('garden').getContext('2d', {alpha:false});
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const upright = Array(COUNT).fill(0);
let w, h, track, route = 0, theme = 0, faces = skins(theme);
let mode = 'ready', frame = 0, last = 0, elapsed = 0, paused = false;
let lifted = 0, hits = 0, lifts = [], celebration = [], sound = true, audio;
const step = 93, standTime = 250;
const routes = ['彩虹弯道','大回弯','小直道'];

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
  const top = Math.max(h*.204,document.querySelector('header').getBoundingClientRect().bottom+h*.086);
  const bottom = document.querySelector('footer').getBoundingClientRect().top;
  paintGarden(garden,w,h,top);
  track = buildTrack(w,h,top,bottom,route);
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
  $('hint').hidden = !down;
  hand.toggleAttribute('hidden',mode!=='ready');
  field.setAttribute('aria-label', down ? '扶起下一块木牌' : moving ? title : '推倒第一块多米诺骨牌');
}

function draw() {
  ctx.clearRect(0,0,w,h);
  let angles = upright;
  if (mode==='falling') angles = track.falling(elapsed/step);
  if (mode==='down' || mode==='rising') {
    angles = track.resting.map((a,i) => {
      if (i >= lifts.length) return a;
      const t = Math.min(1, Math.max(0, (elapsed-lifts[i])/standTime));
      return a * (1-t)**2 * (1-1.75*t);
    });
  }
  const first = paintTiles(ctx,track,faces,angles,mode==='down');
  if (mode==='ready') {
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
  elapsed += last ? Math.min(72,now-last) : 0;
  last = now;
  if (mode==='falling') {
    const n = Math.floor(elapsed/step);
    if (n > hits) { hits=n; clickSound(hits); }
    if (elapsed >= step*COUNT) {
      mode='down';
      celebrate();
      $('message').textContent = '全倒啦！点一下，立一块。';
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
  paused=false;
  controls();
  draw();
  $('message').textContent = routes[route]+'，'+themes[theme]+'，已摆好。';
}

function play(all) {
  unlockSound();
  if (mode==='ready') {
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
    paused=!paused;
    last=0;
  }
  controls();
  schedule();
}

field.addEventListener('click', () => play(false));
action.addEventListener('click', () => play(true));
$('reset').addEventListener('click', () => {
  unlockSound();
  reset();
  clickSound(0,true);
});
$('route').addEventListener('click', () => {
  unlockSound();
  route=(route+1)%routes.length;
  reset();
  resize();
  clickSound(route,true);
});
$('color').addEventListener('click', () => {
  unlockSound();
  theme=(theme+1)%themes.length;
  faces=skins(theme);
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
document.addEventListener('visibilitychange', () => { last=0; });
new ResizeObserver(resize).observe(field);
resize();
reset();
