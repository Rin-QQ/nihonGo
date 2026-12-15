"use strict";
const $ = (s) => document.querySelector(s),
  E = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
let S,
  tab = "products",
  filter = "",
  pending = false;
async function api(a, b = {}) {
  if (pending) throw Error("操作未送出，請勿重複提交");
  pending = true;
  status("");
  try {
    return await cloudApi(a, b);
  } finally {
    pending = false;
  }
}
function status(msg, error = false) {
  $("#status").textContent = msg;
  $("#status").classList.toggle("error", error);
}
// 題庫表單只合併顯示分類，教材與玩家解鎖仍使用原本的課號。
function isKanaCourse(lesson) {
  return (
    !!lesson &&
    (Array.isArray(lesson.origins) ||
      /^(假名|濁音|半濁音|拗音)\s/.test(lesson.title))
  );
}
function courseList(renderLesson) {
  const rows = courseRows(S.lessons);
  const kana = rows.filter(row => row.kana).map(row =>
    '<details><summary>' + E(row.label) + '</summary>' +
    row.indices.map(i => renderLesson(S.lessons[i], i)).join("") + '</details>');
  return '<details><summary>五十音</summary>' + kana.join("") + '</details>' +
    rows.filter(row => !row.kana).map(({indices:[i]}) => renderLesson(S.lessons[i], i)).join("");
}
function questionCourses() {
  return (
    '<option value="kana">假名</option>' +
    '<optgroup label="五十音">' + courseRows(S.lessons).filter(row => row.kana)
      .map(row => '<option value="row:'+row.indices[0]+'">'+E(row.label)+'</option>').join("") +
    '</optgroup>' +
    S.lessons
      .map((l, i) =>
        isKanaCourse(l) ? "" : `<option value="${i}">${E(l.title)}</option>`,
      )
      .join("")
  );
}
function questionLesson(data, editId) {
  if (String(data.lesson).startsWith("row:")) {
    const start = Number(data.lesson.slice(4));
    const row = courseRows(S.lessons).find(row => row.indices[0] === start);
    const previous = S.extra.find(q => q.id === editId)?.lesson;
    if (row.indices.includes(previous)) return previous;
    return row.indices.find(i => S.lessons[i].pairs.some(([glyph]) =>
      data.prompt.includes("「" + glyph + "」"))) ?? start;
  }
  if (data.lesson !== "kana") return Number(data.lesson);
  const old = S.extra.find((q) => q.id === editId);
  if (old && isKanaCourse(S.lessons[old.lesson])) return old.lesson;
  // 新題優先依明確標出的假名歸課，其餘沿用原表單預設的第一課。
  const prompt = data.prompt.trim();
  const target = prompt.match(/「([^」]+)」/)?.[1] || prompt;
  for (const value of [target, data.answer.trim()]) {
    const index = S.lessons.findIndex(
      (l) => isKanaCourse(l) && l.pairs.some(([kana]) => kana === value),
    );
    if (index >= 0) return index;
  }
  return S.lessons.findIndex(isKanaCourse);
}
function render() {
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  const p = $("#panel");
  if (tab === "products") {
    p.innerHTML = `<h2>商品價格及產品說明</h2><details><summary>新增商品</summary><form id="newProduct"><label>商品 ID<input name="id" required pattern="[a-z0-9_-]+"></label><label>名稱<input name="name" required maxlength="80"></label><label>價格<input name="price" type="number" min="0" step="1" required></label><label>分類<select name="category">${["家具", "寵物用品", "服裝", "道具"].map((c) => `<option>${c}</option>`).join("")}</select></label><label>上傳商品圖片（選填，PNG、JPG 或 WebP，最多 2 MB）<input name="image" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <img hidden alt="商品圖片預覽" width="112" height="112" style="object-fit:contain">
      <small>選圖後優先使用上傳圖片，會自動縮小。未選圖時沿用同類商品圖片。</small><label>沿用同類商品圖片<select name="source">${S.items
      .filter((i) => !i[6])
      .map(
        (i) => `<option value="${E(i[0])}">${E(i[3] + " / " + i[1])}</option>`,
      )
      .join(
        "",
      )}</select></label><label>說明<textarea name="description" maxlength="500"></textarea></label><button type="submit">新增商品</button></form></details><input id="filter" placeholder="搜尋商品名稱、分類或已下架" value="${E(filter)}"><div class="products">${S.items.map((i) => `<article data-search="${E(i[1] + " " + i[3] + (i[7] ? " 已下架" : " 上架中"))}"><img src="${E(productSrc(i[8] || "item-" + i[0]))}" alt="${E(i[1])}"><h3>${E(i[1])}</h3><small>${E(i[3])} · ${E(i[0])} · <strong>${i[7] ? "已下架（玩家商店隱藏）" : "上架中"}</strong></small><form data-item="${E(i[0])}"><label>售價（SSB）<input name="price" type="number" min="0" step="1" required value="${i[2]}"></label><label>產品說明<textarea name="description" maxlength="500">${E(i[5] || "")}</textarea></label><button type="submit">儲存</button><small class="saved">目前售價：${i[2]} SSB</small></form><button data-product-toggle="${E(i[0])}" data-restore="${i[7] ? 1 : 0}">${i[7] ? "恢復上架" : "暫時下架"}</button></article>`).join("")}</div>`;
    applyFilter();
  } else if (tab === "accounts") {
    p.innerHTML = `<h2>帳號管理</h2><form id="adjust"><label>玩家<select name="name">${S.users.map((n) => `<option>${E(n)}</option>`).join("")}</select></label><label>項目<select name="kind"><option value="coins">金幣</option><option value="gems">寶石</option>${S.items.map((i) => `<option value="${E(i[0])}">${E(i[1])}</option>`).join("")}</select></label><label>增減數量（負數為扣除）<input type="number" name="delta" required step="1"></label><button type="submit">確認增減</button></form><section><form id="create"><label>帳號<input name="name" required minlength="2" maxlength="24"></label><label>初始密碼<input name="password" type="password" required minlength="8"></label><button type="submit">新增帳號</button></form></section>${S.users.map((n) => `<article class="row"><b>${E(n)}</b><button data-user="${E(n)}" ${n === S.name ? "disabled" : ""}>刪除帳號</button></article>`).join("")}`;
  } else {
    p.innerHTML = `<h2>題庫管理</h2><section><form id="question"><label>課程<select name="lesson">${questionCourses()}</select></label><label>題目<input name="prompt" required maxlength="160"></label>${["answer", "option2", "option3", "option4"].map((n, i) => `<label>${i ? "干擾選項 " + i : "正確答案"}<input name="${n}" required maxlength="80"></label>`).join("")}<label>解析<textarea name="explanation" maxlength="240"></textarea></label><button type="submit">新增題目</button></form></section><h3>自訂題目</h3>${S.extra.map((q) => `<article><b>${E(q.prompt)}</b><p>答案：${E(q.answer)}｜${E(q.options.join("、"))}</p><p>${E(q.explanation)}</p><button data-edit-question="${E(q.id)}">修改題目</button><button data-question="${E(q.id)}">刪除題目</button></article>`).join("")}<h3>內建課程題庫（唯讀）</h3>${courseList((l) => `<details><summary>${E(l.title)}</summary>${l.pairs.map((x) => `<p>${E(x[0])} — ${E(x[1])}</p>`).join("")}</details>`)}`;
  }
  managementPanel();
}
function applyFilter() {
  document
    .querySelectorAll("[data-search]")
    .forEach((x) => (x.hidden = !x.dataset.search.includes(filter)));
}
document.addEventListener("input", (e) => {
  if (e.target.id === "filter") {
    filter = e.target.value;
    applyFilter();
  }
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  try {
    if (!S) return;
    if (b.dataset.tab) {
      tab = b.dataset.tab;
      render();
      return;
    }
    if (b.id === "logout") {
      const effect = showPassage(true);
      try { await api("logout"); } catch (err) { effect.remove(); throw err; }
      location.href = "index.html";
      return;
    }
    if (b.dataset.productToggle) {
      const restoring = b.dataset.restore === "1";
      const label = b.closest("article").querySelector("h3").textContent;
      if (!confirm(restoring ? "重新上架「" + label + "」？" :
          "暫時隱藏「" + label + "」？已購商品、家具位置與後台紀錄都會保留。")) return;
      S = await api(
        b.dataset.restore === "1" ? "adminRestoreItem" : "adminDeleteItem",
        { id: b.dataset.productToggle },
      );
      render();
      status(label + (restoring ? " 已恢復上架" : " 已從玩家商店隱藏"));
      return;
    }
    if (b.dataset.editQuestion) {
      let q = S.extra.find((x) => x.id === b.dataset.editQuestion),
        f = $("#question");
      f.dataset.edit = q.id;
      for (const [k, v] of Object.entries({
        lesson: isKanaCourse(S.lessons[q.lesson]) ? "row:" + courseRows(S.lessons).find(row => row.indices.includes(Number(q.lesson))).indices[0] : q.lesson,
        prompt: q.prompt,
        answer: q.answer,
        option2: q.options.filter((x) => x !== q.answer)[0],
        option3: q.options.filter((x) => x !== q.answer)[1],
        option4: q.options.filter((x) => x !== q.answer)[2],
        explanation: q.explanation,
      }))
        f.elements[k].value = v ?? "";
      f.querySelector("button").textContent = "儲存修改";
      f.scrollIntoView();
      return;
    }
    if (b.dataset.user || b.dataset.question) {
      if (
        !confirm(
          b.dataset.user
            ? "永久刪除 " +
                b.dataset.user +
                " 的帳號、背包、寵物、小屋及進度，並撤銷登入？"
            : "確定刪除題目？",
        )
      )
        return;
      S = await api(
        b.dataset.user ? "adminDeleteUser" : "adminDeleteQuestion",
        b.dataset.user ? { name: b.dataset.user } : { id: b.dataset.question },
      );
      render();
      status("已刪除");
    }
  } catch (err) {
    status(err.message, true);
  }
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target,
    b = Object.fromEntries(new FormData(f)),
    button = f.querySelector("button[type=submit]");
  button.disabled = true;
  try {
    if (f.id === "adjust") {
      if (
        !confirm("確認調整 " + b.name + " 的 " + b.kind + " " + b.delta + "？")
      )
        return;
      b.delta = Number(b.delta);
      S = await api("adminAdjust", b);
      render();
      status("玩家資料已更新");
    } else if (f.matches("#newProduct")) {
      b.price = Number(b.price);
      if (f.elements.image.files.length) {
        b.image = await productThumbnail(b.image);
        delete b.source;
      } else delete b.image;
      S = await api("adminCreateItem", b);
      render();
      status("商品已新增");
    } else if (f.dataset.item) {
      const id = f.dataset.item,
        price = Number(b.price);
      await api("adminUpdateProduct", {
        id,
        price,
        description: b.description,
      });
      const v = await api("state"),
        saved = v.items.find((i) => i[0] === id);
      if (!saved || saved[2] !== price || (saved[5] || "") !== b.description)
        throw Error("儲存後讀回資料不一致");
      S = v;
      f.querySelector(".saved").textContent =
        "已儲存並確認：" + saved[2] + " SSB";
      status(saved[1] + " 已儲存");
    } else {
      if (f.id === "question") b.lesson = questionLesson(b, f.dataset.edit);
      if (f.dataset.edit) b.id = f.dataset.edit;
      S = await api(
        f.id === "create"
          ? "adminCreateUser"
          : f.dataset.edit
            ? "adminEditQuestion"
            : "adminQuestion",
        b,
      );
      render();
      status("已儲存");
    }
  } catch (err) {
    status(err.message, true);
  } finally {
    button.disabled = false;
  }
});
async function productThumbnail(file) {
  if (!["image/png","image/jpeg","image/webp"].includes(file.type) || file.size > 2000000)
    throw Error("請選擇 2 MB 內的 PNG、JPG 或 WebP 圖片");
  const bitmap = await createImageBitmap(file).catch(() => { throw Error("圖片無法讀取，請重新選圖"); });
  try {
    const canvas = document.createElement("canvas");
    for (const size of [384, 288, 224, 160, 112]) {
      const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const src = canvas.toDataURL("image/webp", 0.84);
      if (src.startsWith("data:image/webp;base64,") && src.length <= 32000) return src;
    }
    throw Error("無法壓縮圖片，請改用較小的圖片或支援 WebP 的瀏覽器");
  } finally { bitmap.close(); }
}
document.addEventListener("change", async e => {
  if (!e.target.matches("#newProduct [name=image]")) return;
  const input = e.target, f = input.form, file = input.files[0], img = f.querySelector("img");
  img.hidden = true;
  f.elements.source.disabled = !!file;
  status("");
  if (!file) return;
  try {
    const src = await productThumbnail(file);
    if (input.files[0] !== file) return;
    img.src = src;
    img.hidden = false;
  } catch (err) {
    if (input.files[0] === file) status(err.message, true);
  }
});
api("state")
  .then((v) => {
    if (!v.admin) throw Error("無管理權限");
    S = v;
    render();
    status("已連線");
  })
  .catch((e) => status(e.message, true));
