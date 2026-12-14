// 場景沿用同一份玩家狀態，切換時不重新登入或發送交易。
function switchScene(next) {
  if (!S || !["home", "world"].includes(next)) return;
  keys.clear();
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
