const DiamondFieldArrows = (() => {
  const colors = { runner: '#ff6f70', hit: '#ca9269', throw: '#c5d8cf', defense: '#79d7ff' };
  const dashes = { runner: [9, 6], hit: [2, 5], throw: [], defense: [7, 4, 2, 4] };

  function draw(ctx, points, kind) {
    if (points.length < 2) return;
    const [start, end] = points.slice(-2);
    const distance = Math.hypot(end[0] - start[0], end[1] - start[1]);
    if (distance < 1) return;
    const dx = (end[0] - start[0]) / distance;
    const dy = (end[1] - start[1]) / distance;
    const useOffset = Math.min(12, distance / 3);
    const [x, y] = [end[0] - dx * useOffset, end[1] - dy * useOffset];
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1, -1)) ctx.lineTo(...point);
    ctx.lineTo(x, y);
    ctx.setLineDash(dashes[kind] ?? []);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#14251f';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = colors[kind];
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 13 * dx - 6 * dy, y - 13 * dy + 6 * dx);
    ctx.lineTo(x - 13 * dx + 6 * dy, y - 13 * dy - 6 * dx);
    ctx.closePath();
    ctx.fillStyle = colors[kind];
    ctx.fill();
    ctx.restore();
  }

  return { draw };
})();
