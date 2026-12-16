const assert = require("node:assert/strict"),
  vm = require("node:vm"),
  crypto = require("node:crypto");
// 模擬舊語法再次出現，必須在寫入部署檔前失敗。
for (const operator of ["??=", "||=", "&&="]) {
  assert.throws(() => vm.runInNewContext(require("node:fs").readFileSync("build.cjs", "utf8"), {
    require: name => name === "node:fs" ? {
      readFileSync: path => path.endsWith("Management.gs") ? "db.notes " + operator + " {};" : "",
    } : require(name),
  }), /Apps Script 不相容的邏輯賦值/);
}
console.log("PASS Apps Script logical assignment guard");
const ctx = vm.createContext({
  console,
  assertTest: assert,
  Utilities: {
    getUuid: crypto.randomUUID,
    formatDate: () => "2026-12-14",
    computeHmacSha256Signature: (s, k) => [
      ...crypto.createHmac("sha256", k).update(s).digest(),
    ],
  },
  PropertiesService: {
    getScriptProperties: () => ({ getProperty: () => "test" }),
  },
});
vm.runInContext(
  require("../build.cjs") + "\n(" + regression.toString() + ")()",
  ctx,
);
function regression() {
  const check = assertTest;
  db = INITIAL();
  sessions = new Map();
  sessionExpiry = new Map();
  layoutData = { live: {}, draft: {}, version: 0, history: [] };
  initializeCatalog();
  const password = crypto.randomUUID();
  dispatch("register", { name: "manager", password }, "");
  const adminToken = issued;
  db.users.manager.admin = true;
  const admin = (action, data = {}) => dispatch(action, data, adminToken);
  // 管理員不用改成已畢業，仍須驗證領養答案與交易。
  check.throws(() => admin("adopt", { pet: "貓", answer: "いぬ" }));
  check.equal(admin("adopt", { pet: "貓", answer: "ねこ" }).pets.length, 1);
  check.ok(admin("bossStart", { level: "N5" }).battle);
  admin("flee");
  check.ok(admin("start", { kind: "中型首領" }).battle);
  check.equal(admin("flee").learned, 0);
  check.equal(admin("state").kanaPassed, false);
  check.throws(() => admin("buy", { id: "missing" }));
  const foodOrder = {id:"food",quantity:10,requestId:"food-ten"};
  for (const quantity of [0,-1,1.5,51,"10"]) check.throws(()=>admin("buyFoodBatch",{...foodOrder,quantity}));
  check.throws(()=>admin("buyFoodBatch",{...foodOrder,id:"sofa"}));
  const manager = db.users.manager;
  const originalCoins = manager.coins;
  manager.coins = 199;
  check.throws(()=>admin("buyFoodBatch",foodOrder));
  check.equal(manager.coins,199);
  manager.coins = 200;
  check.equal(admin("buyFoodBatch",foodOrder).purchased,10);
  check.equal(manager.coins,0);
  manager.coins = originalCoins + 200;
  check.throws(()=>admin("buyFoodBatch",foodOrder));
  manager.coins = originalCoins;
  dispatch("register", { name: "traveler", password }, "");
  const token = issued;
  const player = db.users.traveler;
  const play = (action, data = {}) => dispatch(action, data, token);
  db.items = db.items.filter(i => i[0] !== "food");
  initializeCatalog();
  const food = db.items.find(i => i[0] === "food");
  check.equal(food[2],20);
  food[7] = "FALSE";
  food[2] = 31;
  initializeCatalog();
  check.equal(food[7],false);
  check.equal(food[2],31);
  admin("adminDeleteItem",{id:"food"});
  initializeCatalog();
  check.throws(()=>play("buy",{id:"food"}));
  admin("adminRestoreItem",{id:"food"});
  food[2] = 20;
  check.equal(db.items.filter(i=>i[0]==="food").length,1);
  const add = { id:"product-test", name:"測試", price:1, category:"家具", description:"", source:"sofa" };
  check.throws(()=>play("adminCreateItem",add));
  check.throws(()=>admin("adminCreateItem",{...add,image:"data:image/svg+xml;base64,AA=="}));
  check.throws(()=>admin("adminCreateItem",{...add,image:"A".repeat(32001)}));
  check.equal(admin("adminCreateItem",add).items.find(i=>i[0]===add.id)[8],"item-sofa");
  const learner = { learned: 0, kanaExtra: 0 };
  const rowSizes = [5,5,5,5,5,5,5,3,5,2,1,5,5,5,5,5,...Array(12).fill(3)];
  for (const width of rowSizes) {
    const plan = planLessons(learner);
    check.equal(plan.length, width);
    const keys = plan.flatMap(i => [...lessons, ...supplement][i].pairs.map(pair => pair[0]));
    const ready = nextPractice(learner);
    check.deepEqual(ready.indices, plan);
    for (const i of plan) advanceLesson(learner,i);
    for (const q of [ready.pack.q, ...ready.pack.queue]) {
      check.ok(keys.some(key => q.text.startsWith("「"+key+"」")),q.text);
      check.equal(new Set(q.options).size,4);
      if (q.kanaPair) {
        check.ok(q.options.includes(q.answer) && keys.includes(q.answer));
      } else if (width === 5) {
        const line = plan.map(i => [...lessons, ...supplement][i].pairs[0][1]);
        check.ok(q.options.every(option=>line.includes(option)));
      }
    }
  }
  check.equal(nextLesson(learner),null);
  check.deepEqual(planLessons({learned:37}),[37]);
  check.equal(nextPractice({learned:47,kanaPassed:true}).pack.q.topicKey[0],1);
  const allPrompts=new Set();
  check.equal(n5Topics.length,lessons.length-46);
  for(let index=46; index<lessons.length; index++){
    const student={learned:index+1,kanaPassed:true,recentPractice:[]};
    check.ok(availableQuestions({...student,battle:{kind:"中型首領"}}).some(q=>q.topicKey));
    const pool=topicQuestions(index);
    check.ok(pool.length>=30);
    for(const q of pool){
      allPrompts.add(q.text);
      const word=n5Topics[index-46].pairs[q.topicKey[1]][0];
      if (/^[一-龥]+$/.test(word)) {
        check.match(q.text,/讀音|對應哪個漢字詞/);
        check.ok(q.options.every(x=>q.topicKey[2]?/^[一-龥]+$/.test(x):/^[ぁ-ん]+$/.test(x)));
      } else if (!q.topicKey[2]) check.ok(q.options.every(x=>!/[ぁ-ヿ]/.test(x)),q.text);
      check.equal(new Set(q.options).size,4);
      check.ok(q.options.includes(q.answer));
      check.equal(q.answer,n5Answer(n5Topics[index-46].pairs[q.topicKey[1]],q.topicKey[2]));
    }
    for(let variant=0;variant<3;variant++){
      const pack=preparePractice(student,true,variant);
      const batch=[pack.q,...pack.queue];
      check.equal(new Set(batch.map(q=>q.text)).size,9);
      const words=batch.slice(0,4).map(q=>q.topicKey[1]);
      check.equal(new Set(words).size,4);
      check.ok(words.every(k=>Math.floor(k/4)===variant));
    }
    const seen=new Set();
    for(let times=0;times<6;times++){
      const pack=preparePractice(student,times===0);
      for(const q of [pack.q,...pack.queue.slice(0,3)]){
        check.ok(!seen.has(q.text),q.text);
        seen.add(q.text); student.recentPractice.push(q.text);
      }
    }
  }
  check.equal(allPrompts.size,1000);
  // 用實際開戰、答題和結算流程連刷。預排過但玩家沒看過的題目仍可用。
  dispatch("register",{name:"drill",password},"");
  const drillToken = issued, drill = db.users.drill;
  const run = (a,b={})=>dispatch(a,b,drillToken);
  drill.learned = 46;
  for (const level of [46,56]) {
    drill.learned = level;
    drill.kanaPassed = level > 46;
    const seen = new Set();
    for (let battle=0;battle<12;battle++) {
      const view = run("start",{kind:"中型首領"});
      check.ok(view.battle.preview.every(q=>!("answer" in q)));
      const steps = [];
      let hp = drill.battle.hp;
      for (const q of [drill.battle.q,...drill.battle.queue]) {
        const key = practiceKey(q.text);
        check.ok(!seen.has(key),"重複題目 "+key);
        seen.add(key);
        check.ok(q.options.includes(q.answer));
        steps.push({id:q.id,answer:q.answer});
        hp -= rules().damage * (steps.length>=5 ? rules().five : steps.length>=3 ? rules().triple : 100) / 100;
        if (hp<=0) break;
      }
      run("answer",{...steps.at(-1),prior:steps.slice(0,-1)});
      check.ok(!drill.battle);
    }
    console.log("PASS 12 elite fights", level, seen.size, "unique");
  }
  for (let variant=0;variant<3;variant++) {
    const seen = new Set();
    for(let n=0;n<2;n++) {
      run("start",{kind:"小怪",reviewLesson:47,variant});
      const steps = [drill.battle.q,...drill.battle.queue].slice(0,4).map(q=>{
        check.equal(Math.floor(q.topicKey[1]/4),variant);
        check.ok(!seen.has(q.text),q.text);
        seen.add(q.text);
        return {id:q.id,answer:q.answer};
      });
      run("answer",{...steps[3],prior:steps.slice(0,3)});
      check.ok(!drill.battle);
    }
  }
  console.log("PASS 107 kana, row boundaries, N5 next lesson focus");
  check.throws(() => play("adopt", { pet: "貓", answer: "ねこ", admin: true }));
  check.throws(() => play("bossStart", { level: "N5", admin: true }));
  check.throws(() => play("learn", { indices: [0, 2] }));
  check.equal(player.learned, 0);
  check.throws(() => dispatch("register", { name: "traveler", password }, ""));
  check.throws(() => play("adminRules", {}));
  check.throws(() => play("layoutPublish"));
  check.throws(() => play("place", { uid: "invalid", x: 20, y: 80 }));
  check.throws(() => play("buy", { id: "missing" }));
  check.throws(() => play("buy", { id: "rug" }));
  admin("adminAdjust", { name: player.name, kind: "coins", delta: 5000 });
  const order = { id: "rug", requestId: "same" };
  play("buy", order);
  check.throws(() => play("buy", order));
  const uid = player.bag[0].uid;
  play("place", { uid, x: -1, y: 10 });
  check.equal(player.room[uid][1], 86.5);
  const change = { uid, angle: -35, scale: 125 };
  play("transformFurniture", change);
  check.equal(player.bag[0].angle, -35);
  check.equal(player.bag[0].scale, 125);
  check.throws(() => play("transformFurniture", { ...change, scale: 201 }));
  check.throws(() => play("transformFurniture", { ...change, angle: 181 }));
  play("lockFurniture", { uid });
  check.throws(() => play("transformFurniture", change));
  check.throws(() => play("place", { uid, x: 4, y: 90 }));
  play("lockFurniture", { uid });
  admin("layoutDraft", {
    config: { "home:rug-bounds": { x: 15, y: 77, sx: 5, sy: 2 } },
  });
  admin("layoutPublish");
  play("place", { uid, x: 95, y: 60 });
  check.equal(player.room[uid][0], 65);
  check.equal(player.room[uid][1], 78.84);
  admin("layoutRestore", { version: 0 });
  play("unplace", { uid });
  const balance = player.coins;
  play("sell", { uid });
  check.equal(
    player.coins,
    balance + Math.floor(db.items.find((p) => p[0] === "rug")[2] * 0.8),
  );
  play("learn", { index: 0 });
  play("start");
  const first = player.battle.q;
  play("answer", { id: first.id, answer: first.answer });
  check.notEqual(player.battle.q.text, first.text);
  check.throws(() => play("answer", { id: first.id, answer: first.answer }));
  const wrong = player.battle.q;
  const review = play("answer", {
    id: wrong.id,
    answer: wrong.options.find((x) => x !== wrong.answer),
  });
  check.ok(review.feedback.includes(wrong.answer));
  check.equal(player.battle.streak, 0);
  play("nextQuestion", { id: wrong.id });
  play("flee");
  for (let index = 1; index < 46; index++) play("learn", { index });
  play("kanaStart");
  const oldTest = {index:15,score:11,questions:Array(15).fill(null).concat([
    {id:"old1",text:"さ（　）すせそ　空格填什麼？",answer:"し",options:["そ","さ","す","し"]},
    {id:"old2",text:"サシ（　）セソ　空格填什麼？",answer:"ス",options:["サ","シ","ス","ソ"]}
  ])};
  repairKanaGaps(oldTest);
  check.equal(oldTest.index,15);
  check.equal(oldTest.score,11);
  for (const q of oldTest.questions.slice(15)) {
    check.equal(new Set(q.options).size,4);
    check.ok(q.options.includes(q.answer));
    check.ok(q.options.every(o=>!q.text.includes(o)));
  }
  const exam = player.kanaTest.questions;
  for (let run = 0; run < 100; run++) {
    const sample = graduationQuestions();
    check.equal(sample.filter((q) => q.script === 0).length, 25);
    for (let i = 0; i < 4; i++)
      check.equal(sample.filter((q) => q.type === i).length, [30, 8, 4, 8][i]);
    const mixed = sample.filter((q) => q.mode !== "gap");
    check.equal(mixed.length, 44);
    mixed.forEach((q, i) => check.equal(q.mode, i % 2 ? "kana" : "romaji"));
    for (const q of sample) {
      check.equal(new Set(q.options).size, 4);
      check.ok(q.options.includes(q.answer));
      if (q.type === 3) {
        const rows = kanaGroups[3];
        const find = (v) =>
          rows.find((r) => r[q.mode === "kana" ? q.script : 2] === v);
        const mark = (v) =>
          find(v)[0]
            .normalize("NFD")
            .match(/[\u3099\u309a]/)?.[0] || "";
        const same = q.options.filter((v) => mark(v) === mark(q.answer));
        check.equal(same.length, mark(q.answer) === "\u309a" ? 3 : 4);
      }
      if (q.mode === "gap") {
        const row = q.text.replace("（　）", q.answer).split("　")[0];
        check.ok((q.script ? kata : kana).includes(row));
        check.ok(q.options.every((o) => o === q.answer || !row.includes(o)));
      } else if (q.mode === "kana") {
        const matches = kanaGroups[q.type].filter(
          (r) => r[2] === q.text.split(" ")[0],
        );
        check.equal(matches.length, 1);
        check.equal(matches[0][q.script], q.answer);
      }
    }
  }
  check.equal(supplement.length, 61);
  check.equal(nextLesson(player), lessons.length);
  play("learn", { index: nextLesson(player) });
  check.equal(player.kanaExtra, 1);
  for (let i = 1; i < supplement.length; i++)
    play("learn", { index: nextLesson(player) });
  check.equal(nextLesson(player), null);
  check.equal(player.kanaExtra, 61);
  check.equal(exam.length, 50);
  check.equal(exam.filter((q) => q.script === 0).length, 25);
  for (const q of exam) {
    check.equal(new Set(q.options).size, 4);
    play("kanaAnswer", { id: q.id, answer: q.answer });
  }
  check.ok(player.kanaPassed);
  play("adopt", { pet: "貓", answer: "ねこ" });
  play("petActive", { index: 0 });
  for(let i=0;i<2;i++) check.equal(play("petActive",{index:0,active:true,compact:true}).pets[0].active,true);
  check.equal(play("namePet",{index:0,name:"小雪",compact:true}).pets[0].nickname,"小雪");
  play("namePet", { index: 0, name: "小花" });
  for (let i = 0; i < 3; i++) {
    play("buy", { id: "food" });
    play("feed", { index: 0 });
  }
  check.equal(player.pets[0].feeds, 3);
  const wear = db.items.find((i) => i[6] === "貓");
  play("buy", { id: wear[0] });
  play("petWear", { id: wear[0], index: 0 });
  check.throws(()=>play("adopt",{pet:"小熊",answer:"ねこ"}));
  play("adopt",{pet:"小熊",answer:"くま"});
  play("namePet",{index:1,name:"栗子"});
  play("buy",{id:"petwear-14"});
  check.throws(()=>play("petWear",{id:"petwear-14",index:1}));
  for(let j=0;j<3;j++){
    play("buy",{id:"food"});
    play("feed",{index:1});
  }
  play("petWear",{id:"petwear-14",index:1});
  play("petActive",{index:1});
  check.equal(player.pets[1].wear,"petwear-14");
  check.equal(player.pets[1].nickname,"栗子");
  check.ok(player.pets[1].active);
  play("nameHouse", { name: "庭院" });
  play("look", { hero: "0", clothes: "基本服" });
  for (const kind of ["小怪", "中型首領", ...bossLevels]) {
    const boss = bossLevels.includes(kind);
    if (boss) play("bossStart", { level: kind });
    else play("start", { kind });
    const texts = new Set(),
      before = player.coins;
    const size = new Set(availableQuestions(player).map((q) => q.text)).size;
    let n = 0,
      last;
    while (player.battle && n < 55) {
      const q = player.battle.q;
      check.equal(new Set(q.options).size, 4);
      if (n < size) check.ok(!texts.has(q.text));
      texts.add(q.text);
      last = { id: q.id, answer: q.answer };
      play("answer", last);
      n++;
      if (n === 3) check.equal(player.battle.hp, player.battle.max - 70);
      if (n === 5 && player.battle)
        check.equal(player.battle.hp, player.battle.max - 140);
    }
    check.equal(player.coins, before + (boss ? 1100 : kind === "中型首領" ? 165 : 110));
    check.throws(() => play("answer", last));
  }
  const row = {
    prompt: "あ",
    answer: "a",
    option2: "i",
    option3: "u",
    option4: "e",
    lesson: 0,
  };
  admin("adminImport", { rows: [row] });
  check.throws(() =>
    admin("adminImport", { rows: [{ ...row, option2: "a" }] }),
  );
  admin("adminToggleQuestion", { id: db.extra[0].id });
  check.ok(db.extra[0].disabled);
  admin("adminLesson", { index: 1, note: "測試" });
  check.equal(play("state").lessons[1].note, "測試");
  check.equal(rules().eliteReward,150);
  check.throws(()=>admin("adminRules",{...rules(),eliteReward:0}));
  check.equal(rules().bossReward,1000);
  check.throws(()=>admin("adminRules",{...rules(),bossReward:-1}));
  admin("adminRules",{...rules(),eliteReward:200,bossReward:1200});
  check.equal(new Set(bossBank.N5.map(row=>row[0])).size,43);
  for(const row of bossBank.N5){
    check.equal(row.length,6);
    check.equal(row[0].split("（　）").length,2);
    check.equal(new Set(row.slice(1,5)).size,4);
  }
  const bossBefore=player.coins;
  play("bossStart",{level:"N5"});
  check.equal(new Set([player.battle.q,...player.battle.queue].map(q=>q.text)).size,41);
  while(player.battle){
    const q=player.battle.q;
    play("answer",{id:q.id,answer:q.answer});
  }
  check.equal(player.coins,bossBefore+1320);
  check.equal(rules().reward,100);
  const prior=player.coins;
  play("start",{kind:"中型首領"});
  while(player.battle){
    const q=player.battle.q;
    play("answer",{id:q.id,answer:q.answer});
  }
  check.equal(player.coins,prior+220);
  admin("adminDefaults",{});
  check.equal(rules().bossReward,1000);
  check.equal(rules().eliteReward,150);
  admin("adminRules", { ...rules(), normal: 110 });
  check.equal(play("start").battle.hp, 110);
  play("flee");
  const rows = rowsFrom(snapshot());
  const cells = Object.fromEntries(
    Object.entries(rows).map(([name, values]) => [
      name,
      values.map((row) => row.map(cell).map(decode)),
    ]),
  );
  verifyRows(rows, cells);
  const restored = restoreRows(cells);
  check.equal(restored.Players.traveler.pets[0].wear, wear[0]);
  check.equal(restored.Players.traveler.password, player.password);
  cells.PlayerAuth.pop();
  check.throws(() => verifyRows(rows, cells));
  const name = player.name;
  admin("adminDisable", { name });
  check.throws(() => play("state"));
  check.throws(() => dispatch("login", { name, password }, ""));
  admin("adminEnable", { name });
  const updated = crypto.randomUUID();
  admin("adminReset", { name, password: updated });
  check.throws(() => dispatch("login", { name, password }, ""));
  dispatch("login", { name, password: updated }, "");
  sessionExpiry.set(issued, 0);
  check.throws(() => dispatch("state", {}, issued));
  // 新帳號直接應試，驗證門檻、保留實際研習數和舊 N5 課號。
  dispatch("register", { name: "early", password }, "");
  const early = issued;
  for (const score of [44, 45]) {
    dispatch("kanaStart", {}, early);
    const qs = db.users.early.kanaTest.questions;
    for (const [i, q] of qs.entries()) {
      const answer =
        i < score ? q.answer : q.options.find((a) => a !== q.answer);
      dispatch("kanaAnswer", { id: q.id, answer }, early);
    }
    check.equal(!!db.users.early.kanaPassed, score >= 45);
  }
  check.equal(nextLesson(db.users.early), 46);
  const start = dispatch("start", {}, early);
  check.ok(start.battle.q.text.includes("問候"));
  check.ok(db.users.early.battle.queue.every(q=>q.topicKey[0]===0 && q.topicKey[1]<4));
  dispatch("flee", {}, early);
  check.equal(db.users.early.kanaBeforePass, 0);
  const earlyPlay=(a,b={})=>dispatch(a,b,early);
  const testUser=db.users.early;
  const trial=earlyPlay("kanaStart");
  check.equal(trial.kanaTest.preview.length,50);
  check.ok(trial.kanaTest.preview.every(q=>!("answer" in q)));
  const steps=testUser.kanaTest.questions.map(({id,answer})=>({id,answer}));
  check.throws(()=>earlyPlay("kanaAnswer",{...steps[49],prior:[steps[0],steps[2]]}));
  check.equal(testUser.kanaTest.index,0);
  check.match(earlyPlay("kanaAnswer",{...steps[49],prior:steps.slice(0,49)}).feedback,/全部正確！50\/50/);
  check.throws(()=>earlyPlay("kanaAnswer",steps[49]));
  const full=earlyPlay("state");
  const partial=earlyPlay("state",{materialVersion:full.materialVersion,playing:true});
  check.ok(!partial.lessons);
  const hp=earlyPlay("bossStart",{level:"N5"}).battle;
  const batch=[];
  let life=hp.hp;
  for (const q of hp.preview) {
    const answer=q.options.find(x=>q.text.replace("（　）",x)===q.example);
    check.ok(answer);
    batch.push({id:q.id,answer});
    life-=rules().damage*(batch.length>=5?rules().five:batch.length>=3?rules().triple:100)/100;
    if(life<=0) break;
  }
  const win=earlyPlay("answer",{...batch.at(-1),prior:batch.slice(0,-1)});
  check.equal(win.bossWins.N5,1);
  check.throws(()=>earlyPlay("answer",batch.at(-1)));
  earlyPlay("adopt",{pet:"貓",answer:"ねこ"});
  for(let i=0;i<3;i++) earlyPlay("buy",{id:"food"});
  const feeds=testUser.bag.map(x=>({uid:x.uid,index:0}));
  check.throws(()=>earlyPlay("feedBatch",{feeds:[feeds[0],feeds[0]]}));
  check.equal(testUser.bag.length,3);
  const small=earlyPlay("feedBatch",{feeds,compact:true});
  check.equal(small.pets[0].feeds,3);
  check.equal(small.bag.length,0);
  check.throws(()=>earlyPlay("feedBatch",{feeds}));
  check.equal(lessonIndex(63),lessons.length);
  for(let j=0;j<lessons.length+supplement.length;j++) check.equal(lessonIndex(storedLesson(j)),j);
  check.equal(requiredBoss({learned:lessons.length,kanaPassed:true}),"N5");
  check.equal(requiredBoss({learned:lessons.length,kanaPassed:true,bossWins:{N5:1}}),null);
  check.throws(()=>earlyPlay("adminClearStudy",{name:"early",confirmName:"early"}));
  check.throws(()=>admin("adminClearStudy",{name:"early",confirmName:"other"}));
  testUser.coins+=2000;
  earlyPlay("buy",{id:"chair"});
  const keptChair = testUser.bag.at(-1).uid;
  earlyPlay("place",{uid:keptChair,x:43,y:80});
  const roomBefore=JSON.stringify(testUser.room);
  admin("adminDeleteItem",{id:"chair"});
  check.throws(()=>earlyPlay("buy",{id:"chair"}));
  check.equal(JSON.stringify(testUser.room),roomBefore);
  check.ok(earlyPlay("state").bag.some(i=>i.uid===keptChair));
  admin("adminRestoreItem",{id:"chair"});
  check.equal(earlyPlay("state").items.filter(i=>i[0]==="chair"&&!i[7]).length,1);
  const preservedCoins=testUser.coins;
  earlyPlay("kanaStart");
  admin("adminClearStudy",{name:"early",confirmName:"early"});
  check.throws(()=>earlyPlay("state"));
  check.equal(testUser.coins,preservedCoins);
  check.equal(JSON.stringify(testUser.room),roomBefore);
  check.equal(testUser.pets[0].feeds,3);
  check.equal(testUser.learned,0);
  check.ok(!testUser.kanaTest && !testUser.kanaPassed && !testUser.battle && testUser.studyEpoch);
  check.equal(testUser.bossWins.N5,1);
  check.equal(Object.keys(testUser.stageWins).length,0);
  admin("adminDeleteUser", { name });
  check.ok(!Object.hasOwn(db.users, name));
}
console.log(
  "PASS V34 accounts, permissions, shopping, rug, layouts, kana, pets, combo, five bosses, migration checks",
);

// 檢查每個既有情境的氣泡、雙方發言與逐句提示。
const examView = vm.createContext({window:{addEventListener(){}},lessons:vm.runInContext("[...lessons,...supplement]",ctx)});
vm.runInContext(require("node:fs").readFileSync("website/journey.js","utf8"),examView);
for(let i=0;i<50;i++) {
  examView.qs=vm.runInContext("graduationQuestions()",ctx);
  assert.ok(vm.runInContext("qs.every(q=>kanaSolution(q,lessons)===q.answer)",examView));
}
const metrics=vm.runInContext("(()=>{const u=db.users.manager;const a=state(u);return [a,state(u,a.materialVersion)]})()",ctx);
console.log("PASS 2500 kana previews, batch victory, feeds, reset. Full / cached bytes",metrics.map(x=>Buffer.byteLength(JSON.stringify(x))));
const practiceChecks=vm.runInContext(`(()=>{
  const questions = [...n5Topics.flatMap((_,i)=>topicQuestions(i+46)),
    ...availableQuestions({learned:46,kanaExtra:supplement.length,battle:{kind:"中型首領"}})
      .filter(q=>q.kanaPair||q.kanaSound)];
  const items=previewDeck({battle:{q:questions[0],queue:questions.slice(1)}});
  return items.map((q,i)=>[q,questions[i].answer]);
})()`,ctx);
const view = vm.createContext({
  practiceChecks, allLessons:examView.lessons,
  window: { addEventListener() {} },
  document: { addEventListener() {} },
  S: { lessons: vm.runInContext("lessons", ctx) },
  current: { id: 1 },
  replay: -1,
  assert,
});
vm.runInContext(
  ["n5", "lessons", "preview", "learn", "journey"]
    .map((n) => require("node:fs").readFileSync("website/" + n + ".js", "utf8"))
    .join("\n") +
    `
const route={events:[]};
const originalLessons=S.lessons;
S.lessons=allLessons;
for (const [q,answer] of practiceChecks) {
  assert.ok(!("answer" in q));
  assert.equal(cachedSolution({preview:[q],q,batchReview:true})?.answer,answer,q.text);
}
S.lessons=originalLessons;
for (const [from,variant,text] of [[52,0,"九時"],[52,1,"十時"],[52,2,"午後二時"],[59,0,"九時"],[63,1,"正午"],[70,0,"二時"]]) {
  rememberMeeting(from,variant);
  S.nextLesson=from+1;
  current={id:from+1};
  enterVillage(current);
  assert.equal(current.skin,S.lessons[from].villager);
  const intro=lessonTurn().jp;
  assert.ok(intro.includes(text),intro);
  assert.equal(lessonTurn().jp,intro);
}
route.meeting=null;

for(const [key, [prior]] of Object.entries(reunions)) {
 const index=Number(key),skin=S.lessons[index].villager;
 assert.equal(S.lessons[prior].villager,skin);
 route.events=[{type:"npc",story:1,skin,lessons:[prior]}];
 assert.ok(villageIntro(index,{skin},"こんにちは","你好").tip);
 assert.ok(!villageIntro(index,{skin:99},"こんにちは","你好").tip);
}
route.events=[];
for(let i=46;i<S.lessons.length;i++){
 S.nextLesson=i
 for(const variant of [1,2]){
   current={id:"alt-"+i+"-"+variant,skin:S.lessons[i].villager,variant};
   for(let j=0;j<3;j++){
     const line=lessonTurn();
     assert.ok(line.jp&&line.zh&&line.bubble&&line.tip);
     assert.equal(line.last,j===2);
     turn++;
   }
 }
 current={id:i,skin:S.lessons[i].villager};
 const a=lessonTurn()
 assert.ok(!a.last&&a.tip&&a.bubble&&a.zh)
 turn++
 const b=lessonTurn()
 assert.ok(b.player&&b.tip&&b.bubble&&b.zh)
 let line=b
 while(!line.last){turn++;line=lessonTurn();assert.ok(line.bubble&&line.zh&&line.tip&&turn<20)}
 assert.ok(turn>=2&&turn<=4,a.lesson.title)
 assert.ok(!/[？?]$/.test(line.jp))
 if(a.lesson.title==="飲食"){assert.ok(b.zh.includes("我吃了"));assert.ok(line.player&&line.jp.includes("パン"))}
}
`,
  view,
);
console.log("PASS early exam 44/45, 87 N5 scenes, 1000 topic prompts, six battles per lesson");

// 合成資料驗證密碼救援，避免讀寫開發者存檔。
const resetManager = require("../recover-manager.cjs");
const data = {
  pepper: "test",
  store: {
    Players: { manager: { admin: true, coins: 123 }, other: { coins: 456 } },
    Sessions: [
      ["a", "manager"],
      ["b", "other"],
    ],
  },
};
const fresh = resetManager(data);
ctx.fresh = fresh;
ctx.record = data.store.Players.manager;
assert.ok(vm.runInContext("hash(fresh,record.salt)===record.password", ctx));
assert.equal(data.store.Players.manager.coins, 123);
assert.equal(data.store.Players.other.coins, 456);
assert.deepEqual(data.store.Sessions, [["b", "other"]]);
console.log("PASS local manager recovery with synthetic records");

// 模擬不同移速與幀率，檢查連續行走的半步間隔。
vm.runInNewContext(
  require("node:fs").readFileSync("website/movement.js", "utf8") + `
  for (const dt of [8, 16, 33, 50]) {
    for (const [x,y,h] of [[1,0,600],[8,8,160],[30,0,120]]) {
      walkPhase = 0;
      let last = 0;
      for (let ms=dt; ms<=5000; ms+=dt) {
        const before = walkPhase < .5;
        advanceWalk(x,y,h,dt);
        if (before !== (walkPhase < .5)) {
          assert.ok(ms-last >= 480-dt && ms-last <= 600+dt);
          last = ms;
        }
      }
      assert.ok(last > 4300);
    }
  }`,
  { assert, window: { addEventListener() {} }, document: { addEventListener() {} }, requestAnimationFrame() {} },
);
console.log("PASS walk cadence across 12 speed and frame combinations");

// 同一組腳底碰撞判定，分別測左右出口、封路及往下走。
vm.runInNewContext(
  require("node:fs").readFileSync("website/movement.js", "utf8") + `
  const bounds = {x:3, sx:81};
  for (const [left, right, expected] of [[3,50,1],[30,84,-1],[3,84,0]]) {
    obstacles = [{left, right, back:0, front:82}];
    roomX = 40;
    roomY = 82;
    detour = null;
    const p = walkAround({x:40,y:81},0,-1,1,bounds);
    assert.equal(Math.sign(p.x - 40), expected);
    assert.equal(p.y, 82);
  }
  obstacles = [{left:38,right:52,back:75,front:84}];
  roomY = 75;
  assert.equal(walkAround({x:40,y:76},0,1,1,bounds).x,39);
  `,
  {
    assert, roomX:40, roomY:82, floorPoint:(x,y) => ({x,y}),
    window: { addEventListener() {} }, document: { addEventListener() {} },
    requestAnimationFrame() {},
  },
);
console.log("PASS room detours left, right, blocked and downward");


// 在付款回覆前連拖兩次，僅保留最後座標。失敗時不留下房內物件或待送的放置操作。
for (const accepted of [true,false]) {
  const code = ["bounds","shop","furnishing"].map(file=>
    require("node:fs").readFileSync("website/"+file+".js","utf8")).join("\n");
  const jobs = [];
  const held = {dataset:{uid:"temp"}};
  vm.runInNewContext(code + `
    const order = {preview:{uid:"temp",id:"asset30"}};
    shopOrders.push(order);
    queueFurniture("place",{uid:"temp",x:45,y:82});
    queueFurniture("place",{uid:"temp",x:50,y:43});
    assert.equal(S.bag.length,0);
    assert.equal(S.room.temp[1],43);
    settlePurchase(order,accepted ? {uid:"real",id:"asset30"} : null);
    assert.equal(S.room.temp,undefined);
    assert.equal(pendingFurniture.has("temp"),false);
    assert.equal(held.dataset.uid,accepted ? "real" : "");
    assert.equal(jobs[0].entry.last===jobs[0],false);
    if (accepted) {
      assert.equal(S.room.real[1],43);
      assert.equal(pendingFurniture.get("real").last.data.uid,"real");
    } else {
      assert.equal(jobs[1].entry.last,null);
      assert.equal(Object.keys(S.room).length,0);
    }
    assert.equal(furniturePoint("桌子",50,43).y,61);
  `,{accepted,held,assert,S:{bag:[],room:{}},busy:false,pendingSales:new Set(),
    document:{addEventListener(){},querySelector:()=>held},
    jobs,enqueueInventory(job){jobs.push(job)},render(){},item:()=>["asset30","泰迪熊",150,"家具"]});
}
console.log("PASS pending furniture placement, latest drag and rejected purchase");
