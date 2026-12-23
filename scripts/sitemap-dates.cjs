// Preserve the last significant edit across full and incremental builds.
// Never use a checkout's mtime or the date the sitemap generator happens to run.
const fs = require('node:fs');
const path = require('node:path');
const site = 'https://yuetianai.com/';
const maps = ['sitemap.xml', 'sitemap-articles.xml', 'sitemap-en.xml', 'sitemap-pages.xml'];

function relative(url) {
  if (!url.startsWith(site)) throw new Error('Unexpected sitemap URL: ' + url);
  const file = url.slice(site.length);
  if (file.includes('..') || file.includes('\\') || file.startsWith('/')) throw new Error('Invalid sitemap path');
  return !file || file.endsWith('/') ? file + 'index.html' : file;
}

function dateIndex(root, edits = []) {
  const dates = new Map();
  for (const file of maps) {
    if (!fs.existsSync(path.join(root, file))) continue;
    const xml = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [node, url] of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>[\s\S]*?<\/url>/g)) {
      const date = node.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1];
      if (date && !dates.has(url)) dates.set(url, date);
    }
  }
  for (const [url, value] of edits) if (value) dates.set(url, value);
  return dates;
}

function withDates(xml, root, dates, strict = false) {
  return xml.replace(/<url>[\s\S]*?<\/url>/g, node => {
    const url = node.match(/<loc>([^<]+)<\/loc>/)?.[1];
    const file = relative(url);
    let date = dates.get(url);
    if (!date && strict) throw new Error('Missing verified date: ' + url);
    if (!date && /^articles\/(?:en\/)?[^/]+\.html$/.test(file) && fs.existsSync(path.join(root, file))) {
      const html = fs.readFileSync(path.join(root, file), 'utf8');
      date = html.match(/"dateModified"\s*:\s*"([^"]+)"/)?.[1] ||
        html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
    }
    if (date && (!/^\d{4}-\d\d-\d\d(?:T[\d:.]+(?:Z|[+-]\d\d:\d\d))?$/.test(date) || !Number.isFinite(Date.parse(date)))) {
      throw new Error('Invalid lastmod for ' + url);
    }
    const tag = date ? '<lastmod>' + date + '</lastmod>' : '';
    return node.includes('<lastmod>') ? node.replace(/<lastmod>[^<]*<\/lastmod>/, tag) :
      node.replace('</loc>', '</loc>' + tag);
  });
}

module.exports = { dateIndex, withDates, maps, relative };

// One-time restoration: a reviewed JSON mapping of site-relative file paths to dates.
// Stage all replacements before writing so a missing date leaves every map intact.
if (require.main === module) {
  const [flag, input] = process.argv.slice(2);
  if (flag !== '--restore' || !input) throw new Error('Use --restore <verified-dates.json>');
  const source = JSON.parse(fs.readFileSync(input, 'utf8'));
  const output = maps.map(file => {
    const xml = fs.readFileSync(file, 'utf8');
    const dates = new Map([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => [url, source[relative(url)]]));
    return [file, withDates(xml, '.', dates, true)];
  });
  for (const [file, xml] of output) fs.writeFileSync(file, xml);
}
