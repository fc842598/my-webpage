import assert from 'node:assert/strict';
import { validatePairs, validateCollectionDates } from './check-article-push.mjs';
import { addToSitemap } from './append-article-collections.mjs';
import dates from './sitemap-dates.cjs';

const date = '2026-12-24';
const page = () => JSON.stringify({ '@type': 'Article', datePublished: date });
const pair = ['articles/test.html', 'articles/en/test.html'];
const two = [...pair, ...pair.map(file => file.replace('test', 'second'))];
assert.equal(validatePairs(pair, 4, page, date), 1);
assert.throws(() => validatePairs(two, 4, page, date), /Daily limit/);
assert.throws(() => validatePairs(pair, 5, page, date), /Daily limit/);
assert.throws(() => validatePairs(pair, 18, page, date), /Daily limit/);
assert.throws(() => validatePairs([pair[0]], 0, page, date), /both languages/);
assert.equal(validatePairs([pair[1]], 5, page, date), 0);
assert.equal(validatePairs([], 18, page, date), 0);
assert.throws(() => validatePairs(pair, 0, page, '2026-12-25'), /Wrong publication date/);

const old = 'https://yuetianai.com/articles/old.html';
const url = 'https://yuetianai.com/articles/new.html';
const xml = '<urlset><url><loc>' + old + '</loc><lastmod>2026-10-21</lastmod></url></urlset>';
const index = new Map([[old, '2026-10-21'], [url, date]]);
const updated = addToSitemap(xml, [{mainEntityOfPage: url, dateModified: date}], new Map());
assert.equal(dates.withDates(updated, '.', index), updated);
assert.equal(dates.withDates(updated.replace('2026-10-21', date), '.', index), updated);
assert.throws(() => dates.withDates(updated, '.', new Map(), true), /Missing verified/);
assert.equal(dates.withDates(xml, '.', new Map()), xml.replace('<lastmod>2026-10-21</lastmod>', ''));
const collections = {
  "sitemap.xml": ["articles/", "articles/en/"],
  "sitemap-articles.xml": ["articles/"],
  "sitemap-en.xml": ["articles/en/"],
  "sitemap-pages.xml": ["feed.xml"],
};
const render = (file, stale) => collections[file].map(key =>
  '<url><loc>https://yuetianai.com/' + key + '</loc><lastmod>' +
  (key === stale ? '2026-12-23' : date + 'T08:30:00+08:00') + '</lastmod></url>'
).join('');
validateCollectionDates(render, date);
for (const [file, keys] of Object.entries(collections)) {
  for (const key of keys) {
    assert.throws(() => validateCollectionDates(f => render(f, f === file ? key : null), date), /expected/);
  }
}
assert.throws(() => validateCollectionDates(() => '<urlset/>', date), /no lastmod/);
console.log('Cross-batch cap, translation repair, dates and rebuild checks passed.');
