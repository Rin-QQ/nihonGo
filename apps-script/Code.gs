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
      "flee", "kanaAnswer", "kanaStart", "feed", "feedBatch", "buy", "buyFoodBatch", "look", "sell", "petWear", "petActive",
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
    // 同一把鎖內只撤銷這個工作階段，不能以舊快照覆寫其他登入。
    if (a === "logout" && PropertiesService.getScriptProperties().getProperty("V33_ROWS") === "1") {
      const snapshotRows = {};
      readRows("Sessions", snapshotRows);
      const i = snapshotRows.Sessions.findIndex(row => row[0] === token);
      if (i >= 0) {
        tab("V33_Sessions").getRange(i + 2, 1, 1, schemas.Sessions.length).clearContent();
        SpreadsheetApp.flush();
      }
      return json({});
    }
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
