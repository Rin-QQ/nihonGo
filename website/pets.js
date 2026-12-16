// 寵物外觀、名字、出戰狀態分開排隊。較早的餵食或購買回覆也要保留新選擇。
const petChanges = new Map();
function mergePetState(pets) {
  S.pets = pets;
  for (const job of petChanges.values()) {
    const p = pets[job.data.index];
    if (!p || !job.field) continue;
    job.confirmed = p[job.field];
    p[job.field] = job.value;
  }
}
function refreshPets() {
  const panel = document.querySelector(".overlay-character");
  const top = panel?.scrollTop;
  const form = document.querySelector("#adopt");
  const selection = form && [form.elements.pet.value,form.elements.answer.value];
  render();
  const next = document.querySelector("#adopt");
  if (selection && next) {
    next.elements.pet.value = selection[0];
    next.elements.answer.value = selection[1];
    next.querySelector("#adopt-question").textContent = selection[0]+"的日文平假名？";
  }
  const updated = document.querySelector(".overlay-character");
  if (updated && top) updated.scrollTop = top;
}
function queuePetChange(action,data) {
  if (busy) return;
  const p = S.pets[data.index];
  const key = action === "adopt" ? action : action+":"+data.index;
  const previous = petChanges.get(key);
  const field = {petActive:"active",petWear:"wear",namePet:"nickname",dress:"hat"}[action];
  const notice = $("#notice");
  let value;
  if (action === "adopt") {
    if (previous) return;
    if (petWords[data.pet] !== data.answer) {
      notice.textContent = "領養題答案錯誤";
      return;
    }
  } else if (!p) return;
  else if (action === "petActive") value = data.active = !p.active;
  else if (action === "petWear") {
    if (data.id && (previewFeeds(data.index)<S.rules.growth ||
        !S.bag.some(x=>x.id===data.id && !pendingSales.has(x.uid)) || item(data.id)[6]!==p.name)) {
      notice.textContent = "需要成年寵物及對應服裝";
      return;
    }
    value = data.id || "";
    if (value === (p.wear || "")) return;
  } else if (action === "namePet") {
    value = data.name.trim();
    if (!value || value.length>20) {
      notice.textContent = "名稱須為1–20字";
      return;
    }
  } else {
    if (previous || p.hat) return;
    if (!S.bag.some(x=>x.id==="hat" && !pendingSales.has(x.uid))) {
      notice.textContent = "缺少帽子";
      return;
    }
    value = true;
  }
  const job = {action,data,key,field,value,confirmed:previous ? previous.confirmed : p?.[field]};
  petChanges.set(key,job);
  if (field) p[field]=value;
  enqueueInventory({petChange:job,action});
  refreshPets();
}
async function settlePetChange(job) {
  const {action,data,key,field} = job;
  if (petChanges.get(key)!==job) return;
  let result, failure;
  try {
    result = await cloudApi(action,{...data,compact:true});
  } catch (err) {
    failure = err;
    try { result = await cloudApi("state"); } catch {}
  }
  const latest = petChanges.get(key)===job;
  if (latest) petChanges.delete(key);
  if (result?.pets) {
    if (action === "dress" && result.bag) S.bag = result.bag;
    mergePetState(result.pets);
  } else if (latest && field) S.pets[data.index][field]=job.confirmed;
  try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
  if (!latest) return;
  if (failure || action==="adopt" || (field && (S.pets[data.index][field] ?? "")!==job.value))
    refreshPets();
  if (failure) $("#notice").textContent=failure.message;
}

function petsView() {
  let h = "";
  if (page === "pets" || page === "character")
    h = `<h1>寵物之家</h1><p>${S.pets.length}/3 · 出戰伙伴每隻增加 ${S.rules.bonus}% 戰鬥金幣</p><div class="grid">${S.pets
      .map(
        (p, i) =>
          `<section class="pet-house"><div class="pet-roof"></div><div class="big">${p.wear ? asset("item-" + p.wear, p.name) : petIcon(p.name, p.feeds < S.rules.growth ? "young" : "adult", p.hat)}</div><div class="pet-bowl" aria-label="食碗"></div>${E(p.nickname || p.name)} <button data-name-pet="${i}">命名</button> · <span data-growth="${i}" aria-live="polite">${growthLabel(p,i)}</span><p>${btn("餵食", "feed", { index: i })} ${btn(p.hat ? "已戴帽" : "裝扮", "dress", { index: i }, !!p.hat)} ${btn(p.active ? "取消出戰" : "帶去戰鬥", "petActive", { index: i })} ${p.wear ? btn("脫下服裝", "petWear", { index: i, id: "" }) : ""} ${S.items
            .filter((x) => x[6] === p.name && S.bag.some((b) => b.id === x[0] && !pendingSales.has(b.uid)))
            .map((x) => btn(x[1], "petWear", { index: i, id: x[0] }))
            .join("")}</p></section>`,
      )
      .join("")}</div>${
      (S.admin || S.kanaPassed) && S.pets.length < 3
        ? `<form id="adopt"><h2>領養挑戰</h2><select name="pet">${Object.keys(petWords).map((n) => `<option>${n}</option>`).join("")}</select><label><span id="adopt-question">貓的日文平假名？</span><select name="answer" required><option value="">請選擇</option>${Object.values(
            petWords,
          )
            .map((w) => `<option>${w}</option>`)
            .join("")}</select></label><button ${petChanges.has("adopt") ? 'disabled aria-label="領養"' : ""}>${petChanges.has("adopt") ? "🐾" : "領養"}</button></form>`
        : "<p>通過五十音畢業挑戰後可領養，最多三隻。</p>"
    }`;

  return h;
}
