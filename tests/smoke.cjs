const fs = require("fs"),
  vm = require("vm"),
  assert = require("assert");
const c = {
  console,
  Utilities: {
    getUuid: () => require("crypto").randomUUID(),
    formatDate: () => "2026-12-13",
    computeHmacSha256Signature: (s, k) => [
      ...require("crypto").createHmac("sha256", k).update(s).digest(),
    ],
  },
  PropertiesService: {
    getScriptProperties: () => ({ getProperty: () => "test" }),
  },
};
vm.createContext(c);
vm.runInContext(
  fs.readFileSync("apps-script/ALL-IN-ONE.gs.txt", "utf8") +
    `\ndb=INITIAL();sessions=new Map();sessionExpiry=new Map();layoutData={version:0,live:{},draft:{},history:[]};initializeCatalog();`,
  c,
);
function run(s) {
  return vm.runInContext(s, c);
}
run(
  `dispatch('register',{name:'testuser',password:'testpass123'},'');var token=issued;`,
);
assert.equal(run(`db.users.testuser.look.hero`), "1");
run(
  `db.users.testuser.admin=true;dispatch('adminCreateUser',{name:'second',password:'testpass123'},token);dispatch('adminAdjust',{name:'second',kind:'coins',delta:1000},token);dispatch('adminAdjust',{name:'second',kind:'chair',delta:1},token);`,
);
assert.equal(run(`db.users.second.coins`), 1000);
run(
  `dispatch('login',{name:'second',password:'testpass123'},'');var t2=issued;var uid=db.users.second.bag[0].uid;dispatch('place',{uid,x:45,y:82},t2);`,
);
assert.equal(run(`db.users.second.room[uid][0]`), 45);
run(
  `dispatch('unplace',{uid},t2);dispatch('learn',{index:0},t2);dispatch('start',{},t2);`,
);
assert.equal(run(`db.users.second.battle.hp`), 100);
run(
  `var q=db.users.second.battle.q;dispatch('answer',{id:q.id,answer:q.answer},t2);`,
);
assert.equal(run(`db.users.second.battle.hp`), 80);
assert.throws(() =>
  run(`dispatch('adminAdjust',{name:'second',kind:'coins',delta:1},t2)`),
);
assert.equal(run(`graduationQuestions().length`), 50);
run(
  `dispatch('layoutDraft',{config:{'home:movement-bounds':{x:3,y:62,sx:8,sy:3}}},token);dispatch('layoutPublish',{},token);`,
);
assert.equal(run(`layoutData.version`), 1);
console.log(
  "PASS: registration, female default, admin creation/adjustment, furniture, lesson, battle, permission, 50 questions, layout publish",
);
run(
  `var rr=rowsFrom(snapshot());var restored=restoreRows(Object.fromEntries(Object.entries(rr).map(([k,v])=>[k,v.map(r=>r.map(cell).map(decode))])));`,
);
assert.equal(run(`restored.Players.second.coins`), 1050);
assert.equal(run(`restored.Players.second.battle.hp`), 80);
assert.equal(
  run(`restored.Players.second.password`),
  run(`db.users.second.password`),
);
assert.equal(run(`restored.Layouts.version`), 1);
console.log(
  "PASS: row conversion preserves credentials, battle, balance, layout",
);
