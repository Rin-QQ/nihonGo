function shelfRank(i) {
  if (i[3] === "道具") return 0;
  if (i[3] === "寵物用品") return i[0] === "food" ? 1 : 2;
  return i[3] === "家具" ? 3 : 4;
}

const shopOrders = [];
let shopTail = Promise.resolve();

// 預留金額只用於畫面。正式餘額、物品 UID 由伺服器提供。
function availableCoins() {
  return Math.max(0, S.coins - shopOrders.reduce((sum, o) => sum + o.price, 0));
}

function refreshPurchases(confirmed) {
  const balance = availableCoins();
  const counter = document.querySelector(".coin-counter b");
  if (counter) counter.textContent = balance.toLocaleString() + " SSB";
  $("#balance").textContent = S.name + " · " + balance + " SSB · " + S.gems + " 寶石";
  for (const button of document.querySelectorAll('[data-action="buy"]')) {
    const {id} = JSON.parse(button.dataset.args);
    const count = shopOrders.filter(o => o.id === id).length;
    const info = item(id);
    button.disabled = !!info[7] || balance < info[2];
    button.textContent = count ? "已送出 ×" + count : id === confirmed ? "已購入 ✓" : "購買";
    if (id === confirmed && !count) setTimeout(() => {
      if (button.textContent === "已購入 ✓") button.textContent = "購買";
    }, 900);
  }
}

function queuePurchase(id) {
  const info = S.items.find(i => i[0] === id);
  if (!info || info[7] || availableCoins() < info[2]) return;
  if (busy) {
    $("#notice").textContent = "請稍後再購買";
    return;
  }
  const order = {id, price: info[2], name: info[1], requestId: crypto.randomUUID()};
  shopOrders.push(order);
  $("#notice").textContent = "";
  refreshPurchases();
  shopTail = shopTail.then(() => settlePurchase(order));
}

async function settlePurchase(order) {
  let result, failure = "";
  try {
    result = await cloudApi("buy", {id: order.id, requestId: order.requestId});
  } catch (error) {
    // 回應遺失時可能已成交，只讀回狀態，不能重送另一筆扣款。
    failure = order.name + "：" + error.message + "，請確認背包後再購買";
    try { result = await cloudApi("state"); } catch {}
  }
  shopOrders.shift();
  if (result) {
    // 保留玩家在等待期間的對話、戰鬥及移動狀態。
    S.coins = result.coins;
    S.bag = result.bag;
    S.items = result.items;
  }
  if (overlay === "bag" || page === "bag" || (editing && !overlay)) render();
  refreshPurchases(failure ? null : order.id);
  if (failure) $("#notice").textContent = failure;
}

window.addEventListener("beforeunload", event => {
  if (!shopOrders.length) return;
  event.preventDefault();
  event.returnValue = "";
});

function shopView() {
  let h = "";
  if (page === "shop")
    h = `<h1>小閃商店</h1>${shopGroups(S.items.filter(i => !i[7]).sort((a,b) => shelfRank(a) - shelfRank(b)))
      .map(
        ([name, items]) =>
          `<h2 class="shelf-heading">${E(name)}</h2><div class="grid">${items.map((i) => `<section><div class="big">${i[3] === "家具" && !/娃娃|玩偶|泰迪熊|蝴蝶結貓/.test(i[1]) ? `<span class="voucher">${product(i)}</span>` : product(i)}</div><h2>${E(i[1])}</h2><p>${E(i[3])} ${isConsumable(i) ? "· 消耗品" : ""} · ${i[2]} SSB</p><p class="product-description">${E(i[5] || "")}</p>${btn("購買", "buy", { id: i[0] }, availableCoins() < i[2])}</section>`).join("")}</div>`,
      )
      .join("")}`;

  return h;
}
