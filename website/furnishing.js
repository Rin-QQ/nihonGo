// 每件家具使用背包 uid，放置、收回、固定都不改清單順序。
let pickedFurniture = "", selectedFurniture = "", toolsFolded = false;
// 每件家具分開記下已確認的位置，舊回覆不覆蓋後來的拖曳。
const pendingFurniture = new Map();
function placementPoint(name,x,y) {
  return /地毯/.test(name) ? rugPoint(x,y) : furniturePoint(name,x,y);
}
function queueFurniture(action,data) {
  const {uid} = data;
  const x = visibleBag().find(v=>v.uid===uid);
  if (busy || !x || x.fixed || pendingSales.has(uid) || item(x.id)[3]!=="家具") return;
  const entry = pendingFurniture.get(uid) || {confirmed:S.room[uid]};
  const job = {action,data,entry};
  entry.last = job;
  pendingFurniture.set(uid,entry);
  selectedFurniture = uid;
  if (action === "place") {
    const point = placementPoint(item(x.id)[1],data.x,data.y);
    S.room[uid] = [point.x,point.y];
  } else delete S.room[uid];
  enqueueInventory(job);
  render();
}
async function settleFurniture(job) {
  const {action,data,entry} = job;
  const uid = data.uid;
  if (entry.last !== job) return;
  let failure;
  try {
    const result = await cloudApi(action,{...data,compact:true});
    entry.confirmed = result.room[uid];
  } catch (err) {
    failure = err;
    try { entry.confirmed = (await cloudApi("state")).room[uid]; } catch {}
  }
  if (entry.last !== job) return;
  pendingFurniture.delete(uid);
  const position = entry.confirmed;
  const changed = JSON.stringify(S.room[uid]) !== JSON.stringify(position);
  if (position) S.room[uid] = position;
  else delete S.room[uid];
  if (changed && page === "home") render();
  if (failure) $("#notice").textContent = failure.message;
  try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
}
function furnitureBar() {
  const list = visibleBag().filter((x) => item(x.id)[3] === "家具" && !pendingSales.has(x.uid));
  const chosen =
    list.find((x) => x.uid === selectedFurniture) ||
    list.find((x) => S.room[x.uid]) ||
    list[0];
  selectedFurniture = chosen?.uid || "";
  const uid = selectedFurniture,
    placed = !!S.room[uid];
  const disabled = !placed || chosen?.preview || chosen?.fixed ? "disabled" : "",
    angle = chosen?.angle ?? 0,
    scale = chosen?.scale ?? 100;
  return `<div class="furnishing ${toolsFolded ? "folded" : ""}">
 <button type="button" data-fold-tools aria-expanded="${!toolsFolded}">${toolsFolded ? "展開工具" : "收合 ↑"}</button>
 ${list.length ? `<div class="furniture-picks" role="group" aria-label="家具圖示">${list.map((x,i)=>{
   const info = item(x.id);
   const state = x.fixed ? "固定中" : S.room[x.uid] ? "已放置" : "點擊放置";
   const label = E((i+1)+" · "+info[1]+" · "+state);
   return `<button type="button" data-furniture-pick="${E(x.uid)}" aria-pressed="${x===chosen}" title="${label}" aria-label="${label}">${product(info)}<span>${i+1} · ${E(info[1])}</span><small>${state}</small></button>`;
 }).join("")}</div>` : ""}
 <select aria-label="選取家具" id="furnitureChoice">${list.map((x, i) => `<option value="${E(x.uid)}" ${x === chosen ? "selected" : ""}>${i + 1} · ${E(item(x.id)[1])} · ${x.fixed ? "固定中" : S.room[x.uid] ? "已放置" : "背包"}</option>`).join("") || "<option>尚無家具</option>"}</select>
 ${btn("放置", "place", { uid, x: 45, y: 82 }, !chosen || placed)}
 ${btn(chosen?.fixed ? "解除固定" : "固定", "lockFurniture", { uid }, !placed || !!chosen?.preview)}
 ${btn("收回", "unplace", { uid }, !placed || chosen?.fixed)}
 <button data-edit>完成編輯</button>
 <div class="transform-tools">
 <label>旋轉<input type="range" name="angle" min="-180" max="180" value="${angle}" ${disabled}><output>${angle}°</output></label>
 <label>大小<input type="range" name="scale" min="50" max="200" value="${scale}" ${disabled}><output>${scale}%</output></label>
 ${btn("還原外觀", "transformFurniture", { uid, angle: 0, scale: 100 }, !!disabled)}
 </div></div>`;
}
function selectFurniture(uid) {
  selectedFurniture = uid;
  const bar = document.querySelector(".furnishing");
  if (!bar) return;
  const scroll = bar.querySelector(".furniture-picks")?.scrollLeft || 0;
  bar.outerHTML = furnitureBar();
  const strip = document.querySelector(".furniture-picks");
  if (strip) {
    strip.scrollLeft = scroll;
    const pick = strip.querySelector('[aria-pressed="true"]');
    if (pick) {
      const x = pick.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      if (x < 0 || x + pick.offsetWidth > strip.clientWidth)
        strip.scrollLeft += x + (pick.offsetWidth - strip.clientWidth) / 2;
    }
  }
  document
    .querySelectorAll(".furniture")
    .forEach((el) =>
      el.classList.toggle("selected-furniture", el.dataset.uid === uid),
    );
}
document.addEventListener("change", (e) => {
  if (e.target.id === "furnitureChoice") {
    pickedFurniture = e.target.value;
    selectFurniture(pickedFurniture);
  }
});

document.addEventListener("click", e=>{
  const fold = e.target.closest("[data-fold-tools]");
  if (fold) {
    toolsFolded = !toolsFolded;
    fold.closest(".furnishing").classList.toggle("folded",toolsFolded);
    fold.setAttribute("aria-expanded",String(!toolsFolded));
    fold.textContent = toolsFolded ? "展開工具" : "收合 ↑";
    return;
  }
  const pick = e.target.closest("[data-furniture-pick]");
  if (!pick || !editing || overlay || window.layoutEditing) return;
  const uid = pick.dataset.furniturePick;
  pickedFurniture = uid;
  selectFurniture(uid);
  if (!S.room[uid] && !busy && window.gameVerified)
    act("place",{uid,x:45,y:82});
});

// 輸入時只更新畫面，鬆手再送一筆變更。
for (const name of ["pointerup","pointercancel","focusout"]) {
  document.addEventListener(name, () => document.querySelector(".furnishing.adjusting")?.classList.remove("adjusting"));
}
function furniturePreview(event) {
  const tools = event.target.closest(".transform-tools");
  if (!tools || event.target.type !== "range") return;
  const el = document.querySelector(".selected-furniture");
  if (!el || el.dataset.uid !== selectedFurniture) return;
  const angle = tools.querySelector("[name=angle]").valueAsNumber;
  const scale = tools.querySelector("[name=scale]").valueAsNumber;
  event.target.nextElementSibling.textContent =
    event.target.value + (event.target.name === "angle" ? "°" : "%");
  tools.closest(".furnishing").classList.toggle("adjusting",event.type === "input");
  el.style.setProperty("--angle", angle + "deg");
  el.style.setProperty("--size", scale / 100);
  if (event.type === "change") {
    saveFurnitureStyle({ uid: selectedFurniture, angle, scale });
  }
}
// 伺服器可能仍是舊版。核對回傳的同一件家具，失敗時保留滑桿供重試。
async function saveFurnitureStyle(data) {
  const tools = document.querySelector(".transform-tools");
  if (!tools || busy) return;
  tools.querySelector(".style-error")?.remove();
  busy = true;
  document.body.classList.add("syncing");
  try {
    if (!window.gameVerified) throw Error("請等候登入驗證");
    const state = await api("transformFurniture", data);
    const saved = state.bag.find((x) => x.uid === data.uid);
    if (saved?.angle !== data.angle || saved?.scale !== data.scale)
      throw Error("請重新啟動遊戲伺服器");
    S = state;
    render();
  } catch (err) {
    const retry = document.createElement("button");
    retry.className = "style-error";
    retry.style.gridColumn = "1 / -1";
    retry.textContent = "尚未儲存，點此重試 · " + err.message;
    retry.onclick = () => saveFurnitureStyle(data);
    tools.append(retry);
  } finally {
    busy = false;
    document.body.classList.remove("syncing");
  }
}
document.addEventListener("input", furniturePreview);
document.addEventListener("change", furniturePreview);
