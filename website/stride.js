// 全身原畫逐格播放。兩側原畫的前景腳不同，將反向的一組整張翻面作為另半步。
function stridePose(hero, direction, step) {
  const side = direction !== 0 && direction !== 2;
  const left = [3, 5, 7].includes(direction);
  const other = step >= 6;
  const row = side ? (left !== other ? 3 : 1) : direction;
  const order = hero
    ? side
      ? [5, 4, 3, 2, 1, 0]
      : [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5]
    : side
      ? [1, 1, 2, 2, 2, 2]
      : [0, 2, 1, 1, 2, 0, 0, 2, 3, 3, 2, 0];
  const col = !hero && row === 2 && other ? order[step-6] : order[side ? step % 6 : step];
  // 以肩膀中心對齊左右側視圖，減少換腳時左右晃動。
  const dx = side ? (hero ? (row === 1 ? -12 : 9) : row === 1 ? -5 : 8) : 0;
  return { row, col, flip: side && other, dx };
}
function drawStride(ctx, source, hero, direction, step, hd) {
  const { row, col, flip, dx } = stridePose(hero, direction, step);
  ctx.save();
  if (flip) {
    ctx.translate(560, 0);
    ctx.scale(-1, 1);
  }
  const paint = () => {
    if (hd)
      ctx.drawImage(source, col * 560, row * 768, 560, 768, dx * 2, 0, 560, 768);
    else ctx.drawImage(source, dx * 2, 0, 560, 768);
  };
  // 女角正背面、男角背面用同一抬腳幅度。另一半步只翻轉褲腳以下，保留腰包和披風。
  if ((direction === 2 || (hero && direction === 0)) && step >= 6) {
    const hem = hero ? 516 : 522;
    const legs = () => {
      ctx.moveTo(211, hem);
      ctx.lineTo(349, hem);
      ctx.lineTo(349, 562);
      ctx.lineTo(400, 768);
      ctx.lineTo(160, 768);
      ctx.lineTo(211, 562);
      ctx.closePath();
    };
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 560, 768);
    legs();
    ctx.clip("evenodd");
    paint();
    ctx.restore();
    ctx.beginPath();
    legs();
    ctx.clip();
    ctx.translate(560, 0);
    ctx.scale(-1, 1);
  }
  paint();
  ctx.restore();
}
