(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const checkboxes = [...document.querySelectorAll('input[type=checkbox]')];
  const presets = [...document.querySelectorAll('[data-time]')];
  const editor = JKEditor.create($('promptEditor'));
  function choosePrompt(open) {
    if (!open) editor.flush();
    $('promptPage').hidden=!open;
    document.querySelector('.clock').hidden=open;
    document.querySelector('.options').hidden=open;
    $('basicTab').setAttribute('aria-pressed',String(!open));
    $('promptTab').setAttribute('aria-pressed',String(open));
    if (open) editor.focus();
  }
  $('basicTab').onclick=()=>choosePrompt(false);
  $('promptTab').onclick=()=>choosePrompt(true);
  window.addEventListener('pagehide',()=>editor.flush());
  const input = $('minutes');
  const max = JKSettings.maxMinutes;
  let prefs = {...JKSettings.defaults};
  let tabId, updateTimer, inputTimer, revision = 0, preview = false;
  const status = (message, kind='') => {
    $('saved').textContent = message;
    $('saved').className = kind;
  };
  function render(keepTyped=false) {
    for (const box of checkboxes) box.checked = prefs[box.id];
    editor.sync(prefs);
    const current=JKSettings.plan(prefs);
    $('activeDot').hidden=!current.active;
    $('override').textContent=current.time;
    $('override').hidden=$('overrideHint').hidden=!current.range;
    $('time-title').textContent=current.range?'提示词时长':'最短视频时长';
    $('durationEnabled').hidden=$('time-controls').hidden=current.range;
    $('hideUnknown').disabled=!prefs.durationEnabled && !current.range;
    if (!keepTyped) input.value = String(prefs.minutes);
    input.style.width = (Math.max(1, Math.min(4, input.value.length)) + 0.26) + 'ch';
    $('time-controls').disabled = !prefs.durationEnabled;
    $('minus').disabled = prefs.minutes <= 1;
    $('plus').disabled = prefs.minutes >= max;
    for (const b of presets) b.setAttribute('aria-pressed', String(+b.dataset.time === prefs.minutes));
  }

  async function pageInfo(message = {type:'jk:status'}) {
    if (!Number.isInteger(tabId)) return;
    try {
      const result = await chrome.tabs.sendMessage(tabId, message);
      if (!result?.counts) throw new Error();
      const {short, unknown, quality, prompt=0} = result.counts;
      const total = short + unknown + quality + prompt;
      preview = result.preview;
      $('summary').hidden = result.dynamic || result.personal || (!total && !prefs.durationEnabled && !prefs.qualityEnabled && !JKSettings.plan(prefs).active);
      $('stat').textContent = preview ? '本页暂时显示全部视频' : JKSettings.plan(prefs).boost ?
        '本页优先 '+ (result.preferred || 0)+' 个 · 隐藏 '+total+' 个' : '本页已隐藏 ' + total + ' 个视频';
      $('stat').title = '时长不足 ' + short + ' 个，时长未知 ' + unknown + ' 个，疑似低质 ' + quality + ' 个，提示词 ' + prompt + ' 个';
      $('preview').hidden = !total && !result.preferred && !result.hasShelf && !preview;
      $('preview').textContent = preview ? '恢复筛选' : (result.preferred || result.hasShelf) ? '查看原页' : '暂时显示';
    } catch {
      $('summary').hidden = true;
    }
  }
  async function save(patch, keepTyped=false) {
    clearTimeout(inputTimer);
    inputTimer = 0;
    prefs = JKSettings.normalize({...prefs, ...patch});
    const id = ++revision;
    render(keepTyped);
    status('保存中');
    try {
      await chrome.storage.local.set(Object.fromEntries(Object.keys(patch).map(k => [k,prefs[k]])));
      if (id !== revision) return;
      status('已保存','ok');
      clearTimeout(updateTimer);
      updateTimer = setTimeout(() => pageInfo(), 80);
    } catch {
      if (id === revision) status('保存失败','error');
    }
  }

  for (const box of checkboxes) box.addEventListener('change', () => save({[box.id]:box.checked}));
  for (const b of presets) {
    b.setAttribute('aria-label', b.dataset.time + ' 分钟');
    b.addEventListener('click', () => save({minutes:+b.dataset.time}));
  }
  $('minus').onclick = () => save({minutes:prefs.minutes - 1});
  $('plus').onclick = () => save({minutes:prefs.minutes + 1});
  $('reset').onclick = () => save(JKSettings.defaults);
  $('preview').onclick = () => pageInfo({type:'jk:preview', on:!preview});
  input.onfocus = () => input.select();
  input.onkeydown = e => {
    if (e.key === 'Enter') input.blur();
    if (['e','E','-','+','.'].includes(e.key)) e.preventDefault();
  };
  function submitMinutes() {
    clearTimeout(inputTimer);
    inputTimer = 0;
    if (input.value && input.valueAsNumber !== prefs.minutes) save({minutes:input.valueAsNumber});
    else { render(); if ($('saved').textContent === '编辑中') status('已保存','ok'); }
  }
  input.oninput = () => {
    clearTimeout(inputTimer);
    inputTimer = 0;
    render(true);
    if (input.value && input.validity.valid) {
      status('编辑中');
      inputTimer = setTimeout(() => save({minutes:input.valueAsNumber},true),180);
    }
  };
  input.onblur = submitMinutes;
  window.addEventListener('pagehide', () => { if (inputTimer) submitMinutes(); });
  chrome.storage.onChanged.addListener((diff,area) => {
    if (area !== 'local') return;
    const next = {...prefs};
    for (const [key,change] of Object.entries(diff)) {
      if (Object.hasOwn(prefs,key)) next[key] = change.newValue;
    }
    const current = JKSettings.normalize(next);
    if (Object.keys(current).some(key => prefs[key] !== current[key])) {
      prefs = current;
      render(Boolean(inputTimer));
      clearTimeout(updateTimer);
      updateTimer=setTimeout(()=>pageInfo(),150);
    }
  });

  const start = revision;
  chrome.storage.local.get(JKSettings.defaults).then(values => {
    if (revision === start) {
      prefs = JKSettings.normalize(values);
      render();
      status('已保存','ok');
    }
  }).catch(() => status('读取失败','error'));
  chrome.tabs.query({active:true, currentWindow:true}).then(([active]) => {
    tabId = active?.id;
    pageInfo();
  }).catch(() => {});
})();
