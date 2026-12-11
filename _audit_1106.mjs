import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const queue=readFileSync('docs/ziwei-daily-2026-11-06-queue.md','utf8');
const rows=[...queue.matchAll(/^\| (\d{2}) \| ([^|]+) \| (ziwei-[^| ]+) \|/gm)];
const failures=[];
if(rows.length!==20) failures.push('queue count '+rows.length);
const forbidden=/天纪|倪海厦|文稿里|讲义里|讲得很清楚|他说|<p>##/;
for(const [,order,status,slug] of rows){
 if(!status.startsWith('已发布')) failures.push(order+' pending');
 for(const [lang,rel] of [['zh',`articles/${slug}.html`],['en',`articles/en/${slug}.html`]]){
  if(!existsSync(rel)){failures.push(rel+' missing');continue}
  const html=readFileSync(rel,'utf8');
  const target=`https://yuetianai.com/${rel}`;
  if(!html.includes(`rel="canonical" href="${target}"`)) failures.push(rel+' canonical');
  if(!html.includes('hreflang="en"')||!html.includes('hreflang="zh-CN"')) failures.push(rel+' hreflang');
  if(!html.includes('property="og:title"')||!html.includes('property="og:description"')) failures.push(rel+' og');
  if(!/<h1>/.test(html)||!/<h2/.test(html)) failures.push(rel+' headings');
  if(forbidden.test(html)) failures.push(rel+' forbidden');
  const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if(!blocks.some(m=>{try{return JSON.parse(m[1])['@type']==='Article'}catch{return false}})) failures.push(rel+' Article JSON-LD');
 }
}
for(const rel of ['articles/index.html','articles/en/index.html','feed.xml','articles/en/feed.xml','sitemap.xml','sitemap-articles.xml','sitemap-en.xml']){
 const next=readFileSync(rel,'utf8');
 const prev=execFileSync('git',['show',`HEAD:${rel}`],{encoding:'utf8',maxBuffer:32*1024*1024});
 const urls=s=>new Set([...s.matchAll(/https:\/\/yuetianai\.com\/articles\/(?:en\/)?[a-z0-9-]+\.html/g)].map(m=>m[0]));
 const currentUrls=urls(next);
 const missing=[...urls(prev)].filter(u=>!currentUrls.has(u));
 if(missing.length) failures.push(rel+' lost '+missing.length+' URLs');
}
console.log(JSON.stringify({rows:rows.length,failures},null,2));
if(failures.length) process.exitCode=1;
