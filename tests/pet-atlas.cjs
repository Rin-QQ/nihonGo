// 離線素材匯出。按透明邊界找出獨立角色，避免固定格切到旁邊的耳朵或腳。
const fs = require("node:fs");
const { chromium } = require("playwright-core");
const assets = "website/assets/";
async function pack() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    const page = await browser.newPage();
    async function sprites(file, count, rows = 1) {
      const src =
        "data:image/png;base64," + fs.readFileSync(file).toString("base64");
      const result = await page.evaluate(
        async ({ src, count, rows }) => {
          const im = new Image();
          im.src = src;
          await im.decode();
          const canvas = document.createElement("canvas");
          const w = (canvas.width = im.width),
            h = (canvas.height = im.height);
          const ctx = canvas.getContext("2d");
          ctx.drawImage(im, 0, 0);
          const rgba = ctx.getImageData(0, 0, w, h).data;
          const ids = new Int32Array(w * h),
            queue = new Int32Array(w * h);
          const threshold = count === 2 ? 115 : 14;
          let id = 0;
          const boxes = [];
          for (let i = 0; i < w * h; i++) {
            if (ids[i] || rgba[i * 4 + 3] < threshold) continue;
            let l = w,
              r = 0,
              t = h,
              b = 0,
              n = 1;
            queue[0] = i;
            ids[i] = ++id;
            for (let j = 0; j < n; j++) {
              const p = queue[j],
                x = p % w,
                y = Math.floor(p / w);
              l = Math.min(l, x);
              r = Math.max(r, x);
              t = Math.min(t, y);
              b = Math.max(b, y);
              for (const q of [p - 1, p + 1, p - w, p + w]) {
                if (!ids[q] && rgba[q * 4 + 3] >= threshold) {
                  ids[q] = id;
                  queue[n++] = q;
                }
              }
            }
            if (n > 600) boxes.push({ l, r, t, b, n, id });
          }
          if (boxes.length < count)
            throw Error("找到 " + boxes.length + " 個區塊，預期 " + count);
          return boxes
            .sort((a, b) => b.n - a.n)
            .slice(0, count)
            .sort(
              (a, b) =>
                Math.floor(((a.t + a.b) * rows) / (2 * h)) -
                  Math.floor(((b.t + b.b) * rows) / (2 * h)) || a.l - b.l,
            )
            .map(({ l, r, t, b, id }) => {
              const out = document.createElement("canvas");
              out.width = r - l + 1;
              out.height = b - t + 1;
              const c = out.getContext("2d"),
                pixels = ctx.getImageData(l, t, out.width, out.height);
              for (let y = t; y <= b; y++)
                for (let x = l; x <= r; x++) {
                  if (ids[y * w + x] !== id)
                    pixels.data[4 * ((y - t) * out.width + x - l) + 3] = 0;
                }
              c.putImageData(pixels, 0, 0);
              return out.toDataURL().split(",")[1];
            });
        },
        { src, count, rows },
      );
      return result.map((x) => Buffer.from(x, "base64"));
    }
    const write = (key, bytes) => fs.writeFileSync(assets + key, bytes);
    const bear = await sprites(assets + "petsheet-bear.png", 12, 3);
    for (const [row, prefix] of [
      "petwalk-bear-young",
      "petwalk-bear",
      "wearwalk-14",
    ].entries()) {
      for (let f = 0; f < 4; f++) write(prefix + "-" + f, bear[row * 4 + f]);
    }
    write("pet-bear-young", bear[0]);
    write("pet-bear-adult", bear[4]);
    write("item-petwear-14", bear[8]);
    const dir = "../圖片參考/寵物/";
    for (const [idx, key] of [
      "cat",
      "dog",
      "pig",
      "duck",
      "chicken",
      "rabbit",
    ].entries()) {
      const file = fs
        .readdirSync(dir)
        .find(
          (n) =>
            !n.startsWith("ChatGPT") && n.endsWith("-" + (idx + 1) + ".png"),
        );
      if (!file || key === "pig") continue; // 原畫中母豬與幼豬重疊，沿用原有獨立圖。
      console.log(key, file);
      const pair = await sprites(dir + file, 2);
      write("portrait-" + key + "-young", pair[0]);
      write("portrait-" + key + "-adult", pair[1]);
      if (["duck", "chicken", "rabbit"].includes(key)) {
        const poses = await sprites(assets + "petsheet-" + key + ".png", 4);
        poses.forEach((pose, f) => write("clean-" + key + "-" + f, pose));
      }
    }
  } finally {
    await browser.close();
  }
}
pack().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
