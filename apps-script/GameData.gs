function INITIAL() {
  return {
    users: {},
    items: [
      ["sofa", "沙發", 300, "家具", "🛋️"],
      ["rug", "地毯", 120, "家具", "▧"],
      ["table", "桌子", 200, "家具", "▤"],
      ["chair", "小椅子", 100, "家具", "🪑"],
      ["ac", "冷氣", 400, "家具", "▣"],
      ["bed", "床", 300, "家具", "🛏️"],
      ["tv", "電視機", 350, "家具", "📺"],
      ["doll", "娃娃", 150, "家具", "🧸"],
      ["food", "飼料", 20, "寵物用品", "🥣"],
      ["hat", "寵物帽", 80, "寵物用品", "🎀"],
      ["coat", "紫色外套", 150, "服裝", "🧥"],
      ["charm", "護符", 100, "道具", "🔮"],
    ],
    extra: [],
  };
}
function assert(x, m) {
  if (!x) throw Error(m);
}
const kana =
    "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをん",
  kata =
    "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン",
  rom =
    "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo ya yu yo ra ri ru re ro wa o n".split(
      " ",
    );
const originsH =
    "安 以 宇 衣 於 加 幾 久 計 己 左 之 寸 世 曽 太 知 川 天 止 奈 仁 奴 祢 乃 波 比 不 部 保 末 美 武 女 毛 也 由 与 良 利 留 礼 呂 和 遠 无".split(
      " ",
    ),
  originsK =
    "阿 伊 宇 江 於 加 幾 久 介 己 散 之 須 世 曽 多 千 川 天 止 奈 二 奴 祢 乃 八 比 不 部 保 万 三 牟 女 毛 也 由 与 良 利 流 礼 呂 和 乎 尓".split(
      " ",
    );
const lessons = [...kana].map((k, i) => ({
  title: "假名 " + k + " " + kata[i],
  pairs: [
    [k, rom[i]],
    [kata[i], rom[i]],
  ],
  origins: [originsH[i], originsK[i]],
}));
lessons.push(
  {
    title: "村莊問候",
    pairs: [
      ["こんにちは", "你好"],
      ["ありがとう", "謝謝"],
      ["おはよう", "早安"],
      ["すみません", "不好意思"],
    ],
  },
  {
    title: "森林單字",
    pairs: [
      ["ねこ", "貓"],
      ["いぬ", "狗"],
      ["みず", "水"],
      ["木（き）", "樹"],
    ],
  },
  {
    title: "句子入門",
    pairs: [
      ["わたしは学生です", "我是學生"],
      ["水を飲みます", "喝水"],
      ["猫がいます", "有貓"],
    ],
  },
);
