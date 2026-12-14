## V34.8 本機候選版 · 2026-12-14
tests/pet-atlas.cjs 在原工作區使用 ../圖片參考/寵物 及 website/assets/petsheet-bear.png 匯出透明影格。安裝包已有匯出結果，遊玩不需要執行。

## V34.5 本機候選版 · 2026-12-14
執行 node tests/browser.cjs 會由 tests/stride.cjs 輸出 walk-0.png 及 walk-1.png。實際遊戲從原有高清圖集依 stridePose 取樣。

## V34.4 本機候選版 · 2026-12-14
PowerShell 設 $env:BUILD_ATLAS="1" 後執行 node tests/browser.cjs 可用 tests/atlas.cjs 重建兩張 hero-hd 圖集。

## V34.3 本機候選版 · 2026-12-14
website/movement.js tick 先排下一幀，避免角色從木門切換後停止更新。layout.js animate 將戰鬥及對話限制限於戶外。apps-script/Kana.gs choiceRows 只在半濁拗音不足四個時補同母音清拗音。website/furnishing.js 預覽後送出，Actions.gs transformFurniture 驗權並存入 Inventory.extra，保留底端定位與移動範圍。

## V34.1 本機候選版 · 2026-12-14
地毯調整 website/bounds.js rugAnchor 與 zoneDefaults，重新 build 並拖到後牆重登。家具選取見 furnishing.js，假名分配見 apps-script/Kana.gs graduationQuestions，氣泡見 learn.js lessonTurn，台詞見 lessons.js。執行 npm test 及 npm run browser。

# 修改對照表
以下檔名預設位於 website。後端標記 gs 的檔案在 apps-script。範例只供副本測試，修改玩法需先核對規格。

|目的|檔案、函式、設定與例子|影響及測試|
|---|---|---|
|地毯位置、範圍|movement.js rugPoint、bounds.js zoneDefaults、Actions.gs dispatch place，編輯 home:rug-bounds 的 sx 為 7|拖曳四角後重登，檢查 70% 寬；既有位置不主動改寫|
|家具大小與固定|movement.js furnitureHeight、style.css .rug-furniture、app.js render、Actions.gs lockFurniture；試調一種家具比例|檢查腳底、層次、固定後拒拖和收回|
|角色速度|movement.js tick、Management.gs rules.speed，後台設 90|走到門及戶外，確認攝影機|
|寵物範圍與服裝|companions.js petTick、catFrame、petRatio、bounds.js home:pet-bounds；試縮 sx，檢查 petwear-0|測幼體成年及不同方向，對位不可改活動界線|
|血量傷害|Management.gs defaultRules、Actions.gs dispatch，副本小怪 HP 110 或 damage 25|重開戰鬥測連擊與金幣，還原預設|
|題庫與教學|GameData.gs graduationQuestions、GameRules.gs activeBank、Deck.gs availableQuestions、lessons.js lessonDialogue。附加課程勿插入舊索引|測四選一、答錯解析、耗盡重排和舊進度|
|商品價格|admin.js render 與 Actions.gs adminUpdateProduct；試改一件價格|確認新交易及售價仍依購入成本|
|按鈕與登入|index.html #auth，runtime.css button，app.js submit；試改按鈕 padding|檢查登入與焦點、重複送出|
|背景|app.js render 的 assets/room、style.css .landscape；先在副本換同尺寸圖|檢查木門與地板投影|
|後台|management.js managementPanel、Management.gs manage；增加欄位先定義驗證|兩種角色分別測准許及拒絕|
|API|cloud.js cloudApi、Code.gs doPost、Actions.gs dispatch；以 state 測試|驗證逾時、資料最小化和錯誤訊息|
|資料庫|Rows.gs schemas、rowsFrom、restoreRows、Migration.gs verifyRows；先測新增選填欄位的往返|執行 npm test，另用授權副本查核|

本機雙擊 START-LOCAL.bat，前端儲存後自動刷新。後端修改後重啟。還原程式從交付包解至另一目錄，保留本機 .local.json 備份。正式回復參照 README，避免舊程式寫新表。
