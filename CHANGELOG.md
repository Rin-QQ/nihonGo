## Apps Script 相容性與答題快取 · 2026-12-14
Management.gs manage 改用明確初始化，build.cjs 擋下三種邏輯賦值並略過相同內容。app.js act、movement.js tick 支援村民收尾時行走。preview.js 快取已批改答案及解析，Deck.gs、GameRules.gs 與 Actions.gs 核對題序和連擊。取消處理中提示。Pages 新增前端路徑觸發。

## 對話、戰鬥與管理員測試 · 2026-12-14
website/preview.js 新增對話及戰鬥局部預覽，Actions.gs dispatch、resolveAnswer 逐筆核驗整批。管理員免學習門檻測試，保留領養與持有條件。layout.js 金幣欄顯示 SSB，延遲提示移至 notice。Code.gs loadAll、persist 及 Rows.gs writeRows 減少重讀。

## Pages 登入入口檢查 · 2026-12-14
Pages 手動發布流程加入 tests/pages.cjs，檢查登入表單、相對路徑、前端語法及 API 設定。移除上架手冊中指向儲存庫根目錄的舊步驟。

## 本機開發與 GitHub Pages · 2026-12-14
依使用者要求啟動現有 local.cjs，新增 .github/workflows/pages.yml 供手動發布 website。遊戲函式與後端設定維持原狀。

## V34.18 本機候選版 · 2026-12-14
玩家要求左行寵物在右側，主角遇家具自動左右繞開。website/companions.js travelPetTick、runtime.css 讓隊伍從背後換邊。website/movement.js 的 furnitureBlocks、prepareRoom、walkAround、slideAroundFurniture 依腳底防碰撞，沙發後方禁入，重疊時找空位。 local.cjs 隔離測試快照改用 UUID，避免重用程序編號。

## V34.17 本機候選版 · 2026-12-14
玩家回報小怪不刷新。website/app.js 的 loadRoute、refreshMonstersAt 修復舊路線永久跳過與無效生成座標。website/movement.js 到達不同事件點才恢復已打贏或逃離的小怪，重訪村民從首句開始。

## V34.16 本機候選版 · 2026-12-14
依玩家截圖要求，BOSS 獨立基礎獎勵預設 1000 SSB。website/management.js 可分別調整三種獎勵。website/battle.js 按鈕顯示（＋100）、（＋150）並說明打跑怪物可獲得 SSB。

## V34.15 本機候選版 · 2026-12-14
依玩家要求，菁英怪勝利基礎獎勵預設 150 SSB，沿用出戰加成。管理員 → 數值與紀錄 → 菁英怪基礎獎勵 SSB，可獨立調整。

## V34.14 本機候選版 · 2026-12-14
依玩家最新要求，website/companions.js petDestination 移除家具避讓，depthSort 保持寵物在普通家具前，stablePetLayers 只在腳底次序反轉且已分離時交換。website/bounds.js 寵物預設水平 7–83%、垂直 64–96%，受牆腳和體型限制。

## V34.13 本機候選版 · 2026-12-14
依玩家最新要求，website/companions.js stablePetLayers 在寵物重疊時沿用相對順序，分開後恢復腳底排序。website/bag.js bagView、app.js paginate、runtime.css 改為道具及家具與寵物服裝兩頁，分類內直向捲動。

## V34.12 本機候選版 · 2026-12-14
依玩家沙發遮住熊的截圖，website/companions.js petObstacles、petSpaceFree、planPetWalk 檢查家具外框及整段路線，保留地毯通行。編輯後若站位重疊，改到附近空位，無空位由 depthSort 暫置前景。

## V34.11 本機候選版 · 2026-12-14
依玩家兩張小屋截圖，website/movement.js walkingPoint 將人物及寵物行走後界移到踢腳板下方。website/companions.js depthSort 依腳底與家具底端水平線排序，越靠下越靠前。

## V34.10 本機候選版 · 2026-12-14
使用者回報進屋靜止時人物消失。website/layout.js animate 先畫原影格，確認高清圖集 complete 與尺寸後才切換，避免提前快取空白站姿。

## V34.9 本機候選版 · 2026-12-14
依使用者題庫管理截圖，website/admin.js questionCourses 將假名、濁音、半濁音及拗音合併為一個「假名」選項。只調整自訂題表單，教學補充及唯讀教材仍逐課。

## V34.8 本機候選版 · 2026-12-14
依使用者要求加入小熊（くま），apps-script/Actions.gs adopt、GameRules.gs initializeCatalog、website/app.js、pets.js、companions.js 支援幼熊、成熊、森林披風。圖片參考/寵物 的原圖用於五種寵物靜態圖，雞鴨兔成年動作重新分格。

## V34.7 本機候選版 · 2026-12-14
依玩家回報，apps-script/Kana.gs repairKanaGaps 在 Actions.gs dispatch 修補未答舊卷的同行干擾字。website/app.js 重新挑戰需確認，保留畢業資格。learn.js 與 runtime.css 使用獨立名牌。使用者肯定目前對話內容，維持原文。

## V34.6 本機候選版 · 2026-12-14
依使用者回饋與兩張截圖，website/movement.js advanceWalk 限制連續換腳約 480–600 毫秒，stride.js stridePose 減少快速換姿勢。lessons.js 補足 12 組情境，N5 對話以三至五句為原則。battle.js battleView 和 runtime.css 讓解析與選項共用固定高度，逃跑保持左側。

## V34.5 本機候選版 · 2026-12-14
依使用者要求，website/movement.js furnitureHeight 固定以原預設 y=82 計算，app.js 拖曳只改座標。advanceWalk 依位移控制步態，website/stride.js stridePose 用兩側全身原畫交替，layout.js animate 繪製。

## V34.4 本機候選版 · 2026-12-14
依使用者回報，website/furnishing.js saveFurnitureStyle 核對同一件家具的角度與大小。未存成功時保留當前預覽並可重試。website/layout.js animate 採用 560 × 768 透明影格，450 毫秒步態循環，載入時沿用原圖。

## V34.3 本機候選版 · 2026-12-14
依 2026-12-14 使用者截圖與追加要求，保留同種重複領養。早餐使用過去式「我吃了白飯和雞蛋」，麵包問句有回答。依情境收尾，逐句交替，不限三句。填空干擾項取其他行同母音；拗音選項區分清濁。家具可逐件旋轉、縮放、還原，固定時禁改。
修正鍵盤出門停止更新及未結戰鬥阻擋小屋走路動畫。

## V34.2 本機候選版 · 2026-12-14
依 2026-12-14 使用者最新要求與兩張對話截圖，覆蓋舊版四類平均配額。50 題含清音 30、濁音 8、半濁音 4、拗音 8。平片各 25、45 題通過。看假名選拼音及反向各 22，交替穿插 6 題清音行序填空。通關立即進入 N5，小怪取詞義題，每次村民教學一個情境。
放大對話及頭頂文字，新增本機單帳號密碼救援。

## V34.1 本機候選版 · 2026-12-14
地毯改依牆線定位。上方家具工具列固定欄位，選取後拖曳。快速操作消除常駐提示。新增免修考試、同類選項、假名複習、說話者氣泡與逐句追問。更新 build.cjs 與部署產物。

# 變更紀錄
## V34 本機候選版 · 2026-12-14
- 自 V33 副本格式化、拆分視圖與移動模組。三入口與同頁切換，修正快取早於模組啟動、彈窗 class 插值和編輯第零課回填。
- 共用後端加入題池輪替、規則與預設還原、帳號停用恢復、密碼重設、題庫匯入與 BOSS 編輯、教學補充、最近操作及購買去重。增加五段自編情境。
- 背包放置、固定解除、地毯與寵物獨立邊界、場景編輯。新增 Windows 啟動、重設、建置、模擬遷移與 Chrome 回歸工具。
- 保留 V33 素材與十表結構，未上線。實測見 TEST-REPORT，缺項見 KNOWN-ISSUES。

## 2026-12-14 冒險與家具選取

五十音按行分段、冒險預備題組、村民背景存檔時可繼續走向小怪、最後一擊立即提示。移除選取家具的黃色虛線。上線時先更新 Apps Script，再發布 Pages。

## 2026-12-14 核心 UML

新增核心 UML、三倍解析度 PNG、SVG、PlantUML 及離線索引。

## 2026-12-15 飼料與商品圖片

小閃商店優先顯示飼料。管理後台新增商品可上傳圖片、預覽或沿用既有圖片，修正商品 ID 欄位遮蔽表單 id 造成誤送 adminQuestion。

## 2026-12-15 商店即時回饋

商店依道具、寵物用品、家具、服裝排列，飼料在寵物用品第一格。購買按鈕立即回饋，允許連續下單。

## 2026-12-16 冒險與成長

左上角色圖同步、五十音與 BOSS 批次預覽、脫離戰鬥立即走動、里程定位、按人清除學習、12 堂自編 N5 情境與角色重逢、餵食成長預覽、家具暫時下架。操作見 docs/JOURNEY.md。


## 2026-12-16 小屋、足跡與 N5 首領

小屋優先載入並重用背景，寵物影格按需下載。足跡可捲動，五十音與題庫按行整理。N5 首領新增 40 題，挑戰期間顯示登場動畫。


## 2026-12-16 複習路線、戰鬥視野與飼料連購

小屋分層顯示、角色頭像置中、答題時角色與怪物移到上方。定位後依已學課程重遇村民，學完向前探索只新增怪物。飼料連購合併成批次訂單。


## 2026-12-16 戰鬥小框

答題框上方改用有地面與腳底陰影的小戰鬥框，撤下直接抬高角色的樣式。


## 2026-12-16 旅程與主題練習

登入沿用成功驗證回應，登出在 V33 分表模式只更新工作階段。加入小狗轉場、三分鐘原地重生、N5 情境輪替與主題練習、階梯式首領選單、擊倒與勝利提示、同類物品堆疊。


## 2026-12-16 玩家回饋與步態調整

前後步態交替，換角與出售即時回饋，單買顯示已購買，連買附數量。註冊改用いらっしゃいませ，五十音滿分標明全部正確，小怪勝利留在題框。N5 的對話、赴約、角色、讀音與選項一起更新。


## 2026-12-16 玩家回報重挑、步態、出場與小屋改名

五十音重挑回說明頁，小怪等題顯示驚嘆號，小屋名先顯示再儲存。完整原畫換腳，調整男角側走及停步鏡頭。
