// 模擬 Apps Script 試算表介面，驗證遷移流程及拒絕覆寫的條件。
const vm = require("node:vm"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
class Sheet {
  rows = [];
  getLastRow() {
    return this.rows.length;
  }
  getMaxRows() {
    return 1000;
  }
  setFrozenRows() {}
  setColumnWidths() {}
  getRange(start, col, count, width) {
    const rows = this.rows;
    return {
      setValues(values) {
        for (const [index, row] of values.entries()) {
          assert.equal(row.length, width);
          rows[start - 1 + index] = row.map((v) =>
            typeof v === "string" ? v.replace(/^'/, "") : v,
          );
        }
        return this;
      },
      getValues() {
        return rows.slice(start - 1, start - 1 + count);
      },
      setWrap() {},
      setFontWeight() {},
      clearContent() {
        for (let i = 0; i < count; i++)
          rows[start - 1 + i] = Array(width).fill("");
      },
    };
  }
}
const sheets = {},
  props = { V34_COPY_ID: "copy", PASSWORD_PEPPER: crypto.randomUUID() };
const book = {
  getId: () => "copy",
  getSheetByName: (n) => sheets[n],
  insertSheet: (n) => (sheets[n] = new Sheet()),
};
const ctx = vm.createContext({
  SpreadsheetApp: { openById: () => book, flush() {} },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (n) => props[n],
      setProperty: (n, v) => (props[n] = v),
    }),
  },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: {
    getUuid: crypto.randomUUID,
    formatDate: () => "2026-12-14",
    computeHmacSha256Signature: (s, k) => [
      ...crypto.createHmac("sha256", k).update(s).digest(),
    ],
  },
});
const run = (source) => vm.runInContext(source, ctx);
run(require("../build.cjs"));
assert.throws(() => run("migrateV34()"));
run(`db=INITIAL();sessions=new Map();sessionExpiry=new Map();layoutData={version:0,live:{},draft:{},history:[]};initializeCatalog()
const pass=Utilities.getUuid()
dispatch('register',{name:'legacy',password:pass},'')
db.users.legacy.coins=5000
dispatch('buy',{id:'rug'},issued)
dispatch('place',{uid:db.users.legacy.bag[0].uid,x:36,y:85},issued)
const legacy=snapshot()
delete legacy.Meta.rules
delete legacy.Meta.audit
for(const [k,v] of Object.entries(legacy))writeData(k,v)`);
const before = JSON.stringify(sheets.Players);
run("migrateV34()");
assert.equal(props.V33_ROWS, "1");
run("migrateV34()");
assert.equal(JSON.stringify(sheets.Players), before);
assert.equal(
  run("loadAll();dispatch('login',{name:'legacy',password:pass},'').name"),
  "legacy",
);
assert.equal(run("db.users.legacy.room[db.users.legacy.bag[0].uid][1]"), 85);
run("dispatch('nameHouse',{name:'花園'},issued);persist();loadAll()");
assert.equal(run("db.users.legacy.houseName"), "花園");
assert.equal(JSON.stringify(sheets.Players), before);
sheets.V33_PlayerAuth.rows.pop();
assert.throws(() => run("migrateV34()"));
console.log(
  "PASS simulated six tabs to ten, second run, login, furniture, persist, missing auth",
);
