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
  const first = user.kanaPassed || end > 46 ? Math.max(46, end - 10) : 0;
  for (const lesson of [
    ...lessons.slice(first, end),
    ...(!user.kanaPassed && user.learned === 46
      ? supplement.slice(0, user.kanaExtra || 0)
      : []),
  ]) {
    for (const [key, answer] of lesson.pairs) {
      const kanaLesson = lesson.tip || lesson.title.includes("假名");
      const others = kanaLesson
        ? [...new Set(rom)].filter((v) => v !== answer)
        : distractors[answer];
      pool.push({
        text:
          "「" + key + "」的" + (kanaLesson ? "羅馬拼音" : "中文意思") + "是？",
        answer,
        options: kanaLesson
          ? kanaChoices(
              kanaGroups.find((group) =>
                group.some((row) => row.includes(key)),
              ),
              [null, null, answer],
            )
          : [answer, ...shuffle(others).slice(0, 3)],
        explanation: kanaLesson ? "" : explanations[key],
      });
    }
  }
  for (const q of db.extra)
    if (
      !q.disabled &&
      ((q.lesson >= first && q.lesson < user.learned) ||
        (!user.kanaPassed &&
          user.learned === 46 &&
          q.lesson >= lessons.length &&
          q.lesson < lessons.length + (user.kanaExtra || 0)))
    )
      pool.push({
        text: q.prompt,
        answer: q.answer,
        options: q.options,
        explanation: q.explanation,
      });
  return pool;
}
function prepareDeck(user) {
  const battle = user.battle;
  battle.deckVersion = 1;
  battle.seen = [battle.q.text];
  battle.queue = [];
  fillDeck(user);
}
function fillDeck(user) {
  const battle = user.battle;
  const unique = new Map();
  for (const q of availableQuestions(user))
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
  battle.queue = remaining.slice(0, 8).map((q) => ({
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
    if (index == null) break;
    indices.push(index);
    advanceLesson(progress, index);
  }
  return indices;
}
