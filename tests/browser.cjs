const { chromium } = require("playwright-core"),
  assert = require("node:assert/strict");
const child = require("node:child_process").spawn(
  process.execPath,
  ["local.cjs"],
  {
    env: { ...process.env, TEST_RUN: "1" },
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser,
  output = "",
  page;
const errors = [],
  requests = [];
async function test() {
  await new Promise((resolve, reject) => {
    child.once("exit", () => reject(Error("本機服務中止")));
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.includes("http://")) resolve();
    });
  });
  browser = await chromium.launch({ channel: "chrome", headless: true });
  page = await browser.newPage();
  page.setDefaultTimeout(Number(process.env.BROWSER_WAIT_MS) || 4000);
  page.setDefaultNavigationTimeout(15000);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  page.on("requestfinished", (r) => {
    if (r.method() === "POST")
      console.log("API ms", r.postDataJSON().action, Math.round(r.timing().responseEnd));
  });
  page.on("request", (r) => {
    if (r.method() === "POST") requests.push(r.postDataJSON().action);
  });
  const url = "http://127.0.0.1:3435/";
  const click = (selector) => page.locator(selector).first().click();
  async function login(name) {
    const loginStart = performance.now(), firstCall = requests.length;
    await page.goto(url);
    console.log("Login resources", await page.evaluate(()=>performance.getEntriesByType("resource").length));
    await page.fill("[name=name]", name);
    await page.fill(
      "[name=password]",
      output
        .split(name + " ")[1]
        .trim()
        .split(/\s/)[0],
    );
    const submit = performance.now();
    if(name==="manager") {
      await page.evaluate(()=>localStorage.delay="500");
      await click("[value=login]");
      await page.waitForSelector(".passage");
      await page.evaluate(()=>localStorage.removeItem("delay"));
    } else await click("[value=login]");
    await page.waitForSelector("#room");
    await page.waitForFunction(() => window.gameVerified);
    assert.deepEqual(requests.slice(firstCall), ["login"]);
    console.log(name, "load/submit to verified ms", Math.round(performance.now()-loginStart), Math.round(performance.now()-submit), requests.slice(firstCall));
  }
  if (process.env.BUILD_ATLAS) {
    await page.goto(url);
    await require("./atlas.cjs")(page);
  }
  // 不能只看 canvas 是否存在，透明空白的畫布也有尺寸。
  async function checkIdleHero() {
    await page.waitForSelector(".room-person canvas");
    await page.waitForTimeout(200);
    const idle = await page.evaluate(() => {
      const canvas = document.querySelector(".room-person canvas");
      const { width, height } = canvas;
      const data = canvas
        .getContext("2d")
        .getImageData(0, 0, width, height).data;
      let solid = 0;
      for (let n = 3; n < data.length; n += 4) if (data[n] > 128) solid++;
      const rect = canvas.getBoundingClientRect();
      return {
        solid,
        frame: canvas.parentElement.dataset.frame,
        visible:
          rect.width > 0 &&
          rect.height > 0 &&
          rect.top < innerHeight &&
          rect.bottom > 0 &&
          getComputedStyle(canvas).visibility === "visible",
      };
    });
    console.log("idle", idle);
    assert.ok(idle.visible && idle.solid > 10000 && idle.frame.endsWith("-0"));
  }
  // 暫緩高清圖集，確認原圖能先出現，無須按鍵即可切換高清。
  let releaseSheet;
  const holdSheet = new Promise((resolve) => {
    releaseSheet = resolve;
  });
  await page.route(
    "**/assets/hero-hd-1.png",
    async (route) => {
      await holdSheet;
      await route.continue();
    },
    { times: 1 },
  );
  await login("tester");
  await page.waitForFunction(()=>document.querySelector(".room-bg")?.naturalWidth>0);
  console.log("PASS shelves room", await page.evaluate(()=>performance.getEntriesByType("resource").filter(e=>e.name.endsWith("/assets/room")).map(e=>[e.initiatorType, Math.round(e.duration)])));
  assert.ok(await page.evaluate(()=>document.querySelector("#room > .room-bg")===roomBackground));
  await checkIdleHero();
  assert.equal(
    await page.locator(".room-person .sprite").getAttribute("data-hd"),
    "false",
  );
  releaseSheet();
  await page.waitForFunction(() => {
    const frame = document.querySelector(".room-person .sprite canvas");
    return (
      frame?.parentElement.dataset.hd === "true" &&
      frame.width === 560 &&
      frame.height === 768
    );
  });
  await checkIdleHero();
  await page.reload();
  await page.waitForFunction(() => window.gameVerified);
  await checkIdleHero();
  // 以臨時畫面驗證同一組座標在選取、完成與重建小屋後保持前後關係。
  await page.evaluate(()=>{
    S.bag.push({id:"asset30",uid:"demo-bear"},{id:"asset27",uid:"demo-table"});
    S.room["demo-table"]=[50,65];
    const p=placementPoint("泰迪熊",50,43);
    S.room["demo-bear"]=[p.x,p.y];
    editing=true;
    selectedFurniture="demo-table";
    render();
  });
  for (const step of ["selected","deselect","finish","reenter"]) {
    await page.evaluate(step=>{
      if (step==="deselect") selectFurniture("demo-bear");
      if (step==="finish") { editing=false; render(); }
      if (step==="reenter") { switchScene("world"); switchScene("home"); }
    },step);
    await page.waitForFunction(()=>{
      const bear=document.querySelector(".plush"), table=document.querySelector(".tabletop");
      return bear && table && bear.style.top==="43%" && Number(bear.style.zIndex)>Number(table.style.zIndex);
    });
  }
  await page.evaluate(()=>{
    S.bag=S.bag.filter(x=>!x.uid.startsWith("demo-"));
    delete S.room["demo-table"];
    delete S.room["demo-bear"];
    selectedFurniture="";
    render();
  });
  console.log("PASS plush layer selected, finished and reentered");
  await require("./stride.cjs")(page);
  await page.evaluate(()=>localStorage.delay="900");
  page.once("dialog",d=>d.accept("腳步小屋"));
  await click("[data-name-house]");
  assert.equal(await page.locator(".room-title").innerText(),"腳步小屋");
  assert.ok(await page.evaluate(()=>pendingHouse && !busy));
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForFunction(()=>!pendingHouse);
  assert.equal(await page.evaluate(()=>S.houseName),"腳步小屋");
  console.log("PASS instant house name");
  await page.keyboard.down("ArrowRight");
  await page.keyboard.down("ArrowDown");
  await page.waitForFunction(() =>
    document
      .querySelector(".room-person .sprite")
      ?.dataset.frame.startsWith("1-4-"),
  );
  await page.keyboard.up("ArrowRight");
  await page.keyboard.up("ArrowDown");
  await page.waitForFunction(() =>
    document
      .querySelector(".room-person .sprite")
      ?.dataset.frame.endsWith("-0"),
  );
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() =>
    document
      .querySelector(".room-person .sprite")
      ?.dataset.frame.match(/^1-2-[1-9]/),
  );
  await page.waitForFunction(
    () =>
      document.querySelector(".room-person .sprite")?.dataset.frame === "1-2-0",
  );
  await page.keyboard.up("ArrowUp");
  await page.screenshot({ path: ".local-home.png" });
  // 在左右牆與轉角按住上鍵，實際檢查站姿鞋底是否在踢腳板之下。
  for (const [x, seam] of [
    [43.5, 64.1],
    [53.5, 62],
    [79, 67.4],
  ]) {
    await page.evaluate((x) => {
      roomX = x;
      roomY = 71;
      render();
    }, x);
    await page.keyboard.down("ArrowUp");
    await page.waitForFunction(() => roomY < 70);
    await page.waitForFunction(
      () =>
        document.querySelector(".room-person .sprite")?.dataset.frame ===
        "1-2-0",
    );
    await page.keyboard.up("ArrowUp");
    const sole = await page.evaluate(() => {
      const canvas = document.querySelector(".room-person canvas");
      const rect = canvas.getBoundingClientRect(),
        room = document.querySelector("#room").getBoundingClientRect();
      const data = canvas
        .getContext("2d")
        .getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = data.length - 1; i > 0; i -= 4)
        if (data[i] > 128)
          return (
            (100 *
              (rect.top -
                room.top +
                (rect.height * Math.floor(i / 4 / canvas.width)) /
                  canvas.height)) /
            room.height
          );
    });
    console.log("floor", x, seam, sole);
    assert.ok(sole > seam && sole < seam + 3);
    await page.screenshot({ path: ".local-floor-" + x + ".png" });
  }
  await page.evaluate(() => {
    roomX = 35;
    roomY = 81;
    render();
  });
  await click(".market");
  const groups = await page.locator(".shelf-heading").allTextContents();
  assert.deepEqual(groups.slice(0,3), ["道具","寵物用品","沙發"]);
  await page.evaluate(() => localStorage.delay = "1200");
  const startBuy = performance.now();
  await click('[data-action=buy][data-args*="sofa"]');
  assert.equal(await page.locator('[data-action=buy][data-args*="sofa"]').first().textContent(),"已購買");
  console.log("Shop feedback ms", Math.round(performance.now()-startBuy));
  assert.ok(await page.evaluate(() => shopOrders.length === 1 && availableCoins() === S.coins-3000 &&
    !document.body.classList.contains("syncing") && !S.bag.some(x=>x.id==="sofa")));
  await click("[data-close-overlay]");
  await click(".bag-icon");
  await click("[data-bag-tab=decor]");
  assert.ok(await page.evaluate(()=>shopOrders.length===1 && visibleBag().some(x=>x.preview && x.id==="sofa")));
  assert.ok(await page.locator('.bag-card').filter({hasText:"沙發"}).count()>0);
  await click("[data-bag-tab=items]");
  await page.waitForFunction(()=>shopOrders.length===0 && S.bag.some(x=>x.id==="sofa"));
  await page.evaluate(() => localStorage.removeItem("delay"));
  assert.equal(
    await page.locator(".bag-list").getAttribute("data-list"),
    "items",
  );
  await page.evaluate(() => {
    window.initialBag = S.bag;
    S.bag = Array.from({ length: 60 }, (_, i) => ({
      uid: "example" + i,
      id: i < 30 ? "food" : i < 50 ? "sofa" : "petwear-14",
      price: 100,
    }));
    render();
  });
  assert.equal(await page.locator(".bag-card").count(), 1);
  assert.match(await page.locator(".bag-count").innerText(),/×30/);
  await click("[data-bag-tab=decor]");
  assert.equal(await page.locator(".bag-card").count(), 2);
  assert.equal(await page.locator(".overlay-bag .pager").count(), 0);
  assert.equal(await page.locator(".bag-list h2").count(), 2);
  await page
    .locator(".bag-list")
    .evaluate((el) => (el.scrollTop = el.scrollHeight));
  await page.screenshot({ path: ".local-bag-tabs.png" });
  await click("[data-bag-tab=items]");
  assert.equal(
    await page.locator(".bag-list").evaluate((el) => el.scrollTop),
    0,
  );
  await page.evaluate(() => {
    S.bag = window.initialBag;
    delete window.initialBag;
    render();
  });
  await click("[data-bag-tab=decor]");
  await page.evaluate(()=>localStorage.delay="1300");
  await page.locator("[data-action=place]").last().click();
  assert.ok(await page.evaluate(()=>pendingFurniture.size===1 && !busy));
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForSelector(".furniture");
  await click("[data-close-overlay]");
  await click("[data-edit]");
  await click("[data-fold-tools]");
  assert.equal(await page.locator(".furniture-picks").isVisible(),false);
  await click("[data-fold-tools]");
  const box = await page.locator(".furniture").first().boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 85, y - 90, { steps: 8 });
  assert.equal(await page.locator(".furnishing").isVisible(),false);
  await page.mouse.up();
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing") && !pendingFurniture.size,
  );
  assert.equal(requests.filter((a) => a === "place").length, 2);
  assert.ok(
    (await page.locator(".furniture").first().boundingBox()).y < box.y - 5,
  );
  // 舊後端忽略外觀操作時，保留預覽並提供重試。
  await page.route(
    "**/api",
    async (route) => {
      const body = route.request().postDataJSON();
      body.action = "state";
      await route.continue({ postData: JSON.stringify(body) });
    },
    { times: 1 },
  );
  assert.equal(
    (await page.locator(".furniture").first().boundingBox()).height,
    box.height,
  );
  const slider = page.locator(".transform-tools [name=angle]");
  const rect = await slider.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  await page.mouse.move(rect.x + rect.width * 0.76, rect.y + rect.height / 2, {
    steps: 14,
  });
  const degrees = Number(await slider.inputValue());
  assert.ok(degrees > 70);
  await page.mouse.up();
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing") && !pendingFurniture.size,
  );
  assert.equal(Number(await slider.inputValue()), degrees);
  await click(".style-error");
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  assert.equal(Number(await slider.inputValue()), degrees);
  for (const name of ["scale"]) {
    await page
      .locator(".transform-tools [name=" + name + "]")
      .press("ArrowRight");
    await page.waitForFunction(
      () => !document.body.classList.contains("syncing"),
    );
  }
  assert.equal(requests.filter((a) => a === "transformFurniture").length, 3);
  assert.equal(await page.locator(".selected-furniture").evaluate(el => getComputedStyle(el).outlineStyle), "none");
  await page.screenshot({ path: ".local-furniture.png" });
  await click("[data-action=lockFurniture]");
  await page
    .getByText(/解除固定/)
    .first()
    .waitFor();
  assert.ok(await page.locator(".transform-tools [name=angle]").isDisabled());
  await page.selectOption("#furnitureChoice", "floor-test");
  await page.evaluate(()=>localStorage.delay="1100");
  await click('[data-furniture-pick="floor-test"] img');
  assert.ok(await page.evaluate(()=>pendingFurniture.has("floor-test") && !busy));
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForSelector(".rug-furniture");
  await page.waitForFunction(
    () =>
      getComputedStyle(document.querySelector(".rug-furniture")).zIndex ===
      "1",
  );
  const rug = await page.locator(".rug-furniture").boundingBox();
  const room = await page.locator("#room").boundingBox();
  await page.mouse.move(rug.x + rug.width / 2, rug.y + rug.height / 2);
  await page.mouse.down();
  await page.mouse.move(
    room.x + room.width * 0.54,
    room.y + room.height * 0.32,
    { steps: 9 },
  );
  await page.mouse.up();
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing") && !pendingFurniture.size,
  );
  await page.screenshot({ path: ".local-edited.png" });
  await click("[data-edit]");
  await page.screenshot({ path: ".local-rug.png" });
  assert.equal(requests.filter((a) => a === "place").length, 4);
  const rugY = await page
    .locator(".rug-furniture")
    .evaluate((el) => parseFloat(el.style.top));
  assert.ok(rugY < 80 && rugY >= 75);
  await page.reload();
  await page.waitForSelector(".rug-furniture");
  await page.waitForFunction(() => window.gameVerified);
  assert.equal(
    await page
      .locator(".rug-furniture")
      .evaluate((el) => parseFloat(el.style.top)),
    rugY,
  );
  assert.equal(
    await page
      .locator(".furniture:not(.rug-furniture) img")
      .evaluate((el) => getComputedStyle(el).rotate),
    degrees + "deg",
  );
  assert.equal(
    await page
      .locator(".furniture:not(.rug-furniture)")
      .evaluate((el) => el.style.getPropertyValue("--size")),
    "1.01",
  );
  // 測試分頁模擬同一張桌子前後的交錯站位，不改存檔。
  await page.evaluate(() => {
    const table = document.querySelector(".furniture:not(.rug-furniture)");
    table.style.top = "80%";
    const pet = document.createElement("span");
    pet.className = "room-pet";
    pet.style.top = "79%";
    document.querySelector("#room").append(pet);
    document.querySelector(".room-person").style.top = "81%";
  });
  for (const reverse of [false, true]) {
    await page.waitForFunction((rev) => {
      const z = (selector) =>
        Number(getComputedStyle(document.querySelector(selector)).zIndex);
      const table = z(".furniture:not(.rug-furniture)");
      const hero = z(".room-person"),
        pet = z(".room-pet");
      return (
        z(".rug-furniture") < Math.min(hero, pet, table) &&
        (rev ? hero < table && table < pet : table < pet && table < hero)
      );
    }, reverse);
    if (!reverse)
      await page.evaluate(() => {
        document.querySelector(".room-pet").style.top = "81%";
        document.querySelector(".room-person").style.top = "79%";
      });
  }
  const before = requests.length,
    start = Date.now();
  await click(".door");
  await page.waitForSelector(".walker");
  const delta = await page.evaluate(async()=>{
    const x=position;
    dispatchEvent(new Event("blur"));
    for(const type of ["keydown","keyup"]) document.body.dispatchEvent(new KeyboardEvent(type,{code:"ArrowRight",bubbles:true}));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return position-x;
  });
  assert.ok(delta>0);
  console.log(
    "door ms",
    Date.now() - start,
    "API delta",
    requests.length - before,
  );
  await page.waitForSelector('.hero-select img[src*="hero-1-front"]');
  for (const i of [0,1]) {
    await click(".hero-select");
    await page.evaluate(()=>localStorage.delay="600");
    await page.locator('[data-action=look]').nth(i).click();
    assert.ok(await page.evaluate(()=>inventoryPending() && !busy));
    await page.evaluate(()=>localStorage.removeItem("delay"));
    await page.waitForFunction(i=>S.look.hero===String(i) && !busy && document.querySelector(".hero-select img").src.endsWith("hero-"+i+"-front"),i);
  }
  await click(".travel-hint");
  await page.evaluate(()=>{
    const saved = S;
    S = {...S, learned:46, kanaBeforePass:46, kanaExtra:58};
    render();
    S = saved;
    document.querySelector(".overlay-journey").style.setProperty("height","240px","important");
  });
  assert.equal(await page.locator(".waypoints button").count(),27);
  await page.locator(".overlay-journey").hover();
  await page.mouse.wheel(0,3000);
  await page.waitForFunction(()=>document.querySelector(".overlay-journey").scrollTop>0);
  console.log("PASS shelves 104 kana grouped, scroll");
  await page.evaluate(()=>render());
  await page.evaluate(()=>{
    window.savedTrip={S, route, position, camera};
    S={...S,learned:46,kanaBeforePass:46,kanaExtra:61,nextLesson:null};
    route={events:[],next:140,farthest:0};
    warpTo("0");
  });
  for (let i=0;i<5;i++) await click("[data-replay]");
  const approach = async (x,type)=>{
    await page.evaluate(x=>{position=x-0.1;keys.add("ArrowRight")},x);
    await page.waitForFunction(type=>encounter===type,type);
  };
  await approach(310,"monster");
  await click("[data-action=flee]");
  await approach(480,"npc");
  assert.deepEqual(await page.evaluate(()=>current.lessons),[5,6,7,8,9]);
  await page.evaluate(()=>{
    current=null; replay=-1; encounter="walk";
    route={events:[],next:140,farthest:0};
  });
  for (let i=0;i<3;i++) {
    await approach(await page.evaluate(()=>route.next),"monster");
    await click("[data-action=flee]");
  }
  await page.evaluate(()=>{
    ({S,route,position,camera}=window.savedTrip);
    delete window.savedTrip;
    current=null; encounter="walk"; overlay="journey"; saveRoute(); render();
  });
  console.log("PASS trail review A to Ka, three monsters after study");
  await click('[data-warp="home"]');
  await click("[data-overlay=kana]");
  assert.equal(await page.locator(".kana-review button").count(), 107);
  await page.locator(".kana-review summary").last().click();
  await page.screenshot({ path: ".local-review.png" });
  await click("[data-action=kanaStart]");
  await page.waitForSelector("[data-action=kanaAnswer]");
  assert.equal(await page.evaluate(()=>{
    const actual = S.kanaTest;
    S.kanaTest = {...actual,index:49,score:49,preview:[actual.q]};
    previewKana({id:actual.q.id,answer:kanaSolution(actual.q,S.lessons)});
    const text = document.querySelector(".kana-score").textContent;
    S.kanaTest = actual;
    render();
    return text;
  }),"全部正確！");
  const kanaCalls=requests.length;
  await page.evaluate(()=>localStorage.delay="1400");
  await click("[data-action=kanaAnswer]");
  await page.waitForFunction(
    () => document.querySelector(".kana-count")?.textContent === "2/50",
  );
  assert.equal(requests.length,kanaCalls);
  await page.evaluate(()=>localStorage.removeItem("delay"));
  console.log("PASS kana advance without network");
  page.once("dialog", (d) => d.dismiss());
  await click("[data-action=kanaIntro]");
  assert.equal(await page.locator(".kana-count").innerText(), "2/50");
  page.once("dialog", (d) => d.accept());
  await click("[data-action=kanaIntro]");
  assert.equal(await page.locator(".kana-count").count(),0);
  assert.equal(await page.locator("[data-action=kanaStart]").innerText(),"開始挑戰");
  assert.equal(requests.length,kanaCalls);
  await click("[data-action=kanaStart]");
  await page.waitForFunction(
    () => document.querySelector(".kana-count")?.textContent === "1/50",
  );
  await click("[data-close-overlay]");
  await page.keyboard.down("ArrowRight");
  await page.waitForSelector(".lesson-strip");
  await page.keyboard.up("ArrowRight");
  const beforeLearn = requests.filter(a => a === "learn").length;
  await page.evaluate(() => localStorage.setItem("delay", "800"));
  const firstLesson = performance.now();
  await click("[data-action=learn]");
  console.log("Local lesson click ms with 800ms API delay", Math.round(performance.now() - firstLesson));
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  for (let i = 1; i < 5; i++) {
    assert.equal(requests.filter(a => a === "learn").length, beforeLearn);
    if (i === 4) await page.evaluate(() => localStorage.setItem("delay", "2400"));
    await click("[data-action=learn]");
    if (i === 4) {
      await page.waitForFunction(() => savingLesson && !document.querySelector(".lesson-strip"));
      const x = await page.evaluate(() => position);
      await page.keyboard.down("ArrowRight");
      await page.waitForFunction(old => position > old && savingLesson, x);
      await page.waitForFunction(() => savingLesson && encounter === "monster");
      await page.keyboard.up("ArrowRight");
      assert.equal(await page.locator("#notice").isVisible(), false);
      console.log("PASS reached monster during lesson save", Math.round(performance.now() - firstLesson));
      const startTime = performance.now();
      await page.evaluate(() => localStorage.setItem("delay","800"));
      await click("[data-action=start]");
      await page.waitForSelector("[data-action=answer]");
      assert.ok(await page.evaluate(() => savingLesson && !!openingMonster));
      console.log("Prepared question visible during save ms", Math.round(performance.now() - startTime));
      await page.evaluate(() => localStorage.removeItem("delay"));
    }
    await page.waitForFunction(
      () => !document.body.classList.contains("syncing"),
    );
  }
  assert.equal(requests.filter(a => a === "learn").length, beforeLearn + 1);
  assert.match(await page.locator(".coin-counter").innerText(), /SSB/);
  await page.waitForFunction(() => !openingMonster);
  const checkArena = async () => {
    assert.ok(await page.evaluate(()=>{
      const rect = q=>document.querySelector(q).getBoundingClientRect();
      const stage=rect(".battle-stage"), hero=rect(".battle-stage .walker"),
        enemy=rect(".battle-stage .encounter"), panel=rect(".dialogue");
      return stage.bottom < panel.top && stage.top > rect(".coin-counter").bottom &&
        Math.abs(enemy.bottom-hero.bottom)<1 && enemy.bottom > stage.top+stage.height*.8 &&
        Math.abs(panel.height-innerHeight*.55)<2 && document.querySelectorAll(".travel .encounter").length===1;
    }));
  };
  await checkArena();
  await page.locator(".battle-stage .encounter img").evaluate(img=>img.decode());
  await page.setViewportSize({width:844,height:390});
  await checkArena();
  await page.setViewportSize({width:1280,height:720});
  console.log("PASS framed fight with shared ground");
  await page.waitForSelector("[data-action=answer]");
  await page.screenshot({ path: ".local-battle.png" });
  assert.equal(await page.locator("[data-action=answer]").count(), 4);
  const beforeWrong = requests.length;
  const wrongOption = await page.evaluate(() => {
    const correct = cachedSolution(S.battle).answer;
    return S.battle.q.options.findIndex(o => o !== correct);
  });
  assert.ok(wrongOption >= 0);
  await page.locator("[data-action=answer]").nth(wrongOption).click();
  await page.waitForSelector("[data-next-question]");
  await click("[data-next-question]");
  await page.waitForSelector("[data-action=answer]");
  assert.equal(requests.length, beforeWrong);
  console.log("PASS cached wrong answer and next question without API");
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  await click("[data-action=flee]");
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  await click(".travel-hint");
  await click('[data-warp="0"]');
  assert.ok(await page.evaluate(()=>replay===0 && position===route.events[0].x && S.learned===5));
  for (let i=0;i<5;i++) {
    assert.equal(await page.evaluate(()=>current.lessons[replay]),i);
    await click("[data-replay]");
  }
  await click(".travel-hint");
  await click('[data-warp="latest"]');
  assert.ok(await page.evaluate(()=>position===route.farthest && S.learned===5));
  console.log("PASS journey warp and study unchanged");
  await click(".return-home");
  await checkIdleHero();
  await page.waitForSelector("#room");
  await page.reload();
  await page.waitForSelector(".furniture");
  await page.waitForFunction(()=>window.gameVerified);
  await page.evaluate(()=>localStorage.delay="450");
  await click(".scene-controls [data-action=logout]");
  await page.waitForSelector(".passage.farewell");
  await page.waitForSelector("#auth");
  await page.evaluate(()=>localStorage.removeItem("delay"));
  assert.equal(await page.evaluate(()=>sessionStorage.getItem("kotonoha.sid")),null);
  await login("manager");
  await page.evaluate(async()=>{ S=await api("buy",{id:"petwear-0"}); S=await api("buy",{id:"asset74"}); render(); });
  await click(".companion");
  await page.evaluate(()=>localStorage.delay="1100");
  const firstCat = page.locator(".pet-house").first();
  const petTime = performance.now();
  await firstCat.getByText("脫下服裝",{exact:true}).click();
  assert.ok(await page.evaluate(()=>!S.pets[0].wear && petChanges.size===1 && !busy));
  await firstCat.locator("[data-action=petActive]").click();
  assert.equal(await firstCat.locator("[data-action=petActive]").innerText(),"帶去戰鬥");
  await firstCat.locator("[data-action=petWear]").click();
  await firstCat.locator("[data-action=petActive]").click();
  assert.ok(await page.evaluate(()=>S.pets[0].wear==="petwear-0" && S.pets[0].active && !busy && petChanges.size===2));
  console.log("PASS rapid pet controls ms",Math.round(performance.now()-petTime));
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForFunction(()=>!inventoryPending());
  assert.ok(await page.evaluate(async()=>{const cat=(await api("state")).pets[0];return cat.active && cat.wear==="petwear-0";}));
  await page.evaluate(()=>{localStorage.fail="1";localStorage.delay="150"});
  await firstCat.locator("[data-action=petActive]").click();
  await page.waitForFunction(()=>!inventoryPending());
  assert.equal(await firstCat.locator("[data-action=petActive]").innerText(),"取消出戰");
  await page.evaluate(()=>{localStorage.removeItem("fail");localStorage.removeItem("delay")});
  await page.selectOption("#adopt [name=answer]", "ねこ");
  await click("#adopt button");
  await page.locator("[data-action=petActive]").nth(1).click();
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  await click("[data-close-overlay]");
  await click(".companion");
  let releaseBear;
  const slowBear = new Promise(resolve=>{ releaseBear=resolve; });
  await page.route("**/assets/petwalk-bear-young-3",async route=>{
    await slowBear;
    await route.continue();
  });
  await page.selectOption("#adopt [name=pet]", "小熊");
  await page.selectOption("#adopt [name=answer]", "くま");
  await click("#adopt button");
  await page.locator("[data-action=petActive]").nth(2).click();
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  await page.waitForFunction(
    () =>
      document.querySelector('img[src$="pet-bear-young"]')?.naturalWidth > 0,
  );
  await page.screenshot({ path: ".local-bear-pets.png" });
  await click("[data-close-overlay]");
  await page.waitForFunction(() =>
    document.querySelector('[data-pet-index="2"] img')?.src.includes("bear"),
  );
  await page.waitForFunction(() => S.pets.every((_, i) => petMotion.has(S.name + ":" + i)));
  const bearMotion = ()=>page.evaluate(()=>{
    const bear = petMotion.get(S.name+":2");
    return [bear.x,bear.y];
  });
  const firstPosition = await bearMotion();
  await page.waitForTimeout(220);
  assert.deepEqual(await bearMotion(),firstPosition);
  assert.ok(await page.locator('[data-pet-index="2"] img').evaluate(img=>img.src.endsWith("petwalk-bear-young-0")));
  releaseBear();
  await page.waitForFunction(()=>/petwalk-bear-young-[123]$/.test(document.querySelector('[data-pet-index="2"] img').src));
  assert.notDeepEqual(await bearMotion(),firstPosition);
  console.log("PASS delayed fourth pet frame");
  await click(".room-edit");
  assert.equal(await page.locator(".room-person,.room-pet").count(),0);
  await click(".furnishing [data-edit]");
  assert.equal(await page.locator(".room-pet").count(),3);
  await page.waitForSelector(".room-person");
  console.log("PASS editor hides and restores occupants");
  // 三隻重疊時倒轉腳底高度，分開後才重新排序。
  const stack = await page.evaluate(async () => {
    editing = true;
    const pets = [...document.querySelectorAll(".room-pet")];
    const order = async (reverse, separate) => {
      pets.forEach((el, i) => {
        const m = petMotion.get(S.name + ":" + i);
        m.x = separate ? 12 + i * 33 : 45;
        m.y = 80 + (reverse ? -i : i);
      });
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
      return pets.map((el) => Number(getComputedStyle(el).zIndex));
    };
    const result = [
      await order(false, true),
      await order(false, false),
      await order(true, false),
      await order(true, true),
    ];
    editing = false;
    return result;
  });
  // 主角可穿過隊伍，僅比較寵物彼此的前後次序。
  const orderOf = (z) => [0, 1, 2].sort((a, b) => z[a] - z[b]);
  assert.deepEqual(orderOf(stack[1]), [0, 1, 2]);
  assert.deepEqual(orderOf(stack[1]), orderOf(stack[2]));
  assert.ok(stack[0][0] < stack[0][2] && stack[3][0] > stack[3][2]);
  // 重現沙發壓住小熊，使用隔離分頁的臨時家具，不變更玩家物品。
  await page.evaluate(() => {
    const bear = S.pets[2];
    bear.feeds = S.rules.growth;
    const sofa = S.items.find((i) => i[0] === "sofa");
    S.bag.push({ uid: "demo-sofa", id: sofa[0] });
    S.room["demo-sofa"] = [59, 85];
    render();
    Object.assign(petMotion.get(S.name + ":2"), {
      x: 59,
      y: 82,
      tx: 65,
      ty: 82,
    });
  });
  await page.waitForFunction(
    () => document.querySelector(".furniture img")?.naturalWidth > 0,
  );
  await page.waitForFunction(
    () =>
      parseFloat(document.querySelector('[data-pet-index="2"]').style.left) >
      60,
  );
  await page.evaluate(() => {
    const room = document.querySelector("#room");
    const pet = room.querySelector('[data-pet-index="2"]');
    if (
      parseFloat(pet.style.top) !== 82 ||
      Number(getComputedStyle(pet).zIndex) <=
        Number(getComputedStyle(room.querySelector(".furniture")).zIndex)
    )
      throw Error("沙發前通行失敗");
    for (const name of Object.keys(petKeys)) {
      const p = { name, feeds: S.rules.growth };
      const near = petDestination(p, room, 0.5, 1),
        far = petDestination(p, room, 0.5, 0);
      if (near.y < 96 || far.y >= 72 || petDestination(p, room, 1, 0).x <= 76)
        throw Error(name + "活動區不足");
    }
  });
  await page.screenshot({ path: ".local-sofa-safe.png" });
  await page.evaluate(() => {
    roomX = 59;
    roomY = 75;
    render();
  });
  await page.waitForFunction(() => roomY > 85 && !blocked(roomX, roomY));
  await page.evaluate(() => {
    const end = slideAroundFurniture({ x: roomX + 3, y: 65 });
    if (end.x < roomX + 2 || end.y <= 85) throw Error("沿沙發滑動失敗");
  });
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => Math.abs(roomX - 59) > 2 && roomY > 85);
  await page.keyboard.up("ArrowUp");
  await page.waitForTimeout(100);
  const stopped = await page.evaluate(() => roomX);
  await page.waitForTimeout(120);
  assert.equal(await page.evaluate(() => roomX), stopped);
  await page.keyboard.down("ArrowUp");
  await page.waitForFunction(() => roomY < 80 && !blocked(roomX, roomY));
  await page.keyboard.up("ArrowUp");
  await page.evaluate(() => {
    roomX = 35;
    roomY = 81;
  });
  await page.evaluate(() => {
    S.pets[2].feeds = 0;
    delete S.room["demo-sofa"];
    S.bag = S.bag.filter((x) => x.uid !== "demo-sofa");
    render();
  });
  await click(".door");
  assert.equal(await page.locator(".travel-pet-frame").count(), 3);
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(() =>
    document
      .querySelector('[data-travel-pet="2"] img')
      ?.src.includes("petwalk-bear"),
  );
  await page.keyboard.up("ArrowRight");
  await page.waitForFunction(
    () => document.querySelector(".travel-pets").getBoundingClientRect().x >= 0,
  );
  await page.waitForTimeout(350);
  await page.screenshot({ path: ".local-bear-world.png" });
  // 僅在測試分頁暫換三隻成年熊預覽，不送出玩家變更。
  await page.evaluate(() => {
    window.testPets = S.pets;
    S.pets = Array.from({ length: 3 }, () => ({
      name: "小熊",
      feeds: S.rules.growth,
      active: true,
    }));
    render();
  });
  await page.waitForFunction(
    () =>
      [...document.querySelectorAll(".travel-pet-frame img")].filter(
        (img) =>
          img.src.includes("petwalk-bear-0") &&
          img.naturalWidth &&
          img.getBoundingClientRect().left >= 0,
      ).length === 3,
  );
  await page.screenshot({ path: ".local-three-bears.png" });
  await page.evaluate(() => {
    S.pets = window.testPets;
    delete window.testPets;
    render();
  });
  await click("[data-overlay=boss]");
  await page.waitForSelector(".summit-card");
  await page.locator(".summit-card img").evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  const heights=await page.locator(".summit-card").evaluateAll(cards=>cards.map(c=>c.getBoundingClientRect().bottom));
  assert.equal(heights.length,5);
  assert.ok(heights.every((y,i)=>i===0 || y<heights[i-1]));
  assert.ok(await page.evaluate(()=>document.querySelector(".overlay-boss [data-close-overlay]").getBoundingClientRect().top > document.querySelector(".summit-card:last-child").getBoundingClientRect().bottom));
  await page.screenshot({path:".local-summit.png"});
  await page.setViewportSize({width:390,height:844});
  assert.ok(await page.locator(".overlay-boss").evaluate(el=>el.scrollHeight>el.clientHeight && getComputedStyle(el).overflowY==="auto"));
  await page.setViewportSize({width:1280,height:720});
  await page.evaluate(()=>localStorage.delay="900");
  await page.locator("[data-action=bossStart]").last().click();
  await page.waitForSelector(".boss-alert");
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForSelector(".boss-alert",{state:"detached"});
  console.log("PASS shelves boss entrance");
  await page.waitForSelector("[data-action=answer]");
  const battleBounds = async () =>
    Promise.all(
      [".dialogue", ".battle-panel [data-action=flee]"].map((selector) =>
        page.locator(selector).boundingBox(),
      ),
    );
  await checkArena();
  const beforeReview = await battleBounds();
  const bossCalls=requests.length;
  // 隔離題庫的固定干擾項，讓未完成首領戰停在錯題解析。
  await page
    .locator("[data-action=answer]")
    .filter({ hasText: /を禁じ得ない|を皮切りに|とばかりに/ })
    .first()
    .click();
  await page.waitForSelector("[data-next-question]");
  assert.equal(requests.length,bossCalls);
  assert.deepEqual(await battleBounds(), beforeReview);
  await page.screenshot({ path: ".local-wrong.png" });
  await page.reload();
  await page.waitForSelector("#room");
  await page.waitForFunction(() => window.gameVerified);

  await page.keyboard.down("ArrowDown");
  await page.waitForFunction(
    () => parseFloat(document.querySelector(".room-person").style.top) > 90,
  );
  await page.keyboard.up("ArrowDown");
  await page.keyboard.down("ArrowRight");
  await page.waitForFunction(
    () =>
      /1-[1-5]$/.test(
        document.querySelector(".room-person .sprite")?.dataset.frame,
      ),
    null,
    { timeout: 1300 },
  );
  await page.waitForSelector(".walker");
  await page.keyboard.up("ArrowRight");
  await page.waitForSelector("[data-next-question]");
  await page.evaluate(()=>localStorage.delay="1600");
  await click("[data-action=flee]");
  assert.ok(await page.evaluate(()=>!!escapeSave && !S.battle && !busy && encounter==="walk"));
  await page.evaluate(()=>localStorage.removeItem("delay"));
  console.log("PASS immediate flee before save");
  await page.waitForFunction(
    () => !document.body.classList.contains("syncing"),
  );
  await page.screenshot({ path: ".local-cats.png" });
  await page.keyboard.down("ArrowRight");
  await page.waitForSelector("[data-ask]");
  await page.keyboard.up("ArrowRight");
  assert.equal(
    await page.locator(".encounter .speech").innerText(),
    "おはよ！",
  );
  await click("[data-ask]");
  await page.waitForSelector(".lesson-content aside");
  await page.screenshot({ path: ".local-ask.png" });
  await click("[data-next-line]");
  assert.equal(await page.locator(".walker .speech").innerText(), "元気だよ");
  await page.screenshot({ path: ".local-answer.png" });
  await click("[data-next-line]");
  await page.waitForSelector("[data-action=learn]");
  await click("[data-action=learn]");
  await page.waitForSelector(".lesson-strip", { state: "detached" });
  assert.ok((await page.locator(".travel-hint").innerText()).includes("N5"));
  await page.keyboard.down("ArrowRight");
  await page.waitForSelector("[data-action=start]");
  await page.keyboard.up("ArrowRight");
  await page.getByRole("button",{name:"挑戰小怪（＋100）"}).waitFor();
  // 逃跑可折返，勝利需等冷卻。重訪時也檢查同一位村民的日夜問候。
  const spawnX = await page.evaluate(() => position);
  async function revisitMonster(cooled=false) {
    await page.waitForFunction(() => !current && !S.battle);
    await click(".return-home");
    await click(".door");
    assert.equal(await page.locator("[data-action=start]").count(), 0);
    await page.keyboard.down("ArrowLeft");
    await page.waitForSelector("[data-ask]");
    await page.keyboard.up("ArrowLeft");
    assert.ok((await page.locator(".lesson-content").innerText()).includes(cooled?"こんばんは":"こんにちは"));
    await page.waitForFunction(() => {
      const team = document.querySelector(".travel-pets").getBoundingClientRect();
      const hero = document.querySelector(".walker").getBoundingClientRect();
      return team.left >= hero.right - 1 && team.right <= innerWidth;
    });
    await click("[data-next-line]");
    await click("[data-next-line]");
    await click("[data-replay]");
    if (cooled) {
      await page.keyboard.down("ArrowRight");
      await page.waitForFunction(x=>position>x+5,spawnX);
      await page.keyboard.up("ArrowRight");
      assert.ok(await page.evaluate(x=>{
        const until=route.cooldowns[x];
        const mob=travelEvents().find(e=>e.x===x);
        const valid=until>Date.now()+160000 && !monsterReady(mob,until-1) && monsterReady(mob,until);
        position=x-8;
        return valid;
      },spawnX));
      console.log("PASS cooldown crossing and simulated expiry");
    }
    await page.keyboard.down("ArrowRight");
    await page.waitForSelector("[data-action=start]");
    await page.keyboard.up("ArrowRight");
    assert.equal(await page.evaluate(() => position), spawnX);
    await page.waitForFunction(() => {
      const team = document.querySelector(".travel-pets").getBoundingClientRect();
      const hero = document.querySelector(".walker").getBoundingClientRect();
      return team.right <= hero.left + 1 && team.left >= 0;
    });
  }
  await click("[data-action=flee]");
  await revisitMonster();
  await page.evaluate(()=>localStorage.delay="650");
  await click("[data-action=start]");
  await page.waitForSelector(".monster-alert");
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await page.waitForSelector(".monster-alert",{state:"detached"});
  console.log("PASS monster alert");
  await page.waitForSelector("[data-action=answer]");
  const beforeAnswers = requests.filter(a => a === "answer").length;
  const initialCoins = await page.evaluate(() => S.coins);
  await page.evaluate(() => localStorage.setItem("delay", "800"));
  for (let i = 0; i < 10 && await page.evaluate(() => !!S.battle); i++) {
    if (i===1) {
      await click("[data-action=useItem]");
      assert.equal(await page.locator("[data-action=answer]").count(),2);
      assert.ok(await page.evaluate(()=>pendingTools.size===1 && !busy && pendingAnswers.length===0));
      console.log("PASS immediate tool after cached answer");
    }
    const prompt = await page.evaluate(() => S.battle.q.text);
    const key = await page.evaluate(()=>{
      if (!S.battle) return null;
      return cachedSolution(S.battle).answer;
    });
    assert.match(prompt,/問候/);
    assert.ok(key);
    const beginAnswer = performance.now();
    await page.getByRole("button", { name: key, exact: true }).click();
    if (i === 3) {
      await page.waitForSelector(".finishing-hit");
      assert.equal(await page.locator(".finishing-hit").textContent(),"勝利");
      assert.ok(await page.evaluate(() => document.querySelector(".encounter.knocked-out") && busy));
      assert.equal(await page.evaluate(() => S.coins), initialCoins);
      console.log("Finishing feedback ms before settlement", Math.round(performance.now() - beginAnswer));
      await page.waitForFunction(()=>!busy);
      assert.equal(await page.locator("#notice").innerText(),"");
    }
    if (!i) {
      assert.equal(requests.filter(a => a === "answer").length, beforeAnswers);
      console.log("Local answer click ms with 800ms API delay", Math.round(performance.now() - beginAnswer));
    }
    await page.waitForFunction(() => !document.body.classList.contains("syncing"));
  }
  assert.equal(await page.evaluate(() => encounter), "victory");
  assert.equal(await page.locator("#notice").innerText(),"");
  assert.ok(await page.evaluate(() => S.coins) > initialCoins);
  assert.equal(requests.filter(a => a === "answer").length, beforeAnswers + 1);
  await page.evaluate(() => localStorage.removeItem("delay"));
  assert.equal(requests.filter(a=>a==="useItem").length,1);
  assert.ok(await page.evaluate(()=>!S.bag.some(x=>x.id==="asset74")));
  await revisitMonster(true);
  console.log("同地點逃跑、勝利、回家與折返刷新通過");
  assert.ok((await page.locator(".dialogue").innerText()).includes("打跑小怪或菁英怪可獲得 SSB"));
  await page
    .getByRole("button", { name: "挑戰菁英怪（＋150）" })
    .click();
  await page.waitForSelector("[data-action=answer]");
  assert.ok((await page.locator(".dialogue").innerText()).includes("菁英怪"));
  assert.match(await page.locator(".dialogue").innerText(),/問候 · /);
  assert.ok(await page.evaluate(()=>S.battle.preview.every(q=>q.topicKey?.[0]===0 && !("answer" in q)) &&
    !!cachedSolution(S.battle)));
  await click(".return-home");
  await checkIdleHero();
  await page.keyboard.press("Control+Shift+m");
  await click("details:has(#newProduct) summary");
  await page.fill("#newProduct [name=id]", "upload-test");
  await page.fill("#newProduct [name=name]", "圖片測試");
  await page.fill("#newProduct [name=price]", "30");
  await page.setInputFiles("#newProduct [name=image]", {
    name: "test.png", mimeType:"image/png", buffer:require("node:fs").readFileSync("website/assets/item-food"),
  });
  await page.waitForSelector("#newProduct img:not([hidden])");
  await click("#newProduct button");
  await page.waitForSelector("[data-item=upload-test]");
  await page.reload();
  await page.waitForSelector("[data-item=upload-test]");
  assert.ok(await page.locator("article:has([data-item=upload-test]) img").evaluate(async img => {
    await img.decode();
    return img.src.startsWith("data:image/webp;base64,") && img.src.length <= 32000;
  }));
  const toggle = '[data-product-toggle="upload-test"]';
  page.once("dialog", d=>d.accept());
  await click(toggle);
  await page.waitForSelector(toggle+'[data-restore="1"]');
  await page.reload();
  await page.waitForSelector(toggle+'[data-restore="1"]');
  assert.match(await page.locator("article:has([data-item=upload-test])").innerText(),/已下架/);
  page.once("dialog",d=>d.accept());
  await click(toggle);
  await page.waitForSelector(toggle+'[data-restore="0"]');
  console.log("PASS journey relisting");
  await click('a[href="game.html"]');
  await page.waitForFunction(()=>window.gameVerified);
  await click("[data-overlay=shop]");
  await page.waitForSelector(".shop-scroll section");
  const food = '[data-action=buy][data-args*=food]';
  assert.match(await page.locator(".shelf-heading + .grid").nth(1).locator("section").first().innerText(), /飼料/);
  const beforeBuy = await page.evaluate(()=> {
    localStorage.delay="600";
    return [S.coins,S.bag.length];
  });
  const batches = requests.filter(a=>a==="buyFoodBatch").length;
  const initialFood = await page.evaluate(()=>S.bag.filter(x=>x.id==="food").length);
  await page.locator(food).evaluate(btn=>{for(let i=0;i<10;i++) btn.click()});
  assert.equal(await page.locator(food).textContent(),"已購買 ×10");
  await page.waitForFunction(()=>shopOrders.length===0);
  assert.deepEqual(await page.evaluate(()=>[S.coins,S.bag.length]),[beforeBuy[0]-200,beforeBuy[1]+10]);
  assert.equal(requests.filter(a=>a==="buyFoodBatch").length,batches+1);
  const persisted = await page.evaluate(async()=>{
    const saved = await cloudApi("state");
    return [saved.coins,new Set(saved.bag.filter(x=>x.id==="food").map(x=>x.uid)).size];
  });
  assert.deepEqual(persisted,[beforeBuy[0]-200,initialFood+10]);
  console.log("PASS ten food one order",persisted);
  await page.evaluate(()=>{localStorage.fail="1";localStorage.delay="100"});
  await click(food);
  await page.waitForFunction(()=>shopOrders.length===0 && document.querySelector("#notice").textContent.includes("模擬網路失敗"));
  assert.deepEqual(await page.evaluate(()=>[availableCoins(),S.bag.length]),[beforeBuy[0]-200,beforeBuy[1]+10]);
  await page.evaluate(()=>{localStorage.removeItem("fail");localStorage.removeItem("delay")});
  console.log("PASS queued purchases and failed purchase rollback");
  await page.locator(".shop-scroll section").filter({hasText:"圖片測試"}).locator("img").evaluate(img=>img.decode());
  console.log("PASS food and uploaded product in shop");
  await click(food);
  await page.waitForFunction(()=>!inventoryPending());
  await click("[data-close-overlay]");
  await click(".bag-icon");
  assert.equal(await page.locator(".bag-card .bag-count").first().textContent(),"×11");
  await click("[data-close-overlay]");
  await click(".companion");
  const progress=await page.evaluate(()=>{
    localStorage.delay="900";
    const btn=document.querySelectorAll("[data-action=feed]")[1];
    const marks=[];
    for (let i=0;i<3;i++) {
      btn.click();
      marks.push(document.querySelector('[data-growth="1"]').textContent);
    }
    return marks;
  });
  assert.deepEqual(progress,["幼體 · 成長 1/3","幼體 · 成長 2/3","長大中 ✨"]);
  await page.waitForFunction(()=>S.pets[1].feeds===3 && !inventoryPending());
  assert.equal(requests.filter(a=>a==="feedBatch").length,1);
  await page.evaluate(()=>localStorage.removeItem("delay"));
  assert.equal(await page.evaluate(()=>S.bag.filter(x=>x.id==="food").length),initialFood+8);
  await click("[data-close-overlay]");
  await click(".bag-icon");
  await page.evaluate(()=>localStorage.delay="900");
  await page.locator(".bag-card").filter({hasText:"飼料"}).locator("[data-action=sell]").first().click();
  assert.equal(await page.evaluate(()=>pendingSales.size),1);
  await page.waitForFunction(()=>!inventoryPending());
  assert.equal(await page.evaluate(()=>S.bag.filter(x=>x.id==="food").length),initialFood+7);
  await page.evaluate(()=>localStorage.removeItem("delay"));
  await click("[data-close-overlay]");
  await click(".bag-icon");
  assert.equal(await page.locator(".bag-count").first().textContent(),"×7");
  await click("[data-close-overlay]");
  console.log("PASS immediate growth",progress);
  await page.keyboard.press("Control+Shift+m");
  await page.waitForSelector("[data-item=upload-test]");
  await click("[data-tab=accounts]");
  await page.waitForSelector("#adjust");
  await page.selectOption("#adjust [name=name]", "tester");
  await page.fill("#adjust [name=delta]", "10");
  page.once("dialog", (d) => d.accept());
  await click("#adjust button");
  await page.getByText("玩家資料已更新", { exact: true }).waitFor();
  const targetBalance=await page.evaluate(()=>S.accounts.find(u=>u.name==="tester").coins);
  page.once("dialog", async d=>{page.once("dialog",confirm=>confirm.accept());await d.accept("tester")});
  await click('[data-manage=adminClearStudy][data-name=tester]');
  await page.waitForFunction(()=>S.accounts.find(u=>u.name==="tester").learned===0);
  assert.equal(await page.evaluate(()=>S.accounts.find(u=>u.name==="tester").coins),targetBalance);
  console.log("PASS journey admin learning reset");
  await click("[data-tab=questions]");
  await page.waitForSelector("#question");
  const courses = await page
    .locator("#question select option")
    .allTextContents();
  assert.deepEqual(
    courses.filter((x) => /^(假名|濁音|半濁音|拗音)/.test(x)),
    ["假名"],
  );
  assert.equal(await page.locator("#question optgroup option").count(),28);
  assert.ok(courses.includes("村莊問候"));
  const questionLessons = [];
  page.on("request", (req) => {
    if (req.method() !== "POST") return;
    const { action, data } = req.postDataJSON();
    if (["adminQuestion", "adminEditQuestion"].includes(action))
      questionLessons.push(data.lesson);
  });
  for (const [key, val] of Object.entries({
    prompt: "「し」的羅馬音？",
    answer: "shi",
    option2: "sa",
    option3: "su",
    option4: "se",
  })) {
    await page.fill("#question [name=" + key + "]", val);
  }
  await click("#question button");
  await click("[data-edit-question]");
  assert.equal(await page.locator("#question select").inputValue(), "row:10");
  await page.fill("#question [name=prompt]", "請選擇正確讀音");
  await click("#question button");
  await page.waitForSelector("#question:not([data-edit])");
  assert.deepEqual(questionLessons, [11, 11]);
  const lastRow = await page.locator("#question optgroup option").last().getAttribute("value");
  await page.selectOption("#question select",lastRow);
  for (const [key,val] of Object.entries({
    prompt:"「ぴゅ」的羅馬音？", answer:"pyu", option2:"pya", option3:"pyo", option4:"byu"
  })) await page.fill("#question [name="+key+"]",val);
  await click("#question button");
  await page.waitForFunction(()=>S.extra.some(q=>q.answer==="pyu" && S.lessons[q.lesson].pairs[0][0]==="ぴゅ"));
  console.log("PASS shelves admin row edit and contracted kana");
  await click("[data-tab=rules]");
  await page.waitForSelector("[data-rule]");
  const eliteField = page.locator("[data-rule=eliteReward]");
  assert.equal(await eliteField.inputValue(), "150");
  const bossField = page.locator("[data-rule=bossReward]");
  assert.equal(await bossField.inputValue(),"1000");
  await bossField.fill("1200");
  await eliteField.fill("200");
  page.once("dialog", (d) => d.accept());
  await click("[data-manage=adminRules]");
  await page.getByText("操作成功", { exact: true }).waitFor();
  await page.reload();
  await click("[data-tab=rules]");
  assert.equal(await bossField.inputValue(),"1200");
  assert.equal(await eliteField.inputValue(), "200");
  assert.equal(await page.locator("[data-rule=reward]").inputValue(), "100");
  await click('a[href*="editor"]');
  await page.waitForSelector("#layoutScene");
  await page.getByText("home:rug-bounds", { exact: true }).first().click();
  await page.waitForSelector(".layout-inspector input");
  await page.locator(".layout-inspector input").nth(2).fill("7");
  await page.keyboard.press("Tab");
  await click("[data-c=undo]");
  await click("[data-c=redo]");
  await click("[data-c=save]");
  await page
    .getByText("草稿已儲存", { exact: true })
    .waitFor({ state: "attached" });
  page.on("dialog", (d) => d.accept());
  await click("[data-c=publish]");
  await page
    .getByText("已發布", { exact: true })
    .waitFor({ state: "attached" });
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.waitForSelector(".room-person");
  console.log("API", requests, "errors", errors.slice(0, 5), errors.length);
  assert.deepEqual(errors, []);
}
test()
  .catch(async (e) => {
    console.error(e.stack);
    console.log(
      await page
        ?.locator("body")
        .innerText()
        .catch(() => "")
        .then((v) => v.slice(-250)),
      requests,
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    child.kill();
  });
