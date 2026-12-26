// Mobile-only view over the existing links. Keep the original document for
// desktop, assistive fallback without JavaScript, and the publishing workflow.
(()=>{
  const mobile=matchMedia('(max-width:760px)');
  const intro=document.querySelector('.article-index-page .index-overview');
  if(!intro)return;
  let ui;
  function mount(){
    if(!mobile.matches || ui)return;
    const groups=[...intro.parentElement.querySelectorAll('details.article-group')];
    if(!groups.length)return;
    const rows=new Map(),topics=new Set();
    for(const group of groups){
      const heading=group.querySelector('h2')?.textContent.trim();
      for(const card of group.querySelectorAll('article.article-card')){
        const link=card.querySelector('a.card-link');
        if(!link)continue;
        const category=card.querySelector('.tag')?.textContent.trim();
        const title=card.querySelector('h3')?.textContent.trim()||link.textContent.trim();
        const tag=category==='学习路径'?'学习路径':/^\d+$/.test(heading)?'其他专题':heading;
        const key=link.href;
        if(!rows.has(key))rows.set(key,{title,href:key,tag,text:card.textContent.toLowerCase(),date:card.querySelector('time')?.dateTime||'',topics:new Set()});
        rows.get(key).topics.add(tag);
        topics.add(tag);
      }
    }
    if(!rows.size)return;
    const all=Array.from(rows.values());
    ui=document.createElement('section');
    ui.className='pocket-library';
    ui.innerHTML='<h2>查找文章</h2><div class="lib-tools"><input type="search" aria-label="搜索标题或摘要" placeholder="输入星曜、宫位或问题"><select aria-label="选择分类"><option value="">全部分类</option></select></div><div class="lib-info"><span role="status"></span><button type="button">清除筛选</button></div><div class="lib-results"></div><nav aria-label="文章翻页"><button type="button">上一页</button><form><input type="number" inputmode="numeric" min="1" enterkeyhint="go" aria-label="跳转页码" required><span></span><button type="submit" aria-label="前往指定页">跳转</button></form><button type="button">下一页</button></nav>';
    const input=ui.querySelector('input'), select=ui.querySelector('select');
    const reset=ui.querySelector('.lib-info button'), results=ui.querySelector('.lib-results');
    const [prev,next]=ui.querySelectorAll('nav > button');
    const jump=ui.querySelector('nav input');
    for(const topic of topics)select.add(new Option(topic,topic));
    const size=12;
    let page=1,hits=all;
    let lastRead=history.state?.library?.lastRead;
    function remember(){
      try{history.replaceState({...history.state,library:{q:input.value,topic:select.value,page,lastRead}},'')}catch{}
    }
    results.addEventListener('click',e=>{
      const link=e.target.closest('a');
      if(!link)return;
      results.querySelector('[data-last]')?.removeAttribute('data-last');
      link.dataset.last='';
      lastRead=link.href;
      remember();
    });
    function draw(){
      const pages=Math.max(1,Math.ceil(hits.length/size));
      page=Math.min(Math.max(1,page),pages);
      ui.querySelector('[role=status]').textContent=hits.length?'共 '+hits.length+' 条':'没有找到，试试更短的关键词';
      reset.hidden=!input.value&&!select.value;
      prev.disabled=page===1;next.disabled=page===pages;
      ui.querySelector('nav').hidden=pages===1;
      jump.value=page; jump.max=pages;
      ui.querySelector('nav span').textContent='/ '+pages;
      results.replaceChildren(...hits.slice((page-1)*size,page*size).map(row=>{
        const a=document.createElement('a'),small=document.createElement('small'),title=document.createElement('b');
        a.href=row.href;small.textContent=(select.value||row.tag)+(row.date?' · '+row.date.slice(0,10):'');
        if(row.href===lastRead)a.dataset.last="";
        title.textContent=row.title;a.append(small,title);return a;
      }));
      remember();
    }
    function filter(start=1){
      const words=input.value.toLowerCase().trim().split(/\s+/);
      hits=all.filter(row=>(!select.value||row.topics.has(select.value))&&words.every(w=>row.text.includes(w)));
      page=start;draw();
    }
    input.addEventListener('input',event=>{if(!event.isComposing)filter()});
    input.addEventListener('compositionend',()=>filter());
    input.addEventListener('keydown',event=>{
      if(event.key==='Enter'&&!event.isComposing){input.blur();filter();ui.scrollIntoView({block:'start'})}
    });
    select.addEventListener('change',()=>filter());
    reset.onclick=()=>{input.value='';select.value='';filter();input.focus()};
    function flip(delta){page+=delta;draw();ui.scrollIntoView({block:'start'})}
    jump.onfocus=()=>jump.select();
    jump.form.onsubmit=e=>{
      e.preventDefault();
      const target=jump.valueAsNumber;
      if(!Number.isInteger(target)||target<1||target>Number(jump.max))return;
      jump.blur();
      flip(target-page);
    };
    const top=document.createElement('button');
    top.type='button';
    top.className='lib-return';
    top.textContent='↑ 返回搜索';
    top.onclick=()=>{ui.scrollIntoView({block:'start'});input.focus({preventScroll:true})};
    ui.append(top);
    prev.onclick=()=>flip(-1);next.onclick=()=>flip(1);
    const saved=history.state?.library;
    if(saved){input.value=saved.q;select.value=topics.has(saved.topic)?saved.topic:'';}
    filter(saved?.page||1);
    intro.before(ui);
    intro.parentElement.classList.add('lib-ready');
    if(performance.getEntriesByType('navigation')[0]?.type==='back_forward'){
      requestAnimationFrame(()=>results.querySelector('[data-last]')?.scrollIntoView({block:'center'}));
    }
  }
  mount();
  mobile.addEventListener('change',mount);
})();