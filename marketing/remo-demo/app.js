(function () {
  'use strict';

  var GROUPS = [
    { name: '入会', color: '#b25c6d' },
    { name: '被记住', color: '#c07b86' },
    { name: 'AI 导购', color: '#b8866b' },
    { name: '成交', color: '#a86a7a' },
    { name: '留存', color: '#bf8f6a' },
    { name: '回到首页', color: '#b25c6d' },
    { name: '商家 AI', color: '#8c6f8f' },
    { name: '经营闭环', color: '#7c8a72' },
  ];

  var STEPS = [
    {
      id: 's-home-new',
      g: 0,
      kind: 'phone',
      cap: '首页 · 新朋友',
      title: '打开小程序，先扫码入会',
      lead: '这是如故 Remo 的顾客端小程序：品牌的会员服务中心。她还没有入会，首页只说一句「下午好，新朋友」，右上角的「扫码入会」就是入口。',
      behind: [
        '屏幕里是顾客端，品牌是如故 Remo；演示门店是「山岚集 · 杭州湖滨店」，商品名和价格取自仓库 seed-mall.sql 的演示数据。',
        '未登录时「今日为你」只有一句通用话；入会之后同一张卡会变成个性化提醒（下一组）。',
        '点「扫码入会」进入旅程；点 AI Remo 悬浮条可以直接看导购对话。',
      ],
      tags: ['顾客端', '首页', '未入会'],
    },
    {
      id: 's-join',
      g: 0,
      kind: 'phone',
      cap: '扫码入会',
      title: '扫门店活码，先领一份入会礼',
      lead: '顾客扫门店活码进入小程序，一页说清楚会员能得到什么：500 积分、专属顾问、会员价和回购提醒，不用填表。',
      behind: [
        '真实小程序支持微信一键登录与静默注册；这里演的是「门店活码 → 入会」的入口。',
        '四张权益卡是演示文案；积分、顾问、会员价都是系统里真实存在的机制。',
      ],
      tags: ['活码', '入会', '会员权益'],
    },
    {
      id: 's-welcome',
      g: 0,
      kind: 'phone',
      cap: '积分到账',
      title: '积分到账，也分到了专属顾问',
      lead: '点领取，500 积分入账；系统按负载均衡给她分了一位专属顾问沈鹿。加上企业微信，后面每一次咨询、每一张券都有人接住。',
      behind: [
        '专属顾问分配是如故的真实能力：按顾问负载均衡分配，30 天内可换 3 次；未匹配时由 AI Remo 兜底。',
        '屏幕上的二维码是占位图；正式环境是企微活码。',
      ],
      tags: ['积分', '专属顾问', '负载均衡'],
    },
    {
      id: 's-home-today',
      g: 1,
      kind: 'phone',
      cap: '首页 · 今日为你',
      title: '同一个首页，开始认识她了',
      lead: '会员卡上是她的积分与等级；「今日为你」提醒面霜快用完、换季先稳住屏障；专属顾问就在首页上，点一下就找到人。',
      behind: [
        '「今日为你」由服务台数据驱动：物流进展、使用提醒、券快过期等；点「换一换」可以轮换文案。',
        '会员等级「氧气新肌」、积分 47,450、距焕活会员差 ¥500，与截图和 seed-mall.sql 对齐。',
      ],
      tags: ['首页', '今日为你', '会员卡'],
    },
    {
      id: 's-pref',
      g: 1,
      kind: 'phone',
      cap: '偏好问卷',
      title: '让 Remo 更懂你：偏好档案',
      lead: '第一次进来，Remo 请她花一分钟填偏好：喜欢什么、要避开什么、预算多少、多久回购。这不是问卷，是后面所有推荐和提醒的燃料。',
      behind: [
        '真实页面是「偏好引导问卷」：偏好最多 10 项、禁忌最多 10 项、预算档位、回购周期。',
        '这里的按钮都能点：点选后会变色；「完成」会把她带到服务档案屏。',
      ],
      tags: ['偏好', '禁忌', '回购周期'],
    },
    {
      id: 's-profile',
      g: 1,
      kind: 'phone',
      cap: '服务档案',
      title: 'Remo 记住的你',
      lead: '填完就变成「Remo 记住的你」：偏好、禁忌、预算、回购周期，一条条写清楚，还能随时改、随时清空。下面的服务时间线把积分、订单、兑换串在一起。',
      behind: [
        '偏好是全产品闭环的燃料：AI 助手推荐口径、企微副驾话术、顾问联系策略都读同一份档案。',
        '「偏好与授权」里有 AI 个性化总开关、联系时段和清空偏好；强调未经授权不主动打扰。',
        '时间线的数字是演示数据；积分来源包括消费、公域订单核销、活动发放。',
      ],
      tags: ['服务档案', '授权', '服务时间线'],
    },
    {
      id: 's-service',
      g: 2,
      kind: 'phone',
      cap: '在线咨询',
      title: '有疑问，先找 AI，再转顾问',
      lead: '在线咨询页把常见问题、服务时间和 AI 助手放在一起；复杂的、拿不准的，再转给专属顾问，人工只接真正需要人的那一部分。',
      behind: [
        '这是小程序里的「在线咨询」入口；微信客服（KF）侧还有独立的 AI 自动接待，后面商家端那一屏会讲。',
        '常见问题文案取自真实页面：AI 24 小时在线，人工 9:00–21:00。',
      ],
      tags: ['在线咨询', 'AI 助手', '人机分工'],
    },
    {
      id: 's-assistant',
      g: 2,
      kind: 'phone',
      cap: 'AI Remo 对话',
      title: '先读档案，再给推荐',
      lead: '她问：换季泛红，想找一瓶修护面霜，预算 300 以内，不要香精。AI Remo 不是从零开始猜，它先读档案，再回答：两件都避开酒精和香精，先修屏障，再谈提亮。',
      behind: [
        '回答是预写的演示文案，不调真实接口；真实产品里 AI 助手会读订单、积分、消费记录和顾客自己说过的偏好。',
        '点底部示例问题会追加一轮对话；点商品卡进入商品详情（同一屏，不跳步骤）。',
        '「转人工」真实版是升级到企微专属顾问；这里作为演示留白。',
      ],
      tags: ['AI Remo', '档案驱动', '推荐'],
    },
    {
      id: 's-coupon',
      g: 2,
      kind: 'phone',
      cap: '专属权益 · 领券',
      title: '券不是群发的，是按她的情况留的',
      lead: '顾问沈鹿递来一张券：山椒素舒安精华 0 元体验，7 天有效。她最近泛红、又刚好在修护期，AI 才把这张券推到顾问手里。',
      behind: [
        '兑换卡是如故真实模型：KF 逼单或副驾可派发一次性兑换卡，token 链接直达小程序兑换。',
        '点「立即领取」会变成已领取状态；「先去逛修护霜」进入商品详情。',
      ],
      tags: ['专属券', '兑换卡', '场景推荐'],
    },
    {
      id: 's-product',
      g: 2,
      kind: 'phone',
      cap: '商品详情',
      title: '从推荐到商品页，中间不用再问一遍',
      lead: '价格、卖点、用法、适合谁都写在页面上；AI Remo 在下面补一句：按你的档案，这瓶无香精、屏障修护，合适。',
      behind: [
        '商品文案取自 seed-mall.sql：神经酰胺屏障修护霜 ¥139（原价 ¥159）、山椒素舒安精华 ¥308。',
        '点「换一件」可在修护霜和山椒素精华之间切换；点「立即购买」进入确认订单。',
        '商品图是 CSS 简笔画，正式环境由商家上传实拍图。',
      ],
      tags: ['商品详情', 'AI 说明', '商城'],
    },
    {
      id: 's-order',
      g: 3,
      kind: 'phone',
      cap: '确认订单',
      title: '确认订单，微信支付',
      lead: '地址、商品、优惠券、积分抵扣，一行行算清楚；专属顾问沈鹿挂在售后那一栏。点微信支付，付完订单就进了她的时间线。',
      behind: [
        '如故的小程序 JSAPI 是唯一收款路径；订单号格式 WS + 日期 + 随机码。',
        '优惠券和积分抵扣两个开关都能点，金额会实时重算；演示数据不会真实扣款。',
        '点「微信支付」进入支付成功屏。',
      ],
      tags: ['确认订单', '微信支付', '积分抵扣'],
    },
    {
      id: 's-paid',
      g: 3,
      kind: 'phone',
      cap: '支付成功',
      title: '付完款，系统自己往下走',
      lead: '支付成功，积分同时到账，这一单立刻出现在顾问的副驾里。后面该提醒复购、该发券、该回访，都不用再靠人记。',
      behind: [
        '真实支付回调走幂等编排：订单 PAID、积分入账、会话/联系人状态同步。',
        '本单 +188 积分（1 元 1 分），累计到 47,638；与后面「我的」「积分商城」对得上。',
        '点「回到首页」看第二天已认识她的首页。',
      ],
      tags: ['支付回调', '积分入账', '自动化'],
    },
    {
      id: 's-me',
      g: 4,
      kind: 'phone',
      cap: '我的',
      title: '第二天打开「我的」：平台把资产都摆出来',
      lead: '积分、订单、服务档案、专属顾问全在这一页。会员卡上是氧气新肌，再消费 ¥500 升焕活会员。对顾客是方便，对商家是会员资产。',
      behind: [
        '「我的」菜单顺序按真实小程序页面重画：积分商城、我的积分、我的订单、服务档案、偏好与授权、专属顾问、在线咨询等。',
        '点「积分商城」「我的积分」进积分商城；点「服务档案」回档案屏；其余入口给提示。',
      ],
      tags: ['我的', '会员资产', '会员等级'],
    },
    {
      id: 's-points',
      g: 4,
      kind: 'phone',
      cap: '积分商城',
      title: '积分不是数字，是再回来的理由',
      lead: '冰感按摩锤 199 分，旅行洗漱包 149 分，小冰箱和美容仪也都在货架上。积分来源包括消费、公域订单核销和活动发放。',
      behind: [
        '礼品和积分价取自 seed-mall.sql（冰锤 199、洗漱包 149、小冰箱 999、注氧仪 1299），这里统一用通用礼品名。',
        '点任意礼品弹兑换确认提示；余额卡上的等级和「再消费 ¥500 升级」与真实截图一致。',
      ],
      tags: ['积分商城', '礼品兑换', '留存'],
    },
    {
      id: 's-level',
      g: 4,
      kind: 'phone',
      cap: '会员等级',
      title: '等级和积分一起，把成交变成长关系',
      lead: '会员等级按累计实付走：氧气新肌、焕活会员、钻光会员、挚己黑卡，四档权益写清楚；积分流水里消费、核销、兑换都留下记录。',
      behind: [
        '四档门槛 0 / ¥500 / ¥2,000 / ¥6,000、权益文案都来自 seed-mall.sql 的 membership_levels。',
        '成长值默认 1 元 = 1 点、12 个月一期、期内只升不降，是已上线的规则；这里把规则和流水放在同一屏。',
        '权益是后台配置的文案，代码里没有逐项自动兑现（如 1.2 倍积分不会自动加倍）。',
      ],
      tags: ['会员等级', '积分流水', '规则'],
    },
    {
      id: 's-home-remember',
      g: 5,
      kind: 'phone',
      cap: '首页 · Remo 记得你',
      title: '同一个首页，前后两种样子',
      lead: '面霜已经发出，专属顾问在，券也在，积分变成 47,638。同一个首页，中间只隔了一次入会、一次咨询和一次下单。',
      behind: [
        '对比第 1 屏：未入会时只有一句通用问候；现在有会员卡、物流提醒、专属券和按档案排序的推荐。',
        '点「换一换」可切换提醒文案；点券条进入领券屏。',
      ],
      tags: ['前后对比', '今日为你', '会员资产'],
    },
    {
      id: 's-kf',
      g: 6,
      kind: 'phone',
      cap: '微信客服 · AI 接待',
      title: '商家这一边：AI 先接住每一条咨询',
      lead: '顾客在微信里问：面霜用完了，换季泛红还能不能继续用。AI 客服先接住：订单、档案、用法一起看，给出减量建议，再问她要不要约顾问回访。',
      behind: [
        '这是如故的微信客服（KF）AI 全自动接待：双轨制，拿不准或顾客要求时转人工。',
        '顶部「已带入」的三项是真实上下文源：订单、服务档案、售后进度；演示里对话是预写的。',
        '转人工时会生成交接摘要，顾问在企业微信里接手；后面两屏就是顾问侧。',
      ],
      tags: ['微信客服', 'AI 接待', '转人工'],
    },
    {
      id: 's-copilot',
      g: 6,
      kind: 'desk',
      cap: '企微副驾 · 认人',
      title: '顾问打开副驾，先认识人再开口',
      lead: '沈鹿在企微里打开侧边栏，副驾已经认出这位是老客：买过三次、四万七千多积分、避开酒精香精、最近泛红。不用翻聊天记录，先看这一屏就够开口。',
      behind: [
        '桌面舞台：左边会话、中间聊天、右边 AI 副驾。面板栏目按如故侧边栏真实版式重画。',
        '画像聚合了 OneID 订单、积分、偏好与 AI 记忆；「确认」入口在真实产品里位于转人工交接页。',
        '点「洞察 · 起草回复」进入下一屏，看话术、推荐和记忆确认。',
      ],
      tags: ['企微侧边栏', 'Copilot', '客户画像'],
    },
    {
      id: 's-copilot-draft',
      g: 6,
      kind: 'desk',
      cap: '企微副驾 · 起草与发卡',
      title: 'AI 只起草，发送永远由人确认',
      lead: '副驾给判断、给话术、给货和券，每一条都写着理由。话术只是递到输入框，发不发、怎么发由沈鹿自己点；AI 记下的「泛红先减量」也先标待确认，人确认了才生效。',
      behind: [
        '三条规矩：AI 只起草，不自动发送；推荐按规则挑（买过的品类、复购周期、可领的券）；话术和判断带上她记下的禁忌。',
        '「发送到输入框」「发卡」「确认入档」都能点，会改变面板状态；真实版发送走企微 sendChatMessage 由顾问确认。',
        '记忆把握度不到八成才进待确认；演示里演的是「先待确认、人确认才生效」这一种口径。',
      ],
      tags: ['AI 起草', '人工确认', '记忆', '推荐发卡'],
    },
    {
      id: 's-board',
      g: 7,
      kind: 'desk',
      cap: '经营看板 · 闭环',
      title: '商家后台：一屏看完，四端闭环',
      lead: '今天营收、新增会员、AI 接待占比、转人工比例、积分负债，一屏看完。AI 接待把门守住，企微副驾把人接住，小程序把会员留下来——这就是如故的四端闭环。',
      behind: [
        '看板数字是演示数据；栏目对应如故后台的经营看板、AI 效率看板与待办。',
        '「需要你决定的 3 件事」演示的是人机协同：AI 给判断和建议，最后拍板的是人。',
        '全片讲完。可点顶部「总览」回到任意一屏重讲。',
      ],
      tags: ['经营看板', 'AI 效率', '四端闭环'],
    },
  ];

  var PRODUCTS = {
    cream: {
      cls: 'cream',
      name: '神经酰胺屏障修护霜',
      sub: '三重神经酰胺 · 足量保湿 · 50g',
      price: '¥139.00',
      orig: '¥159.00',
      feat: '无香精 · 无酒精 · 换季屏障修护',
      desc: '三重神经酰胺＋角鲨烷，足量保湿不粘腻。换季泛红、刷酸后、医美恢复期的基础打底首选。',
      ai: '你的档案里避开酒精和香精，这瓶两项都不含；预算也在范围内。先修屏障，再谈提亮。',
    },
    serum: {
      cls: 'serum',
      name: '碧绽美 山椒素舒安精华液 30ml',
      sub: '华西专利山椒素 · 晒后修护 · 30ml',
      price: '¥308.00',
      orig: '¥338.00',
      feat: '晒后舒缓 · 泛红期修护 · 温和',
      desc: '核心成分山椒素，定位晒后与光损伤系统修护：舒缓泛红、改善干燥粗糙。注意：山椒素不是防晒剂，不能替代防晒。',
      ai: '你在修护期、又避开香精，这支舒缓线可以接在面霜前面用。白天仍然要防晒。',
    },
    cleanser: {
      cls: 'cleanser',
      name: '氨基酸温和洁面蜜 100g',
      sub: '弱酸亲肤 · 敏感肌可用 · 100g',
      price: '¥79.00',
      orig: '¥89.00',
      feat: 'pH5.5 弱酸 · 洗后不紧绷',
      desc: '弱酸性氨基酸表活体系，绵密蜜状质地，洗后不紧绷。敏感肌可用，全家适用；早晚各一次，温水起泡。',
      ai: '你的档案里偏好舒缓修护、避开香精；这支洁面温和，早晚都能用，不会和修护霜打架。',
    },
    sunscreen: {
      cls: 'sunscreen',
      name: '轻透防晒乳 SPF50+ PA++++ 50g',
      sub: '全波段防护 · 不搓泥 · 养肤级',
      price: '¥119.00',
      orig: '¥139.00',
      feat: 'SPF50+ PA++++ · 乳液质地',
      desc: '全波段防护，养肤级温和配方，乳液质地不搓泥不假白。毛孔和斑点问题，防晒占一半功劳。',
      ai: '泛红期也要防晒；这瓶质地轻、不搓泥，白天在修护霜后面用刚好。',
    },
  };

  var TIPS = {
    's-home-today': [
      '你上次买的神经酰胺修护霜，按每天早晚各一次，差不多该补货了。换季先把屏障稳住，别急着叠功效。',
      '换季泛红先减量：晚上薄涂修护霜，白天换成轻透防晒。',
      '你的专属顾问沈鹿在线，拿不准的可以直接问她。',
    ],
    's-home-remember': [
      '你买的神经酰胺修护霜已经发出，预计明天下午送达。泛红期先减量：晚上薄涂，白天记得防晒。',
      '沈鹿给你留了一张 0 元体验券，7 天内有效。',
      '按你的档案，今天可以把防晒补上；泛红期也要防晒。',
    ],
  };

  var ASK = {
    recommend:
      '按你的档案（补水保湿、舒缓修护，避开酒精和香精），换季先选神经酰胺屏障修护霜 ¥139；泛红明显时加一支山椒素舒安精华 ¥308。',
    order: '你 10 月 12 日有一单：神经酰胺修护霜 + 氨基酸洁面蜜，实付 ¥188，已发货。',
    points: '你现在有 47,450 积分，可在积分商城兑换；500 积分可抵 ¥5，冰感按摩锤 199 分起。',
  };

  var $ = function (s) {
    return document.querySelector(s);
  };
  var stage = $('#stage'),
    device = $('#device'),
    deviceWrap = $('#deviceWrap'),
    viewport = $('#viewport');
  var panelIn = $('#panelIn'),
    groupsEl = $('#groups'),
    trackName = $('#trackName'),
    trackIdx = $('#trackIdx');
  var overview = $('#overview'),
    ovHost = $('#ovHost'),
    bar = $('.bar'),
    theatre = $('.theatre');
  var stepper = $('.stepper'),
    hint = $('.hint'),
    caption = $('#caption'),
    toastEl = $('#toast');
  var stepScreens = STEPS.map(function (s) {
    return document.getElementById(s.id);
  });
  var AT = {};
  STEPS.forEach(function (s, i) {
    AT[s.id] = i;
  });

  var cur = -1,
    prevId = '',
    hop = false,
    toastT = 0;
  var reduceMotion = function () {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  };
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function clamp(v, a, b) {
    return Math.max(a, Math.min(b, v));
  }
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () {
      toastEl.classList.remove('on');
    }, 2300);
  }

  /* ---------- 解说：文字计时驱动；可选音频 ---------- */
  var NAR = window.REMO_NARRATION || { clips: {} };
  var nar = {
    on: true,
    unlocked: false,
    key: '',
    token: 0,
    playing: false,
    pos: 0,
    rate: 1,
    dur: 0,
    last: 0,
    raf: 0,
    audio: null,
    broken: {},
  };

  function clipFor(key) {
    var c = NAR.clips && NAR.clips[key];
    if (!c) return null;
    if (typeof c === 'string') return { key: key, text: c, audio: null };
    if (!c.text) return null;
    return { key: key, text: c.text, audio: c.audio || null };
  }
  function currentClip() {
    return cur >= 0 ? clipFor(STEPS[cur].id) : null;
  }
  function baseDur(text) {
    return Math.max(3200, text.length * 190 + 1200);
  }
  function narSound() {
    var c = currentClip();
    return nar.on && nar.unlocked && c && !nar.broken[c.key];
  }

  function stopNarration() {
    nar.token += 1;
    nar.playing = false;
    cancelAnimationFrame(nar.raf);
    nar.raf = 0;
    nar.pos = 0;
    if (nar.audio) {
      try {
        nar.audio.pause();
      } catch (e) {}
      nar.audio = null;
    }
    cueStop();
  }
  function playNarration(force) {
    var clip = nar.on ? currentClip() : null;
    if (clip && !force && clip.key === nar.key && (nar.playing || nar.pos >= 1)) {
      updateNarUI();
      scheduleAuto();
      return;
    }
    stopNarration();
    nar.key = '';
    if (!clip || !nar.unlocked || nar.broken[clip.key]) {
      updateNarUI();
      return;
    }
    nar.key = clip.key;
    nar.pos = 0;
    nar.token += 1;
    var tk = nar.token;
    nar.playing = true;
    if (clip.audio) startAudio(clip, tk);
    else startTimed(clip, tk);
    updateNarUI();
    cueStart(clip.key, tk);
  }
  function startTimed(clip, tk) {
    nar.dur = baseDur(clip.text);
    nar.last = performance.now();
    function frame(now) {
      if (!nar.playing || tk !== nar.token) return;
      var dt = Math.max(0, now - nar.last);
      nar.last = now;
      nar.pos += (dt * nar.rate) / nar.dur;
      if (nar.pos >= 1) {
        nar.pos = 1;
        finishNarration(tk);
        return;
      }
      paintProgress(nar.pos);
      cueTick(nar.pos);
      nar.raf = requestAnimationFrame(frame);
    }
    nar.raf = requestAnimationFrame(frame);
  }
  function startAudio(clip, tk) {
    var a = new Audio(clip.audio);
    a.playbackRate = nar.rate;
    nar.audio = a;
    a.onended = function () {
      if (tk === nar.token) finishNarration(tk);
    };
    a.onerror = function () {
      if (tk !== nar.token) return;
      nar.broken[clip.key] = true;
      nar.audio = null;
      nar.playing = false;
      updateNarUI();
      toast('音频打不开，已回落到文字计时');
      playNarration(true);
    };
    a.ontimeupdate = function () {
      if (tk !== nar.token || !a.duration) return;
      nar.pos = Math.min(1, a.currentTime / a.duration);
      paintProgress(nar.pos);
      cueTick(nar.pos);
    };
    var pr = a.play();
    if (pr && pr.catch)
      pr.catch(function () {
        if (tk !== nar.token) return;
        nar.broken[clip.key] = true;
        nar.audio = null;
        nar.playing = false;
        updateNarUI();
        playNarration(true);
      });
  }
  function finishNarration(tk) {
    if (tk !== nar.token) return;
    nar.playing = false;
    nar.pos = 1;
    paintProgress(1);
    updateNarUI();
    cueFinish(tk);
    scheduleAuto();
  }
  function paintProgress(p) {
    var a = $('#narProg'),
      b = $('#capProg');
    if (a) a.style.width = (p * 100).toFixed(1) + '%';
    if (b) b.style.width = (p * 100).toFixed(1) + '%';
  }
  function narrationHTML() {
    var clip = currentClip();
    return (
      '<section class="nar" id="narBox">' +
      '<div class="nar-head"><b><svg class="ic sm"><use href="#i-voice"></use></svg>解说</b>' +
      '<button type="button" class="nar-replay" data-act="nar-replay"><svg class="ic sm"><use href="#i-replay"></use></svg>重播</button></div>' +
      '<p class="nar-text" id="narText">' +
      esc(clip ? clip.text : '这一屏没有单独的解说词。') +
      '</p>' +
      '<div class="nar-bar"><i id="narProg"></i></div>' +
      '<p class="nar-state" id="narState"></p></section>'
    );
  }
  function updateNarUI() {
    var clip = currentClip(),
      st = $('#narState'),
      cap = $('#capText'),
      btn = $('#narBtn'),
      box = $('#narBox'),
      txt = '';
    if (!nar.on) txt = '解说已关 · 自动播放按固定间隔 · 字幕仍显示';
    else if (!clip) txt = '这一屏没有单独的解说词';
    else if (nar.broken[clip.key]) txt = '音频打不开，已回落文字计时';
    else if (!nar.unlocked) txt = '点一下页面，解说自动开始';
    else if (nar.playing)
      txt =
        (clip.audio ? '正在播放音频' : '按字数计时朗读中') +
        (nar.rate !== 1 ? ' · ' + nar.rate + ' 倍速' : '');
    else if (nar.pos >= 1) txt = '这一段读完' + (nar.rate !== 1 ? ' · ' + nar.rate + ' 倍速' : '');
    else txt = '准备中';
    if (st) st.textContent = txt;
    if (cap) cap.textContent = clip ? clip.text : '';
    if (btn) {
      btn.setAttribute('aria-pressed', String(nar.on));
      var lab = btn.querySelector('span');
      if (lab) lab.textContent = nar.on ? '解说 开' : '解说 关';
    }
    if (box) {
      box.classList.toggle('is-off', !nar.on);
      box.classList.toggle('is-playing', !!nar.playing);
    }
    paintProgress(nar.pos);
  }
  function setNarration(on) {
    nar.on = on;
    if (on) {
      if (nar.unlocked) playNarration(false);
    } else {
      stopNarration();
      nar.key = '';
      updateNarUI();
    }
    scheduleAuto();
  }
  function unlockNar() {
    if (nar.unlocked) return;
    nar.unlocked = true;
    if (nar.on) playNarration(false);
    scheduleAuto();
  }

  /* ---------- 高亮跟随：按口播稿关键词在文本里的位置计时 ---------- */
  var CUES = {
    's-home-new': [
      ['如故 Remo 的小程序', '.brandband'],
      ['还没有入会', '.today'],
      ['扫码入会', '.bb-cta'],
    ],
    's-join': [
      ['五百积分', '.join-perks'],
      ['专属顾问', '.perk@2'],
      ['再决定', '.join-store'],
    ],
    's-welcome': [
      ['五百积分到账', '.claim-hero'],
      ['沈鹿', '.advisor-card'],
      ['有人接得住', '.claim-note'],
    ],
    's-home-today': [
      ['会员卡上', '.member-card'],
      ['今日为你', '.today'],
      ['专属顾问', '.advisor-mini'],
    ],
    's-pref': [
      ['偏好档案', '.pref-intro'],
      ['喜欢什么', '.qblock@1'],
      ['预算多少', '.qblock@3'],
      ['燃料', '.pref-note'],
    ],
    's-profile': [
      ['Remo 记住的你', '.remember-card'],
      ['随时改', '.auth-card'],
      ['服务时间线', '.timeline'],
    ],
    's-service': [
      ['在线咨询页', '.svc-hero'],
      ['常见问题', '.faq'],
      ['转给专属顾问', '.svc-ai'],
    ],
    's-assistant': [
      ['不是从零开始猜', '.msg.me@1'],
      ['先读档案', '.msg.ai@2'],
      ['两件都避开', '.chat-products'],
    ],
    's-coupon': [
      ['一张券', '.ticket'],
      ['零元体验', '.ticket-main'],
      ['才留的这一张', '.coupon-note'],
    ],
    's-product': [
      ['价格、卖点', '.pd-info'],
      ['AI Remo', '.pd-ai'],
      ['从推荐到下单', '.pd-bar'],
    ],
    's-order': [
      ['地址、商品', '.address-card'],
      ['积分抵扣', '.order-rows'],
      ['沈鹿', '.advisor-bar'],
      ['微信支付', '#payBtn'],
    ],
    's-paid': [
      ['积分同时到账', '.paid-points'],
      ['顾问的副驾里', '.paid-flow'],
      ['不用再靠人记', '.paid-note'],
    ],
    's-me': [
      ['积分、订单', '.me-menu@1'],
      ['服务档案', '.me-menu@2'],
      ['氧气新肌', '.member-card'],
    ],
    's-points': [
      ['积分商城花', '.points-balance'],
      ['冰感按摩锤', '.gift-card@1'],
      ['再回来一次', '.points-note'],
    ],
    's-level': [
      ['四档权益', '.levels'],
      ['积分流水', '.ledger'],
      ['长关系', '.level-note'],
    ],
    's-home-remember': [
      ['面霜已经发出', '.today'],
      ['券也在', '.coupon-strip'],
      ['四万七千六百三十八', '.member-card'],
    ],
    's-kf': [
      ['AI 客服先接住', '.msg.ai@1'],
      ['订单、档案、用法', '.kf-context'],
      ['约顾问回访', '.handoff-card'],
    ],
    's-copilot': [
      ['副驾已经认出', '.cp-id'],
      ['买过三次', '.cp-stats'],
      ['先看这一屏', '.cp-brief'],
    ],
    's-copilot-draft': [
      ['给判断、给话术', '.cp-verdict'],
      ['由沈鹿自己点', '.cp-draft'],
      ['人确认了才生效', '.cp-memory'],
    ],
    's-board': [
      ['今天营收', '.board-kpis'],
      ['AI 接待占比', '.kpi@3'],
      ['四端闭环', '.board-loop'],
    ],
  };
  var CUE_KEEP = '.status,.nav,.tabbar,.kf-head,.winbar,.ai-dock';
  var CUE_LEAD = 0.03;
  var cue = { list: [], idx: -1, run: false, root: null, timer: 0 };

  function cueStop() {
    cue.run = false;
    cue.idx = -1;
    cue.list = [];
    cue.root = null;
    clearTimeout(cue.timer);
    cue.timer = 0;
    cueOff();
  }
  function cueOff() {
    if (!viewport) return;
    var el = viewport.querySelectorAll('.cue-on,.cue-off'),
      i;
    for (i = 0; i < el.length; i++) {
      el[i].classList.remove('cue-on', 'cue-off', 'cue-in', 'cue-glow');
      el[i].classList.add('cue-out');
      (function (n) {
        setTimeout(function () {
          if (n) n.classList.remove('cue-out');
        }, 420);
      })(el[i]);
    }
  }
  function cueStart(key, tk) {
    cueStop();
    cue.token = tk;
    var clip = clipFor(key),
      text = clip ? clip.text : '',
      defs = CUES[key] || [];
    if (!text || !defs.length) return;
    defs.forEach(function (d) {
      var at = text.indexOf(d[0]);
      if (at < 0) return;
      if (text.indexOf(d[0], at + 1) >= 0) return;
      cue.list.push({ r: clamp(at / text.length, 0, 1), sel: d[1] });
    });
    if (!cue.list.length) return;
    cue.list.sort(function (a, b) {
      return a.r - b.r;
    });
    cue.root = stepScreens[cur] || viewport;
    var g = GROUPS[STEPS[cur].g];
    cue.root.style.setProperty('--cue-glow', 'rgba(178,92,109,.12)');
    cue.root.style.setProperty('--accent', g ? g.color : '#b25c6d');
    cue.run = true;
  }
  function cueTick(pos) {
    if (!cue.run || stage.dataset.view !== 'story') return;
    var idx = -1,
      i;
    for (i = 0; i < cue.list.length; i++) {
      if (cue.list[i].r - CUE_LEAD <= pos) idx = i;
      else break;
    }
    if (idx < 0) return;
    if (idx === cue.idx && cue.list[idx].el && cue.list[idx].el.classList.contains('cue-on'))
      return;
    cue.idx = idx;
    cueShow(cue.list[idx]);
  }
  function cueFinish(tk) {
    clearTimeout(cue.timer);
    cue.timer = setTimeout(function () {
      if (tk === nar.token) cueStop();
    }, 1000);
  }
  function cueOne(sel) {
    var m = /^(.*?)@(\d+)(\s+.*)?$/.exec(sel);
    try {
      if (m) {
        var hit = (cue.root || document).querySelectorAll(m[1])[+m[2] - 1];
        return hit && m[3] ? hit.querySelector(m[3].trim()) : hit;
      }
      return (cue.root && cue.root.querySelector(sel)) || document.querySelector(sel);
    } catch (e) {
      return null;
    }
  }
  function cueFind(c) {
    var opts = c.sel.split(' | '),
      i,
      el;
    for (i = 0; i < opts.length; i++) {
      el = cueOne(opts[i]);
      if (
        el &&
        el.getBoundingClientRect().width > 0 &&
        getComputedStyle(el).visibility !== 'hidden'
      )
        return el;
    }
    return null;
  }
  function cueShow(c) {
    cueOff();
    c.el = cueFind(c);
    if (!c.el) return;
    var el = c.el,
      scr = cue.root,
      n = el,
      p,
      s,
      k;
    el.classList.add('cue-on', 'cue-glow');
    while (n && n !== scr && n !== viewport && n !== document.body) {
      p = n.parentElement;
      if (!p) break;
      if (!p.matches(CUE_KEEP)) {
        for (k = 0; k < p.children.length; k++) {
          s = p.children[k];
          if (s !== n && !s.hidden && !s.matches(CUE_KEEP)) s.classList.add('cue-off');
        }
      }
      n = p;
    }
    var box = el.closest('.body') || el.closest('.wx-msgs') || el.closest('.cp-brief');
    if (box) {
      var b = box.getBoundingClientRect(),
        r = el.getBoundingClientRect();
      var k2 = box.offsetHeight ? b.height / box.offsetHeight : 1;
      var top = (r.top - b.top) / k2,
        h = r.height / k2;
      if (!(top >= 4 && top + h <= box.clientHeight - 4)) {
        var toY = box.scrollTop + top - (box.clientHeight - h) / 2;
        box.scrollTo({ top: Math.max(0, toY), behavior: reduceMotion() ? 'auto' : 'smooth' });
      }
    }
  }

  /* ---------- 自动播放 ---------- */
  var autoOn = false,
    autoTimer = 0;
  function stopPlay() {
    autoOn = false;
    clearTimeout(autoTimer);
    autoTimer = 0;
    var lab = $('#playLab');
    if (lab) lab.textContent = '自动播放';
    var use = $('#playBtn') && $('#playBtn').querySelector('use');
    if (use) use.setAttribute('href', '#i-play');
  }
  function scheduleAuto() {
    clearTimeout(autoTimer);
    autoTimer = 0;
    if (!autoOn) return;
    if (narSound() && nar.playing) return;
    if (cur >= STEPS.length - 1) {
      stopPlay();
      return;
    }
    var delay = narSound() ? 1200 : reduceMotion() ? 2200 : 6500;
    autoTimer = setTimeout(function () {
      autoTimer = 0;
      if (!autoOn) return;
      if (cur >= STEPS.length - 1) {
        stopPlay();
        return;
      }
      go(cur + 1);
    }, delay);
  }

  /* ---------- 面板 / 步进条 / 切屏 ---------- */
  var nextProduct = null,
    currentProduct = 'cream';

  function renderPanel(i) {
    var s = STEPS[i],
      g = GROUPS[s.g];
    panelIn.style.setProperty('--accent', g.color);
    var html =
      '<div class="p-kicker"><i></i>' +
      esc(g.name + ' · ' + s.cap) +
      '</div>' +
      '<h1 class="p-title">' +
      esc(s.title) +
      '</h1>' +
      '<p class="p-lead">' +
      esc(s.lead) +
      '</p>';
    if (s.behind && s.behind.length) {
      html +=
        '<h2 class="p-sub">幕后</h2><ul class="p-list">' +
        s.behind
          .map(function (t) {
            return '<li>' + esc(t) + '</li>';
          })
          .join('') +
        '</ul>';
    }
    html +=
      '<div class="tags">' +
      s.tags
        .map(function (t) {
          return '<span class="tag">' + esc(t) + '</span>';
        })
        .join('') +
      '</div>';
    html += narrationHTML();
    panelIn.innerHTML = html;
    panelIn.style.animation = 'none';
    void panelIn.offsetWidth;
    panelIn.style.animation = '';
    updateNarUI();
  }

  function buildStepper() {
    groupsEl.innerHTML = '';
    GROUPS.forEach(function (g, gi) {
      var idxs = [];
      STEPS.forEach(function (s, i) {
        if (s.g === gi) idxs.push(i);
      });
      if (!idxs.length) return;
      var sg = document.createElement('div');
      sg.className = 'sg';
      sg.dataset.g = gi;
      sg.style.setProperty('--accent', g.color);
      var dots = document.createElement('div');
      dots.className = 'sg-dots';
      idxs.forEach(function (i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dot';
        b.dataset.i = i;
        b.setAttribute('aria-label', '第 ' + (i + 1) + ' 屏：' + STEPS[i].cap);
        b.title = STEPS[i].cap;
        dots.appendChild(b);
      });
      var nm = document.createElement('span');
      nm.className = 'sg-name';
      nm.textContent = g.name;
      sg.appendChild(dots);
      sg.appendChild(nm);
      groupsEl.appendChild(sg);
    });
  }
  function updateStepper() {
    var s = STEPS[cur],
      g = GROUPS[s.g];
    trackName.textContent = g.name + ' · ' + s.cap;
    trackIdx.textContent = cur + 1 + ' / ' + STEPS.length;
    groupsEl.style.setProperty('--accent', g.color);
    Array.prototype.forEach.call(groupsEl.querySelectorAll('.dot'), function (d) {
      var i = +d.dataset.i;
      d.classList.toggle('done', i < cur);
      d.classList.toggle('now', i === cur);
    });
    Array.prototype.forEach.call(groupsEl.querySelectorAll('.sg'), function (sg) {
      sg.classList.toggle('is-now', +sg.dataset.g === s.g);
    });
    var pb = $('#prevBtn'),
      nb = $('#nextBtn');
    if (pb) pb.disabled = cur <= 0;
    if (nb) nb.disabled = cur >= STEPS.length - 1;
  }

  function setTip(id, idx) {
    var sc = document.getElementById(id),
      lines = TIPS[id];
    if (!sc || !lines) return;
    var el = sc.querySelector('[data-tip-line]');
    if (el) el.textContent = lines[idx % lines.length];
    sc.dataset.tipIdx = String(idx % lines.length);
  }
  function tipNext() {
    var id = STEPS[cur].id,
      sc = stepScreens[cur];
    if (!TIPS[id]) {
      toast('这一屏没有可切换的提醒');
      return;
    }
    var idx = (+(sc.dataset.tipIdx || 0) + 1) % TIPS[id].length;
    setTip(id, idx);
  }

  function switchProduct(id) {
    var p = PRODUCTS[id] || PRODUCTS.cream;
    currentProduct = PRODUCTS[id] ? id : 'cream';
    var set = function (sel, txt) {
      var el = $(sel);
      if (el) el.textContent = txt;
    };
    set('#pdName', p.name);
    set('#pdSub', p.sub);
    set('#pdPrice', p.price);
    set('#pdOrig', p.orig);
    set('#pdFeat', p.feat);
    set('#pdDesc', p.desc);
    set('#pdAi', p.ai);
    var vis = $('#pdVisual');
    if (vis) vis.className = 'bottle ' + p.cls;
    var sw = document.querySelector('[data-act="switch-product"]');
    if (sw)
      sw.textContent =
        currentProduct === 'serum' ? '换一件：神经酰胺修护霜 ¥139' : '换一件：山椒素舒安精华 ¥308';
  }

  function toggleSwitch(sel) {
    var el = $(sel);
    if (!el) return;
    var on = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(on));
    el.classList.toggle('on', on);
  }
  function updateOrder() {
    var c = $('#couponSwitch'),
      p = $('#pointsSwitch');
    var coupon = c && c.getAttribute('aria-checked') !== 'false';
    var points = p && p.getAttribute('aria-checked') === 'true';
    var goods = 21800,
      off = coupon ? 3000 : 0,
      pt = points ? 500 : 0;
    var pay = goods - off - pt;
    var set = function (id, t) {
      var el = document.getElementById(id);
      if (el) el.textContent = t;
    };
    set('sumGoods', '¥' + (goods / 100).toFixed(2));
    set('sumCoupon', off ? '−¥' + (off / 100).toFixed(2) : '未使用');
    set('sumPoints', pt ? '−¥' + (pt / 100).toFixed(2) : '未使用');
    set('sumPay', '¥' + (pay / 100).toFixed(2));
    var btn = document.getElementById('payBtn');
    if (btn) btn.textContent = '微信支付 ¥' + (pay / 100).toFixed(2);
  }

  function claim() {
    var btn = $('#claimBtn');
    if (!btn || btn.dataset.done) return;
    btn.dataset.done = '1';
    btn.textContent = '已领取 · 已放入券包';
    btn.style.opacity = '.72';
    var card = $('#couponCard');
    if (card) card.classList.add('claimed');
    toast('已领取：山椒素舒安精华 0 元体验券');
  }

  function ask(kind) {
    var msgs = $('#msgs');
    if (!msgs) return;
    var q =
      { recommend: '有什么推荐？', order: '怎么查我的订单？', points: '积分怎么用？' }[kind] || '…';
    var a = ASK[kind] || '这个问题可以在正式环境里自由提问。';
    var me = document.createElement('div');
    me.className = 'msg me';
    me.innerHTML = '<div class="bubble">' + esc(q) + '</div>';
    var ai = document.createElement('div');
    ai.className = 'msg ai';
    ai.innerHTML = '<div class="bubble">' + esc(a) + '</div>';
    msgs.appendChild(me);
    msgs.appendChild(ai);
    msgs.scrollTo({ top: msgs.scrollHeight, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }

  function cpSend() {
    var b = $('#cpSend');
    if (b && b.dataset.done) return;
    if (b) {
      b.dataset.done = '1';
      b.textContent = '已递到输入框 ✓';
    }
    toast('已放入企微输入框，由沈鹿确认后发送');
  }
  function cpCard() {
    var b = $('#cpCardBtn'),
      card = $('#cpChatCard');
    if (b && b.dataset.done) return;
    if (card) {
      card.hidden = false;
      var box = card.closest('.wx-msgs');
      if (box) box.scrollTop = box.scrollHeight;
    }
    if (b) {
      b.dataset.done = '1';
      b.textContent = '已发卡 ✓';
    }
    toast('商品卡片已发进会话（演示）');
  }
  function cpMemory() {
    var b = $('#cpMemBtn'),
      box = $('#cpMemory');
    if (b && b.dataset.done) return;
    if (box) {
      box.classList.add('done');
      var pill = box.querySelector('.pill');
      if (pill) {
        pill.textContent = '已确认 · 已入档';
        pill.classList.remove('warn');
      }
    }
    if (b) {
      b.dataset.done = '1';
      b.textContent = '已入档 ✓';
      b.disabled = true;
    }
    toast('记忆已确认，顾问话术与 AI 回答都会用上');
  }

  function go(i, dir) {
    i = clamp(i, 0, STEPS.length - 1);
    if (i === cur && cur >= 0) {
      updateNarUI();
      return;
    }
    var fromId = cur >= 0 ? STEPS[cur].id : '';
    clearTimeout(autoTimer);
    autoTimer = 0;
    stopNarration();
    nar.key = '';
    stepScreens.forEach(function (sc, k) {
      sc.classList.toggle('is-on', k === i);
    });
    if (cur >= 0) device.dataset.dir = dir || (i > cur ? 'fwd' : 'back');
    prevId = hop && fromId && AT[fromId] !== i - 1 ? fromId : '';
    hop = false;
    cur = i;
    var s = STEPS[i],
      sc = stepScreens[i];
    device.classList.toggle('is-desk', s.kind === 'desk');
    device.dataset.kind = s.kind;
    stage.dataset.kind = s.kind;
    var body = sc.querySelector('.body') || sc.querySelector('.chat-body');
    if (body) body.scrollTop = 0;
    var msgs = sc.querySelector('#msgs');
    if (msgs) msgs.scrollTop = 0;
    if (s.id === 's-product') {
      if (nextProduct) {
        currentProduct = nextProduct;
        nextProduct = null;
      }
      switchProduct(currentProduct);
    }
    if (s.id === 's-order') updateOrder();
    if (s.id === 's-home-today' || s.id === 's-home-remember') setTip(s.id, 0);
    renderPanel(i);
    updateStepper();
    if (window.history && window.history.replaceState)
      window.history.replaceState(null, '', '#/' + s.id);
    layout();
    playNarration();
    scheduleAuto();
  }

  function layout() {
    var story = stage.dataset.view === 'story';
    if (!story) return;
    document.documentElement.classList.add('story-locked');
    var kind = device.classList.contains('is-desk') ? 'desk' : 'phone';
    var bw = kind === 'desk' ? 812 : 422,
      bh = kind === 'desk' ? 588 : 876;
    var barH = bar.offsetHeight,
      stepH = stepper.offsetHeight,
      hintH = hint.offsetHeight;
    var capH = getComputedStyle(caption).display === 'none' ? 0 : caption.offsetHeight;
    var wide = window.innerWidth > 1120;
    var availW = theatre.clientWidth - (wide ? 44 : 20);
    var availH = window.innerHeight - barH - 20 - stepH - hintH - capH - 40;
    var s = Math.min(1, availW / bw, availH / bh);
    if (!(s > 0.34)) s = 0.34;
    device.style.transform = 'scale(' + s + ')';
    deviceWrap.style.width = bw * s + 'px';
    deviceWrap.style.height = bh * s + 'px';
  }

  function renderOverview() {
    var w = overview.clientWidth - 56;
    if (w < 300) w = 300;
    var cols = w >= 1180 ? 5 : w >= 760 ? 4 : w >= 520 ? 3 : 2;
    var tw = Math.floor((w - (cols - 1) * 18) / cols);
    var ov = tw / 390;
    ovHost.style.setProperty('--cols', cols);
    ovHost.style.setProperty('--tw', tw + 'px');
    ovHost.style.setProperty('--ov', ov.toFixed(4));
    ovHost.innerHTML = '';
    STEPS.forEach(function (s, i) {
      var slot = document.createElement('div');
      slot.className = 'ov-slot';
      slot.dataset.i = i;
      var shot = document.createElement('div');
      shot.className = 'ov-shot' + (s.kind === 'desk' ? ' desk-thumb' : '');
      var cl = document.getElementById(s.id).cloneNode(true);
      cl.classList.add('is-on');
      cl.removeAttribute('id');
      Array.prototype.forEach.call(cl.querySelectorAll('[id]'), function (n) {
        n.removeAttribute('id');
      });
      shot.appendChild(cl);
      slot.appendChild(shot);
      var cap = document.createElement('div');
      cap.className = 'ov-cap';
      cap.textContent = i + 1 + ' · ' + s.cap;
      slot.appendChild(cap);
      ovHost.appendChild(slot);
    });
  }

  function setView(v) {
    if (stage.dataset.view === v) return;
    if (v === 'overview') {
      stopPlay();
      stopNarration();
      nar.key = '';
    }
    stage.dataset.view = v;
    Array.prototype.forEach.call(document.querySelectorAll('[data-view-btn]'), function (b) {
      b.setAttribute('aria-pressed', String(b.dataset.viewBtn === v));
    });
    if (v === 'story') {
      document.documentElement.classList.remove('story-locked');
      var keep = cur;
      cur = -1;
      go(keep < 0 ? 0 : keep, 'fwd');
      window.scrollTo(0, 0);
    } else {
      document.documentElement.classList.add('story-locked');
      renderOverview();
      overview.scrollTop = 0;
    }
  }

  function togglePlay() {
    if (autoOn) {
      stopPlay();
      return;
    }
    autoOn = true;
    var lab = $('#playLab');
    if (lab) lab.textContent = '暂停';
    var use = $('#playBtn') && $('#playBtn').querySelector('use');
    if (use) use.setAttribute('href', '#i-pause');
    scheduleAuto();
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', function (e) {
    var nr = e.target.closest('[data-act="nar-toggle"],[data-act="nar-replay"],[data-nar-rate]');
    if (nr) {
      if (nr.getAttribute('data-act') === 'nar-toggle') setNarration(!nar.on);
      else if (nr.getAttribute('data-act') === 'nar-replay') {
        unlockNar();
        playNarration(true);
      } else {
        nar.rate = +nr.getAttribute('data-nar-rate');
        if (nar.audio) nar.audio.playbackRate = nar.rate;
        Array.prototype.forEach.call(document.querySelectorAll('[data-nar-rate]'), function (b) {
          b.setAttribute('aria-pressed', String(+b.getAttribute('data-nar-rate') === nar.rate));
        });
        updateNarUI();
      }
      return;
    }
    var vb = e.target.closest('[data-view-btn]');
    if (vb) {
      setView(vb.dataset.viewBtn);
      return;
    }
    if (e.target.closest('#playBtn')) {
      togglePlay();
      return;
    }
    if (e.target.closest('#prevBtn')) {
      go(cur - 1, 'back');
      return;
    }
    if (e.target.closest('#nextBtn')) {
      go(cur + 1, 'fwd');
      return;
    }

    var done = e.target.closest('.dot');
    if (done) {
      if (stage.dataset.view !== 'story') setView('story');
      go(+done.dataset.i);
      return;
    }
    if (stage.dataset.view !== 'story') {
      var sl = e.target.closest('.ov-slot');
      if (sl) {
        setView('story');
        go(+sl.dataset.i, 'fwd');
      }
      return;
    }

    var back = e.target.closest('[data-act="back"]');
    if (back) {
      go(prevId ? AT[prevId] : cur - 1, 'back');
      return;
    }

    if (e.target.closest('#couponSwitch')) {
      toggleSwitch('#couponSwitch');
      updateOrder();
      return;
    }
    if (e.target.closest('#pointsSwitch')) {
      toggleSwitch('#pointsSwitch');
      updateOrder();
      return;
    }

    var chip = e.target.closest('.chips button');
    if (chip) {
      chip.classList.toggle('on');
      return;
    }

    if (e.target.closest('[data-tip-next]')) {
      tipNext();
      return;
    }

    var askBtn = e.target.closest('[data-ask]');
    if (askBtn) {
      ask(askBtn.dataset.ask);
      return;
    }

    var actEl = e.target.closest('[data-act]');
    if (actEl) {
      var a = actEl.dataset.act;
      if (a === 'claim') {
        claim();
        return;
      }
      if (a === 'switch-product') {
        switchProduct(actEl.dataset.product);
        return;
      }
      if (a === 'cp-send') {
        cpSend();
        return;
      }
      if (a === 'cp-card') {
        cpCard();
        return;
      }
      if (a === 'cp-memory') {
        cpMemory();
        return;
      }
    }

    var g = e.target.closest('[data-go]');
    if (g) {
      var id = g.dataset.go;
      if (g.dataset.product) {
        nextProduct = g.dataset.product;
        if (id === 's-product') {
          switchProduct(nextProduct);
          nextProduct = null;
        }
      }
      if (AT[id] >= 0) {
        hop = true;
        go(AT[id]);
      }
      return;
    }

    var t = e.target.closest('[data-toast]');
    if (t) {
      toast(t.dataset.toast);
      return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      if (stage.dataset.view !== 'story') return;
      var tg = e.target;
      if (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName)) return;
      if (tg && tg.isContentEditable) return;
      if (e.key === 'ArrowRight') go(cur + 1, 'fwd');
      else go(cur - 1, 'back');
      return;
    }
    if (e.key === ' ') {
      if (stage.dataset.view !== 'story') return;
      var t2 = e.target;
      if (t2 && (/^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(t2.tagName) || t2.isContentEditable))
        return;
      e.preventDefault();
      togglePlay();
    }
  });

  /* 浏览器要求用户操作一次才让出声：第一次点击/按键后开始解说 */
  document.addEventListener('click', unlockNar, true);
  document.addEventListener('keydown', unlockNar, true);

  window.addEventListener('resize', function () {
    if (stage.dataset.view === 'overview') renderOverview();
    else layout();
  });
  window.addEventListener('hashchange', function () {
    var id = (location.hash || '').slice(1).replace(/^\//, '');
    if (stage.dataset.view === 'story' && AT[id] >= 0 && id !== STEPS[cur].id)
      go(AT[id], AT[id] > cur ? 'fwd' : 'back');
  });

  buildStepper();
  layout();
  var start = AT[(location.hash || '').slice(1).replace(/^\//, '')];
  go(start >= 0 ? start : 0, 'fwd');
})();
