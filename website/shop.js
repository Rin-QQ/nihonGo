function shelfRank(i) {
  if (i[3] === "道具") return 0;
  if (i[3] === "寵物用品") return i[0] === "food" ? 1 : 2;
  return i[3] === "家具" ? 3 : 4;
}

const shopOrders = [];

// 正式背包只接收後端資料。待確認家具可先預覽與放置，不可出售。
function visibleBag() {
  return S.bag.concat(shopOrders.filter(o=>o.preview).map(o=>o.preview));
}
function settlePurchase(order, purchased) {
  if (!order?.preview) return;
  const temp = order.preview.uid;
  const entry = pendingFurniture.get(temp);
  pendingFurniture.delete(temp);
  if (entry) {
    if (purchased) {
      entry.last.data.uid = purchased.uid;
      pendingFurniture.set(purchased.uid,entry);
    } else entry.last = null;
  }
  const held = document.querySelector(".furniture[data-holding]");
  if (held?.dataset.uid === temp) held.dataset.uid = purchased?.uid || "";
  if (pickedFurniture === temp) pickedFurniture = purchased?.uid || "";
  if (selectedFurniture === temp) selectedFurniture = purchased?.uid || "";
  if (S.room[temp] && purchased) S.room[purchased.uid] = S.room[temp];
  delete S.room[temp];
}


// 預留金額只用於畫面。正式餘額、物品 UID 由伺服器提供。
function availableCoins() {
  return Math.max(0, S.coins - shopOrders.reduce((sum, o) => sum + o.price, 0));
}

function refreshPurchases(confirmed, quantity) {
  const balance = availableCoins();
  const counter = document.querySelector(".coin-counter b");
  if (counter) counter.textContent = balance.toLocaleString() + " SSB";
  $("#balance").textContent = S.name + " · " + balance + " SSB · " + S.gems + " 寶石";
  for (const button of document.querySelectorAll('[data-action="buy"]')) {
    const {id} = JSON.parse(button.dataset.args);
    const count = shopOrders.filter(o => o.id === id).length;
    const info = item(id);
    button.disabled = !!info[7] || balance < info[2];
    const purchased = n => "已購買" + (n > 1 ? " ×" + n : "");
    const receipt = purchased(quantity);
    button.textContent = count ? purchased(count) : id === confirmed ? receipt : "購買";
    if (id === confirmed && !count) setTimeout(() => {
      if (button.textContent === receipt) button.textContent = "購買";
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
  if (info[3] === "家具")
    order.preview = {id,price:info[2],uid:"preview-"+order.requestId,preview:true};
  shopOrders.push(order);
  $("#notice").textContent = "";
  refreshPurchases();
  const button = [...document.querySelectorAll('[data-action="buy"]')].find(el=>JSON.parse(el.dataset.args).id===id);
  button?.closest("section")?.querySelector(".big")?.animate(
    [{scale:"1"},{scale:"1.09"},{scale:"1"}],{duration:260});
  enqueueInventory({ action:"buy", order });
}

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
