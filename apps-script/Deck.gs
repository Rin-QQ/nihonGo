// 依已學範圍建立題目池，耗盡才重排。答案一律留在伺服器。
function availableQuestions(user) {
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
