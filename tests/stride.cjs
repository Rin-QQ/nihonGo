// 逐格檢查四方向全身原畫，輸出透明圖集供目視比對。
module.exports = async function (page) {
  for (const hero of [0, 1]) {
    const data = await page.evaluate(async (hero) => {
      const im = new Image();
      im.src = "assets/hero-hd-" + hero + ".png";
      await im.decode();
      const atlas = document.createElement("canvas");
      atlas.width = 280 * 12;
      atlas.height = 384 * 4;
      const ctx = atlas.getContext("2d");
      ctx.scale(0.5, 0.5);
      for (let d = 0; d < 4; d++) {
        for (let step = 0; step < 12; step++) {
          ctx.save();
          ctx.translate(step * 560, d * 768);
          ctx.beginPath();
          ctx.rect(0, 0, 560, 768);
          ctx.clip();
          drawStride(ctx, im, hero, d, step, true);
          ctx.restore();
        }
      }
      for (const d of [1, 3]) {
        const a = stridePose(hero, d, 2),
          b = stridePose(hero, d, 8);
        if (a.row === b.row || a.flip === b.flip)
          throw Error("兩個半步使用相同側面");
      }
      return atlas.toDataURL().split(",")[1];
    }, hero);
    require("node:fs").writeFileSync(
      "walk-" + hero + ".png",
      Buffer.from(data, "base64"),
    );
  }
};
