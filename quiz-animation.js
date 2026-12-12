const DiamondQuizAnimation = (() => {
  const points = {
    home: [360, 443], first: [501, 308], second: [360, 173], third: [219, 308],
    P: [360, 331], C: [360, 465], '1B': [530, 291], '2B': [424, 219],
    '3B': [186, 285], SS: [293, 217], LF: [139, 115], CF: [360, 80], RF: [573, 117],
    R1: [486, 292], R2: [378, 186], R3: [236, 322], B: [382, 435],
    relay: [259, 291], backupSecond: [360, 122], backupFirst: [564, 273],
    thirdLead: [308, 397], firstLead: [444, 369], towardSecond: [418, 227], foul: [548, 422], loose: [388, 478], flight: [344, 122], gap: [373, 231], outside: [397, 450]
  };
  const roles = [null, 'P', 'C', '1B', '2B', '3B', 'SS', 'LF', 'CF', 'RF', 'B', 'runner'];
  const defenders = roles.slice(1, 10);
  const bags = ['home', 'first', 'second', 'third'];
  // Each beat lasts the same time. Actors without another destination stay at their last position.
  const plans = {
    '双杀机会': [
      { ball: 'second', SS: 'SS', '2B': 'second', R1: 'second', B: 'firstLead', out: ['second', '封杀'] },
      { ball: 'first', '1B': 'first', B: 'first', out: ['first', '打者出局'] }
    ],
    '最近的封杀': [
      { ball: 'third', '3B': 'third', R2: 'third', out: ['third', '封杀'] }
    ],
    '投手补位': [
      { ball: '1B', P: 'first', B: 'first' },
      { ball: 'first', P: 'first', out: ['first', '打者出局'] }
    ],
    '不死三振': [
      { ball: 'loose', C: 'loose', R3: 'thirdLead', B: 'first' },
      { ball: 'home', C: 'home', R3: 'home', out: ['home', '封杀'] }
    ],
    '牵制': [
      { ball: 'first', '1B': 'first', R1: 'first', out: ['first', '触杀'] }
    ],
    '盗垒协同': [
      { ball: 'C', R1: 'second', SS: 'second' }
    ],
    '满垒地滚球': [
      { ball: 'third', '3B': 'third', R2: 'third', R3: 'home', out: ['third', '封杀'] }
    ],
    '外野中继': [
      { ball: 'relay', SS: 'relay', R2: 'third' },
      { ball: 'home', R2: 'home', C: 'home' }
    ],
    '盗垒补防': [
      { ball: 'second', SS: 'second', CF: 'backupSecond', R1: 'second' }
    ],
    '一垒漏传补防': [
      { ball: 'first', RF: 'backupFirst', '1B': 'first', B: 'first' }
    ],
    '两好球界外': [
      { ball: 'foul', height: 17, note: ['foul', '界外 · 两好球'] }
    ],
    '高飞牺牲打': [
      { ball: 'RF', height: 52, R3: 'third', out: ['RF', '接杀'] },
      { ball: 'relay', R3: 'home', SS: 'relay' }
    ],
    '两出局高飞球': [
      { ball: 'flight', height: 50, R2: 'third', note: ['flight', '球仍在空中'] }
    ],
    '双盗垒': [
      { ball: 'C', R1: 'second', R3: 'third', note: ['home', '捕手留球'] }
    ],
    '盗垒启动': [
      { ball: 'C', SS: 'second', R1: 'second' }
    ],
    '夹杀': [
      { ball: 'third', C: 'relay', '3B': 'third', R3: 'third', out: ['third', '触杀'] }
    ],
    '夹杀协同': [
      { ball: 'relay', P: 'home', '3B': 'relay', R3: 'home', R2: 'third' },
      { ball: 'home', P: 'home', note: ['home', '投手接应'] }
    ],
    '盗垒规则': [
      { ball: 'second', SS: 'second', R1: 'second', note: ['second', '安全上垒'] }
    ],
    '坏球挥空': [
      { ball: 'outside', swing: true, note: ['home', '挥空 · 好球'] }
    ],
    '暴投补位': [
      { ball: 'loose', C: 'loose', P: 'home', R3: 'home' },
      { ball: 'home', R3: 'home', note: ['home', '投手接应'] }
    ],
    '内野高飞规则': [
      { ball: 'gap', height: 49, note: ['gap', '界内落地'], out: ['home', '内野高飞出局'] }
    ],
    '封杀关系解除': [
      { ball: 'first', '1B': 'first', R1: 'towardSecond', out: ['first', '打者出局'] },
      { ball: 'second', SS: 'second', R1: 'second', note: ['second', '须触杀跑者'] }
    ],
    '第三出局与得分': [
      { ball: '2B', R3: 'home', R1: 'towardSecond', note: ['home', '先触本垒'] },
      { ball: 'second', '2B': 'second', R1: 'second', out: ['second', '触杀'], note: ['home', '得分有效'] }
    ],
    '接杀后回垒': [
      { ball: 'CF', height: 50, out: ['CF', '接杀'] },
      { R2: 'second', note: ['second', '返回原垒'] }
    ]
  };

  const mix = (a, b, amount) => a.map((value, i) => value + (b[i] - value) * amount);
  const offset = ([x, y], dx, dy) => [x + dx, y + dy];

  function setup(question) {
    const [role, outs, bases, title, , , , , oldBall] = question;
    const actors = Object.fromEntries([...defenders, 'B', ...bags.slice(1)
      .flatMap((_, i) => bases & (1 << i) ? ['R' + (i + 1)] : [])].map(id => [id, points[id]]));
    // Original question illustrations used a smaller diamond. Keep their initial ball location.
    const pitched = ['坏球挥空', '盗垒启动', '盗垒协同'].includes(title);
    const initial = pitched ? points.P : [360 + (oldBall[0] - 170) * 1.36, 443 + (oldBall[1] - 275) * 1.29];
    return { role: roles[role], outs, bases, actors, ball: initial, beats: plans[title] };
  }

  function draw(ctx, scene, progress) {
    const field = DiamondMatchField;
    field.field(ctx, bags.map(id => points[id]), scene.bases, points.P);
    const steps = scene.beats;
    const timeline = progress * steps.length;
    const completed = steps.slice(0, Math.floor(timeline));
    const beat = steps[completed.length];
    const fraction = timeline - completed.length;
    const runnerRole = scene.role === 'runner';
    const destination = (step, id, origin) => {
      const target = points[step?.[id]];
      if (!target || !step?.out || step[id] !== step.out[0]) return target;
      const [place, kind] = step.out;
      const forced = { home: 'R3', second: 'R1', third: 'R2' }[place];
      const retired = kind === '封杀' ? id === forced : kind === '打者出局' ? id === 'B'
        : kind === '触杀' && id.startsWith('R') && id !== 'RF';
      if (!retired) return target;
      const length = Math.hypot(target[0] - origin[0], target[1] - origin[1]);
      return mix(origin, target, Math.max(0, 1 - 23 / length));
    };
    const actors = Object.entries(scene.actors).map(([id, start]) => {
      const origin = completed.reduce((point, step) => destination(step, id, point) ?? point, start);
      const target = destination(beat, id, origin);
      const onBase = /^R[123]$/.test(id);
      const runner = onBase || id === 'B';
      return {
        id, runner, point: target ? mix(origin, target, fraction) : origin, toward: target ?? points.home,
        pose: beat?.swing && id === 'B' ? 'swing' : target && origin !== target ? 'run' : id === 'C' ? 'catch' : 'ready',
        phase: timeline * .72, selected: id === scene.role || (runnerRole && onBase)
      };
    });
    actors.sort((a, b) => a.point[1] - b.point[1]);
    for (const actor of actors) field.player(ctx, actor.point, actor);
    const ball = completed.reduce((position, step) => points[step.ball] ?? position, scene.ball);
    field.ball(ctx, beat?.ball ? mix(ball, points[beat.ball], fraction) : ball,
      Math.sin(Math.PI * fraction) * (beat?.height ?? (beat?.ball ? 8 : 0)));
    const outs = completed.filter(step => step.out);
    for (const [index, step] of outs.entries()) {
      const [place, label] = step.out;
      DiamondOutCalls.draw(ctx, field.project(points[place]), DiamondOutCalls.text({ label, number: scene.outs + index + 1 }));
    }
    const note = completed.at(-1)?.note;
    if (note) DiamondOutCalls.draw(ctx, offset(field.project(points[note[0]]), 22, 28), note[1], { safe: true });
    return scene.outs + outs.length;
  }

  function drawReplay(ctx, slow, progress, reveal) {
    const field = DiamondMatchField;
    const bases = bags.map(id => points[id]);
    const geometry = { home: points.home, first: points.first, second: points.second, batter: points.B,
      fielders: points, pickup: [304, 253], slow };
    const shot = DiamondDoublePlay.sample(geometry, progress, true);
    field.field(ctx, bases, 0, points.P);
    for (const actor of shot.players.sort((a, b) => a.point[1] - b.point[1])) field.player(ctx, actor.point, actor);
    const hand = (frame, id, grip) => field.bodyPoint(frame.players.find(player => player.id === id), grip);
    const { ball } = shot;
    const keyframe = q => DiamondDoublePlay.sample(geometry, q, true);
    if (ball.owner) field.ballAt(ctx, mix(hand(shot, ball.owner, 'glove'), hand(shot, ball.owner, 'hand'), ball.transfer ?? 0));
    else {
      const start = hand(keyframe(ball.release), ball.from, 'hand');
      const end = hand(keyframe(ball.arrival), ball.to, 'glove');
      const [x, y] = mix(start, end, ball.amount);
      field.ballAt(ctx, [x, y - ball.height * Math.sin(Math.PI * ball.amount)]);
    }
    if (reveal && shot.outs) DiamondOutCalls.draw(ctx, field.project(points.second), '封杀 · 第 2 出局');
    if (reveal && shot.outs === 2) DiamondOutCalls.draw(ctx, field.project(points.first), '打者出局 · 第 3 出局');
    if (reveal && shot.safeAtFirst) DiamondOutCalls.draw(ctx, field.project(points.first), '安全上垒', { safe: true });
    return reveal ? 1 + shot.outs : 1;
  }

  return { setup, draw, drawReplay };
})();
if (typeof module !== 'undefined') module.exports = DiamondQuizAnimation;
