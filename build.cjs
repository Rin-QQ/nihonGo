const fs = require("node:fs");
const code =
  fs.readFileSync("website/n5.js", "utf8") + "\n" +
  fs.readFileSync("website/bounds.js", "utf8") +
  "\n" +
  [
    "Code",
    "GameData",
    "Kana",
    "GameRules",
    "Village",
    "Layout",
    "Actions",
    "Rows",
    "Management",
    "Deck",
    "Migration",
  ]
    .map((n) => fs.readFileSync("apps-script/" + n + ".gs", "utf8"))
    .join("\n");
// Node 可接受邏輯賦值，但 Apps Script 編輯器會在等號處拒絕儲存。
const unsupported = code
  .split("\n")
  .findIndex((line) => /\?\?=|\|\|=|&&=/.test(line));
if (unsupported !== -1) {
  throw Error("Apps Script 不相容的邏輯賦值，第 " + (unsupported + 1) + " 行");
}
new (require("node:vm").Script)(code);
// 一般啟動與測試也會載入本檔，內容相同就保留既有檔案。
function writeChanged(path, content) {
  if (fs.existsSync(path) && fs.readFileSync(path, "utf8") === content) return;
  fs.writeFileSync(path, content);
}
writeChanged("apps-script/ALL-IN-ONE.gs.txt", code);
// 另產生可供 clasp 使用的資料夾，避免重複載入模組。
fs.mkdirSync("deploy", { recursive: true });
writeChanged("deploy/ALL-IN-ONE.gs", code);
writeChanged(
  "deploy/appsscript.json",
  fs.readFileSync("apps-script/appsscript.json", "utf8"),
);
module.exports = code;
