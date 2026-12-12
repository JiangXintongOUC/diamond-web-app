const DiamondMatchNarration = (() => {
  const baseNames = ['本垒', '一垒', '二垒', '三垒'];
  const fieldNames = {
    P: '投手', C: '捕手', '1B': '一垒手', '2B': '二垒手', '3B': '三垒手', SS: '游击手',
    LF: '左外野手', CF: '中外野手', RF: '右外野手'
  };
  const ballNames = { ground: '地滚球', line: '平飞球', fly: '高飞球', sacrifice: '高飞球' };

  function describe(state, decision, player) {
    const canChangeContact = Object.hasOwn(decision.choices, 'hitLeft');
    const canWatchRunner = Object.hasOwn(decision.choices, 'watchRunner');
    const canTakeLead = Object.hasOwn(decision.choices, 'takeLead');
    const bases = baseNames.slice(1).filter((_, i) => state.bases & (1 << i));
    const count = state.count ? ' 球数 ' + state.count.balls + ' 坏 ' + state.count.strikes + ' 好。' : '';
    const opening = '你是' + player + '。' + state.outs + ' 出局，' + (bases.length ? bases.join('、') + '有人。' : '垒上无人。') + count;
    if (state.pitchFollowup) {
      const pickoff = state.pitchFollowup.kind === 'catcherPickoff';
      if (state.pitchFollowup.kind === 'bunt') return { opening, observation: decision.title,
        context: '球已经触击到界内，选定优先处理的跑者。',
        phase: 'contact', path: 'ground', fielder: state.pitchFollowup.fielder };
      return { opening, observation: decision.title, context: pickoff ? '跑者还未盗垒，回传后必须触杀。'
        : '投球判罚已记入球数。跑者可自行承担风险进垒。', phase: pickoff ? 'catcherReady' : 'loosePitch' };
    }
    if (decision.type === 'thirdStrikeRace') return {
      opening: count ? opening.slice(0, -count.length) + ' 第三好球未接稳。' : opening,
      observation: '第三好球落地，捕手正准备捡球。打者还可能安全到一垒。',
      context: '球仍是活球，打者是否增加一个出局取决于接下来的一垒处理。', phase: 'loosePitch'
    };
    if (state.running?.phase === 'readPitch') return { opening, observation: decision.title,
      context: '投球已计入球数。接下来选择回垒，或趁捕手持球时冒险冲下一垒。', phase: 'catcherReady' };
    if (state.running) {
      const { base, phase } = state.running;
      const observation = phase === 'lead'
        ? baseNames[base] + '跑者已经离开原垒。投手仍持球，尚未投球。'
        : baseNames[base] + '跑者停在两垒之间。' + fieldNames[state.running.holder ?? ['C', '1B', '2B', '3B'][base]]
          + '持球，准备逼近跑者。';
      return { opening, observation, context: decision.description, phase, base };
    }
    if (decision.type === 'pitchDelivery') {
      const choosingLocation = Object.hasOwn(decision.choices, 'aimMiddle');
      const batting = Object.hasOwn(decision.choices, 'takePitch');
      return {
        opening, observation: '投手持球，打者在本垒准备。' + (canTakeLead ? baseNames[decision.base] + '跑者可以先试探离垒。' : ''),
        context: choosingLocation ? '选择瞄准位置。边缘球更容易偏出好球带，中央球更容易被打进界内。'
          : batting ? '可以看球，也可以挥棒并选择想打的方向。来球到达后才判好坏球、挥空、界外或界内。'
            : '观察这一球的投打和裁判判罚。', phase: 'pitch'
      };
    }
    if (canChangeContact) return {
      opening, observation: '投手持球，打者在本垒准备。',
      context: '观察跑者和守备站位，再决定想把球打向哪里。', phase: 'pitch'
    };
    if (canWatchRunner || canTakeLead) return {
      opening, observation: baseNames[decision.base] + '跑者在原垒附近观察投手。投手仍持球。',
      context: canTakeLead ? '可以稍微离垒试探投手，也可以观察打者这球怎么处理。'
        : '球还没打出。你可以盯跑者，或先看击球结果，再选传球和补位。',
      phase: 'pitch', base: decision.base
    };
    if (decision.type === 'fieldSetup' || decision.type === 'scheduledPitch') return {
      opening, observation: '投手持球，打者在本垒准备。',
      context: decision.type === 'scheduledPitch' ? '看这一球的投打结果，留意球数和打席是否变化。'
        : '先决定怎样投这一球，或查看打者击球后再安排守备。', phase: 'pitch'
    };
    if (decision.type === 'firstThirdSteal') return {
      opening, observation: '投手投球，一垒跑者启动，三垒跑者观察捕手是否传球。',
      context: state.count?.balls === 3 ? '这颗坏球将形成保送。原一垒跑者获判进二垒，三垒跑者仍可自行选择冲本垒。'
        : '处理二垒要对跑者触杀。若三垒跑者先触本垒，即使后续触杀成为第三出局，仍可计分。',
      phase: 'pairedSteal'
    };
    if (decision.type === 'stealDrill') return {
      opening, observation: '投手投出一颗偏低的球，' + baseNames[decision.base] + '跑者已向' + baseNames[decision.target] + '起跑。',
      context: decision.base === 2 ? '三垒手接应捕手传球。就算打者保送，原二垒跑者仍需自己抢三垒。'
        : '看跑者的起步和二垒接应。若主审判第四坏球，原跑者获判进二垒。',
      phase: 'steal', base: decision.base, target: decision.target
    };
    if (decision.type === 'coordinatedFly') return {
      opening, observation: '右外野高飞球。二垒和三垒跑者都在看外野手是否接到球。',
      context: state.outs === 2 ? '接杀就是第三个出局，跑者触本垒也不计分。'
        : '三垒跑者重新触垒后决定是否抢本垒，二垒跑者等前位离开三垒，再看回传路线。传三垒要持球触杀。',
      phase: 'contact', fielder: decision.fielder, path: 'sacrifice'
    };
    if (decision.type === 'tagUpThird') return {
      opening, observation: '深远高飞球飞向右外野。' + (state.outs === 2 ? '已有两出局，三垒跑者随击球启动。'
        : '三垒跑者准备重新触垒后冲本垒。'),
      context: state.outs === 2 ? '接杀即为第三个出局，三垒跑者即使跑过本垒也不能得分。'
        : '接杀后比较跑者和回传的速度。跑者可在守备员首次触球后从原垒出发。',
      phase: 'contact', fielder: decision.fielder, path: 'sacrifice'
    };
    if (decision.type === 'groundPlate') return {
      opening, observation: '地滚球滚向三垒手，原三垒跑者启动冲本垒。',
      context: state.bases === 5 ? '三垒跑者没有被迫进垒，传本垒要触杀。原一垒跑者被迫进二垒，所以二垒可以封杀。'
        : '三垒跑者没有被迫进垒。传本垒要持球触杀，传一垒可优先处理打者。',
      phase: 'contact', fielder: decision.fielder, path: 'ground'
    };
    if (decision.type === 'timePlay') return {
      opening, observation: '平飞球在右外野落地，三垒跑者冲本垒，打者过一垒后尝试抢二垒。',
      context: '打者若先安全触一垒，再在二垒被触杀，就要比较第三出局和三垒跑者触本垒的先后。',
      phase: 'contact', fielder: decision.fielder, path: 'line'
    };
    if (decision.type === 'loadedGround') return {
      opening, observation: '地滚球滚向' + fieldNames[decision.fielder] + '。三个跑者都被迫往下一垒推进。',
      context: state.outs === 2 ? '只需再拿一个出局。第三出局若是封杀或打者触一垒前出局，本球无分。'
        : decision.fielder === 'P' ? '捕手可先接球踩本垒封杀，再转传一垒争取双杀。'
          : '本垒有封杀机会。先传一垒虽能处理打者，但可能让三垒跑者得分。',
      phase: 'contact', fielder: decision.fielder, path: 'ground'
    };
    if (decision.type === 'loadedSingle') return {
      opening, observation: '平飞球在右外野落地。原三垒跑者冲本垒，原一垒跑者准备绕二垒观察传球。',
      context: '跑者安全触二垒后若离开垒包，守备必须持球触杀。这个第三出局要与三垒跑者触本垒比较先后。',
      phase: 'contact', fielder: decision.fielder, path: 'line'
    };
    if (decision.type === 'forceThirdGround') return {
      opening, observation: '地滚球滚向游击手。一、二垒跑者加速向下一垒推进。',
      context: '打者上垒会迫使原二垒跑者进三垒。三垒手接球踩垒可完成封杀。先让打者出局会解除这条强迫进垒关系。',
      phase: 'contact', fielder: decision.fielder, path: 'ground'
    };
    if (decision.type === 'infieldFly') return {
      opening, observation: decision.caught ? '游击手在球落地前接住高飞球。'
        : '游击手没接住高飞球，球在界内落地。',
      context: state.outs === 2 ? (decision.caught ? '两出局不适用内野高飞球规则，这次普通接杀结束半局。'
        : '两出局不适用内野高飞球规则。球落地后仍有封杀，三垒手可以接球踩垒。')
        : (decision.caught ? '裁判已宣告内野高飞球，打者出局。球被接住，离垒跑者要重新触原垒。'
          : '裁判已宣告内野高飞球，打者出局。球仍活着，原跑者无需回踩，可自行选择进垒。'),
      phase: 'contact', fielder: decision.fielder, path: 'fly'
    };
    if (decision.type === 'retouchFly') return {
      opening, observation: state.outs === 2 ? '左外野高飞球，二垒跑者随击球启动。'
        : '左外野高飞球，原二垒跑者已离垒，要准备折返。',
      context: state.outs === 2 ? '接稳就是第三个出局。' : '比较回传二垒和跑者重新触垒的时间。申诉时守备员要持球触原垒。',
      phase: 'contact', fielder: decision.fielder, path: 'fly'
    };
    if (decision.type === 'relayHome') return {
      opening, observation: '平飞球在中外野落地，二垒跑者正冲向三垒并看本垒。',
      context: '观察中继与捕手的位置。回传本垒要在跑者触本垒前持球触杀。',
      phase: 'contact', fielder: decision.fielder, path: 'line'
    };
    if (decision.type === 'fly') return {
      opening, observation: '高飞球飞向' + fieldNames[decision.fielder] + '。' +
        (state.bases & 1 ? state.outs === 2 ? '两出局，原一垒跑者随击球启动。' : '原一垒跑者离垒观察是否接杀。' : ''),
      context: state.outs === 2 ? '接稳就是第三个出局。' : state.bases & 1 ? '接杀后留意跑者是否重新触及一垒。' : '先判断落点，接稳来球。',
      phase: 'contact', fielder: decision.fielder, path: 'fly'
    };
    if (decision.type === 'single' && state.fieldingEvent === 'single') return {
      opening, observation: '平飞球在' + fieldNames[decision.fielder] + '身前落地。打者已冲向一垒。'
        + (state.bases & 1 ? '原一垒跑者开始向二垒推进。' : ''),
      context: state.bases === 0 ? '打者有时间安全触一垒。控球或回传，限制打者继续抢二垒。'
        : '控制落地球，中继和补垒队员准备接应回传。', phase: 'contact', fielder: decision.fielder, path: 'line'
    };
    if (decision.type === 'ground' && state.bases === 0) return {
      opening, observation: '地滚球滚向' + fieldNames[decision.fielder] + '。打者已经冲向一垒。',
      context: state.outs === 2 ? '一垒手在打者到垒前接球踩垒，就能拿到第三个出局。'
        : '持球人传一垒，一垒手在打者到达前接球踩垒，其他队友准备补防漏传。',
      phase: 'contact', fielder: decision.fielder, path: 'ground'
    };
    if (decision.type === 'ground') return {
      opening, observation: '打者击出一颗地滚球，球正滚向' + fieldNames[decision.fielder] + '。' +
        (state.bases === 3 ? '一、二垒跑者都已启动。' : '一垒跑者已经启动。'),
      context: state.outs === 2
        ? '只需再取一个出局就能结束半局。看清一垒和二垒谁已就位，再选能稳妥完成的传球。'
        : '观察谁能接球、谁能补二垒，再决定先取一个出局，还是争取双杀。',
      phase: 'contact', fielder: decision.fielder, path: 'ground'
    };
    if (decision.type === 'sacrifice') return {
      opening, observation: '球飞往右外野深处，右外野手正向落点移动，垒上跑者观察接球。',
      context: '注意外野手首次触球和接稳之间的时机，以及中继和本垒的位置。',
      phase: 'contact', fielder: 'RF', path: 'sacrifice'
    };
    return {
      opening, observation: '打者把球打向' + fieldNames[decision.fielder] + '附近的空当，外野手开始横移。',
      context: decision.description, phase: 'contact', fielder: decision.fielder, path: 'line'
    };
  }

  const notes = {
    swing: ['挥击来球。', '可能挥空、打出界外或把球打进界内。'],
    runFirst: ['球已进入场内，打者跑向一垒。', '上垒或出局由已发生的击球与守备处理决定。'],
    hold: ['稳住已有的位置和出局数。', '如果接杀后有空当，留垒会放弃额外进垒机会。'],
    advance: ['等传球通过中继，利用本垒方向的传球空当。', '若中继截球转传，三垒仍可能形成触杀。'],
    risk: ['尝试让守备转向三垒，为本垒跑者争取机会。', '提前启动会暴露传球目标，若触杀先于踩本垒且是第三出局，得分可能无效。'],
    early: ['利用首次触球后的合法启动时机。', '仍需跑在回传和本垒触杀之前。'],
    wait: ['接稳后再启动，容易确认球已经被接杀。', '晚启动会给回传或三垒触杀留出更多时间。'],
    plate: ['把传球重点放在阻止三垒跑者得分。', '二垒跑者可能趁球继续向本垒时进三垒。'],
    cutoff: ['把球送向三垒，争取触杀冲三垒的跑者。', '三垒原有跑者可能先得分，若触杀是第三出局，要比较触杀和踩本垒的先后。'],
    first: ['优先完成一垒的处理。', '先让打者出局会解除原一垒跑者的强迫进垒关系。'],
    lead: ['优先拿掉向二垒推进的原一垒跑者。', '只处理二垒时，打者可能留在一垒。'],
    double: ['借二垒手接应连续争取两个出局。', '转传慢半拍时，可能只能拿到二垒的封杀。'],
    contact: ['争取让球落在守备空当。', '结果取决于落点，其他跑者仍要判断推进时机。'],
    stretch: ['利用守备传接球的时间争取额外进垒。', '接球和补位及时，跑者可能在到垒前被触杀。'],
    flyout: ['尝试更深的击球落点。', '外野手能覆盖落点时，可能被接杀。'],
    takeLead: ['缩短启动后的跑垒距离。', '离垒越远，越容易引来牵制。下一阶段可选择回垒或判断是否盗垒。'],
    watchRunner: ['看跑者会不会继续离垒或起跑。', '接下来可以继续投球，也可以传回原垒牵制他。'],
    revealContact: ['让这一球进入比赛。', '看清球种、击球方向和队友位置，再选守备动作。'],
    takePitch: ['不挥棒，交由主审判定这球。', '好球带内的来球可能让打者进入两好球或被判三振。'],
    foulPitch: ['在本练习中打出普通界外球。', '未满两好球时增加一好球，两好球后维持原球数。'],
    pitchZone: ['本练习中这球进入好球带，由捕手接住。', '第三好球结束打席。'],
    pitchEdge: ['本练习中这球偏出好球带。', '第四坏球会保送打者，并让被迫进垒的跑者前进。'],
    insidePitch: ['观察偏出好球带的内角球击中正在闪躲的打者。', '死球，打者获判一垒，只有被迫进垒的跑者前进。'],
    buntFoul: ['观察未被接住的触击界外球。', '两好球前增加一好球，两好球后打者三振。'],
    lowStrike: ['观察第三好球未被捕手接住时的判罚。', '一垒空着或已有两出局时，打者可以冲一垒。'],
    raceFirst: ['趁捕手捡球跑向一垒。', '守备可在打者到垒前接球踩垒或触杀。'],
    stopRunning: ['放弃跑垒并离开本垒泥土区域。', '打者被判出局。'],
    throwFirst: ['捡球后传一垒处理打者跑垒员。', '若传球晚于打者到垒，打者可以安全上垒。'],
    holdBall: ['控制球，避免其他跑者继续多进一垒。', '打者可能安全到一垒，原有跑者仍可能被迫进垒。'],
    observeRace: ['观察打者上垒和原跑者的处理。', '三振记录和实际出局数会分别结算。'],
    returnBase: ['把安全触及原垒放在第一位。', '放弃这一球的额外进垒机会。'],
    stealBase: ['趁投手投球，抢在捕手回传前到下一垒。', '启动慢或回传快，就可能在垒包前被触杀。'],
    drawThrow: ['继续离垒，试探投手是否出手。', '一旦被传球堵住回路，下一阶段会进入夹杀。'],
    pickoff: ['用牵制压缩跑者的离垒空间。', '跑者被堵在两垒之间时，还需完成夹杀。'],
    letPitch: ['继续处理打者，让捕手观察跑者。', '若下一垒空着，跑者可能抓住投球动作盗垒。'],
    holdSteal: ['留在本垒控制球。', '跑者可以安全到达目标垒。'],
    appealSecond: ['接杀后传二垒，趁跑者还未重新触垒提出申诉。', '跑者先回垒则继续留在二垒。'],
    retouchBase: ['主动折返，重新触及二垒。', '回垒完成后保留二垒位置。'],
    relayPlate: ['用中继转传缩短回传时间，让捕手在本垒前完成触杀。', '相距很远或交接失误时，跑者可能先得分。'],
    directPlate: ['外野手直接长传本垒，省去中继交接。', '本局面长传晚一步，跑者有机会先踩本垒。'],
    runHome: ['绕过三垒抢本垒。', '中继传球顺利时，捕手可能抢先触杀。'],
    stopThird: ['减速停在三垒。', '本球放弃冲本垒的机会，留待下一球。'],
    holdThird: ['停在三垒，保留得分机会给下一球。', '本球放弃冲本垒。'],
    holdSecond: ['回踩二垒后留垒，让三垒跑者单独决定是否进垒。', '放弃利用回传抢三垒的机会。'],
    readThird: ['回踩二垒，确认传球继续朝本垒且前位已离开三垒，再进三垒。', '中继把球转向三垒时留在二垒。'],
    breakThird: ['在前位跑者启动后立刻进三垒。', '如果中继截传，可能被三垒手触杀。'],
    waitForCatch: ['等外野手接稳，再从三垒起跑。', '如果后位跑者先在三垒被触杀并成为第三个出局，这一分就不算。'],
    tagUpHome: ['确认外野手首次触球后，从原垒冲本垒。', '传球及时，捕手仍可在本垒前持球触杀。'],
    throwHome: ['回传本垒，由捕手持球触杀原三垒跑者。', '如果赶不上触杀，跑者可能先得分。'],
    tagSecond: ['抓已安全触一垒、正在抢二垒的打者。', '三垒跑者先触本垒时，这个触杀出局仍可能计分。'],
    throwSecond: ['捕手直传二垒，二垒手接球后触杀原一垒跑者。', '三垒跑者可能趁球在二垒先触本垒。'],
    cutoffSteal: ['游击手在传球线上截球，再回传捕手触杀冲本垒的跑者。', '原一垒跑者可能安全进二垒。'],
    protectHome: ['捕手留球，限制三垒跑者。', '原一垒跑者可以进二垒。'],
    dashHome: ['跟进一垒跑者的启动，尝试从三垒抢本垒。', '捕手留球或截传回本垒时，仍可触杀你。'],
    forceThird: ['接球后传三垒，让三垒手在跑者前持球踩垒。', '先处理打者会解除原二垒跑者的强迫进垒关系。'],
    tagAdvanceThird: ['向三垒传球，趁跑者未到垒时持球触杀。', '内野高飞球已解除封杀，单踩三垒没有出局。'],
    tryThird: ['待球落地，趁守备捡球时冲三垒。', '进垒是自愿的，守备有机会持球触杀。'],
    returnFirst: ['接杀后把球传向原跑者所在的一垒。', '跑者及时回垒就仍然安全。'],
    returnSecond: ['把球送回内野，限制已经到垒的跑者。', '本球回传按两名跑者都已到垒处理。'],
    breakNext: ['试图绕过夹杀路线，直接冲下一垒。', '守备员仍持球时冒险前冲，容易被触杀。'],
    closeGap: ['让持球者逼近跑者，再把握触杀时机。', '交接过早会让跑者多出折返空间。'],
    throwEarly: ['提前把球送到跑者准备冲向的垒。', '原垒空出来时，跑者可能利用传球时间折返。'],
    holdLead: ['保持当前离垒距离，等投手先动作。', '投球后决定回垒或盗垒，牵制后决定如何应对夹杀。'],
    retreat: ['立刻缩短离垒距离。', '守备必须持球触到你才能拿出局。'],
    stayOff: ['保留下一球的启动距离。', '捕手此时可以回传一垒。'],
    snapThrow: ['趁跑者离垒迅速把球送到一垒。', '跑者先回垒时仍安全。'],
    keepPitchBall: ['持球控制跑者。', '本球不争取牵制出局。'],
    dashLoose: ['趁捕手离开本垒时抢进垒。', '球被及时捡回时可能被触杀。'],
    stayLoose: ['回原垒，等待下一球。', '放弃这次推进机会。'],
    playLoose: ['尽快捡球并接应回传。', '赶在跑者触垒前才能触杀。'],
    keepLoose: ['收球控制球局。', '已启动的跑者可能安全进垒。'],
    buntLeft: ['尝试把球点向三垒侧。', '两好球后触击界外会三振。'],
    buntRight: ['尝试把球点向一垒侧。', '两好球后触击界外会三振。'],
    squeeze: ['三垒跑者随短打启动。', '守备可能转传本垒触杀。'],
    buntFirst: ['优先处理打者。', '前位跑者有机会推进。'],
    buntLead: ['先处理正在推进的跑者。', '前位跑者若先到，打者也可能安全。'],
    stopAdvance: ['先推进一个垒并停住。', '保留下一球再推进的机会。'],
    extraAdvance: ['抢多一个垒。', '守备可能经中继回传触杀。'],
    relayExtra: ['把球先传给内野中继。', '出局仍取决于球和脚谁先到。'],
    directExtra: ['直接长传目标垒包。', '本局面长传到达晚于跑者。'],
    holdExtra: ['留球控制打者。', '前位跑者可继续推进。'],
    rushFirst: ['缩短出手时间。', '仓促传球可能偏离一垒。'],
    infieldIn: ['接球后优先处理本垒跑者。', '打者可趁回传上一垒。'],
    normalDepth: ['优先取得一垒出局。', '三垒跑者有机会得分。'],
    auto: ['保留默认处理方式，观察队友和对手的动作。', '比分、出局数和垒况仍按实际结果更新。']
  };

  function choiceNote(state, decision, action) {
    if (action === 'auto' && decision.choices.auto?.startsWith('默认 · ')) {
      const label = decision.choices.auto.slice('默认 · '.length);
      return ['执行默认动作：' + label + '。', '实际动作与判罚会显示在球场和结算中。'];
    }
    const duty = decision.assignments?.[action];
    if (action === 'letPitch' && state.pitchMode && decision.choices.letPitch?.includes('回到投球选择')) {
      return ['结束这次盯防，跑者回原垒。', '接着选投球位置，当前球数保持。'];
    }
    if (decision.type === 'pitchDelivery') {
      if (action === 'aimMiddle') return ['瞄准好球带中央。', '进带把握较大，也给了打者更好的击球机会。'];
      if (action.startsWith('aim')) return ['试探好球带边缘。', '控球稍偏就可能是坏球；打者挥棒时仍可能挥空或击中。'];
      if (action.startsWith('hit')) return ['主动挥棒并选择击球方向。', '只有打进界内才会出现实际球路。'];
      if (action === 'takePitch') return ['不挥棒，由主审按来球位置判好坏球。', '已有两好球时，看进好球带可能被三振。'];
    }
    if (state.bases === 0 && decision.type === 'ground' && action === 'first') {
      if ((state.half === 'top' ? 'away' : 'home') === state.team) {
        return ['打者跑垒员全速冲一垒。', '守备若提前接球踩一垒，仍会拿到出局。'];
      }
      return ['让打者跑垒员在触一垒前出局。', state.outs === 2 ? '这个出局会结束半局。' : '其余守备员准备补防漏传。'];
    }
    if (state.bases === 0 && decision.type === 'fly' && action === 'hold') {
      return ['在球落地前接稳，直接让打者出局。', state.outs === 2 ? '接杀后结束半局。' : '接杀后垒上仍无人。'];
    }
    if (state.bases === 0 && decision.type === 'single' && action === 'hold') {
      return ['在落点前控制球。', '打者可安全上一垒，持球限制他额外进垒。'];
    }
    const loaded = ['loadedGround', 'loadedSingle'].includes(decision.type);
    if (action === 'tagOverrunSecond') {
      return ['原一垒跑者触二垒后离开垒包，接应队友持球触杀。',
        '三垒跑者若先合法触本垒，即使随后完成第三出局，这一分仍有效。'];
    }
    if (loaded && (action === 'throwHome' || duty?.point === 'home')) {
      return ['捕手在原三垒跑者到达前持球踩本垒，封杀原三垒跑者。',
        state.outs === 2 ? '本垒封杀是第三出局，半局立即结束。' : '只处理本垒时，其余跑者可各进一垒。'];
    }
    if (loaded && (action === 'homeFirst' || duty?.point === 'first' && decision.fielder === 'P' && state.outs < 2)) {
      return ['投手传捕手，封杀本垒后由捕手转传一垒。', '一垒手须在打者触垒前接球踩垒，才能完成第二个出局。'];
    }
    if (loaded && (['first', 'lead'].includes(action) || ['first', 'second', 'third'].includes(duty?.point)) &&
      decision.type === 'loadedGround') {
      return [duty?.goal ?? (action === 'first' ? '直接处理打者跑垒员。' : '传二垒封杀原一垒跑者。'),
        state.outs === 2 ? '这个第三出局会使本球无分，即使三垒跑者已经先触本垒。' : '传向其他垒包时，三垒跑者可能得分。'];
    }
    if (action === 'retouchBase' && decision.type === 'infieldFly') {
      const from = state.playerBase ?? Number(state.role[1]);
      return ['球被接住后重新触及' + baseNames[from] + '。', '及时回垒可以避免守备传球申诉。'];
    }
    if (action === 'hold' && decision.type === 'infieldFly') {
      return decision.caught ? ['留球并观察离垒跑者回踩。', '若放弃回传原垒，就不争取额外的申诉出局。']
        : ['捡球后持球，观察跑者。', state.outs === 2 ? '没有完成封杀时，跑者可能全部安全到垒。'
          : '打者已经出局，跑者可留垒，也可冒险进垒。'];
    }
    if (action === 'first' && decision.type === 'groundPlate') {
      return ['优先让打者在触一垒前出局。', state.outs === 2
        ? '只要这是第三个出局，原三垒跑者先触本垒也不计分。'
        : '即使拿到这个出局，三垒跑者仍可能得分。'];
    }
    if (action === 'lead' && decision.type === 'groundPlate') {
      return ['传二垒封杀原一垒跑者。', state.outs === 2
        ? '二垒封杀是第三出局，即使三垒跑者先触本垒也不计分。' : '三垒跑者仍可能趁传球得分。'];
    }
    if (action === 'relay' && decision.type === 'firstThirdSteal' && duty) {
      return ['进入捕手到二垒的传球线。三垒跑者启动时，截球转回本垒。', '截传会放弃这次二垒触杀机会。'];
    }
    if (action === 'plate' && decision.type === 'tagUpThird') {
      return ['接杀后直接回传捕手。', '本样板的长传晚到，三垒跑者可能先触本垒。'];
    }
    if (action === 'cutoff' && decision.type === 'coordinatedFly') {
      return ['经中继转传三垒，触杀试图多进一垒的后位跑者。', state.outs === 1
        ? '如果前位跑者先触本垒，随后第三个出局仍可计分。'
        : '本球还有出局数可用，三垒触杀后仍要完成领先跑者的计分判定。'];
    }
    if (action === 'runHome' && decision.type === 'groundPlate') {
      return ['抢在三垒手传球前冲本垒。', '你没有被迫进垒，捕手必须持球触杀你。'];
    }
    if (duty?.point === 'home' && ['groundPlate', 'timePlay'].includes(decision.type)) {
      return [duty.goal, '接球后要触碰跑者，单踩本垒不会让这名跑者出局。'];
    }
    if (duty) return [duty.goal, duty.risk];
    if (action === 'throwSteal') {
      return ['接球后传' + baseNames[decision.target] + '，让接应队友持球触杀跑者。',
        decision.base === 2 ? '打者即使保送，二垒跑者也没有被保送到三垒。' : '若主审判第四坏球，跑者获判上二垒。'];
    }
    if (action === 'hold' && decision.type === 'retouchFly') {
      return ['优先完成接杀，稳住球权。', '少于两出局时，原二垒跑者可以趁机安全回垒。'];
    }
    if (action === 'hold' && decision.type === 'relayHome') {
      return ['稳妥控制落地球。', '原二垒跑者可能趁机跑回本垒得分。'];
    }
    if (['hitLeft', 'hitCenter', 'hitRight'].includes(action)) {
      return ['尝试利用所选方向的守备空当。', '击球可能落地形成安打，也可能飞到守备员能接住的位置。'];
    }
    if (action === 'first' && /全速跑/.test(decision.choices[action])) {
      return ['尽快触一垒，压缩守备完成第二次传球的时间。', '游击手若及时传一垒，打者仍可能先被处理。'];
    }
    if (action === 'hold' && /三垒跑者得分/.test(decision.choices[action])) {
      return ['优先寻找三垒跑者合法启动的机会。', '即使打者被接杀，仍要看跑者是否能赶在回传前得分。'];
    }
    if (action === 'hold' && /接杀后持球/.test(decision.choices[action])) {
      return ['接稳后留球，避免长传失误。', '三垒跑者可能借机回本垒得分。'];
    }
    if (action === 'contact' && /推进到三垒/.test(decision.choices[action])) {
      return ['先站稳三垒，保留后续得分机会。', '继续冲本垒要看外野回传，这个选择先停在三垒。'];
    }
    if (action === 'contact' && /正面挡球/.test(decision.choices[action])) {
      return ['正面接应，把打者控制在一垒。', '没有拿到出局时，下一回合仍要处理垒上跑者。'];
    }
    if (action === 'stretch' && /传球压制/.test(decision.choices[action])) {
      return ['及时传球，处理多抢一垒的打者。', '慢一步就可能失去触杀机会。'];
    }
    const [goal, risk] = notes[action];
    const spendsThirdOut = state.outs === 2 && ['first', 'lead'].includes(action) && decision.type === 'ground';
    return [goal, spendsThirdOut ? risk + ' 取得这个出局就会换半局。' : risk];
  }

  function resultExplanation(result, before) {
    const support = result.support;
    if (!support) return result.detail;
    const position = '你按选择移动到' + support.place + '。';
    const receivers = (result.throwers ?? []).slice(1);
    if (receivers.includes(support.role)) return position + '你接到了队友的传球。' + result.detail;
    if (support.point === 'second' && result.path === 'ground' && result.target === 1 && (before.bases & 1) === 0) {
      return position + '一垒原先无人，二垒没有封杀机会。' + result.detail;
    }
    const lastReceiver = receivers.at(-1);
    const receiving = lastReceiver ? '本球传给' + fieldNames[lastReceiver] + '，你负责接应或补防。'
      : '这次没有向你传球。';
    return position + receiving + result.detail;
  }

  function resultSteps(result) {
    if (result.lateDoublePlay) return [
      '游击手横移接球，传给赶到二垒的二垒手。',
      '二垒手接球踩垒，封杀原一垒跑者。',
      '打者先踩上一垒，随后一垒手才接到转传。'
    ];
    if (result.transfers) return [
      '游击手接到地滚球，传向二垒。',
      '二垒手接球踩垒，封杀原一垒跑者。',
      '二垒手转身传向一垒。',
      '一垒手在打者踩垒前接球踩垒，完成双杀。'
    ];
    const steps = [];
    if (ballNames[result.path]) steps.push(ballNames[result.path] + (result.path === 'ground' ? '滚向' : '飞向')
      + fieldNames[result.fielder] + '所在区域。');
    if (result.support) steps.push('你移动到' + result.support.place + '，' + ((result.throwers ?? []).slice(1).includes(result.support.role)
      ? '接到队友的传球。' : '准备在这个位置接应或补防。'));
    if (result.throws) {
      for (const { event } of result.timeline) {
        if (event.type === 'throw') steps.push(fieldNames[event.from] + '传给' + fieldNames[event.to] + '。');
        if (event.type === 'out') steps.push(baseNames[event.base] + ' · OUT ' +
          ({ force: '接球踩垒封杀', 'batter-before-first': '打者触一垒前出局', tag: '持球触杀绕过二垒的跑者' })[event.kind]);
        if (event.type === 'safe') steps.push(baseNames[event.base] + ' · SAFE ' + (event.base === 0 ? '得分' : '安全到垒'));
        if (event.type === 'plate_touch') steps.push('三垒跑者触本垒，等待得分判定。');
        if (event.type === 'run_nullified') steps.push('第三出局成立，本球得分无效。');
      }
      return steps;
    }
    if (result.stage === '投球前') steps.push('投手持球。打者还没击球，也没有投球或传球。');
    if (result.pitchCall === 'fair') steps.push('球进入界内，球数和打序等待本次击球结算。');
    else if (result.pitchCall === 'swingMiss') steps.push('打者挥空，捕手接住来球。');
    else if (result.pitchCall === 'foul' || result.pitchCall === 'foulBunt') steps.push('球滚出界，形成死球，跑者留在原垒。');
    else if (result.pitchCall === 'hitByPitch') steps.push('投球击中打者，主审判死球。');
    else if (result.pitchCall === 'uncaughtStrike') steps.push('捕手未能在球落地前接住第三好球。');
    else if (result.path === 'loosePitch') steps.push('球滚离本垒，捕手离开接球位置找球。');
    else if (result.pitched) steps.push('投手投球，捕手接住。');
    if (result.path === 'thirdStrikeRace' && result.throwers) steps.push('捕手捡球传一垒，一垒手接球踩垒。');
    if (result.path === 'steal') steps.push('跑者冲向' + baseNames[result.target] + '，' +
      (result.throwers?.length > 2 ? '捕手回传给' + fieldNames[result.ballHolder] + '。' : '捕手留球。'));
    if (result.path === 'pickoff') steps.push('投手传向' + baseNames[result.target] + '牵制，' + fieldNames[result.ballHolder] + '接住。');
    if (result.path === 'firstThirdSteal') {
      if (result.cutoff) steps.push('捕手传向游击手，游击手截球后回传本垒。');
      else if (result.throwers.length === 3) steps.push('捕手直传二垒，三垒跑者趁机冲本垒。');
      else steps.push('捕手留球，防备三垒跑者。');
    }
    if (result.path === 'rundown') {
      steps.push(result.throwers
        ? fieldNames[result.throwers[0]] + '传向' + baseNames[result.throwTarget] + '，' + fieldNames[result.ballHolder] + '接球。'
        : fieldNames[result.ballHolder] + '持球靠近跑者。');
    }
    if (typeof result.declared === 'boolean') {
      steps.push((result.declared ? '裁判宣告内野高飞球。' : '两出局，不适用内野高飞球规则。')
        + (result.caught ? '游击手接住来球。' : '球在界内落地，仍是活球。'));
      if (result.throwers) steps.push('游击手传给' + fieldNames[result.ballHolder]
        + (result.target === 2 ? '，接球踩原垒申诉。' : '处理正在进垒的跑者。'));
    } else if (result.relay) {
      steps.push(fieldNames[result.fielder] + (result.path === 'sacrifice' ? '接杀后传给' : '捡球传给')
        + fieldNames[result.relay] + '中继。' + (result.target === 3 ? '中继转传三垒手触杀。'
          : result.target === 0 ? '中继转传捕手。' : '中继留球控制跑者。'));
    } else if (result.path === 'fly' && result.target === 2) {
      steps.push(fieldNames[result.fielder] + '先完成接杀，再回传二垒。' + fieldNames[result.ballHolder] + '持球触垒申诉。');
    } else if (ballNames[result.path] && result.throwers) {
      steps.push(fieldNames[result.fielder] + '接球后传向' + baseNames[result.target] + '，' + fieldNames[result.ballHolder] + '接应。');
      if (result.receiver && result.path === 'ground') steps.push('你在' + baseNames[result.target] + '接球踩垒，封杀原一垒跑者。');
    } else if (ballNames[result.path] && result.ballHolder) {
      const caught = result.rulings?.some(ruling => ruling.label === '接杀');
      steps.push(fieldNames[result.ballHolder] + (caught ? '在球落地前接住，完成接杀。' : '收下落地球并持球。'));
    }
    for (const ruling of result.rulings ?? []) {
      const where = ruling.position ? fieldNames[ruling.position] : baseNames[ruling.base];
      steps.push(where + ' · ' + (ruling.safe === undefined ? ruling.label
        : ruling.safe ? 'SAFE ' + (ruling.label ?? '安全') : 'OUT ' + (ruling.label ?? '出局')));
    }
    return steps;
  }

  return { describe, choiceNote, resultExplanation, resultSteps };
})();
if (typeof module !== 'undefined') module.exports = DiamondMatchNarration;
