(() => {
  'use strict';
  const defaults = Object.freeze({
    durationEnabled: true, minutes: 10, hideUnknown: false, hideHot: true, qualityEnabled: true, showQuick: true,
    promptText: '', promptEnabled: true, activeQuery: ''
  });
  const maxMinutes = 1440;
  function normalize(values = {}) {
    const result = { ...defaults };
    for (const key of Object.keys(defaults)) {
      if (typeof defaults[key] === 'boolean' && typeof values[key] === 'boolean') result[key] = values[key];
    }
    if (Number.isFinite(values.minutes)) {
      result.minutes = Math.max(1, Math.min(maxMinutes, Math.round(values.minutes)));
    }
    if (typeof values.promptText === 'string') result.promptText = values.promptText.slice(0,300);
    if (typeof values.activeQuery === 'string') result.activeQuery = values.activeQuery.slice(0,200);
    return result;
  }
  // 仅在提示词明确指定时长时替代原门槛；手动值保留在本地，不改写。
  function plan(values) {
    const p = values.promptEnabled && values.promptText?.trim() ? JKPrompt.parse(values.promptText) : null;
    const pref = p?.include.length ? JKInterest.compile(values.promptText,p) : null;
    // 仅把面板明示的正向词交给站内搜索。不同主题、不同形式分开检索。
    const queries = [];
    for (const group of pref?.groups || []) {
      for (const kind of group.names.length ? group.names : ['']) {
        const term=[group.topic,kind].filter(Boolean).join(' ').replace(/[\s\u0000-\u001f]+/g,' ').trim().slice(0,60);
        if (term && !queries.includes(term) && queries.length<3) queries.push(term);
      }
    }
    const key=queries.join('\n');
    const boost = !!pref?.boost;
    const negatives = p?.exclude.length ? {include:[],exclude:p.exclude} : null;
    const range = !!p?.active && (p.min != null || p.max != null);
    const time = !range ? '' : p.min != null && p.max != null
      ? p.min + '–' + p.max + ' 分钟'
      : (p.min != null ? '≥' + p.min : '≤' + p.max) + ' 分钟';
    const words = !!p?.active && !!(p.include.length || p.exclude.length);
    return {p, range, time, words, pref, boost, negatives, queries, key, fetchMore:!!key && values.activeQuery===key, active:!!p?.active, effective:range
      ? {...values, durationEnabled:true, minutes:p.min ?? 0}
      : values};
  }
  globalThis.JKSettings = Object.freeze({ defaults, maxMinutes, normalize, plan });
})();
