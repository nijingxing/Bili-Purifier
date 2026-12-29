(() => {
  'use strict';
  // 仅在可见的 B 站首页展示。每次由用户开启、打开首页或手动换批触发，不轮询。
  let current=null, anchor=null, timer=0, tries=0, waiting=false;
  const home=()=>['https://www.bilibili.com','https://bilibili.com'].includes(location.origin) &&
      /^\/(?:index\.html)?$/.test(location.pathname);
  function stop() {
    clearTimeout(timer);
    document.removeEventListener('visibilitychange',start);
    if (current) JKShelf.remove();
    current=anchor=null;
    waiting=false;
  }
  function valid(session) {
    return session===current && home() && anchor?.isConnected;
  }
  function present(s) {
    if (!valid(s)) return;
    const previous=s.cursor>0;
    const batch=s.batches[s.cursor];
    const state=s.loading?'loading':s.error?'error':batch?.items.length?'ready':'empty';
    JKShelf.render(anchor,{
      state, items:batch?.items || [],
      query:batch?.query || s.plan.queries[s.index], message:s.error || (state==='empty'?
        '没有更多符合时长和筛选条件的新视频。可调整筛选条件。':''),
      canPrev:previous,canNext:s.cursor+1<s.batches.length || s.queue.length>0 || s.round+1<s.plan.queries.length*3
    },{
      next(){
        if (s.cursor+1<s.batches.length) show(s,s.cursor+1);
        else request(s,s.round+1);
      },
      prev(){show(s,s.cursor-1);},
      retry(){request(s,s.round);},
      disable(){
        chrome.storage.local.set({activeQuery:''}).catch(()=>{
          s.error='未能停用，请刷新页面后重试。';present(s);
        });
      },
      search(){
        const url=new URL('https://search.bilibili.com/all');
        url.searchParams.set('keyword',s.plan.queries[s.index]);
        window.open(url.href,'_blank','noopener,noreferrer');
      }
    });
  }
  function show(s,i) {
    if (!s.batches[i]) return;
    s.cursor=i;
    s.error='';
    present(s);
  }
  function select(s,items) {
    const plan=s.plan;
    const exists=new Set();
    for (const link of anchor.querySelectorAll('a[href*="/video/"]')) {
      const id=link.getAttribute('href').match(/\/video\/(BV[a-zA-Z0-9]{10})/)?.[1];
      if (id) exists.add(id);
    }
    const ranked=[];
    for (const item of items) {
      if (exists.has(item.bvid) || s.seen.has(item.bvid)) continue;
      if (JKRules.decide(item,plan.effective) ||
          (plan.p.max!=null && item.duration>plan.p.max*60) ||
          (plan.negatives && !JKPrompt.matches(plan.negatives,item))) continue;
      const score=JKInterest.score(plan.pref,item);
      if (!score && !plan.boost) continue;
      s.seen.add(item.bvid);
      ranked.push({item,score});
    }
    ranked.sort((a,b)=>b.score-a.score);
    return ranked.map(e=>e.item);
  }
  async function request(s,round) {
    if (!valid(s) || s.loading || document.hidden) return;
    const n=s.plan.queries.length, size=JKShelf.capacity();
    if (round<0 || (round>=n*3 && !s.queue.length)) return;
    s.loading=true;
    s.error='';
    // 一页里的余量留给下一批。只有不够十个时才继续取下一页，最多连取三页。
    const end=Math.min(n*3,round+3);
    for (; s.queue.length<size && round<end; round++) {
      s.index=round%n;
      present(s);
      const wait=s.notBefore-Date.now();
      if (wait>0) await new Promise(resolve=>setTimeout(resolve,wait));
      if (!valid(s)) return;
      if (document.hidden) {
        s.loading=false;
        document.addEventListener('visibilitychange',()=>request(s,round),{once:true});
        return;
      }
      s.notBefore=Date.now()+950;
      let result;
      try {
        result=await chrome.runtime.sendMessage({type:'jk:discover',key:s.plan.key,index:s.index,page:1+Math.floor(round/n)});
      } catch {}
      if (!valid(s)) return;
      if (result?.error==='off') return stop();
      if (!Array.isArray(result?.items)) {
        if (!s.queue.length) {
          s.round=round;
          s.error=result?.error==='busy'?'操作较快，请稍后重试。':
            '暂时无法读取 B 站搜索结果。可重试或直接去搜索。';
        }
        break;
      }
      s.round=round;
      for (const item of select(s,result.items)) s.queue.push({item,index:s.index});
    }
    s.loading=false;
    s.cursor=s.batches.length;
    if (s.queue.length) {
      const entries=s.queue.splice(0,size);
      const query=[...new Set(entries.map(e=>s.plan.queries[e.index]))].join(' / ');
      s.batches.push({query,items:entries.map(e=>e.item)});
    }
    present(s);
  }
  function start() {
    if (!current || !home()) return stop();
    if (document.hidden) {
      document.addEventListener('visibilitychange',start,{once:true});
      return;
    }
    anchor=document.querySelector('.recommended-container_floor-aside > .container,.bili-feed4 .recommended-container_floor-aside .container,.bili-feed .feed-list,.bili-feed-list,.container:has(> .feed-card)');
    if (!anchor) {
      const delay=[120,300,600,1200,2500,5000][tries++];
      if (delay) timer=setTimeout(start,delay);
      else waiting=true;
      return;
    }
    waiting=false;
    request(current,0);
  }
  function sync(settings,plan,excluded,preview) {
    if (!plan.fetchMore || excluded || preview || !home()) return stop();
    const filterKey=JSON.stringify([plan.key,settings.promptText,settings.durationEnabled,
      settings.minutes,settings.qualityEnabled,settings.hideUnknown]);
    if (current?.filterKey===filterKey && (!anchor || anchor.isConnected)) return;
    stop();
    current={plan,filterKey,batches:[],queue:[],seen:new Set(),cursor:0,round:-1,index:0,notBefore:0};
    tries=0;
    start();
  }
  function check() {
    if (!current || document.hidden) return;
    if (waiting || (anchor && !anchor.isConnected)) {
      const {plan}=current;
      stop();
      sync(plan.effective,plan,false,false);
    }
  }
  globalThis.JKActive=Object.freeze({sync,check});
})();
