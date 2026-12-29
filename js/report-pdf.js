// Both clients pass a detached report, never the on-screen chart or a screenshot.
(() => {
  'use strict';
  const W = 595, H = 842, L = 38, R = W - L, width = R - L;
  const ink = '#1c302b', teal = '#155445', gold = '#96672d', grey = '#616c69', line = '#deded6';
  const sans = '"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const serif = '"Songti SC","STSong","SimSun",serif';
  const tick = () => new Promise(resolve => setTimeout(resolve, 22));
  let busy = false;

  function progress() {
    const box = document.createElement('dialog');
    box.className = 'yt-report-progress';
    box.setAttribute('aria-labelledby','yt-report-title');
    box.setAttribute('data-wentian-i18n-skip','true');
    const en = document.documentElement.lang.startsWith('en');
    box.innerHTML = `<h2 id="yt-report-title">${en ? 'Preparing your PDF' : '正在生成下载'}</h2>
      <div role="status"><span></span><b></b></div>
      <progress max="100" value="0" aria-labelledby="yt-report-title"></progress>
      <button type="button">${en ? 'Cancel' : '取消'}</button>`;
    document.body.appendChild(box);
    let cancelled = false;
    const button = box.querySelector('button');
    const cancel = () => { cancelled = true; button.disabled = true; };
    box.oncancel = event => { event.preventDefault(); cancel(); };
    button.onclick = cancel;
    if (box.showModal) box.showModal();
    else box.setAttribute('open','');
    return {
      async library(load) {
        // Cancellation should also work if the library is still loading.
        let watcher;
        const start=Date.now();
        try {
          return await Promise.race([load(),new Promise((_,reject)=>{
            watcher=setInterval(()=>{
              if (cancelled) reject(new DOMException('Cancelled','AbortError'));
              else if (Date.now()-start>20000) reject(new Error('PDF library timeout'));
            },100);
          })]);
        } finally { clearInterval(watcher); }
      },
      async set(percent, text, english) {
        box.querySelector('progress').value = percent;
        box.querySelector('b').textContent = percent + '%';
        box.querySelector('span').textContent = en ? english : text;
        if (percent===100) { button.disabled=true; await tick(); return; }
        await tick();
        if (cancelled) throw new DOMException('Cancelled','AbortError');
      },
      close() { box.close?.(); box.remove(); },
    };
  }

  function readReport(root, prefix) {
    const list = (node, selector) => [...node.querySelectorAll(selector)];
    const text = (node, selector) => node.querySelector(selector)?.textContent.trim() || '';
    const pick = suffix => list(root, '.' + prefix + '-pdf-' + suffix);
    const basics = pick('basic-card').map(n => [text(n,'b'),text(n,'span')]);
    const palaces = pick('palace').map(n => ({
      col:parseInt(n.style.gridColumn,10)-1, row:parseInt(n.style.gridRow,10)-1,
      name:[text(n,'header strong'),text(n,'em')].filter(Boolean).join(' · '),
      stem:text(n,'header span'), stars:text(n,'b'), minor:text(n,'p'), age:text(n,'footer span')
    }));
    if (palaces.length !== 12 || !basics.length) throw new Error('Incomplete chart');
    const center = list(root,'dl div').map(n=>[text(n,'dt'),text(n,'dd')]);
    const chapters = pick('chapter').map(n=>({
      volume:text(n,'header span'), title:text(n,'header h3'),
      parts:list(n,'.'+prefix+'-pdf-text-card').map(card=>({
        title:text(card,'strong'), content:text(card,'p')
      })).filter(p=>p.content)
    })).filter(c=>c.parts.length);
    return {name:basics[0][1], basics, palaces, center, chapters};
  }

  // Layout runs once in points. Only the page being encoded owns a bitmap.
  function layout(ctx, data, scores) {
    const pages = [[],[]];
    const links = [];
    let page = pages[0];
    const font = (size,bold=false,face=sans) => (bold?'bold ':'')+size+'px '+face;
    function label(value,x,y,size=14,color=ink,bold=false,max=width,align='left',face=sans) {
      page.push(()=>{
        ctx.font=font(size,bold,face);
        ctx.fillStyle=color;
        ctx.textAlign=align;
        ctx.fillText(value,x,y,max);
      });
    }
    function rect(x,y,w,h,color) {
      page.push(()=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);});
    }
    const rule = (x,y,w) => rect(x,y,w,.65,line);
    function wrap(value,size,max) {
      ctx.font=font(size);
      const lines=[];
      for (const paragraph of value.split(/\r?\n/)) {
        let row='';
        for (const word of paragraph.trim().match(/[a-zA-Z0-9]+(?:[./'-][a-zA-Z0-9]+)*|./gu)||[]) {
          const tokens=ctx.measureText(word).width>max ? Array.from(word) : [word];
          for (const token of tokens) {
            if (row && ctx.measureText(row+token).width>max && !/^[。，、；：！？）】”’.,;!?]/.test(token)) {
              const carry = /[（【“‘]$/.test(row) ? row.slice(-1) : '';
              lines.push(carry ? row.slice(0,-1) : row);
              row=carry;
            }
            if (row || token.trim()) row+=token;
          }
        }
        if (row) lines.push(row);
      }
      return lines;
    }
    const toc=[];
    // A complete profile and real page references share the opening page.
    rect(0,0,W,192,ink);
    page.push(()=>{
      ctx.save();ctx.beginPath();ctx.rect(0,0,W,192);ctx.clip();
      ctx.strokeStyle='#b59b62';ctx.lineWidth=.65;
      for(const r of [53,62,90,105,143,151,179]){
        ctx.beginPath();ctx.arc(533,75,r,0,Math.PI*2);ctx.stroke();
      }
      for(let i=0;i<72;i++){
        const a=i*Math.PI/36;
        ctx.beginPath();ctx.moveTo(533+Math.cos(a)*105,75+Math.sin(a)*105);
        const r=i%6 ? 101:91;
        ctx.lineTo(533+Math.cos(a)*r,75+Math.sin(a)*r);ctx.stroke();
      }
      ctx.fillStyle='#e3c992';ctx.beginPath();ctx.arc(533,75,7,0,Math.PI*2);ctx.fill();ctx.restore();
    });
    label('阅天AI    /    YUETIAN AI',L,43,13,'#dfc792',true);
    label(data.chapters.length ? '紫微命盘深度报告':'紫微命盘',L,110,36,'#fffaf1',true,323,'left',serif);
    label(data.name,L,155,20,'#fffaf1',false,306);
    label('命盘资料',L,236,20,ink,true,width,'left',serif);
    rule(L,251,width);
    data.basics.forEach(([key,val],i)=>{
      if (!data.chapters.length) {
        const y=279+i*36;
        label(key,L,y,13,grey);
        label(val,L+128,y,14,ink,false,width-130);
        rule(L,y+11,width);
        return;
      }
      const x=L+i%2*269,y=280+Math.floor(i/2)*37;
      label(key,x,y,12,grey,false,61);
      label(val,x+70,y,13,ink,false,179);
      rule(x,y+10,249);
    });
    if(data.chapters.length){
      label('目 录',L,573,19,ink,true,width,'left',serif);
      rule(L,588,width);
    }
    toc.push(['原局命盘',2]);
    page=pages[1];
    label('原局命盘',L,107,28,ink,true,width,'left',serif);
    label('十二宫位',R,105,14,teal,false,238,'right');
    const cell=width/4, rowH=152, y0=142;
    rect(L,y0,width,4*rowH,'#c6cdc6');
    for(const p of data.palaces) {
      const x=L+p.col*cell, y=y0+p.row*rowH;
      const highlight=/命宫|身宫/.test(p.name);
      rect(x+.6,y+.6,cell-1.2,rowH-1.2,highlight?'#f9f3e5':'#fff');
      label(p.name,x+10,y+23,14,highlight?gold:teal,true,76);
      label(p.stem,x+cell-10,y+23,11,grey,false,32,'right');
      const major=wrap(p.stars,13,cell-19);
      const minor=wrap(p.minor,11,cell-19);
      let baseline=y+47;
      const step=Math.min(16,79/Math.max(1,major.length+minor.length-1));
      major.forEach(v=>{label(v,x+10,baseline,Math.min(13,step),ink,true,cell-20);baseline+=step;});
      minor.forEach(v=>{label(v,x+10,baseline+2,Math.min(11,step),grey,false,cell-20);baseline+=step;});
      label(p.age,x+10,y+140,11,gold,false,cell-20);
    }
    rect(L+cell+.6,y0+rowH+.6,cell*2-1.2,rowH*2-1.2,'#edf3ef');
    label('紫微斗数',W/2,345,22,teal,true,200,'center',serif);
    data.center.forEach(([key,val],i)=>{
      const x=L+cell+17,y=384+i*39;
      label(key,x,y,11,grey,false,46);
      label(val,x+52,y,12,ink,false,cell*2-86);
    });
    let y=H;
    const nextPage=()=>{page=[];pages.push(page);y=84;};
    const room=height=>{if(y+height>783)nextPage();};
    for (const chapter of data.chapters) {
      room(152);
      toc.push([chapter.title,pages.length]);
      label(chapter.volume,L,y+3,14,gold,true,46);
      label(chapter.title,L+54,y+5,22,teal,true,width-54,'left',serif);
      rule(L,y+20,width);
      y+=52;
      if(chapter.volume==='卷五' && scores?.length>1) {
        room(180);
        const top=y;
        const series=scores.filter(p=>Number.isFinite(+p.score));
        if(series.length>1) {
          rect(L,top-10,width,146,'#f0f5f1');
          for(let i=0;i<4;i++)rule(L+15,top+10+30*i,width-30);
          page.push(()=>{
            ctx.beginPath();
            series.forEach((p,i)=>{
              const x=L+15+(width-30)*i/(series.length-1);
              const v=top+104-Math.min(100,Math.max(0,p.score));
              if(i)ctx.lineTo(x,v);else ctx.moveTo(x,v);
            });
            ctx.lineWidth=1.8;ctx.strokeStyle=teal;ctx.stroke();
          });
          for(let n=0;n<=5;n++){
            const i=Math.round((series.length-1)*n/5);
            label((series[i].age||i+1)+'岁',L+20+(width-40)*n/5,top+124,10,grey,false,40,'center');
          }
          y+=170;
        }
      }
      for(const part of chapter.parts){
        const heading=part.title && part.title!==chapter.title && part.title!=='解读';
        const rows=wrap(part.content,14.5,width-4);
        if (!rows.length) continue;
        room((heading?30:0)+Math.min(3,rows.length)*26);
        if(heading){
          rect(L,y-13,3,16,'#b99255');
          label(part.title,L+12,y,16,ink,true,width-12);
          y+=29;
        }
        for(let i=0;i<rows.length;i++){
          if(y>778 || (rows.length-i===2 && y+26>778))nextPage();
          label(rows[i],L,y,14.5,'#28322f');
          y+=26;
        }
        y+=13;
      }
      y+=21;
    }
    page=pages[0];
    toc.forEach(([title,num],i)=>{
      const x=L+i%2*269,y=data.chapters.length ? 619+Math.floor(i/2)*40 : 766;
      links.push({x,y:y-19,num});
      label(title,x,y,13,ink,false,205);
      label(String(num).padStart(2,'0'),x+244,y,13,gold,true,34,'right');
      rule(x,y+11,249);
    });
    pages.forEach((p,i)=>{
      page=p;
      if (i) {
        label('阅天AI   /   紫微斗数',L,36,11,teal,true);
        label(data.name,R,36,11,grey,false,234,'right');
        rule(L,49,width);
      }
      rule(L,796,width);
      label('YUETIAN AI',L,818,10,grey,true);
      label(String(i+1).padStart(2,'0')+'   /   '+pages.length,R,818,11,grey,false,80,'right');
    });
    return {pages,links};
  }

  async function download({prefix,build,filename,load,curve,prepare,sheetHeight=H}) {
    if (busy) return;
    busy=true;
    let ui,canvas;
    try {
      ui=progress();
      await ui.set(4,'整理命盘资料','Preparing chart');
      const data=prepare ? null : readReport(build(),prefix);
      const scores=curve?.();
      await ui.set(12,'编排目录与正文','Laying out pages');
      const factory=await ui.library(load);
      canvas=document.createElement('canvas');
      const tall=sheetHeight!==H;
      canvas.width=tall?1190:1428;canvas.height=tall?sheetHeight*2:2021;
      const ctx=canvas.getContext('2d',{alpha:false});
      if (!ctx) throw new Error('Canvas unavailable');
      ctx.scale(canvas.width/W,canvas.height/sheetHeight);
      const {pages,links}=prepare ? await prepare(ctx) : layout(ctx,data,scores);
      let pdf;
      for(let i=0;i<pages.length;i++){
        await ui.set(Math.round(18+76*i/pages.length),`生成第 ${i+1} / ${pages.length} 页`,`Page ${i+1} of ${pages.length}`);
        ctx.fillStyle='#fff';ctx.fillRect(0,0,W,sheetHeight);
        pages[i].forEach(draw=>draw());
        if(!pdf){
          // A canvas source bypasses html2pdf's visible DOM cloning overlay entirely.
          pdf=await factory().set({margin:0,jsPDF:{unit:'pt',format:tall?[W,sheetHeight]:'a4'},image:{type:'jpeg',quality:.94}})
            .from(canvas,'canvas').toPdf().get('pdf');
          for(let n=pdf.getNumberOfPages();n>1;n--) pdf.deletePage(n);
        } else {
          pdf.addPage();
          pdf.addImage(canvas.toDataURL('image/jpeg',.94),'JPEG',0,0,tall?W:595.28,tall?sheetHeight:841.89);
        }
      }
      for(const {x,y,num,w=249,h=30,from=1} of links) {
        pdf.setPage(from);
        pdf.link(x,y,w,h,{pageNumber:num});
      }
      pdf.setPage(1);
      pdf.setProperties({title:filename.replace(/\.pdf$/i,''),author:'Yuetian AI'});
      await ui.set(98,'准备下载','Preparing download');
      await pdf.save(filename,{returnPromise:true});
      await ui.set(100,'已开始下载','Download started');
    } finally {
      if (canvas) canvas.width=canvas.height=1;
      ui?.close();busy=false;
    }
  }
  window.YuetianReportPdf={download,get busy(){return busy;}};
})();
