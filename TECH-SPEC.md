## V34.1 本機候選版 · 2026-12-14
build.cjs 合併 GameData 後接 Kana 再接 GameRules。玩家新增 kanaExtra 與 kanaBeforePass，由 Rows.gs extra 保存。中途試卷保留，重開新試卷才用新版比例。

# 技術與資料契約
- website/index.html、game.html 載入 config → cloud → bounds、各視圖及 app → movement、companions、scenes、layout。app.js 以 S 保存伺服器回應，page、overlay 控制場景。admin.html 由 admin.js 與 management.js 操作。雲端失敗顯示錯誤。sessionStorage 的 sid 與兩分鐘快取只用於顯示和工作階段。localStorage 的 route8 依名稱保存路線。
- cloudApi 以 POST 傳 action、data、token。Local 由 local.cjs 在回送介面執行同一合併碼，請求使用快照副本，成功才替換 .local.json。Test 和 Production 使用不同 /exec。build.cjs 將共用 bounds.js 及 apps-script 模組合併，勿手改 deploy。
- Code.gs doPost → loadAll → initializeCatalog → Actions.gs dispatch → persist。HMAC 沿用既有 salt、PASSWORD_PEPPER，24 小時工作階段，管理動作檢查身分，停用及重設撤銷工作階段。購買序號每人保留 50 個，答題核對目前 ID。設定預設值在 Management.gs，伺服器覆寫存 Meta。後台操作保留最近百筆，勿用作完整安全稽核。
- V32 六表 Players、Products、Questions、Meta、Sessions、Layouts 為每列一段 JSON。V33_ROWS=1 時保留 V33_ 前綴。Rows.gs schemas 是欄位來源。Players 主鍵 name，PlayerAuth 同名存 salt 和雜湊，Inventory 與 PlayerFurniture 用 owner+uid，PlayerPets 用 owner+index，Products 與 Questions 用 id，Meta 和 Layouts 用 key，Sessions 用 token。詳表見 docs/SCHEMA.md。
- Migration.gs 的 migrateV34 只接受 V34_COPY_ID 和目標相符的資料庫，舊表唯讀，先檢查再逐列比對。V33 已有表重跑時只檢查。失敗不切換旗標。模擬器不能驗證 Google 配額、字串轉型、實際權限或同時寫入。
