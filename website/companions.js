function catFrame(p, dir, f) {
  let key = p.wear || p.name + (p.feeds < S.rules.growth ? "-young" : "");
  let r =
    dir === "front"
      ? 0
      : dir === "back"
        ? 2
        : dir === "left"
          ? p.wear === "petwear-0"
            ? 3
            : 1
          : p.wear === "petwear-0"
            ? 1
            : 3;
  return catDirections.get(key + ":" + r + ":" + f);
}
// 只預載這隻寵物目前造型和方向的四格，靜止也沿用第一格。
const petClips = new Map();
function petClip(p,dir) {
  const key = p.wear || p.name + (p.feeds < S.rules.growth ? "-young" : "");
  const id = key + ":" + dir;
  if (!petClips.has(id)) {
    const directional = !!catFrame(p,dir,0);
    const frames = [0,1,2,3].map(f=>directional ? catFrame(p,dir,f) : petFrames.get(key+":"+f));
    for (const frame of frames) if (frame) frame.fetchPriority = "low";
    petClips.set(id,{frames,directional});
  }
  return petClips.get(id);
}
function petSprite(p,dir) {
  const frame = petClip(p,dir).frames[0];
  return frame ? '<span class="asset"><img alt="'+E(p.name)+'" src="'+E(frame.src)+'"></span>' : "";
}
function drawPet(el,p,dir,moving,t) {
  const img = el.querySelector("img");
  if (!img) return false;
  let clip = petClip(p,dir);
  const loaded = c=>c.frames.every(f=>f?.complete && f.naturalWidth);
  let mirror = dir === "left" && !clip.directional;
  // 換邊時優先用另一側已載好的步態，避免跟隨中的寵物短暫消失。
  if (clip.directional && moving && !loaded(clip) && page === "world") {
    const opposite = petClip(p,dir === "left" ? "right" : "left");
    if (loaded(opposite)) {
      clip = opposite;
      mirror = true;
    }
  }
  const ready = loaded(clip);
  const frame = clip.frames[ready && moving ? Math.floor(t/160)%4 : 0];
  if (frame?.naturalWidth && img.src !== frame.src) img.src = frame.src;
  img.style.transform = mirror ? "scaleX(-1)" : "none";
  return ready;
}
function petRatio(p) {
  // 四足站立高度以主角為基準，幼熊約及膝，成熊略高於腰。
  if (p.name === "小熊")
    return (
      (p.feeds < S.rules.growth ? 0.32 : 0.62) * (page === "home" ? 0.8 : 1)
    );
  return (
    ({ 狗: 0.47, 貓: 0.35, 豬: 0.53, 兔子: 0.31, 雞: 0.34, 鴨子: 0.31 }[
      p.name
    ] || 0.35) *
    (p.feeds < S.rules.growth ? 0.72 : 1) *
    (page === "home" ? 0.8 : 1)
  );
}
// 散步只受活動區和牆腳限制。按落點的透視大小留出畫面邊距。
function petDestination(p, room, rx = Math.random(), ry = Math.random()) {
  const b = window.roomBounds("home:pet-bounds");
  const y = b.y + ry * b.sy;
  const ratio = room.clientHeight / Math.max(1, room.clientWidth);
  const margin = Math.min(
    49,
    depthHeight(y) * petRatio(p) * ratio * (p.name === "小熊" ? 0.74 : 0.65),
  );
  const left = Math.max(margin, b.x),
    right = Math.min(100 - margin, b.x + b.sx);
  const x = left <= right ? left + rx * (right - left) : b.x + rx * b.sx;
  return walkingPoint(x, y);
}
const petMotion = new Map();
let petPrev = 0;
function petTick(t) {
  let dt = Math.min(50, t - petPrev || 0);
  petPrev = t;
  if (S && page === "home" && !overlay && !window.layoutEditing) {
    const room = document.querySelector("#room");

    document.querySelectorAll("[data-pet-index]").forEach((el) => {
      let i = Number(el.dataset.petIndex),
        p = S.pets[i],
        key = S.name + ":" + i;
      let m = petMotion.get(key) || {
        x: 43 + i * 8,
        y: 82,
        tx: 43 + i * 8,
        ty: 82,
        wait: 0,
      };
      if (!editing && t >= m.wait && Math.hypot(m.tx - m.x, m.ty - m.y) < 0.3) {
        const q = petDestination(p, room);
        m.tx = q.x;
        m.ty = q.y;
        m.wait = t + 800 + Math.random() * 2400;
      }
      let dx = m.tx - m.x,
        dy = m.ty - m.y,
        d = Math.hypot(dx, dy),
        speed =
          ({
            狗: 0.012,
            貓: 0.009,
            豬: 0.005,
            兔子: 0.011,
            雞: 0.007,
            鴨子: 0.006,
            小熊: 0.008,
          }[p.name] || 0.007) * dt;
      let moving = !editing && d > 0.3;
      if (moving) {
        m.catDir =
          Math.abs(dx) >= Math.abs(dy)
            ? dx < 0
              ? "left"
              : "right"
            : dy < 0
              ? "back"
              : "front";
      }
      if (drawPet(el,p,m.catDir || "right",moving,t) && moving) {
        const k = Math.min(1,speed/d);
        const q = walkingPoint(m.x+dx*k,m.y+dy*k);
        m.x = q.x;
        m.y = q.y;
      }
      el.style.left = m.x + "%";
      el.style.top = m.y + "%";
      el.style.height = depthHeight(m.y) * petRatio(p) + "%";
      petMotion.set(key, m);
    });
  }
  requestAnimationFrame(petTick);
}
requestAnimationFrame(petTick);

document.addEventListener("change", (e) => {
  if (e.target.matches("#adopt select[name=pet]")) {
    document.querySelector("#adopt-question").textContent =
      e.target.value + "的日文平假名？";
    e.target.form.elements.answer.value = "";
  }
});
// 保留換邊進度，遇怪重繪或快速折返時從目前位置繼續走。
let formation = 0, formationTime = 0;
function travelPetTick(t) {
  const target = facing === "left" ? 1 : 0;
  const step = Math.min(50, t - formationTime) / 680;
  formationTime = t;
  formation += Math.max(-step, Math.min(step, target - formation));
  if (S && page === "world") {
    document.querySelectorAll("[data-travel-pet]").forEach((el) => {
      let p = S.pets[+el.dataset.travelPet],
        img = el.querySelector("img");
      if (!p || !img) return;
      let moving =
        !overlay &&
        !S.battle &&
        ((["walk", "victory"].includes(encounter) &&
          ["KeyA", "KeyD", "ArrowLeft", "ArrowRight"].some((k) => keys.has(k))) ||
          formation !== target);
      el.style.height = 36 * petRatio(p) + "vh";
      const ready = drawPet(el,p,facing,moving,t);
      img.style.visibility = moving && !ready ? "hidden" : "";
    });
  }
  // 三隻大型寵物同行時，依可用寬度等比縮小，腳底保持在路面。
  const team = document.querySelector(".travel-pets");
  const hero = team?.parentElement.querySelector(".walker");
  if (hero && team.offsetWidth) {
    // 整列從人物後方通過，保持寵物相對次序，兩側各留安全邊界。
    const progress = formation * formation * (3 - 2 * formation);
    const left = hero.offsetLeft - 8;
    const right = team.parentElement.clientWidth - hero.offsetLeft - hero.offsetWidth - 8;
    const space = left * (1 - progress) + right * progress;
    const fit = Math.min(1, Math.max(1, space) / team.offsetWidth);
    const offset = (hero.offsetWidth + team.offsetWidth * fit) * progress - team.offsetWidth * fit;
    team.style.transform = `translateX(${offset}px) scale(${fit})`;
  }
  requestAnimationFrame(travelPetTick);
}
requestAnimationFrame(travelPetTick);

// 沿用既有順序。只有腳底前後反轉，且兩者已分開，才允許交換。
// 使用既有百分比座標，不逐幀讀取家具和寵物的 DOM 外框。
let petOrder = [],
  petOwner = "";
function stablePetLayers(layers) {
  const pets = layers.filter((l) => l.el.classList.contains("room-pet"));
  if (!pets.length) return;
  const id = (l) => l.el.dataset.petIndex;
  if (petOwner !== S?.name) {
    petOwner = S?.name;
    petOrder = [];
  }
  const order = petOrder
    .map((key) => pets.find((l) => id(l) === key))
    .filter(Boolean);
  for (const pet of pets) if (!order.includes(pet)) order.push(pet);
  function separated(a, b) {
    const h1 = parseFloat(a.el.style.height) || 0,
      h2 = parseFloat(b.el.style.height) || 0;
    const dx = Math.abs(
      parseFloat(a.el.style.left) - parseFloat(b.el.style.left),
    );
    return (
      dx > ((h1 + h2) * 1.025 * innerHeight) / innerWidth + 0.5 ||
      a.y - h1 > b.y + 0.5 ||
      b.y - h2 > a.y + 0.5
    );
  }
  for (let i = 1; i < order.length; i++) {
    for (let j = i; j > 0; j--) {
      const a = order[j - 1],
        b = order[j];
      if (a.y <= b.y || !separated(a, b)) break;
      order[j - 1] = b;
      order[j] = a;
    }
  }
  petOrder = order.map(id);
  const elements = order.map((l) => l.el);
  pets.forEach((l, i) => {
    l.el = elements[i];
  });
}
function depthSort() {
  if (page === "home") {
    const layers = Array.from(
      document.querySelectorAll(
        "#room .room-person, #room .room-pet, #room .furniture",
      ),
      (el) => ({ el, y: parseFloat(el.style.top) || 0 }),
    );
    // 玩偶底部在桌面範圍內時，沿用桌子深度，避免被桌面遮住。
    const tables = layers.filter(l=>l.el.classList.contains("tabletop"));
    for (const l of layers) {
      if (!l.el.classList.contains("plush")) continue;
      for (const t of tables) {
        const h = parseFloat(t.el.style.height) * Number(t.el.style.getPropertyValue("--size") || 1);
        if (l.y <= t.y && t.y-l.y <= h && Math.abs(parseFloat(l.el.style.left)-parseFloat(t.el.style.left)) <= h/2) l.y=t.y+0.001;
      }
    }
    // 寵物永遠在普通家具之前。主角仍按腳底深度與家具排序。
    const front = layers.reduce(
      (y, l) =>
        l.el.classList.contains("furniture") &&
        !l.el.classList.contains("rug-furniture")
          ? Math.max(y, l.y)
          : y,
      0,
    );
    const depth = (l) =>
      l.el.classList.contains("room-pet") ? Math.max(front + 0.01, l.y) : l.y;
    layers.sort((a, b) => depth(a) - depth(b) || a.y - b.y);
    stablePetLayers(layers);
    layers.forEach(({ el }, index) => {
      const z = el.classList.contains("rug-furniture")
          ? "1"
          : String(101 + index);
      if (
        el.style.zIndex !== z ||
        el.style.getPropertyPriority("z-index") !== "important"
      )
        el.style.setProperty("z-index", z, "important");
    });
  }
  requestAnimationFrame(depthSort);
}
requestAnimationFrame(depthSort);
