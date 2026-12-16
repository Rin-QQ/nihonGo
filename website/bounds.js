// 共用百分比座標。sx、sy 沿用 V33 編輯器的十分之一單位。
const zoneDefaults = {
  "home:movement-bounds": { x: 3, y: 60, sx: 8.1, sy: 3.7 },
  "home:rug-bounds": { x: 3, y: 60, sx: 8.1, sy: 3.7 },
  "home:pet-bounds": { x: 7, y: 64, sx: 7.6, sy: 3.2 },
};
function zone(config, key) {
  const o = { ...zoneDefaults[key], ...config?.[key] };
  return { x: o.x, y: o.y, sx: o.sx * 10, sy: o.sy * 10 };
}
function floorPoint(x, y) {
  x = Math.max(3, Math.min(84, x));
  const top = x < 54 ? 60 + (54 - x) * 0.25 : 60 + (x - 54) * 0.24;
  return { x, y: Math.max(top, Math.min(97, y)) };
}
function clampZone(x, y, b) {
  return floorPoint(
    Math.max(b.x, Math.min(b.x + b.sx, x)),
    Math.max(b.y, Math.min(b.y + b.sy, y)),
  );
}

// 紅線牆腳以場景百分比折線近似，地毯以後緣貼牆、底端存檔。
function rugAnchor(x, y, b) {
  const point = clampZone(x, y, b);
  // 原圖上緣尖角在中心右方約 5%，底端定點上方約 15%。
  const wall = floorPoint(point.x + 5, 0).y;
  point.y = Math.min(b.y + b.sy, Math.max(point.y, wall + 15));
  return point;
}

// 同一套限制用於拖曳、預覽與伺服器驗證。玩偶可向上放到桌面。
function isPlush(name) { return /娃娃|玩偶|泰迪熊|蝴蝶結貓/.test(name); }
function furniturePoint(name, x, y, rugZone) {
  if (/地毯/.test(name)) return rugAnchor(x,y,rugZone);
  if (isPlush(name)) return {x:Math.max(3,Math.min(84,x)),y:Math.max(15,Math.min(97,y))};
  return floorPoint(x,y);
}
