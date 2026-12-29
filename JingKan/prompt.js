(() => {
  'use strict';

  // 只组合固定的语法片段。输入内容始终作为普通文本，不作为正则表达式。
  const num = '[-+]?\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百千]+|半';
  const unit = '分钟|小时|[分时](?=\\s*(?:以[上下内]|及以[上下]|到|至|之间|的|起步|[，,;。~—–-]|$))|min(?:utes?)?\\b|hours?\\b';
  const lower = '不少于|不低于|不小于|不短于|大于等于|至少|最少|最短|最低|超过|大于|高于|长于|>=|≥|>';
  const upper = '不要超过|别超过|不超过|不多于|不高于|不大于|不长于|小于等于|至多|最多|最长|最高|少于|低于|小于|短于|<=|≤|<';
  const range = new RegExp('('+num+')\\s*('+unit+')?\\s*(?:到|至|~|～|—|–|-)\\s*('+num+')\\s*('+unit+')(?:之间)?','gi');
  const bound = new RegExp('('+upper+'|'+lower+')?\\s*('+num+')\\s*('+unit+')\\s*(以上|及以上|起步|以下|及以下|以内|之内|左右|上下)?','gi');
  const isUpper = new RegExp('^(?:'+upper+'|以下|及以下|以内|之内)$');
  const unfinished = new RegExp('^(?:时长|长度|时间)?(?:为|在)?(?:'+upper+'|'+lower+'|[约近几半]|不到|大约)?(?:'+num+'|几)?(?:秒钟?|分钟?|小?时)?(?:左右|上下|以上|以下|以内|之间|到|至|~|～|—)?$');
  const digits = '零一二三四五六七八九';
  function minutes(text, u) {
    let n = Number(text);
    if (text === '半') n = 0.5;
    else if (!Number.isFinite(n)) {
      const s = text.replace(/两/g,'二').replace(/〇/g,'零');
      if (!/[十百千]/.test(s)) return Number([...s].map(c=>digits.indexOf(c)).join('')) * (/小时|^时|hour/i.test(u) ? 60 : 1);
      let digit = 0;
      n = 0;
      for (const c of s) {
        const scale = {十:10,百:100,千:1000}[c];
        if (scale) { n += (digit || 1) * scale; digit = 0; }
        else digit = digits.indexOf(c);
      }
      n += digit;
    }
    return n * (/小时|^时|hour/i.test(u) ? 60 : 1);
  }

  // 区间采用闭区间。多个时长条件取交集，矛盾时不把整个页面清空。
  function times(text, out, warn) {
    function limit(key, n) {
      if (!Number.isInteger(n) || n < 1 || n > 1440) {
        warn('时长需为 1 到 1440 的整数分钟，已忽略无效条件');
        return;
      }
      out[key] = out[key] == null ? n : (key === 'min' ? Math.max : Math.min)(out[key], n);
    }
    text = text.replace(/(?:视频)?(?:时长|长度)(?:控制在|为|在|是|要)?\s*[:：]?\s*/g,'')
      .replace(/(?:不想看|不看|不要看?|过滤掉?|排除|屏蔽)\s*(?:低于|短于|少于|小于|不足)/g,'至少')
      .replace(/(?:不想看|不看|不要看?|过滤掉?|排除|屏蔽)\s*(?:超过|大于|高于|长于)/g,'最多')
      .replace(/(?:不想看|不看|不要看?|过滤掉?|排除|屏蔽)\s*([\d.一二两三四五六七八九十百半]+\s*(?:分钟|小时))\s*(以下|以内|以上)/g,
        (_,length,boundary)=>(boundary === '以上' ? '最多' : '至少') + length)
      .replace(range, (_,a,u,b,v) => {
        const left = minutes(a,u || v), right = minutes(b,v);
        if (left > right) warn('时长范围写反了，已忽略该区间');
        else if (left < 1 || right > 1440 || !Number.isInteger(left) || !Number.isInteger(right)) {
          warn('时长需为 1 到 1440 的整数分钟，已忽略无效条件');
        } else { limit('min',left); limit('max',right); }
        return ' ';
      })
      .replace(bound, (_,pre,n,u,post) => {
        if (post === '左右' || post === '上下' || (!pre && !post)) {
          warn('请用“至少 10 分钟”或“10 到 30 分钟”指定时长');
        } else {
          const value = minutes(n,u);
          if (pre) limit(isUpper.test(pre) ? 'max' : 'min', value);
          if (post) limit(isUpper.test(post) ? 'max' : 'min', value);
        }
        return ' ';
      });
    if (out.min != null && out.max != null && out.min > out.max) {
      out.min = out.max = null;
      warn('最短时长超过最长时长，已忽略时长条件');
    }
    return text;
  }

  const negative = /^(?:不想看到?|不希望看到?|别给我推荐|不要推荐|不要看到?|不要出现|不要包含|不包含|不包括|不感兴趣的?|不喜欢|不推荐|不想要|不看|不要|排除掉?|过滤掉?|屏蔽掉?|去掉|隐藏|避开|拒绝|剔除)/;
  const positive = /^(?:我)?(?:只|仅)?(?:(?:更?想要?|希望)?(?:更常|经常|多一点|多点|多多|多)?看到?|想要|要看|爱看|需要|喜欢看?|要|给我(?:推荐|看到?|显示)|帮我找|优先(?:(?:给我|帮我|为我|向我)?(?:展示|推荐|推送|显示|看|保留|推))?|多(?:多|一点|点)?(?:给我|帮我|向我|为我)?(?:推荐|推送|展示|显示|推)|推荐给我|推荐|推送|展示|显示|保留|包含|包括|找|关注)/;
  const empty = /^(?:我|我只|请|只|想|我只想|我想|不|不要|排|屏|过|最|视频|内容|的|相关|关于|有关|在|及|和|或|与|也|并|以上|以下|以内|分钟|左右|之间|到|至|起|以上的|不限|全部|所有|一些|控制在|大约|约|最好|最好是)$/;
  const prepared = new WeakMap();
  const compact = value => String(value ?? '').normalize('NFKC').trim().toLowerCase();
  function parse(input) {
    const out = {include:[],exclude:[],min:null,max:null,warnings:[],active:false};
    const warn = message => { if (!out.warnings.includes(message)) out.warnings.push(message); };
    let text = String(input ?? '');
    if (text.length > 300) { text = text.slice(0,300); warn('只读取前 300 个字符'); }
    const quotes = [];
    text = text.normalize('NFKC').replace(/[\u200b-\u200f\uFEFF\uE000\uE001]/g,'')
      .replace(/"([^"]+)"|“([^”]+)”|《([^》]+)》/g,(_,a,b,c)=>'\uE000'+(quotes.push(a||b||c)-1)+'\uE001');
    text = times(text,out,warn);
    const yes = new Map(), no = new Map();
    let exclude = false;
    function add(word, neg) {
      word = word.replace(/\uE000(\d+)\uE001/g,(_,i)=>quotes[i]).trim();
      if (!word) return;
      const key = compact(word);
      const set = neg ? no : yes;
      if (!set.has(key)) set.set(key,word);
    }
    const chunks = text.replace(/(不要|不想看|排除|屏蔽|不看|过滤掉)/g,' $1')
      .split(/[\s,，、;；。!！?？|/]+/);
    for (let word of chunks) {
      if (!word) continue;
      word = word.replace(/^(?:请|帮我|给我|麻烦|希望|我希望|我只想要看|我(?=不)|但是|并且|但(?=不|别|$)|能不能|能否|可以(?=给我|优先|多)|比较(?=想|喜欢))+/,'');
      if (negative.test(word)) {
        exclude = true;
        word = word.replace(negative,'');
      } else if (positive.test(word)) {
        exclude = false;
        word = word.replace(positive,'');
      }
      const minus = word.startsWith('-');
      word = word.replace(/^[-:：]+/,'').replace(/^(?:的|更多|一些|一点|些|关于|有关|所有|任何|标题含有|关键词为|关键词|带有|含有)+/,'');
      if (!exclude && !minus) word=word.replace(/^(?:高质量|高品质|优质|高水平|高水准)的?/,'');
      if (/^(?:中长|长|短)(?:视频|片)$/.test(word)) {
        if (out.min == null && out.max == null) warn('请用分钟数指定长视频或短视频的范围');
        continue;
      }
      if (/的(?:长|短|中长)视频$/.test(word)) {
        if (out.min == null && out.max == null) warn('请用分钟数指定长视频或短视频的范围');
        word = word.replace(/的(?:长|短|中长)视频$/,'');
      }
      word = word.replace(/(?:相关|有关|类型|类别|方面|类)?(?:的)?(?:视频|内容|影片)(?:就行|即可)?$/,'')
        .replace(/(?:相关|有关|为主|之类|方面|的)$/,'');
      if (!word || empty.test(word)) continue;
      if ((unfinished.test(word) && !/^\d+$/.test(word)) || /^\d+[-~至到]\d+$/.test(word)) {
        warn('有未识别的时长条件，请写明分钟数和范围');
        continue;
      }
      for (const item of word.split(/或者|或是|以及|或|(?<=.{2})和(?!平|弦|国|谐|声)(?=.{2})/)) {
        if (item && !empty.test(item)) add(item,minus || exclude);
      }
    }
    for (const key of no.keys()) {
      if (yes.delete(key)) warn('相同词同时要求包含和排除，已优先排除');
    }
    out.include = [...yes.values()];
    out.exclude = [...no.values()];
    out.active = Boolean(yes.size || no.size || out.min != null || out.max != null);
    prepared.set(out,[[...yes.keys()],[...no.keys()]]);
    return out;
  }
  function matches(parsed,card = {}) {
    if (!parsed || (!parsed.include.length && !parsed.exclude.length)) return true;
    const [yes,no] = prepared.get(parsed) || [parsed.include.map(compact), parsed.exclude.map(compact)];
    const haystack = [card.title,card.author,card.description].map(compact).join('\n');
    return !no.some(k=>haystack.includes(k)) && (!yes.length || yes.some(k=>haystack.includes(k)));
  }
  globalThis.JKPrompt = Object.freeze({parse,matches});
})();
