(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const desktopData = window.YUETIAN_YANGZHAI_DESKTOP_DATA || {};
  const surface = document.documentElement.dataset.yangzhai || 'desktop-preview';
  const mobilePreview = surface === 'mobile-preview' || surface === 'mobile';
  const storageKey = surface==='mobile' ? 'wentian-yangzhai-state-v1' : 'yuetian-yangzhai-'+surface+'-v1';
  // Same palace order, family mappings, text conversion as yangzhai.html. Show the full reading as in ed3404bc.
  const palaces = [
    { key: "xun", gua: "巽", dir: "东南", role: "长女位", defaultItem: "长女" },
    { key: "li", gua: "离", dir: "正南", role: "二女位", defaultItem: "二女" },
    { key: "kun", gua: "坤", dir: "西南", role: "母亲位", defaultItem: "母亲" },
    { key: "zhen", gua: "震", dir: "正东", role: "长子位", defaultItem: "长子" },
    { key: "center", gua: "中", dir: "中宫", role: "定位", defaultItem: "" },
    { key: "dui", gua: "兑", dir: "正西", role: "三女位", defaultItem: "三女" },
    { key: "gen", gua: "艮", dir: "东北", role: "三子位", defaultItem: "三子" },
    { key: "kan", gua: "坎", dir: "正北", role: "二子位", defaultItem: "二子" },
    { key: "qian", gua: "乾", dir: "西北", role: "父亲位", defaultItem: "父亲" }
  ];

  const options = [
    { label: "父亲", short: "父", type: "family" },
    { label: "母亲", short: "母", type: "family" },
    { label: "长子", short: "长子", type: "family" },
    { label: "长女", short: "长女", type: "family" },
    { label: "二子", short: "二子", type: "family" },
    { label: "二女", short: "二女", type: "family" },
    { label: "三子", short: "三子", type: "family" },
    { label: "三女", short: "三女", type: "family" },
    { label: "爷爷（外公）", short: "爷爷", type: "family", elderKey: "grandpa", mappedLabel: "父亲" },
    { label: "奶奶（外婆）", short: "奶奶", type: "family", elderKey: "grandma", mappedLabel: "母亲" },
    { label: "厨房", short: "厨", type: "space" },
    { label: "厕所", short: "厕", type: "space" },
    { label: "客厅", short: "厅", type: "space" },
    { label: "清空", short: "×", type: "clear" }
  ];

  const elderAgeDefaults = { grandpa: "65plus", grandma: "65plus" };
  const elderRoleCopy = {
    grandpa: {
      familyClass: "父位类",
      introNote: "现（爷爷、外公）居此位，65岁之前按父亲位解读。",
      retirementNote: "65岁后应退位（不再担一家之主的角色），退居东北位为佳。"
    },
    grandma: {
      familyClass: "母位类",
      introNote: "现（奶奶、外婆）居此位，65岁之前按母亲位解读。",
      retirementNote: "65岁后应退位（不再担一家之主的角色），退居东北位为佳。"
    }
  };

  const defaultPlacements = {
    xun: ["长女"],
    li: ["二女"],
    kun: ["母亲"],
    zhen: ["长子"],
    dui: ["三女"],
    gen: ["三子"],
    kan: ["二子"],
    qian: ["父亲"]
  };

  const roleGua = desktopData.roleGua || { 父亲: "乾", 母亲: "坤", 长子: "震", 长女: "巽", 二子: "坎", 二女: "离", 三子: "艮", 三女: "兑" };
  const hexPairs = {
    "乾-乾": ["1", "乾为天", "父亲居西北角"], "坤-坤": ["2", "坤为地", "母亲居西南角"], "坎-震": ["3", "水雷屯", "二子居正东"], "艮-坎": ["4", "山水蒙", "三子居正北"],
    "坎-乾": ["5", "水天需", "二子居西北角"], "乾-坎": ["6", "天水讼", "父亲居正北"], "坤-坎": ["7", "地水师", "母亲居正北"], "坎-坤": ["8", "水地比", "二子居西南角"],
    "巽-乾": ["9", "风天小畜", "长女居西北角"], "乾-兑": ["10", "天泽履", "父亲居正西"], "坤-乾": ["11", "地天泰", "母亲居西北角"], "乾-坤": ["12", "天地否", "父亲居西南角"],
    "乾-离": ["13", "天火同人", "父亲居正南"], "离-乾": ["14", "火天大有", "二女居西北角"], "坤-艮": ["15", "地山谦", "母亲居东北角"], "震-坤": ["16", "雷地豫", "长子居西南角"],
    "兑-震": ["17", "泽雷随", "三女居正东"], "艮-巽": ["18", "山风蛊", "三子居东南角"], "坤-兑": ["19", "地泽临", "母亲居正西"], "巽-坤": ["20", "风地观", "长女居西南角"],
    "离-震": ["21", "火雷噬嗑", "二女居正东"], "艮-离": ["22", "山火贲", "三子居正南"], "艮-坤": ["23", "山地剥", "三子居西南角"], "坤-震": ["24", "地雷复", "母亲居正东"],
    "乾-震": ["25", "天雷无妄", "父亲居正东"], "艮-乾": ["26", "山天大畜", "三子居西北角"], "艮-震": ["27", "山雷颐", "三子居正东"], "兑-巽": ["28", "泽风大过", "三女居东南角"],
    "坎-坎": ["29", "坎为水", "二子居正北"], "离-离": ["30", "离为火", "二女居正南"], "兑-艮": ["31", "泽山咸", "三女居东北角"], "震-巽": ["32", "雷风恒", "长子居东南角"],
    "乾-艮": ["33", "天山遁", "父亲居东北角"], "震-乾": ["34", "雷天大壮", "长子居西北角"], "离-坤": ["35", "火地晋", "二女居西南角"], "坤-离": ["36", "地火明夷", "母亲居正南"],
    "巽-离": ["37", "风火家人", "长女居正南"], "离-兑": ["38", "火泽睽", "二女居正西"], "坎-艮": ["39", "水山蹇", "二子居东北角"], "震-坎": ["40", "雷水解", "长子居正北"],
    "艮-兑": ["41", "山泽损", "三子居正西"], "巽-震": ["42", "风雷益", "长女居正东"], "兑-乾": ["43", "泽天夬", "三女居西北角"], "乾-巽": ["44", "天风姤", "父亲居东南角"],
    "兑-坤": ["45", "泽地萃", "三女居西南角"], "坤-巽": ["46", "地风升", "母亲居东南角"], "兑-坎": ["47", "泽水困", "三女居正北"], "坎-巽": ["48", "水风井", "二子居东南角"],
    "兑-离": ["49", "泽火革", "三女居正南"], "离-巽": ["50", "火风鼎", "二女居东南角"], "震-震": ["51", "震为雷", "长子居正东"], "艮-艮": ["52", "艮为山", "三子居东北角"],
    "巽-艮": ["53", "风山渐", "长女居东北角"], "震-兑": ["54", "雷泽归妹", "长子居正西"], "震-离": ["55", "雷火丰", "长子居正南"], "离-艮": ["56", "火山旅", "二女居东北角"],
    "巽-巽": ["57", "巽为风", "长女居东南角"], "兑-兑": ["58", "兑为泽", "三女居正西"], "巽-坎": ["59", "风水涣", "长女居正北"], "坎-兑": ["60", "水泽节", "二子居正西"],
    "巽-兑": ["61", "风泽中孚", "长女居正西"], "震-艮": ["62", "雷山小过", "长子居东北角"], "坎-离": ["63", "水火既济", "二子居正南"], "离-坎": ["64", "火水未济", "二女居正北"]
  };

  const spaceRules = desktopData.spaceRules || {
    厨房: { preferredPalaces: ["kan", "dui"], text: "厨房为刀象，手机端逻辑保留为坎位或兑位更适配。" },
    厕所: { preferredPalaces: [], text: "厕所主是非、口舌、官司、破财，宜避开重要主位。" },
    客厅: { preferredPalaces: ["kun"], text: "客厅如客人，手机端逻辑保留为坤位更适配。" }
  };
  const hexIndex = desktopData.hexIndex || {};
  const hexReadings = desktopData.hexReadings || {};
  const sourceTitle = desktopData.sourceTitle || "倪海厦《地脉道》";

  const getPalace = (key) => palaces.find((palace) => palace.key === key) || palaces[0];
  const getOption = (label) => options.find((item) => item.label === label) || { label, short: label.slice(0, 1), type: "family" };
  const getMappedLabel = (label) => getOption(label).mappedLabel || label;
  const getElderAgeValue = (elderKey) => state.elderAges?.[elderKey] || elderAgeDefaults[elderKey] || "65plus";
  const getDisplayLabel = (label, mode = "default") => {
    const option = getOption(label);
    if (!option.elderKey) return label;
    if (mode === "pill") {
      return option.short;
    }
    if (mode === "selection") {
      return option.label;
    }
    if (mode === "tooltip") {
      return option.label;
    }
    return option.label;
  };
  const getElderReadingLines = (label) => {
    const option = getOption(label);
    if (!option.elderKey) return [];
    const copy = elderRoleCopy[option.elderKey];
    return [copy.introNote];
  };
  const getElderClosingLines = (label) => {
    const option = getOption(label);
    if (!option.elderKey || getElderAgeValue(option.elderKey) === "under65") return [];
    const copy = elderRoleCopy[option.elderKey];
    return [copy.retirementNote];
  };
  const getItems = (key) => Array.isArray(state.placements[key]) ? state.placements[key] : [];
  const getPlacementCount = () => Object.values(state.placements).reduce((total, items) => total + (Array.isArray(items) ? items.length : 0), 0);
  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
  const formatReadingText = (text) => String(text || "")
    .replace(/\s+/g, "")
    .replace(/([：:])(?=[一二三四五六七八九十]、)/g, "$1\n")
    .replace(/。(?=[一二三四五六七八九十]、)/g, "。\n")
    .replace(/([，,])(?=[一二三四五六七八九十]、)/g, "$1\n")
    .replace(/。(?=\S)/g, "。\n")
    .trim();
  const traditionalToSimplified = {
    "與": "与", "為": "为", "須": "须", "長": "长", "變": "变", "將": "将", "則": "则", "時": "时",
    "陽": "阳", "親": "亲", "從": "从", "勞": "劳", "怨": "怨", "連": "连", "適": "适", "齡": "龄",
    "東": "东", "廣": "广", "產": "产", "讀": "读", "樂": "乐", "慶": "庆", "陳": "陈", "應": "应",
    "歡": "欢", "於": "于", "後": "后", "歲": "岁", "離": "离", "馬": "马", "遠": "远", "廚": "厨",
    "廁": "厕", "廳": "厅", "宮": "宫", "卦": "卦", "現": "现", "見": "见", "來": "来", "這": "这",
    "個": "个", "內": "内", "會": "会", "幾": "几", "間": "间", "開": "开", "關": "关", "係": "系",
    "職": "职", "業": "业", "財": "财", "貴": "贵", "賤": "贱", "買": "买", "賣": "卖", "進": "进",
    "還": "还", "過": "过", "應": "应", "順": "顺", "斷": "断", "論": "论", "註": "注", "記": "记",
    "點": "点", "國": "国", "獨": "独", "體": "体", "書": "书", "學": "学", "氣": "气", "無": "无",
    "實": "实", "審": "审", "認": "认", "讓": "让", "說": "说", "語": "语", "讀": "读", "寫": "写",
    "幫": "帮", "辦": "办", "對": "对", "當": "当", "當": "当", "條": "条", "號": "号", "萬": "万",
    "區": "区", "壓": "压", "壽": "寿", "陰": "阴", "險": "险", "難": "难", "雙": "双", "單": "单",
    "發": "发", "復": "复", "歸": "归", "臺": "台", "禮": "礼", "義": "义", "藝": "艺", "靈": "灵",
    "雲": "云", "運": "运", "澤": "泽", "風": "风", "雷": "雷", "澤": "泽", "豫": "豫",
    "厭": "厌", "煩": "烦", "興": "兴", "憂": "忧", "懼": "惧", "屢": "屡", "錯": "错", "恥": "耻"
  };
  Object.assign(traditionalToSimplified, {
    "舉": "举", "達": "达", "級": "级", "晉": "晋", "領": "领", "導": "导", "統": "统", "責": "责",
    "賢": "贤", "負": "负", "樣": "样", "義": "义", "戰": "战", "權": "权", "賺": "赚", "願": "愿",
    "趨": "趋", "擺": "摆", "佈": "布", "顧": "顾", "兇": "凶", "異": "异", "潑": "泼", "婦": "妇",
    "毆": "殴", "產": "产", "賭": "赌", "錢": "钱", "禍": "祸", "獄": "狱", "獲": "获", "謀": "谋",
    "慮": "虑", "聽": "听", "擇": "择", "纏": "缠", "訟": "讼", "臥": "卧", "脫": "脱", "諸": "诸",
    "禿": "秃", "豐": "丰", "祿": "禄", "對": "对", "強": "强", "親": "亲", "員": "员", "警": "警",
    "醫": "医", "傳": "传", "綁": "绑", "綠": "绿", "綱": "纲", "經": "经", "緣": "缘", "線": "线",
    "緊": "紧", "縣": "县", "總": "总", "績": "绩", "繼": "继", "續": "续", "纔": "才", "羅": "罗",
    "擔": "担", "據": "据", "據": "据", "據": "据", "據": "据", "據": "据", "爭": "争", "爾": "尔",
    "爐": "炉", "牽": "牵", "狀": "状", "獻": "献", "獵": "猎", "獸": "兽", "環": "环", "療": "疗",
    "盡": "尽", "監": "监", "盤": "盘", "盧": "卢", "瞭": "了", "矯": "矫", "礙": "碍", "禪": "禅",
    "穩": "稳", "窺": "窥", "竊": "窃", "築": "筑", "簡": "简", "糾": "纠", "約": "约", "紅": "红",
    "級": "级", "紀": "纪", "納": "纳", "紛": "纷", "終": "终", "組": "组", "結": "结", "絕": "绝",
    "給": "给", "絞": "绞", "絡": "络", "綁": "绑", "綜": "综", "綠": "绿", "維": "维", "綱": "纲",
    "網": "网", "綿": "绵", "緊": "紧", "緒": "绪", "緩": "缓", "編": "编", "緣": "缘", "線": "线",
    "縛": "缚", "縱": "纵", "縣": "县", "總": "总", "績": "绩", "繫": "系", "續": "续", "罵": "骂",
    "羅": "罗", "罰": "罚", "聖": "圣", "聞": "闻", "聯": "联", "聲": "声", "聰": "聪", "肅": "肃",
    "脅": "胁", "脈": "脉", "臉": "脸", "臟": "脏", "舊": "旧", "艱": "艰", "莊": "庄", "萬": "万",
    "葉": "叶", "著": "着", "號": "号", "處": "处", "虛": "虚", "蟲": "虫", "蠱": "蛊", "衛": "卫",
    "衝": "冲", "袞": "衮", "裝": "装", "製": "制", "複": "复", "褲": "裤", "覺": "觉", "觀": "观",
    "規": "规", "視": "视", "覽": "览", "觸": "触", "訣": "诀", "該": "该", "詳": "详", "誤": "误",
    "誌": "志", "誦": "诵", "誘": "诱", "語": "语", "誠": "诚", "誤": "误", "調": "调", "談": "谈",
    "請": "请", "諒": "谅", "諸": "诸", "諾": "诺", "謀": "谋", "謂": "谓", "謙": "谦", "講": "讲",
    "謝": "谢", "謠": "谣", "證": "证", "識": "识", "譯": "译", "議": "议", "護": "护", "變": "变",
    "讓": "让", "豈": "岂", "豎": "竖", "豬": "猪", "貓": "猫", "貝": "贝", "負": "负", "貞": "贞",
    "貫": "贯", "責": "责", "貯": "贮", "貴": "贵", "貸": "贷", "費": "费", "賀": "贺", "賁": "贲",
    "賊": "贼", "賓": "宾", "賜": "赐", "賞": "赏", "賢": "贤", "賣": "卖", "質": "质", "賬": "账",
    "賴": "赖", "賺": "赚", "贈": "赠", "贊": "赞", "趕": "赶", "趙": "赵", "跡": "迹", "踐": "践",
    "躊": "踌", "躍": "跃", "躑": "踯", "軀": "躯", "車": "车", "軌": "轨", "軍": "军", "軟": "软",
    "較": "较", "輔": "辅", "輕": "轻", "輩": "辈", "輪": "轮", "輯": "辑", "輸": "输", "轄": "辖",
    "辭": "辞", "邊": "边", "遞": "递", "遷": "迁", "選": "选", "遺": "遗", "遲": "迟", "遼": "辽",
    "邁": "迈", "還": "还", "邇": "迩", "郵": "邮", "鄉": "乡", "鄧": "邓", "鄭": "郑", "酈": "郦",
    "醜": "丑", "醫": "医", "釀": "酿", "釋": "释", "釐": "厘", "針": "针", "鈔": "钞", "鈴": "铃",
    "鉅": "巨", "鉛": "铅", "銅": "铜", "銘": "铭", "銳": "锐", "鋒": "锋", "錦": "锦", "錯": "错",
    "錄": "录", "鍊": "炼", "鍋": "锅", "鎮": "镇", "鏡": "镜", "鐵": "铁", "鑑": "鉴", "鑰": "钥",
    "長": "长", "門": "门", "閃": "闪", "閉": "闭", "開": "开", "閑": "闲", "間": "间", "閣": "阁",
    "閩": "闽", "閱": "阅", "闆": "板", "闊": "阔", "關": "关", "闡": "阐", "闢": "辟", "隊": "队",
    "階": "阶", "隨": "随", "隱": "隐", "雜": "杂", "雞": "鸡", "難": "难", "霧": "雾", "靈": "灵",
    "靜": "静", "鞏": "巩", "韋": "韦", "韌": "韧", "韓": "韩", "韻": "韵", "頁": "页", "頂": "顶",
    "項": "项", "順": "顺", "須": "须", "頌": "颂", "預": "预", "頑": "顽", "領": "领", "頗": "颇",
    "頻": "频", "題": "题", "額": "额", "顏": "颜", "顯": "显", "願": "愿", "顧": "顾", "風": "风",
    "颱": "台", "飄": "飘", "飛": "飞", "飯": "饭", "飲": "饮", "飾": "饰", "餘": "余", "館": "馆",
    "饒": "饶", "馬": "马", "馮": "冯", "駐": "驻", "駕": "驾", "騎": "骑", "騙": "骗", "驚": "惊",
    "驟": "骤", "體": "体", "鬧": "闹", "鬚": "须", "鬥": "斗", "魚": "鱼", "魯": "鲁", "鮮": "鲜",
    "鳥": "鸟", "鳳": "凤", "鳴": "鸣", "鴻": "鸿", "鵬": "鹏", "麗": "丽", "麥": "麦", "黃": "黄",
    "點": "点", "黨": "党", "齊": "齐", "齋": "斋", "齒": "齿", "齡": "龄", "龍": "龙", "龜": "龟"
  });
  const getHanVariant = () => {
    const lang = `${document.documentElement.lang || navigator.language || "zh-CN"}`.toLowerCase();
    return /hant|zh-tw|zh-hk|zh-mo/.test(lang) ? "traditional" : "simplified";
  };
  const simplifiedToTraditional = Object.entries(traditionalToSimplified).reduce((map, [traditional, simplified]) => {
    if (!map[simplified]) map[simplified] = traditional;
    return map;
  }, {});
  const convertHanText = (text, map) => [...String(text || "")].map((char) => map[char] || char).join("");
  const toSimplified = (text) => convertHanText(text, traditionalToSimplified);
  const toTraditional = (text) => convertHanText(text, simplifiedToTraditional);
  const formatHanText = (text) => getHanVariant() === "traditional" ? toTraditional(text) : toSimplified(text);
  const applyHanVariant = (root) => {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const converted = formatHanText(node.nodeValue);
      if (converted !== node.nodeValue) node.nodeValue = converted;
    });
  };
  const getHexEntry = (label, palace) => {
    const upper = roleGua[getMappedLabel(label)];
    if (!upper || !palace?.gua) return null;
    const key = `${upper}-${palace.gua}`;
    const indexed = hexIndex[key];
    if (indexed) return indexed;
    const legacy = hexPairs[key];
    return legacy ? { no: legacy[0], name: legacy[1], index: legacy[2] } : null;
  };
  const getHexReading = (hex) => hex ? (hexReadings[Number(hex.no)] || null) : null;
  // Never substitute a quote or an editorial summary for the original text.
  const getReadingText = (reading) => reading?.original || "";
  function buildResults() {
    const results = [];
    palaces
      .filter((palace) => palace.key !== "center")
      .forEach((palace) => getItems(palace.key).forEach((label) => {
        const option = getOption(label);
        const mappedLabel = getMappedLabel(label);
        const readingLines = getElderReadingLines(label);
        const displayLabel = getDisplayLabel(label, "default");
        const number = results.length + 1;
        const base = {
          number,
          palaceKey: palace.key,
          palaceTitle: `${palace.gua}宫 · ${palace.dir}`,
          palaceRole: palace.role,
          label: displayLabel,
          rawLabel: label
        };
        if (option.type === "space") {
          const rule = spaceRules[label] || {};
          const matched = (rule.preferredPalaces || []).includes(palace.key);
          const text = formatHanText(formatReadingText(rule.original) || "空间象义待补。");
          results.push({
            ...base,
            tag: matched ? "方位适配" : "位置待调",
            title: `${label}在${palace.gua}宫 · ${palace.dir}`,
            body: `${text}\n当前：${palace.gua}宫(${palace.dir})。`,
            source: formatHanText(rule.source || sourceTitle)
          });
          return;
        }
        const hex = getHexEntry(label, palace);
        const matched = mappedLabel === palace.defaultItem;
        const reading = getHexReading(hex);
        const originalText = formatHanText(formatReadingText(getReadingText(reading)));
        const closingLines = getElderClosingLines(label);
        const bodyLines = [...readingLines, hex ? (originalText || "原文待核。") : `已安位到${palace.dir}，该组合暂无索引。`, ...closingLines];
        results.push({
          ...base,
          tag: matched ? "本位相合" : "卦象解读",
          title: formatHanText(hex ? `${displayLabel}住${palace.gua}宫 · 第${hex.no}卦 ${hex.name}` : `${displayLabel}住${palace.gua}宫`),
          body: bodyLines.join("\n"),
          source: formatHanText(reading?.source || sourceTitle)
        });
      }));
    return results;
  }

  const positions = palaces.filter(p => p.key !== 'center');
  const families = options.filter(o => o.type === 'family');
  const spaces = options.filter(o => o.type === 'space');
  const icons = ['kitchen','bath','living'];
  const trigrams = {qian:7,dui:3,li:5,zhen:1,xun:6,kan:2,gen:4,kun:0};
  const icon = name => `<svg aria-hidden="true"><use href="#${name}"/></svg>`;
  const state = {active:'xun', placements:{}, elderAges:{...elderAgeDefaults}, analyzed:false, activeResult:0};
  const guided=mobilePreview && !!$('#draftActions');
  try {
    const saved = !guided && JSON.parse(localStorage.getItem(storageKey));
    if(saved && positions.some(p=>p.key===saved.active)) {
      state.active = saved.active;
      for (const key of Object.keys(elderAgeDefaults)) {
        if (saved.elderAges?.[key]==='under65') state.elderAges[key]='under65';
      }
      for (const {key} of positions) {
        const items = saved.placements?.[key];
        if (Array.isArray(items)) state.placements[key] = items.filter(label => options.some(o => o.type !== 'clear' && o.label === label));
      }
      state.analyzed = !!saved.analyzed && !!getPlacementCount();
      if (Number.isInteger(saved.activeResult)) state.activeResult = saved.activeResult;
    }
  } catch { /* Browser storage is optional. */ }

  const grid = $('#palaceGrid');
  const resultGrid = $('#resultGrid');
  const queue = $('#locatorQueue select');
  const portrait = i => `<span class="face" style="background-position:${(i%5)*25}% ${i>=5?100:0}%" aria-hidden="true"></span>`;
  const trigram = key => `<svg class="gua" viewBox="0 0 28 21" aria-hidden="true">${[2,1,0].map((n,i) =>
    `<path d="M0 ${3+i*7}${trigrams[key] & (1<<n) ? 'h28' : 'h11m6 0h11'}"/>`).join('')}</svg>`;
  function badge(label) {
    const i = families.findIndex(o=>o.label===label);
    return i >= 0 ? portrait(i) : icon(icons[spaces.findIndex(o=>o.label===label)]);
  }
  function makeBoard(demo) {
    const tag = demo ? 'div' : 'button';
    return palaces.map(p => p.key === 'center'
      ? '<div class="center"><img draggable="false" src="../images/yangzhai-usage/preview-villa.webp" alt="房屋中心"><b>中宫</b></div>'
      : `<${tag} class="palace-cell" ${demo ? '' : 'data-palace="'+p.key+'"'}>
          <span class="palace-top"><strong>${p.dir}</strong><span>${trigram(p.key)}${p.gua}</span></span>
          <span class="palace-role">${p.role}</span><span class="items"></span><span class="cell-action"></span>
        </${tag}>`).join('');
  }
  grid.innerHTML = makeBoard(false);
  for (const [selector,group] of [['#optionGrid',families],['#spaces',spaces]]) {
    $(selector).innerHTML = group.map(o=>`<button class="option-btn" data-option="${o.label}">
      ${badge(o.label)}<span>${o.label.replace('（','(').replace('）',')')}</span></button>`).join('');
  }

  const cells = new Map([...grid.querySelectorAll('[data-palace]')].map(cell=>[cell.dataset.palace,cell]));
  const undoStack = [];
  let directionChosen = !!getPlacementCount();
  let pending = null;
  let readings = [];
  let lastReading;
  let activeKey;
  function confirmPlacement(title,body,button,apply) {
    const dialog=$('#placementConfirm');
    $('#placementTitle').textContent=title;
    dialog.querySelector('p').textContent=body;
    const accept=$('#applyPlacement');
    accept.textContent=button;
    accept.onclick=()=>{dialog.close();apply()};
    dialog.showModal();
  }
  function parseDraft(raw) {
    let data;
    try {data=JSON.parse(raw)} catch {return null}
    if (surface==='mobile' && !(data?.version>=3)) return null;
    const placements={};
    for (const {key} of positions) {
      let group=data?.placements?.[key];
      if (typeof group==='string') group=[group];
      if (!Array.isArray(group)) continue;
      const items=[...new Set(group.filter(label=>options.some(o=>o.type!=='clear' && o.label===label)))];
      if (items.length) placements[key]=items;
    }
    if (!Object.keys(placements).length) return null;
    const elderAges={...elderAgeDefaults};
    for (const key of Object.keys(elderAges)) if(data?.elderAges?.[key]==='under65') elderAges[key]='under65';
    const last=data?.activePalace ?? data?.active;
    const active=Object.hasOwn(placements,last) ? last : Object.keys(placements)[0];
    return {placements,elderAges,active};
  }
  function restoreDraft(data) {
    Object.assign(state, data || {placements:{},elderAges:{...elderAgeDefaults},active:'xun'},
      {analyzed:false,activeResult:0});
    undoStack.length=0;
    directionChosen=!!data;
    pending=null;
    readings=[];
    lastReading=null;
    $('#workbench').classList.remove('picking');
    render();
    window.scrollTo(0,0);
  }
  const draft=guided ? window.createYangzhaiDraft({
    key:storageKey, parse:parseDraft, restore:restoreDraft, confirm:confirmPlacement
  }) : null;
  if (guided) {
    $('#miniGrid').innerHTML=palaces.map(()=>'<i></i>').join('');
    $('#clearPeople').addEventListener('click',()=>{
      const placements={...state.placements};
      setItems(placements,state.active,new Set(getItems(state.active).filter(label=>getOption(label).type==='space')));
      changePlacements(placements);
    });
  }
  function updateItems(area, items, selected) {
    if (mobilePreview) {
      const signature=items.join('|');
      if (area.dataset.pieces===signature) return;
      area.dataset.pieces=signature;
      const rooms=items.filter(label=>getOption(label).type==='space').length;
      const people=items.length-rooms;
      const summary=[people && people+'人',rooms && rooms+'室'].filter(Boolean).join(' · ');
      if (guided && people) {
        const names=items.filter(label=>getOption(label).type==='family');
        const portraits=names.slice(0,2).map(label=>`<span class="chip" data-piece="${escapeHtml(label)}">${badge(label)}</span>`).join('');
        const caption=items.length===1 ? getDisplayLabel(items[0],'pill') : summary;
        area.innerHTML=`<span class="residents">${portraits}</span><span class="occupancy">${escapeHtml(caption)}</span>`;
        return;
      }
      area.innerHTML=!items.length ? '<span class="plus" aria-hidden="true">＋</span>' :
        items.length===1 ? `<span class="chip" data-piece="${escapeHtml(items[0])}">${escapeHtml(getDisplayLabel(items[0],'pill'))}</span>` :
        `<span class="occupancy">${summary}</span>`;
      return;
    }
    // Keep existing pieces in place while paging the text.
    const visible = items.slice(0,2);
    if (selected && !visible.includes(selected)) visible[1] = selected;
    const signature = visible.join('|') + ':' + items.length;
    if (area.dataset.pieces !== signature) {
      area.dataset.pieces = signature;
      area.classList.toggle('single',items.length===1);
      area.innerHTML = !items.length ? '<span class="plus">＋</span>' :
        visible.map(label=>`<span class="chip" data-piece="${escapeHtml(label)}">${items.length===1 ? badge(label) : ''}${escapeHtml(getDisplayLabel(label,'pill'))}</span>`).join('') +
        (items.length>2 ? '<span class="more">+'+(items.length-2)+'</span>' : '');
    }
    for (const chip of area.querySelectorAll('.chip')) chip.classList.toggle('now',chip.dataset.piece===selected);
  }
  for (const [key,cell] of cells) {
    const slot=palaces.indexOf(getPalace(key));
    cell.style.setProperty('--i',slot%3+Math.floor(slot/3));
  }
  function render() {
    if (!readings[state.activeResult]) state.activeResult = 0;
    const current = state.analyzed ? readings[state.activeResult] : null;
    if (current) state.active = current.palaceKey;
    const palace = getPalace(state.active);
    $('#pickerStage').hidden = state.analyzed;
    $('#results').hidden = !state.analyzed;
    $('#workbench').classList.toggle('reading',state.analyzed);
    if (activeKey !== state.active) {
      activeKey = state.active;
      if (guided) {
        $('#activePalaceName').textContent=palace.dir;
        [...$('#miniGrid').children].forEach((node,i)=>node.classList.toggle('here',palaces[i]===palace));
      } else if (mobilePreview) $('#activePalaceName').textContent = palace.dir;
      else {
        $('#activePalaceName').innerHTML = trigram(palace.key)+palace.dir+' · '+palace.gua+'宫';
        $('#activePalaceRole').textContent = palace.role;
      }
    }
    for (const p of positions) {
      const cell = cells.get(p.key);
      const active = directionChosen && p.key === state.active;
      const items = getItems(p.key);
      cell.classList.toggle('is-active',active);
      cell.setAttribute('aria-pressed', String(active));
      cell.disabled = state.analyzed && !items.length;
      cell.classList.toggle('filled',!!items.length);
      const prompt=state.analyzed ? (!items.length ? '未安排' : active ? '正在看' : '看解读 ›') : '';
      const action=cell.querySelector('.cell-action');
      if (action.textContent!==prompt) action.textContent=prompt;
      cell.title = [p.dir,p.gua+'宫',...items].join(' · ');
      if (mobilePreview) cell.setAttribute('aria-label', [p.dir,...items].join('，'));
      updateItems(cell.querySelector('.items'),items,active && current ? current.rawLabel : null);
    }
    if (current) showReading(current);
    else {
      const items = getItems(state.active);
      const count = getPlacementCount();
      const next = !directionChosen ? 'direction' : !items.length ? 'person' : 'result';
      $('#pickerStage').dataset.next = next;
      if (mobilePreview) {
        if (guided) {
          $('#clearPeople').hidden=!items.some(label=>getOption(label).type==='family');
          $('#clearPeople').setAttribute('aria-label','清空'+palace.dir+'的人员');
        }
        $('#undoReset').hidden = directionChosen || !undoStack.length;
        if (!directionChosen) $('#workbench').classList.remove('picking');
        const ages=$('#ages');
        for (const group of ages.querySelectorAll('fieldset')) {
          const key=group.querySelector('input').dataset.age;
          group.hidden=!items.some(label=>getOption(label).elderKey===key);
          for (const input of group.querySelectorAll('input')) input.checked=input.value===state.elderAges[key];
        }
        ages.hidden=!ages.querySelector('fieldset:not([hidden])');
      } else {
        $('#firstHint span').textContent = pending ? '点左边的方位，放入'+pending : '先点左边的方位，选房间的位置';
        $('.hint').textContent = !directionChosen ? '按实际居住位置安排，也可以拖动头像到左边。' :
          !items.length ? '已选'+palace.dir+'，请点下方的家人或房间。' :
          '已安排 '+count+' 项。可继续选方位，或点下方“查看解读”。';
      }
      document.querySelectorAll('.option-btn').forEach(btn=>{
        btn.setAttribute('aria-pressed',String(pending===btn.dataset.option || items.includes(btn.dataset.option)));
      });
      $('[data-option="清空"] span').textContent='清空'+palace.dir;
      $('[data-action="reset"]').disabled=!getPlacementCount();
      $('[data-option="清空"]').disabled = !items.length;
      $('[data-action="analyze"]').disabled = !getPlacementCount();
      $('[data-action="undo"]').disabled = !undoStack.length;
    }
    if (draft) draft.update(state);
    else { try { localStorage.setItem(storageKey,JSON.stringify(state)); } catch {} }
  }

  function analyze(restore = false) {
    if (!readings.length) {
      readings = buildResults();
      if (mobilePreview) {
        const choices=$('#readingChoices');
        choices.hidden=readings.length<2;
        // Repeat the direction only when the same label appears in several rooms.
        const counts=new Map();
        for (const {rawLabel} of readings) counts.set(rawLabel,(counts.get(rawLabel)||0)+1);
        choices.innerHTML=readings.map((item,i)=>{
          const name=getDisplayLabel(item.rawLabel,'pill');
          const dir=getPalace(item.palaceKey).dir;
          const suffix=counts.get(item.rawLabel)>1 ? '<small>'+dir+'</small>' : '';
          return `<button data-reading="${i}" aria-pressed="false" aria-label="${escapeHtml(item.label)}，${dir}">${escapeHtml(name)}${suffix}</button>`;
        }).join('');
      } else {
        queue.replaceChildren(...readings.map((item,i)=>new Option(item.label+'　·　'+item.palaceTitle,i)));
      }
    }
    state.analyzed = !!readings.length;
    if (!restore) state.activeResult = Math.max(0,readings.findIndex(r=>r.palaceKey===state.active));
    document.querySelectorAll('[data-step]').forEach(b=>b.disabled=readings.length<2);
  }
  function showReading(current) {
    if (lastReading===current && !guided) return;
    lastReading = current;
    const paragraphs = current.body.split('\n').filter(Boolean).map(t=>'<p>'+escapeHtml(formatHanText(t))+'</p>').join('');
    const info = `<div class="tags"><span>${current.tag}</span><span>${current.palaceTitle}</span><span>${current.palaceRole}</span></div>
      <h3>${escapeHtml(current.title)}</h3>`;
    const source = `<small>${escapeHtml(current.source)}</small>`;
    if (mobilePreview) {
      $('#resultMeta').textContent = readings.length>1 ? current.number+' / '+readings.length : '';
      $('.paging').hidden=readings.length<2;
      if (guided) {
        const next=readings[(state.activeResult+1)%readings.length];
        const nextButton=$('[data-step="1"]');
        const pair=readings.length===2;
        $('.paging').classList.toggle('pair',pair);
        $('[data-step="-1"]').hidden=pair;
        const nextText=pair ? '切换到 '+getDisplayLabel(next.rawLabel,'pill')+' · '+getPalace(next.palaceKey).dir : '下一条';
        nextButton.querySelector('span').textContent=nextText;
        nextButton.setAttribute('aria-label',nextText);
      }
      const choices=$('#readingChoices');
      choices.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
      const active=choices.children[state.activeResult];
      active.setAttribute('aria-pressed','true');
      const dir=getPalace(current.palaceKey).dir;
      resultGrid.innerHTML=`<article class="reading-card">
        <h2>${badge(current.rawLabel)}${escapeHtml(current.label)}<span>${dir}</span></h2>
        ${paragraphs}
        <details><summary>卦象与出处</summary>${info}${source}</details>
      </article>`;
      // Recenter horizontally only. Scrolling the document would move the text.
      if (!choices.hidden) {
        choices.scrollLeft=active.offsetLeft-Math.floor((choices.clientWidth/active.offsetWidth-1)/2+.01)*active.offsetWidth;
      }
      return;
    }
    $('#resultMeta').textContent = '第 '+current.number+' 条 / 共 '+readings.length+' 条';
    queue.value = String(state.activeResult);
    $('#currentBadge').innerHTML=badge(current.rawLabel);
    queue.disabled=readings.length===1;
    $('.paging').hidden=readings.length<2;
    $('.paging').classList.toggle('pair',readings.length===2);
    $('.result-help span:nth-child(2)').textContent=readings.length>1?
      '点左侧方位或上方名单切换':'点“返回修改”可添加家人或房间';
    for (const btn of document.querySelectorAll('[data-step]')) {
      const target=readings[(state.activeResult+Number(btn.dataset.step)+readings.length)%readings.length];
      const prev=btn.dataset.step==='-1';
      btn.hidden=prev && readings.length===2;
      const label=prev ? (state.activeResult===0?'最后一条':'上一条') :
        (state.activeResult===readings.length-1?'回到第一条':'下一条');
      btn.querySelector('span').firstChild.nodeValue=readings.length===2?'查看另一条':label;
      btn.querySelector('b').textContent=target.label+' · '+getPalace(target.palaceKey).dir;
    }
    if (!reduced.matches) resultGrid.animate([{transform:'translateY(5px)'},{transform:'none'}],{duration:190,easing:'ease-out'});
    resultGrid.innerHTML = `<article class="reading-card">${info}${paragraphs}${source}</article>`;
    resultGrid.scrollTop = 0;
  }
  function chooseResult(index) {
    if (!readings[index]) return;
    if (index!==state.activeResult) {
      state.activeResult = index;
      render();
    }
    if (mobilePreview) window.scrollTo(0,0);
  }
  function page(delta) {
    chooseResult((state.activeResult+delta+readings.length)%readings.length);
  }
  function changePlacements(placements, active=state.active, chosen=true, confirmed=false, added=null) {
    if (guided && !confirmed) {
      const apply=()=>changePlacements(placements,active,chosen,true,added);
      if (draft.beforeReplace(apply)) return;
      const residents=labels=>labels.filter(label=>getOption(label).type==='family');
      const before=residents(getItems(active));
      const after=residents(placements[active] || []);
      if (after.length>2 && after.length>before.length) {
        const person=after.find(label=>!before.includes(label));
        confirmPlacement(getPalace(active).dir+'已有 '+before.length+' 人',
          person+'也住在这个方位吗？','确认同住',apply);
        return;
      }
    }
    if (added) fly(added,$('[data-option="'+added+'"]'),cells.get(active));
    if (JSON.stringify(state.placements) !== JSON.stringify(placements)) {
      const previous={placements:state.placements, active:state.active};
      if (guided) {
        previous.elderAges={...state.elderAges};
        const labels=Object.values(placements).flat();
        for (const key of Object.keys(elderAgeDefaults)) {
          if (!labels.some(label=>getOption(label).elderKey===key)) state.elderAges[key]=elderAgeDefaults[key];
        }
      }
      undoStack.push(previous);
      if (undoStack.length>50) undoStack.shift();
      state.placements = placements;
      readings = [];
    }
    pending = null;
    directionChosen = chosen;
    state.active = active;
    render();
  }
  function undo() {
    if (!undoStack.length || state.analyzed) return;
    Object.assign(state,undoStack.pop());
    directionChosen = !!getPlacementCount();
    pending = null;
    readings = [];
    render();
  }
  function setItems(placements, key, items) {
    if (items.size) placements[key] = [...items];
    else delete placements[key];
  }
  function toggle(label) {
    if (!directionChosen) {
      pending = pending===label ? null : label;
      render();
      return;
    }
    const placements = {...state.placements};
    const items = new Set(getItems(state.active));
    if (label==='清空') items.clear();
    else if (items.has(label)) items.delete(label);
    else {
      items.add(label);
    }
    setItems(placements,state.active,items);
    changePlacements(placements,state.active,true,false,items.has(label) ? label : null);
  }

  // Capture only after a real drag. Ordinary clicks and keyboard selection stay native.
  let drag;
  const ghost = document.createElement('div');
  ghost.className = 'ghost';
  ghost.setAttribute('aria-hidden','true');
  document.addEventListener('pointerdown',e=>{
    if (document.querySelector('dialog[open]') || state.analyzed || drag || !e.isPrimary || e.button!==0) return;
    const piece = e.target.closest('.option-btn,[data-piece]');
    if (!piece) return;
    if (mobilePreview && e.pointerType==='touch' && piece.matches('.option-btn') && !e.target.closest('.face,svg')) return;
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY, piece,
      from:piece.closest('[data-palace]')?.dataset.palace, label:piece.dataset.piece||piece.dataset.option};
  });
  function pointAt(x,y) {
    const cell = document.elementFromPoint(x,y)?.closest('[data-palace]');
    if (cell!==drag.target) {
      drag.target?.classList.remove('drop-target');
      cell?.classList.add('drop-target');
      drag.target = cell;
    }
    ghost.style.transform = 'translate3d('+x+'px,'+y+'px,0) translate(-50%,-110%)';
  }
  document.addEventListener('pointermove',e=>{
    if (!drag || e.pointerId!==drag.id) return;
    if (!drag.moving) {
      if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<6) return;
      drag.moving = true;
      document.body.setPointerCapture(drag.id);
      document.body.classList.add('dragging');
      ghost.innerHTML = badge(drag.label)+'<span>'+escapeHtml(drag.label)+'</span>';
      document.body.append(ghost);
    }
    pointAt(e.clientX,e.clientY);
  });
  function endDrag(e) {
    if (!drag || (e.pointerId!=null && e.pointerId!==drag.id)) return;
    if (e.type==='lostpointercapture' && e.target!==document.body) return;
    const {id,from,label,moving} = drag;
    const drop = moving && e.type==='pointerup' && !state.analyzed;
    if (drop) pointAt(e.clientX,e.clientY);
    const to = drag.target?.dataset.palace;
    const dragTargetBlocked = drag.target?.inert;
    drag.target?.classList.remove('drop-target');
    drag = null;
    if (!moving) return;
    if (document.body.hasPointerCapture(id)) document.body.releasePointerCapture(id);
    document.body.classList.remove('dragging');
    ghost.remove();
    if (!drop || !to || to===from || dragTargetBlocked || (guided && $('#workbench').classList.contains('needs-direction'))) return;
    const placements = {...state.placements};
    if (from) setItems(placements,from,new Set(getItems(from).filter(x=>x!==label)));
    setItems(placements,to,new Set(getItems(to)).add(label));
    changePlacements(placements,to);
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) document.addEventListener(type,endDrag);
  window.addEventListener('blur',endDrag);

  const demoGrid = $('.demo-grid');
  demoGrid.innerHTML = makeBoard(true);
  palaces.forEach(({key},i)=>{
    if (!cells.has(key)) return;
    const node=demoGrid.children[i];
    updateItems(node.querySelector('.items'),[],null);
  });
  function selectButton(selector,active) {
    for (const button of document.querySelectorAll(selector)) button.setAttribute('aria-pressed',String(button===active));
  }
  function demoStep(step) {
    selectButton('[data-demo]',$('[data-demo="'+step+'"]'));
    const northWest = demoGrid.lastElementChild;
    demoGrid.querySelector('.center').classList.toggle('highlight',step===0);
    northWest.classList.toggle('is-active',step>0);
    updateItems(northWest.querySelector('.items'),step ? ['父亲'] : [],null);
    const hex = getHexEntry('父亲',getPalace('qian'));
    $('#demoHint').textContent = ['中宫对应房屋中心','西北 · 乾宫　已安位父亲',
      '父亲住乾宫 · 第'+hex.no+'卦 '+hex.name][step];
  }
  function orient(north) {
    const top = north==='top';
    selectButton('[data-north]',$('[data-north="'+north+'"]'));
    $('.plan').classList.toggle('north-top',top);
    const dirs = top ? '北东南西' : '南西北东';
    document.querySelectorAll('.directions text').forEach((t,i)=>t.textContent=dirs[i]);
    $('#planHint').textContent = top ? '金色房间在图的左上角。点“南在上”，看看它在盘面的位置。' :
      '金色房间在右下角，对应西北。把长期住在这间房的人放入西北宫。';
  }
  function openGuide(id) {
    if (id==='directionModal') orient('bottom');
    else demoStep(0);
    document.getElementById(id).showModal();
  }
  function edit() {
    state.analyzed = false;
    render();
    if (mobilePreview) window.scrollTo(0,0);
    cells.get(state.active).focus({preventScroll:true});
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let openingTimer;
  function fly(label,from,to) {
    if (reduced.matches || !from || !to) return;
    const a=from.getBoundingClientRect(), b=to.getBoundingClientRect();
    const token = document.createElement('div');
    token.className='flight';
    token.setAttribute('aria-hidden','true');
    token.innerHTML=badge(label);
    document.body.append(token);
    const x=a.x+a.width/2, y=a.y+a.height/2, dx=b.x+b.width/2-x, dy=b.y+b.height/2-y;
    token.style.left=x+'px';
    token.style.top=y+'px';
    const arc=token.animate([
      {transform:'translate(0,0) scale(.65)'},
      {transform:'translate('+dx*.48+'px,'+(dy*.5-58)+'px) scale(1.12)',offset:.45},
      {transform:'translate('+dx+'px,'+dy+'px) scale(.48)'}
    ],{duration:370,easing:'cubic-bezier(.2,.5,.28,1)'});
    arc.onfinish=arc.oncancel=()=>token.remove();
  }

  const tourKey=mobilePreview ? storageKey+'-opening' : 'yuetian-yangzhai-preview-tour-seen';
  function markFirstVisit() {
    try {
      if (localStorage.getItem(tourKey)) return false;
      localStorage.setItem(tourKey,'1');
      return true;
    } catch { return false; }
  }
  // The opening only animates the actual board. It never changes a placement.
  function stopOpening() {
    if (!openingTimer) return;
    clearTimeout(openingTimer);
    openingTimer=null;
    document.body.classList.remove('opening');
  }
  function playOpening() {
    document.body.classList.add('opening');
    openingTimer=setTimeout(stopOpening,2400);
  }
  window.addEventListener('pagehide',stopOpening);
  function confirmChange(action) {
    const clear=action==='reset';
    const count=getPlacementCount();
    $('#confirmTitle').textContent=clear?'清空所有方位？':'按长幼重新安排？';
    $('#confirmBody').textContent=(clear?'将移除全部 '+count+' 项安排。':'将用 8 位家人的默认方位替换现在的 '+count+' 项安排，包括已选房间。')+'可以点“撤销上一步”恢复。';
    $('#accept').textContent=clear?'全部清空':'重新安排';
    $('#accept').dataset.action=clear?'clearAll':'replaceAll';
    $('#confirm').showModal();
  }
  $('#ages')?.addEventListener('change', e=>{
    const key=e.target.dataset.age;
    if (!Object.hasOwn(elderAgeDefaults,key)) return;
    state.elderAges[key]=e.target.value;
    readings=[];
    render();
  });
  queue?.addEventListener('change',()=>chooseResult(Number(queue.value)));
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape') stopOpening();
    if (drag && e.key==='Escape') return endDrag(e);
    if (drag || document.querySelector('dialog[open]') || e.target.matches('select,input,textarea')) return;
    if ((e.ctrlKey||e.metaKey) && !e.shiftKey && e.key.toLowerCase()==='z' && !state.analyzed) {
      e.preventDefault();
      undo();
    }
    if (state.analyzed && !e.altKey && !e.metaKey && !e.ctrlKey && ['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      page(e.key==='ArrowLeft' ? -1 : 1);
    }
  });
  document.addEventListener('click', e=>{
    const el = e.target.closest('button');
    if (!el) return;
    stopOpening();
    const {palace,option,action,step,open,demo,north} = el.dataset;
    if (open) return openGuide(open);
    if (demo!=null) return demoStep(Number(demo));
    if (north) return orient(north);
    if ('close' in el.dataset) {
      el.closest('dialog').close();
      if (el.matches('#startPlacement .primary') && state.analyzed) edit();
      return;
    }
    if (mobilePreview && el.dataset.reading!==undefined) return chooseResult(Number(el.dataset.reading));
    if (step) return page(Number(step));
    if (palace && state.analyzed) {
      const piece = e.target.closest('[data-piece]')?.dataset.piece;
      if (e.target.closest('.more')) {
        for (let n=1;n<readings.length;n++) {
          const index=(state.activeResult+n)%readings.length;
          if (readings[index].palaceKey===palace && !el.querySelector('[data-piece="'+readings[index].rawLabel+'"]')) return chooseResult(index);
        }
      }
      if (!piece && palace===state.active) {
        if (mobilePreview) chooseResult(state.activeResult);
        return;
      }
      return chooseResult(readings.findIndex(r=>r.palaceKey===palace && (!piece || r.rawLabel===piece)));
    }
    if (guided && $('#workbench').classList.contains('needs-direction') &&
        (palace || option || ['autofill','replaceAll'].includes(action))) return;
    if (palace) {
      if (mobilePreview) $('#workbench').classList.add('picking');
      state.active = palace;
      directionChosen = true;
      if (pending) toggle(pending);
      else render();
    } else if (option) toggle(option);
    else if (action==='undo') undo();
    else if (action==='reset' || (action==='autofill' && getPlacementCount())) confirmChange(action);
    else if (action==='clearAll' || action==='replaceAll' || action==='autofill') {
      $('#confirm').close();
      changePlacements(action==='clearAll'?{}:defaultPlacements, state.active, action!=='clearAll');
    }
    else if (action==='edit') edit();
    else if (action==='analyze' && getPlacementCount()) {
      analyze();
      render();
      if (mobilePreview) chooseResult(state.activeResult);
      $('[data-action="edit"]').focus({preventScroll:true});
    }
  });
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('click',e=>{
      const r=dialog.getBoundingClientRect();
      if(e.target===dialog && (e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)) dialog.close();
    });
  }
  if (state.analyzed) analyze(true);
  render();
  const firstVisit=markFirstVisit();
  if (['#startPlacement','#yangzhaiIntro','#directionGuide'].includes(location.hash)) {
    openGuide(location.hash==='#startPlacement'?'startPlacement':'directionModal');
  } else if (firstVisit && !reduced.matches) playOpening();
})();
