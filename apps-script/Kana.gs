// 保留原有 46 課與後續課號，補充教材以獨立進度串接。
const kanaGroups = [
  [...kana].map((h, i) => [h, kata[i], rom[i]]),
  [..."がぎぐげござじずぜぞだぢづでどばびぶべぼ"].map((h, i) => [
    h,
    "ガギグゲゴザジズゼゾダヂヅデドバビブベボ"[i],
    "ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo".split(" ")[i],
  ]),
  [..."ぱぴぷぺぽ"].map((h, i) => [
    h,
    "パピプペポ"[i],
    "pa pi pu pe po".split(" ")[i],
  ]),
  [..."きしちにひみりぎじぢびぴ"].flatMap((h, i) =>
    [..."ゃゅょ"].map((small, j) => [
      h + small,
      "キシチニヒミリギジヂビピ"[i] + "ャュョ"[j],
      "ky sh ch ny hy my ry gy j j by py".split(" ")[i] + "auo"[j],
    ]),
  ),
];
const kanaLabels = ["清音", "濁音", "半濁音", "拗音"];
const supplement = kanaGroups.slice(1).flatMap((group, i) =>
  group.map(([h, k, r]) => ({
    title: kanaLabels[i + 1] + " " + h + " " + k,
    pairs: [
      [h, r],
      [k, r],
    ],
    tip: [
      "右上角的兩點「゛」是濁點。",
      "在は行右上加小圓圈「゜」，發 p 音。",
      "小寫的ゃ、ゅ、ょ和前一個字合成一拍。",
    ][i],
  })),
);
function lessonLevel(index) {
  return index < 46 || index >= lessons.length ? "新手村" : lessons[index].level || "N5";
}
function requiredBoss(u) {
  if (!u.kanaPassed || u.learned <= 46) return null;
  const level = lessonLevel(u.learned - 1);
  const passed = u.stageWins || u.bossWins || {};
  return (u.learned === lessons.length || lessonLevel(u.learned) !== level) && !passed[level]
    ? level : null;
}
function nextLesson(u) {
  if (requiredBoss(u)) return null;
  if (u.learned >= lessons.length) return null;
  if (u.learned !== 46 || u.kanaPassed) return u.learned;
  return (u.kanaExtra || 0) < supplement.length
    ? lessons.length + (u.kanaExtra || 0)
    : null;
}
// 課號沿用舊存檔，や、わ、撥音與每組拗音有獨立邊界。
function lessonRow(index) {
  if (index < 46) {
    const starts = [0,5,10,15,20,25,30,35,38,43,45,46];
    const end = starts.findIndex(n => n > index);
    return [starts[end - 1], starts[end]];
  }
  if (index < lessons.length) return [index, index + 1];
  const offset = index - lessons.length;
  const width = offset < 25 ? 5 : 3;
  const start = index - ((offset < 25 ? offset : offset - 25) % width);
  return [start, start + width];
}

// 拗音再分無濁點、濁點、半濁點。半濁拗音只有三組，第四個選項取同母音的無濁點拗音。
function choiceRows(group, row) {
  if (group !== kanaGroups[3]) {
    const index = group.indexOf(row);
    const bounds = group === kanaGroups[0] ? lessonRow(index) :
      [index - index % 5, index - index % 5 + 5];
    const line = group.slice(...bounds);
    if (line.length >= 4) return line;
    // 短行不足四選一，只在同類清音內補足。
    return line.concat(shuffle(group.filter(v => !line.includes(v))).slice(0, 5 - line.length));
  }
  const kind = (v) => v[0].normalize("NFD")[1];
  const mark = (v) => (["゙", "゚"].includes(kind(v)) ? kind(v) : "");
  const peers = group.filter((v) => mark(v) === mark(row));
  if (peers.length >= 4) {
    const line = peers.filter(v => v[0][0] === row[0][0]);
    const extra = peers.filter(v => !line.includes(v) &&
      !line.some(item => item[2] === v[2]));
    return line.concat(shuffle(extra).slice(0, 1));
  }
  return [
    ...peers,
    shuffle(group.filter((v) => !mark(v) && v[2].at(-1) === row[2].at(-1)))[0],
  ];
}
function kanaChoices(group, row) {
  group = choiceRows(group, row[0] ? row : group.find((v) => v[2] === row[2]));
  const pool = shuffle(
    [...new Set(group.map((v) => v[2]))].filter((x) => x !== row[2]),
  );
  const rank = (x) =>
    x.slice(0, -1) === row[2].slice(0, -1)
      ? 0
      : x.at(-1) === row[2].at(-1)
        ? 1
        : 2;
  return shuffle([
    row[2],
    ...pool.sort((a, b) => rank(a) - rank(b)).slice(0, 3),
  ]);
}

// 每種文字 15 清、4 濁、2 半濁、4 拗。6 題行序填空穿插於 22 對雙向題。
function graduationQuestions() {
  const forward = [],
    reverse = [],
    gaps = [];
  for (const script of [0, 1]) {
    const clear = kanaGroups[0];
    // 只用完整的五字行，排除や行和わ行。
    const sequences = shuffle([0, 5, 10, 15, 20, 25, 30, 38]).slice(0, 3);
    const used = new Set();
    for (const offset of sequences) {
      const line = clear.slice(offset, offset + 5).map((r) => r[script]);
      const index = 1 + crypto.randomInt(3);
      const answer = line[index];
      used.add(answer);
      gaps.push({
        script,
        type: 0,
        mode: "gap",
        text:
          line.map((v, i) => (i === index ? "（　）" : v)).join("") +
          "　空格填什麼？",
        answer,
        options: shuffle([
          answer,
          ...shuffle(
            clear
              .filter(
                (r) =>
                  !line.includes(r[script]) &&
                  r[2].at(-1) === clear[offset + index][2].at(-1),
              )
              .map((r) => r[script]),
          ).slice(0, 3),
        ]),
      });
    }
    kanaGroups.forEach((group, type) => {
      const pairs = [6, 2, 1, 2][type];
      const available = shuffle(group.filter((r) => !used.has(r[script])));
      // 排除同音異字，避免 ji、zu、o 等反向題多解。
      const unique = available.filter(
        (r) => group.filter((v) => v[2] === r[2]).length === 1,
      );
      const chosen = unique.slice(0, pairs);
      for (const row of chosen) {
        const options = shuffle([
          row[script],
          ...shuffle(choiceRows(group, row).filter((r) => r[2] !== row[2]))
            .slice(0, 3)
            .map((r) => r[script]),
        ]);
        reverse.push({
          script,
          type,
          mode: "kana",
          text: row[2] + " 的" + (script ? "片" : "平") + "假名是？",
          answer: row[script],
          options,
        });
      }
      for (const row of available
        .filter((r) => !chosen.includes(r))
        .slice(0, pairs)) {
        forward.push({
          script,
          type,
          mode: "romaji",
          text: row[script] + " 的羅馬拼音是？",
          answer: row[2],
          options: kanaChoices(group, row),
        });
      }
    });
  }
  const left = shuffle(forward),
    right = shuffle(reverse),
    fill = shuffle(gaps),
    exam = [];
  for (let i = 0; i < left.length; i++) {
    exam.push(left[i], right[i]);
    if ([2, 5, 9, 12, 16, 19].includes(i)) exam.push(fill.pop());
  }
  assert(
    exam.length === 50 &&
      new Set(exam.map((q) => q.text)).size === 50 &&
      exam.every(
        (q) => new Set(q.options).size === 4 && q.options.includes(q.answer),
      ),
    "五十音出題錯誤",
  );
  return exam.map((q) => ({ ...q, id: crypto.randomUUID() }));
}

// 舊試卷會保存整份選項。只修尚未作答且混入同行字的填空題，保留題號、正解與分數。
// 以題目 ID 決定替代字，讀取與作答即使分屬兩次請求也會得到相同選項。
function repairKanaGaps(test) {
  if (!test) return;
  for (const q of test.questions.slice(test.index)) {
    if (!q.text.includes("（　）")) continue;
    const line = q.text.replace("（　）", q.answer).slice(0, 5);
    const script = kata.includes(q.answer) ? 1 : 0;
    const clear = kanaGroups[0];
    const correct = clear.find(r => r[script] === q.answer);
    if (!correct || !q.options.some(o => o !== q.answer && line.includes(o))) continue;
    const pool = clear.filter(r => !line.includes(r[script]) &&
      r[2].at(-1) === correct[2].at(-1)).map(r => r[script]);
    let seed = 0;
    for (const c of String(q.id)) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
    q.options = q.options.map(o => {
      if (o === q.answer) return o;
      const pick = pool.splice(seed % pool.length, 1)[0];
      seed = seed >>> 3;
      return pick;
    });
  }
}
