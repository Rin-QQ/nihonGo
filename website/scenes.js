// 場景沿用同一份玩家狀態，切換時不重新登入或發送交易。
function switchScene(next) {
  if (!S || !["home", "world"].includes(next)) return;
  // 踏出門時保留仍按著的水平鍵，避免等到作業系統下一次按鍵重複。
  if (next === "world" && page === "home" && !overlay && !S.battle && ["walk","victory"].includes(encounter)) {
    for (const key of keys) if (!["ArrowRight","ArrowLeft","KeyD","KeyA"].includes(key)) keys.delete(key);
    if (keys.has("ArrowRight") || keys.has("KeyD")) facing = "right";
    if (keys.has("ArrowLeft") || keys.has("KeyA")) facing = "left";
    lastRouteSave = performance.now();
    window.warmTravel?.(Number(S.look.hero));
  } else keys.clear();
  overlay = "";
  editing = false;
  if (page === "world") saveRoute();
  page = next;
  document.body.dataset.page = page;
  document.title = (page === "world" ? "冒險" : "小屋") + "｜霓虹狗";
  if (page === "home") {
    roomX = 35;
    roomY = 81;
  }
  render();
}
document.addEventListener("click", (event) => {
  const link = event.target.closest("[data-scene]");
  if (link) {
    event.preventDefault();
    switchScene(link.dataset.scene);
  }
});
