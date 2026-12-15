// 保留存檔和自訂題目的逐字編號，只合併課程入口。
const rowCache = new WeakMap();
function courseRows(lessons) {
  if (rowCache.has(lessons)) return rowCache.get(lessons);
  const rows = [];
  lessons.forEach((lesson, i) => {
    const kana = !!lesson.origins || /^(假名|濁音|半濁音|拗音)\s/.test(lesson.title);
    const glyph = kana ? lesson.pairs[0][0] : "";
    if (!kana || "あかさたなはまやらわんがざだばぱ".includes(glyph) ||
        glyph.endsWith("ゃ") || !rows.length || !rows.at(-1).kana) {
      rows.push({ kana, indices: [], label: kana ?
        (glyph === "ん" ? "撥音 ん" : glyph + "行") : lesson.title });
    }
    rows.at(-1).indices.push(i);
  });
  rows.sort((a,b) => Number(b.kana) - Number(a.kana));
  rowCache.set(lessons,rows);
  return rows;
}
