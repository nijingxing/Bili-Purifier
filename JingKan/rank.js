(() => {
  'use strict';
  // 只改变 CSS 排列，不移动 B 站管理的节点。轮播图、运营位等不参与视频排序。
  const grids = '.container,.head-cards,.feed-list,.bili-feed,.bili-feed-list,.video-list,.card-list';
  const videos = '.feed-card,.bili-feed-card,.bili-video-card,.video-list-item,.video-item,.video-card,.upload-video-card,[class*="col_"]';
  const prop = '--jk-order';
  const dirty = new Set(), touched = new Set(), promoted = new Set();
  const scores = new WeakMap(), lists = new Map(), lengths = new WeakMap();
  let currentKey, currentRoute;

  function set(row,score,boost=true) {
    const {target,preferred:old} = row;
    const outer = target?.parentElement;
    if (boost && outer) touched.add(outer);
    if (!old && !score) {
      // 原先隐藏的卡片重新显示时，可能需要把已经排好的视频移到它前面。
      if (row.reason && lists.has(outer)) dirty.add(outer);
      return;
    }
    const parent = score && outer?.matches(grids) && target.matches(videos) ? outer : null;
    if (old && old.target===target && old.parent===parent && old.score===score) return;
    if (old) {
      scores.delete(old.target);
      promoted.delete(old.target);
      old.target.removeAttribute('data-jk-priority');
      if (old.parent) {
        lists.get(old.parent).count--;
        dirty.add(old.parent);
      }
      row.preferred=null;
    }
    if (!score) return;
    target.setAttribute('data-jk-priority','');
    row.preferred={score,parent,target};
    scores.set(target,score);
    promoted.add(target);
    if (parent) {
      if (!lists.has(parent)) lists.set(parent,{count:0,assigned:new Map(),ends:[]});
      lists.get(parent).count++;
      dirty.add(parent);
    }
  }

  // 首次加载和切换提示词时，在当前整个列表内排序。滚动追加后固定旧批次的
  // 边界，只对新出现的卡片就近排序，即使此前完全没有命中也不会插到已读区。
  function batches(state,children,previous,changed) {
    const n=children.length;
    if (changed || !previous?.length || previous.length>n || state.ends[state.ends.length-1]>n ||
        children[previous.length-1]!==previous.last ||
        (!state.ends.length && globalThis.scrollY<=100)) {
      state.ends=[n];
      return;
    }
    if (!state.ends.length) state.ends.push(previous.length);
    for (const limit of [previous.length,n]) {
      let start=state.ends[state.ends.length-1];
      while (start<limit) {
        start=Math.min(limit,start+12);
        state.ends.push(start);
      }
    }
  }

  function sortedPrefix(state,children) {
    const order=Array.from({length:children.length},(_,i)=>i);
    let start=0;
    for (const end of state.ends) {
      const hits=[];
      for (let i=start;i<end;i++) {
        const node=children[i];
        if (scores.has(node) && !node.hasAttribute('data-jk-filtered') && node.matches(videos)) hits.push(i);
      }
      if (hits.length) {
        const slots=[], rest=[];
        for (let i=start;i<end;i++) {
          const node=children[i];
          if (node.hasAttribute('data-jk-filtered') || !node.matches(videos)) continue;
          slots.push(i);
          if (!scores.has(node)) rest.push(i);
        }
        hits.sort((i,j)=>scores.get(children[j])-scores.get(children[i]));
        for (let i=0;i<slots.length;i++) order[slots[i]]=i<hits.length ? hits[i] : rest[i-hits.length];
      }
      start=end;
    }
    // 尾部原有的相对顺序由浏览器保持。把第 100 张提到最前通常只写一个样式。
    let end=order.length-1;
    while (end>0 && order[end-1]<order[end]) end--;
    const next=new Map();
    for (let i=0;i<end;i++) {
      const node=children[order[i]];
      if (node.localName==='script' || node.localName==='style') continue;
      const value=String(i-1000000);
      if (state.assigned.get(node)!==value) {
        node.style.setProperty(prop,value);
        node.setAttribute('data-jk-ordered','');
      }
      next.set(node,value);
    }
    return next;
  }

  function flush(key,route) {
    const changed=key!==currentKey || route!==currentRoute;
    currentKey=key;
    currentRoute=route;
    if (changed) for (const parent of lists.keys()) dirty.add(parent);
    for (const parent of dirty) {
      const state=lists.get(parent);
      let next=new Map();
      if (state.count && parent.isConnected) {
        const children=Array.from(parent.children);
        batches(state,children,lengths.get(parent),changed);
        next=sortedPrefix(state,children);
        touched.add(parent);
      }
      for (const node of state.assigned.keys()) {
        if (next.has(node) || (node.parentElement!==parent && lists.get(node.parentElement)?.assigned.has(node))) continue;
        node.removeAttribute('data-jk-ordered');
        node.style.removeProperty(prop);
      }
      state.assigned=next;
      if (!state.count) lists.delete(parent);
    }
    dirty.clear();
    // 未命中时只保存每个容器的长度和尾节点，不扫描、不排序。
    for (const parent of touched) {
      if (parent.isConnected) lengths.set(parent,{length:parent.childElementCount,last:parent.lastElementChild});
    }
    touched.clear();
  }
  globalThis.JKRank=Object.freeze({set,flush,count:()=>promoted.size});
})();
