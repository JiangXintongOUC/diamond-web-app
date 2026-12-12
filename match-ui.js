(() => {
  const match = DiamondMatch;
  const narration = DiamondMatchNarration;
  const get = id => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  const practicing = params.get('mode') === 'practice';
  const quickPlays = new Map([
    ['double-play', { title: '要不要争取双杀？', opening: 'first-base', role: 'SS', event: 'groundLeft' }],
    ['loaded-double', { title: '满垒时要不要转传一垒？', opening: 'loaded', role: 'C', event: 'loadedDouble' }],
    ['paired-steal', { title: '双盗垒时捕手传哪里？', opening: 'first-third', role: 'C', event: 'pairedSteal' }],
    ['retouch', { title: '接杀后要不要传二垒申诉？', opening: 'second-base', role: 'LF', event: 'retouchSecond' }],
    ['tag-up', { title: '这球要不要冲本垒？', opening: 'second-third', role: 'R3', event: 'coordinatedHome' }]
  ]);
  const quickPlay = practicing ? quickPlays.get(params.get('quick')) : undefined;
  const doublePractice = quickPlay && params.get('quick') === 'double-play';
  let originalPracticeResult;
  const ctx = get('field').getContext('2d');
  const basePoints = [[360, 443], [501, 308], [360, 173], [219, 308]];
  const runnerPoints = [[385, 438], [474, 330], [343, 189], [238, 329]];
  const positions = {
    P: [360, 331], C: [360, 472], '1B': [534, 285], '2B': [427, 217],
    '3B': [186, 285], SS: [293, 217], LF: [147, 128], CF: [360, 74], RF: [573, 128]
  };
  const dutyPoints = {
    home: basePoints[0], first: basePoints[1], second: basePoints[2], third: basePoints[3],
    relay: [449, 272], holdFirst: [515, 300], backFirst: [554, 340], backSecond: [355, 115],
    backThird: [166, 267], backHome: [315, 476]
  };
  const teamNames = { away: '客队', home: '主队' };
  const baseNames = ['一垒', '二垒', '三垒'];
  let current, outcome, preview, previousHalf, frame = null;
  let pitchAdvanceTimer, waitingForNextPitch = false;
  const store = practicing ? null : DiamondMatchSave.open(() => window.localStorage, Object.keys(match.roles));
  let openedSave = store?.read();
  let checkpoint = openedSave?.checkpoint;

  for (const [value, text] of Object.entries(match.roles)) get('role').add(new Option(text, value));
  for (const item of match.fieldingCases.filter(item => !item.event)) {
    const bases = baseNames.filter((_, index) => item.bases & (1 << index));
    const runners = bases.length ? bases.join('、') + '有人' : '垒上无人';
    const title = match.roles[item.role] + ' · ' + item.outs + ' 出局 · ' + runners + ' · ' + item.balls + ' 坏 ' + item.strikes + ' 好';
    get('opening').append(new Option(title, item.id));
  }
  const practiceBases = () => ({ 'first-base': 1, 'second-base': 2, 'third-base': 4, 'first-second': 3,
    'first-third': 5, 'second-third': 6, loaded: 7, empty: 0 })[get('opening').value];
  const canPracticeRunning = (bases, role) => bases === 6 && ['R2', 'R3'].includes(role);
  const selectedMatch = () => {
    const role = get('role').value;
    if (!practicing) return { ...match.startMatch(role, get('team').value), tempo: get('tempo').value };
    const bases = practiceBases();
    const drillRole = canPracticeRunning(bases, role) ? 'rf' : role.toLowerCase();
    const opening = bases !== undefined ? drillRole + '-' + get('drill-outs').value + '-' + bases + '-' +
      get('drill-balls').value + get('drill-strikes').value : get('opening').value;
    const state = match.start(role, get('team').value, opening, get('drill-event').value);
    return params.get('quick') === 'double-play' ? { ...state, groundVariant: params.get('ball') === 'slow' ? 'slow' : 'clean' } : state;
  };

  if (practicing) {
    if (params.get('bases') === '2') get('opening').value = 'second-base';
    if (params.get('bases') === '3') get('opening').value = 'third-base';
    if (params.get('bases') === 'first-second') get('opening').value = 'first-second';
    if (params.get('bases') === 'first-third') get('opening').value = 'first-third';
    if (params.get('bases') === 'second-third') get('opening').value = 'second-third';
    if (params.get('bases') === 'loaded') get('opening').value = 'loaded';
    if (params.get('bases') === 'empty') get('opening').value = 'empty';
    document.title = 'DIAMOND · 守备局面练习';
    get('page-title').textContent = '守备局面练习';
    get('setup-title').textContent = '选择守备位置与局面';
    get('team-setting').hidden = true;
    get('tempo-setting').hidden = true;
    get('practice-setting').hidden = false;
    get('start-play').textContent = '开始练习';
    get('change-situation').textContent = '返回练习设置';
    get('restart').textContent = '重新选择练习局面';
    get('simulation-nav').setAttribute('aria-current', 'page');
    get('match-nav').removeAttribute('aria-current');
  }
  if (quickPlay) {
    document.body.classList.add('quick-practice');
    document.title = 'DIAMOND · ' + quickPlay.title;
    get('opening').value = quickPlay.opening;
    get('role').value = quickPlay.role;
    get('drill-outs').value = '1';
    get('change-situation').hidden = true;
    get('custom-practice').hidden = false;
    if (params.get('quick') === 'double-play') {
      const variant = get('ground-variant');
      const slow = params.get('ball') === 'slow';
      variant.href = 'match.html?mode=practice&quick=double-play' + (slow ? '' : '&ball=slow');
      variant.textContent = slow ? '换正面球' : '换慢滚地球';
      variant.hidden = false;
    }
    get('restart').hidden = true;
    get('execute').hidden = true;
    get('retry-practice').textContent = '再试一次';
    const hint = document.createElement('details');
    hint.className = 'quick-hint';
    const label = document.createElement('summary');
    label.textContent = '战术提示';
    const original = get('tactic-label').parentElement;
    hint.append(label, get('description'));
    original.replaceWith(hint);
  }

  function statusLabel(state) {
    const phase = match.playerStatus(state);
    if (phase === 'bench') {
      return '己方守备 · 等待进攻';
    }
    if (state.outs >= 3) return '半局结束';
    return {
      field: '你在场守备', coach: '你在指挥', batter: '你在打击', runner: '你在跑垒', waiting: '等待该垒出现跑者'
    }[phase];
  }

  function isRosterPlayer(state) {
    return Boolean(positions[state.role]);
  }

  function identityLabel(state) {
    const role = match.activeRole(state);
    const position = isRosterPlayer(state) && role !== state.role ? '（守备位置：' + match.roles[state.role] + '）' : '';
    return teamNames[state.team] + ' · ' + (role ? match.roles[role] : '半局结束') + position;
  }

  function showSetupStatus() {
    if (!practicing) {
      get('resume-match').hidden = !checkpoint;
      get('resume-match').textContent = checkpoint?.outcome?.gameEnded ? '查看上场结果' : '继续比赛';
      get('start-play').textContent = checkpoint || openedSave?.status === 'invalid' ? '开始新比赛' : '开始比赛';
      get('setup-status').textContent = get('team').value === 'home'
        ? '从第一局开始，主队先守备。' : '从第一局开始，客队先进攻。';
      return;
    }
    const drill = match.fieldingCases.find(item => item.id === get('opening').value);
    const bases = practiceBases();
    const selectingMatrix = bases !== undefined;
    get('fielding-setup').hidden = !selectingMatrix;
    if (selectingMatrix && get('drill-event').dataset.bases !== String(bases)) {
      get('fielding-setup-label').textContent = get('opening').selectedOptions[0].textContent;
      get('drill-event').replaceChildren(new Option('按守备位置安排', ''),
        ...Object.entries(match.drillEvents[bases]).map(([id, event]) => new Option(event.label, id)));
      get('drill-event').dataset.bases = String(bases);
    }
    if (selectingMatrix) {
      const event = get('drill-event');
      for (const option of event.options) option.disabled = !match.fieldingEventAllowed(option.value, Number(get('drill-outs').value));
      if (event.selectedOptions[0]?.disabled) event.value = '';
    }
    for (const option of get('role').options) {
      option.disabled = Boolean(selectingMatrix && option.value && !Object.hasOwn(positions, option.value) &&
        !canPracticeRunning(bases, option.value));
    }
    get('role').disabled = Boolean(drill);
    get('team').disabled = Boolean(drill || selectingMatrix);
    if (drill) {
      get('role').value = drill.role;
      get('team').value = 'home';
    }
    if (selectingMatrix) {
      if (get('role').selectedOptions[0]?.disabled) get('role').value = '';
      get('team').value = 'home';
      const role = get('role').value;
      get('setup-title').textContent = bases === 6 ? '选择守备位置或跑者' : '选择守备位置与局面';
      get('setup-status').textContent = role
        ? '你是' + (canPracticeRunning(bases, role) ? '客队' : '主队') + match.roles[role] + '。选好球数和事件后开始练习。'
        : bases === 6 ? '请选择守备位置或二、三垒跑者。' : '请选择九个守备位置之一。';
      return;
    }
    const state = selectedMatch();
    const rolesReady = Boolean(state.role);
    get('setup-status').textContent = drill
      ? '从击球后开始。你是主队' + match.roles[state.role] + '，直接判断如何处理这颗球。'
      : rolesReady
      ? '开局安排 · ' + teamNames[match.batting(state)] + '进攻。' + statusLabel(state) + '。'
      : '客队上半局先攻，主队上半局先守备。';
  }

  get('setup').onchange = showSetupStatus;
  showSetupStatus();
  if (quickPlay) get('drill-event').value = quickPlay.event;

  function drawRoute(points, kind) {
    DiamondFieldArrows.draw(ctx, points.map(DiamondMatchField.project), kind);
  }

  function routePoint(points, fraction) {
    const progress = fraction * (points.length - 1);
    const past = Math.min(Math.floor(progress), points.length - 2);
    const [x, y] = points[past];
    const [tx, ty] = points[past + 1];
    return [x + (tx - x) * (progress - past), y + (ty - y) * (progress - past)];
  }

  function runnerSpot(state, base) {
    const point = runnerPoints[base];
    if (state.fieldingEvent === 'infieldFly' && state.fieldingBallCaught && state.outs < 2 && base < 3) {
      return routePoint([point, basePoints[base + 1]], .15);
    }
    if (state.outs < 2 && ((state.fieldingEvent === 'fly' && base === 1) ||
      (state.fieldingEvent === 'retouchFly' && base === 2))) return routePoint([point, basePoints[base + 1]], .2);
    if (state.pitchFollowup?.kind === 'catcherPickoff' && state.pitchFollowup.base === base)
      return routePoint([basePoints[base], basePoints[base + 1]], .16);
    if (state.running?.base !== base) return point;
    const next = basePoints[(base + 1) % 4];
    return routePoint([point, next], state.running.phase === 'rundown' && !state.running.fixedLead ? .48 : .23);
  }

  function runnerLine(state, base, goal) {
    const start = base === 'B' ? runnerPoints[0] : runnerSpot(state, base);
    if (goal === undefined) return null;
    if (goal === 'lead' || goal === 'rundown') {
      return [start, runnerSpot({ running: { base, phase: goal } }, base)];
    }
    if (base === 'B' && goal === 2) return [start, basePoints[1], basePoints[2]];
    if (base === 1 && goal === 3) return [start, basePoints[2], basePoints[3]];
    if (base === 2 && goal === 0) return [start, basePoints[3], basePoints[0]];
    return [start, basePoints[goal]];
  }

  function timedRunProgress(result, id, progress, fallback) {
    const elapsed = progress * 7;
    if (result.throws) {
      const time = Math.min(elapsed, result.stopTime);
      const base = id === 'B' ? 1 : (Number(id) + 1) % 4;
      const arrival = result.arrivals[base];
      const out = result.timeline.find(moment => moment.event.type === 'out' && moment.event.base === base);
      const relative = (end, offset = 0) => Math.max(0, Math.min(1, (time - offset) / (end - offset)));
      if (id === '1' && result.overrunSecond && arrival !== undefined) {
        return time < arrival ? .125 + .375 * relative(arrival) : .5 + .5 * relative(out?.time ?? 7, arrival);
      }
      if (arrival !== undefined) return .25 + .75 * relative(arrival);
      if (out) return .25 + (out.event.kind === 'force' || out.event.kind === 'batter-before-first' ? .62 : .53) * relative(out.time);
      return .25 + .75 * relative(5.5);
    }
    if (id === '3' && result.moves[3] === 0) {
      const tag = result.resolvedOut?.base === 0 ? result.resolvedOut : null;
      if (tag) return Math.min(1, elapsed / tag.time) * .88;
      if (result.plateArrival !== undefined) {
        const stoppedAtThirdOut = !result.runs && result.resolvedOut?.base === 3;
        return Math.min(1, (stoppedAtThirdOut ? Math.min(elapsed, result.resolvedOut.time) : elapsed) / result.plateArrival);
      }
    }
    if (id === '2' && result.moves[2] === 3) {
      const tag = result.resolvedOut?.base === 3 ? result.resolvedOut : null;
      if (tag) return Math.min(1, elapsed / tag.time) * .88;
      const arrival = result.timeline.find(moment => moment.event.type === 'safe' && moment.event.base === 3);
      if (arrival) return Math.min(1, elapsed / arrival.time);
    }
    if (id === 'B' && result.moves.B === 2) {
      const first = result.timeline.find(moment => moment.event.type === 'safe' && moment.event.base === 1);
      if (first) return elapsed < first.time ? .5 * elapsed / first.time
        : .5 + .38 * Math.min(1, (elapsed - first.time) / (result.resolvedOut.time - first.time));
    }
    return fallback;
  }

  function heldBall(position) {
    const [x, y] = position;
    return [x + 13, y - 10];
  }

  function fieldingPoint(fielder, path, variant) {
    const original = positions[fielder];
    if (fielder === 'SS' && path === 'ground' && variant === 'slow') return [251, 257];
    if (path === 'ground') return routePoint([original, basePoints[0]], .16);
    return routePoint([original, basePoints[0]], path === 'sacrifice' ? .08 : .12);
  }

  function previewFor(story) {
    const defense = {};
    const runners = {};
    let ball;
    if (story.pitchRead) {
      ball = [positions.P, routePoint([positions.P, basePoints[0]], .78)];
    } else if (story.phase === 'pitch') {
      ball = [heldBall(positions.P), heldBall(positions.P)];
    } else if (story.phase === 'catcherReady') {
      ball = [heldBall(positions.C), heldBall(positions.C)];
      if (current.pitchFollowup?.kind === 'catcherPickoff') runners[1] = [runnerPoints[1], runnerSpot(current, 1)];
    } else if (story.phase === 'loosePitch') {
      ball = [[390, 475], [390, 475]];
      defense.C = [positions.C, [390, 475]];
    } else if (story.phase === 'pairedSteal') {
      ball = [positions.P, heldBall(positions.C)];
      runners[1] = runnerLine(current, 1, 2);
      runners[3] = [runnerPoints[3], routePoint([runnerPoints[3], basePoints[0]], .52)];
      defense['2B'] = [positions['2B'], basePoints[2]];
    } else if (story.phase === 'steal') {
      const { base, target } = story;
      ball = [positions.P, heldBall(positions.C)];
      runners[base] = runnerLine(current, base, target);
      const cover = match.receivingDefender(target);
      defense[cover] = [positions[cover], basePoints[target]];
    } else if (story.phase === 'contact') {
      const landing = fieldingPoint(story.fielder, story.path, current.groundVariant);
      ball = [basePoints[0], landing];
      defense[story.fielder] = [positions[story.fielder], landing];
      if (current.fieldingEvent === 'infieldFly') {
        for (const base of [1, 2]) {
          if (current.outs === 2) runners[base] = runnerLine(current, base, base + 1);
          else if (current.fieldingBallCaught) runners[base] = [runnerPoints[base], runnerSpot(current, base)];
        }
        if (current.outs === 2 && !current.fieldingBallCaught) runners.B = runnerLine(current, 'B', 1);
      } else if (current.fieldingEvent === 'forceThirdGround') {
        runners.B = runnerLine(current, 'B', 1);
        runners[1] = runnerLine(current, 1, 2);
        runners[2] = runnerLine(current, 2, 3);
        defense['3B'] = [positions['3B'], basePoints[3]];
      } else if (['loadedGround', 'loadedSingle'].includes(current.fieldingEvent)) {
        runners.B = runnerLine(current, 'B', 1);
        for (const base of [1, 2, 3]) runners[base] = runnerLine(current, base, (base + 1) % 4);
        defense.C = [positions.C, basePoints[0]];
        defense['1B'] = [positions['1B'], basePoints[1]];
      } else if (['groundPlate', 'timePlay'].includes(current.fieldingEvent)) {
        runners.B = runnerLine(current, 'B', current.fieldingEvent === 'timePlay' ? 2 : 1);
        runners[3] = runnerLine(current, 3, 0);
        defense.C = [positions.C, basePoints[0]];
        if (current.fieldingEvent === 'groundPlate') defense['1B'] = [positions['1B'], basePoints[1]];
        if (current.bases & 1) runners[1] = runnerLine(current, 1, 2);
      } else if (story.path === 'ground') {
        runners.B = runnerLine(current, 'B', 1);
        if (current.bases & 1) runners[1] = runnerLine(current, 1, 2);
        if (current.bases & 2) runners[2] = runnerLine(current, 2, 3);
        if (current.bases & 1) {
          const cover = match.receivingDefender(2, story.fielder);
          defense[cover] = [positions[cover], basePoints[2]];
        }
        defense['1B'] = [positions['1B'], basePoints[1]];
      } else if (current.fieldingEvent === 'retouchFly') {
        runners[2] = current.outs === 2 ? runnerLine(current, 2, 3) : [runnerPoints[2], runnerSpot(current, 2)];
      } else if (story.path === 'fly' && (current.bases & 1)) {
        runners[1] = current.outs === 2 ? runnerLine(current, 1, 2) : [runnerPoints[1], runnerSpot(current, 1)];
      } else if (story.path === 'line' && current.fieldingEvent === 'single') {
        runners.B = runnerLine(current, 'B', 1);
        if (current.bases & 1) runners[1] = runnerLine(current, 1, 2);
      } else if (current.fieldingEvent === 'relayHome') {
        runners.B = runnerLine(current, 'B', 1);
        runners[2] = runnerLine(current, 2, 0);
        defense.C = [positions.C, basePoints[0]];
      } else if (current.fieldingEvent === 'tagUpThird' && current.outs === 2) {
        runners[3] = runnerLine(current, 3, 0);
      } else if (story.path === 'sacrifice') {
        if (current.bases & 2) runners[2] = [runnerPoints[2], basePoints[2]];
        if (current.bases & 4) runners[3] = [runnerPoints[3], basePoints[3]];
        defense['2B'] = [positions['2B'], [459, 278]];
      }
    } else {
      const { base, phase } = story;
      const covering = match.receivingDefender(base);
      defense[covering] = [positions[covering], basePoints[base]];
      const lead = runnerSpot(current, base);
      runners[base] = current.running?.fixedLead ? [lead, lead] : [runnerPoints[base], lead];
      const point = phase === 'rundown' ? basePoints[base] : positions.P;
      ball = [heldBall(point), heldBall(point)];
      if (phase === 'rundown') {
        const next = (base + 1) % 4;
        const cover = match.receivingDefender(next);
        defense[cover] = [positions[cover], basePoints[next]];
      }
    }
    return { ...story, defense, runners, ball };
  }

  const doublePlayGeometry = {
    home: basePoints[0], first: basePoints[1], second: basePoints[2],
    batter: runnerPoints[0], fielders: positions, pickup: fieldingPoint('SS', 'ground')
  };

  function fieldPlayerRole(state) {
    if (state.outs >= 3) return null;
    const status = match.playerStatus(state);
    return ['field', 'batter', 'runner'].includes(status) ? match.activeRole(state) : null;
  }

  function drawPlayerMarker(players, role) {
    const player = players.find(actor => actor.id === role);
    if (player) DiamondMatchField.playerMarker(ctx, player);
  }

  function drawDoublePlay(state, progress, executing, visibleBases = state.bases, moves = {}, calls = [], focused = false) {
    const slow = state.groundVariant === 'slow';
    const geometry = slow ? { ...doublePlayGeometry, slow, pickup: fieldingPoint('SS', 'ground', 'slow') } : doublePlayGeometry;
    const { players, ball, outs, safeAtFirst, label, finished } = DiamondDoublePlay.sample(geometry, progress, executing);
    const { home, first, second, pickup } = geometry;
    DiamondMatchField.field(ctx, basePoints, visibleBases, positions.P);
    if (!focused) {
      drawRoute([home, pickup], 'hit');
      if (executing && (ball.from || outs)) drawRoute([pickup, second], 'throw');
      if (executing && (ball.from === '2B' || finished)) drawRoute([second, first], 'throw');
      for (const runner of players.filter(player => player.runner)) {
        const start = runner.id === 'B' ? runnerPoints[0] : first;
        if (progress > .15) drawRoute([start, runner.point], 'runner');
      }
    }
    for (const [id, point] of Object.entries(positions)) {
      if (!players.some(player => player.id === id)) players.push({ id, point, pose: id === 'C' ? 'catch' : 'ready', phase: 0 });
    }
    for (const base of [2, 3]) {
      if (!(state.bases & (1 << (base - 1)))) continue;
      const route = executing ? runnerLine(state, base, moves[base]) : null;
      players.push({ id: 'R' + base, runner: true, point: route ? routePoint(route, progress) : runnerPoints[base],
        toward: route?.at(-1), phase: progress, pose: route ? 'run' : 'ready' });
    }
    const active = fieldPlayerRole(state);
    players.sort((a, b) => a.point[1] - b.point[1]);
    for (const player of players) {
      const highlighted = doublePractice && !executing && progress > .8 && ['SS', '2B', 'R1'].includes(player.id);
      DiamondMatchField.player(ctx, player.point, { ...player, selected: player.id === active || highlighted });
      if (highlighted && player.id !== active) {
        const [x, y] = DiamondMatchField.project(player.point);
        ctx.save();
        ctx.font = 'bold 16px system-ui';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff0b5';
        ctx.fillText(player.id === '2B' ? '二垒手' : '前位跑者', x, y - 42);
        ctx.restore();
      }
    }
    const bodyPoint = (actors, id, hand) => DiamondMatchField.bodyPoint(actors.find(player => player.id === id), hand);
    if (ball.point) DiamondMatchField.ball(ctx, ball.point, ball.height);
    else if (ball.owner) {
      const glove = bodyPoint(players, ball.owner, 'glove');
      const hand = bodyPoint(players, ball.owner, 'hand');
      DiamondMatchField.ballAt(ctx, routePoint([glove, hand], ball.transfer ?? 0));
    }
    else {
      const from = DiamondDoublePlay.sample(geometry, ball.release, true).players;
      const to = DiamondDoublePlay.sample(geometry, ball.arrival, true).players;
      const start = bodyPoint(from, ball.from, 'hand');
      const end = bodyPoint(to, ball.to, 'glove');
      const [x, y] = routePoint([start, end], ball.amount);
      const height = ball.height * Math.sin(Math.PI * ball.amount);
      DiamondMatchField.ballAt(ctx, [x, y - height], height);
    }
    if (safeAtFirst && !focused) DiamondOutCalls.draw(ctx, DiamondMatchField.project(first), '安全上垒', { safe: true });
    if (!executing && progress > .96) {
      DiamondOutCalls.draw(ctx, DiamondMatchField.project(second), slow ? '补位中' : '已到位', { safe: true });
    }
    drawPlayerMarker(players, active);
    drawOutMarks(calls, players);
    return { outs, label, finished, safeAtFirst };
  }

  function drawOutMarks(calls, players, result) {
    const byPoint = new Map();
    for (const call of calls) {
      const retired = result?.retiredRunner === 'B' ? 'B' : 'R' + result?.retiredRunner;
      const actor = call.kind === 'tag' ? players.find(player => player.id === retired) : null;
      const fielder = players.find(player => player.id === call.position);
      const point = actor?.point ?? basePoints[call.base] ?? fielder?.point ?? positions[call.position] ?? basePoints[0];
      const key = point.join(',');
      const offset = byPoint.get(key) ?? 0;
      DiamondOutCalls.draw(ctx, DiamondMatchField.project(point), DiamondOutCalls.text(call), { offset });
      byPoint.set(key, offset + 28);
    }
  }

  function announceOuts(calls) {
    const announcement = get('out-call-announcement');
    const text = calls.map(DiamondOutCalls.text).join('，');
    if (announcement.textContent !== text) announcement.textContent = text;
  }

  function outCallsFor(result) {
    return DiamondOutCalls.plan(result, outcome.record.events, current.outs,
      result.transfers ? DiamondDoublePlay.outTimes : []);
  }

  function drawPitchWindow(point, progress, settled) {
    const x = 100, y = 375;
    ctx.save();
    ctx.fillStyle = '#102b25ed';
    ctx.fillRect(8, 277, 184, 203);
    ctx.strokeStyle = '#e4e9dc';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 39, y - 48, 78, 96);
    ctx.font = 'bold 20px system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff6df';
    ctx.fillText(settled ? '实际过板点' : '来球方向', x, 305);
    const target = [x + point.x * 39, y - point.y * 48];
    const start = [x, y - 65];
    const end = settled ? target : routePoint([start, target], progress);
    ctx.beginPath();
    ctx.moveTo(...start);
    ctx.lineTo(...end);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#edc87b';
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(...end, settled ? 6 : 9, 0, Math.PI * 2);
    ctx.fillStyle = settled ? '#fff4bf' : '#edc87ba8';
    ctx.fill();
    ctx.fillStyle = '#fff6df';
    ctx.fillText(settled ? '好球带示意' : '落点尚不确定', x, 466);
    ctx.restore();
  }

  function draw(state, result, progress = 0, showBatter = true, origin = state, setup, calls = [], plannedCalls = calls) {
    DiamondMatchField.field(ctx, basePoints, state.bases, positions.P);

    const offense = match.batting(state) === state.team;
    const active = fieldPlayerRole(state);
    const routes = { ...setup?.runners };
    for (const [id, goal] of Object.entries(result?.moves ?? {})) {
      routes[id] = runnerLine(origin, id === 'B' ? id : Number(id), goal);
    }
    if (result?.overrunSecond) routes[1].push(routePoint([basePoints[2], basePoints[3]], .22));
    for (const route of Object.values(routes)) drawRoute(route, 'runner');
    const defenseRoutes = { ...setup?.defense };
    let trajectory = setup?.ball;
    if (trajectory && setup.phase === 'contact') drawRoute(trajectory, 'hit');
    if (result?.path) {
      if (['ground', 'line', 'fly', 'sacrifice'].includes(result.path)) {
        const landing = fieldingPoint(result.fielder, result.path, origin.groundVariant);
        trajectory = [basePoints[0], landing];
        defenseRoutes[result.fielder] = [positions[result.fielder], landing];
        drawRoute(trajectory, 'hit');
        if (result.relay) {
          const point = dutyPoints.relay;
          defenseRoutes[result.relay] = [positions[result.relay], point];
          drawRoute([landing, point], 'throw');
          trajectory.push(point);
        }
        const targets = result.throws?.map(leg => leg.target) ?? result.transfers ??
          (Number.isInteger(result.target) ? [result.target] : []);
        for (const [index, target] of targets.entries()) {
          const destination = result.throwError && target === 1 ? [541, 336] : basePoints[target];
          const defender = result.backupError ? 'RF'
            : result.throws?.[index].receiver ?? result.receiver ?? match.receivingDefender(target, result.fielder);
          if (defender !== result.fielder) defenseRoutes[defender] = [positions[defender], destination];
          drawRoute([trajectory.at(-1), destination], 'throw');
          trajectory.push(destination);
        }
      } else if (result.path === 'loosePitch') {
        trajectory = [positions.P, basePoints[0], [390, 475]];
        drawRoute(trajectory, 'throw');
      } else if (['looseBall', 'catcherPickoff', 'catcherThrow'].includes(result.path)) {
        const start = result.path === 'looseBall' ? [390, 475] : heldBall(positions.C);
        const finish = result.throwers ? basePoints[result.target] : start;
        trajectory = [start, finish];
        if (result.path === 'looseBall') defenseRoutes.C = [positions.C, start];
        if (result.throwers) {
          defenseRoutes[result.ballHolder] = [positions[result.ballHolder], finish];
          drawRoute(trajectory, 'throw');
        }
      } else if (result.pitchCall === 'fair') {
        const landing = fieldingPoint(result.fielder, result.contactPath);
        trajectory = [positions.P, basePoints[0], landing];
        drawRoute(trajectory.slice(0, 2), 'throw');
        drawRoute(trajectory.slice(1), 'hit');
      } else if (result.pitchCall === 'foul' || result.pitchCall === 'foulBunt') {
        trajectory = [positions.P, basePoints[0], [120, 415]];
        drawRoute(trajectory.slice(0, 2), 'throw');
        drawRoute(trajectory.slice(1), 'hit');
      } else if (result.pitchCall === 'hitByPitch' || result.pitchCall === 'uncaughtStrike') {
        trajectory = [positions.P, result.pitchCall === 'hitByPitch' ? runnerPoints[0] : [390, 475]];
        drawRoute(trajectory, 'throw');
      } else if (result.delivery) {
        const offsets = { middle: [0, 0], inside: [12, 0], outside: [-12, 0], low: [0, 9] };
        const point = result.delivery.plate;
        const [dx, dy] = point ? [point.x * 12, -point.y * 9] : offsets[result.delivery.target];
        const [x, y] = heldBall(positions.C);
        trajectory = [positions.P, [x + dx, y + dy]];
        drawRoute(trajectory, 'throw');
      } else if (result.cutoff) {
        const cutoffPoint = routePoint([basePoints[0], basePoints[2]], .64);
        trajectory = [positions.P, heldBall(positions.C), cutoffPoint, basePoints[0]];
        defenseRoutes.SS = [positions.SS, cutoffPoint];
        defenseRoutes.C = [positions.C, basePoints[0]];
        drawRoute(trajectory, 'throw');
      } else if (result.throwers) {
        const target = result.path === 'pickoff' ? result.target : result.throwTarget;
        trajectory = result.throwers.map(position => positions[position]);
        if (Number.isInteger(target)) {
          trajectory[trajectory.length - 1] = basePoints[target];
          defenseRoutes[result.ballHolder] = [positions[result.ballHolder], basePoints[target]];
        }
        drawRoute(trajectory, 'throw');
      }
    }
    if (result?.infieldIn) {
      for (const id of ['P', '1B', '2B', '3B', 'SS']) {
        if (!defenseRoutes[id]) defenseRoutes[id] = [positions[id], routePoint([positions[id], basePoints[0]], .18)];
      }
    }
    if (result?.support) {
      const { role, point } = result.support;
      const receiving = result.throws?.some(leg => leg.receiver === role);
      if (!receiving && !result.backupError && !(result.cutoff && role === 'SS')) defenseRoutes[role] = [positions[role], dutyPoints[point]];
    }
    const matchedContact = result && preview?.phase === 'contact' && preview.fielder === result.fielder && preview.path === result.path;
    const continuedSteal = result && ['steal', 'pairedSteal'].includes(preview?.phase);
    const phase = setup ? progress : matchedContact ? 1 : Math.min(1, progress * 1.7);
    const moving = setup ? progress * (setup.path === 'ground' || setup.path === 'line' ||
      ['steal', 'pairedSteal'].includes(setup.phase) ||
      (setup.path === 'fly' && origin.outs === 2) ? .25 : 1)
      : continuedSteal || (matchedContact && result.path === 'ground') ? .25 + .75 * progress : Math.max(0, (progress - .18) / .82);
    const playerDefender = positions[active] ? active : null;
    const fieldedBy = setup?.fielder ?? result?.fielder;
    const players = [];
    const elapsed = progress * 7;
    const contactPath = setup?.path ?? result?.path;
    const scriptedThrows = result?.throws ?? [];
    const tagged = calls.find(call => call.kind === 'tag' && call.position);
    for (const [id, point] of Object.entries(positions)) {
      const route = defenseRoutes[id];
      if (route && (id === playerDefender || result?.support?.role === id)) drawRoute(route, 'defense');
      const outgoing = scriptedThrows.find((leg, index) =>
        (index ? scriptedThrows[index - 1].receiver : result.fielder) === id &&
        elapsed >= leg.release - .55 && elapsed <= leg.release + .26);
      const incoming = scriptedThrows.find(leg => leg.receiver === id && Math.abs(elapsed - leg.arrival) <= .42);
      const holding = result?.ballHolder === id;
      const pitching = id === 'P' && result?.delivery && progress < .42;
      const fielding = id === fieldedBy && phase > .65;
      const throwProgress = outgoing ? Math.min(1, (elapsed - outgoing.release + .55) / .55) : 0;
      const target = incoming ? basePoints[incoming.target] : route?.at(-1);
      const receiverTravel = incoming && route
        ? Math.min(1, elapsed / Math.max(1, incoming.arrival - .38)) : phase;
      const actorPoint = route ? routePoint(route, receiverTravel) : point;
      const pose = outgoing ? elapsed <= outgoing.release ? 'throw' : 'follow'
        : pitching ? 'throw' : tagged?.position === id ? 'tag'
          : incoming ? incoming.target === 1 ? 'stretch' : 'receive'
            : id === 'C' ? 'catch' : fielding ? ['fly', 'sacrifice', 'line'].includes(contactPath) ? 'receive' : 'field'
              : route && phase < .94 ? 'run' : holding ? 'receive' : 'ready';
      players.push({ point: actorPoint, id, selected: id === playerDefender, pose,
        phase: pitching ? progress / .42 : outgoing ? throwProgress : incoming ? Math.min(1, (elapsed - incoming.arrival + .42) / .42) : progress,
        toward: outgoing ? basePoints[outgoing.target] : pitching ? basePoints[0] : incoming
          ? trajectory?.[scriptedThrows.indexOf(incoming) + 1] : tagged?.position === id ? basePoints[tagged.base] : target,
        plant: incoming && actorPoint !== target && Math.hypot(actorPoint[0] - target[0], actorPoint[1] - target[1]) < 19
          ? target : undefined });
    }
    for (const id of ['1', '2', '3', 'B']) {
      const batter = id === 'B';
      const base = Number(id);
      if (batter ? !showBatter : !(state.bases & (1 << (base - 1)))) continue;
      const route = showBatter ? routes[id] : null;
      const point = batter ? runnerPoints[0] : runnerSpot(state, base);
      const retired = result && DiamondOutCalls.runnerOut(result, plannedCalls, id);
      const travel = result?.timeline ? timedRunProgress(result, id, progress, moving) : moving;
      const lastLeg = route && route.slice(-2).map(DiamondMatchField.project);
      const legLength = lastLeg && Math.hypot(lastLeg[1][0] - lastLeg[0][0], lastLeg[1][1] - lastLeg[0][1]);
      const runnerProgress = route && result
        ? DiamondOutCalls.runnerProgress(result, plannedCalls, id, progress, travel, route.length - 1, legLength) : travel;
      const swinging = batter && result?.delivery?.swung && progress >= .32 && progress < .75;
      const sliding = route && !batter && (result?.path === 'steal' || retired) && runnerProgress > .71
        ? Math.min(1, (runnerProgress - .71) / .20) : 0;
      const nextPoint = route && routePoint(route, Math.min(1, runnerProgress + .025));
      players.push({ point: route ? routePoint(route, runnerProgress) : point, id: batter ? 'B' : 'R' + id,
        runner: true, selected: offense && active === (batter ? 'B' : 'R' + id),
        phase: swinging ? (progress - .32) / .43 : progress, slide: sliding,
        pose: swinging ? 'swing' : sliding ? 'slide' : route && runnerProgress < 1 && (!retired || progress < retired.time) ? 'run' : 'ready',
        toward: nextPoint, direction: -1 });
    }
    players.sort((a, b) => a.point[1] - b.point[1]);
    for (const player of players) DiamondMatchField.player(ctx, player.point, player);
    if (trajectory && showBatter) {
      const glove = id => {
        const actor = players.find(player => player.id === id);
        return actor && DiamondMatchField.bodyPoint(actor, 'glove');
      };
      if (scriptedThrows.length) {
        const index = scriptedThrows.findLastIndex(leg => elapsed >= leg.release);
        const leg = scriptedThrows[index];
        const holder = leg?.receiver ?? fieldedBy;
        const aim = glove(holder) ?? DiamondMatchField.project(trajectory[index + 2]);
        if (leg && elapsed < leg.arrival) {
          const source = DiamondMatchField.project(trajectory[index + 1]);
          const amount = (elapsed - leg.release) / (leg.arrival - leg.release);
          const [x, y] = routePoint([source, aim], amount);
          const lift = 12 * Math.sin(Math.PI * amount);
          DiamondMatchField.ballAt(ctx, [x, y - lift], lift);
        } else DiamondMatchField.ballAt(ctx, aim);
      } else {
        const arrival = DiamondOutCalls.receiveTime(plannedCalls, result?.target ?? result?.throwTarget, result?.ballHolder);
        const flight = Math.min(1, progress / Math.max(.01, arrival));
        const ballProgress = matchedContact || continuedSteal
          ? (1 + (trajectory.length - 2) * flight) / (trajectory.length - 1) : flight;
        const segmentCount = trajectory.length - 1;
        const leg = Math.min(segmentCount - 1, Math.floor(ballProgress * segmentCount));
        const amount = ballProgress * segmentCount - leg;
        const batted = leg === 0 && ['ground', 'fly', 'line', 'sacrifice'].includes(contactPath);
        const lift = batted && contactPath === 'ground' ? Math.abs(Math.sin(amount * 5 * Math.PI)) * 8 * (1 - amount)
          : Math.sin(Math.PI * amount) * (batted ? contactPath === 'line' ? 19 : 61 : 11);
        const holder = result?.ballHolder && glove(result.ballHolder);
        if (holder && !result.throwError && leg === segmentCount - 1 && amount > .75) {
          const [x, y] = DiamondMatchField.project(routePoint(trajectory, ballProgress));
          DiamondMatchField.ballAt(ctx, routePoint([[x, y - lift], holder], (amount - .75) * 4));
        } else DiamondMatchField.ball(ctx, routePoint(trajectory, ballProgress), lift);
      }
    } else if (result?.ballHolder) {
      const holder = players.find(player => player.id === result.ballHolder);
      if (holder) DiamondMatchField.ballAt(ctx, DiamondMatchField.bodyPoint(holder, 'glove'));
    }
    drawPlayerMarker(players, active);
    if (setup?.pitchRead) drawPitchWindow(setup.pitchRead, progress, false);
    if (result?.delivery?.plate && progress >= .5) drawPitchWindow(result.delivery.plate, 1, true);
    drawOutMarks(calls, players, result);
  }

  function animate(duration, render, done) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      render(1);
      done();
      return;
    }
    const start = performance.now();
    function tick(time) {
      const progress = Math.min(1, Math.max(0, (time - start) / duration));
      render(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
      else {
        frame = null;
        done();
      }
    }
    frame = requestAnimationFrame(tick);
  }

  function playPreview() {
    get('execute').disabled = true;
    if (quickPlay) get('choices').disabled = true;
    get('replay-preview').disabled = true;
    get('playback-phase').textContent = '局面演示';
    const duration = preview.doublePlay ? DiamondDoublePlay.previewDuration * (current.groundVariant === 'slow' ? 1.35 : 1)
      : quickPlay ? 680 : 1000;
    animate(duration, progress => {
      if (preview.doublePlay) drawDoublePlay(current, progress, false);
      else draw(current, null, progress, true, current, preview);
    }, enableDecision);
  }

  function enableDecision() {
    get('execute').disabled = false;
    get('choices').disabled = false;
    get('replay-preview').disabled = false;
    get('playback-phase').textContent = preview.pitchRead ? '读球暂停 · 选择看球或挥棒' : '决策暂停';
  }

  function occupiedText(state) {
    const occupied = baseNames.filter((_, index) => state.bases & (1 << index));
    return occupied.length ? occupied.join('、') + '有人' : '垒上无人';
  }

  function inningText(state) {
    return '第 ' + state.inning + ' 局' + (state.half === 'top' ? '上半' : '下半');
  }

  function scoreboard(state) {
    get('away-score').textContent = state.away;
    get('home-score').textContent = state.home;
    get('inning').textContent = inningText(state);
    get('outs').textContent = state.outs;
    get('identity').textContent = identityLabel(state);
    get('player-status').dataset.status = match.playerStatus(state);
    get('player-status').textContent = statusLabel(state);
    const fieldRole = fieldPlayerRole(state);
    get('field-player').textContent = state.outs >= 3 ? '半局结束'
      : fieldRole ? '你在球场 · ' + match.roles[fieldRole] + ' (' + fieldRole + ')'
        : statusLabel(state);
    const attacking = match.batting(state);
    get('batting').textContent = teamNames[attacking] + '进攻 · ' + teamNames[attacking === 'away' ? 'home' : 'away'] + '守备';
    const ownBatting = attacking === state.team && match.playsContinuously(state);
    const batter = ownBatting ? (match.activeRole(state) === 'B' ? '你打击' : '队友打击')
      : teamNames[attacking] + '第 ' + match.battingSlot(state) + ' 棒';
    get('batting-order').textContent = state.outs < 3 ? batter : '半局结束';
    get('pitch-count').textContent = state.thirdStrikePending ? '第三好球未接稳 · 活球' : state.outs < 3 ? '球数 · ' + (state.count?.balls ?? 0) + ' 坏 '
      + (state.count?.strikes ?? 0) + ' 好' : '';
    get('base-map').setAttribute('aria-label', occupiedText(state));
    for (const icon of get('base-map').children) icon.dataset.occupied = Boolean(state.bases & Number(icon.dataset.bit));
    [...get('out-lights').children].forEach((light, i) => light.classList.toggle('lit', i < state.outs));
  }

  const compactMatch = matchMedia('(max-width: 780px) and (orientation: portrait)');
  const shortActions = {
    first: '传一垒', lead: '封杀二垒', double: '尝试双杀', auto: '观察',
    takePitch: '放过这球', swing: '挥棒', hitLeft: '尝试打向左侧', hitCenter: '尝试打向中路', hitRight: '尝试打向右侧'
  };

  function actionLabel(action, label) {
    if (action === 'auto' && label.startsWith('默认 · ')) return label;
    if (action === 'first' && !label.startsWith('传一垒')) return label;
    if (action === 'lead' && !label.includes('二垒')) return label;
    return shortActions[action] ?? label;
  }

  function renderActionLabel(element, label, short) {
    const full = document.createElement('span');
    full.textContent = label;
    if (short === label) {
      element.append(full);
      return;
    }
    const compact = document.createElement('span');
    full.className = 'full-action-label';
    compact.className = 'short-action-label';
    compact.textContent = short;
    element.append(full, compact);
  }

  const shortLandscape = matchMedia('(orientation: landscape) and (max-height: 520px)');
  let choicePage = 0;
  let detailPage = 0;
  let detailSections = [];

  function showChoicePage(index = 0) {
    const choices = [...get('choices').querySelectorAll('.match-choice, .quick-choice')];
    const size = shortLandscape.matches ? 2 : 4;
    const last = Math.max(0, Math.ceil(choices.length / size) - 1);
    choicePage = Math.max(0, Math.min(index, last));
    for (const [position, item] of choices.entries()) item.hidden = Math.floor(position / size) !== choicePage;
    const selected = get('choices').querySelector('input:checked');
    get('choice-pages').hidden = last === 0;
    get('choices-page').textContent = (choicePage + 1) + ' / ' + (last + 1) +
      (selected?.closest('label').hidden ? ' · 已选其他页战术' : '');
    get('choices-prev').disabled = choicePage === 0;
    get('choices-next').disabled = choicePage === last;
  }

  get('choices-prev').onclick = () => showChoicePage(choicePage - 1);
  get('choices-next').onclick = () => showChoicePage(choicePage + 1);
  shortLandscape.addEventListener('change', () => showChoicePage());

  function showDetailPage(index) {
    detailPage = Math.max(0, Math.min(index, detailSections.length - 1));
    get('match-details-content').replaceChildren(...(detailSections[detailPage] ?? []));
    get('detail-pages').hidden = detailSections.length < 2;
    get('details-page').textContent = (detailPage + 1) + ' / ' + detailSections.length;
    get('details-prev').disabled = detailPage === 0;
    get('details-next').disabled = detailPage === detailSections.length - 1;
  }

  get('details-prev').onclick = () => showDetailPage(detailPage - 1);
  get('details-next').onclick = () => showDetailPage(detailPage + 1);

  function showDecision(animatePreview = true) {
    announceOuts([]);
    let skipped = 0;
    let pendingPitch;
    if (animatePreview && !practicing && (current.tempo === 'focus' || match.batting(current) !== current.team)) {
      while (skipped < 24 && match.canSkipObservation(current)) {
        const observed = match.play(current, 'auto');
        if (!match.isRoutinePitch(observed.record)) {
          pendingPitch = observed;
          break;
        }
        appendHistory(observed.record);
        current = observed.next;
        skipped++;
      }
      if (skipped) saveMatch();
    }
    const decision = match.getDecision(current);
    const story = narration.describe(current, decision, identityLabel(current));
    story.pitchRead = match.pitchRead(current);
    if (story.pitchRead) story.observation = '来球已经出手。先读方向和高度，再决定是否挥棒。';
    preview = previewFor(story);
    get('game').dataset.phase = 'decision';
    preview.doublePlay = decision.fielder === 'SS' && Boolean(decision.choices.double);
    get('turn').textContent = '第 ' + current.round + ' 回合';
    get('title').textContent = quickPlay?.title ?? decision.title;
    const signal = get('decision-signal');
    const groundSignal = preview.doublePlay
      ? current.groundVariant === 'slow' ? '三游间慢滚 · 游击手横移，二垒手还在补位'
        : '正面地滚球 · 游击手站稳，二垒手已到位' : '';
    const pitchSignal = story.pitchRead ? '看本垒旁的来球图，再决定是否挥棒。' : '';
    signal.textContent = [skipped ? '已跳过 ' + skipped + ' 颗仅观察的投球。' : '', groundSignal, pitchSignal].filter(Boolean).join(' ');
    signal.hidden = !signal.textContent;
    get('situation').textContent = story.observation;
    get('title').focus({ preventScroll: true });
    get('side-change').hidden = !previousHalf;
    if (previousHalf) {
      const attack = match.batting(current);
      get('side-change-text').textContent = inningText(previousHalf) + ' → ' + inningText(current) + ' · '
        + teamNames[attack] + '进攻，' + teamNames[attack === 'home' ? 'away' : 'home'] + '守备。' + statusLabel(current) + '。';
    } else get('side-change-text').textContent = '';
    const status = match.playerStatus(current);
    const guidance = decision.assignments ? ' 球由其他守备员处理。你可以决定去哪一垒接应或补防。'
      : status === 'bench' ? ' ' + statusLabel(current) + '。当前请观察场上球员。'
        : status === 'waiting' ? ' 所选垒包当前无人，先观察这球。' : '';
    get('description').textContent = story.context + guidance;
    const fieldset = get('choices');
    [...fieldset.querySelectorAll('label, .quick-choice')].forEach(option => option.remove());
    Object.entries(decision.choices).forEach(([value, label], index) => {
      if (quickPlay) {
        const button = document.createElement('button');
        Object.assign(button, { className: 'quick-choice', type: 'submit', value });
        button.setAttribute('aria-label', label);
        renderActionLabel(button, label, actionLabel(value, label));
        fieldset.append(button);
        return;
      }
      const row = document.createElement('label');
      row.className = 'choice match-choice';
      const radio = document.createElement('input');
      Object.assign(radio, { type: 'radio', name: 'action', value, checked: index === 0 });
      const title = document.createElement('span');
      renderActionLabel(title, label, actionLabel(value, label));
      const note = document.createElement('small');
      const [goal, risk] = narration.choiceNote(current, decision, value);
      note.textContent = [goal, risk].join(' ');
      note.id = 'choice-note-' + value;
      radio.setAttribute('aria-describedby', note.id);
      radio.setAttribute('aria-label', label);
      row.append(radio, title, note);
      fieldset.append(row);
    });
    showChoicePage();
    updateExecuteLabel();
    get('decision-form').hidden = false;
    get('outcome').hidden = true;
    get('field-rulings').hidden = true;
    get('result-actions').hidden = true;
    get('pitch-notice').hidden = true;
    get('execute').hidden = Boolean(quickPlay);
    scoreboard(current);
    const waitingForPitch = !practicing && decision.type === 'pitchDelivery' && preview.phase === 'pitch' && !preview.pitchRead;
    get('replay-preview').hidden = waitingForPitch;
    get('replay-result').hidden = true;
    if (!animatePreview) return;
    if (pendingPitch) {
      outcome = pendingPitch;
      saveMatch();
      get('replay-preview').hidden = true;
      playResult();
    } else if (waitingForPitch) {
      draw(current, null, 1, true, current, preview);
      enableDecision();
    } else playPreview();
  }

  function updateExecuteLabel() {
    const selection = new FormData(get('decision-form')).get('action');
    const label = get('choices').querySelector('input:checked')?.getAttribute('aria-label') ?? '';
    get('execute').textContent = selection === 'auto' && !label.startsWith('默认 · ') ? '观察本回合' : '执行战术';
  }

  function readyForDecision(state) {
    const decision = match.getDecision(state);
    return decision.type === 'fieldSetup' && !decision.choices.pitchZone ? match.play(state, 'revealContact').next : state;
  }

  function showPracticeReview(calls) {
    const rulings = get('ruling-replays');
    const comparison = get('practice-comparison');
    const useClips = Boolean(doublePractice && outcome.result.transfers);
    rulings.hidden = !useClips;
    rulings.replaceChildren();
    if (useClips) {
      const clips = calls.map(call => ({ ...call, title: (call.base === 1 ? '一垒打者出局' : '二垒封杀') }));
      if (outcome.result.lateDoublePlay) clips.push({ base: 1, time: DiamondDoublePlay.safeAtFirst, title: '一垒安全' });
      for (const clip of clips) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = clip.title + ' · 慢放';
        button.onclick = () => playRulingClip(clip, calls);
        rulings.append(button);
      }
    }
    get('compare-first').hidden = !useClips || Boolean(originalPracticeResult);
    comparison.hidden = !originalPracticeResult;
    comparison.replaceChildren();
    if (!originalPracticeResult) return;
    for (const [title, played] of [['原战术 · 尝试双杀', originalPracticeResult], ['改传一垒', outcome]]) {
      const card = document.createElement('article');
      const heading = document.createElement('h4');
      heading.textContent = title;
      const summary = document.createElement('p');
      const route = played.result.throwers?.map(position => match.roles[position]).join(' → ');
      summary.textContent = '取得 ' + played.result.outs + ' 个出局 · ' + occupiedText(played.state) + '。' + (route ? ' 球路 ' + route + '。' : '');
      card.append(heading, summary);
      comparison.append(card);
    }
  }

  function playRulingClip(clip, calls) {
    if (frame !== null || get('game').dataset.phase !== 'outcome') return;
    const { result } = outcome;
    const [x, y] = DiamondMatchField.project(basePoints[clip.base]);
    const start = Math.max(0, clip.time - .17);
    const end = Math.min(1, clip.time + .14);
    get('game').dataset.phase = 'executing';
    get('playback-phase').textContent = clip.title + ' · 局部慢放';
    animate(2250, progress => {
      const q = start + (end - start) * progress;
      ctx.save();
      ctx.translate(ctx.canvas.width / 2, ctx.canvas.height * .62);
      ctx.scale(2, 2);
      ctx.translate(-x, -y);
      drawDoublePlay(current, q, true, current.bases, result.moves, [], true);
      ctx.restore();
      const visible = calls.filter(call => q >= call.time);
      const ruling = q >= clip.time ? clip.title : '观察脚与球的先后';
      DiamondOutCalls.draw(ctx, [ctx.canvas.width / 2, ctx.canvas.height * .74], ruling, { safe: clip.title.includes('安全') });
      scoreboard({ ...current, outs: current.outs + visible.length });
      announceOuts(visible);
    }, showOutcome);
  }

  function showOutcome() {
    frame = null;
    const { state, next, result, action, halfEnded, gameEnded } = outcome;
    const sameRound = next.round === current.round;
    const practiceDone = practicing && !next.running && !next.thirdStrikePending;
    get('decision-signal').hidden = true;
    scoreboard(state);
    const calls = outCallsFor(result);
    if (result.transfers) drawDoublePlay(current, 1, true, state.bases, result.moves, calls);
    else draw(state, result, 1, false, current, undefined, calls);
    announceOuts(calls);
    if (get('history').firstElementChild?.dataset.sequence !== String(outcome.record.sequence)) {
      appendHistory(outcome.record);
    }
    if (!practicing && match.isRoutinePitch(outcome.record) && match.canSkipObservation(current)) {
      get('game').dataset.phase = 'routine';
      const notice = get('pitch-notice');
      notice.hidden = false;
      notice.textContent = result.detail;
      get('choices').disabled = true;
      get('execute').hidden = true;
      get('replay-preview').hidden = true;
      get('playback-phase').textContent = '判罚已显示 · 即将进入下一球';
      waitingForNextPitch = true;
      queuePitchAdvance();
      return;
    }
    get('game').dataset.phase = 'outcome';
    if (fieldPlayerRole(state) === 'B') {
      get('field-player').textContent = result.pitchCall === 'fair' ? '界内球 · 等待守备处理' : '本球结束 · 准备打击';
    }
    get('decision-form').hidden = true;
    get('playback-phase').textContent = result.thirdStrikePending ? '活球 · 等待一垒判定'
      : result.stage === '投球前' ? '尚未投球' : '结果已判定';
    get('outcome').hidden = false;
    get('chosen').textContent = '你的选择 · ' + action;
    const steps = narration.resultSteps(result);
    get('outcome-steps').hidden = !steps.length;
    get('outcome-steps').replaceChildren(...steps.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }));
    get('result').textContent = narration.resultExplanation(result, current)
      + (halfEnded ? ' 三出局，半局结束。' : '') + (gameEnded ? ' 比赛结束。' : '');
    get('next-context').hidden = gameEnded || practiceDone;
    if (!gameEnded && !practiceDone) {
      get('next-label').textContent = halfEnded ? '攻防交换' : sameRound ? '本回合下一步' : '下一局面';
      const previewState = readyForDecision(next);
      const decision = match.getDecision(previewState);
      get('next-state').textContent = inningText(next) + ' · 客队 ' + next.away + ' 比 ' + next.home + ' 主队 · '
        + next.outs + ' 出局 · ' + occupiedText(next);
      const nextStory = narration.describe(previewState, decision, identityLabel(previewState));
      const previousRole = match.activeRole(current);
      const nextRole = match.activeRole(next);
      const battingAgain = !halfEnded && result.outs > 0 && nextRole === 'B' && match.batting(next) === next.team;
      const playerUpdate = battingAgain ? '本半局继续，下一打席仍由你打击。 '
        : nextRole !== previousRole ? nextStory.opening + ' ' : '';
      get('next-event').textContent = playerUpdate + nextStory.observation;
    }
    const rulings = result.rulings ?? [];
    get('field-rulings').hidden = !rulings.length;
    get('field-rulings').replaceChildren(...rulings.map(ruling => {
      const item = document.createElement('li');
      const place = ruling.position ?? (ruling.base === 0 ? '本垒' : baseNames[ruling.base - 1]);
      item.className = ruling.safe ? 'ruling-safe' : 'ruling-out';
      item.textContent = place + ' · ' + (ruling.safe === undefined ? ruling.label
        : ruling.safe ? 'SAFE ' + (ruling.label ?? '安全') : 'OUT ' + (ruling.label ?? '出局'));
      return item;
    }));
    get('next').hidden = gameEnded || practiceDone;
    get('retry-practice').hidden = !practiceDone;
    get('retry-practice').disabled = false;
    get('next').disabled = false;
    get('watch-runner').disabled = false;
    get('next').textContent = halfEnded ? '交换攻守' : sameRound ? '继续本回合' : '下一回合';
    const watch = !practicing && !gameEnded && match.getDecision(next).choices.watchRunner;
    get('watch-runner').hidden = !watch;
    if (watch) get('watch-runner').textContent = watch;
    if (gameEnded) get('title').textContent = (state.home > state.away ? '主队' : '客队') + '获胜';
    get('replay-result').hidden = !hasResultAnimation(result);
    get('result-actions').hidden = get('replay-result').hidden && get('next').hidden && get('retry-practice').hidden;
    get('replay-result').disabled = false;
    showPracticeReview(calls);

  }

  function hasResultAnimation(result) {
    return Boolean(result.path || result.pitched || result.support || Object.keys(result.moves ?? {}).length);
  }

  function playResult() {
    const { result, state } = outcome;
    const calls = outCallsFor(result);
    const visibleCalls = progress => calls.filter(call => call.time <= progress);
    announceOuts([]);
    scoreboard(current);
    get('outcome').hidden = true;
    get('result-actions').hidden = true;
    get('decision-form').hidden = true;
    get('game').dataset.phase = 'executing';
    get('playback-phase').textContent = '战术执行中';
    if (result.timeline) {
      animate(2100, progress => {
        const visible = visibleCalls(progress);
        draw(current, result, progress, true, current, undefined, visible, calls);
        announceOuts(visible);
        const events = result.timeline.filter(moment => moment.time <= 7 * progress).map(moment => moment.event);
        const last = events.filter(event => event.type !== 'throw').at(-1);
        if (!last) return;
        const outs = current.outs + visible.length;
        const runs = events.filter(event => event.type === 'safe' && event.base === 0).length;
        const bases = result.throws ? events.reduce((mask, event) =>
          event.type === 'safe' && event.base > 0 ? mask | (1 << (event.base - 1)) : mask, 0) : current.bases;
        const team = match.batting(current);
        scoreboard({ ...current, outs, bases: outs === 3 ? 0 : bases, [team]: current[team] + runs });
        get('playback-phase').textContent = last.type === 'run_nullified' ? '第三出局成立 · 得分无效'
          : last.type === 'plate_touch' ? '三垒跑者先触本垒 · 等待得分判定'
          : last.type === 'safe' ? last.base === 0 ? '三垒跑者已触本垒 · 得分'
            : last.base === 1 ? '打者安全触一垒' : '跑者安全触' + baseNames[last.base - 1]
            : last.kind === 'catch' ? '外野接杀'
              : (last.kind === 'force' ? (baseNames[last.base - 1] ?? '本垒') + '封杀'
                : last.kind === 'tag' ? (last.base === 0 ? '本垒' : baseNames[last.base - 1]) + '触杀' : '打者到一垒前出局')
                + (outs === 3 ? ' · 第三个出局' : '');
      }, showOutcome);
      return;
    }
    if (!result.transfers) {
      const duration = !practicing && match.isRoutinePitch(outcome.record) ? 340 : 1150;
      let lastOuts = 0;
      animate(duration, progress => {
        const visible = visibleCalls(progress);
        draw(current, result, progress, true, current, undefined, visible, calls);
        if (visible.length === lastOuts) return;
        lastOuts = visible.length;
        const call = visible.at(-1);
        scoreboard(visible.length === calls.length ? state : { ...current, outs: call.number });
        announceOuts(visible);
        get('playback-phase').textContent = DiamondOutCalls.text(call);
      }, showOutcome);
      return;
    }
    get('replay-result').disabled = true;
    scoreboard(current);
    let lastOuts = 0;
    let lastBases = current.bases;
    animate(DiamondDoublePlay.duration, progress => {
      const visible = visibleCalls(progress);
      const settled = progress >= DiamondDoublePlay.outTimes[1];
      const safeAtFirst = result.lateDoublePlay && progress >= DiamondDoublePlay.safeAtFirst;
      const bases = settled || safeAtFirst ? state.bases : visible.length ? current.bases & ~1 : current.bases;
      const moment = drawDoublePlay(current, progress, true, bases, result.moves, visible);
      announceOuts(visible);
      if (visible.length !== lastOuts || bases !== lastBases) {
        scoreboard(settled ? state : { ...current, outs: current.outs + visible.length, bases });
        lastOuts = visible.length;
        lastBases = bases;
      }
      get('playback-phase').textContent = moment.label;
    }, showOutcome);
  }

  function appendHistory(record) {
    const { stage, action, detail: summary, outs, bases } = record.display;
    const state = { ...record.after, outs, bases };
    const row = document.createElement('li');
    row.dataset.sequence = String(record.sequence);
    const event = document.createElement('strong');
    event.textContent = '第 ' + record.round + ' 回合 · ' + stage + ' · ' + action;
    const detail = document.createElement('span');
    detail.textContent = summary;
    const gameState = document.createElement('span');
    const throws = record.events.filter(event => event.type === 'throw');
    const ballRoute = throws.length ? [throws[0].from, ...throws.map(event => event.to)]
      .map(position => match.roles[position]).join(' → ') : '';
    gameState.textContent = (ballRoute ? '球路 · ' + ballRoute + '　' : '')
      + state.away + ' 比 ' + state.home + ' · ' + state.outs + ' 出局 · ' + occupiedText(state);
    row.append(event, detail, gameState);
    if (record.replay) {
      const review = document.createElement('button');
      review.type = 'button';
      review.dataset.reviewSequence = record.sequence;
      review.textContent = '换战术复盘';
      row.append(review);
    }
    if (record.events.some(event => event.type === 'pitch' && event.plate)) {
      const location = document.createElement('button');
      location.type = 'button';
      location.dataset.pitchSequence = record.sequence;
      location.textContent = '查看过板点';
      row.append(location);
    }
    get('history').prepend(row);
  }

  function renderReview(target, played, originalLabel) {
    const title = document.createElement('strong');
    title.textContent = originalLabel ?? played.action;
    const result = document.createElement('p');
    result.textContent = narration.resultExplanation(played.result, played.record.before);
    target.replaceChildren(title, result);
    const steps = narration.resultSteps(played.result);
    if (steps.length) {
      const list = document.createElement('ol');
      for (const step of steps) {
        const item = document.createElement('li');
        item.textContent = step;
        list.append(item);
      }
      target.append(list);
    }
    const score = document.createElement('p');
    score.textContent = '本球取得 ' + played.result.outs + ' 出局 · 得 ' + played.result.runs + ' 分 · '
      + (played.halfEnded ? '半局结束' : occupiedText(played.state));
    target.append(score);
  }

  function openReview(event) {
    const button = event.target.closest('button[data-review-sequence], button[data-pitch-sequence]');
    const sequence = Number(button?.dataset.reviewSequence ?? button?.dataset.pitchSequence);
    if (!sequence) return;
    const record = (outcome?.next ?? current).records.find(item => item.sequence === sequence);
    if (button.dataset.pitchSequence) {
      const pitch = record?.events.find(item => item.type === 'pitch' && item.plate);
      if (!pitch) return;
      const dot = get('pitch-review-dot');
      dot.style.left = (50 + pitch.plate.x * 26) + '%';
      dot.style.top = (50 - pitch.plate.y * 26) + '%';
      get('pitch-review-call').textContent = record.display.detail;
      if (get('match-details').open) get('match-details').close();
      get('pitch-review').showModal();
      queuePitchAdvance();
      return;
    }
    const review = match.reviewDecision(record);
    if (!review) return;
    const { state, decision } = review;
    const original = match.reviewDecision(record, record.replay.actionId);
    if (!original?.result) return;
    const menu = get('play-review-action');
    menu.replaceChildren(...Object.entries(decision.choices).filter(([id]) =>
      ![record.replay.actionId, 'revealContact'].includes(id)).map(([id, label]) => new Option(label, id)));
    if (!menu.options.length) return;
    const count = state.count ?? { balls: 0, strikes: 0 };
    get('play-review-context').textContent = [inningText(state), state.outs + ' 出局', occupiedText(state),
      count.balls + ' 坏 ' + count.strikes + ' 好', decision.title].join(' · ');
    renderReview(get('review-original'), original, record.display.action);
    menu.onchange = () => {
      const alternate = match.reviewDecision(record, menu.value);
      if (alternate?.result) renderReview(get('review-alternate'), alternate);
    };
    menu.onchange();
    if (get('match-details').open) get('match-details').close();
    get('play-review').showModal();
    queuePitchAdvance();
  }

  get('history').onclick = openReview;
  get('match-details-content').onclick = openReview;

  function showSaveStatus(message, error = false) {
    const status = get('save-status');
    status.hidden = !message;
    if (status.textContent !== message) status.textContent = message;
    status.dataset.error = error;
    get('open-match-details').textContent = error ? '存档提醒' : '记录与说明';
  }

  function saveMatch() {
    if (!store) return;
    checkpoint = { current, outcome, previousHalf };
    const written = store.write(checkpoint, openedSave.token);
    if (written.status === 'saved') {
      openedSave = { status: 'ready', token: written.token };
      showSaveStatus('比赛已自动保存到此浏览器。');
    } else if (written.status === 'conflict') {
      showSaveStatus('存档已被另一页面更新。当前进度尚未保存，重新打开比赛页可载入已保存的进度。', true);
    } else {
      showSaveStatus('浏览器暂时无法保存比赛。当前进度仍可在本页继续。', true);
    }
  }

  function openGame() {
    cancelPitchAdvance();
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    get('setup').hidden = true;
    get('game').hidden = false;
    get('history').replaceChildren();
    if (compactMatch.matches) window.scrollTo(0, 0);
  }

  get('open-match-details').onclick = () => {
    const selected = get('choices').querySelector('input:checked');
    const choiceDetail = selected && get('choice-note-' + selected.value)?.textContent;
    const sections = [];
    const add = (title, items) => {
      const heading = document.createElement('h3');
      heading.textContent = title;
      sections.push([heading, ...items.filter(Boolean).map(text => {
        const paragraph = document.createElement('p');
        paragraph.textContent = text;
        return paragraph;
      })]);
    };
    add('局面与战术提示', [get('situation').textContent, get('description').textContent, choiceDetail,
      get('save-status').dataset.error === 'true' ? get('save-status').textContent : '']);
    if (!get('outcome').hidden) {
      add('本球结算', [get('result').textContent]);
      const steps = [...get('outcome-steps').children];
      for (let i = 0; i < steps.length; i += 3) add('动作与判罚', steps.slice(i, i + 3).map(step => step.textContent));
    }
    for (const row of get('history').children) {
      const title = document.createElement('h3');
      title.textContent = '比赛记录';
      const list = document.createElement('ol');
      list.className = 'history-page';
      list.append(row.cloneNode(true));
      sections.push([title, list]);
    }
    detailSections = sections;
    showDetailPage(0);
    get('match-details').showModal();
    queuePitchAdvance();
  };

  function begin() {
    current = readyForDecision(selectedMatch());
    originalPracticeResult = undefined;
    outcome = undefined;
    previousHalf = undefined;
    openGame();
    saveMatch();
    showDecision();
    if (quickPlay) window.scrollTo(0, 0);
  }

  function resumeMatch() {
    ({ current, outcome, previousHalf } = checkpoint);
    get('team').value = current.team;
    get('role').value = current.role;
    get('tempo').value = current.tempo ?? 'full';
    openGame();
    for (const record of (outcome?.next ?? current).records) appendHistory(record);
    showDecision(!outcome);
    if (outcome) {
      get('replay-preview').hidden = true;
      showOutcome();
    }
  }

  get('resume-match').onclick = resumeMatch;
  get('retry-practice').onclick = begin;
  get('setup').onsubmit = event => {
    event.preventDefault();
    if (store && (checkpoint && !checkpoint.outcome?.gameEnded || openedSave.status === 'invalid') &&
      !window.confirm('开始新比赛会替换此浏览器的比赛存档。要继续吗？')) return;
    begin();
  };
  function executeDecision(action) {
    if (outcome || frame !== null) return;
    if (!action) return;
    outcome = match.play(current, action);
    if (outcome.revealContact) {
      current = outcome.next;
      outcome = undefined;
      saveMatch();
      showDecision();
      return;
    }
    saveMatch();
    get('execute').disabled = true;
    if (quickPlay) get('choices').disabled = true;
    get('replay-preview').hidden = true;
    playResult();
  }

  get('decision-form').onsubmit = event => {
    event.preventDefault();
    const action = quickPlay ? event.submitter?.value : new FormData(event.currentTarget).get('action');
    executeDecision(action);
  };
  get('decision-form').onchange = () => {
    showChoicePage(choicePage);
    updateExecuteLabel();
  };
  get('replay-preview').onclick = playPreview;
  get('replay-result').onclick = () => {
    if (frame !== null || !outcome || get('game').dataset.phase !== 'outcome' || !hasResultAnimation(outcome.result)) return;
    get('next').disabled = true;
    get('watch-runner').disabled = true;
    get('retry-practice').disabled = true;
    playResult();
  };
  get('compare-first').onclick = () => {
    if (!doublePractice || frame !== null || !outcome?.result.transfers) return;
    originalPracticeResult = outcome;
    outcome = undefined;
    executeDecision('first');
  };
  function advanceOutcome(continueObserving = false) {
    cancelPitchAdvance();
    previousHalf = outcome.halfEnded ? { inning: current.inning, half: current.half } : undefined;
    current = readyForDecision(outcome.next);
    outcome = undefined;
    saveMatch();
    showDecision();
    if (continueObserving && !outcome) {
      const decision = match.getDecision(current);
      if (decision.type === 'pitchDelivery' && Object.keys(decision.choices).length === 1 && decision.choices.auto) {
        executeDecision('auto');
      }
    }
  }

  function cancelPitchAdvance() {
    clearTimeout(pitchAdvanceTimer);
    waitingForNextPitch = false;
  }

  function queuePitchAdvance() {
    clearTimeout(pitchAdvanceTimer);
    const canAdvance = () => waitingForNextPitch && !document.hidden && !document.querySelector('dialog[open]');
    if (canAdvance()) {
      pitchAdvanceTimer = setTimeout(() => {
        if (canAdvance()) advanceOutcome(true);
      }, 650);
    }
  }

  for (const id of ['match-details', 'play-review', 'pitch-review']) {
    get(id).addEventListener('close', queuePitchAdvance);
  }
  document.addEventListener('visibilitychange', queuePitchAdvance);
  window.addEventListener('pagehide', () => clearTimeout(pitchAdvanceTimer));
  window.addEventListener('pageshow', event => {
    if (event.persisted) queuePitchAdvance();
  });
  get('next').onclick = () => advanceOutcome();
  get('watch-runner').onclick = () => {
    const watched = match.play(outcome.next, 'watchRunner');
    appendHistory(watched.record);
    current = watched.next;
    outcome = undefined;
    previousHalf = undefined;
    saveMatch();
    showDecision();
  };
  get('change-situation').onclick = get('restart').onclick = () => {
    cancelPitchAdvance();
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    outcome = undefined;
    get('game').hidden = true;
    get('side-change').hidden = true;
    get('setup').hidden = false;
    showSetupStatus();
    get('role').focus();
  };

  if (quickPlay) {
    begin();
  } else if (checkpoint) {
    showSaveStatus('已恢复此浏览器的比赛存档。');
    resumeMatch();
  } else if (openedSave?.status === 'invalid') {
    showSaveStatus('无法读取此浏览器的比赛存档。可以开始新比赛。', true);
    showSetupStatus();
  } else if (openedSave?.status === 'unavailable') {
    showSaveStatus('浏览器暂时无法读取或保存比赛。', true);
  }
})();
