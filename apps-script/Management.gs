// 管理動作集中驗權，紀錄不含密碼及登入憑證。
function manage(action, data, user) {
  assert(user.admin, "無管理權限");
  const target = Object.hasOwn(db.users, data.name)
    ? db.users[data.name]
    : null;
  if (action === "adminClearStudy") {
    assert(target && (!target.admin || target === user) &&
      data.confirmName === target.name, "請確認指定帳號");
    target.learned = 0;
    target.kanaExtra = 0;
    target.kanaPassed = false;
    target.stageWins = {};
    target.studyEpoch = crypto.randomUUID();
    for (const key of ["kanaBeforePass","kanaTest","battle","nextPractice","practicePack","lastPractice","recentPractice"])
      delete target[key];
    for (const [key, name] of sessions) {
      if (name === target.name && target !== user) {
        sessions.delete(key);
        sessionExpiry.delete(key);
      }
    }
  }
  if (["adminDisable", "adminEnable", "adminReset"].includes(action)) {
    assert(target && !target.admin, "只能操作一般玩家");
    if (action === "adminReset") {
      assert(
        typeof data.password === "string" &&
          data.password.length >= 8 &&
          data.password.length <= 128,
        "密碼需 8–128 字",
      );
      target.salt = crypto.randomBytes(16).toString("hex");
      target.password = hash(data.password, target.salt);
    } else target.disabled = action === "adminDisable";
    for (const [key, name] of sessions)
      if (name === target.name) sessions.delete(key);
  }
  if (action === "adminToggleQuestion") {
    const q = db.extra.find((q) => q.id === data.id);
    assert(q, "找不到題目");
    q.disabled = !q.disabled;
  }
  if (action === "adminLesson") {
    assert(
      Number.isInteger(data.index) &&
        [...lessons, ...supplement][data.index] &&
        typeof data.note === "string" &&
        data.note.length <= 300,
      "教材格式錯誤",
    );
    if (db.notes == null) db.notes = {};
    db.notes[storedLesson(data.index)] = data.note;
    db.bookVersion = (db.bookVersion || 0) + 1;
  }
  if (action === "adminBoss") {
    const { level, index, row } = data;
    assert(
      bossLevels.includes(level) &&
        Number.isInteger(index) &&
        bossBank[level][index],
      "找不到題目",
    );
    assert(
      Array.isArray(row) &&
        row.length === 6 &&
        row.every(
          (v) => typeof v === "string" && v.trim() && v.length <= 160,
        ) &&
        new Set(row.slice(1, 5).map((v) => v.trim())).size === 4,
      "題目格式錯誤",
    );
    if (db.bossOverrides == null) db.bossOverrides = {};
    db.bossOverrides[level + "-" + index] = row.map((v) => v.trim());
  }
  if (action === "adminImport") {
    assert(
      Array.isArray(data.rows) &&
        data.rows.length > 0 &&
        data.rows.length <= 100,
      "每批 1–100 題",
    );
    for (const row of data.rows) saveQuestion("adminQuestion", row);
  }
  if (action === "adminDefaults") {
    db.rules = { ...defaultRules };
  }
  if (action === "adminRules") {
    const values = {};
    for (const key of Object.keys(defaultRules)) {
      // 舊版管理頁缺少獨立獎勵欄位，沿用目前設定。
      const value = ["eliteReward", "bossReward"].includes(key) && data[key] === undefined
        ? rules()[key]
        : data[key];
      const max =
        {
          speed: 300,
          sale: 100,
          growth: 100,
          bonus: 100,
          triple: 500,
          five: 500,
        }[key] || 100000;
      assert(
        Number.isSafeInteger(value) && value > 0 && value <= max,
        key + " 須為 1–" + max + " 的整數",
      );
      values[key] = value;
    }
    assert(
      values.triple >= 100 && values.five >= values.triple,
      "連擊倍率需遞增",
    );
    db.rules = values;
  }
  db.audit = [
    {
      at: new Date().toISOString(),
      actor: user.name,
      action,
      settings: ["adminRules", "adminDefaults"].includes(action)
        ? rules()
        : undefined,
      target: String(data.name || data.id || "").slice(0, 80),
      delta: data.delta,
      kind: data.kind,
    },
    ...(db.audit || []),
  ].slice(0, 100);
}
const defaultRules = {
  normal: 100,
  elite: 300,
  boss: 1000,
  damage: 20,
  reward: 100,
  eliteReward: 150,
  bossReward: 1000,
  daily: 50,
  sale: 80,
  growth: 3,
  bonus: 5,
  triple: 150,
  five: 200,
  speed: 100,
};
function rules() {
  return { ...defaultRules, ...db.rules };
}
function managementView(user) {
  return user.admin
    ? {
        bank: Object.fromEntries(
          bossLevels.map((level) => [level, activeBank(level)]),
        ),
        rules: rules(),
        audit: db.audit || [],
        accounts: Object.values(db.users).map(
          ({ name, admin, disabled, coins, gems, learned }) => ({
            name,
            admin,
            disabled,
            coins,
            gems,
            learned,
          }),
        ),
      }
    : {};
}

function saveQuestion(a, b) {
  assert(
    Number.isInteger(b.lesson) &&
      [...lessons, ...supplement][b.lesson] &&
      b.prompt &&
      b.answer,
    "題目資料錯誤",
  );
  let options = [b.answer, b.option2, b.option3, b.option4].map((x) =>
    String(x || "").trim(),
  );
  assert(
    options.every((x) => x && x.length <= 80) &&
      new Set(options).size === 4 &&
      b.prompt.length <= 160 &&
      (b.lesson < 46 || b.lesson >= lessons.length || String(b.explanation || "").trim()) &&
      String(b.explanation || "").length <= 240,
    "需要四個不同選項及非假名題解析",
  );
  let q = {
    id: crypto.randomUUID(),
    lesson: storedLesson(b.lesson),
    prompt: b.prompt,
    answer: options[0],
    options,
    explanation: b.explanation || "",
  };
  if (a === "adminEditQuestion") {
    let i = db.extra.findIndex((x) => x.id === b.id);
    assert(i >= 0, "找不到題目");
    q.id = b.id;
    q.disabled = db.extra[i].disabled;
    db.extra[i] = q;
  } else db.extra.push(q);
}
