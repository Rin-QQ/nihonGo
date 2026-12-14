const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const root = new URL("https://rin-qq.github.io/nihonGo/");
const files = new Set(
  fs
    .readdirSync("website", { recursive: true })
    .map((name) => name.replaceAll("\\", "/")),
);
const read = (name) => fs.readFileSync("website/" + name, "utf8");

function check(ref, source) {
  const url = new URL(ref, root);
  assert(url.href.startsWith(root.href), source + " outside Pages: " + ref);
  const path = decodeURIComponent(url.pathname.slice(root.pathname.length));
  assert(files.has(path), source + " missing: " + path);
}

assert.match(read("index.html"), /<form\b[^>]*id="auth"/);
for (const name of ["index.html", "game.html", "admin.html"]) {
  for (const [, ref] of read(name).matchAll(/(?:href|src)="([^"]+)"/g))
    check(ref, name);
}
for (const name of files) {
  if (name.endsWith(".css"))
    for (const [, ref] of read(name).matchAll(/url\(["']?([^"')]+)["']?\)/g))
      check(ref, name);
  if (!name.endsWith(".js")) continue;
  const js = read(name);
  new vm.Script(js, { filename: name });
  for (const [, ref] of js.matchAll(/location\.href\s*=\s*["']([^"']+)["']/g))
    check(ref, name);
}
for (const origin of [
  root.origin,
  "http://127.0.0.1:3434",
  "http://127.0.0.1:3435",
]) {
  const window = {};
  vm.runInNewContext(read("config.js"), {
    window,
    location: { origin, pathname: "/" },
    setInterval() {},
  });
  if (origin === root.origin)
    assert.match(
      window.GAME_API,
      /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/,
    );
  else assert.equal(window.GAME_API, "/api");
}
console.log(
  "PASS Pages login, resources, scripts, navigation and API configuration",
);
