// 僅供本機擁有者離線執行。鎖住測試服務埠，避免與遊戲同時寫入。
const crypto = require("node:crypto"),
  fs = require("node:fs"),
  net = require("node:net");
function resetManager(data) {
  const account = data.store.Players.manager;
  if (account?.admin !== true || !data.pepper)
    throw Error("找不到本機管理員，未變更資料");
  const password = crypto.randomBytes(15).toString("base64url");
  account.salt = crypto.randomBytes(16).toString("hex");
  account.password = crypto
    .createHmac("sha256", data.pepper)
    .update(account.salt + "\n" + password)
    .digest("hex");
  data.store.Sessions = data.store.Sessions.filter(
    (row) => row[1] !== "manager",
  );
  return password;
}
module.exports = resetManager;
if (require.main === module) {
  const lock = net.createServer();
  lock.on("error", () => {
    console.error("請先關閉本機遊戲伺服器，再重新執行。");
    process.exitCode = 1;
  });
  lock.listen(3434, "127.0.0.1", () => {
    try {
      const file = ".local.json";
      const data = JSON.parse(fs.readFileSync(file, "utf8"));
      const password = resetManager(data);
      const backup = ".local-before-manager-" + Date.now() + ".json";
      fs.copyFileSync(file, backup, fs.constants.COPYFILE_EXCL);
      fs.writeFileSync(backup + ".tmp", JSON.stringify(data), { flag: "wx" });
      fs.renameSync(backup + ".tmp", file);
      console.log(
        "Backup:",
        backup,
        "\nAccount: manager\nNew password:",
        password,
      );
    } finally {
      lock.close();
    }
  });
}
