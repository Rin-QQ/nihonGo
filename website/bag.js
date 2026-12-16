// 依物品用途分頁，仍用單件 uid 執行出售、餵食和擺放。
let bagTab = "items";
const bagScroll = { items: 0, decor: 0 };
function openBag() {
  bagTab = "items";
  bagScroll.items = bagScroll.decor = 0;
}
function rememberBagScroll() {
  const list = document.querySelector(".bag-list");
  if (list) bagScroll[list.dataset.list] = list.scrollTop;
}
function restoreBagScroll() {
  const list = document.querySelector(".bag-list");
  if (list) list.scrollTop = bagScroll[list.dataset.list];
}
document.addEventListener("click", (e) => {
  const tab = e.target.closest("[data-bag-tab]");
  if (!tab || tab.dataset.bagTab === bagTab) return;
  bagTab = tab.dataset.bagTab;
  render();
  document
    .querySelector(".bag-tabs [aria-pressed=true]")
    ?.focus({ preventScroll: true });
});
function bagStacks(items) {
  const stacks = new Map();
  const worn = new Set(S.pets.map(p => p.wear).filter(Boolean));
  for (const x of items) {
    const wearing = worn.delete(x.id);
    const key = S.room[x.uid] || x.fixed || wearing ? x.uid :
      JSON.stringify([x.id,x.price,x.scale ?? 100,x.angle ?? 0]);
    if (!stacks.has(key)) stacks.set(key,{x,count:0,wearing});
    stacks.get(key).count++;
  }
  return [...stacks.values()];
}
function bagCard({x,count,wearing}) {
  const info = item(x.id);
  const actions = [
    btn(
      "出售 " + Math.floor((x.price * S.rules.sale) / 100) + " SSB",
      "sell",
      { uid: x.uid },
      !!x.fixed || !!x.preview,
    ),
  ];
  if (wearing) actions.splice(0,1,"穿戴中");
  if (info[3] === "家具") {
    if (S.room[x.uid]) actions.push(x.fixed ? "已固定" : "已放置");
    else if (document.body.dataset.page === "home")
      actions.push(btn("放置", "place", { uid: x.uid, x: 45, y: 82 }));
    else actions.push("回小屋佈置");
  } else if (x.id === "food") {
    S.pets.forEach((p, index) =>
      actions.push(
        btn("餵食 " + (p.nickname || p.name), "useItem", { uid: x.uid, index }),
      ),
    );
  } else if (isConsumable(info)) actions.push("戰鬥中使用");
  return `<article class="bag-card">${product(info)}<strong>${E(info[1])} <b class="bag-count">×${count}</b></strong><small>${E(info[5] || "")}</small><div>${actions.join(" ")}</div></article>`;
}
function bagView() {
  const groups = { 道具: [], 家具: [], 寵物服裝: [] };
  for (const x of visibleBag()) {
    if (pendingSales.has(x.uid) || pendingTools.has(x.uid) || reservedFood.has(x.uid)) continue;
    const info = item(x.id);
    const type =
      info[3] === "家具"
        ? "家具"
        : x.id === "hat" || info[6] || info[3] === "寵物服裝"
          ? "寵物服裝"
          : "道具";
    groups[type].push(x);
  }
  const tabs = [
    ["items", "道具", groups.道具.length],
    ["decor", "家具與寵物服裝", groups.家具.length + groups.寵物服裝.length],
  ];
  const names = bagTab === "items" ? ["道具"] : ["家具", "寵物服裝"];
  return `<div class="bag-shell"><h1>背包</h1>
    <div class="bag-tabs" role="group" aria-label="背包分類">${tabs.map(([key, title, count]) => `<button data-bag-tab="${key}" aria-pressed="${key === bagTab}">${title} <span>${count}</span></button>`).join("")}</div>
    <div class="bag-list" data-list="${bagTab}">${names.map((name) => `<h2>${name} · ${groups[name].length}</h2>${groups[name].length ? `<div class="bag-cards">${bagStacks(groups[name]).map(bagCard).join("")}</div>` : `<p>目前沒有${name}</p>`}`).join("")}</div></div>`;
}
