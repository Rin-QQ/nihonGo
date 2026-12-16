// 背包交易依序提交。飼料以 UID 預留，交易成功前不改玩家的正式數值。
const reservedFood = new Map(), pendingSales = new Set();
let pendingLook = null, pendingHouse = null;
function showHouseName(name) {
  S.houseName = name;
  const title = document.querySelector(".room-title");
  if (title) title.textContent = name || "我的小屋";
}
function queueLocalAction(action, data) {
  if (busy) return;
  if (action === "nameHouse") {
    data.name = data.name.trim();
    if (!data.name || data.name.length > 20) {
      $("#notice").textContent = "名稱須為1–20字";
      return;
    }
    $("#notice").textContent = "";
    if (!pendingHouse) confirmedHouse = S.houseName;
    pendingHouse = data;
    showHouseName(data.name);
    enqueueInventory({action,data});
    return;
  }
  if (action === "look") {
    if (!pendingLook) confirmedLook = S.look;
    pendingLook = data;
    S.look = data;
    window.warmHero?.(Number(data.hero));
    if (overlay === "hero") overlay = "";
  } else {
    const x = S.bag.find(x=>x.uid === data.uid);
    if (!x || x.fixed || reservedFood.has(x.uid) || pendingSales.has(x.uid)) return;
    pendingSales.add(x.uid);
  }
  enqueueInventory({action,data});
  render();
}
let confirmedLook, confirmedHouse;
async function settleLocalAction({action,data}) {
  if (action === "look" && pendingLook !== data) return;
  if (action === "nameHouse" && pendingHouse !== data) return;
  let result;
  try {
    result = await cloudApi(action,{...data,compact:true});
    if (action === "look") confirmedLook = result.look;
  } catch (err) {
    try { result = await cloudApi("state"); } catch {}
    if (action !== "nameHouse" || pendingHouse === data) $("#notice").textContent = err.message;
  }
  if (action === "nameHouse") {
    if (result) confirmedHouse = result.houseName;
    if (pendingHouse === data) {
      pendingHouse = null;
      showHouseName(confirmedHouse);
    }
  } else if (action === "look") {
    if (pendingLook !== data) return;
    pendingLook = null;
    S.look = result?.look || confirmedLook;
    if (S.look.hero !== data.hero || S.look.clothes !== data.clothes) render();
  } else {
    pendingSales.delete(data.uid);
    if (result) {
      Object.assign(S,{coins:result.coins,bag:result.bag});
      if (!result.room[data.uid]) delete S.room[data.uid];
    }
    if (overlay === "bag" || page === "bag" || page === "home") render();
    refreshPurchases();
  }
  try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
}
let inventoryTail = Promise.resolve(), lastFeedBatch;
function inventoryPending() {
  return !!(pendingTools.size || shopOrders.length || reservedFood.size || pendingSales.size || pendingLook || pendingHouse || pendingFurniture.size || petChanges.size);
}
function previewFeeds(index) {
  let n = S.pets[index].feeds;
  for (const owner of reservedFood.values()) if (owner === index) n++;
  return n;
}
function growthLabel(p,index) {
  if (p.feeds >= S.rules.growth) return "成年";
  const n = previewFeeds(index);
  return n >= S.rules.growth ? "長大中 ✨" : "幼體 · 成長 " + n + "/" + S.rules.growth;
}
function queueFeed(index,uid) {
  const p = S.pets[index];
  if (busy || !p || (p.feeds < S.rules.growth && previewFeeds(index) >= S.rules.growth)) return;
  const food = S.bag.find(x => x.id === "food" && !pendingSales.has(x.uid) && (!uid || uid === x.uid) && !reservedFood.has(x.uid));
  if (!food) {
    $("#notice").textContent = "飼料用完了，去小閃商店補充吧！";
    return;
  }
  $("#notice").textContent = "";
  reservedFood.set(food.uid,index);
  const step = {uid:food.uid,index};
  if (lastFeedBatch && lastFeedBatch.feeds.length < 12) lastFeedBatch.feeds.push(step);
  else {
    lastFeedBatch = {action:"feedBatch", feeds:[step]};
    enqueueInventory(lastFeedBatch);
  }
  if (overlay === "bag" || page === "bag") {
    render();
    $("#notice").textContent = (p.nickname || p.name) + " · " + growthLabel(p,index);
  }
  const label = document.querySelector('[data-growth="'+index+'"]');
  if (label) {
    label.textContent = growthLabel(p,index);
    label.closest(".pet-house").querySelector(".big")?.animate(
      [{transform:"scale(1)"},{transform:"scale(1.1)"},{transform:"scale(1)"}],320);
    if (p.feeds < S.rules.growth && previewFeeds(index) >= S.rules.growth)
      label.classList.add("growing");
  }
}
// 同一輪連點合成一筆飼料訂單，遇到其他操作就封單，保留交易順序。
let foodBatch;
function enqueueInventory(job) {
  if (job.order?.id === "food") {
    if (foodBatch && foodBatch.quantity < 50) {
      foodBatch.quantity++;
      foodBatch.last = performance.now();
      return;
    }
    job.action = "buyFoodBatch";
    job.quantity = 1;
    job.last = performance.now();
    foodBatch = job;
    lastFeedBatch = null;
  } else foodBatch = null;
  if (job.action !== "feedBatch") lastFeedBatch = null;
  inventoryTail = inventoryTail.then(() => settleInventory(job));
}
async function settleInventory(job) {
  if (job.action === "useItem") return settleTool(job);
  if (job.petChange) return settlePetChange(job.petChange);
  if (job.entry) return settleFurniture(job);
  if (job.data) return settleLocalAction(job);
  const {action, order, feeds} = job;
  if (action === "buyFoodBatch") {
    const until = performance.now() + 1500;
    while (foodBatch === job && job.quantity < 50) {
      const wait = Math.min(until, job.last + 300) - performance.now();
      if (wait <= 0) break;
      await new Promise(resolve => setTimeout(resolve, wait));
    }
    if (foodBatch === job) foodBatch = null;
  }
  if (feeds) {
    await new Promise(resolve => setTimeout(resolve,250));
    if (lastFeedBatch === job) lastFeedBatch = null;
  }
  const body = feeds ? {feeds} : {id:order.id,requestId:order.requestId};
  if (job.quantity) body.quantity = job.quantity;
  let result, failure = "";
  try {
    result = await cloudApi(action,{...body,compact:true});
    if (job.quantity && result.purchased !== job.quantity) throw Error("後端未確認飼料數量");
  } catch (error) {
    failure = (order?.name || "餵食") + "：" + error.message + "，請確認背包後再操作";
    try { result = await cloudApi("state"); } catch {}
  }
  if (feeds) for (const step of feeds) reservedFood.delete(step.uid);
  else {
    const purchased = !failure && result?.bag.find(x=>x.uid===result.purchasedUid && x.id===order.id);
    settlePurchase(order,purchased);
    shopOrders.splice(0,job.quantity || 1);
  }
  let grew = false;
  if (result) {
    grew = !!feeds && result.pets.some((p,i) => S.pets[i]?.feeds < S.rules.growth && p.feeds >= (result.growth || S.rules.growth));
    Object.assign(S,{coins:result.coins,bag:result.bag,feed:result.feed});
    mergePetState(result.pets);
    if (result.growth) S.rules.growth = result.growth;
    if (result.items) S.items = result.items;
    try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
  }
  // 購買回覆抵達時保留拖曳中的 DOM，放開後才重建工具列。
  const held = editing && !overlay && document.querySelector(".furniture[data-holding]");
  if (held) held.closest("#room").dataset.refresh = "true";
  else if (overlay === "bag" || page === "bag" || ((editing || (order?.preview && page === "home")) && !overlay) ||
      (feeds && (overlay === "character" || page === "pets" || grew))) render();
  refreshPurchases(failure ? null : order?.id, job.quantity);
  if (failure || grew) $("#notice").textContent = failure || "長大了！";
}
window.addEventListener("beforeunload", event => {
  if (!inventoryPending()) return;
  event.preventDefault();
  event.returnValue = "";
});
