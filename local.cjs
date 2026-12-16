// 僅供本機測試。每次請求從上次成功的快照載入，驗證失敗時丟棄整筆變更。
const fs = require("node:fs"),
  vm = require("node:vm"),
  crypto = require("node:crypto"),
  http = require("node:http");
const code = require("./build.cjs");
const file = process.env.TEST_RUN
    ? require("node:path").join(require("node:os").tmpdir(), "nihongo-test-" + crypto.randomUUID() + ".json")
    : ".local.json",
  port = process.env.TEST_RUN ? 3435 : 3434,
  host = "127.0.0.1:" + port;
const origin = "http://" + host;
let saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : null;
const pepper = saved?.pepper || crypto.randomUUID();
const context = vm.createContext({
  Utilities: {
    getUuid: crypto.randomUUID,
    formatDate: () =>
      new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Taipei" }).format(
        new Date(),
      ),
    computeHmacSha256Signature: (s, k) => [
      ...crypto.createHmac("sha256", k).update(s).digest(),
    ],
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => (k === "PASSWORD_PEPPER" ? pepper : null),
    }),
  },
});
vm.runInContext(
  code +
    `
function localRequest(input,store){
  readData=(key,fallback)=>store?.[key]??fallback
  loadAll()
  initializeCatalog()
  const value=dispatch(input.action,input.data||{},input.token)
  return {store:snapshot(),value:{...value,token:issued}}
}`,
  context,
);
function request(input) {
  const { value, store } = context.localRequest(
    input,
    structuredClone(saved?.store),
  );
  const next = { pepper, store };
  fs.writeFileSync(file + ".tmp", JSON.stringify(next));
  // Windows 同步資料夾可能暫時鎖住快照。只重試更名，不重做交易。
  for (let attempt = 0; ; attempt++) {
    try {
      fs.renameSync(file + ".tmp", file);
      break;
    } catch (err) {
      if (attempt >= 4 || !["EPERM", "EBUSY", "EACCES"].includes(err.code)) throw err;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
    }
  }
  saved = next;
  return value;
}
if (process.env.TEST_RUN)
  process.on("exit", () => {
    if (fs.existsSync(file)) fs.unlinkSync(file);
  });
if (!saved) {
  for (const name of ["tester", "manager"]) {
    const password = crypto.randomBytes(9).toString("hex");
    request({ action: "register", data: { name, password } });
    console.log(name, password);
  }
  saved.store.Players.manager.admin = true;
  if (process.env.TEST_RUN) {
    Object.assign(saved.store.Players.manager, {
      coins: 5000, // 隔離帳號須能負擔十份飼料與後續交易測試。
      learned: 46,
      pets: [{ name: "貓", active: true, feeds: 3, wear: "petwear-0" }],
      kanaPassed: true,
    });
  }
  saved.store.Players.tester.coins = 5000;
  if (process.env.TEST_RUN)
    saved.store.Players.tester.bag.push({
      id: "rug",
      price: 0,
      uid: "floor-test",
    });
  fs.writeFileSync(file, JSON.stringify(saved));
}
let version = Date.now();
if (!process.env.TEST_RUN) fs.watch("website", { recursive: true }, (_, f) => {
  if (/\.(html|css|js)$/.test(f)) version++;
});
http
  .createServer(async (req, res) => {
    const send = (status, body, type = "text/plain") => {
      res.writeHead(status, {
        "Content-Type": type,
        "Cache-Control": "no-store",
      });
      res.end(body);
    };
    if (req.headers.host !== host) return send(403, "Forbidden");
    try {
      const path =
        decodeURIComponent(new URL(req.url, origin).pathname).slice(1) ||
        "index.html";
      if (path === "api") {
        if (req.method !== "POST" || req.headers.origin !== origin)
          return send(403, "Forbidden");
        let body = "";
        req.setEncoding("utf8");
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 3000000) throw Error("請求過大");
        }
        return send(
          200,
          JSON.stringify(request(JSON.parse(body))),
          "application/json",
        );
      }
      if (path === "version") return send(200, String(version));
      if (
        !/^(?:[\w-]+\.(?:html|css|js|svg)|(?:assets|pet-sprites)\/[\w.#-]+)$/.test(
          path,
        )
      )
        return send(404, "Missing");
      const data = fs.readFileSync("website/" + path);
      send(
        200,
        data,
        {
          js: "text/javascript",
          html: "text/html",
          css: "text/css",
          svg: "image/svg+xml",
        }[path.split(".").pop()] ||
          (data[0] === 82
            ? "image/webp"
            : data[0] === 255
              ? "image/jpeg"
              : "image/png"),
      );
    } catch (e) {
      if (e.code && req.url === "/api") return send(500, JSON.stringify({error:"本機存檔失敗 " + e.code}), "application/json");
      if (e.code) return send(404, "Missing");
      send(200, JSON.stringify({ error: e.message }), "application/json");
    }
  })
  .listen(port, "127.0.0.1", () => {
    console.log(origin);
    if (process.argv.includes("--open"))
      require("node:child_process").spawn("explorer.exe", [origin], {
        windowsHide: true,
      });
  });
