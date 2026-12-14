// 複習不變更課程進度，已通關玩家也能查看補充課。
function kanaReview() {
  const rows = S.lessons.filter((l) => l.origins || l.tip);
  return (
    '<div class="kana-review">' +
    ["清音與撥音", "濁音", "半濁音", "拗音"]
      .map((label, i) => {
        const group = rows.filter((l) =>
          i === 0 ? l.origins : l.title.startsWith(label),
        );
        return `<details><summary>${label} · ${group.length}</summary><p>${E(group[0]?.tip || "平假名與片假名讀音相同。ん／ン 是撥音，單獨占一拍。")}</p><div>${group.map((l) => `<button data-speak="${E(l.pairs[0][0])}">${E(l.pairs[0][0])}／${E(l.pairs[1][0])} · ${E(l.pairs[0][1])}</button>`).join("")}</div></details>`;
      })
      .join("") +
    "</div>"
  );
}
