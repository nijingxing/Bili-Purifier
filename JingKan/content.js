(() => {
  'use strict';

  const CARD = [
    '.bili-video-card', '.video-page-card-small', '.video-page-operator-card-small',
    '.video-page-special-card-small', '.recommend-video-card', '.video-card',
    '.rank-item', '.bili-rank-list-video__item', '.video-card-common', '.video-card-reco',
    '.video-item-box', '.video.matrix', '.video-list .video-item', '.upload-video-card',
    '.bili-cover-card', '.small-item', '.fav-video', '.fav-video-card', '.cover-normal',
    '.watch-later-list .list-box > .av-item', '.history-record', '.history-card',
    '.bili-history-card', '.bili-video-card-small', '.video-card-small', '.rec-list .video-item',
    '.recommended-swipe', '.bpx-player-ending-related-item'
  ].join(',');
  const DYNAMIC = [
    '.bili-dyn-list', '.bili-dyn-list__item', '.bili-dyn-item', '.bili-dyn-card-video',
    '.bili-dyn-content', '.bili-dyn-feed', '.dynamic-panel-popover', '.header-dynamic-list-item',
    '.header-dynamic', '.dynamic-popover-content', '.bili-dyn-card', '.space-dynamic',
    '.fav-popover', '.favorite-popover', '.header-fav', '.header-favorite', '.favorites-panel', '.favorite-panel-popover',
    '.history-popover', '.header-history', '.history-panel-popover', '.header-watchlater',
    '.dynamic-popover', '.dynamic-panel', '.dynamic-feed', '.dynamic-list', '.dynamic-card',
    '.bili-header-dynamic', '.opus-module-content', '.opus-detail', '.bili-dyn-home--member'
  ].join(',');
  const WRAPPER = [
    '.feed-card', '.bili-feed-card', '.video-list-item', '.video-list.row > [class*="col_"]',
    '.video-list > [class*="col_"]', '.video-list > .video-item', '.upload-video-card',
    '.bili-video-card', '.bili-history-card', '.fav-video-card'
  ].join(',');
  const DURATION = [
    '.bili-video-card__stats__duration', '.bili-cover-card__stats .bili-cover-card__stat:last-child',
    '.bili-cover-card__duration', '.bili-video-card__duration', '.video-duration', '.duration',
    '.length', '.video-length', '.cover-duration', '.bili-cover-card__stats--duration',
    '.bili-video-card__stats--duration', '.video-time', '.pic .time', '.cover .time',
    '.bili-cover-card__stat--duration', '.progress-time', '.progress-text', '.time-length',
    '.bpx-player-ending-related-item-duration', '.bpx-player-ending-related-item-time',
    '[aria-label^="时长"]', '[aria-label^="视频时长"]', '[data-duration]'
  ].join(',');
  const TITLE = '.bili-video-card__info--tit, .bili-video-card__title, .bili-cover-card__title, .video-name, .video-title, .info .title, .title, .video-card__title, .bili-video-card__info--title, .bili-cover-card__text, h3, a[title][href*="/video/"]';
  const AUTHOR = '.bili-video-card__info--author, .bili-video-card__info--owner .name, .upname .name, .upname, .up-name__text, .up-name, .up, .author, .uname, .up-name-text, .bili-video-card__author';
  const DESC = '.desc, .description, .video-desc, .bili-video-card__info--desc';
  const SEARCH = 'input.nav-search-input, input.nav-search-content, #nav-searchform input[type="text"], #nav-searchform input:not([type]), .search-input-container input.search-input-el';
  const LINK = 'a[href*="/video/"], a[href*="/list/watchlater"], a[href*="/medialist/play/"]';
  const FILTER = 'data-jk-filtered';
  const prompts = new WeakMap();
  const cards = new Map();
  const branches = new WeakSet();
  const owners = new WeakMap();
  const pending = new Set();
  const fields = new Set();
  const roots = new Set();
  const DISCOVER = CARD + ',' + SEARCH;
  const IGNORED = '.bpx-player-control-wrap,.bpx-player-dm-wrap,.bili-dialog-m,.danmaku-wrap,.bpx-player-video-danmaku,.v-inline-player,.bpx-player-video-area .bpx-player-dm,.bili-video-card__stats--text';
  let settings = JKSettings.defaults;
  let plan = JKSettings.plan(settings);
  let currentRoute = '';
  let preview = false, dynamic = false, personal = false, active = false;
  let ready = false, frame = 0, sweep = false, refresh = false;
  let syncControls = true, syncSearch = true;
  const getText = (node) => (node?.getAttribute('title') || node?.textContent || '').trim();
  function durationOf(card, link) {
    const extra = card.getAttribute('data-jk-duration');
    if (extra && link) {
      const [id, seconds] = extra.split(':');
      const actual = link.getAttribute('href')?.match(/\/video\/(BV[\da-z]+|av\d+)/i)?.[1];
      if (id === actual && Number.isSafeInteger(+seconds) && +seconds > 0) return +seconds;
    }
    const data = card.getAttribute('data-duration');
    if (data && /^\d{1,6}$/.test(data) && +data > 0) return +data;
    const dataSeconds = JKRules.durationSeconds(data);
    if (dataSeconds) return dataSeconds;
    for (const el of card.querySelectorAll(DURATION)) {
      const raw = el.getAttribute('data-duration');
      if (raw && /^\d{1,6}$/.test(raw) && +raw > 0) return +raw;
      for (const text of [raw, el.textContent, el.getAttribute('aria-label'), el.getAttribute('title')]) {
        const seconds = JKRules.durationSeconds(text);
        if (seconds != null) return seconds;
      }
    }
    return null;
  }


  const ALWAYS_VIDEO = '.bili-video-card, .video-page-card-small, .video-page-operator-card-small, .video-page-special-card-small, .video-card, .upload-video-card, .recommend-video-card, .video-card-reco, .video-card-common, .video.matrix, .bpx-player-ending-related-item';
  function readCard(card) {
    if (card.closest(DYNAMIC)) return null;
    if (card.matches('.bili-cover-card,.cover-normal') && card.parentElement?.closest(CARD)) return null;
    if (card.matches('.recommended-swipe')) {
      return card.querySelector('a.carousel-item[href*="/video/"]') ? {duration:null} : null;
    }
    const link = card.matches(LINK) ? card : card.querySelector(LINK);
    if (!link && (!card.matches(ALWAYS_VIDEO) || card.matches('a[href*="live.bilibili.com"]') ||
        card.querySelector('a[href*="live.bilibili.com"],.v-inline-live-player,.bili-live-card'))) return null;
    const duration = durationOf(card, link);
    return !link && duration == null ? null : {duration,card};
  }

  // 先判断时长。只有可能显示的卡片需要读文字，每个版本只计算一次。
  const keep = {matched:false};
  function textOf(info) {
    if (info.text) return info.text;
    const card = info.card;
    return info.text = {
      duration:info.duration,
      title:getText(card.querySelector(TITLE)) || card.querySelector('img[alt]')?.alt || '',
      author:getText(card.querySelector(AUTHOR)) || getText(card.querySelector('a[href*="space.bilibili.com"]')),
      description:getText(card.querySelector(DESC)).slice(0,1024)
    };
  }
  function judge(info) {
    if (!info.duration) return keep;
    return info.quality ??= BiliFilterQuality.evaluate(textOf(info));
  }

  // 尽量隐藏一整格，让后面的视频补上空位。共同的列表容器始终保留。
  function layoutNode(card) {
    let target = card;
    while (target.parentElement?.matches(WRAPPER)) {
      const parent = target.parentElement;
      if ([...parent.children].some(n => n !== target && (n.matches(CARD) || n.querySelector(CARD)))) break;
      target = parent;
    }
    return target;
  }

  function display(row, reason, score=0) {
    JKRank.set(row,score,plan.boost && !dynamic && !personal);
    if (reason === row.reason) return;
    const target = row.target;
    if (reason) {
      if (target.getAttribute(FILTER) !== reason) target.setAttribute(FILTER,reason);
      owners.set(target,row);
    } else if (owners.get(target) === row) {
      target.removeAttribute(FILTER);
      owners.delete(target);
    }
    row.reason = reason;
  }
  function filter(row) {
    const info = row.info;
    if (!info) return display(row,'');
    if (plan.range && plan.p.max != null && info.duration != null && info.duration > plan.p.max * 60) {
      return display(row,'prompt');
    }
    let reason = JKRules.decide(info,plan.effective,judge);
    if (plan.range && reason === 'short') reason = 'prompt';
    let score=0;
    if (!reason && plan.words && info.card) {
      const text=textOf(info);
      if (plan.negatives && !JKPrompt.matches(plan.negatives,text)) reason='prompt';
      else if (plan.pref?.groups.length) {
        const rank=JKInterest.score(plan.pref,text);
        if (plan.boost) score=rank;
        else if (!rank) reason='prompt';
      }
    }
    display(row,reason,score);
  }
  function forget(card) {
    const row = cards.get(card);
    if (row) display(row,'');
    cards.delete(card);
    pending.delete(card);
  }
  function track(card) {
    if (!card.isConnected) { forget(card); return; }
    const old = cards.get(card);
    const target = layoutNode(card);
    if (old && old.target !== target) display(old,'');
    const row = old || {reason:''};
    row.target = target;
    row.info = readCard(card);
    if (!old) {
      cards.set(card,row);
      edits.observe(card, editOptions);
    }
    for (let n = card.parentElement; n; n = n.parentElement) branches.add(n);
    filter(row);
  }
  function cleanPrompt(field) {
    if (!field.isConnected) return;
    const before = prompts.get(field);
    if (!settings.hideHot || personal) {
      if (!before) return;
      for (const key of ['placeholder', 'title']) {
        if (before[key] == null) field.removeAttribute(key);
        else if (field.getAttribute(key) !== before[key]) field.setAttribute(key, before[key]);
      }
      prompts.delete(field);
      field.removeAttribute('data-jk-prompt');
      return;
    }
    const label = '搜索视频、UP 主';
    const hint = field.getAttribute('placeholder');
    const title = field.getAttribute('title');
    if (!before && !title && (!hint || /^(输入关键字搜索|搜索视频、动态|搜索|搜索视频、UP 主)$/.test(hint))) {
      field.setAttribute('data-jk-prompt', '');
      return;
    }
    const original = before || {placeholder:hint, title};
    if (hint !== label) original.placeholder = hint;
    if (title) original.title = title;
    prompts.set(field, original);
    if (hint !== label) field.setAttribute('placeholder', label);
    if (title) field.removeAttribute('title');
    field.setAttribute('data-jk-prompt', '');
  }

  // 搜索框为空时 B 站会搜索灰字推荐词。只在开启净化时拦截空提交。
  function preventEmptySearch(e) {
    if (!settings.hideHot || personal || !(e.target instanceof Element) || e.isComposing) return;
    let field;
    if (e.type === 'click') {
      const button = e.target.closest('.nav-search-btn, #nav-searchform button[type="submit"], .search-input-container .search-button');
      field = button?.closest('form, .center-search__bar, .search-input-container')?.querySelector(SEARCH);
    } else if (e.type === 'submit') {
      field = e.target.querySelector(SEARCH);
    } else if (e.key === 'Enter' && e.target.matches(SEARCH)) {
      field = e.target;
    }
    if (field && !field.value.trim()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'click') field.focus();
    }
  }
  for (const type of ['keydown', 'keyup', 'submit', 'click']) {
    window.addEventListener(type, preventEmptySearch, true);
  }


  const editOptions = {
    subtree:true,childList:true,characterData:true,attributes:true,
    attributeFilter:['href','title','data-duration','data-jk-duration','aria-label','alt']
  };
  // 文字和属性只监听卡片内部，其余区域的弹幕、播放进度等不参与。
  const edits = new MutationObserver(records => {
    if (!active) return;
    const touched = new Set();
    for (const r of records) {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el || touched.has(el)) continue;
      touched.add(el);
      if (el.closest(IGNORED)) continue;
      for (let n = el; n; n = n.parentElement) {
        if (cards.has(n)) pending.add(n);
      }
    }
    if (pending.size) schedule();
  });
  const inputEdits = new MutationObserver(records => {
    for (const r of records) fields.add(r.target);
    schedule();
  });

  function register(n) {
    if (n.localName === 'input') {
      fields.add(n);
      inputEdits.observe(n,{attributes:true,attributeFilter:['title','placeholder']});
    } else if (active) pending.add(n);
  }
  function discover(root) {
    const selector = active ? DISCOVER : SEARCH;
    if (root.nodeType === 1) {
      if (root.matches(selector)) register(root);
      if (!root.childElementCount) return;
    }
    root.querySelectorAll(selector).forEach(register);
  }
  const route = () => location.pathname + location.search;
  function flush() {
    frame = 0;
    if (!ready || !document.documentElement) return;
    const path = route();
    const changed = path !== currentRoute;
    if (changed) {
      currentRoute = path;
      dynamic = JKRules.isDynamic(location);
      personal = JKRules.isPersonal(location);
      preview = false;
      syncControls = syncSearch = true;
    }
    const enabled = !dynamic && !personal && (settings.durationEnabled || settings.qualityEnabled || plan.active);
    const start = enabled && !active;
    if (!enabled && active) {
      edits.disconnect();
      for (const row of cards.values()) display(row,'');
      cards.clear();
      pending.clear();
    }
    active = enabled;
    if (syncControls) {
      document.documentElement.toggleAttribute('data-jk-preview',preview);
      if (document.body) {
        globalThis.JKQuick?.sync(settings,dynamic || personal);
        globalThis.JKActive?.sync(settings,plan,dynamic || personal,preview);
      }
      syncControls = !document.body;
    }
    if (syncSearch) document.documentElement.toggleAttribute('data-jk-clean-search',settings.hideHot && !personal);
    if (start || changed) {
      discover(document);
    } else {
      if (syncSearch) document.querySelectorAll(SEARCH).forEach(register);
      // 同一帧里父子节点常被重复报告，只有最外层的新增节点需要检查。
      nextRoot: for (const root of roots) {
        if (!root.isConnected) continue;
        if (roots.size > 1) {
          for (let p = root.parentElement; p; p = p.parentElement) if (roots.has(p)) continue nextRoot;
        }
        discover(root);
      }
    }
    syncSearch = false;
    if (roots.size && plan.fetchMore) globalThis.JKActive?.check();
    roots.clear();
    for (const field of fields) cleanPrompt(field);
    fields.clear();
    if (sweep || refresh) {
      for (const [card,row] of cards) {
        if (!card.isConnected) forget(card);
        else if (refresh && !pending.has(card)) filter(row);
      }
      sweep = refresh = false;
    }
    // 分批处理超长列表，避免挤占滚动和视频播放所在的主线程。
    const startTime = performance.now();
    let count = 0;
    for (const card of pending) {
      pending.delete(card);
      track(card);
      if (++count % 32 === 0 && performance.now() - startTime >= 6) break;
    }
    JKRank.flush(plan.boost && !dynamic && !personal ? settings.promptText : '',currentRoute);
    if (plan.boost && active) globalThis.JKQuick?.updateCount?.(JKRank.count());
    if (pending.size) schedule();
  }

  function schedule() {
    if (ready && !frame) frame = requestAnimationFrame(flush);
  }

  // 文档级只发现新增元素。卡片内容、搜索框属性由局部观察器负责。
  const observer = new MutationObserver(records => {
    if (!ready) return;
    for (const r of records) {
      if (active && !sweep) {
        for (const n of r.removedNodes) {
          if (cards.has(n) || branches.has(n)) { sweep = true; break; }
        }
      }
      if (!r.addedNodes.length) continue;
      if (r.addedNodes.length === 1 && r.addedNodes[0].nodeType !== 1) continue;
      const parent = r.target;
      if (parent.nodeType === 1 && (parent.closest(IGNORED) || parent.closest('.bili-dyn-list,.bili-dyn-item'))) continue;
      for (const n of r.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.localName === 'input' || (active && n.classList.length && n.matches(CARD)) || n.childElementCount) roots.add(n);
      }
    }
    if (roots.size || sweep || currentRoute !== route() || (syncControls && document.body)) schedule();
  });
  observer.observe(document,{subtree:true,childList:true});
  function routeChange() { if (route() !== currentRoute) schedule(); }
  window.addEventListener('popstate',routeChange);
  window.navigation?.addEventListener('navigatesuccess',routeChange);
  window.addEventListener('pageshow',e => { if (e.persisted) schedule(); });
  document.addEventListener('DOMContentLoaded',schedule,{once:true});

  function apply(values) {
    const next = JKSettings.normalize(values);
    if (ready && Object.keys(next).every(k => settings[k] === next[k])) return;
    if (ready && ['durationEnabled','minutes','qualityEnabled','hideUnknown','promptText','promptEnabled'].some(k => next[k] !== settings[k])) refresh = true;
    if (next.hideHot !== settings.hideHot) syncSearch = true;
    settings = next;
    plan = JKSettings.plan(settings);
    preview = false;
    syncControls = true;
    ready = true;
    schedule();
  }
  chrome.storage.onChanged.addListener((diff,area) => {
    if (area !== 'local') return;
    const next = {...settings};
    for (const [k,change] of Object.entries(diff)) {
      if (Object.hasOwn(JKSettings.defaults,k)) next[k] = change.newValue;
    }
    apply(next);
  });
  chrome.runtime.onMessage.addListener((msg,_sender,respond) => {
    if (msg?.type !== 'jk:status' && msg?.type !== 'jk:preview') return;
    if (currentRoute !== route() || frame) {
      if (frame) cancelAnimationFrame(frame);
      flush();
    }
    if (msg.type === 'jk:preview' && !dynamic && !personal) {
      preview = Boolean(msg.on);
      document.documentElement?.toggleAttribute('data-jk-preview',preview);
      globalThis.JKActive?.sync(settings,plan,dynamic || personal,preview);
    }
    const counts = {short:0,unknown:0,quality:0,prompt:0};
    for (const [card,row] of cards) {
      if (row.reason && owners.get(row.target) === row && card.isConnected) counts[row.reason]++;
    }
    respond({preview,dynamic,personal,hasShelf:!!document.getElementById('jk-shelf'),counts,preferred:JKRank.count()});
  });
  chrome.storage.local.get(JKSettings.defaults).then(apply,() => apply(JKSettings.defaults));
})();
