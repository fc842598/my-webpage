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
async function birth(p, appForm, female) {
  const id = name => appForm?'#wentian-chart-'+name.toLowerCase():'#mbp'+name;
  if (appForm) {
    await go(p,app+26);
    await p.locator('[data-wentian-chart-gender="'+(female?'female':'male')+'"]').click();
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
    await p.waitForURL(app+27);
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
  const rect = await log.boundingBox();
  assert.ok(rect.width>=Math.min(p.viewportSize().width*.8,600),JSON.stringify(rect));
  const input = await p.locator('#wentian-chat-input').boundingBox();
  assert.ok(input.y+input.height<=p.viewportSize().height+1 && input.y>=rect.y+rect.height-1,JSON.stringify(input));
}
async function pair(p) {
  await go(p,app+11);
  const pick = who=>p.locator('.wentian-hepan-select').filter({hasText:'测试'+who}).click();
  let baseline;
  for(const order of ['甲乙','甲甲','乙乙']) {
    for(const who of order) await pick(who);
    await p.locator('.wentian-hepan-primary:visible').last().click();
    await p.waitForURL(app+49);
    await p.locator('.wentian-hepan-result-hero').filter({hasText:/夫妻宫落子女宫[\s\S]*70分/}).waitFor();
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
    assert.equal(await detail.getAttribute('aria-expanded'),'true');
    await detail.click();
    await panel.waitFor({state:'hidden'});
    await p.locator('[data-action=wentian-hepan-ask-xu]').last().click();
    await p.waitForURL(app+4);
    await checkChat(p);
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
