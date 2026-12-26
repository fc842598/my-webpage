// Inspect the commits being pushed, independent of the generator or local queue.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { shanghaiDate } from "./check-daily-article-quota.mjs";
import { assertReadyPeerResearch } from "./check-daily-peer-research.mjs";

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, windowsHide: true });
const paths = s => [...new Set(s.split(/\r?\n/).filter(Boolean))];
const zh = /^articles\/[^/]+\.html$/i;
const en = /^articles\/en\/[^/]+\.html$/i;
const article = f => (zh.test(f) || en.test(f)) && !/\/index\.html$|-all\.html$/i.test(f);
const isStory = body => /"@type"\s*:\s*"(?:Article|BlogPosting)"/i.test(body);

export function validatePairs(added, existing, body, date) {
  const stories = added.filter(f => article(f) && isStory(body(f)));
  const chinese = stories.filter(f => zh.test(f));
  // The release ceiling is independent of the editable queue size.
  if (chinese.length && existing + chinese.length > 5) {
    throw new Error("Daily limit: " + existing + " already published + " + chinese.length + " new > 5 pairs");
  }
  for (const f of stories) {
    const partner = en.test(f) ? f.replace("articles/en/", "articles/") : f.replace("articles/", "articles/en/");
    const other = body(partner);
    if (!isStory(other)) throw new Error("Missing bilingual article: " + partner);
    if (zh.test(f) && !stories.includes(partner)) throw new Error("Commit both languages together: " + f);
    if (chinese.includes(f) || chinese.includes(partner)) {
      const stamp = body(f).match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
      if (!stamp || shanghaiDate(stamp) !== date) throw new Error("Wrong publication date: " + f);
    }
  }
  return chinese.length;
}

function sitemapDates(xml) {
  return new Map([...xml.matchAll(/<url>[\s\S]*?<\/url>/g)].map(([node]) => [
    node.match(/<loc>https:\/\/yuetianai\.com\/([^<]+)<\/loc>/)?.[1],
    node.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1]
  ]));
}

// Check the collection URLs even when a publisher forgot to stage a sitemap.
export function validateCollectionDates(body, date) {
  const expected = {
    "sitemap.xml": ["articles/", "articles/en/"],
    "sitemap-articles.xml": ["articles/"],
    "sitemap-en.xml": ["articles/en/"],
    "sitemap-pages.xml": ["feed.xml"],
  };
  for (const [map, keys] of Object.entries(expected)) {
    const dates = sitemapDates(body(map));
    for (const key of keys) {
      const stamp = dates.get(key);
      if (!stamp || !Number.isFinite(Date.parse(stamp)) || shanghaiDate(stamp) !== date) {
        throw new Error(map + ": expected " + date + " for https://yuetianai.com/" + key + ", got " + (stamp || "no lastmod"));
      }
    }
  }
}

export function checkPush(base, tip, date = shanghaiDate()) {
  if (!/^[0-9a-f]{40,64}$/.test(base) || !/^[0-9a-f]{40,64}$/.test(tip)) throw new Error("Invalid push refs");
  const files = new Set(paths(git("diff", "--no-renames", "--name-only", base, tip, "--", "articles", "sitemap*.xml")));
  if (!files.size) return;
  const added = paths(git("diff", "--no-renames", "--diff-filter=A", "--name-only", base, tip, "--", "articles")).filter(article);
  if (added.length) {
    const previous = paths(git("log", base, "--since=" + date + "T00:00:00+08:00",
      "--no-renames", "--diff-filter=A", "--name-only", "--format=", "--", "articles"))
      .filter(f => zh.test(f) && article(f) && isStory(git("show", base + ":" + f)));
    const cache = new Map();
    const body = f => {
      if (!cache.has(f)) cache.set(f, git("show", tip + ":" + f));
      return cache.get(f);
    };
    const count = validatePairs(added, previous.length, body, date);
    if (count) {
      assertReadyPeerResearch({ date });
      validateCollectionDates(body, date);
    }
  }
  for (const map of ["sitemap.xml", "sitemap-articles.xml", "sitemap-en.xml"]) {
    if (!files.has(map)) continue;
    const old = sitemapDates(git("show", base + ":" + map));
    const next = sitemapDates(git("show", tip + ":" + map));
    const restamped = [...next].filter(([file, stamp]) => file && /^articles\/[^<]+\.html$/.test(file) && !files.has(file) && old.has(file)
      && old.get(file) !== stamp && stamp?.slice(0, 10) === date);
    if (restamped.length) throw new Error(map + ": lastmod reset on unchanged pages: " + restamped.length);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const line of paths(readFileSync(0, "utf8"))) {
    const [, tip, target, base] = line.split(/\s+/);
    if (target === "refs/heads/master" && !/^0+$/.test(tip)) checkPush(base, tip);
  }
}
