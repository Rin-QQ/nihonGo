const fs = require("node:fs");
const code =
  fs.readFileSync("website/bounds.js", "utf8") +
  "\n" +
  [
    "Code",
    "GameData",
    "Kana",
    "GameRules",
    "Layout",
    "Actions",
    "Rows",
    "Management",
    "Deck",
    "Migration",
  ]
    .map((n) => fs.readFileSync("apps-script/" + n + ".gs", "utf8"))
    .join("\n");
new (require("node:vm").Script)(code);
fs.writeFileSync("apps-script/ALL-IN-ONE.gs.txt", code);
// 另產生可供 clasp 使用的資料夾，避免重複載入模組。
fs.mkdirSync("deploy", { recursive: true });
fs.writeFileSync("deploy/ALL-IN-ONE.gs", code);
fs.copyFileSync("apps-script/appsscript.json", "deploy/appsscript.json");
module.exports = code;
