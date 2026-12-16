// 同一村民素材固定對應同一名字。每行包含短句、翻譯、氣泡與追問。
const villagers = { 7: "小春", 8: "悠斗", 9: "美咲", 10: "蓮", 11: "葵" };
const hints = {
  村莊問候: [
    [
      "おはよ！",
      "「おはよ」是「おはよう」的口語縮短，意思是早安。對長輩或初次見面的人，早上可以禮貌地說「おはようございます」。",
    ],
    [
      "元気だよ",
      "「元気だよ」是跟朋友說「我很好」。ありがとう 是謝謝，對不熟的人可說 ありがとうございます。",
    ],
    ["またあとで！", "あとで 是稍後。約好晚點再見可以說 またあとで。"],
  ],
  森林單字: [
    ["何がいますか？", "あそこ 指離雙方都遠的地方。"],
    ["犬がいます", "が 標出存在的對象，犬 讀作 いぬ。"],
    ["猫も！", "も 是「也」，ね 表示和對方分享發現。"],
  ],
  句子入門: [
    ["何を飲みますか？", "何を 用來詢問動作的對象。"],
    ["水を飲みます", "飲む 的禮貌形是 飲みます，水 讀作 みず。"],
    ["私も！", "點餐時用「名詞＋にします」表示決定選這個。"],
  ],
  商店: [
    ["何を買いますか？", "買う 的禮貌形是 買います。"],
    ["りんごを二つ", "二つ 念 ふたつ。再多一個是 三つ（みっつ）。"],
    ["どうぞ！", "遞東西給別人時可以說 どうぞ。"],
  ],
  飲食: [
    [
      "今朝は？",
      "今朝 念作 けさ，指今天早上。食べましたか 是在問已經吃過的餐點。",
    ],
    ["ごはんと卵", "食べました 是 食べます 的過去式。這裡的 ごはん 指白飯。"],
    ["パンも？", "問對方喜不喜歡某物可以用「名詞＋が好きですか」。"],
    ["焼きたて！", "焼きたて 指剛烤好，特に 表示特別喜歡其中一種。"],
  ],
};
let turn = 0,
  asking = false,
  turnKey = "";
function lessonTurn() {
  const index = replay >= 0 ? current?.lessons?.[replay] : pendingLessonIndex();
  const key = [current?.id, index, replay].join("/");
  if (key !== turnKey) {
    turnKey = key;
    turn = 0;
    asking = false;
  }
  const lesson = S.lessons[index];
  if (!lesson || (replay < 0 && current?.count >= 5)) return null;
  const topic = typeof n5Topics !== "undefined" && n5Topics[index-46];
  const alternate = topic && topic.scenes[(current?.variant || 0)-1];
  const scene = alternate ? alternate.map(line=>{
    const [jp,zh] = line.split("｜");
    const key = topic.pairs.find(pair=>jp.includes(pair[0]));
    return [line,key?.[0] || jp.split(/[。？！]/)[0],
      (key ? key[0]+" 表示「"+key[1]+"」。" : zh+" ") + topic.tip];
  }) : lesson.scene || situations[lesson.pairs[0][0]];
  const lines = scene
    ? scene.map((row) => row[0])
    : conversations[lesson.title];
  const pair = lesson.pairs[0];
  const fallback = lesson.dialogue?.replace(/^村民：/, "").split("。") || [];
  let [jp, zh] = lines
    ? lines[turn].split("｜")
    : [fallback[0] || pair[0], pair[1]];
  let [bubble, tip] = scene?.[turn].slice(1) ||
    hints[lesson.title]?.[turn] || [
      pair[0],
      fallback.slice(1).join("。") || lesson.tip || "",
    ];
  if (lines && turn === 0 && lesson.villager) {
    const intro = villageIntro(index, alternate ? null : current, jp, zh);
    jp = current?.arrival ? current.arrival[0] + jp.replace(/^(こんにちは|おはようございます|おはよう|こんばんは)[。！]?/,"") : intro.jp;
    zh = current?.arrival ? current.arrival[1] + zh.replace(/^(你好|早安|晚上好)[。，！]?/,"") : intro.zh;
    if (intro.bubble) bubble = intro.bubble;
    if (intro.tip) tip = intro.tip;
  }
  return {
    index,
    lesson,
    jp,
    zh,
    bubble,
    tip,
    player: turn % 2 === 1,
    last: !lines || turn === lines.length - 1,
  };
}
function speech(player) {
  if (encounter !== "npc" || S.battle) return "";
  const t = lessonTurn();
  return t && player === t.player
    ? `<span class="speech">${E(t.bubble)}</span>`
    : "";
}
function learnView() {
  const t = lessonTurn();
  if (!t && S.requiredBoss) return `<p>${E(S.requiredBoss)} 教材已完成，挑戰首領吧！</p><button data-overlay="boss">挑戰 BOSS</button><button data-leave-npc>稍後再戰</button>`;
  if (!t)
    return !S.kanaPassed
      ? '<button data-overlay="kana">五十音挑戰</button><button data-leave-npc>稍後再考</button>'
      : "<p>またね！下次見！</p><button data-leave-npc>➜</button>";
  const { lesson: l, jp, zh, tip, index, player, last } = t;
  const name = player ? "我" : villagers[current?.skin] || "村民";
  const right = player === (facing === "left");
  const kana = l.origins || l.tip;
  const content = kana
    ? `<div class="kana-pair">${E(l.pairs[0][0])}　${E(l.pairs[1][0])} <small>${E(zh)}</small></div><p>${l.tip ? E(l.tip) : "平假名源自「" + E(l.origins[0]) + "」的草書，片假名取自「" + E(l.origins[1]) + "」的部分筆畫。"}</p>${E(l.note)}`
    : `<div class="spoken">${E(jp).replace(/([一-龥]+)\[([ぁ-ん]+)\]/g, "<ruby>$1<rt>$2</rt></ruby>")}</div><div>${E(zh)}</div>${asking ? `<aside>${E(tip)} ${E(l.note)}</aside>` : ""}`;
  const next = !last
    ? "<button data-next-line>下一句 →</button>"
    : replay >= 0
      ? `<button data-replay>${replay + 1 >= current.lessons.length ? "結束對話" : "下一個 →"}</button>`
      : btn(S.kanaPassed ? "結束對話" : "下一課 →", "learn", { index });
  return `<div class="lesson-strip"><div class="lesson-content"><strong class="speaker ${right ? "speaker-right" : "speaker-left"}">${E(name)}</strong>${content}</div><div class="lesson-actions"><button aria-label="朗讀" data-speak="${E(jp.replace(/\[[^\]]+\]/g, ""))}">♪</button>${kana ? "" : `<button data-ask aria-expanded="${asking}">${asking ? "收起" : "追問"}</button>`}${next}</div></div>`;
}
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-ask]")) {
    asking = !asking;
    refreshDialogue();
  }
  if (encounter === "npc" && e.detail <= 1 && e.target.closest("[data-next-line]") && !lessonTurn()?.last) {
    turn++;
    asking = false;
    refreshDialogue();
  }
});
