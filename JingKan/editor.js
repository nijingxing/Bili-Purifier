(() => {
  'use strict';

  // 两个入口共用控件。站内输入框使用封闭的 Shadow DOM，不把输入写到页面属性或 URL。
  function create(host, embedded = false) {
    const root = host.attachShadow({mode:embedded ? 'closed':'open'});
    function add(parent,tag,id='',text='') {
      const el=document.createElement(tag);
      if (id) el.id=id;
      if (tag==='button') el.type='button';
      if (text) el.textContent=text;
      parent.append(el);
      return el;
    }
    add(root,'style','',`
      :host{display:block;color:var(--ink,#202537);font:13px/1.5 "Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;--tone:var(--pink,#cd235a)}
      *{box-sizing:border-box}
      [hidden]{display:none!important}
      #head,#toggle,.actions,#actions{display:flex;align-items:center;justify-content:space-between;gap:7px}
      #head{font-size:14px;font-weight:600}
      #toggle,#actions,p,#parsed{color:var(--muted,#646f83);font-size:12px;font-weight:400}
      input,textarea,button{font:inherit;color:inherit;margin:0;border:none;background:none;padding:0}
      label,input,button{cursor:pointer}
      input{appearance:none;width:34px;height:20px;padding:3px;border-radius:20px;background:var(--off,#bac1d0)}
      input:disabled{cursor:default;opacity:.65}
      input::after{content:"";display:block;width:14px;height:14px;border-radius:50%;background:white}
      input:checked{background:var(--brand,#f4477a)}
      input:checked::after{transform:translateX(14px)}
      textarea{display:block;margin:10px 0 6px;padding:9px 10px;background:var(--soft,#f3f5fa);border:1px solid var(--line,#e4e7f0);border-radius:10px;width:100%;resize:none;line-height:1.65;min-height:78px}
      textarea::placeholder{color:var(--muted,#646f83);opacity:.9}
      textarea:focus{outline:0;border-color:var(--brand,#f4477a)}
      input:focus-visible,button:focus-visible{outline:2px solid var(--tone);outline-offset:2px}
      button{color:var(--tone);font-weight:600}
      button:hover{text-decoration:underline}
      #discover{display:flex;justify-content:space-between;align-items:center;margin-top:10px;border-top:1px solid var(--line,#e4e7f0);padding-top:10px;font-weight:600}
      #disclose{margin-top:5px;overflow-wrap:anywhere;line-height:1.55}
      #findMore{display:block;width:100%;padding:7px 10px;margin-top:9px;background:var(--tint,#fff0f5);border-radius:9px;font-size:12px;text-align:center;overflow-wrap:anywhere}
      #parsed{display:grid;gap:5px;margin-top:10px;background:var(--soft,#f3f5fa);padding:9px 10px;border-radius:10px;max-height:125px;overflow:auto}
      #parsed>div{display:grid;grid-template-columns:50px 1fr;align-items:baseline;gap:8px}
      #parsed strong{font-weight:500}
      #parsed span{color:var(--ink,#202537);overflow-wrap:anywhere}
      #parsed .warn span,#parsed .warn strong{color:var(--tone)}
      p{margin:10px 0 0;line-height:1.65}
      @media(prefers-color-scheme:dark){:host{--ink:#f5f6fb;--tone:#ff83a7}}
    `);
    const head=add(root,'div','head');
    const title=add(head,'label','','想看什么？');
    title.htmlFor='promptText';
    const control=add(head,'label','toggle');
    const state=add(control,'span','','启用');
    const enabled=add(control,'input','promptEnabled');
    enabled.type='checkbox';
    enabled.setAttribute('role','switch');
    enabled.setAttribute('aria-label','启用提示词筛选');
    const area=add(root,'textarea','promptText');
    area.placeholder='我想看…，排除…，至少…分钟';
    area.maxLength=300;
    area.rows=3;
    area.autocomplete='off';
    area.spellcheck=false;
    area.setAttribute('aria-describedby','explain');
    const line=add(root,'div','actions');
    const note=add(line,'span','note','本地解析 · 自动生效');
    note.setAttribute('role','status');
    const action=add(line,'button','action','清空');
    const preview=add(root,'div','parsed');
    preview.setAttribute('aria-live','polite');
    const explain=add(root,'p','explain','匹配标题、UP 主和可见简介。用“或”选多个主题，用“排除”去掉不想看的内容。');
    const discover=add(root,'label','discover','首页主动推荐');
    const active=add(discover,'input','activeSearch');
    active.type='checkbox';
    active.setAttribute('role','switch');
    active.setAttribute('aria-describedby','disclose');
    const disclose=add(root,'p','disclose');
    const more=add(root,'button','findMore');
    let query='',key='';
    active.onchange=async e=>{
      if (!e.isTrusted || composing || !key) return paint();
      const next=active.checked?key:'';
      flush();
      try {
        await chrome.storage.local.set({activeQuery:next});
      } catch {
        paint();
        stamp('保存失败，请刷新重试');
      }
    };
    more.onclick=e=>{
      if (!e.isTrusted || !query) return;
      flush();
      const url=new URL('https://search.bilibili.com/all');
      url.searchParams.set('keyword',query);
      window.open(url.href,'_blank','noopener,noreferrer');
    };
    let saved='',savedOn=true,pending=false,composing=false,serial=0,timer=0;
    let draftOn=true;
    let settings=JKSettings.defaults;
    function stamp(message) {
      note.textContent=message;
    }
    function paint() {
      const text=area.value;
      const has=!!text.trim();
      const plan=JKSettings.plan({promptText:text,promptEnabled:true});
      const p=plan.p;
      const on=has && draftOn;
      state.textContent=!has ? '启用' : on?'已开启':'已暂停';
      enabled.checked=on;
      enabled.disabled=!has;
      action.hidden=!has;
      preview.replaceChildren();
      function row(label,value,bad=false) {
        const r=add(preview,'div');
        if (bad) r.className='warn';
        add(r,'strong','',label);
        add(r,'span','',value);
      }
      if (plan.boost) row('优先展示',plan.pref.label);
      else if (plan.pref?.label) row('只看',plan.pref.label);
      if (p?.exclude.length) row('排除',p.exclude.join('、'));
      if (plan.range) row('时长',plan.time);
      if (p) for (const item of p.warnings) row('提示',item,true);
      if (p && !p.active && !p.warnings.length) row('提示','未识别条件，保留原筛选。',true);
      preview.hidden=!preview.childElementCount;
      query=on && plan.pref?.query ? plan.pref.query : '';
      key=on?plan.key:'';
      active.disabled=!key;
      active.checked=!!key && settings.activeQuery===key;
      disclose.textContent=key?
        '开启后向 B 站搜索「'+plan.queries.join('」「')+'」，在首页补充视频。更换关键词后需重新开启。'
        :'启用含主题的提示词后可开启。默认仅在本地筛选。';
      more.hidden=!query;
      more.textContent=query?'去 B 站搜「'+query+'」 ↗':'';
      explain.textContent=!has?'“想看”优先展示，“只看”隐藏其他主题。还可写“排除考研，至少15分钟”。'
        :!draftOn?'提示词已暂停，文字会保留。其他开关照常生效。'
        :(plan.boost?'首页和搜索页优先展示匹配项，保留其他主题。'
          :'动态和个人空间免筛选。')+(plan.range?'暂停后恢复'+(settings.durationEnabled?'最短 '+settings.minutes+' 分钟。':'不限时长。'):'');
    }
    function flush() {
      clearTimeout(timer);
      if (!pending || composing) return;
      pending=false;
      const text=area.value;
      const on=text.trim()?draftOn:true;
      const id=++serial;
      if (text===saved && on===savedOn) { stamp('本地解析 · 已保存'); return; }
      const before=saved, beforeOn=savedOn;
      saved=text; savedOn=on;
      stamp('保存中');
      try {
        const patch={promptText:text,promptEnabled:on};
        if (!on || !key || key!==settings.activeQuery) patch.activeQuery='';
        chrome.storage.local.set(patch).then(()=>{
          if (id===serial && !pending) stamp('本地解析 · 已保存');
        },failed);
      } catch { failed(); }
      function failed() {
        if (id!==serial) return;
        saved=before; savedOn=beforeOn;
        pending=true;
        stamp('保存失败，请刷新重试');
      }
    }
    function edited(immediate=false) {
      if (!saved.trim() || !area.value.trim()) draftOn=true;
      pending=true;
      clearTimeout(timer);
      paint();
      if (immediate) flush();
      else {
        stamp('正在编辑');
        timer=setTimeout(flush,320);
      }
    }
    area.addEventListener('compositionstart',()=>{ composing=true;clearTimeout(timer); });
    area.addEventListener('compositionend',()=>{ composing=false;edited(); });
    area.oninput=e=>{ if (!composing && !e.isComposing) edited(); };
    area.onblur=flush;
    area.onkeydown=e=>{
      if (e.key==='Enter' && !e.shiftKey && !composing && !e.isComposing) {
        e.preventDefault();
        flush();
      }
    };
    enabled.onchange=()=>{
      draftOn=enabled.checked;
      pending=true;
      paint();
      flush();
    };
    action.onclick=()=>{
      area.value='';
      draftOn=true;
      edited(true);
      area.focus({preventScroll:true});
    };
    for (const type of ['keyup','keydown','keypress','input','change','paste','copy','cut','click']) {
      root.addEventListener(type,e=>e.stopPropagation());
    }
    function sync(next) {
      settings=next;
      if (pending || composing) return;
      const text=next.promptText||'';
      const on=next.promptEnabled!==false;
      if (text!==saved || on!==savedOn) {
        serial++;
        area.value=saved=text;
        draftOn=savedOn=on;
        stamp('本地解析 · 自动生效');
      }
      paint();
    }
    paint();
    return {sync,flush,focus(){area.focus({preventScroll:true});}};
  }
  globalThis.JKEditor=Object.freeze({create});
})();
