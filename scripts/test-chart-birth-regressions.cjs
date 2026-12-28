// Run from the site root with Playwright installed. Only local static files are served.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');
const www = 'https://www.yuetianai.com';
const bare = 'https://yuetianai.com';
const app = '/pages/wentian-app.html';
const root = process.cwd();

async function open(browser, mobile, url) {
  const page = await browser.newPage({
    viewport: mobile ? {width: 390, height: 844} : {width: 1440, height: 900},
    isMobile: mobile, hasTouch: mobile, timezoneId: 'Asia/Shanghai',
  });
  page.setDefaultTimeout(10000);
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    const file = path.resolve(root, '.' + decodeURIComponent(u.pathname));
    if ([www, bare].includes(u.origin) && route.request().method() === 'GET'
        && file.startsWith(root + path.sep) && fs.statSync(file, {throwIfNoEntry: false})?.isFile()) {
      return route.fulfill({path: file});
    }
    return route.fulfill({json: {}, headers: {'access-control-allow-origin': www}});
  });
  await page.goto(www + url);
  return page;
}

async function mobileTest(browser) {
  const p = await open(browser, true, app + '#screen-26');
  const input = name => p.locator('#wentian-chart-' + name);
  const action = name => p.locator('[data-action="wentian-' + name + '"]:visible').first().click();
  const mode = cal => p.locator('[data-wentian-chart-cal="' + cal + '"]:visible').click();
  const list = () => p.evaluate(() => getWentianArchiveList().map(a => ({
    id: a.chartRecordId, birthday: a.form.datetime, gender: a.form.gender, leap: a.form.lunarInput?.isLeap,
  })));
  await mode('lunar');
  await input('name').fill('测试甲');
  await input('lunar-year').fill('2023');
  await input('lunar-month').selectOption('2');
  await input('lunar-day').selectOption('1');
  await input('hour').selectOption('12');
  await input('minute').selectOption('15');
  assert.equal(await input('lunar-leap').isChecked(), true);
  await mode('solar');
  assert.equal(await input('month').inputValue(), '2');
  assert.equal(await input('day').inputValue(), '20');
  await mode('lunar');
  await input('lunar-month').selectOption('102');
  await mode('solar');
  assert.equal(await input('month').inputValue(), '3');
  assert.equal(await input('day').inputValue(), '22');
  assert.equal(await p.evaluate(() => getWentianChartDateParts().leapMonthRule.applied), false);
  await mode('lunar');
  assert.equal(await input('lunar-month').inputValue(), '102');
  assert.equal(await p.evaluate(() => getWentianChartDateParts().leapMonthRule.applied), true);
  await input('lunar-leap').uncheck();
  // Solar correction now requires an explicit location or estimate.
  await action('estimate-beijing');
  await action('chart-submit');
  await p.waitForURL('**#screen-27');
  await p.goto(www + app + '#screen-5');
  const first = await list();
  assert.equal(first.length, 1);
  assert.match(first[0].birthday, /^2023-03-22T12:15/);
  assert.ok(first[0].leap);
  for (let n = 0; n < 2; n++) {
    await action('archive-edit');
    await input('lunar-month').waitFor();
    assert.equal(await input('lunar-month').inputValue(), '102');
    assert.equal(await input('lunar-leap').isChecked(), false);
    await action('chart-submit');
    await p.waitForURL('**#screen-5');
    assert.deepEqual(await list(), first);
  }
  await action('archive-new');
  await action('estimate-beijing');
  await p.locator('[data-wentian-chart-gender="female"]:visible').click();
  await input('name').fill('测试甲');
  await input('year').fill('2023');
  for (const [id,value] of Object.entries({month:'3',day:'22',hour:'12',minute:'15'})) await input(id).selectOption(value);
  await action('chart-submit');
  await p.waitForURL('**#screen-27');
  await p.goto(www + app + '#screen-5');
  await p.reload();
  const both = await list();
  assert.equal(new Set(both.map(a => a.id)).size, 2);
  assert.deepEqual(both.map(a => a.gender).sort(), ['female', 'male']);
  assert.equal(both[0].birthday, both[1].birthday);
  await p.goto(bare + app + '#screen-5', {waitUntil: 'commit'});
  await p.waitForURL(www + app + '#screen-5');
  assert.deepEqual(await list(), both);
  await p.goto(www + app + '#screen-36');
  await action('about-update');
  await p.getByText('当前已是最新版本', {exact:true}).first().waitFor();
  await p.route('**/wentian-app.html', r => r.fulfill({status:503, body:''}));
  await action('about-update');
  await p.getByText('检查失败，请稍后重试', {exact:true}).waitFor();
  await p.route('**/wentian-app.html', r => r.fulfill({contentType:'text/html', body:'<script src="../js/wentian-app.js?v=next"></script>'}));
  await action('about-update');
  await p.getByText('刷新页面即可更新', {exact:true}).waitFor();
  await action('about-terms');
  await p.locator('main:visible h1').waitFor();
  assert.match(await p.locator('main:visible h1').innerText(), /用户协议/);
  await p.close();
}

async function desktopTest(browser) {
  const p = await open(browser, false, '/pages/mingbook-onepage.html');
  const submit = () => p.locator('#mbpBirthForm [type=submit]').click();
  await p.fill('#mbpYear','1991');
  for (const [key,value] of Object.entries({Month:'2',Day:'16',Hour:'21',Minute:'8'})) await p.selectOption('#mbp'+key,value);
  await p.fill('#mbpCitySearch','深圳');
  await p.locator('.nf-city-item:visible').first().click();
  await submit();
  await p.locator('#mbpFcShichen').filter({hasText:'戌时'}).waitFor();
  assert.match(await p.locator('#mbpFcTst').innerText(), /20:30/);
  await p.fill('#mbpYear', String(new Date().getFullYear()+1));
  await submit();
  assert.match(await p.locator('#mbpFormError').innerText(), /出生时间不能在未来/);
  await p.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all([mobileTest(browser), desktopTest(browser)]);
    console.log('PASS chart date, archive identity, guest host, about actions and desktop solar time');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
