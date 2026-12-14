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
