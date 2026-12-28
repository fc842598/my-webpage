import { pathToFileURL } from "node:url";
import { setTimeout as wait } from "node:timers/promises";

// Probe the URLs in the published page, including the exact version strings.
async function check(url, marker) {
  for (let attempt = 1; attempt <= 4; attempt++) {
    const entry = { time: new Date().toISOString(), url: String(url), attempt };
    try {
      const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(12000) });
      entry.status = response.status;
      entry.version = response.headers.get("etag") || response.headers.get("last-modified");
      const text = await response.text();
      entry.valid = response.ok && text.includes(marker);
      if (entry.valid) return text;
    } catch (error) {
      entry.error = error.cause?.code || error.message;
    } finally {
      console.error("[library]", JSON.stringify(entry));
    }
    if (attempt < 4) await wait(3000 * attempt);
  }
  throw Error("Library verification failed for " + url);
}

async function verifyLibrary(host) {
  const url = new URL("/articles/index.html", host);
  const html = await check(url, "ai-suanming-search-qa.html");
  const resources = [...html.matchAll(/<(?:link|script)\b[^>]*?\b(?:href|src)="([^"]+)"/gi)]
    .map(match => new URL(match[1], url)).filter(item => item.origin === url.origin);
  await Promise.all([
    ["/css/articles.css", "box-sizing"],
    ["/css/mobile-library.css", ".pocket-library"],
    ["/js/mobile-library.js", "lib-results"],
  ].map(([file, marker]) => {
    const item = resources.find(asset => asset.pathname === file);
    if (!item) throw Error("Missing resource in " + url + " " + file);
    return check(item, marker);
  }).concat(check(new URL("ai-suanming-search-qa.html", url), "AI算命搜索问答专题")));
}

export async function verifyArticleEntries() {
  await Promise.all(["https://yuetianai.com","https://www.yuetianai.com"].map(verifyLibrary));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await verifyArticleEntries();
}
