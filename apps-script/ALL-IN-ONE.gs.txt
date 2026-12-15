// 共用百分比座標。sx、sy 沿用 V33 編輯器的十分之一單位。
const zoneDefaults = {
  "home:movement-bounds": { x: 3, y: 60, sx: 8.1, sy: 3.7 },
  "home:rug-bounds": { x: 3, y: 60, sx: 8.1, sy: 3.7 },
  "home:pet-bounds": { x: 7, y: 64, sx: 7.6, sy: 3.2 },
};
function zone(config, key) {
  const o = { ...zoneDefaults[key], ...config?.[key] };
  return { x: o.x, y: o.y, sx: o.sx * 10, sy: o.sy * 10 };
}
function floorPoint(x, y) {
  x = Math.max(3, Math.min(84, x));
  const top = x < 54 ? 60 + (54 - x) * 0.25 : 60 + (x - 54) * 0.24;
  return { x, y: Math.max(top, Math.min(97, y)) };
}
function clampZone(x, y, b) {
  return floorPoint(
    Math.max(b.x, Math.min(b.x + b.sx, x)),
    Math.max(b.y, Math.min(b.y + b.sy, y)),
  );
}

// 紅線牆腳以場景百分比折線近似，地毯以後緣貼牆、底端存檔。
function rugAnchor(x, y, b) {
  const point = clampZone(x, y, b);
  // 原圖上緣尖角在中心右方約 5%，底端定點上方約 15%。
  const wall = floorPoint(point.x + 5, 0).y;
  point.y = Math.min(b.y + b.sy, Math.max(point.y, wall + 15));
  return point;
}

let db, sessions, layoutData, issued;
const crypto = {
  randomUUID: () => Utilities.getUuid(),
  randomBytes: (n) => ({
    toString: () =>
      Array.from({ length: Math.ceil(n / 16) }, () =>
        Utilities.getUuid().replace(/-/g, ""),
      )
        .join("")
        .slice(0, n * 2),
  }),
  randomInt: (n) => Math.floor(Math.random() * n),
};
const day = () => Utilities.formatDate(new Date(), "Asia/Taipei", "yyyy-MM-dd");
function hash(p, s) {
  const key =
    PropertiesService.getScriptProperties().getProperty("PASSWORD_PEPPER");
  if (!key) throw Error("尚未初始化");
  return Utilities.computeHmacSha256Signature(s + "\n" + p, key)
    .map((x) => (x & 255).toString(16).padStart(2, "0"))
    .join("");
}
let cachedBook;
function book() {
  return (
    cachedBook ||
    (cachedBook = SpreadsheetApp.openById(
      PropertiesService.getScriptProperties().getProperty("SHEET_ID"),
    ))
  );
}
function tab(n) {
  const b = book();
  return b.getSheetByName(n) || b.insertSheet(n);
}
function readData(n, fallback) {
  const sh = tab(n);
  if (sh.getLastRow() < 2) return fallback;
  return JSON.parse(
    sh
      .getRange(2, 1, sh.getLastRow() - 1, 1)
      .getValues()
      .map((r) => r[0])
      .join(""),
  );
}
// V32: preserve V31 JSON format; write changed tabs only.
let before = {};
function writeData(n, v) {
  const sh = tab(n),
    s = JSON.stringify(v),
    rows = [];
  for (let i = 0; i < s.length; i += 20000)
    rows.push(["'" + s.slice(i, i + 20000)]);
  const old = sh.getLastRow();
  if (rows.length + 1 > sh.getMaxRows())
    sh.insertRowsAfter(sh.getMaxRows(), rows.length + 1 - sh.getMaxRows());
  sh.getRange(1, 1, rows.length + 1, 1).setValues([
    ["JSON chunks (do not edit manually)"],
    ...rows,
  ]);
  if (old > rows.length + 1)
    sh.getRange(rows.length + 2, 1, old - rows.length - 1, 1).clearContent();
}
function snapshot() {
  return {
    Players: db.users,
    Products: db.items,
    Questions: db.extra,
    Meta: {
      notes: db.notes || {},
      bookVersion: db.bookVersion || 0,
      bossOverrides: db.bossOverrides || {},
      rules: rules(),
      audit: db.audit || [],
      v13: db.v13,
      furniturePriceV11: db.furniturePriceV11,
    },
    Sessions: [...sessions].map(([t, n]) => [
      t,
      n,
      sessionExpiry.get(t) || Date.now() + 86400000,
    ]),
    Layouts: layoutData,
  };
}
let sessionExpiry, loadedRows;
function loadAll(action) {
  loadedRows = {};
  let raw = {};
  if (PropertiesService.getScriptProperties().getProperty("V33_ROWS") === "1") {
    // 只縮小已核對過的操作，登入、管理及遷移維持完整讀取。
    const play = ["learn", "answer", "nextQuestion", "start", "bossStart",
      "flee", "kanaAnswer", "kanaStart", "feed", "feedBatch", "buy", "buyFoodBatch", "petWear", "petActive",
      "adopt", "namePet", "nameHouse", "transformFurniture"].includes(action);
    const skip = new Set(play ? ["PlayerAuth", "Layouts"] :
      ["state", "place"].includes(action) ? ["PlayerAuth"] : []);
    raw = restoreRows(
      Object.fromEntries(Object.keys(schemas).map((n) =>
        [n, skip.has(n) ? [] : readRows(n, loadedRows)])),
    );
  } else
    for (const [n, f] of Object.entries({
      Players: {},
      Products: null,
      Questions: [],
      Meta: {},
      Sessions: [],
      Layouts: { version: 0, live: {}, draft: {}, history: [] },
    }))
      raw[n] = readData(n, f);
  before = Object.fromEntries(
    Object.entries(raw).map(([n, v]) => [n, JSON.stringify(v)]),
  );
  db = {
    users: raw.Players,
    items: raw.Products,
    extra: raw.Questions,
    ...raw.Meta,
  };
  if (!db.items) db = INITIAL();
  const valid = raw.Sessions.filter((x) => x[2] > Date.now());
  sessions = new Map(valid.map((x) => [x[0], x[1]]));
  sessionExpiry = new Map(valid.map((x) => [x[0], x[2]]));
  layoutData = raw.Layouts;
  issued = null;
}
function persist() {
  if (PropertiesService.getScriptProperties().getProperty("V33_ROWS") === "1") {
    let old = rowsFrom(
        Object.fromEntries(
          Object.entries(before).map(([k, v]) => [k, JSON.parse(v)]),
        ),
      ),
      next = rowsFrom(snapshot());
    const original = loadedRows;
    loadedRows = null;
    let changed = false;
    for (const n of Object.keys(schemas)) {
      if (original && !Object.hasOwn(original, n)) continue;
      if (JSON.stringify(old[n]) !== JSON.stringify(next[n])) {
        if (writeRows(n, next[n], original?.[n])) changed = true;
      }
    }
    if (changed) SpreadsheetApp.flush();
    return;
  }
  let changed = false;
  for (const [n, v] of Object.entries(snapshot()))
    if (before[n] !== JSON.stringify(v)) {
      writeData(n, v);
      changed = true;
    }
  if (changed) SpreadsheetApp.flush();
}
function setup() {
  const props = PropertiesService.getScriptProperties();
  if (
    !props.getProperty("SHEET_ID") ||
    !props.getProperty("ADMIN_NAME") ||
    !props.getProperty("ADMIN_PASSWORD")
  )
    throw Error("請設定 SHEET_ID、ADMIN_NAME、ADMIN_PASSWORD");
  if (!props.getProperty("PASSWORD_PEPPER"))
    props.setProperty(
      "PASSWORD_PEPPER",
      Utilities.getUuid() + Utilities.getUuid(),
    );
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    loadAll();
    initializeCatalog();
    const n = props.getProperty("ADMIN_NAME"),
      p = props.getProperty("ADMIN_PASSWORD");
    assert(
      /^[\p{L}\p{N}_-]{2,24}$/u.test(n) &&
        !["__proto__", "constructor", "prototype"].includes(n) &&
        p.length >= 16,
      "管理員密碼至少16字",
    );
    assert(!Object.hasOwn(db.users, n), "帳號已存在，請勿重複初始化");
    const salt = crypto.randomBytes(16).toString();
    db.users[n] = {
      name: n,
      salt,
      password: hash(p, salt),
      admin: true,
      coins: 5000,
      gems: 0,
      learned: 46,
      bag: [],
      room: {},
      pets: [],
      look: { hero: "1", clothes: "基本服" },
      kills: 0,
      feed: 0,
      claimed: false,
    };
    persist();
    props.deleteProperty("ADMIN_PASSWORD");
  } finally {
    lock.releaseLock();
  }
}
function doGet() {
  return ContentService.createTextOutput("Kotonoha API");
}
function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const raw = e.postData.contents;
    assert(raw.length < 3000000, "資料過大");
    const { action: a, data: b = {}, token } = JSON.parse(raw);
    if (a !== "login" && a !== "register") assert(token, "請先登入");
    lock.waitLock(30000);
    // 讀取公開場景設定只需驗證工作階段，不載入玩家交易資料。
    if (
      a === "layoutLive" &&
      PropertiesService.getScriptProperties().getProperty("V33_ROWS") === "1"
    ) {
      assert(
        readRows("Sessions").some((r) => r[0] === token && r[2] > Date.now()),
        "請先登入",
      );
      const layout = Object.fromEntries(readRows("Layouts"));
      return json({ version: layout.version, live: obj(layout.live, {}) });
    }
    loadAll(a);
    initializeCatalog();
    const v = dispatch(a, b, token);
    persist();
    return json({ ...v, ...(issued ? { token: issued } : {}) });
  } catch (err) {
    return json({ error: String(err.message || err) });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
function json(v) {
  return ContentService.createTextOutput(JSON.stringify(v)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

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

// 既有 N5 課號 46–62。新課追加在後面，補充假名在題庫與筆記沿用舊編號。
const n5Walk = [
  {
    title: "車站前的約定",
    words: [["九時に会います","九點見面","九點出發","九點回家","七點見面"],["駅の前","車站前面","車站後面","車站裡面","車站旁邊"],["待ちます","等候","碰面","離開","回去"]],
    scene: [
      ["おはよう！今日[きょう]は誰[だれ]かと会[あ]いますか。｜早安！今天有跟誰約好嗎？","誰と？","誰讀だれ。と標出一起見面的對象。"],
      ["九時[くじ]に会[あ]います。場所[ばしょ]は駅[えき]の前[まえ]です。｜九點見，地點在車站前。","九時に！","具體時間後面加に。九時讀くじ。"],
      ["まだ八時半[はちじはん]ですね。ここで待[ま]ちますか。｜現在才八點半，要在這裡等嗎？","ここで？","で標出等候這個動作發生的地點。"],
      ["はい。ここで本[ほん]を読[よ]みます。｜好，我在這裡看書。","本を読みます","還記得那本旅遊書嗎？用を標出閱讀的對象。"],
    ],
  },
  {
    title: "公車往哪裡開",
    words: [["公園まで","到公園為止","從公園開始","公園裡面","公園旁邊"],["バスに乗ります","搭上公車","下公車","搭上電車","等公車"],["降ります","下車","上車","轉車","開車"]],
    scene: [
      ["おはよう！公園[こうえん]まで歩[ある]きますか。｜早安！要走到公園嗎？","公園まで？","まで指出移動的終點。"],
      ["少[すこ]し遠[とお]いですね。バスに乗[の]りましょう。｜有點遠呢，我們搭公車吧。","バスに乗ります","バスで行きます說明交通方式，バスに乗ります強調上車。"],
      ["どこで降[お]りますか。｜在哪裡下車？","どこで？","下車的地點用で。降ります在交通情境讀おります。"],
      ["公園前[こうえんまえ]で降[お]ります。｜在公園前站下車。","公園前です","跟駅の前一樣，前讀まえ。站名常省去の。"],
    ],
  },
  {
    title: "公園問路",
    words: [["右","右邊","左邊","前面","後面"],["まっすぐ","直直地","慢慢地","一起","馬上"],["左","左邊","右邊","上面","下面"]],
    scene: [
      ["こんにちは。公園[こうえん]の入[い]り口[ぐち]を探[さが]していますか。｜你好，在找公園入口嗎？","入り口？","入口讀いりぐち。探しています表示正在找。"],
      ["はい。この道[みち]をまっすぐ行[い]きますか。｜對，沿這條路直走嗎？","まっすぐ？","道を表示經過的路線。まっすぐ行きます就是直走。"],
      ["ええ。次[つぎ]の角[かど]を右[みぎ]に曲[ま]がってください。｜對，下一個轉角請右轉。","右に！","右に表示往右，左に則是往左。"],
      ["あ、左[ひだり]に大[おお]きい木[き]がありますね。ありがとう！｜啊，左邊有棵大樹呢。謝謝！","大きい木！","回想大きい木。描述眼前有一棵樹用あります。"],
    ],
  },
  {
    title: "樹下避雨",
    words: [["雨が降っています","正在下雨","正在下雪","雨停了","天氣很熱"],["傘","雨傘","帽子","外套","鞋子"],["貸します","借給別人","向人借入","歸還","購買"]],
    scene: [
      ["こんにちは。雨[あめ]が降[ふ]っていますね。傘[かさ]はありますか。｜你好，下雨了呢。你有傘嗎？","傘は？","降る表示雨雪降下，降っています描述此刻正在下。"],
      ["いいえ。あの木[き]の下[した]で少[すこ]し待[ま]ちます。｜沒有。我在那棵樹下等一下。","木の下で","沿用車站的ここで待ちます，這次把地點換成樹下。"],
      ["傘[かさ]が二本[にほん]ありますよ。一本[いっぽん]貸[か]します。｜我有兩把傘，借你一把。","貸しますよ","傘用本計數。貸します是把東西借出去。"],
      ["ありがとうございます。今度[こんど]、返[かえ]しますね。｜謝謝，下次見面就還你。","返しますね","今度在這裡指下一次見面。"],
    ],
  },
  {
    title: "雨後的早晨",
    words: [["これから","接下來","剛才","上星期","每天"],["昨日","昨天","今天","明天","後天"],["晴れ","晴天","下雨","陰天","下雪"]],
    scene: [
      ["おはよう！今日[きょう]は晴[は]れですね。｜早安！今天放晴了呢。","今日は晴れ","晴れ是名詞，後面接です。ね用來分享感受。"],
      ["はい。昨日[きのう]は雨[あめ]でしたね。｜是啊，昨天下雨呢。","昨日は雨","名詞句的過去形式是でした。"],
      ["これからどこへ行[い]きますか。｜接下來要去哪裡？","どこへ？","へ標示方向，作為助詞讀え。"],
      ["駅[えき]の前[まえ]の店[みせ]へ行[い]きます。｜我要去車站前的店。","駅の前の店","兩個の把車站、前面、店串成一個地點。"],
    ],
  },
  {
    title: "挑選明信片",
    words: [["いくらですか","多少錢","幾點鐘","在哪裡","有幾個"],["一枚","一張","一把","一杯","一雙"],["百円","一百日圓","一千日圓","十日圓","五百日圓"]],
    scene: [
      ["こんにちは。村[むら]の写真[しゃしん]のはがきはいかがですか。｜你好，看看印著村子照片的明信片好嗎？","はがきは？","はがき是明信片。いかがですか也能用來推薦商品。"],
      ["きれいですね。一枚[いちまい]いくらですか。｜好漂亮。一張多少錢？","いくら？","紙張等薄平的東西用枚計數。いくら問價格。"],
      ["一枚[いちまい]百円[ひゃくえん]です。｜一張一百日圓。","百円です","百讀ひゃく，日圓的円讀えん。"],
      ["じゃ、二枚[にまい]ください。｜那請給我兩張。","二枚ください","記得りんごを二つください嗎？換成紙張就說二枚。"],
    ],
  },
  {
    title: "郵局問路",
    words: [["郵便局","郵局","醫院","銀行","圖書館"],["隣","隔壁","對面","裡面","上面"],["近く","附近","遠方","左邊","後面"]],
    scene: [
      ["こんにちは。地図[ちず]を見[み]ていますね。｜你好，你在看地圖啊。","地図？","見ています描述眼前正在做的事。"],
      ["はい。近[ちか]くに郵便局[ゆうびんきょく]がありますか。｜對，附近有郵局嗎？","郵便局は？","に指出存在的位置，詢問建築物用ありますか。"],
      ["銀行[ぎんこう]の隣[となり]にありますよ。｜就在銀行隔壁。","銀行の隣","把「駅の前」的前換成隣，就表示隔壁。"],
      ["ありがとう。はがきを出[だ]しに行[い]きます。｜謝謝，我去寄明信片。","出しに行きます","出します去掉ます，接に行きます表示去做某事。"],
    ],
  },
  {
    title: "圖書館的時間",
    words: [["図書館","圖書館","電影院","餐廳","書店"],["何時から","從幾點開始","到幾點為止","星期幾","幾個小時"],["午後","下午","上午","昨晚","清晨"]],
    scene: [
      ["こんにちは。図書館[としょかん]で勉強[べんきょう]しませんか。｜你好，要不要一起去圖書館念書？","勉強しませんか","ませんか也可以委婉地邀請對方。"],
      ["いいですね。図書館[としょかん]は何時[なんじ]からですか。｜好啊，圖書館幾點開？","何時から？","から是起點。何時から詢問開始時間。"],
      ["朝[あさ]の九時[くじ]から午後[ごご]五時[ごじ]までです。｜早上九點到下午五點。","九時から五時まで","から和まで也可以表示一段時間。"],
      ["じゃ、午後[ごご]二時[にじ]に行[い]きましょう。｜那我們下午兩點去吧。","二時に！","約定碰面的時刻時，用時間加に。"],
    ],
  },
  {
    title: "借一本書",
    words: [["借ります","借入","借給別人","還回去","送給別人"],["旅行","旅行","工作","考試","運動"],["一緒に","一起","獨自","偶爾","馬上"]],
    scene: [
      ["こんにちは。何[なに]を読[よ]んでいますか。｜你好，你正在讀什麼？","何を？","読んでいます強調正在讀。"],
      ["旅行[りょこう]の本[ほん]です。海[うみ]の写真[しゃしん]がきれいですよ。｜是旅遊書，海邊的照片很漂亮喔。","旅行の本","旅行の本用の連接主題和書。"],
      ["私[わたし]も見[み]たいです。一緒[いっしょ]に見[み]ませんか。｜我也想看，要不要一起看？","一緒に？","想做某事時，把ます換成たいです。"],
      ["はい。今日[きょう]はこの本[ほん]を借[か]ります。｜好，我今天要借這本書。","借ります","借ります是借進來，貸します是借出去。"],
    ],
  },
  {
    title: "車站買票",
    words: [["切符","車票","地圖","明信片","信封"],["往復","來回","單程","直達","轉車"],["二人","兩個人","兩張","兩天","兩次"]],
    scene: [
      ["こんにちは。海[うみ]まで電車[でんしゃ]で行[い]きませんか。｜你好，想搭電車去海邊嗎？","電車で？","搭公車說バスで，搭電車則說電車で。"],
      ["いいですね。二人[ふたり]で行[い]きましょう。｜好啊，我們兩個一起去吧。","二人で！","一人讀ひとり，二人讀ふたり。"],
      ["切符[きっぷ]は片道[かたみち]ですか、往復[おうふく]ですか。｜車票要單程還是來回？","どちら？","往復是去程加回程，片道只有一程。"],
      ["往復[おうふく]にしましょう。｜買來回票吧。","往復に！","跟水にします一樣，名詞加にします表示選定。"],
    ],
  },
  {
    title: "海邊的相機",
    words: [["写真を撮ります","拍照","看照片","畫圖","買相機"],["海","大海","高山","河川","湖泊"],["青い","藍色的","紅色的","白色的","黑色的"]],
    scene: [
      ["こんにちは。海[うみ]が青[あお]いですね！｜你好，海水好藍啊！","青いですね","青い可以直接接名詞，例如青い海。"],
      ["きれいですね。ここで写真[しゃしん]を撮[と]ります。｜真漂亮，我在這裡拍張照。","写真を撮ります","拍照片用撮ります，地點用で。"],
      ["私[わたし]も入[はい]っていいですか。｜我也可以入鏡嗎？","私も？","も表示也，動詞て形加もいいですか用來請求許可。"],
      ["もちろん！じゃ、撮[と]りますよ。｜當然！那我要拍囉。","撮りますよ","よ可以提醒對方注意接下來的動作。"],
    ],
  },
  {
    title: "相片送給誰",
    words: [["見せます","給人看","自己看","尋找","拍攝"],["家族","家人","朋友","老師","同事"],["送ります","寄送","收到","等候","閱讀"]],
    scene: [
      ["こんにちは。カメラの写真[しゃしん]、見[み]てもいいですか。｜你好，可以看看相機裡的照片嗎？","見てもいい？","想先徵求同意可以說見てもいいですか。"],
      ["どうぞ。家族[かぞく]にもこの写真[しゃしん]を見[み]せます。｜請看。我也會把這張照片給家人看。","家族にも","見せます前面用に標出要給誰看，も表示也。"],
      ["いいですね。私[わたし]にも送[おく]ってください。｜真棒，也請傳給我。","私にも！","送ります的て形是送って。加ください可提出請求。"],
      ["はい、今夜[こんや]送[おく]りますね。｜好，我今晚傳給你。","今夜送ります","今夜和明日一樣，通常直接接動詞。"],
    ],
  },
];
for (const unit of n5Walk) {
  const pairs = [];
  for (const [jp,zh,...other] of unit.words) {
    pairs.push([jp,zh]);
    distractors[zh] = other;
    const example = unit.scene.find(row => row[0].replace(/\[[^\]]+\]/g,"").includes(jp));
    explanations[jp] = jp + " 表示「" + zh + "」。" + (example ? example[2] : "");
  }
  lessons.push({title:unit.title,level:"N5",pairs,scene:unit.scene});
}
const villageCast = [7,10,11,9,8,7,10,8,9,10,8,11,7,11,8,9,8,11,7,10,8,11,9,10,8,7,10,7,9];
for (let i=0; i<villageCast.length; i++) lessons[i+46].villager = villageCast[i];

function storedLesson(i) {
  if (i < 63) return i;
  return i >= lessons.length ? 63 + i - lessons.length : i + supplement.length;
}
function lessonIndex(key) {
  if (key < 63) return key;
  return key < 63 + supplement.length ? lessons.length + key - 63 : key - supplement.length;
}


const props = [
  "x",
  "y",
  "sx",
  "sy",
  "rotation",
  "opacity",
  "z",
  "visible",
  "locked",
  "name",
  "fontSize",
];
function validate(v, old) {
  if (
    !v ||
    typeof v !== "object" ||
    Array.isArray(v) ||
    Object.keys(v).length > 3000
  )
    throw Error("設定格式錯誤");
  for (const [k, o] of Object.entries(v)) {
    if (
      !/^[\w.:-]{1,200}$/.test(k) ||
      !o ||
      typeof o !== "object" ||
      Array.isArray(o)
    )
      throw Error("物件錯誤");
    for (const [p, n] of Object.entries(o)) {
      if (!props.includes(p)) throw Error("未知屬性");
      if (
        ["visible", "locked"].includes(p)
          ? typeof n !== "boolean"
          : p === "name"
            ? typeof n !== "string" || n.length > 80
            : typeof n !== "number" ||
              !Number.isFinite(n) ||
              Math.abs(n) > 10000
      )
        throw Error("數值錯誤");
      if (
        ((p === "sx" || p === "sy") && (n < 0.05 || n > 10)) ||
        (p === "opacity" && (n < 0 || n > 1))
      )
        throw Error("超出範圍");
    }
    if (Object.hasOwn(zoneDefaults, k)) {
      const { x, y, sx, sy } = zone(v, k);
      assert(
        x >= 0 && y >= 0 && x + sx <= 100.00001 && y + sy <= 100.00001,
        "活動範圍超出場景",
      );
      if (k !== "home:movement-bounds")
        assert(
          x >= 3 &&
            x + sx <= 84.00001 &&
            y >= (k === "home:rug-bounds" ? 60 : 72) &&
            y + sy <= 97.00001,
          "限於地板內",
        );
    }
    if (old[k]?.locked) {
      for (const p of props.filter((p) => p !== "locked"))
        if (old[k][p] !== o[p]) throw Error("物件已鎖定");
    }
  }
  for (const k of Object.keys(old))
    if (old[k].locked && !v[k]) throw Error("不可刪除鎖定物件");
}
const layoutHandle = (a, b, u) => {
  let d = layoutData;
  if (a === "layoutLive") return { live: d.live, version: d.version };
  if (!u.admin) throw Error("無管理權限");
  if (a === "layoutRead") return d;
  if (a === "layoutDraft") {
    validate(b.config, d.draft);
    d.draft = b.config;
  } else if (a === "layoutPublish") {
    validate(d.draft, d.live);
    d.history.push({
      version: d.version,
      live: d.live,
      at: new Date().toISOString(),
      by: u.name,
      note: String(b.note || ""),
    });
    d.live = JSON.parse(JSON.stringify(d.draft));
    d.version++;
  } else if (a === "layoutRestore") {
    let h = d.history.find((h) => h.version === b.version);
    if (!h) throw Error("版本不存在");
    validate(h.live, d.draft);
    d.draft = JSON.parse(JSON.stringify(h.live));
  } else throw Error("未知操作");
  layoutData = d;
  return d;
};

function dispatch(a, b, token) {
  let u = sessions.has(token) ? db.users[sessions.get(token)] : null;
  if (a === "register" || a === "login") {
    let n = String(b.name || "").trim(),
      p = String(b.password || "");
    assert(
      /^[\p{L}\p{N}_-]{2,24}$/u.test(n) && p.length >= 8 && p.length <= 128,
      "帳號2–24字，密碼8–128字",
    );
    if (a === "register") {
      assert(!Object.hasOwn(db.users, n), "帳號已存在");
      assert(
        !["__proto__", "constructor", "prototype"].includes(n),
        "無效帳號",
      );
      let salt = crypto.randomBytes(16).toString("hex");
      db.users[n] = {
        name: n,
        salt,
        password: hash(p, salt),
        admin: false,
        coins: 0,
        gems: 0,
        learned: 0,
        bag: [],
        room: {},
        pets: [],
        look: { hero: "1", clothes: "基本服" },
        kills: 0,
        feed: 0,
        claimed: false,
      };
    }
    u = db.users[n];
    assert(
      Object.hasOwn(db.users, n) && u && u.password === hash(p, u.salt),
      "帳號或密碼錯誤",
    );
    assert(!u.disabled, "帳號已停用");
    let t = crypto.randomBytes(32).toString("hex");
    sessions.set(t, n);
    sessionExpiry.set(t, Date.now() + 86400000);
    issued = t;
  } else {
    assert(
      u && !u.disabled && sessionExpiry.get(token) > Date.now(),
      "請先登入",
    );
    if (a === "logout") {
      sessions.delete(token);
      return {};
    }
  }
  if (a.startsWith("layout")) {
    if (["layoutDraft", "layoutPublish", "layoutRestore"].includes(a))
      manage(a, b, u);
    return layoutHandle(a, b, u);
  }
  if (u.date !== day()) {
    u.date = day();
    u.coins += rules().daily;
    u.kills = 0;
    u.feed = 0;
    u.claimed = false;
  }
  let result = {};
  if (a === "nameHouse" || a === "namePet") {
    let n = String(b.name || "").trim();
    assert(n.length > 0 && n.length <= 20, "名稱須為1–20字");
    if (a === "nameHouse") u.houseName = n;
    else {
      assert(Number.isInteger(b.index) && u.pets[b.index], "找不到寵物");
      u.pets[b.index].nickname = n;
    }
  }
  // 外觀存在單一背包物件，沿用 Inventory.extra，不改擺放座標。
  if (a === "transformFurniture") {
    const owned = u.bag.find((x) => x.uid === b.uid);
    assert(
      owned &&
        u.room[owned.uid] &&
        !owned.fixed &&
        db.items.find((i) => i[0] === owned.id)?.[3] === "家具",
      "請先放置並解除固定",
    );
    assert(
      Number.isInteger(b.angle) &&
        Math.abs(b.angle) <= 180 &&
        Number.isInteger(b.scale) &&
        b.scale >= 50 &&
        b.scale <= 200,
      "角度或尺寸超出範圍",
    );
    owned.angle = b.angle;
    owned.scale = b.scale;
  }
  if (a === "lockFurniture") {
    const owned = u.bag.find((x) => x.uid === b.uid);
    assert(owned && u.room[b.uid], "未擺放家具");
    owned.fixed = !owned.fixed;
  }
  if (a === "unplace" || a === "place" || a === "sell")
    assert(!u.bag.find((x) => x.uid === b.uid)?.fixed, "請先解除固定");
  if (a === "unplace") {
    assert(
      u.bag.some((x) => x.uid === b.uid),
      "找不到家具",
    );
    delete u.room[b.uid];
  }
  if (a === "learn") {
    const indices = b.indices ?? [b.index];
    assert(Array.isArray(indices) && indices.length > 0 &&
      indices.length <= (u.kanaPassed ? 1 : 5), "課程數量錯誤");
    const progress = { ...u };
    assert(indices.length <= planLessons(u).length, "請依同一行的課程順序學習");
    for (const index of indices) {
      assert(Number.isInteger(index) && index === nextLesson(progress), "課程順序錯誤");
      advanceLesson(progress, index);
    }
    u.learned = progress.learned;
    if (progress.kanaExtra != null) u.kanaExtra = progress.kanaExtra;
    if (!u.battle) {
      const ready = u.nextPractice;
      u.practicePack = ready && JSON.stringify(ready.indices) === JSON.stringify(indices)
        ? ready.pack : preparePractice(u);
    }
  }
  repairKanaGaps(u.kanaTest);
  if (a === "kanaStart") {
    assert(!u.battle, "請先結束戰鬥");
    u.kanaTest = { index: 0, score: 0, questions: graduationQuestions() };
  }
  if (a === "kanaAnswer") {
    const t = u.kanaTest;
    const prior = b.prior || [];
    assert(t && Array.isArray(prior) && prior.length < 50, "試卷已變更");
    const steps = prior.concat([b]);
    let score = t.score;
    for (let i = 0; i < steps.length; i++) {
      const q = t.questions[t.index + i], step = steps[i];
      assert(q && step && q.id === step.id && q.options.includes(step.answer), "題目無效");
      if (q.answer === step.answer) score++;
    }
    t.score = score;
    t.index += steps.length;
    if (t.index === t.questions.length) {
      if (t.score >= Math.ceil(t.questions.length * 0.9)) {
        u.kanaPassed = true;
        if (u.learned < 46) {
          u.kanaBeforePass = u.learned;
          u.learned = 46;
        }
      }
      result.feedback =
        "五十音挑戰：" +
        t.score +
        "/" +
        t.questions.length +
        "，" +
        (t.score >= Math.ceil(t.questions.length * 0.9)
          ? "通過！已離開新手村"
          : "未通過，請再挑戰");
      delete u.kanaTest;
    }
  }
  if (a === "bossStart") {
    assert(u.admin || u.kanaPassed, "請先通過五十音挑戰");
    assert(!u.battle, "請先結束目前戰鬥");
    assert(bossLevels.includes(b.level), "無效難度");
    u.battle = {
      kind: b.level + "首領",
      level: b.level,
      hp: rules().boss,
      max: rules().boss,
      streak: 0,
      q: bossQuestion(b.level),
    };
  }
  if (a === "start") {
    assert(u.admin || u.learned > 0, "先學習第一課");
    if (!u.battle) {
      let kind = b.kind || "小怪";
      assert(["小怪", "中型首領", "N5首領"].includes(kind), "尚未開放");
      assert(u.admin || kind === "小怪" || u.learned >= 46, "先完成五十音");
      assert(
        u.admin || kind !== "N5首領" || u.learned === lessons.length,
        "先完成目前課程",
      );
      let max =
        kind === "小怪"
          ? rules().normal
          : kind === "中型首領"
            ? rules().elite
            : rules().boss;
      const pack = kind === "小怪" ? u.practicePack || preparePractice(u) : null;
      u.battle = pack
        ? { ...pack, hp: max, max }
        : { kind, hp: max, max, streak: 0, q: question(battleStudent(u)) };
      if (kind === "小怪") u.lastPractice = u.battle.q.text;
      delete u.practicePack;
    }
  }
  if (a === "flee") {
    u.battle = null;
    result.feedback = "已逃離戰鬥，沒有獎勵。";
  }
  if (a === "nextQuestion") {
    let v = u.battle;
    assert(v && v.review && b.id === v.q.id, "沒有待確認的解析");
    v.review = null;
    v.q = takeQuestion(u);
  }
  if (a === "answer") {
    // 前端只傳作答與已讀解析，題序、正誤、連擊及獎勵全部重新核對。
    if (b.resumeId) resumeReview(u, b.resumeId);
    const prior = b.prior ?? [];
    assert(Array.isArray(prior) && prior.length <= (u.battle && u.battle.level ? 39 : 8), "答題筆數錯誤");
    for (const step of prior) {
      resolveAnswer(u, step, result);
      assert(u.battle && result.wrong === (step.reviewed === true), "戰鬥進度已變更");
      if (result.wrong) resumeReview(u, step.id);
    }
    resolveAnswer(u, b, result);
    if (b.reviewed === true) resumeReview(u, b.id);
  }
  let item = db.items.find((i) => i[0] === b.id);
  if (a === "buy" || a === "buyFoodBatch") {
    const quantity = a === "buy" ? 1 : b.quantity;
    assert(a === "buy" || (b.id === "food" && b.requestId &&
      Number.isInteger(quantity) && quantity >= 1 && quantity <= 50), "無效飼料訂單");
    assert(item && !item[7] && u.coins >= item[2] * quantity, "金幣不足或商品不存在");
    if (b.requestId) {
      assert(
        typeof b.requestId === "string" && b.requestId.length <= 64,
        "無效交易序號",
      );
      assert(!u.purchases?.includes(b.requestId), "訂單已處理，請查看背包");
      u.purchases = [b.requestId, ...(u.purchases || [])].slice(0, 50);
    }
    u.coins -= item[2] * quantity;
    for (let i = 0; i < quantity; i++) u.bag.push({ uid: crypto.randomUUID(), id: item[0], price: item[2] });
  }
  if (a === "useItem") {
    let j = u.bag.findIndex((x) => x.uid === b.uid),
      x = u.bag[j],
      i = x && db.items.find((v) => v[0] === x.id);
    assert(i && (i[0] === "food" || i[3] === "道具"), "不是可使用消耗品");
    if (i[0] === "food") {
      let pet = u.pets[b.index];
      assert(pet, "請選擇寵物");
      pet.feeds++;
      u.feed++;
      result.feedback =
        pet.feeds === rules().growth ? "寵物長大了！" : "餵食成功";
    } else {
      let v = u.battle;
      assert(v && v.q && !v.review, "只能在答題時使用道具");
      assert(!v.q.assisted, "本題已使用輔助道具");
      let wrong = v.q.options.filter((o) => o !== v.q.answer);
      assert(wrong.length >= 2, "本題無法再排除選項");
      v.q.options = v.q.options.filter((o) => !wrong.slice(0, 2).includes(o));
      v.q.assisted = true;
      result.feedback = "已排除兩個錯誤選項";
    }
    u.bag.splice(j, 1);
  }
  if (a === "sell") {
    let i = u.bag.findIndex((x) => x.uid === b.uid);
    assert(i >= 0, "沒有物品");
    let x = u.bag.splice(i, 1)[0];
    u.coins += Math.floor((x.price * rules().sale) / 100);
    delete u.room[x.uid];
  }
  if (a === "place") {
    let x = u.bag.find((x) => x.uid === b.uid);
    assert(
      x && db.items.find((i) => i[0] === x.id)?.[3] === "家具",
      "不是家具",
    );
    assert(Number.isFinite(b.x) && Number.isFinite(b.y), "座標錯誤");
    const rug = /地毯/.test(db.items.find((i) => i[0] === x.id)[1]);
    const point = rug
      ? rugAnchor(b.x, b.y, zone(layoutData.live, "home:rug-bounds"))
      : floorPoint(b.x, b.y);
    u.room[x.uid] = [point.x, point.y];
  }
  if (a === "adopt") {
    assert((u.admin || u.kanaPassed) && u.pets.length < 3, "需完成五十音且最多三隻");
    assert(
      ["貓", "狗", "豬", "鴨子", "雞", "兔子","小熊"].includes(b.pet) &&
        b.answer ===
          {
            貓: "ねこ",
            狗: "いぬ",
            豬: "ぶた",
            兔子: "うさぎ",
            雞: "にわとり",
            鴨子: "あひる",
            小熊: "くま",
          }[b.pet],
      "領養題答案錯誤",
    );
    u.pets.push({ name: b.pet, feeds: 0, hat: false });
  }
  if (a === "petActive") {
    assert(u.pets[b.index], "找不到寵物");
    u.pets[b.index].active = !u.pets[b.index].active;
  }
  if (a === "petWear" && b.id === "") {
    assert(u.pets[b.index], "找不到寵物");
    delete u.pets[b.index].wear;
  }
  if (a === "petWear" && b.id !== "") {
    let p = u.pets[b.index],
      i = db.items.find((x) => x[0] === b.id);
    assert(
      p &&
        p.feeds >= rules().growth &&
        i &&
        i[6] === p.name &&
        u.bag.some((x) => x.id === b.id),
      "需要成年寵物及對應服裝",
    );
    p.wear = b.id;
  }
  if (a === "feedBatch") {
    const feeds = b.feeds;
    assert(Array.isArray(feeds) && feeds.length > 0 && feeds.length <= 12, "餵食數量錯誤");
    const used = new Set();
    for (const step of feeds) {
      assert(step && Number.isInteger(step.index) && u.pets[step.index] &&
        typeof step.uid === "string" && !used.has(step.uid) &&
        u.bag.some(x => x.uid === step.uid && x.id === "food"), "請確認寵物及剩餘飼料");
      used.add(step.uid);
    }
    u.bag = u.bag.filter(x => !used.has(x.uid));
    for (const step of feeds) u.pets[step.index].feeds++;
    u.feed += feeds.length;
  }
  if (a === "feed" || a === "dress") {
    let pet = u.pets[b.index],
      id = a === "feed" ? "food" : "hat",
      i = u.bag.findIndex((x) => x.id === id);
    assert(pet && i >= 0, "缺少用品");
    u.bag.splice(i, 1);
    if (a === "feed") {
      pet.feeds++;
      u.feed++;
    } else pet.hat = true;
  }
  if (a === "look") {
    assert(["0", "1"].includes(String(b.hero)), "無效角色");
    assert(
      b.clothes === "基本服" ||
        (b.clothes === "紫色外套" && u.bag.some((x) => x.id === "coat")),
      "尚未購買服裝",
    );
    u.look = { hero: String(b.hero), clothes: b.clothes };
  }
  if (a === "claim") {
    assert(u.kills >= 5 && u.feed >= 1 && !u.claimed, "尚未完成或已領取");
    u.claimed = true;
    u.coins += 100;
  }
  if (a.startsWith("admin")) {
    manage(a, b, u);
    if (a === "adminAsset") throw Error("圖片上傳功能已停用");
    if (a === "adminUpdateProduct") {
      let i = db.items.find((x) => x[0] === b.id);
      assert(
        i &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          typeof b.description === "string" &&
          b.description.length <= 500,
        "商品價格或說明不正確",
      );

      i[2] = b.price;
      i[5] = b.description;

      result.feedback = "商品已儲存";
    }
    if (a === "adminCreateUser") {
      let n = String(b.name || "").trim(),
        p = String(b.password || "");
      assert(
        /^[\p{L}\p{N}_-]{2,24}$/u.test(n) &&
          !Object.hasOwn(db.users, n) &&
          !["__proto__", "constructor", "prototype"].includes(n) &&
          p.length >= 8 &&
          p.length <= 128,
        "帳號或密碼不符合規格",
      );
      let salt = crypto.randomBytes(16).toString("hex");
      db.users[n] = {
        name: n,
        salt,
        password: hash(p, salt),
        admin: false,
        coins: 0,
        gems: 0,
        learned: 0,
        bag: [],
        room: {},
        pets: [],
        look: { hero: "1", clothes: "基本服" },
        kills: 0,
        feed: 0,
        claimed: false,
      };
    }
    if (a === "adminItem") {
      assert(
        /^[a-z0-9_-]+$/.test(b.id) &&
          b.name &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          ["家具", "寵物用品", "服裝", "道具"].includes(b.category),
        "商品資料錯誤",
      );
      assert(
        typeof (b.description ?? "") === "string" &&
          (b.description ?? "").length <= 500,
        "商品說明過長",
      );
      let old = db.items.findIndex((i) => i[0] === b.id),
        entry = [
          b.id,
          b.name,
          b.price,
          b.category,
          b.icon || db.items[old]?.[4] || "◇",
          b.description ?? db.items[old]?.[5] ?? "",
          ...(db.items[old] || []).slice(6),
        ];
      result.feedback = "商品價格及說明已儲存";
      if (old < 0) db.items.push(entry);
      else db.items[old] = entry;
    }
    if (a === "adminDeleteItem" || a === "adminRestoreItem") {
      let i = db.items.find((x) => x[0] === b.id);
      assert(i, "商品不存在");
      i[7] = a === "adminDeleteItem";
    }
    if (a === "adminCreateItem") {
      assert(
        /^[a-z0-9_-]{1,64}$/.test(b.id) &&
          !db.items.some((x) => x[0] === b.id) &&
          typeof b.name === "string" &&
          b.name.trim() &&
          b.name.length <= 80 &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          ["家具", "寵物用品", "服裝", "道具"].includes(b.category) &&
          typeof b.description === "string" &&
          b.description.length <= 500,
        "商品資料錯誤或 ID 重複",
      );
      let source = db.items.find((x) => x[0] === b.source);
      if (b.image !== undefined) {
        assert(typeof b.image === "string" && b.image.length <= 32000 &&
          b.image.length > 64 && (b.image.length - 23) % 4 === 0 &&
          /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQVlA4[A-Za-z0-9+/]+={0,2}$/.test(b.image),
          "商品圖片格式不符或容量過大，請重新選圖");
        source = [null, null, null, b.category, "", "", null, false, b.image, crypto.randomUUID()];
      }
      assert(
        source && source[3] === b.category && !source[6],
        "請選擇同類型非專用服裝的既有圖片",
      );
      db.items.push([
        b.id,
        b.name.trim(),
        b.price,
        b.category,
        "",
        b.description,
        null,
        false,
        source[8] || "item-" + source[0],
        ...(source[9] ? [source[9]] : []),
      ]);
    }
    if (a === "adminDeleteUser") {
      assert(
        b.name !== u.name &&
          Object.hasOwn(db.users, b.name) &&
          !db.users[b.name].admin,
        "不能刪除自己或不存在帳號",
      );
      delete db.users[b.name];
      for (let [t, n] of sessions) if (n === b.name) sessions.delete(t);
    }
    if (a === "adminQuestion" || a === "adminEditQuestion") {
      saveQuestion(a, b);
    }
    if (a === "adminDeleteQuestion")
      db.extra = db.extra.filter((q) => q.id !== b.id);
    if (a === "adminAdjust") {
      let target = db.users[b.name];
      assert(Object.hasOwn(db.users, b.name) && target, "找不到帳號");
      let delta = b.delta;
      assert(
        Number.isSafeInteger(delta) && Math.abs(delta) <= 1000000,
        "數量錯誤",
      );
      if (b.kind === "coins" || b.kind === "gems") {
        assert(target[b.kind] + delta >= 0, "餘額不足");
        target[b.kind] += delta;
      } else {
        let product = db.items.find((i) => i[0] === b.kind);
        assert(product && Math.abs(delta) <= 100, "道具或數量錯誤");
        if (delta > 0) {
          for (let i = 0; i < delta; i++)
            target.bag.push({
              uid: crypto.randomUUID(),
              id: product[0],
              price: 0,
            });
        } else {
          let owned = target.bag.filter((x) => x.id === product[0]);
          assert(owned.length >= -delta, "持有數量不足");
          for (const x of owned.slice(0, -delta)) {
            delete target.room[x.uid];
            target.bag = target.bag.filter((y) => y.uid !== x.uid);
          }
        }
      }
      result.feedback = "玩家資料已更新";
    }
  }
  // 與原有請求合併，登入、村民教學或離開戰鬥時備妥下一組，不額外輪詢。
  if (!u.battle && (u.learned || u.admin) && (
    a === "flee" || a === "answer" ||
    (a === "login" && !u.practicePack) || (a === "kanaAnswer" && !u.kanaTest)
  )) u.practicePack = preparePractice(u, a !== "answer" && a !== "flee");
  if ((a === "login" && (!u.nextPractice ||
      JSON.stringify(u.nextPractice.indices) !== JSON.stringify(planLessons(u)))) ||
      a === "register" || a === "learn" ||
      (a === "answer" && !u.battle && !u.nextPractice) ||
      (a === "kanaAnswer" && !u.kanaTest) ||
      (a === "state" && b.withLayout === true && u.nextPractice === undefined)) {
    u.nextPractice = nextPractice(u);
  }
  if (u.battle && !u.battle.deckVersion) prepareDeck(u);
  if (a === "state" && b.withLayout === true) result.liveLayout = layoutData.live;
  if (a === "buyFoodBatch") return {coins:u.coins, bag:u.bag, pets:u.pets, feed:u.feed, purchased:b.quantity};
  if (b.compact === true && (a === "feedBatch" || a === "buy"))
    return {coins:u.coins, bag:u.bag, pets:u.pets, feed:u.feed, growth:rules().growth};
  const view = state(u, b.materialVersion);
  if (b.playing === true) {
    delete view.users;
    delete view.extra;
  }
  // 已載入的圖片只傳版本識別碼。不可改動 db.items，以免空值寫回商品表。
  if (Array.isArray(b.knownImages) && b.knownImages.length) {
    const known = new Set(b.knownImages);
    view.items = view.items.map(i => {
      if (!i[9] || !known.has(i[9]) || !String(i[8]).startsWith("data:image/webp;base64,")) return i;
      const copy = i.slice();
      copy[8] = null;
      return copy;
    });
  }
  return { ...view, ...(b.playing === true ? {} : managementView(u)), ...result };
}

function resumeReview(u, id) {
  const battle = u.battle;
  assert(battle && battle.review && battle.q.id === id, "解析已變更");
  battle.review = null;
  battle.q = takeQuestion(u);
}

function resolveAnswer(u, b, result) {
  let v = u.battle;
  assert(v && v.q && !v.review && b.id === v.q.id, "題目已變更或等待確認");
  let ok = String(b.answer).trim().toLowerCase() === v.q.answer.toLowerCase();
  assert(v.q.options.includes(b.answer), "請選擇有效答案");
  result.checked = { id: v.q.id, answer: v.q.answer, explanation: v.q.explanation || "" };
  result.feedback = ok
    ? "答對！"
    : "正確答案：" +
      v.q.answer +
      (v.q.explanation ? "。解析：" + v.q.explanation : "");
  result.wrong = !ok;
  v.streak = ok ? v.streak + 1 : 0;
  if (ok)
    v.hp = Math.max(
      0,
      v.hp -
        rules().damage *
          (v.streak >= 5
            ? rules().five / 100
            : v.streak >= 3
              ? rules().triple / 100
              : 1),
    );
  if (!v.hp) {
    // 保留舊存檔的中型首領識別值，依伺服器戰鬥狀態發放獎勵。
    const settings = rules();
    const baseReward = v.level || v.kind === "N5首領"
      ? settings.bossReward
      : v.kind === "中型首領"
        ? settings.eliteReward
        : settings.reward;
    const reward = Math.round(
      baseReward *
        (1 + (u.pets.filter((p) => p.active).length * settings.bonus) / 100),
    );
    u.coins += reward;
    if (v.kind === "小怪") u.kills++;
    if (v.level) {
      if (u.bossWins == null) {
        u.bossWins = {};
      }
      if (u.stageWins) u.stageWins[v.level] = true;
      u.bossWins[v.level] = (u.bossWins[v.level] || 0) + 1;
    }
    u.battle = null;
    result.feedback += " 擊敗怪物！+" + reward + " SSB";
  } else if (ok) v.q = takeQuestion(u);
  else v.review = result.feedback;
}

// V33 row storage. Legacy tabs are never overwritten by migration.
const schemas = {
  Players: [
    "name",
    "admin",
    "coins",
    "gems",
    "learned",
    "houseName",
    "look",
    "date",
    "kills",
    "feed",
    "claimed",
    "kanaPassed",
    "bossWins",
    "battle",
    "kanaTest",
    "extra",
  ],
  PlayerAuth: ["name", "salt", "password"],
  Inventory: ["owner", "uid", "id", "price", "extra"],
  PlayerPets: [
    "owner",
    "index",
    "name",
    "nickname",
    "feeds",
    "active",
    "wear",
    "hat",
    "extra",
  ],
  PlayerFurniture: ["owner", "uid", "x", "y", "extra"],
  Products: [
    "id",
    "name",
    "price",
    "category",
    "icon",
    "description",
    "species",
    "disabled",
    "asset",
    "extra",
  ],
  Questions: [
    "id",
    "lesson",
    "prompt",
    "answer",
    "optionA",
    "optionB",
    "optionC",
    "optionD",
    "explanation",
    "extra",
  ],
  Meta: ["key", "value"],
  Sessions: ["token", "name", "expiry"],
  Layouts: ["key", "value"],
};
function cell(v) {
  return v === undefined || v === null
    ? ""
    : typeof v === "string"
      ? "'" + v
      : typeof v === "object"
        ? "'" + JSON.stringify(v)
        : v;
}
function decode(v) {
  return typeof v === "string" && v.startsWith("'") ? v.slice(1) : v;
}
function obj(v, f) {
  if (v === "" || v == null) return f;
  return typeof v === "string" ? JSON.parse(v) : v;
}
function fields(o, keys) {
  return keys.map((k) => o[k]);
}
function extras(o, keys) {
  return Object.fromEntries(
    Object.entries(o).filter(([k]) => !keys.includes(k)),
  );
}
function rowsFrom(s) {
  let r = Object.fromEntries(Object.keys(schemas).map((k) => [k, []]));
  for (const [name, u] of Object.entries(s.Players)) {
    let keys = schemas.Players.slice(0, -1);
    r.Players.push([
      ...fields(u, keys),
      extras(u, [...keys, "salt", "password", "bag", "pets", "room"]),
    ]);
    r.PlayerAuth.push([name, u.salt, u.password]);
    for (const x of u.bag || [])
      r.Inventory.push([
        name,
        x.uid,
        x.id,
        x.price,
        extras(x, ["uid", "id", "price"]),
      ]);
    (u.pets || []).forEach((p, i) =>
      r.PlayerPets.push([
        name,
        i,
        ...fields(p, schemas.PlayerPets.slice(2, -1)),
        extras(p, schemas.PlayerPets.slice(2, -1)),
      ]),
    );
    for (const [uid, p] of Object.entries(u.room || {}))
      r.PlayerFurniture.push([name, uid, p[0], p[1], p.slice(2)]);
  }
  r.Products = (s.Products || []).map((i) => [
    ...Array.from({ length: 9 }, (_, j) => i[j]),
    i.slice(9),
  ]);
  r.Questions = s.Questions.map((q) => [
    q.id,
    q.lesson,
    q.prompt,
    q.answer,
    ...q.options,
    q.explanation,
    extras(q, ["id", "lesson", "prompt", "answer", "options", "explanation"]),
  ]);
  r.Meta = Object.entries(s.Meta);
  r.Sessions = s.Sessions;
  r.Layouts = Object.entries(s.Layouts);
  return r;
}
function rowKey(n, r) {
  return ["Inventory", "PlayerPets", "PlayerFurniture"].includes(n)
    ? JSON.stringify(r.slice(0, 2))
    : String(r[0]);
}
function readRows(n, snapshotRows) {
  let sh = tab("V33_" + n),
    last = sh.getLastRow();
  const rows = last < 2
    ? []
    : sh
        .getRange(2, 1, last - 1, schemas[n].length)
        .getValues()
        .map((r) => r.map(decode));
  // 保留空列，讓同一把鎖內的差異寫入對準實際列號。
  if (snapshotRows) snapshotRows[n] = rows;
  return rows.filter((r) => r[0] !== "");
}
function writeRows(n, rows, snapshotRows) {
  let changed = false;
  let sh = tab("V33_" + n),
    cols = schemas[n].length,
    last = sh.getLastRow();
  if (!last) {
    changed = true;
    sh.getRange(1, 1, 1, cols).setValues([schemas[n]]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.setColumnWidths(1, cols, 145);
    sh.getRange(1, 1, sh.getMaxRows(), cols).setWrap(true);
  }
  let old =
      snapshotRows && snapshotRows.length === last - 1
        ? snapshotRows
        : last > 1
        ? sh
            .getRange(2, 1, last - 1, cols)
            .getValues()
            .map((r) => r.map(decode))
        : [],
    idx = new Map(
      old
        .map((r, i) => [rowKey(n, r), i + 2])
        .filter(([k, i]) => old[i - 2][0] !== ""),
    ),
    keep = new Set();
  for (const r of rows) {
    let key = rowKey(n, r),
      i = idx.get(key);
    keep.add(key);
    let encoded = r.map(cell);
    if (!i) {
      i = ++last;
      if (i < 2) i = last = 2;
      if (i > sh.getMaxRows())
        sh.insertRowsAfter(sh.getMaxRows(), i - sh.getMaxRows());
    } else if (
      JSON.stringify(old[i - 2]) === JSON.stringify(encoded.map(decode))
    )
      continue;
    sh.getRange(i, 1, 1, cols).setValues([encoded]);
    changed = true;
  }
  for (const [k, i] of idx) {
    if (!keep.has(k)) {
      sh.getRange(i, 1, 1, cols).clearContent();
      changed = true;
    }
  }
  return changed;
}
function restoreRows(r) {
  let users = {};
  for (const a of r.Players) {
    let u = { ...obj(a[15], {}), bag: [], pets: [], room: {} };
    schemas.Players.slice(0, -1).forEach((k, i) => {
      if (a[i] !== "")
        u[k] = ["look", "bossWins", "battle", "kanaTest"].includes(k)
          ? obj(a[i], null)
          : a[i];
    });
    users[a[0]] = u;
  }
  for (const [n, s, p] of r.PlayerAuth)
    if (users[n]) Object.assign(users[n], { salt: s, password: p });
  for (const [n, uid, id, price, e] of r.Inventory)
    if (users[n]) users[n].bag.push({ ...obj(e, {}), uid, id, price });
  for (const a of r.PlayerPets)
    if (users[a[0]]) {
      let p = obj(a[8], {});
      schemas.PlayerPets.slice(2, -1).forEach((k, i) => {
        if (a[i + 2] !== "") p[k] = a[i + 2];
      });
      users[a[0]].pets[a[1]] = p;
    }
  for (const [n, uid, x, y, e] of r.PlayerFurniture)
    if (users[n]) users[n].room[uid] = [x, y, ...obj(e, [])];
  return {
    Players: users,
    Products: r.Products.map((a) => [
      ...a.slice(0, 9).map((x) => (x === "" ? null : x)),
      ...obj(a[9], []),
    ]),
    Questions: r.Questions.map((a) => ({
      ...obj(a[9], {}),
      id: a[0],
      lesson: a[1],
      prompt: a[2],
      answer: a[3],
      options: a.slice(4, 8),
      explanation: a[8],
    })),
    Meta: Object.fromEntries(r.Meta.map(([k, v]) => [k, obj(v, null)])),
    Sessions: r.Sessions,
    Layouts: Object.fromEntries(r.Layouts.map(([k, v]) => [k, obj(v, null)])),
  };
}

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
    for (const key of ["kanaBeforePass","kanaTest","battle","nextPractice","practicePack","lastPractice"])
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
    if (battle.level && bossBank[battle.level].some(row =>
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
function preparePractice(user, prioritizeLesson) {
  const student = battleStudent(user);
  const pool = availableQuestions(student);
  if (!pool.length) return null;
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

// 在副本執行。舊版來源必須完整，拒絕覆寫既有目標資料。
function verifyRows(expected, actual) {
  for (const name of Object.keys(schemas)) {
    const keys = new Set();
    const canonical = (rows) =>
      rows.map((row) => JSON.stringify(row.map(cell).map(decode))).sort();
    for (const row of expected[name]) {
      const key = rowKey(name, row);
      assert(!keys.has(key), "重複資料鍵 " + name);
      keys.add(key);
    }
    assert(
      JSON.stringify(canonical(expected[name])) ===
        JSON.stringify(canonical(actual[name])),
      "資料不同 " + name,
    );
  }
  const users = restoreRows(actual).Players;
  for (const u of Object.values(users))
    assert(u.salt && u.password, "缺少密碼驗證資料");
  for (const key of [
    "Inventory",
    "PlayerPets",
    "PlayerFurniture",
    "PlayerAuth",
  ])
    for (const row of actual[key])
      assert(Object.hasOwn(users, row[0]), "無主資料 " + key);
}
function migrateV34() {
  const props = PropertiesService.getScriptProperties();
  assert(props.getProperty("PASSWORD_PEPPER"), "缺少既有 PASSWORD_PEPPER");
  assert(
    props.getProperty("V34_COPY_ID") === book().getId(),
    "請先確認副本 ID",
  );
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const current = props.getProperty("V33_ROWS") === "1";
    for (const name of Object.keys(schemas)) {
      const sheet = book().getSheetByName("V33_" + name);
      assert(
        current ? sheet && sheet.getLastRow() >= 1 : !sheet,
        "請核對目標表 " + name,
      );
    }
    if (!current)
      for (const name of [
        "Players",
        "Products",
        "Questions",
        "Sessions",
        "Layouts",
        "Meta",
      ])
        assert(
          book().getSheetByName(name)?.getLastRow() >= 2,
          "缺少來源 " + name,
        );
    const read = () =>
      Object.fromEntries(Object.keys(schemas).map((n) => [n, readRows(n)]));
    if (current) {
      const actual = read();
      verifyRows(rowsFrom(restoreRows(actual)), actual);
      return "V33 逐列檢查通過，無需轉換";
    }
    const raw = Object.fromEntries(
      ["Players", "Products", "Questions", "Sessions", "Layouts", "Meta"].map(
        (n) => [n, readData(n, null)],
      ),
    );
    const expected = rowsFrom(raw);
    verifyRows(expected, expected);
    for (const n of Object.keys(schemas)) writeRows(n, expected[n]);
    SpreadsheetApp.flush();
    verifyRows(expected, read());
    props.setProperty("V33_ROWS", "1");
    return "已比對全部資料列";
  } finally {
    lock.releaseLock();
  }
}
