const DiamondMatchField = (() => {
  function project([x, y]) {
    return [360 + (x - 360) * (.83 + y / 1150), 22 + y * .88];
  }

  function polygon(ctx, points, color) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function ellipse(ctx, x, y, width, height, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, width, height, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function line(ctx, points, color, width) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (const point of points.slice(1)) ctx.lineTo(...point);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function field(ctx, bases, occupied, mound) {
    const [home, first, second, third] = bases.map(project);
    const grass = ctx.createLinearGradient(0, 0, 0, 500);
    grass.addColorStop(0, '#355f34');
    grass.addColorStop(1, '#244d32');
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, 720, 500);
    for (let lane = -5; lane < 6; lane++) {
      polygon(ctx, [[360 + lane * 71, 0], [393 + lane * 71, 0],
        [410 + lane * 111, 500], [360 + lane * 111, 500]], '#c2cd771c');
    }
    ctx.beginPath();
    ctx.moveTo(...third);
    ctx.quadraticCurveTo(360, 54, ...first);
    ctx.lineTo(...home);
    ctx.closePath();
    ctx.fillStyle = '#b77b55';
    ctx.fill();
    polygon(ctx, [[home[0], home[1] - 22], [first[0] - 26, first[1] + 3],
      [second[0], second[1] + 24], [third[0] + 26, third[1] + 3]], '#42794d');
    ellipse(ctx, ...project(mound), 44, 21, '#aa714c');
    const [mx, my] = project(mound);
    line(ctx, [[mx - 9, my], [mx + 9, my]], '#f0e4ca', 3);
    ellipse(ctx, ...home, 60, 28, '#a76e4c');
    for (const direction of [-1, 1]) {
      const x = home[0] + direction * 33;
      ctx.strokeStyle = '#f0e4cad9';
      ctx.lineWidth = 2;
      ctx.strokeRect(x - 12, home[1] - 11, 24, 24);
    }
    line(ctx, [home, first, [720, first[1] - 158]], '#f6edd7', 2);
    line(ctx, [home, third, [0, third[1] - 158]], '#f6edd7', 2);
    [home, first, second, third].forEach(([x, y], i) => {
      const color = i > 0 && occupied & (1 << (i - 1)) ? '#ffd168' : '#fff7e8';
      polygon(ctx, [[x, y - 7], [x + 12, y], [x, y + 7], [x - 12, y]], color);
    });
  }

  function stance({ point, pose, phase = 0, direction, toward, bend, plant, front, slide, gloveTarget, projected }) {
    const ground = projected ? point : project(point);
    const [x, y] = ground;
    const scale = .68 + y / 690;
    const [tx, ty] = toward ? (projected ? toward : project(toward)) : [x + (direction || 1), y];
    const distance = Math.hypot(tx - x, ty - y) || 1;
    const dx = (tx - x) / distance;
    const dy = (ty - y) / distance;
    const lead = Math.sign(dx) || 1;
    const running = pose === 'run';
    const sliding = slide ?? Number(pose === 'slide');
    const cycle = phase * Math.PI * 7;
    const stride = running ? Math.sin(cycle) : 0;
    const lift = running ? Math.cos(cycle) : 0;
    const low = bend ?? ({ field: .85, catch: .8, stretch: .26 * phase, pivot: .25 }[pose] ?? 0);
    const hip = -22 + low * 9 + sliding * 16 - Math.abs(stride) * 2;
    const shoulder = hip - 15 + sliding * 7 + low * 5;
    const lean = dx * (low * 12 + (running ? 6 : 0) + (pose === 'follow' ? 8 : 0) - sliding * 12);
    const step = 13 * stride + sliding * 18;
    const footOnGround = base => {
      const [bx, by] = projected ? base : project(base);
      return [(bx - x) / scale, (by - y) / scale];
    };
    const feet = [
      plant ? footOnGround(plant) : [dx * step - 4, dy * step - Math.max(0, lift) * 7],
      front ? footOnGround(front) : [dx * (sliding * 12 - step) + 4, dy * (sliding * 12 - step) - Math.max(0, -lift) * 7]
    ];
    if (plant && !front) {
      const reach = pose === 'stretch' ? 10 + 13 * phase : 9;
      feet[1] = [dx * reach, dy * reach];
    }
    let glove = [lean - lead * 7 - dx * stride * 10, hip - 5 + stride * 7];
    let hand = [lean + lead * 7 + dx * stride * 10, hip - 5 - stride * 7];
    if (pose === 'field') glove = [dx * 14, -16 + low * 14];
    if (pose === 'catch') glove = [lead * 10, shoulder + 7];
    if (pose === 'receive') glove = [lean + dx * 18, shoulder + 4 + dy * 11];
    if (pose === 'pivot') glove = [lean + dx * 6, shoulder + 7];
    if (pose === 'stretch') glove = [dx * (17 + phase * 12), shoulder + dy * 13];
    if (pose === 'tag') glove = [dx * (12 + phase * 11), -11 + dy * 7];
    if (pose === 'throw' || pose === 'follow') {
      const release = pose === 'follow' ? 1 : phase;
      const reach = -13 + release * 36;
      hand = [lean + dx * reach, shoulder - Math.sin(release * Math.PI * .68) * 16 + dy * reach * .35];
      glove = [lean + dx * (9 - release * 12), shoulder + 5];
    }
    if (gloveTarget && low > 0) {
      const [gx, gy] = footOnGround(gloveTarget);
      glove = [glove[0] + (gx - glove[0]) * low, glove[1] + (gy - 2 - glove[1]) * low];
    }
    if (pose === 'swing') {
      hand = [lean + dx * (6 + phase * 26), shoulder + 5];
      glove = [hand[0] - 3, hand[1] + 2];
    }
    return { x, y, scale, dx, lead, hip, shoulder, lean, feet, glove, hand, sliding };
  }

  function player(ctx, point, actor) {
    const { runner, selected, pose } = actor;
    const { x, y, scale, dx, lead, hip, shoulder, lean, feet, glove, hand, sliding } = stance({ ...actor, point });
    const jersey = runner ? '#e8dbc5' : '#234b67';
    const pants = runner ? '#f4ede1' : '#c5d3d5';
    const cap = runner ? '#7f342d' : '#122c41';
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ellipse(ctx, 3, 2, 14 + 7 * sliding, 4, '#10261fb0');
    if (selected) {
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#9ceafe';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    for (const [i, [footX, footY]] of feet.entries()) {
      const knee = [footX * .53 + dx * (i ? 5 : -3), (hip + footY) * .5 - 2 * sliding];
      line(ctx, [[0, hip], knee, [footX, footY]], '#233637', 8);
      line(ctx, [[0, hip], knee, [footX, footY]], i ? pants : '#9eaeb5', 5);
      line(ctx, [[footX - 2, footY], [footX + lead * 4, footY]], '#253737', 4);
    }
    const arm = (from, to, side) => {
      const elbow = [(from[0] + to[0]) / 2 + lead * side * 3, (from[1] + to[1]) / 2 + 5];
      line(ctx, [from, elbow], jersey, 5);
      line(ctx, [elbow, to], '#bd8a68', 3.4);
    };
    arm([lean - 3 * lead, shoulder], hand, -1);
    line(ctx, [[0, hip], [lean, shoulder]], '#142530', 13);
    line(ctx, [[0, hip], [lean, shoulder]], jersey, 10.5);
    line(ctx, [[-3, hip], [4, hip]], cap, 2);
    line(ctx, [[lean - 2, shoulder + 3], [-1, hip - 3]], runner ? '#a75341' : '#95bbc8', 1.25);
    arm([lean + 4 * lead, shoulder + 1], glove, 1);
    if (pose === 'swing') line(ctx, [hand, [hand[0] + dx * 19, hand[1] - 10]], '#e3b986', 3);
    ellipse(ctx, ...glove, runner ? 2.5 : 5, runner ? 2.5 : 3.9, runner ? '#bd8a68' : '#33261c');
    if (!runner) ellipse(ctx, glove[0] + 1, glove[1] - 1, 3.4, 2.7, '#ad7150');
    ellipse(ctx, ...hand, 2.6, 2.6, '#bd8a68');
    ellipse(ctx, lean, shoulder - 8, 5.3, 6, '#bd8a68');
    ellipse(ctx, lean - lead, shoulder - 11, 5.9, 4, cap);
    line(ctx, [[lean + lead, shoulder - 9], [lean + lead * 7, shoulder - 9]], cap, 2);
    ctx.restore();
  }

  function playerMarker(ctx, actor) {
    const { x, y, scale, shoulder } = stance(actor);
    const labelY = Math.max(19, y + shoulder * scale - 29);
    ctx.save();
    ctx.fillStyle = '#9ceafe';
    ctx.strokeStyle = '#102b25';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 36, labelY - 14, 72, 28, 6);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 6, labelY + 13);
    ctx.lineTo(x, labelY + 21);
    ctx.lineTo(x + 6, labelY + 13);
    ctx.fill();
    ctx.fillStyle = '#102b25';
    ctx.font = 'bold 19px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('你 ' + actor.id, x, labelY);
    ctx.restore();
  }

  function bodyPoint(actor, name) {
    const layout = stance(actor);
    const [x, y] = layout[name];
    return [layout.x + x * layout.scale, layout.y + y * layout.scale];
  }

  function ballAt(ctx, [x, y], height = 0) {
    ellipse(ctx, x + 2, y + height + 2, 6, 3, '#132923a8');
    ellipse(ctx, x, y, 4.5, 4.5, '#fff9e8');
  }

  return { field, player, playerMarker, ball: (ctx, point, height = 0) => {
    const [x, y] = project(point);
    ballAt(ctx, [x, y - height], height);
  }, ballAt, bodyPoint, project };
})();
