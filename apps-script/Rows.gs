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
