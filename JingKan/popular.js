(() => {
  'use strict';
  // 热门卡片不绘制时长，仅读取页面已加载、且与卡片 BV/av 号一致的数据。
  const key = 'data-jk-duration';
  const selector = '.video-card, .rank-item';
  const link = 'a[href*="/video/"]';
  const dirty = new Set();
  const attempted = new WeakMap();
  let frame = 0;
  let route = location.pathname + location.search;

  function matchesId(item, id) {
    return item && (item.bvid === id || 'av' + item.aid === id);
  }
  function secondsOf(card, id, ranks) {
    const data = card.__vue__?.$props?.videoData;
    if (matchesId(data, id)) return Number(data.duration);
    // 只有本次被更新的排名卡片才需要索引。每个榜单每帧至多读一次，不跨帧缓存旧排名。
    const root = card.closest('.rank-list-wrap');
    if (!root) return 0;
    if (!ranks.has(root)) {
      const list = root.__vue__?.$props?.list;
      const index = new Map();
      if (Array.isArray(list)) {
        for (const row of list) {
          if (row?.bvid) index.set(row.bvid, row.duration);
          if (row?.aid) index.set('av' + row.aid, row.duration);
        }
      }
      ranks.set(root, index);
    }
    return Number(ranks.get(root).get(id));
  }
  function flush() {
    frame = 0;
    const ranks = new Map();
    const late = [];
    for (const card of dirty) {
      if (!card.isConnected) continue;
      const href = card.querySelector(link)?.getAttribute('href');
      const id = href?.match(/\/video\/(BV[\da-z]+|av\d+)(?=[/?#]|$)/i)?.[1];
      const seconds = id && secondsOf(card, id, ranks);
      if (Number.isSafeInteger(seconds) && seconds > 0) {
        const value = id + ':' + seconds;
        if (card.getAttribute(key) !== value) card.setAttribute(key, value);
        attempted.delete(card);
      } else {
        if (card.hasAttribute(key)) card.removeAttribute(key);
        if (!id) attempted.delete(card);
        else if (attempted.get(card) !== id) {
          attempted.set(card, id);
          late.push([card, id]);
        }
      }
    }
    dirty.clear();
    // Vue 数据可能稍晚挂载。只对该批缺少时长的卡片补查一次，避免定时扫描整页。
    if (late.length) setTimeout(() => {
      for (const [card, id] of late) {
        if (card.isConnected && attempted.get(card) === id) dirty.add(card);
      }
      schedule();
    }, 900);
  }
  function schedule() {
    if (dirty.size && !frame) frame = requestAnimationFrame(flush);
  }
  function scan(root) {
    if (root.matches?.(selector)) dirty.add(root);
    else if (root.firstElementChild) root.querySelectorAll(selector).forEach(card => dirty.add(card));
  }
  function changesLink(nodes) {
    for (const node of nodes) {
      if (node.nodeType === 1 && (node.matches(link) || (node.firstElementChild && node.querySelector(link)))) return true;
    }
    return false;
  }
  new MutationObserver(records => {
    for (const r of records) {
      const card = r.target.closest?.(selector);
      if (card) {
        // 悬浮预览、计数和图标的刷新不会改变已知时长。
        if (!dirty.has(card) && (r.type === 'attributes' || !card.hasAttribute(key) ||
            changesLink(r.addedNodes) || changesLink(r.removedNodes))) dirty.add(card);
      } else if (r.type === 'childList') {
        for (const node of r.addedNodes) if (node.nodeType === 1) scan(node);
      }
    }
    schedule();
  }).observe(document, {subtree:true, childList:true, attributes:true, attributeFilter:['href']});
  function onNavigation(event) {
    const next = location.pathname + location.search;
    if (route === next && !event?.persisted) return;
    route = next;
    scan(document);
    schedule();
  }
  window.addEventListener('pageshow', onNavigation);
  window.addEventListener('popstate', onNavigation);
  window.navigation?.addEventListener('navigatesuccess', onNavigation);
  scan(document);
  schedule();
})();
