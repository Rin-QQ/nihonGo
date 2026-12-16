// 各課第一段的短句。另兩段直接引用同課的替代對話。
const practiceLines = [
  "おはよう！元気ですか。｜早安！最近好嗎？",
  "いぬとねこがいます。｜有狗和貓。",
  "みずを飲みます。｜我要喝水。",
  "りんごをふたつください。｜請給我兩顆蘋果。",
  "けさ、ごはんとたまごを食べました。｜今天早上吃了白飯和雞蛋。",
  "きょうは川まで散歩します。｜今天散步到河邊。",
  "あしたの朝、九時に会いましょう。｜明天早上九點見吧。",
  "えきへ友達を迎えに行きます。｜我要去車站接朋友。",
  "毎朝、新聞を読みます。｜每天早上看報紙。",
  "そこのパン屋でパンを買います。｜我在那邊的麵包店買麵包。",
  "大きい木の下で休みます。｜我在大樹下休息。",
  "昨日、新しい本を買いました。｜昨天買了新書。",
  "夜は旅行の本を読みます。｜晚上看旅遊書。",
  "駅までバスで行きます。｜搭公車去車站。",
  "朝ごはんは食べません。｜我不吃早餐。",
  "水を一杯飲みました。｜喝了一杯水。",
  "机の上に本があります。｜桌上有書。",
  "駅の前で九時に会います。｜九點在車站前見面。",
  "公園までバスに乗ります。｜搭公車到公園。",
  "まっすぐ行って、右に曲がります。｜直走再右轉。",
  "雨が降っています。傘を貸します。｜正在下雨，我借你一把傘。",
  "昨日は雨でした。｜昨天有下雨。",
  "はがきは一枚百円です。｜明信片一張一百日圓。",
  "郵便局は銀行の隣です。｜郵局在銀行旁邊。",
  "図書館は何時からですか。｜圖書館幾點開？",
  "旅行の本を借ります。｜我要借旅遊書。",
  "往復の切符を買います。｜我要買來回票。",
  "海と空が青いです。｜海和天空都是藍色的。",
  "家族に写真を見せます。｜我要把照片給家人看。"
];

// 初次對話先用本段四個詞。複習時可指定已完成的課，不變更遠端進度。
function topicQuestions(index) {
  const topic = n5Topics[index - 46];
  if (!topic) return [];
  const questions = [];
  topic.pairs.forEach((pair, k) => {
    for (let side = 0; side < 2; side++) {
      const answer = n5Answer(pair,side);
      const reading = readingGroups[pair[0]];
      const others = (reading || choiceGroups[pair[0]]).filter(p=>p[0]!==pair[0]).map(p=>p[1-side]).filter(x=>x!==answer);
      const question = {
        text: topic.theme + " · 「" + (reading ? (side ? n5Answer(pair,0)+"」對應哪個漢字詞？" : pair[0]+"」的讀音是？") : pair[side] + "」的" + (side ? "日文" : "中文意思") + "是？"),
        answer, options: [answer, ...shuffle([...new Set(others)]).slice(0,3)],
        explanation: pair[0] + (reading ? "（"+n5Answer(pair,0)+"）" : "") + " 表示「" + pair[1] + "」。" + topic.tip,
        topicKey: [index-46,k,side]
      };
      questions.push(question);
      if (side !== 1) continue;
      const scene = Math.floor(k/4);
      const lines = scene ? topic.scenes[scene-1] : [practiceLines[index-46]];
      const example = lines.find(line => line.split("｜")[0].includes(pair[0]));
      if (!example) continue;
      const [jp,zh] = example.split("｜");
      const gap = jp.replace(pair[0],"（　）");
      // 同一語句可以有多種合理補法，保留原意或指定讀音以限定唯一答案。
      const hint = reading ? "讀音「"+n5Answer(pair,0)+"」" : zh;
      questions.push({...question,text:topic.theme+" · "+hint+"　"+gap,
        explanation:jp+"（"+zh+"）"+topic.tip});
    }
  });
  return questions;
}
// 同題換課名或換選項順序仍視為同一題。只記實際出過的題，不記預排的隊列。
function practiceKey(text) {
  return text.replace(/^[^·]+ · /,"");
}
function rememberPractice(user, q) {
  if (!["小怪","中型首領"].includes(user.battle.kind) || user.battle.level) return;
  const key = practiceKey(q.text);
  const recent = user.recentPractice || [];
  user.recentPractice = recent.filter(text=>text !== key).slice(-511).concat(key);
}
function practiceOrder(pool, user, limit) {
  const age = new Map();
  (user.recentPractice || []).forEach((text,i)=>age.set(practiceKey(text),i));
  const rank = q=>age.get(practiceKey(q.text)) ?? -1;
  const remaining = shuffle(pool).sort((a,b)=>rank(a)-rank(b));
  const result = [], words = new Set();
  while (remaining.length && result.length < limit) {
    const target = rank(remaining[0]);
    const word = q => q.topicKey
      ? n5Topics[q.topicKey[0]].pairs[q.topicKey[1]][0]
      : q.kanaSound || q.text;
    const i = remaining.findIndex(q=>rank(q) === target && !words.has(word(q)));
    if (i < 0) words.clear();
    const q = remaining.splice(Math.max(0,i),1)[0];
    words.add(word(q));
    result.push(q);
  }
  return result;
}

// 依已學範圍建立題目池，耗盡才重排。答案一律留在伺服器。
function availableQuestions(user) {
  user = battleStudent(user);
  const level = user.battle?.level;
  if (level)
    return activeBank(level).map(([text, answer, b, c, d, explanation]) => ({
      text,
      answer,
      options: [answer, b, c, d],
      explanation,
    }));
  if (user.kanaPassed && user.learned > 46 && (!user.battle || user.battle.kind === "小怪")) {
    const index = user.battle?.topicIndex ?? user.learned - 1;
    if (n5Topics[index-46]) {
      const scene = user.battle?.scene;
      return topicQuestions(index).filter(q=>scene == null || Math.floor(q.topicKey[1]/4) === scene);
    }
  }
  const elite = user.battle?.kind === "中型首領";
  if (!elite && user.kanaPassed && user.learned === 46)
    return topicQuestions(46).filter(q=>q.topicKey[1]<4);
  const pool = [];
  const n5Range = user.kanaPassed && user.learned > 46;
  const stop = n5Range ? user.learned : user.learned === 46 && user.kanaExtra
    ? lessons.length + user.kanaExtra : user.learned;
  const first = n5Range ? Math.max(46, stop - 10) : elite ? 0 : lessonRow(stop - 1)[0];
  const material = [...lessons, ...supplement];
  for (let i=first; i<stop; i++) {
    if (i>=46 && i<lessons.length) {
      if (n5Range) pool.push(...topicQuestions(i));
      continue;
    }
    const lesson = material[i];
    for (const [script,[key,answer]] of lesson.pairs.entries()) {
      const group = kanaGroups.find(g=>g.some(row=>row[script]===key));
      const row = group.find(r=>r[script]===key);
      pool.push({text:"「"+key+"」的羅馬拼音是？",answer,options:kanaChoices(group,row),
        kanaSound:answer,explanation:""});
      const other = 1-script;
      const choices = choiceRows(group,row).filter(r=>r!==row).map(r=>r[other]);
      pool.push({text:"「"+key+"」對應的"+(script?"平":"片")+"假名是？",
        answer:row[other],options:[row[other],...shuffle(choices).slice(0,3)],
        kanaSound:answer,kanaPair:key,explanation:row[0]+"・"+row[1]+"（"+answer+"）"});
    }
  }
  for (const q of db.extra)
    if (
      !q.disabled &&
      (n5Range || lessonIndex(q.lesson)<46 || lessonIndex(q.lesson)>=lessons.length) &&
      lessonIndex(q.lesson) >= first && lessonIndex(q.lesson) < stop
    )
      pool.push({
        text: q.prompt,
        answer: q.answer,
        options: q.options,
        explanation: q.explanation,
      });
  return [...new Map(pool.map(q=>[practiceKey(q.text),q])).values()];
}
function prepareDeck(user, pool) {
  const battle = user.battle;
  battle.deckVersion = 4;
  battle.seen = [battle.q.text];
  battle.queue = [];
  fillDeck(user, pool);
}
function fillDeck(user, pool) {
  const battle = user.battle;
  const unique = new Map();
  for (const q of pool || availableQuestions(user))
    if (
      q.options?.length === 4 &&
      new Set(q.options).size === 4 &&
      q.options.includes(q.answer)
    )
      unique.set(q.text, q);
  let remaining = shuffle(
    [...unique.values()].filter((q) => !battle.seen.includes(q.text)),
  );
  if (!remaining.length) {
    battle.seen = [];
    remaining = shuffle([...unique.values()]);
    if (remaining.length > 1 && remaining[0].text === battle.q.text)
      remaining.push(remaining.shift());
  }
  assert(remaining.length, "沒有可用題目");
  // 首領題庫小，分輪洗牌。每一輪用盡再重排，跨輪避免相鄰重複。
  if (battle.level) {
    while (remaining.length < 40) {
      const round = shuffle([...unique.values()]);
      if (round.length > 1 && round[0].text === remaining[remaining.length - 1].text)
        round.push(round.shift());
      remaining.push(...round);
    }
  }
  if (!battle.level) remaining = practiceOrder(remaining,user,8);
  battle.queue = remaining.slice(0, battle.level ? 40 : 8).map((q) => ({
    ...q,
    id: crypto.randomUUID(),
    type: "choice",
    options: shuffle(q.options),
  }));
}
function takeQuestion(user) {
  const battle = user.battle;
  if (!battle.deckVersion) prepareDeck(user);
  if (!battle.queue.length) fillDeck(user);
  const next = battle.queue.shift();
  battle.seen.push(next.text);
  rememberPractice(user,next);
  return next;
}

// 未上課的管理員只在戰鬥取用入門教材，不改帳號的學習進度。
function battleStudent(user) {
  return user.admin && !user.learned ? { ...user, learned: 5 } : user;
}

// 不傳未作答的私有答案。公開教材可直接核對，其他題只能重用已批改的結果。
function previewDeck(user) {
  const battle = user.battle;
  if (!battle.queue) return [];
  const pairs = new Map([...lessons, ...supplement].flatMap(l => l.pairs));
  const preview = [];
  for (const q of [battle.q, ...battle.queue]) {
    const match = /^「(.+)」的(?:羅馬拼音|中文意思)是？$/.exec(q.text);
    const item = { id: q.id, text: q.text, options: q.options, type: q.type };
    if (match && pairs.get(match[1]) === q.answer) {
      item.lessonWord = match[1];
      item.explanation = q.explanation || "";
    }
    // 僅限隨遊戲公開的內建例句。後台自訂題的正解不下傳。
    if (q.kanaPair) item.kanaPair = q.kanaPair;
    if (q.topicKey) item.topicKey = q.topicKey;
    if ((battle.level || q.exampleIndex != null) && bossBank[battle.level || "N5"].some(row =>
      row[0] === q.text && row[1] === q.answer && row[5] === q.explanation &&
      q.options.every(option => row.slice(1, 5).includes(option)))) {
      item.example = q.text.replace("（　）", q.answer);
      item.explanation = q.explanation;
    }
    preview.push(item);
  }
  return preview;
}

function advanceLesson(progress, index) {
  if (index >= lessons.length) progress.kanaExtra = (progress.kanaExtra || 0) + 1;
  else progress.learned++;
}

function planLessons(user) {
  const progress = { ...user }, indices = [];
  while (indices.length < (user.kanaPassed ? 1 : 5)) {
    const index = nextLesson(progress);
    if (index == null || (indices.length && index >= lessonRow(indices[0])[1])) break;
    indices.push(index);
    advanceLesson(progress, index);
  }
  return indices;
}

// 小怪首題取最近一課。假名限定當行；N5 首戰限當段對話，後續限當課。
function preparePractice(user, prioritizeLesson, variant) {
  const student = battleStudent(user);
  const pool = availableQuestions(student);
  if (!pool.length) return null;
  if (student.kanaPassed && student.learned > 46 && n5Topics[student.learned-47]) {
    const index = student.learned-1;
    const scene = variant || 0;
    const focus = prioritizeLesson !== false;
    const candidates = pool.filter(q=>!focus || Math.floor(q.topicKey[1]/4) === scene);
    return {...practiceBattle(student,"小怪",candidates),topicIndex:index,scene:focus ? scene : null};
  }
  return practiceBattle(student,"小怪",pool);
}

function practiceBattle(student,kind,pool) {
  const selected = practiceOrder(pool,student,9);
  assert(selected.length,"沒有可用題目");
  const queue = selected.map(q=>({...q,id:crypto.randomUUID(),type:"choice",options:shuffle(q.options)}));
  const q = queue.shift();
  return {kind,q,queue,deckVersion:4,seen:[q.text],streak:0};
}

// 在進入冒險前預排下一位村民的練習。只推演進度，不能解鎖課程或發獎。
function nextPractice(user) {
  const indices = planLessons(user);
  if (!indices.length) return null;
  const student = { ...user, battle: null };
  for (const index of indices) advanceLesson(student, index);
  return { indices, pack: preparePractice(student) };
}
