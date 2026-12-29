(() => {
  'use strict';

  // 只取视频卡片的公开数据，不运行网页脚本，不保留跳转链接和追踪参数。
  const entities = {amp:'&', quot:'"', apos:"'", lt:'<', gt:'>', nbsp:' '};
  function plain(s, limit) {
    return (s || '').replace(/<[^<>]{1,256}>/g,'')
      .replace(/&(amp|quot|apos|lt|gt|nbsp|#\d{1,10}|#x[\da-f]{1,8});/gi, (_,name)=>{
        if (name[0] !== '#') return entities[name.toLowerCase()];
        const n = Number(name.slice(1).replace(/^x/i,'0x'));
        return n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? String.fromCodePoint(n) : '';
      })
      .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069\s]+/g,' ').trim().slice(0,limit);
  }

  function cover(card) {
    const src = card.match(/<img\b[^<>]{0,512}?\s(?:data-)?src=["']([^"']{1,384})["']/i)?.[1] || '';
    return coverUrl(src);
  }
  function coverUrl(src) {
    if (typeof src!=='string' || src.length>384 || !/^(?:https:)?\/\/[a-z0-9-]+\.hdslb\.com\/bfs\/[a-z0-9_!@./-]+$/i.test(src) || src.includes('..')) return '';
    return src.startsWith('//') ? 'https:' + src : src;
  }

  // 后续页只内嵌了数据。还原重复使用的字面量，只读当前页 result 数组的顶层字段。
  function laterPage(html,page) {
    const data=html.match(/<script\b[^>]{0,128}>\s*window\.__pinia=\(function\(([\w$,]+)\)\{return ([\s\S]*?)<\/script>/)?.slice(1);
    if (!data) return [];
    const [params,body]=data, begin=body.lastIndexOf('}('), end=body.lastIndexOf('))');
    if (begin<0 || end<=begin) return [];
    const names=params.split(',');
    const values=JSON.parse('['+body.slice(begin+2,end).replace(/"(?:[^"\\]|\\.)*"|void 0/g,v=>v==='void 0'?'null':v)+']');
    if (names.length!==values.length || names.length>5000) return [];
    const refs=new Map(names.map((name,i)=>[name,values[i]]));
    const literal=x=>refs.has(x)?refs.get(x):x.startsWith('"')?JSON.parse(x):x;
    const section=body.slice(0,begin).split('searchTypeResponse:{searchTypeResponse:{')[1];
    const number=section?.match(/(?:^|,)page:([\w$]+),/)?.[1];
    if (!number || Number(literal(number))!==page) return [];
    const start=section.indexOf('result:[');
    if (start<0) return [];
    const videos=new Map();
    let depth=0,record,key='',previous='';
    const fields=new Set(['type','bvid','author','title','pic','duration','is_pay','is_charge_video']);
    for (const [token] of section.slice(start+8).matchAll(/"(?:[^"\\]|\\.)*"|[\w$]+|[^\s]/g)) {
      if (token===']' && !depth) break;
      if (token==='{' || token==='[') {
        if (!depth) record=Object.create(null);
        depth++;
      } else if (token==='}' || token===']') {
        if (--depth===0 && record.type==='video' && !Number(record.is_pay) && !Number(record.is_charge_video)) {
          const {bvid}=record;
          const duration=JKRules.durationSeconds(record.duration);
          const title=plain(record.title,200);
          if (/^BV[a-zA-Z0-9]{10}$/.test(bvid) && title && duration) {
            const url=coverUrl(record.pic);
            const pic=url && url+'@672w_378h_1c_!web-search-common-cover';
            videos.set(bvid,{bvid,title,author:plain(record.author,80),duration,pic});
          }
          if (videos.size>=80) break;
        }
      } else if (depth===1) {
        if (token===':') key=previous;
        else if (previous===':' && fields.has(key)) record[key]=literal(token);
      }
      previous=token;
    }
    return [...videos.values()];
  }

  function parse(html,page=1) {
    if (typeof html !== 'string' || !html || html.length > 2_000_000) return [];
    if (page>1) {
      try {
        const items=laterPage(html,page);
        if (items.length) return items;
      } catch { /* 数据格式有变时，仍可尝试读取普通卡片。 */ }
    }
    const videos = new Map();
    const markup = html.replace(/<script\b[\s\S]*?(?:<\/script\s*>|$)|<!--[\s\S]*?(?:-->|$)/gi,' ');
    const sections = markup.split(/<div\b[^<>]{0,256}?\sclass=["']bili-video-card["'][^<>]{0,256}>/i,81);
    for (let i=1; i<sections.length; i++) {
      const card = sections[i].slice(0,16000);
      const bvid = card.match(/<a\b[^<>]{0,512}?\shref=["'](?:https:)?\/\/www\.bilibili\.com\/video\/(BV[a-zA-Z0-9]{10})(?=[/"'?#])/)?.[1];
      if (!bvid || videos.has(bvid)) continue;
      const clock = card.match(/class=["']bili-video-card__stats__duration["'][^<>]{0,256}>\s*([\d:]{4,12})\s*<\/span>/)?.[1];
      const duration = JKRules.durationSeconds(clock);
      if (!duration) continue;
      const heading = card.match(/<h3\b([^<>]{0,1024})>([\s\S]{0,2048}?)<\/h3>/i);
      if (!heading || !heading[1].includes('bili-video-card__info--tit')) continue;
      const title = plain(heading[1].match(/\stitle="([^"]+)"/)?.[1] || heading[2],200);
      if (!title) continue;
      const author = plain(card.match(/class=["']bili-video-card__info--author["'][^<>]{0,256}>([\s\S]{0,512}?)<\/span>/)?.[1],80);
      videos.set(bvid, {bvid,title,author,duration,pic:cover(card)});
    }
    return [...videos.values()];
  }

  globalThis.JKSearchParser = Object.freeze({parse});
})();
