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
