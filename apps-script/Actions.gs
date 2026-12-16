function dispatch(a, b, token) {
  let u = sessions.has(token) ? db.users[sessions.get(token)] : null;
  if (a === "register" || a === "login") {
    let n = String(b.name || "").trim(),
      p = String(b.password || "");
    assert(
      /^[\p{L}\p{N}_-]{2,24}$/u.test(n) && p.length >= 8 && p.length <= 128,
      "帳號2–24字，密碼8–128字",
    );
    if (a === "register") {
      assert(!Object.hasOwn(db.users, n), "帳號已存在");
      assert(
        !["__proto__", "constructor", "prototype"].includes(n),
        "無效帳號",
      );
      let salt = crypto.randomBytes(16).toString("hex");
      db.users[n] = {
        name: n,
        salt,
        password: hash(p, salt),
        admin: false,
        coins: 0,
        gems: 0,
        learned: 0,
        bag: [],
        room: {},
        pets: [],
        look: { hero: "1", clothes: "基本服" },
        kills: 0,
        feed: 0,
        claimed: false,
      };
    }
    u = db.users[n];
    assert(
      Object.hasOwn(db.users, n) && u && u.password === hash(p, u.salt),
      "帳號或密碼錯誤",
    );
    assert(!u.disabled, "帳號已停用");
    let t = crypto.randomBytes(32).toString("hex");
    sessions.set(t, n);
    sessionExpiry.set(t, Date.now() + 86400000);
    issued = t;
  } else {
    assert(
      u && !u.disabled && sessionExpiry.get(token) > Date.now(),
      "請先登入",
    );
    if (a === "logout") {
      sessions.delete(token);
      return {};
    }
  }
  if (a.startsWith("layout")) {
    if (["layoutDraft", "layoutPublish", "layoutRestore"].includes(a))
      manage(a, b, u);
    return layoutHandle(a, b, u);
  }
  if (u.date !== day()) {
    u.date = day();
    u.coins += rules().daily;
    u.kills = 0;
    u.feed = 0;
    u.claimed = false;
  }
  let result = {};
  if (a === "nameHouse" || a === "namePet") {
    let n = String(b.name || "").trim();
    assert(n.length > 0 && n.length <= 20, "名稱須為1–20字");
    if (a === "nameHouse") u.houseName = n;
    else {
      assert(Number.isInteger(b.index) && u.pets[b.index], "找不到寵物");
      u.pets[b.index].nickname = n;
    }
  }
  // 外觀存在單一背包物件，沿用 Inventory.extra，不改擺放座標。
  if (a === "transformFurniture") {
    const owned = u.bag.find((x) => x.uid === b.uid);
    assert(
      owned &&
        u.room[owned.uid] &&
        !owned.fixed &&
        db.items.find((i) => i[0] === owned.id)?.[3] === "家具",
      "請先放置並解除固定",
    );
    assert(
      Number.isInteger(b.angle) &&
        Math.abs(b.angle) <= 180 &&
        Number.isInteger(b.scale) &&
        b.scale >= 50 &&
        b.scale <= 200,
      "角度或尺寸超出範圍",
    );
    owned.angle = b.angle;
    owned.scale = b.scale;
  }
  if (a === "lockFurniture") {
    const owned = u.bag.find((x) => x.uid === b.uid);
    assert(owned && u.room[b.uid], "未擺放家具");
    owned.fixed = !owned.fixed;
  }
  if (a === "unplace" || a === "place" || a === "sell")
    assert(!u.bag.find((x) => x.uid === b.uid)?.fixed, "請先解除固定");
  if (a === "unplace") {
    assert(
      u.bag.some((x) => x.uid === b.uid),
      "找不到家具",
    );
    delete u.room[b.uid];
  }
  if (a === "learn") {
    const indices = b.indices ?? [b.index];
    assert(Array.isArray(indices) && indices.length > 0 &&
      indices.length <= (u.kanaPassed ? 1 : 5), "課程數量錯誤");
    const progress = { ...u };
    assert(indices.length <= planLessons(u).length, "請依同一行的課程順序學習");
    for (const index of indices) {
      assert(Number.isInteger(index) && index === nextLesson(progress), "課程順序錯誤");
      advanceLesson(progress, index);
    }
    u.learned = progress.learned;
    if (progress.kanaExtra != null) u.kanaExtra = progress.kanaExtra;
    if (!u.battle) {
      const ready = u.nextPractice;
      u.practicePack = ready && JSON.stringify(ready.indices) === JSON.stringify(indices)
        ? ready.pack : preparePractice(u);
    }
  }
  repairKanaGaps(u.kanaTest);
  if (a === "kanaStart") {
    assert(!u.battle, "請先結束戰鬥");
    u.kanaTest = { index: 0, score: 0, questions: graduationQuestions() };
  }
  if (a === "kanaAnswer") {
    const t = u.kanaTest;
    const prior = b.prior || [];
    assert(t && Array.isArray(prior) && prior.length < 50, "試卷已變更");
    const steps = prior.concat([b]);
    let score = t.score;
    for (let i = 0; i < steps.length; i++) {
      const q = t.questions[t.index + i], step = steps[i];
      assert(q && step && q.id === step.id && q.options.includes(step.answer), "題目無效");
      if (q.answer === step.answer) score++;
    }
    t.score = score;
    t.index += steps.length;
    if (t.index === t.questions.length) {
      if (t.score >= Math.ceil(t.questions.length * 0.9)) {
        u.kanaPassed = true;
        if (u.learned < 46) {
          u.kanaBeforePass = u.learned;
          u.learned = 46;
        }
      }
      result.feedback =
        "五十音挑戰：" +
        (t.score === t.questions.length ? "全部正確！" : "") +
        t.score +
        "/" +
        t.questions.length +
        "，" +
        (t.score >= Math.ceil(t.questions.length * 0.9)
          ? "通過！已離開新手村"
          : "未通過，請再挑戰");
      delete u.kanaTest;
    }
  }
  if (a === "bossStart") {
    assert(u.admin || u.kanaPassed, "請先通過五十音挑戰");
    assert(!u.battle, "請先結束目前戰鬥");
    assert(bossLevels.includes(b.level), "無效難度");
    u.battle = {
      kind: b.level + "首領",
      level: b.level,
      hp: rules().boss,
      max: rules().boss,
      streak: 0,
      q: bossQuestion(b.level),
    };
  }
  if (a === "start") {
    assert(u.admin || u.learned > 0, "先學習第一課");
    if (!u.battle) {
      let kind = b.kind || "小怪";
      assert(["小怪", "中型首領", "N5首領"].includes(kind), "尚未開放");
      assert(u.admin || kind === "小怪" || u.learned >= 46, "先完成五十音");
      assert(
        u.admin || kind !== "N5首領" || u.learned === lessons.length,
        "先完成目前課程",
      );
      let max =
        kind === "小怪"
          ? rules().normal
          : kind === "中型首領"
            ? rules().elite
            : rules().boss;
      let pack = kind === "小怪" ? u.practicePack || preparePractice(u) : null;
      if (kind === "中型首領") {
        const student = {...battleStudent(u),battle:{kind}};
        pack = practiceBattle(student,kind,availableQuestions(student));
      }
      if (kind === "小怪" && b.reviewLesson != null) {
        assert(u.kanaPassed && Number.isInteger(b.reviewLesson) && b.reviewLesson >= 46 &&
          b.reviewLesson < u.learned && n5Topics[b.reviewLesson-46] &&
          [0,1,2].includes(b.variant), "尚未學過這一課");
        pack = preparePractice({...u, learned:b.reviewLesson+1},true,b.variant);
      }
      u.battle = pack
        ? { ...pack, hp: max, max }
        : { kind, hp: max, max, streak: 0, q: question({...battleStudent(u),battle:{kind}}) };
      rememberPractice(u,u.battle.q);
      delete u.practicePack;
    }
  }
  if (a === "flee") {
    u.battle = null;
    result.feedback = "已逃離戰鬥，沒有獎勵。";
  }
  if (a === "nextQuestion") {
    let v = u.battle;
    assert(v && v.review && b.id === v.q.id, "沒有待確認的解析");
    v.review = null;
    v.q = takeQuestion(u);
  }
  if (a === "answer" || (a === "useItem" && b.questionId)) {
    // 前端只傳作答與已讀解析，題序、正誤、連擊及獎勵全部重新核對。
    if (b.resumeId) resumeReview(u, b.resumeId);
    const prior = b.prior ?? [];
    assert(Array.isArray(prior) && prior.length <= (u.battle && u.battle.level ? 39 : 8), "答題筆數錯誤");
    for (const step of prior) {
      resolveAnswer(u, step, result);
      assert(u.battle && result.wrong === (step.reviewed === true), "戰鬥進度已變更");
      if (result.wrong) resumeReview(u, step.id);
    }
    if (a === "answer") {
      resolveAnswer(u, b, result);
      if (b.reviewed === true) resumeReview(u, b.id);
    } else assert(u.battle && u.battle.q.id === b.questionId, "道具題號已變更");
  }
  let item = db.items.find((i) => i[0] === b.id);
  if (a === "buy" || a === "buyFoodBatch") {
    const quantity = a === "buy" ? 1 : b.quantity;
    assert(a === "buy" || (b.id === "food" && b.requestId &&
      Number.isInteger(quantity) && quantity >= 1 && quantity <= 50), "無效飼料訂單");
    assert(item && !item[7] && u.coins >= item[2] * quantity, "金幣不足或商品不存在");
    if (b.requestId) {
      assert(
        typeof b.requestId === "string" && b.requestId.length <= 64,
        "無效交易序號",
      );
      assert(!u.purchases?.includes(b.requestId), "訂單已處理，請查看背包");
      u.purchases = [b.requestId, ...(u.purchases || [])].slice(0, 50);
    }
    u.coins -= item[2] * quantity;
    for (let i = 0; i < quantity; i++) u.bag.push({ uid: crypto.randomUUID(), id: item[0], price: item[2] });
  }
  if (a === "useItem") {
    let j = u.bag.findIndex((x) => x.uid === b.uid),
      x = u.bag[j],
      i = x && db.items.find((v) => v[0] === x.id);
    assert(i && (i[0] === "food" || i[3] === "道具"), "不是可使用消耗品");
    if (i[0] === "food") {
      assert(!b.questionId,"戰鬥道具錯誤");
      let pet = u.pets[b.index];
      assert(pet, "請選擇寵物");
      pet.feeds++;
      u.feed++;
      result.feedback =
        pet.feeds === rules().growth ? "寵物長大了！" : "餵食成功";
    } else {
      let v = u.battle;
      assert(v && v.q && !v.review, "只能在答題時使用道具");
      assert(!v.q.assisted, "本題已使用輔助道具");
      let wrong = v.q.options.filter((o) => o !== v.q.answer);
      assert(wrong.length >= 2, "本題無法再排除選項");
      v.q.options = v.q.options.filter((o) => !wrong.slice(0, 2).includes(o));
      v.q.assisted = true;
      result.feedback = "已排除兩個錯誤選項";
    }
    u.bag.splice(j, 1);
  }
  if (a === "sell") {
    let i = u.bag.findIndex((x) => x.uid === b.uid);
    assert(i >= 0, "沒有物品");
    let x = u.bag.splice(i, 1)[0];
    u.coins += Math.floor((x.price * rules().sale) / 100);
    delete u.room[x.uid];
  }
  if (a === "place") {
    let x = u.bag.find((x) => x.uid === b.uid);
    assert(
      x && db.items.find((i) => i[0] === x.id)?.[3] === "家具",
      "不是家具",
    );
    assert(Number.isFinite(b.x) && Number.isFinite(b.y), "座標錯誤");
    const name = db.items.find((i) => i[0] === x.id)[1];
    const point = furniturePoint(name,b.x,b.y,zone(layoutData.live,"home:rug-bounds"));
    u.room[x.uid] = [point.x, point.y];
  }
  if (a === "adopt") {
    assert((u.admin || u.kanaPassed) && u.pets.length < 3, "需完成五十音且最多三隻");
    assert(
      ["貓", "狗", "豬", "鴨子", "雞", "兔子","小熊"].includes(b.pet) &&
        b.answer ===
          {
            貓: "ねこ",
            狗: "いぬ",
            豬: "ぶた",
            兔子: "うさぎ",
            雞: "にわとり",
            鴨子: "あひる",
            小熊: "くま",
          }[b.pet],
      "領養題答案錯誤",
    );
    u.pets.push({ name: b.pet, feeds: 0, hat: false });
  }
  if (a === "petActive") {
    assert(u.pets[b.index], "找不到寵物");
    u.pets[b.index].active = typeof b.active === "boolean" ? b.active : !u.pets[b.index].active;
  }
  if (a === "petWear" && b.id === "") {
    assert(u.pets[b.index], "找不到寵物");
    delete u.pets[b.index].wear;
  }
  if (a === "petWear" && b.id !== "") {
    let p = u.pets[b.index],
      i = db.items.find((x) => x[0] === b.id);
    assert(
      p &&
        p.feeds >= rules().growth &&
        i &&
        i[6] === p.name &&
        u.bag.some((x) => x.id === b.id),
      "需要成年寵物及對應服裝",
    );
    p.wear = b.id;
  }
  if (a === "feedBatch") {
    const feeds = b.feeds;
    assert(Array.isArray(feeds) && feeds.length > 0 && feeds.length <= 12, "餵食數量錯誤");
    const used = new Set();
    for (const step of feeds) {
      assert(step && Number.isInteger(step.index) && u.pets[step.index] &&
        typeof step.uid === "string" && !used.has(step.uid) &&
        u.bag.some(x => x.uid === step.uid && x.id === "food"), "請確認寵物及剩餘飼料");
      used.add(step.uid);
    }
    u.bag = u.bag.filter(x => !used.has(x.uid));
    for (const step of feeds) u.pets[step.index].feeds++;
    u.feed += feeds.length;
  }
  if (a === "feed" || a === "dress") {
    let pet = u.pets[b.index],
      id = a === "feed" ? "food" : "hat",
      i = u.bag.findIndex((x) => x.id === id);
    assert(pet && i >= 0, "缺少用品");
    u.bag.splice(i, 1);
    if (a === "feed") {
      pet.feeds++;
      u.feed++;
    } else pet.hat = true;
  }
  if (a === "look") {
    assert(["0", "1"].includes(String(b.hero)), "無效角色");
    assert(
      b.clothes === "基本服" ||
        (b.clothes === "紫色外套" && u.bag.some((x) => x.id === "coat")),
      "尚未購買服裝",
    );
    u.look = { hero: String(b.hero), clothes: b.clothes };
  }
  if (a === "claim") {
    assert(u.kills >= 5 && u.feed >= 1 && !u.claimed, "尚未完成或已領取");
    u.claimed = true;
    u.coins += 100;
  }
  if (a.startsWith("admin")) {
    manage(a, b, u);
    if (a === "adminAsset") throw Error("圖片上傳功能已停用");
    if (a === "adminUpdateProduct") {
      let i = db.items.find((x) => x[0] === b.id);
      assert(
        i &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          typeof b.description === "string" &&
          b.description.length <= 500,
        "商品價格或說明不正確",
      );

      i[2] = b.price;
      i[5] = b.description;

      result.feedback = "商品已儲存";
    }
    if (a === "adminCreateUser") {
      let n = String(b.name || "").trim(),
        p = String(b.password || "");
      assert(
        /^[\p{L}\p{N}_-]{2,24}$/u.test(n) &&
          !Object.hasOwn(db.users, n) &&
          !["__proto__", "constructor", "prototype"].includes(n) &&
          p.length >= 8 &&
          p.length <= 128,
        "帳號或密碼不符合規格",
      );
      let salt = crypto.randomBytes(16).toString("hex");
      db.users[n] = {
        name: n,
        salt,
        password: hash(p, salt),
        admin: false,
        coins: 0,
        gems: 0,
        learned: 0,
        bag: [],
        room: {},
        pets: [],
        look: { hero: "1", clothes: "基本服" },
        kills: 0,
        feed: 0,
        claimed: false,
      };
    }
    if (a === "adminItem") {
      assert(
        /^[a-z0-9_-]+$/.test(b.id) &&
          b.name &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          ["家具", "寵物用品", "服裝", "道具"].includes(b.category),
        "商品資料錯誤",
      );
      assert(
        typeof (b.description ?? "") === "string" &&
          (b.description ?? "").length <= 500,
        "商品說明過長",
      );
      let old = db.items.findIndex((i) => i[0] === b.id),
        entry = [
          b.id,
          b.name,
          b.price,
          b.category,
          b.icon || db.items[old]?.[4] || "◇",
          b.description ?? db.items[old]?.[5] ?? "",
          ...(db.items[old] || []).slice(6),
        ];
      result.feedback = "商品價格及說明已儲存";
      if (old < 0) db.items.push(entry);
      else db.items[old] = entry;
    }
    if (a === "adminDeleteItem" || a === "adminRestoreItem") {
      let i = db.items.find((x) => x[0] === b.id);
      assert(i, "商品不存在");
      i[7] = a === "adminDeleteItem";
    }
    if (a === "adminCreateItem") {
      assert(
        /^[a-z0-9_-]{1,64}$/.test(b.id) &&
          !db.items.some((x) => x[0] === b.id) &&
          typeof b.name === "string" &&
          b.name.trim() &&
          b.name.length <= 80 &&
          Number.isSafeInteger(b.price) &&
          b.price >= 0 &&
          ["家具", "寵物用品", "服裝", "道具"].includes(b.category) &&
          typeof b.description === "string" &&
          b.description.length <= 500,
        "商品資料錯誤或 ID 重複",
      );
      let source = db.items.find((x) => x[0] === b.source);
      if (b.image !== undefined) {
        assert(typeof b.image === "string" && b.image.length <= 32000 &&
          b.image.length > 64 && (b.image.length - 23) % 4 === 0 &&
          /^data:image\/webp;base64,UklGR[A-Za-z0-9+/]{6}XRUJQVlA4[A-Za-z0-9+/]+={0,2}$/.test(b.image),
          "商品圖片格式不符或容量過大，請重新選圖");
        source = [null, null, null, b.category, "", "", null, false, b.image, crypto.randomUUID()];
      }
      assert(
        source && source[3] === b.category && !source[6],
        "請選擇同類型非專用服裝的既有圖片",
      );
      db.items.push([
        b.id,
        b.name.trim(),
        b.price,
        b.category,
        "",
        b.description,
        null,
        false,
        source[8] || "item-" + source[0],
        ...(source[9] ? [source[9]] : []),
      ]);
    }
    if (a === "adminDeleteUser") {
      assert(
        b.name !== u.name &&
          Object.hasOwn(db.users, b.name) &&
          !db.users[b.name].admin,
        "不能刪除自己或不存在帳號",
      );
      delete db.users[b.name];
      for (let [t, n] of sessions) if (n === b.name) sessions.delete(t);
    }
    if (a === "adminQuestion" || a === "adminEditQuestion") {
      saveQuestion(a, b);
    }
    if (a === "adminDeleteQuestion")
      db.extra = db.extra.filter((q) => q.id !== b.id);
    if (a === "adminAdjust") {
      let target = db.users[b.name];
      assert(Object.hasOwn(db.users, b.name) && target, "找不到帳號");
      let delta = b.delta;
      assert(
        Number.isSafeInteger(delta) && Math.abs(delta) <= 1000000,
        "數量錯誤",
      );
      if (b.kind === "coins" || b.kind === "gems") {
        assert(target[b.kind] + delta >= 0, "餘額不足");
        target[b.kind] += delta;
      } else {
        let product = db.items.find((i) => i[0] === b.kind);
        assert(product && Math.abs(delta) <= 100, "道具或數量錯誤");
        if (delta > 0) {
          for (let i = 0; i < delta; i++)
            target.bag.push({
              uid: crypto.randomUUID(),
              id: product[0],
              price: 0,
            });
        } else {
          let owned = target.bag.filter((x) => x.id === product[0]);
          assert(owned.length >= -delta, "持有數量不足");
          for (const x of owned.slice(0, -delta)) {
            delete target.room[x.uid];
            target.bag = target.bag.filter((y) => y.uid !== x.uid);
          }
        }
      }
      result.feedback = "玩家資料已更新";
    }
  }
  // 舊版已預排的題組在登入或重新整理時更新，進行中的戰鬥維持原題號。
  if (["login","state"].includes(a) && b.withLayout && !u.battle) {
    if (u.practicePack && u.practicePack.deckVersion !== 4) u.practicePack = preparePractice(u);
    if (u.nextPractice && u.nextPractice.pack?.deckVersion !== 4) u.nextPractice = nextPractice(u);
  }
  // 與原有請求合併，登入、村民教學或離開戰鬥時備妥下一組，不額外輪詢。
  if (!u.battle && (u.learned || u.admin) && (
    a === "flee" || a === "answer" ||
    (a === "login" && !u.practicePack) || (a === "kanaAnswer" && !u.kanaTest)
  )) u.practicePack = preparePractice(u, a !== "answer" && a !== "flee");
  if ((a === "login" && (!u.nextPractice ||
      JSON.stringify(u.nextPractice.indices) !== JSON.stringify(planLessons(u)))) ||
      a === "register" || a === "learn" ||
      (a === "answer" && !u.battle && !u.nextPractice) ||
      (a === "kanaAnswer" && !u.kanaTest) ||
      (a === "state" && b.withLayout === true && u.nextPractice === undefined)) {
    u.nextPractice = nextPractice(u);
  }
  if (u.battle && !u.battle.deckVersion) prepareDeck(u);
  if (["state","login","register"].includes(a) && b.withLayout === true) result.liveLayout = layoutData.live;
  if (a === "buyFoodBatch") return {coins:u.coins, bag:u.bag, pets:u.pets, feed:u.feed, purchased:b.quantity};
  if (b.compact === true && ["petActive","petWear","namePet","adopt"].includes(a)) return {pets:u.pets};
  if (b.compact === true && a === "dress") return {pets:u.pets,bag:u.bag};
  if (b.compact === true && (a === "place" || a === "unplace")) return {room:u.room};
  if (b.compact === true && a === "useItem" && b.questionId) return {bag:u.bag,questionId:u.battle.q.id,options:u.battle.q.options};
  if (b.compact === true && a === "look") return {look:u.look};
  if (b.compact === true && a === "sell") return {bag:u.bag,room:u.room,coins:u.coins};
  if (b.compact === true && (a === "feedBatch" || a === "buy"))
    return {purchasedUid:a==="buy" ? u.bag[u.bag.length-1].uid : undefined,coins:u.coins, bag:u.bag, pets:u.pets, feed:u.feed, growth:rules().growth};
  const view = state(u, b.materialVersion);
  if (b.playing === true) {
    delete view.users;
    delete view.extra;
  }
  // 已載入的圖片只傳版本識別碼。不可改動 db.items，以免空值寫回商品表。
  if (Array.isArray(b.knownImages) && b.knownImages.length) {
    const known = new Set(b.knownImages);
    view.items = view.items.map(i => {
      if (!i[9] || !known.has(i[9]) || !String(i[8]).startsWith("data:image/webp;base64,")) return i;
      const copy = i.slice();
      copy[8] = null;
      return copy;
    });
  }
  return { ...view, ...(b.playing === true ? {} : managementView(u)), ...result };
}

function resumeReview(u, id) {
  const battle = u.battle;
  assert(battle && battle.review && battle.q.id === id, "解析已變更");
  battle.review = null;
  battle.q = takeQuestion(u);
}

function resolveAnswer(u, b, result) {
  let v = u.battle;
  assert(v && v.q && !v.review && b.id === v.q.id, "題目已變更或等待確認");
  let ok = String(b.answer).trim().toLowerCase() === v.q.answer.toLowerCase();
  assert(v.q.options.includes(b.answer), "請選擇有效答案");
  result.checked = { id: v.q.id, answer: v.q.answer, explanation: v.q.explanation || "" };
  result.feedback = ok
    ? "答對！"
    : "正確答案：" +
      v.q.answer +
      (v.q.explanation ? "。解析：" + v.q.explanation : "");
  result.wrong = !ok;
  v.streak = ok ? v.streak + 1 : 0;
  if (ok)
    v.hp = Math.max(
      0,
      v.hp -
        rules().damage *
          (v.streak >= 5
            ? rules().five / 100
            : v.streak >= 3
              ? rules().triple / 100
              : 1),
    );
  if (!v.hp) {
    // 保留舊存檔的中型首領識別值，依伺服器戰鬥狀態發放獎勵。
    const settings = rules();
    const baseReward = v.level || v.kind === "N5首領"
      ? settings.bossReward
      : v.kind === "中型首領"
        ? settings.eliteReward
        : settings.reward;
    const reward = Math.round(
      baseReward *
        (1 + (u.pets.filter((p) => p.active).length * settings.bonus) / 100),
    );
    u.coins += reward;
    if (v.kind === "小怪") u.kills++;
    if (v.level) {
      if (u.bossWins == null) {
        u.bossWins = {};
      }
      if (u.stageWins) u.stageWins[v.level] = true;
      u.bossWins[v.level] = (u.bossWins[v.level] || 0) + 1;
    }
    u.battle = null;
    result.feedback = "勝利";
  } else if (ok) v.q = takeQuestion(u);
  else v.review = result.feedback;
}
