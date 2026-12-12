(() => {
  if (!new URLSearchParams(location.search).has('guided')) return;
  document.body.classList.add('guided-page');
  document.getElementById('practice-menu').hidden = true;
  document.getElementById('guided-practice').hidden = false;
  const sim = DiamondSimulation;
  const byId = id => document.getElementById(id);
  const ctx = byId('field').getContext('2d');
  const launches = { touch: '首次触球即启动', caught: '等完成接杀再启动' };
  const runners = { hold: '留在二垒', wait: '传球通过中继后再启动', press: '先抢三垒，吸引转传' };
  const defenses = { auto: '看跑者动作，决定是否截球', home: '让球通过，继续处理本垒', third: '截球，准备转传三垒' };
  const roles = { R2: '二垒跑者', R3: '三垒跑者', '2B': '中继守备员' };
  const history = new Map();
  let role = byId('role').value, started = false;
  let launch, runner, defense, assignment;
  let play, time = 0, limit;
  let frame = null, lastTick = null, lastEventKey = '';

  function rebuild() {
    play = sim.build(launch ?? 'touch', runner ?? 'press', defense ?? 'auto', assignment);
    limit = !launch ? sim.checkpoints[0].time : !runner ? sim.checkpoints[1].time : play.end;
    byId('seek').max = limit;
  }

  function polygon(points, color) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    points.slice(1).forEach(point => ctx.lineTo(...point));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function circle(x, y, radius, color, border) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function runnerDirection(id, departure) {
    if (time <= departure) return;
    const path = play.paths[id];
    const next = path.find(frame => frame[0] > time);
    if (!next) return;
    const [, x, y] = next;
    const [fromX, fromY] = sim.pointAt(path, time);
    if (Math.hypot(x - fromX, y - fromY) >= 32) {
      DiamondFieldArrows.draw(ctx, [[fromX, fromY], [x, y]], 'runner');
    }
  }

  function drawField(state) {
    const { home, first, second, third } = sim.points;
    ctx.fillStyle = '#14251f';
    ctx.fillRect(0, 0, 720, 540);
    ctx.beginPath();
    ctx.moveTo(...home);
    ctx.lineTo(37, 163);
    ctx.quadraticCurveTo(360, -124, 683, 163);
    ctx.closePath();
    ctx.fillStyle = '#2b5b43';
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let x = 22; x < 720; x += 88) {
      ctx.fillStyle = '#ffffff09';
      ctx.fillRect(x, 0, 44, 540);
    }
    ctx.restore();
    polygon([home, first, second, third], '#b18d62');
    polygon([[360, 454], [469, 350], [360, 245], [251, 350]], '#467d55');
    circle(360, 363, 25, '#b18d62');
    ctx.strokeStyle = '#f5edca';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(37, 163);
    ctx.lineTo(...home);
    ctx.lineTo(683, 163);
    ctx.stroke();
    for (const base of ['home', 'first', 'second', 'third']) {
      const [x, y] = sim.points[base];
      polygon([[x - 15, y], [x, y - 15], [x + 15, y], [x, y + 15]], '#172922');
      polygon([[x - 12, y], [x, y - 12], [x + 12, y], [x, y + 12]],
        state.occupied[base] ? '#ffd34e' : '#fff9e6');
    }

    DiamondFieldArrows.draw(ctx, play.paths.ball.slice(0, 4).map(([, x, y]) => [x, y]), 'hit');
    if (time >= play.throwStart && time < play.end) {
      const stations = play.paths.ball.slice(6).map(([, x, y]) => [x, y]);
      const last = time < play.cutoff ? 2 : stations.length;
      DiamondFieldArrows.draw(ctx, stations.slice(0, last), 'throw');
    }
    if (state.outs < 3) {
      runnerDirection('R2', play.secondDeparture);
      runnerDirection('R3', play.thirdDeparture);
    }

    const actors = [];
    for (const [id] of sim.start) {
      if (id === 'ball' || (id === 'B' && time >= 2960) || (id === 'R3' && time > play.plate + 220)
        || (id === 'R2' && play.thirdOut && time > play.thirdOut.time + 180)) continue;
      const path = play.paths[id];
      const point = sim.pointAt(path, time);
      const next = sim.pointAt(path, time + 100);
      const moving = Math.hypot(next[0] - point[0], next[1] - point[1]) > .4;
      const runner = id === 'B' || id === 'R2' || id === 'R3';
      const slide = id === 'R2' && play.thirdOut ? Math.min(1, Math.max(0, (time - play.thirdOut.time + 280) / 280)) : 0;
      const tag = id === '3B' && play.thirdOut && Math.abs(time - play.thirdOut.time) < 280;
      const catching = id === 'RF' && time >= 2030 && time < 3160;
      const throwing = id === 'RF' && Math.abs(time - play.throwStart) < 380;
      const relaying = id === '2B' && play.thirdOut && Math.abs(time - play.cutoff - 340) < 300;
      const receiving = id === '2B' && Math.abs(time - play.cutoff) < 230;
      const pose = throwing || relaying ? 'throw' : tag ? 'tag' : catching || receiving ? 'receive'
        : slide ? 'slide' : moving ? 'run' : id === 'C' ? 'catch' : 'ready';
      actors.push({ id, point, pose, runner, slide, projected: true, selected: id === role,
        toward: throwing ? sim.pointAt(play.paths.ball, play.cutoff) : relaying || tag ? third : catching ? home : moving ? next : sim.points.second,
        phase: throwing ? Math.min(1, (time - play.throwStart + 380) / 380)
          : relaying ? Math.min(1, (time - play.cutoff - 40) / 300) : time / 1400 });
    }
    actors.sort((a, b) => a.point[1] - b.point[1]);
    for (const actor of actors) DiamondMatchField.player(ctx, actor.point, actor);
    const caught = time >= 2960 && time < play.throwStart && actors.find(actor => actor.id === 'RF');
    const ball = caught ? DiamondMatchField.bodyPoint(caught, 'glove') : sim.pointAt(play.paths.ball, time);
    DiamondMatchField.ballAt(ctx, ball);
    const player = actors.find(actor => actor.selected);
    if (player) DiamondMatchField.playerMarker(ctx, player);
    for (const event of play.events) {
      if (!event.out || time < event.time) continue;
      const point = sim.pointAt(play.paths[event.out.actor], event.time);
      DiamondOutCalls.draw(ctx, point, DiamondOutCalls.text(event.out));
    }
  }

  function options(name, caption, values) {
    const group = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = caption;
    group.append(legend);
    Object.entries(values).forEach(([key, caption], index) => {
      const label = document.createElement('label');
      label.className = 'choice';
      const radio = document.createElement('input');
      Object.assign(radio, { type: 'radio', name, value: key, checked: index === 0 });
      label.append(radio, caption);
      group.append(label);
    });
    return group;
  }

  function decision(stage) {
    const key = stage + '/' + role;
    if (byId('stage').dataset.key === key) return;
    byId('stage').dataset.key = key;
    byId('stage').dataset.phase = stage;
    const coaching = sim.support[role];
    const roleName = coaching?.name ?? roles[role];
    const copy = {
      ready: ['开球前', '观察全场轮转', '点击播放，或使用「下一事件」逐步查看。开球后会锁定身份。'],
      touch: role === 'R3'
        ? ['决策', '什么时候冲本垒？', '守备员刚碰到球，球弹起。你已踩住三垒。']
        : coaching
          ? ['决策', coaching.question, '右外野手首次触球。选择后，观察你的行动如何配合队友。']
          : ['观察', '守备员首次触球', '三垒跑者已踩住原垒，由系统控制他在首次触球时启动。'],
      live: ['推演进行中', '观察接杀与传球', '按「下一事件」可以逐个查看判罚和跑垒动作。'],
      relay: {
        R2: ['决策', '要不要进三垒？', '球快到中继了。决定是留垒、等球通过，还是抢先启动。'],
        R3: ['观察', '队友与中继员的对抗', '继续观察本垒方向。系统会让二垒跑者抢三垒，中继员按局面处理。'],
        '2B': ['决策', '让球通过，还是截球？', '二垒跑者准备抢三垒。决定传球继续向本垒，还是拦下并转传。']
      }[role] ?? ['观察', '传球进入内野', '其他球员继续执行各自的任务。用回合记录查看你刚才的选择和结果。'],
      ending: ['战术已执行', '观察这一球的结果', '记分板和时间轴会随触垒、触杀及判罚同步更新。'],
      complete: ['回合复盘', '换一个选择再跑一次', '从相同的比赛条件重跑，对照分支结果。']
    };
    const [label, title, desc] = copy[stage];
    byId('stage').textContent = '你是' + roleName + ' · ' + label;
    byId('decision-title').textContent = title;
    byId('decision-description').textContent = desc;
    byId('choices').replaceChildren();
    if (stage === 'touch' && role === 'R3') byId('choices').append(options('launch', '启动时机', launches));
    if (stage === 'touch' && coaching) byId('choices').append(options('assignment', '我的行动', coaching.choices));
    if (stage === 'relay' && role === 'R2') byId('choices').append(options('runner', '跑垒动作', runners));
    if (stage === 'relay' && role === '2B') byId('choices').append(options('defense', '传球指令', defenses));
    byId('continue').textContent = label === '观察' ? '继续观察' : '确认战术并继续';
    byId('continue').hidden = stage !== 'touch' && stage !== 'relay';
    byId('replay').hidden = stage !== 'complete';
    byId('redo-touch').hidden = role !== 'R3' && !coaching;
    byId('redo-relay').hidden = !byId('redo-touch').hidden;
  }

  function renderEvents() {
    const seen = play.events.filter(event => event.time <= time);
    const key = JSON.stringify(seen);
    if (key === lastEventKey) return;
    lastEventKey = key;
    byId('event-field').textContent = seen.at(-1)?.detail ?? '';
    byId('events').replaceChildren(...seen.map(event => {
      const item = document.createElement('li');
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = (event.time / 1000).toFixed(2) + ' 秒 · ' + event.label;
      button.title = event.detail;
      button.onclick = () => seek(event.time);
      item.append(button);
      return item;
    }));
  }

  function recordResult(state) {
    const key = [role, launch, runner, defense, assignment?.action].join('/');
    if (history.has(key)) return;
    const coaching = sim.support[role];
    const action = coaching ? coaching.choices[assignment.action] : launches[launch] + '／' + runners[runner] + '／' + defenses[defense];
    history.set(key, (coaching?.name ?? roles[role]) + ' · ' + action
      + ' · ' + state.runs + ' 分，' + state.outs + ' 出局');
    byId('comparison').replaceChildren(...Array.from(history.values(), result => {
      const item = document.createElement('li');
      item.textContent = result;
      return item;
    }));
  }

  function render() {
    const state = sim.snapshot(play, time);
    byId('role').disabled = started;
    byId('new-round').hidden = !started;
    byId('outs').textContent = state.outs;
    byId('runs').textContent = state.runs;
    byId('away-score').textContent = state.score.away;
    byId('home-score').textContent = state.score.home;
    byId('inning').textContent = '第 ' + sim.match.inning + ' 局' + sim.match.half;
    const labels = { first: '一垒', second: '二垒', third: '三垒' };
    const bases = Object.keys(labels).filter(base => state.occupied[base]).map(base => labels[base]);
    const summary = bases.length ? bases.join('、') + '有人' : '垒上无人';
    byId('bases').textContent = summary;
    byId('base-map').setAttribute('aria-label', summary);
    for (const icon of byId('base-map').children) icon.dataset.occupied = state.occupied[icon.dataset.base];
    [...byId('out-lights').children].forEach((light, index) => light.classList.toggle('lit', index < state.outs));
    byId('ball-state').textContent = state.ball;
    byId('seek').value = time;
    byId('time').textContent = (time / 1000).toFixed(2) + ' 秒';
    const atLimit = time >= limit;
    byId('play').disabled = atLimit;
    byId('step').disabled = atLimit;
    byId('play').textContent = frame === null ? '播放' : '暂停';
    decision(!launch ? (atLimit ? 'touch' : 'ready')
      : !runner ? (atLimit ? 'relay' : 'live') : (atLimit ? 'complete' : 'ending'));
    if (runner && atLimit) recordResult(state);
    renderEvents();
    drawField(state);
  }

  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    lastTick = null;
  }

  function tick(stamp) {
    const elapsed = lastTick === null ? 0 : stamp - lastTick;
    lastTick = stamp;
    time = Math.min(limit, time + elapsed * Number(byId('speed').value));
    if (time >= limit) pause();
    else frame = requestAnimationFrame(tick);
    render();
  }

  function playFromHere() {
    started = true;
    if (time < limit && frame === null) frame = requestAnimationFrame(tick);
    render();
  }

  function seek(target) {
    pause();
    if (target > 0) started = true;
    time = Math.min(target, limit);
    render();
  }

  byId('open-guided-record').onclick = () => {
    pause();
    render();
    byId('guided-record').showModal();
  };
  byId('play').onclick = () => {
    if (frame === null) playFromHere();
    else {
      pause();
      render();
    }
  };
  byId('step').onclick = () => seek(play.events.find(event => event.time > time)?.time ?? limit);
  byId('seek').oninput = event => seek(Number(event.target.value));
  byId('continue').onclick = () => {
    const selected = name => document.querySelector('input[name="' + name + '"]:checked').value;
    if (!launch) {
      launch = role === 'R3' ? selected('launch') : 'touch';
      if (sim.support[role]) assignment = { role, action: selected('assignment') };
    }
    else {
      runner = role === 'R2' ? selected('runner') : 'press';
      defense = role === '2B' ? selected('defense') : 'auto';
    }
    rebuild();
    playFromHere();
  };
  function redo(fromTouch) {
    if (fromTouch) {
      launch = undefined;
      assignment = undefined;
    }
    runner = undefined;
    defense = undefined;
    rebuild();
    seek(limit);
  }
  byId('redo-touch').onclick = () => redo(true);
  byId('redo-relay').onclick = () => redo(false);
  byId('role').onchange = event => {
    if (started) return;
    role = event.target.value;
    render();
  };
  byId('new-round').onclick = () => {
    launch = undefined;
    runner = undefined;
    defense = undefined;
    assignment = undefined;
    started = false;
    rebuild();
    seek(0);
    byId('role').focus();
  };
  rebuild();
  render();
})();
