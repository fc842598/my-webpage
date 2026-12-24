// Isolated preview. Joint coordinates in mm, palm facing +Z. Source mesh:
// @webxr-input-profiles/assets 1.0.20, dist/profiles/generic-hand/right.glb.
// MIT copyright 2019 Amazon, see ../vendor/liuren-hand/LICENSE.
(() => {
  'use strict';
  const clip=x=>Math.max(0,Math.min(1,x));
  const ease=x=>(x=clip(x),x*x*(3-2*x));
  const mix=(a,b,t)=>a+(b-a)*t;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const owners=[0,0,1,2,2,1];

  function rhythm(result) {
    const steps = getLiurenVisualSequence(result);
    const interval = Math.min(410,Math.max(174,7100 / steps.length));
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
        const d=Math.min(dest.distanceToSquared(live[3]),dest.distanceToSquared(live[4]));
        occ[i]=bone[idx]>=1&&bone[idx]<=4 ? 1 : 1-.41*Math.exp(-d/445);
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

    // Absolute directions, not target coordinates. The length of every
    // phalanx is preserved even at maximum opposition.
    const poses=[
      [[-14,21,21],[7,30,-6],[11,6,-8]],
      [[-10,27,17],[7,32,5],[6,12,-7]],
      [[-1,26,19],[14,30,4],[12,9,-8]],
      [[9,25,17],[23,26,4],[13,8,-9]],
      [[11,23,19],[28,17,2],[13,2,-10]],
      [[-6,22,23],[18,25,-4],[11,4,-10]]
    ];
    const rest=joints.slice(1,4).map((p,i)=>v().subVectors(joints[i+2],p).normalize());
    const unit=(i,n)=>i<0 ? rest[n] : v(...poses[i][n]).normalize();
    const X=v(1,0,0), Z=v(0,0,1);
    function move(i,j,t,lift,press){
      const turn=mix(i<0?0:1,j<0?0:1,t);
      for(let k=1;k<=3;k++){
        const axis=unit(i,k-1).clone().lerp(unit(j,k-1),t);
        axis.z+=lift*(k===1 ? .16 : .075)-press*(k===1 ? .034 : .035);
        axis.normalize();
        // Carry the parent's orientation through the joint to avoid flips.
        const parent=rotate[k-1];
        const previous=rest[k-1].clone().applyQuaternion(parent);
        const swing=Q().setFromUnitVectors(previous,axis);
        const roll=Q().setFromAxisAngle(axis,[0,.46,.26,.06][k]*turn);
        rotate[k].copy(roll.multiply(swing).multiply(parent));
        live[k+1].copy(live[k]).addScaledVector(axis,joints[k].distanceTo(joints[k+1]));
      }
      rotate[4].copy(rotate[3]);
      for(let finger=0;finger<4;finger++){
        const affinity=id=>id<0 ? 0 : 1/(1+Math.abs(finger-owners[id])*(finger===3?1.3:2.8));
        const force=mix(affinity(i),affinity(j),t);
        const flex=.045+finger*.032+turn*.072+force*.145+lift*.071+press*(.035+force*.17);
        const yaw=[.125,.053,.081,.023][finger]+turn*[-.032,0,.037,.11][finger];
        for(let k=0;k<3;k++){
          const n=6+5*finger+k;
          rotate[n].setFromAxisAngle(Z,yaw).multiply(Q().setFromAxisAngle(X,flex*[.76,1.54,1.97][k]));
          live[n+1].subVectors(joints[n+1],joints[n]).applyQuaternion(rotate[n]).add(live[n]);
        }
        rotate[9+5*finger].copy(rotate[8+5*finger]);
      }
      updateSurface();
      return live;
    }
    return {mesh,move};
  }
  function stage(T,data){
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
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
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
          vec3 l=normalize(vec3(-.6,.72,.58));
          float light=clamp(dot(l,n)*.64+.47,0.,1.);
          float rim=pow(1.-max(n.z,0.),2.);
          vec3 color=mix(vec3(.37,.192,.103),vec3(.99,.878,.72),light);
          color+=.15*vec3(1.,.94,.8)*pow(max(0.,dot(normalize(l+vec3(0.,0.,1.)),n)),21.);
          color+=rim*vec3(.50,.37,.22);
          // Fine palm folds follow their rest coordinates rather than sliding.
          vec2 p=skinPoint.xy;
          float fingers=min(abs(p.y-43.+.009*(p.x-3.)*(p.x-3.)),
                            abs(p.y-72.+.014*(p.x-3.)*(p.x-3.)));
          float palm=crease(p.y+11.+p.x*.27+.009*p.x*p.x)
                      +crease(p.y+24.+.30*p.x-.007*p.x*p.x)
                      +crease(length((p+vec2(35.,46.))*vec2(1.25,.91))-37.);
          color*=1.-(.085*crease(fingers)+.057*palm)*smoothstep(-5.,8.,skinPoint.z);
          vec3 axis=normalize(tip-knuckle);
          vec3 across=normalize(cross(axis,vec3(.0,.0,1.)));
          vec3 top=cross(across,axis);
          vec3 delta=obj-knuckle;
          vec2 uv=vec2(dot(delta,axis),dot(delta,across));
          float front=smoothstep(.5,4.,dot(delta,top));
          float contact=roll*front*(1.-smoothstep(10.,16.,abs(uv.y)));
          vec2 r=abs(uv-vec2(9.,0.))-vec2(2.2,1.2);
          float nail=length(max(r,0.))+min(max(r.x,r.y),0.)-4.35;
          color*=1.-contact*.13*crease(uv.x+1.9+.026*uv.y*uv.y);
          color*=1.-contact*.20*exp(-nail*nail*2.3);
          vec3 shell=mix(vec3(.9,.66,.48),vec3(1.,.94,.82),.38+.33*light);
          shell+=.11*exp(-pow(abs(uv.y+2.4),2.)*.6)+.11*smoothstep(13.,15.,uv.x);
          color=mix(color,shell,(1.-smoothstep(-.9,.2,nail))*contact);
          color=mix(color,vec3(.42,.20,.06),smoothstep(71.,109.,-P.y));
          gl_FragColor=vec4(color*shade,1.-smoothstep(82.,111.,-P.y));
        }`,
      transparent:true
    });
    const hand=new T.Mesh(model.mesh,material);
    hand.frustumCulled=false;
    hand.position.set(3,-4,0);
    scene.add(hand);
    const canvas=renderer.domElement;
    canvas.className='lr-art';canvas.setAttribute('aria-hidden','true');
    const degrees=[-.06,-.05,-.025,-.06,-.08,-.055];
    canvas.addEventListener('webglcontextlost',()=>{
      show=null;
      const parent=canvas.parentElement;
      parent?.classList.remove('lr-motion');
      parent?.querySelector('svg')?.remove();
      canvas.remove();
    });
    return (board,animation)=>{
      board.classList.add('lr-motion');
      const size=Math.round(Math.min(724,board.clientWidth*Math.max(1.45,devicePixelRatio)));
      if(canvas.width!==size)renderer.setSize(size,size,false);
      board.prepend(canvas);
      const buttons=Array.from(board.querySelectorAll('.liuren-palace-button'));
      const lines=document.createElementNS('http://www.w3.org/2000/svg','svg');
      lines.setAttribute('viewBox','0 0 600 600');
      lines.setAttribute('aria-hidden','true');
      lines.innerHTML=buttons.map(()=>'<g><path/><circle r="5"/></g>').join('');
      board.append(lines);
      const settled=buttons.findIndex(b=>b.classList.contains('is-final'));
      function draw(i,j,t,lift,press,contact){
        const pose=model.move(i,j,t,lift,press);
        const angle=k=>k<0 ? .32 : degrees[k];
        hand.rotation.y=mix(angle(i),angle(j),t);
        hand.rotation.z=mix(i<0 ? .02 : 0,j<0 ? .02 : 0,t);
        material.uniforms.knuckle.value.copy(pose[3]);
        material.uniforms.tip.value.copy(pose[4]);
        material.uniforms.roll.value=mix(i<0?0:1,j<0?0:1,t);
        renderer.render(scene,camera);
        buttons.forEach((btn,n)=>{
          const active=contact===n;
          btn.classList.toggle('lr-touch',active);
          btn.style.setProperty('--pressure',active ? press.toFixed(2) : 0);
          const g=lines.children[n];
          g.classList.toggle('lit',active);
          const joint=6+owners[n]*5;
          const mark=pose[joint].clone().lerp(pose[joint+1],[.02,.49,.42,.43,.03,.0][n]);
          if(active && j>=0)mark.lerp(pose[4],.48);
          mark.applyMatrix4(hand.matrixWorld);
          const x=300+mark.x*600/238,y=(115-mark.y)*600/238;
          const side=n<3,sy=side ? [399,271,143][n] : [166,294,422][n-3];
          const sx=side?119:481, el=side?151:449;
          g.children[0].setAttribute('d',`M${sx} ${sy}H${el}L${x} ${y}`);
          g.children[1].setAttribute('cx',x);
          g.children[1].setAttribute('cy',y);
        });
      }
      if(!animation || reduced.matches){
        draw(-1,-1,1,0,0,settled);
        return;
      }
      const {keys,duration}=animation;
      const origin=performance.now();
      let n=0, lastTouch=-1, samples=0;
      const frame=now=>{
        if(!board.isConnected || canvas.parentNode!==board || !show)return;
        const time=now-origin;
        if(++samples===10 && time>490 && size>410){
          renderer.setSize(410,410,false);
        }
        // Give each contact at least one frame even if the GPU missed a beat.
        if(n+1<keys.length && time>=keys[n+1].start && lastTouch===n)n++;
        const key=keys[n],back=time>duration-550 && n===keys.length-1;
        const overdue=lastTouch<n && time>key.start+key.duration;
        const t=back ? (time-duration+550)/550 : overdue ? .76 : (time-key.start)/key.duration;
        if(t>=.57)lastTouch=n;
        const progress=ease((t-.03)/.69);
        const press=back?0:ease((t-.57)/.16)*(1-ease((t-.74)/.25));
        const prev=n ? keys[n-1].index : -1;
        draw(back?key.index:prev,back?-1:key.index,progress,
          Math.sin(Math.PI*progress),press,back||t>=.57 ? key.index : -1);
        if(time<duration && !reduced.matches) requestAnimationFrame(frame);
      };
      frame(origin);
    };
  }

  // Use the original calendar, palace order, results and navigation.
  const originalPath=window.renderLiurenPath;
  const originalTime=window.getLiurenVisualDurationMs;
  let run=null,show=null;
  window.getLiurenVisualDurationMs = result=> !show || reduced.matches
    ? originalTime(result) : rhythm(result).duration;
  window.renderLiurenPath = (result,reveal,options)=>{
    run=show && options?.animate ? rhythm(result) : null;
    return originalPath(result,reveal,options);
  };
  function mount(){
    const board=document.querySelector('#liuren-path .liuren-hand-board:not(.lr-motion)');
    if(!show || !board || (board.classList.contains('is-casting') && !run)) return;
    try {
      show(board,board.classList.contains('is-casting') ? run : null);
    } catch {
      show=null;
      board.classList.remove('lr-motion');
      board.querySelectorAll('.lr-art,svg').forEach(el=>el.remove());
    }
  }
  const observer=new MutationObserver(mount);
  observer.observe(document.getElementById('view'),{subtree:true,childList:true});
  Promise.all([
    import('../vendor/three-r180/three.module.min.js'),
    fetch('../vendor/liuren-hand/right.glb').then(r=>r.arrayBuffer())
  ]).then(([T,data])=>{
    show=stage(T,data);mount();
  }).catch(()=>{show=null;}); // Original illustration remains usable without WebGL.
})();
