(() => {
  'use strict';

  // 只有表达偏好的语气和内容形式有语法。具体主题始终来自本次输入，没有预置主题或作者。
  const strict = /(?:只|仅)(?:希望|想要?|需要)?(?:看|要|给我|显示|保留|推荐|推送|包含)|必须(?:是|包含|有)|仅限/;
  const prefer = /^(?:请|希望|我|比较|麻烦|帮我|给我|能不能|能否|可以)*(?:更?想要?(?:多(?:多|一点|点)?|更常|经常)?看|(?:希望|更常|经常)看|优先|多(?:多|一点|点)?(?:给我|帮我|向我|为我)?(?:推荐|推送|展示|显示|推|看)|推荐给我|给我推荐|喜欢看|看更多)/;
  const formats = [
    ['解读','分析','解析','拆解','剖析','复盘','考据','解构','探究','探讨','深度讲解','赏析','鉴赏','详解','为什么','为何'],
    ['杂谈','漫谈','闲谈','评论','讨论','随谈','浅谈','闲聊','聊聊','谈谈','对谈','锐评','长评','观点'],
    ['教程','教学','入门','实操','实战课','课程','公开课','零基础','手把手','基础课','自学','课堂'],
    ['科普','冷知识','涨知识','知识分享','知识讲解','科学解说'],
    ['测评','评测','横评','实测','试用报告','开箱','体验报告'],
    ['纪录片','纪实','记录片'], ['访谈','专访','采访'], ['日常记录','vlog','生活记录'],
    ['实况','直播回放','录播'], ['混剪','剪辑合集','精彩片段','集锦']
  ];
  const formByWord = new Map();
  for (const group of formats) for (const name of group) formByWord.set(name,group);
  const formPattern = new RegExp([...formByWord.keys()].sort((a,b)=>b.length-a.length).join('|'),'giu');
  // 弱线索只用于偏好模式，必须另有主题命中。精确筛选仍要求形式词明确出现。
  const hints = new Map([
    [formats[0],/讲透|讲清|说透|深挖|深扒|深度(?!学习)|万字|背后的|底层逻辑|来龙去脉|如何理解|设计思路|创作思路|一文读懂/],
    [formats[1],/聊一聊|谈一谈|说说|闲话|有感|感想|我眼中的|如何看待|有何看法|如何评价|怎么看|值得吗/],
    [formats[2],/从零开始|一步步|学会|怎么做|如何制作|带你做|新手指南/],
    [formats[4],/值不值得|值得买吗|上手体验|真实体验|对比测试/]
  ]);
  const unrelated = /实况|录播|直播回放|混剪|切片|精彩片段|集锦|高光时刻/;
  const quality = /高质量|有深度|高水平|高品质|优质|高水准|深度(?!学习)|硬核|精品/;
  const refine = /^(?:(?:高质量|有深度|高品质|高水平|优质|高水准|深度(?!学习)|硬核|精品|更多|一些|一点|比较|关于|有关)的?)+/;
  const clean = s=>String(s??'').normalize('NFKC').trim().toLowerCase();
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh-CN',{granularity:'word'}) : null;
  const simpleFields = new WeakMap();

  function subjectOf(phrase) {
    const kinds=new Set(), names=[];
    const label=phrase.replace(refine,'').trim();
    let topic=clean(label).replace(formPattern,word=>{
      const key=word.toLowerCase();
      kinds.add(formByWord.get(key));
      names.push(key);
      return ' ';
    }).trim();
    if (names.length) topic=topic.replace(/(?:(?:的|类|相关|方面|高质量|优质|深度|硬核)\s*)+$/,'').trim();
    else topic=topic.replace(/(?:相关的?|方面的?|的|类)$/,'').trim();
    const terms = segmenter && topic.length>=4
      ? [...segmenter.segment(topic)].filter(t=>t.isWordLike).map(t=>t.segment) : [];
    const pieces = terms.length>1 && terms.every(t=>t.length>1) ? [...new Set(terms)] : [];
    if (!topic && !names.length) return null;
    return {label,topic,pieces,kinds:[...kinds],names};
  }

  function compile(text,parsed) {
    const raw=String(text??'').slice(0,300).normalize('NFKC').replace(/\s+/g,'');
    const groups=parsed.include.map(subjectOf).filter(Boolean);
    const boost=!!groups.length && !strict.test(raw) && raw.split(/[,，;；。!！?？]/).some(s=>prefer.test(s));
    const keys=[...new Set(groups.flatMap(g=>[g.topic,...g.names]).filter(Boolean))];
    return {groups,boost,quality:quality.test(raw),
      query:keys.slice(0,6).join(' ').slice(0,60),
      label:groups.map(g=>g.names.length?[g.topic,g.names.join(' / ')].filter(Boolean).join(' · '):g.label).join('、').slice(0,120)};
  }

  function score(pref,card) {
    // card 为单张卡片的不可变快照。重新解析提示词时可复用规范化后的文字。
    if (!pref?.groups.length) return 0;
    let fields=simpleFields.get(card);
    if (!fields) {
      fields=[clean(card.title),clean(card.author),clean(card.description)];
      simpleFields.set(card,fields);
    }
    const weight=word=>fields[0].includes(word)?6:fields[1].includes(word)?3:fields[2].includes(word)?2:0;
    let best=0;
    for (const g of pref.groups) {
      let topic=g.topic ? weight(g.topic) : 0;
      if (!topic && g.topic && g.pieces.length) {
        let combined=0;
        for (const term of g.pieces) {
          const w=weight(term);
          if (!w) { combined=0;break; }
          combined+=w;
        }
        topic=Math.floor(combined/g.pieces.length);
      }
      if (!topic && g.topic) continue;
      let format=0;
      for (const kind of g.kinds) {
        let match=0;
        for (const term of kind) {
          if (fields[0].includes(term)) { match=4;break; }
          if (fields[2].includes(term)) match=1;
        }
        format+=match;
      }
      if (!format && g.kinds.length) {
        if (!pref.boost || !topic || unrelated.test(fields[0])) continue;
        const hinted=g.kinds.some(kind=>hints.get(kind)?.test(fields[0]) ||
          (topic===6 && kind.some(term=>fields[1].includes(term))));
        if (hinted) best=Math.max(best,2);
        continue;
      }
      const direct=g.names.some(n=>fields[0].includes(n))?2:0;
      best=Math.max(best,topic+format+direct);
    }
    // 时长与深度描述仅作同一偏好下的弱排序信号，不对质量作保证。
    if (!best || !pref.quality) return best;
    return best + (card.duration>=1200?1:0) + (/深度|详解|系统|万字|硬核|考据|研究|实测/.test(fields[0])?1:0);
  }
  globalThis.JKInterest=Object.freeze({compile,score});
})();
