## Apps Script 相容性與答題快取 · 2026-12-14
依玩家截圖修復 Apps Script 舊合併檔 2061、2080 行邏輯賦值，持續採保守 V8 語法。只改既有模組。使用者自行 push 到 main 且 website 改變即由 Actions 發布 Pages，Apps Script 仍須另確認。

## 對話、戰鬥與管理員測試 · 2026-12-14
依使用者最新要求，局部開發、不產 ZIP。村民、打怪、SSB 與管理員解鎖已在本機修改，見 docs/ACCEPTANCE.md 和 docs/PERFORMANCE.md。未發布。後續逐項追蹤，遵守 AGENTS.md 七項回報。

## Pages 登入入口檢查 · 2026-12-14
使用者自行以 GitHub Desktop 上傳。2026-12-14 查到公開根頁顯示 README，登入頁位於 /nihonGo/website/。應將 website 內容直接發布在 /nihonGo/，不搬動原始碼。

## 本機開發與 GitHub Pages · 2026-12-14
依使用者最新指示，正式開發根目錄為 GitHub/nihonGo，沿用原 Git 設定。V34 與歷史封裝僅供比對。保護原始素材，推送、發布及正式資料庫變更均須事先確認。本機啟動與 Pages 流程見 RELEASE.md。

## V34.18 本機候選版 · 2026-12-14
玩家要求左行寵物在右側，主角遇家具自動左右繞開。website/companions.js travelPetTick、runtime.css 讓隊伍從背後換邊。website/movement.js 的 furnitureBlocks、prepareRoom、walkAround、slideAroundFurniture 依腳底防碰撞，沙發後方禁入，重疊時找空位。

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
website/movement.js tick 先排下一幀，避免角色從木門切換後停止更新。layout.js animate 將戰鬥及對話限制限於戶外。apps-script/Kana.gs choiceRows 只在半濁拗音不足四個時補同母音清拗音。website/furnishing.js 預覽後送出，Actions.gs transformFurniture 驗權並存入 Inventory.extra，保留底端定位與移動範圍。

## V34.2 本機候選版 · 2026-12-14
依 2026-12-14 使用者最新要求與兩張對話截圖，覆蓋舊版四類平均配額。50 題含清音 30、濁音 8、半濁音 4、拗音 8。平片各 25、45 題通過。看假名選拼音及反向各 22，交替穿插 6 題清音行序填空。通關立即進入 N5，小怪取詞義題，每次村民教學一個情境。
apps-script/Kana.gs graduationQuestions 避開同音反選，多數題留給清音，半濁音僅五組故取四題。例「あい（ ）えお」填う。GameRules.gs question 和 Deck.gs availableQuestions 共用通關題庫，尚未上第一課先用問候語。website/app.js 完成一段就結束，舊假名教學仍每次最多五組。runtime.css 對話框高度 36–51dvh。
本機帳號 manager，可用 RECOVER-MANAGER.bat 離線單獨重設。

## V34.1 本機候選版 · 2026-12-14
依 2026-12-14 使用者六項修改與截圖 1–6，取代 REQUIREMENTS §09、12 與舊版地毯下限。新帳號可直接考試，戰鬥中仍需先結束。清音含撥音 46、濁音 20、半濁音 5、拗音 36（包括ぢゃ、ぢゅ、ぢょ），共 107 組。平片各 25 題，四類各 12 或 13 題，45/50 通過。半濁音字形只有 10 個，另以拼音反選同類假名補足。複習不改進度。提前通過會記下 kanaBeforePass，開放既有第 46 號 N5 課。舊課程索引保留，追加進度用 kanaExtra。

apps-script/Kana.gs 的 nextLesson 保留舊 N5 索引，補充課接在 46 組基本假名之後。底部通知移出排版，450ms 後才提示延遲。website/bounds.js 依紅線近似牆腳 x=54%、y=60%，rugAnchor 用圖案尖角修正 x+5%、y−15%，預設底端最靠後約 75%。家具工具列是暫採方案，選取時暫時置頂。learn.js 依村民素材固定姓名，追問和下一句只改本機狀態，最後一句才提交。

# 霓虹狗 nihonGo!!! 開發交接
2026-12-14｜V34 本機候選版。先看 AGENTS.md、REQUIREMENTS.md、KNOWN-ISSUES.md 和 TEST-REPORT.md。此目錄是完整建置根目錄，原始 history 位於工作區上層，交付包不含歷史遊戲 ZIP。

## 依據
- 當日使用者交接指令指定 V33 為基礎，P0 為玩家、管理員、安全與相容、操作流暢、本機快速驗證。稍後提供的完整文字保存為 REQUIREMENTS.md。沒有推送、發布正式後端、修改正式表格或連接 OpenAI。
- 當日對話確認跳過缺版，三入口依稍後書面規格 §22 採 index、game、admin。重題例外見 DESIGN-DECISIONS。歷史分享頁顯示無法載入，無法證明早期發言或日期。最早可證實的實作為 V1 ssb-game/README.md、server.js 與 app.js 將小屋、題庫、經濟與帳戶串接。設計目標據 §04，不反推早期原話。
- history.sha256 記錄 36 包。35 個版本包含 14.1、兩個 26、兩支 31，缺 21。VERSION-HISTORY 和 FEATURE-MATRIX 為程式掃描，重名檔依 basename 比較，非逐版實測。圖片.zip 保留來源，assets.tsv 記錄 471 份 V33 網頁素材及 80 張原圖像素。
- V33 原始 smoke 通過。其 README-V33 記載瀏覽器受阻、列式轉換只做模擬。V34 新增 Node 本機服務、場景切換、分離介面、權限與後台、題池、範圍及遷移驗證。實際通過範圍以 TEST-REPORT 為準。
- 下一步優先以授權測試副本跑遷移及交易回讀，處理鎖與並行、逐題延遲及跨裝置衝突，再擴充並人工覆核分級教材。固定 Git 遠端未提供。

## 2026-12-14 冒險與家具選取

村民按假名行教學，小怪沿用剛教的行。Players.extra 內 nextPractice 和 practicePack 供預備題目。最後一擊先播放動畫，SSB 等伺服器確認。使用者指的家具框是黃色虛線，保留縮放工具。

## 2026-12-14 核心 UML

docs/uml/index.html 收錄五張圖，依 website/preview.js、apps-script/Actions.gs、Code.gs、Rows.gs 整理。

## 2026-12-15 飼料與商品圖片

initializeCatalog 補回缺失的 food（20 SSB），保留既有價格與明確下架狀態。adminCreateItem 在管理員驗權後寫入商品縮圖。更新順序為 Apps Script 後接 Pages。

## 2026-12-15 商店即時回饋

website/shop.js 的 queuePurchase、settlePurchase 管理購買佇列。availableCoins 僅供顯示與限制超額購買。回覆後更新背包、商品及正式餘額。僅需發布前端。

## 2026-12-16 冒險與成長

玩家要求教材分級、通關 BOSS 再進階，保留低階複習。先完善五十音與 N5，未新增其他級別教材。故事要綁定同一村民及實際歷史。管理員清除主要限學習；家具下架只隱藏，保留紀錄與既有擺設。禁止等待文案，成長時可用「長大中」。


## 2026-12-16 小屋、足跡與 N5 首領

以 6c449ce 為修改前基準。回復小屋與登場效果可分別還原 app.js、runtime.css 和入口相關區段。課程分行涉及 course-rows.js、journey.js、learn.js、app.js、管理頁與 Management.gs。N5 新題在 GameRules.gs 末接原三題。回復後端時用 build.cjs 重建雙檔，並同步相應測試。已新增的管理員覆寫資料需先核對索引。


## 2026-12-16 複習路線、戰鬥視野與飼料連購

本次疊加於尚未提交的小屋與足跡修改。還原時分段處理。購買涉及 inventory.js、shop.js、Actions.gs、Code.gs，先部署相容單買的後端再上前端。複習涉及 journey.js、movement.js 與 app.js 的事件查找。畫面涉及 layout.js、runtime.css、app.js 與入口版本。保留先前 shelf1 變更。後端用 build.cjs 重建。小怪是否跟隨複習範圍待決定。


## 2026-12-16 戰鬥小框

arena1 僅涉及 website/app.js、runtime.css、game.html 與 tests/browser.cjs 的舞台區段。還原時保留同檔其他未提交的功能。


## 2026-12-16 旅程與主題練習

基準 d05557c。以功能分段還原，登入由 cloud、app、admin、Code 和 Actions 處理，冷卻與訪次由 app、movement、journey 處理，背包在 bag，首領在 battle，對話及題組在 n5、learn、preview、Deck、Actions、Management 與 build.cjs。同步檢查各入口資源版本、runtime.css 與測試。website/n5.js 同時供前端和合併後端使用，交付時必須包含。暫不增加通關後的地圖。


## 2026-12-16 玩家回饋與步態調整

使用者要求前後走路也要交替抬腳。保留原圖、配件方向與課號。回退基準 48e03d8。步態可單獨還原 stride、layout 及對應測試，交易還原 inventory、bag、shop、battle、app 的交易片段及 Actions、Code 對應區段。教材還原 n5、lessons、learn、journey、movement、preview、app 對應區段與 Village、Deck、GameRules、Actions。改動後端或共用題庫時重新執行 node build.cjs。


## 2026-12-16 玩家回報重挑、步態、出場與小屋改名

回退基準 a84f7c2。步態涉及 stride、movement、layout 和測試圖。重挑涉及 journey 與 app 的 kanaIntro。出場涉及 app 的 monsterEntrance 和 runtime.css。小屋名涉及 inventory 和 app 的 nameHouse。各項另對應 game、index 引用版本與 tests/browser.cjs。僅前端。


## 2026-12-16 玩家回饋　刷題、寵物與小屋佈置

基準 95d7237。題庫回退範圍為 Deck、Actions 出題段、preview。步態為 companions、app 的 petSprite。家具為 furnishing、runtime.css、app、inventory 的放置流程。寵物為 pets、inventory、app 和 Actions 的 petActive、compact 回覆。各功能對應入口版本及測試可分開回退。改後端要重跑 node build.cjs。正式更新先部署 Apps Script 再推前端，避免舊版切換出戰語意與連按合併不一致。

## 2026-12-16 玩家回報　小屋圖層與操作回饋

玩家希望佈置與完成後的遮擋一致。depthSort 不再將選取物件強制置頂。圖示指定重疊物件後可拖曳底層。furniturePoint 共用後端與前端規則，玩偶可抬高到桌面。交易採 waitForPriorActions，開戰只等待當時已排入的交易，避免與後續道具互相等待。
