let gameMaterial;
const productImages = new Map();
function productSrc(key) {
  return String(key).startsWith("data:image/webp;base64,")
    ? key : "assets/" + encodeURIComponent(key);
}
// Session-scoped display cache; never authoritative for transactions.
window.gameVerified = false;
function readGameCache() {
  try {
    let t = sessionStorage.getItem("kotonoha.sid");
    let c = JSON.parse(sessionStorage.getItem("nihongo.v34.cache") || "null");
    return t && c?.token === t && Date.now() - c.at < 120000 ? c.state : null;
  } catch {
    return null;
  }
}
// 僅緊接成功登入的首次導頁可以省略 state，重新整理仍向伺服器核對。
function takeArrival(cached) {
  try {
    const stamp = sessionStorage.getItem("nihongo.arrival");
    sessionStorage.removeItem("nihongo.arrival");
    if (!stamp || !cached?.liveLayout || Date.now()-Number(stamp)>15000) return false;
    gameMaterial = {version:cached.materialVersion, lessons:cached.lessons};
    for (const i of cached.items)
      if (i[9] && String(i[8]).startsWith("data:image/webp;base64,")) productImages.set(i[9],i[8]);
    window.gameVerified = true;
    return true;
  } catch { return false; }
}
function showPassage(leaving, register = false) {
  const layer = document.createElement("div");
  layer.className = "passage" + (leaving ? " farewell" : "");
  layer.setAttribute("role","status");
  layer.setAttribute("aria-label",leaving ? "登出" : register ? "建立帳號" : "進入小屋");
  layer.innerHTML = '<div><img src="assets/pet-dog-young" alt=""><strong>' +
    (leaving ? "またね！" : register ? "いらっしゃいませ" : "おかえり！") + '</strong><span aria-hidden="true">🐾　🐾　🐾</span></div>';
  document.body.append(layer);
  return layer;
}
async function cloudApi(action, data = {}) {
  if (["home","world"].includes(document.body.dataset.page)) {
    data = { ...data, playing:true, materialVersion:gameMaterial?.version };
  }
  if (window.MODE === "Local") {
    const delay = Number(localStorage.getItem("delay"));
    if (delay)
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(delay, 45000)),
      );
    if (localStorage.getItem("fail") === "1") throw Error("模擬網路失敗");
  }
  if (
    window.MODE !== "Local" &&
    !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(
      window.GAME_API,
    )
  )
    throw Error("請先設定 config.js 的 Apps Script 網址");
  const token = sessionStorage.getItem("kotonoha.sid") || "";
  if (action === "buy") data.requestId ??= crypto.randomUUID();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const r = await fetch(window.GAME_API, {
      signal: controller.signal,
      method: "POST",
      redirect: "follow",
      credentials: "omit",
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ action, data: productImages.size ? { ...data, knownImages: [...productImages.keys()] } : data, token }),
    });
    const v = await r.json();
    if (v.error) throw Error(v.error);
    if (v.materialVersion) {
      if (v.lessons) gameMaterial = {version:v.materialVersion, lessons:v.lessons};
      else if (gameMaterial?.version === v.materialVersion) v.lessons = gameMaterial.lessons;
    }
    if (v.token) {
      sessionStorage.setItem("kotonoha.sid", v.token);
      delete v.token;
    }
    if (action === "logout") {
      sessionStorage.removeItem("kotonoha.sid");
      sessionStorage.removeItem("nihongo.v34.cache");
      sessionStorage.removeItem("nihongo.arrival");
      window.gameVerified = false;
    } else if (v.name && Array.isArray(v.items)) {
      for (const i of v.items) {
        if (!i[9]) continue;
        if (String(i[8]).startsWith("data:image/webp;base64,")) productImages.set(i[9], i[8]);
        else if (!i[8] && productImages.has(i[9])) i[8] = productImages.get(i[9]);
      }
      window.gameVerified = true;
      try {
        sessionStorage.setItem(
          "nihongo.v34.cache",
          JSON.stringify({
            token: sessionStorage.getItem("kotonoha.sid"),
            at: Date.now(),
            state: v,
          }),
        );
        if (["login","register"].includes(action) && v.liveLayout) sessionStorage.setItem("nihongo.arrival", String(Date.now()));
      } catch {}
    }
    return v;
  } catch (e) {
    if (e.name === "AbortError")
      throw Error("連線逾時，請先重新整理確認資料再重試");
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
