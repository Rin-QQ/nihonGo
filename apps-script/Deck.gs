// 初次對話先用本段四個詞。複習時可指定已完成的課，不變更遠端進度。
function topicQuestions(index) {
  const topic = n5Topics[index - 46];
  if (!topic) return [];
  const questions = [];
  topic.pairs.forEach((pair, k) => {
    for (let side = 0; side < 2; side++) {
      const answer = pair[1-side];
      const others = topic.pairs.filter((p,i) => i !== k).map(p => p[1-side]);
      questions.push({
        text: topic.theme + " · 「" + pair[side] + "」的" + (side ? "日文" : "中文意思") + "是？",
        answer, options: [answer, ...shuffle(others).slice(0,3)],
        explanation: pair[0] + " 表示「" + pair[1] + "」。" + topic.tip,
        topicKey: [index-46,k,side]
      });
    }
  });
  return questions;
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
  const pool = [];
  // 剛通關時以第一堂 N5 問候語銜接，後續只取已學的 N5 課。
  const end = user.kanaPassed ? Math.max(47, user.learned) : user.learned;
  const n5Range = user.kanaPassed || end > 46;
  const stop = !n5Range && end === 46 && user.kanaExtra
    ? lessons.length + user.kanaExtra : end;
  const first = n5Range ? Math.max(46, end - 10) : lessonRow(stop - 1)[0];
  const material = [...lessons, ...supplement];
  for (const lesson of material.slice(first, stop)) {
    for (const [key, answer] of lesson.pairs) {
      const kanaLesson = lesson.tip || lesson.title.includes("假名");
      const others = distractors[answer];
      pool.push({
        text:
          "「" + key + "」的" + (kanaLesson ? "羅馬拼音" : "中文意思") + "是？",
        answer,
        options: kanaLesson
          ? lessonChoices(key)
          : [answer, ...shuffle(others).slice(0, 3)],
        explanation: kanaLesson ? "" : explanations[key],
      });
    }
  }
  for (const q of db.extra)
    if (
      !q.disabled &&
      lessonIndex(q.lesson) >= first && lessonIndex(q.lesson) < stop
    )
      pool.push({
        text: q.prompt,
        answer: q.answer,
        options: q.options,
        explanation: q.explanation,
      });
  if (user.kanaPassed && user.learned > 46 && (!user.battle || user.battle.kind === "小怪")) {
    const index = user.battle?.topicIndex ?? user.learned - 1;
    pool.push(...topicQuestions(index));
    // 只帶入與這一課相關的公開 N5 例句，保留自訂首領題的權限隔離。
    const links = [[],[8],[9,27],[30,33],[0,21],[25,27],[3,4],[1,41],[36],[30,34],[14],[16,37],[36],[7,41],[20,26],[15,25],[2,8],
      [4,3],[7,41],[31],[28,40],[15,40],[30,33],[10,31],[11],[36,42],[32,33],[19],[19]];
    for (const n of links[index-46] || []) {
      const [text,answer,b,c,d,explanation] = bossBank.N5[n];
      pool.push({text,answer,options:[answer,b,c,d],explanation,exampleIndex:n});
    }
  }
  return pool;
}
function prepareDeck(user, pool) {
  const battle = user.battle;
  battle.deckVersion = 1;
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

// 用字形定位，避免 ji、zu、o 的同音字指向另一行。
function lessonChoices(key) {
  const group = kanaGroups.find(g => g.some(r => r[0] === key || r[1] === key));
  return kanaChoices(group, group.find(r => r[0] === key || r[1] === key));
}

// 小怪首題取最近一課。假名限定當行；N5 先複習本課，再由原題池補題。
function preparePractice(user, prioritizeLesson, variant) {
  const student = battleStudent(user);
  const pool = availableQuestions(student);
  if (!pool.length) return null;
  if (student.kanaPassed && student.learned > 46 && n5Topics[student.learned-47]) {
    const index = student.learned-1;
    const history = student.recentPractice || [];
    const rank = q => history.lastIndexOf(q.text);
    const byAge = list => shuffle(list).sort((a,b) => rank(a)-rank(b));
    const themed = byAge(pool.filter(q => q.topicKey));
    const scene = variant || 0;
    const selected = [], words = new Set();
    const add = q => {
      if (!q || selected.some(other => other.text === q.text)) return;
      if (q.topicKey) {
        const word = q.topicKey[1];
        if (words.has(word)) return;
        words.add(word);
      }
      selected.push(q);
    };
    if (prioritizeLesson !== false)
      for (const q of themed) if (Math.floor(q.topicKey[1]/4) === scene) add(q);
    for (const q of themed) if (selected.length < (prioritizeLesson === false ? 2 : 4)) add(q);
    for (const q of byAge(pool.filter(q => !q.topicKey))) if (selected.length < 4 && rank(q)<0) add(q);
    for (const q of byAge(pool)) if (selected.length < 9) add(q);
    const queue = selected.map(q => ({...q,id:crypto.randomUUID(),type:"choice",options:shuffle(q.options)}));
    const q = queue.shift();
    return {kind:"小怪",topicIndex:index,deckVersion:2,q,queue,seen:[q.text],streak:0};
  }
  const recent = prioritizeLesson !== false && (student.kanaPassed || student.learned > 46)
    ? lessons[Math.max(46, student.learned - 1)] : null;
  const focus = q => recent && recent.pairs.some(pair => q.text.startsWith("「" + pair[0] + "」"));
  const previous = user.lastPractice;
  const varied = pool.filter(q => q.text !== previous);
  const first = shuffle(pool.filter(focus))[0] || shuffle(varied)[0] || shuffle(pool)[0];
  const q = { ...first, options: shuffle(first.options), id: crypto.randomUUID(), type: "choice" };
  const battle = { kind: "小怪", q, streak: 0 };
  prepareDeck({ ...student, battle }, pool);
  // 撥音只有兩個字形。用完才重排，讓不同題號可以一起送驗。
  if (battle.queue.length === 1 && pool.length === 2) {
    battle.queue.push(...[q, battle.queue[0]].map(item => ({
      ...item, id: crypto.randomUUID(), options: shuffle(item.options),
    })));
  }
  if (recent) battle.queue.sort((a,b) => Number(focus(b)) - Number(focus(a)));
  return battle;
}

// 在進入冒險前預排下一位村民的練習。只推演進度，不能解鎖課程或發獎。
function nextPractice(user) {
  const indices = planLessons(user);
  if (!indices.length) return null;
  const student = { ...user, battle: null };
  for (const index of indices) advanceLesson(student, index);
  return { indices, pack: preparePractice(student) };
}
