(() => {
  'use strict';

  function durationSeconds(value) {
    if (typeof value !== 'string') return null;
    const normalized = value.trim().replace(/：/g, ':').replace(/\s+/g, '')
      .replace(/^(?:总?时长|视频时长)[:：]?/, '').split('/').pop();
    const clock = normalized.match(/^(?:(\d{1,3}):)?(\d{1,4}):([0-5]\d)$/);
    if (clock) {
      const [,h,m,s] = clock;
      if (h != null && (+m > 59 || m.length > 2)) return null;
      return ((+h || 0) * 3600 + +m * 60 + +s) || null;
    }
    const cn = normalized.match(/^(?:(\d{1,3})(?:小时|时))?(?:(\d{1,4})分(?:钟)?)?(?:(\d{1,2})秒)?$/);
    if (!cn) return null;
    return ((+cn[1] || 0) * 3600 + (+cn[2] || 0) * 60 + (+cn[3] || 0)) || null;
  }

  function isDynamic({ hostname, pathname }) {
    return hostname === 't.bilibili.com' ||
      /^\/(?:opus|dynamic|v\/dynamic|v\/topic\/detail|space\/dynamic)(?:\/|$)/i.test(pathname) ||
      (hostname === 'space.bilibili.com' && /^\/\d+\/(?:dynamic|opus|upload\/opus)(?:\/|$)/i.test(pathname));
  }

  function isPersonal({hostname,pathname}) {
    return hostname === 'space.bilibili.com' ||
      /^(?:www\.)?bilibili\.com$/.test(hostname) &&
      /^\/(?:space|favlist|fav|favorite|favorites|history|account|watchlater|medialist|list)(?:\/|$)/i.test(pathname);
  }

  function decide(info, settings, evaluate = BiliFilterQuality.evaluate) {
    if (settings.durationEnabled) {
      if (info.duration == null && settings.hideUnknown) return 'unknown';
      if (info.duration != null && info.duration < settings.minutes * 60) return 'short';
    }
    if (settings.qualityEnabled && evaluate(info).matched) return 'quality';
    return '';
  }
  globalThis.JKRules = Object.freeze({durationSeconds, isDynamic, isPersonal, decide});
})();
