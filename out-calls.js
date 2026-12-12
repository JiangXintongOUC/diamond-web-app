const DiamondOutCalls = (() => {
  const labels = {
    force: '封杀', tag: '触杀', catch: '接杀', 'retouch-appeal': '回垒申诉出局',
    'infield-fly': '内野高飞球出局', 'batter-before-first': '打者出局',
    'preceding-runner-missed-base': '漏踩垒包出局', strikeout: '三振出局',
    abandonment: '放弃跑垒出局', unknown: '出局'
  };

  function classify(event, ruling) {
    if (ruling?.label === '放弃跑垒') return 'abandonment';
    if (event?.type === 'strikeout' || ruling?.label === '三振') return 'strikeout';
    if (event?.kind && labels[event.kind]) return event.kind;
    if (ruling?.label?.includes('封杀')) return 'force';
    if (ruling?.label?.includes('触杀')) return 'tag';
    if (ruling?.label?.includes('接杀')) return 'catch';
    if (ruling?.label?.includes('打者')) return 'batter-before-first';
    return 'unknown';
  }

  function plan(result, events, firstOut, transferTimes = []) {
    const isOut = event => event.type === 'out' || event.type === 'strikeout';
    const recorded = events.filter(isOut);
    const timed = (result.timeline ?? []).filter(moment => moment.event.type === 'out').sort((a, b) => a.time - b.time);
    const rulings = (result.rulings ?? []).filter(ruling => ruling.safe === false);
    return Array.from({ length: result.outs }, (_, index) => {
      const moment = timed[index];
      const event = moment?.event ?? recorded[index];
      const ruling = rulings[index];
      const kind = classify(event, ruling);
      const base = event?.base ?? ruling?.base ?? (kind === 'strikeout' || kind === 'infield-fly' ? 0 : undefined);
      const position = ruling?.position ?? event?.by ?? result.fielder;
      const time = transferTimes[index] ?? (moment ? Math.min(1, moment.time / 7) :
        result.outs > 1 ? .28 + .65 * index / (result.outs - 1) : kind === 'infield-fly' ? .52 : .96);
      const number = firstOut + index + 1;
      const label = kind === 'strikeout' && event?.reason === 'foulBunt' ? '触击界外三振' : labels[kind];
      return { base, position, kind, time, number, label };
    });
  }

  function runnerOut(result, calls, id) {
    return calls.find(call => {
      if (call.kind === 'force') return call.base === 1 ? id === 'B' : Number(id) === (call.base === 0 ? 3 : call.base - 1);
      if (['batter-before-first', 'catch', 'infield-fly', 'strikeout', 'abandonment'].includes(call.kind)) return id === 'B';
      if (call.kind !== 'tag' && call.kind !== 'retouch-appeal') return false;
      if (result.retiredRunner != null) return String(result.retiredRunner) === id;
      const targets = Object.entries(result.moves ?? {}).filter(([, destination]) => destination === call.base);
      return targets.length === 1 && targets[0][0] === id;
    });
  }

  function runnerProgress(result, calls, id, progress, distance, segments, lastLeg = Infinity) {
    const call = runnerOut(result, calls, id);
    if (!call || result.overrunSecond && id === '1' && call.kind === 'tag') return distance;
    const remaining = 1 - Math.min(1, Math.max(.2, 24 / lastLeg)) / segments;
    const elapsed = Math.min(1, progress / Math.max(.01, call.time));
    return Math.min(distance, remaining * elapsed);
  }

  function receiveTime(calls, target, holder) {
    return calls.findLast(call =>
      (call.kind === 'catch' && target == null && call.position === holder) ||
      (Number.isInteger(target) && call.base === target && ['force', 'tag', 'batter-before-first', 'retouch-appeal'].includes(call.kind))
    )?.time ?? 1;
  }

  function draw(ctx, [x, y], text, { safe = false, offset = 0 } = {}) {
    ctx.save();
    ctx.font = 'bold 19px system-ui';
    const width = Math.ceil(ctx.measureText(text).width) + 18;
    const left = Math.max(4, Math.min(ctx.canvas.width - width - 4, x - width / 2));
    const top = Math.max(4, Math.min(ctx.canvas.height - 31, y + (safe ? 12 : 26) + offset));
    ctx.fillStyle = safe ? '#214f3e' : '#782b24';
    ctx.strokeStyle = '#fff3df';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(left, top, width, 27, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff8ed';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, left + width / 2, top + 13.5);
    ctx.restore();
  }

  const text = call => call.label + ' · 第 ' + call.number + ' 出局';
  return { plan, draw, text, runnerOut, runnerProgress, receiveTime };
})();
if (typeof module !== 'undefined') module.exports = DiamondOutCalls;
