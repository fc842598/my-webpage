// Mobile Liuren. Joint coordinates in mm, palm facing +Z. Source mesh:
// @webxr-input-profiles/assets 1.0.20, dist/profiles/generic-hand/right.glb.
// MIT copyright 2019 Amazon, see ../vendor/liuren-hand/LICENSE.
(function installLiurenPalm(){
  'use strict';
  // Only initialize the rig and sounds after entering the Liuren screen.
  if(!document.getElementById('liuren-path')){
    const firstVisit=new MutationObserver(()=>{
      if(!document.getElementById('liuren-path'))return;
      firstVisit.disconnect();
      installLiurenPalm();
    });
    firstVisit.observe(document.getElementById('view'),{childList:true,subtree:true});
    return;
  }
  const clip=x=>Math.max(0,Math.min(1,x));
  const ease=x=>(x=clip(x),x*x*(3-2*x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  // Da'an: index base, Liulian: index tip, Suxi: middle tip,
  // Chikou: ring tip, Xiaoji: ring base, Kongwang: middle base.
  const owners=[0,0,1,2,2,1];
  const isTip=n=>n>=1 && n<=3;

  // The gesture unlocks the context. Sounds are dispatched by actual contacts,
  // never by independent timers, so cancelling a cast stops its sound too.
  const audioFx=(()=>{
    const AudioEngine=window.AudioContext || window.webkitAudioContext;
    const key='liuren-preview-sound';
    let enabled=true,ctx,output,ready,previous=-Infinity;
    const clips=[],playing=new Set();
    try {enabled=localStorage.getItem(key)!=='off';} catch {}
    const downloads=['pat-1','pat-2','settle'].map(name=>
      fetch('../images/wentian-prototype-assets/liuren-sfx/'+name+'.wav')
        .then(r=>r.ok?r.arrayBuffer():null).catch(()=>null));
    function stop(){
      playing.forEach(source=>{try { source.stop(); } catch {}});
      playing.clear();
      previous=-Infinity;
    }
    function unlock(){
      if(!AudioEngine || !enabled)return;
      try {
        if(!ctx){
          ctx=new AudioEngine({latencyHint:'interactive'});
          output=ctx.createGain();output.connect(ctx.destination);
          ready=Promise.all(downloads.map(async (dl,i)=>{
            const bytes=await dl;
            if(bytes)clips[i]=await ctx.decodeAudioData(bytes);
          })).catch(()=>{});
        }
        if(ctx.state!=='running')ctx.resume().catch(()=>{});
      } catch {}
    }
    function sound(index,final=false){
      if(!enabled || !ctx || ctx.state!=='running' || document.hidden)return;
      const clip=clips[final?2:index%2];
      if(!clip)return;
      const source=ctx.createBufferSource();
      source.buffer=clip;
      const gain=ctx.createGain();
      gain.gain.value=final ? .75 : .53;
      source.connect(gain).connect(output);
      source.onended=()=>playing.delete(source);
      // Space adjacent hits during a brief frame stall without dropping one.
      previous=Math.min(ctx.currentTime+.075,Math.max(ctx.currentTime,previous+.085));
      source.start(previous);playing.add(source);
    }
    function button(board){
      if(!AudioEngine)return;
      const btn=document.createElement('button');
      btn.type='button';btn.className='lr-audio';
      btn.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="waves" d="M16 9q3 3 0 6m3-9q6 6 0 12"/><path class="muted" d="m16 10 5 5m0-5-5 5"/></svg>';
      const refresh=()=>{
        const en=document.documentElement.lang==='en';
        btn.setAttribute('aria-pressed',String(enabled));
        btn.setAttribute('aria-label',en?'Sound effects':'音效');
        btn.title=enabled?(en?'Mute':'关闭音效'):(en?'Unmute':'开启音效');
      };
      refresh();
      btn.addEventListener('click',e=>{
        e.stopPropagation();
        enabled=!enabled;
        try {localStorage.setItem(key,enabled?'on':'off');}catch{}
        refresh();
        if(!enabled){stop();return;}
        unlock();
        if(!board.classList.contains('is-casting'))ready?.then(()=>{
          if(board.isConnected)sound(0);
        });
      });
      board.append(btn);
    }
    document.addEventListener('click',ev=>{
      if(ev.target.closest('[data-action="liuren-calc"]')){
        stop();unlock();
      }else if(ev.target.closest('[data-action="liuren-reset"],[data-action="liuren-use-now"]')){
        stop();
      }
    },true);
    window.addEventListener('hashchange',stop);
    window.addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
    return {sound,button};
  })();

  // Count each leg inclusively. The last position of a leg is also the
  // first of the next: lift and tap it again even though the index repeats.
  function rhythm(result) {
    const steps=getLiurenVisualSequence(result);
    const day=result.lunar.month, hour=day+result.lunar.day;
    const first=360, boundary=135, hold=720, reveal=480;
    const budget=7000-first-2*boundary-hold-reveal;
    // Short walks need not stretch to seven seconds. For longer walks
    // preserve enough time for the rise, travel and landing of every tap.
    const interval=Math.max(152,Math.min(320,budget/(steps.length-1)));
    let hit=0;
    const keys=steps.map((index,n)=>{
      const gap=n===0 ? first : interval+(n===day || n===hour ? boundary : 0);
      hit+=gap;
      const travel=n===0 ? gap : gap*.75;
      return {index,hit,start:hit-travel,travel,leg:n<day ? 0 : n<hour ? 1 : 2};
    });
    return {keys,interval,duration:Math.round(hit+hold)};
  }

  // Unpack just the one skinned, indexed primitive in the bundled WebXR asset.
  function rig(T,buffer) {
    const v=(x,y,z)=>new T.Vector3(x,y,z);
    const Q=()=>new T.Quaternion();
    const len=new DataView(buffer).getUint32(12,true);
    const gltf=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)));
    function read(i,Type) {
      const a=gltf.accessors[i], view=gltf.bufferViews[a.bufferView];
      return new Type(buffer,28+len+view.byteOffset,view.byteLength/Type.BYTES_PER_ELEMENT);
    }
    const local=([x,y,z])=>v(z*1000-6,-y*1000-34,32-x*1000);
    const joints=gltf.skins[0].joints.map(i=>local(gltf.nodes[i].translation));
    const attr=gltf.meshes[0].primitives[0];
    const {POSITION,JOINTS_0,WEIGHTS_0}=attr.attributes;
    const pos=read(POSITION,Float32Array);
    const bone=read(JOINTS_0,Uint8Array),weight=read(WEIGHTS_0,Float32Array);
    const index=read(attr.indices,Uint16Array);
    // Reshape around the original skeleton, retaining pad depth and joint reach.
    function contour(p,idx){
      const b=bone[idx];
      if(b>=6 && (b-6)%5<3){
        const root=6+Math.floor((b-6)/5)*5;
        const end=joints[root+3],start=joints[root];
        const z=clip((p.y-start.y)/(end.y-start.y));
        const center=mix(start.x,end.x,z);
        const mid=joints[root+1];
        const crease=Math.exp(-Math.pow((p.y-mid.y)/4.4,2));
        p.x=center+(p.x-center)*(1-ease(z*3)*(.048+.09*z-.041*crease));
      } else if(b===2 || b===3){
        const main=v().subVectors(joints[4],joints[2]).normalize();
        const offset=v().subVectors(p,joints[2]);
        const side=v(-main.y,main.x,0).normalize();
        const amount=ease(offset.dot(main)/36);
        p.addScaledVector(side,-offset.dot(side)*.098*amount);
      }
      const narrow=ease((-p.y-30)/48);
      p.x=mix(p.x,(p.x-4)*.80+4,narrow);
      return p;
    }
    // Weld duplicated texture seams. One subdivision pass rounds the silhouette.
    const vertices=[],lookup=new Map(),faces=[],edges=[];
    const remap=Array.from({length:pos.length/3},(_,i)=>{
      const p=contour(local(pos.subarray(3*i,3*i+3)),4*i);
      const key=p.toArray().map(n=>n.toFixed(3)).join('/');
      if(!lookup.has(key)){
        lookup.set(key,vertices.length);
        vertices.push({p,idx:i*4,adj:new Set()});
      }
      return lookup.get(key);
    });
    const pairs=new Map();
    function midpoint(a,b,c) {
      vertices[a].adj.add(b);vertices[b].adj.add(a);
      const k=Math.min(a,b)*65536+Math.max(a,b);
      if(!pairs.has(k)){
        pairs.set(k,edges.length);
        edges.push([a,b,c,c]);
      }else edges[pairs.get(k)][3]=c;
      return vertices.length+pairs.get(k);
    }
    for(let i=0;i<index.length;i+=3){
      const a=remap[index[i]],b=remap[index[i+2]],c=remap[index[i+1]];
      const d=midpoint(a,b,c),e=midpoint(b,c,a),f=midpoint(c,a,b);
      faces.push(a,d,f,d,b,e,e,c,f,d,e,f);
    }
    const mesh=new T.BufferGeometry();
    const coords=new T.BufferAttribute(new Float32Array(3*(vertices.length+edges.length)),3);
    mesh.setIndex(faces);mesh.setAttribute('position',coords);
    const live=joints.map(p=>p.clone()), rotate=joints.map(Q);
    const skin=joints.map(()=>new T.Matrix4());
    const one=v(1,1,1),tmp=v(),spare=v(),out=v();
    const base=vertices.map(()=>v());
    const original=new T.BufferAttribute(new Float32Array(3*coords.count),3);
    vertices.forEach(({p},i)=>original.setXYZ(i,p.x,p.y,p.z));
    edges.forEach(([a,b],i)=>{
      tmp.addVectors(vertices[a].p,vertices[b].p).multiplyScalar(.5);
      original.setXYZ(i+vertices.length,tmp.x,tmp.y,tmp.z);
    });
    mesh.setAttribute('restPosition',original);
    const ao=new T.BufferAttribute(new Float32Array(coords.count),1);
    mesh.setAttribute('occlusion',ao);
    const occ=new Float32Array(vertices.length);
    function updateSurface(){
      skin.forEach((s,i)=>{
        tmp.copy(joints[i]).applyQuaternion(rotate[i]);
        s.compose(spare.subVectors(live[i],tmp),rotate[i],one);
      });
      vertices.forEach(({p,idx},i)=>{
        const dest=base[i].set(0,0,0);
        for(let j=idx;j<idx+4;j++) if(weight[j]) {
          dest.addScaledVector(tmp.copy(p).applyMatrix4(skin[bone[j]]),weight[j]);
        }
        const d=Math.min(dest.distanceToSquared(live[3]),dest.distanceToSquared(live[4]),
          dest.distanceToSquared(live[2])+155);
        occ[i]=bone[idx]>=1&&bone[idx]<=4 ? 1 : 1-.47*Math.exp(-d/540);
      });
      vertices.forEach(({adj},i)=>{
        out.copy(base[i]).multiplyScalar(.69);
        const w=.31/adj.size;
        for(const j of adj)out.addScaledVector(base[j],w);
        coords.setXYZ(i,out.x,out.y,out.z);
        ao.setX(i,occ[i]);
      });
      edges.forEach(([a,b,c,d],i)=>{
        out.addVectors(base[a],base[b]).multiplyScalar(.375)
          .addScaledVector(base[c],.125).addScaledVector(base[d],.125);
        coords.setXYZ(i+base.length,out.x,out.y,out.z);
        ao.setX(i+base.length,(occ[a]+occ[b])*.5);
      });
      coords.needsUpdate=ao.needsUpdate=true;
      mesh.computeVertexNormals();
    }

    // Six opposed poses in degrees. Each row holds three thumb headings,
    // three elevations, then MCP/PIP/DIP flexion and splay of the touched finger.
    // Calibrated against the lengths in this rig. Fingers meet at the pads.
    const poses=[
      [-25.96, 7.52, 47.18, 48.32, -2.47, -44.62, 5.12, 11, 6, 4.32],
      [-23.8, 0.63, 29.31, 59.4, 26.32, -13.88, 27.9, 77.11, 42.24, 5.67],
      [-5.84, 25.29, 36.81, 56.16, 24.73, -8.51, 29.66, 78.8, 43.05, 9.85],
      [15.6, 51.95, 55.69, 49.05, 21.48, -8.42, 27.05, 79.47, 46.71, 14.47],
      [20.17, 46.36, 63.52, 37.94, 0.81, -31.24, 12.46, 11, 6, 10.61],
      [-3.87, 28.96, 57.09, 43.43, -3.6, -37.46, 10.27, 11, 6, 7.54]
    ].map(row=>row.map(T.MathUtils.degToRad));
    const rest=joints.slice(1,4).map((p,i)=>v().subVectors(joints[i+2],p).normalize());
    const directions=poses.map(row=>rest.map((_,k)=>{
      const a=row[k], b=row[k+3];
      return v(Math.sin(a)*Math.cos(b),Math.cos(a)*Math.cos(b),Math.sin(b));
    }));
    const X=v(1,0,0), Z=v(0,0,1);
    const rad=T.MathUtils.degToRad;
    const relaxed=[3.7,2.4,5.4,3.7];
    function angles(n,f){
      const own=owners[n] ?? f;
      if(n>=0 && own===f)return poses[n].slice(6);
      const near=Math.abs(f-own)===1;
      const coupling=n<0 ? 0 : (isTip(n) ? 1 : .39)*(near ? 1 : .46);
      const a=(n<0?4:7)+f*1.95+coupling*(f===3?22:f===2?18:14);
      return [rad(a),rad(a*1.12),rad(a*.51),rad(relaxed[f]+coupling*(f-own)*1.5)];
    }
    const targets=poses.map((_,n)=>relaxed.map((_,f)=>angles(n,f)));
    const open=relaxed.map((_,f)=>angles(-1,f));
    // Marker positions stay on their own phalanx throughout the movement.
    // The three upper contacts are distal finger pads, not the middle crease.
    function position(n) {
      const f=owners[n], tip=isTip(n);
      const k=6+f*5+(tip?2:0);
      const along=v().subVectors(live[k+1],live[k]).normalize();
      const pad=v(0,0,1).applyQuaternion(rotate[k]);
      return tip ? live[k+1].clone().addScaledVector(along,5).addScaledVector(pad,4.2)
        : live[k].clone().addScaledVector(along,[12,11,12][f]).addScaledVector(pad,[14,17,14][f]);
    }
    function move(i,j,t,lift,press){
      const turn=mix(i<0?0:1,j<0?0:1,t);
      const a=directions[i] || rest,b=directions[j] || rest;
      const upper=mix(+isTip(i),+isTip(j),t);
      const clearance=turn*(1-press);
      for(let k=1;k<=3;k++){
        const axis=a[k-1].clone().lerp(b[k-1],t);
        axis.z+=(lift*.14+.047*clearance)*(1-upper*.68);
        axis.y-=upper*(.075*lift+.03*clearance);
        axis.normalize();
        const parent=rotate[k-1];
        const previous=rest[k-1].clone().applyQuaternion(parent);
        const swing=Q().setFromUnitVectors(previous,axis);
        const roll=Q().setFromAxisAngle(axis,[0,.46,.26,.06][k]*turn);
        rotate[k].copy(roll.multiply(swing).multiply(parent));
        live[k+1].copy(live[k]).addScaledVector(axis,joints[k].distanceTo(joints[k+1]));
      }
      rotate[4].copy(rotate[3]);
      for(let f=0;f<4;f++){
        const from=(targets[i]||open)[f],to=(targets[j]||open)[f];
        const flex=mix(isTip(i)&&owners[i]===f?1:0,isTip(j)&&owners[j]===f?1:0,t);
        const yaw=mix(from[3],to[3],t);
        let bend=0;
        for(let k=0;k<3;k++){
          const n=6+5*f+k;
          bend+=mix(from[k],to[k],t)+.025*lift-(.065*clearance+.11*lift)*flex;
          rotate[n].setFromAxisAngle(X,bend).multiply(Q().setFromAxisAngle(Z,yaw));
          live[n+1].subVectors(joints[n+1],joints[n]).applyQuaternion(rotate[n]).add(live[n]);
        }
        rotate[9+5*f].copy(rotate[8+5*f]);
      }
      updateSurface();
      return live;
    }
    return {mesh,move,position};
  }
  // The fold map is sampled in the rest pose. Both sides of each fold
  // taper to the skin, so the creases stay attached while fingers curl.
  function palmLines(T){
    const c=document.createElement('canvas');
    c.width=c.height=512;
    const pen=c.getContext('2d');
    pen.fillStyle='#808080';pen.fillRect(0,0,512,512);
    pen.translate(256,256);pen.scale(4,-4);pen.lineCap='round';
    function fold(curve,size,strength){
      const path=new Path2D(curve);
      for(const [dy,w,l,a] of [[0,2.3,0,.18],[.46,1.25,255,.39],[0,1,28,1],[-.48,.7,0,.16]]){
        pen.save();pen.translate(0,dy*size);
        pen.strokeStyle='rgb('+[l,l,l].join(',')+')';
        pen.globalAlpha=strength*a;pen.lineWidth=size*w;pen.stroke(path);
        pen.restore();
      }
    }
    [
      ['M-30 -4 C-13 -12 -3 -32 -9 -54 Q-11 -65 -5 -72',.89,.69],
      ['M-27 -6 Q-6 -22 24 -32 Q32 -34 36 -41',.86,.59],
      ['M-13 0 Q4 -12 17 -12 T43 -21',.95,.66],
      ['M-2 -70 Q6 -73 26 -68',.66,.39],
      ['M-17 -76 Q-3 -73 21 -78',.78,.49],
      ['M-5 -11 Q11 -19 20 -15',.35,.53],
      ['M9 -11 Q15 -6 25 -7',.5,.43],
      ['M-7 -17 Q7 -11 8 -4',.4,.46],
      ['M2 -58 Q8 -34 4 -24 T7 5',.55,.40],
      ['M-5 -38 Q-3 -58 -8 -63',.42,.46],
      ['M-25 -7 Q-3 -26 -11 -48',.35,.57],
      ['M32 -21 Q21 -29 20 -49',.4,.54],
      ['M26 -42 Q9 -54 6 -65',.48,.48],
      ['M-24 -3 Q-32 -8 -36 -18',.76,.49],
      ['M-28 10 Q-21 5 -12 8',.88,.62],
      ['M-5 9 Q1 7 11 11',.72,.55],
      ['M15 5 Q23 1 32 4',.78,.53],
      ['M34 -4 Q41 -7 47 -6',.56,.54],
      ['M-76 -10 Q-67 -3 -61 5',.85,.6],
      ['M-54 -36 Q-44 -29 -39 -15',.65,.53]
    ].forEach(row=>fold(...row));
    for(const [x,y,w,angle] of [[-19,44,7,.03],[-18,68,6,.03],[6,48,7,-.06],[9,76,6,-.05],
       [30,37,7,-.16],[36,62,6,-.19],[46,18,6,-.21],[52,37,5,-.26]]){
      pen.save();pen.translate(x,y);pen.rotate(angle);
      fold('M-'+w+' .8 Q-2 -1 '+w+' .2',.88,.81);
      fold('M-'+(w-1)+' -.6 Q0 -2 '+(w-2)+' -1',.55,.62);
      fold('M-3 .2 Q0 1.1 5 1.5',.46,.37);
      pen.restore();
    }
    const tex=new T.CanvasTexture(c);
    tex.flipY=true;
    return tex;
  }
  // A small cloth texture wrapped round a pleated elliptical cuff. The fine
  // embroidery follows the weave when the wrist rolls.
  function makeSleeve(T){
    const tex=document.createElement('canvas');
    tex.width=1536;tex.height=384;
    const g=tex.getContext('2d');
    const gold=g.createLinearGradient(0,0,0,260);
    for(const [t,c] of [[0,'#c2803c'],[.18,'#ffe5a1'],[.47,'#db9958'],[.66,'#ffe39a'],[1,'#bd854d']])gold.addColorStop(t,c);
    g.fillStyle='#266064';g.fillRect(0,0,1536,384);
    // Satin piping, woven border and a darker body below it.
    for(const [y,h,col] of [[0,8,gold],[8,5,'#784929'],[13,8,'#174145'],[21,3,gold],
        [153,4,gold],[157,8,'#123c40'],[165,7,gold],[172,212,'#133c40']]){
      g.fillStyle=col;g.fillRect(0,y,1536,h);
    }
    function petal(x,y,angle,w,h,fill){
      g.save();g.translate(x,y);g.rotate(angle);
      g.beginPath();g.moveTo(0,0);
      g.bezierCurveTo(-w*.8,-h*.21,-w,-h*.76,0,-h);
      g.bezierCurveTo(w,-h*.67,w*.85,-h*.24,0,0);
      if(fill){g.fillStyle=fill;g.fill();}
      g.stroke();g.restore();
    }
    for(let k=0;k<=6;k++){
      g.save();g.translate(256*k,0);
      g.strokeStyle=gold;g.fillStyle=gold;g.lineWidth=3.2;
      for(const dir of [-1,1]){
        g.save();g.scale(dir,1);
        g.stroke(new Path2D('M0 127 C50 155 79 74 103 65 Q117 56 128 57'));
        g.stroke(new Path2D('M15 127 Q69 145 96 110 C123 72 74 86 88 104'));
        petal(58,108,1.44,8,26,'#ffc979');
        petal(73,92,-.20,7,30,'#d59752');
        petal(0,107,1.09,12,54,'#efb768');
        petal(0,107,.59,12,53,'#397475');
        g.beginPath();g.arc(107,118,4,0,Math.PI*2);g.fill();
        g.restore();
      }
      petal(0,107,0,16,67,'#e8aa60');
      petal(0,102,0,6,40,'#fff3bc');
      g.beginPath();g.arc(0,115,5.5,0,Math.PI*2);g.fill();
      for(let i=0;i<8;i++){
        g.save();g.translate(i*32,43);g.rotate(.785);
        g.fillRect(-2.8,-2.8,5.6,5.6);g.restore();
      }
      g.globalAlpha=.28;g.strokeStyle='#7dac95';
      for(let i=0;i<4;i++){
        const x=i*64;
        g.beginPath();g.moveTo(x,179);g.lineTo(x+47,253);g.lineTo(x,330);g.lineTo(x-47,253);g.closePath();g.stroke();
      }
      g.restore();
    }
    const silk=new T.CanvasTexture(tex);
    silk.flipY=false;silk.wrapS=T.RepeatWrapping;
    const sleeve=new T.Group();
    // Stations are depth below seam, transverse radius, front-to-back radius.
    function shell(stations,lining){
      const p=[],uv=[],faces=[],around=120;
      stations.forEach(([y,w,h],row)=>{
        for(let i=0;i<=around;i++){
          const a=(i/around-.5)*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
          const flutes=.45*Math.sin(a*11+.015*y)+.35*Math.cos(a*7-.014*y)+.2*Math.cos(18*a);
          const fold=(lining ? .6 : 1.25+.055*y)*flutes;
          p.push(s*(w+fold),-y-1.4*Math.sin(3*a+.7)+.46*flutes,c*(h+fold));
          uv.push(i/around,Math.min(1,Math.max(0,y/51)));
          if(i && row){
            const b=row*(around+1)+i;
            faces.push(b-1,b,b-around-1,b-1,b-around-1,b-around-2);
          }
        }
      });
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(p,3));
      geom.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
      geom.setIndex(faces);geom.computeVertexNormals();
      const mat=new T.ShaderMaterial({
        uniforms:{pattern:{value:silk},lining:{value:lining}},
        side:T.DoubleSide,
        vertexShader:`
          varying vec3 N;
          varying vec2 cloth;
          void main(){
            N=normalMatrix*normal;
            cloth=uv;
            gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
          }`,
        fragmentShader:`
          varying vec3 N;
          varying vec2 cloth;
          uniform sampler2D pattern;
          uniform bool lining;
          void main(){
            vec3 n=normalize(N);
            vec3 c=lining?vec3(.99,.889,.71):texture2D(pattern,cloth).rgb;
            float gleam=smoothstep(.42,.83,c.r);
            vec3 L=normalize(vec3(-.6,.58,.68));
            float diffuse=max(.0,dot(n,L));
            float spec=pow(max(.0,dot(n,normalize(vec3(-.33,.12,1.)))),20.);
            float weave=.018*sin(cloth.x*1750.);
            vec3 shade=c*(.48+diffuse*.63+weave)+vec3(1.,.91,.72)*spec*(.12+gleam*.24);
            gl_FragColor=vec4(shade,1.);
          }`
      });
      sleeve.add(new T.Mesh(geom,mat));
    }
    shell([[-2,28,22],[-5,29,24],[-6.3,31,25],[-6,32,26],[-5.3,33,27],[7,35,29]],true);
    shell([[3,32,27],[.4,33,28],[0,35,29],[.7,36,30],[1.6,36.3,30],[3,36,29.7],
      [12,38,30],[20,40,31],[22,40.6,31.8],[23,41,32],[24,40.8,32],[29,45,35],[46,52,41],[70,57,46]],false);
    return sleeve;
  }

  function makeStage(T,data){
    const model=rig(T,data);
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-119,119,115,-123,.5,700);
    camera.position.z=400;
    const material=new T.ShaderMaterial({
      uniforms:{
        creases:{value:palmLines(T)},knuckle:{value:new T.Vector3()},tip:{value:new T.Vector3()},roll:{value:0}
      },
      vertexShader:`
        attribute float occlusion;
        attribute vec3 restPosition;
        varying vec3 skinPoint;
        varying vec3 obj;
        varying vec3 N;
        varying vec3 P;
        varying float shade;
        void main(){
          skinPoint=restPosition;
          obj=position;
          shade=occlusion;
          N=normalMatrix*normal;
          P=(modelMatrix*vec4(position,1.)).xyz;
          // Let the forearm stay inside the cuff while the palm pitches.
          float wrist=smoothstep(41.,84.,-skinPoint.y);
          vec3 arm=vec3(.89*position.x,position.y-4.,position.z);
          P=mix(P,arm,wrist);
          P.y-=smoothstep(82.,111.,-skinPoint.y)*35.;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader:`
        varying vec3 skinPoint;
        varying vec3 obj;
        uniform sampler2D creases;
        uniform vec3 knuckle;
        uniform vec3 tip;
        uniform float roll;
        float crease(float d){
          return exp(-d*d*1.8)+.48*exp(-pow(abs(d-1.7),2.)*2.);
        }
        varying vec3 N;
        varying vec3 P;
        varying float shade;
        void main(){
          vec3 n=normalize(N);
          vec3 l=normalize(vec3(-.66,.67,.78));
          float light=clamp(dot(l,n)*.52+.456,0.,1.);
          float rim=pow(1.-max(n.z,0.),2.);
          vec3 color=mix(vec3(.39,.15,.115),vec3(1.,.795,.693),light);
          float pink=smoothstep(30.,95.,skinPoint.y)+.53*smoothstep(20.,36.,abs(skinPoint.x));
          color+=vec3(.014,-.075,-.058)*pink;
          color+=.078*vec3(1.,.87,.80)*pow(max(0.,dot(normalize(l+vec3(0.,0.,1.)),n)),31.);
          color+=rim*vec3(.355,.164,.093);
          color+=.021*(fract(sin(dot(floor(skinPoint.xy*4.),vec2(12.99,78.23)))*43758.5)-.5);
          // Fine palm folds follow their rest coordinates rather than sliding.
          vec2 p=skinPoint.xy;
          float palmSide=smoothstep(-6.,6.,skinPoint.z);
          float detail=texture2D(creases,p/128.+.5).r-.502;
          color+=vec3(.37,.38,.32)*detail*palmSide;
          float cushion=length((p-vec2(-4.,-17.))*vec2(.92,1.15));
          color-=vec3(.058,.077,.066)*exp(-cushion*cushion/471.)*palmSide;
          float thumbPad=length((p-vec2(-23.,-40.))*vec2(1.6,1.));
          color+=vec3(.075,.030,.018)*exp(-thumbPad*thumbPad/414.)*palmSide;
          color+=vec3(.02,-.029,-.012)*smoothstep(29.,48.,p.x)*palmSide;
          vec3 axis=normalize(tip-knuckle);
          vec3 across=normalize(cross(axis,vec3(.0,.0,1.)));
          vec3 top=cross(across,axis);
          vec3 delta=obj-knuckle;
          vec2 uv=vec2(dot(delta,axis),dot(delta,across));
          float front=smoothstep(.5,4.,dot(delta,top));
          float contact=(1.-smoothstep(-52.,-42.,skinPoint.x))*roll*front*(1.-smoothstep(10.,16.,abs(uv.y)));
          vec2 r=abs(uv-vec2(9.8,0.))-vec2(2.8,.87);
          float nail=length(max(r,0.))+min(max(r.x,r.y),0.)-4.35;
          color*=1.-contact*.13*crease(uv.x+1.9+.026*uv.y*uv.y);
          color*=1.-contact*.20*exp(-nail*nail*2.3);
          vec3 shell=mix(vec3(.57,.105,.125),vec3(.998,.754,.655),.155+.40*light);
          shell+=.22*exp(-pow(abs(uv.y+2.4),2.)*.9)+.13*smoothstep(14.,16.5,uv.x);
          shell+=.13*(1.-smoothstep(3.2,5.1,length(uv-vec2(1.,0.))));
          color=mix(color,shell,(1.-smoothstep(-.9,.2,nail))*contact);
          float cuff=smoothstep(68.,87.,-P.y+.115*P.x);
          color*=mix(vec3(1.),vec3(.84,.69,.61),cuff);
          gl_FragColor=vec4(color*shade,1.);
        }`,
      transparent:false
    });
    const hand=new T.Mesh(model.mesh,material);
    hand.frustumCulled=false;
    // local() already changes handedness. With fingers up and the palm
    // facing us, the left thumb and index must be on screen left.
    hand.scale.set(.89,1,1);
    hand.position.set(3,-4,0);
    scene.add(hand);
    const sleeve=makeSleeve(T);
    scene.add(sleeve);
    const canvas=renderer.domElement;
    canvas.className='lr-art';canvas.setAttribute('aria-hidden','true');
    const degrees=[.08,.235,.185,.13,-.06,.06];
    const stageState={canvas};
    stageState.draw=(i,j,t,lift,press)=>{
      const pose=model.move(i,j,t,lift,press);
      const yaw=k=>k<0 ? -.35 : degrees[k];
      const pitch=k=>k<0 ? -.03 : isTip(k) ? -.734 : -.255;
      hand.rotation.set(mix(pitch(i),pitch(j),t),-mix(yaw(i),yaw(j),t),mix(i<0 ? -.014 : 0,j<0 ? -.014 : 0,t));
      hand.position.x=1+3*mix(+isTip(i),+isTip(j),t);
      const bend=mix(+isTip(i),+isTip(j),t);
      sleeve.position.set(3+2*bend,-85+2*bend,-2);
      sleeve.rotation.set(.21+.075*bend,.072+hand.rotation.y*.38,.095-.048*bend);
      material.uniforms.knuckle.value.copy(pose[3]);
      material.uniforms.tip.value.copy(pose[4]);
      material.uniforms.roll.value=mix(i<0?0:1,j<0?0:1,t);
      renderer.render(scene,camera);
    };
    stageState.point=n=>{
      const mark=model.position(n);
      mark.applyMatrix4(hand.matrixWorld);
      const x=300+mark.x*600/238,y=(115-mark.y)*600/238;
      return [x,y];
    };
    stageState.resize=size=>{
      if(canvas.width!==size){
        renderer.setSize(size,size,false);
        stageState.staticPose=false;
      }
    };
    canvas.addEventListener('webglcontextlost',()=>{
      stageState.lost=true;
      stage=null;
      canvas.remove();
    });
    return stageState;
  }

  // Projected from the same open hand. Slow connections and non-WebGL
  // browsers get the same six points while the cards and audio keep time.
  const openPoints=[[272.8,273.4],[276.5,88.6],[338.7,73.3],[398.6,112.9],[363.2,288.6],[319.6,271.7]];
  // Left-hand contact positions rendered from this same rig, for non-WebGL devices.
  const posePoints=[
    [[252.6,267.9],[247.7,89.1],[308.7,79.3],[362.7,109.3],[348.3,281.6],[303.6,270.6]],
    [[252.8,271.9],[226.1,196.9],[287.8,83.7],[343.4,93.6],[347.3,261.2],[304.2,263.4]],
    [[256.5,266.5],[243.4,100.1],[275.4,189.7],[344.5,110.3],[349.6,267.1],[303.7,267.9]],
    [[258.8,261.8],[254.4,99.3],[313.3,82.5],[334.1,207.7],[349.1,267.9],[309.8,263.1]],
    [[258.8,268.8],[261.4,88.3],[327.1,80.1],[362,103.8],[352.2,282],[309.6,270.7]],
    [[253.7,272],[251.2,93.8],[295.9,71.9],[363.8,120.1],[349.1,284.4],[302.5,267.4]]
  ];
  const poster='liuren-silk-palm.webp?v=5';
  // The time, process, reading, advice, copy data and chat are still supplied
  // by the original screen. Only adjust the surrounding controls here.
  function hourRange(result){
    // Use the same local two-hour buckets as getWentianTimeIndex.
    const h=(result.hourIndex*2+23)%24;
    return padWentianNumber(h)+':00–'+padWentianNumber((h+1)%24)+':59';
  }

  function focusLight(board){
    const light=document.createElement('div');
    light.className='lr-intent';
    light.setAttribute('aria-hidden','true');
    for(let i=0;i<18;i++){
      const mote=document.createElement('i');
      const angle=i*2.4, radius=48+(i%5)*15;
      mote.style.setProperty('--dx',Math.round(radius*Math.cos(angle))+'px');
      mote.style.setProperty('--dy',Math.round(radius*.77*Math.sin(angle))+'px');
      mote.style.animationDelay=(i%9)*.14+'s';
      light.append(mote);
    }
    board.append(light);
  }

  function arrange(board,result,animation,settled){
    const panel=board.closest('.liuren-panel');
    const en=isWentianEnglishUi();
    const find=s=>panel.querySelector(s);
    const header=panel.parentElement;
    header.querySelector('[data-node-id="lr46-back-hit"]')?.setAttribute('aria-label',en?'Back':'返回');
    header.querySelector('[data-node-id="lr46-tutorial-hit"]')?.setAttribute('aria-label',en?'Help':'教程');
    panel.dataset.phase=animation ? 'counting' : settled>=0 ? 'done' : 'ready';
    const time=find('.liuren-preview strong');
    if(time)time.textContent=formatWentianDateTime(result.date);
    const lunar=find('.liuren-preview em');
    if(lunar)lunar.append('  ·  '+hourRange(result));
    const picker=find('.liuren-time-picker');
    if(picker){
      const now=picker.querySelector('[data-action="liuren-use-now"]');
      now.className='lr-clock';
      now.textContent=en ? 'Use now' : '用当前时间';
      const note=document.createElement('div');
      note.className='lr-time-rule';
      note.setAttribute('role','status');
      note.textContent=en?'Same day and time period, same result.':'同一天、同一时辰，落宫相同';
      find('.liuren-now-card').append(note);
      now.addEventListener('click',()=>{
        const before=shownResult;
        // Read the new date after the app's delegated time handler runs.
        setTimeout(()=>{
          if(!note.isConnected)return;
          const same=before.date.toDateString()===shownResult.date.toDateString() && before.hourIndex===shownResult.hourIndex;
          note.textContent=same
            ? (en?'Same period. The result stays the same.':'仍在同一天的'+shownResult.hourName+'时，落宫不变')
            : (en?'Time updated.':'已按当前时间重新取时');
          clearTimeout(note.timer);
          note.timer=setTimeout(()=>{note.textContent=en?'Same day and time period, same result.':'同一天、同一时辰，落宫相同';},3200);
        });
      });
      picker.replaceWith(now);
    }
    const start=find('[data-liuren-start-text]');
    if(!animation)start.textContent=settled>=0 ? (en?'Replay':'重看推演') : (en?'Ready to cast':'想好了，开始起课');
    const prompt=find('.is-waiting .liuren-summary');
    if(prompt){
      const title=document.createElement('strong');
      title.className='lr-intent-title';
      title.textContent=en?'Focus':'定一念';
      prompt.before(title);
      prompt.textContent=en?'Take a breath and hold one question in mind.':'静下心，在心里默念一个问题';
      focusLight(board);
    }
    find('.liuren-reset-action').textContent=animation ? (en?'Cancel':'取消起课') : (en?'Reset':'重新定念');
    const totals=[result.lunar.month,result.lunar.day,result.hourNumber];
    const summary=find('.liuren-process-head');
    if(summary){
      summary.querySelector('strong').textContent=en
        ? formatLiurenLunarCompactEn(result.lunar,result.hourName)
        : formatLiurenLunarBrief(result.lunar,result.hourName);
      summary.querySelector('em').textContent=getLiurenVisualSequence(result).length+(en?' taps':' 次');
      panel.querySelectorAll('.liuren-process-step').forEach((row,i)=>{
        const note=document.createElement('b');
        note.className='lr-taps';
        note.textContent=en ? totals[i]+(totals[i]===1?' tap':' taps') : '点 '+totals[i]+' 次';
        row.append(note);
      });
      const rule=document.createElement('p');
      rule.className='lr-rule';
      rule.textContent=en?'Every count includes the first tap before moving.':'每段起点先点一次，再按步数移动。';
      find('.liuren-process-list').prepend(rule);
      summary.parentElement.addEventListener('toggle',scheduleLiurenScreenLayout);
    }
    scheduleLiurenScreenLayout();
  }

  function showBoard(board,animation){
    let art=stage;
    const img=board.querySelector('img');
    const buttons=Array.from(board.querySelectorAll('.liuren-palace-button'));
    buttons.forEach(button=>button.querySelector('i')?.remove());
    const finalIndex=buttons.findIndex(btn=>btn.classList.contains('is-final'));
    arrange(board,shownResult,animation,finalIndex);
    let points=openPoints;
    if(!art && animation){
      // Avoid a gap on devices without WebGL when a new finger pose lands.
      for(let n=0;n<posePoints.length;n++){
        const frame=new Image();
        frame.src='../images/wentian-prototype-assets/liuren-pose-'+n+'.webp';
      }
    }
    function staticPose(index){
      if(index<0 || !img || points===posePoints[index])return;
      points=posePoints[index];
      img.src='../images/wentian-prototype-assets/liuren-pose-'+index+'.webp';
    }
    board.classList.add('lr-motion');
    const size=Math.round(Math.min(724,board.clientWidth*Math.max(1.45,devicePixelRatio)));
    if(art){
      art.resize(size);
      board.prepend(art.canvas);
    }
    const lines=document.createElementNS('http://www.w3.org/2000/svg','svg');
    lines.setAttribute('viewBox','0 0 600 600');
    lines.setAttribute('aria-hidden','true');
    lines.innerHTML='<defs><radialGradient id="lr-flare"><stop stop-color="#fff6bc"/><stop offset=".27" stop-color="#ffb431" stop-opacity=".78"/><stop offset="1" stop-color="#ffab25" stop-opacity="0"/></radialGradient></defs>'+
      buttons.map(()=>'<g><path class="lr-route"/><path class="lr-spark" pathLength="1"/><circle class="lr-bloom" r="30" fill="url(#lr-flare)"/><circle class="lr-ring"/><circle class="lr-dot" r="5"/><circle class="lr-glint" r="3.8"/></g>').join('');
    lines.classList.add('lr-lines');
    const orbit=document.createElement('div');
    orbit.className='lr-orbit';
    board.append(orbit,lines);
    audioFx.button(board);

    const rows=[403,258,112,125,280,420];
    const marks=buttons.map((btn,n)=>{
      btn.style.setProperty('--row',rows[n]/6+'%');
      const g=lines.children[n+1];
      return {g,parts:g.children,hit:-Infinity};
    });
    const step=animation?.interval || 320;
    const trail=Math.min(265,step*.8);
    const fade=Math.min(310,step*1.18);
    let current=-1,currentStep=-1;
    const locate=(el,x,y)=>{
      el.setAttribute('cx',x.toFixed(2));el.setAttribute('cy',y.toFixed(2));
    };
    function draw(i,j,t,lift,press,contact,now=0,landed=false){
      // Finish loading mid-cast without restarting the count on a slow connection.
      if(!art && stage){
        art=stage;
        art.resize(size);
        board.prepend(art.canvas);
      }
      const ending=finalIndex>=0 || (animation && currentStep===animation.keys.length-1 && contact>=0);
      if(art && !art.lost){
        if(reduced.matches && !ending){
          if(!art.staticPose)art.draw(-1,-1,1,0,0);
          art.staticPose=true;
        }else{
          art.staticPose=false;
          art.draw(i,j,t,lift,press);
        }
      } else if(ending || (landed && !reduced.matches))staticPose(contact);
      if(landed){
        if(current>=0)marks[current].left=now;
        current=contact;
        marks[current].hit=now;
      }
      buttons.forEach((btn,n)=>{
        // Keep the previous label legible until the next fingertip touches.
        const {g,parts,hit}=marks[n];
        const elapsed=now-hit;
        const travel=clip(elapsed/trail);
        const active=current===n;
        const afterglow=1-ease((now-(marks[n].left ?? -Infinity))/fade);
        const light=active ? .8+.2*ease(elapsed/70) : afterglow;
        btn.classList.toggle('lr-touch',contact===n);
        btn.classList.toggle('lr-current',active);
        btn.style.setProperty('--light',light.toFixed(3));
        btn.style.opacity=current>=0 ? (.63+.37*light).toFixed(3) : '1';
        g.classList.toggle('lit',active);
        g.style.opacity=current>=0 ? (.085+.915*light).toFixed(3) : '.93';
        const [x,y]=art && !art.lost ? art.point(n) : points[n];
        const [path,spark,bloom,ring,dot,glint]=parts;
        const right=n>=3,tx=right?484:116,ty=rows[n]-8;
        const cx=mix(x,tx,.54),cy=mix(y,ty,.85)+(n===2?-48:n===5?14:0);
        const route=`M${x} ${y} Q${cx} ${cy} ${tx} ${ty}`;
        path.setAttribute('d',route);
        locate(dot,x,y);
        const pulse=clip(elapsed/420);
        const visible=pulse<1;
        ring.style.opacity=visible?String(1-ease(pulse)):'0';
        bloom.style.opacity=String(Math.max(.54*light,1-pulse));
        if(visible || light){
          locate(bloom,x,y);locate(ring,x,y);
          ring.setAttribute('r',7+ease(pulse)*26);
        }
        spark.style.opacity=glint.style.opacity=travel<1?String(1-ease((travel-.79)/.21)):'0';
        if(travel<1){
          const u=1-travel;
          spark.setAttribute('d',route);
          spark.setAttribute('stroke-dashoffset',.25-travel);
          locate(glint,u*u*x+2*u*travel*cx+travel*travel*tx,u*u*y+2*u*travel*cy+travel*travel*ty);
        }
      });
    }
    if(!animation){
      // Hold the exact last pose including pad contact and the lit leader.
      if(finalIndex>=0){
        current=finalIndex;
        marks[current].hit=0;
      }
      draw(finalIndex,finalIndex,1,0,finalIndex>=0?1:0,finalIndex,720);
      board.addEventListener('lr-model-ready',()=>{
        draw(finalIndex,finalIndex,1,0,finalIndex>=0?1:0,finalIndex,720);
      },{once:true});
      return;
    }
    const {keys,duration}=animation;
    const counter=document.querySelector('[data-liuren-start-text]');
    const en=document.documentElement.lang==='en';
    const phases=en ? ['Month','Day','Hour'] : ['数月','数日','数时'];
    function count(n){
      if(!counter)return;
      const leg=keys[Math.max(n,0)].leg;
      const label=phases[leg];
      counter.parentElement.style.setProperty('--progress',100*(n+1)/keys.length+'%');
      const total=(n+1)+' / '+keys.length;
      counter.textContent=label+(en ? ' · '+total+' taps' : ' · 已点 '+total+' 次');
    }
    count(-1);
    let n=0,lastTouch=-1,samples=0,time=0,previous=performance.now();
    const frame=now=>{
      if(!board.isConnected || animation!==run)return;
      // Never jump across a whole lift when resuming from a slow frame or
      // a background tab. Only the completed gesture can reveal the result.
      if(!document.hidden)time+=Math.min(54,Math.max(0,now-previous));
      previous=now;
      samples++;
      if(samples===9 && time>380 && size>398 && art && !art.lost)art.resize(398);
      if(samples===18 && time>1100 && size>334 && art && !art.lost)art.resize(334);
      // Give each contact at least one frame even if the GPU missed a beat.
      if(n+1<keys.length && time>=keys[n+1].start && lastTouch===n)n++;
      const key=keys[n];
      const landed=time>=key.hit && lastTouch!==n;
      if(landed)lastTouch=n;
      currentStep=n;
      const t=clip((time-key.start)/key.travel);
      const progress=ease(t);
      const press=(n ? 1-ease(t/.24) : 0)+ease((t-.7)/.3);
      const prev=n ? keys[n-1].index : -1;
      const lift=Math.sin(Math.PI*progress)*(prev===key.index ? 1.6 : 1);
      draw(prev,key.index,progress,lift,press,lastTouch===n ? key.index : -1,time,landed);
      if(landed){
        count(n);
        audioFx.sound(n,n===keys.length-1);
      }
      if(time<duration || lastTouch<keys.length-1)requestAnimationFrame(frame);
      else animation.finish?.();
    };
    frame(previous);
  }

  // Keep the calendar, input handling and result rendering in the app.
  // The hand animation replaces the fixed timeout with a completion
  // callback. A reset, navigation or new cast invalidates the previous run.
  const originalPath=window.renderLiurenPath;
  let run=null,stage=null,shownResult=null;
  window.getLiurenVisualDurationMs=result=>rhythm(result).duration;
  window.calculateLiurenFromInputs=()=>{
    cancelLiurenReveal();
    const runId=liurenCastRunId;
    liurenPhase='casting';
    liurenHasStarted=false;
    liurenXuRecordId=makeWentianUuid();
    const result=updateLiurenPreview({phase:'casting'});
    if(!result || !run){
      liurenPhase='idle';
      return;
    }
    run.finish=()=>{
      if(runId!==liurenCastRunId || liurenPhase!=='casting')return;
      liurenPhase='revealed';
      liurenHasStarted=true;
      updateLiurenPreview({phase:'revealed',enter:true});
      trackWentianFeatureEvent('liuren','completed','完成'+(result.palace?.name || '六壬')+'起课',{
        palace:result.palace?.name || '',source:'wentian-app'
      });
    };
  };
  window.renderLiurenPath = (result,reveal,options)=>{
    shownResult=result;
    run=options?.animate ? rhythm(result) : null;
    return originalPath(result,reveal,options).replace('liuren-hand-board-base.webp',poster);
  };
  function mount(){
    const board=document.querySelector('#liuren-path .liuren-hand-board:not(.lr-motion)');
    if(!board)return;
    if(!shownResult)shownResult=getLiurenResultByDate(getLiurenInputDate());
    const animation=board.classList.contains('is-casting') ? run : null;
    try {
      showBoard(board,animation);
    } catch {
      stage=null;
      board.querySelectorAll('.lr-art,.lr-lines,.lr-orbit,.lr-audio').forEach(el=>el.remove());
      showBoard(board,animation);
    }
  }
  const observer=new MutationObserver(mount);
  observer.observe(document.getElementById('view'),{subtree:true,childList:true});
  mount();
  Promise.all([
    import('../vendor/three-r180/three.module.min.js'),
    fetch('../vendor/liuren-hand/right.glb').then(r=>r.arrayBuffer())
  ]).then(([T,data])=>{
    stage=makeStage(T,data);
    document.querySelector('#liuren-path .lr-motion')?.dispatchEvent(new Event('lr-model-ready'));
  }).catch(()=>{stage=null;});
})();
