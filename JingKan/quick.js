(() => {
  'use strict';
  const hosts = new Set(['www.bilibili.com', 'bilibili.com', 'search.bilibili.com']);
  const max = JKSettings.maxMinutes;
  let widget;

  function create() {
    const host = document.createElement('div');
    host.id = 'jk-quick';
    const root = host.attachShadow({mode:'open'});
    function add(parent, tag, id, text) {
      const el = document.createElement(tag);
      if (id) el.id = id;
      if (tag === 'button') el.type = 'button';
      if (text) el.textContent = text;
      parent.append(el);
      return el;
    }
    add(root, 'style', '', `
      :host {
        all: initial;
        --surface:#fff; --ink:#202537; --muted:#646f83; --soft:#f3f5fa; --line:#e4e7f0;
        --pink:#d2295b; --brand:#f4477a; --tint:#fff0f5; --off:#b7bfce;
        /* 首页右侧推广卡片的层级是 10001。 */
        position:fixed; z-index:10020; right:68px; bottom:clamp(122px,18vh,166px);
        font:13px/1.45 "Microsoft YaHei UI","PingFang SC",system-ui,sans-serif;
        color:var(--ink); color-scheme:light;
      }
      :host-context(body.player-fullscreen-fix),:host-context(html:fullscreen) {display:none}
      * {box-sizing:border-box}
      [hidden] {display:none!important}
      button,input {padding:0; margin:0; background:none; color:inherit; font:inherit; border:none}
      button,label,input[type=checkbox] {cursor:pointer}
      button:focus-visible,input:focus-visible {outline:2px solid var(--pink); outline-offset:2px}
      button:disabled {cursor:default; opacity:.42}
      button:enabled:hover {color:var(--pink); background:var(--tint)}
      #trigger,#panel {background:var(--surface); border:1px solid var(--line); box-shadow:0 3px 14px #172a501a}
      #trigger {display:flex; align-items:center; gap:6px; height:35px; padding:0 12px;
        white-space:nowrap; font-weight:600; border-radius:22px; font-variant-numeric:tabular-nums}
      #trigger:hover,#trigger[aria-expanded=true] {color:var(--pink); border-color:var(--brand)}
      #trigger::after {content:""; width:6px; height:6px; border:solid currentColor;
        border-width:1.5px 1.5px 0 0; transform:translateY(2px) rotate(-45deg); margin-left:2px}
      #trigger[aria-expanded=true]::after {transform:translateY(-2px) rotate(135deg)}
      #clock {position:relative; width:15px; height:15px; border:1.7px solid var(--pink); border-radius:50%}
      #clock::before {content:""; position:absolute; left:43%; top:15%; width:3px; height:4px;
        border-left:1.5px solid var(--pink); border-bottom:1.5px solid var(--pink); transform:skewY(22deg)}
      #panel {position:absolute; right:0; bottom:44px; width:min(306px,100vw - 86px); max-height:calc(100vh - clamp(122px,18vh,166px) - 58px);overflow:auto; overscroll-behavior:contain;scrollbar-width:thin;
        padding:15px; border-radius:16px; box-shadow:0 6px 24px #172a501f}
      label,#stepper {display:flex; align-items:center; justify-content:space-between}
      label {font-size:14px; font-weight:600}
      .switch {appearance:none; border-radius:20px; width:34px; height:20px; padding:3px; background:var(--off)}
      .switch::after {content:""; display:block; width:14px; height:14px; border-radius:50%; background:white}
      .switch:checked {background:var(--brand)}
      .switch:checked::after {transform:translateX(14px)}
      #stepper {margin:12px 0; color:var(--muted)}
      #stepper button {height:31px; width:31px; background:var(--soft); border-radius:50%; font:20px/1 system-ui}
      #minutes {width:4.5ch; text-align:center; font:700 27px/1.3 "Segoe UI",system-ui,sans-serif;
        border-radius:5px; color:var(--ink); appearance:textfield; font-variant-numeric:tabular-nums}
      #minutes::-webkit-inner-spin-button,#minutes::-webkit-outer-spin-button {appearance:none; margin:0}
      #presets {display:grid; grid-template-columns:repeat(6,1fr); gap:5px}
      #presets button {background:var(--soft); font:600 13px "Segoe UI",system-ui,sans-serif; border-radius:7px; height:29px}
      #presets button[aria-pressed=true],#panel button:enabled:hover {color:var(--pink); background:var(--tint)}
      #presets button[aria-pressed=true] {box-shadow:inset 0 0 0 1px var(--brand)}
      #status {color:var(--muted); font-size:12px; margin-top:11px}
      #qualityRow,#editPrompt{margin-top:12px;border-top:1px solid var(--line);padding-top:12px}
      #editPrompt{display:flex;align-items:center;gap:9px;width:100%;font-size:14px;font-weight:600}
      #editPrompt:enabled:hover{background:none}
      #editPrompt span{margin-left:auto;font-size:12px;color:var(--muted);font-weight:400}
      #editPrompt[aria-expanded=true] span,#editPrompt.active span{color:var(--pink)}
      #editPrompt::after{content:"";width:6px;height:6px;transform:rotate(135deg);border:solid currentColor;border-width:1.5px 1.5px 0 0;margin:0 5px 3px 0}
      #editPrompt[aria-expanded=true]::after{transform:rotate(-45deg);margin-bottom:-2px}
      #editor{display:block;margin-top:12px;padding-top:12px;border-top:1px solid var(--line)}
      #trigger.has-prompt #summary::after{content:" · 提示词";font-size:12px;color:var(--pink)}
      #limit{color:var(--pink);font-weight:600;font-size:13px}
      @media(prefers-color-scheme:dark) {
        :host {color-scheme:dark; --surface:#242731; --ink:#f5f6fb; --muted:#b1b7c5; --soft:#343844;
          --line:#444857; --pink:#ff83a7; --tint:#442537; --off:#656a76}
      }
      @media(max-width:380px) {
        :host {right:50px}
        #panel {width:min(252px,100vw - 60px); padding:12px}
        #presets {gap:3px}
      }
      @media(max-height:645px) {
        :host {bottom:14px}
        #panel {max-height:calc(100vh - 68px); overflow:auto}
      }
    `);

    const trigger = add(root,'button','trigger');
    trigger.title = '净看 · 时长、低质视频过滤与提示词';
    trigger.setAttribute('aria-controls','panel');
    trigger.setAttribute('aria-expanded','false');
    add(trigger,'span','clock').setAttribute('aria-hidden','true');
    const summary = add(trigger,'span','summary');
    const panel = add(root,'section','panel');
    panel.hidden = true;
    panel.setAttribute('aria-label','净看视频筛选');
    const label = add(panel,'label','','最短视频时长');
    const enabled = add(label,'input','enabled');
    enabled.type = 'checkbox';
    enabled.className='switch';
    const limit=add(label,'span','limit');
    limit.hidden=true;
    enabled.setAttribute('role','switch');
    const stepper = add(panel,'div','stepper');
    const minus = add(stepper,'button','minus','−');
    minus.setAttribute('aria-label','减少一分钟');
    const value = add(stepper,'span');
    const input = add(value,'input','minutes');
    Object.assign(input,{type:'number', min:'1', max:String(max), step:'1', inputMode:'numeric'});
    input.setAttribute('aria-label','最短时长，单位为分钟');
    add(value,'span','',' 分钟');
    const plus = add(stepper,'button','plus','+');
    plus.setAttribute('aria-label','增加一分钟');
    const presets = add(panel,'div','presets');
    for (const time of [3,5,10,15,30,60]) {
      const option = add(presets,'button','',String(time));
      option.dataset.time = String(time);
      option.setAttribute('aria-label',time + ' 分钟');
      option.onclick = () => save(time,true);
    }
    const status = add(panel,'div','status');
    status.setAttribute('role','status');
    const qualityRow=add(panel,'label','qualityRow','过滤疑似低质视频');
    const quality=add(qualityRow,'input','qualityEnabled');
    quality.type='checkbox';
    quality.className='switch';
    quality.setAttribute('role','switch');
    quality.addEventListener('change',async e=>{
      if (!e.isTrusted) { quality.checked=lastSettings.qualityEnabled; return; }
      const next=quality.checked;
      try {
        await chrome.storage.local.set({qualityEnabled:next});
      } catch {
        quality.checked=lastSettings.qualityEnabled;
        status.textContent='保存失败，请刷新页面重试';
      }
    });
    const editPrompt=add(panel,'button','editPrompt','提示词筛选');
    const badge=add(editPrompt,'span','badge','设置');
    editPrompt.setAttribute('aria-controls','editor');
    editPrompt.setAttribute('aria-expanded','false');
    const holder=add(panel,'div','editor');
    holder.hidden=true;
    let editor, lastSettings=JKSettings.defaults, plan=JKSettings.plan(lastSettings);
    function collapse() {
      editor?.flush();
      holder.hidden=true;
      editPrompt.setAttribute('aria-expanded','false');
    }
    editPrompt.onclick=e=>{
      if (!e.isTrusted) return;
      if (!holder.hidden) { collapse(); return; }
      if (!editor) editor=JKEditor.create(holder,true);
      editor.sync(lastSettings);
      holder.hidden=false;
      editPrompt.setAttribute('aria-expanded','true');
      editor.focus();
      panel.scrollTop=panel.scrollHeight;
    };
    let minutes, active, version = 0;
    let listeners;
    const hint = () => plan.range ? '时长由提示词指定，暂停后恢复手动设置' :
      active ? '按回车保存，动态和空间除外' : '调整分钟数即可开启筛选';
    function controls() {
      summary.textContent=plan.range ? plan.time : (active?'≥'+minutes+' 分钟':'时长不限');
      label.firstChild.nodeValue=plan.range?'提示词时长':'最短视频时长';
      limit.hidden=!plan.range;
      limit.textContent=plan.time;
      enabled.hidden=stepper.hidden=presets.hidden=plan.range;
      trigger.classList.toggle('has-prompt',plan.active);
      badge.textContent=plan.boost?'优先展示':plan.active?'生效中':lastSettings.promptText.trim()?
        (lastSettings.promptEnabled?'待调整':'已暂停'):'设置';
      editPrompt.classList.toggle('active',plan.active);
      status.textContent=hint();
    }
    function render(n, on) {
      minutes = n;
      active = on;
      controls();
      enabled.checked = on;
      input.value = String(n);
      minus.disabled = n <= 1;
      plus.disabled = n >= max;
      for (const btn of presets.children) btn.setAttribute('aria-pressed',String(on && +btn.dataset.time === n));
      status.textContent = hint();
    }
    async function save(n, on) {
      const previous = [minutes,active];
      const rev = ++version;
      render(n,on);
      try {
        await chrome.storage.local.set({minutes:n,durationEnabled:on});
        if (rev === version) status.textContent = on ? '已保存，动态和空间除外' : hint();
      } catch {
        if (rev !== version) return;
        render(...previous);
        status.textContent = '保存失败，请刷新页面后重试';
      }
    }
    function commit() {
      if (plan.range) return;
      if (input.value === String(minutes)) return;
      if (!input.value || !input.validity.valid) {
        input.value = String(minutes);
        status.textContent = '请输入 1 到 ' + max + ' 的整数';
        return;
      }
      save(input.valueAsNumber,true);
    }
    function close() {
      collapse();
      listeners?.abort();
      listeners = null;
      panel.hidden = true;
      trigger.setAttribute('aria-expanded','false');
    }
    function open() {
      panel.hidden = false;
      panel.scrollTop=0;
      trigger.setAttribute('aria-expanded','true');
      status.textContent = hint();
      listeners = new AbortController();
      const opts = {capture:true, signal:listeners.signal};
      document.addEventListener('pointerdown',e => {
        if (!e.composedPath().includes(host)) {commit();close();}
      },opts);
      document.addEventListener('keydown',e => {
        if (e.key !== 'Escape' || e.isComposing) return;
        e.stopPropagation();
        input.value = String(minutes);
        close();
        trigger.focus({preventScroll:true});
      },opts);
    }
    trigger.onclick = () => {
      if (panel.hidden) open();
      else {commit();close();}
    };
    enabled.onchange = e => e.isTrusted ? save(minutes,enabled.checked) : render(minutes,active);
    minus.onclick = () => save(Math.max(1,minutes-1),true);
    plus.onclick = () => save(Math.min(max,minutes+1),true);
    input.onfocus = () => input.select();
    input.onblur = commit;
    input.onkeydown = e => {
      if (e.isComposing) return;
      if (e.key === 'Enter') {e.preventDefault();input.blur();}
      if (['e','E','-','+','.'].includes(e.key)) e.preventDefault();
    };
    for (const type of ['keydown','keyup','click']) root.addEventListener(type,e => e.stopPropagation());
    return {
      host,
      updateCount(n) {
        const label=n?'本页优先 '+n+' 个':'本页暂无匹配';
        if (badge.textContent!==label) badge.textContent=label;
      },
      sync(settings) {
        lastSettings=settings;
        plan=JKSettings.plan(settings);
        quality.checked=settings.qualityEnabled;
        editor?.sync(settings);
        if (minutes !== settings.minutes || active !== settings.durationEnabled) {
          version++;
          render(settings.minutes,settings.durationEnabled);
        } else controls();
      },
      remove() {close();host.remove();}
    };
  }

  function sync(settings,dynamic) {
    if (!document.body || dynamic || settings.showQuick === false || !hosts.has(location.hostname)) {
      widget?.remove();
      widget = null;
      return;
    }
    if (!widget?.host.isConnected) {
      widget?.remove();
      widget = create();
      document.body.append(widget.host);
    }
    widget.sync(settings);
  }
  globalThis.JKQuick = Object.freeze({sync, updateCount(n) { widget?.updateCount(n); }});
})();
