// 模擬 Apps Script 試算表介面，驗證遷移流程及拒絕覆寫的條件。
const vm = require("node:vm"),
  assert = require("node:assert/strict"),
  crypto = require("node:crypto");
const io = { reads: 0, writes: 0, flushes: 0 };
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
        io.writes++;
        for (const [index, row] of values.entries()) {
          assert.equal(row.length, width);
          rows[start - 1 + index] = row.map((v) =>
            typeof v === "string" ? v.replace(/^'/, "") : v,
          );
        }
        return this;
      },
      getValues() {
        io.reads++;
        return rows.slice(start - 1, start - 1 + count);
      },
      setWrap() {},
      setFontWeight() {},
      clearContent() {
        io.writes++;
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
  SpreadsheetApp: {
    openById: () => book,
    flush() {
      io.flushes++;
    },
  },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (n) => props[n],
      setProperty: (n, v) => (props[n] = v),
    }),
  },
  LockService: {
    getScriptLock: () => ({
      waitLock() {},
      hasLock: () => true,
      releaseLock() {},
    }),
  },
  ContentService: {
    MimeType: { JSON: "json" },
    createTextOutput: (text) => ({ setMimeType: () => JSON.parse(text) }),
  },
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
function measure(action, data) {
  io.reads = io.writes = io.flushes = 0;
  const start = performance.now();
  run(
    `loadAll('${action}');initializeCatalog();dispatch('${action}',${data},sessionKey);persist()`,
  );
  console.log(
    action,
    "simulated ms",
    (performance.now() - start).toFixed(2),
    io,
  );
}
run("let sessionKey = ''");
measure("login", "{name:'legacy',password:pass}");
run("sessionKey = issued");
const protectedRows = JSON.stringify([
  sheets.V33_PlayerAuth,
  sheets.V33_Layouts,
]);
measure("state", "{}");
assert.equal(io.flushes, 0);
measure("place", "{uid:db.users.legacy.bag[0].uid,x:41,y:85}");
measure("learn", "{index:0}");
measure("start", "{}");
measure("answer", "db.users.legacy.battle.q");
assert.equal(
  JSON.stringify([sheets.V33_PlayerAuth, sheets.V33_Layouts]),
  protectedRows,
);
assert.equal(
  run("loadAll();dispatch('login',{name:'legacy',password:pass},'').name"),
  "legacy",
);
// 用實際 doPost 驗證失敗時不寫入中間傷害，重送已結算的題目也不再加錢。
function post(action, data = {}) {
  ctx.body = JSON.stringify({ action, data, token: run("sessionKey") });
  return run("doPost({postData:{contents:body}})");
}
post("flee");
assert.ok(post("learn", { indices: [1, 2, 3, 4, 5] }).error);
assert.equal(post("learn", { indices: [1, 2, 3, 4] }).learned, 5);
assert.ok(post("learn", { indices: [5, 7] }).error);
assert.equal(post("state").learned, 5);
const pack = post("learn", { indices: [5, 6, 7, 8, 9] }).practice;
assert.ok(pack.every(q => !("answer" in q) && /[かきくけこカキクケコ]/.test(q.text)));
const round = post("start");
assert.equal(round.battle.q.id, pack[0].id);
assert.ok(round.battle.preview.length >= 4);
assert.ok(round.battle.preview.every((q) => !("answer" in q)));
const answers = run(`[db.users.legacy.battle.q,...db.users.legacy.battle.queue]
  .slice(0,4).map(({id,answer})=>({id,answer}))`);
const batch = {
  ...answers[3],
  prior: answers.slice(0, 3),
  coins: 900000,
  damage: 9000,
};
assert.ok(post("answer", { ...batch, id: "expired" }).error);
assert.equal(post("state").battle.hp, round.battle.hp);
const victory = post("answer", batch);
assert.equal(victory.coins, round.coins + 100);
assert.ok(post("answer", batch).error);
assert.equal(post("state").coins, victory.coins);
const retry = post("start");
const sample = run(`[db.users.legacy.battle.q,...db.users.legacy.battle.queue]
  .map(q=>({id:q.id,answer:q.answer,other:q.options.find(o=>o!==q.answer)}))`);
const missed = {id:sample[0].id, answer:sample[0].other};
assert.ok(post("answer", {...sample[1],prior:[missed]}).error);
const mixed = post("answer", {...sample[1],prior:[{...missed,reviewed:true}]});
assert.equal(mixed.battle.hp, retry.battle.hp - 20);
assert.equal(mixed.battle.streak, 1);
const review = post("answer", {id:sample[2].id,answer:sample[2].other});
assert.equal(review.checked.answer, sample[2].answer);
assert.ok(post("answer", {...sample[3],resumeId:"expired"}).error);
assert.equal(post("answer", {...sample[3],resumeId:sample[2].id}).battle.streak, 1);
console.log("PASS mixed answer replay and validated review continuation");
assert.deepEqual(
  JSON.stringify([sheets.V33_PlayerAuth, sheets.V33_Layouts]),
  protectedRows,
);
console.log(
  "PASS validated batch, stale ID rollback, replay rejection, protected rows",
);
post("flee");
const doll = post("buy",{id:"asset30",compact:true}).purchasedUid;
assert.equal(post("place",{uid:doll,x:50,y:43}).room[doll][1],43);
assert.equal(post("state").room[doll][1],43);
const scroll = post("buy",{id:"asset74",compact:true});
assert.ok(scroll.bag.some(x=>x.uid===scroll.purchasedUid && x.id==="asset74"));
const fight = post("start").battle;
const firstTwo = run("[db.users.legacy.battle.q,db.users.legacy.battle.queue[0]].map(q=>({id:q.id,answer:q.answer}))");
const use = {uid:scroll.purchasedUid,prior:firstTwo.slice(0,1),questionId:firstTwo[1].id,compact:true};
assert.ok(post("useItem",{...use,questionId:"stale"}).error);
assert.equal(post("state").battle.hp,fight.hp);
const used = post("useItem",use);
assert.equal(used.options.length,2);
assert.ok(used.options.includes(firstTwo[1].answer));
assert.ok(!used.bag.some(x=>x.uid===use.uid));
assert.ok(post("useItem",use).error);
assert.equal(post("state").battle.hp,fight.hp-20);
post("flee");
console.log("PASS tool batch, stale ID rollback, replay and purchase UID");
const products = sheets.V33_Products.rows;
const lost = products.findIndex(row => String(row[0]).replace(/^'/,"") === "food");
assert.ok(lost > 0);
products.splice(lost, 1);
assert.equal(post("state").items.find(i => i[0] === "food")[2], 20);
assert.equal(post("state").items.filter(i => i[0] === "food").length, 1);
run("loadAll(); db.users.legacy.admin = true; persist()");
const image = "data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA";
const created = post("adminCreateItem", {id:"samplepic",name:"測試",price:1,category:"家具",description:"",image});
assert.ok(!created.error, created.error);
const picture = () => post("state").items.find(i => i[0] === "samplepic");
assert.equal(picture()[8], image);
assert.equal(post("state",{knownImages:[picture()[9]]}).items.find(i => i[0] === "samplepic")[8], null);
assert.equal(picture()[8], image);
console.log("PASS missing food recovery, uploaded image persistence and cache");
io.reads=io.writes=io.flushes=0;
const started=performance.now();
assert.ok(!post("logout").error);
console.log("logout simulated ms",(performance.now()-started).toFixed(2),io);
assert.equal(io.reads,1);
assert.ok(post("state").error);
sheets.V33_PlayerAuth.rows.pop();
assert.throws(() => run("migrateV34()"));
console.log(
  "PASS simulated six tabs to ten, second run, login, furniture, persist, missing auth",
);
