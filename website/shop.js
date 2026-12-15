function shopView() {
  let h = "";
  if (page === "shop")
    h = `<h1>小閃商店</h1>${shopGroups(S.items.filter((i) => !i[7]).sort((a,b) => Number(b[0] === "food") - Number(a[0] === "food")))
      .map(
        ([name, items]) =>
          `<h2 class="shelf-heading">${E(name)}</h2><div class="grid">${items.map((i) => `<section><div class="big">${i[3] === "家具" && !/娃娃|玩偶|泰迪熊|蝴蝶結貓/.test(i[1]) ? `<span class="voucher">${product(i)}</span>` : product(i)}</div><h2>${E(i[1])}</h2><p>${E(i[3])} ${isConsumable(i) ? "· 消耗品" : ""} · ${i[2]} SSB</p><p class="product-description">${E(i[5] || "")}</p>${btn("購買", "buy", { id: i[0] }, S.coins < i[2])}</section>`).join("")}</div>`,
      )
      .join("")}`;

  return h;
}
