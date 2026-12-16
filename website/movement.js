let lastRouteSave = 0;
window.addEventListener("pagehide", () => {
  if (S && page === "world") saveRoute();
});
function rugPoint(x, y) {
  return rugAnchor(x, y, window.roomBounds("home:rug-bounds"));
}
function depthHeight(y) {
  return 43 + 82 * Math.pow(Math.max(0, Math.min(1, (y - 62) / 35)), 1.8);
}
function roomHeight() {
  return depthHeight(roomY);
}
function furnitureHeight(i) {
  let n = i[1],
    h = /地毯/.test(n)
      ? 0.85
      : /娃娃|玩偶|泰迪熊/.test(n)
        ? 0.35
        : /冰箱/.test(n)
          ? 1.65
          : /冷氣/.test(n)
            ? 0.65
            : /床/.test(n)
              ? 0.65
              : /沙發/.test(n)
                ? 0.95
                : /桌/.test(n)
                  ? 0.78
                  : /椅/.test(n)
                    ? 0.85
                    : 1;
  return ((depthHeight(82) * h) / 1.6) * 1.18;
}
// 以實際位移換算步態，抵達邊界時不原地踏步。
let walkPhase = 0,
  walkDirection = -1;
function advanceWalk(dx, dy, height, dt) {
  if (!dx && !dy) return;
  walkDirection = dx
    ? dy
      ? (dy > 0 ? 4 : 6) + Number(dx < 0)
      : dx > 0
        ? 1
        : 3
    : dy > 0
      ? 0
      : 2;
  // 一輪左右兩步。限制換腳速度，避免遠景、斜走或加速時快速閃動。
  const distance = Math.hypot(dx, dy) / Math.max(1, height * 0.65);
  const delta = Math.min(dt / 960, Math.max(dt / 1200, distance));
  walkPhase = (walkPhase + delta) % 1;
}
// 木牆踢腳板下沿約在 (0,73)、(53.5,62)、(85,68.6)。
// 多留鞋底透明邊和落腳空間，家具、地毯仍使用各自的擺放邊界。
function walkingPoint(x, y) {
  const point = floorPoint(x, y);
  const offset = point.x - 53.5;
  const floor = 62 + Math.abs(offset) * (offset < 0 ? 0.206 : 0.21);
  point.y = Math.max(point.y, floor + 1.8);
  return point;
}
// 碰撞使用腳底座標。只在小屋重繪、圖片載入或視窗改變後重算家具。
let collisionRoom = null, obstacles = [];
window.addEventListener("resize", () => { collisionRoom = null; });
document.addEventListener("load", (event) => {
  if (event.target.closest?.(".furniture")) collisionRoom = null;
}, true);

function furnitureBlocks(room) {
  const bounds = room.getBoundingClientRect();
  const blocks = [];
  for (const el of room.querySelectorAll(".furniture:not(.rug-furniture)")) {
    const img = el.querySelector("img");
    const entry = S.bag.find(x => x.uid === el.dataset.uid);
    const name = entry && item(entry.id)[1];
    if (!name || /冷氣/.test(name) || !img?.naturalWidth) continue;
    // 先扣掉 object-fit 留白，再把旋轉後的投影換成小屋百分比。
    const size = parseFloat(el.style.getPropertyValue("--size")) || 1;
    const angle = (parseFloat(el.style.getPropertyValue("--angle")) || 0) * Math.PI / 180;
    const scale = size * Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    const gap = (img.clientHeight * size - h) / 2;
    const rect = img.getBoundingClientRect();
    const x = ((rect.left + rect.width / 2 - gap * sin - bounds.left) / bounds.width) * 100;
    const half = ((w * Math.abs(cos) + h * Math.abs(sin)) / room.clientWidth) * 46 + 1.5;
    const height = ((h * Math.abs(cos) + w * Math.abs(sin)) / room.clientHeight) * 100;
    const bottom = ((rect.top + rect.height / 2 + gap * cos - bounds.top) / bounds.height) * 100 + height / 2;
    // 沙發後側不留可鑽入的窄縫，其他家具保留繞到後面的通道。
    blocks.push({
      left: x - half, right: x + half,
      back: /沙發/.test(name) ? 0 : bottom - Math.max(3, height * (/床|桌/.test(name) ? 0.35 : 0.22)),
      front: Math.max(bottom, parseFloat(el.style.top)) + 1,
    });
  }
  return blocks;
}

function blocked(x, y) {
  const feet = y + Math.max(0, y - 85) * 2.8;
  return obstacles.some(b => x > b.left && x < b.right && feet > b.back && feet < b.front);
}

function prepareRoom(room) {
  if (!room || !room.clientWidth || collisionRoom === room) return;
  collisionRoom = room;
  detour = null;
  obstacles = furnitureBlocks(room);
  if (!blocked(roomX, roomY)) return;
  // 回家或重新佈置時，從所有可走位置找最近的空位。
  const b = window.roomBounds();
  let best = Infinity, safe;
  for (let y = b.y; y <= b.y + b.sy; y += 0.5) {
    for (let x = b.x; x <= b.x + b.sx; x += 0.5) {
      const p = walkingPoint(x, y);
      const distance = Math.hypot((p.x - roomX) * room.clientWidth, (p.y - roomY) * room.clientHeight);
      if (distance < best && p.y <= b.y + b.sy && !blocked(p.x, p.y)) {
        best = distance;
        safe = p;
      }
    }
  }
  if (!safe) return;
  roomX = safe.x;
  roomY = safe.y;
  const el = room.querySelector(".room-person");
  el.style.left = roomX + "%";
  el.style.top = roomY + Math.max(0, roomY - 85) * 2.8 + "%";
  el.style.height = roomHeight() + "%";
}

// 直走被擋時，尋找同一水平線上能繞過障礙的最近側邊。
let detour = null;
function walkAround(goal, dir, dy, stride, bounds) {
  if (dir || !dy || detour?.dy !== dy) detour = null;
  if (!dir && dy && !detour && blocked(goal.x, goal.y)) {
    const edges = obstacles.flatMap(b => [b.left - 0.4, b.right + 0.4]);
    edges.sort((a, b) => Math.abs(a - roomX) - Math.abs(b - roomX));
    for (const x of edges) {
      if (x < bounds.x || x > bounds.x + bounds.sx || blocked(x, goal.y)) continue;
      const side = slideAroundFurniture({ x, y: roomY });
      if (Math.abs(side.x - x) > 0.01) continue;
      const next = walkingPoint(x, side.y + dy * 0.5);
      if (blocked(next.x, next.y) || (next.y - side.y) * dy <= 0) continue;
      detour = { x, dy };
      break;
    }
  }
  if (detour) {
    const delta = detour.x - roomX;
    const side = slideAroundFurniture({
      x: roomX + Math.sign(delta) * Math.min(stride, Math.abs(delta)),
      y: roomY,
    });
    if (Math.abs(side.x - detour.x) < 0.01 || side.x === roomX) detour = null;
    return side;
  }
  return slideAroundFurniture(goal);
}

function slideAroundFurniture(goal) {
  // 把大步切成短步，分軸檢查，斜走撞到一側仍能沿邊移動。
  const steps = Math.max(1, Math.ceil(Math.hypot(goal.x - roomX, goal.y - roomY) * 2));
  const dx = (goal.x - roomX) / steps, dy = (goal.y - roomY) / steps;
  let p = { x: roomX, y: roomY };
  for (let i = 0; i < steps; i++) {
    const side = walkingPoint(p.x + dx, p.y);
    if (!blocked(side.x, side.y)) p = side;
    const forward = walkingPoint(p.x, p.y + dy);
    if (!blocked(forward.x, forward.y)) p = forward;
  }
  return p;
}

function tick(t) {
  walkDirection = -1;
  // 先登記下一幀，走到門口提前返回也能繼續戶外移動。
  requestAnimationFrame(tick);
  let dt = Math.min(50, t - prev || 0);
  prev = t;
  if (!window.layoutEditing && S && window.gameVerified && !overlay && (!busy || savingLesson)) {
    let dir =
        Number(keys.has("ArrowRight") || keys.has("KeyD")) -
        Number(keys.has("ArrowLeft") || keys.has("KeyA")),
      dy =
        Number(keys.has("ArrowDown") || keys.has("KeyS")) -
        Number(keys.has("ArrowUp") || keys.has("KeyW"));
    if (!dy || dir) detour = null;
    if (page === "home" && !editing) prepareRoom($("#room"));
    else collisionRoom = null;
    if (page === "home" && !editing && (dir || dy)) {
      roomFacing = dir
        ? dir < 0
          ? "left"
          : "right"
        : dy < 0
          ? "back"
          : "front";
      let b = window.roomBounds?.() || { x: 3, y: 62, sx: 81, sy: 35 };
      let pt = walkingPoint(
        Math.max(
          b.x,
          Math.min(
            b.x + b.sx,
            roomX + ((dir * dt * S.rules.speed) / 100) * 0.025,
          ),
        ),
        Math.max(
          b.y,
          Math.min(
            b.y + b.sy,
            roomY + ((dy * dt * S.rules.speed) / 100) * 0.018,
          ),
        ),
      );
      const room = $("#room");
      if (obstacles.length)
        pt = walkAround(pt, dir, dy, (dt * S.rules.speed * 0.025) / 100, b);
      advanceWalk(
        ((pt.x - roomX) * room.clientWidth) / 100,
        ((pt.y - roomY) * room.clientHeight) / 100,
        $(".room-person").clientHeight,
        dt,
      );
      roomX = pt.x;
      roomY = pt.y;
      if (roomX >= 83 && roomY >= 84 && dir > 0) {
        switchScene("world");
        return;
      }
      let el = $(".room-person");
      if (el) {
        el.style.left = roomX + "%";
        el.style.top = roomY + Math.max(0, roomY - 85) * 2.8 + "%";
        el.style.height = roomHeight() + "%";
      }
    }
    if (
      page === "world" &&
      !S.battle &&
      ["walk", "victory"].includes(encounter) &&
      dir
    ) {
      facing = dir < 0 ? "left" : "right";
      let old = position;
      position = Math.max(
        0,
        position + ((dir * dt * S.rules.speed) / 100) * 0.23,
      );
      camera = position - (heroScreen * innerWidth) / 100;
      let land = $(".landscape"),
        road = $(".road"),
        walker = $(".walker");
      if (walker) advanceWalk(position - old, 0, walker.clientHeight, dt);
      if (land) land.style.backgroundPosition = `${-camera * 0.35}px bottom`;
      if (road) road.style.backgroundPosition = `${-camera}px 0`;
      if (walker) walker.style.left = heroScreen + "%";
      let hint = $(".travel-hint");
      route.farthest = Math.max(route.farthest || 0,position);
      if (hint && Math.floor(position / 10) !== Math.floor(old / 10)) hint.textContent = routeLabel();
      const reviewEnd = route.reviewStops?.at(-1)?.x ?? 0;
      const finished = !savingLesson && S.nextLesson == null;
      if (dir > 0 && position >= reviewEnd && route.next <= reviewEnd) route.next = reviewEnd + 160;
      if (dir > 0 && position >= route.next && position > reviewEnd) {
        let previous = travelEvents().at(-1);
        let type = finished ||
          (S.admin || S.learned >= 5 || savingLesson) && previous?.type === "npc" ? "monster" : "npc";
        if (type === "monster") route.reviewed = savingLesson ? S.learned + pendingLessons.length + 1 : S.learned;
        const expected = savingLesson ? S.lessonPlan?.at(-1) + 1 : S.nextLesson;
        route.events.push({
          id: route.next,
          story: 1,
          x: route.next,
          type,
          skin:
            type === "npc"
              ? S.lessons[expected]?.villager ?? 7 + Math.floor(Math.random() * 5)
              : 69 + Math.floor(Math.random() * 5),
          count: 0,
        });
        route.next += 140 + Math.floor(Math.random() * 70);
      }
      let hit = travelEvents().find(
        (e) =>
          !e.dead &&
          !e.fled &&
          (e.type === "monster" || e.type === "npc") &&
          ((old < e.x && position >= e.x) || (old > e.x && position <= e.x)) &&
          monsterReady(e, Date.now()),
      );
      if (hit && savingLesson && hit.type === "npc" && !hit.lessons?.length) {
          position = old;
        } else if (hit) {
        // 舊路線可能還留著沒有課程的催考村民。
        if (finished && hit.type === "npc" && !hit.lessons?.length) {
          hit.type = "monster";
          hit.skin = 69 + Math.floor(Math.random() * 5);
        }
        position = hit.x;
        refreshMonstersAt(hit.x);
        if (hit.type === "npc" && !hit.lessons?.length && S.lessons[S.nextLesson]?.villager && !savingLesson) {
          hit.skin = S.lessons[S.nextLesson].villager;
          hit.story = 1;
        }
        current = hit;
        // 折返同一位村民也要從第一句開始。
        if (hit.type === "npc") enterVillage(hit);
        if (hit.type === "npc" && !hit.lessons?.length && hit.count) {
          let start = Math.max(0, S.learned - hit.count);
          hit.lessons = Array.from({ length: hit.count }, (_, i) => start + i);
        }
        replay = hit.type === "npc" && hit.lessons?.length ? 0 : -1;
        encounter = hit.type;
        monster = "小怪";
        keys.clear();
        feedback = "";
        render();
      }
      if (hit || t - lastRouteSave > 500) {
        saveRoute();
        lastRouteSave = t;
      }
    }
    if (
      page === "world" &&
      !S.battle &&
      ["walk", "victory"].includes(encounter)
    ) {
      heroScreen +=
        ((facing === "left" ? 62 : 25) - heroScreen) *
        (1 - Math.exp(-dt / 1450));
      camera = position - (heroScreen * innerWidth) / 100;
      let w = $(".walker"),
        l = $(".landscape"),
        r = $(".road");
      if (w) w.style.left = heroScreen + "%";
      let tp = $(".travel-pets");
      if (tp) tp.style.left = heroScreen + "%";
      if (l) l.style.backgroundPosition = `${-camera * 0.35}px bottom`;
      if (r) r.style.backgroundPosition = `${-camera}px 0`;
    }
  }
}
requestAnimationFrame(tick);
