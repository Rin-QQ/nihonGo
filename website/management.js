// 後台工具只顯示伺服器提供的管理資料。
function managementPanel() {
  const panel = $("#panel");
  if (tab === "accounts") {
    panel.insertAdjacentHTML(
      "afterbegin",
      S.accounts
        .map(
          (u) =>
            `<section><strong>${E(u.name)}</strong> · ${u.coins} SSB · ${u.gems} 寶石 · 進度 ${u.learned} ${!u.admin || u.name === S.name ? `<button data-manage="adminClearStudy" data-name="${E(u.name)}">清除學習進度</button>` : ""} ${u.admin ? "管理員" : `<button data-manage="${u.disabled ? "adminEnable" : "adminDisable"}" data-name="${E(u.name)}">${u.disabled ? "恢復" : "停用"}</button><button data-manage="adminReset" data-name="${E(u.name)}">重設密碼</button>`}</section>`,
        )
        .join(""),
    );
  }
  if (tab === "questions") {
    panel.insertAdjacentHTML(
      "afterbegin",
      "<details><summary>教學補充</summary>" +
        S.lessons
          .map(
            (l, i) =>
              `<button data-manage="adminLesson" data-index="${i}">${E(l.title)}</button>`,
          )
          .join("") +
        "</details><details><summary>正式 BOSS 題庫</summary>" +
        Object.entries(S.bank)
          .map(([level, rows]) =>
            rows
              .map(
                (row, i) =>
                  `<button data-manage="adminBoss" data-level="${level}" data-index="${i}">${level} · ${E(row[0])}</button>`,
              )
              .join(""),
          )
          .join("") +
        "</details>",
    );

    panel.insertAdjacentHTML(
      "afterbegin",
      '<button data-manage="adminImport">批次匯入 JSON</button>' +
        S.extra
          .map(
            (q) =>
              `<button data-manage="adminToggleQuestion" data-id="${E(q.id)}">${q.disabled ? "啟用" : "停用"} · ${E(q.prompt)}</button>`,
          )
          .join(""),
    );
  }
  if (tab === "rules") {
    const labels = {
      normal: "小怪 HP",
      elite: "菁英怪 HP",
      boss: "BOSS HP",
      damage: "基礎傷害",
      reward: "小怪基礎獎勵 SSB",
      bossReward: "BOSS 基礎獎勵 SSB",
      eliteReward: "菁英怪基礎獎勵 SSB",
      daily: "每日登入 SSB",
      sale: "出售 %",
      growth: "成長餵食次數",
      bonus: "寵物加成 %",
      triple: "三連擊 %",
      five: "五連擊 %",
      speed: "移動速度 %",
    };
    panel.innerHTML =
      "<h2>戰鬥設定</h2>" +
      Object.entries(S.rules)
        .map(
          ([key, v]) =>
            `<label>${labels[key]}<input type="number" data-rule="${key}" value="${v}"></label>`,
        )
        .join("") +
      '<button data-manage="adminRules">套用設定</button><button data-manage="adminDefaults">還原預設</button><h2>最近 100 筆管理操作（UTC）</h2>' +
      S.audit
        .map(
          (r) =>
            `<p>${E([r.at, r.actor, r.action, r.target, r.kind, r.delta, JSON.stringify(r.settings)].join(" "))}</p>`,
        )
        .join("");
  }
}
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-manage]");
  if (!button || pending) return;
  const { manage, name, id } = button.dataset;
  const data = { name, id };
  try {
    if (manage === "adminClearStudy") {
      data.confirmName = prompt("清除「" + name + "」的教材、考試、戰鬥及路線進度，重設階段門檻。保留勝場紀錄、金幣、物品與寵物。請輸入完整帳號確認。");
      if (data.confirmName === null) return;
      if (data.confirmName !== name) throw Error("帳號不符，未清除");
    }
    if (manage === "adminLesson") {
      data.index = Number(button.dataset.index);
      data.note = prompt("教材補充", S.lessons[data.index].note);
      if (data.note === null) return;
    }
    if (manage === "adminBoss") {
      data.index = Number(button.dataset.index);
      data.level = button.dataset.level;
      const row = prompt(
        "題目、正解、三個干擾選項、解析",
        JSON.stringify(S.bank[data.level][data.index]),
      );
      if (!row) return;
      data.row = JSON.parse(row);
    }
    if (manage === "adminImport")
      data.rows = JSON.parse(prompt("貼上題目 JSON 陣列"));
    if (manage === "adminRules")
      document
        .querySelectorAll("[data-rule]")
        .forEach((el) => (data[el.dataset.rule] = Number(el.value)));
    if (!confirm("確定執行 " + button.textContent + " " + (name || "") + "？"))
      return;
    if (manage === "adminReset") {
      const dialog = document.createElement("dialog");
      dialog.innerHTML =
        '<form method="dialog"><label>新密碼<input type="password" minlength="8" maxlength="128" required></label><button value="ok">確定</button></form>';
      document.body.append(dialog);
      dialog.querySelector("form").onsubmit = (e) => e.stopPropagation();
      dialog.showModal();
      await new Promise((resolve) => (dialog.onclose = resolve));
      data.password = dialog.querySelector("input").value;
      dialog.remove();
      if (dialog.returnValue !== "ok") return;
    }
    S = await api(manage, data);
    render();
    status("操作成功");
  } catch (error) {
    status(error.message, true);
  }
});
