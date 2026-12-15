const fs = require('fs');
const path = require('path');

const base = 'https://yuetianai.com';
// 根因修复 2026-12-16：lastmod 曾写死 '2026-11-05'，重建后把 sitemap 时间戳回退到旧日期，
// 让 Google 误以为内容变旧。改为取当天日期（YYYY-MM-DD），与发文流水线一致。
const today = new Date().toLocaleDateString('sv-SE');

// Scan all article HTML files
const cnDir = 'articles';
const enDir = 'articles/en';

const allCnFiles = fs.readdirSync(cnDir).filter(f => f.endsWith('.html') && f !== 'index.html');
const allEnFiles = fs.existsSync(enDir) ? fs.readdirSync(enDir).filter(f => f.endsWith('.html') && f !== 'index.html') : [];

// 根因修复（2026-12-16 二狗）：本脚本曾无 noindex 过滤，12-15 全量重建把 1473 中文+135 英文
// noindex 页写回 sitemap（sitemap-articles 3125→4615）。规则与 scripts/publish-local-article-batch.mjs
// 的 hasNoindexMeta 逐字一致：读 <meta name="robots" content="...noindex..."> 即排除，
// 页面文件与 meta 一律不动，只排除出 sitemap。
function hasNoindexMeta(html) {
  const tags = [...String(html).matchAll(/<meta\s+[^>]*name\s*=\s*["']robots["'][^>]*>/gi)].map((m) => m[0]);
  return tags.some((tag) => {
    const content = tag.match(/content\s*=\s*["']([^"']*)["']/i)?.[1] || "";
    return /(^|[\s,])noindex([\s,]|$)/i.test(content);
  });
}
function indexable(files, dir) {
  return files.filter(f => !hasNoindexMeta(fs.readFileSync(path.join(dir, f), 'utf8')));
}
const cnFiles = indexable(allCnFiles, cnDir);
const enFiles = indexable(allEnFiles, enDir);
console.log(`CN articles: ${cnFiles.length}/${allCnFiles.length} indexable (noindex excluded: ${allCnFiles.length - cnFiles.length}), EN articles: ${enFiles.length}/${allEnFiles.length} indexable (noindex excluded: ${allEnFiles.length - enFiles.length})`);

// Generate sitemap.xml (main, includes everything)
let mainUrls = [];
// Static pages
const staticPages = [
  {loc: '/', priority: '1.0', freq: 'daily'},
  {loc: '/articles/', priority: '0.9', freq: 'daily'},
  {loc: '/articles/en/', priority: '0.9', freq: 'daily'},
  {loc: '/pages/mingbook-onepage.html', priority: '0.8', freq: 'weekly'},
  {loc: '/pages/wentian-app.html', priority: '0.7', freq: 'weekly'},
  {loc: '/pages/contact.html', priority: '0.5', freq: 'monthly'},
  {loc: '/pages/yangzhai.html', priority: '0.5', freq: 'monthly'},
  {loc: '/pages/privacy.html', priority: '0.3', freq: 'yearly'},
];
for (const p of staticPages) {
  mainUrls.push(`  <url><loc>${base}${p.loc}</loc><changefreq>${p.freq}</changefreq><priority>${p.priority}</priority></url>`);
}
// CN articles
for (const f of cnFiles) {
  mainUrls.push(`  <url><loc>${base}/articles/${f}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
}
// EN articles
for (const f of enFiles) {
  mainUrls.push(`  <url><loc>${base}/articles/en/${f}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
}

const sitemapMain = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${mainUrls.join('\n')}
</urlset>`;
fs.writeFileSync('sitemap.xml', sitemapMain, 'utf8');
console.log(`sitemap.xml: ${mainUrls.length} URLs`);

// Generate sitemap-articles.xml (CN articles + index)
let articleUrls = [];
articleUrls.push(`  <url><loc>${base}/articles/</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`);
for (const f of cnFiles) {
  articleUrls.push(`  <url><loc>${base}/articles/${f}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
}
const sitemapArticles = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${articleUrls.join('\n')}
</urlset>`;
fs.writeFileSync('sitemap-articles.xml', sitemapArticles, 'utf8');
console.log(`sitemap-articles.xml: ${articleUrls.length} URLs`);

// Generate sitemap-en.xml (EN articles + index)
let enUrls = [];
enUrls.push(`  <url><loc>${base}/articles/en/</loc><changefreq>daily</changefreq><priority>0.9</priority></url>`);
for (const f of enFiles) {
  enUrls.push(`  <url><loc>${base}/articles/en/${f}</loc><lastmod>${today}</lastmod><changefreq>monthly</changefreq><priority>0.6</priority></url>`);
}
const sitemapEn = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${enUrls.join('\n')}
</urlset>`;
fs.writeFileSync('sitemap-en.xml', sitemapEn, 'utf8');
console.log(`sitemap-en.xml: ${enUrls.length} URLs`);

// sitemap-pages.xml (static pages only - don't regenerate if exists, just verify)
if (!fs.existsSync('sitemap-pages.xml')) {
  let pageUrls = staticPages.map(p => `  <url><loc>${base}${p.loc}</loc><changefreq>${p.freq}</changefreq><priority>${p.priority}</priority></url>`);
  const sitemapPages = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pageUrls.join('\n')}
</urlset>`;
  fs.writeFileSync('sitemap-pages.xml', sitemapPages, 'utf8');
  console.log(`sitemap-pages.xml: ${pageUrls.length} URLs (created)`);
} else {
  const existing = fs.readFileSync('sitemap-pages.xml', 'utf8');
  const count = (existing.match(/<url>/g) || []).length;
  console.log(`sitemap-pages.xml: ${count} URLs (unchanged)`);
}

console.log('\nAll sitemaps regenerated.');
