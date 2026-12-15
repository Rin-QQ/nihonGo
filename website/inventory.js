// 背包交易依序提交。飼料以 UID 預留，交易成功前不改玩家的正式數值。
const reservedFood = new Map();
let inventoryTail = Promise.resolve(), lastFeedBatch;
function inventoryPending() {
  return shopOrders.length || reservedFood.size;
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
  const food = S.bag.find(x => x.id === "food" && (!uid || uid === x.uid) && !reservedFood.has(x.uid));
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
function enqueueInventory(job) {
  if (job.action === "buy") lastFeedBatch = null;
  inventoryTail = inventoryTail.then(() => settleInventory(job));
}
async function settleInventory(job) {
  const {action, order, feeds} = job;
  if (feeds) {
    await new Promise(resolve => setTimeout(resolve,250));
    if (lastFeedBatch === job) lastFeedBatch = null;
  }
  const body = feeds ? {feeds} : {id:order.id,requestId:order.requestId};
  let result, failure = "";
  try {
    result = await cloudApi(action,{...body,compact:true});
  } catch (error) {
    failure = (order?.name || "餵食") + "：" + error.message + "，請確認背包後再操作";
    try { result = await cloudApi("state"); } catch {}
  }
  if (feeds) for (const step of feeds) reservedFood.delete(step.uid);
  else shopOrders.shift();
  let grew = false;
  if (result) {
    grew = !!feeds && result.pets.some((p,i) => S.pets[i]?.feeds < S.rules.growth && p.feeds >= (result.growth || S.rules.growth));
    Object.assign(S,{coins:result.coins,bag:result.bag,pets:result.pets,feed:result.feed});
    if (result.growth) S.rules.growth = result.growth;
    if (result.items) S.items = result.items;
    try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
  }
  if (overlay === "bag" || page === "bag" || (editing && !overlay) ||
      (feeds && (overlay === "character" || page === "pets" || grew))) render();
  refreshPurchases(failure ? null : order?.id);
  if (failure || grew) $("#notice").textContent = failure || "長大了！";
}
window.addEventListener("beforeunload", event => {
  if (!inventoryPending()) return;
  event.preventDefault();
  event.returnValue = "";
});
