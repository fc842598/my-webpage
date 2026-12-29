// Run from the repo root with Playwright installed. No real accounts, profiles or AI calls.
// TEST_CHANNEL=chrome selects installed Chrome. TEST_LIVE=1 reads published static assets.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const host = 'https://yuetianai.com';
const app = host + '/pages/wentian-app.html#screen-';
const errors = [];
const root = process.cwd();
async function open(browser, zoom) {
  // 1024x576 physical viewport at the equivalent CSS dimensions of each zoom.
  const mobile = zoom === 0;
  const p = await browser.newPage({
    viewport: mobile ? {width:390,height:844} : {width:Math.round(1024/zoom),height:Math.round(576/zoom)},
    deviceScaleFactor: zoom || 2, isMobile:mobile, hasTouch:mobile,
    timezoneId:'Asia/Shanghai', locale:'zh-CN', serviceWorkers:'block'
  });
  p.setDefaultTimeout(9000);
  p.on('pageerror', e=>errors.push(e.message));
  p.calls = [];
  p.attempts = 0;
  await p.context().route('**/*', async route=>{
    const req = route.request(), url = new URL(req.url());
    const file = url.pathname;
    if (file.endsWith('site-analytics.js') || url.hostname.includes('google') || url.hostname.includes('gstatic')) {
      return route.fulfill({body:''});
    }
    if (file.endsWith('/api/ai/liuyao-question') && req.method()==='POST') {
      const body = req.postDataJSON();
      if (body.question) p.calls.push(body.question);
      return route.fulfill({json:{allowed:true,normalizedQuestion:body.question,quota:{limit:3,remaining:3,used:0}}});
    }
    if (file.endsWith('/api/ai/run') && req.method()==='POST' && p.mockReading) {
      p.reportRequest = req.postDataJSON();
      const headings = zoom ? ['关系定格','相处重点','下一步建议'] : ['女方夫妻宫','男方夫妻宫','双盘合参解读'];
      return route.fulfill({headers:{'access-control-allow-origin':host},json:{card:{
        title:'测试合参',sections:headings.map(title=>({title,content:'原文'+title+'。'+'长段落测试。'.repeat(34)+'末句保留。'})),
        risk:'测试提示'
      }}});
    }
    if (file.startsWith('/api/') || !['yuetianai.com','www.yuetianai.com'].includes(url.hostname)) {
      return route.fulfill({json:{},headers:{'access-control-allow-origin':host}});
    }
    if (file.endsWith('/pages/yangzhai-mobile.html') && req.method()==='HEAD') {
      return route.fulfill({status:++p.attempts===1?404:200,body:''});
    }
    if (!['GET','HEAD'].includes(req.method())) return route.abort();
    if (process.env.TEST_LIVE) return route.continue();
    const source = path.resolve(root,'.'+decodeURIComponent(file));
    if (source.startsWith(root+path.sep) && fs.statSync(source,{throwIfNoEntry:false})?.isFile()) {
      return route.fulfill({path:source});
    }
    return route.fulfill({status:404,body:''});
  });
  return p;
}
const go = (p,url)=>p.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
const action = (p,name)=>p.locator('[data-action="'+name+'"]:visible').first().click();
async function birth(p, appForm, female, fromPair=false) {
  const id = name => appForm?'#wentian-chart-'+name.toLowerCase():'#mbp'+name;
  if (appForm) {
    const gender = female?'female':'male';
    if (fromPair) {
      await p.locator('.hp-slot[data-gender='+gender+']').click();
      await p.waitForURL(app+26);
      await p.locator('[data-wentian-chart-gender='+gender+'].active').waitFor();
      assert.equal(await p.inputValue(id('Name')),'');
    } else {
      await go(p,app+26);
      await p.locator('[data-wentian-chart-gender='+gender+']').click();
    }
    const solar = p.locator('#wentian-chart-true-solar');
    if (await solar.isChecked()) await solar.evaluate(node=>node.click());
  }
  await p.fill(id('Name'),female?'测试乙':'测试甲');
  await p.fill(id('Year'),female?'1990':'1992');
  for (const [name,value] of Object.entries({Month:'1',Day:'1',Hour:'9',Minute:'0'})) {
    await p.selectOption(id(name),value);
  }
  if (appForm) {
    await action(p,'wentian-chart-submit');
    await p.waitForURL(app+(fromPair?11:27));
  } else await p.click('#mbpBirthForm [type=submit]');
}
async function profile(p) {
  await birth(p,true,false);
  await birth(p,true,true);
  await go(p,app+25);
  const row = who=>p.locator('.wentian-profile-card').filter({hasText:'测试'+who});
  const label = p.locator('.wentian-profile-confirm-name:visible').last();
  await row('甲').waitFor();
  const snapshot = ()=>p.evaluate(()=>getWentianArchiveList().map(a=>[a.id,a.form.datetime,a.form.gender,a.isDefault]));
  const before = await snapshot();
  assert.equal(before.length,2);
  for (const [person,selector] of [['甲','.wentian-profile-pick'],['乙','.wentian-archive-check'],['甲','.wentian-archive-main'],['乙','.wentian-profile-pick']]) {
    await row(person).locator(selector).click();
    await label.filter({hasText:'测试'+person}).waitFor();
    assert.equal(await row(person).getAttribute('aria-pressed'),'true');
    assert.deepEqual(await snapshot(),before,'previewing a profile must not change the default or saved data');
  }
  await action(p,'wentian-profile-confirm');
  await p.waitForURL(app+27);
  assert.match(await p.locator('body').innerText(),/测试乙/);
  await go(p,app+4);
  await checkChat(p);
}
async function checkChat(p) {
  const log = p.locator('#wentian-chat-messages');
  await log.waitFor();
  if (p.viewportSize().width>=881) await p.locator('.is-desktop-chat').waitFor();
  // Opening a conversation can replace the initial form when the session arrives.
  await p.locator('#wentian-chat-input').waitFor({state:'visible'});
  const [rect,input] = await p.evaluate(()=>['wentian-chat-messages','wentian-chat-input'].map(id=>{
    const {width,height,y} = document.getElementById(id).getBoundingClientRect();
    return {width,height,y};
  }));
  assert.ok(rect.width>=Math.min(p.viewportSize().width*.8,600),JSON.stringify(rect));
  assert.ok(input.width>0 && input.height>0,JSON.stringify(input));
  assert.ok(input.y+input.height<=p.viewportSize().height+1 && input.y>=rect.y+rect.height-1,JSON.stringify(input));
}
async function newPair(p) {
  await go(p,app+11);
  await p.locator('.hp-empty').waitFor();
  await birth(p,true,true,true);
  await p.locator('.hp-slot[data-gender=female].filled').waitFor();
  await birth(p,true,false,true);
  await p.locator('.wentian-hepan-primary:enabled').waitFor();
  await p.reload();
  await p.locator('.hp-slot[data-gender=male].filled').waitFor();
  assert.equal(await p.locator('.hp-slot.filled').count(),2);
  assert.equal(await p.locator('.wentian-hepan-option').count(),2);
  await p.locator('.hp-top [data-route=screen-1]').click();
  await p.waitForURL(app+1);
}
async function inspectCharts(p) {
  const charts = p.locator('.hp-charts');
  await charts.locator(':scope > summary').click();
  await p.locator('.hp-charts[open]').waitFor();
  const cards = charts.locator('.wentian-hepan-chart-card');
  assert.equal(await cards.count(),2);
  for (const card of await cards.all()) {
    assert.equal(await card.locator('.fc-cell').count(),12);
    assert.ok(await card.evaluate(node=>{
      const bottom = node.getBoundingClientRect().bottom;
      return [...node.querySelectorAll('.fc-cell')].every(cell=>cell.getBoundingClientRect().bottom<=bottom+1);
    }), 'last palace row should be fully visible');
    assert.match(await card.locator('header').innerText(),/09:00/);
  }
  const first = cards.first();
  const other = await cards.last().locator('summary').innerText();
  await first.locator('summary').click();
  const year = first.locator('[data-action=wentian-hepan-xiaolian-pick]').nth(22);
  const key = await year.getAttribute('data-xiaolian-age-key');
  await year.click();
  await p.locator('.hp-charts[open]').waitFor();
  assert.equal(await p.evaluate(()=>wentianHepanXiaoLianAge.left),key);
  assert.equal(await cards.last().locator('summary').innerText(),other);
  await charts.locator(':scope > summary').click();
}
async function pair(p) {
  await go(p,app+11);
  const pick = who=>p.locator('.wentian-hepan-select').filter({hasText:'测试'+who}).click();
  await p.locator('.hp-library').waitFor();
  const snapshot = ()=>p.evaluate(()=>getWentianArchiveList().map(a=>[a.id,a.form,a.isDefault]));
  const original = await snapshot();
  await p.locator('.hp-menu summary').first().click();
  await action(p,'wentian-hepan-edit-time');
  await p.locator('button[data-action=wentian-hepan-edit-cancel]').click();
  await p.locator('.hp-menu summary').first().click();
  await action(p,'wentian-archive-delete');
  await action(p,'wentian-archive-delete-cancel');
  assert.deepEqual(await snapshot(),original);
  let baseline;
  for(const order of ['甲乙','甲甲','乙乙']) {
    for(const who of order) await pick(who);
    for (const [gender,who] of [['male','甲'],['female','乙']]) {
      assert.match(await p.locator('.hp-slot[data-gender='+gender+']').innerText(),new RegExp('测试'+who));
    }
    await p.locator('.wentian-hepan-primary:visible').last().click();
    await p.waitForURL(app+49);
    await p.locator('.wentian-hepan-result-hero').filter({hasText:/夫妻宫落子女宫[\s\S]*70分/}).waitFor();
    assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth &&
      document.querySelector('.hp-page').offsetWidth >= Math.min(innerWidth*.85,600)));
    assert.equal(await p.locator('.hp-metric').count(),4);
    assert.equal(await p.locator('.hp-age').innerText(),'女方比男方大2岁');
    assert.match(await p.locator('.hp-summary').innerText(),/男方.*照顾.*女方.*商量/);
    assert.match(await p.locator('.hp-example').innerText(),/周末/);
    if (order==='甲乙') {
      await p.locator('.hp-ai.is-error').waitFor();
      p.mockReading = true;
      await action(p,'wentian-hepan-ai-retry');
      await p.locator('.hp-ai.is-ready').waitFor();
      const {leftChart,rightChart,hepanContext} = p.reportRequest.chartData;
      assert.deepEqual(leftChart.spousePalace.majorStars,[]);
      assert.deepEqual(leftChart.spousePalace.minorStars,['文昌','天马']);
      assert.deepEqual(leftChart.spousePalace.mutagens,['文昌化忌']);
      assert.deepEqual(rightChart.spousePalace.majorStars,['贪狼']);
      assert.deepEqual(rightChart.spousePalace.mutagens,['贪狼化权']);
      assert.equal(leftChart.name,'测试甲');
      assert.equal(hepanContext.ageGap.text,'女方比男方大2岁');
      assert.doesNotMatch(JSON.stringify(p.reportRequest),/安排周末|我都替你安排好了/);
      assert.deepEqual(await p.evaluate(()=>{
        const d=(y,m,d)=>new Date(y,m-1,d,12);
        const a=d(1992,1,1);
        return [d(2004,7,19),d(1980,5,12),a,d(2001,12,31),d(2002,1,1)]
          .map(b=>{const gap=hepanAgeGap(a,b);return [gap.text,gap.large]});
      }),[['男方比女方大12岁6个月18天',true],['女方比男方大11岁7个月20天',true],['两人同年同月同日出生',false],
        ['男方比女方大9岁11个月30天',false],['男方比女方大10岁',true]]);
      const variants = await p.evaluate(()=>{
        const landings=[{sourceGender:'male',targetPalace:'仆役宫'},{sourceGender:'female',targetPalace:'田宅宫'}];
        const pair={primaryLanding:landings[0],landings};
        const older=getHepanReading(pair,{large:true});
        return [getHepanReading(pair,{large:false}).summary,older.summary,
          getHepanReading({primaryLanding:landings[1],landings:[...landings].reverse()},{large:true}).summary];
      });
      assert.match(variants[0],/约饭/);
      assert.match(variants[1],/换城市.*男方.*女方/);
      assert.equal(variants[1],variants[2]);
      const contract = hepanContext.aiOutputContract;
      assert.deepEqual(contract.sections.map(s=>s.title),['关系定格','相处重点','下一步建议']);
      assert.equal(await p.locator('.hp-sections article').count(),3);
      const texts = await p.locator('.hp-sections article p').allTextContents();
      assert.ok(texts.every(t=>t.startsWith('原文') && t.endsWith('末句保留。')));
      assert.equal(await p.locator('.hp-reading .hp-panel').evaluate(n=>n.scrollHeight<=n.clientHeight+1),true);
      assert.doesNotMatch(await p.locator('.hp-report').innerText(),/文档|固定合名|未见可直接/);
      assert.deepEqual(await p.evaluate(()=>{
        const card = normalizeWentianHepanAiCard({card:{summary:'只有正文的报告'}});
        const empty = normalizeWentianHepanAiCard({card:{title:'只有标题'}});
        const custom = normalizeWentianHepanAiCard({card:{sections:[{title:'其他标题',content:'原文保留'}]}});
        return [card.sections[0].content,empty,custom.sections[0].content];
      }),['只有正文的报告',null,'原文保留']);
      const readings = await p.evaluate(()=>{
        const make = (male,female)=>{
          const landings = [{targetPalace:male,sourceGender:'male'},{targetPalace:female,sourceGender:'female'}];
          return getHepanReading({primaryLanding:landings[0],landings});
        };
        const examples = ['命','兄弟','夫妻','子女','财帛','疾厄','迁移','仆役','官禄','田宅','福德','父母']
          .map(name=>make(name+'宫',name+'宫').advice);
        return [new Set(examples).size,make('兄弟宫','子女宫').summary,make('仆役宫','田宅宫').advice,
          hepanScoreNote([['A',70],['B',70],['C',70],['D',70]])];
      });
      assert.equal(readings[0],12);
      assert.match(readings[1],/女方.*照顾.*男方.*商量/);
      assert.match(readings[2],/邀约/);
      assert.match(readings[3],/相同/);
      await inspectCharts(p);
      assert.deepEqual(await snapshot(),original);
    }
    const summary = await p.evaluate(()=>{
      const result = getWentianHepanResult(), ctx = makeWentianHepanXuContext(result);
      return [result.total,result.relationDisplayTitle,result.dimensions,result.relationLandings,
        getWentianHepanAiKey(result),ctx.left.gender,ctx.right.gender,ctx.score,ctx.question];
    });
    // A reproducibility fixture, not a claim about accuracy.
    assert.deepEqual(summary.slice(0,2),[70,'夫妻宫落子女宫']);
    baseline ??= summary;
    assert.deepEqual(summary,baseline);
    const detail = p.locator('.wentian-hepan-a-detail');
    const panel = p.locator('#hepan-local-details');
    await detail.click();
    await panel.waitFor();
    assert.match(await panel.innerText(),/男方夫妻宫 → 女方子女宫/);
    assert.match(await panel.innerText(),/女方夫妻宫 → 男方兄弟宫/);
    assert.match(await panel.innerText(),/沟通节奏（82分）.*分担责任（64分）/);
    assert.match(await panel.innerText(),/夫妻宫在巳/);
    assert.match(await panel.innerText(),/夫妻宫在午/);
    assert.equal(await detail.getAttribute('aria-expanded'),'true');
    await detail.click();
    await panel.waitFor({state:'hidden'});
    await p.locator('[data-action=wentian-hepan-ask-xu]').last().click();
    await p.waitForURL(app+4);
    await checkChat(p);
    const continuation = await p.evaluate(()=>{
      const ctx = getWentianXuChatContext();
      return [ctx.suggestedQuestion,ctx.left.datetime,ctx.right.datetime,buildWentianXuOutboundMessage('请举例',ctx),
        getWentianXuChatPayload().chartData.hepanContext.pageReading,ctx.ageGap.text];
    });
    assert.match(continuation[0],/替人做主/);
    assert.deepEqual(continuation.slice(1,3),['1992-01-01 09:00','1990-01-01 09:00']);
    assert.equal(continuation[3],'请举例');
    assert.equal(continuation[4].risk,'测试提示');
    assert.match(continuation[4].sections[2].content,/末句保留。$/);
    assert.equal(continuation[5],'女方比男方大2岁');
    if (order==='甲乙' && await p.locator('.is-desktop-chat').count()) {
      await p.locator('.wentian-chat-context-card strong').click();
    } else if (order==='甲乙') {
      await p.locator('.xu-reference').click();
      await p.locator('.xu-details[open]').waitFor();
      await action(p,'wentian-chat-context-close');
      await action(p,'back');
    } else if (order==='乙乙') {
      await p.goBack();
    } else await action(p,'back');
    await p.waitForURL(app+49);
    await action(p,'wentian-return-previous');
    await p.waitForURL(app+11);
    assert.equal(await p.locator('.wentian-hepan-select[aria-pressed=true]').count(),2);
  }
}
async function tabs(p) {
  await go(p,host+'/pages/mingbook-onepage.html');
  await birth(p,false,false);
  await p.click('#mbpXuChartEntry');
  const activeNames = new Set();
  for (const tab of ['后天','流年','先天']) {
    const button = p.locator('[data-yijing-tab="'+tab+'卦"]');
    await button.click();
    assert.equal(await button.getAttribute('aria-selected'),'true');
    assert.equal(await p.locator('#mbpYijingTabs .is-active').count(),1);
    activeNames.add(await p.locator('#mbpYijingName').innerText());
    assert.equal(await p.locator('#mbpYijingYears').isVisible(),tab==='流年');
  }
  assert.ok(activeNames.size>1);
}
async function casting(p) {
  const url=host+'/pages/liuyao.html';
  for (const text of ['这次面试能过吗？','这周面试能顺利通过吗？']) {
    await go(p,url);
    const submit=p.locator('#mbpLiuyaoSubmitQuestion');
    const input=p.locator('#mbpLiuyaoQuestion');
    if (!p.calls.length) {
      await submit.click();
      const msg=p.locator('#mbpLiuyaoGateStatus');
      assert.match(await msg.innerText(),/请先输入/);
      assert.equal(await msg.evaluate(el=>getComputedStyle(el).clipPath),'none');
      await input.fill('事业怎么样？');
      await submit.click();
      await p.locator('#mbpLiuyaoGateStatus[data-tone=error]').waitFor();
      assert.equal(p.calls.length,0);
    }
    await input.fill(text);
    await submit.click();
    await p.locator('#mbpLiuyaoToss:visible').waitFor();
    assert.equal(p.calls.at(-1),text);
  }
  assert.equal(p.calls.length,2);
}
async function routeRetry(p) {
  await go(p,app+1);
  await p.locator('[data-node-id="source-1-feature-hit-3"]').click();
  await p.waitForURL('**/pages/yangzhai-mobile.html?retry=*',{waitUntil:'domcontentloaded'});
  assert.equal(p.attempts,2);
  assert.equal(await p.locator('html').getAttribute('data-yangzhai'),'mobile');
}
(async()=>{
  const browser = await chromium.launch({channel:process.env.TEST_CHANNEL || undefined,args:['--no-proxy-server']});
  try {
    const empty = await open(browser,0);
    try { await newPair(empty); } finally { await empty.context().close(); }
    for (const zoom of [1,.75,1.5,0]) {
      const p = await open(browser,zoom);
      try {
        await profile(p);
        await pair(p);
        if (zoom && zoom<=1) {await tabs(p); await casting(p);}
        if (!zoom) await routeRetry(p);
        assert.deepEqual(errors,[]);
        console.log('PASS',zoom || 'mobile', p.viewportSize());
      } catch(e) {console.error('FAIL',zoom,p.url(),errors);throw e;}
      finally {await p.context().close();}
    }
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
