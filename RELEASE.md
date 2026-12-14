## 本機開發與 GitHub Pages · 2026-12-14
在 nihonGo 內雙擊 START-LOCAL.bat 或執行 npm run dev，開啟 http://127.0.0.1:3434/ 。已有服務時直接開網址。首次建立 tester 和 manager 時僅輸出一次密碼，本次初始化輸出保存在 .local-server.log，請勿分享或提交。保留 .local.json 以延續存檔。程式測試用 npm test，Chrome 隔離測試用 npm run browser。

使用者自行將 website 的變更與 .github/workflows/pages.yml 推送到 main 後，自動發布 Pages。GitHub Settings → Pages 的 Source 選 GitHub Actions，Actions → Publish nihonGo website 可查看結果或手動補跑。只更新文件或 .gs 不會觸發。代理不得擅自推送。

Apps Script 另行確認後，先備份現有版本，核對 website/config.js 所指的 Test 部署及專案。只在原本使用單一合併檔的專案替換對應檔內容，使用 deploy/ALL-IN-ONE.gs，不重複貼入各模組。確認 V8 儲存成功後，部署 → 管理部署作業 → 編輯既有網頁應用程式 → 新版本 → 部署。沿用部署網址，不重跑 setup 或遷移。以下舊版路徑僅供參考。

# 霓虹狗 V34.7 上架手冊

只選一套版本。V34 是目前開發資料夾，V34.7-RC 是本次快照。保留上一份可用 ZIP 作備份，不必逐版安裝。請勿把 ZIP 覆蓋正在使用的存檔目錄。公開網站只放 website 內的檔案。

## 先做測試站

1. 建立私有 Google 試算表及獨立 Apps Script 測試專案。把 deploy/ALL-IN-ONE.gs 內容貼入 Code.gs，將 deploy/appsscript.json 放入資訊清單。不要再加入 apps-script 內重複的模組。
2. 全新空白測試站在專案設定的指令碼屬性填 SHEET_ID（試算表網址 /d/ 後的 ID）、ADMIN_NAME（2–24 個中文字、英數、底線或連字號）、ADMIN_PASSWORD（全新且至少 16 字元）、V33_ROWS（1）。執行一次 setup 並授權。保管自動建立的 PASSWORD_PEPPER。既有玩家請改走下方副本流程。
3. 部署 → 新增部署 → 網頁應用程式。以擁有者身分執行，僅授予預期測試者所需的存取權。遊戲使用自己的登入流程，若端點要求另行 Google 登入，跨站請求可能失敗。先用隔離的測試資料驗證存取方式。複製 /exec 網址。
4. 在 website/config.js 將 Test 的空字串填入測試 /exec。先保持非本機模式為 Test。在 V34 的 PowerShell 執行 python -m http.server 8080 --bind 127.0.0.1 --directory website 並開啟 http://127.0.0.1:8080/ 。3434 和 3435 使用本機資料，不會測到雲端。
5. 驗證註冊、登入、重整、舊卷續答與重考、讀寫房間、兩帳號隔離、管理員權限、斷線重試與同時交易。確認表格確實寫入。上線前先處理 KNOWN-ISSUES.md 的雲端、登入限制、權限及並行風險。

## 若已有雲端玩家

先備份試算表、Apps Script、部署版本、指令碼屬性。不可在既有玩家資料上執行 setup。依 README.md 的 V32/V33 流程在受控副本設定 SHEET_ID、V34_COPY_ID 指向副本，沿用原 PASSWORD_PEPPER。V32 不設 V33_ROWS，V33 逐列表設為 1。執行 migrateV34，依 docs/SCHEMA.md 驗證舊登入與資產。其他格式先核對結構。本機 .local.json 不會自動同步，禁止放在公開網站。正式切換前停寫並重新備份，勿將測試帳號混入正式資料。

## 驗收後再公開

1. 使用獨立正式資料庫與正式部署，設定 website/config.js 的 Production 網址，將非本機的 : "Test" 改成 : "Production"。僅放公開端點，密碼、金鑰、試算表資料均不得放入前端。
2. 在 GitHub Desktop 確認 .github/workflows/pages.yml 與 tests/pages.cjs 一起上傳至 main。依本文最上方步驟選 GitHub Actions，前端變動後自動執行。請勿選 main 的 /(root)，該目錄放的是 README.md。工作流程會把 website/index.html 發布到 https://rin-qq.github.io/nihonGo/ 。確認 upload 和 deploy 都成功，再以無痕視窗檢查登入表單。
3. 以無痕視窗驗證首頁、儲存與權限。若有問題先停止寫入，再一起回復相容的網站與 API 版本，避免把新玩家資料直接蓋掉。

[Apps Script 部署說明](https://developers.google.com/apps-script/guides/web) · [GitHub Pages 發布來源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
