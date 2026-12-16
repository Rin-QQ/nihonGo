# 網頁手感與資料存取實測 · 2026-12-14

## 2026-12-14 追加實測（下方為修改前紀錄）

公開根頁 HTTP 200 已是登入頁，game.html 344 ms、preview.js 468 ms 皆為舊版 flow1 前端。Apps Script 健康檢查 1555、1301、1134 ms。未進行正式登入或存檔。

隔離 Chrome 800 ms 模擬延遲，換課 64 ms、首個可預覽正答 57 ms。村民存檔時可移動，已快取的錯題解析及換題共 0 次 POST。登入提交至驗證 tester 412 ms、manager 1254 ms，移動切換 104 ms 且 0 API。仍需後端確認題組尾端、首遇非公開題和正式獎勵。

## 線上現況（既有公開版本，未發布本機修改）

對 https://rin-qq.github.io/nihonGo/website/ 連續三次唯讀 GET，HTTP 200，524、142、128 ms。根網址當時回傳 V34.8 文件。線上 website/config.js 與 app.js 在改動前與工作區比對一致。前端選 Test，Production 為空，無從僅憑名稱認定資料庫用途。

以 PowerShell Stopwatch 包住 Invoke-WebRequest，包含連線、重新導向與回應下載。現有 Apps Script /exec GET 回傳 Kotonoha API，三次 1502、1229、1157 ms，中位數 1229 ms。doGet 只回固定字串，沒有登入、驗證、讀表或存檔。沒有獲授權的雲端測試帳號、副本、執行紀錄或正式交易。未測登入 POST、真實 Sheets 次數及 Apps Script 內部耗時，也沒有線上前後比較。後續應在獨立測試部署以相同帳號、冷暖啟動各量多次，分開記錄瀏覽器往返、執行紀錄、等鎖和讀寫時間。不得將帳密、token 或玩家內容記入計時日誌。

## 本機 Chrome

以 node tests/browser.cjs 在 127.0.0.1:3435 隔離測試。基準 76de8f5 加計時器與修改後最後一次完整通過的樣本。每個數值為單次觀測，耗時受暖機、機器負載及瀏覽器排程影響。

|項目|原本|本次|
|---|---:|---:|
|tester 登入頁 resource 項目數|223|19|
|提交至驗證完成的 POST|3|2|
|tester 開頁至驗證，含自動填表|1721 ms|675 ms|
|tester 按登入至驗證|375 ms|450 ms|
|manager 按登入至驗證|663 ms|829 ms|
|五課新手對話 learn|5 次|1 次|
|N5 問候語小怪四題全對 answer|4 次|1 次|
|木門切換|70 ms，0 API|97 ms，0 API|

登入 POST 本次 tester 12 ms、manager 14 ms，隨後 state 106、372 ms。提交後到驗證在本次樣本仍較慢，尚無穩定加速證據。原本另有 layoutLive；新版 state 同時取得公開場景配置。舊後端沒有 liveLayout 時補發一次。登入頁跳過角色與寵物動畫預載，進入遊戲才載入。

以 localStorage.delay 額外延遲 800 ms，第一次換課點擊 57 ms、首題正答點擊 52 ms，按鈕到 Playwright click 完成，非螢幕像素時間。前四課不送請求，最後一次 learn 網路段 13 ms。N5 最後一次 answer 網路段 13 ms。網路段不含人工延遲。最後一課、最後一擊仍要等後端。測試還量到家具 place 12、12、13、13 ms，領養 14、12 ms，管理後台 state 7 ms、重載 5 ms。

## 模擬試算表

node tests/sheets.cjs，合成舊帳號與家具，六表轉十表後逐項記錄 getValues / setValues / flush 呼叫數。未計 getLastRow、getRange 等中繼呼叫，不能換算成 Google 服務計費或實際執行時間。空表不呼叫 getValues。

|動作|原本|本次|
|---|---|---|
|login|10 / 1 / 1|8 / 1 / 1|
|state|9 / 0 / 1|7 / 0 / 0|
|place|10 / 1 / 1|7 / 1 / 1|
|learn、start、answer 各一次|10 / 1 / 1|6 / 1 / 1|

列式模式在單次鎖內重用原始列，保留空列位置；不跨請求快取權限或餘額。列入白名單的遊戲操作跳過 PlayerAuth 和 Layouts，state 與 place 仍取 Layouts。未讀分頁禁止寫回。登入、帳號管理與遷移仍完整讀取。舊六表模式未改。剩餘各表仍掃過其他玩家，尚未建立依玩家索引。解析與缺 token 拒絕移出鎖，涉及跨表驗證及交易的 ScriptLock 仍保留，最長等待 30 秒。不能保證並發吞吐或多表寫入原子性。

## 操作邊界與失敗處理

- 村民追問、換句、換課與可核對的連續正答只更新對話和氣泡。批次最多五課、九題，依已排題組提前送驗。後端按 nextLesson、題號、選項、連擊及自身設定逐項重算，拒絕舊題、偽造獎勵及錯序。只有驗證成功才入帳。
- 答錯、可能擊殺、題組用完或無公開教材可比對時送驗。BOSS、非公開自訂題、五十音正式考試仍逐題確認。答錯後的解析由伺服器回傳。中途使用道具或登出會先提交暫存；逃跑不結算未交的正答。關頁有離開警示，強制關頁仍可能遺失本段未交進度。失敗時提示錯誤並嘗試重讀 state，不盲目重送金錢操作。
- 移動、鏡頭、拖曳預覽無逐幀 API。家具放手後送 place，縮放旋轉 change 後送 transformFurniture。寵物餵食、出戰、穿戴仍單次存檔。交易期間 busy 仍限制輸入，未全面非同步化。
- 管理員頁載入 state 後在本機切換分頁。managementView 仍隨管理員多種操作傳送帳號摘要、題庫與稽核資料，未分頁。角色權限由後端判斷。未畢業管理員可測寵物、一般怪、菁英、BOSS，保留背包、成年、領養答題、三隻上限與交易驗證。
- 無完整 Conversations 原文。驗收進度見 ACCEPTANCE.md。另一次中間 Chrome 執行退出碼為 1，當時輸出截段未保留末端原因，後續兩輪完整執行成功，不能判定偶發失敗已根除。

## 還原與檔案

工作區 .local-before-flow 內保留本機備份與六份獨立差異。以 git apply --check --reverse .local-before-flow/flow.patch 先檢查，確認後改用 git apply --reverse 套用單一指定差異。六份都只做過反向套用檢查，未實際回退。還原後重新建置 node build.cjs、執行測試，涉及後端時重啟本機服務。這些備份受 Git 忽略，不上傳。

|差異|主要檔案|
|---|---|
|pages|.github/workflows/pages.yml、tests/pages.cjs|
|login|website/index.html、app.js、layout.js、apps-script/Actions.gs、tests/browser.cjs|
|storage|apps-script/Code.gs、Rows.gs、tests/sheets.cjs|
|flow|website/game.html、preview.js、app.js、battle.js、learn.js、apps-script/Actions.gs、Deck.gs、GameRules.gs、tests/browser.cjs、regression.cjs、sheets.cjs|
|admin|website/app.js、movement.js、pets.js、battle.js、apps-script/Actions.gs、Deck.gs、tests/regression.cjs|
|ssb|website/layout.js、runtime.css、tests/browser.cjs|

建置產物 apps-script/ALL-IN-ONE.gs.txt 和 deploy/ALL-IN-ONE.gs 由 build.cjs 生成。規範與紀錄另見 AGENTS.md、PROJECT-MEMORY.md、CHANGELOG.md、DESIGN-DECISIONS.md、KNOWN-ISSUES.md、TEST-REPORT.md、RELEASE.md 及 docs/ACCEPTANCE.md。

## 2026-12-14 冒險與家具選取

解除 savingLesson 期間在小怪前重設位置的限制。預備題組可先顯示，後端依序處理學習與開戰。Chrome 本機注入 2400 ms 存檔延遲時首題顯示耗時 146 ms，注入 800 ms 結算延遲時最後一擊提示耗時 74 ms。此為介面回饋時間，正式 API 尚未測量。

## 2026-12-16 冒險與成長

本機相同測試帳號 state JSON 在載入教材時 35600 bytes，重用教材時 6938 bytes。為序列化資料量，非正式雲端時間。Chrome 注入 1400 ms 延遲驗證五十音換題零請求、1600 ms 逃跑延遲仍可移動、900 ms 餵食延遲時三次快速連按只送一筆 feedBatch。買入與餵食只回傳必要狀態。


## 2026-12-16 小屋、足跡與 N5 首領

隔離本機 Chrome 遊戲頁單次紀錄，assets/room 僅一筆 link 預載，耗時 43 ms。此數值不包含登入或整頁繪製。模擬 900 ms API 延遲通過首領動畫顯示與結束測試。未測正式網路及 Apps Script 耗時。


## 2026-12-16 複習路線、戰鬥視野與飼料連購

本機隔離 Chrome 模擬 600 ms 延遲，快速連點十份飼料只送一次 buyFoodBatch，另一次 state 僅供測試核對。遊戲頁背景預載一筆 41 ms。不代表正式網路與 Sheets 耗時。


## 2026-12-16 旅程與主題練習

隔離 Chrome 登入測到單次 login，取代 login 加 state。測試帳號按下到遊戲可用曾測得 422、662、480 ms。模擬 450 ms 等待登出，登出 POST 自身 4–9 ms，不含延遲、存檔或畫面切換。V33 分表模擬登入 8 讀 1 寫，省掉隨後 state 的 7 讀。登出 1 讀 1 清除 1 flush。仍保留工作階段鎖。非正式 Apps Script 或 Sheets 實測。


## 2026-12-16 玩家回饋與步態調整

隔離 Chrome 測試注入 800 ms API 延遲，單次量測一般作答 45 ms、最後一擊 49 ms，四題一筆 answer。換角注入 600 ms、出售 900 ms，後端回覆前已更新本機畫面或預留 UID。未測量正式網站。


## 2026-12-16 玩家回報重挑、步態、出場與小屋改名

隔離 Chrome 注入 900 ms 改名延遲，在 pendingHouse 存在且未鎖全畫面時即能讀到新標題。小怪注入 650 ms 延遲時可見驚嘆號，出題後移除。重挑返回首頁無新增 API。未量測正式服務。


## 2026-12-16 玩家回饋　刷題、寵物與小屋佈置

本機隔離 Chrome，注入 1100 ms 延遲，脫衣、取消出戰、穿衣、出戰四次操作與斷言共 300 ms，後續讀回確認。背包放置注入 1300 ms，縮圖放置注入 1100 ms，回覆前可見且可拖曳。一般答題注入 800 ms 時首擊 41 ms、勝利 54 ms。僅測量本機前端與模擬服務，未測正式雲端速度。

## 2026-12-16 小屋圖層與操作回饋

隔離 Chrome 最後一輪，登入送出至驗證 902／1247 ms，各一次 login。購買模擬延遲 1200 ms，點擊到顯示 148 ms。出門 99 ms、額外 API 0 次。戰鬥模擬延遲 800 ms，先答一題再用道具，回覆前已縮至兩個選項，單次 useItem 與一次結算 answer。另觀察到本機 sell 耗時 11008 ms，原因待查。模擬 Sheets 放置 7 讀 1 寫。未量正式環境。
