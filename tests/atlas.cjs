// 以本機遊戲原圖建立四方向透明圖集，列順序為正面、右、背面、左。
module.exports = async function exportSheets(page) {
  const fs = require("node:fs");
  for (const hero of [0, 1]) {
    const data = await page.evaluate(async (hero) => {
      // 以原始透明影格建立兩倍解析度的顯示快取。僅在不透明區域強化線條，避免白邊。
      const detailFrames = new Map();
      function detailFrame(key, im) {
        if (detailFrames.has(key)) return detailFrames.get(key);
        const canvas = document.createElement("canvas");
        canvas.width = im.naturalWidth * 2;
        canvas.height = im.naturalHeight * 2;
        const ctx = canvas.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height);
        const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const src = pixels.data.slice();
        const stride = canvas.width * 4;
        for (let p = stride + 4; p < src.length - stride - 4; p += 4) {
          if (
            src[p + 3] < 245 ||
            src[p - 1] < 245 ||
            src[p + 7] < 245 ||
            src[p - stride + 3] < 245 ||
            src[p + stride + 3] < 245
          )
            continue;
          for (let c = p; c < p + 3; c++) {
            const mean =
              (src[c - 4] + src[c + 4] + src[c - stride] + src[c + stride]) / 4;
            pixels.data[c] += Math.max(
              -14,
              Math.min(14, (src[c] - mean) * 1.6),
            );
          }
        }
        ctx.putImageData(pixels, 0, 0);
        detailFrames.set(key, canvas);
        return canvas;
      }

      const cols = hero ? 6 : 4;
      const sheet = document.createElement("canvas");
      sheet.width = cols * 560;
      sheet.height = 4 * 768;
      const ctx = sheet.getContext("2d");
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < cols; col++) {
          const im = new Image();
          im.src = "assets/frame-" + [hero, row, col].join("-");
          await im.decode();
          if (im.width !== 280 || im.height !== 384) throw Error(im.src);
          ctx.drawImage(detailFrame(im.src, im), col * 560, row * 768);
        }
      }
      return sheet.toDataURL().split(",")[1];
    }, hero);
    fs.writeFileSync(
      "website/assets/hero-hd-" + hero + ".png",
      Buffer.from(data, "base64"),
    );
  }
};
