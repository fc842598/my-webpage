// Local Web Audio synthesis. Reuse one short sample per material even in big runs.
let audio,bus,enabled=true,lastHit=-1;
const samples=new Map();
export function setSound(on){
  enabled=on;
  if(bus)bus.gain.setTargetAtTime(on?1:0,audio.currentTime,.005);
}
export function unlockSound(){
  if(!enabled)return false;
  try{
    if(!audio){
      const Audio=window.AudioContext||window.webkitAudioContext;
      if(!Audio)return false;
      audio=new Audio();
      bus=audio.createGain();
      const compressor=audio.createDynamicsCompressor();
      compressor.threshold.value=-10;compressor.knee.value=5;
      compressor.ratio.value=10;compressor.attack.value=.002;compressor.release.value=.09;
      bus.connect(compressor).connect(audio.destination);
    }
    if(audio.state!=='running')audio.resume().catch(()=>{});
    return true;
  }catch{return false;}
}
function sample(kind){
  if(samples.has(kind))return samples.get(kind);
  const [hz,volume,decay]=({
    place:[710,.29,22],erase:[325,.23,18],giant:[330,.55,43],
    mini:[870,.38,24],ice:[1120,.36,42],gear:[420,.51,46]
  })[kind]||[565,.48,32];
  const rate=audio.sampleRate,buffer=audio.createBuffer(1,Math.ceil(rate*.15),rate);
  const channel=buffer.getChannelData(0);
  for(let i=0;i<channel.length;i++){
    const ms=1000*i/rate,a=2*Math.PI*hz*ms/1000;
    const body=Math.sin(a)+.46*Math.sin(a*2.36)+.22*Math.sin(a*4.12);
    const strike=(Math.random()*2-1)*.62*Math.exp(-ms/3);
    channel[i]=volume*Math.min(1,ms/.65)*(body*Math.exp(-ms/decay)+strike);
  }
  samples.set(kind,buffer);return buffer;
}
export function knock(index,kind='normal'){
  if(!unlockSound())return;
  const now=audio.currentTime;
  if(now-lastHit<((kind==='place'||kind==='erase') ? .045 : .024))return;
  lastHit=now;
  const source=audio.createBufferSource();
  source.buffer=sample(kind);
  source.playbackRate.value=.94+((index*7)%11)*.012;
  source.connect(bus);source.start();
}
export function playTone(hz=500,duration=.105,volume=.19){
  if(!unlockSound())return;
  const t=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
  osc.frequency.value=hz;
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(volume,t+.005);
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
  osc.connect(gain).connect(bus);osc.start(t);osc.stop(t+duration);
}
export function cheer(){
  if(!enabled||!audio||audio.state!=='running')return;
  try{
    const duration=.72,t=audio.currentTime;
    const buffer=audio.createBuffer(1,Math.ceil(audio.sampleRate*duration),audio.sampleRate);
    const samples=buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const u=i/samples.length;
      const envelope=Math.sin(Math.PI*u)**.8;
      const clap=.4+.6*Math.max(0,Math.sin(u*Math.PI*9));
      samples[i]=(Math.random()*2-1)*envelope*clap;
    }
    const source=audio.createBufferSource();source.buffer=buffer;
    const filter=audio.createBiquadFilter();filter.type='bandpass';filter.frequency.value=1300;filter.Q.value=.7;
    const gain=audio.createGain();gain.gain.value=.18;
    source.connect(filter).connect(gain).connect(bus);source.start(t);
  }catch{}
}
