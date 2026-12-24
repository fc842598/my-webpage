// Isolated preview. Joint coordinates in mm, palm facing +Z. Source mesh:
// @webxr-input-profiles/assets 1.0.20, dist/profiles/generic-hand/right.glb.
// MIT copyright 2019 Amazon, see ../vendor/liuren-hand/LICENSE.
(() => {
  'use strict';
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

  function rhythm(result) {
    const steps = getLiurenVisualSequence(result);
    const interval = Math.min(410,Math.max(237,9000 / steps.length));
    const day = result.lunar.month;
    const hour = day + result.lunar.day;
    let time=0;
    const keys = steps.map((index,n)=>{
      const duration = n===0 ? 555 : n===steps.length-1 ? 440 :
        n===day || n===hour ? interval+128 : interval;
      const start=time;
      time+=duration;
      return {index,start,duration};
    });
    return {keys,duration:Math.ceil(time+740)};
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
    // Weld duplicated texture seams. One subdivision pass rounds the silhouette.
    const vertices=[],lookup=new Map(),faces=[],edges=[];
    const remap=Array.from({length:pos.length/3},(_,i)=>{
      const p=local(pos.subarray(3*i,3*i+3));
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
    const relaxed=[5,2,4,3.2];
    function angles(n,f){
      const own=owners[n] ?? f;
      if(n>=0 && own===f)return poses[n].slice(6);
      const near=Math.abs(f-own)===1;
      const coupling=n<0 ? 0 : (isTip(n) ? 1 : .39)*(near ? 1 : .46);
      const a=(n<0?4:7)+f*1.65+coupling*(f===3?22:f===2?18:14);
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
  function makeStage(T,data){
    const model=rig(T,data);
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
    const scene=new T.Scene(), camera=new T.OrthographicCamera(-119,119,115,-123,.5,700);
    camera.position.z=400;
    const material=new T.ShaderMaterial({
      uniforms:{
        knuckle:{value:new T.Vector3()},tip:{value:new T.Vector3()},roll:{value:0}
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
          // Keep the wrist connected when the palm tilts to show a pinch.
          P.y-=smoothstep(61.,107.,-skinPoint.y)*63.;
          gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
        }`,
      fragmentShader:`
        varying vec3 skinPoint;
        varying vec3 obj;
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
          vec3 l=normalize(vec3(-.62,.55,.87));
          float light=clamp(dot(l,n)*.49+.48,0.,1.);
          float rim=pow(1.-max(n.z,0.),2.);
          vec3 color=mix(vec3(.416,.196,.128),vec3(.987,.764,.64),light);
          float pink=smoothstep(32.,82.,skinPoint.y)+.40*smoothstep(20.,36.,abs(skinPoint.x));
          color+=vec3(.014,-.052,-.034)*pink;
          color+=.089*vec3(1.,.78,.68)*pow(max(0.,dot(normalize(l+vec3(0.,0.,1.)),n)),28.);
          color+=rim*vec3(.33,.173,.12);
          color+=.014*(fract(sin(dot(floor(skinPoint.xy*4.),vec2(12.99,78.23)))*43758.5)-.5);
          // Fine palm folds follow their rest coordinates rather than sliding.
          vec2 p=skinPoint.xy;
          float fingerX=p.x-.18*p.y;
          float pip=fingerX < -11. ? 44. : (fingerX < 13. ? 48. : (fingerX<33. ? 37. : 18.));
          float dip=fingerX < -11. ? 68. : (fingerX < 13. ? 76. : (fingerX<33. ? 62. : 37.));
          float fingers=crease(p.y-pip+.69*sin(p.x*.24))+.78*crease(p.y-dip+.55*sin(p.x*.24));
          float back=1.-smoothstep(0.,.9,abs(n.x));
          color+=back*.028*vec3(1.,.73,.64)*smoothstep(8.,32.,p.y);
          float palm=crease(p.y+11.+p.x*.27+.009*p.x*p.x)
                      +crease(p.y+24.+.30*p.x-.007*p.x*p.x)
                      +crease(length((p+vec2(35.,46.))*vec2(1.25,.91))-37.);
          color*=1.-(.125*fingers+.052*palm)*smoothstep(-5.,8.,skinPoint.z);
          vec3 axis=normalize(tip-knuckle);
          vec3 across=normalize(cross(axis,vec3(.0,.0,1.)));
          vec3 top=cross(across,axis);
          vec3 delta=obj-knuckle;
          vec2 uv=vec2(dot(delta,axis),dot(delta,across));
          float front=smoothstep(.5,4.,dot(delta,top));
          float contact=(1.-smoothstep(-52.,-42.,skinPoint.x))*roll*front*(1.-smoothstep(10.,16.,abs(uv.y)));
          vec2 r=abs(uv-vec2(9.,0.))-vec2(2.05,1.05);
          float nail=length(max(r,0.))+min(max(r.x,r.y),0.)-4.35;
          color*=1.-contact*.13*crease(uv.x+1.9+.026*uv.y*uv.y);
          color*=1.-contact*.20*exp(-nail*nail*2.3);
          vec3 shell=mix(vec3(.78,.383,.293),vec3(1.,.818,.769),.27+.44*light);
          shell+=.11*exp(-pow(abs(uv.y+2.4),2.)*.6)+.11*smoothstep(13.,15.,uv.x);
          color=mix(color,shell,(1.-smoothstep(-.9,.2,nail))*contact);
          color=mix(color,vec3(.51,.23,.14),smoothstep(80.,123.,-P.y));
          gl_FragColor=vec4(color*shade,1.-smoothstep(79.,121.,-P.y));
        }`,
      transparent:true
    });
    const hand=new T.Mesh(model.mesh,material);
    hand.frustumCulled=false;
    // Palm towards the viewer: the left thumb is on the viewer's right.
    hand.scale.set(-.958,1,1);
    hand.position.set(-3,-4,0);
    scene.add(hand);
    const canvas=renderer.domElement;
    canvas.className='lr-art';canvas.setAttribute('aria-hidden','true');
    const degrees=[.08,.235,.185,.13,-.06,.06];
    const stageState={canvas};
    stageState.draw=(i,j,t,lift,press)=>{
      const pose=model.move(i,j,t,lift,press);
      const yaw=k=>k<0 ? -.35 : degrees[k];
      const pitch=k=>k<0 ? -.03 : isTip(k) ? -.734 : -.255;
      hand.rotation.set(mix(pitch(i),pitch(j),t),mix(yaw(i),yaw(j),t),mix(i<0 ? .014 : 0,j<0 ? .014 : 0,t));
      hand.position.x=-3-6*mix(+isTip(i),+isTip(j),t);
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
      if(canvas.width!==size)renderer.setSize(size,size,false);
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
  const openPoints=[[326.1,273.3],[326.3,88.5],[254.2,73],[187.7,112.4],[227.6,288.4],[274.9,271.5]];
  function showBoard(board,animation){
      const art=stage;
      const img=board.querySelector('img');
      if(img && !img.src.endsWith('/liuren-left-palm.webp'))img.src='../images/wentian-prototype-assets/liuren-left-palm.webp';
      board.classList.add('lr-motion');
      const size=Math.round(Math.min(724,board.clientWidth*Math.max(1.45,devicePixelRatio)));
      if(art){
        art.resize(size);
        board.prepend(art.canvas);
      }
      const buttons=Array.from(board.querySelectorAll('.liuren-palace-button'));
      const lines=document.createElementNS('http://www.w3.org/2000/svg','svg');
      lines.setAttribute('viewBox','0 0 600 600');
      lines.setAttribute('aria-hidden','true');
      lines.innerHTML=buttons.map(()=>'<g><path/><circle r="5"/></g>').join('');
      lines.classList.add('lr-lines');
      board.append(lines);
      audioFx.button(board);
      const settled=buttons.findIndex(b=>b.classList.contains('is-final'));
      function draw(i,j,t,lift,press,contact){
        if(art && !art.lost)art.draw(i,j,t,lift,press);
        buttons.forEach((btn,n)=>{
          const active=contact===n;
          btn.classList.toggle('lr-touch',active);
          btn.style.setProperty('--pressure',active ? press.toFixed(2) : 0);
          const g=lines.children[n];
          g.classList.toggle('lit',active);
          const [x,y]=art && !art.lost ? art.point(n) : openPoints[n];
          const side=n<3,sy=side ? [399,271,143][n] : [166,294,422][n-3];
          const sx=side?481:119, el=side?449:151;
          g.children[0].setAttribute('d',`M${sx} ${sy}H${el}L${x} ${y}`);
          g.children[1].setAttribute('cx',x);
          g.children[1].setAttribute('cy',y);
        });
      }
      if(!animation || reduced.matches){
        draw(-1,-1,1,0,0,settled);
        if(settled>=0 && reduced.matches)audioFx.sound(0,true);
        return;
      }
      const {keys,duration}=animation;
      const origin=performance.now();
      let n=0, lastTouch=-1, samples=0;
      const frame=now=>{
        if(!board.isConnected)return;
        const time=now-origin;
        if(++samples===10 && time>490 && size>410){
          if(art && !art.lost)art.resize(410);
        }
        // Give each contact at least one frame even if the GPU missed a beat.
        if(n+1<keys.length && time>=keys[n+1].start && lastTouch===n)n++;
        const key=keys[n],back=time>duration-550 && n===keys.length-1;
        const overdue=lastTouch<n && time>key.start+key.duration;
        const t=back ? (time-duration+550)/550 : overdue ? .76 : (time-key.start)/key.duration;
        const landed=t>=.70 && lastTouch!==n;
        if(landed)lastTouch=n;
        const progress=ease((t-.015)/.683);
        const press=back?0:ease((t-.50)/.20)*(1-ease((t-.81)/.19));
        const prev=n ? keys[n-1].index : -1;
        draw(back?key.index:prev,back?-1:key.index,progress,
          Math.sin(Math.PI*progress),press,back||t>=.70 ? key.index : -1);
        if(landed)audioFx.sound(n,n===keys.length-1);
        if(time<duration && !reduced.matches) requestAnimationFrame(frame);
      };
      frame(origin);
  }

  // Use the original calendar, palace order, results and navigation.
  const originalPath=window.renderLiurenPath;
  const originalTime=window.getLiurenVisualDurationMs;
  let run=null,stage=null;
  window.getLiurenVisualDurationMs = result=> reduced.matches
    ? originalTime(result) : rhythm(result).duration;
  window.renderLiurenPath = (result,reveal,options)=>{
    run=options?.animate ? rhythm(result) : null;
    return originalPath(result,reveal,options).replace('liuren-hand-board-base.webp','liuren-left-palm.webp');
  };
  function mount(){
    const board=document.querySelector('#liuren-path .liuren-hand-board:not(.lr-motion)');
    if(!board)return;
    const animation=board.classList.contains('is-casting') ? run : null;
    try {
      showBoard(board,animation);
    } catch {
      stage=null;
      board.querySelectorAll('.lr-art,.lr-lines,.lr-audio').forEach(el=>el.remove());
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
    const board=document.querySelector('#liuren-path .lr-motion.is-idle');
    if(board){
      stage.resize(Math.round(Math.min(724,board.clientWidth*Math.max(1.45,devicePixelRatio))));
      board.prepend(stage.canvas);
      stage.draw(-1,-1,1,0,0);
    }
  }).catch(()=>{stage=null;});
})();
