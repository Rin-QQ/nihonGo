function state(u, cachedVersion) {
  const materialVersion = "village1-" + (db.bookVersion || "");
  return {
    name: u.name,
    rules: rules(),
    houseName: u.houseName || "我的小屋",
    admin: u.admin,
    coins: u.coins,
    gems: u.gems,
    learned: u.learned,
    kanaBeforePass: u.kanaBeforePass,
    kanaPassed: !!u.kanaPassed,
    studyEpoch: u.studyEpoch || "",
    requiredBoss: requiredBoss(u),
    stageWins: u.stageWins || u.bossWins || {},
    kanaTest: u.kanaTest && {
      index: u.kanaTest.index,
      total: u.kanaTest.questions.length,
      preview: u.kanaTest.questions.slice(u.kanaTest.index).map(q => ({
        id: q.id, text: q.text, options: q.options
      })),
      score: u.kanaTest.score,
      q: (({ text, options, id }) => ({ text, options, id }))(
        u.kanaTest.questions[u.kanaTest.index],
      ),
    },
    bag: u.bag,
    room: u.room,
    pets: u.pets,
    look: u.look,
    kills: u.kills,
    bossWins: u.bossWins || {},
    feed: u.feed,
    claimed: u.claimed,
    practice: !u.battle && u.practicePack
      ? previewDeck({ battle: u.practicePack }) : null,
    afterLesson: !u.battle && u.nextPractice && u.nextPractice.pack
      ? previewDeck({ battle: u.nextPractice.pack }) : null,
    battle: u.battle && {
      hp: u.battle.hp,
      max: u.battle.max,
      streak: u.battle.streak,
      kind: u.battle.kind,
      level: u.battle.level,
      q: u.battle.q && {
        text: u.battle.q.text,
        options: u.battle.q.options,
        type: u.battle.q.type,
        id: u.battle.q.id,
      },
      preview: previewDeck(u),
      batchReview: true,
      review: u.battle.review || null,
    },
    items: db.items,
    nextLesson: nextLesson(u),
    lessonPlan: planLessons(u),
    kanaExtra: u.kanaExtra || 0,
    kanaTotal: 46 + supplement.length,
    materialVersion,
    lessons: cachedVersion === materialVersion ? undefined : [...lessons, ...supplement].map((l, i) => ({
      ...l,
      level: lessonLevel(i),
      note: db.notes?.[storedLesson(i)] || "",
    })),
    users: u.admin ? Object.keys(db.users) : undefined,
    extra: u.admin ? db.extra.map(q => ({ ...q, lesson:lessonIndex(q.lesson) })) : undefined,
  };
}
function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    let j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const distractors = {
  你好: ["早安", "晚安", "再見"],
  謝謝: ["對不起", "不客氣", "請稍等"],
  早安: ["午安", "晚安", "再見"],
  不好意思: ["謝謝你", "沒關係", "請進"],
  貓: ["狗", "兔子", "狐狸"],
  狗: ["貓", "兔子", "狐狸"],
  水: ["茶", "牛奶", "果汁"],
  樹: ["花", "草", "竹子"],
  我是學生: ["我是老師", "我是醫生", "我是店員"],
  喝水: ["喝茶", "喝牛奶", "喝果汁"],
  有貓: ["有狗", "有兔子", "有鳥"],
};
const explanations = {
  こんにちは: "白天見面時常用的問候語。",
  ありがとう: "用於表達感謝。",
  おはよう: "早晨向熟人打招呼。",
  すみません: "可用於道歉或引起他人注意。",
  ねこ: "名詞，指貓。",
  いぬ: "名詞，指狗。",
  みず: "名詞，指水。",
  "木（き）": "木讀作き，指樹木。",
  わたしは学生です: "わたし是我，は標示主題，学生です表示是學生。",
  水を飲みます: "を標示動作對象，飲みます表示喝。",
  猫がいます: "が標示主語，います表示有生命的事物存在。",
};
// Append only: existing lesson indices remain stable.
const n5 = [
  [
    "商店",
    "りんご",
    "蘋果",
    ["梨子", "葡萄", "橘子"],
    "村民：りんごを買います。我要買蘋果。",
  ],
  [
    "飲食",
    "ごはん",
    "米飯",
    ["麵包", "麵條", "蔬菜"],
    "村民：ごはんを食べます。我要吃飯。",
  ],
  [
    "時間",
    "きょう",
    "今天",
    ["昨天", "明天", "後天"],
    "村民：きょうはいい天気ですね。今天天氣真好。",
  ],
  [
    "時間",
    "あした",
    "明天",
    ["今天", "昨天", "前天"],
    "村民：あした会いましょう。明天見。",
  ],
  [
    "場所",
    "えき",
    "車站",
    ["學校", "醫院", "公園"],
    "村民：えきへ行きます。我要去車站。",
  ],
  [
    "動詞",
    "読みます",
    "閱讀",
    ["書寫", "聆聽", "說話"],
    "村民：本を読みます。我讀書。",
  ],
  [
    "動詞",
    "買います",
    "購買",
    ["販賣", "借入", "歸還"],
    "村民：パンを買います。我買麵包。",
  ],
  [
    "形容詞",
    "大きい",
    "大的",
    ["小的", "新的", "舊的"],
    "村民：大きい木ですね。好大的樹。",
  ],
  [
    "形容詞",
    "新しい",
    "新的",
    ["舊的", "長的", "短的"],
    "村民：新しい本です。這是新書。",
  ],
  [
    "助詞を",
    "本を読みます",
    "讀書",
    ["買書", "寫書", "借書"],
    "村民：本を読みます。を標示閱讀的對象。",
  ],
  [
    "助詞で",
    "バスで行きます",
    "搭公車去",
    ["搭電車去", "步行去", "搭船去"],
    "村民：バスで行きます。で在此表示交通手段。",
  ],
  [
    "否定",
    "食べません",
    "不吃",
    ["吃", "吃了", "沒吃"],
    "村民：朝は食べません。早上不吃。ません表示禮貌的非過去否定。",
  ],
  [
    "過去",
    "飲みました",
    "喝了",
    ["喝", "不喝", "沒喝"],
    "村民：水を飲みました。我喝了水。ました表示禮貌的過去式。",
  ],
  [
    "存在",
    "机の上に本があります",
    "桌上有書",
    ["桌下有書", "桌上有貓", "桌下有貓"],
    "村民：机の上に本があります。あります用於無生命物品的存在。",
  ],
];
for (const [title, jp, zh, opts, dialogue] of n5) {
  lessons.push({ title, pairs: [[jp, zh]], dialogue });
  distractors[zh] = opts;
  explanations[jp] = dialogue;
}
const bossLevels = ["N5", "N4", "N3", "N2", "N1"];
const bossBank = {
  N5: [
    [
      "毎朝パンを（　）。",
      "食べます",
      "食べました",
      "食べませんでした",
      "食べて",
      "習慣を表す現在形。",
    ],
    ["学校（　）行きます。", "へ", "を", "が", "の", "へ表示方向。"],
    [
      "机の上に本が（　）。",
      "あります",
      "います",
      "します",
      "なります",
      "無生命物使用あります。",
    ],
    ["駅（　）友だちに会いました。","で","を","が","の","相遇的地點用「で」。"],
    ["毎晩九時（　）寝ます。","に","が","を","と","具體時間用「に」。"],
    ["これは兄（　）かばんです。","の","を","で","が","「の」表示所屬。"],
    ["わたしは学生です。妹（　）学生です。","も","を","で","の","「も」表示妹妹也是學生。"],
    ["バス（　）図書館へ行きます。","で","を","が","の","交通工具用「で」。"],
    ["公園に犬が二匹（　）。","います","あります","です","します","動物的存在用「います」。"],
    ["コーヒー（　）飲みます。","を","に","で","の","喝的對象用「を」。"],
    ["日本（　）中国の間に海があります。","と","を","で","が","「ＡとＢの間」指兩者之間。"],
    ["店は朝十時から夜八時（　）です。","まで","より","だけ","を","「から～まで」表示起訖。"],
    ["ここ（　）駅まで歩きます。","から","を","が","の","步行起點用「から」。"],
    ["この町はとても（　）です。","静か","静かな","静かに","静かで","な形容詞直接接「です」。"],
    ["（　）花を買いました。","きれいな","きれいに","きれいだ","きれいで","な形容詞修飾名詞用「な」。"],
    ["きのうはとても（　）です。","寒かった","寒い","寒く","寒くて","昨天很冷，い形容詞過去式用「かった」。"],
    ["この時計は（　）ないです。","高く","高い","高かった","高くて","い形容詞否定用「くない」。"],
    ["部屋を（　）してください。","きれいに","きれいな","きれいだ","きれいで","「きれいにする」表示弄乾淨。"],
    ["窓を（　）ください。","開けて","開ける","開けた","開けます","請對方開窗，用て形接「ください」。"],
    ["ここで写真を（　）もいいですか。","撮って","撮る","撮った","撮ります","「てもいいですか」用來請求許可。"],
    ["ここでたばこを（　）はいけません。","吸って","吸う","吸った","吸います","「てはいけません」表示禁止。"],
    ["今、母は台所で料理を（　）います。","して","する","します","した","「ています」表示正在進行。"],
    ["京都へ（　）たいです。","行き","行く","行って","行った","去掉ます後接「たい」表示想去。"],
    ["映画を（　）に行きます。","見","見る","見て","見た","動詞ます形去掉ます後接「に行く」表目的。"],
    ["寝る（　）歯をみがきます。","前に","上に","中に","右に","辭書形接「前に」表示做某事之前。"],
    ["ご飯を食べた（　）、散歩します。","あとで","前に","ながら","までに","た形接「あとで」表示做完之後。"],
    ["名前を（　）でください。","書かない","書く","書いた","書いて","「ないでください」表示請不要做。"],
    ["いっしょにお茶を飲み（　）か。","ません","ましたら","ない","て","邀請對方一起喝茶用「ませんか」。"],
    ["この傘は（　）のですか。母のです。","だれ","いつ","どう","なぜ","問物品屬於誰用「だれの」。"],
    ["誕生日は（　）ですか。五月三日です。","いつ","だれ","どこ","いくら","問日期可以用「いつ」。"],
    ["この靴は（　）ですか。三千円です。","いくら","どこ","だれ","いつ","詢問價格用「いくら」。"],
    ["トイレは（　）ですか。あそこです。","どこ","だれ","いつ","いくつ","問地點用「どこ」。"],
    ["教室に学生が（　）いますか。十人です。","何人","何枚","何本","何時","人數用「何人」。"],
    ["切手を三（　）買いました。","枚","匹","台","冊","郵票用薄片量詞「枚」。"],
    ["鉛筆を五（　）ください。","本","人","冊","台","細長物品用「本」。"],
    ["車が二（　）あります。","台","枚","匹","冊","車輛用「台」。"],
    ["本を三（　）借りました。","冊","匹","人","台","書籍用「冊」。"],
    ["足に靴を（　）。","履きます","着ます","かぶります","かけます","穿鞋用「履く」。"],
    ["頭に帽子を（　）。","かぶります","履きます","着ます","住みます","戴帽子用「かぶる」。"],
    ["朝、顔を水で（　）。","洗います","歩きます","降ります","泳ぎます","洗臉用「顔を洗う」。"],
    ["雨が（　）います。","降って","読んで","飲んで","立って","下雨用「雨が降る」。"],
    ["駅で電車に（　）。","乗ります","読みます","食べます","書きます","搭車用「電車に乗る」。"],
    ["図書館で本を借りました。あした（　）。","返します","晴れます","降ります","起きます","歸還借來的物品用「返す」。"],
  ],
  N4: [
    [
      "日本へ行った（　）があります。",
      "こと",
      "もの",
      "ところ",
      "ため",
      "たことがある表示經驗。",
    ],
    [
      "雨が降り（　）です。",
      "そう",
      "ながら",
      "まで",
      "だけ",
      "動詞連用形＋そう表示樣態。",
    ],
    [
      "宿題をして（　）寝ます。",
      "から",
      "まで",
      "ほど",
      "しか",
      "てから表示先後。",
    ],
  ],
  N3: [
    [
      "忘れない（　）メモしておく。",
      "ように",
      "ばかり",
      "ほど",
      "だけ",
      "ように表示目的。",
    ],
    [
      "努力した（　）、合格できなかった。",
      "にもかかわらず",
      "について",
      "にとって",
      "に沿って",
      "にもかかわらず表示逆接。",
    ],
    [
      "電車が遅れた（　）で遅刻した。",
      "せい",
      "おかげ",
      "つもり",
      "はず",
      "せい表示負面原因。",
    ],
  ],
  N2: [
    [
      "結果（　）、努力は無駄ではない。",
      "にかかわらず",
      "に先立ち",
      "に沿って",
      "に応じて",
      "にかかわらず表示不受條件限制。",
    ],
    [
      "忙しい（　）、連絡ぐらいできるはずだ。",
      "とはいえ",
      "に限り",
      "を通じて",
      "に伴い",
      "とはいえ表示讓步。",
    ],
    [
      "この問題は放置する（　）。",
      "わけにはいかない",
      "にすぎない",
      "ことになっている",
      "に違いない",
      "わけにはいかない表示不能如此做。",
    ],
  ],
  N1: [
    [
      "彼の功績は称賛（　）。",
      "に値する",
      "を禁じ得ない",
      "にかたくない",
      "を余儀なくする",
      "に値する表示值得。",
    ],
    [
      "事態の深刻さを考えると、対応の遅れは非難（　）。",
      "に堪えない",
      "を皮切りに",
      "に即して",
      "をもって",
      "に堪えない表示不堪。",
    ],
    [
      "一度引き受けた（　）、最後まで責任を持つ。",
      "からには",
      "とあって",
      "にあって",
      "とばかりに",
      "からには表示既然如此。",
    ],
  ],
};
function activeBank(level) {
  return bossBank[level].map(
    (row, index) => db.bossOverrides?.[level + "-" + index] || row,
  );
}
function bossQuestion(level) {
  let [text, answer, ...rest] = shuffle(activeBank(level))[0];
  let explanation = rest.pop();
  return {
    id: crypto.randomUUID(),
    text,
    answer,
    options: shuffle([answer, ...rest]),
    type: "choice",
    explanation,
  };
}
function question(u) {
  if (u.battle?.level) return bossQuestion(u.battle.level);
  let q = u.kanaPassed ? shuffle(availableQuestions(u))[0] : makeQuestion(u);
  q.id = crypto.randomUUID();
  return q;
}
function makeQuestion(u) {
  let extra = db.extra.filter(
    (q) =>
      !q.disabled &&
      lessonIndex(q.lesson) < u.learned &&
      (u.learned <= 46 || lessonIndex(q.lesson) >= 46) &&
      Array.isArray(q.options) &&
      q.options.length === 4 &&
      new Set(q.options).size === 4 &&
      q.options.includes(q.answer),
  );
  if (extra.length && Math.random() < 0.3) {
    let q = shuffle(extra)[0];
    return {
      text: q.prompt,
      answer: q.answer,
      type: "choice",
      options: shuffle(q.options),
      explanation: q.lesson < 46 ? "" : q.explanation,
    };
  }
  let pool =
    u.learned > 46
      ? lessons.slice(Math.max(46, u.learned - 10), u.learned)
      : lessons.slice(0, u.learned);
  let l = shuffle(pool)[0],
    [k, a] = shuffle(l.pairs)[0],
    isKana = l.title.includes("假名");
  let row =
    [
      ["a", "i", "u", "e", "o"],
      ["ka", "ki", "ku", "ke", "ko"],
      ["sa", "shi", "su", "se", "so"],
      ["ta", "chi", "tsu", "te", "to"],
      ["na", "ni", "nu", "ne", "no"],
      ["ha", "hi", "fu", "he", "ho"],
      ["ma", "mi", "mu", "me", "mo"],
      ["ya", "yu", "yo"],
      ["ra", "ri", "ru", "re", "ro"],
      ["wa", "o", "n"],
    ].find((r) => r.includes(a)) || [];
  let candidates = isKana
    ? [
        ...shuffle(row.filter((x) => x !== a)),
        ...shuffle(
          [...new Set(rom)].filter((x) => x !== a && !row.includes(x)),
        ),
      ]
    : distractors[a];
  return {
    text: `「${k}」的${isKana ? "羅馬拼音" : "中文意思"}是？`,
    answer: a,
    type: "choice",
    options: shuffle([
      a,
      ...(isKana
        ? [
            ...shuffle(l.pairs.map((p) => p[1]).filter((x) => x !== a)),
            ...candidates,
          ]
            .filter((x, i, arr) => arr.indexOf(x) === i)
            .slice(0, 3)
        : shuffle(candidates).slice(0, 3)),
    ]),
    explanation: isKana ? "" : explanations[k],
  };
}

function initializeCatalog() {
  // 舊商品表可能缺少基礎飼料。保留自訂價格及真正的下架狀態。
  const food = db.items.find(i => i[0] === "food");
  if (!food) db.items.push(INITIAL().items.find(i => i[0] === "food"));
  else if (typeof food[7] === "string" && /^(false|0)$/i.test(food[7].trim()))
    food[7] = false;
  for (const [id, name, price, category] of [
    ["asset16", "圓地毯", 120, "家具"],
    ["asset17", "花地毯", 120, "家具"],
    ["asset19", "雙人床", 350, "家具"],
    ["asset20", "雕花床", 400, "家具"],
    ["asset23", "移動冷氣", 350, "家具"],
    ["asset24", "冰箱", 400, "家具"],
    ["asset25", "雙門冰箱", 450, "家具"],
    ["asset26", "綠色冰箱", 450, "家具"],
    ["asset27", "圓桌", 200, "家具"],
    ["asset29", "花貓玩偶", 150, "家具"],
    ["asset30", "泰迪熊", 150, "家具"],
    ["asset31", "蝴蝶結貓", 150, "家具"],
    ["asset32", "工作台", 300, "家具"],
    ["asset33", "雕花桌", 250, "家具"],
    ["asset35", "三人沙發", 400, "家具"],
    ["asset36", "木製沙發", 350, "家具"],
    ["asset38", "邊桌", 180, "家具"],
    ["asset39", "兔子玩偶", 150, "家具"],
    ["asset40", "紫貓玩偶", 150, "家具"],
    ["asset42", "工作桌", 220, "家具"],
    ["asset43", "皮沙發", 400, "家具"],
    ["asset44", "綠沙發", 450, "家具"],
    ["asset74", "卷軸", 100, "道具"],
    ["asset75", "筆記本", 100, "道具"],
    ["asset76", "尺與橡皮擦", 100, "道具"],
    ["asset77", "筆袋", 100, "道具"],
    ["asset78", "墨水瓶", 100, "道具"],
    ["asset79", "書堆", 100, "道具"],
  ])
    if (!db.items.some((x) => x[0] === id))
      db.items.push([id, name, price, category, ""]);
  // One-time V11 migration; preserve purchase history and later admin edits.
  if (!db.furniturePriceV11) {
    for (const i of db.items) if (i[3] === "家具") i[2] *= 10;
    db.furniturePriceV11 = true;
  }

  // 舊帳號也能買到小熊披風，保留管理員調整過的定價與上下架狀態。
  if (!db.items.some(i => i[0] === "petwear-14"))
    db.items.push(["petwear-14","小熊・森林披風",300,"寵物用品","","成年小熊專用服裝","小熊"]);

  // V13 additive migration
  if (!db.v13) {
    for (const i of [
      [
        "petwear-0",
        "貓・森林旅裝",
        300,
        "寵物用品",
        "",
        "成年貓專用服裝",
        "貓",
      ],
      [
        "petwear-1",
        "貓・星月魔法服",
        300,
        "寵物用品",
        "",
        "成年貓專用服裝",
        "貓",
      ],
      [
        "petwear-2",
        "狗・皇家旅裝",
        300,
        "寵物用品",
        "",
        "成年狗專用服裝",
        "狗",
      ],
      [
        "petwear-3",
        "狗・森林披風",
        300,
        "寵物用品",
        "",
        "成年狗專用服裝",
        "狗",
      ],
      [
        "petwear-4",
        "豬・森林騎士",
        300,
        "寵物用品",
        "",
        "成年豬專用服裝",
        "豬",
      ],
      [
        "petwear-5",
        "豬・探險套裝",
        300,
        "寵物用品",
        "",
        "成年豬專用服裝",
        "豬",
      ],
      [
        "petwear-6",
        "豬・星星魔法服",
        300,
        "寵物用品",
        "",
        "成年豬專用服裝",
        "豬",
      ],
      [
        "petwear-7",
        "鴨子・童話旅裝",
        300,
        "寵物用品",
        "",
        "成年鴨子專用服裝",
        "鴨子",
      ],
      [
        "petwear-8",
        "鴨子・探險背包",
        300,
        "寵物用品",
        "",
        "成年鴨子專用服裝",
        "鴨子",
      ],
      [
        "petwear-9",
        "雞・森林斗篷",
        300,
        "寵物用品",
        "",
        "成年雞專用服裝",
        "雞",
      ],
      [
        "petwear-10",
        "雞・皇家斗篷",
        300,
        "寵物用品",
        "",
        "成年雞專用服裝",
        "雞",
      ],
      [
        "petwear-11",
        "兔子・森林旅裝",
        300,
        "寵物用品",
        "",
        "成年兔子專用服裝",
        "兔子",
      ],
      [
        "petwear-12",
        "兔子・藍紫披風",
        300,
        "寵物用品",
        "",
        "成年兔子專用服裝",
        "兔子",
      ],
      [
        "petwear-13",
        "兔子・星袍法師",
        300,
        "寵物用品",
        "",
        "成年兔子專用服裝",
        "兔子",
      ],
    ])
      if (!db.items.some((x) => x[0] === i[0])) db.items.push(i);
    for (const u of Object.values(db.users))
      if (u.admin) {
        u.learned = Math.max(u.learned, 46);
        u.coins = Math.max(u.coins, 5000);
      }
    db.v13 = true;
    void 0;
  }
}
