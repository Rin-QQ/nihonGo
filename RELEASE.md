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
2. 僅將 website 內的內容放在 GitHub Pages 發布來源根目錄，包含 index.html、game.html、admin.html、.nojekyll、assets 和 pet-sprites。維持原有路徑。GitHub 儲存庫 Settings → Pages → Deploy from a branch → 選擇發布分支與 /(root) → Save。使用既有 Actions 流程時沿用該流程。發布前確認素材可公開。
3. 以無痕視窗驗證首頁、儲存與權限。若有問題先停止寫入，再一起回復相容的網站與 API 版本，避免把新玩家資料直接蓋掉。

[Apps Script 部署說明](https://developers.google.com/apps-script/guides/web) · [GitHub Pages 發布來源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
