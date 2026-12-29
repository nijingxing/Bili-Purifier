(() => {
  'use strict';

  const columns = 5;
  const batchSize = columns * 2;
  const css = /* css */ `
    :host {
      all: initial;
      display: block;
      grid-column: 1 / -1;
      min-width: 0;
      font: 14px/1.5 "PingFang SC", "Microsoft YaHei", sans-serif;
      --jk-fg: var(--text1, #18191c);
      --jk-dim: var(--text2, #61666d);
      --jk-line: var(--line_regular, #e3e5e7);
      --jk-bg: var(--bg1, #fff);
      --jk-soft: var(--graph_bg_regular, #f1f2f3);
      --jk-pink: #d43468;
    }
    @media (prefers-color-scheme: dark) {
      :host {
        --jk-fg: var(--text1, #f0f1f3);
        --jk-dim: var(--text2, #b0b5bd);
        --jk-line: var(--line_regular, #444750);
        --jk-bg: var(--bg1, #1b1c20);
        --jk-soft: var(--graph_bg_regular, #303238);
        --jk-pink: var(--brand_pink, #ff86a8);
      }
    }
    * { box-sizing: border-box; min-width: 0; }
    section {
      margin: 0 0 20px;
      padding: 6px 0 18px;
      background: var(--jk-bg);
      color: var(--jk-fg);
      border-bottom: 1px solid var(--jk-line);
    }
    header, nav, .info { display: flex; align-items: center; gap: 8px; }
    header { flex-wrap: wrap; gap: 10px; margin-bottom: 12px; }
    .info { flex: 1 1 250px; gap: 12px; }
    h2 { margin: 0; font-size: 19px; line-height: 1.4; flex: none; }
    h2::before {
      content: ""; display: inline-block; width: 4px; height: 16px; margin-right: 8px;
      border-radius: 2px; background: #fb7299; vertical-align: -1px;
    }
    .source, .author, .message {
      font-size: 13px; color: var(--jk-dim); overflow: hidden;
      text-overflow: ellipsis; white-space: nowrap;
    }
    nav { flex-wrap: wrap; }
    button {
      appearance: none; cursor: pointer; font: inherit; font-size: 13px;
      color: inherit; background: transparent; border: 1px solid var(--jk-line);
      height: 30px; padding: 0 12px; border-radius: 7px;
    }
    #disable { color: var(--jk-dim); border-color: transparent; padding: 0 6px; }
    #next, #retry { background: #ef56811a; border-color: transparent; color: var(--jk-pink); }
    button:disabled { cursor: default; opacity: .48; }
    button:enabled:hover, #disable:hover, #next:enabled:hover, #retry:hover {
      background: var(--jk-soft); color: var(--jk-pink);
    }
    :focus-visible { outline: 2px solid #00aeec; outline-offset: -2px; }
    .message { margin: 0; line-height: 26px; white-space: normal; overflow-wrap: anywhere; }
    .message + .grid { margin-top: 8px; }
    .grid {
      display: grid; grid-template-columns: repeat(${columns}, minmax(120px, 1fr));
      gap: 20px clamp(12px, 1.35vw, 24px); overflow-x: auto;
    }
    .jk-video { display: block; color: inherit; text-decoration: none; border-radius: 8px; }
    .cover {
      display: block; position: relative; aspect-ratio: 16 / 9;
      background: var(--jk-soft); border-radius: 8px; overflow: hidden;
    }
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .duration {
      position: absolute; bottom: 6px; right: 7px; background: #000a;
      font: 12px/18px system-ui, sans-serif; font-variant-numeric: tabular-nums;
      border-radius: 4px; padding: 0 5px; color: white;
    }
    .title {
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
      overflow: hidden; overflow-wrap: anywhere; margin: 8px 0 4px;
      font-weight: 500; line-height: 1.5;
    }
    .jk-video:hover .title { color: var(--brand_blue, #00aeec); }
    .author { display: block; }
    .author::before {
      content: "UP"; margin-right: 5px; font: bold 10px/1.2 system-ui, sans-serif;
      border: 1px solid; border-radius: 3px; padding: 0 2px;
    }
    @media (min-width: 1560px) { .title { font-size: 15px; } }
  `;

  let host, shadow, grid, section;

  function capacity() {
    return batchSize;
  }

  function element(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function coverUrl(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && url.hostname.endsWith('.hdslb.com') &&
          !url.username && !url.password && !url.port) return url.href;
    } catch { /* A missing or invalid cover should not hide the video. */ }
    return '';
  }

  function formatTime(duration) {
    const seconds = Math.floor(Number(duration));
    if (!Number.isFinite(seconds) || seconds <= 0) return '';
    const pad = n => String(n).padStart(2, '0');
    const hours = Math.floor(seconds / 3600);
    return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
  }

  function videoCard(item) {
    const link = element('a', 'jk-video');
    link.href = 'https://www.bilibili.com/video/' + item.bvid + '/';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.title = item.title;

    const cover = element('span', 'cover');
    const src = coverUrl(item.pic);
    if (src) {
      const image = element('img');
      image.alt = '';
      image.decoding = 'async';
      image.loading = 'lazy';
      image.referrerPolicy = 'no-referrer';
      image.addEventListener('error', () => image.remove(), { once: true });
      image.src = src;
      cover.append(image);
    }
    const time = formatTime(item.duration);
    if (time) cover.append(element('span', 'duration', time));
    link.append(cover, element('span', 'title', item.title));
    if (item.author) link.append(element('span', 'author', item.author));
    return link;
  }

  // Match the grid's inner edges, including the gutters on wide screens.
  function align() {
    if (!host?.isConnected || !grid?.isConnected) return;
    const outer = host.getBoundingClientRect();
    const inner = grid.getBoundingClientRect();
    const style = getComputedStyle(grid);
    section.style.marginLeft = Math.max(0, inner.left - outer.left + parseFloat(style.paddingLeft)) + 'px';
    section.style.marginRight = Math.max(0, outer.right - inner.right + parseFloat(style.paddingRight)) + 'px';
  }

  function remove() {
    window.removeEventListener('resize', align);
    host?.remove();
    host = shadow = grid = section = null;
  }

  function render(anchor, model, actions) {
    if (!anchor?.isConnected) return remove();
    // Keep the site's floating refresh button anchored to its original grid.
    const before = anchor.parentElement?.matches('.recommended-container_floor-aside')
      ? anchor.parentElement : anchor;
    if (!host) {
      host = element('div');
      host.id = 'jk-shelf';
      shadow = host.attachShadow({ mode: 'open' });
      section = element('section');
      section.setAttribute('aria-label', '净看推荐');
      shadow.append(element('style', '', css), section);
      window.addEventListener('resize', align, { passive: true });
    }
    const moved = host.nextElementSibling !== before || grid !== anchor;
    grid = anchor;
    if (moved) {
      before.before(host);
      align();
    }

    const { state, query, message, canPrev, canNext } = model;
    const focused = shadow.activeElement?.id;
    if (host.dataset.state !== state) host.dataset.state = state;
    section.setAttribute('aria-busy', String(state === 'loading'));
    const header = element('header');
    const info = element('div', 'info');
    const source = element('span', 'source', 'B 站搜索' + (query ? ' · ' + query : ''));
    source.title = source.textContent;
    info.append(element('h2', '', '净看推荐'), source);
    const nav = element('nav');
    nav.setAttribute('aria-label', '净看推荐操作');
    function addButton(id, label, enabled = true) {
      const button = element('button', '', label);
      button.id = id;
      button.type = 'button';
      button.disabled = !enabled;
      button.addEventListener('click', event => {
        if (event.isTrusted && button.isConnected && !button.disabled) actions[id]();
      });
      nav.append(button);
    }
    if (state === 'ready' || model.items?.length || canPrev || canNext) {
      addButton('prev', '上一批', !!canPrev && state !== 'loading');
      addButton('next', state === 'loading' ? '加载中…' : '换一批', !!canNext && state !== 'loading');
    }
    if (state === 'empty' || state === 'error') {
      addButton('retry', '重试');
      addButton('search', '去搜索');
    }
    addButton('disable', '停用推荐');
    header.append(info, nav);

    const body = document.createDocumentFragment();
    body.append(header);
    const status = message || ({
      loading: '正在从 B 站搜索视频…',
      empty: '没有找到符合条件的视频。',
      error: '搜索失败，请稍后重试。'
    })[state];
    if (status && !(state==='loading' && model.items?.length)) {
      const note = element('p', 'message', status);
      note.setAttribute('role', 'status');
      body.append(note);
    }
    const items = (model.items || []).filter(item => /^BV[a-zA-Z0-9]{10}$/.test(item.bvid)).slice(0, batchSize);
    const existing = state==='loading' && section.querySelector('.grid');
    if (existing && items.length) {
      // 换批时保留原卡片，避免加载期间下方的首页内容跳动。
      const oldHeader=section.querySelector('header');
      oldHeader.replaceWith(header);
      return;
    }
    if (items.length) {
      const row = element('div', 'grid');
      for (const item of items) row.append(videoCard(item));
      body.append(row);
    }
    section.replaceChildren(body);
    if (focused) shadow.getElementById(focused)?.focus({ preventScroll: true });
  }

  globalThis.JKShelf = Object.freeze({ render, remove, capacity });
})();

