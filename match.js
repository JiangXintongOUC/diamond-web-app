/* The match advances one scripted play at a time. Bases use bits 1, 2 and 4. */
const DiamondMatch = (() => {
  const core = typeof module === 'undefined' ? DiamondCore : require('./simulation-core.js');
  const roles = {
    coach: '总教练', B: '打者', R1: '一垒跑者', R2: '二垒跑者', R3: '三垒跑者',
    P: '投手', C: '捕手', '1B': '一垒手', '2B': '二垒手',
    '3B': '三垒手', SS: '游击手', LF: '左外野手', CF: '中外野手', RF: '右外野手'
  };
  const offense = new Set(['B', 'R1', 'R2', 'R3']);
  const baseNames = ['本垒', '一垒', '二垒', '三垒'];
  const infield = ['SS', '2B', '3B'];
  const outfield = ['CF', 'LF', 'RF'];
  const hits = { hitLeft: 'LF', hitCenter: 'CF', hitRight: 'RF' };
  const hitLabels = { hitLeft: '尝试打向左外野', hitCenter: '尝试打向中外野', hitRight: '尝试打向右外野' };
  const swingDirections = { hitLeft: 'left', hitCenter: 'center', hitRight: 'right' };
  const pitchTargets = { aimMiddle: 'middle', aimInside: 'inside', aimOutside: 'outside', aimLow: 'low' };
  const runnerEvents = new Set(['pickoff', 'steal', 'stealThird', 'pairedSteal']);
  const pitchEvents = new Set(['ball', 'strike', 'foul', 'hitByPitch', 'uncaughtStrike']);
  const zones = { P: '投手', SS: '游击', '2B': '二垒手', '3B': '三垒手', LF: '左外野', CF: '中外野', RF: '右外野' };
  const observe = '不下达战术，观察队友和对手';
  const fieldingCases = [...core.emptyBaseDrills, ...core.firstBaseDrills, ...core.secondBaseDrills, ...core.thirdBaseDrills,
    ...core.firstSecondDrills, ...core.firstThirdDrills, ...core.secondThirdDrills, ...core.loadedBaseDrills];
  const fieldingDecisionEvents = ['fly', 'retouchFly', 'relayHome', 'steal', 'tagUpThird', 'groundPlate',
    'timePlay', 'forceThirdGround', 'infieldFly', 'firstThirdSteal', 'coordinatedFly', 'loadedGround', 'loadedSingle'];
  const coverage = {
    coverFirst: { place: '一垒', label: '补一垒接应传球', point: 'first',
      goal: '给持球队友一个可用的一垒传球目标。', risk: '如果传球转向别处，仍需留意其他垒包的变化。' },
    coverSecond: { place: '二垒', label: '补二垒，接应回传', point: 'second',
      goal: '给回传提供接球点，留意跑者是否继续进二垒。', risk: '如果传球转向其他垒包，继续观察跑者位置。' },
    coverThird: { place: '三垒', label: '补三垒，准备接球触杀', point: 'third',
      goal: '接应转传，限制跑者尝试进三垒。', risk: '离开原站位后，其他队友要照看你原先负责的区域。' },
    coverHome: { place: '本垒', label: '守住本垒，准备接球', point: 'home',
      goal: '为回传提供接球目标，控制跑者得分。', risk: '传球转向其他垒包时，要继续观察跑者位置。' },
    relay: { place: '内野中继点', label: '移到传球线路上接应中继', point: 'relay',
      goal: '缩短外野回传至内野的距离。', risk: '补中继时，需要队友照看附近垒包。' },
    backFirst: { place: '一垒后方', label: '到一垒后方补防漏传', point: 'backFirst',
      goal: '传球偏离一垒时，可以尽快挡住球。', risk: '你负责第二道防线，接球踩垒仍由先到的队友完成。' },
    backSecond: { place: '二垒后方', label: '到二垒后方补防漏传', point: 'backSecond',
      goal: '防止二垒漏接后跑者继续推进。', risk: '这次站位优先防漏球，一般由队友贴近垒包接第一传。' },
    backThird: { place: '三垒后方', label: '到三垒后方补防漏传', point: 'backThird',
      goal: '转传三垒漏接时，能及时拦球。', risk: '如果球始终走二垒路线，你离主要接球点会更远。' },
    backHome: { place: '本垒后方', label: '到本垒后方补防漏传', point: 'backHome',
      goal: '捕手没接到回传时，及时阻止球滚远。', risk: '这一位置主要负责补漏，无法先处理其他垒包。' }
  };
  const { fieldingAssignments: duties, receivingDefender, baseOccupied: occupied, canSteal, availableTactics } = core;
  const scenarios = {
    sacrifice: { title: '右外野高飞球', description: '深远高飞球可能被接杀。三垒跑者准备冲本垒，中继守备员还要观察二垒。' },
    single: { title: '中外野落点', description: '来球可以打向中外野空当。根据垒况，进攻方可以争取上垒或计划额外进垒。' },
    twoOut: { title: '两出局争取打点', description: '三垒跑者准备随击球启动。击球落地能争取一分，但接杀会直接结束半局。' }
  };

  const drillEvents = { 0: core.emptyBaseEvents, 1: core.firstBaseEvents, 2: core.secondBaseEvents, 3: core.firstSecondEvents,
    4: core.thirdBaseEvents, 5: core.firstThirdEvents, 6: core.secondThirdEvents, 7: core.loadedBaseEvents };

  function start(role, team, opening, selectedEvent) {
    const fromExercise = opening === 'exercise';
    const initial = {
      ...core.createGame({ inning: fromExercise ? 2 : 1, outs: fromExercise ? 1 : 0,
        bases: fromExercise ? 6 : 0, home: fromExercise ? 2 : 0 }),
      role, team, running: null, playerBase: null, contactReady: false, startingFielder: null, records: []
    };
    const drill = fieldingCases.find(item => item.id === opening);
    if (!drill) return initial;
    const choices = drillEvents[drill.bases];
    const event = drill.event && choices[Object.hasOwn(choices, selectedEvent) && core.fieldingEventAllowed(selectedEvent, drill.outs)
      ? selectedEvent : drill.event];
    const runnerPractice = drill.bases === 6 && ['R2', 'R3'].includes(role);
    return { ...initial, role: runnerPractice ? role : drill.role, team: runnerPractice ? 'away' : 'home',
      outs: drill.outs, bases: drill.bases, round: 2,
      contactReady: event?.kind !== 'pickoff', startingFielder: event?.fielder ?? drill.fielder,
      ...(event?.kind === 'pickoff' ? { running: { base: 1, phase: 'lead' } } : {}),
      fieldingEvent: event?.kind, fieldingBallCaught: event?.caught, coordination: event?.coordination,
      loadedLateForce: event === core.loadedBaseEvents.loadedLateForce,
      count: { balls: drill.balls, strikes: drill.strikes } };
  }

  function startMatch(role, team, seed = Math.floor(Math.random() * 0x100000000)) {
    return prepareMatchEvent({ ...start(role, team, 'first'), eventSeed: seed, pitchMode: true });
  }

  function pitchRead(state) {
    if (!state.pitchMode || !Object.hasOwn(getDecision(state).choices, 'takePitch') || batting(state) !== state.team) return null;
    const { plate } = core.resolveDelivery(state.eventSeed, state.count, { approach: 'take' });
    return { x: Math.round(plate.x * 1.4) / 2, y: Math.round(plate.y * 1.4) / 2 };
  }

  function canSkipObservation(state, decision = getDecision(state)) {
    return !state.complete && ['pitchDelivery', 'scheduledPitch'].includes(decision.type) &&
      Object.keys(decision.choices).length === 1 && Object.hasOwn(decision.choices, 'auto');
  }

  function reviewDecision(record, actionId) {
    if (!record?.replay?.state) return null;
    const state = { ...record.replay.state, records: [] };
    const decision = getDecision(state);
    if (!actionId) return { state, decision };
    if (!Object.hasOwn(decision.choices, actionId) || actionId === 'revealContact') return null;
    return play(state, actionId);
  }

  function controlsDelivery(state) {
    const attacking = batting(state) === state.team;
    return activeRole(state) === 'coach' || activeRole(state) === (attacking ? 'B' : 'P');
  }

  function prepareMatchEvent(state, allowRunnerEvent = true) {
    if (state.eventSeed === undefined || state.running || state.pitchFollowup || state.thirdStrikePending || state.complete) return state;
    const event = core.scheduleMatchEvent(state, state.eventSeed, allowRunnerEvent && !(state.pitchMode && controlsDelivery(state)));
    if (!event) return state;
    return applyMatchEvent(state, event);
  }

  function applyMatchEvent(state, event) {
    const sample = core.fieldingEvents[event.id];
    const fielder = event.fielder ?? sample?.fielder ?? (event.id === 'sacrifice' ? 'RF' : outfield[(event.seed >>> 8) % outfield.length]);
    const contactKind = sample?.kind ?? ({ routineFly: 'fly', routineSingle: 'single', sacrifice: 'sacrifice' })[event.id];
    const defending = batting(state) !== state.team;
    return { ...state,
      eventSeed: event.seed, scheduledEvent: event.id,
      contactKind, contactReady: state.inPlay || (!state.pitchMode && defending && Boolean(contactKind) && contactKind !== 'pickoff'),
      startingFielder: contactKind && !['steal', 'pickoff', 'firstThirdSteal'].includes(contactKind) ? fielder : null,
      fieldingEvent: fieldingDecisionEvents.includes(contactKind) || (contactKind === 'single' && state.bases <= 1)
        ? contactKind : null,
      fieldingBallCaught: sample?.caught,
      coordination: sample?.coordination,
      loadedLateForce: event.id === 'loadedLateForce',
      running: contactKind === 'pickoff' ? { base: 1, phase: 'lead' } : null
    };
  }

  function batting(state) {
    return core.battingTeam(state);
  }

  function battingSlot(state) {
    return state.battingOrder[batting(state)];
  }

  function playsContinuously(state) {
    return state.role === 'B' || Boolean(duties[state.role]);
  }

  function activeRole(state) {
    if (!playsContinuously(state) || batting(state) !== state.team) return state.role;
    if (state.outs >= 3) return null;
    if (state.playerBase) return 'R' + state.playerBase;
    return 'B';
  }

  function playerStatus(state) {
    const battingTeam = batting(state) === state.team;
    const role = activeRole(state);
    if (role === 'coach') return 'coach';
    if (duties[role]) return 'field';
    if (!battingTeam) return 'bench';
    if (role === 'B') return 'batter';
    return role && occupied(state, Number(role[1])) ? 'runner' : 'waiting';
  }

  function scenario(state) {
    if (state.outs < 2 && (state.bases & 4)) return 'sacrifice';
    if (state.bases & 1) return 'ground';
    if (state.outs === 2 && (state.bases & 4)) return 'twoOut';
    return 'single';
  }

  const longDelivery = state => (state.round + state.outs) % 2 === 0;

  function decisionChoices(tactics, labels, assignments) {
    return Object.fromEntries(tactics.map(id => [id, assignments?.[id]?.label ?? labels[id]]));
  }

  function coverageFor(duty, state, type) {
    const plan = coverage[duty];
    if (duty === 'coverThird' && ['forceThirdGround', 'loadedGround'].includes(type)) {
      return { ...plan, label: '补三垒，接球踩垒封杀',
        goal: '原二垒跑者被迫进三垒，你可以接球踩三垒封杀。',
        risk: '如果队友先让打者在一垒出局，原来的封杀关系就会解除。' };
    }
    if (duty === 'coverSecond' && ['ground', 'groundPlate', 'loadedGround'].includes(type) && occupied(state, 1)) {
      return { ...plan, label: '补二垒，准备接球封杀',
        goal: '原一垒跑者被迫推进，可以接球踩二垒争取封杀。',
        risk: '如果队友先让打者出局，踩二垒就不能直接封杀原一垒跑者。' };
    }
    if (state.bases === 0 && duty === 'coverSecond') {
      return { ...plan, goal: '垒上无人。打者若安全上一垒后再抢二垒，你可以接应回传。',
        risk: '这种进垒要持球触杀，单踩二垒拿不到出局。' };
    }
    if (state.bases === 0 && duty === 'coverFirst' && type === 'ground') {
      return { ...plan, label: '补一垒，接球踩垒拿出局',
        goal: '在打者到垒前接住内野传球，并保持脚触一垒。',
        risk: '接球晚于打者触一垒时，打者安全上垒。' };
    }
    if (state.bases === 0 && duty === 'backThird') {
      return { ...plan, goal: '垒上无人，眼下先看打者能否上一垒。',
        risk: '这条路线只在球转传三垒时用得上，提前移动可能离主接球点更远。' };
    }
    return plan;
  }

  function defaultRunningAction(state, attacking, type) {
    if (state.scheduledEvent === 'pickoff' && type === 'leadOff') return 'pickoff';
    if (attacking) return 'returnBase';
    return type === 'rundown' ? 'closeGap' : 'letPitch';
  }

  function runningDecision(state, battingTeam) {
    const { base, phase } = state.running;
    const from = baseNames[base];
    const next = baseNames[(base + 1) % 4];
    const role = activeRole(state);
    const controlsRunner = battingTeam && (role === 'coach' || role === 'R' + base);
    if (phase === 'readPitch') return { type: 'readPitch', base, title: '捕手已接球 · 跑者仍离垒',
      choices: controlsRunner ? { returnBase: '返回' + from,
        ...(canSteal(state, base) ? { stealBase: '尝试盗' + next + '，留意捕手回传' } : {}) }
        : { auto: '跑者按默认战术回' + from } };
    const receiver = receivingDefender(base);
    const holder = state.running.holder ?? receiver;
    const type = phase === 'rundown' ? 'rundown' : 'leadOff';
    const tactics = availableTactics({ ...state, kind: type, base, holder, role, side: battingTeam ? 'offense' : 'defense' });
    const assignments = Object.fromEntries(tactics.filter(id => Object.hasOwn(coverage, id)).map(id => [id, coverage[id]]));
    if (tactics.includes('receivePickoff')) {
      assignments.receivePickoff = { place: from, point: ['home', 'first', 'second', 'third'][base],
        label: '靠近' + from + '，准备接牵制球',
        goal: '先就位，让投手看到你的手套。', risk: '若投手传来，接球后要触碰离垒的跑者。' };
      assignments.holdRunner = { place: from + '附近', point: ['backHome', 'holdFirst', 'backSecond', 'backThird'][base],
        label: '留在' + from + '附近，观察跑者起跑',
        goal: '保持站位，留意跑者往哪个方向走。', risk: '投手继续投球时，跑者可能趁机盗垒。' };
    }
    const hasAssignments = Object.keys(assignments).length > 0;
    const inRundown = type === 'rundown';
    const description = inRundown
      ? hasAssignments ? roles[holder] + '持球。你可以选择接应或补防，让持球队友处理跑者。'
        : '守备员在两端夹击，跑者需要在被触杀前回到垒包。'
      : hasAssignments ? '投手持球。选好你的站位，准备接应传球或观察跑者起跑。'
        : canSteal(state, base)
          ? (longDelivery(state) ? '投手投球动作偏慢。' : '投手投球动作快，捕手准备传球。') + next + '为空垒。'
          : '下一垒不可直接盗取，注意投手是否牵制。';
    const labels = {
      returnBase: inRundown ? '折返回' + from : '安全回' + from,
      stealBase: '启动盗' + next, drawThrow: '拉大离垒，诱使投手牵制', breakNext: '冒险冲' + next,
      pickoff: '投手牵制' + from, letPitch: state.pitchMode && controlsDelivery(state)
        ? '结束盯防，回到投球选择' : '投球，让捕手留意跑者',
      closeGap: '持球逼近跑者', throwEarly: '提前传向下一垒'
    };
    if (controlsRunner && !inRundown) tactics.push('holdLead');
    labels.holdLead = '保持离垒，观察投手';
    const fallback = defaultRunningAction(state, battingTeam, type);
    return {
      type, title: from + (inRundown ? '跑者陷入夹杀' : '跑者离垒'), base, description,
      assignments: hasAssignments ? assignments : undefined,
      choices: decisionChoices(tactics, { ...labels, auto: '默认 · ' + labels[fallback] }, assignments)
    };
  }

  function contactDecision(state) {
    const battingTeam = batting(state) === state.team;
    if (state.running) return runningDecision(state, battingTeam);
    const doublePair = (state.contactKind ?? state.fieldingEvent) === 'doublePairGround';
    const type = doublePair ? 'ground' : state.contactKind ?? (state.fieldingEvent === 'ground' ? 'ground' : scenario(state));
    const role = activeRole(state);
    const attacking = battingTeam && (role === 'coach' || offense.has(role));
    const defending = !battingTeam && (role === 'coach' || !offense.has(role));
    const fielder = state.startingFielder ?? (type === 'ground' ? infield[(state.round + 1) % infield.length]
      : type === 'sacrifice' ? 'RF' : outfield[(state.round - 1) % outfield.length]);
    const zone = zones[fielder];
    const base = role === 'coach' || (defending && ['P', 'C', '1B', '2B', '3B', 'SS'].includes(role))
      ? [1, 2, 3].find(number => occupied(state, number))
      : attacking && /^R[123]$/.test(role) && occupied(state, Number(role[1])) ? Number(role[1]) : undefined;
    if (base && defending && !state.contactReady) {
      return {
        title: '投手持球 · 观察跑者', type: 'fieldSetup', base,
        choices: { revealContact: '继续比赛，查看实际击球落点', watchRunner: '盯住离垒的' + baseNames[base] + '跑者' }
      };
    }
    if (type === 'ground' || type === 'sacrifice') {
      const tactics = availableTactics({ ...state, kind: type, fielder, role, side: battingTeam ? 'offense' : 'defense' });
      const assignments = Object.fromEntries(tactics.filter(id => Object.hasOwn(coverage, id))
        .map(id => [id, coverageFor(id, state, type)]));
      const choices = decisionChoices(tactics, {
        ...hitLabels, auto: observe, takeLead: baseNames[base] + '跑者离垒，观察投手',
        first: attacking ? occupied(state, 1) ? '全速跑一垒，争取避免双杀' : '全速跑向一垒'
          : '传一垒，先处理打者', lead: '传二垒，封杀前位跑者',
        double: role === '2B' ? '接游击手传球，踩二垒后转传一垒，尝试 6-4-3 双杀' : '游击 → 二垒 → 一垒，尝试 6-4-3 双杀',
        contact: type === 'ground' ? '调整击球方向，尝试穿过内野' : '调整击球方案，争取打进空当',
        early: '踩住三垒，首次触球即启动', wait: '等右外野手接稳后再启动',
        hold: defending ? '接杀后持球，避免冒险回传' : role === 'R2' || (role === 'coach' && occupied(state, 2))
          ? '二垒跑者保留在垒上' : '接杀后优先让三垒跑者得分',
        advance: '确认传球通过中继后再进三垒', risk: '提前冲三垒，吸引守备转传',
        plate: '接杀后回传本垒', cutoff: '接杀后传三垒，处理冲向三垒的跑者'
      }, assignments);
      const labels = type === 'ground'
        ? { title: zone + '方向地滚球' + (doublePair ? ' · 二垒转传一垒' : ''),
          description: '球滚向' + zone + '方向。守备需要决定优先处理哪个出局。' }
        : scenarios.sacrifice;
      return { ...labels, type, choices, base, fielder,
        assignments: Object.keys(assignments).length ? assignments : undefined };
    }

    let choices;
    if (state.eventSeed !== undefined && occupied(state, 1)) delete choices?.stretch;
    if (attacking && ['coach', 'B'].includes(role)) {
      choices = { contact: '瞄准' + zone + '空当，争取安打', stretch: '打进空当后抢多一个垒', flyout: '全力挥击，尝试长打' };
    } else if (attacking && role === 'R2' && (state.bases & 2)) {
      choices = { contact: '稳妥推进到三垒', stretch: '尝试连续进垒冲本垒' };
    } else if (defending && ['coach', fielder].includes(role)) {
      choices = { contact: '从正面挡球，把打者限制在一垒', stretch: '传球压制打者抢二垒' };
    }
    if (attacking && ['B', 'coach'].includes(role)) {
      Object.assign(choices, hitLabels);
    }
    let assignments;
    if (defending && duties[role]) {
      if (!choices) choices = Object.fromEntries(duties[role].map(duty => [duty, coverage[duty].label]));
      const assignmentKeys = Object.keys(choices).filter(key => Object.hasOwn(coverage, key));
      if (assignmentKeys.length) {
        assignments = Object.fromEntries(assignmentKeys.map(duty => [duty, coverageFor(duty, state, type)]));
        for (const [id, duty] of Object.entries(assignments)) choices[id] = duty.label;
      }
    }
    const actions = choices ?? {};
    if (base && attacking) actions.takeLead = baseNames[base] + '跑者离垒，观察投手';
    actions.auto = observe;
    const labels = type === 'single' ? { title: zone + '落点', description: '来球可以打向' + zone + '空当。根据垒况争取上垒或判断能否多进一垒。' }
        : scenarios[type];
    return { ...labels, type, choices: actions, base, fielder, assignments };
  }

  function getDecision(state) {
    if (state.pitchFollowup) return pitchFollowupDecision(state);
    if (state.thirdStrikePending) {
      const attacking = batting(state) === state.team;
      const role = activeRole(state);
      const choices = attacking && ['coach', 'B'].includes(role)
        ? { raceFirst: '全速冲一垒', stopRunning: '放弃进一垒，离开本垒区' }
        : !attacking && ['coach', 'C'].includes(role)
          ? { throwFirst: '捕手捡球传一垒', holdBall: '留球，控制其他跑者' }
          : { observeRace: '观察打者与捕手争抢一垒' };
      return { type: 'thirdStrikeRace', title: '第三好球未接稳 · 活球', choices };
    }
    if (state.inPlay) {
      const decision = state.fieldingEvent ? fieldingEventDecision(state) : contactDecision(state);
      const prePitch = ['takePitch', 'swing', ...Object.keys(hits), 'takeLead', 'watchRunner', 'flyout'];
      const role = activeRole(state);
      const attacks = batting(state) === state.team;
      if (decision.type === 'single' && [1, 2].includes(state.bases)) {
        const base = state.bases;
        const target = base === 1 ? '三垒' : '本垒';
        if (attacks && ['R' + base, 'coach'].includes(role)) return { ...decision, type: 'extraBase',
          choices: { stopAdvance: '稳妥推进一个垒', extraAdvance: '多进一个垒，冲' + target } };
        if (!attacks && ['coach', decision.fielder].includes(role)) return { ...decision, type: 'extraBase',
          choices: { relayExtra: '经中继传' + target, directExtra: '直接长传' + target, holdExtra: '留球限制打者' } };
      }
      const choices = attacks && ['B', 'coach'].includes(role)
        ? { runFirst: '跑向一垒，观察守备处理' }
        : Object.fromEntries(Object.entries(decision.choices).filter(([action]) => !prePitch.includes(action)));
      if (!attacks && ['coach', decision.fielder].includes(role)) {
        if (decision.type === 'ground' && state.bases <= 1 && choices.first) choices.rushFirst = '仓促快传一垒，争取抢先';
        if (decision.type === 'groundPlate' && state.bases === 4 && state.outs < 2 &&
          state.inning >= 7 && Math.abs(state.home - state.away) <= 1) {
          choices.infieldIn = '按内野趋前阵形回传本垒';
          choices.normalDepth = '按常规站位处理一垒';
        }
      }
      return { ...decision, choices };
    }
    if (state.pitchMode && !state.running && (!runnerEvents.has(state.scheduledEvent) || controlsDelivery(state))) {
      const attacking = batting(state) === state.team;
      const role = activeRole(state);
      let choices = { auto: '观察这一球' };
      if (controlsDelivery(state)) {
        choices = attacking ? {
          takePitch: '放过这球',
          swing: '挥棒',
          hitLeft: '尝试打向左侧',
          hitCenter: '尝试打向中路',
          hitRight: '尝试打向右侧',
          ...(state.outs < 2 && [1, 4].includes(state.bases) ? {
            buntLeft: '沿三垒侧触击', buntRight: '沿一垒侧触击',
            ...(state.bases === 4 ? { squeeze: '抢分触击，三垒跑者启动' } : {})
          } : {})
        } : Object.fromEntries(Object.entries(pitchTargets).map(([action, target]) =>
          [action, '瞄准' + core.pitchTargets[target].label]));
        const base = !attacking && [1, 2, 3].find(number => occupied(state, number));
        if (base) return { type: 'pitchDelivery', title: '投手选择投球位置', base,
          choices: { ...choices, watchRunner: '盯住' + baseNames[base] + '跑者' } };
      } else if (attacking && /^R[123]$/.test(role) && occupied(state, Number(role[1]))) {
        const base = Number(role[1]);
        return { type: 'pitchDelivery', title: '逐球投打', base,
          choices: { ...choices, takeLead: baseNames[base] + '跑者离垒，观察投手' } };
      }
      return { type: 'pitchDelivery', title: attacking && controlsDelivery(state) ? '打者准备击球'
        : controlsDelivery(state) ? '投手选择投球位置' : '逐球投打', choices };
    }
    if (pitchEvents.has(state.scheduledEvent) && !state.running) return {
      type: 'scheduledPitch', title: '投手准备投球',
      choices: batting(state) === state.team && ['B', 'coach'].includes(activeRole(state))
        ? { takePitch: '放过这球', auto: '按赛况处理这一球' }
        : { auto: '观察这次投球' }
    };
    if ((fieldingDecisionEvents.includes(state.fieldingEvent) || state.fieldingEvent === 'single') && !state.running) {
      return fieldingEventDecision(state);
    }
    const decision = contactDecision(state);
    if (state.complete || state.running || state.contactReady) return decision;
    const attacking = batting(state) === state.team;
    const tactics = core.availablePitchTactics(activeRole(state), attacking ? 'offense' : 'defense')
      .filter(tactic => tactic !== 'lowStrike' || state.count?.strikes === 2);
    if (!tactics.length) return decision;
    const pitches = decisionChoices(tactics, { takePitch: '先不挥棒，观察这一球',
      foulPitch: '缩短挥棒，尝试把球打出界', pitchZone: '攻好球带，让捕手接球', pitchEdge: '试探好球带外侧',
      buntFoul: '尝试触击，观察球滚出界后的判罚', insidePitch: '观察一次内角来球',
      lowStrike: '观察一次捕手未接稳的第三好球' });
    if (attacking) return { ...decision, choices: { ...decision.choices, ...pitches } };
    return { ...decision, type: 'fieldSetup', choices: {
      revealContact: '继续比赛，查看实际击球落点',
      ...(decision.choices.watchRunner ? { watchRunner: decision.choices.watchRunner } : {}),
      ...pitches
    } };
  }

  function fieldingEventDecision(state) {
    const kind = state.fieldingEvent;
    const fielder = state.startingFielder;
    const role = activeRole(state);
    const attacking = batting(state) === state.team;
    const base = state.bases === 4 ? 3 : state.bases === 2 ? 2 : 1;
    const target = (base + 1) % 4;
    const caught = state.fieldingBallCaught;
    const loaded = ['loadedGround', 'loadedSingle'].includes(kind);
    const tactics = attacking ? ['auto'] : availableTactics({ ...state, kind, fielder, caught, role, side: 'defense' });
    const assignments = Object.fromEntries(tactics.filter(id => Object.hasOwn(coverage, id))
      .map(id => [id, coverageFor(id, state, kind)]));
    const choices = decisionChoices(tactics, {
      auto: observe, hold: ['fly', 'retouchFly', 'tagUpThird', 'coordinatedFly'].includes(kind)
        ? state.outs === 2 ? '专注接稳，拿到第三个出局'
          : state.bases === 0 ? '移动到落点，接稳来球' : '接稳后持球，观察跑者回垒'
        : '捡起落地球，持球控制跑者',
      returnFirst: '接杀后回传一垒，压制离垒跑者',
      returnSecond: '捡球后回传二垒，限制跑者额外进垒',
      throwSteal: '接球后传' + baseNames[target] + '，争取触杀',
      holdSteal: '留球，接受跑者进' + baseNames[target],
      appealSecond: '接杀后回传二垒，申诉跑者未回垒',
      relayPlate: '传给中继，再转传本垒',
      directPlate: '直接长传本垒', plate: '接杀后直接回传本垒',
      throwHome: loaded ? '传本垒，捕手接球踩垒封杀' : '传本垒，让捕手触杀三垒跑者',
      homeFirst: role === 'C' ? '接球踩本垒，再转传一垒' : '先传本垒，再由捕手转传一垒',
      first: '传一垒，处理打者跑垒员',
      tagSecond: '回传二垒，触杀抢二垒的打者',
      tagOverrunSecond: '回传二垒，触杀绕过二垒的跑者',
      forceThird: '传三垒，接球踩垒封杀',
      tagAdvanceThird: '有跑者尝试进垒，传三垒触杀',
      lead: '传二垒，封杀原一垒跑者',
      throwSecond: '直传二垒，争取触杀盗垒跑者',
      cutoffSteal: '作势传二垒，经游击手截传回本垒',
      protectHome: '捕手持球，守住本垒', cutoff: '传中继，让中继转传三垒',
      ...(kind === 'infieldFly' ? {
        hold: caught ? '接稳高飞球，照看跑者回垒' : '捡球持有，观察跑者',
        appealSecond: '接住后传二垒，申诉跑者未回垒'
      } : {})
    }, assignments);
    if (attacking && kind === 'steal' && (role === 'R' + base || role === 'coach')) {
      Object.assign(choices, { stealBase: '继续冲' + baseNames[target], returnBase: '折返回' + baseNames[base] });
    } else if (attacking && kind === 'coordinatedFly' && state.outs < 2 && role === 'R2') {
      Object.assign(choices, { holdSecond: '回踩二垒后留垒', readThird: '确认回传本垒后再进三垒',
        breakThird: '回踩后立即冲三垒' });
    } else if (attacking && kind === 'coordinatedFly' && state.outs < 2 && role === 'R3') {
      Object.assign(choices, { tagUpHome: '确认首次触球后启动抢本垒', waitForCatch: '等右外野手接稳才启动',
        holdThird: '留三垒，示意二垒跑者也留垒' });
    } else if (attacking && kind === 'firstThirdSteal') {
      if (role === 'R3' || role === 'coach') {
        Object.assign(choices, { dashHome: '三垒跑者启动抢本垒', holdThird: '留三垒，让一垒跑者独自推进' });
      }
    } else if (attacking && kind === 'infieldFly') {
      if (caught && state.outs < 2 && ['R1', 'R2'].includes(role)) {
        choices.retouchBase = '折返并重新触及原垒';
      }
      if (!caught && state.outs < 2 && role === 'R2') choices.tryThird = '球已落地，尝试进三垒';
    } else if (attacking && kind !== 'steal' && (role === 'B' || role === 'coach')) {
      delete choices.auto;
      Object.assign(choices, { swing: '挥击来球', ...hitLabels, takePitch: '先不挥棒，观察这一球', auto: observe });
    } else if (attacking && role === 'R2' && kind === 'retouchFly' && state.outs < 2) {
      Object.assign(choices, { retouchBase: '立刻折返并重新触二垒' });
    } else if (attacking && role === 'R2' && kind === 'relayHome') {
      Object.assign(choices, { runHome: '绕过三垒，冲向本垒', stopThird: '留在三垒，避免本垒触杀' });
    } else if (attacking && role === 'R3' && (kind === 'groundPlate' || (kind === 'tagUpThird' && state.outs < 2))) {
      Object.assign(choices, { ...(kind === 'tagUpThird' ? { tagUpHome: '确认首次触球后，从三垒冲本垒' }
        : { runHome: '趁地滚球冲本垒' }), holdThird: '留在三垒，避免本垒触杀' });
    }
    const type = kind === 'steal' ? 'stealDrill' : kind;
    return { type, caught,
      title: kind === 'firstThirdSteal' ? '一、三垒跑者 · 双盗垒' : kind === 'steal' ? baseNames[base] + '跑者启动 · 盗' + baseNames[target]
        : zones[fielder] + ({ fly: '高飞球', single: '落地安打', retouchFly: '高飞球 · 回二垒',
          relayHome: '落地安打 · 回传本垒', tagUpThird: state.outs === 2 ? '高飞球 · 两出局' : '高飞球 · 三垒领跑',
          groundPlate: occupied(state, 1) ? '方向地滚球 · 本垒、二垒或一垒' : '方向地滚球 · 传本垒或一垒',
          timePlay: '落地安打 · 第三出局与得分先后',
          loadedGround: '方向地滚球 · ' + (state.loadedLateForce ? '第三出局计分' : fielder === 'P' ? '本垒转传一垒' : '满垒本垒封杀'),
          loadedSingle: '落地安打 · 满垒第三出局触杀',
          forceThirdGround: '方向地滚球 · 传三垒封杀', infieldFly: caught ? '接住内野高飞球' : '方向内野高飞球落地',
          coordinatedFly: state.outs === 2 ? '高飞球 · 两出局，接杀结束半局'
            : state.coordination === 'late' ? '高飞球 · 三垒跑者晚启动'
              : state.coordination === 'cutoff' ? '高飞球 · 中继转传三垒' : '高飞球 · 双跑者配合' })[kind],
      fielder, base, target, choices, assignments: Object.keys(assignments).length ? assignments : undefined };
  }

  function playFirstThirdSteal(state, choice, assignment) {
    const tactic = choice === 'throwSecond' || assignment?.point === 'second' ? 'second'
      : choice === 'cutoffSteal' || assignment?.point === 'relay' ? 'cutoff'
        : choice === 'dashHome' ? 'dash' : 'hold';
    const judged = core.resolveFirstThirdSteal(state, tactic);
    const walk = judged.pitch.kind === 'walk';
    const secondTag = judged.retiredRunner === 1;
    const homeTag = judged.retiredRunner === 3;
    const detail = (walk ? '第四坏球，打者保送，原一垒跑者获判上二垒。' : '主审判坏球。') +
      (judged.runs ? '三垒跑者先触本垒得分。' + (secondTag ? '原一垒跑者随后在二垒前被触杀。' : '')
        : homeTag ? '原一垒跑者安全进二垒，捕手持球触杀冲本垒的跑者。'
          : (walk ? '' : '原一垒跑者安全到二垒。') + '原三垒跑者留在三垒。');
    return { ...judged, path: 'firstThirdSteal', stage: '投球 · 跑垒', pitched: true,
      countAfterPitch: walk ? null : judged.pitch.count, endsAtBat: walk, batterBase: walk ? 1 : null,
      throwTarget: judged.throwers.length === 3 ? 2 : homeTag && !judged.cutoff ? 0 : undefined,
      ballHolder: judged.throwers.at(-1), detail,
      rulings: judged.timeline.map(({ event }) => ({ base: event.base, safe: event.type === 'safe',
        label: event.type === 'out' ? '触杀' : event.base === 0 ? '得分' : event.base === 1 ? '四坏保送' : '上垒' })) };
  }

  function playSteal(state, decision, choice, assignment) {
    const { base, target } = decision;
    if (choice === 'returnBase') return judgePitch(state, 'ball', {
      moves: { [base]: base }, detail: '跑者放弃盗垒，安全回到' + baseNames[base] + '。'
    });
    const receiver = assignment?.point === (target === 2 ? 'second' : 'third') ? state.role : receivingDefender(target);
    const throws = choice !== 'holdSteal' && (base === 2 || (state.count?.balls ?? 0) < 3);
    const safe = !throws || longDelivery(state);
    return judgePitch(state, 'ball', {
      outs: safe ? 0 : 1, bases: safe ? 1 << (target - 1) : 0, path: 'steal', runnerBase: base, target,
      throwTarget: throws ? target : undefined, ballHolder: throws ? receiver : 'C',
      throwers: throws ? ['P', 'C', receiver] : ['P', 'C'],
      moves: { [base]: target }, retiredRunner: safe ? null : base,
      rulings: [{ base: target, safe, ...(safe ? {} : { label: '触杀' }) }],
      detail: safe ? '跑者安全抵达' + baseNames[target] + '。' : roles[receiver] + '接球，在跑者触垒前完成触杀。'
    });
  }

  function playRetouch(state, decision, choice) {
    const { fielder } = decision;
    const attacking = batting(state) === state.team;
    const appealing = state.outs < 2 && (choice === 'appealSecond' || attacking);
    const receiver = ['SS', '2B'].includes(state.role) && choice === 'appealSecond' ? state.role : 'SS';
    const judged = core.resolveSecondBaseRetouch(state, fielder, appealing
      ? { receiver, appealTime: 4, returnTime: choice === 'retouchBase' ? 3 : 5 } : undefined);
    const returnCall = judged.retired ? '申诉出局' : '回垒';
    return { ...judged, path: 'fly', fielder, target: appealing ? 2 : null, receiver: appealing ? receiver : undefined,
      moves: { B: 1, 2: state.outs === 2 ? 3 : 2 }, retiredRunner: judged.retired ? 2 : null,
      rulings: [{ position: fielder, safe: false, label: '接杀' },
        ...(state.outs < 2 ? [{ base: 2, safe: !judged.retired, label: returnCall }] : [])],
      detail: state.outs === 2 ? '左外野接杀，这是第三个出局。'
        : judged.retired ? '接杀后回传二垒。守备员持球触垒申诉，抢在原跑者重新触二垒之前。'
          : '左外野完成接杀，原二垒跑者及时重新触二垒，继续留垒。' };
  }

  function playForceThird(state, decision, choice, assignment) {
    const { fielder } = decision;
    const first = choice === 'first' || assignment?.point === 'first';
    const judged = core.resolveGroundBall(state, fielder, first ? 'first' : 'third', '2B');
    const base = first ? 1 : 3;
    return { ...judged, path: 'ground', fielder, target: base, batterBase: first ? null : 1,
      retiredRunner: first ? 'B' : 2, moves: { B: 1, 1: 2, 2: 3 },
      rulings: [{ base, safe: false, label: first ? '打者出局' : '封杀原二垒跑者' },
        ...(state.outs === 2 ? [] : first ? [{ base: 2, safe: true }, { base: 3, safe: true }]
          : [{ base: 1, safe: true }, { base: 2, safe: true }])],
      detail: first ? '游击手先传一垒，打者到一垒前出局。' +
        (state.outs < 2 ? '封杀关系解除，原有跑者仍趁传球各进一垒。' : '')
        : '游击手传三垒，三垒手接球踩垒，封杀原二垒跑者。' };
  }

  function playInfieldFly(state, decision, choice, assignment) {
    const { fielder, caught } = decision;
    const tactic = choice === 'appealSecond' ? 'appeal' : choice === 'tagAdvanceThird' ? 'tag'
      : choice === 'tryThird' ? 'advance'
        : !caught && state.outs === 2 && (choice === 'forceThird' || choice === 'auto' || assignment?.point === 'third') ? 'force' : 'hold';
    const judged = core.resolveInfieldFly(state, fielder, caught, tactic);
    const rulings = judged.events.flatMap(event => {
      if (event.type === 'safe') return [{ base: event.base, safe: true, ...(caught ? { label: '回垒' } : {}) }];
      if (event.type !== 'out') return [];
      const label = { 'infield-fly': '内野高飞球，打者出局', catch: '接杀', 'retouch-appeal': '申诉出局',
        tag: '触杀', force: '封杀' }[event.kind];
      return [{ ...(event.base ? { base: event.base } : { position: fielder }), safe: false, label }];
    });
    const detail = !judged.declared ? caught ? '两出局时适用普通高飞球。游击手接杀，半局结束。'
      : tactic === 'force' ? '两出局时未宣告内野高飞球。球在界内落地，传三垒踩垒封杀，结束半局。'
        : '两出局时未宣告内野高飞球。球在界内落地，打者与两名跑者均安全到垒。'
      : caught ? '裁判已宣告内野高飞球，打者出局。球被接住，离垒跑者须重新触垒。'
        + (tactic === 'appeal' ? '守备抢先触二垒并申诉，原二垒跑者出局。' : '')
        : '裁判已宣告内野高飞球，打者出局。界内落地后仍是活球，跑者可以留垒或自行冒险进垒，无需回踩。'
          + (tactic === 'tag' ? '三垒手持球触杀了尝试进垒的跑者。' : tactic === 'advance' ? '二垒跑者安全进到三垒。' : '');
    return { ...judged, fielder, path: 'fly', rulings, detail };
  }

  function playHomeRelay(state, decision, choice) {
    const { fielder } = decision;
    const stops = choice === 'stopThird';
    const relay = ['hold', 'directPlate', 'stopThird'].includes(choice) ? undefined : state.role === '2B' && choice === 'relay' ? '2B' : 'SS';
    const tagTime = relay ? 5 : choice === 'directPlate' ? 7 : undefined;
    const judged = core.resolveSecondBaseSingle(fielder, stops ? null : { plateTime: 6, tagTime, relay });
    return { ...judged, batterBase: 1, path: 'line', fielder, relay, target: tagTime !== undefined ? 0 : null,
      moves: { B: 1, 2: judged.destination }, retiredRunner: judged.safe ? null : 2,
      rulings: [{ base: 1, safe: true }, { base: judged.destination, safe: judged.safe,
        label: stops ? '留三垒' : judged.safe ? '得分' : '触杀' }],
      detail: stops ? '中外野落地安打。打者上一垒，原二垒跑者停在三垒。'
        : judged.safe ? '打者安全上一垒。原二垒跑者先触本垒，得一分。'
          : '中外野经中继回传。捕手在原二垒跑者触本垒前完成触杀，打者安全到一垒。' };
  }

  function playCoordinatedFly(state, decision, choice, assignment) {
    const { fielder } = decision;
    const route = choice === 'plate' || assignment?.point === 'home' ? 'home'
      : choice === 'cutoff' || ['relay', 'third'].includes(assignment?.point) ? 'cutoff'
        : choice === 'hold' ? 'hold' : state.coordination === 'home' ? 'home' : 'cutoff';
    const leadRuns = state.outs < 2 && choice !== 'holdThird';
    const trailRuns = leadRuns && choice !== 'holdSecond' && (choice === 'breakThird' ||
      (choice === 'readThird' ? route === 'home' : route !== 'hold'));
    const lateStart = choice === 'waitForCatch' || (state.coordination === 'late' && choice !== 'tagUpHome');
    const plateArrival = leadRuns ? lateStart ? 6.3 : 4.3 : undefined;
    const relay = leadRuns && route === 'cutoff' ? state.role === 'SS' && assignment?.point === 'relay' ? 'SS' : '2B' : undefined;
    const throwTarget = leadRuns && route === 'home' ? 0 : relay && trailRuns ? 3 : null;
    const receivers = relay ? trailRuns ? [relay, '3B'] : [relay] : throwTarget === 0 ? ['C'] : [];
    const tag = relay && trailRuns ? { kind: 'tag', base: 3, by: '3B', time: 5.5 } : undefined;
    const judged = core.resolveThirdBaseContact(state, { kind: 'fly', fielder, caught: true, receivers, plateArrival,
      out: tag, secondRunnerArrival: trailRuns && !tag ? 6.5 : undefined });
    const rulings = scoringRulings(judged, fielder);
    const trailTagged = judged.resolvedOut?.base === 3;
    const detail = state.outs === 2 ? '右外野接杀就是第三个出局，两名跑者均不能在本球得分。'
      : !leadRuns ? '完成接杀。三垒跑者留垒，二垒跑者也回到原垒。'
        : trailTagged && !judged.runs ? '接杀后经中继转传三垒。二垒跑者先被触杀，这是第三个出局，三垒跑者尚未触本垒，本球不计分。'
          : trailTagged && judged.resolvedOut.time < plateArrival
            ? '中继转传三垒，触杀原二垒跑者，这是第二个出局。领先跑者随后触本垒，得分有效。'
          : trailTagged ? '领先跑者合法触本垒得分。中继转传三垒，随后触杀原二垒跑者。'
            : judged.bases & 4 ? '接杀后回传本垒。三垒跑者得分，后位跑者看清回传后安全进三垒。'
              : '三垒跑者得分，后位跑者回踩后停在二垒。';
    return { ...judged, path: 'sacrifice', fielder, target: throwTarget, relay, plateArrival, detail, rulings,
      moves: state.outs === 2 ? {} : { 3: leadRuns ? 0 : 3, 2: trailRuns ? 3 : 2 },
      retiredRunner: trailTagged ? 2 : null };
  }

  function thirdBasePlan(state, decision, choice, assignment) {
    const hold = choice === 'holdThird';
    if (decision.type === 'tagUpThird') {
      if (state.outs === 2 || hold) return { kind: 'fly', caught: true };
      if (choice === 'hold') return { kind: 'fly', caught: true, plateArrival: 6 };
      const relay = choice === 'relayPlate' || assignment?.point === 'relay';
      return relay ? { kind: 'fly', caught: true, receivers: [state.role === '2B' ? '2B' : 'SS', 'C'],
        out: { kind: 'tag', by: 'C', base: 0, time: 5 } }
        : { kind: 'fly', caught: true, receivers: ['C'], plateArrival: 6 };
    }
    if (decision.type === 'groundPlate') {
      const trailingArrival = occupied(state, 1) ? 5.5 : undefined;
      if (occupied(state, 1) && (choice === 'lead' || assignment?.point === 'second')) return {
        kind: 'ground', receivers: ['2B'], batterArrival: 5.5, plateArrival: 4,
        out: { kind: 'force', by: '2B', base: 2, time: 5 }
      };
      if (choice === 'first' || choice === 'normalDepth' || hold || assignment?.point === 'first') return {
        kind: 'ground', receivers: ['1B'], plateArrival: hold ? undefined : 4, trailingArrival,
        out: { kind: 'batter-before-first', by: '1B', base: 1, time: 5 }
      };
      return { kind: 'ground', receivers: ['C'], batterArrival: 6, trailingArrival,
        out: { kind: 'tag', by: 'C', base: 0, time: 4 } };
    }
    if (choice === 'throwHome' || assignment?.point === 'home') {
      return { kind: 'line', receivers: ['C'], batterArrival: 3,
        out: { kind: 'tag', by: 'C', base: 0, time: 4 } };
    }
    return { kind: 'line', receivers: ['2B'], batterArrival: 3, plateArrival: 4,
      out: { kind: 'tag', by: '2B', base: 2, time: 6 } };
  }

  function scoringRulings(judged, fielder) {
    return judged.events.flatMap(event => {
      if (event.type === 'out') {
        return event.kind === 'catch' ? [{ position: fielder, safe: false, label: '接杀' }]
          : [{ base: event.base, safe: false, label: event.kind === 'batter-before-first' ? '打者出局' : event.kind === 'force' ? '封杀' : '触杀' }];
      }
      if (event.type === 'safe') return [{ base: event.base, safe: true, ...(event.base === 0 ? { label: '得分' } : {}) }];
      if (event.type === 'run_nullified') return [{ base: 0, label: '得分无效' }];
      return [];
    });
  }

  function playThirdBase(state, decision, choice, assignment) {
    const { fielder } = decision;
    const plan = thirdBasePlan(state, decision, choice, assignment);
    const judged = core.resolveThirdBaseContact(state, { ...plan, fielder });
    const out = judged.resolvedOut;
    const target = plan.receivers?.length ? plan.out?.base ?? 0 : null;
    const rulings = scoringRulings(judged, fielder);
    const detail = judged.events.some(event => event.type === 'run_nullified')
      ? (out?.kind === 'force' ? '三垒跑者先触本垒，但第三出局是二垒封杀，本球不计分。'
        : '三垒跑者先触本垒，但第三出局是打者在到达一垒前出局，本球不计分。')
      : out?.kind === 'force' ? '二垒手接球踩二垒，封杀原一垒跑者。三垒跑者触本垒，得分有效。'
        : out?.base === 2 ? '打者先安全触一垒，抢二垒时被触杀。三垒跑者在第三出局前已触本垒，得分有效。'
        : out?.base === 0 ? '捕手接住回传，在三垒跑者触本垒前完成触杀，本球不计分。'
          : judged.runs ? (plan.caught ? '右外野接杀后，三垒跑者合法启动并先于回传触本垒，形成高飞牺牲打。'
            : '三垒跑者先触本垒，得一分。')
            : plan.caught && state.outs === 2 ? '高飞球被接杀，这是第三出局，本球不计分。'
              : plan.caught ? '右外野接杀，原跑者留三垒。' : '打者在到达一垒前出局，原跑者留三垒。';
    return { ...judged, path: plan.caught ? 'sacrifice' : plan.kind, fielder, target, plateArrival: plan.plateArrival,
      relay: plan.receivers?.length === 2 ? plan.receivers[0] : undefined,
      moves: { B: out?.base === 2 && out.kind !== 'force' ? 2 : 1, 3: (judged.bases & 4) ? 3 : 0,
        ...(plan.kind === 'ground' && occupied(state, 1) ? { 1: 2 } : {}) },
      retiredRunner: out?.kind === 'force' ? 1 : out?.kind === 'batter-before-first' || out?.base === 2 ? 'B' : out?.base === 0 ? 3 : null,
      rulings, detail };
  }

  function playLoadedBases(state, decision, choice, assignment) {
    const { fielder } = decision;
    const single = decision.type === 'loadedSingle';
    const tactic = single ? (choice === 'throwHome' || assignment?.point === 'home' ? 'home' : 'tagSecond')
      : choice === 'homeFirst' || (fielder === 'P' && state.outs < 2 && (choice === 'auto' || assignment?.point === 'first')) ? 'homeFirst'
        : choice === 'first' || assignment?.point === 'first' ? 'first'
          : choice === 'lead' || assignment?.point === 'second' ? 'second'
            : assignment?.point === 'third' ? 'third' : 'home';
    const secondBaseCover = assignment?.point === 'second' ? activeRole(state) : undefined;
    const judged = core.resolveLoadedContact(state, fielder, single ? 'single' : state.loadedLateForce ? 'lateGround' : 'ground',
      tactic, secondBaseCover);
    const targets = judged.throws.map(leg => leg.target);
    const nullified = judged.timeline.some(moment => moment.event.type === 'run_nullified');
    const detail = targets.length === 0 ? '三垒跑者触本垒，制胜分成立，比赛结束。'
      : targets.length === 2 ? '捕手先接球踩本垒封杀，再转传一垒。打者触一垒前出局，完成 1–2–3 双杀。'
      : tactic === 'home' ? '捕手在三垒跑者到达前接球踩本垒，完成封杀，本球不计分。'
        : tactic === 'tagSecond' ? '原一垒跑者安全触二垒后绕垒过远，被持球触杀。三垒跑者已先触本垒，得分有效。'
          : (tactic === 'first' ? '打者在触一垒前出局。'
            : roles[judged.throws[0].receiver] + '接球踩' + baseNames[targets[0]] + '，完成封杀。')
            + (nullified ? '三垒跑者先触本垒，但这是第三出局，本球不计分。'
              : judged.runs ? '三垒跑者触本垒，得分有效。' : '这是第三个出局，本球不计分。');
    return { ...judged, path: single ? 'line' : 'ground', fielder, detail,
      rulings: scoringRulings(judged, fielder), moves: { B: 1, 1: 2, 2: 3, 3: 0 },
      overrunSecond: tactic === 'tagSecond' };
  }

  function judgePitch(state, call, runningPlay) {
    const judged = core.resolvePitch(state, call, call === 'hitByPitch'
      ? { swung: false, inStrikeZone: false, attemptedAvoidance: true } : undefined);
    const label = { ball: '坏球', strike: '主审判好球', swingMiss: '挥空，记一好球', foul: '界外球', foulBunt: '触击界外',
      hitByPitch: '触身球', uncaughtStrike: '好球' }[call];
    const deadPitch = ['foul', 'foulBunt', 'hitByPitch'].includes(call);
    const pitch = { outs: 0, runs: 0, bases: state.bases, path: 'pitch', moves: {},
      stage: '投球', ballHolder: deadPitch || call === 'uncaughtStrike' ? undefined : 'C',
      throwers: deadPitch || call === 'uncaughtStrike' ? undefined : ['P', 'C'], pitched: true,
      detail: label + '。', ...runningPlay, pitchCall: call };
    if (judged.kind === 'count') {
      const { balls, strikes } = judged.count;
      return { ...pitch, countAfterPitch: judged.count,
        detail: label + '，球数 ' + balls + ' 坏 ' + strikes + ' 好。'
          + (call === 'foul' && state.count?.strikes === 2 ? '两好球后的普通界外球，打席继续。' : '')
          + (runningPlay?.detail ?? '') };
    }
    if (judged.kind === 'liveThirdStrike') {
      return { ...pitch, thirdStrikePending: true, strikeoutReason: 'uncaught',
        detail: '捕手未接稳第三好球，球仍然是活球。打者可以尝试跑上一垒，下一步判定是否出局。' };
    }
    if (judged.kind === 'strikeout') {
      const detail = {
        caught: '打者未挥棒，主审判第三好球，打者三振出局。',
        swingMiss: '打者挥空，捕手接住第三好球，打者三振出局。',
        foulBunt: '两好球后触击界外，打者三振出局。球成死球，跑者留在原垒。',
        uncaught: '捕手未接稳第三好球。一垒有人且不到两出局，打者三振出局。球仍是活球，本球其他跑者选择留垒。'
      }[judged.reason];
      return { ...pitch, endsAtBat: true, outs: 1, strikeoutReason: judged.reason,
        rulings: [{ base: 0, safe: false, label: '三振' }], detail };
    }
    const hitByPitch = judged.kind === 'hitByPitch';
    const base = runningPlay?.runnerBase;
    const independentSteal = runningPlay?.path === 'steal' && !Object.hasOwn(judged.moves, base);
    return { ...pitch, ...(!independentSteal && !hitByPitch
      ? { path: 'pitch', throwers: ['P', 'C'], ballHolder: 'C', throwTarget: undefined } : {}),
      endsAtBat: true, pitchResult: judged.kind, outs: independentSteal ? runningPlay.outs : 0, runs: judged.runs,
      bases: independentSteal ? (judged.bases & ~(1 << (base - 1))) |
        (runningPlay.bases & (1 << base)) : judged.bases,
      batterBase: 1, moves: { ...judged.moves, B: 1, ...(independentSteal ? runningPlay.moves : {}) },
      rulings: [{ base: 1, safe: true, label: hitByPitch ? '触身球上垒' : '四坏保送' },
        ...Object.values(judged.moves).map(base => ({ base, safe: true })), ...(independentSteal ? runningPlay.rulings : [])],
      detail: (hitByPitch ? '内角球击中正在闪躲的打者，球成死球。打者获判上一垒。'
        : '第四坏球，打者保送上一垒。') + (judged.runs ? '满垒强迫进垒，三垒跑者得分。' : '')
        + (independentSteal ? runningPlay.detail : '') };
  }

  function pitchFollowupDecision(state) {
    const { kind, base } = state.pitchFollowup;
    if (kind === 'bunt') {
      const direct = batting(state) !== state.team && ['coach', 'P', 'C', '3B'].includes(activeRole(state));
      return { type: 'bunt', base, title: '短打界内 · 守备捡球', choices: direct ? {
        buntFirst: '传一垒处理打者',
        ...(base === 1 || state.pitchFollowup.squeeze ? { buntLead: '传' + baseNames[(base + 1) % 4] + '处理前位跑者' } : {})
      } : { auto: '继续看守备处理短打' } };
    }
    const role = activeRole(state);
    const attacks = batting(state) === state.team;
    const runner = attacks && (role === 'R' + base || role === 'coach');
    const catcher = !attacks && (role === 'C' || role === 'coach' || (kind !== 'catcherPickoff' && role === 'P'));
    if (kind === 'catcherPickoff') return { type: kind, base, title: '捕手接稳 · 一垒跑者仍离垒', choices: runner
      ? { retreat: '立刻回一垒', stayOff: '继续离垒，观察捕手' }
      : catcher ? { snapThrow: '回传一垒牵制', keepPitchBall: '留球，盯住跑者' }
        : { auto: '观察捕手和一垒跑者' } };
    return { type: 'looseBall', base, title: (kind === 'wildPitch' ? '暴投' : '捕逸') + ' · 球滚离本垒',
      choices: runner ? { dashLoose: '冲向' + baseNames[(base + 1) % 4], stayLoose: '留在' + baseNames[base] }
        : catcher ? { playLoose: '接应处理，争取触杀', keepLoose: '收球，控制跑者' }
          : { auto: '观察跑者和捕手' } };
  }

  function pitchFollowup(state, delivery, result) {
    if (result.endsAtBat || result.thirdStrikePending || !state.bases ||
      !['ball', 'strike', 'swingMiss'].includes(delivery.call)) return null;
    const roll = (Math.imul(state.eventSeed ^ 0xc063f19d, 0x9e3779b1) >>> 0) % 100;
    const base = occupied(state, 3) ? 3 : occupied(state, 2) ? 2 : 1;
    if (delivery.target === 'low' && !delivery.inZone && roll < 26) return { kind: 'wildPitch', base, late: roll < 16 };
    if (delivery.inZone && roll < 9) return { kind: 'passedBall', base, late: roll < 5 };
    if (occupied(state, 1) && roll >= 88) return { kind: 'catcherPickoff', base: 1, late: roll < 94 };
    return null;
  }

  function playPitchFollowup(state, choice) {
    const { kind, base, late } = state.pitchFollowup;
    if (kind === 'bunt') return playFairBunt(state, choice);
    const pickoff = kind === 'catcherPickoff';
    const next = pickoff ? base : (base + 1) % 4;
    const move = pickoff ? !['stayOff', 'keepPitchBall'].includes(choice)
      : !['stayLoose'].includes(choice) && (choice !== 'auto' || late);
    const attempt = pickoff ? !['keepPitchBall'].includes(choice) : !['keepLoose', 'stayLoose'].includes(choice) && move;
    const out = pickoff ? attempt && (choice === 'stayOff' || (!late && choice !== 'retreat')) : attempt && !late;
    const receiver = next === 0 ? 'P' : receivingDefender(next);
    const advance = !pickoff && move && !out;
    const runs = Number(advance && next === 0);
    const bases = (out || advance ? state.bases & ~(1 << (base - 1)) : state.bases)
      | (advance && next > 0 ? 1 << (next - 1) : 0);
    const events = attempt ? [{ type: 'throw', from: 'C', to: receiver }] : [];
    if (out) events.push({ type: 'out', kind: 'tag', base: next, by: receiver });
    else if (move) events.push({ type: 'safe', base: next });
    const opening = pickoff ? (attempt ? '捕手观察到一垒跑者仍离垒，接球后回传一垒。' : '捕手留球，继续控制离垒跑者。')
      : (kind === 'wildPitch' ? '偏低的投球弹开，捕手离开本垒捡球。' : '来球可接，捕手未接稳，球滚离本垒。')
        + (attempt ? next === 0 ? '投手补本垒，接捕手回传。' : '捕手捡球后回传' + baseNames[next] + '。' : '');
    const finish = out ? '守备员在跑者触垒前完成触杀。'
      : advance ? (runs ? '三垒跑者先踩本垒，得一分。' : '跑者安全到达' + baseNames[next] + '。')
        : move ? '跑者先回到原垒。' : '跑者留在原垒附近，垒况不变。';
    return { outs: Number(out), runs, bases, events, path: pickoff ? 'catcherPickoff' : 'looseBall',
      stage: pickoff ? '捕手牵制' : '漏接后处理', throwers: attempt ? ['C', receiver] : undefined,
      ballHolder: attempt ? receiver : 'C', target: next, moves: (move || out) ? { [base]: next } : {},
      retiredRunner: out ? base : null, rulings: out || move ? [{ base: next, safe: !out,
        label: out ? '触杀' : runs ? '得分' : '安全' }] : [], detail: opening + finish };
  }

  function playFairBunt(state, choice) {
    const { base, fielder, squeeze, late } = state.pitchFollowup;
    const next = (base + 1) % 4;
    const leadPlay = choice === 'buntLead' || (choice === 'auto' && squeeze && state.eventSeed % 2 === 0);
    const running = base === 1 || squeeze;
    const safe = running && (!leadPlay || late);
    const runs = Number(safe && next === 0);
    const receiver = leadPlay ? receivingDefender(next) : '1B';
    const out = leadPlay && safe ? null : { type: 'out', kind: leadPlay ? next === 0 ? 'tag' : 'force' : 'batter-before-first',
      base: leadPlay ? next : 1, by: receiver };
    const dest = safe ? next : base;
    const bases = (leadPlay ? 1 : 0) | (dest && !(leadPlay && !safe) ? 1 << (dest - 1) : 0);
    const events = [{ type: 'contact', kind: 'ground', toward: fielder }, { type: 'throw', from: fielder, to: receiver }];
    if (out) events.push(out);
    if (leadPlay) events.push({ type: 'safe', base: 1 });
    if (safe) events.push({ type: 'safe', base: next });
    return { outs: Number(Boolean(out)), runs, bases, events, path: 'ground', fielder, receiver,
      target: leadPlay ? next : 1, endsAtBat: true, batterBase: leadPlay ? 1 : null,
      retiredRunner: out ? leadPlay ? base : 'B' : null, moves: { B: 1, [base]: running ? next : base },
      stage: '触击结果', rulings: scoringRulings({ events }, fielder),
      detail: (leadPlay ? roles[fielder] + '捡球传' + baseNames[next] + '。' : roles[fielder] + '捡球传一垒，打者出局。')
        + (safe ? runs ? '三垒跑者先触本垒得分。' : '前位跑者安全进二垒。'
          : leadPlay ? '守备在前位跑者到垒前完成出局，打者上一垒。' : '三垒跑者留垒。') };
  }

  function playExtraBase(state, decision, choice) {
    const base = state.bases;
    const target = base === 1 ? 3 : 0;
    const extra = choice !== 'stopAdvance';
    const relay = choice === 'relayExtra' || choice === 'extraAdvance';
    const throws = extra && choice !== 'holdExtra';
    const quick = state.eventSeed % 3 !== 0;
    const tagged = throws && relay && quick;
    const dest = extra ? target : base + 1;
    const receiver = receivingDefender(target);
    const events = [{ type: 'contact', kind: 'line', toward: decision.fielder }, { type: 'safe', base: 1 }];
    if (throws) {
      if (relay) events.push({ type: 'throw', from: decision.fielder, to: 'SS' });
      events.push({ type: 'throw', from: relay ? 'SS' : decision.fielder, to: receiver });
    }
    events.push(tagged ? { type: 'out', kind: 'tag', base: dest, by: receiver } : { type: 'safe', base: dest });
    return { outs: Number(tagged), runs: Number(!tagged && dest === 0), bases: 1 | (!tagged && dest ? 1 << (dest - 1) : 0),
      events, path: 'line', fielder: decision.fielder, relay: throws && relay ? 'SS' : undefined, target: throws ? target : null,
      retiredRunner: tagged ? base : null, batterBase: 1, moves: { B: 1, [base]: dest },
      rulings: scoringRulings({ events }, decision.fielder),
      detail: '外野安打，打者上一垒。' + (extra ? '前位跑者抢' + baseNames[target] + '。'
        + (throws ? relay ? '外野经游击手中继回传。' : '外野直接长传。' : '外野留球。')
        + (tagged ? '守备先接稳并触杀跑者。' : '跑者先触垒，' + (dest ? '安全上垒。' : '得一分。'))
        : '前位跑者只推进到' + baseNames[dest] + '。') };
  }

  function playDelivery(state, choice) {
    const opponentBunt = batting(state) !== state.team && state.outs < 2 && [1, 4].includes(state.bases)
      && state.eventSeed % 29 === 3;
    const bunt = opponentBunt || ['buntLeft', 'buntRight', 'squeeze'].includes(choice);
    const direction = swingDirections[choice];
    const approach = choice === 'takePitch' ? 'take' : direction || bunt || choice === 'swing' ? 'swing' : undefined;
    let delivery = core.resolveDelivery(state.eventSeed, state.count, { target: pitchTargets[choice], approach, direction });
    if (bunt && delivery.call === 'foul') delivery = { ...delivery, call: 'foulBunt' };
    const location = ({ middle: '中央来球', inside: '内角来球', outside: '外角来球', low: '低球' })[delivery.target]
      + (delivery.inZone ? '进好球带' : '偏出好球带');
    const action = bunt ? '尝试触击' : delivery.swung ? '挥棒' : '放过这球';
    if (delivery.call !== 'fair') {
      const result = judgePitch(state, delivery.call);
      const followup = bunt ? null : pitchFollowup(state, delivery, result);
      const detail = location + ' · ' + action + '。' + result.detail;
      const sound = followup?.kind === 'catcherPickoff';
      return { ...result, delivery, ...(followup ? { pitchFollowup: followup,
        ...(sound ? {} : { path: 'loosePitch', ballHolder: undefined, throwers: undefined }) } : {}),
        detail: detail + (followup ? sound ? '捕手接稳，留意离垒跑者。'
          : '球滚离本垒，跑者有机会进垒。' : '') };
    }
    if (bunt) {
      const fielder = choice === 'buntLeft' || (opponentBunt && state.eventSeed % 2 === 0) ? '3B' : 'P';
      return { outs: 0, runs: 0, bases: state.bases, path: 'pitch', moves: {}, pitched: true, stage: '投球',
        pitchCall: 'fair', delivery, contactPath: 'ground', fielder,
        pitchFollowup: { kind: 'bunt', base: state.bases === 1 ? 1 : 3, fielder,
          squeeze: choice === 'squeeze' || (opponentBunt && state.bases === 4), late: state.eventSeed % 3 === 0 },
        detail: location + ' · 触击界内。' + roles[fielder] + '上前捡球。' };
    }
    const event = core.scheduleContactEvent(state, state.eventSeed, state.scheduledEvent, direction);
    const next = applyMatchEvent({ ...state, inPlay: true }, event);
    const decision = getDecision(next);
    const kind = next.contactKind;
    const contactPath = ['ground', 'groundPlate', 'forceThirdGround', 'doublePairGround', 'loadedGround'].includes(kind)
      ? 'ground' : ['single', 'relayHome', 'loadedSingle', 'timePlay'].includes(kind) ? 'line' : 'fly';
    return { outs: 0, runs: 0, bases: state.bases, path: 'pitch', moves: {}, pitched: true, stage: '投球',
      pitchCall: 'fair', delivery, contactPath, fielder: decision.fielder, contactEvent: event,
      detail: location + ' · 挥棒打进界内。' + decision.title + '。接下来处理这颗击球。' };
  }

  function runThirdStrikeRace(state, choice) {
    const safe = ['raceFirst', 'holdBall', 'observeRace'].includes(choice);
    const gaveUp = choice === 'stopRunning';
    const judged = core.resolveThirdStrikeRace(state, safe);
    const events = safe ? [{ type: 'safe', base: 1 },
      ...Object.values(judged.moves).map(base => ({ type: 'safe', base }))]
      : [{ type: 'out', kind: 'batter-before-first', base: 1, ...(gaveUp ? {} : { by: '1B' }) }];
    if (!safe && !gaveUp) events.unshift({ type: 'throw', from: 'C', to: '1B' });
    return { ...judged, endsAtBat: true, stage: '不死三振', events, path: 'thirdStrikeRace',
      moves: { ...judged.moves, ...(!gaveUp ? { B: 1 } : {}) }, batterBase: safe ? 1 : null,
      ballHolder: !safe && !gaveUp ? '1B' : 'C',
      throwers: !safe && !gaveUp ? ['C', '1B'] : undefined, throwTarget: !safe && !gaveUp ? 1 : undefined,
      rulings: [{ base: 1, safe, label: safe ? '不死三振上垒' : gaveUp ? '放弃跑垒' : '打者到垒前出局' },
        ...Object.values(judged.moves).map(base => ({ base, safe: true }))],
      detail: gaveUp ? '打者放弃跑垒，离开本垒区，判出局。' : safe
        ? '打者先于守备处理安全上一垒。三振记录保留，出局数不增加。'
          + (judged.runs ? '满垒强迫进垒，三垒跑者得分。' : '')
        : '捕手捡球传一垒，打者到一垒前被处理出局。' };
  }

  function runPlay(state, decision, choice) {
    const { base } = decision;
    const from = baseNames[base];
    const next = baseNames[(base + 1) % 4];
    const result = { outs: 0, runs: 0, bases: state.bases, path: null, moves: {}, ballHolder: 'P',
      stage: '投球前' };
    if (choice === 'holdLead') {
      if (state.scheduledEvent === 'pickoff') {
        const pickoff = core.resolvePickoff(state, base);
        return { ...result, running: { base, phase: 'rundown', holder: pickoff.holder, fixedLead: true },
          path: 'pickoff', stage: '传球', target: base, ballHolder: pickoff.holder,
          throwers: ['P', pickoff.holder], events: pickoff.events,
          detail: '你保持离垒。投手传向' + from + '牵制，' + roles[pickoff.holder] + '接球。接下来选择折返或尝试冲下一垒。' };
      }
      const pitch = judgePitch(state, 'ball');
      return { ...pitch, path: 'pitch', ...(pitch.endsAtBat ? {} : { running: { base, phase: 'readPitch' } }),
        detail: '你保持离垒，观察到投手投球，捕手接稳。' + pitch.detail +
          (pitch.endsAtBat ? '' : '下一步选择回垒或尝试盗垒。') };
    }
    if (decision.type === 'readPitch' && choice !== 'stealBase') return { ...result, stage: '跑垒',
      ballHolder: 'C', moves: { [base]: base }, detail: '捕手持球。你折返回' + from + '并安全触垒。' };
    if (decision.type === 'readPitch') {
      const target = (base + 1) % 4;
      const receiver = receivingDefender(target);
      const safe = longDelivery(state);
      return { ...result, stage: '跑垒', path: 'catcherThrow', target, ballHolder: receiver, throwers: ['C', receiver],
        events: [{ type: 'throw', from: 'C', to: receiver }, safe ? { type: 'safe', base: target }
          : { type: 'out', kind: 'tag', base: target, by: receiver }],
        moves: { [base]: target }, retiredRunner: safe ? null : base, outs: Number(!safe),
        bases: (state.bases & ~(1 << (base - 1))) | (safe ? 1 << (target - 1) : 0),
        rulings: [{ base: target, safe, label: safe ? '安全' : '触杀' }],
        detail: '捕手已持球，看到跑者启动后回传' + baseNames[target] + '。'
          + (safe ? '跑者先触垒，安全上垒。' : '守备先接到球，在跑者触垒前完成触杀。') };
    }
    if (['takeLead', 'watchRunner', 'drawThrow', 'pickoff'].includes(choice)) {
      const rundown = choice === 'drawThrow' || choice === 'pickoff';
      const pickoff = rundown ? core.resolvePickoff(state, base) : null;
      return { ...result, running: { base, phase: rundown ? 'rundown' : 'lead', ...(pickoff ? { holder: pickoff.holder } : {}) },
        path: rundown ? 'pickoff' : null, target: base,
        ballHolder: pickoff?.holder ?? 'P',
        ...(pickoff ? { stage: '传球', throwers: ['P', pickoff.holder], events: pickoff.events } : {}),
        moves: { [base]: rundown ? 'rundown' : 'lead' },
        detail: pickoff ? '投手传向' + from + '牵制，' + roles[pickoff.holder] + '接球。跑者被堵在两垒之间。'
          : from + '跑者稍微离垒。投手仍持球，垒况保持不变。' };
    }
    if (decision.type === 'rundown') {
      const holder = state.running.holder ?? receivingDefender(base);
      const { outs, bases, destination, safe, throwTo, throwTarget, events } = core.resolveRundown(state, { base, holder }, choice);
      return { ...result, outs, bases, events, path: 'rundown', stage: '夹杀', target: destination, throwTarget,
        throwers: throwTo ? [holder, throwTo] : undefined, ballHolder: throwTo ?? holder,
        moves: { [base]: destination }, retiredRunner: safe ? null : base, rulings: [{ base: destination, safe }],
        detail: safe ? '跑者折返回' + from + '并安全触垒。' : roles[holder] + '在跑者触垒前完成触杀。' };
    }
    if (choice === 'letPitch' && !canSteal(state, base)) {
      return { ...result, path: 'pitch', pitched: true, stage: '投球', ballHolder: 'C',
        throwers: ['P', 'C'], moves: { [base]: base },
        detail: '投手投球，捕手接住。跑者返回' + from + '，垒况保持不变。' };
    }
    const stealing = choice === 'stealBase' || (choice === 'letPitch' && canSteal(state, base));
    const destination = stealing ? base + 1 : base;
    const safe = !stealing || longDelivery(state);
    const remaining = safe ? (state.bases & ~(1 << (base - 1))) | (1 << (destination - 1))
      : state.bases & ~(1 << (base - 1));
    const throwers = stealing ? ['P', 'C', receivingDefender(destination)] : undefined;
    return { ...result, outs: safe ? 0 : 1, bases: remaining, target: destination,
      path: stealing ? 'steal' : null, stage: stealing ? '投球' : '投球前',
      pitched: stealing, runnerBase: base, retiredRunner: safe ? null : base, throwers, throwTarget: destination, ballHolder: throwers?.at(-1) ?? 'P',
      moves: { [base]: destination }, rulings: [{ base: destination, safe }],
      detail: stealing ? ('跑者盗' + next + (safe ? '成功，先于传球到垒。' : '时被守备员持球触杀。'))
        : '跑者折返回' + from + '并安全触垒。' };
  }

  function playerBaseAfter(state, result, plateCompleted) {
    if (!playsContinuously(state) || batting(state) !== state.team) return null;
    if (activeRole(state) === 'B' && plateCompleted) return result.batterBase ?? null;
    const base = state.playerBase;
    if (!base) return null;
    const destination = result.moves[base];
    if (!Number.isInteger(destination)) return base;
    const retired = result.rulings?.some(ruling => ruling.base === destination && !ruling.safe);
    return retired || destination === 0 ? null : destination;
  }

  function recordedEvents(result) {
    if (result.events) return result.events;
    const events = [];
    if (result.pitched) events.push({ type: 'pitch', ...(result.delivery ?? (result.pitchCall ? { call: result.pitchCall } : {})) });
    if (result.pitchFollowup) events.push({ type: 'pitch_followup', kind: result.pitchFollowup.kind });
    if (result.pitchResult === 'walk') events.push({ type: 'walk' });
    if (result.pitchResult === 'hitByPitch') events.push({ type: 'hit_by_pitch' });
    if (result.strikeoutReason) events.push({ type: 'strikeout', reason: result.strikeoutReason });
    if (['ground', 'fly', 'line'].includes(result.path)) {
      events.push({ type: 'contact', kind: result.path, toward: result.fielder });
    }
    for (let i = 1; i < (result.throwers?.length ?? 0); i++) {
      events.push({ type: 'throw', from: result.throwers[i - 1], to: result.throwers[i] });
    }
    for (const ruling of result.rulings ?? []) {
      if (ruling.safe) events.push({ type: 'safe', base: ruling.base });
      else if (ruling.label !== '三振') events.push({ type: 'out', kind: 'tag', base: ruling.base,
        ...(result.path === 'steal' && result.ballHolder ? { by: result.ballHolder } : {}) });
    }
    return events;
  }

  function play(state, choice) {
    const decision = getDecision(state);
    if (state.complete || !Object.hasOwn(decision.choices, choice)) throw new Error('Invalid match decision');
    if (choice === 'revealContact') {
      return { next: { ...state, contactReady: true }, revealContact: true };
    }
    const { bases, outs } = state;
    const assignment = decision.assignments?.[choice];
    const supportsForce = assignment?.point === 'second' && decision.type === 'ground' && occupied(state, 1);
    const scheduledPitch = decision.type === 'scheduledPitch' ? state.scheduledEvent : null;
    const takeCall = scheduledPitch === 'foul' ? 'strike' : scheduledPitch ??
      (state.eventSeed === undefined && state.sequence % 5 < 4 ? 'ball' : 'strike');
    const pitchCall = scheduledPitch && choice === 'auto' ? scheduledPitch : { takePitch: takeCall,
      foulPitch: 'foul', pitchZone: 'strike', pitchEdge: 'ball', buntFoul: 'foulBunt',
      insidePitch: 'hitByPitch', lowStrike: 'uncaughtStrike' }[choice];
    const runningPitch = ['stealDrill', 'firstThirdSteal'].includes(decision.type);
    const delivering = decision.type === 'pitchDelivery' && !['takeLead', 'watchRunner'].includes(choice);
    const contact = !delivering && !pitchCall && !state.pitchFollowup && !state.thirdStrikePending && !state.running && !runningPitch &&
      !['takeLead', 'watchRunner'].includes(choice);
    let result;
    if (state.pitchFollowup) {
      result = playPitchFollowup(state, choice);
    } else if (state.thirdStrikePending) {
      result = runThirdStrikeRace(state, choice);
    } else if (delivering) {
      result = playDelivery(state, choice);
    } else if (pitchCall) {
      result = judgePitch(state, pitchCall);
    } else if (decision.type === 'firstThirdSteal') {
      result = playFirstThirdSteal(state, choice, assignment);
    } else if (decision.type === 'stealDrill') {
      result = playSteal(state, decision, choice, assignment);
    } else if (!contact) {
      const isBattingTeam = batting(state) === state.team;
      const defaultAction = defaultRunningAction(state, isBattingTeam, decision.type);
      const runnerAction = choice === 'receivePickoff' ? 'pickoff'
        : choice === 'holdRunner' ? 'letPitch' : choice === 'auto' || assignment ? defaultAction : choice;
      const returnToPitch = state.pitchMode && controlsDelivery(state) && runnerAction === 'letPitch';
      result = runPlay(state, decision, returnToPitch ? 'returnBase' : runnerAction);
      if (result.pitched && !result.pitchCall) result = judgePitch(state, 'ball', result);
    } else if (decision.type === 'extraBase') {
      result = playExtraBase(state, decision, choice);
    } else if (decision.type === 'forceThirdGround' && !hits[choice]) {
      result = playForceThird(state, decision, choice, assignment);
    } else if (decision.type === 'infieldFly') {
      result = playInfieldFly(state, decision, choice, assignment);
    } else if (decision.type === 'retouchFly' && !hits[choice]) {
      result = playRetouch(state, decision, choice);
    } else if (decision.type === 'relayHome' && !hits[choice]) {
      result = playHomeRelay(state, decision, choice);
    } else if (['loadedGround', 'loadedSingle'].includes(decision.type) && !hits[choice]) {
      result = playLoadedBases(state, decision, choice, assignment);
    } else if (decision.type === 'coordinatedFly' && !hits[choice]) {
      result = playCoordinatedFly(state, decision, choice, assignment);
    } else if (['tagUpThird', 'groundPlate', 'timePlay'].includes(decision.type) && !hits[choice]) {
      result = playThirdBase(state, decision, choice, assignment);
    } else if (decision.type === 'fly' && state.fieldingEvent && !hits[choice]) {
      const fielder = decision.fielder;
      const sendsBack = choice === 'returnFirst';
      const judged = core.resolveCatch(state, fielder, sendsBack ? { throwTo: '1B' } : {});
      const returns = outs < 2 && occupied(state, 1);
      result = { ...judged, bases, fielder, path: 'fly', target: sendsBack ? 1 : null,
        events: returns ? [...judged.events, { type: 'safe', base: 1 }] : judged.events,
        moves: { ...(occupied(state, 1) ? { 1: returns ? 1 : 2 } : {}), B: 1 }, retiredRunner: 'B',
        rulings: [{ position: fielder, safe: false, label: '接杀' }, ...(returns ? [{ base: 1, safe: true, label: '回垒' }] : [])],
        detail: outs === 2 ? '外野完成接杀，这是第三个出局。'
          : returns ? (sendsBack ? '外野接杀后回传一垒，' : '外野完成接杀，') + '原一垒跑者及时回到一垒。'
            : state.bases ? '外野完成接杀，跑者留在原垒。' : '外野完成接杀。' };
    } else if (decision.type === 'single' && state.fieldingEvent && !hits[choice]) {
      const fielder = decision.fielder;
      const onFirst = occupied(state, 1);
      const covering = !onFirst && assignment?.point === 'second';
      const returning = choice === 'returnSecond' || covering;
      const receiver = covering ? state.role : undefined;
      const judged = core.resolveSingle(state, fielder, returning ? receiver ?? receivingDefender(2) : undefined);
      result = { ...judged, path: 'line', fielder, receiver,
        target: returning ? 2 : null, moves: { B: 1, ...(onFirst ? { 1: 2 } : {}) },
        rulings: scoringRulings(judged, fielder),
        detail: zones[fielder] + '平飞球落地形成安打，打者安全上一垒。'
          + (onFirst ? '原一垒跑者安全上二垒。' : returning ? '外野回传二垒，打者留在一垒。' : '') };
    } else if (decision.type === 'sacrifice' && choice !== 'contact' && !hits[choice]) {
      const tagged = Boolean(bases & 2) && ['risk', 'cutoff', 'early', 'wait'].includes(choice);
      const advance = Boolean(bases & 2) && choice === 'advance';
      const keepsBall = choice === 'hold' && batting(state) !== state.team;
      const timing = { plateTime: choice === 'wait' ? 7 : 5, tagTime: tagged ? 6 : undefined,
        throwTo: keepsBall ? undefined : tagged ? '3B' : 'C' };
      const judged = core.resolveCatch(state, 'RF', timing);
      const run = judged.runs;
      const remaining = (bases & 1) | (advance ? 4 : tagged ? 0 : bases & 2);
      const detail = !run ? '三垒跑者等接稳再启动，本垒踩晚于三垒触杀，得分不计。'
        : choice === 'wait' && tagged ? '二垒跑者在三垒被触杀，成为第二个出局。先前在三垒的跑者随后踩本垒得分。'
        : tagged ? '右外野完成接杀。二垒跑者在三垒被触杀，领先跑者已踩本垒，得分有效。'
          : advance ? '三垒跑者得分，二垒跑者等球通过中继后安全上三垒。'
            : '右外野完成接杀，三垒跑者合法启动并踩本垒。';
      result = { ...judged, bases: remaining, detail, path: 'sacrifice', fielder: 'RF',
        rulings: [{ position: 'RF', safe: false, label: '接杀' }, ...(run ? [{ base: 0, safe: true }] : []),
          ...(tagged || advance ? [{ base: 3, safe: advance, label: tagged ? '触杀' : undefined }] : [])],
        target: keepsBall ? null : tagged ? 3 : 0, moves: { 3: 0, ...(advance || tagged ? { 2: 3 } : {}) } };
    } else if (choice === 'double') {
      const ended = outs === 1;
      const late = state.groundVariant === 'slow';
      const judged = core.resolveGroundBall(state, 'SS', late ? 'second' : 'double', '2B');
      const events = late ? [...judged.events.slice(0, -1),
        { type: 'throw', from: '2B', to: '1B' }, { type: 'safe', base: 1 }] : judged.events;
      result = {
        ...judged, events, path: 'ground', fielder: 'SS', transfers: [2, 1], lateDoublePlay: late, batterBase: late ? 1 : null,
        moves: { B: 1, 1: 2, ...(bases & 2 ? { 2: 3 } : {}), ...(bases & 4 ? { 3: 0 } : {}) },
        rulings: [{ base: 2, safe: false, label: '封杀' }, late ? { base: 1, safe: true, label: '打者先触垒' }
          : { base: 1, safe: false, label: '打者出局' }],
        detail: late ? '游击手横移接慢滚地滚球，二垒手赶到后完成封杀。接球后转传晚于打者踩一垒，只取得一个出局。'
          : '守备完成 6-4-3 双杀。' + (ended ? '第三出局发生在打者到达一垒前，本球不计分。' : judged.runs ? '原三垒跑者在本球回本垒得分。' : '')
      };
    } else if (decision.type === 'ground' && choice !== 'contact' && !hits[choice]) {
      const lead = choice === 'lead' || supportsForce;
      const covering = supportsForce ? state.role : receivingDefender(2, decision.fielder);
      const judged = core.resolveGroundBall(state, decision.fielder, lead ? 'second' : 'first', covering);
      const defender = roles[decision.fielder];
      const detail = lead ? defender + '传二垒，封杀原一垒跑者。打者安全到一垒。'
        : defender + '传一垒，一垒手在打者到垒前接球踩垒。打者出局。' + (bases ? '其他跑者按本球设定推进。' : '');
      result = { ...judged,
        detail: detail + ((bases & 4) && outs === 2 ? '这次第三出局使本球得分无效。' : ''), path: 'ground',
        fielder: decision.fielder, receiver: supportsForce ? state.role : undefined, batterBase: lead ? 1 : null,
        rulings: lead ? [{ base: 2, safe: false, label: '封杀' }, { base: 1, safe: true }]
          : [{ base: 1, safe: false, label: '打者出局' }],
        retiredRunner: lead ? 1 : 'B',
        target: lead ? 2 : 1, moves: { B: 1, ...(bases & 1 ? { 1: 2 } : {}),
          ...(bases & 2 ? { 2: 3 } : {}), ...(bases & 4 ? { 3: 0 } : {}) } };
    } else {
      const fielder = hits[choice] ?? (outfield.includes(decision.fielder) ? decision.fielder : 'CF');
      const shape = hits[choice] && ['ground', 'line', 'fly'][(state.round + outfield.indexOf(fielder)) % 3];
      const safe = choice !== 'flyout' && shape !== 'fly';
      const caught = !safe ? core.resolveCatch(state, fielder) : null;
      const stretch = choice === 'stretch';
      const tryHome = stretch && activeRole(state) === 'R2' && Boolean(bases & 2);
      const arrival = ((bases << 1) & 7) | 1;
      result = {
        outs: caught?.outs ?? Number(stretch),
        events: caught?.events,
        runs: safe && (bases & 4) ? 1 : 0,
        batterBase: safe && (!stretch || tryHome) ? 1 : null,
        bases: !safe ? bases : stretch ? arrival & ~(tryHome ? 4 : 1) : arrival,
        detail: !safe ? zones[fielder] + '高飞球被接杀，跑者留垒。'
          : tryHome ? '打者安全上垒，原二垒跑者多跑一个垒，在本垒被触杀。'
            : stretch ? '打者先安全触一垒，随后抢二垒时被触杀。'
              : (shape === 'ground' ? '地滚球穿越内野，滚向' : '平飞球落入') + zones[fielder] + '空当，打者安全上一垒，原有跑者各前进一个垒。',
        path: safe ? shape || 'line' : 'fly', fielder,
        rulings: !safe ? [{ position: fielder, safe: false, label: '接杀' }]
          : [{ base: 1, safe: true }, ...(stretch ? [{ base: tryHome ? 0 : 2, safe: false, label: '触杀' }] : [])],
        target: stretch ? (tryHome ? 0 : 2) : null,
        moves: safe ? { B: stretch && !tryHome ? 2 : 1, ...(bases & 1 ? { 1: 2 } : {}),
          ...(bases & 2 ? { 2: tryHome ? 0 : 3 } : {}), ...(bases & 4 ? { 3: 0 } : {}) } : { B: 1 }
      };
    }
    const offLine = state.inPlay && decision.type === 'ground' && state.bases === 0 && state.eventSeed % 7 === 1
      && (choice === 'auto' || assignment) && state.role === 'RF';
    if ((choice === 'rushFirst' && state.eventSeed % 3 !== 0) || offLine) {
      const backup = offLine && choice === 'backFirst';
      const bag = offLine && !backup ? 2 : 1;
      const moves = { B: bag, ...(occupied(state, 1) ? { 1: 2 } : {}) };
      result = { ...result, outs: 0, bases: occupied(state, 1) ? 3 : 1 << (bag - 1), batterBase: bag,
        retiredRunner: null, moves,
        events: [{ type: 'contact', kind: 'ground', toward: result.fielder },
          { type: 'throw', from: result.fielder, to: '1B' }, { type: 'error', by: result.fielder }, { type: 'safe', base: bag }],
        rulings: [{ base: bag, safe: true }], throwError: true, backupError: backup,
        detail: roles[result.fielder] + '传球偏离一垒。' + (backup ? '右外野手补防拦下球，打者止于一垒。'
          : bag === 2 ? '球越过一垒手，打者趁机上二垒。' : '一垒手离垒拦球，打者安全上一垒。') +
          (occupied(state, 1) ? '原跑者安全进二垒。' : '') };
    }
    if (choice === 'rushFirst' && !result.throwError) result.detail = '快传到位。' + result.detail;
    if (choice === 'infieldIn') result.infieldIn = true;
    if (choice === 'infieldIn' || choice === 'normalDepth') result.detail =
      (choice === 'infieldIn' ? '内野趋前，接球后优先阻止本垒得分。' : '保持常规站位，优先处理一垒出局。') + result.detail;
    if (assignment) result.support = { role: state.role, ...assignment };
    if (contact || state.pitchFollowup?.kind === 'bunt') {
      result.stage = '击球结果';
      if (result.throws) {
        result.throwers = [result.fielder, ...result.throws.map(leg => leg.receiver)];
        result.ballHolder = result.throwers.at(-1);
      } else if (result.transfers) {
        result.throwers = ['SS', '2B', '1B'];
        result.ballHolder = '1B';
      } else if (result.relay) {
        const receiver = Number.isInteger(result.target) ? receivingDefender(result.target, result.fielder) : undefined;
        result.throwers = [result.fielder, result.relay, ...(receiver ? [receiver] : [])];
        result.ballHolder = receiver ?? result.relay;
      } else if (Number.isInteger(result.target)) {
        const receiver = result.backupError ? 'RF' : result.receiver ?? receivingDefender(result.target, result.fielder);
        result.throwers = [result.fielder, ...(result.backupError ? ['1B'] : [receiver])];
        result.ballHolder = receiver;
      } else {
        result.ballHolder = result.fielder;
      }
    }
    const plateCompleted = contact || Boolean(result.endsAtBat);
    const transition = core.advanceGame(state, { ...result, plateCompleted,
      pitched: Boolean((state.running || runningPitch) && result.pitched) }, choice, recordedEvents(result));
    const reviewable = !delivering && Object.keys(decision.choices).filter(action => !['auto', 'revealContact'].includes(action)).length > 1;
    const { records: previousRecords, ...decisionState } = state;
    const record = { ...transition.record, scenario: decision.type, actor: { team: state.team, role: activeRole(state) },
      display: { stage: result.stage, action: decision.choices[choice], detail: result.detail,
        outs: transition.played.outs, bases: transition.played.bases },
      ...(reviewable ? { replay: { state: Object.fromEntries(Object.entries(decisionState).filter(([, value]) => value !== undefined)),
        actionId: choice } } : {}),
      ...(state.scheduledEvent ? { scheduledEvent: state.scheduledEvent } : {}) };
    const view = {
      role: state.role, team: state.team, contactReady: false, startingFielder: plateCompleted ? null : state.startingFielder,
      fieldingEvent: state.fieldingEvent === 'pickoff' && result.running ? 'pickoff' : null,
      eventSeed: state.eventSeed, scheduledEvent: result.running || result.thirdStrikePending ? state.scheduledEvent : null,
      pitchMode: state.pitchMode || state.eventSeed !== undefined, inPlay: false,
      tempo: state.tempo,
      running: transition.halfEnded ? null : result.running ?? null,
      pitchFollowup: !transition.halfEnded ? result.pitchFollowup : undefined,
      playerBase: transition.halfEnded ? null : playerBaseAfter(state, result, plateCompleted),
      records: [...previousRecords, record]
    };
    const nextState = { ...transition.next, ...view };
    const next = result.contactEvent ? applyMatchEvent({ ...nextState, inPlay: true }, result.contactEvent)
      : prepareMatchEvent(nextState, !state.running && !runningPitch);
    if (result.contactEvent && next.bases === 1 && next.outs < 2 && next.contactKind === 'ground' && next.startingFielder === 'SS') {
      next.groundVariant = result.contactEvent.seed % 3 === 0 ? 'slow' : 'clean';
    }
    return { state: { ...transition.played, ...view }, next, result,
      halfEnded: transition.halfEnded, gameEnded: transition.gameEnded, record, action: decision.choices[choice] };
  }

  function isRoutinePitch({ before, after, scenario, events }) {
    if (!['pitchDelivery', 'scheduledPitch'].includes(scenario)) return false;
    const pitch = events.find(event => event.type === 'pitch');
    return !events.some(event => event.type === 'pitch_followup') && ['ball', 'strike', 'swingMiss', 'foul'].includes(pitch?.call) &&
      Boolean(after.count) && !after.thirdStrikePending && !after.complete &&
      before.inning === after.inning && before.half === after.half &&
      before.outs === after.outs && before.bases === after.bases &&
      before.home === after.home && before.away === after.away &&
      before.battingOrder.home === after.battingOrder.home && before.battingOrder.away === after.battingOrder.away;
  }

  const fieldingTotal = Object.keys(duties).length * 3 * 8 * 4 * 3;
  return { roles, fieldingCases, fieldingTotal, drillEvents, firstBaseEvents: core.firstBaseEvents, fieldingEventAllowed: core.fieldingEventAllowed,
    start, startMatch, batting, battingSlot, playsContinuously, activeRole, playerStatus,
    receivingDefender, getDecision, play, isRoutinePitch, pitchRead, canSkipObservation, reviewDecision };
})();
if (typeof module !== 'undefined') module.exports = DiamondMatch;
