/* The simulation uses fixed times so replaying a choice reproduces the same play. */
const DiamondSimulation = (() => {
  const core = typeof module === 'undefined' ? DiamondCore : require('./simulation-core.js');
  const points = {
    home: [360, 479], first: [494, 350], second: [360, 220], third: [226, 350],
    catch: [587, 122], relay: [463, 291], tag: [247, 328]
  };
  const match = { inning: 2, half: '上半', away: 0, home: 2 };
  const { home, first, second, third, catch: catchPoint, relay, tag } = points;
  const start = [
    ['P', 360, 363], ['C', 360, 507], ['1B', 524, 326],
    ['2B', 427, 245], ['3B', 196, 323], ['SS', 291, 243],
    ['LF', 155, 139], ['CF', 360, 89], ['RF', 549, 159],
    ['B', 387, 476], ['R2', 374, 217], ['R3', 208, 362], ['ball', 372, 472]
  ];
  const checkpoints = [{ time: 2300, label: '首次触球' }, { time: 4850, label: '中继决策' }];
  const support = {
    P: {
      name: '投手', question: '传本垒时，你从哪里补防？',
      choices: { plate: '绕到本垒后方补防', mound: '留在投手丘观察' },
      text: {
        plate: '投手移到本垒后方，准备处理漏接或偏离本垒的传球。',
        mound: '投手留在投手丘，本垒后方缺少补防。'
      },
      path: { mound: [[3150, 360, 363]] }
    },
    C: {
      name: '捕手', question: '准备在什么位置接本垒传球？',
      choices: { signal: '到本垒侧方观察跑者并给中继指令', deep: '先退到本垒后方等球' },
      text: {
        signal: '捕手在本垒侧方观察三垒跑者，并向中继提供传球目标。',
        deep: '捕手起初离接球点较远，随后回到本垒旁准备接球。'
      },
      path: { deep: [[3140, 358, 524]] }
    },
    '1B': {
      name: '一垒手', question: '二、三垒跑者都可能启动，你补哪里？',
      choices: { stay: '保持右侧位置，观察传球', trail: '向本垒方向移动，准备补防偏传' },
      text: {
        stay: '一垒手保持右侧站位，观察球和打者跑垒员。',
        trail: '一垒手向本垒传球路线靠拢，准备处理右侧偏传。'
      },
      path: { trail: [[4530, 468, 430]] }
    },
    '3B': {
      name: '三垒手', question: '二垒跑者可能抢三垒，该怎么站？',
      choices: { base: '提前到三垒附近准备接球触杀', late: '继续观察本垒方向，稍后再补三垒' },
      text: {
        base: '三垒手提前就位，可以观察跑者进垒路线并准备接球。',
        late: '三垒手晚到垒包附近，减少了布置接球和触杀的时间。'
      },
      path: { late: [[4740, 196, 323], [6340, ...third]] }
    },
    SS: {
      name: '游击手', question: '二垒手去做中继，你负责哪里？',
      choices: { cover: '补二垒，监视二垒跑者', follow: '朝右侧跟随中继员' },
      text: {
        cover: '游击手补到二垒附近，守备仍能照看二垒跑者。',
        follow: '游击手和二垒手靠近同一区域，二垒附近出现守备空当。'
      },
      path: { follow: [[3400, 429, 274], [7030, 404, 245]] }
    },
    LF: {
      name: '左外野手', question: '球在右外野，你从哪里提供支持？',
      choices: { backup: '朝三垒后方靠近，准备补防转传', stay: '留在左外野原位' },
      text: {
        backup: '左外野手向三垒后方靠近，准备处理转传漏球。',
        stay: '左外野手留在深处，转传三垒若出现漏球，需要更长时间才能赶到。'
      },
      path: { stay: [[4800, 155, 139]] }
    },
    CF: {
      name: '中外野手', question: '右外野手碰到球但还没接稳，你往哪儿走？',
      choices: { backup: '从中外野向右外野补防', stay: '留在中外野原位' },
      text: {
        backup: '中外野手靠近右外野，万一球落地，可以缩短补救距离。',
        stay: '中外野手留在原地，右外野手若漏接，附近少一个接应点。'
      },
      path: { stay: [[3230, 360, 89]] }
    },
    RF: {
      name: '右外野手', question: '球弹出手套，接稳后要怎样准备回传？',
      choices: { line: '先接稳，再对准本垒方向的中继', square: '先接稳，再停一下确认中继位置' },
      text: {
        line: '右外野手接稳后，很快对准中继完成回传。',
        square: '右外野手接稳后多花时间确认中继，球较晚到达中继位置。'
      },
      path: { square: [[2300, ...catchPoint], [3040, 584, 125], [4410, ...catchPoint]] }
    },
    B: {
      name: '打者', question: '飞球还没接稳，你怎么处理跑垒？',
      choices: { run: '继续跑向一垒，等接杀成立后离场', watch: '减速观察，等接稳再作决定' },
      text: {
        run: '打者继续往一垒跑。接杀成立后离场，若球落地也保留了跑垒所需的提前量。',
        watch: '打者减速等球。这个分支仍然接杀，若球突然漏接，减速会损失跑垒时间。'
      },
      path: { watch: [[2960, 476, 367]] }
    }
  };
  const pointAt = (frames, time) => {
    const next = frames.findIndex(frame => frame[0] > time);
    if (next < 0) return frames.at(-1).slice(1);
    const [a, x, y] = frames[next - 1];
    const [b, targetX, targetY] = frames[next];
    const progress = (time - a) / (b - a);
    return [x + (targetX - x) * progress, y + (targetY - y) * progress];
  };

  const countRun = core.canScoreRun;

  function build(launch, run, defense, assignment) {
    const role = assignment?.role;
    const action = assignment?.action;
    const coaching = support[role];
    const laterThrow = role === 'RF' && action === 'square' ? 340 : 0;
    const throwStart = 4070 + laterThrow;
    const cutoff = 5300 + laterThrow;
    const plate = launch === 'touch' ? 6620 : 7310;
    const thirdDeparture = launch === 'touch' ? 2300 : 2960;
    const redirect = defense === 'third' || (defense === 'auto' && run === 'press');
    const thrownToThird = redirect && run === 'press';
    const thirdOut = thrownToThird && !laterThrow ? { kind: 'tag', time: 6940 } : null;
    const safeAdvance = run === 'wait' && !redirect;
    const secondDeparture = run === 'press' ? 4920 : safeAdvance ? 5380 : Infinity;
    const runCounts = countRun(plate, thirdOut);
    const paths = Object.fromEntries(start.map(([id, x, y]) => [id, [[0, x, y]]]));
    function move(id, ...frames) { paths[id].push(...frames); }

    move('P', [3150, 326, 433], [5540, 311, 497]);
    move('C', [4350, 361, 490]);
    move('1B', [3500, 498, 342]);
    move('2B', [4550, ...relay]);
    move('3B', [3600, ...third], [6900, ...(thrownToThird ? tag : third)]);
    move('SS', [3400, 350, 236], [7030, 330, 259]);
    move('LF', [4800, 177, 282]);
    move('CF', [3230, 543, 149]);
    move('RF', [2300, ...catchPoint], [3040, 584, 125], [4000, ...catchPoint]);
    move('B', [2960, ...first]);
    move('R3', [1800, ...third], [thirdDeparture, ...third], [plate, ...home]);
    move('R2', [1750, ...second], [run === 'press' ? 4920 : 5380, ...second]);
    if (run === 'press') move('R2', [6940, ...tag], ...(thirdOut ? [] : [[thrownToThird ? 7160 : 7360, ...third]]));
    if (safeAdvance) move('R2', [7610, ...third]);
    move('ball', [760, 436, 260], [1430, 514, 130], [2300, ...catchPoint],
      [2520, 592, 105], [2960, ...catchPoint], [throwStart, ...catchPoint], [cutoff, ...relay]);
    if (thirdOut) move('ball', [5640, ...relay], [6900, ...tag]);
    else if (thrownToThird) move('ball', [5640 + laterThrow, ...relay], [6900 + laterThrow, ...third]);
    else if (!redirect) move('ball', [6460, 396, 490]);
    if (coaching?.path[action]) {
      const decisionTime = checkpoints[0].time;
      const position = pointAt(paths[role], decisionTime);
      if (role === 'C') paths.C.splice(1, 0, ...coaching.path[action]);
      else if (role === '3B') paths['3B'].splice(1, 1, ...coaching.path[action]);
      else paths[role].splice(1, paths[role].length, ...coaching.path[action]);
      // Preserve the approach to the decision point when replaying an alternative.
      paths[role].splice(1, 0, [decisionTime, ...position]);
      if (paths[role][2][0] === decisionTime) paths[role].splice(2, 1);
    }
    if (thrownToThird && !thirdOut) {
      paths['3B'].at(-1).splice(1, 2, ...third);
    }

    const events = [
      { time: 0, label: '击球', detail: '右外野深远高飞球，守备开始轮转。' },
      { time: 2300, label: '首次触球', detail: '三垒跑者已踩住原垒，此刻可以合法启动。' },
      { time: 2960, out: { actor: 'RF', label: '接杀', number: 2 }, label: '完成接杀', detail: '右外野手控制住球，打者成为第二个出局。' },
      { time: throwStart, label: '外野传球', detail: '右外野手沿中继线路向本垒传球。' },
      { time: 4850, label: '中继决策', detail: '球即将到达中继。观察二垒跑者和本垒方向。' },
      { time: cutoff, label: redirect ? '中继截球' : '传球通过中继',
        detail: thrownToThird ? '二垒跑者已经启动，中继将球转传三垒。' : redirect ? '二垒跑者未抢跑，中继持球。' : '传球继续向捕手，二垒跑者可判断空当。' }
    ];
    if (coaching?.text[action]) {
      events.push({ time: 2360, label: coaching.name + '的选择', detail: coaching.text[action] });
    }
    // The pass pulls the catcher away from the plate in the scripted scenario.
    if (!redirect) {
      move('C', [5850, 361, 490], [6460, 396, 490]);
      events.push({ time: 6460, label: '捕手接球', detail: '传球偏离本垒，捕手接球时未能及时触杀跑者。' });
    }
    if (thirdOut) events.push({ time: thirdOut.time, out: { actor: 'R2', label: '触杀', number: 3 }, label: '三垒触杀', detail: '二垒跑者被触杀，形成第三个出局，结束半局。' });
    if (runCounts) events.push({ time: plate, label: '跑者踩本垒', detail: thirdOut ? '先踩本垒，后发生非封杀第三出局，得分有效。' : '跑者安全踩本垒，得一分。' });
    if (!runCounts) events.push({ time: thirdOut.time, label: '得分判定', detail: '第三出局发生时，三垒跑者还没踩本垒，本分不计。' });
    const arrival = safeAdvance ? 7610 : run === 'press' ? (thrownToThird ? 7160 : 7360) : Infinity;
    if (!thirdOut && Number.isFinite(arrival)) {
      events.push({ time: arrival, label: '二垒跑者到三垒',
        detail: thrownToThird ? '二垒跑者先到三垒，转传随后才到。' : '传球继续向本垒，跑者安全到达三垒。' });
    }
    events.sort((a, b) => a.time - b.time);
    const end = thirdOut?.time ?? 7850;
    return { paths, events, end, runCounts, thirdOut, plate, arrival, throwStart, cutoff, secondDeparture, thirdDeparture };
  }

  function snapshot(play, time) {
    const ended = !!play.thirdOut && time >= play.thirdOut.time;
    const scored = play.runCounts && time >= play.plate;
    const advanced = !ended && time >= play.arrival;
    const occupied = {
      first: false,
      second: !ended && time <= play.secondDeparture,
      third: !ended && (time <= play.thirdDeparture || advanced)
    };
    return {
      outs: ended ? 3 : time >= 2960 ? 2 : 1,
      runs: Number(scored),
      score: { away: match.away + Number(scored), home: match.home },
      occupied,
      bases: ended ? '半局结束' : advanced ? '三垒有人' : scored ? '二垒跑者仍在场' : '二、三垒跑者仍在场',
      ball: ended ? '半局结束' : time >= play.end ? '回合结束' : '活球'
    };
  }

  return { points, match, start, checkpoints, support, pointAt, countRun, build, snapshot };
})();

if (typeof module !== 'undefined') module.exports = DiamondSimulation;
