function characterView() {
  let h = "";
  if (page === "hero")
    h = `<h1>選擇角色</h1><div class="hero-picker">${["0", "1"].map((i) => `<div>${asset("hero-" + i + "-front", "角色 " + i)}${btn(String(S.look.hero || "1") === i ? "使用中" : "選擇", "look", { hero: i, clothes: S.look.clothes || "基本服" })}</div>`).join("")}</div>`;

  return h;
}
