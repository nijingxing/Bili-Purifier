(() => {
  "use strict";

  // 只看卡片提供的信息。时长缺失时保留，等卡片补齐后再判断。
  const keep = Object.freeze({ matched: false, reason: "" });
  const hide = reason => ({ matched: true, reason });
  const compact = value => String(value ?? "").slice(0, 1024)
    .normalize("NFKC").replace(/[\s\u200b-\u200f\ufeff]/gu, "");

  const outlets = new Set([
    "新华社", "人民日报", "央视新闻", "中国新闻网", "澎湃新闻", "极目新闻", "新京报",
    "观察者网", "红星新闻", "封面新闻", "九派新闻", "海报新闻", "上游新闻", "中国青年报",
    "看看新闻knews", "荔枝新闻", "环球网", "新黄河", "凤凰网", "中新社", "人民网", "央视网"
  ]);
  const newsLabel = /^[【\[#]?(?:新闻(?:快讯|速报|速览|简讯|播报)|(?:突发|短|一分钟|今日|每日|早间|晚间)新闻|今日快讯|快讯(?:[!|:】\]]|$))/;
  const newsLead = /^[【\[#]?(?:突发|刚刚|最新消息|紧急|现场直击|\d{1,2}月\d{1,2}日)/;
  const localOutlet = /(?:新闻|日报|晚报|融媒体中心|电视台)(?:客户端|视频)?$/;
  const newsEvent = /(?:警方|官方|当地|有关部门|应急管理局|消防)(?:紧急|最新|发布)?(?:回应|通报|辟谣|介入|救援)|记者获悉|发布预警|发生.{0,8}(?:事故|地震|火灾|爆炸)|已致\d+人|现场画面/;

  const platform = /抖音|快手(?!菜)|小红书|视频号|微博|西瓜视频|油管|tiktok|youtube|youtu\.be|instagram|douyin|kuaishou|xiaohongshu/i;
  const attribution = /搬运|转载|转自|转发自|视频来源|(?:^|[【\[，,。])来源|原视频[:@]|视频来自/;
  const noCopy = /(?:请勿|严禁|禁止|不要|拒绝|并非|非|谢绝|防止|未经许可不得|勿)(?:二次|任何形式的?)?(?:搬运|转载)|(?:本人|自己)(?:的)?(?:原创|作品)|原创首发|全平台同名/;
  const commentary = /教程|教学|科普|(?:深度|原创)分析|解析|拆解|揭秘|复盘|反营销号|打假|如何(?:识别|辨别|防止|制作)|(?:曝光|吐槽|识别)(?:这些|这种)?(?:搬运|营销号)/;

  const hook = /震惊[!:]|万万没想到|你敢信|谁能想到|全网疯传|刷爆全网|火爆全网|全网都在传|千万别划走|不看后悔|竟然是这样/;
  const payoff = /网友(?:们)?:|网友(?:炸锅|直呼|看完)|结局(?:亮了|太意外|让人)|最后(?:一秒|的结局)|看完(?:我|都)?(?:惊呆|沉默|泪目|笑喷)|真相让人|让人意想不到/;
  const pitch = /点赞关注|关注我带你|双击点赞|点个关注|点亮小红心|左下角链接|点击小黄车/;
  const aggregator = /全网(?:热榜|热点|热搜|爆款)|热门视频精选|短视频精选|每日热点|奇闻轶事|热点速递/;
  const compilation = /(?:热门|爆款|搞笑|猎奇|短视频|奇闻|热梗).{0,8}(?:合集|合辑|大赏|集锦|混剪|盘点|精选)|(?:合集|合辑|大赏|集锦|盘点|精选).{0,6}(?:爆款|短视频|搞笑|猎奇)/;
  const incomeBait = /躺着(?:就能)?赚|稳赚不赔|零(?:成本|门槛|投入).{0,8}(?:日入|月入|赚钱)|(?:日入|日赚)\d{3,}.{0,5}(?:零基础|有手就行|无需经验)/;
  const lead = /(?:加我|加群|加微|添加微信|扫码|私信我?|评论区(?:扣|打)).{0,12}(?:领|项目|带你|赚钱|变现|名额|教程|进群|学习)|(?:领取|获取).{0,8}(?:资料|名额|项目).{0,6}(?:私信|加群|加微|扫码)/;

  function shortNews(name, channel) {
    const outlet = channel.toLowerCase().replace(/(?:视频|客户端|官方账号)$/, "");
    return outlets.has(outlet) || newsLabel.test(name) ||
      (newsEvent.test(name) && (newsLead.test(name) || localOutlet.test(channel)));
  }

  function attributed(text) {
    return platform.test(text) && attribution.test(text);
  }

  function evaluate({ title, author, duration, description } = {}) {
    if (!Number.isFinite(duration) || duration <= 0) return keep;

    const name = compact(title);
    const channel = compact(author);
    if (commentary.test(name) || /防骗|骗局|避坑|辟谣|反诈|警惕/.test(name)) return keep;

    if (duration <= 300 && shortNews(name, channel)) {
      return hide("疑似短新闻");
    }

    const details = compact(description);
    const combined = name + details;
    // 长视频只用强信号组合，避免只凭平台名、标题风格或 UP 主误伤。
    if (incomeBait.test(name) && lead.test(combined)) {
      return hide("疑似用收益承诺诱导私信或加群");
    }
    const repost = (attributed(name) || attributed(details)) && !noCopy.test(combined);
    if (duration <= 600 && repost) {
      return hide("标有跨平台搬运或转载来源");
    }
    if (repost && compilation.test(name) && (aggregator.test(channel) || hook.test(name) || pitch.test(combined) || /(?:爆款|热门|猎奇)短视频/.test(name))) {
      return hide("疑似跨平台营销短片合集");
    }

    if (hook.test(name)) {
      const signals = [payoff.test(name), pitch.test(combined), aggregator.test(channel)].filter(Boolean).length;
      if (duration <= 180 && signals >= 1) return hide("疑似营销号短视频");
      if (signals >= 2) return hide("含多项营销话术特征");
    }
    return keep;
  }

  globalThis.BiliFilterQuality = Object.freeze({ evaluate });
})();
