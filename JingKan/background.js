'use strict';
importScripts('settings.js','prompt.js','interests.js','rules.js','search-parser.js');

// 只处理净看在 B 站首页发起的检索。关键词从扩展设置重新计算，消息不能指定网址。
const cache=new Map(), flights=new Map();
let last=0;
function home(sender) {
  if (sender.id!==chrome.runtime.id || sender.frameId!==0 || !sender.tab || !sender.url) return false;
  const u=new URL(sender.url);
  return ['https://www.bilibili.com','https://bilibili.com'].includes(u.origin) &&
    /^\/(?:index\.html)?$/.test(u.pathname);
}
async function load(query,page) {
  const url=new URL('https://search.bilibili.com/all');
  url.searchParams.set('keyword',query);
  if (page>1) url.searchParams.set('page',String(page));
  const response=await fetch(url.href,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',
    cache:'no-store',signal:AbortSignal.timeout(12000)});
  if (!response.ok) return {error:'unavailable'};
  const html=await response.text();
  if (html.length>2500000) return {error:'format'};
  const items=JKSearchParser.parse(html,page);
  if (!items.length && !/(?:没有找到|未找到|暂无相关|没有搜索到|没有相关|未搜索到)/.test(html)) return {error:'format'};
  return {items};
}
async function search(msg) {
  const settings=JKSettings.normalize(await chrome.storage.local.get(JKSettings.defaults));
  const plan=JKSettings.plan(settings);
  if (!plan.fetchMore || msg.key!==plan.key || !Number.isInteger(msg.index) ||
      !Number.isInteger(msg.page) || msg.page<1 || msg.page>3) return {error:'off'};
  const query=plan.queries[msg.index];
  if (!query) return {error:'off'};
  const id=query+'\n'+msg.page;
  const now=Date.now();
  for (const [k,entry] of cache) if (entry.until<=now) cache.delete(k);
  if (cache.has(id)) return cache.get(id).result;
  if (flights.has(id)) return flights.get(id);
  if (now-last<900 || flights.size>=2) return {error:'busy'};
  last=now;
  const promise=load(query,msg.page).catch(()=>({error:'unavailable'}));
  flights.set(id,promise);
  try {
    const result=await promise;
    if (!result.error && result.items.length) {
      if (cache.size>=9) cache.delete(cache.keys().next().value);
      cache.set(id,{until:Date.now()+600000,result});
    }
    return result;
  } finally { flights.delete(id); }
}
chrome.storage.onChanged.addListener((changes,area)=>{
  if (area==='local' && changes.activeQuery) cache.clear();
});
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
  if (msg?.type!=='jk:discover' || !home(sender)) return;
  search(msg).then(respond,()=>respond({error:'unavailable'}));
  return true;
});
