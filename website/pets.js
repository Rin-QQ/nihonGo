function petsView() {
  let h = "";
  if (page === "pets" || page === "character")
    h = `<h1>寵物之家</h1><p>${S.pets.length}/3 · 出戰伙伴每隻增加 ${S.rules.bonus}% 戰鬥金幣</p><div class="grid">${S.pets
      .map(
        (p, i) =>
          `<section class="pet-house"><div class="pet-roof"></div><div class="big">${p.wear ? asset("item-" + p.wear, p.name) : petIcon(p.name, p.feeds < S.rules.growth ? "young" : "adult", p.hat)}</div><div class="pet-bowl" aria-label="食碗"></div>${E(p.nickname || p.name)} <button data-name-pet="${i}">命名</button> · ${p.feeds < S.rules.growth ? "幼體 · 成長 " + p.feeds + "/" + S.rules.growth : "成年"}<p>${btn("餵食", "feed", { index: i })} ${btn("裝扮", "dress", { index: i })} ${btn(p.active ? "取消出戰" : "帶去戰鬥", "petActive", { index: i })} ${p.wear ? btn("脫下服裝", "petWear", { index: i, id: "" }) : ""} ${S.items
            .filter((x) => x[6] === p.name && S.bag.some((b) => b.id === x[0]))
            .map((x) => btn(x[1], "petWear", { index: i, id: x[0] }))
            .join("")}</p></section>`,
      )
      .join("")}</div>${
      (S.admin || S.kanaPassed) && S.pets.length < 3
        ? `<form id="adopt"><h2>領養挑戰</h2><select name="pet">${Object.keys(petWords).map((n) => `<option>${n}</option>`).join("")}</select><label><span id="adopt-question">貓的日文平假名？</span><select name="answer" required><option value="">請選擇</option>${Object.values(
            petWords,
          )
            .map((w) => `<option>${w}</option>`)
            .join("")}</select></label><button>領養</button></form>`
        : "<p>通過五十音畢業挑戰後可領養，最多三隻。</p>"
    }`;

  return h;
}
