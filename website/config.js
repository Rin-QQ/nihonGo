// Test、Production 分別填入獨立部署網址。雲端錯誤不會切至本機。
window.MODE = ["http://127.0.0.1:3434", "http://127.0.0.1:3435"].includes(
  location.origin,
)
  ? "Local"
  : "Test";
if (window.MODE === "Local" && location.pathname.endsWith("index.html"))
  document.title = "本機測試｜霓虹狗";
window.GAME_API = {
  Local: "/api",
  Test: "https://script.google.com/macros/s/AKfycbxdHbqnToXWMm7gMA64C27TC49FuCe5R_pqO1-NsidilMETbXTks0_Kl5Dt7rEwV-Lc/exec",
  Production: ""
}[window.MODE];if (window.MODE === "Local") {
  let version;
  setInterval(async () => {
    try {
      const response = await fetch("/version");
      const current = await response.text();
      if (version && version !== current) location.reload();
      version = current;
    } catch {}
  }, 1500);
}
