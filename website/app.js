function shopGroups(items) {
  const groups = new Map();
  for (const i of items) {
    let n = i[3];
    if (n === "家具")
      n =
        [
          ["沙發", /沙發/],
          ["床具", /床/],
          ["桌椅", /桌|椅|工作台/],
          ["家電", /冷氣|冰箱|電視/],
          ["地毯", /地毯/],
          ["玩偶", /娃娃|玩偶|泰迪熊|蝴蝶結貓/],
        ].find((x) => x[1].test(i[1]))?.[0] || "其他家具";
    if (!groups.has(n)) groups.set(n, []);
    groups.get(n).push(i);
  }
  return [...groups];
}
const $ = (s) => document.querySelector(s);
let page = document.body.dataset.page;
let facing = "right",
  overlay = "",
  editing = false,
  busy = false,
  position = 0,
  lastEncounter = 0;
let wrongFeedback = "",
  pages = {};
let replay = -1,
  roomX = 35,
  roomY = 81,
  roomFacing = "front",
  current = null,
  route = { events: [], next: 140, reviewed: 0, respawnV17: true },
  camera = 0,
  heroScreen = 25;
// 擊敗冷卻跟著地點走，複習和原路線共用。逃跑仍可在折返後重挑。
const respawnDelay = 180000;
function monsterReady(event, now) {
  if (event.type !== "monster") return true;
  const until = route.cooldowns?.[event.x];
  if (until > now) return false;
  if (until) {
    delete route.cooldowns[event.x];
    event.skin = 69 + Math.floor(Math.random() * 5);
  }
  return true;
}
function refreshMonstersAt(x) {
  for (const event of travelEvents()) {
    if (event.type !== "monster" || event.x === x) continue;
    if (event.dead || event.fled) {
      delete event.dead;
      delete event.fled;
    }
  }
}
function loadRoute() {
  try {
    let r = JSON.parse(localStorage.getItem("route8:" + S.name));
    if ((r?.studyEpoch || "") !== (S.studyEpoch || "")) {
      route = {events:[],next:140,reviewed:0,respawnV17:true,studyEpoch:S.studyEpoch};
      current = null;
      position = 0;
      encounter = "walk";
      saveRoute();
      return;
    }
    if (r) {
      const offset = S.lessons.length - (S.kanaTotal - 46);
      const old = r.supplementStart || 63;
      if (old !== offset) for (const event of [...r.events, ...(r.reviewStops || [])]) {
        if (event.lessons) event.lessons = event.lessons.map(i => i >= old ? i + offset - old : i);
      }
      r.farthest = Math.max(r.farthest || 0,r.position || 0,r.events.at(-1)?.x || 0);
      route = r;
      for (const [x,until] of Object.entries(route.cooldowns || {})) if (until <= Date.now()) delete route.cooldowns[x];
      position = r.position || 0;
      const end = Math.max(position, route.events.at(-1)?.x || 0);
      // 舊存檔只修正失效的生成座標，正常路線保留原本的間距。
      if (!Number.isFinite(route.next) || route.next <= end || route.next > end + 209)
        route.next = end + 140;
      route.frequencyV11 = true;
      if (!route.respawnV17) {
        refreshMonstersAt(position);
        route.respawnV17 = true;
      }
      current = r.current || null;
      if (S.battle && current) encounter = "monster";
      else current = null;
    }
  } catch {}
}
function saveRoute() {
  try {
    localStorage.setItem(
      "route8:" + S.name,
      JSON.stringify({ ...route, position, current, studyEpoch: S.studyEpoch, supplementStart:S.lessons.length - (S.kanaTotal - 46) }),
    );
  } catch {}
}
function sceneIcon(type, label) {
  return `<img fetchpriority="low" src="assets/icon-${type}?v=${iconVersion}" alt="${label}">`;
}
let iconVersion = 0;
let S,
  feedback = "",
  encounter = "walk",
  step = 0,
  monster = "小怪";
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const E = esc;
async function waitForPriorActions() {
  // 其他交易先等先前的購買結算，避免舊回應蓋掉新背包。
  const leaving = escapeSave;
  if (typeof inventoryPending === "function" && inventoryPending()) await inventoryTail;
  if (leaving) await leaving;
}
async function api(a, b = {}) {
  await waitForPriorActions();
  return cloudApi(a, b);
}
let escapeSave = null;
let savingLesson = false;
let queuedChallenge = null;
let openingMonster = null;
let resumeChallenge = null;
async function act(a, b = {}) {
  if (!S || !window.gameVerified) {
    document.querySelector("main")?.animate([{opacity:0.87},{opacity:1}],240);
    return;
  }
  if (S.materialVersion && (a === "feed" || (a === "useItem" && S.bag.some(x => x.uid === b.uid && x.id === "food"))))
    return queueFeed(b.index,b.uid);
  if (["petActive","petWear","namePet","dress","adopt"].includes(a)) return queuePetChange(a,b);
  if (a === "place" || a === "unplace") return queueFurniture(a,b);
  if (a === "sell" || a === "look" || a === "nameHouse") return queueLocalAction(a,b);
  if (a === "buy") {
    queuePurchase(b.id);
    return;
  }
  if (a === "flee" && savingLesson) {
    if (resumeChallenge) {
      resumeChallenge(null);
      resumeChallenge = null;
      S.battle = null;
      queuedChallenge = null;
    }
    return leaveBattle();
  }
  if (busy) {
    if (savingLesson && encounter === "monster" && a === "start" &&
        b.kind === "小怪" && !S.battle && S.afterLesson?.length && !queuedChallenge) {
      const saved = new Promise(resolve => { resumeChallenge = resolve; });
      openPreparedMonster(S.afterLesson, saved);
      return;
    }
    if (savingLesson && resumeChallenge && !queuedChallenge) {
      if (a === "answer" && previewAnswer(b)) return;
      if (a === "nextQuestion" && previewNextQuestion()) return;
      if (["answer", "useItem"].includes(a)) queuedChallenge = { a, b, target:current };
      return;
    }
    if (savingLesson && encounter === "monster" && a === "start" && !queuedChallenge) {
      monsterEntrance();
      queuedChallenge = { a, b, target: current };
    }
    return;
  }
  if (a === "flee") return leaveBattle();
  if (a === "useItem" && S.battle && useBattleTool(b)) return;
  if (a === "kanaAnswer" && previewKana(b)) return;
  if (a === "start" && b.kind === "小怪" && S.kanaPassed && route.topic &&
      route.topic.index < S.learned && (route.topic.review || route.topic.variant || route.topic.index !== S.learned-1)) {
    b.reviewLesson = route.topic.index;
    b.variant = route.topic.variant;
  }
  if (a === "start" && b.kind === "小怪" && b.reviewLesson == null && !S.battle && S.practice?.length && !pendingLessons.length) {
    openPreparedMonster(S.practice);
    return;
  }
  if (a === "learn" && previewLesson(b)) return;
  if (a === "nextQuestion" && previewNextQuestion()) return;
  if (a === "answer" && previewAnswer(b)) return;
  const teacher = a === "learn" ? current : null;
  const eventCount = route.events.length;
  busy = true;
  $("#notice").textContent = "";
  document.body.classList.add("syncing");
  const entrance = a === "bossStart" ? bossEntrance(b.level) : a === "start" ? monsterEntrance() : null;
  try {
    if (openingMonster && !(await openingMonster)) return;
    await flushPreviews(a);
    // 保留送出時的村民，回應抵達時玩家可能已經遇到下一個事件。
    if (a === "learn" && current?.type === "npc" &&
        (b.indices || S.kanaPassed || (current.count || 0) + 1 >= 5)) {
      savingLesson = true;
      encounter = "walk";
      keys.clear();
      render();
    }
    const effect = a === "answer" ? document.querySelector(".finishing-hit") : null;
    const response = await api(a, b);
    // 網路快時仍讓玩家看清擊中回饋；慢時不額外延長等待。
    if (!effect && a === "answer" && !response.battle && !response.wrong) finishingHit();
    const victory = effect || document.querySelector(".finishing-hit");
    if (victory && !response.battle && !response.wrong) {
      await Promise.allSettled(victory.getAnimations().map(animation => animation.finished));
    }
    if (resumeChallenge) {
      response.battle = S.battle;
      resumeChallenge(response.practice?.[0]?.id);
      resumeChallenge = null;
    }
    if (a === "answer") rememberChecked(S.battle?.q, response.checked);
    S = response;
    if (a === "kanaStart") {
      kanaIntroId = "";
      try { sessionStorage.removeItem(kanaIntroKey()); } catch {}
    }
    if (a === "kanaAnswer" || a === "kanaStart") pendingKana.length = 0;
    if (a === "learn") pendingLessons.length = 0;
    if (a === "answer") {
      pendingAnswers.length = 0;
      resumeId = "";
    }
    feedback = S.feedback || "";

    if (a === "bossStart") {
      overlay = "";
      current = null;
      encounter = "monster";
      keys.clear();
      saveRoute();
    }
    if (a === "learn") {
      if (teacher?.type === "npc") {
        const completed = b.indices || [b.index];
        rememberMeeting(completed[0],teacher.variant);
        (teacher.lessons ??= []).push(...completed);
        teacher.count = (teacher.count || 0) + completed.length;
        const recorded = route.events.find(e => e.id === teacher.id);
        if (recorded) Object.assign(recorded, {lessons:teacher.lessons, count:teacher.count});
      }
      if (current === teacher && (savingLesson || !current || S.nextLesson == null)) {
        encounter = "walk";
        current = null;
      }
      wrongFeedback = "";
      saveRoute();
    }
    if (a === "adminAsset") iconVersion = Date.now();
    wrongFeedback = S.battle?.review || "";
    if (a === "answer" && !S.battle) {
      encounter = "victory";
      if (current) {
        let e = travelEvents().find((e) => e.id === current.id);
        if (e?.type === "monster") {
          route.cooldowns ??= {};
          route.cooldowns[e.x] = Date.now() + respawnDelay;
        }
      }
      current = null;
      saveRoute();
    }
    if (!(savingLesson && S.battle && current !== teacher)) render();
    if (a === "answer" && !S.wrong)
      document
        .querySelector(".encounter")
        ?.animate(
          [
            { transform: "translateX(0)" },
            { transform: "translateX(12px)", opacity: 0.4 },
            { transform: "translateX(0)" },
          ],
          260,
        );
  } catch (e) {
    if (savingLesson) {
      queuedChallenge = null;
      if (resumeChallenge) {
        resumeChallenge(null);
        resumeChallenge = null;
        S.battle = null;
        pendingAnswers.length = 0;
      }
      if (route.events.length > eventCount && current === route.events.at(-1)) {
        route.next = current.x;
        route.events.pop();
      }
      current = teacher;
      position = teacher.x;
      encounter = "npc";
      keys.clear();
      saveRoute();
      render();
    }
    feedback = e.message;
    if (a === "kanaAnswer" || (a === "answer" && document.querySelector(".finishing-hit"))) render();
    $("#notice").textContent = feedback;
    try {
      S = await api("state");
      clearPreviews();
      render();
    } catch {}
    $("#notice").textContent = e.message;
  } finally {
    entrance?.remove();
    savingLesson = false;
    busy = false;
    document.body.classList.remove("syncing");
    const queued = queuedChallenge;
    queuedChallenge = null;
    if (queued && current === queued.target && encounter === "monster" && page === "world")
      act(queued.a, queued.b);
  }
}
const btn = (label, a, b = {}, disabled = false) =>
  `<button ${disabled ? "disabled" : ""} data-action="${E(a)}" data-args="${E(JSON.stringify(b))}">${E(label)}</button>`;
const link = (p, t) => `<a href="#${p}" data-scene="${p}">${t}</a>`;
const item = (id) => S.items.find((i) => i[0] === id) || [id, id, 0, "", "◇"];
const asset = (key, label) =>
  `<span class="asset"><img src="${E(productSrc(key))}" alt="${E(label)}" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="missing" hidden>待上傳圖片<br>${E(label)}</span></span>`;
const avatar = () =>
  asset(
    "hero-" +
      (S.look.hero || "1") +
      "-" +
      (page === "home" || overlay === "character" ? "front" : facing),
    "人物",
  );
const petKeys = {
  貓: "cat",
  狗: "dog",
  豬: "pig",
  兔子: "rabbit",
  雞: "chicken",
  鴨子: "duck",
  小熊: "bear",
};
const petWords = {
  貓: "ねこ",
  狗: "いぬ",
  豬: "ぶた",
  兔子: "うさぎ",
  雞: "にわとり",
  鴨子: "あひる",
  小熊: "くま",
};
const petIcon = (n, stage = "adult", hat = false) =>
  asset(
    (["豬", "小熊"].includes(n) ? "pet-" : "portrait-") +
      petKeys[n] +
      "-" +
      stage,
    n,
  );
const product = (i) => asset(i[8] || "item-" + i[0], i[1]);
const isConsumable = (i) => i[0] === "food" || i[3] === "道具";
function monsterEntrance() {
  const target = document.querySelector(".travel .encounter");
  if (!target) return;
  const mark = document.createElement("span");
  mark.className = "monster-alert";
  mark.setAttribute("aria-hidden","true");
  mark.textContent = "!";
  target.append(mark);
  return mark;
}
function bossEntrance(level) {
  const boss = bosses.find(row => row[0] === level);
  if (!boss) return;
  const alert = document.createElement("div");
  alert.className = "boss-alert";
  alert.setAttribute("role", "status");
  alert.innerHTML = '<img alt="" src="assets/source-' + boss[2] + '"><strong>⚠ BOSS 現身<br>' + boss[0] + ' · ' + boss[1] + '</strong>';
  document.body.append(alert);
  return alert;
}
const bosses = [
  ["N5", "岩石巨像", 3],
  ["N4", "暗影魔蛛", 4],
  ["N3", "冰晶獅鷲", 0],
  ["N2", "烈焰巨龍", 2],
  ["N1", "亡靈君王", 1],
];
function bossAsset(level) {
  return "source-" + bosses.find((x) => x[0] === level)?.[2];
}
// 保留已解碼的同一張背景，開啟面板或重繪家具都不重新抓圖。
const roomBackground = document.querySelector("main > .room-bg");
if (roomBackground) {
  const retryRoom = () => {
    roomBackground.onerror = () => { roomBackground.hidden = true; };
    roomBackground.src = "assets/room?retry=1";
  };
  roomBackground.onerror = retryRoom;
  if (roomBackground.complete && !roomBackground.naturalWidth) retryRoom();
}
// 在圖片開始請求前先標示優先度。已進入小屋後的重繪不重播入場。
let roomShown = false;
function drawScene(main, html) {
  if (page !== "home" || !roomBackground) {
    document.querySelector(".scene-controls")?.classList.remove("room-wait");
    main.innerHTML = html;
    return;
  }
  const template = document.createElement("template");
  template.innerHTML = html;
  const room = template.content.querySelector("#room");
  if (!room) {
    main.replaceChildren(template.content);
    return;
  }
  const furniture = [...room.querySelectorAll(".furniture img")];
  for (const image of furniture) image.fetchPriority = "high";
  for (const image of room.querySelectorAll(".scene-icon img,button img,.room-pet img"))
    image.fetchPriority = "low";
  main.replaceChildren(template.content);
  room.prepend(roomBackground);
}
function revealRoom(room) {
  if (roomShown || !room) return;
  const furniture = [...room.querySelectorAll(".furniture img")];
  // 所有圖並行解碼。慢圖和壞圖不能一直擋著操作。
  const layers = [
    [[roomBackground], ".furniture"],
    [furniture, ".room-person"],
    [[...room.querySelectorAll(".room-person img")], ".scene-icon,.room-edit,.room-name,.room-title,.scene-controls"],
    [[...room.querySelectorAll(".scene-icon img,button img")], ".room-pet"]
  ];
  const deadline = new Promise(resolve => setTimeout(resolve, 850));
  let ready = Promise.resolve();
  for (const [images, selector] of layers) {
    const decoded = Promise.allSettled(images.map(img => img.decode()));
    const nodes = document.querySelectorAll(selector);
    for (const node of nodes) node.classList.add("room-wait");
    ready = Promise.race([Promise.all([ready,decoded]),deadline]).then(() => {
      if (room.isConnected) for (const node of nodes) node.classList.remove("room-wait");
    });
  }
  ready.then(()=>{if (room.isConnected) roomShown = true;});
}
function render() {
  let originalPage = page,
    renderWorldPanel = "",
    m = $("main");
  $("#balance").textContent =
    S.name + " · " + availableCoins() + " SSB · " + S.gems + " 寶石";
  $("#nav").innerHTML =
    btn("↪", "logout") + (page === "home" ? "" : link("home", "⌂"));
  let h = "";
  if (page === "home") {
    const roomItems = new Map(visibleBag().map(x=>[x.uid,x]));
    h = `<div class="room-stage ${editing ? "placing" : ""}" id="room"><div class="room-title">${E(S.houseName || "我的小屋")} </div><a class="scene-icon market" href="#" data-overlay="shop" aria-label="商店及背包">${sceneIcon("shop", "商店")}</a><a class="scene-icon companion" href="#" data-overlay="character" aria-label="人物及寵物">${sceneIcon("companion", "伙伴")}</a><a class="scene-icon bag-icon" href="#" data-overlay="bag" aria-label="背包">${sceneIcon("bag", "背包")}</a><button class="room-edit" data-edit aria-pressed="${editing}"> ${sceneIcon("decorate", editing ? "完成佈置" : "佈置小屋")}</button><button class="room-name" data-name-house>${sceneIcon("name", "命名小屋")}</button>${
      editing ? furnitureBar() : ""
    }${editing ? "" : `<div class="room-person" style="left:${roomX}%;top:${roomY + Math.max(0, roomY - 85) * 2.8}%;height:${roomHeight()}%">${avatar()}</div>${S.pets.map((p, i) => `<div class="room-pet" data-pet-index="${i}" style="left:${43 + i * 8}%;top:82%">${petSprite(p,petMotion.get(S.name+":"+i)?.catDir || "right")}</div>`).join("")}`}${Object.entries(
      S.room,
    )
      .map(([uid, p]) => {
        const x = roomItems.get(uid);
        if (!x) return "";
        const name = item(x.id)[1];
        return `<span class="furniture ${isPlush(name) ? "plush" : /桌|工作台/.test(name) ? "tabletop" : ""} ${editing && selectedFurniture === uid ? "selected-furniture" : ""} ${/地毯/.test(item(x.id)[1]) ? "rug-furniture" : ""}" data-uid="${E(uid)}" style="--angle:${Number(x.angle) || 0}deg;--size:${(Number(x.scale) || 100) / 100};left:${/地毯/.test(item(x.id)[1]) ? rugPoint(...p).x : p[0]}%;top:${/地毯/.test(item(x.id)[1]) ? rugPoint(p[0], p[1]).y : p[1]}%;height:${furnitureHeight(item(x.id))}%">${product(item(x.id))}</span>`;
      })
      .join(
        "",
      )}<a class="door" href="#world" data-scene="world" aria-label="出門"></a></div>`;
  }
  if (page === "world") {
    let original = page;
    let panel = "";
    if (S.battle || encounter === "monster") page = "battle";
    else if (encounter === "npc") page = "learn";
    else page = "world";
    const arena = S.battle ? '<div class="battle-stage" data-facing="' + facing + '">' : "";
    h = `<div class="travel"><div class="landscape" style="background-position:${-camera * 0.35}px bottom"></div><div class="road" style="background-position:${-camera}px 0"></div>${arena}<div class="walker" style="left:${heroScreen}%">${avatar()}${speech(true)}</div><div class="travel-pets" style="left:${heroScreen}%">${S.pets
      .filter((p) => p.active)
      .map(
        (p) =>
          `<span class="travel-pet-frame" data-travel-pet="${S.pets.indexOf(p)}">${petSprite(p,facing)}</span>`,
      )
      .join(
        "",
      )}</div>${encounter === "npc" ? `<span class="encounter" style="left:${facing === "left" ? 20 : 70}%;right:auto" data-facing="${facing}">${asset("source-" + (current?.skin ?? 7), "村民") + speech(false)}</span>` : encounter === "monster" || S.battle ? `<span class="encounter" style="left:${facing === "left" ? 20 : 70}%;right:auto" data-facing="${facing}">${asset(S.battle?.level ? bossAsset(S.battle.level) : S.battle?.kind === "N5首領" ? "source-2" : "source-" + (current?.skin ?? 69), "怪物")}</span>` : ""}${arena ? "</div>" : ""}<a class="return-home" href="#home" data-scene="home" aria-label="返回小屋">${sceneIcon("home", "返回小屋")}</a><a class="scene-icon market" href="#" data-overlay="shop">${sceneIcon("shop", "商店")}</a><a class="scene-icon companion" href="#" data-overlay="character">${sceneIcon("companion", "伙伴")}</a><a class="scene-icon bag-icon" href="#" data-overlay="bag" aria-label="背包">${sceneIcon("bag", "背包")}</a><div class="challenge-entry"><button data-overlay="kana">五十音挑戰 ${S.kanaPassed ? "✓" : ""}</button><button data-overlay="boss">⚔ BOSS 挑戰</button></div><button class="travel-hint" data-overlay="journey">${E(routeLabel())}</button></div>`;
    panel = h;
    renderWorldPanel = panel;
  }
  if (page === "learn") h = learnView();
  if (page === "battle") h = battleView();
  if (overlay && ["home", "world"].includes(originalPage)) {
    renderWorldPanel =
      originalPage === "world" && page !== "world"
        ? renderWorldPanel + '<div class="dialogue">' + h + "</div>"
        : h;
    page = overlay;
  }
  if (page === "kana") h = kanaPanel();
  if (page === "boss") h = bossMenu();
  if (page === "shop") h = shopView();
  if (page === "bag") h = bagView();
  if (page === "pets" || page === "character") h = petsView();
  if (page === "journey") h = routePanel();
  if (page === "hero") h = characterView();
  if (page === "settings")
    h = `<h1>設定</h1><section><label>自訂背景音樂（本機檔案）<input type="file" accept="audio/*" id="music"></label><audio controls loop id="audio"></audio><p>音樂僅於本頁播放；未上傳至伺服器。</p></section>`;
  if (overlay && ["home", "world"].includes(originalPage)) {
    h =
      renderWorldPanel +
      `<div class="scene-overlay overlay-${E(overlay)}"><button data-close-overlay aria-label="返回上一頁">← 返回　×</button>` +
      h +
      "</div>";
    page = originalPage;
  } else if (originalPage === "world") {
    if (page !== "world")
      h = renderWorldPanel + '<div class="dialogue">' + h + "</div>";
    page = originalPage;
  }
  let scrollBefore = (m.querySelector(".shop-scroll") || m).scrollTop;
  rememberBagScroll();
  const stripLeft = m.querySelector(".furniture-picks")?.scrollLeft || 0;
  drawScene(m,h);
  const strip = m.querySelector(".furniture-picks");
  if (strip) strip.scrollLeft = stripLeft;
  m.classList.toggle("shop-scroll", page === "shop" && !overlay);
  m.querySelector(".scene-overlay")?.classList.toggle(
    "shop-scroll",
    overlay === "shop",
  );
  paginate();
  restoreBagScroll();
  if (overlay === "shop" || page === "shop")
    (m.querySelector(".shop-scroll") || m).scrollTop = scrollBefore;
  window.layoutRefresh?.();
  if (page === "home") revealRoom(m.querySelector("#room"));
  if (overlay === "shop" || page === "shop") refreshPurchases();
  if (
    page === "shop" ||
    page === "character" ||
    page === "hero" ||
    page === "admin"
  ) {
    m.classList.add("content-panel");
  }
  $("#notice").textContent = "";
  let room = $("#room");
  if (room)
    room.onpointerdown = (e) => {
      let f = e.target.closest("[data-uid]");
      if (f && editing && !overlay && !window.layoutEditing) {
        // 從工具列指定被遮住的家具時，只改拖曳目標，不改圖層。
        if (pickedFurniture && pickedFurniture === selectedFurniture) {
          f = document.elementsFromPoint(e.clientX,e.clientY).find(el=>el.classList.contains("furniture") && el.dataset.uid===pickedFurniture) || f;
        }
        pickedFurniture = "";
        selectFurniture(f.dataset.uid);
      }
      if (
        !f ||
        S.bag.find((x) => x.uid === f.dataset.uid)?.fixed ||
        !editing ||
        overlay ||
        window.layoutEditing ||
        e.button !== 0
      )
        return;
      e.preventDefault();
      f.setPointerCapture(e.pointerId);
      f.dataset.holding = "true";
      let rect = room.getBoundingClientRect(),
        pos,
        uid = f.dataset.uid,
        furnitureName = item(visibleBag().find(x=>x.uid===uid).id)[1],
        start = [parseFloat(f.style.left), parseFloat(f.style.top)],
        sx = e.clientX,
        sy = e.clientY;
      f.onpointermove = (ev) => {
        if (ev.pointerId !== e.pointerId || !(ev.buttons & 1)) return;
        room.classList.add("dragging-furniture");
        pos = placementPoint(furnitureName,
          start[0] + ((ev.clientX - sx) / rect.width) * 100,
          start[1] + ((ev.clientY - sy) / rect.height) * 100,
        );
        f.style.left = pos.x + "%";
        f.style.top = pos.y + "%";
      };
      f.onpointerup = (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        room.classList.remove("dragging-furniture");
        f.onpointermove = null;
        if (pos && editing) {
          if (!busy && window.gameVerified) {
            // 保留放開時的位置，由同一件家具的佇列處理。
            act("place", { uid:f.dataset.uid, ...pos });
          } else render();
        }
      };
      f.onpointercancel = () => {
        room.classList.remove("dragging-furniture");
        f.onpointermove = null;
        render();
      };
      f.onlostpointercapture = () => {
        delete f.dataset.holding;
        if (room.isConnected && room.dataset.refresh) render();
        room.classList.remove("dragging-furniture");
        f.onpointermove = null;
      };
    };
}
document.addEventListener("click", async (e) => {
  let o = e.target.closest("[data-overlay]");
  if (o) {
    e.preventDefault();
    keys.clear();
    overlay = o.dataset.overlay;
    if (overlay === "bag") openBag();
    if (overlay === "hero") window.warmHero?.(1-Number(S.look.hero));
    render();
    if (overlay === "shop" && Date.now() - catalogAt > 60000) refreshCatalog();
    return;
  }
  let b = e.target.closest("button");
  if (!b) return;
  if (b.hasAttribute("data-warp")) return warpTo(b.dataset.warp);
  if (b.dataset.productEdit) {
    let i = item(b.dataset.productEdit),
      f = $("#adminItem");
    for (let [k, v] of Object.entries({
      id: i[0],
      name: i[1],
      price: i[2],
      category: i[3],
      description: i[5] || "",
    }))
      f.elements[k].value = v;
    f.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  if (b.hasAttribute("data-replay")) {
    if (e.detail > 1 || encounter !== "npc") return;
    rememberMeeting(current.lessons[replay],current.variant);
    if (++replay >= current.lessons.length) {
      replay = -1;
      current = null;
      encounter = "walk";
      saveRoute();
    }
    render();
    return;
  }
  if (b.hasAttribute("data-leave-npc")) {
    current = null;
    encounter = "walk";
    keys.clear();
    saveRoute();
    render();
    return;
  }
  if (b.hasAttribute("data-next-question")) {
    act("nextQuestion", { id: S.battle?.q?.id });
    return;
  }
  if (b.dataset.pager) {
    pages[b.dataset.pager] = Number(b.dataset.index);
    render();
    return;
  }
  if (b.hasAttribute("data-close-overlay")) {
    if (overlay === "kana" && pendingKana.length && !busy) act("kanaAnswer", { ...pendingKana.at(-1), prior: pendingKana.slice(0,-1) });
    overlay = "";
    render();
    return;
  }
  if (b.dataset.action === "transformFurniture") {
    saveFurnitureStyle(JSON.parse(b.dataset.args));
    return;
  }
  if (b.hasAttribute("data-edit")) {
    // 顯示與收合工具列不寫檔，可在其他操作儲存期間切換。
    keys.clear();
    editing = !editing;
    pickedFurniture = "";
    toolsFolded = false;
    render();
    return;
  }
  if (b.hasAttribute("data-name-house") || b.hasAttribute("data-name-pet")) {
    let name = prompt("請輸入名稱（最多20字）");
    if (b.hasAttribute("data-name-house")) b.blur();
    if (name?.trim())
      act(b.hasAttribute("data-name-house") ? "nameHouse" : "namePet", {
        name,
        index: Number(b.dataset.namePet),
      });
    return;
  }
  if (b.dataset.action) {
    let a = b.dataset.action;
    if (a === "learn" && e.detail > 1) return;
    if (a === "kanaIntro") return showKanaIntro();
    if (a === "logout") {
      if (busy) return;
      const effect = showPassage(true);
      keys.clear();
      let leaving = false;
      try {
        busy = true;
        if (openingMonster && !(await openingMonster)) return;
        await flushPreviews(a);
        await api(a);
        location.replace("index.html");
        leaving = true;
      } catch (e) {
        $("#notice").textContent = e.message;
      } finally {
        if (!leaving) effect.remove();
        busy = false;
      }
      return;
    }
    if (a.startsWith("adminDelete") && !confirm("確定刪除？")) return;
    if (!busy && ["kanaStart","bossStart","start","answer","kanaAnswer","look"].includes(a)) {
      b.classList.add("chosen-action");
      b.addEventListener("animationend", () => b.classList.remove("chosen-action"), {once:true});
    }
    act(a, JSON.parse(b.dataset.args));
  }
  if (b.dataset.speak && window.speechSynthesis) {
    let u = new SpeechSynthesisUtterance(b.dataset.speak);
    u.lang = "ja-JP";
    speechSynthesis.speak(u);
  }
  if (b.dataset.token) $("#answer input").value += b.dataset.token;
  if (b.hasAttribute("data-clear")) $("#answer input").value = "";
});
document.addEventListener("submit", async (e) => {
  e.preventDefault();
  let b = Object.fromEntries(new FormData(e.target)),
    a = e.target.id;
  if (a === "auth") {
    if (busy) return;
    busy = true;
    $("#notice").textContent = "";
    const effect = showPassage(false,e.submitter?.value === "register");
    try {
      await api(e.submitter?.value || "login", {...b, playing:true, withLayout:true});
      location.replace("game.html");
    } catch (err) {
      effect.remove();
      $("#notice").textContent = err.message;
      busy = false;
    }
    return;
  }
  if (a === "adminAsset") {
    let f = b.image;
    if (!f || f.size > 2000000) {
      $("#notice").textContent = "圖片上限 2 MB";
      return;
    }
    let reader = new FileReader();
    reader.onload = () => act(a, { key: b.key, image: reader.result });
    reader.readAsDataURL(f);
    return;
  }
  if (a === "adminItem") b.price = Number(b.price);
  if (a === "adminQuestion") b.lesson = Number(b.lesson);
  act(a, b);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "music" && e.target.files[0])
    $("#audio").src = URL.createObjectURL(e.target.files[0]);
});
const keys = new Set();
let worldPress = "";
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey && e.shiftKey && e.code === "KeyM") {
    e.preventDefault();
    if (S?.admin) location.href = "admin.html";
    else if (S) $("#notice").textContent = "無管理權限";
    return;
  }
  if (
    window.layoutEditing ||
    !["world", "home"].includes(page) ||
    /INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName) ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  if (
    [
      "ArrowLeft",
      "ArrowRight",
      "KeyA",
      "KeyD",
      "ArrowUp",
      "ArrowDown",
      "KeyW",
      "KeyS",
    ].includes(e.code)
  ) {
    e.preventDefault();
    keys.add(e.code);
    if (!e.repeat && page === "world" && !overlay && !S.battle && ["walk","victory"].includes(encounter)) worldPress = e.code;
  }
});
document.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => { keys.clear(); worldPress = ""; });
let prev = 0;
function paginate() {
  const main = $("main");
  let root = main.querySelector(".scene-overlay") || main;
  let mode = overlay || page;
  function group(nodes, key, size, container) {
    if (!nodes.length) return;
    let total = Math.ceil(nodes.length / size),
      idx = Math.min(pages[key] || 0, total - 1);
    pages[key] = idx;
    nodes.forEach((n, i) => (n.hidden = Math.floor(i / size) !== idx));
    if (total > 1) {
      let nav = document.createElement("div");
      nav.className = "pager";
      nav.innerHTML = `<button data-pager="${key}" data-index="${idx - 1}" ${idx === 0 ? "disabled" : ""} aria-label="上一頁">❮</button><span>${idx + 1} / ${total}</span><button data-pager="${key}" data-index="${idx + 1}" ${idx === total - 1 ? "disabled" : ""} aria-label="下一頁">❯</button>`;
      container.after(nav);
    }
  }
  if (mode === "character") {
    let groups = [...root.children].filter(
      (n) => !n.matches("[data-close-overlay]"),
    );
    let blocks = [],
      block;
    for (let n of groups) {
      if (n.tagName === "H1" || !block) {
        block = document.createElement("div");
        block.className = "view-block";
        n.before(block);
        blocks.push(block);
      }
      block.append(n);
    }
    group(blocks, mode + "-tabs", 1, blocks.at(-1));
  }
  if (mode === "admin") {
    let sections = [...root.children].filter((n) => n.tagName === "SECTION");
    group(sections, "admin-tabs", 1, sections.at(-1));
    sections.forEach((sec, i) => {
      let buttons = [...sec.children].filter((n) => n.tagName === "BUTTON");
      if (buttons.length) {
        let wrap = document.createElement("div");
        wrap.className = "admin-list";
        buttons[0].before(wrap);
        buttons.forEach((n) => wrap.append(n));
        group(buttons, "admin-list" + i, 4, wrap);
      }
    });
  }
  if (mode !== "shop" && mode !== "bag")
    root
      .querySelectorAll(".grid")
      .forEach((g, i) =>
        group(
          [...g.children],
          mode + "-grid" + i,
          mode === "shop" ? 4 : mode === "character" ? 3 : 3,
          g,
        ),
      );
}

// Refresh catalog without resetting the player's active scene or battle.
let catalogRefreshing = false, catalogAt = Date.now();
async function refreshCatalog() {
  if (
    !S ||
    busy ||
    catalogRefreshing ||
    window.layoutEditing ||
    !(overlay === "shop" || page === "shop")
  )
    return;
  catalogRefreshing = true;
  try {
    let v = await api("state");
    catalogAt = Date.now();
    if (
      !busy &&
      (overlay === "shop" || page === "shop") &&
      JSON.stringify(S.items) !== JSON.stringify(v.items)
    ) {
      S.items = v.items;
      render();
    }
  } catch (e) {
    console.warn("Catalog refresh:", e.message);
  } finally {
    catalogRefreshing = false;
  }
}
window.addEventListener("focus", refreshCatalog);

// V12: pet movement uses independent floor anchors; no player save mutations.
// 只在角色實際使用該影格時下載，避免登入時搶占小屋頻寬。
class PetImages extends Map {
  get(key) {
    const src = super.get(key);
    if (typeof src !== "string") return src;
    const image = new Image();
    image.src = src;
    this.set(key, image);
    return image;
  }
}
const petFrames = new PetImages(), catDirections = new PetImages();
if (page !== "index") {
  for (const n of Object.keys(petKeys))
    for (let f = 0; f < 4; f++) {
      const prefix = ["雞", "鴨子", "兔子"].includes(n) ? "clean-" : "petwalk-";
      const im = "assets/" + prefix + petKeys[n] + "-" + f;
      petFrames.set(n + ":" + f, im);
    }
  for (const n of Object.keys(petKeys))
    for (let f = 0; f < 4; f++) {
      const im = "assets/petwalk-" + petKeys[n] + "-young-" + f;
      petFrames.set(n + "-young:" + f, im);
    }
  for (let i = 0; i < 15; i++)
    for (let f = 0; f < 4; f++) {
      const im = "assets/wearwalk-" + i + "-" + f;
      petFrames.set("petwear-" + i + ":" + f, im);
    }
  for (const [key, prefix] of [
    ["貓", "petwalk-cat"],
    ["貓-young", "petwalk-cat-young"],
    ["petwear-0", "wearwalk-0"],
  ])
    for (let r = 0; r < 4; r++)
      for (let f = 0; f < 4; f++) {
        const im = "assets/" + prefix + "-dir" + r + "-" + f;
        catDirections.set(key + ":" + r + ":" + f, im);
      }
}
window.addEventListener("DOMContentLoaded", () => {
  if (page !== "index") {
    let cached = readGameCache();
    if (!cached?.kanaTotal) cached = null;
    if (takeArrival(cached)) {
      restoreChallenge(cached).then(v => {
        S = v;
        loadRoute();
        render();
        window.loadInitialLayout?.(cached.liveLayout);
      });
      return;
    }
    if (cached) {
      S = cached;
      loadRoute();
      render();
    }
  }
  if (page !== "index")
    api("state", { withLayout: true })
      .then(async (v) => {
        S = await restoreChallenge(v);
        loadRoute();
        render();
        window.loadInitialLayout?.(v.liveLayout);
      })
      .catch((e) => {
        if (e.message === "請先登入") {
          sessionStorage.removeItem("kotonoha.sid");
          sessionStorage.removeItem("nihongo.v34.cache");
          location.href = "index.html";
        } else $("#notice").textContent = e.message + "，請重新整理重試";
      });
});
